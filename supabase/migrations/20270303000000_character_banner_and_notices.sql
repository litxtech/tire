-- ===========================================================================
-- 20270303000000_character_banner_and_notices.sql
--
-- Amaç:
--   1) Profil karakteri pankartı: kullanıcı en fazla 40 karakterlik bir yazı
--      seçer; karakter bu pankartı elinde tutar, profil ziyaretlerinde
--      arkasından çıkarıp gösterir. Yazı yalnız kullanıcı tarafından
--      `set_my_character_banner` RPC'siyle değiştirilir (profiles tablosunda
--      authenticated için sütun bazlı SELECT izni verilir; UPDATE verilmez).
--   2) Karakter bildirimleri: yönetici bir kullanıcının karakterine haber /
--      duyuru / istek gönderir. Uygulama karakterin cebinden not çıkarıp
--      işaret eder; kullanıcı dokununca ilgili sayfaya gider ve bildirim
--      `dismissed_at` ile kapanır (bir daha gösterilmez).
--
-- Tablo: public.character_notices (RLS açık; anon/authenticated erişimi yok,
-- yalnız security definer RPC'ler üzerinden okunur/yazılır).
--
-- RPC'ler:
--   set_my_character_banner(p_text)                 -> text|null   (kullanıcı)
--   get_my_character_notices()                      -> jsonb        (kullanıcı)
--   dismiss_character_notice(p_id)                  -> jsonb        (kullanıcı)
--   admin_list_character_notices(...)               -> jsonb        (users.view)
--   admin_send_character_notice(...)                -> jsonb        (users.manage)
--   admin_cancel_character_notice(p_id)             -> jsonb        (users.manage)
-- ===========================================================================
begin;

-- ---------------------------------------------------------------------------
-- 1. Pankart sütunu
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists character_banner text;

alter table public.profiles drop constraint if exists profiles_character_banner_check;
alter table public.profiles
  add constraint profiles_character_banner_check
  check (
    character_banner is null
    or (
      char_length(character_banner) between 1 and 40
      and character_banner = btrim(character_banner)
    )
  );

grant select (character_banner) on public.profiles to authenticated;

comment on column public.profiles.character_banner is
  'Karakterin elinde tuttuğu pankart yazısı (en fazla 40 karakter, boşsa null). Yalnız set_my_character_banner ile yazılır.';

create or replace function public.set_my_character_banner(p_text text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_text text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  -- Satır sonlarını ve çoklu boşlukları tek boşluğa indir, baş/sonu kırp.
  v_text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
  if char_length(v_text) = 0 then
    v_text := null;
  elsif char_length(v_text) > 40 then
    raise exception 'invalid_banner_text' using errcode = '22023';
  end if;

  update public.profiles set character_banner = v_text where id = v_uid;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  return v_text;
end;
$$;

revoke all on function public.set_my_character_banner(text) from public, anon;
grant execute on function public.set_my_character_banner(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Karakter bildirimleri tablosu
-- ---------------------------------------------------------------------------
create table if not exists public.character_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('news', 'announcement', 'request')),
  title text not null check (char_length(btrim(title)) between 1 and 60),
  body text null check (body is null or char_length(body) between 1 and 240),
  target_route text not null check (target_route ~ '^/[^\[\]\s]{0,199}$'),
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  dismissed_at timestamptz,
  cancelled_at timestamptz
);

create index if not exists character_notices_active_idx
  on public.character_notices (user_id, created_at)
  where dismissed_at is null and cancelled_at is null;

create index if not exists character_notices_created_idx
  on public.character_notices (created_at desc);

alter table public.character_notices enable row level security;
revoke all on public.character_notices from public, anon, authenticated;
grant all on public.character_notices to service_role;

comment on table public.character_notices is
  'Yöneticinin kullanıcının karakterine gönderdiği haber/duyuru/istek notları. Uygulama yalnız açık (dismissed/cancelled/expired olmayan) kayıtları RPC ile görür.';

-- ---------------------------------------------------------------------------
-- 3. Kullanıcı RPC'leri
-- ---------------------------------------------------------------------------
create or replace function public.get_my_character_notices()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', n.id,
        'kind', n.kind,
        'title', n.title,
        'body', n.body,
        'target_route', n.target_route,
        'created_at', n.created_at,
        'expires_at', n.expires_at
      )
      order by n.created_at asc
    ),
    '[]'::jsonb
  )
  into v_items
  from (
    select c.id, c.kind, c.title, c.body, c.target_route, c.created_at, c.expires_at
    from public.character_notices c
    where c.user_id = v_uid
      and c.dismissed_at is null
      and c.cancelled_at is null
      and c.expires_at > now()
    order by c.created_at asc
    limit 3
  ) n;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.get_my_character_notices() from public, anon;
grant execute on function public.get_my_character_notices() to authenticated;

