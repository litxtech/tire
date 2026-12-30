-- Ad rozetleri — yüzey başına görünürlük ve mesaj yüzeyi.
--
-- 1) `user_name_badges` atamasına dört yüzey bayrağı eklenir:
--    visible_profile / visible_feed / visible_message / visible_list.
--    Bir kullanıcıya birden fazla unvan/tik atandığında yönetici her rozet için
--    hangi yüzeyde görünüp hangisinde gizleneceğini ayrı ayrı seçer
--    (ör. "Platformun Sahibi" yalnız profilde, "Yetkili" yalnız mesajda).
-- 2) Mesaj ayrı bir yüzey olur: sohbet ekranı başlığı, sohbet listesi ve
--    kişiler bu yüzeyi kullanır. İsmin önünde/arkasında durma yönü
--    `name_badges.placement_message` alanında tutulur (varsayılan 'after').
-- 3) `get_name_badges` her rozetle birlikte `visibility` nesnesini döndürür;
--    `admin_get_user_name_badges` atanmış rozetlerde dört bayrağı döndürür.
-- 4) Yeni RPC `admin_set_name_badge_visibility`: tek çağrıda yüzey bayraklarını
--    günceller ve denetim kaydı yazar.
-- 5) `admin_upsert_name_badge` yeni `p_placement_message` parametresiyle
--    yeniden tanımlanır; eski imza düşürülür (PostgREST adlı çağrıda ikileme
--    düşmesin).

begin;

-- ---------------------------------------------------------------------------
-- 1) Şema değişiklikleri
-- ---------------------------------------------------------------------------
alter table public.name_badges
  add column if not exists placement_message text not null default 'after';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'name_badges_placement_message_check'
      and conrelid = 'public.name_badges'::regclass
  ) then
    alter table public.name_badges
      add constraint name_badges_placement_message_check
      check (placement_message in ('before', 'after'));
  end if;
end;
$$;

alter table public.user_name_badges
  add column if not exists visible_profile boolean not null default true,
  add column if not exists visible_feed boolean not null default true,
  add column if not exists visible_message boolean not null default true,
  add column if not exists visible_list boolean not null default true;

-- ---------------------------------------------------------------------------
-- 2) admin_upsert_name_badge — p_placement_message eklendi
-- ---------------------------------------------------------------------------
-- Eski imza: p_placement_message parametresi olmayan sürüm (17 parametre).
drop function if exists public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, smallint, boolean, text
);

create or replace function public.admin_upsert_name_badge(
  p_id uuid default null::uuid,
  p_code text default null::text,
  p_kind text default 'tick'::text,
  p_label jsonb default '{}'::jsonb,
  p_description jsonb default '{}'::jsonb,
  p_design text default 'plain'::text,
  p_icon text default null::text,
  p_color text default '#7C3AED'::text,
  p_color_secondary text default null::text,
  p_text_color text default null::text,
  p_placement_profile text default 'after'::text,
  p_placement_feed text default 'after'::text,
  p_placement_list text default 'after'::text,
  p_placement_message text default 'after'::text,
  p_tick_order text default 'after'::text,
  p_sort_order smallint default null::smallint,
  p_is_active boolean default true,
  p_reason text default null::text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  -- Uygulamanın desteklediği diller (app/src/i18n/languages.ts ile birebir).
  v_locales text[] := array[
    'tr', 'en', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
    'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa'
  ];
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
  v_pm text := lower(btrim(coalesce(p_placement_message, 'after')));
  v_tick_order text := lower(btrim(coalesce(p_tick_order, 'after')));
  v_label jsonb := '{}'::jsonb;
  v_description jsonb := '{}'::jsonb;
  v_lang text;
  v_text text;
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
  foreach v_lang in array v_locales loop
    v_text := left(btrim(coalesce(p_label ->> v_lang, '')), 40);
    if v_text <> '' then
      v_label := v_label || jsonb_build_object(v_lang, v_text);
    end if;
  end loop;
  if v_kind = 'title' and v_label = '{}'::jsonb then
    raise exception 'invalid_name_badge_label';
  end if;
  if p_description is not null and jsonb_typeof(p_description) <> 'object' then
    raise exception 'invalid_name_badge_description';
  end if;
  foreach v_lang in array v_locales loop
    v_text := left(btrim(coalesce(p_description ->> v_lang, '')), 240);
    if v_text <> '' then
      v_description := v_description || jsonb_build_object(v_lang, v_text);
    end if;
  end loop;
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
     or v_pl not in ('before', 'after')
     or v_pm not in ('before', 'after') then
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
      placement_profile, placement_feed, placement_list, placement_message, tick_order,
      sort_order, is_active
    )
    values (
      v_code, v_kind, v_label, v_description, v_design, v_icon, v_color, v_secondary, v_text_color,
      v_pp, v_pf, v_pl, v_pm, v_tick_order, v_sort, coalesce(p_is_active, true)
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
      placement_message = v_pm,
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
$function$;

revoke all on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) from public;
revoke all on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) from anon;
grant execute on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) admin_list_name_badges — placement_message eklendi
-- ---------------------------------------------------------------------------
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
        'placement_message', b.placement_message,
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

