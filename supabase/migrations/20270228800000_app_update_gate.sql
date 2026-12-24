-- Eski sürümdeki kullanıcı için canlı yönetilen "güncelleme kapısı".
--
-- Yönetici iki şeyi panelden anında değiştirir (sürüm yayını gerekmez):
--   min_supported_version → bu değerin altındaki yapımlar "eski" sayılır
--   update_note_tr/en     → karşılama ekranının mesajı (boşsa uygulamanın
--                           kendi diliyle yerleşik metin gösterilir)
--
-- Kapı iki yerde çalışır:
--   1) Bildirimdeki data.min_version kullanıcı yapımından yüksekse doğrudan
--      güncelleme ekranına yönlendirilir.
--   2) Kullanıcının yapımla olmayan bir rotaya giden bağlantı (expo-router
--      "unmatched route") artık güncelleme ekranını karşılar.
--
-- get_app_launch_config() zaten her açılışta okunuyor (anon dahil); yeni alanlar
-- aynı çağrıya eklendi, istemci ek istek atmaz.

begin;

-- ---------------------------------------------------------------------------
-- 1) Kolonlar
-- ---------------------------------------------------------------------------

alter table public.platform_settings
  add column if not exists min_supported_version text not null default '1.0.0';

alter table public.platform_settings
  add column if not exists update_note_tr text;

alter table public.platform_settings
  add column if not exists update_note_en text;

do $mig$
begin
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.platform_settings'::regclass
      and conname = 'platform_settings_min_supported_version_format'
  ) then
    alter table public.platform_settings
      add constraint platform_settings_min_supported_version_format check (
        min_supported_version ~ '^[0-9]{1,3}(\.[0-9]{1,4}){0,2}$'
      );
  end if;

  if not exists (
    select 1 from pg_constraint where conrelid = 'public.platform_settings'::regclass
      and conname = 'platform_settings_update_note_length'
  ) then
    alter table public.platform_settings
      add constraint platform_settings_update_note_length check (
        coalesce(char_length(update_note_tr), 0) <= 280
        and coalesce(char_length(update_note_en), 0) <= 280
      );
  end if;
end
$mig$;

-- ---------------------------------------------------------------------------
-- 2) İstemci okuması: açılış yapılandırması + sürüm kapısı tek çağrıda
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
      'updated_at', null
    )
  );
$$;

revoke all on function public.get_app_launch_config() from public, anon;
grant execute on function public.get_app_launch_config() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Yönetici yazması
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_app_update_gate(
  p_min_version text,
  p_note_tr text default null,
  p_note_en text default null,
  p_reason text default null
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

  select ps.min_supported_version, ps.update_note_tr, ps.update_note_en
  into v_before
  from public.platform_settings ps
  where ps.id = 1
  for update;

  update public.platform_settings
  set min_supported_version = v_min,
      update_note_tr = v_tr,
      update_note_en = v_en
  where id = 1
  returning
    min_supported_version as min_version,
    update_note_tr as note_tr,
    update_note_en as note_en,
    updated_at as updated_at
  into v_after;

  perform public.admin_log(
    'app_update_gate_updated',
    'platform_settings',
    '1',
    jsonb_build_object(
      'min_version', v_before.min_supported_version,
      'has_note_tr', nullif(btrim(coalesce(v_before.update_note_tr, '')), '') is not null,
      'has_note_en', nullif(btrim(coalesce(v_before.update_note_en, '')), '') is not null
    ),
    jsonb_build_object(
      'min_version', v_after.min_version,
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
    'updated_at', v_after.updated_at
  );
end;
$$;

revoke all on function public.admin_set_app_update_gate(text, text, text, text) from public, anon;
grant execute on function public.admin_set_app_update_gate(text, text, text, text) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228800000', 'app_update_gate')
on conflict (version) do nothing;

commit;
