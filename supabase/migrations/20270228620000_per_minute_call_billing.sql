-- =============================================================================
-- Görüşmede dakika başı PEŞİN ücretlendirme
-- =============================================================================
--
-- Eski davranış: coin yalnızca görüşme sonunda, saniye üzerinden
-- (fiyat × saniye + 59) / 60 formülüyle topluca düşüyordu. Ekrandaki "canlı
-- bakiye" ise sunucudan bağımsız, tam dakikalar tahmin edilerek hesaplanıyordu;
-- bu yüzden 1:01'de kullanıcı 2. dakikanın kesildiğini görmüyordu.
--
-- Yeni davranış (ürün kararı):
--   • Görüşme başladığı anda 1. dakikanın coini düşer.
--   • Her dakika sınırında (60 sn, 120 sn, ...) içinde bulunulan dakikanın
--     coini düşer. Ne kadar dakika içine girildiyse o kadar coin kesilir.
--   • Dakika ortasında aranı bitiren kullanıcı iade almaz; dakika baştan
--     ödenmiştir.
--   • Bakiye sıradaki dakikaya yetmiyorsa kesinti yapılmaz, borç/eksi bakiye
--     yazılmaz ve görüşme sınırda durur (istemci coin mağazasına yönlendirir).
--   • Kazanç ve komisyon her dakika büyür; karşı tarafın bekleyen bakiyesi
--     dakika dakika artar. Kazanç bildirimi ilk dakika satırında bir kez gelir.
--
-- Veri modeli: görüşme başına TEK call_charges / earnings_ledger /
-- commission_ledger satırı kalır (30+ rapor fonksiyonunun 1:1 varsayımı
-- korunur). Dakika bazlı denetleme izi coin_ledger'daki değişmez satırlardır:
--     idempotency_key = 'call:<charge_id>:min:<dakika>:bonus|purchased'
-- Bunun için para tablolarındaki değişmezlik tetikleyicisine tek, dar bir
-- istisna eklenir: yalnızca bill fonksiyonlarının yaktığı app.call_billing_tick
-- bayrağıyla ve yalnızca ayrıcalıklı rolle, YALNIZCA artan yönlü güncelleme.
-- Azaltma, kimlik sütunu değişikliği ve silme her koşulda reddedilmeye devam
-- eder. İstemci anahtarları bu tablolarda UPDATE yetkisine sahip değildir.
--
-- Ayrıca doğrulama toleransı 2 dakikadan 30 saniyeye düşürülür: heartbeat'ler
-- 10 saniyede bir geldiği için, doğrulanmamış süre için artık birden fazla
-- dakika yazılmıyordu.

-- ---------------------------------------------------------------------------
-- 1) Değişmezlik tetikleyicisi: sadece-artan görüşme tick'i istisnası
-- ---------------------------------------------------------------------------
create or replace function public.prevent_financial_mutation()
 returns trigger
 language plpgsql
