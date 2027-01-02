-- VIP prestij paketi:
-- 1) Uyelik kidemi ve seviye (member / silver / gold / elite)
-- 2) get_my_vip_status yanitina kidem alanlari (ayni donus tipi, create or replace)
-- 3) Kesisftte VIP vitrini icin guvenli discover_vip_users RPC'si
--
-- Canli tanimlar .scratch/live-get_my_vip_status.sql ve
-- .scratch/live-discover_users_page-page.sql dosyalarindan alinarak korunmustur.

begin;

-- ---------------------------------------------------------------------------
-- Kidem yardimcisi: yalnizca su an aktif VIP icin satir doner.
-- ---------------------------------------------------------------------------
create or replace function public.vip_tenure_for(p_uid uuid)
returns table (member_since timestamptz, member_months integer, member_level text)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $$
  with base as (
    select min(s.started_at) as since
    from public.vip_subscriptions s
    where s.user_id = p_uid
      and s.status not in ('refunded', 'revoked')
  ),
  calc as (
    select
      b.since,
      case
        when b.since is null then 0
        else greatest(
          0,
          extract(year from age(now(), b.since))::integer * 12
            + extract(month from age(now(), b.since))::integer
        )
      end as months
    from base b
  )
  select
    c.since,
    c.months,
    case
      when c.months >= 12 then 'elite'
      when c.months >= 6 then 'gold'
      when c.months >= 3 then 'silver'
      else 'member'
    end
  from calc c
  where p_uid is not null
    and public.vip_active_for(p_uid);
$$;

revoke all on function public.vip_tenure_for(uuid) from public, anon;
grant execute on function public.vip_tenure_for(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Toplu kidem RPC'si (rozet/seviye cipinde sorgu sayisini dusurur).
-- ---------------------------------------------------------------------------
create or replace function public.get_vip_tenure(p_user_ids uuid[])
returns table (user_id uuid, member_since timestamptz, member_months integer, member_level text)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $$
  select t.uid, tt.member_since, tt.member_months, tt.member_level
  from (
    select distinct u as uid
    from unnest(coalesce(p_user_ids, '{}'::uuid[])) as u
    where u is not null
    limit 100
  ) t
  cross join lateral public.vip_tenure_for(t.uid) tt;
$$;

revoke all on function public.get_vip_tenure(uuid[]) from public, anon;
grant execute on function public.get_vip_tenure(uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- get_my_vip_status: mevcut govde korunur, kidem alanlari eklenir.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_vip_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.vip_subscriptions;
  v_effective text := 'none';
  v_is_vip boolean := false;
  v_grace_until timestamptz;
  v_cover_url text;
  v_products jsonb;
  v_entitlements jsonb;
  v_history jsonb;
  v_theme text;
  v_member_since timestamptz;
  v_member_months integer;
  v_member_level text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- NOT: buradaki "expired" UPDATE'i kaldırıldı (read-path yazması = WAL/IO).
  -- Durum normalizasyonu pg_cron iş 12 (vip_expirations, */10) tarafından yapılır.
  -- is_vip/status aşağıda expires_at üzerinden canlı hesaplandığı için sonuç değişmez.

  select * into v_sub
  from public.vip_subscriptions s
  where s.user_id = v_uid
  order by
    (
      (s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        and public.vip_grace_until(s.expires_at) > now())
      or (s.status = 'billing_retry' and s.expires_at > now())
    ) desc,
    s.expires_at desc
  limit 1;

  if v_sub.id is not null then
    v_effective := v_sub.status;
    v_is_vip := v_sub.status in ('trialing', 'active', 'grace_period', 'cancelled')
      and public.vip_grace_until(v_sub.expires_at) > now();
    if v_is_vip then
      v_grace_until := public.vip_grace_until(v_sub.expires_at);
      if v_sub.expires_at <= now() then
        v_effective := 'grace_period';
      end if;
    end if;
  end if;

  select p.profile_theme into v_theme from public.profiles p where p.id = v_uid;

  if v_is_vip and public.vip_entitled(v_uid, 'vip_themes') then
    select c.cover_url into v_cover_url
    from public.vip_profile_covers c
    where c.user_id = v_uid;
  end if;

  if v_is_vip then
    select t.member_since, t.member_months, t.member_level
    into v_member_since, v_member_months, v_member_level
    from public.vip_tenure_for(v_uid) t
    limit 1;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', pr.code,
    'display_name', pr.display_name,
    'billing_period', pr.billing_period,
    'apple_product_id', pr.apple_product_id,
    'google_product_id', pr.google_product_id,
    'web_product_id', pr.web_product_id,
    'sort_order', pr.sort_order,
    'prices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country_code', pri.country_code,
        'currency', pri.currency,
        'price_minor', pri.price_minor
      ) order by (pri.country_code = '*'), pri.country_code)
      from public.vip_prices pri
      where pri.product_id = pr.id and pri.is_active
    ), '[]'::jsonb)
  ) order by pr.sort_order), '[]'::jsonb)
  into v_products
  from public.vip_products pr
  where pr.is_active;

  select coalesce(jsonb_agg(e.code order by e.code), '[]'::jsonb)
  into v_entitlements
  from public.vip_entitlements e
  where e.is_enabled and v_is_vip;

  select coalesce(jsonb_agg(jsonb_build_object(
    'event_type', h.event_type,
    'created_at', h.created_at,
    'product_code', h.product_code,
    'platform', h.platform
  ) order by h.created_at desc), '[]'::jsonb)
  into v_history
  from (
    select * from public.vip_events
    where user_id = v_uid
    order by created_at desc
    limit 20
  ) h;

  return jsonb_build_object(
    'is_vip', v_is_vip,
    'status', v_effective,
    'server_now', now(),
    'profile_theme', v_theme,
    'cover_url', v_cover_url,
    'grace_until', v_grace_until,
    'member_since', v_member_since,
    'member_months', v_member_months,
    'member_level', v_member_level,
    'subscription', case when v_sub.id is null then null else jsonb_build_object(
      'id', v_sub.id,
      'product_code', (select pr.code from public.vip_products pr where pr.id = v_sub.product_id),
      'product_name', (select pr.display_name from public.vip_products pr where pr.id = v_sub.product_id),
      'billing_period', (select pr.billing_period from public.vip_products pr where pr.id = v_sub.product_id),
      'platform', v_sub.platform,
      'status', v_effective,
      'started_at', v_sub.started_at,
      'expires_at', v_sub.expires_at,
      'grace_until', case
        when v_sub.status in ('trialing', 'active', 'grace_period', 'cancelled')
          then public.vip_grace_until(v_sub.expires_at)
        else null
      end,
      'auto_renew', v_sub.auto_renew,
      'cancelled_at', v_sub.cancelled_at,
      'price_minor', v_sub.price_minor,
      'currency', v_sub.currency,
      'country_code', v_sub.country_code
    ) end,
    'entitlements', v_entitlements,
    'products', v_products,
    'history', v_history
  );
