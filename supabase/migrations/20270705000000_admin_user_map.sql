-- Admin kullanıcı haritası: ülkeler bazında kümelenmiş kullanıcı sayısı +
-- 3 örnek karakter, ayrıca tam koordinatı olan (paylaşılan) kullanıcılar.
-- Salt okunur; admin_require('users.view') ile kilitli (komuta merkeziyle
-- aynı yetki — ülke ekranı ve kişi dosyası da bu yetkiyle açılıyor).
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
  v_precise jsonb;
  v_total bigint;
begin
  perform public.admin_require('users.view');

  -- Kullanıcı başına tek ülke: kendini bildirdiği profil ülkesi; yoksa son
  -- bot olmayan ziyaret oturumunun IP ülkesi.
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
      row_number() over (partition by b.code order by b.created_at desc) as rn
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

  -- Tam konumu olan hesaplar (konum paylaşımı/yer seçimi yapanlar).
  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', p.id,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'latitude', pp.latitude,
      'longitude', pp.longitude,
      'label', pp.location_label
    ) order by pp.location_updated_at desc nulls last), '[]'::jsonb)
  into v_precise
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where pp.latitude is not null
    and pp.longitude is not null;

  select count(*) into v_total from public.profiles;

  return jsonb_build_object(
    'total_users', v_total,
    'countries', v_countries,
    'precise', v_precise
  );
end;
$$;

alter function public.admin_user_map() owner to postgres;
revoke all on function public.admin_user_map() from public, anon;
grant execute on function public.admin_user_map() to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270705000000', 'admin_user_map')
on conflict (version) do nothing;

commit;
