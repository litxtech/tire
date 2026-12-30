-- Platform sağlığı, kota takibi ve saldırı riski izleme sistemi.
--
-- HEDEF (yönetici isteği, 2026-12-28): "Supabase/Cloudflare/LiveKit limitleri
-- admin panelinde anlık görünsün, kalan %25'in altına düşünce kırmızı alarm +
-- e-posta gitsin, tüm API'lerin bağlantı sağlığı ve saldırı riski (nereden
-- geliyor) görünsün; mobil admine de kurulsun; ama yüke bindirmesin."
--
-- YÜK PLANI (bu yüzden böyle kuruldu):
--  * 2026-12-22 disk IO bütçesi çökmesi ve pg_cron'un 118 "job startup timeout"
--    kaydı nedeniyle YENİ pg_cron İŞİ YOK, YENİ EDGE FUNCTION YOK.
--  * Ölçümü tire-media-api Worker'ının ZATEN VAR olan */5 cron'u yapar
--    (cloudflare/src/index.ts -> scheduled). Paneller hiçbir ölçüm yapmaz,
--    yalnızca hazır anlık durumu okur: tek RPC, tek satır.
--  * Ağır sorguların tamamı platform_health_measure() içinde tek turda koşar.
--    5 dakikada bir = günde 288 ölçüm + 288 tek satırlık yazım; dakikada
--    ortalama 0,2 sorgu demektir.
--  * Alarm e-postası mevcut user_email_outbox -> */2 dakika çalışan
--    user_email_dispatch_scheduled() -> send-user-email (nodemailer/SMTP)
--    zincirine yazılarak gönderilir; claim/dispatch fonksiyonları kind
--    filtresi uygulamadığı için anında kuyruğa girer, yeni kanal/secret gerekmez.
--
-- ÖLÇÜLEMEYENLER (dürüstlük notu): LiveKit Cloud "kullanılan kota" API'si
-- Scale planda; mevcut anahtarımızla RoomService ListRooms 401 dönüyor
-- (2026-12-28 doğrulandı). Supabase yönetim API'sinde kota/billing ucu yok
-- (hepsi 404). Bu yüzden kota = panelden yöneticinin girdiği plan sabiti,
-- kullanım = kendi veritabanımızdan ölçülen gerçek değer. Cloudflare GraphQL
-- ve Supabase /health token verilirse canlı yüzdeleri getirir; token yoksa o
-- bar "kullanım ölçülemiyor" olarak görünür, uydurma değer gösterilmez.
begin;

-- ─── 1) KOTA TANIMLARI ───────────────────────────────────────────────────────
create table if not exists public.platform_metrics (
  metric_key   text primary key,
  group_key    text not null,
  label_tr     text not null,
  label_en     text not null,
  unit         text not null,
  measure_key  text not null default '',
  quota        numeric,
  reset_tr     text not null default 'anlık',
  source       text not null default 'db',
  hint_tr      text,
  enabled      boolean not null default true,
  sort_order   numeric not null default 0,
  updated_at   timestamptz not null default now(),
  updated_by   uuid,
  constraint platform_metrics_quota_check check (quota is null or quota > 0)
);
comment on table public.platform_metrics is
  'Platform kotaları. quota = yöneticinin panelden girdiği plan limiti; kullanım Worker ölçümünden (measure_key) gelir.';

insert into public.platform_metrics
  (metric_key, group_key, label_tr, label_en, unit, measure_key, quota, reset_tr, source, hint_tr, sort_order)
values
  ('supabase.disk',         'supabase',   'Supabase disk',           'Supabase disk',        'MB',    'disk_mb',                8192, 'anlık',       'db',             'Pro plan disk kotası. Dolarsa proje salt-okunur moda düşebilir.', 10),
  ('supabase.connections',  'supabase',   'Veritabanı bağlantısı',   'DB connections',       'adet',  'backends',                  90, 'anlık',       'db',             'Açık backend sayısı. 2026-12-22 çökmesi havuz tükenmesiyle başlamıştı.', 20),
  ('supabase.mau',          'supabase',   'Aylık aktif kullanıcı',   'Monthly active users', 'kişi',  'mau_30d',                100000, '30 gün',      'db',             'Supabase Pro aylık aktif kullanıcı limiti.', 30),
  ('supabase.rows',         'supabase',   'Tablo satırı (tahmini)',  'Table rows (est.)',    'satır', 'row_estimate',          2000000, 'anlık',       'db',             'Bilgi amaçlı; gerçek sınır disk boyutudur.', 40),
  ('livekit.minutes',       'livekit',    'LiveKit dakikası',        'LiveKit minutes',      'dk',    'livekit_minutes_month',     5000, 'ayın 1''i',   'db',             'Görüşme + canlı yayın katılımcı dakikası. Build/Free planda 5.000 dk/ay sert sınır.', 50),
  ('livekit.concurrent',    'livekit',    'Eşzamanlı katılımcı',     'LiveKit concurrency',  'kişi',  'livekit_concurrent',         100, 'anlık',       'db',             'Build/Free planda 100 eşzamanlı katılımcı. ListRooms anahtarımıza kapalı olduğu için kendi aktif odalarımızdan sayılır.', 60),
  ('livekit.egress',        'livekit',    'LiveKit veri çıkışı',     'LiveKit egress',       'GB',    'livekit_egress_gb',           50, 'ayın 1''i',   'manual',         'Build/Free planda 50 GB/ay. Kullanım yalnızca LiveKit panelinde; buraya elle yazılır.', 70),
  ('cloudflare.requests',   'cloudflare', 'Worker isteği',           'Worker requests',      'istek', 'cloudflare_requests',     100000, 'her 00:00', 'cloudflare_api', 'Hesap geneli, tüm Worker''ların toplamı. Aşılırsa edge 429 döner.', 80),
  ('cloudflare.r2_storage', 'cloudflare', 'R2 depolama',             'R2 storage',           'GB',    'cloudflare_r2_storage_gb',    10, 'anlık',       'cloudflare_api', 'R2 ücretsiz katmanı 10 GB.', 90),
  ('cloudflare.r2_ops',     'cloudflare', 'R2 işlemleri',            'R2 operations',        'istek', 'cloudflare_r2_ops_month', 10000000, 'ayın 1''i', 'cloudflare_api', 'R2 ücretsiz katmanı ayda 10M Class-B işlem.', 100),
  ('app.push',              'uygulama',   'Push gönderimi (24s)',    'Push sent (24h)',      'adet',  'push_sent_24h',            50000, '24 saat',     'db',             'Bilgi amaçlı: gönderilen/başarısız push hacmi.', 110),
  ('app.mail',              'uygulama',   'E-posta gönderimi (24s)', 'Mail sent (24h)',      'adet',  'mail_sent_24h',             2000, '24 saat',     'db',             'Platform alarm postaları da bu kuyruktan geçer.', 120)
