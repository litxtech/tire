-- 2026-12-24 — Platformun verdigi gorev coinleri yariya indirildi + gunluk bütçe supabi.
--
-- Neden: son 30 günde gorevlerden dagitilan hediye coin 4.450 (199 + 5 kayit), karsiliginda
-- satin alinan coin 5.350. Yani platform, sattigina yakin miktarda ucretsiz coin veriyor ve
-- gorushmelerin buyuk cogunlugu bu kasadan odeniyor. Günlük/haftalik "platformun verdigi"
-- gorev ödülleri yariya çekildi.
--
-- Kapsam KARARI (bilinçli):
--   * Düsürlenler: daily_* ve weekly_* — kullanicinin hicbir sey yapmadan/uygulamaya girince
--     aldigi platform hediyeleri.
--   * DüsürlenMEyenler: earn_* (davet, hata bildirimi, geri bildirim, instagram) — bunlar
--     emek/karsilik odemesi ve manuel onaydan geciyor; buyume motorunu zayiflatmamak icin
--     bugun oldugu birakildi.
--
-- Etki zamani: claim_task_reward odemeyi gorev satirindaki guncel degerle yapar; tamamlanmis
-- ve odenmis ödüllere dokunulmaz (geriye dönük degisiklik yok).
--
-- Emniyet supabi: daily_budget_coins = max(500, yeni odul x 40). Bugünkü görebilecegi en
-- yuksek günlük hacmin kat kat üstünde; yalnızca yanlış bir giriş veya bot dalgasi olursa
-- ödemeyi durdurur. max_claims_total boş birakildi (tüm zamanlar sayaci oldugu için
-- doldugunda goreyi kalici kapatabilirdi).
--
-- Geri alis: ayni dosyadaki eski degerler yorum satiri olarak asagida duruyor; istenirse
-- tek UPDATE ile geri alinir.
--
-- Eski degerler: daily_login 10, daily_email 15, daily_first_call 20, daily_discover 10,
--   daily_streak 30, daily_profile 25, daily_invite 50, weekly_logins 100,
--   weekly_profiles 80, weekly_first_call 60, weekly_profile 60, weekly_invite 150.

-- ---------------------------------------------------------------------------
-- Günlük görevler
-- ---------------------------------------------------------------------------

update public.tasks
   set reward_coins = greatest(1, reward_coins / 2),
       daily_budget_coins = 500
 where code in (
   'daily_login', 'daily_email', 'daily_first_call', 'daily_discover',
   'daily_streak', 'daily_profile', 'daily_invite'
 );

-- ---------------------------------------------------------------------------
-- Haftalik görevler
-- ---------------------------------------------------------------------------

update public.tasks
   set reward_coins = greatest(1, reward_coins / 2),
       daily_budget_coins = greatest(500, (reward_coins / 2) * 40)
 where code in (
   'weekly_logins', 'weekly_profiles', 'weekly_first_call', 'weekly_profile', 'weekly_invite'
 );

-- earn_* satirlari bu migration'a dahil degildir (yukarida gerekcesi yazili).

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228570000', 'task_reward_rebalance')
on conflict (version) do nothing;
