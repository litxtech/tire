-- 20270729000000: Ajans sıralaması kimlik hesabı olmayan ajansları da göstersin.
--
-- Sorun: agency_rank_source.base CTE'sı `a.agency_user_id is not null` şartı ve
-- profil join'i yüzünden kimlik hesabı provision edilmemiş (agency_user_id NULL)
-- aktif + listelenabilir ajansları sessizce düşürüyordu. Canlı ölçüm: 24 aktif
-- ajanstan yalnızca 5'i listeleniyordu; 19'unun agency_user_id'i NULL.
--
-- Çözüm: kimlik hesabı olan ajanslar için kapılar aynen korunuyor (hesabın
-- discoverable + aktif profiles_private olması). Kimlik hesabı olmayan ajanslar
-- ajansın kendi kapılarından (status active + listing_enabled) geçer; vitrin
-- sayfasına gitmek için gereken kullanıcı kimliği aktif sahip üyeden ya da
-- ajansın owner_user_id kolonundan türetilir (agency_public_profile üyeliği
-- üzerinden bu kimliği ajansa çözüyor). Engel kontrolü kimlik hesabı yerine
-- efektif kullanıcıya karşı çalışır.
--
-- Not: agency_leaderboard ve search_suggestions bu fonksiyonu tükettiği için
-- sıralama ve arama kapıları birlikte düzelir; search_suggestions ayrıca
-- yeniden yazılmaz.

CREATE OR REPLACE FUNCTION public.agency_rank_source(p_viewer uuid)
 RETURNS TABLE(agency_id uuid, user_id uuid, name text, slug text, username text, logo_url text, cover_url text, public_bio text, country_code text, verification_status text, listing_enabled boolean, applications_open boolean, owner_user_id uuid, owner_username text, owner_name text, owner_avatar_url text, owner_is_online boolean, active_creators integer, recent_creators integer, online_creators integer, team_size integer, minutes_all bigint, calls_all integer, coins_all bigint, minutes_30d bigint, calls_30d integer, coins_30d bigint, conditions text[], conditions_met integer, power_score integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with as_of as (
    select now() as ts
  ),
  owner_pick as (
    select distinct on (m.agency_id) m.agency_id, m.user_id as owner_user_id
      from public.agency_members m
     where m.status = 'active'
       and m.agency_role::text = 'owner'
     order by m.agency_id, m.joined_at nulls last, m.created_at nulls last, m.id
  ),
  base as (
    select a.id as agency_id,
           coalesce(a.agency_user_id, op.owner_user_id, a.owner_user_id) as user_id,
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
      left join owner_pick op on op.agency_id = a.id
      left join public.profiles pr on pr.id = a.agency_user_id
     where a.status = 'active'
       and coalesce(a.listing_enabled, true)
       and (
         a.agency_user_id is null
         or (
           pr.discoverable
           and exists (
             select 1 from public.profiles_private pp
              where pp.user_id = a.agency_user_id
                and pp.status = 'active'
           )
         )
       )
       and (
         p_viewer is null
         or not exists (
           select 1 from public.blocks b
            where (b.blocker_id = p_viewer and b.blocked_id = coalesce(a.agency_user_id, op.owner_user_id, a.owner_user_id))
               or (b.blocker_id = coalesce(a.agency_user_id, op.owner_user_id, a.owner_user_id) and b.blocked_id = p_viewer)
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
             (m.minutes_30d > 0 or m.coins_30d > 0)
           ) as conditions
      from merged m
  )
  select f.agency_id, f.user_id, f.name, f.slug, f.username, f.logo_url, f.cover_url,
         f.public_bio, f.country_code, f.verification_status, f.listing_enabled, f.applications_open,
         f.owner_user_id, f.owner_username, f.owner_name, f.owner_avatar_url, f.owner_is_online,
         f.active_creators, f.recent_creators, f.online_creators, f.team_size,
         f.minutes_all, f.calls_all, f.coins_all, f.minutes_30d, f.calls_30d, f.coins_30d,
         f.conditions, coalesce(cardinality(f.conditions), 0) as conditions_met,
         coalesce((public.agency_power_breakdown(f.agency_id) ->> 'score')::int, 0) as power_score
    from flagged f;
$function$;