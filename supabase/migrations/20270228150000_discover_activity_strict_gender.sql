-- Keşfet / kişi önerileri cinsiyet ve aktiflik düzenlemesi.
-- 1) Cinsiyet eşleştirmesi: female + trans_woman -> female, male + trans_man -> male;
--    diğer tüm seçimler ve boş -> belirtilmemiş (null).
-- 2) Sıkı karşı cins: ikili cinsiyet seçen izleyici yalnızca karşı cinseyi görür;
--    belirtilmemiş profiller yalnızca belirtilmemiş izleyicilere görünür.
-- 3) Aktiflik: Keşfet/Yakındakiler'de son 30 gün, kişi önerilerinde son 14 gün
--    içinde görülmeyen (veya presence kaydı olmayan) hesaplar önerilmez;
--    arama ve doğrudan profil linki etkilenmez.
-- 4) Kişi önerileri: önce karşı cins, sonra belirtilmemiş, sonra aynı cins.

begin;

create or replace function public.discovery_gender(p_gender text)
returns text
language sql
immutable
parallel safe
as $function$
  select case
    when lower(coalesce(p_gender, '')) in ('female', 'trans_woman') then 'female'
    when lower(coalesce(p_gender, '')) in ('male', 'trans_man') then 'male'
    else null
  end;
$function$;