as $$
begin
  if coalesce(current_setting('app.erasure', true), '') = 'on'
     and current_user in ('postgres', 'supabase_admin') then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  -- Dakika ücretlendirmesi: özet satırlar görüşme ilerledikçe büyüyebilir.
  -- Koşul her tabloda (a) kimlik/imal sütunlarının birebir aynı, (b) para
  -- sütunlarının hiç azalmamış olmasıdır. DELETE için istisna yoktur.
  --
  -- NOT: Tek bir bileşik IF içinde farklı tabloların sütunlarına bakmak
  -- paylaşımlı tetikleyicide "record new has no field" hatası verir; her
  -- tablo kendi alt bloğunda kontrol edilir.
  if tg_op = 'UPDATE'
     and coalesce(current_setting('app.call_billing_tick', true), '') = 'on'
     and current_user in ('postgres', 'supabase_admin') then

    if tg_table_name = 'call_charges' then
      if new.id = old.id
         and new.call_id = old.call_id
         and new.caller_id = old.caller_id
         and new.callee_id = old.callee_id
         and new.price_per_minute = old.price_per_minute
         and new.commission_rate_bps is not distinct from old.commission_rate_bps
         and new.usd_per_coin_micros is not distinct from old.usd_per_coin_micros
         and new.created_at = old.created_at
         and new.billed_seconds >= old.billed_seconds
         and new.computed_coins >= old.computed_coins
         and new.charged_coins >= old.charged_coins
         and new.shortfall_coins >= old.shortfall_coins
         and new.bonus_coins_spent >= old.bonus_coins_spent
         and new.purchased_coins_spent >= old.purchased_coins_spent then
        return new;
      end if;
    elsif tg_table_name = 'earnings_ledger' then
      if new.id = old.id
         and new.user_id = old.user_id
         and new.call_charge_id = old.call_charge_id
         and new.entry_type = old.entry_type
         and new.currency = old.currency
         and new.created_at = old.created_at
         and new.commission_rate_bps is not distinct from old.commission_rate_bps
         and new.usd_per_coin_micros is not distinct from old.usd_per_coin_micros
         and (new.status = old.status
              or (old.status = 'pending_configuration' and new.status = 'pending'))
         and new.gross_coins >= old.gross_coins
         and coalesce(new.commission_coins, 0) >= coalesce(old.commission_coins, 0)
         and coalesce(new.net_coins, 0) >= coalesce(old.net_coins, 0)
         and coalesce(new.gross_minor, 0) >= coalesce(old.gross_minor, 0)
         and coalesce(new.commission_minor, 0) >= coalesce(old.commission_minor, 0)
         and coalesce(new.net_minor, 0) >= coalesce(old.net_minor, 0) then
        return new;
      end if;
    elsif tg_table_name = 'commission_ledger' then
      if new.id = old.id
         and new.call_charge_id = old.call_charge_id
         and new.callee_id = old.callee_id
         and new.currency = old.currency
         and new.created_at = old.created_at
         and new.commission_rate_bps is not distinct from old.commission_rate_bps
         and (new.status = old.status
              or (old.status = 'pending_configuration' and new.status = 'accrued'))
         and new.gross_coins >= old.gross_coins
         and coalesce(new.commission_coins, 0) >= coalesce(old.commission_coins, 0)
         and coalesce(new.gross_minor, 0) >= coalesce(old.gross_minor, 0)
         and coalesce(new.commission_minor, 0) >= coalesce(old.commission_minor, 0) then
        return new;
      end if;
    end if;
  end if;

  raise exception 'immutable_financial_record';
end;
$$;