on conflict (metric_key) do update
  set label_tr = excluded.label_tr,
      label_en = excluded.label_en,
      unit = excluded.unit,
      measure_key = excluded.measure_key,
      reset_tr = excluded.reset_tr,
      source = excluded.source,
      hint_tr = excluded.hint_tr,
      sort_order = excluded.sort_order;
-- quota kasıtlı olarak güncellenmez: yöneticinin panelden girdiği değer korunur.

-- ─── 2) AYARLAR ──────────────────────────────────────────────────────────────
create table if not exists public.platform_health_config (
  id               smallint primary key default 1,
  enabled          boolean not null default true,
  warn_pct         numeric not null default 25,
  critical_pct     numeric not null default 10,
  mail_enabled     boolean not null default true,
  recipients       text[] not null default '{}',
  cooldown_minutes integer not null default 360,
  surge_min_1h     integer not null default 60,
  surge_factor     numeric not null default 3,
  updated_at       timestamptz not null default now(),
  updated_by       uuid,
  constraint platform_health_config_single_row check (id = 1),
  constraint platform_health_config_warn_check check (warn_pct > 0 and warn_pct <= 100),
  constraint platform_health_config_crit_check check (critical_pct >= 0 and critical_pct < warn_pct),
  constraint platform_health_config_cooldown_check check (cooldown_minutes between 5 and 10080),
  constraint platform_health_config_surge_check check (surge_min_1h >= 5 and surge_factor >= 1.5)
);
comment on table public.platform_health_config is
  'Alarm eşikleri ve alıcılar. warn_pct: bir limitin kalanı bunun altına düşerse kırmızı alarm + e-posta.';

-- Alıcıları kurulum anında etkin süper yöneticilerin e-postasıyla doldurur; panelden değişir.
insert into public.platform_health_config (id, recipients)
select 1, coalesce(
  array_agg(distinct lower(btrim(u.email)) order by lower(btrim(u.email)))
    filter (where u.email is not null and position('@' in u.email) > 1),
  '{}'::text[]
)
from public.admin_members m
join auth.users u on u.id = m.user_id
where m.role = 'super_admin' and m.active
on conflict (id) do nothing;

-- ─── 3) ANLIK DURUM, TÜK VE ALARM KAYDI ──────────────────────────────────────
create table if not exists public.platform_health_state (
  id          smallint primary key default 1,
  taken_at    timestamptz not null default now(),
  status      text not null default 'ok',
  crit_count  integer not null default 0,
  warn_count  integer not null default 0,
  sources     jsonb not null default '{}'::jsonb,
  payload     jsonb not null default '{}'::jsonb,
  error       text,
  constraint platform_health_state_single_row check (id = 1)
);
comment on table public.platform_health_state is
  'Tek satırlık anlık sağlık durumu. Web ve mobil panel yalnızca bu satırı okur.';

create table if not exists public.platform_health_history (
  id          bigint generated always as identity primary key,
  taken_at    timestamptz not null default now(),
  status      text not null,
  crit_count  integer not null default 0,
  warn_count  integer not null default 0,
  points      jsonb not null default '[]'::jsonb
);
comment on table public.platform_health_history is
  'Ölçüm tükı (7 gün saklanır, kayıt yazılırken süpürülür): grafik için.';
create index if not exists platform_health_history_taken_idx
  on public.platform_health_history (taken_at desc);

create table if not exists public.platform_alerts (
  id             bigint generated always as identity primary key,
  metric_key     text not null,
  severity       text not null,
  remaining_pct  numeric,
  used           numeric,
  quota          numeric,
  message        text not null,
  detail         jsonb not null default '{}'::jsonb,
  mail_outbox_id uuid,
  mail_status    text not null default 'none',
  acked_at       timestamptz,
  acked_by       uuid,
  ack_note       text,
  created_at     timestamptz not null default now(),
  constraint platform_alerts_severity_check
    check (severity in ('warn', 'critical', 'service', 'attack')),
  constraint platform_alerts_mail_status_check
    check (mail_status in ('none', 'queued', 'cooldown', 'disabled', 'skipped'))
);
comment on table public.platform_alerts is
  'Alarm günlüğü: kim, ne zaman, hangi eşik; mail kuyruğuna girdi mi, yönetici gördü mü.';
create index if not exists platform_alerts_created_idx
  on public.platform_alerts (created_at desc);
create index if not exists platform_alerts_metric_created_idx
  on public.platform_alerts (metric_key, created_at desc);

insert into public.platform_health_state (id) values (1) on conflict (id) do nothing;

-- E-posta kuyruğu platform alarmını da taşıyabilsin (mevcut SMTP hattı yeniden kullanılır).
alter table public.user_email_outbox drop constraint if exists user_email_outbox_kind_check;
alter table public.user_email_outbox
  add constraint user_email_outbox_kind_check check (
    kind = any (array[
      'admin', 'welcome', 'account_deleted', 'missed_call',
      'agency_switch_code', 'agency_portal_credentials', 'platform_alert'
    ])
  );

-- ─── 4) YETKİ ────────────────────────────────────────────────────────────────
insert into public.admin_permissions_catalog (permission, description)
values (
  'platform.health',
  'Platform sağlığı, kota ve saldırı riski panelini görme; limit ve alarm ayarlarını değiştirme'
)
on conflict (permission) do update set description = excluded.description;

