-- Metas, plano de treino com check-in e lembretes.
create table public.athlete_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('skill_share','zone_rede','zone_fundo')),
  skill text check (skill in ('saque','devolucao','voleio','smash','defesa','posicionamento','deslocamento')),
  target int not null check (target between 1 and 100),
  baseline int check (baseline between 0 and 100),
  created_at timestamptz not null default now(),
  achieved_at timestamptz,
  check ((kind = 'skill_share') = (skill is not null))
);
create index athlete_goals_user_idx on public.athlete_goals (user_id, created_at desc);

create table public.training_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_job uuid references public.analysis_jobs(id) on delete set null,
  title text not null check (char_length(title) between 1 and 80),
  sessions_per_week smallint not null check (sessions_per_week between 1 and 7),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 8),
  remind boolean not null default true,
  status text not null default 'active' check (status in ('active','archived')),
  last_reminder_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index training_plans_one_active on public.training_plans (user_id) where status = 'active';

create table public.training_checkins (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.training_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  done_at timestamptz not null default now(),
  items_done jsonb not null default '[]' check (jsonb_typeof(items_done) = 'array'),
  difficulty smallint check (difficulty between 1 and 5),
  note text check (char_length(note) <= 300)
);
create index training_checkins_plan_idx on public.training_checkins (plan_id, done_at desc);

alter table public.athlete_goals enable row level security;
alter table public.training_plans enable row level security;
alter table public.training_checkins enable row level security;
create policy goals_own on public.athlete_goals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy plans_own on public.training_plans for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy checkins_own on public.training_checkins for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.training_plans p where p.id = plan_id and p.user_id = auth.uid()));

grant select, insert, update, delete on public.athlete_goals, public.training_plans, public.training_checkins to authenticated;
grant all on public.athlete_goals, public.training_plans, public.training_checkins to service_role;

-- No máximo 3 metas em aberto por usuário.
create or replace function public.limit_open_goals() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.athlete_goals where user_id = new.user_id and achieved_at is null) >= 3 then
    raise exception 'goal_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger athlete_goals_limit before insert on public.athlete_goals for each row execute function public.limit_open_goals();

-- Lembretes: roda de hora em hora pelo worker; só age às 18h (Brasília), no máximo um a cada 20 h e só se o ritmo da semana estiver atrasado.
create or replace function public.plan_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; local_now timestamp := (now() at time zone 'America/Sao_Paulo'); wk timestamptz; dow int; done int; nextitem text; missing int;
begin
  if extract(hour from local_now) <> 18 then return 0; end if;
  dow := extract(isodow from local_now)::int;                       -- 1 = segunda ... 7 = domingo
  wk := date_trunc('week', local_now) at time zone 'America/Sao_Paulo';
  for r in select id, user_id, sessions_per_week, items from training_plans
            where status = 'active' and remind and (last_reminder_at is null or last_reminder_at < now() - interval '20 hours') loop
    select count(*) into done from training_checkins where plan_id = r.id and done_at >= wk;
    if done < floor(r.sessions_per_week * dow / 7.0) then
      missing := r.sessions_per_week - done;
      nextitem := coalesce(r.items -> 0 ->> 'text', 'seu treino');
      insert into notifications (user_id, kind, title, body, url)
      values (r.user_id, 'system', 'Hora do treino', format('Faltam %s treino(s) esta semana. Sugestão: %s', missing, left(nextitem, 90)), '/training');
      update training_plans set last_reminder_at = now() where id = r.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.plan_reminders() from public, anon, authenticated;
grant execute on function public.plan_reminders() to service_role;