-- ---------------------------------------------------------------------------
-- 2) Tek dakikanın peşin tahsilatı (idempotent)
-- ---------------------------------------------------------------------------
-- coin_ledger'da dakika başına bir (veya bonus+purchased iki) değişmez satır
-- üretir, call_charges / earnings_ledger / commission_ledger özetlerini bir
-- dakika büyütür. Dakika ödenemiyorsa false döner ve hiçbir şey yazılmaz.
create or replace function public.charge_call_minute(p_call_id uuid, p_minute_no integer)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_call public.calls;
  v_charge public.call_charges;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_price bigint;
  v_rate smallint;
  v_fx bigint;
  v_billed_minutes integer;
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
  if p_minute_no is null or p_minute_no < 1 then
    raise exception 'invalid_minute_number' using errcode = '22023';
  end if;

  -- Görüşme satırı kilitlenir: arayan (10 sn) ve aranan (30 sn) heartbeat'leri
  -- aynı dakikaya aynı anda dokunamaz.
  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;

  -- Ücretlendirmesi hiç başlamamış (yanıtlanmamış) görüşme için coin düşmez.
  if v_call.billing_started_at is null then
    return false;
  end if;

  v_price := v_call.price_per_minute::bigint;

  select * into v_charge
  from public.call_charges
  where call_id = p_call_id;

  v_billed_minutes := coalesce(floor(v_charge.billed_seconds / 60)::integer, 0);

  if v_billed_minutes >= p_minute_no then
    return true;                        -- bu dakika zaten ödenmiş
  end if;

  if p_minute_no > v_billed_minutes + 1 then
    return false;                       -- sıralı ilerlenir, dakika atlanmaz
  end if;

  perform public.ensure_finance_accounts(v_call.caller_id);

  select * into v_wallet
  from public.coin_wallets
  where user_id = v_call.caller_id
  for update;

  -- Peşin model: dakika ödenemiyorsa görüşme sınırda durur, borç yazılmaz.
  if coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0) < v_price then
    return false;
  end if;

  select * into v_settings
  from public.finance_settings
  where id = 1;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(coalesce(v_wallet.bonus_coins, 0), 0), v_price), 0);
    v_purchased_used := v_price - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(coalesce(v_wallet.purchased_coins, 0), 0), v_price), 0);
    v_bonus_used := v_price - v_purchased_used;
  end if;

  -- Komisyon oranı ve coin/USD kuru İlk dakikada belirlenip call_charges
  -- satırına dondurulur; sonraki dakikalar aynı değerlerle büyür. Böylece
  -- ayarlar görüşme ortasında değişse bile kazanç satırı tutarlı kalır ve
  -- net + komisyon = gross kontrolü bozulmaz.
  if v_charge.id is null then
    v_rate := public.commission_rate_at(coalesce(v_call.answered_at, v_call.created_at));
    v_fx := v_settings.usd_per_coin_micros;
  else
    v_rate := v_charge.commission_rate_bps;
    v_fx := v_charge.usd_per_coin_micros;
  end if;

  if v_rate is null or v_fx is null then
    v_earnings_status := 'pending_configuration';
    v_commission_status := 'pending_configuration';
  else
    v_commission_coins := ((v_price * v_rate) + 5000) / 10000;
    v_net_coins := v_price - v_commission_coins;
    v_gross_minor := ((v_price * v_fx) + 5000) / 10000;
    v_commission_minor := ((v_gross_minor * v_rate) + 5000) / 10000;
    v_net_minor := v_gross_minor - v_commission_minor;
    v_earnings_status := 'pending';
    v_commission_status := 'accrued';
  end if;

  -- Aşağıdaki üç özet satır güncellemesi için sadece-artan izin yakılır.
  perform set_config('app.call_billing_tick', 'on', true);

  if v_charge.id is null then
    insert into public.call_charges (
      call_id, caller_id, callee_id, price_per_minute, billed_seconds,
      computed_coins, charged_coins, shortfall_coins,
      bonus_coins_spent, purchased_coins_spent,
      commission_rate_bps, usd_per_coin_micros, earnings_status
    )
    values (
      v_call.id, v_call.caller_id, v_call.callee_id, v_call.price_per_minute,
      p_minute_no * 60, v_price::integer, v_price::integer, 0,
      v_bonus_used::integer, v_purchased_used::integer,
      v_rate, v_fx, v_earnings_status
    )
    on conflict (call_id) do nothing
    returning * into v_charge;

    if v_charge.id is null then
      select * into v_charge from public.call_charges where call_id = p_call_id;
    end if;
  else
    update public.call_charges
    set
      billed_seconds = p_minute_no * 60,
      computed_coins = computed_coins + v_price::integer,
      charged_coins = charged_coins + v_price::integer,
      bonus_coins_spent = bonus_coins_spent + v_bonus_used::integer,
      purchased_coins_spent = purchased_coins_spent + v_purchased_used::integer,
      earnings_status = case
        when earnings_status = 'not_applicable' then v_earnings_status
        else earnings_status
      end
    where id = v_charge.id
    returning * into v_charge;
  end if;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_charge.id,
      'call:' || v_charge.id::text || ':min:' || p_minute_no::text || ':bonus'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_charge.id,
      'call:' || v_charge.id::text || ':min:' || p_minute_no::text || ':purchased'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins - v_purchased_used,
    bonus_coins = bonus_coins - v_bonus_used,
    spent_coins = spent_coins + v_price,
    updated_at = now()
  where user_id = v_call.caller_id;

  -- Kazanç: ilk dakika satırı INSERT (bildirimi tetikler), sonrakiler büyüme.
  insert into public.earnings_ledger (
    user_id, call_charge_id, entry_type, gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor, status
  )
  values (
    v_call.callee_id, v_charge.id, 'call_earning', v_price::integer,
    v_commission_coins::integer, v_net_coins::integer,
    v_rate, v_fx,
    v_gross_minor, v_commission_minor, v_net_minor, v_earnings_status
  )
  on conflict (call_charge_id) do nothing;

  if not found then
    -- Para hesabı yapılabilen görüşmelerde kazanç dakika dakika büyür; oran ya
    -- kur tanımsızsa yalnızca brüt coin büyür, para sütunları NULL kalır
    -- (net + komisyon = gross kontrolü bozulmaz).
    update public.earnings_ledger
    set
      gross_coins = gross_coins + v_price::integer,
      commission_coins = case
        when v_commission_coins is null then commission_coins
        else coalesce(commission_coins, 0) + v_commission_coins::integer
      end,
      net_coins = case
        when v_net_coins is null then net_coins
        else coalesce(net_coins, 0) + v_net_coins::integer
      end,
      gross_minor = case
        when v_gross_minor is null then gross_minor
        else coalesce(gross_minor, 0) + v_gross_minor
      end,
      commission_minor = case
        when v_commission_minor is null then commission_minor
        else coalesce(commission_minor, 0) + v_commission_minor
      end,
      net_minor = case
        when v_net_minor is null then net_minor
        else coalesce(net_minor, 0) + v_net_minor
      end
    where call_charge_id = v_charge.id;
  end if;

  insert into public.commission_ledger (
    call_charge_id, callee_id, gross_coins, commission_coins,
    commission_rate_bps, gross_minor, commission_minor, status
  )
  values (
    v_charge.id, v_call.callee_id, v_price::integer, v_commission_coins::integer,
    v_rate, v_gross_minor, v_commission_minor, v_commission_status
  )
  on conflict (call_charge_id) do nothing;

  if not found then
    update public.commission_ledger
    set
      gross_coins = gross_coins + v_price::integer,
      commission_coins = case
        when v_commission_coins is null then commission_coins
        else coalesce(commission_coins, 0) + v_commission_coins::integer
      end,
      gross_minor = case
        when v_gross_minor is null then gross_minor
        else coalesce(gross_minor, 0) + v_gross_minor
      end,
      commission_minor = case
        when v_commission_minor is null then commission_minor
        else coalesce(commission_minor, 0) + v_commission_minor
      end
    where call_charge_id = v_charge.id;
  end if;

  if v_earnings_status = 'pending' then
    perform public.ensure_finance_accounts(v_call.callee_id);

    update public.earnings_wallets
    set
      pending_minor = pending_minor + coalesce(v_net_minor, 0),
      updated_at = now()
    where user_id = v_call.callee_id;
  end if;

  update public.calls
  set
    charged_coins = v_charge.charged_coins::integer,
    billed_seconds = greatest(billed_seconds, v_charge.billed_seconds),
    call_charge_id = v_charge.id
  where id = v_call.id;

  perform set_config('app.call_billing_tick', 'off', true);

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Dakikaların topluca yürütülmesi (tick + settle ortak girişi)
-- ---------------------------------------------------------------------------
create or replace function public.bill_call_minutes(p_call_id uuid, p_target_minutes integer)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_from integer := 0;
  v_billed integer := 0;
  v_minute integer;
