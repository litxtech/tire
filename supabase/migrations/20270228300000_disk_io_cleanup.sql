-- 2026-12-22 01:40 UTC — Disk/IO temizliği (kullanıcı onayıyla, silme işlemleri dahil).
-- Bağlam: Supabase ücretsiz plan "Disk IO Budget" uyarısı verdi. Kota (75 MB / ~1 GB)
-- dolu değildi; asıl israf BLOAT ve biriken çöp satırlardı. Canlı sonuç:
--   * creator_performance_daily: 11 MB → 80 kB (12 satır için 11 MB ölü sürüm)
--   * user_presence            : 136 kB → 88 kB
--   * cron.job_run_details     : 12.943 → 6.683 satır (6.260 eski koşum kaydı silindi)
--   * push_queue               : 1.446 → 1.131 satır (315 terminal kayıt silindi)
--   * auth.audit_log_entries   : 0 satır silindi (proje 12 günlük, 180 günden eski yok)
--   * veritabanı toplam        : 75 MB → 65 MB

-- 1) Bloat'ı fiziksel küçült (tablo başına kısa süreli ACCESS EXCLUSIVE; 12/1 satır).
vacuum full analyze public.creator_performance_daily;
vacuum full analyze public.user_presence;

-- 2) Sık yazılan tablolarda istatistik + sayfa içi geri kazanım (kilitsiz, akışı kesmez).
vacuum analyze public.push_queue;
vacuum analyze public.notifications;
vacuum analyze public.messages;

-- 3) Çöp satırlar.
delete from cron.job_run_details where start_time < now() - interval '3 days';
delete from public.push_queue
 where status in ('sent','failed','skipped')
   and created_at < now() - interval '2 days';

-- 4) Birikmesin: pg_cron koşum kayıtları her gece 04:00'da süpürülür (iş 18).
select cron.schedule('job_run_details_purge','0 4 * * *',
  'delete from cron.job_run_details where start_time < now() - interval ''3 days''');

-- Not: public.visitor_events (12 MB / 41.424 satır, web analitik geçmişi) ürün kararı
-- olduğu için silinmedi; onay gelirse 30 günden eski satırlar süpürülüp aynı şekilde
-- otomatik işe bağlanır.