-- ─── 5) ÖLÇÜM (Worker'ın çağırdığı tek tur) ──────────────────────────────────
-- Yalnızca service_role çağırabilir; istemci çağıramaz. Tüm ağır sayımlar
-- buradadır, panellerde değil.
create or replace function public.platform_health_measure()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v jsonb;
begin
  select jsonb_build_object(
    'disk_mb', round(pg_database_size(current_database()) / 1048576.0, 1),
    'backends', (select count(*) from pg_stat_activity),
    'max_connections', (select coalesce(nullif(current_setting('max_connections', true), '')::numeric, 0)),
    'auth_users', (select count(*) from auth.users where deleted_at is null),
    'mau_30d', (select count(*) from auth.users where deleted_at is null and last_sign_in_at > now() - interval '30 days'),
    'signups_1h', (select count(*) from auth.users where created_at > now() - interval '1 hour'),
    'signups_6h', (select count(*) from auth.users where created_at > now() - interval '6 hours'),
    'signups_24h', (select count(*) from auth.users where created_at > now() - interval '24 hours'),
    'signups_prev_24h', (select count(*) from auth.users where created_at > now() - interval '48 hours' and created_at <= now() - interval '24 hours'),
    'cache_hit_pct', (
      select coalesce(round(100.0 * sum(blks_hit) / nullif(sum(blks_hit) + sum(blks_read), 0), 2), 100)
      from pg_stat_database where datname = current_database()
    ),
    'dead_tuples', (select coalesce(sum(n_dead_tup), 0) from pg_stat_user_tables),
    'table_count', (select count(*) from pg_tables where schemaname = 'public'),
    'row_estimate', (
      select coalesce(sum(live_rows), 0)
      from (
        select greatest(c.reltuples, 0)::bigint as live_rows
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'm')
      ) s
    ),
    -- LiveKit dakikası: 1:1 görüşmede iki katılımcı sayılır; yayında sunucu + izleyici.
    'call_minutes_month', (
      select coalesce(round(sum(coalesce(duration_seconds, 0)) / 60.0), 0)
      from public.calls where created_at >= date_trunc('month', now())
    ),
    'livekit_minutes_month', (
      select round(
        coalesce((select sum(coalesce(duration_seconds, 0)) * 2 / 60.0 from public.calls
                  where created_at >= date_trunc('month', now())), 0)
        + coalesce((select sum(extract(epoch from (coalesce(ended_at, now()) - started_at))) / 60.0
                    from public.live_rooms where started_at >= date_trunc('month', now())), 0)
        + coalesce((select sum(extract(epoch from (
              coalesce(nullif(v2.left_at, v2.last_seen_at), v2.last_seen_at, now()) - v2.joined_at
            ))) / 60.0
            from public.live_viewers v2
            join public.live_rooms r2 on r2.id = v2.live_room_id
            where r2.started_at >= date_trunc('month', now())
              and coalesce(nullif(v2.left_at, v2.last_seen_at), v2.last_seen_at, now()) > v2.joined_at
          ), 0)
      )
    ),
    'livekit_concurrent', (
      select coalesce((select count(*) from public.calls where status in ('ringing', 'accepted')), 0) * 2
        + coalesce((select count(*) from public.live_rooms where status <> 'ended'), 0)
        + coalesce((
            select count(*) from public.live_viewers v3
            join public.live_rooms r3 on r3.id = v3.live_room_id
            where r3.status <> 'ended' and v3.left_at is null
              and v3.last_seen_at > now() - interval '3 minutes'
          ), 0)
    ),
    'active_calls', (select count(*) from public.calls where status in ('ringing', 'accepted')),
    'active_live_rooms', (select count(*) from public.live_rooms where status <> 'ended'),
    'mail_queued', (select count(*) from public.user_email_outbox where status = 'queued'),
    'mail_sending', (select count(*) from public.user_email_outbox where status = 'sending'),
    'mail_sent_24h', (select count(*) from public.user_email_outbox where status = 'sent' and sent_at > now() - interval '24 hours'),
    'mail_failed_24h', (select count(*) from public.user_email_outbox where status = 'failed' and created_at > now() - interval '24 hours'),
    'mail_last_sent_at', (select max(sent_at) from public.user_email_outbox where status = 'sent'),
    'push_sent_24h', (select count(*) from public.push_queue where status = 'sent' and created_at > now() - interval '24 hours'),
    'push_failed_24h', (select count(*) from public.push_queue where status = 'failed' and created_at > now() - interval '24 hours'),
    'push_queued', (select count(*) from public.push_queue where status in ('queued', 'sending')),
    'risk_cases_24h', (select count(*) from public.signup_risk_cases where created_at > now() - interval '24 hours'),
    'risk_cases_open', (select count(*) from public.signup_risk_cases where status = 'open'),
    'risk_accounts_24h', (select count(*) from public.signup_risk_accounts where created_at > now() - interval '24 hours'),
    'guard_log_24h', (select count(*) from public.signup_guard_log where created_at > now() - interval '24 hours'),
    'guard_log_1h', (select count(*) from public.signup_guard_log where created_at > now() - interval '1 hour'),
    'auto_ban_cases_24h', (select count(*) from public.device_auto_ban_cases where created_at > now() - interval '24 hours'),
    'screenshot_attempts_24h', (select count(*) from public.screenshot_attempts where created_at > now() - interval '24 hours'),
    'admin_actions_24h', (select count(*) from public.admin_audit_log where created_at > now() - interval '24 hours'),
    'emulator_accounts', (select count(*) from public.user_device_stable where is_emulator)
  ) into v;

  -- Saldırı/şüphe manzarası: "nereden deniyorlar" sorusunun cevabı.
  select v || jsonb_build_object(
    'risk_top_countries', coalesce((
      select jsonb_agg(jsonb_build_object('k', country, 'n', n))
      from (
        select coalesce(nullif(country, ''), 'bilinmiyor') as country, count(*) as n
        from public.signup_risk_accounts
        where created_at > now() - interval '7 days'
        group by 1 order by n desc limit 6
      ) t
    ), '[]'::jsonb),
    'risk_top_cities', coalesce((
      select jsonb_agg(jsonb_build_object('k', city, 'n', n))
      from (
        select coalesce(nullif(city, ''), 'bilinmiyor') as city, count(*) as n
        from public.signup_risk_accounts
        where created_at > now() - interval '7 days'
        group by 1 order by n desc limit 6
      ) t
    ), '[]'::jsonb),
    'device_top_countries', coalesce((
      select jsonb_agg(jsonb_build_object('k', country, 'n', n))
      from (
        select coalesce(nullif(signup_country, ''), 'bilinmiyor') as country, count(*) as n
        from public.user_device_stable
        where first_seen_at > now() - interval '24 hours'
        group by 1 order by n desc limit 8
      ) t
    ), '[]'::jsonb),
    'recent_risk_cases', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'id', c.id, 'kind', c.kind::text, 'country', c.country, 'city', c.city,
          'accounts', c.account_count, 'flagged', c.flagged_count, 'score', c.score,
          'status', c.status::text, 'reasons', c.reasons, 'last_seen_at', c.last_seen_at
        ) as x
        from public.signup_risk_cases c
        order by c.last_seen_at desc nulls last limit 8
      ) s
    ), '[]'::jsonb),
    'recent_guard', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'ip', g.ip, 'source', g.ip_source, 'domain', g.email_domain,
          'platform', g.platform::text, 'created_at', g.created_at
        ) as x
        from public.signup_guard_log g
        order by g.created_at desc limit 12
      ) s
    ), '[]'::jsonb),
    'guard_top_ips', coalesce((
      select jsonb_agg(jsonb_build_object('k', ip, 'n', n))
      from (
        select ip::text as ip, count(*) as n
        from public.signup_guard_log
        where created_at > now() - interval '24 hours'
        group by 1 order by n desc limit 6
      ) t
    ), '[]'::jsonb),
    'recent_admin_actions', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'action', a.action, 'entity', a.entity, 'ip', a.ip::text,
          'actor_role', a.actor_role::text, 'created_at', a.created_at
        ) as x
        from public.admin_audit_log a
        order by a.created_at desc limit 10
      ) s
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'code', p.code, 'name', p.name, 'status', coalesce(p.connection_status::text, 'unchecked'),
          'latency_ms', p.connection_latency_ms, 'error', p.connection_error,
          'checked_at', p.connection_checked_at, 'active', p.active, 'mode', p.mode::text
        ) as x
        from public.payment_providers p
        order by p.sort_order, p.name
      ) s
    ), '[]'::jsonb)
  ) into v;

  return v;
