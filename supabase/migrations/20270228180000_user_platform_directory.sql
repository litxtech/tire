-- ---------------------------------------------------------------------------
-- Kullanıcı Mail'leri platform/cihaz bilgisi:
-- * user_client_info: kullanıcı başına güncel platform (ios/android/web), işletim
--   sistemi, cihaz modeli, uygulama sürümü, tarayıcı ve son görülme
-- * record_user_client_info: istemcilerin (mobil/web) oturum açınca çağırdığı RPC
-- * admin_list_user_mail_contacts: platform filtresi + platform özet sayaçları
--   ve satır başına platform/OS/cihaz alanları
-- ---------------------------------------------------------------------------

begin;

-- 1) Kullanıcı istemci bilgisi -------------------------------------------------

create table if not exists public.user_client_info (
  user_id uuid primary key references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web', 'other')),
  os_name text,
  os_version text,
  device_model text,
  app_version text,
  browser text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_client_info_platform_idx
  on public.user_client_info (platform, last_seen_at desc);

alter table public.user_client_info enable row level security;
revoke all on public.user_client_info from public, anon, authenticated;

-- 2) İstemci bildirimi ---------------------------------------------------------

create or replace function public.record_user_client_info(
  p_platform text,
  p_os_name text default null,
  p_os_version text default null,
  p_device_model text default null,
  p_app_version text default null,
  p_browser text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_raw text := lower(btrim(coalesce(p_platform, '')));
  v_platform text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_platform := case
    when v_raw in ('ios', 'iphone', 'ipad', 'ipados') then 'ios'
    when v_raw = 'android' then 'android'
    when v_raw in ('web', 'browser', 'webapp', 'web-app') then 'web'
    when v_raw = '' then null
    else 'other'
  end;

  if v_platform is null then
    raise exception 'invalid_platform' using errcode = '22023';
  end if;

  insert into public.user_client_info (
    user_id, platform, os_name, os_version, device_model, app_version, browser,
    first_seen_at, last_seen_at, updated_at
  )
  values (
    v_uid,
    v_platform,
    nullif(left(btrim(coalesce(p_os_name, '')), 60), ''),
    nullif(left(btrim(coalesce(p_os_version, '')), 40), ''),
    nullif(left(btrim(coalesce(p_device_model, '')), 120), ''),
    nullif(left(btrim(coalesce(p_app_version, '')), 40), ''),
    nullif(left(btrim(coalesce(p_browser, '')), 60), ''),
    now(), now(), now()
  )
  on conflict (user_id) do update
  set platform = excluded.platform,
      os_name = excluded.os_name,
      os_version = excluded.os_version,
      device_model = excluded.device_model,
      app_version = excluded.app_version,
      browser = excluded.browser,
      last_seen_at = now(),
      updated_at = now();

  return jsonb_build_object('ok', true, 'platform', v_platform);
end;
$$;

revoke all on function public.record_user_client_info(text, text, text, text, text, text) from public, anon;
grant execute on function public.record_user_client_info(text, text, text, text, text, text) to authenticated;

-- 3) Mevcut kayıtlardan geriye dönük platform backfill -------------------------

with evidence as (
  select
    s.user_id,
    case lower(coalesce(s.platform, ''))
      when 'ios' then 'ios'
      when 'iphone' then 'ios'
      when 'ipad' then 'ios'
      when 'ipados' then 'ios'
      when 'android' then 'android'
      when 'web' then 'web'
      else 'other'
    end as platform,
    nullif(btrim(coalesce(s.os_name, '')), '') as os_name,
    nullif(btrim(coalesce(s.os_version, '')), '') as os_version,
    nullif(btrim(coalesce(s.device_model, '')), '') as device_model,
    nullif(btrim(coalesce(s.app_version, '')), '') as app_version,
    nullif(btrim(coalesce(s.browser, '')), '') as browser,
    coalesce(s.last_seen_at, s.started_at, now()) as seen_at,
    1 as prio
  from public.visitor_sessions s
  where s.user_id is not null and s.platform is not null
  union all
  select
    d.user_id,
    case lower(coalesce(d.platform, ''))
      when 'ios' then 'ios'
      when 'android' then 'android'
      when 'web' then 'web'
      else 'other'
    end,
    null, null, null, null, null,
    coalesce(d.last_seen_at, d.created_at, now()),
    2
  from public.push_devices d
  where d.user_id is not null and d.platform is not null
  union all
  select
    sa.user_id,
    case lower(coalesce(sa.platform, ''))
      when 'ios' then 'ios'
      when 'android' then 'android'
      when 'web' then 'web'
      else 'other'
    end,
    null, null, null,
    nullif(btrim(coalesce(sa.app_version, '')), ''), null,
    coalesce(sa.created_at, now()),
    3
  from public.screenshot_attempts sa
  where sa.user_id is not null and sa.platform is not null
  union all
  select
    ts.user_id,
    case lower(coalesce(ts.platform, ''))
      when 'ios' then 'ios'
      when 'android' then 'android'
      when 'web' then 'web'
      else 'other'
    end,
    null, null, null,
    nullif(btrim(coalesce(ts.app_version, '')), ''), null,
    coalesce(ts.submitted_at, ts.created_at, now()),
    4
  from public.task_submissions ts
  where ts.user_id is not null and ts.platform is not null
),
ranked as (
  select distinct on (e.user_id)
    e.user_id, e.platform, e.os_name, e.os_version, e.device_model, e.app_version, e.browser, e.seen_at
  from evidence e
  where e.user_id is not null
  order by e.user_id, e.seen_at desc, e.prio asc
)
insert into public.user_client_info (
  user_id, platform, os_name, os_version, device_model, app_version, browser,
  first_seen_at, last_seen_at, updated_at
)
select user_id, platform, os_name, os_version, device_model, app_version, browser,
       seen_at, seen_at, now()
