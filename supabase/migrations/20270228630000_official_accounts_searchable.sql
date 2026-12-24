-- Destek hesabı (support) aramada bulunamıyordu.
--
-- CANLI teşhis (2026-12-24, proje jcgrzizdcnelaitenczl):
--   • profiles.discoverable = true; hesap tek başına gizlenmemiş.
--   • profiles_private.role = 'admin' ve admin_members satırı var → 20270218150000
--     ile gelen "yönetici hesapları aramada gizli" kuralına takılıyor.
--   • Doğrulanan diğer eşikler sorunsuz: status active, price 35 (20–70 aralığı),
--     avatar var, birth 1990, konum + share_location açık, last_seen bugün.
--   • message_contacts('support', ...) gerçek bir izleyici kimliğiyle 0 satır
--     döndürüyordu (canlı kanıt, geri alınan transaction).
--
-- Karar (kullanıcı): "Aramada bulunsun, akışta çıkmasın" + "Yakındaki kullanıcılar".
-- Yani:
--   • Keşfet listesi/akışı (arama kutusu boş) → support HÂLÂ görünmez.
--   • Keşfet'te bir şey yazınca → support bulunabilir.
--   • "Yeni mesaj" kişi ekranı ve harita (yakındaki kullanıcılar) → görünür.
--
-- Muafiyet tek tek hesap bazında değil, public.official_accounts allowlist'i
-- üzerinden verilir: tabloda zaten "resmî (sistem) hesapların UUID eşlemesi"
-- diye duran bir yapı var ve sadece 'sigo' kayıtlıydı. Bu migration 'support'
-- kaydını ekler. Yeni bir resmî hesap eklemek için artık SQL gerekmez, tabloya
-- satır yazmak yeterlidir.
--
-- Yan etkiler (incelendi, istenen davranış):
--   • admin_hard_delete_user / ban: zaten admin_members ile engelli; resmî
--     hesap eklenmesi ikinci bir koruma getirir.
--   • Re-engagement push resmî hesapları atlar → destek hattına pazarlama
--     bildirimi gitmez.
--   • profiles.discoverable = false hâlâ keskin: resmî hesap olsa bile listede
--     görünmez ('sigo' böyle, discoverable=false).
--
-- Gövdeler depodaki eski kopyalardan değil, CANLİ pg_get_functiondef çıktısından
-- alınmıştır (message_contacts'ta 6. parametre p_mixed gibi depoya yansımamış
-- değişiklikler vardı). Tek fark görünürlük predikatidir.