end;
$function$;

revoke all on function public.platform_health_measure() from public, anon, authenticated;
grant execute on function public.platform_health_measure() to service_role;

-- ─── 6) KAYIT + EŞİK DEĞERLENDİRME + ALARM E-POSTASI ─────────────────────────
create or replace function public.platform_health_record(
  p_measurements jsonb,
  p_services jsonb default '[]'::jsonb,
  p_sources jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_cfg public.platform_health_config;
  v_m public.platform_metrics;
  v_metrics jsonb := '[]'::jsonb;
  v_points jsonb := '[]'::jsonb;
  v_used numeric;
  v_pct numeric;
  v_sev text;
  v_status text := 'ok';
  v_crit integer := 0;
  v_warn integer := 0;
  v_alerts integer := 0;
  v_mails integer := 0;
  v_alert_id bigint;
  v_mail_id uuid;
  v_until timestamptz;
  v_service record;
  v_list jsonb;
  v_subj text;
  v_body text;
  v_to text[];
begin
  select * into v_cfg from public.platform_health_config where id = 1;
  if v_cfg.id is null then
    raise exception 'platform_health_config_missing' using errcode = 'P0002';
  end if;

  if not v_cfg.enabled then
    update public.platform_health_state
       set taken_at = now(),
           status = 'paused',
           sources = coalesce(p_sources, '{}'::jsonb),
           payload = jsonb_build_object('raw', coalesce(p_measurements, '{}'::jsonb)),
           error = null
     where id = 1;
    return jsonb_build_object('status', 'paused', 'alerts', 0, 'mails', 0);
  end if;

  if jsonb_typeof(p_services) <> 'array' then
    p_services := '[]'::jsonb;
  end if;

  -- a) Kota satırlarını ölçümlerle birleştir; kalan yüzde ve seviyeyi hesapla.
  for v_m in
    select * from public.platform_metrics where enabled order by sort_order
  loop
    v_used := nullif(p_measurements ->> v_m.measure_key, '')::numeric;
    if v_m.quota is null or v_used is null then
      v_pct := null;
      v_sev := 'unknown';
    else
      v_pct := round(greatest(0, 100 - (100.0 * v_used / v_m.quota)), 1);
      v_sev := case
        when v_pct <= v_cfg.critical_pct then 'critical'
        when v_pct <= v_cfg.warn_pct then 'warn'
        else 'ok'
      end;
    end if;

    if v_sev = 'critical' then
      v_crit := v_crit + 1;
      v_status := 'critical';
    elsif v_sev = 'warn' then
      v_warn := v_warn + 1;
      if v_status <> 'critical' then v_status := 'warn'; end if;
    end if;

    v_metrics := v_metrics || jsonb_build_object(
      'key', v_m.metric_key, 'group', v_m.group_key,
      'label_tr', v_m.label_tr, 'label_en', v_m.label_en, 'unit', v_m.unit,
      'reset_tr', v_m.reset_tr, 'source', v_m.source, 'hint_tr', v_m.hint_tr,
      'used', v_used, 'quota', v_m.quota, 'remaining_pct', v_pct, 'severity', v_sev
    );
    v_points := v_points || jsonb_build_object('k', v_m.metric_key, 'u', v_used, 'r', v_pct);

    -- b) Eşik aşımı: alarm kaydı + cooldown geçmediyse e-posta kuyruğuna bir satır.
    if v_sev in ('warn', 'critical') then
      v_alerts := v_alerts + 1;
      select max(a.created_at) + make_interval(mins => v_cfg.cooldown_minutes)
        into v_until
      from public.platform_alerts a
      where a.metric_key = v_m.metric_key and a.severity = v_sev;

      insert into public.platform_alerts (metric_key, severity, remaining_pct, used, quota, message, mail_status)
      values (
        v_m.metric_key, v_sev, v_pct, v_used, v_m.quota,
        v_m.label_tr || ': limitin %' || v_pct || 'i kaldı (' || v_used || ' / ' || v_m.quota || ' ' || v_m.unit || ')',
        case when v_cfg.mail_enabled and cardinality(v_cfg.recipients) > 0 and v_until is null
             then 'queued'
             when not v_cfg.mail_enabled then 'disabled'
             when cardinality(v_cfg.recipients) = 0 then 'skipped'
             else 'cooldown' end
      )
      returning id into v_alert_id;

      if v_cfg.mail_enabled and cardinality(v_cfg.recipients) > 0 and v_until is null then
        v_to := v_cfg.recipients;
        v_subj := '[SIGO Alarm] ' || v_m.label_tr || ' limitinin %' || v_pct || 'i kaldı';
        v_body := 'Sigo platform sağlığı otomatik alarmı.' || chr(10) || chr(10)
          || 'Metrik: ' || v_m.label_tr || ' (' || v_m.metric_key || ')' || chr(10)
          || 'Seviye: ' || case when v_sev = 'critical' then 'KRİTİK' else 'KIRMIZI ALARM' end || chr(10)
          || 'Kullanım: ' || v_used || ' ' || v_m.unit || ' / limit ' || v_m.quota || ' ' || v_m.unit || chr(10)
          || 'Kalan: %' || v_pct || ' (alarm eşiği %' || v_cfg.warn_pct || ', kritik eşik %' || v_cfg.critical_pct || ')' || chr(10)
          || 'Sıfırlanma: ' || v_m.reset_tr || chr(10)
          || 'Not: ' || coalesce(v_m.hint_tr, '-') || chr(10) || chr(10)
          || 'Detay: Yönetim paneli > Platform Sağlığı';

        -- Her alıcıya ayrı kuyruk satırı. İlk satır (recipients[1]) alarm'a
        -- bağlanır; kalanı aynı konu/gövdeyle arkadan gelir. İki ifade,
        -- çünkü min(uuid) bazı sürümlerde aggregate olarak yok.
        insert into public.user_email_outbox
          (recipient_email, recipient_name, subject, body_text, kind, status, created_by)
        select addr, 'Sigo Yönetim', v_subj, v_body, 'platform_alert', 'queued', null
        from unnest(v_to) with ordinality as u(addr, ord)
        where u.ord = 1
        returning id into v_mail_id;

        insert into public.user_email_outbox
          (recipient_email, recipient_name, subject, body_text, kind, status, created_by)
        select addr, 'Sigo Yönetim', v_subj, v_body, 'platform_alert', 'queued', null
        from unnest(v_to) with ordinality as u(addr, ord)
        where u.ord > 1;

        update public.platform_alerts set mail_outbox_id = v_mail_id where id = v_alert_id;
        v_mails := v_mails + cardinality(v_to);
      end if;
    end if;
  end loop;

  -- c) Saldırı/surge sinyalleri: kendi tablolarımızdan, dış API çağırmadan.
  if coalesce((p_measurements ->> 'signups_1h')::numeric, 0) >= v_cfg.surge_min_1h
     and coalesce((p_measurements ->> 'signups_6h')::numeric, 0) > 0
     and (p_measurements ->> 'signups_1h')::numeric
         >= v_cfg.surge_factor * ((p_measurements ->> 'signups_6h')::numeric / 6) then
    select max(a.created_at) + make_interval(mins => v_cfg.cooldown_minutes)
      into v_until
    from public.platform_alerts a where a.metric_key = 'attack.signup_surge' and a.severity = 'attack';
    if v_until is null then
      v_alerts := v_alerts + 1;
      insert into public.platform_alerts (metric_key, severity, message, detail, mail_status)
      values (
        'attack.signup_surge', 'attack',
        'Kayıt akışında sıçrama: son 1 saatte ' || (p_measurements ->> 'signups_1h') || ' kayıt (6 saatlik ortalamanın '
          || round(((p_measurements ->> 'signups_1h')::numeric / nullif((p_measurements ->> 'signups_6h')::numeric / 6, 0)), 1) || ' katı)',
        jsonb_build_object('signups_1h', p_measurements -> 'signups_1h', 'signups_6h', p_measurements -> 'signups_6h'),
        case when v_cfg.mail_enabled and cardinality(v_cfg.recipients) > 0 then 'queued' else 'disabled' end
      );
      if v_cfg.mail_enabled and cardinality(v_cfg.recipients) > 0 then
        insert into public.user_email_outbox
          (recipient_email, recipient_name, subject, body_text, kind, status, created_by)
        select addr, 'Sigo Yönetim',
          '[SIGO Alarm] Kayıt akışında sıçrama var',
          'Son 1 saatte ' || (p_measurements ->> 'signups_1h') || ' yeni hesap kaydedildi; bu, son 6 saatlik '
            || 'saatlik ortalamanın en az ' || v_cfg.surge_factor || ' katı.' || chr(10) || chr(10)
            || 'Ülke dağılımı: ' || coalesce((p_measurements ->> 'device_top_countries'), '[]') || chr(10)
            || 'Kayıt koruma kaydı (24s): ' || coalesce((p_measurements ->> 'guard_log_24h'), '0') || chr(10) || chr(10)
            || 'Detay: Yönetim paneli > Platform Sağlığı > Saldırı riski',
          'platform_alert', 'queued', null
        from unnest(v_cfg.recipients) as addr;
        v_mails := v_mails + cardinality(v_cfg.recipients);
      end if;
      if v_status = 'ok' then v_status := 'warn'; end if;
    end if;
  end if;

  if coalesce((p_measurements ->> 'risk_cases_open')::numeric, 0) >= 5 then
    select max(a.created_at) + make_interval(mins => v_cfg.cooldown_minutes)
      into v_until
    from public.platform_alerts a where a.metric_key = 'attack.open_risk_cases' and a.severity = 'attack';
    if v_until is null then
      v_alerts := v_alerts + 1;
      insert into public.platform_alerts (metric_key, severity, message, detail, mail_status)
      values (
        'attack.open_risk_cases', 'attack',
        'Çözümsüz ' || (p_measurements ->> 'risk_cases_open') || ' kayıt riski vakası açık (toplu hesap/robot şüphesi)',
        jsonb_build_object('open', p_measurements -> 'risk_cases_open',
                           'cases', coalesce(p_measurements -> 'recent_risk_cases', '[]'::jsonb)),
        case when v_cfg.mail_enabled and cardinality(v_cfg.recipients) > 0 then 'queued' else 'disabled' end
      );
      if v_cfg.mail_enabled and cardinality(v_cfg.recipients) > 0 then
        insert into public.user_email_outbox
          (recipient_email, recipient_name, subject, body_text, kind, status, created_by)
        select addr, 'Sigo Yönetim',
          '[SIGO Alarm] Açık kayıt riski vakaları var',
          'Kayıt riski panelinde ' || (p_measurements ->> 'risk_cases_open') || ' vaka bekliyor.' || chr(10) || chr(10)
            || 'Vakalar: ' || coalesce((p_measurements ->> 'recent_risk_cases'), '[]') || chr(10) || chr(10)
            || 'Detay: Yönetim paneli > Platform Sağlığı > Saldırı riski',
          'platform_alert', 'queued', null
        from unnest(v_cfg.recipients) as addr;
        v_mails := v_mails + cardinality(v_cfg.recipients);
      end if;
      if v_status = 'ok' then v_status := 'warn'; end if;
    end if;
  end if;

  -- d) Servis/bağlantı durumları (Worker'ın dışarıdan ölçtüğü kısım).
  for v_service in
    select * from jsonb_to_recordset(p_services)
      as x(key text, label text, status text, latency_ms integer, detail text)
  loop
    -- Yalnızca gerçek erişim sorunları alarm üretir: 'down' kritik, 'degraded'
    -- uyarı. 'skipped' (token yok) ve 'limited' (bilinen LiveKit yetki kısıtı)
    -- ses çıkarmaz; panelde gri/amber rozet olarak görünür.
    if v_service.status in ('down', 'degraded') then
      if v_service.status = 'down' then
        v_status := 'critical';
        v_crit := v_crit + 1;
      elsif v_status = 'ok' then
        v_status := 'warn';
        v_warn := v_warn + 1;
      end if;

      select max(a.created_at) + make_interval(mins => v_cfg.cooldown_minutes)
        into v_until
      from public.platform_alerts a
      where a.metric_key = 'service.' || v_service.key
        and a.severity = 'service'
        and coalesce(a.detail ->> 'status', '') = coalesce(v_service.status, 'down');

      if v_until is null then
        v_alerts := v_alerts + 1;
        insert into public.platform_alerts (metric_key, severity, message, detail, mail_status)
        values (
          'service.' || v_service.key, 'service',
          'Bağlantı sorunu: ' || coalesce(v_service.label, v_service.key) || ' -> ' || coalesce(v_service.status, 'down'),
          jsonb_build_object('status', v_service.status, 'detail', v_service.detail,
                             'latency_ms', v_service.latency_ms),
          case when v_cfg.mail_enabled and cardinality(v_cfg.recipients) > 0 then 'queued' else 'disabled' end
        );
        if v_cfg.mail_enabled and cardinality(v_cfg.recipients) > 0 then
          insert into public.user_email_outbox
            (recipient_email, recipient_name, subject, body_text, kind, status, created_by)
          select addr, 'Sigo Yönetim',
            '[SIGO Alarm] ' || coalesce(v_service.label, v_service.key) || ' erişilemiyor',
            'Sigo platform sağlığı otomatik alarmı.' || chr(10) || chr(10)
              || 'Servis: ' || coalesce(v_service.label, v_service.key) || chr(10)
              || 'Durum: ' || coalesce(v_service.status, 'down') || chr(10)
              || 'Detay: ' || coalesce(v_service.detail, '-') || chr(10) || chr(10)
              || 'Panelden detay: Yönetim > Platform Sağlığı',
            'platform_alert', 'queued', null
          from unnest(v_cfg.recipients) as addr;
          v_mails := v_mails + cardinality(v_cfg.recipients);
        end if;
      end if;
    end if;
  end loop;

  -- e) Anlık durumu ve tükı yaz; 7 günden eski tükı süpür.
  update public.platform_health_state
     set taken_at = now(),
         status = v_status,
         crit_count = v_crit,
         warn_count = v_warn,
         sources = coalesce(p_sources, '{}'::jsonb),
         payload = jsonb_build_object(
           'metrics', v_metrics,
           'services', p_services,
           'raw', coalesce(p_measurements, '{}'::jsonb),
           'thresholds', jsonb_build_object(
             'warn_pct', v_cfg.warn_pct, 'critical_pct', v_cfg.critical_pct,
             'cooldown_minutes', v_cfg.cooldown_minutes)
         ),
         error = null
   where id = 1;

  insert into public.platform_health_history (status, crit_count, warn_count, points)
  values (v_status, v_crit, v_warn, v_points);

  delete from public.platform_health_history
   where taken_at < now() - interval '7 days';

  return jsonb_build_object(
    'status', v_status, 'crit', v_crit, 'warn', v_warn,
    'alerts', v_alerts, 'mails', v_mails
  );
