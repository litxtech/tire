begin;

-- ---------------------------------------------------------------------------
-- 1) Seçili kullanıcıların görüşme kayıtları.
--
-- Ürün kuralı: yalnızca admin panelinden açıkça seçilmiş kullanıcıların
-- katıldığı görüşmeler LiveKit Egress ile kaydedilir. Kayıt dosyası özel
-- R2 kovasında (tire-recordings) tutulur; panele erişim yalnızca
-- 'calls.recordings.manage' izniyle verilir ve dosya Worker üzerinden kısa
-- ömürlü imzalı bağlantıyla izlenir/indirilir.
-- ---------------------------------------------------------------------------

-- Kayıt hedefi seçilen kullanıcılar. Satır silinmez; enabled=false yapılarak
-- seçim geri alınır (geçmiş/denetim için kayıt korunur).
create table if not exists public.call_recording_targets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.call_recording_targets is
  'Görüşmeleri kaydedilecek kullanıcılar (admin panelinden seçilir).';

drop trigger if exists set_call_recording_targets_updated_at on public.call_recording_targets;
create trigger set_call_recording_targets_updated_at
  before update on public.call_recording_targets
  for each row execute function public.set_updated_at();

alter table public.call_recording_targets enable row level security;
revoke all on public.call_recording_targets from public, anon, authenticated;
grant select, insert, update, delete on public.call_recording_targets to service_role;

-- Bir görüşme için en fazla bir kayıt kaydı tutulur. Worker başlatma,
-- durdurma ve dosya hazırlama durumlarını bu tablodan yürütür.
create table if not exists public.call_recordings (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null unique references public.calls (id) on delete cascade,
  room_name text not null,
  egress_id text unique,
  status text not null default 'starting'
    check (status in ('starting', 'recording', 'processing', 'ready', 'failed')),
  storage_key text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  error_message text,
  selected_user_ids uuid[] not null default '{}',
  started_at timestamptz,
  ended_at timestamptz,
  ready_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.call_recordings is
  'Seçili kullanıcıların görüşmelerine ait LiveKit Egress kayıt kayıtları.';

create index if not exists call_recordings_room_name_idx
  on public.call_recordings (room_name);
create index if not exists call_recordings_status_idx
  on public.call_recordings (status, updated_at);
create index if not exists call_recordings_created_at_idx
  on public.call_recordings (created_at desc);

drop trigger if exists set_call_recordings_updated_at on public.call_recordings;
create trigger set_call_recordings_updated_at
  before update on public.call_recordings
  for each row execute function public.set_updated_at();

alter table public.call_recordings enable row level security;
revoke all on public.call_recordings from public, anon, authenticated;
grant select, insert, update, delete on public.call_recordings to service_role;

-- ---------------------------------------------------------------------------
-- 2) Yetki: varsayılan olarak yalnız super_admin. Diğer adminlere gerekirse
--    üye izinlerinden tek tek verilebilir.
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values (
  'calls.recordings.manage',
  'Görüşme kaydı seçilecek kullanıcılar, kayıtları görüntüleme ve indirme'
)
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
select r.role::public.admin_role, 'calls.recordings.manage'
from (values ('super_admin')) as r(role)
on conflict (role, permission) do nothing;

