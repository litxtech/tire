-- Keşfet ekranındaki ülke filtre çiplerinin sırası yönetici panelinden
-- yönetilir. Listede öne alınan ülkeler çiplerde bu sırayla görünür;
-- listede olmayan ülkeler kullanıcı sayısına göre arkadan sıralanır.

alter table public.platform_settings
  add column if not exists discover_country_order text[] not null
  default array['VE', 'CO', 'MA', 'EG', 'PH', 'TR']::text[];

alter table public.platform_settings
  drop constraint if exists platform_settings_discover_country_order_check;
alter table public.platform_settings
  add constraint platform_settings_discover_country_order_check
  check (cardinality(discover_country_order) <= 60);

create or replace function public.get_discover_country_order()
returns text[]
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select ps.discover_country_order
     from public.platform_settings ps
     where ps.id = 1),
    array['VE', 'CO', 'MA', 'EG', 'PH', 'TR']::text[]
  );
$$;

revoke all on function public.get_discover_country_order() from public;
grant execute on function public.get_discover_country_order() to anon, authenticated;

create or replace function public.admin_get_discover_country_order()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_order text[];
  v_countries jsonb;
  v_updated_at timestamptz;
begin
  perform public.admin_require('settings.view');

  select ps.discover_country_order, ps.updated_at
  into v_order, v_updated_at
  from public.platform_settings ps
  where ps.id = 1;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'code', c.code::text,
        'name_en', c.name_en,
        'name_tr', c.name_tr
      )
      order by c.name_tr
    ),
    '[]'::jsonb
  )
  into v_countries
  from public.countries c
  where c.active = true;

  return jsonb_build_object(
    'order', coalesce(v_order, array['VE', 'CO', 'MA', 'EG', 'PH', 'TR']::text[]),
    'countries', v_countries,
    'updated_at', v_updated_at
  );
end;
$$;

revoke all on function public.admin_get_discover_country_order() from public, anon;
grant execute on function public.admin_get_discover_country_order() to authenticated;

create or replace function public.admin_set_discover_country_order(
  p_country_codes text[],
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_codes text[];
  v_invalid text[];
  v_before text[];
  v_after text[];
  v_updated_at timestamptz;
begin
  perform public.admin_require('settings.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if p_country_codes is null then
    raise exception 'invalid_country_order' using errcode = '22023';
  end if;

  if cardinality(p_country_codes) > 60 then
    raise exception 'country_order_too_long' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_country_codes) as item(code)
    where item.code is null or btrim(item.code) !~ '^[A-Za-z]{2}$'
  ) then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;

  select coalesce(array_agg(upper(btrim(item.code)) order by item.ord), array[]::text[])
  into v_codes
  from unnest(p_country_codes) with ordinality as item(code, ord);

  if (select count(*) from unnest(v_codes) as chosen(code))
     <> (select count(distinct chosen.code) from unnest(v_codes) as chosen(code)) then
    raise exception 'duplicate_country_code' using errcode = '22023';
  end if;

  select coalesce(array_agg(chosen.code order by chosen.code), array[]::text[])
  into v_invalid
  from (
    select distinct unnest(v_codes) as code
  ) as chosen
  where not exists (
    select 1
    from public.countries c
    where c.code::text = chosen.code and c.active = true
  );

  if cardinality(v_invalid) > 0 then
    raise exception 'unknown_country_code';
  end if;

  select ps.discover_country_order
  into v_before
  from public.platform_settings ps
  where ps.id = 1
  for update;

  update public.platform_settings
  set discover_country_order = v_codes
  where id = 1
  returning discover_country_order, updated_at
  into v_after, v_updated_at;

  perform public.admin_log(
    'discover_country_order_updated',
    'platform_settings',
    '1',
    jsonb_build_object('discover_country_order', v_before),
    jsonb_build_object('discover_country_order', v_after),
    v_reason
  );

  return jsonb_build_object(
    'order', v_after,
    'updated_at', v_updated_at
  );
end;
$$;

revoke all on function public.admin_set_discover_country_order(text[], text) from public, anon;
grant execute on function public.admin_set_discover_country_order(text[], text) to authenticated;