create or replace function public.dismiss_character_notice(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  -- Yalnız kullanıcının kendi açık bildirimi kapanır; zaten kapalıysa
  -- sessizce false döner (çağrı tekrar denense zararsız).
  update public.character_notices
     set dismissed_at = now()
   where id = p_id
     and user_id = v_uid
     and dismissed_at is null
     and cancelled_at is null
  returning id into v_id;

  return jsonb_build_object('dismissed', v_id is not null);
end;
$$;

revoke all on function public.dismiss_character_notice(uuid) from public, anon;
grant execute on function public.dismiss_character_notice(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Yönetici RPC'leri
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_character_notices(
  p_user_id uuid default null,
  p_status text default null,
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('users.view');

  if v_status is not null and v_status not in ('active', 'dismissed', 'cancelled', 'expired') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  with src as (
    select
      c.*,
      p.username,
      case
        when c.cancelled_at is not null then 'cancelled'
        when c.dismissed_at is not null then 'dismissed'
        when c.expires_at <= now() then 'expired'
        else 'active'
      end as state
    from public.character_notices c
    left join public.profiles p on p.id = c.user_id
    where (p_user_id is null or c.user_id = p_user_id)
      and (v_search is null or p.username ilike '%' || v_search || '%')
  ), filtered as (
    select * from src where v_status is null or state = v_status
  )
  select count(*)::int into v_total from filtered;

  with src as (
    select
      c.*,
      p.username,
      case
        when c.cancelled_at is not null then 'cancelled'
        when c.dismissed_at is not null then 'dismissed'
        when c.expires_at <= now() then 'expired'
        else 'active'
      end as state
    from public.character_notices c
    left join public.profiles p on p.id = c.user_id
    where (p_user_id is null or c.user_id = p_user_id)
      and (v_search is null or p.username ilike '%' || v_search || '%')
  ), filtered as (
    select * from src where v_status is null or state = v_status
  ), page as (
    select * from filtered order by created_at desc limit v_limit offset v_offset
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'user_id', user_id,
        'username', username,
        'kind', kind,
        'title', title,
        'body', body,
        'target_route', target_route,
        'status', state,
        'created_by', created_by,
        'created_at', created_at,
        'expires_at', expires_at,
        'dismissed_at', dismissed_at,
        'cancelled_at', cancelled_at
      )
      order by created_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from page;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset
  );
end;
$$;

revoke all on function public.admin_list_character_notices(uuid, text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_character_notices(uuid, text, text, integer, integer) to authenticated;

create or replace function public.admin_send_character_notice(
  p_user_id uuid,
  p_kind text,
  p_title text,
  p_body text default null,
  p_target_route text default null,
  p_expires_days integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_body text := nullif(btrim(replace(coalesce(p_body, ''), E'\r\n', E'\n')), '');
  v_route text := btrim(coalesce(p_target_route, ''));
  v_days integer := coalesce(p_expires_days, 30);
  v_active integer;
  v_id uuid;
  v_expires timestamptz;
  v_username text;
begin
  perform public.admin_require('users.manage');

  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;
  if v_kind not in ('news', 'announcement', 'request') then
    raise exception 'invalid_notice_kind' using errcode = '22023';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    raise exception 'invalid_notice_title' using errcode = '22023';
  end if;
  if v_body is not null and char_length(v_body) > 240 then
    raise exception 'invalid_notice_body' using errcode = '22023';
  end if;
  if v_route !~ '^/[^\[\]\s]{0,199}$' then
    raise exception 'invalid_target_route' using errcode = '22023';
  end if;
  if v_days < 1 or v_days > 90 then
    raise exception 'invalid_expires_days' using errcode = '22023';
  end if;

  select username into v_username from public.profiles where id = p_user_id;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  select count(*)::int into v_active
  from public.character_notices
  where user_id = p_user_id
    and dismissed_at is null
    and cancelled_at is null
    and expires_at > now();
  if v_active >= 5 then
    raise exception 'notice_limit_reached' using errcode = '23514';
  end if;

  v_expires := now() + make_interval(days => v_days);

  insert into public.character_notices (
    user_id, kind, title, body, target_route, created_by, expires_at
  )
  values (
    p_user_id, v_kind, v_title, v_body, v_route, v_uid, v_expires
  )
  returning id into v_id;

  perform public.admin_log(
    'character_notice_sent',
    'character_notices',
    v_id::text,
    null,
    jsonb_build_object(
      'user_id', p_user_id,
      'username', v_username,
      'kind', v_kind,
      'title', v_title,
      'target_route', v_route,
      'expires_at', v_expires
    ),
    null
  );

  return jsonb_build_object(
    'id', v_id,
    'user_id', p_user_id,
    'username', v_username,
    'kind', v_kind,
    'title', v_title,
    'body', v_body,
    'target_route', v_route,
    'status', 'active',
    'created_by', v_uid,
    'created_at', now(),
    'expires_at', v_expires
  );
end;
$$;

revoke all on function public.admin_send_character_notice(uuid, text, text, text, text, integer) from public, anon;
grant execute on function public.admin_send_character_notice(uuid, text, text, text, text, integer) to authenticated;

create or replace function public.admin_cancel_character_notice(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.character_notices;
  v_now timestamptz := now();
begin
  perform public.admin_require('users.manage');

  if p_id is null then
    raise exception 'notice_not_found' using errcode = 'P0002';
  end if;

  select * into v_row from public.character_notices where id = p_id for update;
  if not found then
    raise exception 'notice_not_found' using errcode = 'P0002';
  end if;
  if v_row.cancelled_at is not null or v_row.dismissed_at is not null then
    raise exception 'notice_not_active' using errcode = '22023';
  end if;

  update public.character_notices
     set cancelled_at = v_now
   where id = p_id;

  perform public.admin_log(
    'character_notice_cancelled',
    'character_notices',
    p_id::text,
    jsonb_build_object('title', v_row.title, 'kind', v_row.kind, 'user_id', v_row.user_id),
    jsonb_build_object('cancelled_at', v_now),
    null
  );

  return jsonb_build_object('id', p_id, 'status', 'cancelled', 'cancelled_at', v_now);
end;
$$;

revoke all on function public.admin_cancel_character_notice(uuid) from public, anon;
grant execute on function public.admin_cancel_character_notice(uuid) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270303000000', 'character_banner_and_notices')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
