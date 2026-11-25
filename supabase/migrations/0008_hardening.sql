-- DataPlay 0008: endurecimento apontado pelo advisor de segurança do Supabase
-- Funções de gatilho não devem ser chamáveis via API (rpc); gatilhos continuam funcionando.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.notify_job_status() from public, anon, authenticated;
alter function public._mask_email(text) set search_path = public;
-- save_push_subscription e is_admin: só usuários autenticados (anon já não tem acesso).
revoke execute on function public.save_push_subscription(text,text,text,text) from anon;
revoke execute on function public.is_admin() from anon;
