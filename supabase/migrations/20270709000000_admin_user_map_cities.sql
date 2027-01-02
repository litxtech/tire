-- Admin kullanıcı haritası: tam GPS konumu olmayan hesapları mümkünse son
-- ziyaret oturumundaki şehir bilgisine göre (`cities`) ayrı ayrı konumlandır.
-- Şehri olmayan veya tanınmayanlar eskisi gibi ülke kümesinde (`clusters`)
-- kalır. Tam konumu olan hesaplar (`precise`) her iki katmandan da çıkarılır.
--
-- 20270707000000_auto_location_capture.sql tanımını genişletir; dönüş şemasına
-- geriye dönük uyumlu yeni `cities` alanı eklenir, mevcut alanlar korunur.
begin;

create or replace function public.admin_user_map()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_countries jsonb;
  v_clusters jsonb;
  v_cities jsonb;
  v_precise jsonb;
  v_precise_ids uuid[];
  v_total bigint;
begin
  perform public.admin_require('users.view');

  -- Tam konumu olan hesaplar: otomatik yakalanan son cihaz konumu ile
  -- kullanıcının elle seçtiği konumdan daha güncel olanı.
  with picked as (
    select
      p.id as user_id,
      p.username,
      p.avatar_url,
      (
        pp.last_known_latitude is not null
        and pp.last_known_longitude is not null
        and (
          pp.latitude is null
          or pp.longitude is null
          or pp.location_updated_at is null
          or pp.last_known_location_at is null
          or pp.last_known_location_at >= pp.location_updated_at
        )
      ) as use_auto,
      pp.last_known_latitude,
      pp.last_known_longitude,
      pp.last_known_location_at,
      pp.latitude as manual_latitude,
      pp.longitude as manual_longitude,
      pp.location_label,
      pp.location_updated_at
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
  ),
  located as (
    select
      user_id,
      username,
      avatar_url,
      case when use_auto then last_known_latitude else manual_latitude end as latitude,
      case when use_auto then last_known_longitude else manual_longitude end as longitude,
      case when use_auto then null else location_label end as label,
      case
        when use_auto then coalesce(last_known_location_at, location_updated_at)
        else location_updated_at
      end as located_at
    from picked
  )
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'user_id', l.user_id,
      'username', l.username,
      'avatar_url', l.avatar_url,
      'latitude', l.latitude,
      'longitude', l.longitude,
      'label', l.label
    ) order by l.located_at desc nulls last), '[]'::jsonb),
    coalesce(array_agg(l.user_id order by l.located_at desc nulls last), '{}'::uuid[])
  into v_precise, v_precise_ids
  from located l
  where l.latitude is not null
    and l.longitude is not null;

  -- İstatistik ve ülke listesi: tüm hesapların ülke dağılımı.
  with base as (
    select
      p.id as user_id,
      p.username,
      p.avatar_url,
      p.created_at,
      coalesce(
        nullif(upper(btrim(coalesce(p.country_code, ''))), ''),
        (
          select upper(btrim(v.country))
          from public.visitor_sessions v
          where v.user_id = p.id
            and not v.is_bot
            and coalesce(v.country, '') <> ''
          order by v.last_seen_at desc nulls last
          limit 1
        )
      ) as code
    from public.profiles p
  ),
  ranked as (
    select
      b.code,
      b.user_id,
      b.username,
      b.avatar_url,
      row_number() over (
        partition by b.code
        order by
          (coalesce(b.avatar_url, '') ~ '^https?://') desc,
          b.created_at desc
      ) as rn
    from base b
    where b.code is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'code', c.code,
      'users', c.users,
      'samples', coalesce(s.samples, '[]'::jsonb)
    ) order by c.users desc), '[]'::jsonb)
  into v_countries
  from (
    select code, count(*)::int as users
    from ranked
    group by code
  ) c
  left join (
    select
      code,
      jsonb_agg(jsonb_build_object(
        'user_id', user_id,
        'username', username,
        'avatar_url', avatar_url
      ) order by rn) as samples
    from ranked
    where rn <= 3
    group by code
  ) s on s.code = c.code;

  -- Harita ülke kümeleri: tam konumu olmayan ve bilinen şehri de bulunmayan
  -- hesaplar ülke merkezinde kümelenir.
  with base as (
    select
      p.id as user_id,
      p.username,
      p.avatar_url,
      p.created_at,
      coalesce(
        nullif(upper(btrim(coalesce(p.country_code, ''))), ''),
        (
          select upper(btrim(v.country))
          from public.visitor_sessions v
          where v.user_id = p.id
            and not v.is_bot
            and coalesce(v.country, '') <> ''
          order by v.last_seen_at desc nulls last
          limit 1
        )
      ) as code,
      (
        select nullif(btrim(v.city), '')
        from public.visitor_sessions v
        where v.user_id = p.id
          and not v.is_bot
          and coalesce(v.city, '') <> ''
        order by v.last_seen_at desc nulls last
        limit 1
      ) as city
    from public.profiles p
    where not (p.id = any(v_precise_ids))
  ),
  ranked as (
    select
      b.code,
      b.user_id,
      b.username,
      b.avatar_url,
      row_number() over (
        partition by b.code
        order by
          (coalesce(b.avatar_url, '') ~ '^https?://') desc,
          b.created_at desc
      ) as rn
    from base b
    where b.code is not null
      and b.city is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'code', c.code,
      'users', c.users,
      'samples', coalesce(s.samples, '[]'::jsonb)
    ) order by c.users desc), '[]'::jsonb)
  into v_clusters
  from (
    select code, count(*)::int as users
    from ranked
    group by code
  ) c
  left join (
    select
      code,
      jsonb_agg(jsonb_build_object(
        'user_id', user_id,
        'username', username,
        'avatar_url', avatar_url
      ) order by rn) as samples
    from ranked
    where rn <= 3
    group by code
  ) s on s.code = c.code;

  -- Harita şehir kümeleri: tam konumu olmayan ve son ziyaretinde şehir bilgisi
  -- yakalanan hesaplar. İstemci şehir adını yaklaşık koordinata çevirir.
  with base as (
    select
      p.id as user_id,
      p.username,
      p.avatar_url,
      p.created_at,
      coalesce(
        nullif(upper(btrim(coalesce(p.country_code, ''))), ''),
        (
          select upper(btrim(v.country))
          from public.visitor_sessions v
          where v.user_id = p.id
            and not v.is_bot
            and coalesce(v.country, '') <> ''
          order by v.last_seen_at desc nulls last
          limit 1
        )
      ) as code,
      (
        select nullif(btrim(v.city), '')
        from public.visitor_sessions v
        where v.user_id = p.id
          and not v.is_bot
          and coalesce(v.city, '') <> ''
        order by v.last_seen_at desc nulls last
        limit 1
      ) as city
    from public.profiles p
    where not (p.id = any(v_precise_ids))
  ),
  grouped as (
    select
      b.code as country,
      b.city,
      count(*)::int as users
    from base b
    where b.code is not null
      and b.city is not null
    group by b.code, b.city
  ),
  ranked as (
    select
      b.code,
      b.city,
      b.user_id,
      b.username,
      b.avatar_url,
      row_number() over (
        partition by b.code, b.city
        order by
          (coalesce(b.avatar_url, '') ~ '^https?://') desc,
          b.created_at desc
      ) as rn
    from base b
    where b.code is not null
      and b.city is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'country', g.country,
      'city', g.city,
      'users', g.users,
      'samples', coalesce(s.samples, '[]'::jsonb)
    ) order by g.users desc, g.country, g.city), '[]'::jsonb)
  into v_cities
  from grouped g
  left join (
    select
      code,
      city,
      jsonb_agg(jsonb_build_object(
        'user_id', user_id,
        'username', username,
        'avatar_url', avatar_url
      ) order by rn) as samples
    from ranked
    where rn <= 3
    group by code, city
  ) s on s.code = g.country and s.city = g.city;

  select count(*) into v_total from public.profiles;

  return jsonb_build_object(
    'total_users', v_total,
    'countries', v_countries,
    'clusters', v_clusters,
    'cities', v_cities,
    'precise', v_precise
  );
end;
$$;

alter function public.admin_user_map() owner to postgres;
revoke all on function public.admin_user_map() from public, anon;
grant execute on function public.admin_user_map() to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270709000000', 'admin_user_map_cities')
on conflict (version) do nothing;

commit;