begin
  select coalesce(floor(max(billed_seconds) / 60)::integer, 0)
  into v_from
  from public.call_charges
  where call_id = p_call_id;

  if p_target_minutes is not null and p_target_minutes > v_from then
    for v_minute in (v_from + 1)..p_target_minutes loop
      exit when not public.charge_call_minute(p_call_id, v_minute);
    end loop;
  end if;

  select coalesce(floor(max(billed_seconds) / 60)::integer, 0)
  into v_billed
  from public.call_charges
  where call_id = p_call_id;

  return v_billed;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) Heartbeat: damgalar + vadisi gelen dakikaları tahsil eder
-- ---------------------------------------------------------------------------
-- İmza genişlediği için (yeni dönüş sütunları) önce eski sürüm düşürülür;
-- PostgREST sözleşmesinin ilk dört sütunu birebir korunur.
drop function if exists public.record_call_billing_heartbeat(uuid);

create or replace function public.record_call_billing_heartbeat(p_call_id uuid)
 returns table(
   call_id uuid,
   started_at timestamp with time zone,
   last_verified_at timestamp with time zone,
   elapsed_seconds integer,
   billed_minutes integer,
   charged_coins bigint,
   price_per_minute smallint,
   balance_total bigint,
   paid_until_seconds integer,
   next_minute_payable boolean
 )
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_call public.calls;
  v_charge public.call_charges;
  v_wallet public.coin_wallets;
  v_balance bigint;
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

  elapsed_seconds := greatest(
    0,
    floor(extract(epoch from (now() - v_call.billing_started_at)))::integer
  );

  -- İçinde bulunulan dakikanın bedeli peşindir: 0–59 sn → 1, 60–119 sn → 2.
  billed_minutes := public.bill_call_minutes(
    p_call_id,
    floor(elapsed_seconds / 60)::integer + 1
  );

  select * into v_charge
  from public.call_charges cc
  where cc.call_id = p_call_id;
  perform public.ensure_finance_accounts(v_call.caller_id);
  select * into v_wallet from public.coin_wallets where user_id = v_call.caller_id;
  v_balance := coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0);

  call_id := v_call.id;
  started_at := v_call.billing_started_at;
  last_verified_at := v_call.billing_last_verified_at;
  price_per_minute := v_call.price_per_minute;
  charged_coins := coalesce(v_charge.charged_coins, 0)::bigint;
  balance_total := v_balance;
  paid_until_seconds := greatest(0, billed_minutes * 60 - elapsed_seconds);
  next_minute_payable := v_balance >= v_call.price_per_minute::bigint;

  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) Settle: kalan dakikaları tamamlar, iade yapmaz
