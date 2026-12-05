-- DataPlay 0023: virada para PRODUÇÃO do Stripe (conta Dataplay, organização GTS).
-- Aplicar no mesmo momento em que STRIPE_SECRET_KEY passa a ser a sk_live_ (e STRIPE_WEBHOOK_SECRET recebe a whsec_ de produção).
-- 1) Preços de produção
update public.plans set stripe_price_id = 'price_1Uj9t3PnBsb2DH6NZpCifFOz', price_cents = 2990 where code = 'pro';
update public.plans set stripe_price_id = 'price_1Uj9tmPnBsb2DH6NnlRrXHIM', price_cents = 1490 where code = 'pack_5';
update public.plans set stripe_price_id = 'price_1Uj9uRPnBsb2DH6NKGJA72mT', price_cents = 3490 where code = 'pack_15';
update public.plans set stripe_price_id = 'price_1Uj9uyPnBsb2DH6NGQ2pxnrx', price_cents = 7990 where code = 'pack_40';
update public.plans set stripe_price_id = 'price_1Uj9vOPnBsb2DH6Ns0PGO1bM', price_cents = 990 where code = 'day_use';

-- 2) Limpeza das compras de TESTE (feitas na área restrita antes desta virada):
--    retira os créditos concedidos por elas (sem deixar saldo negativo) e apaga as assinaturas de teste,
--    que só existem na área restrita e quebrariam o "Gerenciar assinatura" com a chave de produção.
do $$
declare r record; v_take int;
begin
  for r in select user_id, sum(amount)::int as total from public.credit_transactions
            where transaction_type = 'grant' and idempotency_key like 'stripe:%' and expired_at is null
            group by user_id loop
    select least(r.total, available_credits) into v_take from public.credit_accounts where user_id = r.user_id for update;
    if coalesce(v_take, 0) > 0 then
      update public.credit_accounts set available_credits = available_credits - v_take, updated_at = now() where user_id = r.user_id;
      insert into public.credit_transactions (user_id, amount, transaction_type, idempotency_key, description)
      values (r.user_id, -v_take, 'consume', 'stripe-test-cleanup:' || r.user_id, 'Créditos de compras de teste removidos')
      on conflict (idempotency_key) do nothing;
    end if;
  end loop;
  -- marca as concessões de teste como encerradas (a expiração automática não desconta de novo)
  update public.credit_transactions set expired_at = now()
   where transaction_type = 'grant' and idempotency_key like 'stripe:%' and expired_at is null;
end $$;
delete from public.subscriptions where provider = 'stripe';
