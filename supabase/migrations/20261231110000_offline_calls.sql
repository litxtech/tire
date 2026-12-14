-- Çevrimdışı kullanıcılar da aranabilir:
--  1) create_call içindeki "son 2 dakikada görüldü" kapısı kaldırıldı.
--  2) Çağrı oluşunca arananın cihazına anlık "gelen arama" push'u kuyruğa girer.
--  3) Çağrı sonlanınca/yanıtlanınca kuyruktaki push iptal edilir; böylece
--     geç gelen bildirim yanlışlıkla çalmaya devam etmez.

begin;

-- ---------------------------------------------------------------------------
-- 1) create_call: presence kapısı olmadan (güncel tanım, finance_functions'tan)
-- ---------------------------------------------------------------------------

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

  if v_uid::text < p_callee_id::text then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
  else
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
  end if;

  update public.calls
  set status = 'timeout', ended_at = now(), end_reason = 'timeout'
  where status = 'ringing'
    and created_at < now() - interval '45 seconds'
    and (
      caller_id in (v_uid, p_callee_id)
      or callee_id in (v_uid, p_callee_id)
    );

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

  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = v_uid or callee_id = v_uid)
  ) then
    raise exception 'caller_busy';
  end if;

  if public.wallet_available_coins(v_uid) < v_price then
    raise exception 'insufficient_balance';
  end if;

  -- Aranan başka bir görüşmedeyse çağrı kurulmaz; arayan "meşgul" görür,
  -- aranan ise "X seni aradı" bildirimi alır. Satır rejected olarak açılır ki
  -- bildirim ve çağrı geçmişi tek işlemde tutarlı olsun.
  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = p_callee_id or callee_id = p_callee_id)
  ) then
    insert into public.calls (
      room_name, caller_id, callee_id, price_per_minute,
      status, ended_at, end_reason
    )
    values (
      'six7_' || replace(gen_random_uuid()::text, '-', ''),
      v_uid,
      p_callee_id,
      v_price,
      'rejected',
      now(),
      'unavailable'
    )
    returning * into v_call;

    return v_call;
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

-- ---------------------------------------------------------------------------
-- 2) Gelen arama push'u
-- ---------------------------------------------------------------------------

create or replace function public.calls_enqueue_push()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_language text;
  v_username text;
  v_avatar text;
begin
  if new.status <> 'ringing' then
    return new;
  end if;

  -- Aranan, arama bildirimlerini kapatmış ya da kayıtlı cihazı yoksa kuyruğa girmez.
  if not coalesce((select calls from public.push_preferences where user_id = new.callee_id), true) then
    return new;
  end if;
  if not exists (
    select 1 from public.push_devices
    where user_id = new.callee_id and not disabled
  ) then
    return new;
  end if;

  select pp.language, pr.username, pr.avatar_url
  into v_language, v_username, v_avatar
  from public.profiles pr
  join public.profiles_private pp on pp.user_id = pr.id
  where pr.id = new.caller_id;

  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  values (
    new.callee_id,
    'incoming_call',
    'call:' || new.id::text,
    jsonb_build_object(
      'title',
        case when v_language = 'tr' then 'Gelen görüntülü arama' else 'Incoming video call' end,
      'body',
        case
          when v_language = 'tr' then '@' || coalesce(v_username, 'Sigo') || ' seni arıyor'
          else '@' || coalesce(v_username, 'Sigo') || ' is calling you'
        end,
      'data', jsonb_build_object(
        'deep_link', '/call/' || new.id::text,
        'type', 'incoming_call',
        'collapse_key', 'call:' || new.id::text,
        'call_id', new.id::text,
        'caller_id', new.caller_id::text,
        'caller_name', coalesce(v_username, ''),
        'caller_avatar', coalesce(v_avatar, '')
      )
    )
  )
  on conflict (dedupe_key) do nothing;

  return new;
end;
$$;

drop trigger if exists calls_enqueue_push on public.calls;
create trigger calls_enqueue_push
after insert on public.calls
for each row execute function public.calls_enqueue_push();

-- Çağrı çalmayı bırakınca bekleyen push gönderilmez.
create or replace function public.calls_cancel_push()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.status = 'ringing' and new.status <> 'ringing' then
    update public.push_queue
    set status = 'skipped', last_error = 'call_not_ringing'
    where dedupe_key = 'call:' || new.id::text
      and status = 'queued';
  end if;
  return new;
end;
$$;

drop trigger if exists calls_cancel_push on public.calls;
create trigger calls_cancel_push
after update of status on public.calls
for each row execute function public.calls_cancel_push();

-- ---------------------------------------------------------------------------
-- "X seni aradı" bildirimi: cevapsız kalan veya meşgul olan aramalar
-- ---------------------------------------------------------------------------

create or replace function public.notifications_on_call()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_missed boolean := false;
  v_language text;
  v_username text;
  v_avatar text;
begin
  if TG_OP = 'INSERT' then
    -- Meşgul aranan için create_call rejected satır açar.
    v_missed := new.status = 'rejected' and new.end_reason = 'unavailable';
  elsif TG_OP = 'UPDATE' then
    v_missed := old.status = 'ringing' and new.status in ('cancelled', 'timeout');
  end if;

  if not v_missed then
    return new;
  end if;
  if public.feed_blocked(new.callee_id, new.caller_id) then
    return new;
  end if;
  if not public.notifications_enabled(new.callee_id, 'missed_call') then
    return new;
  end if;

  insert into public.notifications (
    user_id, kind, actor_id, entity_type, entity_id, data
  )
  values (
    new.callee_id, 'missed_call', new.caller_id, 'call', new.id,
    jsonb_build_object(
      'call_id', new.id,
      'caller_id', new.caller_id,
      'status', new.status
    )
  );

  -- Push yalnızca cihaz varsa ve push tercihi açıksa kuyruğa girer.
  if exists (
    select 1 from public.push_devices
    where user_id = new.callee_id and not disabled
  ) then
    select pp.language, pr.username, pr.avatar_url
    into v_language, v_username, v_avatar
    from public.profiles pr
    join public.profiles_private pp on pp.user_id = pr.id
    where pr.id = new.caller_id;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      new.callee_id,
      'missed_call',
      'call:' || new.id::text || ':missed',
      jsonb_build_object(
        'title',
          case when v_language = 'tr' then 'Cevapsız arama' else 'Missed call' end,
        'body',
          case
            when v_language = 'tr' then '@' || coalesce(v_username, 'Sigo') || ' seni aradı'
            else '@' || coalesce(v_username, 'Sigo') || ' tried to call you'
          end,
        'data', jsonb_build_object(
          'deep_link', '/calls',
          'type', 'missed_call',
          'collapse_key', 'call:' || new.id::text,
          'call_id', new.id::text,
          'caller_id', new.caller_id::text,
          'caller_name', coalesce(v_username, ''),
          'caller_avatar', coalesce(v_avatar, '')
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists calls_notifications on public.calls;
create trigger calls_notifications
after insert or update of status on public.calls
for each row execute function public.notifications_on_call();

-- Tetikleyici fonksiyonları RPC olarak çağrılamaz.
revoke all on function public.calls_enqueue_push() from public, anon, authenticated;
revoke all on function public.calls_cancel_push() from public, anon, authenticated;
revoke all on function public.notifications_on_call() from public, anon, authenticated;

commit;