from ranked
on conflict (user_id) do nothing;

-- 4) Rehber listesi: platform filtresi + platform özeti ------------------------

drop function if exists public.admin_list_user_mail_contacts(text, integer, integer);

create or replace function public.admin_list_user_mail_contacts(
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0,
  p_platform text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 500));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_platform text := lower(btrim(coalesce(p_platform, '')));
  v_total bigint;
  v_rows jsonb;
  v_summary jsonb;
begin
  perform public.admin_require('users.email.view');

  if v_platform = 'all' then
    v_platform := '';
  end if;
  if v_platform not in ('', 'ios', 'android', 'web', 'unknown') then
    raise exception 'invalid_platform' using errcode = '22023';
  end if;

  with base as (
    select
      u.id,
      p.username,
      p.first_name,
      p.last_name,
      nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as full_name,
      u.email,
      u.email_confirmed_at,
      coalesce(
        nullif(btrim(u.phone), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'phone'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'phone_number'), '')
      ) as phone,
      u.phone_confirmed_at,
      p.avatar_url,
      p.country_code,
      pp.language,
      pp.status::text as status,
      u.created_at,
      greatest(u.last_sign_in_at, s.last_login_at) as last_login_at,
      coalesce(
        s.login_count,
        case when u.last_sign_in_at is not null then 1 else 0 end
      )::integer as login_count,
      coalesce(d.login_count, 0)::integer as logins_today,
      coalesce(up.last_seen_at >= now() - interval '5 minutes', false) as online,
      up.last_seen_at,
      am.role::text as admin_role,
      case when ci.platform in ('ios', 'android', 'web') then ci.platform end as client_platform,
      ci.os_name,
      ci.os_version,
      ci.device_model,
      ci.app_version,
      ci.browser,
      ci.last_seen_at as client_last_seen_at
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.profiles_private pp on pp.user_id = u.id
    left join public.user_login_stats s on s.user_id = u.id
    left join public.user_login_daily d
      on d.user_id = u.id
     and d.login_date = (now() at time zone 'Europe/Istanbul')::date
    left join public.user_presence up on up.user_id = u.id
    left join public.admin_members am on am.user_id = u.id and am.active
    left join public.user_client_info ci on ci.user_id = u.id
  ),
  filtered as (
    select b.*
    from base b
    where (
        v_search is null
        or b.id::text ilike '%' || v_search || '%'
        or coalesce(b.username, '') ilike '%' || v_search || '%'
        or coalesce(b.first_name, '') ilike '%' || v_search || '%'
        or coalesce(b.last_name, '') ilike '%' || v_search || '%'
        or coalesce(b.full_name, '') ilike '%' || v_search || '%'
        or coalesce(b.email, '') ilike '%' || v_search || '%'
        or coalesce(b.phone, '') ilike '%' || v_search || '%'
        or coalesce(b.client_platform, '') ilike '%' || v_search || '%'
        or coalesce(b.os_name, '') ilike '%' || v_search || '%'
        or coalesce(b.device_model, '') ilike '%' || v_search || '%'
        or coalesce(b.browser, '') ilike '%' || v_search || '%'
      )
      and (
        v_platform = ''
        or (v_platform = 'unknown' and b.client_platform is null)
        or b.client_platform = v_platform
      )
  )
  select
    (select count(*) from filtered),
    (select coalesce(jsonb_agg(to_jsonb(t) order by t.last_login_at desc nulls last, t.created_at desc), '[]'::jsonb)
       from (
         select * from filtered
         order by last_login_at desc nulls last, created_at desc
         limit v_limit offset v_offset
       ) t),
    (select jsonb_build_object(
       'total_users', count(*),
       'with_email', count(*) filter (where email is not null and btrim(email) <> ''),
       'with_phone', count(*) filter (where phone is not null),
       'signed_in', count(*) filter (where last_login_at is not null),
       'active_24h', count(*) filter (where last_login_at >= now() - interval '24 hours'),
       'active_today', count(*) filter (where logins_today > 0),
       'logins_today', coalesce(sum(logins_today), 0),
       'total_logins', coalesce(sum(login_count), 0),
       'platforms', (
         select coalesce(jsonb_object_agg(pb.p, jsonb_build_object(
           'users', pb.users,
           'active_today', pb.active_today,
           'active_24h', pb.active_24h,
           'logins_today', pb.logins_today,
           'total_logins', pb.total_logins
         )), '{}'::jsonb)
         from (
           select
             coalesce(b.client_platform, 'unknown') as p,
             count(*) as users,
             count(*) filter (where b.logins_today > 0) as active_today,
             count(*) filter (where b.last_login_at >= now() - interval '24 hours') as active_24h,
             coalesce(sum(b.logins_today), 0) as logins_today,
             coalesce(sum(b.login_count), 0) as total_logins
           from base b
           group by 1
         ) pb
       )
     ) from base)
  into v_total, v_rows, v_summary;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows,
    'summary', v_summary
  );
end;
$$;

revoke all on function public.admin_list_user_mail_contacts(text, integer, integer, text) from public, anon;
grant execute on function public.admin_list_user_mail_contacts(text, integer, integer, text) to authenticated;

commit;
