-- DataPlay: pacotes avulsos de crédito (compra única, validade de 12 meses) e preço de exibição dos planos.
alter table public.plans drop constraint if exists plans_kind_check;
alter table public.plans add constraint plans_kind_check check (kind in ('free','subscription','day_use','credit_pack'));
alter table public.plans add column if not exists price_cents int check (price_cents > 0);
alter table public.plans add column if not exists validity_days int check (validity_days > 0);

-- Pacotes: monthly_credits guarda a quantidade de créditos do pacote.
insert into public.plans (code, name, monthly_credits, max_video_mb, max_video_seconds, active, kind, validity_days, price_cents) values
  ('pack_5',  'Pacote 5 créditos',  5,  500, 900, true, 'credit_pack', 365, 1490),
  ('pack_15', 'Pacote 15 créditos', 15, 500, 900, true, 'credit_pack', 365, 3490),
  ('pack_40', 'Pacote 40 créditos', 40, 500, 900, true, 'credit_pack', 365, 7990)
on conflict (code) do update set monthly_credits = excluded.monthly_credits, kind = excluded.kind, validity_days = excluded.validity_days, price_cents = excluded.price_cents, active = true;
update public.plans set price_cents = 2990 where code = 'pro';
-- Day Use fica oculto até ter preço definido (e price_id no Stripe).
update public.plans set active = false where code = 'day_use' and price_cents is null;

-- Validade dos créditos concedidos (só pacotes têm).
alter table public.credit_transactions add column if not exists expires_at timestamptz, add column if not exists expired_at timestamptz;
create index if not exists credit_tx_expiry_idx on public.credit_transactions (expires_at) where expires_at is not null and expired_at is null;

drop function if exists public.grant_credits(uuid,int,text,text);
create or replace function public.grant_credits(p_user uuid, p_amount int, p_key text, p_desc text, p_expires timestamptz default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  insert into credit_transactions (user_id, amount, transaction_type, idempotency_key, description, expires_at)
  values (p_user, p_amount, 'grant', p_key, p_desc, p_expires)
  on conflict (idempotency_key) do nothing returning id into v;
  if v is null then return false; end if;
  update credit_accounts set available_credits = available_credits + p_amount, updated_at = now() where user_id = p_user;
  return true;
end $$;
revoke all on function public.grant_credits(uuid,int,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.grant_credits(uuid,int,text,text,timestamptz) to service_role;

-- Expira pacotes vencidos. Aproximação: retira no máximo o que o usuário ainda tem disponível (nunca fica negativo).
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
      values (r.user_id, -v_take, 'consume', 'expire:' || r.id, 'Créditos do pacote expirados') on conflict (idempotency_key) do nothing;
      n := n + 1;
    end if;
    update credit_transactions set expired_at = now() where id = r.id;
  end loop;
  return n;
end $$;
revoke all on function public.expire_credit_packs() from public, anon, authenticated;
grant execute on function public.expire_credit_packs() to service_role;

-- Preços do Stripe (modo teste). Trocar pelos de produção ao ir ao ar.
update public.plans set stripe_price_id = 'price_1UfqjnEXVtgYX6Rnbr3L9hGm' where code = 'pro';
update public.plans set stripe_price_id = 'price_1UfqjsEXVtgYX6Rnkd4OVsEb' where code = 'pack_5';
update public.plans set stripe_price_id = 'price_1UfqjxEXVtgYX6Rnmmcg6uAB' where code = 'pack_15';
update public.plans set stripe_price_id = 'price_1Ufqk1EXVtgYX6Rng7J2i4EO' where code = 'pack_40';
