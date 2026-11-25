-- DataPlay 0012: raquete identificada automaticamente pela foto; formato/equilíbrio podem ficar desconhecidos
alter table public.racket_profiles alter column shape drop not null, alter column balance drop not null;
