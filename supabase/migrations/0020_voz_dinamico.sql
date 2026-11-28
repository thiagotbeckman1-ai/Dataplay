alter table public.highlight_videos drop constraint if exists highlight_videos_voice_check;
alter table public.short_style_choices drop constraint if exists short_style_choices_voice_check;
alter table public.highlight_videos add constraint highlight_videos_voice_check check (voice in ('atlas','orion','helios','dinamico','sem_voz'));
alter table public.short_style_choices add constraint short_style_choices_voice_check check (voice in ('atlas','orion','helios','dinamico','sem_voz'));
