begin;

-- 1:1 görüşme yaşam döngüsü. Fiyat yalnızca anlık görüntü olarak saklanır;
-- bu fazda coin düşme/kazanç hesaplama YOKTUR.
do $$ begin
  create type public.call_status as enum ('ringing', 'accepted', 'rejected', 'cancelled', 'timeout', 'ended', 'failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.call_end_reason as enum (
    'completed', 'callee_rejected', 'caller_cancelled', 'timeout',
    'connection_lost', 'failed', 'blocked', 'unavailable'
  );
exception when duplicate_object then null; end $$;

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  room_name text not null unique,
  caller_id uuid not null references auth.users (id) on delete cascade,
  callee_id uuid not null references auth.users (id) on delete cascade,
  status public.call_status not null default 'ringing',
  price_per_minute smallint not null
    constraint calls_price_range check (price_per_minute between 20 and 70),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  end_reason public.call_end_reason,
  duration_seconds integer
    constraint calls_duration_nonnegative check (duration_seconds is null or duration_seconds >= 0),
  constraint calls_distinct_participants check (caller_id <> callee_id),
  constraint calls_room_prefix check (room_name like 'six7\_%'),
  constraint calls_answered_after_created check (answered_at is null or answered_at >= created_at),
  constraint calls_ended_after_created check (ended_at is null or ended_at >= created_at)
);

create index calls_caller_created_idx on public.calls (caller_id, created_at desc);
create index calls_callee_created_idx on public.calls (callee_id, created_at desc);
create index calls_caller_active_idx on public.calls (caller_id) where status in ('ringing', 'accepted');
create index calls_callee_active_idx on public.calls (callee_id) where status in ('ringing', 'accepted');
create index calls_ringing_created_idx on public.calls (created_at) where status = 'ringing';

alter table public.calls enable row level security;
revoke all on public.calls from anon, authenticated;
grant select on public.calls to authenticated;

create policy calls_select_participants
  on public.calls for select to authenticated
  using (
    caller_id = (select auth.uid())
    or callee_id = (select auth.uid())
  );

-- Realtime: yalnızca katılımcılar RLS sayesinde satır görür
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'calls'
     ) then
    alter publication supabase_realtime add table public.calls;
  end if;
end $$;

-- Çağrı başlatma: tarafların uygunluğu, engel, çevrimiçilik ve eşzamanlılık
-- sunucuda doğrulanır. Kilitler yarış koşullarını engeller.
create or replace function public.create_call(p_callee_id uuid)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_price smallint;
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_callee_id is null then
    raise exception 'invalid_call';
  end if;
  if p_callee_id = v_uid then
    raise exception 'self_call';
  end if;

  -- İki kullanıcı için deterministik sırada kilit alınır (deadlock önlenir)
  if v_uid::text < p_callee_id::text then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
  else
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
  end if;

  -- Yanıtlanmayan eski çağrılar yeni çağrıyı kilitlemesin
  update public.calls
  set status = 'timeout', ended_at = now(), end_reason = 'timeout'
  where status = 'ringing'
    and created_at < now() - interval '45 seconds'
    and (
      caller_id in (v_uid, p_callee_id)
      or callee_id in (v_uid, p_callee_id)
    );

  -- Arayan uygunluğu: aktif, 18+, doğrulaması engelli değil
  if not exists (
    select 1
    from public.profiles_private pp
    left join public.age_verifications av on av.user_id = pp.user_id
    where pp.user_id = v_uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) then
    raise exception 'caller_unavailable';
  end if;

  -- Aranan uygunluğu ve anlık fiyatı
  select p.price_per_minute
  into v_price
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.age_verifications av on av.user_id = p.id
  where p.id = p_callee_id
    and pp.status = 'active'
    and pp.birth_date <= (current_date - interval '18 years')::date
    and p.discoverable
    and coalesce(av.status::text, 'declared') not in ('failed', 'restricted');

  if v_price is null then
    raise exception 'callee_unavailable';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_callee_id)
       or (b.blocker_id = p_callee_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  if not exists (
    select 1
    from public.user_presence up
    where up.user_id = p_callee_id
      and up.last_seen_at > now() - interval '2 minutes'
  ) then
    raise exception 'callee_offline';
  end if;

  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = v_uid or callee_id = v_uid)
  ) then
    raise exception 'caller_busy';
  end if;

  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = p_callee_id or callee_id = p_callee_id)
  ) then
    raise exception 'callee_busy';
  end if;

  insert into public.calls (room_name, caller_id, callee_id, price_per_minute)
  values (
    'six7_' || replace(gen_random_uuid()::text, '-', ''),
    v_uid,
    p_callee_id,
    v_price
  )
  returning * into v_call;

  return v_call;
end;
$$;

