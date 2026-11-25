-- DataPlay 0010: perfil esportivo ampliado (corpo, jogo, lesões) com consentimento para dados de saúde
alter table public.profiles
  add column birth_year int check (birth_year between 1930 and 2020),
  add column height_cm int check (height_cm between 120 and 230),
  add column weight_kg int check (weight_kg between 30 and 200),
  add column play_position text check (play_position in ('direita','esquerda','ambos')),
  add column play_style text check (play_style in ('ofensivo','defensivo','equilibrado')),
  add column play_frequency text check (play_frequency in ('ocasional','1_2_semana','3_4_semana','5_mais_semana')),
  add column competition_level text check (competition_level in ('recreativo','torneios_locais','competitivo')),
  add column injuries text[] not null default '{}' check (injuries <@ array['punho','cotovelo','ombro','braco','mao_dedos','tornozelo','joelho','coxa_panturrilha','quadril','lombar','pescoco_cervical','outra']),
  add column injury_status text check (injury_status in ('sem_lesao','recuperada','em_tratamento','dor_recorrente')),
  add column injury_notes text check (length(injury_notes) <= 500),
  add column health_consent_at timestamptz;  -- sem consentimento, lesões não são enviadas à IA

grant update (birth_year, height_cm, weight_kg, play_position, play_style, play_frequency, competition_level,
  injuries, injury_status, injury_notes, health_consent_at) on public.profiles to authenticated;
