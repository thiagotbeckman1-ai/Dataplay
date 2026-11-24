-- DataPlay: núcleo (perfis, vídeos, análises, créditos, planos)
create extension if not exists pgcrypto;

-- ===== Configuração (editável no backend, sem alterar o app) =====
create table public.plans (
  code text primary key,
  name text not null,
  monthly_credits int not null check (monthly_credits >= 0),
  max_video_mb int not null check (max_video_mb > 0),
  max_video_seconds int not null check (max_video_seconds > 0),
  active boolean not null default true
);

create table public.analysis_costs (
  analysis_type text primary key,
  credits int not null check (credits > 0)
);

-- VALORES DE DEMONSTRAÇÃO: ajuste antes de produção.
insert into public.plans values
  ('free', 'Gratuito', 2, 200, 300, true),
  ('pro', 'Pro', 20, 500, 900, true),
  ('day_use', 'Day Use (24h)', 5, 500, 900, true);
insert into public.analysis_costs values ('full', 1);

-- ===== Perfis =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  skill_level text check (skill_level in ('iniciante','intermediario','avancado')),
  dominant_hand text check (dominant_hand in ('destro','canhoto')),
  playing_experience text check (playing_experience in ('menos_1_ano','1_3_anos','3_5_anos','mais_5_anos')),
  training_goals text[] not null default '{}',
  preferences jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ===== Créditos =====
create table public.credit_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  available_credits int not null default 0 check (available_credits >= 0),
  reserved_credits int not null default 0 check (reserved_credits >= 0),
  updated_at timestamptz not null default now()
);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount int not null,
  transaction_type text not null check (transaction_type in ('grant','reserve','consume','refund')),
  status text not null default 'posted',
  reference_id uuid,
  idempotency_key text not null unique,
  description text,
  created_at timestamptz not null default now()
);
create index on public.credit_transactions (user_id, created_at desc);

-- ===== Vídeos e análises =====
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_key text not null unique,
  original_filename text,
  mime_type text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  duration_seconds numeric,
  upload_status text not null default 'pending' check (upload_status in ('pending','uploaded','failed','deleted')),
  retention_expires_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.videos (retention_expires_at) where deleted_at is null;

create table public.analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id uuid references public.videos(id) on delete set null,
  title text not null,
  analysis_type text not null references public.analysis_costs(analysis_type),
  status text not null default 'awaiting_upload'
    check (status in ('awaiting_upload','queued','processing','completed','failed','cancelled')),
  progress int not null default 0 check (progress between 0 and 100),
  idempotency_key text not null,
  reserved_credits int not null check (reserved_credits >= 0),
  credit_state text not null default 'reserved' check (credit_state in ('reserved','consumed','refunded')),
  error_code text,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index on public.analysis_jobs (user_id, created_at desc);
create index on public.analysis_jobs (status) where status in ('queued','processing');

create table public.analysis_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  analysis_job_id uuid not null unique references public.analysis_jobs(id) on delete cascade,
  summary text,
  strengths jsonb not null default '[]',
  improvement_areas jsonb not null default '[]',
  technical_findings jsonb not null default '[]',
  tactical_findings jsonb not null default '[]',
  exercises jsonb not null default '[]',
  -- cada métrica: {"value":..,"status":"calculated"|"unavailable","confidence":0..1,"evidence_timestamps":[..]}
  metrics jsonb not null default '{}',
  confidence_notes jsonb not null default '[]',
  model_version text,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_code text not null references public.plans(code),
  provider text not null,
  provider_customer_id text,
  provider_subscription_id text,
  status text not null,
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.subscriptions (user_id, status);

-- ===== RLS =====
alter table public.plans enable row level security;
alter table public.analysis_costs enable row level security;
alter table public.profiles enable row level security;
alter table public.credit_accounts enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.videos enable row level security;
alter table public.analysis_jobs enable row level security;
alter table public.analysis_results enable row level security;
alter table public.subscriptions enable row level security;

create policy plans_read on public.plans for select to authenticated using (active);
create policy costs_read on public.analysis_costs for select to authenticated using (true);
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy credit_accounts_select on public.credit_accounts for select to authenticated using (user_id = auth.uid());
create policy credit_tx_select on public.credit_transactions for select to authenticated using (user_id = auth.uid());
create policy videos_select on public.videos for select to authenticated using (user_id = auth.uid());
create policy jobs_select on public.analysis_jobs for select to authenticated using (user_id = auth.uid());
create policy results_select on public.analysis_results for select to authenticated using (user_id = auth.uid());
create policy subs_select on public.subscriptions for select to authenticated using (user_id = auth.uid());
-- Sem policies de escrita em credit_*, videos, analysis_*, subscriptions: só o servidor (service_role) escreve.

