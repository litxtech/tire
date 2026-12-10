begin;

-- Cüzdanlar kullanıcı oluşturulduğunda açılır; mevcut hesaplar da geri doldurulur.
create or replace function public.ensure_finance_accounts(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then
    return;
  end if;

  insert into public.coin_wallets (user_id) values (p_user_id)
  on conflict (user_id) do nothing;

  insert into public.earnings_wallets (user_id) values (p_user_id)
  on conflict (user_id) do nothing;
end;
$$;

create or replace function public.handle_new_finance_accounts()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.ensure_finance_accounts(new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_finance_accounts on auth.users;
create trigger on_auth_user_finance_accounts
after insert on auth.users
for each row execute function public.handle_new_finance_accounts();

insert into public.coin_wallets (user_id)
select id from auth.users
on conflict (user_id) do nothing;

insert into public.earnings_wallets (user_id)
select id from auth.users
on conflict (user_id) do nothing;

-- Bir kullanıcının harcanabilir toplam coini. Rezervasyon yerine güvenli
-- harcama yetkilendirmesi için kullanılır; çağrı kabulünde bakiye doğrulanır.
create or replace function public.wallet_available_coins(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_total bigint;
begin
  perform public.ensure_finance_accounts(p_user_id);
  select cw.purchased_coins + cw.bonus_coins
  into v_total
  from public.coin_wallets cw
  where cw.user_id = p_user_id;
  return coalesce(v_total, 0);
end;
$$;

-- Saniye bazlı ücret: ceil(dakika ücreti * saniye / 60).
-- Tüm sistemde tek yuvarlama kuralı budur; kayan nokta kullanılmaz.
-- Örnek: 50 coin/dk * 150 sn = 125 coin.
-- Tahsilat bakiyeyle sınırlıdır; oluşan fark shortfall_coins olarak kaydedilir.
create or replace function public.settle_call_charges(p_call_id uuid, p_billed_seconds integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.calls;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_charge public.call_charges;
  v_computed bigint;
  v_charged bigint;
  v_available bigint;
  v_shortfall bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_commission_coins bigint;
  v_net_coins bigint;
  v_gross_minor bigint;
  v_commission_minor bigint;
  v_net_minor bigint;
  v_earnings_status public.earnings_status := 'not_applicable';
  v_commission_status public.commission_status := 'pending_configuration';
begin
  if p_billed_seconds is null or p_billed_seconds <= 0 then
    return;
  end if;

  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;

  if exists (select 1 from public.call_charges where call_id = p_call_id) then
    return;
  end if;

  select * into v_settings
  from public.finance_settings
  where id = 1;

  v_computed := ((v_call.price_per_minute::bigint * p_billed_seconds) + 59) / 60;

  perform public.ensure_finance_accounts(v_call.caller_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_call.caller_id
  for update;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  v_charged := least(v_computed, v_available);
  v_shortfall := v_computed - v_charged;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := least(v_wallet.bonus_coins, v_charged);
    v_purchased_used := v_charged - v_bonus_used;
  else
    v_purchased_used := least(v_wallet.purchased_coins, v_charged);
    v_bonus_used := v_charged - v_purchased_used;
  end if;

  if v_charged > 0 then
    if v_settings.commission_rate_bps is null then
      v_earnings_status := 'pending_configuration';
      v_commission_status := 'pending_configuration';
    else
      v_commission_coins := (
        (v_charged * v_settings.commission_rate_bps) + 5000
      ) / 10000;
      v_net_coins := v_charged - v_commission_coins;

      if v_settings.usd_per_coin_micros is null then
        v_earnings_status := 'pending_configuration';
        v_commission_status := 'pending_configuration';
      else
        v_gross_minor := (
          (v_charged * v_settings.usd_per_coin_micros) + 5000
        ) / 10000;
        v_commission_minor := (
          (v_gross_minor * v_settings.commission_rate_bps) + 5000
        ) / 10000;
        v_net_minor := v_gross_minor - v_commission_minor;
        v_earnings_status := 'pending';
        v_commission_status := 'accrued';
      end if;
    end if;
  end if;

  insert into public.call_charges (
    call_id, caller_id, callee_id, price_per_minute, billed_seconds,
    computed_coins, charged_coins, shortfall_coins,
    bonus_coins_spent, purchased_coins_spent,
    commission_rate_bps, usd_per_coin_micros, earnings_status
  )
  values (
    v_call.id, v_call.caller_id, v_call.callee_id, v_call.price_per_minute,
    p_billed_seconds, v_computed::integer, v_charged::integer, v_shortfall::integer,
    v_bonus_used::integer, v_purchased_used::integer,
    v_settings.commission_rate_bps, v_settings.usd_per_coin_micros, v_earnings_status
  )
  returning * into v_charge;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_charge.id, 'call:' || v_charge.id::text || ':spend:bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_charge.id, 'call:' || v_charge.id::text || ':spend:purchased'
    );
  end if;

  if v_charged > 0 then
    update public.coin_wallets
    set
      purchased_coins = purchased_coins - v_purchased_used,
      bonus_coins = bonus_coins - v_bonus_used,
      spent_coins = spent_coins + v_charged,
      updated_at = now()
    where user_id = v_call.caller_id;

    insert into public.earnings_ledger (
      user_id, call_charge_id, entry_type, gross_coins, commission_coins, net_coins,
      commission_rate_bps, usd_per_coin_micros,
      gross_minor, commission_minor, net_minor, status
    )
    values (
      v_call.callee_id, v_charge.id, 'call_earning', v_charged,
      v_commission_coins, v_net_coins,
      v_settings.commission_rate_bps, v_settings.usd_per_coin_micros,
      v_gross_minor, v_commission_minor, v_net_minor, v_earnings_status
    );

    insert into public.commission_ledger (
      call_charge_id, callee_id, gross_coins, commission_coins,
      commission_rate_bps, gross_minor, commission_minor, status
    )
    values (
      v_charge.id, v_call.callee_id, v_charged, v_commission_coins,
      v_settings.commission_rate_bps, v_gross_minor, v_commission_minor,
      v_commission_status
    );

    if v_earnings_status = 'pending' then
      perform public.ensure_finance_accounts(v_call.callee_id);
      update public.earnings_wallets
      set
        pending_minor = pending_minor + coalesce(v_net_minor, 0),
        updated_at = now()
      where user_id = v_call.callee_id;
    end if;
  end if;

  update public.calls
  set charged_coins = v_charged::integer, call_charge_id = v_charge.id
  where id = v_call.id;
end;
$$;

-- Kabul edilmiş çağrıyı tek işlemde kapatır. Faturalama yalnızca
-- LiveKit'te iki katılımcı da doğrulandıktan sonra başlar; kalp atışı
-- 2 dakikadan eskiyse süre son doğrulanan ana kadar sınırlanır.
create or replace function public.finalize_accepted_call(
  p_call_id uuid,
  p_reason public.call_end_reason
)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.calls;
  v_started timestamptz;
  v_effective_end timestamptz;
  v_seconds integer := 0;
  v_status public.call_billing_status;
begin
  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.status <> 'accepted' then
    raise exception 'invalid_call_state';
  end if;
  if p_reason not in ('completed', 'connection_lost', 'failed') then
    raise exception 'invalid_reason';
  end if;

  v_started := v_call.billing_started_at;

  if v_started is null then
    v_seconds := 0;
    v_status := 'unbilled';
  else
    v_effective_end := least(
      now(),
      coalesce(v_call.billing_last_verified_at, v_started) + interval '2 minutes'
    );
    v_seconds := greatest(
      0,
      floor(extract(epoch from (v_effective_end - v_started)))::integer
    );
    v_status := 'settled';
  end if;

  update public.calls
  set
    status = 'ended',
    ended_at = now(),
    end_reason = p_reason,
    duration_seconds = v_seconds,
    billed_seconds = v_seconds,
    billing_status = v_status
  where id = p_call_id
  returning * into v_call;

  if v_started is not null then
    perform public.settle_call_charges(v_call.id, v_seconds);
    select * into v_call from public.calls where id = p_call_id;
  end if;

  return v_call;
end;
$$;

-- Çağrı başlatma: mevcut güvenlik kontrollerine ek olarak arayanın
-- en az bir dakikalık bakiyesi olmalıdır. Coins çağrı başlamadan düşülmez.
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

  if public.wallet_available_coins(v_uid) < v_price then
    raise exception 'insufficient_balance';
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

-- Kabul anında bakiye yeniden doğrulanır. Yetersizse çağrı ücret
-- alınmadan reddedilmiş sayılır.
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
    select 1
    from public.calls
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

  if public.wallet_available_coins(v_call.caller_id) < v_call.price_per_minute then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'insufficient_balance'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  update public.calls
  set
    status = 'accepted',
    answered_at = now(),
    billing_status = 'not_started',
    billing_started_at = null,
    billing_last_verified_at = null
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

  select * into v_call from public.calls where id = p_call_id;
  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.caller_id <> v_uid and v_call.callee_id <> v_uid then
    raise exception 'forbidden';
  end if;

  return public.finalize_accepted_call(p_call_id, p_reason::public.call_end_reason);
end;
$$;

-- Uygulama açılışında/öne gelişinde yarım kalan çağrıları temizler.
-- Kabul edilmiş ama LiveKit doğrulaması başlamamış çağrı ücretlendirilmez.
-- Doğrulama kalp atışı eskiyse faturalama son doğrulanan ana kadar sınırlanır.
create or replace function public.close_stale_calls()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  for v_id in
    select id
    from public.calls
    where status = 'ringing'
      and created_at < now() - interval '45 seconds'
      and (caller_id = v_uid or callee_id = v_uid)
    for update
  loop
    update public.calls
    set status = 'timeout', ended_at = now(), end_reason = 'timeout'
    where id = v_id;
  end loop;

  for v_id in
    select id
    from public.calls
    where status = 'accepted'
      and (caller_id = v_uid or callee_id = v_uid)
      and (
        (billing_started_at is null and answered_at < now() - interval '2 minutes')
        or (
          billing_started_at is not null
          and coalesce(billing_last_verified_at, billing_started_at) < now() - interval '2 minutes'
        )
        or answered_at < now() - interval '6 hours'
      )
    for update
  loop
    perform public.finalize_accepted_call(v_id, 'connection_lost');
  end loop;
end;
$$;

-- Yalnızca Cloudflare Worker, LiveKit'te iki katılımcıyı doğruladıktan sonra
-- service_role ile çağırır. İstemci bu fonksiyonu doğrudan çalıştıramaz.
create or replace function public.record_call_billing_heartbeat(p_call_id uuid)
returns table (
  call_id uuid,
  started_at timestamptz,
  last_verified_at timestamptz,
  elapsed_seconds integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.calls;
begin
  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.status <> 'accepted' or v_call.answered_at is null then
    raise exception 'invalid_call_state';
  end if;

  update public.calls c
  set
    billing_started_at = coalesce(c.billing_started_at, now()),
    billing_last_verified_at = now(),
    billing_status = 'active'
  where c.id = p_call_id
  returning * into v_call;

  call_id := v_call.id;
  started_at := v_call.billing_started_at;
  last_verified_at := v_call.billing_last_verified_at;
  elapsed_seconds := greatest(
    0,
    floor(extract(epoch from (now() - v_call.billing_started_at)))::integer
  );
  return next;
end;
$$;

-- Çağrı sırasında bakiye ve kalan süre tahmini. Cüzdan alanları yalnızca
-- arayana döner; aranan taraf yalnızca süre bilgisini görür.
create or replace function public.get_call_billing(p_call_id uuid)
returns table (
  call_id uuid,
  billing_status public.call_billing_status,
  billing_started_at timestamptz,
  elapsed_seconds integer,
  is_caller boolean,
  price_per_minute smallint,
  balance_total bigint,
  balance_purchased bigint,
  balance_bonus bigint,
  estimated_charge bigint,
  remaining_seconds bigint,
  low_balance boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
  v_is_caller boolean;
  v_balance bigint;
  v_purchased bigint;
  v_bonus bigint;
  v_elapsed integer;
  v_remaining bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_call from public.calls where id = p_call_id;
  if not found or (v_call.caller_id <> v_uid and v_call.callee_id <> v_uid) then
    raise exception 'forbidden';
  end if;

  v_is_caller := v_call.caller_id = v_uid;
  v_elapsed := greatest(
    0,
    floor(extract(epoch from (now() - coalesce(v_call.billing_started_at, now()))))::integer
  );

  if v_is_caller then
    select cw.total_coins, cw.purchased_coins, cw.bonus_coins
    into v_balance, v_purchased, v_bonus
    from public.coin_wallets cw
    where cw.user_id = v_uid;

    v_remaining := greatest(
      0,
      floor((v_balance * 60) / v_call.price_per_minute) - v_elapsed
    );
  end if;

  return query
  select
    v_call.id,
    v_call.billing_status,
    v_call.billing_started_at,
    v_elapsed,
    v_is_caller,
    v_call.price_per_minute,
    v_balance,
    v_purchased,
    v_bonus,
    case
      when v_call.billing_started_at is null then 0
      else ((v_call.price_per_minute::bigint * v_elapsed) + 59) / 60
    end,
    v_remaining,
    coalesce(v_remaining <= 30, false);
end;
$$;

-- Ödeme kaydı yalnızca sunucu (service_role) tarafından oluşturulur.
create or replace function public.create_payment_record(
  p_user_id uuid,
  p_package_id uuid,
  p_provider text,
  p_idempotency_key text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_package public.coin_packages;
  v_payment public.payments;
begin
  if p_user_id is null or p_package_id is null then
    raise exception 'invalid_payment';
  end if;
  if p_provider is null or char_length(trim(p_provider)) < 1 then
    raise exception 'invalid_payment';
  end if;
  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'invalid_payment';
  end if;

  select * into v_package
  from public.coin_packages
  where id = p_package_id and active;

  if not found then
    raise exception 'package_unavailable';
  end if;

  insert into public.payments (
    user_id, package_id, provider, amount_minor, currency,
    base_coins, bonus_coins, idempotency_key
  )
  values (
    p_user_id, v_package.id, trim(p_provider), v_package.price_minor, v_package.currency,
    v_package.base_coins, v_package.bonus_coins, trim(p_idempotency_key)
  )
  on conflict (user_id, idempotency_key) do nothing
  returning * into v_payment;

  if v_payment.id is null then
    select * into v_payment
    from public.payments
    where user_id = p_user_id and idempotency_key = trim(p_idempotency_key);
  end if;

  return v_payment;
end;
$$;

-- İmzalı sağlayıcı webhook'u doğrulandıktan sonra çağrılır. Aynı ödeme
-- ikinci kez işlenirse coin tekrar eklenmez.
create or replace function public.apply_payment_capture(
  p_payment_id uuid,
  p_provider_payment_id text,
  p_amount_minor integer
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_wallet public.coin_wallets;
begin
  if p_provider_payment_id is null or char_length(trim(p_provider_payment_id)) < 1 then
    raise exception 'invalid_payment';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'invalid_payment';
  end if;

  if v_payment.status = 'paid' then
    if v_payment.provider_payment_id is distinct from trim(p_provider_payment_id) then
      raise exception 'payment_mismatch';
    end if;
    return v_payment;
  end if;
  if v_payment.status = 'refunded' then
    raise exception 'payment_refunded';
  end if;
  if v_payment.status not in ('pending', 'requires_action') then
    raise exception 'invalid_payment_state';
  end if;
  if p_amount_minor is null or p_amount_minor <> v_payment.amount_minor then
    raise exception 'payment_amount_mismatch';
  end if;
  if exists (
    select 1 from public.payments
    where provider = v_payment.provider
      and provider_payment_id = trim(p_provider_payment_id)
      and id <> v_payment.id
  ) then
    raise exception 'duplicate_provider_payment';
  end if;

  update public.payments
  set
    status = 'paid',
    provider_payment_id = trim(p_provider_payment_id),
    paid_at = now(),
    failure_code = null
  where id = v_payment.id
  returning * into v_payment;

  perform public.ensure_finance_accounts(v_payment.user_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_payment.user_id
  for update;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, payment_id, idempotency_key
  )
  values (
    v_payment.user_id, 'purchase', 'purchased', v_payment.base_coins,
    v_wallet.purchased_coins, v_wallet.purchased_coins + v_payment.base_coins,
    'completed', v_payment.id, 'payment:' || v_payment.id::text || ':purchase'
  );

  if v_payment.bonus_coins > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'bonus', 'bonus', v_payment.bonus_coins,
      v_wallet.bonus_coins, v_wallet.bonus_coins + v_payment.bonus_coins,
      'completed', v_payment.id, 'payment:' || v_payment.id::text || ':bonus'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins + v_payment.base_coins,
    bonus_coins = bonus_coins + v_payment.bonus_coins,
    updated_at = now()
  where user_id = v_payment.user_id;

  return v_payment;
end;
$$;

create or replace function public.apply_payment_failure(
  p_payment_id uuid,
  p_failure_code text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'invalid_payment';
  end if;
  if v_payment.status in ('paid', 'refunded', 'cancelled', 'failed') then
    return v_payment;
  end if;

  update public.payments
  set status = 'failed', failure_code = nullif(trim(p_failure_code), '')
  where id = p_payment_id
  returning * into v_payment;

  return v_payment;
end;
$$;

create or replace function public.cancel_payment(p_payment_id uuid)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'invalid_payment';
  end if;
  if v_payment.status in ('paid', 'refunded', 'cancelled', 'failed') then
    return v_payment;
  end if;

  update public.payments
  set status = 'cancelled'
  where id = p_payment_id
  returning * into v_payment;

  return v_payment;
end;
$$;

-- Tam iade: kazanılmış coinler harcanmışsa otomatik iade reddedilir.
-- Hiçbir bakiye negatife düşürülmez; iade yeni ters kayıtlarla yapılır.
create or replace function public.refund_payment(
  p_payment_id uuid,
  p_provider_refund_id text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_wallet public.coin_wallets;
  v_existing public.payment_refunds;
begin
  if p_provider_refund_id is null or char_length(trim(p_provider_refund_id)) < 1 then
    raise exception 'invalid_refund';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'invalid_payment';
  end if;

  select * into v_existing
  from public.payment_refunds
  where provider = v_payment.provider
    and provider_refund_id = trim(p_provider_refund_id);

  if found then
    return v_payment;
  end if;

  if v_payment.status = 'refunded' then
    return v_payment;
  end if;
  if v_payment.status <> 'paid' then
    raise exception 'invalid_payment_state';
  end if;

  perform public.ensure_finance_accounts(v_payment.user_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_payment.user_id
  for update;

  if v_wallet.purchased_coins < v_payment.base_coins
     or v_wallet.bonus_coins < v_payment.bonus_coins then
    raise exception 'insufficient_coin_balance';
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, payment_id, idempotency_key
  )
  values (
    v_payment.user_id, 'refund', 'purchased', -v_payment.base_coins,
    v_wallet.purchased_coins, v_wallet.purchased_coins - v_payment.base_coins,
    'completed', v_payment.id, 'refund:' || trim(p_provider_refund_id) || ':purchase'
  );

  if v_payment.bonus_coins > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'refund', 'bonus', -v_payment.bonus_coins,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_payment.bonus_coins,
      'completed', v_payment.id, 'refund:' || trim(p_provider_refund_id) || ':bonus'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins - v_payment.base_coins,
    bonus_coins = bonus_coins - v_payment.bonus_coins,
    updated_at = now()
  where user_id = v_payment.user_id;

  insert into public.payment_refunds (
    payment_id, provider, provider_refund_id, amount_minor
  )
  values (
    v_payment.id, v_payment.provider, trim(p_provider_refund_id), v_payment.amount_minor
  );

  update public.payments
  set status = 'refunded', refunded_at = now()
  where id = v_payment.id
  returning * into v_payment;

  return v_payment;
end;
$$;

-- Webhook tekrar koruması: aynı sağlayıcı olayı yalnızca bir kez işlenir.
create or replace function public.record_payment_event(
  p_provider text,
  p_event_id text,
  p_payment_id uuid,
  p_event_type text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.payment_events (provider, event_id, payment_id, event_type)
  values (trim(p_provider), trim(p_event_id), p_payment_id, nullif(trim(p_event_type), ''))
  on conflict (provider, event_id) do nothing;

  return found;
end;
$$;

-- Admin coin düzeltmesi gerçek ledger kaydı üretir; istemci bakiyesi değiştiremez.
create or replace function public.admin_adjust_coin_wallet(
  p_user_id uuid,
  p_purchased_delta bigint,
  p_bonus_delta bigint,
  p_reason text,
  p_idempotency_key text default null
)
returns public.coin_wallets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_wallet public.coin_wallets;
  v_key text;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_user_id is null then
    raise exception 'invalid_adjustment';
  end if;
  if coalesce(p_purchased_delta, 0) = 0 and coalesce(p_bonus_delta, 0) = 0 then
    raise exception 'invalid_adjustment';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'invalid_adjustment';
  end if;

  perform public.ensure_finance_accounts(p_user_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = p_user_id
  for update;

  if v_wallet.purchased_coins + coalesce(p_purchased_delta, 0) < 0
     or v_wallet.bonus_coins + coalesce(p_bonus_delta, 0) < 0 then
    raise exception 'insufficient_coin_balance';
  end if;

  v_key := coalesce(
    nullif(trim(p_idempotency_key), ''),
    'admin:' || gen_random_uuid()::text
  );

  if coalesce(p_purchased_delta, 0) <> 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, idempotency_key
    )
    values (
      p_user_id, 'admin_adjustment', 'purchased', p_purchased_delta,
      v_wallet.purchased_coins, v_wallet.purchased_coins + p_purchased_delta,
      'completed', v_key || ':purchased'
    );
  end if;

  if coalesce(p_bonus_delta, 0) <> 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, idempotency_key
    )
    values (
      p_user_id, 'admin_adjustment', 'bonus', p_bonus_delta,
      v_wallet.bonus_coins, v_wallet.bonus_coins + p_bonus_delta,
      'completed', v_key || ':bonus'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins + coalesce(p_purchased_delta, 0),
    bonus_coins = bonus_coins + coalesce(p_bonus_delta, 0),
    updated_at = now()
  where user_id = p_user_id
  returning * into v_wallet;

  return v_wallet;
end;
$$;

-- Komisyon/kur yönetici tarafından tanımlandığında yalnızca yeni çağrılara
-- uygulanır; geçmiş call_charges/earnings snapshotları değiştirilmez.
create or replace function public.set_finance_settings(
  p_commission_rate_bps smallint,
  p_usd_per_coin_micros bigint,
  p_bonus_spend_first boolean default true
)
returns public.finance_settings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.finance_settings;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_commission_rate_bps is not null
     and (p_commission_rate_bps < 0 or p_commission_rate_bps > 10000) then
    raise exception 'invalid_finance_settings';
  end if;
  if p_usd_per_coin_micros is not null and p_usd_per_coin_micros <= 0 then
    raise exception 'invalid_finance_settings';
  end if;

  update public.finance_settings
  set
    commission_rate_bps = p_commission_rate_bps,
    usd_per_coin_micros = p_usd_per_coin_micros,
    bonus_spend_first = coalesce(p_bonus_spend_first, true)
  where id = 1
  returning * into v_settings;

  return v_settings;
end;
$$;

create or replace function public.get_finance_report()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_report jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'settings', (
      select jsonb_build_object(
        'commission_rate_bps', fs.commission_rate_bps,
        'usd_per_coin_micros', fs.usd_per_coin_micros,
        'bonus_spend_first', fs.bonus_spend_first,
        'configured', fs.commission_rate_bps is not null and fs.usd_per_coin_micros is not null
      )
      from public.finance_settings fs where fs.id = 1
    ),
    'payments', (
      select jsonb_build_object(
        'paid_payments', count(*) filter (where p.status in ('paid', 'refunded')),
        'pending_payments', count(*) filter (where p.status in ('pending', 'requires_action')),
        'failed_payments', count(*) filter (where p.status = 'failed'),
        'gross_sales_minor', coalesce(sum(p.amount_minor) filter (where p.status in ('paid', 'refunded')), 0),
        'purchased_coins_sold', coalesce(sum(p.base_coins) filter (where p.status in ('paid', 'refunded')), 0),
        'bonus_coins_distributed', coalesce(sum(p.bonus_coins) filter (where p.status in ('paid', 'refunded')), 0)
      )
      from public.payments p
    ),
    'refunds', (
      select jsonb_build_object(
        'refund_count', count(*),
        'refunded_minor', coalesce(sum(pr.amount_minor), 0)
      )
      from public.payment_refunds pr
    ),
    'coins', jsonb_build_object(
      'spent_coins', (
        select coalesce(sum(cl.delta), 0) * -1
        from public.coin_ledger cl
        where cl.entry_type = 'call_spend'
      ),
      'purchased_balance_total', (
        select coalesce(sum(cw.purchased_coins), 0) from public.coin_wallets cw
      ),
      'bonus_balance_total', (
        select coalesce(sum(cw.bonus_coins), 0) from public.coin_wallets cw
      )
    ),
    'calls', (
      select jsonb_build_object(
        'completed_paid_calls', count(*) filter (where cc.charged_coins > 0),
        'total_billed_seconds', coalesce(sum(cc.billed_seconds), 0),
        'coins_charged', coalesce(sum(cc.charged_coins), 0),
        'shortfall_coins', coalesce(sum(cc.shortfall_coins), 0)
      )
      from public.call_charges cc
    ),
    'earnings', (
      select jsonb_build_object(
        'user_earnings_coins', coalesce(sum(el.net_coins), 0),
        'user_earnings_pending_minor', coalesce((
          select sum(ew.pending_minor) from public.earnings_wallets ew
        ), 0),
        'user_earnings_available_minor', coalesce((
          select sum(ew.available_minor) from public.earnings_wallets ew
        ), 0),
        'six7_commission_coins', coalesce(sum(cm.commission_coins), 0),
        'six7_commission_minor', coalesce(sum(cm.commission_minor), 0),
        'pending_configuration_entries', count(*) filter (where el.status = 'pending_configuration')
      )
      from public.earnings_ledger el
      left join public.commission_ledger cm on cm.call_charge_id = el.call_charge_id
    )
  )
  into v_report;

  return v_report;
end;
$$;

-- İç yardımcılar ve servis fonksiyonları istemciye kapalıdır.
revoke all on function public.ensure_finance_accounts(uuid) from public;
revoke all on function public.handle_new_finance_accounts() from public;
revoke all on function public.wallet_available_coins(uuid) from public;
revoke all on function public.settle_call_charges(uuid, integer) from public;
revoke all on function public.finalize_accepted_call(uuid, public.call_end_reason) from public;
revoke all on function public.record_call_billing_heartbeat(uuid) from public;
revoke all on function public.create_payment_record(uuid, uuid, text, text) from public;
revoke all on function public.apply_payment_capture(uuid, text, integer) from public;
revoke all on function public.apply_payment_failure(uuid, text) from public;
revoke all on function public.cancel_payment(uuid) from public;
revoke all on function public.refund_payment(uuid, text) from public;
revoke all on function public.record_payment_event(text, text, uuid, text) from public;
revoke all on function public.admin_adjust_coin_wallet(uuid, bigint, bigint, text, text) from public;
revoke all on function public.set_finance_settings(smallint, bigint, boolean) from public;
revoke all on function public.get_finance_report() from public;

-- Mevcut müşteri çağrı fonksiyonları.
revoke all on function public.create_call(uuid) from public;
revoke all on function public.respond_call(uuid, boolean) from public;
revoke all on function public.end_call(uuid, text) from public;
revoke all on function public.close_stale_calls() from public;
revoke all on function public.get_call_billing(uuid) from public;

grant execute on function public.create_call(uuid) to authenticated;
grant execute on function public.respond_call(uuid, boolean) to authenticated;
grant execute on function public.end_call(uuid, text) to authenticated;
grant execute on function public.close_stale_calls() to authenticated;
grant execute on function public.get_call_billing(uuid) to authenticated;
grant execute on function public.admin_adjust_coin_wallet(uuid, bigint, bigint, text, text) to authenticated;
grant execute on function public.set_finance_settings(smallint, bigint, boolean) to authenticated;
grant execute on function public.get_finance_report() to authenticated;

-- Worker yalnızca service_role ile faturalama/ödeme yazar.
grant execute on function public.record_call_billing_heartbeat(uuid) to service_role;
grant execute on function public.create_payment_record(uuid, uuid, text, text) to service_role;
grant execute on function public.apply_payment_capture(uuid, text, integer) to service_role;
grant execute on function public.apply_payment_failure(uuid, text) to service_role;
grant execute on function public.cancel_payment(uuid) to service_role;
grant execute on function public.refund_payment(uuid, text) to service_role;
grant execute on function public.record_payment_event(text, text, uuid, text) to service_role;

commit;
