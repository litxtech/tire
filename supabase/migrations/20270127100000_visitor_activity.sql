begin;

-- Ziyaretçi etkinliği: uygulama (Sigo) ve web (sigochat.com) oturumları.
-- Tüm yazmalar Cloudflare Worker'dan service_role ile yapılır; istemciler
-- tablolara doğrudan erişemez, okuma yalnızca admin RPC'leri üzerinden olur.

create table if not exists public.visitor_sessions (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('app', 'web')),
  user_id uuid references auth.users (id) on delete cascade,
  visitor_key text not null,
  country text,
  city text,
  platform text,
  os_name text,
  os_version text,
  device_model text,
  app_version text,
  browser text,
  entry_page text,
  current_page text,
  user_agent text,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  ended_at timestamptz,
  check (char_length(visitor_key) between 1 and 120)
);

create index if not exists visitor_sessions_started_idx
  on public.visitor_sessions (started_at desc);
create index if not exists visitor_sessions_user_idx
  on public.visitor_sessions (user_id, started_at desc);
create index if not exists visitor_sessions_visitor_idx
  on public.visitor_sessions (visitor_key, source, started_at desc);
create index if not exists visitor_sessions_last_seen_idx
  on public.visitor_sessions (last_seen_at desc);

create table if not exists public.visitor_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.visitor_sessions (id) on delete cascade,
  user_id uuid,
  source text not null check (source in ('app', 'web')),
  type text not null check (type in ('page_view', 'page_leave', 'action')),
  name text not null,
  page text,
  duration_ms integer check (duration_ms is null or duration_ms between 0 and 86400000),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (char_length(name) between 1 and 200)
);

create index if not exists visitor_events_session_idx
  on public.visitor_events (session_id, created_at);
create index if not exists visitor_events_created_idx
  on public.visitor_events (created_at desc);
create index if not exists visitor_events_user_idx
  on public.visitor_events (user_id, created_at desc);

-- Kişi başına günün ilk ziyareti: Telegram bildirimi tekilleştirme ve
-- "o günün ilk oturumu kapanınca çıkış bildirimi" kuralı için kullanılır.
create table if not exists public.visitor_daily_firsts (
  visitor_key text not null,
  source text not null check (source in ('app', 'web')),
  day date not null,
  user_id uuid,
  first_session_id uuid references public.visitor_sessions (id) on delete set null,
  notified_at timestamptz,
  exit_notified_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (visitor_key, source, day)
);

alter table public.visitor_sessions enable row level security;
alter table public.visitor_events enable row level security;
alter table public.visitor_daily_firsts enable row level security;

revoke all on public.visitor_sessions from anon, authenticated;
revoke all on public.visitor_events from anon, authenticated;
revoke all on public.visitor_daily_firsts from anon, authenticated;
revoke all on sequence public.visitor_events_id_seq from anon, authenticated;

grant all on public.visitor_sessions to service_role;
grant all on public.visitor_events to service_role;
grant all on public.visitor_daily_firsts to service_role;
grant all on sequence public.visitor_events_id_seq to service_role;

insert into public.admin_permissions_catalog (permission, description)
values ('activity.view', 'Ziyaretçi oturumları ve sayfa etkinliği')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values ('super_admin', 'activity.view')
on conflict do nothing;

create or replace function public.admin_activity_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
  v_active_since timestamptz := now() - interval '2 minutes';
begin
  perform public.admin_require('activity.view');

  return jsonb_build_object(
    'generated_at', now(),
    'active_now', (
      select count(*) from public.visitor_sessions
      where ended_at is null and last_seen_at >= v_active_since
    ),
    'active_app', (
      select count(*) from public.visitor_sessions
      where source = 'app' and ended_at is null and last_seen_at >= v_active_since
    ),
    'active_web', (
      select count(*) from public.visitor_sessions
      where source = 'web' and ended_at is null and last_seen_at >= v_active_since
    ),
    'today_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where started_at >= v_day_start
    ),
    'today_app_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'app' and started_at >= v_day_start
    ),
    'today_web_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'web' and started_at >= v_day_start
    ),
    'today_sessions', (
      select count(*) from public.visitor_sessions
      where started_at >= v_day_start
    ),
    'total_app_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'app'
    ),
    'total_web_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'web'
    ),
    'total_sessions', (
      select count(*) from public.visitor_sessions
    ),
    'new_members_today', (
      select count(*) from public.profiles
      where created_at >= v_day_start
    )
  );
end;
$$;

revoke all on function public.admin_activity_overview() from public;
grant execute on function public.admin_activity_overview() to authenticated;

