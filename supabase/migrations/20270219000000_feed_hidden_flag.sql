-- Akış ve listelerden gizleme (feed_hidden) bayrağı:
-- * status 'visible' kalır; sahibine bildirim/mesaj gitmez, gönderi profil
--   sekmesinde, gönderi detayında ve profil kartında görünmeye devam eder.
-- * Bayrak açıkken gönderi ana akış, ülke/şehir listeleri, yeni gönderi
--   sayaçları, öne çıkanlar, STAR sıralamaları/sonuçları ve keşfet kapak
--   medyasından düşer.
-- * "removed" durumundan bağımsızdır; kaldırma davranışı değişmez.

begin;

alter table public.feed_posts
  add column if not exists feed_hidden boolean not null default false,
  add column if not exists feed_hidden_at timestamptz,
  add column if not exists feed_hidden_by uuid references auth.users(id) on delete set null,
  add column if not exists feed_hidden_reason text;

create index if not exists feed_posts_feed_hidden_idx
  on public.feed_posts (created_at desc, id desc)
  where feed_hidden = true;

CREATE OR REPLACE FUNCTION public.feed_list(p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where (
        p.status = 'visible'
        or (
          p.status = 'under_review'
          and (
            (p_user_id = v_uid and p.user_id = v_uid)
            or exists (
              select 1 from public.reports r
              where r.reporter_id = v_uid
                and r.content_type = 'feed_post'
                and r.content_id = p.id
            )
          )
        )
      )
      and p.archived_at is null
      and (p_user_id is null or p.profile_hidden_at is null)
      and (p_user_id is not null or not p.feed_hidden)
      and (p_user_id is not null or p.country_code is null)
      and (p_user_id is null or p.user_id = p_user_id)
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, p.user_id)
      and (p.user_id = v_uid or p.review_safe or not public.feed_is_restricted(v_uid))
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.feed_post_json(page.id, v_uid)
        order by page.created_at desc, page.id desc
      )
      from page
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;
CREATE OR REPLACE FUNCTION public.feed_country_list(p_country_code text, p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_country text := upper(btrim(coalesce(p_country_code, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where (
        p.status = 'visible'
        or (
          p.status = 'under_review'
          and (
            p.user_id = v_uid
            or exists (
              select 1 from public.reports r
              where r.reporter_id = v_uid
                and r.content_type = 'feed_post'
                and r.content_id = p.id
            )
          )
        )
      )
      and p.archived_at is null
      and not p.feed_hidden
      and p.country_code = v_country
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, p.user_id)
      and (p.user_id = v_uid or p.review_safe or not public.feed_is_restricted(v_uid))
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.feed_post_json(page.id, v_uid)
        order by page.created_at desc, page.id desc
      )
      from page
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;
CREATE OR REPLACE FUNCTION public.feed_country_new_count(p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_since is null then
    return 0;
  end if;

  select count(*)::integer
    into v_count
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  join public.profiles_private pp
    on pp.user_id = p.user_id and pp.status = 'active'
  where p.status = 'visible'
    and p.archived_at is null
    and not p.feed_hidden
    and p.country_code is not null
    and p.user_id <> v_uid
    and p.created_at > p_since
    and p.created_at <= now()
    and not public.feed_blocked(v_uid, p.user_id)
    and (p.user_id = v_uid or p.review_safe or not public.feed_is_restricted(v_uid));

  return coalesce(v_count, 0);
end;
$function$;
create or replace function public.feed_country_activity(
  p_global_since timestamptz default null,
  p_country_base timestamptz default null,
  p_overrides jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
  v_base timestamptz := coalesce(p_country_base, p_global_since, v_now);
  v_overrides jsonb := '{}'::jsonb;
  v_key text;
  v_value text;
  v_ts timestamptz;
  v_global integer := 0;
  v_counts jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_overrides is not null and jsonb_typeof(p_overrides) = 'object' then
    for v_key, v_value in select key, value from jsonb_each_text(p_overrides)
    loop
      if v_key ~ '^[A-Z]{2}$' then
        begin
          v_ts := v_value::timestamptz;
          if v_ts is not null then
            v_overrides := v_overrides || jsonb_build_object(v_key, v_ts);
          end if;
        exception when others then
          null;
        end;
      end if;
    end loop;
  end if;

  if p_global_since is not null then
    select count(*)::integer
      into v_global
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where p.status = 'visible'
      and not p.feed_hidden
      and p.country_code is not null
      and p.user_id <> v_uid
      and p.created_at > p_global_since
      and p.created_at <= v_now
      and not public.feed_blocked(v_uid, p.user_id);
  end if;

  select coalesce(jsonb_object_agg(s.country_code, s.cnt), '{}'::jsonb)
    into v_counts
  from (
    select p.country_code, count(*)::integer as cnt
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where p.status = 'visible'
      and not p.feed_hidden
      and p.country_code is not null
      and p.user_id <> v_uid
      and p.created_at <= v_now
      and not public.feed_blocked(v_uid, p.user_id)
      and p.created_at > coalesce(
        (v_overrides ->> p.country_code)::timestamptz,
        v_base
      )
    group by p.country_code
  ) s;

  return jsonb_build_object(
    'global_count', coalesce(v_global, 0),
    'counts', v_counts
  );
end;
$$;
create or replace function public.discover_users_page(
  p_country_codes text[] default null,
  p_online_only boolean default false,
  p_min_price integer default 20,
  p_max_price integer default 70,
  p_search text default null,
  p_limit integer default 20,
  p_language_codes text[] default null,
  p_min_age integer default null,
  p_max_age integer default null,
  p_video_ready boolean default false,
  p_cursor_online boolean default null,
  p_cursor_score double precision default null,
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_snapshot_at timestamptz default null,
  p_cursor_has_avatar boolean default null,
  p_sort_version integer default 1
)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  cover_url text,
  country_code text,
  price_per_minute smallint,
  created_at timestamptz,
  is_online boolean,
  last_seen_at timestamptz,
  is_vip boolean,
  sort_score double precision,
  snapshot_at timestamptz,
  has_avatar boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_flags as (
    select
      v.uid,
      public.vip_entitled(v.uid, 'vip_filters') as can_filter,
      case
        when vp.identity_gender in ('female', 'male') then vp.identity_gender
        when vp.gender in ('female', 'male') then vp.gender
      end as viewer_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  settings as (
    select
      coalesce((select visibility_enabled from public.vip_settings where id = 1), true) as vis_enabled,
      coalesce((select visibility_boost_percent from public.vip_settings where id = 1), 30) as boost_percent
  ),
  snapshot as (
    select coalesce(p_snapshot_at, now()) as ref_time
  ),
  page_cursor as (
    select
      p_cursor_online as online,
      p_cursor_score as score,
      p_cursor_created_at as created_at,
      p_cursor_id as id,
      p_cursor_has_avatar as has_avatar
    where p_cursor_online is not null
      and p_cursor_score is not null
      and p_cursor_created_at is not null
      and p_cursor_id is not null
      -- Yeni sıralamada cursor fotoğraf grubunu da taşımak zorunda.
      and (p_sort_version < 2 or p_cursor_has_avatar is not null)
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      case when cover_post.id is not null then cover_media.url end as cover_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip,
      case
        when p.identity_gender in ('female', 'male') then p.identity_gender
        when p.gender in ('female', 'male') then p.gender
      end as candidate_gender,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      (
        extract(epoch from (sn.ref_time - coalesce(up.last_seen_at, sn.ref_time - interval '30 days')))
        * case
            when public.vip_active_for(p.id)
              and st.vis_enabled
              and public.vip_entitled(p.id, 'vip_visibility')
              then 1 - (st.boost_percent / 100.0)
            else 1
          end
      )::double precision as sort_score,
      sn.ref_time as snapshot_at
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.feed_media cover_media on cover_media.id = pp.discover_media_id
    left join public.feed_posts cover_post
      on cover_post.id = cover_media.post_id
     and cover_post.user_id = p.id
     and cover_post.status = 'visible'
     and not cover_post.feed_hidden
     and cover_media.kind = 'photo'
    cross join viewer_flags vf
    cross join term t
    cross join settings st
    cross join snapshot sn
    where vf.uid is not null
      and p.id <> vf.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and pp.role::text not in ('admin', 'superadmin')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = vf.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = vf.uid)
      )
      and (
        p_country_codes is null
        or cardinality(p_country_codes) = 0
        or p.country_code::text = any (p_country_codes)
      )
      and p.price_per_minute >= least(greatest(coalesce(p_min_price, 20), 20), 70)
      and p.price_per_minute <= greatest(least(coalesce(p_max_price, 70), 70), 20)
      and (
        t.q is null
        or p.username_lower like '%' || t.q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.bio, '')) like '%' || t.q || '%'
      )
      and (
        not p_online_only
        or coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false)
      )
      -- VIP filtreleri yalnızca yetkili üyeler için uygulanır; diğerleri yok sayılır.
      and (
        not vf.can_filter
        or p_language_codes is null
        or cardinality(p_language_codes) = 0
        or pp.language = any (p_language_codes)
      )
      and (
        not vf.can_filter
        or p_min_age is null
        or pp.birth_date <= (current_date - make_interval(years => least(greatest(p_min_age, 18), 99)))::date
      )
      and (
        not vf.can_filter
        or p_max_age is null
        or pp.birth_date >= (current_date - make_interval(years => least(greatest(p_max_age, 18), 99) + 1))::date
      )
      and (
        not p_video_ready
        or not vf.can_filter
        or (
          coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false)
          and not exists (
            select 1 from public.calls c
            where c.status = 'accepted'
              and (c.caller_id = p.id or c.callee_id = p.id)
          )
        )
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.cover_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip,
    c.sort_score,
    c.snapshot_at,
    c.has_avatar
  from candidates c
  cross join viewer_flags vf
  left join page_cursor cur on true
  where (
      vf.viewer_gender is null
      or c.candidate_gender is null
      or c.candidate_gender <> vf.viewer_gender
    )
    and (
      cur.id is null
      -- Fotoğraflı gruptan fotoğrafsız gruba geçiş: cursor noktasından sonra.
      or (
        p_sort_version >= 2
        and cur.has_avatar
        and not c.has_avatar
      )
      or (
        (p_sort_version < 2 or c.has_avatar = cur.has_avatar)
        and (
          case when c.is_online then 0 else 1 end
            > case when cur.online then 0 else 1 end
          or (
            case when c.is_online then 0 else 1 end
              = case when cur.online then 0 else 1 end
            and (
              c.sort_score > cur.score
              or (
                c.sort_score = cur.score
                and (
                  c.created_at < cur.created_at
                  or (c.created_at = cur.created_at and c.id > cur.id)
                )
              )
            )
          )
        )
      )
    )
  order by
    case when p_sort_version >= 2 then c.has_avatar end desc nulls last,
    c.is_online desc,
    c.sort_score asc,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
create or replace function public.discover_users(
  p_country_codes text[] default null,
  p_online_only boolean default false,
  p_min_price integer default 20,
  p_max_price integer default 70,
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0,
  p_language_codes text[] default null,
  p_min_age integer default null,
  p_max_age integer default null,
  p_video_ready boolean default false
)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  cover_url text,
  country_code text,
  price_per_minute smallint,
  created_at timestamptz,
  is_online boolean,
  last_seen_at timestamptz,
  is_vip boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_flags as (
    select
      v.uid,
      public.vip_entitled(v.uid, 'vip_filters') as can_filter,
      public.vip_active_for(v.uid) as viewer_is_vip,
      case
        when vp.identity_gender in ('female', 'male') then vp.identity_gender
        when vp.gender in ('female', 'male') then vp.gender
      end as viewer_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  settings as (
    select
      coalesce((select visibility_enabled from public.vip_settings where id = 1), true) as vis_enabled,
      coalesce((select visibility_boost_percent from public.vip_settings where id = 1), 30) as boost_percent
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      case when cover_post.id is not null then cover_media.url end as cover_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip,
      case
        when p.identity_gender in ('female', 'male') then p.identity_gender
        when p.gender in ('female', 'male') then p.gender
      end as candidate_gender
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.feed_media cover_media on cover_media.id = pp.discover_media_id
    left join public.feed_posts cover_post
      on cover_post.id = cover_media.post_id
     and cover_post.user_id = p.id
     and cover_post.status = 'visible'
     and not cover_post.feed_hidden
     and cover_media.kind = 'photo'
    cross join viewer_flags vf
    cross join term t
    where vf.uid is not null
      and p.id <> vf.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and pp.role::text not in ('admin', 'superadmin')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = vf.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = vf.uid)
      )
      and (
        p_country_codes is null
        or cardinality(p_country_codes) = 0
        or p.country_code::text = any (p_country_codes)
      )
      and p.price_per_minute >= least(greatest(coalesce(p_min_price, 20), 20), 70)
      and p.price_per_minute <= greatest(least(coalesce(p_max_price, 70), 70), 20)
      and (
        t.q is null
        or p.username_lower like '%' || t.q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.bio, '')) like '%' || t.q || '%'
      )
      and (
        not p_online_only
        or coalesce(up.last_seen_at > now() - interval '2 minutes', false)
      )
      -- VIP filtreleri yalnızca yetkili üyeler için uygulanır; diğerleri yok sayılır.
      and (
        not vf.can_filter
        or p_language_codes is null
        or cardinality(p_language_codes) = 0
        or pp.language = any (p_language_codes)
      )
      and (
        not vf.can_filter
        or p_min_age is null
        or pp.birth_date <= (current_date - make_interval(years => least(greatest(p_min_age, 18), 99)))::date
      )
      and (
        not vf.can_filter
        or p_max_age is null
        or pp.birth_date >= (current_date - make_interval(years => least(greatest(p_max_age, 18), 99) + 1))::date
      )
      and (
        not p_video_ready
        or not vf.can_filter
        or (
          coalesce(up.last_seen_at > now() - interval '2 minutes', false)
          and not exists (
            select 1 from public.calls c
            where c.status = 'accepted'
              and (c.caller_id = p.id or c.callee_id = p.id)
          )
        )
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.cover_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip
  from candidates c
  cross join settings st
  cross join viewer_flags vf
  where (
      vf.viewer_gender is null
      or c.candidate_gender is null
      or c.candidate_gender <> vf.viewer_gender
    )
  order by
    (nullif(btrim(coalesce(c.avatar_url, '')), '') is not null) desc,
    c.is_online desc,
    (
      extract(epoch from (now() - coalesce(c.raw_last_seen, now() - interval '30 days')))
      * case
          when c.is_vip and st.vis_enabled and public.vip_entitled(c.id, 'vip_visibility')
            then 1 - (st.boost_percent / 100.0)
          else 1
        end
    ) asc,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;
create or replace function public.feed_star_featured(
  p_section text default null,
  p_limit integer default 12
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 12), 1), 30);
  v_section text := nullif(btrim(coalesce(p_section, '')), '');
  v_settings public.star_settings;
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_section is not null
     and v_section not in ('weekly_winners', 'gold', 'silver', 'bronze', 'top_rated') then
    raise exception 'invalid_section';
  end if;

  perform public.star_maintain();
  select * into v_settings from public.star_settings where id = 1;
  if not coalesce(v_settings.enabled, false) then
    return '[]'::jsonb;
  end if;

  with static_placements as (
    select
      fp.post_id,
      fp.placement_type,
      fp.starts_at,
      fp.ends_at,
      fp.contest_id,
      case fp.placement_type
        when 'gold' then 1
        when 'silver' then 2
        when 'bronze' then 3
        when 'top_rated' then 4
        else 5
      end as priority
    from public.star_featured_posts fp
    join public.feed_posts p on p.id = fp.post_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where fp.status = 'active'
      and fp.ends_at > now()
      and p.status = 'visible'
      and p.archived_at is null
      and not p.feed_hidden
      and not public.feed_blocked(p.user_id, v_uid)
      and (
        v_section is null
        or (v_section = 'weekly_winners'
            and fp.placement_type in ('gold', 'silver', 'bronze'))
        or fp.placement_type::text = v_section
      )
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = p.id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
          and (e.contest_id is null or e.contest_id = fp.contest_id)
      )
  ),
  ranked_static as (
    select distinct on (post_id)
      post_id, placement_type, starts_at, ends_at, contest_id, priority
    from static_placements
    order by post_id, priority, starts_at desc
  ),
  dynamic_top as (
    select
      p.id as post_id,
      'top_rated'::public.star_placement_type as placement_type,
      s.updated_at as starts_at,
      null::timestamptz as ends_at,
      null::uuid as contest_id,
      4 as priority
    from public.star_rating_stats s
    join public.feed_posts p on p.id = s.post_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where (v_section is null or v_section = 'top_rated')
      and s.rating_count >= greatest(1, coalesce(v_settings.top_rated_min_ratings, 5))
      and p.status = 'visible'
      and p.archived_at is null
      and not p.feed_hidden
      and not public.feed_blocked(p.user_id, v_uid)
      and not exists (select 1 from ranked_static r where r.post_id = s.post_id)
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = p.id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
      )
    order by s.weighted_score desc nulls last, s.rating_count desc, s.post_id
    limit v_limit
  ),
  combined as (
    select * from ranked_static
    union all
    select * from dynamic_top
  ),
  page as (
    select *
    from combined
    order by priority asc, starts_at desc
    limit v_limit
  )
  select coalesce(jsonb_agg(x.item order by x.priority, x.starts_at desc), '[]'::jsonb)
  into v_items
  from (
    select
      page.priority,
      page.starts_at,
      jsonb_build_object(
        'placement_type', page.placement_type,
        'starts_at', page.starts_at,
        'ends_at', page.ends_at,
        'contest_id', page.contest_id,
        'post', public.feed_post_json(page.post_id, v_uid)
      ) as item
    from page
  ) x
  where (x.item -> 'post') is distinct from 'null'::jsonb;

  return v_items;
