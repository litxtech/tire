-- Hikâye video süresini 3 dakikaya (180 sn) çıkarır.
-- Şema sınırı 5–300 sn olduğundan kısıt değişmez; hem varsayılan hem de
-- mevcut tek satırlık ayar güncellenir. İstemci süre sınırını bu ayardan
-- (story_client_settings) okur, story_create da aynı satırı doğrular.
begin;

alter table public.story_settings
  alter column max_video_seconds set default 180;

update public.story_settings
set max_video_seconds = 180,
    updated_at = now()
where id = 1;

notify pgrst, 'reload schema';

commit;
