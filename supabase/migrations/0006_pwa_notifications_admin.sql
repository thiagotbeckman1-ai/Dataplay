-- DataPlay 0006: notificações (in-app + web push), uso de IA por análise e painel admin (SearchIN)

-- ===== Notificações =====
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('analysis_completed','analysis_failed','credits_low','system')),
  title text not null,
  body text not null,
  url text not null default '/',
  analysis_job_id uuid references public.analysis_jobs(id) on delete cascade,
  read_at timestamptz,
  push_sent_at timestamptz,
  push_attempts int not null default 0,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_push_idx on public.notifications (created_at) where push_sent_at is null;
create unique index notifications_job_kind_uq on public.notifications (analysis_job_id, kind) where analysis_job_id is not null;
alter table public.notifications enable row level security;
create policy notif_select_own on public.notifications for select using (user_id = auth.uid());
create policy notif_update_own on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Sem policy de insert/delete: só triggers e service role criam.
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  failure_count int not null default 0
);
create index push_subs_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_sel_own on public.push_subscriptions for select using (user_id = auth.uid());
create policy push_ins_own on public.push_subscriptions for insert with check (user_id = auth.uid());
create policy push_del_own on public.push_subscriptions for delete using (user_id = auth.uid());
-- Se o mesmo aparelho trocar de conta, o endpoint é reatribuído pela função abaixo (RLS impediria o upsert).
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_ua, 200))
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, failure_count = 0;
end $$;
revoke all on function public.save_push_subscription(text,text,text,text) from public, anon;
grant execute on function public.save_push_subscription(text,text,text,text) to authenticated;

-- Notificação automática quando uma análise conclui ou falha definitivamente (não mexe nas funções existentes).
create or replace function public.notify_job_status() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  if new.status = 'completed' then
    insert into notifications (user_id, kind, title, body, url, analysis_job_id)
    values (new.user_id, 'analysis_completed', 'Sua análise ficou pronta', coalesce(nullif(new.title,''), 'Análise') || ' já pode ser vista.', '/analysis/' || new.id, new.id)
    on conflict do nothing;
  elsif new.status = 'failed' then
    insert into notifications (user_id, kind, title, body, url, analysis_job_id)
    values (new.user_id, 'analysis_failed', 'Não foi possível concluir a análise', 'Seu crédito foi devolvido. Toque para ver o que aconteceu.', '/analysis/' || new.id, new.id)
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger analysis_jobs_notify after update of status on public.analysis_jobs for each row execute function public.notify_job_status();

-- ===== Uso de IA por análise (base do modelo de custos) =====
create table public.analysis_usage (
  analysis_job_id uuid primary key references public.analysis_jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  model text,
  frames int not null default 0,
  video_seconds numeric,
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now()
);
create index analysis_usage_created_idx on public.analysis_usage (created_at);
alter table public.analysis_usage enable row level security; -- sem policies: só service role e funções admin

