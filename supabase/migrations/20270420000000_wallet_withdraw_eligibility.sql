begin;

-- ---------------------------------------------------------------------------
-- 1) Haftalık kazanç serbest bırakma: hafta günü kapısı kaldırıldı.
--
-- Ürün kuralı: kullanıcının toplam kazancı minimum çekim tutarına ($20)
-- ulaştığında ve üyeliği 1 haftayı (kayıttan itibaren 7 gün) doldurduğunda
-- kazancı çekilebilir bakiyeye geçer ve çekim talebi oluşturabilir. Ödeme
-- partisi (payout günü, pazartesi) değişmedi; yalnızca pazartesi kapanış
-- beklenmez — kazanç koşullar sağlandığı anda (cron 30 dk ve talep anında)
-- çekilebilir bakiyeye geçer. Aylık (eski) düzende 72 saat bekleme aynen
-- korunur.
-- ---------------------------------------------------------------------------
create or replace function public.release_matured_earnings_internal(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_settings public.finance_settings;
  v_hold integer;
  v_tz text;
  v_today date;
  v_weekly boolean;
  v_signup date;
  v_total bigint := 0;
  v_offset bigint := 0;
  v_amount bigint;
  v_receivable bigint := 0;
  v_available bigint := 0;
  v_row record;
begin
  select * into v_settings from public.finance_settings where id = 1;
  v_hold := v_settings.earnings_hold_hours;
  v_weekly := v_settings.payout_cadence = 'weekly';

  if not v_weekly and v_hold is null then
    return 0;
  end if;

  v_tz := public.finance_valid_tz(
    coalesce(nullif(trim(v_settings.reporting_timezone), ''), 'Europe/Istanbul'));
  v_today := (now() at time zone v_tz)::date;

  if v_weekly then
    -- Yeni hesap beklemesi: kayıt tarihinden en az 7 gün geçmeli.
    select (p.created_at at time zone v_tz)::date into v_signup
      from public.profiles p
     where p.id = p_user_id;
    if v_signup is null or v_today - v_signup < 7 then
      return 0;
    end if;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  perform 1 from public.earnings_wallets where user_id = p_user_id for update;

  -- Serbest bırakılacak toplam: bu satır için geri alınmış pay düşülür.
  select coalesce(sum(greatest(
           el.net_minor - coalesce((
             select sum(ec.minor_clawed)
             from public.earnings_clawbacks ec
             where ec.earnings_ledger_id = el.id
           ), 0), 0)), 0)
    into v_total
    from public.earnings_ledger el
   where el.user_id = p_user_id
     and el.status = 'pending'
     and el.net_minor is not null
     and el.net_minor > 0
     and (v_weekly or el.created_at <= now() - make_interval(hours => v_hold))
     and not exists (
       select 1 from public.earnings_releases er
       where er.earnings_ledger_id = el.id
     );

  if v_total <= 0 then
    return 0;
  end if;

  select coalesce(available_minor, 0), coalesce(receivable_minor, 0)
    into v_available, v_receivable
    from public.earnings_wallets
   where user_id = p_user_id;

  v_offset := least(v_total, v_receivable);

  -- Eşik: toplam (mevcut çekilebilir + serbest bırakılacak) minimum çekim
  -- tutarının altındaysa hiçbir satır serbest bırakılmaz.
  if v_weekly
     and v_available + (v_total - v_offset) < coalesce(v_settings.min_withdrawal_minor, 0) then
    return 0;
  end if;

  v_total := 0;

  for v_row in
    select el.id, el.net_minor
    from public.earnings_ledger el
    where el.user_id = p_user_id
      and el.status = 'pending'
      and el.net_minor is not null
      and el.net_minor > 0
      and (v_weekly or el.created_at <= now() - make_interval(hours => v_hold))
      and not exists (
        select 1 from public.earnings_releases er
        where er.earnings_ledger_id = el.id
      )
    order by el.created_at
  loop
    -- Bu kazanç satırının geri alınmış payı zaten bekleyen bakiyeden düşüldü;
    -- yalnızca kalan kısım serbest bırakılır.
    select v_row.net_minor - coalesce((
      select sum(ec.minor_clawed)
      from public.earnings_clawbacks ec
      where ec.earnings_ledger_id = v_row.id
    ), 0) into v_amount;

    if v_amount <= 0 then
      continue;
    end if;

    insert into public.earnings_releases (earnings_ledger_id, user_id, amount_minor)
    values (v_row.id, p_user_id, v_amount);
    v_total := v_total + v_amount;
  end loop;

  if v_total = 0 then
    return 0;
  end if;

  v_offset := least(v_total, v_receivable);

  update public.earnings_wallets
  set pending_minor = greatest(pending_minor - v_total, 0),
      available_minor = available_minor + (v_total - v_offset),
      receivable_minor = receivable_minor - v_offset,
      updated_at = now()
  where user_id = p_user_id;

  perform public.notify_finance(
    p_user_id, 'earnings_available',
    jsonb_build_object(
      'amount_minor', v_total - v_offset,
      'released_minor', v_total,
      'offset_minor', v_offset
    )
  );

  return v_total;
end;
$function$;

create or replace function public.release_all_matured_earnings()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_settings public.finance_settings;
  v_tz text;
  v_today date;
  v_weekly boolean;
  v_user uuid;
  v_count integer := 0;
begin
  select * into v_settings from public.finance_settings where id = 1;
  v_weekly := v_settings.payout_cadence = 'weekly';

  v_tz := public.finance_valid_tz(
    coalesce(nullif(trim(v_settings.reporting_timezone), ''), 'Europe/Istanbul'));
  v_today := (now() at time zone v_tz)::date;

  if not v_weekly and v_settings.earnings_hold_hours is null then
    return 0;
  end if;

  for v_user in
    select distinct el.user_id
    from public.earnings_ledger el
    where el.status = 'pending'
      and el.net_minor is not null
      and el.net_minor > 0
      and not exists (
        select 1 from public.earnings_releases er
        where er.earnings_ledger_id = el.id
      )
      and (
        (
          not v_weekly
          and el.created_at <= now() - make_interval(hours => v_settings.earnings_hold_hours)
        )
        or (
          v_weekly
          and exists (
            select 1 from public.profiles p
            where p.id = el.user_id
              and v_today - (p.created_at at time zone v_tz)::date >= 7
          )
        )
      )
  loop
    perform public.release_matured_earnings_internal(v_user);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

revoke all on function public.release_matured_earnings_internal(uuid) from public, anon, authenticated;
grant execute on function public.release_matured_earnings_internal(uuid) to service_role;

revoke all on function public.release_all_matured_earnings() from public, anon, authenticated;
grant execute on function public.release_all_matured_earnings() to service_role;

-- ---------------------------------------------------------------------------
-- 2) Çekim talebi: koşullar sağlanmışsa bekleyen kazanç aynı işlem içinde
--    serbest bırakılır; böylece $20 + 1 hafta üyelik şartı oluştuğu anda
--    talep oluşturulabilir (cron beklemeden).
-- ---------------------------------------------------------------------------
create or replace function public.create_withdrawal_request(
  p_amount_minor integer,
  p_payout_method_id uuid,
  p_client_reference text
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_ref text := btrim(coalesce(p_client_reference, ''));
  v_settings public.finance_settings;
  v_wallet public.earnings_wallets;
  v_method public.payout_methods;
  v_req public.withdrawal_requests;
  v_payload jsonb;
  v_gate record;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('withdrawal:' || v_uid::text, 0));

  if char_length(v_ref) not between 8 and 120 then
    raise exception 'invalid_client_reference';
  end if;

  select * into v_req
  from public.withdrawal_requests
  where user_id = v_uid and client_reference = v_ref;
  if found then
    return v_req;
  end if;

  if exists (
    select 1 from public.withdrawal_requests
    where user_id = v_uid
      and status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'withdrawal_already_open';
  end if;

  perform public.ensure_finance_accounts(v_uid);

  select * into v_settings from public.finance_settings where id = 1;

  if not exists (
    select 1 from public.kyc_verifications
    where user_id = v_uid and status = 'verified'
  ) then
    raise exception 'kyc_required';
  end if;
  if v_settings.payout_provider is null then
    raise exception 'payout_provider_not_configured';
  end if;
  if p_amount_minor is null or p_amount_minor < v_settings.min_withdrawal_minor then
    raise exception 'below_minimum_withdrawal';
  end if;
  if v_settings.max_withdrawal_minor is not null
     and p_amount_minor > v_settings.max_withdrawal_minor then
    raise exception 'above_maximum_withdrawal';
  end if;

  -- Eşik ve 7 günlük üyelik şartı sağlandıysa bekleyen kazançlar çekilebilir
  -- bakiyeye geçirilir; aksi halde dokunulmaz (release_... 0 döner).
  perform public.release_matured_earnings_internal(v_uid);

  select * into v_wallet
  from public.earnings_wallets
  where user_id = v_uid
  for update;

  if not found or v_wallet.available_minor < p_amount_minor then
    raise exception 'insufficient_earnings';
  end if;

  select * into v_method
  from public.payout_methods
  where id = p_payout_method_id and user_id = v_uid and active
  for update;

  if not found then
    raise exception 'payout_method_not_found';
  end if;

  -- Kayıt oluşturulduktan sonra anahtar kapatılmışsa mevcut talep hâlâ
  -- ödenebilir; YENİ kripto talebi ise kabul edilmez.
  if v_method.method = 'crypto' then
    select g.enabled, g.reason into v_gate
    from public.crypto_payout_gate(v_method.bank_country) g;
    if not coalesce(v_gate.enabled, false) then
      if v_gate.reason = 'country_blocked' then
        raise exception 'crypto_country_not_supported';
      end if;
      raise exception 'crypto_payouts_disabled';
    end if;
  end if;

  v_payload := jsonb_build_object(
    'method', v_method.method,
    'account_holder', v_method.account_holder,
    'bank_name', v_method.bank_name,
    'bank_country', v_method.bank_country,
    'currency', v_method.currency,
    -- Ödemenin yapılabilmesi için tam hedef bilgi dondurulur; kullanıcı
    -- sonradan yöntemini silsede/değiştirsede talep kendi kopyasıyla yürür.
    'iban', v_method.iban,
    'iban_masked', case when v_method.iban is not null
      then repeat('*', greatest(char_length(v_method.iban) - 4, 0)) || right(v_method.iban, 4)
      else null end,
    'account_number', v_method.account_number,
    'account_last4', case when v_method.account_number is not null
      then right(v_method.account_number, 4) else null end,
    'bank_address', v_method.bank_address,
    'asset', v_method.asset,
    'network', v_method.network,
    -- Tam adres dondurulur: ödeme günü kullanıcı adresini değiştirse bile
    -- talep edildiği anki hedef kanıt olarak kalır.
    'address', v_method.address,
    'address_masked', public.crypto_address_mask(v_method.address),
    'address_last4', v_method.address_last4,
    -- Serbest ödeme bilgisi talebin oluştuğu andaki haliyle dondurulur.
    'payout_details', v_method.payout_details,
    'note', v_method.note
  );

  update public.earnings_wallets
  set available_minor = available_minor - p_amount_minor,
      in_transaction_minor = in_transaction_minor + p_amount_minor
  where user_id = v_uid;

  insert into public.withdrawal_requests (
    user_id, amount_minor, status, payout_method_id, payout_snapshot,
    client_reference, provider, provider_reference, failure_reason, requested_at
  )
  values (
    v_uid, p_amount_minor, 'pending', v_method.id, v_payload,
    v_ref,
    case when v_method.method = 'crypto'
      then 'Crypto stablecoin (manual)' else v_settings.payout_provider end,
    null, null, now()
  )
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id
  )
  values (v_req.id, v_uid, 'requested', 'pending', v_uid);

  perform public.notify_finance(
    v_uid, 'withdrawal_requested',
    jsonb_build_object('withdrawal_id', v_req.id, 'amount_minor', v_req.amount_minor)
  );

  return v_req;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Kazanç özetine sunucu taraflı çekim uygunluğu bloğu eklenir.
