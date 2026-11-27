-- Padroniza (só estética) os nomes que vieram do arquivo de vídeo ("ScreenRecording_...", "IMG_1234") para "Análise 1, 2, 3...".
-- Títulos escritos pelo usuário (ex.: "Jogo 1") ficam como estão. A numeração continua depois do maior "Análise N" que o usuário já tem.
with filelike as (
  select id, user_id, row_number() over (partition by user_id order by created_at) as rn
  from public.analysis_jobs
  where title ~* '^(screenrecording|screen recording|whatsapp|img_|vid_|mov_|pxl_|dsc)' or (title !~ '\s' and title ~ '[0-9]' and char_length(title) >= 8)
), base as (
  select user_id, coalesce(max((regexp_match(title, '^Análise (\d+)$'))[1]::int), 0) as mx from public.analysis_jobs group by user_id
)
update public.analysis_jobs j set title = 'Análise ' || (b.mx + f.rn)
from filelike f join base b on b.user_id = f.user_id where j.id = f.id;
