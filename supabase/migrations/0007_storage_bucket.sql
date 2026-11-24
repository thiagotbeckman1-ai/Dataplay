-- DataPlay 0007: armazenamento de vídeos e fotos no Supabase Storage (substitui o Cloudflare R2)
-- Bucket PRIVADO. Não criamos policies em storage.objects de propósito: com RLS ativo e sem policy,
-- anon e authenticated não leem nem gravam nada. Upload e download passam por URLs assinadas
-- emitidas pelas Edge Functions e pelo worker (service role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dataplay', 'dataplay', false, 524288000,
        array['video/mp4','video/quicktime','video/x-m4v','image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
