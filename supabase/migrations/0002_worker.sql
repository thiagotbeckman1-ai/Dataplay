-- DataPlay: fila de processamento (claim com SKIP LOCKED, retentativas, conclusão e falha com crédito)
alter table public.analysis_jobs
  add column attempts int not null default 0,
  add column locked_at timestamptz,
  add column locked_by text;

-- Falha: reenfileira se for recuperável e ainda houver tentativas; senão marca falha e devolve o crédito.
create or replace function public.fail_analysis_job(p_job uuid, p_code text, p_message text, p_retryable boolean, p_max_attempts int default 3)
returns void language plpgsql security definer set search_path = public as $$
declare j public.analysis_jobs;
begin
  select * into j from analysis_jobs where id = p_job for update;
  if not found or j.status not in ('processing','queued') then return; end if;
  if p_retryable and j.attempts < p_max_attempts then
    update analysis_jobs set status = 'queued', locked_at = null, locked_by = null,
           error_code = p_code, error_message = left(p_message, 300) where id = p_job;
  else
    update analysis_jobs set status = 'failed', completed_at = now(), locked_at = null,
           error_code = p_code, error_message = left(p_message, 300) where id = p_job;
    perform settle_analysis_job(p_job, 'refund');
  end if;
end $$;

-- Pega a próxima análise (um worker por vez por linha). Recupera jobs abandonados.
create or replace function public.claim_analysis_job(p_worker text, p_stale_seconds int default 900, p_max_attempts int default 3)
returns setof public.analysis_jobs language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  for v_id in
    select id from analysis_jobs
     where status = 'processing' and attempts >= p_max_attempts
       and locked_at < now() - make_interval(secs => p_stale_seconds)
  loop
    perform fail_analysis_job(v_id, 'worker_timeout', 'Tempo de processamento excedido', false, p_max_attempts);
  end loop;

  select id into v_id from analysis_jobs
   where attempts < p_max_attempts
     and (status = 'queued' or (status = 'processing' and locked_at < now() - make_interval(secs => p_stale_seconds)))
   order by created_at
   for update skip locked limit 1;
  if v_id is null then return; end if;

  return query
    update analysis_jobs
       set status = 'processing', attempts = attempts + 1, locked_at = now(), locked_by = p_worker,
           started_at = coalesce(started_at, now()), progress = greatest(progress, 1)
     where id = v_id returning *;
end $$;

-- Conclusão atômica: grava resultado, fecha o job e consome o crédito reservado.
create or replace function public.complete_analysis_job(p_job uuid, p_result jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare j public.analysis_jobs;
begin
  select * into j from analysis_jobs where id = p_job for update;
  if not found or j.status <> 'processing' then raise exception 'job_not_processing'; end if;

  insert into analysis_results (user_id, analysis_job_id, summary, strengths, improvement_areas,
    technical_findings, tactical_findings, exercises, metrics, confidence_notes, model_version)
  values (j.user_id, p_job, p_result->>'summary',
    coalesce(p_result->'strengths', '[]'), coalesce(p_result->'improvement_areas', '[]'),
    coalesce(p_result->'technical_findings', '[]'), coalesce(p_result->'tactical_findings', '[]'),
    coalesce(p_result->'exercises', '[]'), coalesce(p_result->'metrics', '{}'),
    coalesce(p_result->'confidence_notes', '[]'), p_result->>'model_version');

  update analysis_jobs set status = 'completed', progress = 100, completed_at = now(),
         locked_at = null, error_code = null, error_message = null where id = p_job;
  perform settle_analysis_job(p_job, 'consume');
end $$;

-- Envios que nunca terminaram: cancela e devolve o crédito.
create or replace function public.sweep_stale_uploads(p_minutes int default 60)
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id, video_id from analysis_jobs
            where status = 'awaiting_upload' and created_at < now() - make_interval(mins => p_minutes)
            for update skip locked
  loop
    update analysis_jobs set status = 'cancelled', completed_at = now(), error_code = 'upload_timeout' where id = r.id;
    update videos set upload_status = 'failed' where id = r.video_id;
    perform settle_analysis_job(r.id, 'refund');
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.fail_analysis_job(uuid,text,text,boolean,int) from public, anon, authenticated;
revoke all on function public.claim_analysis_job(text,int,int) from public, anon, authenticated;
revoke all on function public.complete_analysis_job(uuid,jsonb) from public, anon, authenticated;
revoke all on function public.sweep_stale_uploads(int) from public, anon, authenticated;
grant execute on function public.fail_analysis_job(uuid,text,text,boolean,int) to service_role;
grant execute on function public.claim_analysis_job(text,int,int) to service_role;
grant execute on function public.complete_analysis_job(uuid,jsonb) to service_role;
grant execute on function public.sweep_stale_uploads(int) to service_role;
