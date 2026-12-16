-- Canlı özellik kontrolü: yönetici panelindeki "Özellik Kontrolü" ekranından
-- açılıp kapatılan uygulama öğeleri (sekmeler, alt sekmeler, ekranlar, butonlar).
-- Kayıt yoksa özellik açık kabul edilir; yalnızca yönetici değişiklikleri saklanır.

create table if not exists public.feature_controls (
  feature_key text primary key check (
    char_length(feature_key) between 3 and 80
    and feature_key ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$'
  ),
  enabled boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.feature_controls enable row level security;

drop policy if exists feature_controls_read on public.feature_controls;
create policy feature_controls_read on public.feature_controls
  for select to anon, authenticated using (true);

revoke all on table public.feature_controls from public, anon, authenticated;
grant select on table public.feature_controls to anon, authenticated;

-- Realtime: uygulama açık/kapalı değişikliklerini anında alır.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'feature_controls'
     ) then
    alter publication supabase_realtime add table public.feature_controls;
  end if;
end $$;

insert into public.admin_permissions_catalog (permission, description)
values ('features.manage', 'Uygulama özelliklerini açma ve kapatma')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'features.manage'),
  ('admin', 'features.manage')
on conflict (role, permission) do nothing;

create or replace function public.admin_feature_controls_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.admin_require('settings.view');

  select jsonb_build_object(
    'controls',
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'feature_key', fc.feature_key,
          'enabled', fc.enabled,
          'updated_at', fc.updated_at,
          'updated_by', fc.updated_by
        )
        order by fc.feature_key
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from public.feature_controls fc;

  return v_result;
end;
$$;

revoke all on function public.admin_feature_controls_list() from public, anon;
grant execute on function public.admin_feature_controls_list() to authenticated;

create or replace function public.admin_set_feature_control(
  p_feature_key text,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text := lower(btrim(coalesce(p_feature_key, '')));
  v_before public.feature_controls;
  v_after public.feature_controls;
begin
  perform public.admin_require('features.manage');

  if v_key = ''
     or char_length(v_key) > 80
     or v_key !~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$' then
    raise exception 'invalid_feature_key' using errcode = '22023';
  end if;

  if p_enabled is null then
    raise exception 'invalid_feature_state' using errcode = '22023';
  end if;

  select * into v_before
  from public.feature_controls
  where feature_key = v_key
  for update;

  insert into public.feature_controls (feature_key, enabled, updated_by, updated_at)
  values (v_key, p_enabled, (select auth.uid()), now())
  on conflict (feature_key) do update
    set enabled = excluded.enabled,
        updated_by = excluded.updated_by,
        updated_at = now()
  returning * into v_after;

  perform public.admin_log(
    'feature_control.set',
    'feature_control',
    v_key,
    case when v_before.feature_key is null then null
         else jsonb_build_object('enabled', v_before.enabled) end,
    jsonb_build_object('enabled', v_after.enabled),
    null
  );

  return jsonb_build_object(
    'feature_key', v_after.feature_key,
    'enabled', v_after.enabled,
    'updated_at', v_after.updated_at,
    'updated_by', v_after.updated_by
  );
end;
$$;

revoke all on function public.admin_set_feature_control(text, boolean) from public, anon;
grant execute on function public.admin_set_feature_control(text, boolean) to authenticated;
