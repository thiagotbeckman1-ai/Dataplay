-- As vozes agora são três narradores reais (Atlas, Orion, Helios) ou sem voz.
alter table public.highlight_videos drop constraint if exists highlight_videos_voice_check;
alter table public.short_style_choices drop constraint if exists short_style_choices_voice_check;
update public.highlight_videos set voice = 'atlas' where voice in ('masculina','feminina');
update public.short_style_choices set voice = 'atlas' where voice in ('masculina','feminina');
alter table public.highlight_videos alter column voice set default 'atlas';
alter table public.highlight_videos add constraint highlight_videos_voice_check check (voice in ('atlas','orion','helios','sem_voz'));
alter table public.short_style_choices add constraint short_style_choices_voice_check check (voice in ('atlas','orion','helios','sem_voz'));
