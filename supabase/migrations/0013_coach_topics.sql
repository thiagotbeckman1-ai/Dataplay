-- Temas das perguntas do treinador (classificação por palavras-chave, sem custo de IA).
create or replace function public.coach_classify(q text) returns text
language sql immutable as $$
  select case
    when q ~* '(raquete|raquetes|encordo|equil[ií]brio|formato)' then 'Raquete'
    when q ~* '(les[aã]o|lesion|dor |dores|punho|cotovelo|ombro|tornozelo|joelho|aquec|alongamento|recupera)' then 'Lesões e prevenção'
    when q ~* '(saque|sacar|servi[cç]o)' then 'Saque'
    when q ~* '(smash|voleio|devolu|backhand|forehand|golpe|bola alta|bloqueio|slice|t[eé]cnica|empunhadura|pegada)' then 'Técnica e golpes'
    when q ~* '(posicion|movimenta|deslocamento|rede|fundo|cobertura|t[aá]tic|estrat[eé]gia|dupla|parceir|jogada)' then 'Tática e posicionamento'
    when q ~* '(treino|exerc[ií]cio|f[ií]sic|resist[eê]ncia|for[cç]a|velocidade|agilidade|cardio|prepara)' then 'Treino e físico'
    when q ~* '(an[aá]lise|v[ií]deo|resultado|nota|pontua|mapa de calor|dist[aâ]ncia|evolu)' then 'Minhas análises'
    when q ~* '(mental|nervos|press[aã]o|confian[cç]a|foco|ansied)' then 'Mental'
    else 'Outros' end
$$;

create or replace function public.coach_topic_stats(days int default 90)
returns table(topic text, asked bigint, answered bigint)
language sql stable security invoker set search_path = public as $$
  with u as (
    select m.id, m.conversation_id, m.created_at, public.coach_classify(m.content) as topic
    from ai_messages m
    where m.user_id = auth.uid() and m.role = 'user'
      and m.created_at > now() - make_interval(days => least(greatest(days, 1), 365))
  )
  select u.topic, count(*)::bigint,
    count(*) filter (where exists (
      select 1 from ai_messages a where a.conversation_id = u.conversation_id and a.role = 'assistant' and a.created_at > u.created_at
    ))::bigint
  from u group by u.topic order by 2 desc, 1
$$;

grant execute on function public.coach_classify(text) to authenticated;
grant execute on function public.coach_topic_stats(int) to authenticated;
