-- ---------------------------------------------------------------------------
-- PLATFORM SAĞLIĞI — PLAN HAKLARI + TEMİZLİK (2026-12-28)
--
--  1) platform_plan_entitlements: Cloudflare Free, LiveKit Build (ücretsiz) ve
--     Supabase Pro planlarına DAHİL resmi kotalar (2026-12-28 tarihli resmi
--     dokümanlardan: livekit.com docs "Quotas and limits", Cloudflare Workers
--     limits + R2 pricing, Supabase "About billing"). Panelde "Plan Hakları"
--     kartı olarak görünür; metric_key doluysa ilgili canlı ölçüm barıyla
--     eşleşir (kalan yüzde yanında rozet olarak basılır).
--  2) admin_platform_health(): "plans" ve "housekeeping" alanları eklendi.
--  3) admin_platform_health_cleanup(p_history_days, p_alert_days): eski tarihçe
--     tükı, eski alarm kayıtları ve gönderilmiş/başarısız platform alarm
--     postalarını temizler; her çağrı denetim kaydına yazılır.
--     Sınırlar: tarihçe en az 1 gün, alarmlar en az 7 gün (cooldown üst
--     sınırı 7 gün olduğu için eski alarmlar silinince mail tekrarı olmaz).
-- ---------------------------------------------------------------------------
begin;

-- ─── 1) Plan hakları tablosu ─────────────────────────────────────────────────
create table if not exists public.platform_plan_entitlements (
  item_key    text primary key,
  group_key   text not null,
  plan_name   text not null,
  item_label  text not null,
  included    numeric,
  unit        text not null default '',
  reset_tr    text,
  note_tr     text,
  metric_key  text,
  sort_order  numeric not null default 0,
  updated_at  timestamptz not null default now()
);
comment on table public.platform_plan_entitlements is
  'Planlara dahil resmi kotalar (Cloudflare Free, LiveKit Build, Supabase Pro). Yalnızca panel okur; sır içermez.';

alter table public.platform_plan_entitlements enable row level security;
revoke all on table public.platform_plan_entitlements from public, anon, authenticated;
grant select on table public.platform_plan_entitlements to service_role;

insert into public.platform_plan_entitlements
  (item_key, group_key, plan_name, item_label, included, unit, reset_tr, note_tr, metric_key, sort_order)
