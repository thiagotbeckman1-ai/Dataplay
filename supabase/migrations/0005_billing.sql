-- DataPlay: planos, assinaturas e compras via Stripe (webhooks idempotentes)
alter table public.plans
  add column kind text not null default 'free' check (kind in ('free','subscription','day_use')),
  add column stripe_price_id text,
  add column duration_hours int check (duration_hours > 0);
update public.plans set kind = 'subscription' where code = 'pro';
update public.plans set kind = 'day_use', duration_hours = 24 where code = 'day_use';
-- Depois de criar os preços no Stripe:
--   update public.plans set stripe_price_id = 'price_...' where code = 'pro';
--   update public.plans set stripe_price_id = 'price_...' where code = 'day_use';

alter table public.subscriptions
  add constraint subscriptions_provider_sub_uq unique (provider, provider_subscription_id);

-- Eventos do Stripe já recebidos (deduplicação). Sem policies: só service_role.
create table public.payment_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
alter table public.payment_events enable row level security;

-- true = deve processar (evento novo ou reentrega de um que falhou); false = já processado.
create or replace function public.claim_stripe_event(p_id text, p_type text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  insert into payment_events (id, type) values (p_id, p_type) on conflict (id) do nothing;
  return exists (select 1 from payment_events where id = p_id and processed_at is null);
end $$;

create or replace function public.finish_stripe_event(p_id text) returns void
language sql security definer set search_path = public as $$
  update payment_events set processed_at = now() where id = p_id;
$$;

-- Crédito idempotente: a mesma chave nunca credita duas vezes.
create or replace function public.grant_credits(p_user uuid, p_amount int, p_key text, p_desc text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  insert into credit_transactions (user_id, amount, transaction_type, idempotency_key, description)
  values (p_user, p_amount, 'grant', p_key, p_desc)
  on conflict (idempotency_key) do nothing returning id into v;
  if v is null then return false; end if;
  update credit_accounts set available_credits = available_credits + p_amount, updated_at = now() where user_id = p_user;
  return true;
end $$;

revoke all on function public.claim_stripe_event(text,text) from public, anon, authenticated;
revoke all on function public.finish_stripe_event(text) from public, anon, authenticated;
revoke all on function public.grant_credits(uuid,int,text,text) from public, anon, authenticated;
grant execute on function public.claim_stripe_event(text,text) to service_role;
grant execute on function public.finish_stripe_event(text) to service_role;
grant execute on function public.grant_credits(uuid,int,text,text) to service_role;
