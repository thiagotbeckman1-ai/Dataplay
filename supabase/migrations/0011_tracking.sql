-- DataPlay 0011: calibração para mapa de calor (4 cantos da quadra + jogador marcado), validada na função create-analysis
alter table public.analysis_jobs add column tracking jsonb;
