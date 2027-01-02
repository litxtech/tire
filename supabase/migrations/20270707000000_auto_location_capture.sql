-- Admin kullanıcı haritası için otomatik cihaz konumu yakalama.
-- Uygulama açılışında/ön plana dönüşte istemci, izin verilmişse cihazın tam
-- koordinatını `record_my_location` ile yazar. Kullanıcının kendi seçtiği
-- konum (latitude/longitude/location_label/share_location) ve yakındaki
-- kullanıcılar paylaşımı DEĞİŞTİRİLMEZ; ayrı "son bilinen konum" alanları
-- tutulur. Admin haritası, iki kaynaktan daha güncel olanı gösterir.
--
-- Harita verisi iki katman döndürür:
--   - `precise`: tam konumu olan her hesap (tek tek kendi pininde gösterilir)
--   - `clusters`: tam konumu HENÜZ olmayan hesapların ülke kümeleri
-- `countries` ise istatistik/liste için tüm hesapların ülke dağılımıdır.
begin;

alter table public.profiles_private
  add column if not exists last_known_latitude double precision,
  add column if not exists last_known_longitude double precision,
  add column if not exists last_known_location_at timestamptz;

alter table public.profiles_private
  drop constraint if exists profiles_private_last_known_coordinates_pair,
  drop constraint if exists profiles_private_last_known_latitude_range,
  drop constraint if exists profiles_private_last_known_longitude_range;

alter table public.profiles_private
  add constraint profiles_private_last_known_coordinates_pair
    check ((last_known_latitude is null) = (last_known_longitude is null)),
  add constraint profiles_private_last_known_latitude_range
    check (last_known_latitude is null or last_known_latitude between -90 and 90),
  add constraint profiles_private_last_known_longitude_range
    check (last_known_longitude is null or last_known_longitude between -180 and 180);

create or replace function public.record_my_location(
  p_latitude double precision,
  p_longitude double precision
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_latitude is null or p_longitude is null
     or p_latitude < -90 or p_latitude > 90
     or p_longitude < -180 or p_longitude > 180 then
    raise exception 'invalid_location' using errcode = '22023';
  end if;

  update public.profiles_private
  set last_known_latitude = p_latitude,
      last_known_longitude = p_longitude,
      last_known_location_at = now()
  where user_id = v_uid;

  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'ok', true,
    'latitude', p_latitude,
    'longitude', p_longitude
  );
end;
$$;

alter function public.record_my_location(double precision, double precision) owner to postgres;
revoke all on function public.record_my_location(double precision, double precision) from public, anon;
grant execute on function public.record_my_location(double precision, double precision) to authenticated;

-- 20270706000000_admin_user_map_avatars.sql tanımını korur; `precise` kaynağına
-- otomatik cihaz konumunu ekler ve tam konumu olan hesapları ülke kümelerinden
-- çıkarır. Böylece her kullanıcı kendi pininde görünür, ülke balonunda yalnızca
-- konumu henüz yakalanmamış hesaplar kalır.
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

  -- Harita ülke kümeleri: yalnızca tam konumu henüz olmayan hesaplar.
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

  select count(*) into v_total from public.profiles;

  return jsonb_build_object(
    'total_users', v_total,
    'countries', v_countries,
    'clusters', v_clusters,
    'precise', v_precise
  );
end;
$$;

alter function public.admin_user_map() owner to postgres;
revoke all on function public.admin_user_map() from public, anon;
grant execute on function public.admin_user_map() to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270707000000', 'auto_location_capture')
on conflict (version) do nothing;

commit;