end;
$function$;

revoke all on function public.get_my_vip_status() from public;
grant execute on function public.get_my_vip_status() to authenticated;

-- ---------------------------------------------------------------------------
-- VIP vitrini: Kesfet kurallariyla (yas, aktif hesap, engel, cinsiyet
-- gorunurlugu, gizlilik ayarlari) uyumlu, yalnizca VIP gorunurluk yetkisi
-- acik ve son 14 gun icinde gorulmus VIP uyeleri dondurur.
-- ---------------------------------------------------------------------------
create or replace function public.discover_vip_users(p_limit integer default 10)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  cover_url text,
  country_code text,
  price_per_minute smallint,
  created_at timestamptz,
  is_online boolean,
  last_seen_at timestamptz,
  is_vip boolean,
  is_rich boolean
)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_flags as (
    select
      v.uid,
      public.discovery_gender(vp.gender) as viewer_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  settings as (
    select coalesce((select visibility_enabled from public.vip_settings where id = 1), true) as vis_enabled
  ),
  snapshot as (
    select now() as ref_time
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      case when cover_post.id is not null then cover_media.url end as cover_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip,
      (p.rich_badge_expires_at is not null and p.rich_badge_expires_at > sn.ref_time and not p.rich_badge_hidden) as is_rich,
      public.discovery_gender(p.gender) as candidate_gender,
      pp.role::text as candidate_role,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join public.user_presence up on up.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.feed_media cover_media on cover_media.id = pp.discover_media_id
    left join public.feed_posts cover_post
      on cover_post.id = cover_media.post_id
     and cover_post.user_id = p.id
     and cover_post.status = 'visible'
     and not cover_post.feed_hidden
     and cover_media.kind = 'photo'
    cross join viewer_flags vf
    cross join settings st
    cross join snapshot sn
    where vf.uid is not null
      and p.id <> vf.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and public.vip_active_for(p.id)
      and st.vis_enabled
      and public.vip_entitled(p.id, 'vip_visibility')
      and up.last_seen_at is not null
      and up.last_seen_at > sn.ref_time - interval '14 days'
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = vf.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = vf.uid)
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.cover_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip,
    c.is_rich
  from candidates c
  cross join viewer_flags vf
  where
    vf.viewer_gender is null
    or c.candidate_role = 'agency'
    or c.candidate_gender is null
    or c.candidate_gender <> vf.viewer_gender
  order by
    c.is_online desc,
    c.has_avatar desc,
    c.raw_last_seen desc nulls last,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 10), 1), 20);
$$;

revoke all on function public.discover_vip_users(integer) from public, anon;
grant execute on function public.discover_vip_users(integer) to authenticated, service_role;

select pg_notify('pgrst', 'reload schema');

commit;
