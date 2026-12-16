-- ---------------------------------------------------------------------------
-- Yönetici hesapları kullanıcı aramasında görünmez
--
-- Admin/yönetici hesapları (profiles_private.role admin/superadmin veya
-- admin_members kaydı olanlar) keşfet listesinde, keşfet aramasında, yakındaki
-- kullanıcılarda, yeni mesaj kişi aramasında ve ajans davet önerilerinde
-- döndürülmez. Yönetici hesapların kendisi bu aramaları kullanmaya devam eder.
-- ---------------------------------------------------------------------------

begin;

drop function if exists public.discover_users_page(
  text[], boolean, integer, integer, text, integer,
  text[], integer, integer, boolean,
  boolean, double precision, timestamptz, uuid, timestamptz,
  boolean, integer
);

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

revoke all on function public.discover_users_page(
  text[], boolean, integer, integer, text, integer,
  text[], integer, integer, boolean,
  boolean, double precision, timestamptz, uuid, timestamptz,
  boolean, integer
) from public, anon;
grant execute on function public.discover_users_page(
  text[], boolean, integer, integer, text, integer,
  text[], integer, integer, boolean,
  boolean, double precision, timestamptz, uuid, timestamptz,
  boolean, integer
) to authenticated;

drop function if exists public.discover_users(
  text[], boolean, integer, integer, text, integer, integer,
  text[], integer, integer, boolean
);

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

revoke all on function public.discover_users(
  text[], boolean, integer, integer, text, integer, integer,
  text[], integer, integer, boolean
) from public;
grant execute on function public.discover_users(
  text[], boolean, integer, integer, text, integer, integer,
  text[], integer, integer, boolean
) to authenticated;

commit;

create or replace function public.nearby_users(
  p_radius_km integer default 50,
  p_limit integer default 50
)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  country_code text,
  price_per_minute smallint,
  created_at timestamptz,
  is_online boolean,
  last_seen_at timestamptz,
  is_vip boolean,
  distance_km integer,
  approximate_latitude double precision,
  approximate_longitude double precision
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select
      v.uid,
      case
        when p.identity_gender in ('female', 'male') then p.identity_gender
        when p.gender in ('female', 'male') then p.gender
      end as gender
    from (select (select auth.uid()) as uid) v
    left join public.profiles p on p.id = v.uid
  ),
  me as (
    select pp.latitude, pp.longitude
    from public.profiles_private pp
    cross join viewer v
    where pp.user_id = v.uid
      and pp.latitude is not null
      and pp.longitude is not null
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      pp.latitude as raw_latitude,
      pp.longitude as raw_longitude,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip,
      case
        when p.identity_gender in ('female', 'male') then p.identity_gender
        when p.gender in ('female', 'male') then p.gender
      end as candidate_gender,
      (
        2 * 6371 * asin(
          sqrt(
            power(sin(radians(pp.latitude - me.latitude) / 2), 2)
            + cos(radians(me.latitude))
              * cos(radians(pp.latitude))
              * power(sin(radians(pp.longitude - me.longitude) / 2), 2)
          )
        )
      ) as distance
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join viewer v
    cross join me
    where v.uid is not null
      and p.id <> v.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and pp.role::text not in ('admin', 'superadmin')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and pp.share_location
      and pp.latitude is not null
      and pp.longitude is not null
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v.uid)
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip,
    greatest(1, ceil(c.distance)::integer) as distance_km,
    round(c.raw_latitude::numeric, 2)::double precision as approximate_latitude,
    round(c.raw_longitude::numeric, 2)::double precision as approximate_longitude
  from candidates c
  cross join viewer v
  where (
      v.gender is null
      or c.candidate_gender is null
      or c.candidate_gender <> v.gender
    )
    and c.distance <= least(greatest(coalesce(p_radius_km, 50), 1), 500)
  order by c.distance asc, c.is_online desc, c.raw_last_seen desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

revoke all on function public.nearby_users(integer, integer) from public;
grant execute on function public.nearby_users(integer, integer) to authenticated;

