-- DataPlay 0022: preços de TESTE da "Área restrita de Dataplay" (área de testes da conta Stripe Dataplay, organização GTS).
-- Vale junto com STRIPE_SECRET_KEY (sk_test_) e STRIPE_WEBHOOK_SECRET (whsec_) dessa mesma área.
-- Ao ir para produção, uma nova migration troca estes IDs pelos preços do modo live.
update public.plans set stripe_price_id = 'price_1UjA3YBZQ7QaMq2N8PlooyZE', price_cents = 2990 where code = 'pro';
update public.plans set stripe_price_id = 'price_1Uj9zFBZQ7QaMq2NwpNz1FEX', price_cents = 1490 where code = 'pack_5';
update public.plans set stripe_price_id = 'price_1Uj9zeBZQ7QaMq2NBtinGfSy', price_cents = 3490 where code = 'pack_15';
update public.plans set stripe_price_id = 'price_1UjA03BZQ7QaMq2NmZ8OVbXq', price_cents = 7990 where code = 'pack_40';
update public.plans set stripe_price_id = 'price_1UiafjBZQ7QaMq2NePrvhU5U', price_cents = 990 where code = 'day_use';
-- Day Use passa a aparecer para compra (tem preço e price_id).
update public.plans set active = true where code = 'day_use';