values
  -- Supabase Pro (supabase.com/pricing + docs billing-on-supabase)
  ('supabase.plan.disk', 'supabase', 'Supabase Pro', 'Veritabanı disk kotası', 8192, 'MB', 'anlık',
   'Pro: proje başına 8 GB dahil; aşılırsa $0.125/GB.', 'supabase.disk', 10),
  ('supabase.plan.mau', 'supabase', 'Supabase Pro', 'Aylık aktif kullanıcı', 100000, 'MAU', '30 gün',
   'Pro: 100.000 dahil; aşılırsa $0.00325/MAU.', 'supabase.mau', 20),
  ('supabase.plan.egress', 'supabase', 'Supabase Pro', 'Egress (veri çıkışı)', 250, 'GB', 'aylık',
   'Pro: 250 GB dahil; aşılırsa $0.09/GB.', null, 30),
  ('supabase.plan.storage', 'supabase', 'Supabase Pro', 'Dosya depolama (Storage)', 100, 'GB', 'anlık',
   'Pro: 100 GB dahil; aşılırsa $0.021/GB.', null, 40),
  ('supabase.plan.edge', 'supabase', 'Supabase Pro', 'Edge Function çağrısı', 2000000, 'çağrı', 'aylık',
   'Pro: 2 milyon/ay dahil; aşılırsa $2/milyon.', null, 50),
  ('supabase.plan.realtime_msgs', 'supabase', 'Supabase Pro', 'Realtime mesaj sayısı', 5000000, 'mesaj', 'aylık',
   'Pro: 5 milyon/ay dahil; aşılırsa $2.5/milyon.', null, 60),
  ('supabase.plan.realtime_conns', 'supabase', 'Supabase Pro', 'Realtime eşzamanlı bağlantı', 500, 'bağlantı', 'anlık',
   'Pro: 500 dahil; aşılırsa $10/1000.', null, 70),
  -- LiveKit Cloud Build (ücretsiz) — docs.livekit.io/deploy/admin/quotas-and-limits
  ('livekit.plan.minutes', 'livekit', 'LiveKit Build (ücretsiz)', 'WebRTC katılımcı dakikası', 5000, 'dk', 'ayın 1''i',
   'Build: 5.000 dk/ay sert sınır; aşılınca yeni bağlantılar reddedilir.', 'livekit.minutes', 110),
  ('livekit.plan.concurrent', 'livekit', 'LiveKit Build (ücretsiz)', 'Eşzamanlı katılımcı', 100, 'kişi', 'anlık',
   'Build: 100 eşzamanlı katılımcı (sert sınır).', 'livekit.concurrent', 120),
  ('livekit.plan.bandwidth', 'livekit', 'LiveKit Build (ücretsiz)', 'Aşağı veri transferi (egress)', 50, 'GB', 'aylık',
   'Build: 50 GB/ay dahil; kullanım LiveKit panelinden elle girilir.', 'livekit.egress', 130),
  ('livekit.plan.ingress', 'livekit', 'LiveKit Build (ücretsiz)', 'Eşzamanlı ingress isteği', 2, 'istek', 'anlık',
   'Build: en fazla 2 eşzamanlı ingress.', null, 140),
  ('livekit.plan.egress_req', 'livekit', 'LiveKit Build (ücretsiz)', 'Eşzamanlı egress isteği', 2, 'istek', 'anlık',
   'Build: en fazla 2 eşzamanlı egress işi (kayıt/yayın aktarımı).', null, 150),
  ('livekit.plan.transcode', 'livekit', 'LiveKit Build (ücretsiz)', 'Transcode dakikası', 60, 'dk', 'aylık',
   'Build: 60 dk/ay dahil.', null, 160),
  ('livekit.plan.track_egress', 'livekit', 'LiveKit Build (ücretsiz)', 'Track egress dakikası', 60, 'dk', 'aylık',
   'Build: 60 dk/ay dahil.', null, 170),
  -- Cloudflare Free — Workers limits + R2 pricing
  ('cloudflare.plan.requests', 'cloudflare', 'Cloudflare Free', 'Worker isteği', 100000, 'istek', 'her gün 00:00 UTC',
   'Free: günde 100.000 istek; aşılınca Worker hata verir (tüm Worker''lar toplamı).', 'cloudflare.requests', 210),
  ('cloudflare.plan.r2_storage', 'cloudflare', 'Cloudflare Free', 'R2 depolama', 10, 'GB', 'anlık',
   'Free: ayda 10 GB depolama ücretsiz.', 'cloudflare.r2_storage', 220),
  ('cloudflare.plan.r2_class_a', 'cloudflare', 'Cloudflare Free', 'R2 Class A işlem', 1000000, 'istek', 'aylık',
   'Free: ayda 1 milyon Class A işlem (yazma/listeleme).', null, 230),
  ('cloudflare.plan.r2_class_b', 'cloudflare', 'Cloudflare Free', 'R2 Class B işlem', 10000000, 'istek', 'aylık',
   'Free: ayda 10 milyon Class B işlem (okuma).', 'cloudflare.r2_ops', 240),
  ('cloudflare.plan.r2_egress', 'cloudflare', 'Cloudflare Free', 'R2 veri çıkışı', null, 'ücretsiz', 'anlık',
   'R2 çıkış trafiği ücretsizdir.', null, 250)
on conflict (item_key) do update
  set group_key = excluded.group_key,
      plan_name = excluded.plan_name,
      item_label = excluded.item_label,
      included = excluded.included,
      unit = excluded.unit,
      reset_tr = excluded.reset_tr,
      note_tr = excluded.note_tr,
      metric_key = excluded.metric_key,
      sort_order = excluded.sort_order,
      updated_at = now();

