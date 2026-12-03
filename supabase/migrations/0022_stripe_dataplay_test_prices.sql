-- DataPlay 0022: preços de TESTE na área de testes do Stripe do DataPlay (acct_1UfrEV1YvRFTHGlr).
-- Aplicar junto com a troca de STRIPE_SECRET_KEY e STRIPE_WEBHOOK_SECRET para as chaves dessa mesma área de testes.
-- Ao ir para produção, uma nova migration troca estes IDs pelos preços do modo live.
update public.plans set stripe_price_id = 'price_1Uib6o1YvRFTHGlrLt8Vhv0E' where code = 'pro';
update public.plans set stripe_price_id = 'price_1Uib6p1YvRFTHGlrtsOZVrCV' where code = 'pack_5';
update public.plans set stripe_price_id = 'price_1Uib6q1YvRFTHGlrCKMTdDmn' where code = 'pack_15';
update public.plans set stripe_price_id = 'price_1Uib6r1YvRFTHGlrEc3VKuhd' where code = 'pack_40';
update public.plans set stripe_price_id = 'price_1Uib6s1YvRFTHGlrYHvW3SYl' where code = 'day_use';
-- Day Use passa a aparecer para compra (tem preço e price_id).
update public.plans set active = true where code = 'day_use' and price_cents is not null;
