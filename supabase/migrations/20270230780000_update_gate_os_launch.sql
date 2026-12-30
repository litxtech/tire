-- =============================================================================
-- 20270230780000_update_gate_os_launch.sql
--
-- Güncelleme ekranını işletim sistemine göre hedefleme + açılışta gösterme.
--
-- Önceki durum (20270228800000): min_supported_version / update_note_tr /
-- update_note_en tek küresel setti; güncelleme ekranı yalnızca bildirimdeki
-- data.min_version çelişince ya da yapımda olmayan bir rotaya gidince açılıyordu.
--
-- Bu migration:
--   * platform_settings.update_gate_platform ('all' | 'android' | 'ios')
--     ekler. Yönetici panelinden "güncelleme ekranını" yalnız Android'e,
--     yalnız iOS'a ya da tümüne göndermek mümkün olur.
--   * get_app_launch_config() aynı yük içinde update_gate_platform döndürür.
--   * admin_set_app_update_gate() sonda p_platform parametresi alır (varsayılan
--     null = mevcut hedefi koru); eski 4 parametreli çağrılar hedefi sıfırlamaz.
--
-- İstemci (features/appUpdate) bu ayarı soğuk açılışta bir kez değerlendirir ve
-- yalnızca ilgili işletim sistemindeki eski sürüm kullanıcıya güncelleme
-- ekranını gösterir. Görüşme/sohbet sırasında veya uygulama arka plandan öne
-- gelirken ekran açılmaz; kullanıcı uygulamayı kapatıp yeniden açtığında görür.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Hedef işletim sistemi kolonu + kısıt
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

-- ---------------------------------------------------------------------------
-- 2) Açılış yapılandırması (canlı tanımla birebir aynı + yeni alan)
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- 3) Yönetici yazması (p_platform sonda varsayılanlı; eski çağrılar uyumlu)
-- ---------------------------------------------------------------------------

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

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230780000', 'update_gate_os_launch')
on conflict (version) do nothing;

commit;
