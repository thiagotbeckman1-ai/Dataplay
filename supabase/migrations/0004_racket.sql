-- DataPlay: raquete (cadastro, identificação por foto confirmada pelo usuário, avaliação e catálogo verificado)
create table public.racket_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  brand text not null check (length(brand) between 1 and 60),
  model text not null check (length(model) between 1 and 60),
  weight_grams int check (weight_grams between 200 and 500),
  shape text not null check (shape in ('redonda','gota','diamante')),
  balance text not null check (balance in ('baixo','medio','alto')),
  specifications jsonb not null default '{}',
  preferences jsonb not null default '{}',
  image_storage_key text,
  identification jsonb,   -- {source:'ai'|'manual', confidence, confirmed:true}
  evaluation jsonb,       -- {score, reasons[], alternatives[], level_used}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.racket_profiles (user_id, created_at desc);

-- Catálogo curado por você (service role). Fica vazio até ser preenchido com dados verificados.
create table public.racket_catalog (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  shape text not null check (shape in ('redonda','gota','diamante')),
  balance text not null check (balance in ('baixo','medio','alto')),
  weight_grams int check (weight_grams between 200 and 500),
  source_note text,
  active boolean not null default true,
  unique (brand, model)
);

-- Controle de custo das identificações por foto (limite diário aplicado pela função).
create table public.racket_identifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.racket_identifications (user_id, created_at desc);

alter table public.racket_profiles enable row level security;
alter table public.racket_catalog enable row level security;
alter table public.racket_identifications enable row level security;
create policy racket_select on public.racket_profiles for select to authenticated using (user_id = auth.uid());
create policy catalog_select on public.racket_catalog for select to authenticated using (active);
-- Escrita em racket_profiles só pela função racket-save (service role), que valida e avalia no servidor.
