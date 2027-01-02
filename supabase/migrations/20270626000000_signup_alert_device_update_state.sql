-- =============================================================================
-- 20270626000000_signup_alert_device_update_state.sql
--
-- Yönetici kayıt bildirimleri + işletim sistemine göre güncelleme durumu.
--
-- Amaç:
--   1) Yeni kullanıcı kaydı bildiriminde kayıt olunan cihaz, işletim sistemi,
--      uygulama sürümü, kayıt konumu ve edinim kaynağı yazılsın.
--   2) Eski sürümle kayıt olan kullanıcı için uygulamanın soğuk açılış
--      güncelleme kartı (features/appUpdate) hedef işletim sistemine göre
--      çalışsın; canlıda eksik kalan update_gate_platform kolonu/RPC drift'i
--      idempotent biçimde onarılsın.
--   3) Kullanıcı uygulamayı güncelleyip yeniden giriş yaptığında yönetici
--      bildirimi yeşil "Güncellendi" durumuna geçsin.
--
-- Cihaz/konum verisi kayıttan hemen sonra `report_signup_device`,
-- `record_user_client_info` ve `record_user_acquisition` ile geldiği için
-- bildirim zamanla zenginleştirilir; ilk kayıt anındaki cihaz/sürüm snapshot'ı
-- notification data içinde korunur, sonraki girişler yalnızca güncelleme
-- durumunu ve güncel sürümü yeniler.
--
-- Canlıdaki `notify_admins_account_event` tanımı (20270230590000) birebir
-- korunarak yeni alanlarla genişletilmiştir. Migration canlıya uygulanmadan
-- önce yalnızca yerel doğrulama için hazırlanmıştır.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Canlı drift onarımı: işletim sistemine göre güncelleme kapısı
--    (20270230780000 canlıda migration satırı olarak görünse de kolon/RPC yok)
-- ---------------------------------------------------------------------------

alter table public.platform_settings
  add column if not exists update_gate_platform text not null default 'all';

do $mig$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.platform_settings'::regclass
      and conname = 'platform_settings_update_gate_platform_check'
  ) then
    alter table public.platform_settings
      add constraint platform_settings_update_gate_platform_check
      check (update_gate_platform in ('all', 'android', 'ios'));
  end if;
end
$mig$;

create or replace function public.get_app_launch_config()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (
      select jsonb_build_object(
        'screen', ps.app_launch_screen,
        'fallback_screen', ps.app_launch_fallback_screen,
        'mode', ps.app_launch_mode,
        'min_supported_version', ps.min_supported_version,
        'update_note_tr', nullif(btrim(coalesce(ps.update_note_tr, '')), ''),
        'update_note_en', nullif(btrim(coalesce(ps.update_note_en, '')), ''),
        'update_gate_platform', ps.update_gate_platform,
        'updated_at', ps.updated_at
      )
      from public.platform_settings ps
      where ps.id = 1
    ),
    jsonb_build_object(
      'screen', 'discover',
      'fallback_screen', 'discover',
      'mode', 'every_open',
      'min_supported_version', '1.0.0',
      'update_note_tr', null,
      'update_note_en', null,
      'update_gate_platform', 'all',
      'updated_at', null
    )
  );
$$;

revoke all on function public.get_app_launch_config() from public, anon;
grant execute on function public.get_app_launch_config() to anon, authenticated;

drop function if exists public.admin_set_app_update_gate(text, text, text, text);

