-- Pro plan (Small compute: ~174 MB/s baseline disk IO, 90 direct / 400 pooler connections)
-- Free-plan Disk IO "idarelik" adımlarını geri alır.
-- 2026-12-22 21:5x UTC, Management API ile uygulandı.

-- 1) Duraklatılan pg_cron işleri yeniden aktif (ödül/acente servisi taramaları)
select cron.alter_job(job_id := 13, active := true);   -- star_jobs      */5
select cron.alter_job(job_id := 14, active := true);   -- referral_jobs  */5
select cron.alter_job(job_id := 15, active := true);   -- agency_jobs    */10
select cron.alter_job(job_id := 16, active := true);   -- wealth_jobs    */15

-- 2) Cadence eski (hızlı) hâline döner
select cron.alter_job(job_id := 11, schedule := '*/2 * * * *');   -- user_email_scheduled_dispatch (*/5 -> */2)
select cron.alter_job(job_id := 12, schedule := '*/2 * * * *');   -- vip_expirations               (*/10 -> */2)
select cron.alter_job(job_id := 17, schedule := '*/30 * * * *');  -- push_queue_purge              (hourly -> */30)

-- 3) Free-plan guardrail'leri rahatlat (paylaşımlı Nano için sıkılaştırılmıştı)
alter role authenticated set statement_timeout = '8s';            -- 6s -> 8s
alter role authenticator set statement_timeout = '8s';            -- 6s -> 8s
alter database postgres set idle_in_transaction_session_timeout = '60s';  -- 15s -> 60s
alter role authenticator set idle_in_transaction_session_timeout = '30s'; -- 15s -> 30s (rol seviyesi DB seviyesini ezer)
-- lock_timeout'ler (2s/3s) bilinçli olarak korundu: kilit yığılmasını hâlâ erken keser.
-- Not: rol/DB seviyesi GUC'ler yalnızca YENİ oturumlara uygulanır; mevcut PostgREST/Supavisor
-- oturumları bir sonraki proje restart'ına kadar 6s/15s değerlerinde kalır.