-- ---------------------------------------------------------------------------
-- public.discover_users_page: resmî hesap muafiyeti (yalnızca açık aramada)
-- ---------------------------------------------------------------------------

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
      -- Yönetici hesapları Keşfet akışında gizli kalır; resmî hesaplar
      -- (destek hattı) yalnızca kullanıcı açık arama yaptığında bulunabilir.
      and (
        (
          t.q is not null
          and exists (
            select 1 from public.official_accounts oa where oa.user_id = p.id
          )
        )
        or (
          pp.role::text not in ('admin', 'superadmin')
          and not exists (
            select 1 from public.admin_members am where am.user_id = p.id
          )
        )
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

grant execute on function public.discover_users_page(p_country_codes text[], p_online_only boolean, p_min_price integer, p_max_price integer, p_search text, p_limit integer, p_language_codes text[], p_min_age integer, p_max_age integer, p_video_ready boolean, p_cursor_online boolean, p_cursor_score double precision, p_cursor_created_at timestamp with time zone, p_cursor_id uuid, p_snapshot_at timestamp with time zone, p_cursor_has_avatar boolean, p_sort_version integer) to postgres;
grant execute on function public.discover_users_page(p_country_codes text[], p_online_only boolean, p_min_price integer, p_max_price integer, p_search text, p_limit integer, p_language_codes text[], p_min_age integer, p_max_age integer, p_video_ready boolean, p_cursor_online boolean, p_cursor_score double precision, p_cursor_created_at timestamp with time zone, p_cursor_id uuid, p_snapshot_at timestamp with time zone, p_cursor_has_avatar boolean, p_sort_version integer) to authenticated;
grant execute on function public.discover_users_page(p_country_codes text[], p_online_only boolean, p_min_price integer, p_max_price integer, p_search text, p_limit integer, p_language_codes text[], p_min_age integer, p_max_age integer, p_video_ready boolean, p_cursor_online boolean, p_cursor_score double precision, p_cursor_created_at timestamp with time zone, p_cursor_id uuid, p_snapshot_at timestamp with time zone, p_cursor_has_avatar boolean, p_sort_version integer) to service_role;

-- ---------------------------------------------------------------------------
-- public.discover_users: resmî hesap muafiyeti (yalnızca açık aramada)
-- ---------------------------------------------------------------------------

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
      -- Yönetici hesapları Keşfet akışında gizli kalır; resmî hesaplar
      -- (destek hattı) yalnızca kullanıcı açık arama yaptığında bulunabilir.
      and (
        (
          t.q is not null
          and exists (
            select 1 from public.official_accounts oa where oa.user_id = p.id
          )
        )
        or (
          pp.role::text not in ('admin', 'superadmin')
          and not exists (
            select 1 from public.admin_members am where am.user_id = p.id
          )
        )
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

grant execute on function public.discover_users(p_country_codes text[], p_online_only boolean, p_min_price integer, p_max_price integer, p_search text, p_limit integer, p_offset integer, p_language_codes text[], p_min_age integer, p_max_age integer, p_video_ready boolean) to postgres;
grant execute on function public.discover_users(p_country_codes text[], p_online_only boolean, p_min_price integer, p_max_price integer, p_search text, p_limit integer, p_offset integer, p_language_codes text[], p_min_age integer, p_max_age integer, p_video_ready boolean) to authenticated;
grant execute on function public.discover_users(p_country_codes text[], p_online_only boolean, p_min_price integer, p_max_price integer, p_search text, p_limit integer, p_offset integer, p_language_codes text[], p_min_age integer, p_max_age integer, p_video_ready boolean) to service_role;

-- ---------------------------------------------------------------------------
-- public.nearby_users: resmî hesap muafiyeti (koşulsuz)
-- ---------------------------------------------------------------------------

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
      or (
        c.candidate_gender is not null
        and c.candidate_gender <> v.gender
      )
    )
    and c.distance <= least(greatest(coalesce(p_radius_km, 50), 1), 500)
  order by c.distance asc, c.is_online desc, c.raw_last_seen desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$function$;

grant execute on function public.nearby_users(p_radius_km integer, p_limit integer) to postgres;
grant execute on function public.nearby_users(p_radius_km integer, p_limit integer) to authenticated;
grant execute on function public.nearby_users(p_radius_km integer, p_limit integer) to service_role;

-- ---------------------------------------------------------------------------
-- public.message_contacts: resmî hesap muafiyeti (koşulsuz)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.message_contacts(p_search text DEFAULT NULL::text, p_female_only boolean DEFAULT false, p_exclude_existing boolean DEFAULT false, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0, p_mixed boolean DEFAULT false)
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
  ),
  bucketed as (
    -- 0 = karşı cins, 1 = cinsiyeti belirtilmemiş, 2 = aynı cinsiyet.
    -- İzleyici cinsiyeti yoksa (veya ikili değilse) herkes 0 numara: filtre yok.
    select
      c.*,
      case
        when me.viewer_gender is null then 0
        when c.candidate_gender is null then 1
        when c.candidate_gender <> me.viewer_gender then 0
        else 2
      end as gender_bucket
    from candidates c
    cross join me
  ),
  ranked as (
    select
      b.*,
      row_number() over (
        partition by b.gender_bucket
        order by b.is_online desc, b.raw_last_seen desc nulls last, b.username
      ) as bucket_row
    from bucketed b
  )
  select
    r.id,
    r.username,
    r.first_name,
    r.last_name,
    r.avatar_url,
    r.country_code,
    r.gender,
    r.identity_verified,
    r.is_online,
    r.last_seen_at,
    r.has_conversation
  from ranked r
  cross join me
  cross join term t
  where not (coalesce(p_exclude_existing, false) and r.has_conversation)
  order by
    case
      when t.q is not null then
        case
          when r.username = t.q then 0
          when r.username like t.q || '%' then 1
          when lower(coalesce(r.first_name, '')) like t.q || '%' then 2
          else 3
        end
      -- Karışık gezinme: tur anahtarı. 0 numara her turda bir, diğerleri iki
      -- numarada bir yer alır; karşı cins öne çıkar ama aynı cinsiyet ilk
      -- sayfada da görünür.
      when coalesce(p_mixed, false) then
        case r.gender_bucket
          when 0 then (r.bucket_row - 1)::numeric
          else (r.bucket_row - 1)::numeric * 2 + r.gender_bucket / 4.0
        end
      else r.gender_bucket
    end,
    r.is_online desc,
    r.raw_last_seen desc nulls last,
    r.username
  limit least(greatest(coalesce(p_limit, 20), 1), 30)
  offset greatest(coalesce(p_offset, 0), 0);
$function$;

grant execute on function public.message_contacts(p_search text, p_female_only boolean, p_exclude_existing boolean, p_limit integer, p_offset integer, p_mixed boolean) to postgres;
grant execute on function public.message_contacts(p_search text, p_female_only boolean, p_exclude_existing boolean, p_limit integer, p_offset integer, p_mixed boolean) to authenticated;
grant execute on function public.message_contacts(p_search text, p_female_only boolean, p_exclude_existing boolean, p_limit integer, p_offset integer, p_mixed boolean) to service_role;

-- ============================================================================
-- Resmî hesap allowlist'i: destek hattı
-- ============================================================================
insert into public.official_accounts (kind, user_id, display_name)
select 'support', p.id, 'Support'
from public.profiles p
where p.username = 'support'
on conflict (kind) do update
  set user_id = excluded.user_id,
      display_name = excluded.display_name;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228630000', 'official_accounts_searchable')
on conflict (version) do nothing;
