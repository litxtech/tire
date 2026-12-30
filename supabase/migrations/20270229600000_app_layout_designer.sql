-- Uygulama yerleşim tasarımı (sürükle-bırak editörü).
--
-- Yönetici panelindeki "Yerleşim Stüdyosu" iki belge tutar:
--   app_layout_draft : editörde üzerinde çalışılan taslak (yalnız yöneticiler)
--   app_layout_live  : yayınlanmış belge; uygulama bunu okur ve anında uygular
--
-- Uygulama tarafında yazma yolu yoktur: canlı belge RLS üzerinden yalnızca
-- SELECT edilebilir, değişiklikler SECURITY DEFINER RPC'lerden geçer.
-- Belge yapısı istemcide tanımlıdır (app/src/features/appLayout, admin/src/lib/layoutCatalog.ts);
-- sunucu yapıyı doğrular ama öğe kataloğunu bilmez. Böylece yeni bir buton yalnızca
-- uygulama derlemesiyle kataloğa eklenir, veritabanı göçü gerektirmez ve taslakta
-- tanınmayan anahtar korunur.
--
-- Serbest (float) konumlar piksel değil YÜZDE olarak saklanır: 360px ile 430px
-- genişliğindeki cihazlar aynı tasarımı oransal olarak uygular.

create table if not exists public.app_layout_draft (
  id smallint primary key default 1 constraint app_layout_draft_singleton check (id = 1),
  doc jsonb not null default '{"version": 1, "nodes": []}'::jsonb,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.app_layout_live (
  id smallint primary key default 1 constraint app_layout_live_singleton check (id = 1),
  doc jsonb not null default '{"version": 1, "nodes": []}'::jsonb,
  version integer not null default 1 constraint app_layout_version_positive check (version > 0),
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz not null default now()
);

comment on table public.app_layout_draft is 'Yerleşim Stüdyosunda düzenlenmekte olan taslak belge (tek satır).';
comment on table public.app_layout_live is 'Uygulamanın okuduğu yayınlanmış yerleşim belgesi (tek satır).';
comment on column public.app_layout_live.doc is '{version, nodes:[{key,screen,zone,order,visible,place,size,shape,label_tr,label_en,float:{x,y,w}}]}';
comment on column public.app_layout_live.version is 'Her yayınlamada bir artar; uygulama önbelleğini bununla geçersiz kılar.';

alter table public.app_layout_draft enable row level security;
alter table public.app_layout_live enable row level security;

-- Taslak: istemciden hiç okunamaz/yazılamaz; yalnız SECURITY DEFINER RPC'ler erişir.
drop policy if exists app_layout_draft_no_client on public.app_layout_draft;

revoke all on table public.app_layout_draft from public, anon, authenticated;

-- Canlı belge: uygulama (oturumlu ve oturumsuz) yalnızca okur.
drop policy if exists app_layout_live_read on public.app_layout_live;
create policy app_layout_live_read on public.app_layout_live
  for select to anon, authenticated using (true);

revoke all on table public.app_layout_live from public, anon, authenticated;
grant select on table public.app_layout_live to anon, authenticated;

-- Realtime: yayınlama anında uygulamaya düşer.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'app_layout_live'
     ) then
    alter publication supabase_realtime add table public.app_layout_live;
  end if;
end $$;

insert into public.admin_permissions_catalog (permission, description)
values
  ('layout.view', 'Yerleşim stüdyosunu görüntüleme'),
  ('layout.manage', 'Uygulama yerleşimini düzenleme ve yayınlama')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'layout.view'),
  ('super_admin', 'layout.manage'),
  ('admin', 'layout.view'),
  ('admin', 'layout.manage')
on conflict (role, permission) do nothing;

