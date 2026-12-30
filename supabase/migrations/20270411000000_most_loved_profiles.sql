-- 20270411000000_most_loved_profiles.sql
-- "En Sevilenler" rayı: Kişiler sayfasının üstündeki yatay profil rayı.
--
-- Bu göç rayın kimleri hangi sırayla göstereceğini yönetici ayarına bağlar:
--   1) platform_settings.most_loved_mode   : sıralama kaynağı
--        - most_searched  : en çok arananlar (profile_search_stats.search_count)
--        - top_earners    : en çok coin kazananlar (earnings_ledger net kazancı)
--        - most_minutes   : en çok dakika konuşanlar (calls.billed_seconds / 60)
--   2) platform_settings.most_loved_gender : görünecek profillerin cinsiyeti
--        - all / female / male  (trans kadın/erkek kimlik cinsiyetiyle sayılır)
--        Varsayılan: female (kadın profilleri).
--   3) Görünürlük: feature_controls.discover.most_searched anahtarı. Kapalıysa
--      istemci rayı hiç çizmez.
--
-- Sıralama: önce fotoğraflı (avatar_url dolu) profiller, ardından fotoğrafsız
-- profiller gelir. Her grup içinde seçilen ölçüte göre azalan sıralanır;
-- kaydı olmayan uygun profiller (önce izleyicinin kendisi, sonra çevrimiçi ve
-- yeni profiller) metric_value = 0 ile grubun sonuna eklenir. Bu dolgu
-- satırlarında istemci sıra/sayaç rozetini çizmez.
--
-- Eski "En Çok Arananlar" davranışından farklar:
--   * Kullanıcı kendi profilini de listede görür (p.id <> v.uid kalkar).
--   * Fotoğraf şartı yoktur; resimsiz profiller fotoğraflıların ardından girer.
--   * Varsayılan ayar "kadın profilleri + en çok aranan"; admin cinsiyeti
--     değiştirdiğinde filtre buna göre uygulanır.
--
-- Eski get_most_searched_profiles imzası geriye uyumluluk için korunur ve yeni
-- get_most_loved_profiles sonucundan beslenir. İstemci yeni RPC'yi çağırır.
--
-- Yönetici RPC'leri:
--   * admin_get_most_loved_settings() : settings.view
--   * admin_set_most_loved_settings(p_mode, p_gender, p_enabled, p_reason) :
--       settings.manage, gerekçe >= 3 karakter, denetim kaydı
--       'most_loved_settings_updated'.

begin;

-- -----------------------------------------------------------------------------
-- 1) Yönetici ayarları
-- -----------------------------------------------------------------------------
alter table public.platform_settings
  add column if not exists most_loved_mode text not null default 'most_searched',
  add column if not exists most_loved_gender text not null default 'female';

alter table public.platform_settings
  alter column most_loved_gender set default 'female';

alter table public.platform_settings
  drop constraint if exists platform_settings_most_loved_mode_check;
alter table public.platform_settings
  add constraint platform_settings_most_loved_mode_check
  check (most_loved_mode in ('most_searched', 'top_earners', 'most_minutes'));

alter table public.platform_settings
  drop constraint if exists platform_settings_most_loved_gender_check;
alter table public.platform_settings
  add constraint platform_settings_most_loved_gender_check
  check (most_loved_gender in ('all', 'female', 'male'));

create or replace function public.admin_get_most_loved_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
  v_gender text;
  v_updated_at timestamptz;
  v_enabled boolean;
begin
  perform public.admin_require('settings.view');

  select ps.most_loved_mode, ps.most_loved_gender, ps.updated_at
  into v_mode, v_gender, v_updated_at
  from public.platform_settings ps
  where ps.id = 1;

  select fc.enabled
  into v_enabled
  from public.feature_controls fc
  where fc.feature_key = 'discover.most_searched';

  return jsonb_build_object(
    'mode', coalesce(v_mode, 'most_searched'),
    'gender', coalesce(v_gender, 'female'),
    'enabled', coalesce(v_enabled, true),
    'updated_at', v_updated_at
  );
end;
$$;

revoke all on function public.admin_get_most_loved_settings() from public, anon;
grant execute on function public.admin_get_most_loved_settings() to authenticated;

