-- DataPlay 0021: Day Use a R$ 9,90 (5 créditos válidos por 24 h, expiram junto com o acesso) e preços da conta Stripe do DataPlay.
-- Os stripe_price_id da conta Stripe do DataPlay entram na 0022.
update public.plans set price_cents = 990, name = 'Day Use (24 h)' where code = 'day_use';

-- Treinador no Pro: 20 mensagens por dia (limita o custo de IA por assinante).
update public.plans set coach_daily_messages = 20 where code = 'pro';

-- Só aparece para compra quando tem preço e price_id.
update public.plans set active = (stripe_price_id is not null and price_cents is not null) where code = 'day_use';

-- Texto da expiração serve para pacotes e Day Use.
create or replace function public.expire_credit_packs() returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_take int; n int := 0;
begin
  for r in select id, user_id, amount from credit_transactions
            where transaction_type = 'grant' and expires_at is not null and expires_at < now() and expired_at is null
            order by expires_at for update skip locked loop
    perform 1 from credit_accounts where user_id = r.user_id for update;
    select least(r.amount, available_credits) into v_take from credit_accounts where user_id = r.user_id;
    if coalesce(v_take, 0) > 0 then
      update credit_accounts set available_credits = available_credits - v_take, updated_at = now() where user_id = r.user_id;
      insert into credit_transactions (user_id, amount, transaction_type, idempotency_key, description)
      values (r.user_id, -v_take, 'consume', 'expire:' || r.id, 'Créditos com validade vencida') on conflict (idempotency_key) do nothing;
      n := n + 1;
    end if;
    update credit_transactions set expired_at = now() where id = r.id;
  end loop;
  return n;
end $$;
revoke all on function public.expire_credit_packs() from public, anon, authenticated;
grant execute on function public.expire_credit_packs() to service_role;

-- Avisos do advisor de segurança: search_path fixo.
alter function public.coach_classify(text) set search_path = public;
alter function public.limit_open_goals() set search_path = public;