-- ---------------------------------------------------------------------------
-- 4) get_name_badges — placement_message + atama görünürlüğü
-- ---------------------------------------------------------------------------
create or replace function public.get_name_badges(p_user_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', ub.user_id,
    'visibility', jsonb_build_object(
      'profile', ub.visible_profile,
      'feed', ub.visible_feed,
      'message', ub.visible_message,
      'list', ub.visible_list
    ),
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
      'placement_message', b.placement_message,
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

-- ---------------------------------------------------------------------------
-- 5) admin_get_user_name_badges — placement_message + görünürlük bayrakları
-- ---------------------------------------------------------------------------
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
        'placement_message', b.placement_message,
        'tick_order', b.tick_order,
        'sort_order', b.sort_order,
        'is_active', b.is_active,
        'assigned', ub.user_id is not null,
        'assigned_at', ub.assigned_at,
        'visible_profile', coalesce(ub.visible_profile, true),
        'visible_feed', coalesce(ub.visible_feed, true),
        'visible_message', coalesce(ub.visible_message, true),
        'visible_list', coalesce(ub.visible_list, true)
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

-- ---------------------------------------------------------------------------
-- 6) admin_set_name_badge_visibility — atanmış rozetin yüzey bayrakları
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_name_badge_visibility(
  p_user_id uuid default null::uuid,
  p_badge_id uuid default null::uuid,
  p_visible_profile boolean default null::boolean,
  p_visible_feed boolean default null::boolean,
  p_visible_message boolean default null::boolean,
  p_visible_list boolean default null::boolean,
  p_reason text default null::text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_row public.user_name_badges;
begin
  perform public.admin_require('name_badges.manage');

  select to_jsonb(ub) into v_before
  from public.user_name_badges ub
  where ub.user_id = p_user_id and ub.badge_id = p_badge_id;

  if v_before is null then
    raise exception 'name_badge_not_assigned';
  end if;

  update public.user_name_badges
  set
    visible_profile = coalesce(p_visible_profile, visible_profile),
    visible_feed = coalesce(p_visible_feed, visible_feed),
    visible_message = coalesce(p_visible_message, visible_message),
    visible_list = coalesce(p_visible_list, visible_list)
  where user_id = p_user_id and badge_id = p_badge_id
  returning * into v_row;

  perform public.admin_log(
    'name_badge_visibility_updated', 'user_name_badges',
    p_user_id::text || ':' || p_badge_id::text,
    v_before, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
  );

  return jsonb_build_object(
    'visible_profile', v_row.visible_profile,
    'visible_feed', v_row.visible_feed,
    'visible_message', v_row.visible_message,
    'visible_list', v_row.visible_list
  );
end;
$$;

revoke all on function public.admin_set_name_badge_visibility(
  uuid, uuid, boolean, boolean, boolean, boolean, text
) from public;
revoke all on function public.admin_set_name_badge_visibility(
  uuid, uuid, boolean, boolean, boolean, boolean, text
) from anon;
grant execute on function public.admin_set_name_badge_visibility(
  uuid, uuid, boolean, boolean, boolean, boolean, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- Migration version row
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230770000', 'name_badge_surface_visibility')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