--
-- İstemci hiçbir eşik/uygunluk hesabı yapmaz; hangi mesajın gösterileceğini
-- ve çekim talebinin açık olup olmadığını bu blok belirler:
--   eligible              : talep oluşturulabilir
--   open_request          : açık çekim talebi var
--   below_minimum         : toplam kazanç minimum tutarın altında
--   membership_required   : 1 haftalık üyelik süresi dolmadı
--   awaiting_release      : koşullar tamam, kazanç çekilebilir bakiyeye geçiyor
--   kyc_required          : kimlik doğrulaması gerekli
--   payout_method_required: ödeme hesabı yok
--   provider_unavailable  : ödeme sağlayıcısı tanımlı değil
-- ---------------------------------------------------------------------------
create or replace function public.get_earnings_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_overview jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select jsonb_build_object(
    'wallet', jsonb_build_object(
      'pending_minor', coalesce(w.pending_minor, 0),
      'available_minor', coalesce(w.available_minor, 0),
      'in_transaction_minor', coalesce(w.in_transaction_minor, 0),
      'withdrawn_minor', coalesce(w.withdrawn_minor, 0),
      'currency', 'USD'
    ),
    'totals', jsonb_build_object(
      'gross_minor', coalesce((
        select sum(el.gross_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.status in ('pending', 'available', 'paid')
      ), 0),
      'commission_minor', coalesce((
        select sum(el.commission_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.status in ('pending', 'available', 'paid')
      ), 0),
      'net_minor', coalesce((
        select sum(el.net_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.status in ('pending', 'available', 'paid')
      ), 0),
      'entry_count', (
        select count(*) from public.earnings_ledger el
        where el.user_id = v_uid and el.status in ('pending', 'available', 'paid')
      ),
      'pending_configuration_entries', (
        select count(*) from public.earnings_ledger el
        where el.user_id = v_uid and el.status = 'pending_configuration'
      )
    ),
    'calls', (
      select jsonb_build_object(
        'charged_calls', count(*) filter (where cc.charged_coins > 0),
        'total_billed_seconds', coalesce(sum(cc.billed_seconds) filter (where cc.charged_coins > 0), 0),
        'avg_billed_seconds', coalesce(
          round(avg(cc.billed_seconds) filter (where cc.charged_coins > 0))::integer, 0)
      )
      from public.call_charges cc
      where cc.callee_id = v_uid
    ),
    'stats', jsonb_build_object(
      'today_minor', coalesce((
        select sum(el.net_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.net_minor is not null
          and el.status in ('pending', 'available', 'paid')
          and el.created_at >= date_trunc('day', now())
      ), 0),
      'week_minor', coalesce((
        select sum(el.net_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.net_minor is not null
          and el.status in ('pending', 'available', 'paid')
          and el.created_at >= now() - interval '7 days'
      ), 0),
      'month_minor', coalesce((
        select sum(el.net_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.net_minor is not null
          and el.status in ('pending', 'available', 'paid')
          and el.created_at >= date_trunc('month', now())
      ), 0)
    ),
    'withdrawal', jsonb_build_object(
      'min_minor', fs.min_withdrawal_minor,
      'max_minor', fs.max_withdrawal_minor,
      'hold_hours', fs.earnings_hold_hours,
      'payout_provider_configured', fs.payout_provider is not null,
      'payout_cadence', fs.payout_cadence,
      'payout_weekday', fs.payout_weekday,
      'payout_batch_day', fs.payout_batch_day,
      'next_payout_date', to_char(public.finance_next_payout_date(), 'YYYY-MM-DD')
    ),
    'eligibility', (
      with base as (
        select
          coalesce(w.available_minor, 0)::bigint as available_minor,
          coalesce(w.pending_minor, 0)::bigint as pending_minor,
          coalesce(w.in_transaction_minor, 0)::bigint as in_transaction_minor,
          coalesce(w.receivable_minor, 0)::bigint as receivable_minor,
          fs.min_withdrawal_minor as min_minor,
          (fs.payout_provider is not null) as provider_configured,
          (fs.payout_cadence = 'weekly') as weekly,
          public.finance_valid_tz(
            coalesce(nullif(trim(fs.reporting_timezone), ''), 'Europe/Istanbul')) as tz,
          exists (
            select 1 from public.kyc_verifications kv
            where kv.user_id = v_uid and kv.status = 'verified'
          ) as kyc_verified,
          exists (
            select 1 from public.payout_methods pm
            where pm.user_id = v_uid and pm.active
          ) as has_payout_method,
          exists (
            select 1 from public.withdrawal_requests wr
            where wr.user_id = v_uid
              and wr.status in ('pending', 'under_review', 'approved', 'processing')
          ) as has_open_withdrawal
      ),
      dates as (
        select
          b.*,
          (now() at time zone b.tz)::date as today,
          (
            select (p.created_at at time zone b.tz)::date
            from public.profiles p where p.id = v_uid
          ) as signup
        from base b
      ),
      calc as (
        select
          d.*,
          coalesce(greatest(d.today - d.signup, 0), 0) as membership_days,
          d.available_minor + greatest(d.pending_minor - d.receivable_minor, 0) as total_gate_minor
        from dates d
      )
      select jsonb_build_object(
        'state', case
          when c.has_open_withdrawal then 'open_request'
          when c.available_minor >= c.min_minor
            and c.kyc_verified and c.has_payout_method and c.provider_configured then 'eligible'
          when c.total_gate_minor < c.min_minor then 'below_minimum'
          when c.weekly and (c.signup is null or c.membership_days < 7) then 'membership_required'
          when c.available_minor < c.min_minor then 'awaiting_release'
          when not c.kyc_verified then 'kyc_required'
          when not c.has_payout_method then 'payout_method_required'
          when not c.provider_configured then 'provider_unavailable'
          else 'eligible'
        end,
        'balance_minor', c.available_minor + c.pending_minor + c.in_transaction_minor,
        'available_minor', c.available_minor,
        'min_minor', c.min_minor,
        'remaining_to_min_minor', greatest(c.min_minor - c.total_gate_minor, 0),
        'membership_days', c.membership_days,
        'membership_days_required', 7,
        'membership_days_left', greatest(7 - c.membership_days, 0),
        'has_open_withdrawal', c.has_open_withdrawal,
        'has_payout_method', c.has_payout_method,
        'kyc_verified', c.kyc_verified,
        'payout_provider_configured', c.provider_configured
      )
      from calc c
    ),
    'kyc_status', coalesce(
      (select kv.status from public.kyc_verifications kv where kv.user_id = v_uid),
      'required'
    ),
    'country_code', (
      select p.country_code from public.profiles p where p.id = v_uid
    ),
    'unread_notifications', (
      select count(*) from public.finance_notifications fn
      where fn.user_id = v_uid and fn.read_at is null
    )
  )
  into v_overview
  from public.finance_settings fs
  left join public.earnings_wallets w on w.user_id = v_uid
  where fs.id = 1;

  return v_overview;
end;
$$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270420000000', 'wallet_withdraw_eligibility')
on conflict (version) do update set name = excluded.name;

commit;
