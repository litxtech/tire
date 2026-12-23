-- Free planda darboğaz azaltma (2026-12-22).
-- Ölçülen kaynaklar (2,93 günlük pg_stat_statements / pg_stat_user_tables):
--   * push_queue: 5.992 tam tablo taraması, expireStaleQueue UPDATE'si tek başına
--     5.966 çağrı / 213 s / 610k blok. Sebebi: Worker'ın her dakikada 3 REST çağrısı
--     (2 PATCH + 1 GET + satır başına claim PATCH'i) ve 'sending' / 'queued'
--     filtrelerini örten indeks olmaması.
--   * pg_cron iş 9 (admin_expire_user_bans) ve 11 (user_email_scheduled_dispatch)
--     her dakika çalışıyor → günde 2.880 DB koşusu, ~3.300 postgres_log satırı.
--   * Worker bakım RPC'leri (vip/star/referral/agency/wealth) yalnızca DB işi
--     yapmasına rağmen HTTP üzerinden ~522 s DB süresi ve ~3.000 havuz checkout'u
--     harcıyor.
-- Bu migration yalnızca fonksiyon/indeks ekler ve pg_cron takvimini değiştirir;
-- tablo DDL'i ve veri geri doldurma (backfill) yoktur, kullanıcı akışı kesilmez.

-- 1) Push kuyruğu için eksik kısmi indeksler -------------------------------
create index if not exists push_queue_sending_idx
  on public.push_queue (next_attempt_at)
  where status = 'sending';

create index if not exists push_queue_queued_created_idx
  on public.push_queue (created_at)
  where status = 'queued';

-- Terminal (sent/failed/skipped) satırlarını sürelere göre süpürmek için.
create index if not exists push_queue_terminal_created_idx
  on public.push_queue (created_at)
  where status in ('sent', 'failed', 'skipped');

-- 2) push_tick: kuyruk başına 3-4 HTTP isteğini tek RPC'ye indirir ----------
--recoverStaleClaims + expireStaleQueue + loadDueQueue + claim PATCH'inin
-- yerini alır; atomik "seç ve claim et" için for update skip locked kullanır.
create or replace function public.push_tick(
  p_limit integer default 6,
  p_dedupe_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit int := greatest(1, least(coalesce(p_limit, 6), 12));
  v_rows jsonb;
begin
  -- Worker çöktüyse "sending"de kalan satırlar geri kuyruğa alınır.
  update public.push_queue
     set status = 'queued',
         last_error = 'stale_claim_recovered',
         next_attempt_at = now()
   where status = 'sending'
     and next_attempt_at <= now();

  -- p_dedupe_key verildiyse tek seferlik gönderimdir; eski kuyruğa dokunulmaz.
  if p_dedupe_key is null then
    -- Sağlayıcı kesintisi sonrası biriken 20 dakikadan eski bildirimler
    -- spam gibi düşer; düşürülür ki yenileri arkada beklemesin.
    update public.push_queue
       set status = 'skipped',
           last_error = 'expired',
           direct_devices = null
     where status = 'queued'
       and created_at < now() - interval '20 minutes';
  end if;

  with picked as (
    select id
      from public.push_queue
     where status = 'queued'
       and next_attempt_at <= now()
       and (p_dedupe_key is null or dedupe_key = p_dedupe_key)
     order by created_at
     limit v_limit
     for update skip locked
  ), claimed as (
    update public.push_queue q
       set status = 'sending',
           next_attempt_at = now() + interval '10 minutes'
      from picked p
     where q.id = p.id
     returning q.id, q.user_id, q.kind, q.dedupe_key, q.payload,
               q.direct_devices, q.attempts, q.created_at
  )
  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'id', c.id,
               'user_id', c.user_id,
               'kind', c.kind,
               'dedupe_key', c.dedupe_key,
               'payload', c.payload,
               'direct_devices', c.direct_devices,
               'attempts', c.attempts,
               'created_at', c.created_at
             )
             order by c.created_at
           ),
           '[]'::jsonb
         )
    into v_rows
    from claimed c;

  return jsonb_build_object('rows', v_rows);
end;
$$;

-- 3) Kuyruk hijyeni: terminal satırlarını sınırlı toplu sil ----------------
create or replace function public.push_queue_purge()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_deleted integer := 0;
begin
  delete from public.push_queue
   where id in (
     select id
       from public.push_queue
      where status in ('sent', 'failed', 'skipped')
        and created_at < now() - interval '2 days'
      limit 1000
   );
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- Yalnızca servis rolü (Cloudflare Worker / pg_cron) çağırsın.
revoke all on function public.push_tick(integer, text) from public, anon, authenticated;
revoke all on function public.push_queue_purge() from public, anon, authenticated;
grant execute on function public.push_tick(integer, text) to service_role;
grant execute on function public.push_queue_purge() to service_role;

-- 4) pg_cron takvimini seyrelt --------------------------------------------
-- Süresi dolan yasakları 5 dakikada bir, zamanlı e-postaları 2 dakikada bir koş.
select cron.alter_job(job_id := 9, schedule := '*/5 * * * *');
select cron.alter_job(job_id := 11, schedule := '*/2 * * * *');

-- Worker'ın HTTP ile koştuğu salt-DB bakım işleri artık veritabanı içinde.
select cron.schedule('vip_expirations', '*/2 * * * *',
  'select public.vip_process_expirations()');
select cron.schedule('star_jobs', '*/5 * * * *',
  'select public.star_run_jobs()');
select cron.schedule('referral_jobs', '*/5 * * * *',
  'select public.run_referral_jobs()');
select cron.schedule('agency_jobs', '*/10 * * * *',
  'select public.agency_release_matured_commissions();
   select public.agency_refresh_creator_performance();');
select cron.schedule('wealth_jobs', '*/15 * * * *',
  'select public.run_weekly_wealth_jobs()');
select cron.schedule('push_queue_purge', '*/30 * * * *',
  'select public.push_queue_purge()');