-- ===== Admin (aba SearchIN) =====
create table public.admins (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
alter table public.admins enable row level security; -- sem policies: gerido só por SQL do dono do projeto

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create or replace function public._require_admin() returns void language plpgsql stable security definer set search_path = public as $$
begin if not exists (select 1 from admins where user_id = auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if; end $$;
revoke all on function public._require_admin() from public, anon, authenticated;

create or replace function public._mask_email(e text) returns text language sql immutable as $$
  select case when e is null or position('@' in e) < 2 then null
    else left(e,1) || repeat('*', greatest(length(split_part(e,'@',1)) - 1, 2)) || '@' || split_part(e,'@',2) end;
$$;

-- Visão geral (agregados; sem dados pessoais)
create or replace function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform _require_admin();
  select jsonb_build_object(
    'users_total', (select count(*) from profiles),
    'users_new_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'users_new_30d', (select count(*) from profiles where created_at > now() - interval '30 days'),
    'active_7d', (select count(distinct user_id) from analysis_jobs where created_at > now() - interval '7 days'),
    'active_30d', (select count(distinct user_id) from analysis_jobs where created_at > now() - interval '30 days'),
    'paying', (select count(distinct user_id) from subscriptions where status = 'active' and plan_code <> 'free' and (expires_at is null or expires_at > now())),
    'jobs_total', (select count(*) from analysis_jobs),
    'jobs_completed', (select count(*) from analysis_jobs where status = 'completed'),
    'jobs_failed', (select count(*) from analysis_jobs where status = 'failed'),
    'credits_consumed_30d', (select coalesce(sum(reserved_credits),0) from analysis_jobs where credit_state = 'consumed' and completed_at > now() - interval '30 days'),
    'coach_messages_30d', (select count(*) from ai_messages where role = 'user' and created_at > now() - interval '30 days')
  ) into r;
  return r;
end $$;

-- Funil: cadastrou → enviou análise → concluiu → voltou (2+ análises)
create or replace function public.admin_funnel(p_days int default 30) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb; since timestamptz := now() - make_interval(days => least(greatest(p_days,1),365));
begin
  perform _require_admin();
  with u as (select id from profiles where created_at >= since),
       j as (select user_id, count(*) filter (where status='completed') as done, count(*) as total from analysis_jobs group by user_id)
  select jsonb_build_object(
    'signed_up', (select count(*) from u),
    'created_job', (select count(*) from u join j on j.user_id = u.id where j.total >= 1),
    'completed_job', (select count(*) from u join j on j.user_id = u.id where j.done >= 1),
    'returned', (select count(*) from u join j on j.user_id = u.id where j.done >= 2)
  ) into r;
  return r;
end $$;

create or replace function public.admin_signups_daily(p_days int default 30) returns table(day date, signups bigint, jobs bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_admin();
  return query
  select d::date, (select count(*) from profiles p where p.created_at::date = d::date),
                  (select count(*) from analysis_jobs a where a.created_at::date = d::date)
  from generate_series(current_date - (least(greatest(p_days,1),365) - 1), current_date, interval '1 day') d order by 1;
end $$;

create or replace function public.admin_plan_breakdown() returns table(plan text, users bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_admin();
  return query
  select coalesce(s.plan_code,'free'), count(*) from profiles p
  left join lateral (select sb.plan_code from subscriptions sb where sb.user_id = p.id and sb.status='active' and (sb.expires_at is null or sb.expires_at > now()) order by sb.created_at desc limit 1) s on true
  group by 1 order by 2 desc;
end $$;

-- Lista de usuários com e-mail mascarado (LGPD: minimização); busca por trecho do e-mail mascarado ou nome
create or replace function public.admin_user_list(p_search text default null, p_limit int default 50, p_offset int default 0)
returns table(user_id uuid, email_masked text, display_name text, joined_at timestamptz, plan text, jobs bigint, completed bigint, credits_consumed bigint, last_activity timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_admin();
  return query
  select p.id, _mask_email(u.email), p.display_name, p.created_at,
         coalesce((select s.plan_code from subscriptions s where s.user_id = p.id and s.status='active' and (s.expires_at is null or s.expires_at > now()) order by s.created_at desc limit 1),'free'),
         (select count(*) from analysis_jobs a where a.user_id = p.id),
         (select count(*) from analysis_jobs a where a.user_id = p.id and a.status='completed'),
         (select coalesce(sum(a.reserved_credits),0)::bigint from analysis_jobs a where a.user_id = p.id and a.credit_state = 'consumed'),
         (select max(a.created_at) from analysis_jobs a where a.user_id = p.id)
  from profiles p left join auth.users u on u.id = p.id
  where p_search is null or p_search = '' or p.display_name ilike '%' || p_search || '%' or u.email ilike '%' || p_search || '%'
  order by p.created_at desc limit least(p_limit,200) offset greatest(p_offset,0);
end $$;

-- Uso real de IA (tokens registrados pelo worker) por dia
create or replace function public.admin_usage_daily(p_days int default 30)
returns table(day date, analyses bigint, frames bigint, input_tokens bigint, output_tokens bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_admin();
  return query
  select u.created_at::date, count(*), coalesce(sum(u.frames),0)::bigint, coalesce(sum(u.input_tokens),0)::bigint, coalesce(sum(u.output_tokens),0)::bigint
  from analysis_usage u where u.created_at >= now() - make_interval(days => least(greatest(p_days,1),365)) group by 1 order by 1;
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_overview()','admin_funnel(int)','admin_signups_daily(int)','admin_plan_breakdown()','admin_user_list(text,int,int)','admin_usage_daily(int)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop; end $$;