end;
$function$;

revoke all on function public.platform_health_record(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.platform_health_record(jsonb, jsonb, jsonb) to service_role;

-- ─── 7) YÖNETİCİ RPC'LERİ ─────────────────────────────────────────────────────
-- Tek okuma noktası: iki panel de yalnızca bunu çağırır (hafif, tek satır).
create or replace function public.admin_platform_health()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_state public.platform_health_state;
  v_cfg public.platform_health_config;
begin
  perform public.admin_require('platform.health');

  select * into v_state from public.platform_health_state where id = 1;
  select * into v_cfg from public.platform_health_config where id = 1;

  return jsonb_build_object(
    'taken_at', v_state.taken_at,
    'age_seconds', coalesce(round(extract(epoch from (now() - v_state.taken_at)))::integer, -1),
    'status', v_state.status,
    'crit_count', v_state.crit_count,
    'warn_count', v_state.warn_count,
    'sources', v_state.sources,
    'error', v_state.error,
    'metrics', coalesce(v_state.payload -> 'metrics', '[]'::jsonb),
    'services', coalesce(v_state.payload -> 'services', '[]'::jsonb),
    'raw', coalesce(v_state.payload -> 'raw', '{}'::jsonb),
    'thresholds', coalesce(v_state.payload -> 'thresholds', '{}'::jsonb),
    'config', jsonb_build_object(
      'enabled', v_cfg.enabled,
      'warn_pct', v_cfg.warn_pct,
      'critical_pct', v_cfg.critical_pct,
      'mail_enabled', v_cfg.mail_enabled,
      'recipients', coalesce(to_jsonb(v_cfg.recipients), '[]'::jsonb),
      'cooldown_minutes', v_cfg.cooldown_minutes,
      'surge_min_1h', v_cfg.surge_min_1h,
      'surge_factor', v_cfg.surge_factor,
      'updated_at', v_cfg.updated_at
    ),
    'limits', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'key', m.metric_key, 'group', m.group_key, 'label_tr', m.label_tr,
          'label_en', m.label_en, 'unit', m.unit, 'quota', m.quota,
          'reset_tr', m.reset_tr, 'source', m.source, 'hint_tr', m.hint_tr,
          'enabled', m.enabled, 'sort_order', m.sort_order, 'updated_at', m.updated_at
        ) as x
        from public.platform_metrics m order by m.sort_order
      ) s
    ), '[]'::jsonb),
    'alerts', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'id', a.id, 'metric_key', a.metric_key, 'severity', a.severity,
          'remaining_pct', a.remaining_pct, 'used', a.used, 'quota', a.quota,
          'message', a.message, 'detail', a.detail, 'mail_status', a.mail_status,
          'mail_outbox_id', a.mail_outbox_id, 'acked_at', a.acked_at,
          'acked_by', a.acked_by, 'ack_note', a.ack_note, 'created_at', a.created_at
        ) as x
        from public.platform_alerts a order by a.created_at desc limit 40
      ) s
    ), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'taken_at', h.taken_at, 'status', h.status,
          'crit', h.crit_count, 'warn', h.warn_count, 'points', h.points
        ) as x
        from public.platform_health_history h
        where h.taken_at > now() - interval '48 hours'
        order by h.taken_at asc limit 600
      ) s
    ), '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.admin_platform_health() from public, anon;