-- ---------------------------------------------------------------------------
create or replace function public.settle_call_charges(p_call_id uuid, p_billed_seconds integer)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_call public.calls;
  v_charge public.call_charges;
  v_target integer;
begin
  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;

  -- Görüşme hiç yanıtlanmadıysa / ücretlendirme başlamadıysa coin düşmez.
  if v_call.billing_started_at is null then
    return;
  end if;

  v_target := floor(greatest(coalesce(p_billed_seconds, 0), 0) / 60)::integer + 1;

  perform public.bill_call_minutes(p_call_id, v_target);

  select * into v_charge from public.call_charges where call_id = p_call_id;

  -- Özet, ödenen dakikayla hizalanır: billed_seconds = ücretlendirilen süre.
  update public.calls
  set
    charged_coins = coalesce(v_charge.charged_coins, 0)::integer,
    billed_seconds = coalesce(v_charge.billed_seconds, 0),
    call_charge_id = v_charge.id
  where id = p_call_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6) Finalize: gerçek süre duration'a, ödenen dakika billed'e yazılır
-- ---------------------------------------------------------------------------
create or replace function public.finalize_accepted_call(p_call_id uuid, p_reason public.call_end_reason)
 returns calls
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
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
  -- Bakiye bitip sınırda durdurulan görüşme de aynı kapıdan geçer.
  if p_reason not in ('completed', 'connection_lost', 'failed', 'insufficient_balance') then
    raise exception 'invalid_reason';
  end if;

  v_started := v_call.billing_started_at;

  if v_started is null then
    v_seconds := 0;
    v_status := 'unbilled';
  else
    -- Doğrulanmamış süre payı 30 saniye: heartbeat 10 saniyede bir geldiği
    -- için bu, doğrulanmış anın en fazla bir dakika ötesine geçmez.
    v_effective_end := least(
      now(),
      coalesce(v_call.billing_last_verified_at, v_started) + interval '30 seconds'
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

-- ---------------------------------------------------------------------------
-- 7) end_call: bakiye nedeni artık kabul ediliyor
-- ---------------------------------------------------------------------------
create or replace function public.end_call(p_call_id uuid, p_reason text default 'completed')
 returns calls
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_reason not in ('completed', 'connection_lost', 'failed', 'insufficient_balance') then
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

-- ---------------------------------------------------------------------------
-- 8) get_call_billing: tahmin değil, gerçekten kesilmiş bakiye
-- ---------------------------------------------------------------------------
-- estimated_charge artık görüşme boyunca GERÇKTEN düşülen toplamdir;
-- remaining_seconds ödemesi yapılmış dakikanın bitişi + bakiyenin yeteceği
-- dakikalar toplamıdır; insufficient sıradaki dakikanın ödenemeyeceğini söyler.
drop function if exists public.get_call_billing(uuid);

