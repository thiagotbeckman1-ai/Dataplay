-- DataPlay: treinador virtual (conversas, mensagens e cota diária por plano)
alter table public.plans add column coach_daily_messages int not null default 5 check (coach_daily_messages >= 0);
-- VALORES DE DEMONSTRAÇÃO: ajuste antes de produção.
update public.plans set coach_daily_messages = 50 where code = 'pro';
update public.plans set coach_daily_messages = 30 where code = 'day_use';

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now()
);
create index on public.ai_conversations (user_id, created_at desc);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (length(content) <= 8000),
  created_at timestamptz not null default now()
);
create index on public.ai_messages (conversation_id, created_at);

create table public.coach_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  count int not null default 0 check (count >= 0),
  primary key (user_id, day)
);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.coach_usage enable row level security;
create policy convo_select on public.ai_conversations for select to authenticated using (user_id = auth.uid());
create policy convo_delete on public.ai_conversations for delete to authenticated using (user_id = auth.uid());
create policy msgs_select on public.ai_messages for select to authenticated using (user_id = auth.uid());
create policy usage_select on public.coach_usage for select to authenticated using (user_id = auth.uid());
-- Escrita de mensagens e cota: só o servidor (service_role).

-- Cota diária atômica: devolve o uso do dia após incrementar, ou -1 se o limite foi atingido.
create or replace function public.coach_consume_quota(p_user uuid, p_limit int) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if p_limit <= 0 then return -1; end if;
  insert into coach_usage (user_id, day, count) values (p_user, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set count = coach_usage.count + 1 where coach_usage.count < p_limit
  returning count into v;
  return coalesce(v, -1);
end $$;

create or replace function public.coach_refund_quota(p_user uuid) returns void
language sql security definer set search_path = public as $$
  update coach_usage set count = greatest(count - 1, 0) where user_id = p_user and day = (now() at time zone 'utc')::date;
$$;

revoke all on function public.coach_consume_quota(uuid,int) from public, anon, authenticated;
revoke all on function public.coach_refund_quota(uuid) from public, anon, authenticated;
grant execute on function public.coach_consume_quota(uuid,int) to service_role;
grant execute on function public.coach_refund_quota(uuid) to service_role;
