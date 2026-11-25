-- DataPlay 0009: privilégios de tabela para as roles da API
-- Este projeto não concede privilégios por padrão: sem GRANT, nem o RLS chega a ser avaliado
-- (o app mostrava saldo "–" e o perfil não carregava/salvava).
-- Servidor (Edge Functions e worker)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Usuário logado: somente o que as policies de RLS já restringem à própria linha
grant usage on schema public to authenticated;
grant select on public.plans, public.analysis_costs, public.racket_catalog to authenticated;
grant select on public.profiles, public.credit_accounts, public.credit_transactions, public.videos,
  public.analysis_jobs, public.analysis_results, public.subscriptions, public.ai_conversations,
  public.ai_messages, public.coach_usage, public.racket_profiles, public.notifications, public.push_subscriptions to authenticated;
grant update (display_name, skill_level, dominant_hand, playing_experience, training_goals, preferences, updated_at) on public.profiles to authenticated;
grant delete on public.ai_conversations to authenticated;
grant insert, delete on public.push_subscriptions to authenticated;
-- notifications: update só da coluna read_at (já concedido na 0006)
