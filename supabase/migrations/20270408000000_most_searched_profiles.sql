-- 20270408000000_most_searched_profiles.sql
-- "En Çok Arananlar" rayı: Kişiler sayfasında topluluk tarafından en çok
-- aranan profilleri sıralayan yatay küçük pencere rayı.
--
-- Sunucuda arama günlüğü yoktu: arama yalnızca discover_users_page /
-- search_suggestions sorgularıyla anlık yapılıyor, kimin kaç kez arandığı
-- tutulmuyordu.
-- Bu göç üç parçayı ekler:
--   1) profile_search_stats: profil başına toplam arama sayısı (sıralama kaynağı).
--   2) profile_search_daily: aynı arayan aynı profili günde bir kez sayar
--      (tekrarlı dokunuş veya yenileme sayacı şişirmez).
--   3) record_profile_search + get_most_searched_profiles RPC'leri.
--
-- Tablolar RLS açık ve hiçbir politikası yok; istemci doğrudan okuyamaz veya
-- yazamaz, yalnız güvenlik tanımlayıcı (security definer) RPC'ler erişir.
-- Sıralama RPC'si yalnızca herkese açık profilleri (aktif, 18+, discoverable,
-- yönetici olmayan, engel ilişkisi bulunmayan) döndürür.

begin;

-- ---------------------------------------------------------------------------
-- 1) Arama sayaçları
-- ---------------------------------------------------------------------------

create table if not exists public.profile_search_stats (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  search_count integer not null default 0,
  last_searched_at timestamptz not null default now()
);

create index if not exists profile_search_stats_rank_idx
  on public.profile_search_stats (search_count desc, last_searched_at desc);

alter table public.profile_search_stats enable row level security;

revoke all on table public.profile_search_stats from public, anon, authenticated;

comment on table public.profile_search_stats is
  'Profil başına tekil arama sayısı; "En Çok Arananlar" rayının sıralama kaynağıdır. Yalnız RPC''ler erişir.';

create table if not exists public.profile_search_daily (
  searcher_id uuid not null references public.profiles(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  day date not null default ((now() at time zone 'utc')::date),
  created_at timestamptz not null default now(),
  primary key (searcher_id, profile_id, day)
);

alter table public.profile_search_daily enable row level security;

revoke all on table public.profile_search_daily from public, anon, authenticated;

comment on table public.profile_search_daily is
  'Bir arayanın bir profili aradığı günler; aynı gün içinde tekrarı sayılmaz (günlük tekilleştirme).';

-- ---------------------------------------------------------------------------
-- 2) Arama kaydı: istemci yalnız kendi aramasını kaydedebilir
-- ---------------------------------------------------------------------------

create or replace function public.record_profile_search(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'utc')::date;
  v_inserted integer := 0;
begin
  if v_uid is null or p_profile_id is null or p_profile_id = v_uid then
    return;
  end if;
  if not exists (select 1 from public.profiles where id = p_profile_id) then
    return;
  end if;

  insert into public.profile_search_daily (searcher_id, profile_id, day)
  values (v_uid, p_profile_id, v_day)
  on conflict (searcher_id, profile_id, day) do nothing;
  get diagnostics v_inserted = row_count;

  -- Gün içinde aynı profilin tekrar aranması sayacı artırmaz.
  if v_inserted = 0 then
    return;
  end if;

  insert into public.profile_search_stats as s (profile_id, search_count, last_searched_at)
  values (p_profile_id, 1, now())
  on conflict (profile_id) do update
    set search_count = s.search_count + 1,
        last_searched_at = now();
end;
$$;

revoke all on function public.record_profile_search(uuid) from public, anon;
grant execute on function public.record_profile_search(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Sıralama: en çok aranan önce, yalnız herkese açık profiller
-- ---------------------------------------------------------------------------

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
  with viewer as (
    select (select auth.uid()) as uid
  )
  select
    p.id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
    p.price_per_minute,
    s.search_count,
    s.last_searched_at
  from public.profile_search_stats s
  join public.profiles p on p.id = s.profile_id
  join public.profiles_private pp on pp.user_id = p.id
  left join public.user_presence up on up.user_id = p.id
  left join public.age_verifications av on av.user_id = p.id
  cross join viewer v
  where v.uid is not null
    and s.search_count > 0
    and p.id <> v.uid
    and pp.status = 'active'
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
      where (b.blocker_id = v.uid and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = v.uid)
    )
  order by s.search_count desc, s.last_searched_at desc, p.id
  limit least(greatest(coalesce(p_limit, 12), 1), 24);
$$;

revoke all on function public.get_most_searched_profiles(integer) from public, anon;
grant execute on function public.get_most_searched_profiles(integer) to authenticated;

commit;
