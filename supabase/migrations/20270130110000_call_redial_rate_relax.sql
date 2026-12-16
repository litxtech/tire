-- ---------------------------------------------------------------------------
-- Yeniden arama ve hız sınırı düzeltmesi:
--   1) Arayanın hâlâ çalan kendi giden araması varsa yeni arama öncesi iptal
--      edilir; cevapsız/çalan aramadan sonra "zaten etkin görüşme var" hatası
--      yerine yeniden arama yapılabilir.
--   2) Aynı kişiye 15 saniyelik sert kilit yerine 5 dakikada 3 arama hakkı
--      tanınır; toplam sınır 10 dakikada 12 aramaya gevşetilir.
-- ---------------------------------------------------------------------------

begin;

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

  -- Arayanın önceki cevapsız giden araması hâlâ çalıyorsa kapatılır; böylece
  -- cevapsız aramadan hemen sonra tekrar aramak caller_busy'ye takılmaz.
  update public.calls
  set status = 'cancelled', ended_at = now(), end_reason = 'caller_cancelled'
  where caller_id = v_uid
    and status = 'ringing';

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

  -- Hız sınırı: aynı kişi 5 dakikada en fazla 3 kez aranabilir; toplamda
  -- 10 dakikada en fazla 12 arama denemesi yapılabilir.
  if (
    select count(*)
    from public.calls
    where caller_id = v_uid
      and callee_id = p_callee_id
      and created_at > now() - interval '5 minutes'
  ) >= 3 then
    raise exception 'rate_limited';
  end if;

  if (
    select count(*)
    from public.calls
    where caller_id = v_uid
      and created_at > now() - interval '10 minutes'
  ) >= 12 then
    raise exception 'rate_limited';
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

revoke all on function public.create_call(uuid) from public, anon;
grant execute on function public.create_call(uuid) to authenticated;

commit;
