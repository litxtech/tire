-- 20270611000100: Keşif/yakın akışında cinsiyet havuzu eşleşmeyen hesaplar görünür olsun.
-- Önceki davranış: adayın cinsiyeti discovery_gender() ile female/male havuzlarından
-- birine düşmüyorsa (seçmemiş, "diğer", "belirtmek istemiyorum", biseksüel,
-- eşcinsel) aday yalnızca izleyicisinin cinsiyeti de eşleşmiyorsa listeleniyordu;
-- bu da o hesapları erkek ve kadın izleyicilerden tamamen gizliyordu.
-- Yeni davranış: eşleşmeyen aday filtre dışıdır (kimseyi gizlemez). Kadınların
-- kadınları, erkeklerin erkekleri görmemesi kuralı aynen korunur.
-- Gövdeler canlı veritabanındaki tanım üzerinden alındı (sürüm sürüklenmesi yok).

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
      p_cursor_has_avatar as has_avatar,
      -- 20270417000000: cursor satırının "aktif erkek" lead değeri. İmza
      -- değiştirilmediği için cinsiyet cursor kimliğinden türetilir.
      coalesce(
        p_cursor_online
        and (
          select coalesce(vf.viewer_gender = 'female', false)
          from viewer_flags vf
          limit 1
        )
        and exists (
          select 1
          from public.profiles cp
          where cp.id = p_cursor_id
            and public.discovery_gender(cp.gender) is not distinct from 'male'
        ),
        false
      ) as online_male_lead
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
      pp.role::text as candidate_role,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      -- 20270417000000: kadın izleyicinin gördüğü çevrimiçi erkek adaylar en üstte.
      (
        coalesce(vf.viewer_gender = 'female', false)
        and public.discovery_gender(p.gender) is not distinct from 'male'
        and coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false)
      ) as online_male_lead,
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
      -- 20270228900000: Keşfet'te rol filtresi kaldırıldı. Ajans kimlikleri ve
      -- yönetici hesapları akışta ve aramada normal hesaplar gibi görünür.
      -- `official_accounts` allowlist'i artık yalnızca nearby_users/message_contacts
      -- yüzeylerinde anlam taşıyor.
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
      -- görülmeyen hesaplar önerilmez; açık arama ile bulunabilir. Ajans kimliği
      -- kendi hesabına hiç giriş yapmamış olsa bile akışta durur.
      and (
        t.q is not null
        or pp.role::text = 'agency'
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
      -- Ajans kimliği bir kişi olmadığı için cinsiyet eşleşmesine tabi değil.
      or c.candidate_role = 'agency'
      -- 20270611000100: cinsiyet havuzu eşleşmeyen aday (cinsiyetini seçmemiş,
      -- "diğer", "belirtmek istemiyorum", biseksüel, eşcinsel) filtre dışıdır.
      -- Böylece bu hesaplar keşiften tamamen kaybolmak yerine herkese görünür.
      or c.candidate_gender is null
      or c.candidate_gender <> vf.viewer_gender
    )
    and (
      cur.id is null
      -- 20270514000000 (sıra v3): ülke filtresi varken önce çevrimiçi adaylar;
      -- devamı has_avatar desc, sort_score asc, created_at desc, id.
      or (
        p_sort_version >= 3
        and (
          case when c.is_online then 0 else 1 end
            > case when cur.online then 0 else 1 end
          or (
            case when c.is_online then 0 else 1 end
              = case when cur.online then 0 else 1 end
            and (
              (cur.has_avatar and not c.has_avatar)
              or (
                c.has_avatar = cur.has_avatar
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
      )
      or (
        p_sort_version < 3
        and (
          (
            p_sort_version >= 2
            and cur.online_male_lead
            and not c.online_male_lead
          )
          or (
            (p_sort_version < 2 or c.online_male_lead = cur.online_male_lead)
            and (
              (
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
          )
        )
      )
    )
  order by
    (p_sort_version >= 2 and p_sort_version < 3 and c.online_male_lead) desc,
    case when p_sort_version >= 3 then c.is_online end desc nulls last,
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
      public.discovery_gender(p.gender) as candidate_gender,
      pp.role::text as candidate_role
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
      -- 20270228900000: Keşfet'te rol filtresi kaldırıldı. Ajans kimlikleri ve
      -- yönetici hesapları akışta ve aramada normal hesaplar gibi görünür.
      -- `official_accounts` allowlist'i artık yalnızca nearby_users/message_contacts
      -- yüzeylerinde anlam taşıyor.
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
      -- görülmeyen hesaplar önerilmez; açık arama ile bulunabilir. Ajans kimliği
      -- kendi hesabına hiç giriş yapmamış olsa bile akışta durur.
      and (
        t.q is not null
        or pp.role::text = 'agency'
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
      -- Ajans kimliği bir kişi olmadığı için cinsiyet eşleşmesine tabi değil.
      or c.candidate_role = 'agency'
      -- 20270611000100: cinsiyet havuzu eşleşmeyen aday (cinsiyetini seçmemiş,
      -- "diğer", "belirtmek istemiyorum", biseksüel, eşcinsel) filtre dışıdır.
      -- Böylece bu hesaplar keşiften tamamen kaybolmak yerine herkese görünür.
      or c.candidate_gender is null
      or c.candidate_gender <> vf.viewer_gender
    )
  order by
    -- 20270417000000: kadın izleyicinin gördüğü çevrimiçi erkek adaylar en üstte
    -- (fotoğrafsız olsa bile); diğer adaylarda sıra fotoğraf-öncelikli kalır.
    (
      coalesce(vf.viewer_gender = 'female', false)
      and c.candidate_gender is not distinct from 'male'
      and c.is_online
    ) desc,
    -- 20270514000000: ülke filtresi varken çevrimiçi adaylar fotoğraftan önce.
    case when coalesce(cardinality(p_country_codes), 0) > 0 then c.is_online end desc nulls last,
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

CREATE OR REPLACE FUNCTION public.discover_activity_sections(p_country_codes text[] DEFAULT NULL::text[], p_min_price integer DEFAULT 20, p_max_price integer DEFAULT 70, p_search text DEFAULT NULL::text, p_language_codes text[] DEFAULT NULL::text[], p_min_age integer DEFAULT NULL::integer, p_max_age integer DEFAULT NULL::integer, p_exclude_ids uuid[] DEFAULT NULL::uuid[], p_limit_per_bucket integer DEFAULT 8)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, bio text, avatar_url text, cover_url text, country_code text, price_per_minute smallint, created_at timestamp with time zone, is_online boolean, last_seen_at timestamp with time zone, is_vip boolean, is_rich boolean, activity_bucket smallint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_flags as (
    select
      v.uid,
      public.vip_entitled(v.uid, 'vip_filters') as can_filter,
      public.discovery_gender(vp.gender) as viewer_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  snapshot as (
    select now() as ref_time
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
      false as is_online,
      up.last_seen_at,
      public.vip_active_for(p.id) as is_vip,
      (
        p.rich_badge_expires_at is not null
        and p.rich_badge_expires_at > sn.ref_time
        and not p.rich_badge_hidden
      ) as is_rich,
      public.discovery_gender(p.gender) as candidate_gender,
      pp.role::text as candidate_role,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      extract(epoch from (sn.ref_time - up.last_seen_at)) as seen_age_seconds,
      case
        when up.last_seen_at > sn.ref_time - interval '1 hour' then 1
        when up.last_seen_at > sn.ref_time - interval '3 hours' then 2
        when up.last_seen_at > sn.ref_time - interval '6 hours' then 3
        when up.last_seen_at > sn.ref_time - interval '24 hours' then 4
        else 5
      end::smallint as activity_bucket
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join public.user_presence up on up.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.feed_media cover_media on cover_media.id = pp.discover_media_id
    left join public.feed_posts cover_post
      on cover_post.id = cover_media.post_id
     and cover_post.user_id = p.id
     and cover_post.status = 'visible'
     and not cover_post.feed_hidden
     and cover_media.kind = 'photo'
    cross join viewer_flags vf
    cross join term t
    cross join snapshot sn
    where vf.uid is not null
      and p.id <> vf.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = vf.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = vf.uid)
      )
      and pp.show_last_seen
      and up.last_seen_at <= sn.ref_time - interval '2 minutes'
      and up.last_seen_at > sn.ref_time - interval '7 days'
      and coalesce(not (p.id = any (p_exclude_ids)), true)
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
      -- VIP filtreleri yalnızca yetkili üyede uygulanır; diğerlerinde yok sayılır.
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
  ),
  visible as (
    select c.*
    from candidates c
    cross join viewer_flags vf
    where vf.viewer_gender is null
      -- Ajans kimliği bir kişi olmadığı için cinsiyet eşleşmesine tabi değil.
      or c.candidate_role = 'agency'
      -- 20270611000100: cinsiyet havuzu eşleşmeyen aday (cinsiyetini seçmemiş,
      -- "diğer", "belirtmek istemiyorum", biseksüel, eşcinsel) filtre dışıdır.
      -- Böylece bu hesaplar keşiften tamamen kaybolmak yerine herkese görünür.
      or c.candidate_gender is null
      or c.candidate_gender <> vf.viewer_gender
  ),
  ranked as (
    select
      v.*,
      row_number() over (
        partition by v.activity_bucket
        order by v.has_avatar desc, v.seen_age_seconds asc, v.created_at desc, v.id
      ) as bucket_rank
    from visible v
  )
  select
    r.id,
    r.username,
    r.first_name,
    r.last_name,
    r.bio,
    r.avatar_url,
    r.cover_url,
    r.country_code,
    r.price_per_minute,
    r.created_at,
    r.is_online,
    r.last_seen_at,
    r.is_vip,
    r.is_rich,
    r.activity_bucket
  from ranked r
  where r.bucket_rank <= least(greatest(coalesce(p_limit_per_bucket, 8), 1), 12)
  order by r.activity_bucket asc, r.bucket_rank asc;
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
      -- 20270228900000: Yakınımda kişi yüzeyi olarak kalır; ajans kimlikleri dışarıda.
      and pp.role::text <> 'agency'
      -- Yönetici hesapları gizli kalır; resmî hesaplar (destek hattı) bu
      -- yüzeyde de görünür — kullanıcı onların profilinden sohbet açabilmeli.
      and (
        exists (
          select 1 from public.official_accounts oa where oa.user_id = p.id
        )
        or (
          pp.role::text not in ('admin', 'superadmin')
          and not exists (
            select 1 from public.admin_members am where am.user_id = p.id
          )
        )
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
      -- 20270611000100: cinsiyet havuzu eşleşmeyen aday filtre dışı (bkz. discover).
      or c.candidate_gender is null
      or c.candidate_gender <> v.gender
    )
    and c.distance <= least(greatest(coalesce(p_radius_km, 50), 1), 500)
  order by c.distance asc, c.is_online desc, c.raw_last_seen desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$function$;

