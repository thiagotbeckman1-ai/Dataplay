-- DataPlay 0026: o recurso "vídeo para redes" (melhores momentos, estilos e narradores) foi retirado.
-- Aplicar DEPOIS de publicar o worker e as funções sem esse recurso (eles não usam mais nada daqui).
-- Os arquivos em highlights/<usuário>/ no Storage são apagados pelo worker ao iniciar.
drop function if exists public.claim_highlight(text, int, int);
drop function if exists public.sweep_highlights();
drop function if exists public.short_current_ref(uuid);
drop table if exists public.short_style_choices;
drop table if exists public.highlight_videos;