revoke all on function public.discovery_gender(text) from public, anon;
grant execute on function public.discovery_gender(text) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.discover_users_page(p_country_codes text[] DEFAULT NULL::text[], p_online_only boolean DEFAULT false, p_min_price integer DEFAULT 20, p_max_price integer DEFAULT 70, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_language_codes text[] DEFAULT NULL::text[], p_min_age integer DEFAULT NULL::integer, p_max_age integer DEFAULT NULL::integer, p_video_ready boolean DEFAULT false, p_cursor_online boolean DEFAULT NULL::boolean, p_cursor_score double precision DEFAULT NULL::double precision, p_cursor_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_snapshot_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_has_avatar boolean DEFAULT NULL::boolean, p_sort_version integer DEFAULT 1)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, bio text, avatar_url text, cover_url text, country_code text, price_per_minute smallint, created_at timestamp with time zone, is_online boolean, last_seen_at timestamp with time zone, is_vip boolean, sort_score double precision, snapshot_at timestamp with time zone, has_avatar boolean, is_rich boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_profile as (
    select
      v.uid,
      public.discovery_gender(vp.gender) as effective_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  viewer_flags as (
    select
      vp.uid,
      public.vip_entitled(vp.uid, 'vip_filters') as can_filter,
      vp.effective_gender as viewer_gender
    from viewer_profile vp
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
      (p.rich_badge_expires_at is not null and p.rich_badge_expires_at > sn.ref_time and not p.rich_badge_hidden) as is_rich,
      public.discovery_gender(p.gender) as candidate_gender,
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
      -- Liste görünümünde presence kaydı olmayan (hiç girmemiş) veya 30 gündür
      -- görülmeyen hesaplar önerilmez; açık arama ile bulunabilir.
      and (
        t.q is not null
        or (
          up.last_seen_at is not null
          and up.last_seen_at > sn.ref_time - interval '30 days'
        )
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
    c.has_avatar,
    c.is_rich
  from candidates c
  cross join viewer_flags vf
  left join page_cursor cur on true
  where (
      vf.viewer_gender is null
      or (
        c.candidate_gender is not null
        and c.candidate_gender <> vf.viewer_gender
      )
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
$function$;

CREATE OR REPLACE FUNCTION public.discover_users(p_country_codes text[] DEFAULT NULL::text[], p_online_only boolean DEFAULT false, p_min_price integer DEFAULT 20, p_max_price integer DEFAULT 70, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0, p_language_codes text[] DEFAULT NULL::text[], p_min_age integer DEFAULT NULL::integer, p_max_age integer DEFAULT NULL::integer, p_video_ready boolean DEFAULT false)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, bio text, avatar_url text, cover_url text, country_code text, price_per_minute smallint, created_at timestamp with time zone, is_online boolean, last_seen_at timestamp with time zone, is_vip boolean, is_rich boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_profile as (
    select
      v.uid,
      public.discovery_gender(vp.gender) as effective_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  viewer_flags as (
    select
      vp.uid,
      public.vip_entitled(vp.uid, 'vip_filters') as can_filter,
      public.vip_active_for(vp.uid) as viewer_is_vip,
      vp.effective_gender as viewer_gender
    from viewer_profile vp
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
      (p.rich_badge_expires_at is not null and p.rich_badge_expires_at > now() and not p.rich_badge_hidden) as is_rich,
      public.discovery_gender(p.gender) as candidate_gender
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
      -- Liste görünümünde presence kaydı olmayan (hiç girmemiş) veya 30 gündür
      -- görülmeyen hesaplar önerilmez; açık arama ile bulunabilir.
      and (
        t.q is not null
        or (
          up.last_seen_at is not null
          and up.last_seen_at > now() - interval '30 days'
        )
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
    c.is_vip,
    c.is_rich
  from candidates c
  cross join settings st
  cross join viewer_flags vf
  where (
      vf.viewer_gender is null
      or (
        c.candidate_gender is not null
        and c.candidate_gender <> vf.viewer_gender
      )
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
$function$;

CREATE OR REPLACE FUNCTION public.nearby_users(p_radius_km integer DEFAULT 50, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, bio text, avatar_url text, country_code text, price_per_minute smallint, created_at timestamp with time zone, is_online boolean, last_seen_at timestamp with time zone, is_vip boolean, distance_km integer, approximate_latitude double precision, approximate_longitude double precision)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with viewer_base as (
    select
      v.uid,
      public.discovery_gender(p.gender) as gender
    from (select (select auth.uid()) as uid) v
    left join public.profiles p on p.id = v.uid
  ),
  viewer as (
    select vb.uid, vb.gender
    from viewer_base vb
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
      public.discovery_gender(p.gender) as candidate_gender,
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
      and up.last_seen_at is not null
      and up.last_seen_at > now() - interval '30 days'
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
      or (
        c.candidate_gender is not null
        and c.candidate_gender <> v.gender
      )
    )
    and c.distance <= least(greatest(coalesce(p_radius_km, 50), 1), 500)
  order by c.distance asc, c.is_online desc, c.raw_last_seen desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$function$;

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

  with viewer as (
    select
      v_uid as uid,
      public.discovery_gender(vp.gender) as gender
    from (select v_uid as uid) v
    left join public.profiles vp on vp.id = v.uid
  ),
  candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    cross join viewer vw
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
      -- Akış (p_user_id yok): ikili cinsiyet seçen izleyici yalnızca karşı cinsi
      -- görür; belirtilmemiş profiller yalnızca belirtilmemiş izleyicilere görünür.
      -- Kendi gönderileri ve profil ızgarası (p_user_id dolu) filtrelenmez.
      and (
        p_user_id is not null
        or p.user_id = v_uid
        or vw.gender is null
        or (
          public.discovery_gender(pr.gender) is not null
          and public.discovery_gender(pr.gender) <> vw.gender
        )
      )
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

  with viewer as (
    select
      v_uid as uid,
      public.discovery_gender(vp.gender) as gender
    from (select v_uid as uid) v
    left join public.profiles vp on vp.id = v.uid
  ),
  candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    cross join viewer vw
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
      -- Ülke galerisi de Akış gibi sıkı karşı cins kuralını uygular.
      and (
        p.user_id = v_uid
        or vw.gender is null
        or (
          public.discovery_gender(pr.gender) is not null
          and public.discovery_gender(pr.gender) <> vw.gender
        )
      )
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

CREATE OR REPLACE FUNCTION public.feed_country_activity(p_global_since timestamp with time zone DEFAULT NULL::timestamp with time zone, p_country_base timestamp with time zone DEFAULT NULL::timestamp with time zone, p_overrides jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    cross join (
      select public.discovery_gender(vp.gender) as gender
      from (select v_uid as uid) v
      left join public.profiles vp on vp.id = v.uid
    ) vw
    where p.status = 'visible'
      and not p.feed_hidden
      and p.country_code is not null
      and p.user_id <> v_uid
      and p.created_at > p_global_since
      and p.created_at <= v_now
      and not public.feed_blocked(v_uid, p.user_id)
      and (
        vw.gender is null
        or (
          public.discovery_gender(pr.gender) is not null
          and public.discovery_gender(pr.gender) <> vw.gender
        )
      );
  end if;

  select coalesce(jsonb_object_agg(s.country_code, s.cnt), '{}'::jsonb)
    into v_counts
  from (
    select p.country_code, count(*)::integer as cnt
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    cross join (
      select public.discovery_gender(vp.gender) as gender
      from (select v_uid as uid) v
      left join public.profiles vp on vp.id = v.uid
    ) vw
    where p.status = 'visible'
      and not p.feed_hidden
      and p.country_code is not null
      and p.user_id <> v_uid
      and p.created_at <= v_now
      and not public.feed_blocked(v_uid, p.user_id)
      and (
        vw.gender is null
        or (
          public.discovery_gender(pr.gender) is not null
          and public.discovery_gender(pr.gender) <> vw.gender
        )
      )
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
$function$;

CREATE OR REPLACE FUNCTION public.message_contacts(p_search text DEFAULT NULL::text, p_female_only boolean DEFAULT false, p_exclude_existing boolean DEFAULT false, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, avatar_url text, country_code text, gender text, identity_verified boolean, is_online boolean, last_seen_at timestamp with time zone, has_conversation boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with me as (
    select
      (select auth.uid()) as uid,
      public.discovery_gender(vp.gender) as viewer_gender
    from (select 1) anchor
    left join public.profiles vp on vp.id = (select auth.uid())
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
      public.discovery_gender(p.gender) as candidate_gender,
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
      -- "Aktif kadınlar" filtresi: kadın + trans kadın.
      and (not coalesce(p_female_only, false) or public.discovery_gender(p.gender) = 'female')
      -- Kişi önerileri: hiç girmemiş veya 14 gündür görülmeyen hesaplar önerilmez.
      -- Açık arama (t.q dolu) bu kısıtlamadan muaftır.
      and (
        t.q is not null
        or (
          up.last_seen_at is not null
          and up.last_seen_at > now() - interval '14 days'
        )
      )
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
  cross join me
  cross join term t
  where not (coalesce(p_exclude_existing, false) and c.has_conversation)
  order by
    case
      when t.q is not null then
        case
          when c.username = t.q then 0
          when c.username like t.q || '%' then 1
          when lower(coalesce(c.first_name, '')) like t.q || '%' then 2
          else 3
        end
      -- Önerilerde önce karşı cins, sonra belirtilmemiş, sonra aynı cins gelir.
      when me.viewer_gender is not null
        and c.candidate_gender is not null
        and c.candidate_gender <> me.viewer_gender then 0
      when me.viewer_gender is not null
        and c.candidate_gender is null then 1
      when me.viewer_gender is not null
        and c.candidate_gender = me.viewer_gender then 2
      else 0
    end,
    c.is_online desc,
    c.raw_last_seen desc nulls last,
    c.username
  limit least(greatest(coalesce(p_limit, 20), 1), 30)
  offset greatest(coalesce(p_offset, 0), 0);
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_provider text := lower(coalesce(new.raw_app_meta_data ->> 'provider', 'email'));
  v_username text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_birth_raw text := nullif(trim(new.raw_user_meta_data ->> 'birth_date'), '');
  v_birth date;
  v_country text := upper(trim(coalesce(new.raw_user_meta_data ->> 'country_code', '')));
  v_language text := lower(trim(coalesce(new.raw_user_meta_data ->> 'language', 'en')));
  v_gender text := nullif(lower(trim(coalesce(new.raw_user_meta_data ->> 'gender', ''))), '');
  v_onboarding boolean := true;
  v_role public.account_role := 'user';
begin
  if v_provider = 'email' then
    if v_username !~ '^[a-z0-9_]{3,20}$' then
      raise exception 'invalid_username' using errcode = '22023';
    end if;

    if v_birth_raw is null then
      raise exception 'birth_date_required' using errcode = '22023';
    end if;

    begin
      v_birth := v_birth_raw::date;
    exception when others then
      raise exception 'invalid_birth_date' using errcode = '22023';
    end;

    if v_birth > current_date or v_birth < (current_date - interval '120 years')::date then
      raise exception 'invalid_birth_date' using errcode = '22023';
    end if;

    if v_birth > (current_date - interval '18 years')::date then
      raise exception 'underage' using errcode = '22023';
    end if;

    if v_country !~ '^[A-Z]{2}$' then
      raise exception 'invalid_country' using errcode = '22023';
    end if;
  else
    -- Sağlayıcı verisine güvenilmez: hesap her durumda kilitli açılır ve
    -- kullanıcı adı/doğum tarihi/ülke complete_onboarding ile toplanır.
    v_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
    v_birth := '9999-12-31';
    v_country := null;
    v_gender := null;
    v_onboarding := false;
  end if;

  if v_gender is not null and v_gender not in ('female', 'male', 'gay', 'lesbian', 'bisexual', 'trans_woman', 'trans_man', 'non_binary', 'other', 'prefer_not_to_say') then
    v_gender := null;
  end if;

  if exists (select 1 from public.profiles where username_lower = v_username) then
    raise exception 'username_taken' using errcode = '23505';
  end if;

  if new.id = '75e65104-52d6-45b5-800e-fbf30162a190'::uuid then
    v_role := 'admin';
  end if;

  insert into public.profiles (id, username, country_code, discoverable, gender)
  values (new.id, v_username, v_country, v_onboarding, v_gender);

  insert into public.profiles_private (
    user_id, birth_date, language, role, onboarding_completed
  )
  values (
    new.id,
    v_birth,
    case
      when v_language in (
        'en', 'tr', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
        'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa'
      ) then v_language
      else 'en'
    end,
    v_role,
    v_onboarding
  );

  insert into public.age_verifications (user_id)
  values (new.id);

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_review_kyc_verification(p_user_id uuid, p_status kyc_status, p_reason text DEFAULT NULL::text, p_provider_reference text DEFAULT NULL::text)
 RETURNS kyc_verifications
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_row public.kyc_verifications;
  v_before jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_kind text;
  v_profile_gender text;
  v_gender text;
  v_wallet public.coin_wallets;
  v_reward bigint := 0;
  v_key text;
begin
  perform public.admin_require('kyc.review');
  if p_status not in ('verified', 'rejected', 'resubmission_required') then
    raise exception 'invalid_kyc_status';
  end if;
  if p_status <> 'verified' and v_reason is null then
    raise exception 'kyc_reason_required';
  end if;

  select to_jsonb(kv) into v_before from public.kyc_verifications kv where kv.user_id = p_user_id;

  insert into public.kyc_verifications (
    user_id, status, provider_reference, decision_reason, submitted_at, reviewed_at
  )
  values (p_user_id, p_status, v_ref, v_reason, now(), now())
  on conflict (user_id) do update
  set status = excluded.status,
      provider_reference = excluded.provider_reference,
      decision_reason = excluded.decision_reason,
      submitted_at = coalesce(public.kyc_verifications.submitted_at, now()),
      reviewed_at = now()
  returning * into v_row;

  select p.gender into v_profile_gender from public.profiles p where p.id = p_user_id;

  if p_status = 'verified' then
    -- Onaylanan cinsiyet: gönderimdeki seçim, yoksa profildeki ikili değer.
    v_gender := coalesce(
      v_row.gender,
      case when v_profile_gender in ('female', 'male') then v_profile_gender end
    );

    update public.profiles
    set identity_verified = true,
        identity_gender = v_gender,
        gender = case
          when v_profile_gender is null or v_profile_gender in ('female', 'male')
            then coalesce(v_gender, v_profile_gender)
          else v_profile_gender
        end
    where id = p_user_id;

    -- 100 coin ödülü: ilk doğrulamada bir kez verilir (idempotent).
    perform public.ensure_finance_accounts(p_user_id);
    select * into v_wallet
    from public.coin_wallets
    where user_id = p_user_id
    for update;

    v_key := 'identity-verify-reward:' || p_user_id::text;
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, idempotency_key
    )
    values (
      p_user_id, 'identity_reward', 'bonus', 100,
      v_wallet.bonus_coins, v_wallet.bonus_coins + 100,
      'completed', v_key
    )
    on conflict (idempotency_key) do nothing;

    if found then
      update public.coin_wallets
      set bonus_coins = bonus_coins + 100,
          updated_at = now()
      where user_id = p_user_id;
      v_reward := 100;
    end if;
  else
    update public.profiles
    set identity_verified = false
    where id = p_user_id;
  end if;

  v_kind := case p_status
    when 'verified' then 'kyc_verified'
    when 'rejected' then 'kyc_rejected'
    else 'kyc_resubmission'
  end;
  perform public.notify_finance(
    p_user_id, v_kind,
    jsonb_build_object('reason', v_reason, 'reward_coins', v_reward)
  );

  perform public.admin_log(
    'kyc_reviewed', 'kyc_verifications', p_user_id::text,
    v_before, to_jsonb(v_row), v_reason
  );

  return v_row;
end;
$function$;


revoke all on function public.discover_users_page(text[], boolean, integer, integer, text, integer, text[], integer, integer, boolean, boolean, double precision, timestamp with time zone, uuid, timestamp with time zone, boolean, integer) from public, anon;
grant execute on function public.discover_users_page(text[], boolean, integer, integer, text, integer, text[], integer, integer, boolean, boolean, double precision, timestamp with time zone, uuid, timestamp with time zone, boolean, integer) to authenticated, service_role;
revoke all on function public.discover_users(text[], boolean, integer, integer, text, integer, integer, text[], integer, integer, boolean) from public, anon;
grant execute on function public.discover_users(text[], boolean, integer, integer, text, integer, integer, text[], integer, integer, boolean) to authenticated, service_role;
revoke all on function public.nearby_users(integer, integer) from public, anon;
grant execute on function public.nearby_users(integer, integer) to authenticated, service_role;
revoke all on function public.feed_list(timestamp with time zone, uuid, integer, uuid) from public, anon;
grant execute on function public.feed_list(timestamp with time zone, uuid, integer, uuid) to authenticated, service_role;
revoke all on function public.feed_country_list(text, timestamp with time zone, uuid, integer) from public, anon;
grant execute on function public.feed_country_list(text, timestamp with time zone, uuid, integer) to authenticated, service_role;
revoke all on function public.feed_country_activity(timestamp with time zone, timestamp with time zone, jsonb) from public, anon;
grant execute on function public.feed_country_activity(timestamp with time zone, timestamp with time zone, jsonb) to authenticated, service_role;
revoke all on function public.message_contacts(text, boolean, boolean, integer, integer) from public, anon;
grant execute on function public.message_contacts(text, boolean, boolean, integer, integer) to authenticated, service_role;

commit;