create or replace function public.admin_set_most_loved_settings(
  p_mode text,
  p_gender text,
  p_enabled boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text := lower(btrim(coalesce(p_mode, '')));
  v_gender text := lower(btrim(coalesce(p_gender, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before_mode text;
  v_before_gender text;
  v_before_enabled boolean;
  v_updated_at timestamptz;
begin
  perform public.admin_require('settings.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if v_mode not in ('most_searched', 'top_earners', 'most_minutes') then
    raise exception 'invalid_most_loved_mode' using errcode = '22023';
  end if;

  if v_gender not in ('all', 'female', 'male') then
    raise exception 'invalid_most_loved_gender' using errcode = '22023';
  end if;

  if p_enabled is null then
    raise exception 'invalid_feature_state' using errcode = '22023';
  end if;

  select ps.most_loved_mode, ps.most_loved_gender
  into v_before_mode, v_before_gender
  from public.platform_settings ps
  where ps.id = 1
  for update;

  select fc.enabled
  into v_before_enabled
  from public.feature_controls fc
  where fc.feature_key = 'discover.most_searched'
  for update;

  update public.platform_settings
  set most_loved_mode = v_mode,
      most_loved_gender = v_gender
  where id = 1
  returning updated_at into v_updated_at;

  insert into public.feature_controls (feature_key, enabled, updated_by, updated_at)
  values ('discover.most_searched', p_enabled, (select auth.uid()), now())
  on conflict (feature_key) do update
    set enabled = excluded.enabled,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at;

  perform public.admin_log(
    'most_loved_settings_updated',
    'platform_settings',
    '1',
    jsonb_build_object(
      'mode', coalesce(v_before_mode, 'most_searched'),
      'gender', coalesce(v_before_gender, 'female'),
      'enabled', coalesce(v_before_enabled, true)
    ),
    jsonb_build_object(
      'mode', v_mode,
      'gender', v_gender,
      'enabled', p_enabled
    ),
    v_reason
  );

  return jsonb_build_object(
    'mode', v_mode,
    'gender', v_gender,
    'enabled', p_enabled,
    'updated_at', v_updated_at
  );
end;
$$;

revoke all on function public.admin_set_most_loved_settings(text, text, boolean, text) from public, anon;
grant execute on function public.admin_set_most_loved_settings(text, text, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 2) Sıralama RPC'si: mod ayarına göre tek sorgu çalışır
-- -----------------------------------------------------------------------------
create or replace function public.get_most_loved_profiles(p_limit integer default 12)
returns table(
  id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  is_online boolean,
  price_per_minute smallint,
  metric_kind text,
  metric_value bigint,
  search_count integer,
  last_searched_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_lim integer := least(greatest(coalesce(p_limit, 12), 1), 24);
  v_mode text;
  v_gender text;
begin
  if v_uid is null then
    return;
  end if;

  select coalesce(ps.most_loved_mode, 'most_searched'),
         coalesce(ps.most_loved_gender, 'female')
    into v_mode, v_gender
    from public.platform_settings ps
   where ps.id = 1;

  v_mode := case v_mode
    when 'top_earners' then 'top_earners'
    when 'most_minutes' then 'most_minutes'
    else 'most_searched'
  end;
  v_gender := case v_gender
    when 'female' then 'female'
    when 'male' then 'male'
    when 'all' then 'all'
    else 'female'
  end;

  -- En çok coin kazananlar ---------------------------------------------------
  if v_mode = 'top_earners' then
    return query
    with eligible as (
      select
        p.id,
        p.username,
        p.first_name,
        p.last_name,
        p.avatar_url,
        p.price_per_minute,
        (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
        coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
        coalesce(s.search_count, 0) as search_count,
        s.last_searched_at,
        p.created_at,
        (p.id = v_uid) as is_self
      from public.profiles p
      join public.profiles_private pp on pp.user_id = p.id
      left join public.user_presence up on up.user_id = p.id
      left join public.age_verifications av on av.user_id = p.id
      left join public.profile_search_stats s on s.profile_id = p.id
      where pp.status = 'active'
        and p.discoverable
        and pp.birth_date <= (current_date - interval '18 years')::date
        -- Yönetici hesapları Keşfet listesindeki gibi burada da gizli kalır.
        and pp.role::text not in ('admin', 'superadmin')
        and not exists (
          select 1 from public.admin_members am where am.user_id = p.id
        )
        and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
        -- İki yönlü engel: engelleyen veya engellenen tarafta görünmez.
        and not exists (
          select 1
          from public.blocks b
          where (b.blocker_id = v_uid and b.blocked_id = p.id)
             or (b.blocker_id = p.id and b.blocked_id = v_uid)
        )
        and (
          v_gender = 'all'
          or coalesce(
            case
              when p.identity_gender in ('female', 'male') then p.identity_gender
              else public.discovery_gender(p.gender)
            end,
            ''
          ) = v_gender
        )
    ),
    coins as (
      select
        el.user_id,
        coalesce(sum(greatest(el.net_coins, 0)), 0)::bigint as metric,
        max(el.created_at) as metric_at
      from public.earnings_ledger el
      where el.entry_type <> 'reversal'
        and el.net_coins > 0
        and el.user_id in (select e.id from eligible e)
      group by el.user_id
    ),
    scored as (
      select
        e.id,
        e.username,
        e.first_name,
        e.last_name,
        e.avatar_url,
        e.price_per_minute,
        e.has_avatar,
        e.is_online,
        e.search_count,
        e.last_searched_at,
        e.created_at,
        e.is_self,
        coalesce(c.metric, 0::bigint) as metric,
        c.metric_at
      from eligible e
      left join coins c on c.user_id = e.id
    ),
    picked as (
      select sc.*
      from scored sc
      order by sc.has_avatar desc,
               sc.metric desc,
               sc.metric_at desc nulls last,
               sc.is_self desc,
               sc.is_online desc,
               sc.created_at desc,
               sc.id
      limit v_lim
    )
    select
      pk.id,
      pk.username,
      pk.first_name,
      pk.last_name,
      pk.avatar_url,
      pk.is_online,
      pk.price_per_minute,
      'coins'::text as metric_kind,
      pk.metric as metric_value,
      pk.search_count,
      pk.last_searched_at
    from picked pk
    order by pk.has_avatar desc, pk.metric desc, pk.metric_at desc nulls last,
             pk.is_self desc, pk.is_online desc, pk.created_at desc, pk.id;

  -- En çok dakika konuşanlar -------------------------------------------------
  elsif v_mode = 'most_minutes' then
    return query
    with eligible as (
      select
        p.id,
        p.username,
        p.first_name,
        p.last_name,
        p.avatar_url,
        p.price_per_minute,
        (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
        coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
        coalesce(s.search_count, 0) as search_count,
        s.last_searched_at,
        p.created_at,
        (p.id = v_uid) as is_self
      from public.profiles p
      join public.profiles_private pp on pp.user_id = p.id
      left join public.user_presence up on up.user_id = p.id
      left join public.age_verifications av on av.user_id = p.id
      left join public.profile_search_stats s on s.profile_id = p.id
      where pp.status = 'active'
        and p.discoverable
        and pp.birth_date <= (current_date - interval '18 years')::date
        and pp.role::text not in ('admin', 'superadmin')
        and not exists (
          select 1 from public.admin_members am where am.user_id = p.id
        )
        and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
        and not exists (
          select 1
          from public.blocks b
          where (b.blocker_id = v_uid and b.blocked_id = p.id)
             or (b.blocker_id = p.id and b.blocked_id = v_uid)
        )
        and (
          v_gender = 'all'
          or coalesce(
            case
              when p.identity_gender in ('female', 'male') then p.identity_gender
              else public.discovery_gender(p.gender)
            end,
            ''
          ) = v_gender
        )
    ),
    minutes as (
      select
        c.callee_id as user_id,
        (coalesce(sum(greatest(c.billed_seconds, 0)), 0) / 60)::bigint as metric,
        max(coalesce(c.ended_at, c.created_at)) as metric_at
      from public.calls c
      where c.billed_seconds > 0
        and c.callee_id in (select e.id from eligible e)
      group by c.callee_id
    ),
    scored as (
      select
        e.id,
        e.username,
        e.first_name,
        e.last_name,
        e.avatar_url,
        e.price_per_minute,
        e.has_avatar,
        e.is_online,
        e.search_count,
        e.last_searched_at,
        e.created_at,
        e.is_self,
        coalesce(m.metric, 0::bigint) as metric,
        m.metric_at
      from eligible e
      left join minutes m on m.user_id = e.id
    ),
    picked as (
      select sc.*
      from scored sc
      order by sc.has_avatar desc,
               sc.metric desc,
               sc.metric_at desc nulls last,
               sc.is_self desc,
               sc.is_online desc,
               sc.created_at desc,
               sc.id
      limit v_lim
    )
    select
      pk.id,
      pk.username,
      pk.first_name,
      pk.last_name,
      pk.avatar_url,
      pk.is_online,
      pk.price_per_minute,
      'minutes'::text as metric_kind,
      pk.metric as metric_value,
      pk.search_count,
      pk.last_searched_at
    from picked pk
    order by pk.has_avatar desc, pk.metric desc, pk.metric_at desc nulls last,
             pk.is_self desc, pk.is_online desc, pk.created_at desc, pk.id;

  -- En çok arananlar (varsayılan) --------------------------------------------
  else
    return query
    with eligible as (
      select
        p.id,
        p.username,
        p.first_name,
        p.last_name,
        p.avatar_url,
        p.price_per_minute,
        (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
        coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
        coalesce(s.search_count, 0) as search_count,
        s.last_searched_at,
        p.created_at,
        (p.id = v_uid) as is_self
      from public.profiles p
      join public.profiles_private pp on pp.user_id = p.id
      left join public.user_presence up on up.user_id = p.id
      left join public.age_verifications av on av.user_id = p.id
      left join public.profile_search_stats s on s.profile_id = p.id
      where pp.status = 'active'
        and p.discoverable
        and pp.birth_date <= (current_date - interval '18 years')::date
        and pp.role::text not in ('admin', 'superadmin')
        and not exists (
          select 1 from public.admin_members am where am.user_id = p.id
        )
        and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
        and not exists (
          select 1
          from public.blocks b
          where (b.blocker_id = v_uid and b.blocked_id = p.id)
             or (b.blocker_id = p.id and b.blocked_id = v_uid)
        )
        and (
          v_gender = 'all'
          or coalesce(
            case
              when p.identity_gender in ('female', 'male') then p.identity_gender
              else public.discovery_gender(p.gender)
            end,
            ''
          ) = v_gender
        )
    ),
    scored as (
      select
        e.id,
        e.username,
        e.first_name,
        e.last_name,
        e.avatar_url,
        e.price_per_minute,
        e.has_avatar,
        e.is_online,
        e.search_count,
        e.last_searched_at,
        e.created_at,
        e.is_self,
        greatest(e.search_count, 0)::bigint as metric,
        case when e.search_count > 0 then e.last_searched_at else null end as metric_at
      from eligible e
    ),
    picked as (
      select sc.*
      from scored sc
      order by sc.has_avatar desc,
               sc.metric desc,
               sc.metric_at desc nulls last,
               sc.is_self desc,
               sc.is_online desc,
               sc.created_at desc,
               sc.id
      limit v_lim
    )
    select
      pk.id,
      pk.username,
      pk.first_name,
      pk.last_name,
      pk.avatar_url,
      pk.is_online,
      pk.price_per_minute,
      'searches'::text as metric_kind,
      pk.metric as metric_value,
      pk.search_count,
      pk.last_searched_at
    from picked pk
    order by pk.has_avatar desc, pk.metric desc, pk.metric_at desc nulls last,
             pk.is_self desc, pk.is_online desc, pk.created_at desc, pk.id;
  end if;
end;
$$;

revoke all on function public.get_most_loved_profiles(integer) from public, anon;
grant execute on function public.get_most_loved_profiles(integer) to authenticated;

comment on function public.get_most_loved_profiles(integer) is
  '"En Sevilenler" rayı: yönetici ayarına göre (aranma, coin kazancı veya dakika) sıralanmış; cinsiyet filtresi uygulanabilen, kullanıcının kendisini de kapsayan profiller.';

-- -----------------------------------------------------------------------------
-- 3) Eski imza: geriye uyumluluk için yeni sonuçtan beslenir
-- -----------------------------------------------------------------------------
create or replace function public.get_most_searched_profiles(p_limit integer default 12)
returns table(
  id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  is_online boolean,
  price_per_minute smallint,
  search_count integer,
  last_searched_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    r.id,
    r.username,
    r.first_name,
    r.last_name,
    r.avatar_url,
    r.is_online,
    r.price_per_minute,
    r.search_count,
    r.last_searched_at
  from public.get_most_loved_profiles(p_limit) r;
$$;

revoke all on function public.get_most_searched_profiles(integer) from public, anon;
grant execute on function public.get_most_searched_profiles(integer) to authenticated;

commit;