-- Aranan tarafın kabul/red kararı; yalnızca ilk yanıt kazanır.
create or replace function public.respond_call(p_call_id uuid, p_accept boolean)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_call
  from public.calls
  where id = p_call_id;

  if not found then
    raise exception 'invalid_call';
  end if;

  if v_uid::text < v_call.caller_id::text then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_call.caller_id::text, 7));
  else
    perform pg_advisory_xact_lock(hashtextextended(v_call.caller_id::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
  end if;

  select * into v_call from public.calls where id = p_call_id for update;

  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.callee_id <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_call.status <> 'ringing' then
    raise exception 'invalid_call_state';
  end if;

  if not coalesce(p_accept, false) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'callee_rejected'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_call.caller_id and b.blocked_id = v_call.callee_id)
       or (b.blocker_id = v_call.callee_id and b.blocked_id = v_call.caller_id)
  ) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'blocked'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if exists (
    select 1 from public.calls
    where status = 'accepted'
      and id <> v_call.id
      and (
        caller_id in (v_call.caller_id, v_call.callee_id)
        or callee_id in (v_call.caller_id, v_call.callee_id)
      )
  ) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'unavailable'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if (
    select count(*)
    from public.profiles_private pp
    left join public.age_verifications av on av.user_id = pp.user_id
    where pp.user_id in (v_call.caller_id, v_call.callee_id)
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) < 2 then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'unavailable'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  update public.calls
  set status = 'accepted', answered_at = now()
  where id = p_call_id
  returning * into v_call;

  return v_call;
end;
$$;

create or replace function public.cancel_call(p_call_id uuid)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_call from public.calls where id = p_call_id for update;
  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.caller_id <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_call.status <> 'ringing' then
    raise exception 'invalid_call_state';
  end if;

  update public.calls
  set status = 'cancelled', ended_at = now(), end_reason = 'caller_cancelled'
  where id = p_call_id
  returning * into v_call;

  return v_call;
end;
$$;

create or replace function public.timeout_call(p_call_id uuid)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_call from public.calls where id = p_call_id for update;
  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.caller_id <> v_uid and v_call.callee_id <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_call.status <> 'ringing' then
    raise exception 'invalid_call_state';
  end if;
  if v_call.created_at > now() - interval '45 seconds' then
    raise exception 'invalid_call_state';
  end if;

  update public.calls
  set status = 'timeout', ended_at = now(), end_reason = 'timeout'
  where id = p_call_id
  returning * into v_call;

  return v_call;
end;
$$;

create or replace function public.end_call(p_call_id uuid, p_reason text default 'completed')
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_reason not in ('completed', 'connection_lost', 'failed') then
    raise exception 'invalid_reason';
  end if;

  select * into v_call from public.calls where id = p_call_id for update;
  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.caller_id <> v_uid and v_call.callee_id <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_call.status <> 'accepted' then
    raise exception 'invalid_call_state';
  end if;

  update public.calls
  set
    status = 'ended',
    ended_at = now(),
    end_reason = p_reason::public.call_end_reason,
    duration_seconds = greatest(
      0,
      floor(extract(epoch from (now() - coalesce(v_call.answered_at, v_call.created_at))))::int
    )
  where id = p_call_id
  returning * into v_call;

  return v_call;
end;
$$;

create or replace function public.get_active_call()
returns setof public.calls
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select *
  from public.calls
  where (select auth.uid()) is not null
    and (caller_id = (select auth.uid()) or callee_id = (select auth.uid()))
    and status in ('ringing', 'accepted')
  order by created_at desc
  limit 1;
$$;

-- Uygulama açılışında/öne gelişinde yarım kalan çağrıları temizler
create or replace function public.close_stale_calls()
returns void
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

  update public.calls
  set status = 'timeout', ended_at = now(), end_reason = 'timeout'
  where status = 'ringing'
    and created_at < now() - interval '45 seconds'
    and (caller_id = v_uid or callee_id = v_uid);

  update public.calls
  set
    status = 'ended',
    ended_at = now(),
    end_reason = 'connection_lost',
    duration_seconds = greatest(
      0,
      floor(extract(epoch from (now() - coalesce(answered_at, created_at))))::int
    )
  where status = 'accepted'
    and coalesce(answered_at, created_at) < now() - interval '6 hours'
    and (caller_id = v_uid or callee_id = v_uid);
end;
$$;

revoke all on function public.create_call(uuid) from public;
revoke all on function public.respond_call(uuid, boolean) from public;
revoke all on function public.cancel_call(uuid) from public;
revoke all on function public.timeout_call(uuid) from public;
revoke all on function public.end_call(uuid, text) from public;
revoke all on function public.get_active_call() from public;
revoke all on function public.close_stale_calls() from public;

grant execute on function public.create_call(uuid) to authenticated;
grant execute on function public.respond_call(uuid, boolean) to authenticated;
grant execute on function public.cancel_call(uuid) to authenticated;
grant execute on function public.timeout_call(uuid) to authenticated;
grant execute on function public.end_call(uuid, text) to authenticated;
grant execute on function public.get_active_call() to authenticated;
grant execute on function public.close_stale_calls() to authenticated;

commit;
