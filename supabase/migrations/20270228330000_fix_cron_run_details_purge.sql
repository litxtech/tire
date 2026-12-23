-- pg_cron job 18 (job_run_details_purge) komut metni bozuk kaydedilmişti:
--   delete from cron.job_run_details where start_time < now() - interval ''3 days''
-- çift tek-tırnak kaçışı PostgreSQL'e ulaştığı için iş 2026-12-22 04:00 UTC'te
-- "ERROR: syntax error at or near \"3\"" ile failed oldu (tablo büyümeye devam ediyordu).
-- Komut dollar-quote ile düzgün hâline çevrilir; schedule (0 4 * * *) ve active değişmez.

select cron.alter_job(
  job_id   := 18,
  command  := $cmd$delete from cron.job_run_details where start_time < now() - interval '3 days'$cmd$
);
