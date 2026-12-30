-- Yönetici tanımlı unvan ve tik rozetleri.
--
-- Yönetim panelinden oluşturulan rozetler iki türlüdür:
--   tick  : isim yanında duran ikon (onay tiki gibi; tasarım + ikon + renk)
--   title : isim önünde/arkasında duran metin etiketi (renkli kapsül, çerçeve,
--           degrade, sade metin...)
--
-- Görünüm ayarları rozetin kendisinde tutulur:
--   * placement_profile / placement_feed / placement_list : rozetin ismin
--     önünde mi arkasında mı duracağı (profil, akış, liste yüzeyleri)
--   * tick_order : isimden sonra duran rozetin, mevcut yerleşik tiklerin
--     (kimlik doğrulama, VIP, yayıncı...) önünde mi arkasında mı duracağı
--   * sort_order : aynı konumdaki rozetlerin kendi aralarındaki sırası
--   * is_active  : yayın bayrağı; pasif rozet hiçbir yüzeyde dönmez
--
-- Atama `user_name_badges` ile kullanıcıya yapılır; bir kullanıcıya birden çok
-- rozet atanabilir. Uygulama tarafındaki tüm yüzeyler (profil, keşfet, akış,
-- sohbet listesi, kişiler, önizleme kartı) tek bir toplu RPC çağrısıyla
-- (`get_name_badges`) kullanıcıların aktif rozetlerini çeker; böylece atama ve
-- yayın kararı sunucuda değiştiği anda bir sonraki tazelemede her yerde görünür.
--
-- Tablolar yalnızca security definer RPC'lerle okunur/yazılır; RLS açık ve
-- policy yoktur (çerçeve tablolarından farklı olarak doğrudan select verilmez).

begin;

create table public.name_badges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  kind text not null default 'tick' check (kind in ('tick', 'title')),
  -- Yerelleştirilmiş metin: {"tr": "...", "en": "..."}. Unvan için zorunlu
  -- (en az biri dolu); tik için isteğe bağlı erişilebilirlik etiketi.
  label jsonb not null default '{}'::jsonb check (jsonb_typeof(label) = 'object'),
  -- Rozete dokununca açılan bilgi kartında gösterilen açıklama: {"tr": "...", "en": "..."}.
  -- Boş olabilir; en fazla 240 karakter (dil başına).
  description jsonb not null default '{}'::jsonb check (jsonb_typeof(description) = 'object'),
  -- İstemcideki tasarım şablonu: tik için plain/circle/soft/ring/gradient/square/glow,
  -- unvan için pill/soft/outline/gradient/solid/plain.
  design text not null default 'plain' check (design ~ '^[a-z0-9_]{2,40}$'),
  -- Ionicons ikon adı (tik için varsayılan checkmark-circle; unvanda isteğe bağlı önek).
  icon text check (icon is null or icon ~ '^[a-z0-9-]{2,40}$'),
  color text not null default '#7C3AED' check (color ~ '^#[0-9a-fA-F]{6}$'),
  color_secondary text check (color_secondary is null or color_secondary ~ '^#[0-9a-fA-F]{6}$'),
  text_color text check (text_color is null or text_color ~ '^#[0-9a-fA-F]{6}$'),
  placement_profile text not null default 'after'
    check (placement_profile in ('before', 'after')),
  placement_feed text not null default 'after'
    check (placement_feed in ('before', 'after')),
  placement_list text not null default 'after'
    check (placement_list in ('before', 'after')),
  tick_order text not null default 'after' check (tick_order in ('before', 'after')),
  sort_order smallint not null default 100 check (sort_order between 1 and 1000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index name_badges_active_idx on public.name_badges (is_active, sort_order);

create table public.user_name_badges (
  user_id uuid not null references auth.users (id) on delete cascade,
  badge_id uuid not null references public.name_badges (id) on delete cascade,
  assigned_by uuid references auth.users (id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

create index user_name_badges_badge_idx on public.user_name_badges (badge_id);

alter table public.name_badges enable row level security;
alter table public.user_name_badges enable row level security;

-- Yetki kataloğu: yönetim paneli yetki sayfası ve Guard kontrolleri buradan beslenir.
insert into public.admin_permissions_catalog (permission, description)
values
  ('name_badges.view', 'Ad rozetleri (unvan/tik) görünümü'),
  ('name_badges.manage', 'Ad rozeti (unvan/tik) oluşturma, yayınlama ve atama')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'name_badges.view'),
  ('super_admin', 'name_badges.manage'),
  ('admin', 'name_badges.view'),
  ('admin', 'name_badges.manage'),
  ('moderator', 'name_badges.view')
on conflict do nothing;

-- Uygulama yüzeylerinin toplu rozet sorgusu. Yalnız yayında (is_active) olan
-- rozetler döner; ataması kaldırılmış(ya da artık pasif) rozet listede yoktur.
create or replace function public.get_name_badges(p_user_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', ub.user_id,
    'badge', jsonb_build_object(
      'id', b.id,
      'code', b.code,
      'kind', b.kind,
      'label', b.label,
      'description', b.description,
      'design', b.design,
      'icon', b.icon,
      'color', b.color,
      'color_secondary', b.color_secondary,
      'text_color', b.text_color,
      'placement_profile', b.placement_profile,
      'placement_feed', b.placement_feed,
      'placement_list', b.placement_list,
      'tick_order', b.tick_order,
      'sort_order', b.sort_order
    )
  ) order by ub.user_id, b.sort_order, b.created_at), '[]'::jsonb)
  from public.user_name_badges ub
  join public.name_badges b on b.id = ub.badge_id
  where ub.user_id = any (coalesce(p_user_ids, '{}'::uuid[]))
    and b.is_active;
