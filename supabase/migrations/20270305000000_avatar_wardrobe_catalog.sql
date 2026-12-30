-- 2026-12-28 — Karakter gardırobu: yönetici onaylı, uygulama güncellemesi
-- gerektirmeyen uzaktan parça kataloğu (giysi, ayakkabı, terlik, saç, sakal).
--
-- Paket içi katmanlı karakter parçaları (app/src/features/avatarBuilder/wardrobe.generated.ts)
-- uygulamayla gelmeye devam eder. Bu tablo, uygulama yeniden yayımlanmadan
-- yeni parça eklenmesini sağlar:
--   * Yönetici panelinde parça oluşturulur, taban manken üzerinde canlı önizlenir
--     (taslak) ve onaylanınca "published" yapılır.
--   * Uygulama `get_avatar_wardrobe_catalog()` RPC'siyle yalnızca yayındaki
--     (published) ve gizlenen (hidden) parçaları okur; "published" parçalar
--     gardırop ızgarasında listelenir, "hidden" parçalar listelenmez ama
--     kullanıcının kayıtlı karakteri bozulmasın diye çözümlenmeye devam eder.
--     "draft" parçalar uygulamaya hiçbir koşulda dönmez.
--   * Parça kodu (code) kalıcı kimliktir: kaydedilmiş karakterlerde bu kod
--     saklanır. Düzenlemede kod/cinsiyet/bölüm değiştirilemez.
--
-- Güvenlik: tabloda RLS açık, public/anon/authenticated için hiçbir yetki
-- yok. Yazma yalnızca admin_require('wardrobe.manage') isteyen admin
-- RPC'lerinden yapılır ve admin_log'a işlenir.

-- ---------------------------------------------------------------------------
-- Tablo
-- ---------------------------------------------------------------------------

create table if not exists public.avatar_wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (
    char_length(code) between 7 and 60
    and code ~ '^[fm]-(top|bottom|shoes|slippers|hair|beard)-[a-z0-9][a-z0-9-]{0,47}$'
  ),
  gender text not null check (gender in ('female', 'male')),
  slot text not null check (slot in ('top', 'bottom', 'shoes', 'slippers', 'hair', 'beard')),
  name jsonb not null default '{}'::jsonb check (jsonb_typeof(name) = 'object'),
  color_name jsonb not null default '{}'::jsonb check (jsonb_typeof(color_name) = 'object'),
  swatch text not null check (swatch ~ '^#[0-9A-Fa-f]{6}$'),
  layer_url text not null check (
    char_length(layer_url) between 12 and 1000 and layer_url ~ '^https://'
  ),
  layer_x integer not null check (layer_x between 0 and 767),
  layer_y integer not null check (layer_y between 0 and 1023),
  layer_w integer not null check (layer_w between 8 and 768),
  layer_h integer not null check (layer_h between 8 and 1024),
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  sort_order integer not null default 0 check (sort_order between 0 and 100000),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint avatar_wardrobe_items_code_prefix check (
    left(code, 1) = case when gender = 'female' then 'f' else 'm' end
  ),
  constraint avatar_wardrobe_items_code_slot check (split_part(code, '-', 2) = slot),
  constraint avatar_wardrobe_items_box_bounds check (
    layer_x + layer_w <= 768 and layer_y + layer_h <= 1024
  )
);

alter table public.avatar_wardrobe_items enable row level security;

revoke all on public.avatar_wardrobe_items from public, anon, authenticated;

drop trigger if exists avatar_wardrobe_items_set_updated_at on public.avatar_wardrobe_items;
create trigger avatar_wardrobe_items_set_updated_at
before update on public.avatar_wardrobe_items
for each row execute function public.set_updated_at();

create index if not exists avatar_wardrobe_items_status_idx
  on public.avatar_wardrobe_items (status, gender, slot, sort_order, created_at);

-- ---------------------------------------------------------------------------
-- Uygulama okuma RPC'si (published + hidden; draft asla dönmez)
-- ---------------------------------------------------------------------------

create or replace function public.get_avatar_wardrobe_catalog()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', w.id,
        'code', w.code,
        'gender', w.gender,
        'slot', w.slot,
        'name', w.name,
        'color_name', w.color_name,
        'swatch', w.swatch,
        'layer_url', w.layer_url,
        'x', w.layer_x,
        'y', w.layer_y,
        'w', w.layer_w,
        'h', w.layer_h,
        'status', w.status,
        'sort_order', w.sort_order,
        'since', w.published_at
      )
      order by w.gender asc, w.slot asc, w.sort_order asc, w.created_at asc, w.id asc
    ),
    '[]'::jsonb
  )
  from public.avatar_wardrobe_items w
  where w.status in ('published', 'hidden');