create or replace function public.get_call_billing(p_call_id uuid)
 returns table(
   call_id uuid,
   billing_status public.call_billing_status,
   billing_started_at timestamp with time zone,
   elapsed_seconds integer,
   is_caller boolean,
   price_per_minute smallint,
   balance_total bigint,
   balance_purchased bigint,
   balance_bonus bigint,
   estimated_charge bigint,
   remaining_seconds bigint,
   low_balance boolean,
   billed_minutes integer,
   next_minute_payable boolean,
   insufficient boolean
 )
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
  v_charge public.call_charges;
  v_is_caller boolean;
  v_balance bigint;
  v_purchased bigint;
  v_bonus bigint;
  v_elapsed integer;
  v_minutes integer := 0;
  v_price bigint;
  v_affordable bigint := 0;
  v_remaining bigint;
  v_payable boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_call from public.calls where id = p_call_id;
  if not found or (v_call.caller_id <> v_uid and v_call.callee_id <> v_uid) then
    raise exception 'forbidden';
  end if;

  select * into v_charge
  from public.call_charges cc
  where cc.call_id = p_call_id;

  v_is_caller := v_call.caller_id = v_uid;
  v_price := v_call.price_per_minute::bigint;
  v_minutes := coalesce(floor(v_charge.billed_seconds / 60)::integer, 0);
  v_elapsed := greatest(
    0,
    floor(extract(epoch from (now() - coalesce(v_call.billing_started_at, now()))))::integer
  );

  if v_is_caller then
    select cw.total_coins, cw.purchased_coins, cw.bonus_coins
    into v_balance, v_purchased, v_bonus
    from public.coin_wallets cw
    where cw.user_id = v_uid;

    v_balance := coalesce(v_balance, 0);
    v_payable := v_balance >= v_price;
    v_affordable := floor(v_balance / v_price);

    -- Ödenen dakikanın bitişi + bakiyenin karşılayacağı dakikalar.
    v_remaining := greatest(0, (v_minutes + v_affordable) * 60 - v_elapsed);
  else
    v_payable := true;
    v_remaining := null;
  end if;

  return query
  select
    v_call.id,
    v_call.billing_status,
    v_call.billing_started_at,
    v_elapsed,
    v_is_caller,
    v_call.price_per_minute,
    case when v_is_caller then v_balance else null::bigint end,
    v_purchased,
    v_bonus,
    coalesce(v_charge.charged_coins, 0)::bigint,
    v_remaining,
    case
      when not v_is_caller then false
      when not v_payable then true
      else coalesce(v_remaining <= 30, false)
    end,
    v_minutes,
    v_payable,
    case when v_is_caller then not v_payable else false end;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9) Yönetici akışı: her dakikayı değil, ilk dakikayı göster
-- ---------------------------------------------------------------------------
-- coin_ledger dakika başına satır içerir (denetleme izi); olay akışında yalnızca
-- görüşmenin ilk coin harcaması görünür. Eski ':spend:' anahtarlı satırlar
-- etkilenmez.
create or replace function public.finance_events_on_coin()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_evt text;
  v_sev text := 'info';
  v_title text;
  v_call_id uuid;
  v_payload jsonb;
