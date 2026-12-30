-- ---------------------------------------------------------------------------
-- PLATFORM SAĞLIĞI — DENETİM DÜZELTMELERİ (2026-12-28 geniş kontrol)
--
-- 20270328000000_platform_health_monitoring.sql canlıya alındıktan sonra yapılan
-- denetimde bulunan dört eksik:
--  1) COOLDOWN HATASI: platform_health_record içindeki
--     "select max(created_at) + cooldown ... where metric_key=.. and severity=.."
--     sorgusunda zaman filtresi yoktu. İlk alarm yazıldıktan sonra v_until hep
--     dolu kalıyor, cooldown süresi dolsa bile aynı metrik+seviye için bir daha
--     e-posta kuyruğa girmiyordu (mail_status sonsuza dek 'cooldown'). Dört alarm
--     bloğuna "son cooldown penceresindeki alarm" filtresi eklendi.
--  2) ELLE ÖLÇÜLEN METRİK: livekit.egress satırı "buraya elle yazılır" diyordu
--     ama değer girecek yer yoktu. platform_metrics.manual_used kolonları ve
--     admin_platform_metric_used() RPC'si eklendi; record() ölçümü olmayan
--     manual metrikte bu değeri kullanır.
--  3) YETKİ SIKILAŞTIRMA: Supabase varsayılan yetkileri yeni tablolara
--     anon/authenticated için SELECT/INSERT/UPDATE/DELETE veriyordu (RLS
--     politikasız olduğu için erişim zaten kapalıydı; şimdi izin de yok).
--  4) super_admin rolüne platform.health izin satırı yazıldı (kısayol zaten vardı).
-- ---------------------------------------------------------------------------
begin;

-- ─── 1) Elle kullanım girişi kolonları ───────────────────────────────────────
alter table public.platform_metrics
  add column if not exists manual_used numeric,
  add column if not exists manual_used_at timestamptz,
  add column if not exists manual_used_by uuid;

alter table public.platform_metrics drop constraint if exists platform_metrics_manual_used_check;
alter table public.platform_metrics
  add constraint platform_metrics_manual_used_check
  check (manual_used is null or (manual_used >= 0 and manual_used <= 100000000000));

update public.platform_metrics
   set hint_tr = 'Build/Free planda 50 GB/ay. Kullanım LiveKit panelinden okunur; bu satıra "Kullanım gir" ile elle yazılır.'
 where metric_key = 'livekit.egress';

-- ─── 2) İzin satırı + yetki sıkılaştırma ─────────────────────────────────────
insert into public.admin_role_permissions (role, permission)
values ('super_admin', 'platform.health')
on conflict do nothing;

revoke all on table
  public.platform_metrics,
  public.platform_health_config,
  public.platform_health_state,
  public.platform_health_history,
  public.platform_alerts
from public, anon, authenticated;

revoke all on sequence public.platform_health_history_id_seq, public.platform_alerts_id_seq
from public, anon, authenticated;

-- ─── 3) platform_health_record: cooldown düzeltmesi + manual kullanım ────────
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
    -- Ölçümü olmayan manual metrikte (ör. LiveKit egress) panelden girilen değer.
    if v_used is null and v_m.source = 'manual' then
      v_used := v_m.manual_used;
    end if;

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
      'used', v_used, 'quota', v_m.quota, 'remaining_pct', v_pct, 'severity', v_sev,
      'manual_used_at', v_m.manual_used_at
    );
    v_points := v_points || jsonb_build_object('k', v_m.metric_key, 'u', v_used, 'r', v_pct);

    -- b) Eşik aşımı: alarm kaydı + cooldown geçmediyse e-posta kuyruğuna bir satır.
    if v_sev in ('warn', 'critical') then
      v_alerts := v_alerts + 1;
      -- Cooldown: yalnızca son cooldown penceresindeki alarmlar sayılır. (Önce
      -- zaman filtresi yoktu; v_until hiç boşalmıyor, mail bir kez gidip susuyordu.)
      select max(a.created_at) + make_interval(mins => v_cfg.cooldown_minutes)
        into v_until
      from public.platform_alerts a
      where a.metric_key = v_m.metric_key and a.severity = v_sev
        and a.created_at > now() - make_interval(mins => v_cfg.cooldown_minutes);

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
    from public.platform_alerts a
    where a.metric_key = 'attack.signup_surge' and a.severity = 'attack'
      and a.created_at > now() - make_interval(mins => v_cfg.cooldown_minutes);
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
    from public.platform_alerts a
    where a.metric_key = 'attack.open_risk_cases' and a.severity = 'attack'
      and a.created_at > now() - make_interval(mins => v_cfg.cooldown_minutes);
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
        and coalesce(a.detail ->> 'status', '') = coalesce(v_service.status, 'down')
        and a.created_at > now() - make_interval(mins => v_cfg.cooldown_minutes);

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

-- ─── 4) admin_platform_health: limit satırlarına manual kullanım bilgisi ─────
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

-- ─── 5) Elle kullanım girişi (yalnızca source='manual' metrikler) ────────────
create or replace function public.admin_platform_metric_used(p_metric_key text, p_used numeric)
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
  if p_used is not null and (p_used < 0 or p_used > 100000000000) then
    raise exception 'invalid_used' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.platform_metrics where metric_key = p_metric_key and source = 'manual'
  ) then
    raise exception 'not_manual_metric' using errcode = '22023';
  end if;

  update public.platform_metrics
     set manual_used = p_used,
         manual_used_at = case when p_used is null then null else now() end,
         manual_used_by = case when p_used is null then null else auth.uid() end,
         updated_at = now(),
         updated_by = auth.uid()
   where metric_key = p_metric_key;
  get diagnostics v_rows = row_count;

  insert into public.admin_audit_log (actor_id, actor_role, action, entity, entity_id, after_data, reason)
  select auth.uid(), m.role, 'platform_metric_used', 'platform_metrics', p_metric_key,
         jsonb_build_object('manual_used', p_used), 'Platform Sağlığı paneli'
  from public.admin_members m
  where m.user_id = auth.uid();

  return jsonb_build_object('updated', v_rows, 'metric_key', p_metric_key, 'manual_used', p_used);
end;
$function$;

revoke all on function public.admin_platform_metric_used(text, numeric) from public, anon;
grant execute on function public.admin_platform_metric_used(text, numeric) to authenticated, service_role;

comment on function public.admin_platform_metric_used(text, numeric) is
  'source=manual limitler için (ör. LiveKit egress) kullanım değerini elle kaydeder; null temizler. platform.health izni gerektirir.';

commit;