$$;

revoke all on function public.get_avatar_wardrobe_catalog() from public;
grant execute on function public.get_avatar_wardrobe_catalog() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin okuma
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_avatar_wardrobe_items()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.admin_require('wardrobe.view');
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', w.id,
        'code', w.code,
        'gender', w.gender,
        'slot', w.slot,
        'name', w.name,
        'color_name', w.color_name,
        'swatch', w.swatch,
        'layer_url', w.layer_url,
        'layer_x', w.layer_x,
        'layer_y', w.layer_y,
        'layer_w', w.layer_w,
        'layer_h', w.layer_h,
        'status', w.status,
        'sort_order', w.sort_order,
        'published_at', w.published_at,
        'created_at', w.created_at,
        'updated_at', w.updated_at
      )
      order by
        w.gender asc,
        array_position(
          array['top', 'bottom', 'shoes', 'slippers', 'hair', 'beard'], w.slot
        ) asc,
        w.sort_order asc,
        w.created_at asc,
        w.id asc
    ),
    '[]'::jsonb
  ) into v_items
  from public.avatar_wardrobe_items w;
  return v_items;
end;
$$;

revoke all on function public.admin_list_avatar_wardrobe_items() from public, anon;
grant execute on function public.admin_list_avatar_wardrobe_items() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin yazma
-- ---------------------------------------------------------------------------