-- ─── 2) Temizlik RPC'si ──────────────────────────────────────────────────────
create or replace function public.admin_platform_health_cleanup(
  p_history_days integer default 3,
  p_alert_days integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_hd integer := coalesce(p_history_days, 3);
  v_ad integer := coalesce(p_alert_days, 30);
  v_hist integer := 0;
  v_alerts integer := 0;
  v_mails integer := 0;
begin
  perform public.admin_require('platform.health');

  -- Tarihçe 1..30 gün, alarmlar 7..365 gün aralığında tutulur.
  v_hd := greatest(1, least(30, v_hd));
  v_ad := greatest(7, least(365, v_ad));

  delete from public.platform_health_history
   where taken_at < now() - make_interval(days => v_hd);
  get diagnostics v_hist = row_count;

  delete from public.platform_alerts
   where created_at < now() - make_interval(days => v_ad);
  get diagnostics v_alerts = row_count;

  -- Yalnızca bu özelliğin ürettiği, sonuçlanmış (sent/failed) alarm postaları.
  -- Kuyruktaki (queued/sending) postalara dokunulmaz.
  delete from public.user_email_outbox
   where kind = 'platform_alert'
     and status in ('sent', 'failed')
     and created_at < now() - make_interval(days => v_ad);
  get diagnostics v_mails = row_count;

  insert into public.admin_audit_log (actor_id, actor_role, action, entity, entity_id, after_data, reason)
  select auth.uid(), m.role, 'platform_health_cleanup', 'platform_health', 'cleanup',
         jsonb_build_object('history_days', v_hd, 'alert_days', v_ad,
                            'history_deleted', v_hist, 'alerts_deleted', v_alerts,
                            'mails_deleted', v_mails),
         'Platform Sağlığı paneli temizliği'
  from public.admin_members m
  where m.user_id = auth.uid();

  return jsonb_build_object(
    'history_deleted', v_hist,
    'alerts_deleted', v_alerts,
    'mails_deleted', v_mails,
    'history_days', v_hd,
    'alert_days', v_ad
  );
end;
$function$;

revoke all on function public.admin_platform_health_cleanup(integer, integer) from public, anon;
grant execute on function public.admin_platform_health_cleanup(integer, integer) to authenticated, service_role;

comment on function public.admin_platform_health_cleanup(integer, integer) is
  'Eski platform sağlığı tarihçesini, alarmlarını ve sonuçlanmış alarm postalarını temizler (tarihçe >=1 gün, alarm >=7 gün). platform.health izni gerektirir.';

-- ─── 3) admin_platform_health: plans + housekeeping alanları ─────────────────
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
          'enabled', m.enabled, 'sort_order', m.sort_order, 'updated_at', m.updated_at,
          'manual_used', m.manual_used, 'manual_used_at', m.manual_used_at
        ) as x
        from public.platform_metrics m order by m.sort_order
      ) s
    ), '[]'::jsonb),
    'plans', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object(
          'item_key', e.item_key, 'group', e.group_key, 'plan_name', e.plan_name,
          'label_tr', e.item_label, 'included', e.included, 'unit', e.unit,
          'reset_tr', e.reset_tr, 'note_tr', e.note_tr, 'metric_key', e.metric_key,
          'sort_order', e.sort_order
        ) as x
        from public.platform_plan_entitlements e
        order by e.sort_order, e.item_key
      ) s
    ), '[]'::jsonb),
    'housekeeping', jsonb_build_object(
      'history_rows', (select count(*) from public.platform_health_history),
      'alerts_rows', (select count(*) from public.platform_alerts),
      'platform_mails_rows', (select count(*) from public.user_email_outbox where kind = 'platform_alert'),
      'history_oldest', (select min(h.taken_at) from public.platform_health_history h),
      'alerts_oldest', (select min(a.created_at) from public.platform_alerts a)
    ),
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

commit;
