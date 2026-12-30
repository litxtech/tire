-- ---------------------------------------------------------------------------
-- SIGO Keşfet — "Yeni" yüzeyi: son kayıt olan üyeler ve bugünün sayacı
--
-- 1) profiles_private.show_in_new_members (varsayılan: açık): kullanıcı
--    isterse "Yeni" listesinden kendini gizler; satır sütun olarak güncellenir
--    (show_last_seen / allow_live_pk ile aynı desen).
-- 2) list_new_members(p_limit, p_day_start): "Yeni" sayfasının tek veri
--    kaynağı. Son kayıt olan kişi hesaplarını (kadın/erkek etiketiyle),
--    seviyelerini ve bugünün üye sayılarını döner.
--    - Hesabını silen kullanıcıların profiles_private satırı olmadığından
--      (ve discoverable=false olduğundan) listeden kendiliğinden düşer.
--    - Ajans, yönetici, resmî hesap, engel, 18 altı, pasif/askıda ve
--      doğrulaması başarısız hesaplar dışarıdadır.
--    - "Bugün" penceresi 35 saatlik döngüye göre sıfırlanır: istemci döngü
--      başlangıcını gönderir, sunucu değeri son 48 saatle sınırlar.
-- 3) Kullanıcı kendisi listede çizilmez; kendi görünürlük tercihi
--    `self_visible`, bugünkü (35 saatlik döngüdeki) kayıt olup olmadığı
--    `self_new_today` alanlarında döner. "Listede görün" anahtarı istemcide
--    yalnızca self_new_today=true iken çizilir.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1) "Yeni" listesinde görünürlük tercihi
-- ---------------------------------------------------------------------------

alter table public.profiles_private
  add column if not exists show_in_new_members boolean not null default true;

grant select (show_in_new_members) on public.profiles_private to authenticated;
grant update (show_in_new_members) on public.profiles_private to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Yeni üyeler listesi + bugünkü sayılar
-- ---------------------------------------------------------------------------

create or replace function public.list_new_members(
  p_limit integer default 60,
  p_day_start timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer;
  v_day_start timestamptz;
  v_today integer := 0;
  v_today_female integer := 0;
  v_today_male integer := 0;
  v_total integer := 0;
  v_items jsonb := '[]'::jsonb;
  v_self_visible boolean := true;
  v_self_new boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_limit := greatest(1, least(coalesce(p_limit, 60), 100));

  -- "Bugün" penceresi 35 saatte bir sıfırlanır. Varsayılan döngü başlangıcı
  -- epoch'a sabit 35 saatlik dilimdir; istemci aynı dilimin başlangıcını
  -- gönderir, sunucu değeri makul aralığa sıkıştırır.
  v_day_start := to_timestamp(floor(extract(epoch from now()) / 126000) * 126000);
  if p_day_start is not null then
    v_day_start := least(greatest(p_day_start, now() - interval '48 hours'), now());
  end if;

  with eligible as materialized (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code::text as country_code,
      public.discovery_gender(p.gender) as gender,
      p.price_per_minute,
      p.created_at,
      coalesce(p.identity_verified, false) as verified,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      lvl.code as level_code,
      lvl.name as level_name,
      lvl.min_total_coins as level_min_coins,
      lvl.sort_order as level_sort_order
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join lateral (
      select al.code, al.name, al.min_total_coins, al.sort_order
      from public.avatar_levels al
      where al.is_active
        and al.min_total_coins <= public.user_total_purchased_coins(p.id)
      order by al.min_total_coins desc
      limit 1
    ) lvl on true
    where pp.status = 'active'
      and pp.show_in_new_members
      and p.discoverable
      and pp.birth_date <= (current_date - interval '18 years')::date
      and pp.role::text not in ('admin', 'superadmin', 'agency')
      and not exists (select 1 from public.admin_members am where am.user_id = p.id)
      and not exists (select 1 from public.agencies a where a.agency_user_id = p.id)
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v_uid)
      )
  ),
  counts as (
    select
      count(*) filter (where e.created_at >= v_day_start)::integer as today_count,
      count(*) filter (
        where e.created_at >= v_day_start and e.gender = 'female'
      )::integer as today_female,
      count(*) filter (
        where e.created_at >= v_day_start and e.gender = 'male'
      )::integer as today_male,
      count(*)::integer as total_count
    from eligible e
  ),
  listed as (
    select * from eligible e
    where e.id <> v_uid
    order by e.created_at desc, e.id
    limit v_limit
  )
  select
    c.today_count,
    c.today_female,
    c.today_male,
    c.total_count,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'user_id', l.id,
            'username', l.username,
            'first_name', l.first_name,
            'last_name', l.last_name,
            'avatar_url', l.avatar_url,
            'country_code', l.country_code,
            'gender', l.gender,
            'price_per_minute', l.price_per_minute,
            'created_at', l.created_at,
            'is_online', l.is_online,
            'verified', l.verified,
            'level', case
              when l.level_code is null then null
              else jsonb_build_object(
                'code', l.level_code,
                'name', l.level_name,
                'min_total_coins', l.level_min_coins,
                'sort_order', l.level_sort_order
              )
            end
          )
          order by l.created_at desc, l.id
        )
        from listed l
      ),
      '[]'::jsonb
    )
  into v_today, v_today_female, v_today_male, v_total, v_items
  from counts c;

  select coalesce(
    (
      select pp.show_in_new_members
      from public.profiles_private pp
      where pp.user_id = v_uid
    ),
    true
  )
  into v_self_visible;

  select coalesce(
    (select p.created_at >= v_day_start from public.profiles p where p.id = v_uid),
    false
  )
  into v_self_new;

  return jsonb_build_object(
    'v', 1,
    'today_count', coalesce(v_today, 0),
    'today_female', coalesce(v_today_female, 0),
    'today_male', coalesce(v_today_male, 0),
    'total_count', coalesce(v_total, 0),
    'self_visible', v_self_visible,
    'self_new_today', coalesce(v_self_new, false),
    'items', coalesce(v_items, '[]'::jsonb),
    'server_time', now()
  );
end;
$$;

revoke all on function public.list_new_members(integer, timestamptz) from public, anon;
grant execute on function public.list_new_members(integer, timestamptz) to authenticated;

select pg_notify('pgrst', 'reload schema');

commit;