create or replace function public.admin_set_app_update_gate(
  p_min_version text,
  p_note_tr text default null,
  p_note_en text default null,
  p_reason text default null,
  p_platform text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_min text := btrim(coalesce(p_min_version, ''));
  v_tr text := nullif(btrim(coalesce(p_note_tr, '')), '');
  v_en text := nullif(btrim(coalesce(p_note_en, '')), '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_platform text := nullif(lower(btrim(coalesce(p_platform, ''))), '');
  v_before record;
  v_after record;
begin
  perform public.admin_require('settings.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if v_min !~ '^[0-9]{1,3}(\.[0-9]{1,4}){0,2}$' then
    raise exception 'invalid_min_version' using errcode = '22023';
  end if;
  if char_length(coalesce(v_tr, '')) > 280 or char_length(coalesce(v_en, '')) > 280 then
    raise exception 'update_note_too_long' using errcode = '22023';
  end if;

  select ps.min_supported_version,
         ps.update_note_tr,
         ps.update_note_en,
         ps.update_gate_platform
  into v_before
  from public.platform_settings ps
  where ps.id = 1
  for update;

  -- Eski 4 parametreli istemciler p_platform göndermez; mevcut hedefi koru.
  if v_platform is null then
    v_platform := coalesce(v_before.update_gate_platform, 'all');
  end if;
  if v_platform not in ('all', 'android', 'ios') then
    raise exception 'invalid_update_platform' using errcode = '22023';
  end if;

  update public.platform_settings
  set min_supported_version = v_min,
      update_note_tr = v_tr,
      update_note_en = v_en,
      update_gate_platform = v_platform
  where id = 1
  returning
    min_supported_version as min_version,
    update_note_tr as note_tr,
    update_note_en as note_en,
    update_gate_platform as platform,
    updated_at as updated_at
  into v_after;

  perform public.admin_log(
    'app_update_gate_updated',
    'platform_settings',
    '1',
    jsonb_build_object(
      'min_version', v_before.min_supported_version,
      'platform', v_before.update_gate_platform,
      'has_note_tr', nullif(btrim(coalesce(v_before.update_note_tr, '')), '') is not null,
      'has_note_en', nullif(btrim(coalesce(v_before.update_note_en, '')), '') is not null
    ),
    jsonb_build_object(
      'min_version', v_after.min_version,
      'platform', v_after.platform,
      'has_note_tr', v_after.note_tr is not null,
      'has_note_en', v_after.note_en is not null,
      'note_length', greatest(
        char_length(coalesce(v_after.note_tr, '')),
        char_length(coalesce(v_after.note_en, ''))
      )
    ),
    v_reason
  );

  return jsonb_build_object(
    'min_supported_version', v_after.min_version,
    'update_note_tr', v_after.note_tr,
    'update_note_en', v_after.note_en,
    'update_gate_platform', v_after.platform,
    'updated_at', v_after.updated_at
  );
end;
$$;

revoke all on function public.admin_set_app_update_gate(text, text, text, text, text) from public, anon;
grant execute on function public.admin_set_app_update_gate(text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Sürüm karşılaştırma + kayıt bildirimi yardımcıları
-- ---------------------------------------------------------------------------

-- 1.3.4 -> 100030004 (major/ minor/ patch alanları sıralı karşılaştırılır).
create or replace function public.app_version_rank(p_version text)
returns bigint
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v text := btrim(coalesce(p_version, ''));
  v_parts text[];
begin
  if v !~ '^[0-9]{1,3}(\.[0-9]{1,4}){0,2}$' then
    return null;
  end if;
  v_parts := string_to_array(v, '.');
  return coalesce(v_parts[1], '0')::bigint * 100000000
       + coalesce(v_parts[2], '0')::bigint * 10000
       + coalesce(v_parts[3], '0')::bigint;
end;
$$;

revoke all on function public.app_version_rank(text) from public, anon, authenticated;

create or replace function public.admin_signup_country_name(p_country text, p_language text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (
      select case
               when lower(coalesce(p_language, '')) = 'tr' then c.name_tr
               else c.name_en
             end
        from public.countries c
       where c.code = upper(left(btrim(coalesce(p_country, '')), 2))
    ),
    nullif(upper(left(btrim(coalesce(p_country, '')), 4)), '')
  );
$$;

revoke all on function public.admin_signup_country_name(text, text) from public, anon, authenticated;

create or replace function public.admin_signup_channel_label(
  p_channel text,
  p_sub text,
  p_language text
)
returns text
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_ch text := lower(btrim(coalesce(p_channel, '')));
  v_sub text := lower(btrim(coalesce(p_sub, '')));
  v_tr boolean := lower(coalesce(p_language, '')) = 'tr';
  v_main text;
  v_detail text;
begin
  if v_ch = 'app_store' then
    v_detail := case v_sub
      when 'play' then 'Google Play'
      when 'google_play' then 'Google Play'
      when 'play.google.com' then 'Google Play'
      when 'market.android.com' then 'Google Play'
      when 'app_store' then 'App Store'
      when 'apps.apple.com' then 'App Store'
      when 'itunes.apple.com' then 'App Store'
      else null
    end;
    if v_detail is not null then
      return v_detail;
    end if;
    return case when v_tr then 'Uygulama mağazası' else 'App store' end;
  end if;

  v_main := case v_ch
    when 'organic_search' then case when v_tr then 'Arama motoru' else 'Search engine' end
    when 'direct' then case when v_tr then 'Direkt giriş' else 'Direct' end
    when 'ai_assistant' then case when v_tr then 'Yapay zekâ asistanı' else 'AI assistant' end
    when 'paid_ads' then case when v_tr then 'Ücretli reklam' else 'Paid ads' end
    when 'campaign' then case when v_tr then 'Kampanya bağlantısı' else 'Campaign link' end
    when 'referral_site' then case when v_tr then 'Başka site' else 'Referral site' end
    when 'app_open' then case when v_tr then 'Uygulama içi giriş' else 'In-app entry' end
    when 'email' then case when v_tr then 'E-posta' else 'Email' end
    when 'telegram' then 'Telegram'
    when 'whatsapp' then 'WhatsApp'
    when 'instagram' then 'Instagram'
    when 'tiktok' then 'TikTok'
    when 'youtube' then 'YouTube'
    when 'facebook' then 'Facebook'
    when 'twitter_x' then 'X (Twitter)'
    when 'threads' then 'Threads'
    when 'linkedin' then 'LinkedIn'
    when 'pinterest' then 'Pinterest'
    when 'reddit' then 'Reddit'
    when 'discord' then 'Discord'
    when 'snapchat' then 'Snapchat'
    when 'unknown' then null
    when '' then null
    else v_ch
  end;

  if v_main is null then
    return null;
  end if;

  if v_sub <> '' and v_ch in ('ai_assistant', 'direct', 'organic_search', 'paid_ads', 'campaign') then
    v_detail := case v_sub
      when 'oauth' then case when v_tr then 'oturum yönlendirmesi' else 'OAuth session' end
      when 'google' then 'Google'
      when 'bing' then 'Bing'
      when 'yandex' then 'Yandex'
      when 'duckduckgo' then 'DuckDuckGo'
      else v_sub
    end;
    if v_detail is not null
       and lower(v_detail) <> lower(v_main)
       and position(lower(v_detail) in lower(v_main)) = 0 then
      return v_main || ' · ' || v_detail;
    end if;
  end if;

  return v_main;
end;
$$;

revoke all on function public.admin_signup_channel_label(text, text, text) from public, anon, authenticated;

-- Kayıt snapshot'ını (ilk cihaz/sürüm) korur; güncel sürüme göre güncelleme
-- durumunu hesaplar. `p_existing` bildirimin önceki data'sıdır.
create or replace function public.admin_signup_alert_details(
  p_user_id uuid,
  p_existing jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_existing jsonb := coalesce(p_existing, '{}'::jsonb);
  v_dev record;
  v_latest record;
  v_client record;
  v_acq record;
  v_signup_platform text;
  v_signup_os_name text;
  v_signup_os_version text;
  v_signup_model text;
  v_signup_brand text;
  v_signup_version text;
  v_current_platform text;
  v_current_version text;
  v_city text;
  v_region text;
  v_country text;
  v_channel text;
  v_sub_channel text;
  v_utm_source text;
  v_referrer_host text;
  v_landing_path text;
  v_invite_code text;
  v_agency_code text;
  v_min text;
  v_target text;
  v_signup_rank bigint;
  v_current_rank bigint;
  v_min_rank bigint;
  v_effective_platform text;
  v_target_matches boolean := false;
  v_status text := 'current';
  v_update_required boolean := false;
  v_update_resolved boolean := false;
  v_required_version text;
  v_resolved_at text;
begin
  if p_user_id is null then
    return '{}'::jsonb;
  end if;

  -- İlk kalıcı cihaz satırı kayıt cihazıdır; son satır/istemci bilgisi güncel sürümü verir.
  select d.* into v_dev
    from public.user_device_stable d
   where d.user_id = p_user_id
   order by d.first_seen_at asc, d.created_at asc
   limit 1;

  select d.* into v_latest
    from public.user_device_stable d
   where d.user_id = p_user_id
   order by d.last_seen_at desc, d.created_at desc
   limit 1;

  select ci.* into v_client
    from public.user_client_info ci
   where ci.user_id = p_user_id;

  select ua.* into v_acq
    from public.user_acquisition ua
   where ua.user_id = p_user_id;

  v_signup_platform := coalesce(
    nullif(btrim(v_existing ->> 'signup_platform'), ''),
    lower(btrim(coalesce(v_dev.platform, v_client.platform, v_acq.platform, '')))
  );
  v_signup_platform := case v_signup_platform
    when 'iphone' then 'ios'
    when 'ipad' then 'ios'
    when 'ipados' then 'ios'
    else v_signup_platform
  end;

  v_signup_os_name := coalesce(
    nullif(btrim(v_existing ->> 'signup_os_name'), ''),
    nullif(btrim(coalesce(v_dev.os_name, v_client.os_name, '')), '')
  );
  v_signup_os_version := coalesce(
    nullif(btrim(v_existing ->> 'signup_os_version'), ''),
    nullif(btrim(coalesce(v_dev.os_version, v_client.os_version, '')), '')
  );
  v_signup_model := coalesce(
    nullif(btrim(v_existing ->> 'signup_device'), ''),
    nullif(btrim(coalesce(v_dev.device_model, v_client.device_model, '')), '')
  );
  v_signup_brand := coalesce(
    nullif(btrim(v_existing ->> 'signup_device_brand'), ''),
    nullif(btrim(coalesce(v_dev.device_brand, '')), '')
  );
  v_signup_version := coalesce(
    nullif(btrim(v_existing ->> 'signup_app_version'), ''),
    nullif(btrim(coalesce(v_dev.app_version, v_client.app_version, '')), '')
  );

  -- İstemci bilgisi ve son cihaz raporundan hangisi daha yeni sürümü
  -- taşıyorsa o esas alınır; biri eski kalmış olsa bile güncelleme yeşile döner.
  v_current_version := coalesce(
    nullif(btrim(coalesce(v_client.app_version, '')), ''),
    nullif(btrim(coalesce(v_latest.app_version, '')), ''),
    nullif(btrim(v_existing ->> 'current_app_version'), ''),
    v_signup_version
  );
  v_current_platform := coalesce(
    nullif(lower(btrim(coalesce(v_client.platform, ''))), ''),
    nullif(lower(btrim(coalesce(v_latest.platform, ''))), ''),
    nullif(lower(btrim(v_existing ->> 'signup_platform')), ''),
    v_signup_platform
  );
  if public.app_version_rank(v_latest.app_version) is not null
     and (
       public.app_version_rank(v_current_version) is null
       or public.app_version_rank(v_latest.app_version) > public.app_version_rank(v_current_version)
     ) then
    v_current_version := nullif(btrim(v_latest.app_version), '');
    v_current_platform := coalesce(
      nullif(lower(btrim(coalesce(v_latest.platform, ''))), ''),
      v_current_platform
    );
  end if;
  v_current_platform := case v_current_platform
    when 'iphone' then 'ios'
    when 'ipad' then 'ios'
    when 'ipados' then 'ios'
    else v_current_platform
  end;

  v_city := coalesce(
    nullif(btrim(coalesce(v_acq.signup_city, '')), ''),
    nullif(btrim(coalesce(v_dev.signup_city, '')), ''),
    nullif(btrim(v_existing ->> 'signup_city'), '')
  );
  v_region := coalesce(
    nullif(btrim(coalesce(v_acq.signup_region, '')), ''),
    nullif(btrim(v_existing ->> 'signup_region'), '')
  );
  v_country := coalesce(
    nullif(upper(btrim(coalesce(v_acq.signup_country, ''))), ''),
    nullif(upper(btrim(coalesce(v_dev.signup_country, ''))), ''),
    nullif(upper(btrim(v_existing ->> 'signup_country')), '')
  );

  v_channel := coalesce(
    nullif(lower(btrim(coalesce(v_acq.channel, ''))), ''),
    nullif(lower(btrim(v_existing ->> 'signup_channel')), '')
  );
  v_sub_channel := coalesce(
    nullif(btrim(coalesce(v_acq.sub_channel, '')), ''),
    nullif(btrim(v_existing ->> 'signup_sub_channel'), '')
  );
  v_utm_source := coalesce(
    nullif(btrim(coalesce(v_acq.utm_source, '')), ''),
    nullif(btrim(v_existing ->> 'signup_utm_source'), '')
  );
  v_referrer_host := coalesce(
    nullif(btrim(coalesce(v_acq.referrer_host, '')), ''),
    nullif(btrim(v_existing ->> 'signup_referrer_host'), '')
  );
  v_landing_path := coalesce(
    nullif(btrim(coalesce(v_acq.landing_path, '')), ''),
    nullif(btrim(v_existing ->> 'signup_landing_path'), '')
  );
  v_invite_code := coalesce(
    nullif(upper(btrim(coalesce(v_acq.invite_code, ''))), ''),
    nullif(upper(btrim(v_existing ->> 'signup_invite_code')), '')
  );
  v_agency_code := coalesce(
    nullif(upper(btrim(coalesce(v_acq.agency_code, ''))), ''),
    nullif(upper(btrim(v_existing ->> 'signup_agency_code')), '')
  );

  select coalesce(ps.min_supported_version, '1.0.0'),
         coalesce(ps.update_gate_platform, 'all')
    into v_min, v_target
    from public.platform_settings ps
   where ps.id = 1;
  v_min := coalesce(nullif(btrim(v_min), ''), '1.0.0');
  v_target := coalesce(nullif(lower(btrim(v_target)), ''), 'all');

  v_signup_rank := public.app_version_rank(v_signup_version);
  v_current_rank := public.app_version_rank(v_current_version);
  v_min_rank := public.app_version_rank(v_min);
  v_effective_platform := coalesce(nullif(v_current_platform, ''), nullif(v_signup_platform, ''));
  v_target_matches := v_effective_platform in ('android', 'ios')
    and (v_target = 'all' or v_target = v_effective_platform);

  if not v_target_matches or v_signup_rank is null or v_min_rank is null then
    v_status := 'current';
    v_update_required := false;
    v_update_resolved := false;
    v_required_version := null;
    v_resolved_at := null;
  elsif v_signup_rank < v_min_rank then
    -- Kayıt eski sürümle yapılmış: güncel sürüm gereken sürüme ulaştıysa yeşile döner.
    v_required_version := v_min;
    if v_current_rank is not null and v_current_rank >= v_min_rank then
      v_status := 'updated';
      v_update_required := false;
      v_update_resolved := true;
      v_resolved_at := coalesce(
        nullif(btrim(v_existing ->> 'update_resolved_at'), ''),
        to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      );
    else
      v_status := 'pending';
      v_update_required := true;
      v_update_resolved := false;
      v_resolved_at := null;
    end if;
  else
    v_status := 'current';
    v_update_required := false;
    v_update_resolved := false;
    v_required_version := v_min;
    v_resolved_at := null;
  end if;

  return jsonb_build_object(
    'signup_device', v_signup_model,
    'signup_device_brand', v_signup_brand,
    'signup_platform', nullif(v_signup_platform, ''),
    'signup_os_name', v_signup_os_name,
    'signup_os_version', v_signup_os_version,
    'signup_app_version', v_signup_version,
    'signup_city', v_city,
    'signup_region', v_region,
    'signup_country', v_country,
    'signup_channel', v_channel,
    'signup_sub_channel', v_sub_channel,
    'signup_utm_source', v_utm_source,
    'signup_referrer_host', v_referrer_host,
    'signup_landing_path', v_landing_path,
    'signup_invite_code', v_invite_code,
    'signup_agency_code', v_agency_code,
    'update_status', v_status,
    'update_required', v_update_required,
    'update_resolved', v_update_resolved,
    'required_version', v_required_version,
    'current_app_version', v_current_version,
    'update_resolved_at', v_resolved_at
  );
end;
$$;

revoke all on function public.admin_signup_alert_details(uuid, jsonb) from public, anon, authenticated;

create or replace function public.admin_signup_alert_body(
  p_username text,
  p_data jsonb,
  p_language text
)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_tr boolean := lower(coalesce(p_language, '')) = 'tr';
  v_data jsonb := coalesce(p_data, '{}'::jsonb);
  v_lines text[] := '{}'::text[];
  v_brand text;
  v_model text;
  v_device text;
  v_os text;
  v_version text;
  v_device_parts text[] := '{}'::text[];
  v_city text;
  v_region text;
  v_country text;
  v_country_name text;
  v_place_parts text[] := '{}'::text[];
  v_source text;
  v_referrer text;
  v_utm text;
  v_status text;
  v_required text;
  v_current text;
  v_signup_version text;
  v_username text;
begin
  v_username := coalesce(
    nullif(btrim(p_username), ''),
    case when v_tr then 'Bir kullanıcı' else 'A user' end
  );
  v_lines := array_append(
    v_lines,
    '@' || v_username || case when v_tr then ' kayıt oldu' else ' signed up' end
  );

  v_brand := nullif(btrim(coalesce(v_data ->> 'signup_device_brand', '')), '');
  v_model := nullif(btrim(coalesce(v_data ->> 'signup_device', '')), '');
  if v_model is not null and v_brand is not null
     and position(lower(v_brand) in lower(v_model)) <> 1 then
    v_device := v_brand || ' ' || v_model;
  else
    v_device := coalesce(v_model, v_brand);
  end if;

  v_os := nullif(btrim(concat_ws(' ',
    nullif(btrim(coalesce(v_data ->> 'signup_os_name', '')), ''),
    nullif(btrim(coalesce(v_data ->> 'signup_os_version', '')), '')
  )), '');
  v_version := nullif(btrim(coalesce(v_data ->> 'signup_app_version', '')), '');

  if v_device is not null then
    v_device_parts := array_append(v_device_parts, v_device);
  end if;
  if v_os is not null then
    v_device_parts := array_append(v_device_parts, v_os);
  end if;
  if v_version is not null then
    v_device_parts := array_append(
      v_device_parts,
      case when v_tr then 'Sürüm ' || v_version else 'Version ' || v_version end
    );
  end if;
  if coalesce(array_length(v_device_parts, 1), 0) > 0 then
    v_lines := array_append(
      v_lines,
      (case when v_tr then 'Cihaz: ' else 'Device: ' end) || array_to_string(v_device_parts, ' · ')
    );
  end if;

  v_city := nullif(btrim(coalesce(v_data ->> 'signup_city', '')), '');
  v_region := nullif(btrim(coalesce(v_data ->> 'signup_region', '')), '');
  v_country := nullif(btrim(coalesce(v_data ->> 'signup_country', '')), '');
  v_country_name := case
    when v_country is not null
      then public.admin_signup_country_name(v_country, case when v_tr then 'tr' else 'en' end)
    else null
  end;
  if v_city is not null then
    v_place_parts := array_append(v_place_parts, v_city);
  elsif v_region is not null then
    v_place_parts := array_append(v_place_parts, v_region);
  end if;
  if v_country_name is not null
     and lower(v_country_name) is distinct from lower(coalesce(v_city, '')) then
    v_place_parts := array_append(v_place_parts, v_country_name);
  end if;
  if coalesce(array_length(v_place_parts, 1), 0) > 0 then
    v_lines := array_append(
      v_lines,
      (case when v_tr then 'Konum: ' else 'Location: ' end) || array_to_string(v_place_parts, ', ')
    );
  end if;

  v_source := public.admin_signup_channel_label(
    v_data ->> 'signup_channel',
    v_data ->> 'signup_sub_channel',
    case when v_tr then 'tr' else 'en' end
  );
  if v_source is not null then
    v_referrer := nullif(btrim(coalesce(v_data ->> 'signup_referrer_host', '')), '');
    v_utm := nullif(btrim(coalesce(v_data ->> 'signup_utm_source', '')), '');
    if v_referrer is not null and position(lower(v_referrer) in lower(v_source)) = 0 then
      v_source := v_source || ' (' || v_referrer || ')';
    elsif v_utm is not null and position(lower(v_utm) in lower(v_source)) = 0 then
      v_source := v_source || ' (utm:' || v_utm || ')';
    end if;
    v_lines := array_append(
      v_lines,
      (case when v_tr then 'Kaynak: ' else 'Source: ' end) || v_source
    );
  end if;

  v_status := nullif(btrim(coalesce(v_data ->> 'update_status', '')), '');
  v_required := nullif(btrim(coalesce(v_data ->> 'required_version', '')), '');
  v_current := nullif(btrim(coalesce(v_data ->> 'current_app_version', '')), '');
  v_signup_version := nullif(btrim(coalesce(v_data ->> 'signup_app_version', '')), '');
  if v_status = 'pending' then
    if v_tr then
      v_lines := array_append(
        v_lines,
        'Eski sürüm · güncelleme ekranı bekliyor'
          || case when v_required is not null then ' (en az ' || v_required || ')' else '' end
      );
    else
      v_lines := array_append(
        v_lines,
        'Old version · update screen pending'
          || case when v_required is not null then ' (min ' || v_required || ')' else '' end
      );
    end if;
  elsif v_status = 'updated' then
    if v_tr then
      v_lines := array_append(
        v_lines,
        'Güncellendi'
          || case
               when v_signup_version is not null and v_current is not null
                    and v_signup_version <> v_current
                 then ': ' || v_signup_version || ' → ' || v_current
               when v_current is not null then ': ' || v_current
               else ''
             end
      );
    else
      v_lines := array_append(
        v_lines,
        'Updated'
          || case
               when v_signup_version is not null and v_current is not null
                    and v_signup_version <> v_current
                 then ': ' || v_signup_version || ' -> ' || v_current
               when v_current is not null then ': ' || v_current
               else ''
             end
      );
    end if;
  end if;

  return array_to_string(v_lines, E'\n');
end;
$$;

revoke all on function public.admin_signup_alert_body(text, jsonb, text) from public, anon, authenticated;

-- Mevcut kayıt bildirimlerini (tüm yönetici kopyalarını) günceller.
create or replace function public.sync_admin_signup_alerts(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_row record;
  v_username text;
  v_data jsonb;
  v_details jsonb;
  v_merged jsonb;
  v_body text;
  v_lang text;
begin
  if p_user_id is null then
    return;
  end if;

  select pr.username into v_username
    from public.profiles pr
   where pr.id = p_user_id;

  for v_row in
    select n.id, n.data,
           coalesce(nullif(lower(btrim(pp.language)), ''), 'tr') as language
      from public.notifications n
      left join public.profiles_private pp on pp.user_id = n.user_id
     where n.kind = 'system'
       and n.data ->> 'source' = 'admin_alert'
       and n.data ->> 'event' = 'registered'
       and n.data ->> 'user_id' = p_user_id::text
     for update of n
  loop
    v_data := coalesce(v_row.data, '{}'::jsonb);
    v_details := public.admin_signup_alert_details(p_user_id, v_data);
    v_merged := v_data || v_details;
    v_lang := case when v_row.language = 'tr' then 'tr' else 'en' end;
    v_body := public.admin_signup_alert_body(v_username, v_merged, v_lang);

    if v_merged is distinct from v_data
       or coalesce(v_data ->> 'body', '') is distinct from v_body then
      v_merged := jsonb_set(v_merged, '{body}', to_jsonb(v_body), true);
      update public.notifications n
         set data = v_merged
       where n.id = v_row.id;
    end if;
  end loop;
end;
$$;

revoke all on function public.sync_admin_signup_alerts(uuid) from public, anon, authenticated;

create or replace function public.tg_sync_admin_signup_alert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    perform public.sync_admin_signup_alerts(new.user_id);
  exception when others then
    -- Bildirim zenginleştirme hatası kayıt/cihaz bilgisi yazımını geri almaz.
    raise warning 'sync_admin_signup_alerts failed: %', sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.tg_sync_admin_signup_alert() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Kayıt cihazı/istemci/edinim değişikliklerinde bildirimi tazele
-- ---------------------------------------------------------------------------

drop trigger if exists sync_admin_signup_alert_on_stable_device on public.user_device_stable;
create trigger sync_admin_signup_alert_on_stable_device
  after insert or update of app_version, platform, os_name, os_version,
    device_model, device_brand, signup_country, signup_city
  on public.user_device_stable
  for each row
  execute function public.tg_sync_admin_signup_alert();

drop trigger if exists sync_admin_signup_alert_on_client_info on public.user_client_info;
create trigger sync_admin_signup_alert_on_client_info
  after insert or update of platform, os_name, os_version, device_model, app_version
  on public.user_client_info
  for each row
  execute function public.tg_sync_admin_signup_alert();

drop trigger if exists sync_admin_signup_alert_on_acquisition on public.user_acquisition;
create trigger sync_admin_signup_alert_on_acquisition
  after insert or update of channel, sub_channel, signup_country, signup_region,
    signup_city, utm_source, referrer_host, landing_path, invite_code, agency_code
  on public.user_acquisition
  for each row
  execute function public.tg_sync_admin_signup_alert();

-- ---------------------------------------------------------------------------
-- 4) Yeni kayıt bildirimi: canlı tanımla aynı akış + cihaz/sürüm/konum alanları
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.notify_admins_account_event(p_event text, p_user_id uuid, p_actor text DEFAULT 'self'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_admin record;
  v_username text;
  v_title text;
  v_body text;
  v_link text;
  v_kind_event text := case when p_event = 'registered' then 'registered' else 'deleted' end;
  v_details jsonb := '{}'::jsonb;
begin
  if p_user_id is null then
    return;
  end if;
  if p_event not in ('registered', 'deleted') then
    return;
  end if;

  select pr.username into v_username
  from public.profiles pr
  where pr.id = p_user_id;

  -- Silinen hesabın kayıt bildirimleri kişisel veri taşımasın; silme olayı
  -- aşağıda ayrı bir bildirim olarak yöneticilere iletilir.
  if p_event = 'deleted' then
    delete from public.notifications n
     where n.kind = 'system'
       and n.data ->> 'source' = 'admin_alert'
       and n.data ->> 'event' = 'registered'
       and n.data ->> 'user_id' = p_user_id::text;
  end if;

  -- Yönetici panelinden silinen hesaplar için ayrıca bildirim üretilmez;
  -- yalnızca kullanıcının kendi silme işlemi bildirilir.
  if p_event = 'deleted' and p_actor is distinct from 'self' then
    return;
  end if;

  if p_event = 'registered' then
    begin
      v_details := public.admin_signup_alert_details(p_user_id, '{}'::jsonb);
    exception when others then
      v_details := '{}'::jsonb;
      raise warning 'admin_signup_alert_details failed: %', sqlerrm;
    end;
  end if;

  for v_admin in
    select am.user_id, pp.language
      from public.admin_members am
      join public.profiles_private pp on pp.user_id = am.user_id
     where am.active
       and pp.status = 'active'
       and (
         am.role = 'super_admin'
         or exists (
           select 1 from public.admin_role_permissions rp
            where rp.role = am.role and rp.permission = 'users.view'
         )
         or exists (
           select 1 from public.admin_member_permissions mp
            where mp.user_id = am.user_id and mp.permission = 'users.view'
         )
       )
     order by am.user_id
  loop
    if not public.notifications_enabled(v_admin.user_id, 'admin_alert') then
      continue;
    end if;

    -- Aynı olay aynı yöneticiye iki kez yazılmasın (tekrar denemeler,
    -- ilerideki faz güncellemeleri).
    if exists (
      select 1 from public.notifications n
       where n.user_id = v_admin.user_id
         and n.kind = 'system'
         and n.data ->> 'source' = 'admin_alert'
         and n.data ->> 'event' = v_kind_event
         and n.data ->> 'user_id' = p_user_id::text
    ) then
      continue;
    end if;

    if v_admin.language = 'tr' then
      if p_event = 'registered' then
        v_title := 'Yeni kullanıcı kaydı';
        begin
          v_body := public.admin_signup_alert_body(v_username, v_details, 'tr');
        exception when others then
          v_body := '@' || coalesce(v_username, 'Bir kullanıcı') || ' kayıt oldu';
        end;
      else
        v_title := 'Hesap silindi';
        v_body := '@' || coalesce(v_username, 'Bir kullanıcı') || ' hesabını sildi';
      end if;
    else
      if p_event = 'registered' then
        v_title := 'New user registration';
        begin
          v_body := public.admin_signup_alert_body(v_username, v_details, 'en');
        exception when others then
          v_body := '@' || coalesce(v_username, 'A user') || ' signed up';
        end;
      else
        v_title := 'Account deleted';
        v_body := '@' || coalesce(v_username, 'A user') || ' deleted their account';
      end if;
    end if;

    v_link := case
      when p_event = 'registered' then '/admin/users/' || p_user_id::text
      else '/admin/dashboard'
    end;

    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      'account',
      p_user_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', v_kind_event,
        'title', v_title,
        'body', v_body,
        'deep_link', v_link,
        'user_id', p_user_id::text
      ) || case when p_event = 'registered' then v_details else '{}'::jsonb end
    );

    -- Kayıtlı ve etkin cihazı olan yöneticiye push da kuyruklanır.
    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'admin_alert',
        'admin_alert:' || v_kind_event || ':' || p_user_id::text
          || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', v_link,
            'type', 'admin_alert',
            'event', v_kind_event,
            'user_id', p_user_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;
end;
$function$;

revoke all on function public.notify_admins_account_event(text, uuid, text)
  from public, anon, authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270626000000', 'signup_alert_device_update_state')
on conflict (version) do update set name = excluded.name;

commit;