grant execute on function public.admin_platform_health() to authenticated, service_role;

-- Kota düzeltme (ör. LiveKit panelinde görünen gerçek aylık limit).
create or replace function public.admin_platform_metric_quota(p_metric_key text, p_quota numeric)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_rows integer;
begin
  perform public.admin_require('platform.health');
  if p_metric_key is null or length(trim(p_metric_key)) < 2 then
    raise exception 'invalid_key' using errcode = '22023';
  end if;
  if p_quota is not null and (p_quota <= 0 or p_quota > 100000000000) then
    raise exception 'invalid_quota' using errcode = '22023';
  end if;

  update public.platform_metrics
     set quota = p_quota, updated_at = now(), updated_by = auth.uid()
   where metric_key = p_metric_key;
  get diagnostics v_rows = row_count;

  insert into public.admin_audit_log (actor_id, actor_role, action, entity, entity_id, after_data, reason)
  select auth.uid(), m.role, 'platform_metric_quota', 'platform_metrics', p_metric_key,
         jsonb_build_object('quota', p_quota), 'Platform Sağlığı paneli'
  from public.admin_members m
  where m.user_id = auth.uid();

  return jsonb_build_object('updated', v_rows, 'metric_key', p_metric_key, 'quota', p_quota);
end;
$function$;