$$;

revoke all on function public.get_name_badges(uuid[]) from public;
revoke all on function public.get_name_badges(uuid[]) from anon;
grant execute on function public.get_name_badges(uuid[]) to authenticated;

create or replace function public.admin_list_name_badges()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('name_badges.view');

  return jsonb_build_object(
    'badges', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'code', b.code,
        'kind', b.kind,
        'label', b.label,
        'description', b.description,
        'design', b.design,
        'icon', b.icon,
        'color', b.color,
        'color_secondary', b.color_secondary,
        'text_color', b.text_color,
        'placement_profile', b.placement_profile,
        'placement_feed', b.placement_feed,
        'placement_list', b.placement_list,
        'tick_order', b.tick_order,
        'sort_order', b.sort_order,
        'is_active', b.is_active,
        'assigned_count', (
          select count(*) from public.user_name_badges ub where ub.badge_id = b.id
        ),
        'created_at', b.created_at
      ) order by b.sort_order, b.created_at)
      from public.name_badges b
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_list_name_badges() from public;
revoke all on function public.admin_list_name_badges() from anon;
grant execute on function public.admin_list_name_badges() to authenticated;

create or replace function public.admin_upsert_name_badge(
  p_id uuid default null,
  p_code text default null,
  p_kind text default 'tick',
  p_label jsonb default '{}'::jsonb,
  p_description jsonb default '{}'::jsonb,
  p_design text default 'plain',
  p_icon text default null,
  p_color text default '#7C3AED',
  p_color_secondary text default null,
  p_text_color text default null,
  p_placement_profile text default 'after',
  p_placement_feed text default 'after',
  p_placement_list text default 'after',
  p_tick_order text default 'after',
  p_sort_order smallint default null,
  p_is_active boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_kind text := lower(btrim(coalesce(p_kind, 'tick')));
  v_design text := lower(btrim(coalesce(p_design, 'plain')));
  v_icon text := nullif(btrim(coalesce(p_icon, '')), '');
  v_color text := lower(btrim(coalesce(p_color, '')));
  v_secondary text := nullif(lower(btrim(coalesce(p_color_secondary, ''))), '');
  v_text_color text := nullif(lower(btrim(coalesce(p_text_color, ''))), '');
  v_pp text := lower(btrim(coalesce(p_placement_profile, 'after')));
  v_pf text := lower(btrim(coalesce(p_placement_feed, 'after')));
  v_pl text := lower(btrim(coalesce(p_placement_list, 'after')));
  v_tick_order text := lower(btrim(coalesce(p_tick_order, 'after')));
  v_label jsonb;
  v_description jsonb;
  v_row public.name_badges;
  v_before jsonb;
  v_sort smallint;
begin
  perform public.admin_require('name_badges.manage');

  if v_code !~ '^[a-z0-9_]{3,40}$' then
    raise exception 'invalid_name_badge_code';
  end if;
  if v_kind not in ('tick', 'title') then
    raise exception 'invalid_name_badge_kind';
  end if;
  if p_label is not null and jsonb_typeof(p_label) <> 'object' then
    raise exception 'invalid_name_badge_label';
  end if;
  v_label := jsonb_build_object(
    'tr', left(btrim(coalesce(p_label ->> 'tr', '')), 40),
    'en', left(btrim(coalesce(p_label ->> 'en', '')), 40)
  );
  if v_kind = 'title'
     and coalesce(v_label ->> 'tr', '') = ''
     and coalesce(v_label ->> 'en', '') = '' then
    raise exception 'invalid_name_badge_label';
  end if;
  if p_description is not null and jsonb_typeof(p_description) <> 'object' then
    raise exception 'invalid_name_badge_description';
  end if;
  v_description := jsonb_build_object(
    'tr', left(btrim(coalesce(p_description ->> 'tr', '')), 240),
    'en', left(btrim(coalesce(p_description ->> 'en', '')), 240)
  );
  if v_design !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'invalid_name_badge_design';
  end if;
  if v_icon is not null and v_icon !~ '^[a-z0-9-]{2,40}$' then
    raise exception 'invalid_name_badge_icon';
  end if;
  if v_color !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_name_badge_color';
  end if;
  if v_secondary is not null and v_secondary !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_name_badge_color';
  end if;
  if v_text_color is not null and v_text_color !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_name_badge_color';
  end if;
  if v_pp not in ('before', 'after')
     or v_pf not in ('before', 'after')
     or v_pl not in ('before', 'after') then
    raise exception 'invalid_name_badge_placement';
  end if;
  if v_tick_order not in ('before', 'after') then
    raise exception 'invalid_name_badge_placement';
  end if;
  if p_sort_order is not null and (p_sort_order < 1 or p_sort_order > 1000) then
    raise exception 'invalid_name_badge_sort';
  end if;

  if exists (
    select 1 from public.name_badges b
    where b.code = v_code and (p_id is null or b.id <> p_id)
  ) then
    raise exception 'name_badge_code_exists';
  end if;

  if p_id is null then
    v_sort := coalesce(
      p_sort_order,
      (select (coalesce(max(sort_order), 0) + 10)::smallint from public.name_badges)
    );

    insert into public.name_badges (
      code, kind, label, description, design, icon, color, color_secondary, text_color,
      placement_profile, placement_feed, placement_list, tick_order,
      sort_order, is_active
    )
    values (
      v_code, v_kind, v_label, v_description, v_design, v_icon, v_color, v_secondary, v_text_color,
      v_pp, v_pf, v_pl, v_tick_order, v_sort, coalesce(p_is_active, true)
    )
    returning * into v_row;

    perform public.admin_log(
      'name_badge_created', 'name_badges', v_row.id::text,
      null, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
    );
  else
    select to_jsonb(b) into v_before from public.name_badges b where b.id = p_id;
    if v_before is null then
      raise exception 'name_badge_not_found';
    end if;

    update public.name_badges
    set
      code = v_code,
      kind = v_kind,
      label = v_label,
      description = v_description,
      design = v_design,
      icon = v_icon,
      color = v_color,
      color_secondary = v_secondary,
      text_color = v_text_color,
      placement_profile = v_pp,
      placement_feed = v_pf,
      placement_list = v_pl,
      tick_order = v_tick_order,
      sort_order = coalesce(
        p_sort_order,
        (select sort_order from public.name_badges where id = p_id)
      ),
      is_active = coalesce(p_is_active, true),
      updated_at = now()
    where id = p_id
    returning * into v_row;

    perform public.admin_log(
      'name_badge_updated', 'name_badges', v_row.id::text,
      v_before, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
    );
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) from public;
revoke all on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) from anon;
grant execute on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) to authenticated;

