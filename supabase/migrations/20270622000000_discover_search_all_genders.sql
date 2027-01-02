-- =============================================================================
-- 20270622000000_discover_search_all_genders.sql
--
-- Akış/Keşfet aramasında cinsiyet ayrımı kaldırılır.
--
-- Önceki davranış: `discover_users_page` ve eski `discover_users` RPC'leri
-- karşı cinsiyet kuralını arama terimi girildiğinde de uyguluyordu; bu nedenle
-- kadın bir kullanıcı erkek, erkek bir kullanıcı kadın hesabını adıyla arasa
-- bile sonuç dönmüyordu.
--
-- Yeni davranış: yalnızca açık arama varken (`p_search` dolu) cinsiyet
-- koşulu atlanır; kadın ve erkek tüm eşleşen hesaplar listelenir. Askıya
-- alınmış (profiles_private.status <> 'active'), silinmiş (profil/kayıt yok),
-- yaş doğrulaması başarısız/kısıtlı ve engellenmiş (blocks) hesaplar yine
-- hariç tutulur. Arama yokken Keşfet'in karşı cinsiyet görünürlüğü aynen kalır.
--
-- Gövdeler canlı veritabanındaki tanımlardan alınmıştır (sürüm sürüklenmesi yok).
-- =============================================================================

begin;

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
  cross join term t
  where (
      vf.viewer_gender is null
      -- Ajans kimliği bir kişi olmadığı için cinsiyet eşleşmesine tabi değil.
      or c.candidate_role = 'agency'
      -- 20270611000000: cinsiyet havuzu eşleşmeyen aday (cinsiyetini seçmemiş,
      -- "diğer", "belirtmek istemiyorum", biseksüel, eşcinsel) filtre dışıdır.
      -- Böylece bu hesaplar keşiften tamamen kaybolmak yerine herkese görünür.
      or c.candidate_gender is null
      or c.candidate_gender <> vf.viewer_gender
      -- 20270622000000: Açık aramada cinsiyet ayrımı uygulanmaz. Kadın veya
      -- erkek fark etmeksizin eşleşen tüm aktif hesaplar listelenir; askıya
      -- alınmış/silmiş hesaplar ve engel (block) ilişkisi yine dışarıdadır.
      or t.q is not null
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
  cross join term t
  where (
      vf.viewer_gender is null
      -- Ajans kimliği bir kişi olmadığı için cinsiyet eşleşmesine tabi değil.
      or c.candidate_role = 'agency'
      -- 20270611000000: cinsiyet havuzu eşleşmeyen aday (cinsiyetini seçmemiş,
      -- "diğer", "belirtmek istemiyorum", biseksüel, eşcinsel) filtre dışıdır.
      -- Böylece bu hesaplar keşiften tamamen kaybolmak yerine herkese görünür.
      or c.candidate_gender is null
      or c.candidate_gender <> vf.viewer_gender
      -- 20270622000000: Açık aramada cinsiyet ayrımı uygulanmaz. Kadın veya
      -- erkek fark etmeksizin eşleşen tüm aktif hesaplar listelenir; askıya
      -- alınmış/silmiş hesaplar ve engel (block) ilişkisi yine dışarıdadır.
      or t.q is not null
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

alter function public.discover_users_page(text[], boolean, integer, integer, text, integer, text[], integer, integer, boolean, boolean, double precision, timestamp with time zone, uuid, timestamp with time zone, boolean, integer) owner to postgres;
alter function public.discover_users(text[], boolean, integer, integer, text, integer, integer, text[], integer, integer, boolean) owner to postgres;

revoke all on function public.discover_users_page(text[], boolean, integer, integer, text, integer, text[], integer, integer, boolean, boolean, double precision, timestamp with time zone, uuid, timestamp with time zone, boolean, integer) from public, anon;
revoke all on function public.discover_users(text[], boolean, integer, integer, text, integer, integer, text[], integer, integer, boolean) from public, anon;
grant execute on function public.discover_users_page(text[], boolean, integer, integer, text, integer, text[], integer, integer, boolean, boolean, double precision, timestamp with time zone, uuid, timestamp with time zone, boolean, integer) to authenticated, service_role;
grant execute on function public.discover_users(text[], boolean, integer, integer, text, integer, integer, text[], integer, integer, boolean) to authenticated, service_role;

select pg_notify('pgrst', 'reload schema');

commit;
