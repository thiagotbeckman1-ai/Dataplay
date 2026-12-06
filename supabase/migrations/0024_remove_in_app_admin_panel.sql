-- DataPlay 0024: o painel administrativo dentro do app foi retirado; a gestão é feita só pelo Painel GTS
-- (função Edge "admin", que valida ADMIN_EMAILS ou a tabela public.admins).
-- Remove as funções RPC que só o painel antigo usava (também somem os avisos do advisor de segurança sobre elas).
-- A tabela public.admins continua: é usada pela função "admin" (Painel GTS) e pela exceção de estilo/narrador (short-style).
drop function if exists public.admin_overview();
drop function if exists public.admin_funnel(int);
drop function if exists public.admin_signups_daily(int);
drop function if exists public.admin_plan_breakdown();
drop function if exists public.admin_user_list(text, int, int);
drop function if exists public.admin_usage_daily(int);
drop function if exists public.is_admin();
drop function if exists public._require_admin();
drop function if exists public._mask_email(text);
