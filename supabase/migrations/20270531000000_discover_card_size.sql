-- 20270531000000_discover_card_size.sql
-- Kişiler (Keşfet) kişi kartı pencerelerinin boyutu.
--
-- Yönetici panelinden büyütülüp küçültülebilir: bir satırda kaç kişi
-- penceresinin yan yana duracağı (sütun sayısı) seçilir:
--   1 = Büyük  (tek pencere, tam genişlik)
--   2 = Orta   (iki pencere — varsayılan, bugünkü görünüm)
--   3 = Küçük  (üç pencere)
-- Önizleme yönetici panelinde çizilir; uygulama değeri
-- get_discover_layout_settings() ile okur (istemcide kısa önbelleklenir).
--
--   * platform_settings.discover_card_columns : smallint, 1–3, varsayılan 2
--   * admin_get_discover_layout_settings() : settings.view
--   * admin_update_discover_layout_settings(p_card_columns, p_reason) :
--       settings.manage, gerekçe >= 3 karakter, denetim kaydı
--       'discover_layout_settings_updated'
--   * get_discover_layout_settings() : istemci (authenticated)
begin;

alter table public.platform_settings
  add column if not exists discover_card_columns smallint not null default 2;

comment on column public.platform_settings.discover_card_columns is
  'Kişiler (Keşfet) kişi kartı pencere boyutu: bir satırdaki sütun sayısı (1 büyük, 2 orta, 3 küçük).';

alter table public.platform_settings
  drop constraint if exists platform_settings_discover_card_columns_check;
alter table public.platform_settings
  add constraint platform_settings_discover_card_columns_check
  check (discover_card_columns between 1 and 3);

create or replace function public.get_discover_layout_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'card_columns', coalesce(ps.discover_card_columns, 2)::integer
  )
  from public.platform_settings ps
  where ps.id = 1;
$$;

revoke all on function public.get_discover_layout_settings() from public, anon;
grant execute on function public.get_discover_layout_settings() to authenticated, service_role;

create or replace function public.admin_get_discover_layout_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_columns integer;
  v_updated_at timestamptz;
begin
  perform public.admin_require('settings.view');

  select ps.discover_card_columns::integer, ps.updated_at
  into v_columns, v_updated_at
  from public.platform_settings ps
  where ps.id = 1;

  return jsonb_build_object(
    'card_columns', coalesce(v_columns, 2),
    'updated_at', v_updated_at
  );
end;
$$;

revoke all on function public.admin_get_discover_layout_settings() from public, anon;
grant execute on function public.admin_get_discover_layout_settings() to authenticated;

create or replace function public.admin_update_discover_layout_settings(
  p_card_columns integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before integer;
  v_updated_at timestamptz;
begin
  perform public.admin_require('settings.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if p_card_columns is null or p_card_columns not between 1 and 3 then
    raise exception 'discover_card_columns_1_3' using errcode = '22023';
  end if;

  select ps.discover_card_columns::integer
  into v_before
  from public.platform_settings ps
  where ps.id = 1
  for update;

  update public.platform_settings
  set discover_card_columns = p_card_columns::smallint
  where id = 1
  returning updated_at into v_updated_at;

  perform public.admin_log(
    'discover_layout_settings_updated',
    'platform_settings',
    '1',
    jsonb_build_object('discover_card_columns', coalesce(v_before, 2)),
    jsonb_build_object('discover_card_columns', p_card_columns),
    v_reason
  );

  return jsonb_build_object(
    'card_columns', p_card_columns,
    'updated_at', v_updated_at
  );
end;
$$;

revoke all on function public.admin_update_discover_layout_settings(integer, text) from public, anon;
grant execute on function public.admin_update_discover_layout_settings(integer, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270531000000', 'discover_card_size')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