-- ---------------------------------------------------------------------------
-- 3) Admin RPC: kullanıcı listesi + kayıt hedefi durumu.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_call_recording_users(
  p_search text default null,
  p_filter text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_raw text := nullif(btrim(coalesce(p_search, '')), '');
  v_search text := nullif(btrim(case when left(coalesce(v_raw, ''), 1) = '@' then right(v_raw, -1) else v_raw end), '');
  v_numq text := case when v_search ~ '^[0-9]{4,12}$' then v_search else null end;
  v_filter text := nullif(lower(btrim(coalesce(p_filter, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('calls.recordings.manage');

  if v_filter is not null and v_filter not in ('all', 'enabled', 'disabled') then
    raise exception 'invalid_filter' using errcode = '22023';
  end if;

  select count(*)
  into v_total
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.call_recording_targets t on t.user_id = p.id
  where (v_search is null
         or p.username ilike '%' || v_search || '%'
         or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) ilike '%' || lower(v_search) || '%'
         or (v_numq is not null and p.public_id like '%' || v_numq || '%')
         or p.id::text ilike '%' || v_search || '%')
    and (v_filter is null or v_filter = 'all'
         or (v_filter = 'enabled' and coalesce(t.enabled, false))
         or (v_filter = 'disabled' and not coalesce(t.enabled, false)));

  select coalesce(
    jsonb_agg(
      to_jsonb(x)
      order by x.recording_enabled desc, x.recording_updated_at desc nulls last, x.created_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      p.id as user_id,
      p.username,
      nullif(btrim(coalesce(p.public_id, '')), '') as public_id,
      nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as full_name,
      p.country_code,
      p.avatar_url,
      pp.status,
      p.created_at,
      coalesce(t.enabled, false) as recording_enabled,
      case when coalesce(t.enabled, false) then t.updated_at else null end as recording_updated_at,
      case when coalesce(t.enabled, false) then t.updated_by else null end as recording_updated_by
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.call_recording_targets t on t.user_id = p.id
    where (v_search is null
           or p.username ilike '%' || v_search || '%'
           or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) ilike '%' || lower(v_search) || '%'
           or (v_numq is not null and p.public_id like '%' || v_numq || '%')
           or p.id::text ilike '%' || v_search || '%')
      and (v_filter is null or v_filter = 'all'
           or (v_filter = 'enabled' and coalesce(t.enabled, false))
           or (v_filter = 'disabled' and not coalesce(t.enabled, false)))
    order by coalesce(t.enabled, false) desc, coalesce(t.updated_at, p.created_at) desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) Admin RPC: bir kullanıcının tüm görüşmeleri + kayıt durumu.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_user_call_recordings(
  p_user_id uuid,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_user jsonb;
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('calls.recordings.manage');

  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'user_id', p.id,
    'username', p.username,
    'public_id', nullif(btrim(coalesce(p.public_id, '')), ''),
    'full_name', nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
    'country_code', p.country_code,
    'avatar_url', p.avatar_url,
    'status', pp.status,
    'recording_enabled', coalesce(t.enabled, false),
    'recording_updated_at', case when coalesce(t.enabled, false) then t.updated_at else null end
  )
  into v_user
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.call_recording_targets t on t.user_id = p.id
  where p.id = p_user_id;

  if v_user is null then
    raise exception 'user_not_found' using errcode = 'P0001';
  end if;

  select count(*)
  into v_total
  from public.calls c
  where c.caller_id = p_user_id or c.callee_id = p_user_id;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      c.id as call_id,
      c.room_name,
      c.status,
      c.created_at,
      c.answered_at,
      c.ended_at,
      c.duration_seconds,
      c.end_reason,
      case when c.caller_id = p_user_id then 'caller' else 'callee' end as user_role,
      c.caller_id,
      cp.username as caller_username,
      c.callee_id,
      ce.username as callee_username,
      r.id as recording_id,
      r.status as recording_status,
      r.file_size_bytes as recording_file_size_bytes,
      r.duration_seconds as recording_duration_seconds,
      r.started_at as recording_started_at,
      r.ended_at as recording_ended_at,
      r.ready_at as recording_ready_at,
      r.error_message as recording_error
    from public.calls c
    left join public.profiles cp on cp.id = c.caller_id
    left join public.profiles ce on ce.id = c.callee_id
    left join public.call_recordings r on r.call_id = c.id
    where c.caller_id = p_user_id or c.callee_id = p_user_id
    order by c.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'user', v_user,
    'rows', v_rows
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) Admin RPC: kullanıcı için kayıt hedefini aç/kapat (gerekçeli + denetim).
-- ---------------------------------------------------------------------------
create or replace function public.admin_toggle_call_recording_user(
  p_user_id uuid,
  p_enabled boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_actor uuid := auth.uid();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_username text;
  v_has_before boolean := false;
  v_before_enabled boolean;
  v_row public.call_recording_targets;
begin
  perform public.admin_require('calls.recordings.manage');

  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;
  if p_enabled is null then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select p.username into v_username from public.profiles p where p.id = p_user_id;
  if v_username is null then
    raise exception 'user_not_found' using errcode = 'P0001';
  end if;

  select true, t.enabled into v_has_before, v_before_enabled
  from public.call_recording_targets t
  where t.user_id = p_user_id;

  if coalesce(v_has_before, false) and v_before_enabled = p_enabled then
    select * into v_row from public.call_recording_targets where user_id = p_user_id;
    return jsonb_build_object(
      'user_id', p_user_id,
      'enabled', v_row.enabled,
      'updated_at', v_row.updated_at,
      'changed', false
    );
  end if;

  insert into public.call_recording_targets (user_id, enabled, updated_by, updated_at)
  values (p_user_id, p_enabled, v_actor, now())
  on conflict (user_id) do update
    set enabled = excluded.enabled,
        updated_by = excluded.updated_by,
        updated_at = now()
  returning * into v_row;

  perform public.admin_log(
    case when p_enabled then 'call.recording.target.enable' else 'call.recording.target.disable' end,
    'profiles',
    p_user_id::text,
    case when coalesce(v_has_before, false) then jsonb_build_object('enabled', v_before_enabled) else null end,
    jsonb_build_object('enabled', p_enabled, 'username', v_username),
    v_reason
  );

  return jsonb_build_object(
    'user_id', p_user_id,
    'enabled', v_row.enabled,
    'updated_at', v_row.updated_at,
    'changed', true
  );
end;
$function$;

revoke all on function public.admin_list_call_recording_users(text, text, integer, integer) from public, anon;
revoke all on function public.admin_list_user_call_recordings(uuid, integer, integer) from public, anon;
revoke all on function public.admin_toggle_call_recording_user(uuid, boolean, text) from public, anon;

grant execute on function public.admin_list_call_recording_users(text, text, integer, integer) to authenticated;
grant execute on function public.admin_list_user_call_recordings(uuid, integer, integer) to authenticated;
grant execute on function public.admin_toggle_call_recording_user(uuid, boolean, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270421000000', 'call_recordings')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
