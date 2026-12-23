-- "Android mı değil mi belli değil" onarımı
-- user_client_info, gerçek cihaz bilgisini hiç görmüyor: Android kullanıcılarının
-- app oturumları visitor_sessions (source='app') içinde tam (os_name/os_version/
-- device_model/app_version) duruyor ama 20270228180000 backfill'i `on conflict do
-- nothing` ile yazdığı için bir daha hiç yenilenmiyor; canlı record_user_client_info
-- RPC'si ise yalnızca yeni derlemelerde çalışıyor (expo-updates yok → OTA yok).
-- Bu migration eksik/detaysız satırları oturum kanıtıyla doldurur ve 6 saatte bir
-- tazeleyen bir pg_cron işi kurar.

begin;

create or replace function public.refresh_user_client_info()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  with src as (
    select distinct on (v.user_id)
      v.user_id,
      case when v.platform in ('ios', 'android') then v.platform else 'web' end as platform,
      nullif(btrim(coalesce(v.os_name, '')), '')      as os_name,
      nullif(btrim(coalesce(v.os_version, '')), '')   as os_version,
      nullif(btrim(coalesce(v.device_model, '')), '') as device_model,
      nullif(btrim(coalesce(v.app_version, '')), '')  as app_version,
      v.last_seen_at
    from public.visitor_sessions v
    where v.source = 'app'
      and v.user_id is not null
      and v.last_seen_at > now() - interval '120 days'
    order by v.user_id, v.last_seen_at desc
  )
  insert into public.user_client_info as u (
    user_id, platform, os_name, os_version, device_model, app_version,
    first_seen_at, last_seen_at, updated_at
  )
  select s.user_id, s.platform, s.os_name, s.os_version, s.device_model, s.app_version,
         s.last_seen_at, s.last_seen_at, now()
  from src s
  on conflict (user_id) do update
    set platform     = excluded.platform,
        os_name      = coalesce(u.os_name, excluded.os_name),
        os_version   = coalesce(u.os_version, excluded.os_version),
        device_model = coalesce(u.device_model, excluded.device_model),
        app_version  = coalesce(u.app_version, excluded.app_version),
        last_seen_at = greatest(u.last_seen_at, excluded.last_seen_at),
        updated_at   = now()
    -- Sadece detaysız (backfill) satırları düzelt veya kanıt daha yeni ise tazele;
    -- uygulamanın canlı raporunu asla eski bir oturumla ezme.
    where u.os_name is null
       or u.last_seen_at < excluded.last_seen_at;

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.refresh_user_client_info() from public, anon, authenticated;
grant execute on function public.refresh_user_client_info() to service_role;

-- Store'a düşen sürüm reportClientInfo()'ı içermese de panel güncel kalsın.
select cron.unschedule(jobid) from cron.job where jobname = 'user_client_info_refresh';
select cron.schedule('user_client_info_refresh', '17 */6 * * *',
  $cmd$select public.refresh_user_client_info()$cmd$);

commit;