create or replace function public.admin_get_user_name_badges(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('name_badges.view');

  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  return jsonb_build_object(
    'user_id', p_user_id,
    'badges', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id,
        'code', b.code,
        'kind', b.kind,
        'label', b.label,
        'description', b.description,
        'design', b.design,
        'icon', b.icon,
        'color', b.color,
        'color_secondary', b.color_secondary,
        'text_color', b.text_color,
        'placement_profile', b.placement_profile,
        'placement_feed', b.placement_feed,
        'placement_list', b.placement_list,
        'tick_order', b.tick_order,
        'sort_order', b.sort_order,
        'is_active', b.is_active,
        'assigned', ub.user_id is not null,
        'assigned_at', ub.assigned_at
      ) order by b.sort_order, b.created_at)
      from public.name_badges b
      left join public.user_name_badges ub
        on ub.badge_id = b.id and ub.user_id = p_user_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_get_user_name_badges(uuid) from public;
revoke all on function public.admin_get_user_name_badges(uuid) from anon;
grant execute on function public.admin_get_user_name_badges(uuid) to authenticated;

create or replace function public.admin_assign_name_badge(
  p_user_id uuid default null,
  p_badge_id uuid default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inserted integer;
begin
  perform public.admin_require('name_badges.manage');

  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if p_badge_id is null or not exists (select 1 from public.name_badges where id = p_badge_id) then
    raise exception 'name_badge_not_found';
  end if;

  insert into public.user_name_badges (user_id, badge_id, assigned_by)
  values (p_user_id, p_badge_id, (select auth.uid()))
  on conflict (user_id, badge_id) do nothing;
  get diagnostics v_inserted = row_count;

  perform public.admin_log(
    'name_badge_assigned', 'user_name_badges',
    p_user_id::text || ':' || p_badge_id::text,
    null,
    jsonb_build_object('user_id', p_user_id, 'badge_id', p_badge_id, 'inserted', v_inserted > 0),
    nullif(btrim(coalesce(p_reason, '')), '')
  );

  return jsonb_build_object('assigned', v_inserted > 0);
end;
$$;

revoke all on function public.admin_assign_name_badge(uuid, uuid, text) from public;
revoke all on function public.admin_assign_name_badge(uuid, uuid, text) from anon;
grant execute on function public.admin_assign_name_badge(uuid, uuid, text) to authenticated;

create or replace function public.admin_unassign_name_badge(
  p_user_id uuid default null,
  p_badge_id uuid default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_deleted integer;
begin
  perform public.admin_require('name_badges.manage');

  delete from public.user_name_badges
  where user_id = p_user_id and badge_id = p_badge_id;
  get diagnostics v_deleted = row_count;

  if v_deleted > 0 then
    perform public.admin_log(
      'name_badge_unassigned', 'user_name_badges',
      p_user_id::text || ':' || p_badge_id::text,
      jsonb_build_object('user_id', p_user_id, 'badge_id', p_badge_id),
      null,
      nullif(btrim(coalesce(p_reason, '')), '')
    );
  end if;

  return jsonb_build_object('removed', v_deleted > 0);
end;
$$;

revoke all on function public.admin_unassign_name_badge(uuid, uuid, text) from public;
revoke all on function public.admin_unassign_name_badge(uuid, uuid, text) from anon;
grant execute on function public.admin_unassign_name_badge(uuid, uuid, text) to authenticated;

commit;

-- Migration version row
-- insert into supabase_migrations.schema_migrations (version, name) values ('20270230540000', 'name_badges');
