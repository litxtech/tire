begin;

-- Keşfet ekonomisi ve görünürlük alanları
alter table public.profiles
  add column price_per_minute smallint not null default 20
    constraint profiles_price_range check (price_per_minute between 20 and 70),
  add column discoverable boolean not null default true;

alter table public.profiles_private
  add column show_last_seen boolean not null default true;

create index profiles_discoverable_idx on public.profiles (discoverable) where discoverable;
create index profiles_price_per_minute_idx on public.profiles (price_per_minute);
create index profiles_country_code_idx on public.profiles (country_code);
create index profiles_username_lower_pattern_idx on public.profiles (username_lower text_pattern_ops);

-- Çevrimiçi durum: istemci yalnızca touch_presence() RPC'si ile yazar
create table public.user_presence (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

create index user_presence_last_seen_idx on public.user_presence (last_seen_at desc);

alter table public.user_presence enable row level security;
revoke all on public.user_presence from anon, authenticated;

create or replace function public.touch_presence()
returns timestamptz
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

  insert into public.user_presence (user_id, last_seen_at)
  values (v_uid, now())
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at;

  return now();
end;
$$;

revoke all on function public.touch_presence() from public;
grant execute on function public.touch_presence() to authenticated;

-- Keşfet listesi: uygunluk, engel ve gizlilik kuralları sunucuda uygulanır
create or replace function public.discover_users(
  p_country_codes text[] default null,
  p_online_only boolean default false,
  p_min_price integer default 20,
  p_max_price integer default 70,
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0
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
  last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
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
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join viewer v
    where v.uid is not null
      and p.id <> v.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v.uid)
      )
      and (
        p_country_codes is null
        or cardinality(p_country_codes) = 0
        or p.country_code::text = any (p_country_codes)
      )
      and p.price_per_minute >= least(greatest(coalesce(p_min_price, 20), 20), 70)
      and p.price_per_minute <= greatest(least(coalesce(p_max_price, 70), 70), 20)
      and (
        nullif(trim(coalesce(p_search, '')), '') is null
        or starts_with(p.username_lower, lower(trim(p_search)))
      )
      and (
        not p_online_only
        or coalesce(up.last_seen_at > now() - interval '2 minutes', false)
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
    c.last_seen_at
  from candidates c
  order by
    c.is_online desc,
    c.raw_last_seen desc nulls last,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.discover_users(text[], boolean, integer, integer, text, integer, integer) from public;
grant execute on function public.discover_users(text[], boolean, integer, integer, text, integer, integer) to authenticated;

-- Tek kullanıcının çevrimiçi/son görülme bilgisi (engel ve gizlilik kontrollü)
create or replace function public.get_profile_presence(p_user_id uuid)
returns table (is_online boolean, last_seen_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
    case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.user_presence up on up.user_id = p.id
  where p.id = p_user_id
    and (select auth.uid()) is not null
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = (select auth.uid()))
    );
$$;

revoke all on function public.get_profile_presence(uuid) from public;
grant execute on function public.get_profile_presence(uuid) to authenticated;

-- Yeni kolonların kolon bazlı izinleri
grant select (price_per_minute, discoverable) on public.profiles to authenticated;
grant update (price_per_minute, discoverable) on public.profiles to authenticated;
grant select (show_last_seen) on public.profiles_private to authenticated;
grant update (show_last_seen) on public.profiles_private to authenticated;

commit;
