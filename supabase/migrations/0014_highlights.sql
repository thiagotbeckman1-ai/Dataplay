-- Vídeo de melhores momentos para compartilhar. Só metadados no banco; o arquivo fica no Storage (bucket privado).
create table public.highlight_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  analysis_job_id uuid not null references public.analysis_jobs(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','processing','completed','failed')),
  blur_others boolean not null default true,
  moments jsonb not null default '[]',
  privacy jsonb not null default '{}',
  storage_key text,
  size_bytes bigint,
  duration_seconds numeric,
  attempts int not null default 0,
  locked_at timestamptz,
  error_code text,
  error_message text,
  requested_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz,
  unique (analysis_job_id)
);
create index on public.highlight_videos (status, requested_at);
alter table public.highlight_videos enable row level security;
create policy hl_select on public.highlight_videos for select to authenticated using (user_id = auth.uid());
grant select on public.highlight_videos to authenticated;
grant all on public.highlight_videos to service_role;

-- Worker: pega o próximo pedido (ou um preso há muito tempo), até 2 tentativas.
create or replace function public.claim_highlight(p_worker text, p_stale_seconds int default 900, p_max_attempts int default 2)
returns setof public.highlight_videos language plpgsql security definer set search_path = public as $$
declare r public.highlight_videos;
begin
  select * into r from highlight_videos
   where (status = 'queued' or (status = 'processing' and locked_at < now() - make_interval(secs => p_stale_seconds)))
     and attempts < p_max_attempts
   order by requested_at for update skip locked limit 1;
  if not found then return; end if;
  update highlight_videos set status = 'processing', attempts = attempts + 1, locked_at = now(), error_code = null, error_message = null
   where id = r.id returning * into r;
  return next r;
end $$;
revoke all on function public.claim_highlight(text,int,int) from public, anon, authenticated;
grant execute on function public.claim_highlight(text,int,int) to service_role;

-- Pedidos que estouraram as tentativas viram "failed".
create or replace function public.sweep_highlights() returns int language sql security definer set search_path = public as $$
  with u as (update highlight_videos set status = 'failed', error_code = coalesce(error_code, 'timeout'), error_message = coalesce(error_message, 'O vídeo não pôde ser gerado.'), locked_at = null
    where status = 'processing' and attempts >= 2 and locked_at < now() - interval '15 minutes' returning 1)
  select count(*)::int from u
$$;
revoke all on function public.sweep_highlights() from public, anon, authenticated;
grant execute on function public.sweep_highlights() to service_role;