create or replace function public.message_contacts(
  p_search text default null,
  p_female_only boolean default false,
  p_exclude_existing boolean default false,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  gender text,
  identity_verified boolean,
  is_online boolean,
  last_seen_at timestamptz,
  has_conversation boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with me as (
    select (select auth.uid()) as uid
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code::text as country_code,
      p.gender,
      p.identity_verified,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      exists (
        select 1
        from public.conversations c
        where c.pair_key =
          least(me.uid::text, p.id::text) || ':' || greatest(me.uid::text, p.id::text)
      ) as has_conversation
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join me
    cross join term t
    where me.uid is not null
      and p.id <> me.uid
      and pp.role::text not in ('admin', 'superadmin')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = me.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = me.uid)
      )
      and (
        p.discoverable
        or exists (
          select 1
          from public.conversations c2
          where c2.pair_key =
            least(me.uid::text, p.id::text) || ':' || greatest(me.uid::text, p.id::text)
        )
      )
      and (not coalesce(p_female_only, false) or p.gender = 'female')
      and (
        t.q is null
        or p.username_lower like '%' || t.q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || t.q || '%'
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.avatar_url,
    c.country_code,
    c.gender,
    c.identity_verified,
    c.is_online,
    c.last_seen_at,
    c.has_conversation
  from candidates c
  cross join term t
  where not (coalesce(p_exclude_existing, false) and c.has_conversation)
  order by
    case
      when t.q is null then 0
      when c.username = t.q then 0
      when c.username like t.q || '%' then 1
      when lower(coalesce(c.first_name, '')) like t.q || '%' then 2
      else 3
    end,
    c.is_online desc,
    c.raw_last_seen desc nulls last,
    c.username
  limit least(greatest(coalesce(p_limit, 20), 1), 30)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.message_contacts(text, boolean, boolean, integer, integer)
  from public;
grant execute on function public.message_contacts(text, boolean, boolean, integer, integer)
  to authenticated;

create or replace function public.agency_invite_candidates(
  p_agency_id uuid,
  p_search text,
  p_limit integer default 8
)
returns table (
  user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  already_team_member boolean,
  creator_status text,
  exclusive_elsewhere boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_q text := lower(trim(both '@' from btrim(coalesce(p_search, ''))));
  v_limit integer := least(greatest(coalesce(p_limit, 8), 1), 20);
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager']
  );
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_q) < 2 then
    return;
  end if;

  return query
  select
    p.id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    p.country_code::text,
    exists (
      select 1
      from public.agency_members am
      where am.agency_id = p_agency_id
        and am.user_id = p.id
        and am.status in ('invited', 'active')
    ),
    (
      select cm.creator_status::text
      from public.agency_creator_memberships cm
      where cm.agency_id = p_agency_id
        and cm.creator_user_id = p.id
      order by cm.created_at desc
      limit 1
    ),
    exists (
      select 1
      from public.agency_creator_memberships cm2
      where cm2.creator_user_id = p.id
        and cm2.agency_id <> p_agency_id
        and cm2.creator_status = 'active'
        and cm2.exclusive
    )
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id <> v_uid
    and pp.status = 'active'
    and pp.role::text not in ('admin', 'superadmin')
    and not exists (
      select 1 from public.admin_members am where am.user_id = p.id
    )
    and pp.birth_date <= (current_date - interval '18 years')::date
    and (coalesce(p.discoverable, true) or p.username_lower = v_q)
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = v_uid and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = v_uid)
    )
    and (
      p.username_lower like '%' || v_q || '%'
      or lower(coalesce(p.first_name, '')) like '%' || v_q || '%'
      or lower(coalesce(p.last_name, '')) like '%' || v_q || '%'
    )
  order by
    case
      when p.username_lower = v_q then 0
      when p.username_lower like v_q || '%' then 1
      when lower(coalesce(p.first_name, '')) like v_q || '%' then 2
      when lower(coalesce(p.last_name, '')) like v_q || '%' then 3
      else 4
    end,
    p.username_lower
  limit v_limit;
end;
$$;

revoke all on function public.agency_invite_candidates(uuid, text, integer) from public;
grant execute on function public.agency_invite_candidates(uuid, text, integer) to authenticated;

commit;
