-- Estilo e voz dos vídeos para redes sociais. A escolha vale uma vez por compra (assinatura, renovação ou pacote): ao comprar de novo, a pessoa pode trocar.
alter table public.highlight_videos
  add column style text not null default 'narrador' check (style in ('narrador','cinematico','coach')),
  add column voice text not null default 'masculina' check (voice in ('masculina','feminina','sem_voz'));

create table public.short_style_choices (
  user_id uuid primary key references auth.users(id) on delete cascade,
  style text not null check (style in ('narrador','cinematico','coach')),
  voice text not null check (voice in ('masculina','feminina','sem_voz')),
  grant_ref text not null,
  chosen_at timestamptz not null default now()
);
alter table public.short_style_choices enable row level security;
create policy ssc_select on public.short_style_choices for select to authenticated using (user_id = auth.uid());
grant select on public.short_style_choices to authenticated;
grant all on public.short_style_choices to service_role;

-- Referência da "compra atual": a última entrada de crédito vinda do Stripe (assinatura, renovação ou pacote). Sem compra = 'free'.
create or replace function public.short_current_ref(p_user uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select id::text from credit_transactions
    where user_id = p_user and transaction_type = 'grant' and idempotency_key like 'stripe:%'
    order by created_at desc limit 1), 'free');
$$;
revoke all on function public.short_current_ref(uuid) from public, anon, authenticated;
grant execute on function public.short_current_ref(uuid) to service_role;
