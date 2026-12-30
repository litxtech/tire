-- 20270428000000_daily_task_v2_enum.sql
-- Günlük görev sistemi v2: görev koşuluna dört yeni tür eklenir.
--
-- İstek (2026-12-29): günlük görev seti şu beş görevden oluşsın —
--   günün ilk girişi 10 coin, günün ilk mesajı 5 coin, bir story paylaş 5 coin,
--   yorum yap 5 coin, gönderi beğen 5 coin.
--
-- Giriş koşulu (login_day) zaten mevcut; mesaj / hikâye / yorum / beğeni
-- koşulları task_condition enum'ında yoktur ve sunucu tarafında yeni dallar
-- olmadan ilerleme ölçülemez.
--
-- Bu migration YALNIZCA enum'u genişletir. PostgreSQL kuralı gereği bir enum
-- değeri eklendiği transaction içinde kullanılamaz, bu yüzden ilerleme
-- fonksiyonu ayrı bir migration'da (20270428000001) yazılır.
begin;

alter type public.task_condition add value if not exists 'first_message';
alter type public.task_condition add value if not exists 'story_share';
alter type public.task_condition add value if not exists 'feed_comment';
alter type public.task_condition add value if not exists 'feed_like';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270428000000', 'daily_task_v2_enum')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