-- ===== Novo usuário: perfil + conta de créditos =====
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_credits int;
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  select monthly_credits into v_credits from public.plans where code = 'free';
  insert into public.credit_accounts (user_id, available_credits) values (new.id, coalesce(v_credits, 0));
  insert into public.credit_transactions (user_id, amount, transaction_type, idempotency_key, description)
  values (new.id, coalesce(v_credits, 0), 'grant', 'signup:' || new.id, 'Créditos do plano gratuito');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===== Reserva atômica e idempotente =====
create or replace function public.create_analysis_job(
  p_user uuid, p_key text, p_type text, p_title text, p_filename text,
  p_mime text, p_size bigint, p_duration numeric, p_storage_key text
) returns table (job_id uuid, video_id uuid, duplicated boolean)
language plpgsql security definer set search_path = public as $$
declare v_cost int; v_acc public.credit_accounts; v_video uuid; v_job uuid; v_existing public.analysis_jobs;
begin
  select * into v_existing from analysis_jobs where user_id = p_user and idempotency_key = p_key;
  if found then
    return query select v_existing.id, v_existing.video_id, true; return;
  end if;

  select credits into v_cost from analysis_costs where analysis_type = p_type;
  if v_cost is null then raise exception 'invalid_analysis_type'; end if;

  select * into v_acc from credit_accounts where user_id = p_user for update;
  if not found or v_acc.available_credits < v_cost then raise exception 'insufficient_credits'; end if;

  insert into videos (user_id, storage_key, original_filename, mime_type, file_size_bytes, duration_seconds)
  values (p_user, p_storage_key, p_filename, p_mime, p_size, p_duration) returning id into v_video;

  insert into analysis_jobs (user_id, video_id, title, analysis_type, idempotency_key, reserved_credits)
  values (p_user, v_video, p_title, p_type, p_key, v_cost) returning id into v_job;

  update credit_accounts
     set available_credits = available_credits - v_cost,
         reserved_credits = reserved_credits + v_cost, updated_at = now()
   where user_id = p_user;

  insert into credit_transactions (user_id, amount, transaction_type, reference_id, idempotency_key, description)
  values (p_user, -v_cost, 'reserve', v_job, 'reserve:' || p_key, 'Reserva para análise');

  return query select v_job, v_video, false;
end $$;

-- ===== Liquidação: consome ou devolve a reserva (idempotente) =====
create or replace function public.settle_analysis_job(p_job uuid, p_outcome text)
returns void language plpgsql security definer set search_path = public as $$
declare j public.analysis_jobs;
begin
  if p_outcome not in ('consume','refund') then raise exception 'invalid_outcome'; end if;
  select * into j from analysis_jobs where id = p_job for update;
  if not found or j.credit_state <> 'reserved' then return; end if;

  perform 1 from credit_accounts where user_id = j.user_id for update;
  if p_outcome = 'consume' then
    update credit_accounts set reserved_credits = reserved_credits - j.reserved_credits, updated_at = now()
     where user_id = j.user_id;
    insert into credit_transactions (user_id, amount, transaction_type, reference_id, idempotency_key, description)
    values (j.user_id, 0, 'consume', j.id, 'consume:' || j.id, 'Análise concluída');
    update analysis_jobs set credit_state = 'consumed' where id = j.id;
  else
    update credit_accounts
       set reserved_credits = reserved_credits - j.reserved_credits,
           available_credits = available_credits + j.reserved_credits, updated_at = now()
     where user_id = j.user_id;
    insert into credit_transactions (user_id, amount, transaction_type, reference_id, idempotency_key, description)
    values (j.user_id, j.reserved_credits, 'refund', j.id, 'refund:' || j.id, 'Devolução por falha técnica ou cancelamento');
    update analysis_jobs set credit_state = 'refunded' where id = j.id;
  end if;
end $$;

revoke all on function public.create_analysis_job(uuid,text,text,text,text,text,bigint,numeric,text) from public, anon, authenticated;
revoke all on function public.settle_analysis_job(uuid,text) from public, anon, authenticated;
grant execute on function public.create_analysis_job(uuid,text,text,text,text,text,bigint,numeric,text) to service_role;
grant execute on function public.settle_analysis_job(uuid,text) to service_role;
