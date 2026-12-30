-- =============================================================================
-- 20270405000000_agency_showcase_ranking.sql
--
-- Talep: Ajanslar vitrini geliştiriliyor —
--   * En çok dakika üreten / en çok coin kazandıran ajans sıralaması olsun,
--     sıfırlama olmasın (tüm zamanlar birikir),
--   * En çok şartı yerine getiren ajans 1. sırada, diğerleri ardından gelsin,
--   * Ajansa dokununca profili açılsın; sahibi, üyeleri ve tüm istatistikleri
--     görünsün, başvuru yapılabilsin.
--
-- NE EKSİKTİ
--   * agency_leaderboard yalnızca ağ büyüklüğüne (aktif yaratıcı / ekip) göre
--     sıralıyordu; dakika ve coin üretimi hiç yoktu.
--   * Canlıdaki agency_public_profile, 20270230960000 (agency_owner_profile_tag)
--     sürümünden eskiydi: owner_user_id / is_owner_profile yok, ekip (staff)
--     listesi yok, tüm zamanlar istatistikleri yok.
--   * Ajansın "kişileri" yalnızca aktif yaratıcı sözleşmeleri sayılıyordu;
--     canlıda aktif yaratıcı kaydı olmadığı için tüm ajanslar 0 dakika / 0 coin
--     görünüyordu. Ajansın ekibi (owner/admin…, agency_members.active) da
--     ajansın kişisi sayılır.
--
-- ÇÖZÜM
--   1) public.agency_conditions(...) : 7 şartın tek tanımı (metin dizisi).
--        verified, applications_open, team (>=2 aktif ekip), creator (>=1 aktif
--        yaratıcı), minutes (tüm zamanlar dakika > 0), coins (tüm zamanlar
--        coin > 0), recent (son 30 günde dakika üretimi ya da aktif yaratıcı).
--   2) public.agency_rank_source(p_viewer uuid) : listelenen ajansların tek
--      satır kaynağı. Kişiler = aktif ekip ∪ aktif yaratıcı kayıtları (tekil).
--      Tüm zamanlar: dakika = calls.billed_seconds (>0) toplamı / 60,
--      görüşme = calls.status='ended' sayısı, coin = earnings_ledger.gross_coins
--      (pending/available/paid) toplamı. Sıfırlanmaz; başlangıçtan birikir.
--      Yalnızca dakika / görüşme / brüt coin cirosu okunur; net kazanç,
--      komisyon, bakiye, ödeme bilgisi hiç dönmez.
--   3) public.agency_leaderboard(...) : eski 7 parametreli imza düşürülür,
--      yeni p_sort ('score' | 'minutes' | 'coins', varsayılan 'score') eklenir.
--        score   : conditions_met desc, minutes_all desc, coins_all desc, ...
--        minutes : minutes_all desc, coins_all desc, conditions_met desc, ...
--        coins   : coins_all desc, minutes_all desc, conditions_met desc, ...
--      Sıra sunucuda üretilir; istemci yeniden sıralamaz.
--      p_recent_only artık "son 30 günde dakika üretimi ya da aktif yaratıcı"
--      (eski anlamın üst kümesi).
--   4) public.search_suggestions(...) : aynı imza; ajans grubu yeni
--      leaderboard alanlarını birebir taşır (p_sort => 'score').
--   5) public.agency_public_profile(p_user_id uuid) : 20270402500000
--      (agency_profile_member_tag; kimlik hesabı + aktif üye + aktif temsilci
--      çözümü, is_owner_profile / is_member_profile / member_role) tabanı + şunlar:
--        owner      : sahip kartı (kullanıcı adı, ad, avatar, çevrimiçi, kapılı
--                     fiyat / istatistikler)
--        staff      : aktif ekip üyeleri (rol, katılım, 30 gün + tüm zamanlar)
--        creators   : mevcut yaratıcı listesi + tüm zamanlar alanları
--        lifetime   : { minutes_all, calls_all, coins_all } — show_volume kapısı
--        volume     : son 30 gün — artık kişiler kümesi (ekip ∪ yaratıcılar)
--        conditions / conditions_met / conditions_total (7)
--        rank / rank_total : varsayılan (score) sıralamadaki yer
--      Başvuru kapısı (viewer.can_apply) ve tüm görünürlük kuralları korunur.
--
-- Not: Ajans kendi vitrininde hacmi gizlese (show_volume=false) bile genel
-- liderlik sıralaması dakika/coin değerlerini gösterir; sıralamanın konusu
-- budur ve şart rozetleri de bunu yansıtır.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Şart tanımı (tek kaynak)
-- -----------------------------------------------------------------------------
create or replace function public.agency_conditions(
  p_verified boolean,
  p_applications_open boolean,
  p_team_size integer,
  p_active_creators integer,
  p_minutes_all bigint,
  p_coins_all bigint,
  p_recent boolean
)
returns text[]
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select array_remove(array[
    case when coalesce(p_verified, false) then 'verified' end,
    case when coalesce(p_applications_open, false) then 'applications_open' end,
    case when coalesce(p_team_size, 0) >= 2 then 'team' end,
    case when coalesce(p_active_creators, 0) >= 1 then 'creator' end,
    case when coalesce(p_minutes_all, 0) > 0 then 'minutes' end,
    case when coalesce(p_coins_all, 0) > 0 then 'coins' end,
    case when coalesce(p_recent, false) then 'recent' end
  ]::text[], null);