create or replace function public.admin_activity_sessions(
  p_source text default null,
  p_search text default null,
  p_active boolean default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_source text := nullif(trim(coalesce(p_source, '')), '');
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_active_since timestamptz := now() - interval '2 minutes';
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('activity.view');

  select count(*) into v_total
  from public.visitor_sessions s
  left join public.profiles p on p.id = s.user_id
  where (v_source is null or s.source = v_source)
    and (
      v_search is null
      or s.visitor_key ilike '%' || v_search || '%'
      or coalesce(p.username, '') ilike '%' || v_search || '%'
      or coalesce(s.country, '') ilike '%' || v_search || '%'
      or coalesce(s.current_page, '') ilike '%' || v_search || '%'
      or coalesce(s.os_name, '') ilike '%' || v_search || '%'
      or coalesce(s.device_model, '') ilike '%' || v_search || '%'
    )
    and (
      p_active is null
      or (p_active and s.ended_at is null and s.last_seen_at >= v_active_since)
      or (not p_active and not (s.ended_at is null and s.last_seen_at >= v_active_since))
    );

  select coalesce(
    jsonb_agg(row_to_json(t)::jsonb order by t.started_at desc),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      s.id,
      s.source,
      s.user_id,
      p.username,
      p.first_name,
      p.last_name,
      s.visitor_key,
      s.country,
      s.city,
      s.platform,
      s.os_name,
      s.os_version,
      s.device_model,
      s.app_version,
      s.browser,
      s.entry_page,
      s.current_page,
      s.user_agent,
      s.started_at,
      s.last_seen_at,
      s.ended_at,
      (s.ended_at is null and s.last_seen_at >= v_active_since) as is_active,
      (
        select count(*) from public.visitor_sessions s2
        where s2.visitor_key = s.visitor_key and s2.source = s.source
      ) as visit_count
    from public.visitor_sessions s
    left join public.profiles p on p.id = s.user_id
    where (v_source is null or s.source = v_source)
      and (
        v_search is null
        or s.visitor_key ilike '%' || v_search || '%'
        or coalesce(p.username, '') ilike '%' || v_search || '%'
        or coalesce(s.country, '') ilike '%' || v_search || '%'
        or coalesce(s.current_page, '') ilike '%' || v_search || '%'
        or coalesce(s.os_name, '') ilike '%' || v_search || '%'
        or coalesce(s.device_model, '') ilike '%' || v_search || '%'
      )
      and (
        p_active is null
        or (p_active and s.ended_at is null and s.last_seen_at >= v_active_since)
        or (not p_active and not (s.ended_at is null and s.last_seen_at >= v_active_since))
      )
    order by s.started_at desc
    limit v_limit
    offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_activity_sessions(text, text, boolean, integer, integer) from public;
grant execute on function public.admin_activity_sessions(text, text, boolean, integer, integer) to authenticated;

create or replace function public.admin_activity_timeline(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_session jsonb;
  v_events jsonb;
  v_recent jsonb;
begin
  perform public.admin_require('activity.view');

  select jsonb_build_object(
    'id', s.id,
    'source', s.source,
    'user_id', s.user_id,
    'username', p.username,
    'visitor_key', s.visitor_key,
    'country', s.country,
    'city', s.city,
    'platform', s.platform,
    'os_name', s.os_name,
    'os_version', s.os_version,
    'device_model', s.device_model,
    'app_version', s.app_version,
    'browser', s.browser,
    'entry_page', s.entry_page,
    'current_page', s.current_page,
    'started_at', s.started_at,
    'last_seen_at', s.last_seen_at,
    'ended_at', s.ended_at,
    'visit_count', (
      select count(*) from public.visitor_sessions s2
      where s2.visitor_key = s.visitor_key and s2.source = s.source
    )
  )
  into v_session
  from public.visitor_sessions s
  left join public.profiles p on p.id = s.user_id
  where s.id = p_session_id;

  if v_session is null then
    raise exception 'session_not_found';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'type', e.type,
        'name', e.name,
        'page', e.page,
        'duration_ms', e.duration_ms,
        'metadata', e.metadata,
        'created_at', e.created_at
      )
      order by e.created_at asc, e.id asc
    ),
    '[]'::jsonb
  )
  into v_events
  from public.visitor_events e
  where e.session_id = p_session_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'started_at', r.started_at,
        'last_seen_at', r.last_seen_at,
        'ended_at', r.ended_at,
        'current_page', r.current_page,
        'country', r.country
      )
      order by r.started_at desc
    ),
    '[]'::jsonb
  )
  into v_recent
  from (
    select s2.id, s2.started_at, s2.last_seen_at, s2.ended_at, s2.current_page, s2.country
    from public.visitor_sessions s2
    where s2.visitor_key = (v_session ->> 'visitor_key')
      and s2.source = (v_session ->> 'source')
    order by s2.started_at desc
    limit 10
  ) r;

  return jsonb_build_object(
    'session', v_session,
    'events', v_events,
    'recent_sessions', v_recent
  );
end;
$$;

revoke all on function public.admin_activity_timeline(uuid) from public;
grant execute on function public.admin_activity_timeline(uuid) to authenticated;

commit;