end;
$$;
CREATE OR REPLACE FUNCTION public.star_profile_summary(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_gold integer := 0;
  v_silver integer := 0;
  v_bronze integer := 0;
  v_finalist integer := 0;
  v_best_rank integer;
  v_last_award timestamptz;
  v_badge jsonb;
  v_best_posts jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;

  if not coalesce((select enabled from public.star_settings where id = 1), false) then
    return jsonb_build_object(
      'hidden', true,
      'gold', 0,
      'silver', 0,
      'bronze', 0,
      'finalist_count', 0,
      'best_rank', null,
      'last_award_at', null,
      'badge', null,
      'best_posts', '[]'::jsonb
    );
  end if;

  if p_user_id <> v_uid and public.feed_blocked(v_uid, p_user_id) then
    return jsonb_build_object(
      'hidden', true,
      'gold', 0,
      'silver', 0,
      'bronze', 0,
      'finalist_count', 0,
      'best_rank', null,
      'last_award_at', null,
      'badge', null,
      'best_posts', '[]'::jsonb
    );
  end if;

  select
    (count(*) filter (where r.rank_position = 1))::int,
    (count(*) filter (where r.rank_position = 2))::int,
    (count(*) filter (where r.rank_position = 3))::int,
    count(*)::int,
    min(r.rank_position)::int,
    max(r.finalized_at)
  into v_gold, v_silver, v_bronze, v_finalist, v_best_rank, v_last_award
  from public.star_weekly_results r
  where r.user_id = p_user_id
    and not exists (
      select 1 from public.star_moderation_events e
      where e.post_id = r.post_id
        and e.event_type in ('disqualification', 'manipulation_confirmed')
        and (e.contest_id is null or e.contest_id = r.contest_id)
    );

  if v_gold > 0 then
    select to_jsonb(b) into v_badge from public.star_badges b
    where b.badge_type = 'gold' and b.is_active;
  elsif v_silver > 0 then
    select to_jsonb(b) into v_badge from public.star_badges b
    where b.badge_type = 'silver' and b.is_active;
  elsif v_bronze > 0 then
    select to_jsonb(b) into v_badge from public.star_badges b
    where b.badge_type = 'bronze' and b.is_active;
  end if;

  select coalesce(jsonb_agg(x.item order by x.weighted desc nulls last), '[]'::jsonb)
  into v_best_posts
  from (
    select
      s.weighted_score as weighted,
      jsonb_build_object(
        'average', s.average_rating,
        'rating_count', s.rating_count,
        'weighted', s.weighted_score,
        'post', public.feed_post_json(p.id, v_uid)
      ) as item
    from public.feed_posts p
    join public.star_rating_stats s on s.post_id = p.id
    where p.user_id = p_user_id
      and p.status = 'visible'
      and p.archived_at is null
      and p.profile_hidden_at is null
      and not p.feed_hidden
      and s.rating_count > 0
    order by s.weighted_score desc nulls last, s.rating_count desc
    limit 3
  ) x
  where (x.item -> 'post') is distinct from 'null'::jsonb;

  return jsonb_build_object(
    'hidden', false,
    'gold', v_gold,
    'silver', v_silver,
    'bronze', v_bronze,
    'finalist_count', v_finalist,
    'best_rank', v_best_rank,
    'last_award_at', v_last_award,
    'badge', v_badge,
    'best_posts', v_best_posts
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.star_contest_results(p_contest_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_contest public.star_weekly_contests;
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not coalesce((select enabled from public.star_settings where id = 1), false) then
    return jsonb_build_object('contest', null, 'items', '[]'::jsonb);
  end if;

  if p_contest_id is null then
    select * into v_contest
    from public.star_weekly_contests
    where status = 'finalized'
    order by finalized_at desc
    limit 1;
  else
    select * into v_contest
    from public.star_weekly_contests
    where id = p_contest_id and status = 'finalized';
  end if;

  if v_contest.id is null then
    return jsonb_build_object('contest', null, 'items', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(x.item order by x.rank_position), '[]'::jsonb)
  into v_items
  from (
    select
      r.rank_position,
      jsonb_build_object(
        'rank', r.rank_position,
        'final_score', r.final_score,
        'rating_count', r.rating_count,
        'badge_type', case r.rank_position
          when 1 then 'gold'
          when 2 then 'silver'
          when 3 then 'bronze'
          else null
        end,
        'post', public.feed_post_json(r.post_id, v_uid)
      ) as item
    from public.star_weekly_results r
    join public.feed_posts p on p.id = r.post_id
    where r.contest_id = v_contest.id
      and p.status = 'visible'
      and not p.feed_hidden
      and not public.feed_blocked(v_uid, r.user_id)
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = r.post_id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
          and (e.contest_id is null or e.contest_id = v_contest.id)
      )
    order by r.rank_position
    limit v_limit
  ) x
  where (x.item -> 'post') is distinct from 'null'::jsonb;

  return jsonb_build_object(
    'contest', jsonb_build_object(
      'id', v_contest.id,
      'title', v_contest.title,
      'starts_at', v_contest.starts_at,
      'ends_at', v_contest.ends_at,
      'timezone', v_contest.timezone,
      'winners_count', v_contest.winners_count,
      'finalized_at', v_contest.finalized_at
    ),
    'items', v_items
  );
end;
$function$;
create or replace function public.star_contest_rank_rows(p_contest_id uuid)
returns table (
  post_id uuid,
  user_id uuid,
  rating_count integer,
  rating_sum integer,
  final_score numeric,
  rank_position integer
)
language sql
security definer
set search_path = public, pg_temp
as $$
  with c as (
    select * from public.star_weekly_contests where id = p_contest_id
  ),
  settings as (
    select
      coalesce(bayesian_m, 20) as m,
      coalesce(platform_average_fallback, 3.000) as fallback
    from public.star_settings
    where id = 1
  ),
  window_ratings as (
    select r.post_id, r.user_id, r.rating::numeric as rating
    from public.star_ratings r
    join public.feed_posts p on p.id = r.post_id
    join c on true
    join public.profiles_private rpp
      on rpp.user_id = r.user_id and rpp.status = 'active'
    where r.status = 'valid'
      and r.updated_at >= c.starts_at
      and r.updated_at <= c.ends_at
      and not public.feed_blocked(p.user_id, r.user_id)
  ),
  platform as (
    select coalesce(
      sum(rating) / nullif(count(*), 0),
      (select fallback from settings)
    ) as c_avg
    from window_ratings
  ),
  aggregated as (
    select post_id, count(*)::int as cnt, sum(rating)::int as sm
    from window_ratings
    group by post_id
  ),
  eligible as (
    select
      p.id as post_id,
      p.user_id,
      a.cnt,
      a.sm,
      round(
        (a.cnt::numeric / (a.cnt + s.m)) * (a.sm::numeric / a.cnt)
        + (s.m::numeric / (a.cnt + s.m)) * pl.c_avg,
        4
      ) as final_score,
      p.created_at
    from aggregated a
    join public.feed_posts p on p.id = a.post_id
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    join c on true
    cross join settings s
    cross join platform pl
    where p.status = 'visible'
      and not p.feed_hidden
      and a.cnt >= c.minimum_ratings
      and p.created_at <= c.ends_at - make_interval(hours => c.minimum_content_age_hours)
      and pr.created_at <= c.ends_at - make_interval(days => c.minimum_account_age_days)
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = p.id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
          and (e.contest_id is null or e.contest_id = c.id)
      )
  )
  select
    e.post_id,
    e.user_id,
    e.cnt,
    e.sm,
    e.final_score,
    (row_number() over (
      order by e.final_score desc, e.cnt desc, e.created_at asc, e.post_id asc
    ))::int as rank_position
  from eligible e
  order by rank_position;
$$;
CREATE OR REPLACE FUNCTION public.admin_list_feed_posts(p_status text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
  v_items jsonb;
  v_next jsonb;
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  perform public.admin_require('feed.view');
  if p_status is not null and p_status not in ('visible', 'under_review', 'removed', 'deleted', 'feed_hidden') then
    raise exception 'invalid_status';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    where (p_status is null
           or (p_status = 'feed_hidden' and p.feed_hidden)
           or (p_status <> 'feed_hidden' and p.status::text = p_status))
      and (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or coalesce(p.caption, '') ilike '%' || v_search || '%')
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'user_id', p.user_id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'caption', p.caption,
          'status', p.status,
          'review_safe', p.review_safe,
          'report_count', p.report_count,
          'created_at', p.created_at,
          'removed_at', p.removed_at,
          'removal_reason', p.removal_reason,
          'feed_hidden', p.feed_hidden,
          'feed_hidden_at', p.feed_hidden_at,
          'feed_hidden_by', p.feed_hidden_by,
          'feed_hidden_reason', p.feed_hidden_reason,
          'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
          'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
          'media_count', (select count(*) from public.feed_media m where m.post_id = p.id),
          'media', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'kind', m.kind,
                'url', m.url,
                'thumb_url', m.thumb_url,
                'duration_ms', m.duration_ms
              )
              order by m.position
            )
            from public.feed_media m where m.post_id = p.id
          ), '[]'::jsonb)
        )
        order by p.created_at desc, p.id desc
      )
      from page
      join public.feed_posts p on p.id = page.id
      join public.profiles pr on pr.id = p.user_id
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;
CREATE OR REPLACE FUNCTION public.admin_feed_post_detail(p_post_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_post jsonb;
  v_reports jsonb;
begin
  perform public.admin_require('feed.view');

  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', p.caption,
    'status', p.status,
    'review_safe', p.review_safe,
    'report_count', p.report_count,
    'created_at', p.created_at,
    'removed_at', p.removed_at,
    'removal_reason', p.removal_reason,
    'feed_hidden', p.feed_hidden,
    'feed_hidden_at', p.feed_hidden_at,
    'feed_hidden_by', p.feed_hidden_by,
    'feed_hidden_reason', p.feed_hidden_reason,
    'account_status', pp.status,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'media', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'kind', m.kind,
          'url', m.url,
          'thumb_url', m.thumb_url,
          'width', m.width,
          'height', m.height,
          'duration_ms', m.duration_ms
        )
        order by m.position
      )
      from public.feed_media m where m.post_id = p.id
    ), '[]'::jsonb)
  ) into v_post
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.profiles_private pp on pp.user_id = p.user_id
  where p.id = p_post_id;

  if v_post is null then
    raise exception 'post_not_found';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'reporter_id', r.reporter_id,
      'reporter_username', rp.username,
      'reason', r.reason,
      'details', r.details,
      'status', r.status,
      'content_type', r.content_type,
      'created_at', r.created_at
    )
    order by r.created_at desc
  ), '[]'::jsonb) into v_reports
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  where r.content_id = p_post_id;

  return v_post || jsonb_build_object('reports', v_reports);
end;
$function$;
create or replace function public.admin_set_feed_post_feed_hidden(
  p_post_id uuid,
  p_hidden boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('feed.moderate');
  if p_hidden is null then
    raise exception 'invalid_hidden';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(p) into v_before from public.feed_posts p where p.id = p_post_id;
  if v_before is null then
    raise exception 'post_not_found';
  end if;
  if (v_before ->> 'status') = 'deleted' then
    raise exception 'post_deleted';
  end if;

  update public.feed_posts
     set feed_hidden = p_hidden,
         feed_hidden_at = case when p_hidden then now() else null end,
         feed_hidden_by = case when p_hidden then (select auth.uid()) else null end,
         feed_hidden_reason = case when p_hidden then v_reason else null end,
         updated_at = now()
   where id = p_post_id;

  select to_jsonb(p) into v_after from public.feed_posts p where p.id = p_post_id;

  perform public.admin_log(
    case when p_hidden then 'feed.post.feed_hide' else 'feed.post.feed_show' end,
    'feed_posts',
    p_post_id::text,
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_feed_post_feed_hidden(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_feed_post_feed_hidden(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';

commit;