$function$;

revoke all on function public.agency_conditions(boolean, boolean, integer, integer, bigint, bigint, boolean) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2) Sıralama kaynağı
-- -----------------------------------------------------------------------------
create or replace function public.agency_rank_source(p_viewer uuid)
returns table (
  agency_id uuid,
  user_id uuid,
  name text,
  slug text,
  username text,
  logo_url text,
  cover_url text,
  public_bio text,
  country_code text,
  verification_status text,
  listing_enabled boolean,
  applications_open boolean,
  owner_user_id uuid,
  owner_username text,
  owner_name text,
  owner_avatar_url text,
  owner_is_online boolean,
  active_creators integer,
  recent_creators integer,
  online_creators integer,
  team_size integer,
  minutes_all bigint,
  calls_all integer,
  coins_all bigint,
  minutes_30d bigint,
  calls_30d integer,
  coins_30d bigint,
  conditions text[],
  conditions_met integer
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with as_of as (
    select now() as ts
  ),
  base as (
    select a.id as agency_id,
           a.agency_user_id as user_id,
           a.name,
           a.slug,
           a.logo_url,
           a.cover_url,
           a.public_bio,
           a.country_code,
           a.verification_status::text as verification_status,
           coalesce(a.listing_enabled, true) as listing_enabled,
           coalesce(a.applications_open, true) as applications_open,
           pr.username,
           a.owner_user_id as fallback_owner_id
      from public.agencies a
      join public.profiles pr on pr.id = a.agency_user_id
     where a.status = 'active'
       and coalesce(a.listing_enabled, true)
       and a.agency_user_id is not null
       and pr.discoverable
       and exists (
         select 1 from public.profiles_private pp
          where pp.user_id = a.agency_user_id
            and pp.status = 'active'
       )
       and (
         p_viewer is null
         or not exists (
           select 1 from public.blocks b
            where (b.blocker_id = p_viewer and b.blocked_id = a.agency_user_id)
               or (b.blocker_id = a.agency_user_id and b.blocked_id = p_viewer)
         )
       )
  ),
  people as (
    select cm.agency_id, cm.creator_user_id as member_id
      from public.agency_creator_memberships cm
     where cm.creator_status = 'active'
    union
    select m.agency_id, m.user_id as member_id
      from public.agency_members m
     where m.status = 'active'
  ),
  creators as (
    select cm.agency_id,
           count(*)::int as active_creators,
           count(*) filter (where up.last_seen_at > x.ts - interval '30 days')::int as recent_creators,
           count(*) filter (where up.last_seen_at > x.ts - interval '2 minutes')::int as online_creators
      from public.agency_creator_memberships cm
      cross join as_of x
      left join public.user_presence up on up.user_id = cm.creator_user_id
     where cm.creator_status = 'active'
     group by cm.agency_id
  ),
  team as (
    select m.agency_id, count(*)::int as team_size
      from public.agency_members m
     where m.status = 'active'
     group by m.agency_id
  ),
  call_agg as (
    select p.agency_id,
           (coalesce(sum(c.billed_seconds) filter (where coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_all,
           count(*) filter (where c.status = 'ended')::int as calls_all,
           (coalesce(sum(c.billed_seconds) filter (where c.ended_at >= x.ts - interval '30 days' and coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_30d,
           count(*) filter (where c.status = 'ended' and c.ended_at >= x.ts - interval '30 days')::int as calls_30d
      from people p
      join public.calls c on c.callee_id = p.member_id
      cross join as_of x
     group by p.agency_id
  ),
  earn_agg as (
    select p.agency_id,
           coalesce(sum(el.gross_coins), 0)::bigint as coins_all,
           coalesce(sum(el.gross_coins) filter (where el.created_at >= x.ts - interval '30 days'), 0)::bigint as coins_30d
      from people p
      join public.earnings_ledger el on el.user_id = p.member_id
      cross join as_of x
     where el.status in ('pending', 'available', 'paid')
     group by p.agency_id
  ),
  owner_pick as (
    select distinct on (m.agency_id) m.agency_id, m.user_id as owner_user_id
      from public.agency_members m
     where m.status = 'active'
       and m.agency_role::text = 'owner'
     order by m.agency_id, m.joined_at nulls last, m.created_at nulls last, m.id
  ),
  owner_eff as (
    select b.agency_id,
           coalesce(op.owner_user_id, b.fallback_owner_id) as owner_user_id
      from base b
      left join owner_pick op on op.agency_id = b.agency_id
  ),
  owner_info as (
    select oe.agency_id,
           oe.owner_user_id,
           pr.username as owner_username,
           nullif(btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, '')), '') as owner_name,
           pr.avatar_url as owner_avatar_url,
           coalesce(up.last_seen_at > x.ts - interval '2 minutes', false) as owner_is_online
      from owner_eff oe
      cross join as_of x
      left join public.profiles pr on pr.id = oe.owner_user_id
      left join public.user_presence up on up.user_id = oe.owner_user_id
  ),
  merged as (
    select b.agency_id, b.user_id, b.name, b.slug, b.username, b.logo_url, b.cover_url,
           b.public_bio, b.country_code, b.verification_status, b.listing_enabled, b.applications_open,
           oi.owner_user_id, oi.owner_username, oi.owner_name, oi.owner_avatar_url, oi.owner_is_online,
           coalesce(cr.active_creators, 0) as active_creators,
           coalesce(cr.recent_creators, 0) as recent_creators,
           coalesce(cr.online_creators, 0) as online_creators,
           coalesce(tm.team_size, 0) as team_size,
           coalesce(ca.minutes_all, 0) as minutes_all,
           coalesce(ca.calls_all, 0) as calls_all,
           coalesce(ca.minutes_30d, 0) as minutes_30d,
           coalesce(ca.calls_30d, 0) as calls_30d,
           coalesce(ea.coins_all, 0) as coins_all,
           coalesce(ea.coins_30d, 0) as coins_30d
      from base b
      left join owner_info oi on oi.agency_id = b.agency_id
      left join creators cr on cr.agency_id = b.agency_id
      left join team tm on tm.agency_id = b.agency_id
      left join call_agg ca on ca.agency_id = b.agency_id
      left join earn_agg ea on ea.agency_id = b.agency_id
  ),
  flagged as (
    select m.*,
           public.agency_conditions(
             m.verification_status = 'verified',
             m.applications_open,
             m.team_size,
             m.active_creators,
             m.minutes_all,
             m.coins_all,
             (m.minutes_30d > 0 or m.recent_creators > 0)
           ) as conditions
      from merged m
  )
  select f.agency_id, f.user_id, f.name, f.slug, f.username, f.logo_url, f.cover_url,
         f.public_bio, f.country_code, f.verification_status, f.listing_enabled, f.applications_open,
         f.owner_user_id, f.owner_username, f.owner_name, f.owner_avatar_url, f.owner_is_online,
         f.active_creators, f.recent_creators, f.online_creators, f.team_size,
         f.minutes_all, f.calls_all, f.coins_all, f.minutes_30d, f.calls_30d, f.coins_30d,
         f.conditions, coalesce(cardinality(f.conditions), 0) as conditions_met
    from flagged f;
$function$;

revoke all on function public.agency_rank_source(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3) Liderlik tablosu (yeni imza: p_sort)
-- -----------------------------------------------------------------------------
drop function if exists public.agency_leaderboard(text[], text, integer, integer, integer, integer, boolean);

create or replace function public.agency_leaderboard(
  p_country_codes text[] default null::text[],
  p_search text default null::text,
  p_limit integer default 30,
  p_offset integer default 0,
  p_min_creators integer default 0,
  p_min_team integer default 0,
  p_recent_only boolean default false,
  p_sort text default 'score'
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_countries text[] := (
    select nullif(array_agg(distinct upper(btrim(c))), '{}'::text[])
      from unnest(coalesce(p_country_codes, '{}'::text[])) as c
     where btrim(c) <> ''
  );
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_min_creators integer := greatest(coalesce(p_min_creators, 0), 0);
  v_min_team integer := greatest(coalesce(p_min_team, 0), 0);
  v_recent_only boolean := coalesce(p_recent_only, false);
  v_sort text := case lower(btrim(coalesce(p_sort, '')))
                   when 'minutes' then 'minutes'
                   when 'coins' then 'coins'
                   else 'score'
                 end;
  v_as_of timestamptz := now();
  v_rows jsonb;
  v_total integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  with filtered as (
    select s.*
      from public.agency_rank_source(v_uid) s
     where (v_countries is null or s.country_code = any (v_countries))
       and (
         v_search is null
         or lower(s.name) like '%' || v_search || '%'
         or lower(s.slug) like '%' || v_search || '%'
         or lower(coalesce(s.username, '')) like '%' || v_search || '%'
       )
       and s.active_creators >= v_min_creators
       and s.team_size >= v_min_team
       and (not v_recent_only or s.recent_creators > 0 or s.minutes_30d > 0)
  ),
  counted as (select count(*)::integer as total from filtered),
  ordered as (
    select f.*,
           row_number() over (
             order by
               case when v_sort = 'score' then f.conditions_met end desc nulls last,
               case when v_sort = 'coins' then f.coins_all end desc nulls last,
               case when v_sort = 'minutes' then f.minutes_all end desc nulls last,
               case when v_sort = 'score' then f.minutes_all end desc nulls last,
               case when v_sort = 'minutes' then f.coins_all end desc nulls last,
               case when v_sort = 'coins' then f.minutes_all end desc nulls last,
               case when v_sort = 'coins' then f.conditions_met end desc nulls last,
               case when v_sort = 'minutes' then f.conditions_met end desc nulls last,
               f.active_creators desc,
               f.team_size desc,
               lower(f.name) asc,
               f.agency_id asc
           ) as rank
      from filtered f
  ),
  page as (
    select * from ordered
     where rank > v_offset
     order by rank
     limit v_limit
  )
  select (select total from counted),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'rank', pg.rank,
                    'agency_id', pg.agency_id,
                    'user_id', pg.user_id,
                    'name', pg.name,
                    'slug', pg.slug,
                    'username', pg.username,
                    'logo_url', pg.logo_url,
                    'cover_url', pg.cover_url,
                    'public_bio', pg.public_bio,
                    'country_code', pg.country_code,
                    'verification_status', pg.verification_status,
                    'listing_enabled', pg.listing_enabled,
                    'applications_open', pg.applications_open,
                    'owner_user_id', pg.owner_user_id,
                    'owner_username', pg.owner_username,
                    'owner_name', pg.owner_name,
                    'owner_avatar_url', pg.owner_avatar_url,
                    'owner_is_online', pg.owner_is_online,
                    'active_creators', pg.active_creators,
                    'recent_creators', pg.recent_creators,
                    'online_creators', pg.online_creators,
                    'team_size', pg.team_size,
                    'minutes_all', pg.minutes_all,
                    'calls_all', pg.calls_all,
                    'coins_all', pg.coins_all,
                    'minutes_30d', pg.minutes_30d,
                    'calls_30d', pg.calls_30d,
                    'coins_30d', pg.coins_30d,
                    'conditions', to_jsonb(pg.conditions),
                    'conditions_met', pg.conditions_met,
                    'conditions_total', 7
                  ) order by pg.rank)
             from page pg
         ), '[]'::jsonb)
    into v_total, v_rows;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'sort', v_sort,
    'as_of', to_char(v_as_of at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );
end;
$function$;

revoke all on function public.agency_leaderboard(text[], text, integer, integer, integer, integer, boolean, text) from public, anon;
grant execute on function public.agency_leaderboard(text[], text, integer, integer, integer, integer, boolean, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4) Arama önerileri: ajans grubu yeni leaderboard alanlarıyla aynı şekil
-- -----------------------------------------------------------------------------
create or replace function public.search_suggestions(
  p_query text,
  p_people_limit integer default 6,
  p_agency_limit integer default 5,
  p_country_codes text[] default null::text[],
  p_min_creators integer default 0,
  p_min_team integer default 0,
  p_recent_only boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_q text := nullif(lower(trim(both '@' from btrim(coalesce(p_query, '')))), '');
  v_countries text[] := (
    select nullif(array_agg(distinct upper(btrim(c))), '{}'::text[])
      from unnest(coalesce(p_country_codes, '{}'::text[])) as c
     where btrim(c) <> ''
  );
  v_people_limit integer := greatest(1, least(coalesce(p_people_limit, 6), 10));
  v_agency_limit integer := greatest(0, least(coalesce(p_agency_limit, 5), 10));
  v_people jsonb := '[]'::jsonb;
  v_agencies jsonb := '[]'::jsonb;
  v_agency_total integer := 0;
  v_board jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if v_q is null then
    return jsonb_build_object(
      'query', null, 'people', v_people, 'agencies', v_agencies, 'agency_total', 0);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', d.id,
           'username', d.username,
           'display_name', d.first_name,
           'avatar_url', d.avatar_url,
           'country_code', d.country_code,
           'is_online', d.is_online
         ) order by d.ord), '[]'::jsonb)
    into v_people
    from (
      select u.ord, u.id, u.username, u.first_name, u.avatar_url, u.country_code, u.is_online
        from public.discover_users_page(
               p_country_codes => v_countries,
               p_search => v_q,
               p_limit => least(v_people_limit + 4, 50)
             ) with ordinality as u(
               id, username, first_name, last_name, bio, avatar_url, cover_url, country_code,
               price_per_minute, created_at, is_online, last_seen_at, is_vip, sort_score,
               snapshot_at, has_avatar, is_rich, ord)
       where public.account_is_person(u.id)
       order by u.ord
       limit v_people_limit
    ) d;

  if v_agency_limit > 0 then
    v_board := public.agency_leaderboard(
      p_country_codes => v_countries,
      p_search => v_q,
      p_limit => v_agency_limit,
      p_offset => 0,
      p_min_creators => p_min_creators,
      p_min_team => p_min_team,
      p_recent_only => p_recent_only,
      p_sort => 'score'
    );

    select coalesce(jsonb_agg(jsonb_build_object(
             'rank', (r.value ->> 'rank')::int,
             'agency_id', r.value ->> 'agency_id',
             'user_id', r.value ->> 'user_id',
             'name', r.value ->> 'name',
             'slug', r.value ->> 'slug',
             'username', r.value ->> 'username',
             'logo_url', r.value ->> 'logo_url',
             'cover_url', r.value ->> 'cover_url',
             'country_code', r.value ->> 'country_code',
             'verification_status', r.value ->> 'verification_status',
             'listing_enabled', coalesce((r.value ->> 'listing_enabled')::boolean, true),
             'applications_open', coalesce((r.value ->> 'applications_open')::boolean, true),
             'owner_user_id', r.value ->> 'owner_user_id',
             'owner_username', r.value ->> 'owner_username',
             'owner_name', r.value ->> 'owner_name',
             'owner_avatar_url', r.value ->> 'owner_avatar_url',
             'owner_is_online', coalesce((r.value ->> 'owner_is_online')::boolean, false),
             'active_creators', coalesce((r.value ->> 'active_creators')::int, 0),
             'recent_creators', coalesce((r.value ->> 'recent_creators')::int, 0),
             'online_creators', coalesce((r.value ->> 'online_creators')::int, 0),
             'team_size', coalesce((r.value ->> 'team_size')::int, 0),
             'minutes_all', coalesce((r.value ->> 'minutes_all')::bigint, 0),
             'calls_all', coalesce((r.value ->> 'calls_all')::int, 0),
             'coins_all', coalesce((r.value ->> 'coins_all')::bigint, 0),
             'minutes_30d', coalesce((r.value ->> 'minutes_30d')::bigint, 0),
             'calls_30d', coalesce((r.value ->> 'calls_30d')::int, 0),
             'coins_30d', coalesce((r.value ->> 'coins_30d')::bigint, 0),
             'conditions', coalesce(r.value -> 'conditions', '[]'::jsonb),
             'conditions_met', coalesce((r.value ->> 'conditions_met')::int, 0),
             'conditions_total', coalesce((r.value ->> 'conditions_total')::int, 7)
           ) order by (r.value ->> 'rank')::int), '[]'::jsonb)
      into v_agencies
      from jsonb_array_elements(coalesce(v_board -> 'rows', '[]'::jsonb)) as r;

    v_agency_total := coalesce((v_board ->> 'total')::int, 0);
  end if;

  return jsonb_build_object(
    'query', v_q,
    'people', v_people,
    'agencies', v_agencies,
    'agency_total', v_agency_total
  );