begin
  if new.entry_type::text = 'call_spend'
     and split_part(coalesce(new.idempotency_key, ''), ':', 3) = 'min'
     and split_part(coalesce(new.idempotency_key, ''), ':', 4) <> '1' then
    return new;
  end if;

  case new.entry_type::text
    when 'purchase' then v_evt := 'coin_purchase'; v_sev := 'success'; v_title := 'Coin yüklendi (satın alma)';
    when 'bonus' then v_evt := 'coin_bonus'; v_title := 'Bonus coin tanımlandı';
    when 'call_spend' then v_evt := 'coin_spend_call'; v_title := 'Görüşme dakikası coin harcaması';
    when 'gift_spend' then v_evt := 'coin_spend_gift'; v_title := 'Hediye coin harcaması';
    when 'frame_purchase' then v_evt := 'coin_spend_frame'; v_title := 'Çerçeve coin harcaması';
    when 'private_photo_purchase' then v_evt := 'coin_spend_private_photo'; v_title := 'Özel fotoğraf coin harcaması';
    when 'private_photo_sale' then v_evt := 'coin_earned_private_photo'; v_sev := 'success'; v_title := 'Özel fotoğraf satış kazancı';
    when 'refund' then v_evt := 'coin_refund'; v_sev := 'warning'; v_title := 'Coin iadesi';
    when 'admin_adjustment' then v_evt := 'coin_admin_adjustment'; v_sev := 'warning'; v_title := 'Yönetici coin düzeltmesi';
    when 'task_reward' then v_evt := 'coin_task_reward'; v_title := 'Görev ödülü coin';
    when 'referral_reward' then v_evt := 'coin_referral_reward'; v_title := 'Davet ödülü coin';
    when 'welcome_bonus' then v_evt := 'coin_welcome_bonus'; v_title := 'Hoş geldin bonusu';
    when 'identity_reward' then v_evt := 'coin_identity_reward'; v_title := 'Kimlik doğrulama ödülü';
    when 'star_reward' then v_evt := 'coin_star_reward'; v_title := 'Yıldız ödülü coin';
    else v_evt := 'coin_' || new.entry_type::text; v_title := 'Coin hareketi';
  end case;

  if new.call_charge_id is not null then
    select call_id into v_call_id from public.call_charges where id = new.call_charge_id;
  end if;

  v_payload := jsonb_build_object(
    'entry_type', new.entry_type, 'coin_kind', new.coin_kind, 'delta', new.delta,
    'balance_after', new.balance_after, 'payment_id', new.payment_id,
    'call_charge_id', new.call_charge_id, 'call_id', v_call_id,
    'gift_transaction_id', new.gift_transaction_id, 'private_photo_id', new.private_photo_id,
    'task_reward_id', new.task_reward_id, 'referral_reward_id', new.referral_reward_id,
    'minute_key', new.idempotency_key
  );

  perform public.finance_emit_event(
    v_evt, v_sev, new.user_id, null, 'coin_ledger', new.id::text,
    null, null, new.delta, null, null, new.status::text, v_title, v_payload
  );
  return new;
end;
$$;

-- call_charges satırı artık görüşmenin BAŞINDA oluştuğu için başlık düzeltilir;
-- tetikleyici yalnızca AFTER INSERT çalıştığı için (a) güncellemede hiç olay
-- üretmez ve (b) eski saniye bazlı modelde kapanışta yazılan olayı korumak
-- amacıyla yalnızca gerçek dakika satırlarında (billed_seconds = 60) olay yazar.
create or replace function public.finance_events_on_call_charge()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
begin
  if new.billed_seconds <> 60 then
    return new;
  end if;

  perform public.finance_emit_event(
    'call_settled', case when new.shortfall_coins > 0 then 'warning' else 'success' end,
    new.caller_id, new.callee_id, 'call_charges', new.id::text,
    null, null, -new.charged_coins, null, null, new.earnings_status::text,
    'Görüşme ücretlendirmesi başladı (dakika başı peşin)',
    jsonb_build_object(
      'call_id', new.call_id, 'billed_seconds', new.billed_seconds, 'computed_coins', new.computed_coins,
      'charged_coins', new.charged_coins, 'shortfall_coins', new.shortfall_coins,
      'bonus_coins_spent', new.bonus_coins_spent, 'purchased_coins_spent', new.purchased_coins_spent,
      'price_per_minute', new.price_per_minute, 'commission_rate_bps', new.commission_rate_bps,
      'usd_per_coin_micros', new.usd_per_coin_micros
    )
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10) Yetkiler: yeni primitifler iç fonksiyondur
-- ---------------------------------------------------------------------------
revoke all on function public.charge_call_minute(uuid, integer) from public, anon, authenticated;
revoke all on function public.bill_call_minutes(uuid, integer) from public, anon, authenticated;
grant execute on function public.charge_call_minute(uuid, integer) to service_role;
grant execute on function public.bill_call_minutes(uuid, integer) to service_role;

revoke all on function public.record_call_billing_heartbeat(uuid) from public;
grant execute on function public.record_call_billing_heartbeat(uuid) to service_role;

revoke all on function public.get_call_billing(uuid) from public;
grant execute on function public.get_call_billing(uuid) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270228620000', 'per_minute_call_billing')
on conflict (version) do nothing;
