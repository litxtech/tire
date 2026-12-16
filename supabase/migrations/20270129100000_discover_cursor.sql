-- ---------------------------------------------------------------------------
-- Keşfet sayfalama: offset kaymasını önleyen cursor tabanlı sayfa RPC'si.
--
-- Sıralama discover_users ile aynıdır:
--   is_online desc, sort_score asc, created_at desc, id asc
-- sort_score = (snapshot_at - son görülme) * VIP görünürlük çarpanı
--
-- Sayfalar arasında sıralamanın sabit kalması için tüm sayfalar ilk istekte
-- dönen `snapshot_at` zamanını kullanır; aksi halde now() ilerledikçe
-- skorlar değişir ve sonraki sayfalar önceki satırları tekrar döndürür.
-- Mevcut discover_users fonksiyonu eski istemciler için değişmeden kalır.
-- ---------------------------------------------------------------------------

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
  p_snapshot_at timestamptz default null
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
  sort_score double precision,
  snapshot_at timestamptz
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
      public.vip_entitled(v.uid, 'vip_filters') as can_filter
    from viewer v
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
      p_cursor_id as id
    where p_cursor_online is not null
      and p_cursor_score is not null
      and p_cursor_created_at is not null
      and p_cursor_id is not null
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
      coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip,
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
    cross join viewer_flags vf
    cross join term t
    cross join settings st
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
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip,
    c.sort_score,
    c.snapshot_at
  from candidates c
  left join page_cursor cur on true
  where cur.id is null
    or (
      case when c.is_online then 0 else 1 end
        > case when cur.online then 0 else 1 end
    )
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
  order by
    c.is_online desc,
    c.sort_score asc,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

revoke all on function public.discover_users_page(
  text[], boolean, integer, integer, text, integer,
  text[], integer, integer, boolean,
  boolean, double precision, timestamptz, uuid, timestamptz
) from public, anon;
grant execute on function public.discover_users_page(
  text[], boolean, integer, integer, text, integer,
  text[], integer, integer, boolean,
  boolean, double precision, timestamptz, uuid, timestamptz
) to authenticated;
