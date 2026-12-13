-- DataPlay 0027: chamados de suporte (botão "Suporte" do app), respondidos pelo Painel GTS (função "admin").
create table public.support_tickets (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  email text,
  message text not null check (char_length(message) between 3 and 4000),
  page text check (page is null or char_length(page) <= 200),
  status text not null default 'aberto' check (status in ('aberto', 'resolvido')),
  reply text check (reply is null or char_length(reply) <= 4000),
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index support_tickets_user_idx on public.support_tickets (user_id, created_at desc);
create index support_tickets_status_idx on public.support_tickets (status, created_at desc);

alter table public.support_tickets enable row level security;
-- O usuário só vê e abre os próprios chamados; resposta e status só mudam pelo painel (service role).
create policy support_tickets_select_own on public.support_tickets for select to authenticated using (user_id = (select auth.uid()));
create policy support_tickets_insert_own on public.support_tickets for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'aberto' and reply is null and replied_at is null);
grant select, insert (message, page) on public.support_tickets to authenticated;
grant all on public.support_tickets to service_role;

-- Preenche o e-mail a partir da conta (o app não escolhe) e limita abuso: no máximo 10 chamados por usuário em 24 horas.
create or replace function public.support_tickets_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.support_tickets where user_id = new.user_id and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Muitos chamados em pouco tempo. Tente de novo amanhã.' using errcode = 'P0001';
  end if;
  new.email := (select email from auth.users where id = new.user_id);
  return new;
end $$;
revoke all on function public.support_tickets_rate_limit() from public, anon, authenticated;
create trigger support_tickets_rate_limit before insert on public.support_tickets
  for each row execute function public.support_tickets_rate_limit();

-- Avisos de resposta: o tipo "support_reply" aparece no sino e vira notificação no celular.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('analysis_completed', 'analysis_failed', 'credits_low', 'system', 'support_reply'));