revoke all on function public.admin_platform_metric_quota(text, numeric) from public, anon;
grant execute on function public.admin_platform_metric_quota(text, numeric) to authenticated, service_role;

-- Alarm ayarları. Recipients virgül/boşlukla ayrılmış metinden de kabul edilir.
create or replace function public.admin_platform_health_config(
  p_enabled boolean default null,
  p_warn_pct numeric default null,
  p_critical_pct numeric default null,
  p_mail_enabled boolean default null,
  p_recipients jsonb default null,
  p_cooldown_minutes integer default null,
  p_surge_min_1h integer default null,
  p_surge_factor numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v public.platform_health_config;
  v_list text[];
begin
  perform public.admin_require('platform.health');

  if p_recipients is not null then
    if jsonb_typeof(p_recipients) <> 'array' then
      raise exception 'invalid_recipients' using errcode = '22023';
    end if;
    -- Tek YOL: boşluk/at işareti içermeyen düz e-posta adresleri, küçük harp,
    -- tekil ve sıralı. Bozuk girdi sessizce atılır (mail kuyruğunda patlamasın).
    select coalesce(array_agg(addr order by addr), '{}'::text[])
      into v_list
    from (
      select distinct lower(btrim(e)) as addr
      from jsonb_array_elements_text(p_recipients) as e
      where lower(btrim(e)) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    ) s;
  end if;

  update public.platform_health_config set
    enabled = coalesce(p_enabled, enabled),
    warn_pct = coalesce(p_warn_pct, warn_pct),
    critical_pct = coalesce(p_critical_pct, critical_pct),
    mail_enabled = coalesce(p_mail_enabled, mail_enabled),
    cooldown_minutes = coalesce(p_cooldown_minutes, cooldown_minutes),
    surge_min_1h = coalesce(p_surge_min_1h, surge_min_1h),
    surge_factor = coalesce(p_surge_factor, surge_factor),
    recipients = case when p_recipients is null then recipients else coalesce(v_list, '{}'::text[]) end,
    updated_at = now(),
    updated_by = auth.uid()
  where id = 1
  returning * into v;

  insert into public.admin_audit_log (actor_id, actor_role, action, entity, entity_id, after_data, reason)
  select auth.uid(), m.role, 'platform_health_config', 'platform_health_config', '1',
         jsonb_build_object('warn_pct', v.warn_pct, 'mail_enabled', v.mail_enabled,
                            'recipient_count', cardinality(v.recipients)),
         'Platform Sağlığı paneli'
  from public.admin_members m
  where m.user_id = auth.uid();

  return to_jsonb(v);
end;
$function$;

revoke all on function public.admin_platform_health_config(boolean, numeric, numeric, boolean, jsonb, integer, integer, numeric) from public, anon;
grant execute on function public.admin_platform_health_config(boolean, numeric, numeric, boolean, jsonb, integer, integer, numeric) to authenticated, service_role;

-- Alarmı "gördüm" işaretle (yeni alarm üretmez, paneli rahatlatır).
create or replace function public.admin_platform_alert_ack(p_alert_id bigint, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_rows integer;
begin
  perform public.admin_require('platform.health');
  update public.platform_alerts
     set acked_at = now(), acked_by = auth.uid(), ack_note = left(coalesce(p_note, ''), 500)
   where id = p_alert_id and acked_at is null;
  get diagnostics v_rows = row_count;
  return jsonb_build_object('acked', v_rows);
end;
$function$;

revoke all on function public.admin_platform_alert_ack(bigint, text) from public, anon;
grant execute on function public.admin_platform_alert_ack(bigint, text) to authenticated, service_role;

-- Test maili: alarm kanalının (SMTP) gerçekten çalıştığını doğrular.
create or replace function public.admin_platform_health_test_mail()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_cfg public.platform_health_config;
  v_id uuid;
begin
  perform public.admin_require('platform.health');
  select * into v_cfg from public.platform_health_config where id = 1;
  if v_cfg.recipients is null or cardinality(v_cfg.recipients) = 0 then
    raise exception 'no_recipient' using errcode = '22023';
  end if;

  -- Her alıcıya ayrı satır: panelde yazılı tüm adreslerin gerçekten ulaşıp
  -- ulaşmadığı tek denemede görülür.
  insert into public.user_email_outbox
    (recipient_email, recipient_name, subject, body_text, kind, status, created_by)
  select addr, 'Sigo Yönetim',
    '[SIGO] Platform sağlığı test maili',
    'Bu bir test postasıdır; platform alarm kanalının (SMTP) çalıştığını doğrular.' || chr(10) || chr(10)
      || 'Gerçek alarmlar, bir limitin kalanı %' || v_cfg.warn_pct || ' altına düşünce, bir servise '
      || 'erişilemeyince veya kayıt akışında sıçrama olunca bu adreslere düşer.' || chr(10) || chr(10)
      || 'Kuyruk 2 dakikada bir işlenir; bu posta genellikle 1-2 dakika içinde gelir.',
    'platform_alert', 'queued', auth.uid()
  from unnest(v_cfg.recipients) with ordinality as u(addr, ord)
  where u.ord = 1
  returning id into v_id;

  insert into public.user_email_outbox
    (recipient_email, recipient_name, subject, body_text, kind, status, created_by)
  select addr, 'Sigo Yönetim',
    '[SIGO] Platform sağlığı test maili',
    'Bu bir test postasıdır; platform alarm kanalının (SMTP) çalıştığını doğrular.' || chr(10) || chr(10)
      || 'Gerçek alarmlar, bir limitin kalanı %' || v_cfg.warn_pct || ' altına düşünce, bir servise '
      || 'erişilemeyince veya kayıt akışında sıçrama olunca bu adreslere düşer.' || chr(10) || chr(10)
      || 'Kuyruk 2 dakikada bir işlenir; bu posta genellikle 1-2 dakika içinde gelir.',
    'platform_alert', 'queued', auth.uid()
  from unnest(v_cfg.recipients) with ordinality as u(addr, ord)
  where u.ord > 1;

  return jsonb_build_object(
    'queued', v_id,
    'recipient', v_cfg.recipients[1],
    'recipients', to_jsonb(v_cfg.recipients),
    'count', cardinality(v_cfg.recipients)
  );
end;
$function$;

revoke all on function public.admin_platform_health_test_mail() from public, anon;
grant execute on function public.admin_platform_health_test_mail() to authenticated, service_role;

-- ─── 8) RLS + SERVİS YETKİLERİ ───────────────────────────────────────────────
-- Hiçbir tablo istemciden doğrudan okunamaz; her şey guard'lı RPC üzerinden.
alter table public.platform_metrics enable row level security;
alter table public.platform_health_config enable row level security;
alter table public.platform_health_state enable row level security;
alter table public.platform_health_history enable row level security;
alter table public.platform_alerts enable row level security;

grant select, insert, update on public.platform_metrics to service_role;
grant select, update on public.platform_health_config to service_role;
grant select, update on public.platform_health_state to service_role;
grant select, insert, delete on public.platform_health_history to service_role;
grant select, insert, update on public.platform_alerts to service_role;
grant usage, select on sequence public.platform_health_history_id_seq to service_role;
grant usage, select on sequence public.platform_alerts_id_seq to service_role;

comment on function public.admin_platform_health() is
  'Platform Sağlığı panelinin tek okuma kaynağı (web + mobil). platform.health izni gerektirir.';
comment on function public.platform_health_record(jsonb, jsonb, jsonb) is
  'Worker cron''unun ölçümleri yazdığı yer; eşikleri değerlendirir, alarm + mail kuyruklar.';

commit;