-- ---------------------------------------------------------------------------
-- Belge doğrulama: serbest biçimli jsonb'ı yalnızca izinli alanları taşıyan
-- kanonik bir belgeye indirger. Tanıdık olmayan öğe anahtarı KORUNUR (uygulama
-- kataloğu derlemeyle genişler), tanıdık olmayan ekran/alan/boyut atılır.
-- ---------------------------------------------------------------------------
create or replace function public.app_layout_validate(p_doc jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_nodes jsonb;
  v_node jsonb;
  v_key text;
  v_screen text;
  v_zone text;
  v_place text;
  v_size text;
  v_shape text;
  v_float jsonb;
  v_clean jsonb := '[]'::jsonb;
  v_seen text[] := '{}';
  v_count integer;
begin
  if p_doc is null or jsonb_typeof(p_doc) <> 'object' then
    raise exception 'invalid_layout_doc' using errcode = '22023';
  end if;

  v_nodes := p_doc -> 'nodes';
  if jsonb_typeof(v_nodes) <> 'array' then
    raise exception 'invalid_layout_doc' using errcode = '22023';
  end if;

  select count(*) into v_count from jsonb_array_elements(v_nodes);
  if v_count > 400 then
    raise exception 'layout_too_large' using errcode = '22023';
  end if;

  for v_node in select value from jsonb_array_elements(v_nodes) loop
    if jsonb_typeof(v_node) <> 'object' then
      raise exception 'invalid_layout_node' using errcode = '22023';
    end if;

    v_key := lower(btrim(coalesce(v_node ->> 'key', '')));
    if char_length(v_key) < 3 or char_length(v_key) > 80
       or v_key !~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$' then
      raise exception 'invalid_layout_key' using errcode = '22023';
    end if;

    if v_key = any (v_seen) then
      raise exception 'duplicate_layout_key' using errcode = '22023';
    end if;
    v_seen := array_append(v_seen, v_key);

    v_screen := lower(btrim(coalesce(v_node ->> 'screen', '')));
    if v_screen not in ('tabs', 'discover', 'profile') then
      raise exception 'invalid_layout_screen' using errcode = '22023';
    end if;

    v_zone := lower(btrim(coalesce(v_node ->> 'zone', '')));
    if v_zone !~ '^[a-z][a-z0-9_.]{1,39}$' then
      raise exception 'invalid_layout_zone' using errcode = '22023';
    end if;

    v_place := lower(btrim(coalesce(v_node ->> 'place', 'flow')));
    if v_place not in ('flow', 'float') then
      raise exception 'invalid_layout_place' using errcode = '22023';
    end if;

    v_size := lower(btrim(coalesce(v_node ->> 'size', '')));
    if v_size <> '' and v_size not in ('sm', 'md', 'lg') then
      raise exception 'invalid_layout_size' using errcode = '22023';
    end if;

    v_shape := lower(btrim(coalesce(v_node ->> 'shape', '')));
    if v_shape <> '' and v_shape not in (
      'default', 'pill', 'circle', 'card', 'strip', 'window', 'tile', 'chip', 'compact', 'wide'
    ) then
      raise exception 'invalid_layout_shape' using errcode = '22023';
    end if;

    -- Serbest konum: yüzde tabanlı, güvenli alan içinde tutulur.
    if v_place = 'float' then
      v_float := v_node -> 'float';
      if jsonb_typeof(v_float) <> 'object' then
        raise exception 'invalid_layout_position' using errcode = '22023';
      end if;
      if (v_float ->> 'x')::numeric is null
         or (v_float ->> 'y')::numeric is null
         or (v_float ->> 'x')::numeric < 0 or (v_float ->> 'x')::numeric > 100
         or (v_float ->> 'y')::numeric < 0 or (v_float ->> 'y')::numeric > 100 then
        raise exception 'invalid_layout_position' using errcode = '22023';
      end if;
      if v_float ? 'w'
         and ((v_float ->> 'w')::numeric < 10 or (v_float ->> 'w')::numeric > 100) then
        raise exception 'invalid_layout_position' using errcode = '22023';
      end if;
    else
      v_float := null;
    end if;

    v_clean := v_clean || jsonb_strip_nulls(jsonb_build_object(
      'key', v_key,
      'screen', v_screen,
      'zone', v_zone,
      'order', case
        when jsonb_typeof(v_node -> 'order') = 'number'
          then least(greatest(floor((v_node ->> 'order')::numeric)::int, 0), 9999)
        else 0
      end,
      'visible', coalesce((v_node ->> 'visible')::boolean, true),
      'place', v_place,
      'size', nullif(v_size, ''),
      'shape', nullif(v_shape, ''),
      'label_tr', case
        when char_length(btrim(coalesce(v_node ->> 'label_tr', ''))) between 1 and 40
        then btrim(v_node ->> 'label_tr')
        else null
      end,
      'label_en', case
        when char_length(btrim(coalesce(v_node ->> 'label_en', ''))) between 1 and 40
        then btrim(v_node ->> 'label_en')
        else null
      end,
      'float', case when v_float is null then null else jsonb_strip_nulls(jsonb_build_object(
        'x', round(((v_float ->> 'x')::numeric)::numeric, 2),
        'y', round(((v_float ->> 'y')::numeric)::numeric, 2),
        'w', case when v_float ? 'w'
                  then round(((v_float ->> 'w')::numeric)::numeric, 2)
                  else null end
      )) end
    ));
  end loop;

  return jsonb_build_object('version', 1, 'nodes', v_clean);
end;
$$;

revoke all on function public.app_layout_validate(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Yönetici RPC'leri
-- ---------------------------------------------------------------------------

-- VOLATILE olmalı: ilk okumada tek satırlık taslak kaydı yoksa oluşturulur.
create or replace function public.admin_layout_get()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_draft public.app_layout_draft;
  v_live public.app_layout_live;
begin
  perform public.admin_require('layout.view');

  select * into v_draft from public.app_layout_draft where id = 1;
  select * into v_live from public.app_layout_live where id = 1;

  if v_draft.id is null then
    insert into public.app_layout_draft (id, doc)
    values (1, '{"version": 1, "nodes": []}'::jsonb)
    on conflict (id) do nothing
    returning * into v_draft;
  end if;

  return jsonb_build_object(
    'draft', coalesce(v_draft.doc, '{"version": 1, "nodes": []}'::jsonb),
    'draft_updated_at', v_draft.updated_at,
    'draft_updated_by', v_draft.updated_by,
    'live', coalesce(v_live.doc, '{"version": 1, "nodes": []}'::jsonb),
    'live_version', coalesce(v_live.version, 0),
    'live_published_at', v_live.published_at,
    'live_published_by', v_live.published_by,
    'dirty', coalesce(v_draft.doc is distinct from v_live.doc, true)
  );
end;
$$;

revoke all on function public.admin_layout_get() from public, anon;
grant execute on function public.admin_layout_get() to authenticated;

create or replace function public.admin_layout_save_draft(p_doc jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean jsonb;
  v_before public.app_layout_draft;
begin
  perform public.admin_require('layout.manage');

  v_clean := public.app_layout_validate(p_doc);

  select * into v_before from public.app_layout_draft where id = 1 for update;

  insert into public.app_layout_draft (id, doc, updated_by, updated_at)
  values (1, v_clean, (select auth.uid()), now())
  on conflict (id) do update
    set doc = excluded.doc,
        updated_by = excluded.updated_by,
        updated_at = now();

  perform public.admin_log(
    'layout.draft.save',
    'app_layout',
    '1',
    case when v_before.id is null then null else jsonb_build_object('nodes', jsonb_array_length(v_before.doc -> 'nodes')) end,
    jsonb_build_object('nodes', jsonb_array_length(v_clean -> 'nodes')),
    null
  );

  return jsonb_build_object(
    'doc', v_clean,
    'updated_at', (select updated_at from public.app_layout_draft where id = 1)
  );
end;
$$;

revoke all on function public.admin_layout_save_draft(jsonb) from public, anon;
grant execute on function public.admin_layout_save_draft(jsonb) to authenticated;

create or replace function public.admin_layout_publish()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_draft jsonb;
  v_before public.app_layout_live;
  v_after public.app_layout_live;
begin
  perform public.admin_require('layout.manage');

  select doc into v_draft from public.app_layout_draft where id = 1 for update;
  if v_draft is null then
    v_draft := '{"version": 1, "nodes": []}'::jsonb;
  end if;

  v_draft := public.app_layout_validate(v_draft);

  select * into v_before from public.app_layout_live where id = 1 for update;

  insert into public.app_layout_live (id, doc, version, published_by, published_at)
  values (
    1,
    v_draft,
    coalesce(v_before.version, 0) + 1,
    (select auth.uid()),
    now()
  )
  on conflict (id) do update
    set doc = excluded.doc,
        version = public.app_layout_live.version + 1,
        published_by = excluded.published_by,
        published_at = excluded.published_at
  returning * into v_after;

  perform public.admin_log(
    'layout.publish',
    'app_layout',
    '1',
    case when v_before.id is null then null
         else jsonb_build_object('version', v_before.version) end,
    jsonb_build_object('version', v_after.version, 'nodes', jsonb_array_length(v_after.doc -> 'nodes')),
    null
  );

  return jsonb_build_object(
    'version', v_after.version,
    'published_at', v_after.published_at,
    'doc', v_after.doc
  );
end;
$$;

revoke all on function public.admin_layout_publish() from public, anon;
grant execute on function public.admin_layout_publish() to authenticated;

-- Taslağı yayındaki haline geri sarar (yayınlanmamış denemeleri çöpe atar).
create or replace function public.admin_layout_revert_draft()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_live jsonb;
begin
  perform public.admin_require('layout.manage');

  select doc into v_live from public.app_layout_live where id = 1;
  if v_live is null then
    v_live := '{"version": 1, "nodes": []}'::jsonb;
  end if;

  insert into public.app_layout_draft (id, doc, updated_by, updated_at)
  values (1, v_live, (select auth.uid()), now())
  on conflict (id) do update
    set doc = excluded.doc,
        updated_by = excluded.updated_by,
        updated_at = now();

  perform public.admin_log(
    'layout.draft.revert',
    'app_layout',
    '1',
    null,
    jsonb_build_object('nodes', jsonb_array_length(v_live -> 'nodes')),
    null
  );

  return jsonb_build_object('doc', v_live);
end;
$$;

revoke all on function public.admin_layout_revert_draft() from public, anon;
grant execute on function public.admin_layout_revert_draft() to authenticated;