create or replace function public.admin_save_avatar_wardrobe_item(
  p_id uuid,
  p_code text,
  p_gender text,
  p_slot text,
  p_name jsonb,
  p_color_name jsonb,
  p_swatch text,
  p_layer_url text,
  p_layer_x integer,
  p_layer_y integer,
  p_layer_w integer,
  p_layer_h integer,
  p_status text default 'draft',
  p_sort_order integer default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_gender text := lower(btrim(coalesce(p_gender, '')));
  v_slot text := lower(btrim(coalesce(p_slot, '')));
  v_name_tr text;
  v_name_en text;
  v_color_tr text;
  v_color_en text;
  v_name jsonb;
  v_color_name jsonb;
  v_swatch text := upper(btrim(coalesce(p_swatch, '')));
  v_url text := nullif(btrim(coalesce(p_layer_url, '')), '');
  v_status text := lower(btrim(coalesce(p_status, 'draft')));
  v_sort integer;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.avatar_wardrobe_items%rowtype;
  v_before jsonb;
begin
  perform public.admin_require('wardrobe.manage');

  if p_name is not null and jsonb_typeof(p_name) <> 'object' then
    raise exception 'invalid_wardrobe_name' using errcode = '22023';
  end if;
  if p_color_name is not null and jsonb_typeof(p_color_name) <> 'object' then
    raise exception 'invalid_wardrobe_color_name' using errcode = '22023';
  end if;

  v_name_tr := nullif(btrim(coalesce(p_name ->> 'tr', '')), '');
  v_name_en := nullif(btrim(coalesce(p_name ->> 'en', '')), '');
  if v_name_tr is null and v_name_en is null then
    raise exception 'invalid_wardrobe_name' using errcode = '22023';
  end if;
  if char_length(coalesce(v_name_tr, '')) > 60 or char_length(coalesce(v_name_en, '')) > 60 then
    raise exception 'invalid_wardrobe_name' using errcode = '22023';
  end if;
  v_name := jsonb_strip_nulls(jsonb_build_object('tr', v_name_tr, 'en', v_name_en));

  v_color_tr := nullif(btrim(coalesce(p_color_name ->> 'tr', '')), '');
  v_color_en := nullif(btrim(coalesce(p_color_name ->> 'en', '')), '');
  if char_length(coalesce(v_color_tr, '')) > 40 or char_length(coalesce(v_color_en, '')) > 40 then
    raise exception 'invalid_wardrobe_color_name' using errcode = '22023';
  end if;
  v_color_name := jsonb_strip_nulls(jsonb_build_object('tr', v_color_tr, 'en', v_color_en));

  if v_gender not in ('female', 'male') then
    raise exception 'invalid_wardrobe_gender' using errcode = '22023';
  end if;
  if v_slot not in ('top', 'bottom', 'shoes', 'slippers', 'hair', 'beard') then
    raise exception 'invalid_wardrobe_slot' using errcode = '22023';
  end if;
  if v_slot = 'beard' and v_gender = 'female' then
    raise exception 'invalid_wardrobe_slot' using errcode = '22023';
  end if;
  if char_length(v_code) < 7 or char_length(v_code) > 60
     or v_code !~ '^[fm]-(top|bottom|shoes|slippers|hair|beard)-[a-z0-9][a-z0-9-]{0,47}$' then
    raise exception 'invalid_wardrobe_code' using errcode = '22023';
  end if;
  -- Cinsiyet doğrulandıktan sonra kod öneki: female -> f, male -> m.
  if left(v_code, 1) <> substr(v_gender, 1, 1)
     or split_part(v_code, '-', 2) <> v_slot then
    raise exception 'invalid_wardrobe_code' using errcode = '22023';
  end if;
  if v_swatch !~ '^#[0-9A-F]{6}$' then
    raise exception 'invalid_wardrobe_swatch' using errcode = '22023';
  end if;
  if v_url is null or char_length(v_url) > 1000 or v_url !~ '^https://' then
    raise exception 'invalid_wardrobe_layer_url' using errcode = '22023';
  end if;
  if p_layer_x is null or p_layer_y is null or p_layer_w is null or p_layer_h is null
     or p_layer_x < 0 or p_layer_x > 767
     or p_layer_y < 0 or p_layer_y > 1023
     or p_layer_w < 8 or p_layer_w > 768
     or p_layer_h < 8 or p_layer_h > 1024
     or p_layer_x + p_layer_w > 768
     or p_layer_y + p_layer_h > 1024 then
    raise exception 'invalid_wardrobe_box' using errcode = '22023';
  end if;
  if v_status not in ('draft', 'published', 'hidden') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_sort_order is not null and (p_sort_order < 0 or p_sort_order > 100000) then
    raise exception 'invalid_wardrobe_sort_order' using errcode = '22023';
  end if;

  if p_id is null then
    if exists (select 1 from public.avatar_wardrobe_items w where w.code = v_code) then
      raise exception 'wardrobe_code_taken' using errcode = '23505';
    end if;
    v_sort := coalesce(
      p_sort_order,
      (select coalesce(max(w.sort_order), 0) + 10
         from public.avatar_wardrobe_items w
        where w.gender = v_gender and w.slot = v_slot)
    );
    insert into public.avatar_wardrobe_items (
      code, gender, slot, name, color_name, swatch, layer_url,
      layer_x, layer_y, layer_w, layer_h, status, sort_order, published_at,
      created_by, updated_by
    )
    values (
      v_code, v_gender, v_slot, v_name, v_color_name, v_swatch, v_url,
      p_layer_x, p_layer_y, p_layer_w, p_layer_h, v_status, v_sort,
      case when v_status = 'published' then now() else null end,
      (select auth.uid()), (select auth.uid())
    )
    returning * into v_row;
    perform public.admin_log(
      'wardrobe_item.created', 'avatar_wardrobe_items', v_row.id::text, null,
      jsonb_build_object(
        'code', v_row.code, 'gender', v_row.gender, 'slot', v_row.slot,
        'name', v_row.name, 'status', v_row.status, 'layer_url', v_row.layer_url,
        'x', v_row.layer_x, 'y', v_row.layer_y, 'w', v_row.layer_w, 'h', v_row.layer_h
      ),
      v_reason
    );
  else
    select * into v_row
      from public.avatar_wardrobe_items w
     where w.id = p_id
     for update;
    if not found then
      raise exception 'wardrobe_item_not_found' using errcode = 'P0002';
    end if;
    if v_row.code <> v_code or v_row.gender <> v_gender or v_row.slot <> v_slot then
      raise exception 'wardrobe_code_locked' using errcode = '22023';
    end if;
    if v_row.status = 'published' and v_status = 'draft' then
      -- yayındaki parça doğrudan taslağa çekilemez; önce "hidden" yapılır
      raise exception 'wardrobe_status_transition' using errcode = '22023';
    end if;
    v_before := jsonb_build_object(
      'code', v_row.code, 'gender', v_row.gender, 'slot', v_row.slot,
      'name', v_row.name, 'color_name', v_row.color_name, 'swatch', v_row.swatch,
      'status', v_row.status, 'layer_url', v_row.layer_url,
      'x', v_row.layer_x, 'y', v_row.layer_y, 'w', v_row.layer_w, 'h', v_row.layer_h,
      'sort_order', v_row.sort_order
    );
    v_sort := coalesce(p_sort_order, v_row.sort_order);
    update public.avatar_wardrobe_items
       set name = v_name,
           color_name = v_color_name,
           swatch = v_swatch,
           layer_url = v_url,
           layer_x = p_layer_x,
           layer_y = p_layer_y,
           layer_w = p_layer_w,
           layer_h = p_layer_h,
           status = v_status,
           sort_order = v_sort,
           published_at = case
             when v_status = 'published' then coalesce(v_row.published_at, now())
             else v_row.published_at
           end,
           updated_by = (select auth.uid())
     where id = p_id
     returning * into v_row;
    perform public.admin_log(
      'wardrobe_item.updated', 'avatar_wardrobe_items', v_row.id::text, v_before,
      jsonb_build_object(
        'code', v_row.code, 'gender', v_row.gender, 'slot', v_row.slot,
        'name', v_row.name, 'color_name', v_row.color_name, 'swatch', v_row.swatch,
        'status', v_row.status, 'layer_url', v_row.layer_url,
        'x', v_row.layer_x, 'y', v_row.layer_y, 'w', v_row.layer_w, 'h', v_row.layer_h,
        'sort_order', v_row.sort_order
      ),
      v_reason
    );
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'code', v_row.code,
    'gender', v_row.gender,
    'slot', v_row.slot,
    'name', v_row.name,
    'color_name', v_row.color_name,
    'swatch', v_row.swatch,
    'layer_url', v_row.layer_url,
    'layer_x', v_row.layer_x,
    'layer_y', v_row.layer_y,
    'layer_w', v_row.layer_w,
    'layer_h', v_row.layer_h,
    'status', v_row.status,
    'sort_order', v_row.sort_order,
    'published_at', v_row.published_at,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$$;

create or replace function public.admin_set_avatar_wardrobe_item_status(
  p_id uuid,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.avatar_wardrobe_items%rowtype;
  v_before_status text;
begin
  perform public.admin_require('wardrobe.manage');
  -- Hızlı durum değişimi yalnızca yayınla / yayından gizle içindir. "draft"
  -- durumu düzenleyici kaydıyla verilir; yayındaki parça doğrudan taslağa
  -- çekilemez (önce gizlenir).
  if v_status not in ('published', 'hidden') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into v_row
    from public.avatar_wardrobe_items w
   where w.id = p_id
   for update;
  if not found then
    raise exception 'wardrobe_item_not_found' using errcode = 'P0002';
  end if;
  v_before_status := v_row.status;
  update public.avatar_wardrobe_items
     set status = v_status,
         published_at = case
           when v_status = 'published' then coalesce(v_row.published_at, now())
           else v_row.published_at
         end,
         updated_by = (select auth.uid())
   where id = p_id
   returning * into v_row;
  perform public.admin_log(
    'wardrobe_item.status', 'avatar_wardrobe_items', v_row.id::text,
    jsonb_build_object('code', v_row.code, 'status', v_before_status),
    jsonb_build_object('code', v_row.code, 'status', v_row.status),
    v_reason
  );
  return jsonb_build_object(
    'id', v_row.id, 'code', v_row.code, 'status', v_row.status
  );
end;
$$;

revoke all on function public.admin_save_avatar_wardrobe_item(
  uuid, text, text, text, jsonb, jsonb, text, text, integer, integer, integer, integer, text, integer, text
) from public, anon;
revoke all on function public.admin_set_avatar_wardrobe_item_status(uuid, text, text) from public, anon;

grant execute on function public.admin_save_avatar_wardrobe_item(
  uuid, text, text, text, jsonb, jsonb, text, text, integer, integer, integer, integer, text, integer, text
) to authenticated;
grant execute on function public.admin_set_avatar_wardrobe_item_status(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Katman görselleri kovası (public okuma, yönetici yazma)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe-layers', 'wardrobe-layers', true, 4194304,
        array['image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists wardrobe_layers_storage_read on storage.objects;
create policy wardrobe_layers_storage_read
  on storage.objects for select
  using (bucket_id = 'wardrobe-layers');

drop policy if exists wardrobe_layers_storage_insert on storage.objects;
create policy wardrobe_layers_storage_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'wardrobe-layers' and public.is_admin());

drop policy if exists wardrobe_layers_storage_update on storage.objects;
create policy wardrobe_layers_storage_update
  on storage.objects for update to authenticated
  using (bucket_id = 'wardrobe-layers' and public.is_admin())
  with check (bucket_id = 'wardrobe-layers' and public.is_admin());

drop policy if exists wardrobe_layers_storage_delete on storage.objects;
create policy wardrobe_layers_storage_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'wardrobe-layers' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description) values
  ('wardrobe.view', 'Karakter gardırobu: uzaktan parçaları listeleme ve manken üzerinde önizleme'),
  ('wardrobe.manage', 'Karakter gardırobu: parça ekleme, düzenleme, yayınlama ve yayından gizleme')
on conflict do nothing;

insert into public.admin_role_permissions (role, permission) values
  ('super_admin', 'wardrobe.view'),
  ('super_admin', 'wardrobe.manage'),
  ('admin', 'wardrobe.view'),
  ('admin', 'wardrobe.manage')
on conflict do nothing;