end;
$function$;

revoke all on function public.search_suggestions(text, integer, integer, text[], integer, integer, boolean) from public, anon;
grant execute on function public.search_suggestions(text, integer, integer, text[], integer, integer, boolean) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5) Ajans vitrin profili (sahip + ekip + tüm zamanlar + şartlar + sıra)
-- -----------------------------------------------------------------------------
create or replace function public.agency_public_profile(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_as_of timestamptz := now();
  v_agency public.agencies;
  v_owner_id uuid;
  v_owner_effective uuid;
  v_member_role text;
  v_is_owner_profile boolean := false;
  v_is_member_profile boolean := false;
  v_is_member boolean := false;
  v_can_manage boolean := false;
  v_pending boolean := false;
  v_pending_id uuid;
  v_self boolean := false;
  v_show_team boolean;
  v_show_rates boolean;
  v_show_volume boolean;
  v_roster jsonb;
  v_staff jsonb;
  v_owner jsonb;
  v_volume jsonb;
  v_lifetime jsonb;
  v_conditions text[];
  v_conditions_met integer := 0;
  v_rank integer;
  v_rank_total integer;
  v_minutes_all bigint := 0;
  v_calls_all integer := 0;
  v_minutes_30d bigint := 0;
  v_calls_30d integer := 0;
  v_coins_all bigint := 0;
  v_coins_30d bigint := 0;
  v_active_creators integer := 0;
  v_recent_creators integer := 0;
  v_online_creators integer := 0;
  v_team_size integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    return null;
  end if;

  -- Ajansı kimlik hesabından, aktif üyelikten veya aktif temsilcilikten çöz.
  -- Kimlik eşleşmesi önceliklidir; ardından rol yetkisi ve ajans kimliği gelir.
  select a.* into v_agency
    from public.agencies a
   where a.status = 'active'
     and (
       a.agency_user_id = p_user_id
       or exists (
         select 1
           from public.agency_members m
          where m.agency_id = a.id
            and m.user_id = p_user_id
            and m.status = 'active'
       )
       or exists (
         select 1
           from public.agency_representatives r
          where r.agency_id = a.id
            and r.user_id = p_user_id
            and r.status = 'active'
       )
     )
     and (
       a.agency_user_id is null
       or exists (
         select 1
           from public.profiles pr
           join public.profiles_private pp on pp.user_id = pr.id
          where pr.id = a.agency_user_id
            and pr.discoverable
            and pp.status = 'active'
       )
     )
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p_user_id)
           or (b.blocker_id = p_user_id and b.blocked_id = v_uid)
           or (
             a.agency_user_id is not null
             and (
               (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
               or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
             )
           )
     )
   order by
     (a.agency_user_id = p_user_id) desc nulls last,
     coalesce((
       select min(case m.agency_role::text
                    when 'owner' then 1
                    when 'admin' then 2
                    when 'manager' then 3
                    when 'representative' then 4
                    when 'finance' then 5
                    when 'viewer' then 6
                    else 9
                  end)
         from public.agency_members m
        where m.agency_id = a.id
          and m.user_id = p_user_id
          and m.status = 'active'
     ), 7) asc,
     a.id
   limit 1;

  if v_agency.id is null then
    return null;
  end if;

  v_show_team := coalesce(v_agency.show_team, true);
  v_show_rates := coalesce(v_agency.show_rates, true);
  v_show_volume := coalesce(v_agency.show_volume, true);
  v_self := coalesce(v_agency.agency_user_id = v_uid, false);

  -- Profilin bu ajansla ilişkisi: aktif ekip üyeliği (her rol) ya da aktif
  -- temsilcilik. Kimlik hesabı ayrı yoldan çözülür; üyeliği yoksa rolü null.
  select m.agency_role::text into v_member_role
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = p_user_id
     and m.status = 'active'
   limit 1;

  if v_member_role is null then
    select 'representative' into v_member_role
      from public.agency_representatives r
     where r.agency_id = v_agency.id
       and r.user_id = p_user_id
       and r.status = 'active'
     limit 1;
  end if;

  v_is_member_profile := v_member_role is not null;
  v_is_owner_profile := coalesce(v_member_role = 'owner', false);

  select m.user_id into v_owner_id
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active'
     and m.agency_role::text = 'owner'
   order by m.joined_at nulls last, m.created_at nulls last, m.id
   limit 1;

  v_owner_effective := coalesce(v_owner_id, v_agency.owner_user_id, v_agency.agency_user_id);

  select count(*) > 0 into v_is_member
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active';

  -- Vitrindeki "ismi düzenle" girişi yalnızca ajans sahibi/yöneticisi için çizilir.
  select count(*) > 0 into v_can_manage
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active'
     and m.agency_role::text in ('owner', 'admin');

  select jr.id into v_pending_id
    from public.agency_join_requests jr
   where jr.agency_id = v_agency.id
     and jr.user_id = v_uid
     and jr.status = 'pending'
   order by jr.created_at desc
   limit 1;
  v_pending := v_pending_id is not null;

  -- Kişiler kümesi: aktif ekip ∪ aktif yaratıcı kayıtları (tekil).
  -- Tüm zamanlar sıfırlanmaz; ajansın başlangıcından bu yana birikir.
  -- Yalnızca dakika / görüşme / brüt coin cirosu okunur; net kazanç,
  -- komisyon, bakiye ve ödeme bilgisi hiç okunmaz.
  with people as (
    select m.user_id
      from public.agency_members m
     where m.agency_id = v_agency.id
       and m.status = 'active'
    union
    select cm.creator_user_id
      from public.agency_creator_memberships cm
     where cm.agency_id = v_agency.id
       and cm.creator_status = 'active'
  ),
  ca as (
    select (coalesce(sum(c.billed_seconds) filter (where coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_all,
           count(*) filter (where c.status = 'ended')::int as calls_all,
           (coalesce(sum(c.billed_seconds) filter (where c.ended_at >= v_as_of - interval '30 days' and coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_30d,
           count(*) filter (where c.status = 'ended' and c.ended_at >= v_as_of - interval '30 days')::int as calls_30d
      from public.calls c
     where c.callee_id in (select user_id from people)
  ),
  ea as (
    select coalesce(sum(el.gross_coins), 0)::bigint as coins_all,
           coalesce(sum(el.gross_coins) filter (where el.created_at >= v_as_of - interval '30 days'), 0)::bigint as coins_30d
      from public.earnings_ledger el
     where el.user_id in (select user_id from people)
       and el.status in ('pending', 'available', 'paid')
  )
  select ca.minutes_all, ca.calls_all, ca.minutes_30d, ca.calls_30d, ea.coins_all, ea.coins_30d
    into v_minutes_all, v_calls_all, v_minutes_30d, v_calls_30d, v_coins_all, v_coins_30d
    from ca cross join ea;

  select count(*)::int into v_active_creators
    from public.agency_creator_memberships cm
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active';

  select count(*)::int into v_recent_creators
    from public.agency_creator_memberships cm
    join public.user_presence up on up.user_id = cm.creator_user_id
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active'
     and up.last_seen_at > v_as_of - interval '30 days';

  select count(*)::int into v_online_creators
    from public.agency_creator_memberships cm
    join public.user_presence up on up.user_id = cm.creator_user_id
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active'
     and up.last_seen_at > v_as_of - interval '2 minutes';

  select count(*)::int into v_team_size
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active';

  v_conditions := public.agency_conditions(
    v_agency.verification_status::text = 'verified',
    coalesce(v_agency.applications_open, true),
    v_team_size,
    v_active_creators,
    v_minutes_all,
    v_coins_all,
    (v_minutes_30d > 0 or v_recent_creators > 0)
  );
  v_conditions_met := coalesce(cardinality(v_conditions), 0);

  if v_show_volume then
    v_volume := jsonb_build_object(
      'minutes_30d', v_minutes_30d,
      'calls_30d', v_calls_30d,
      'coins_30d', v_coins_30d
    );
    v_lifetime := jsonb_build_object(
      'minutes_all', v_minutes_all,
      'calls_all', v_calls_all,
      'coins_all', v_coins_all
    );
  else
    v_volume := null;
    v_lifetime := null;
  end if;

  -- Varsayılan (score) sıralamadaki yer; listelenmeyen ajanslarda null.
  select r.rk, r.rt
    into v_rank, v_rank_total
    from (
      select s.agency_id,
             row_number() over (
               order by s.conditions_met desc,
                        s.minutes_all desc,
                        s.coins_all desc,
                        s.active_creators desc,
                        s.team_size desc,
                        lower(s.name) asc,
                        s.agency_id asc
             ) as rk,
             count(*) over () as rt
        from public.agency_rank_source(v_uid) s
    ) r
   where r.agency_id = v_agency.id;

  -- Sahip kartı (ekip listesi kapalı olsa da ajansın sahibi görünür).
  select jsonb_build_object(
           'user_id', p.id,
           'username', p.username,
           'display_name', nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
           'avatar_url', p.avatar_url,
           'is_online', coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false),
           'price_per_minute', case when v_show_rates then p.price_per_minute else null::smallint end,
           'minutes_all', case when v_show_volume then coalesce((
                  select (sum(cc.billed_seconds) / 60)::bigint
                    from public.calls cc
                   where cc.callee_id = p.id
                     and coalesce(cc.billed_seconds, 0) > 0
                ), 0) else null end,
           'coins_all', case when v_show_volume then coalesce((
                  select sum(el.gross_coins)::bigint
                    from public.earnings_ledger el
                   where el.user_id = p.id
                     and el.status in ('pending', 'available', 'paid')
                ), 0) else null end
         )
    into v_owner
    from public.profiles p
    left join public.user_presence up on up.user_id = p.id
   where p.id = v_owner_effective;

  if v_show_team then
    -- Ekip (staff): agency_members aktif üyeleri; sahip en başta.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', s.id,
             'role', s.role,
             'username', s.username,
             'display_name', s.display_name,
             'avatar_url', s.avatar_url,
             'is_online', s.is_online,
             'price_per_minute', s.price_per_minute,
             'minutes_30d', s.minutes_30d,
             'calls_30d', s.calls_30d,
             'coins_30d', s.coins_30d,
             'minutes_all', s.minutes_all,
             'calls_all', s.calls_all,
             'coins_all', s.coins_all,
             'joined_at', s.joined_at
           ) order by s.role_prio, s.is_online desc, s.seen_at desc nulls last, s.username), '[]'::jsonb)
      into v_staff
      from (
        select m.user_id,
               m.agency_role::text as role,
               case m.agency_role::text
                 when 'owner' then 0
                 when 'admin' then 1
                 else 2
               end as role_prio,
               p.id,
               p.username,
               nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), '') as display_name,
               p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_all,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                    ), 0) else null end as calls_all,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_all,
               to_char(coalesce(m.joined_at, m.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as joined_at
          from public.agency_members m
          join public.profiles p on p.id = m.user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where m.agency_id = v_agency.id
           and m.status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by role_prio, is_online desc, seen_at desc nulls last, p.username
         limit 24
      ) s;

    -- Yaratıcılar: aktif yaratıcı kayıtları; tüm zamanlar alanları eklendi.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', c.id,
             'username', c.username,
             'display_name', c.first_name,
             'avatar_url', c.avatar_url,
             'is_online', c.is_online,
             'price_per_minute', c.price_per_minute,
             'minutes_30d', c.minutes_30d,
             'calls_30d', c.calls_30d,
             'coins_30d', c.coins_30d,
             'minutes_all', c.minutes_all,
             'calls_all', c.calls_all,
             'coins_all', c.coins_all
           ) order by c.is_online desc, c.seen_at desc nulls last), '[]'::jsonb)
      into v_roster
      from (
        select p.id, p.username, p.first_name, p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_all,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                    ), 0) else null end as calls_all,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_all
          from public.agency_creator_memberships cm
          join public.profiles p on p.id = cm.creator_user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by up.last_seen_at desc nulls last
         limit 24
      ) c;
  else
    v_staff := null;
    v_roster := null;
  end if;

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_user_id', v_agency.agency_user_id,
    'owner_user_id', v_owner_effective,
    'is_owner_profile', v_is_owner_profile,
    'is_member_profile', v_is_member_profile,
    'member_role', v_member_role,
    'name', v_agency.name,
    'slug', v_agency.slug,
    'username', (select pr.username from public.profiles pr where pr.id = v_agency.agency_user_id),
    'logo_url', v_agency.logo_url,
    'cover_url', v_agency.cover_url,
    'public_bio', nullif(btrim(coalesce(nullif(btrim(coalesce(v_agency.public_bio, '')), ''),
                                        coalesce(v_agency.description, ''), '')), ''),
    'website_url', v_agency.website_url,
    'country_code', v_agency.country_code,
    'agency_level', v_agency.agency_level,
    'verification_status', v_agency.verification_status::text,
    'listing_enabled', coalesce(v_agency.listing_enabled, true),
    'applications_open', coalesce(v_agency.applications_open, true),
    'rank', v_rank,
    'rank_total', v_rank_total,
    'conditions', to_jsonb(v_conditions),
    'conditions_met', v_conditions_met,
    'conditions_total', 7,
    'visibility', jsonb_build_object(
      'show_team', v_show_team,
      'show_rates', v_show_rates,
      'show_volume', v_show_volume
    ),
    'highlights', coalesce(v_agency.highlights, '[]'::jsonb),
    'owner', v_owner,
    'metrics', jsonb_build_object(
      'active_creators', v_active_creators,
      'recent_creators', v_recent_creators,
      'online_creators', v_online_creators,
      'team_size', v_team_size
    ),
    'volume', v_volume,
    'lifetime', v_lifetime,
    'viewer', jsonb_build_object(
      'is_member', v_is_member,
      'is_self', v_self,
      'can_manage', v_can_manage,
      'has_pending_request', v_pending,
      'pending_request_id', v_pending_id,
      'can_apply', (
        not v_self
        and not v_is_member
        -- Bekleyen başvurusu olan yeniden başvurmaz: agency_join_apply onu
        -- join_request_pending ile reddediyor, payload da aynı şeyi söylemeli.
        and not v_pending
        and coalesce(v_agency.applications_open, true)
        and public.account_is_person(v_uid)
      )
    ),
    'staff', v_staff,
    'creators', v_roster
  );
end;
$function$;

revoke all on function public.agency_public_profile(uuid) from public, anon;
grant execute on function public.agency_public_profile(uuid) to authenticated, service_role;

comment on function public.agency_public_profile(uuid) is
  'Ajans vitrin verisi: profil kimliğini (kimlik hesabı, aktif üye veya aktif temsilci) ajansa çözer; sahip, ekip, yaratıcılar, tüm zamanlar + son 30 gün istatistikleri, sıralama şartları ve sıra ile döner.';

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270405000000', 'agency_showcase_ranking')
on conflict (version) do nothing;

commit;
