-- DataPlay 0025: reembolso retira os créditos daquela compra (pacote ou Day Use), só o que ainda não foi usado.
-- Chamada pelo stripe-webhook no evento charge.refunded. Idempotente: reenvios do mesmo evento não retiram de novo,
-- e reembolsos parciais sucessivos retiram só a diferença (p_fraction é a fração ACUMULADA reembolsada, 0..1).
create or replace function public.revoke_credit_grant(p_key text, p_fraction numeric, p_ref text)
returns int language plpgsql security definer set search_path = public as $$
declare g public.credit_transactions; v_target int; v_done int; v_take int;
begin
  if p_fraction is null or p_fraction <= 0 then return 0; end if;
  select * into g from credit_transactions where idempotency_key = p_key and transaction_type = 'grant' for update;
  if not found then return 0; end if;

  v_target := floor(g.amount * least(p_fraction, 1));
  -- quanto já foi retirado desta concessão por reembolsos anteriores
  select coalesce(-sum(amount), 0) into v_done from credit_transactions
   where idempotency_key like 'revoke:' || g.id || ':%';
  perform 1 from credit_accounts where user_id = g.user_id for update;
  -- nunca deixa saldo negativo: retira no máximo o que a pessoa ainda tem disponível
  select least(greatest(v_target - v_done, 0), available_credits) into v_take from credit_accounts where user_id = g.user_id;

  if coalesce(v_take, 0) > 0 then
    insert into credit_transactions (user_id, amount, transaction_type, idempotency_key, description)
    values (g.user_id, -v_take, 'consume', 'revoke:' || g.id || ':' || p_ref, 'Créditos retirados por reembolso')
    on conflict (idempotency_key) do nothing;
    if found then
      update credit_accounts set available_credits = available_credits - v_take, updated_at = now() where user_id = g.user_id;
    else
      v_take := 0; -- este mesmo reembolso já tinha sido processado
    end if;
  end if;

  -- reembolso total: a concessão está encerrada (a expiração automática não desconta de novo)
  if p_fraction >= 1 and g.expired_at is null then
    update credit_transactions set expired_at = now() where id = g.id;
  end if;
  return coalesce(v_take, 0);
end $$;
revoke all on function public.revoke_credit_grant(text, numeric, text) from public, anon, authenticated;
grant execute on function public.revoke_credit_grant(text, numeric, text) to service_role;
