begin;

-- FAZ 6 sunucu fonksiyonları. Para ve durum geçişleri yalnızca burada yapılır.
-- Kullanıcı cüzdan bakiyesini veya çekim durumunu doğrudan değiştiremez.

-- IBAN doğrulaması (ISO 13616 mod-97). Boşluklar yok sayılır.
create or replace function public.is_valid_iban(p_iban text)
returns boolean
language plpgsql
immutable
as $$
declare
  v text := upper(regexp_replace(coalesce(p_iban, ''), '\s', '', 'g'));
  v_rearranged text;
  v_char text;
  v_digits text;
  v_mod int := 0;
  i int;
begin
  if v !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' then
    return false;
  end if;
  v_rearranged := substr(v, 5) || substr(v, 1, 4);
  for i in 1..char_length(v_rearranged) loop
    v_char := substr(v_rearranged, i, 1);
    if v_char ~ '[0-9]' then
      v_digits := v_char;
    else
      v_digits := (ascii(v_char) - 55)::text;
    end if;
    v_mod := ((v_mod * (10 ^ char_length(v_digits))::bigint) + v_digits::bigint) % 97;
  end loop;
  return v_mod = 1;
end;
$$;

-- Banka/ödeme yöntemi ekle veya güncelle. IBAN sunucuda doğrulanır.
create or replace function public.upsert_payout_method(
  p_id uuid,
  p_method text,
  p_account_holder text,
  p_bank_name text,
  p_iban text default null,
  p_account_number text default null,
  p_bank_country text default null,
  p_bank_address text default null,
  p_is_default boolean default false
)
returns public.payout_methods
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.payout_methods;
  v_method text := lower(btrim(coalesce(p_method, '')));
  v_holder text := btrim(coalesce(p_account_holder, ''));
  v_bank text := btrim(coalesce(p_bank_name, ''));
  v_country text := upper(btrim(coalesce(p_bank_country, '')));
  v_iban text;
  v_account text;
  v_address text := nullif(btrim(coalesce(p_bank_address, '')), '');
  v_default boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  perform public.ensure_finance_accounts(v_uid);

  if v_method not in ('iban', 'local_transfer') then
    raise exception 'invalid_payout_method';
  end if;
  if char_length(v_holder) not between 2 and 120 then
    raise exception 'invalid_account_holder';
  end if;
  if char_length(v_bank) not between 1 and 120 then
    raise exception 'invalid_bank_name';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_bank_country';
  end if;
  if v_address is not null and char_length(v_address) > 200 then
    raise exception 'invalid_bank_address';
  end if;

  if v_method = 'iban' then
    v_iban := upper(regexp_replace(coalesce(p_iban, ''), '\s', '', 'g'));
    if not public.is_valid_iban(v_iban) then
      raise exception 'invalid_iban';
    end if;
    v_account := null;
  else
    v_account := btrim(coalesce(p_account_number, ''));
    if char_length(v_account) not between 4 and 34 then
      raise exception 'invalid_account_number';
    end if;
    v_iban := null;
  end if;

  if p_id is not null then
    select * into v_row
    from public.payout_methods
    where id = p_id and user_id = v_uid
    for update;
    if not found then
      raise exception 'payout_method_not_found';
    end if;
  end if;

  if coalesce(p_is_default, false) then
    update public.payout_methods
    set is_default = false
    where user_id = v_uid and is_default and (p_id is null or id <> p_id);
  end if;

  if v_row.id is null then
    v_default := coalesce(p_is_default, false)
      or not exists (
        select 1 from public.payout_methods
        where user_id = v_uid and active
      );
    insert into public.payout_methods (
      user_id, method, account_holder, bank_name, iban, account_number,
      bank_country, bank_address, is_default
    )
    values (
      v_uid, v_method, v_holder, v_bank, v_iban, v_account,
      v_country, v_address, v_default
    )
    returning * into v_row;
  else
    v_default := case when coalesce(p_is_default, false) then true else v_row.is_default end;
    update public.payout_methods
    set method = v_method,
        account_holder = v_holder,
        bank_name = v_bank,
        iban = v_iban,
        account_number = v_account,
        bank_country = v_country,
        bank_address = v_address,
        is_default = v_default
    where id = v_row.id
    returning * into v_row;
  end if;

  if v_row.is_default then
    update public.payout_methods
    set is_default = false
    where user_id = v_uid and id <> v_row.id and is_default;
  end if;

  return v_row;
end;
$$;

-- Yöntemi pasifleştirir; geçmiş çekimlerdeki snapshot korunur.
create or replace function public.remove_payout_method(p_id uuid)
returns public.payout_methods
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.payout_methods;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  update public.payout_methods
  set active = false, is_default = false
  where id = p_id and user_id = v_uid and active
  returning * into v_row;
  if not found then
    raise exception 'payout_method_not_found';
  end if;

  if not exists (
    select 1 from public.payout_methods where user_id = v_uid and active and is_default
  ) then
    update public.payout_methods
    set is_default = true
    where id = (
      select id from public.payout_methods
      where user_id = v_uid and active
      order by created_at desc
      limit 1
    );
  end if;

  return v_row;
end;
$$;

-- KYC inceleme talebi. Sağlayıcı entegrasyonu yokken doğrulama yönetici kararıyla
-- yürür; bu bir sağlayıcı doğrulaması değildir ve kullanıcıya böyle sunulmaz.
create or replace function public.submit_kyc_request()
returns public.kyc_verifications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.kyc_verifications;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_row from public.kyc_verifications where user_id = v_uid for update;
  if found then
    if v_row.status = 'verified' then
      raise exception 'kyc_already_verified';
    end if;
    if v_row.status = 'pending' then
      raise exception 'kyc_already_pending';
    end if;
  end if;

  insert into public.kyc_verifications (
    user_id, status, provider, provider_reference, decision_reason, submitted_at, reviewed_at
  )
  values (v_uid, 'pending', null, null, null, now(), null)
  on conflict (user_id) do update
  set status = 'pending',
      submitted_at = now(),
      reviewed_at = null,
      provider = null,
      provider_reference = null,
      decision_reason = null
  returning * into v_row;

  perform public.notify_finance(v_uid, 'kyc_pending', '{}'::jsonb);
  return v_row;
end;
$$;

-- Yönetici KYC kararı. 'verified' için gerekçe zorunlu değildir; diğerlerinde zorunlu.
create or replace function public.admin_review_kyc_verification(
  p_user_id uuid,
  p_status public.kyc_status,
  p_reason text default null,
  p_provider_reference text default null
)
returns public.kyc_verifications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.kyc_verifications;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_kind text;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_status not in ('verified', 'rejected', 'resubmission_required') then
    raise exception 'invalid_kyc_status';
  end if;
  if p_status <> 'verified' and v_reason is null then
    raise exception 'kyc_reason_required';
  end if;

  insert into public.kyc_verifications (
    user_id, status, provider_reference, decision_reason, submitted_at, reviewed_at
  )
  values (p_user_id, p_status, v_ref, v_reason, now(), now())
  on conflict (user_id) do update
  set status = excluded.status,
      provider_reference = excluded.provider_reference,
      decision_reason = excluded.decision_reason,
      submitted_at = coalesce(public.kyc_verifications.submitted_at, now()),
      reviewed_at = now()
  returning * into v_row;

  v_kind := case p_status
    when 'verified' then 'kyc_verified'
    when 'rejected' then 'kyc_rejected'
    else 'kyc_resubmission'
  end;
  perform public.notify_finance(
    p_user_id, v_kind,
    jsonb_build_object('reason', v_reason)
  );

  return v_row;
end;
$$;

-- Çekim talebi: tutar atomik olarak çekilebilir bakiyeden bloke edilir.
-- KYC doğrulanmadan ve payout sağlayıcısı tanımlanmadan yeni talep açılmaz.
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
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if char_length(v_ref) not between 8 and 120 then
    raise exception 'invalid_client_reference';
  end if;

  -- Aynı istemci referansı ikinci kez para bloke etmez.
  select * into v_req
  from public.withdrawal_requests
  where user_id = v_uid and client_reference = v_ref;
  if found then
    return v_req;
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

  v_payload := jsonb_build_object(
    'method', v_method.method,
    'account_holder', v_method.account_holder,
    'bank_name', v_method.bank_name,
    'bank_country', v_method.bank_country,
    'currency', v_method.currency,
    'iban_masked', case when v_method.iban is not null
      then repeat('*', greatest(char_length(v_method.iban) - 4, 0)) || right(v_method.iban, 4)
      else null end,
    'account_last4', case when v_method.account_number is not null
      then right(v_method.account_number, 4) else null end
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
    v_ref, v_settings.payout_provider, null, null, now()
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

-- Kullanıcı yalnızca henüz işleme alınmamış talebini iptal edebilir.
create or replace function public.cancel_withdrawal_request(p_withdrawal_id uuid)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.withdrawal_requests;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_req
  from public.withdrawal_requests
  where id = p_withdrawal_id and user_id = v_uid
  for update;

  if not found then
    raise exception 'withdrawal_not_found';
  end if;
  if v_req.status not in ('pending', 'under_review', 'approved') then
    raise exception 'withdrawal_not_cancellable';
  end if;

  update public.earnings_wallets
  set available_minor = available_minor + v_req.amount_minor,
      in_transaction_minor = in_transaction_minor - v_req.amount_minor
  where user_id = v_uid;

  update public.withdrawal_requests
  set status = 'cancelled',
      resolved_at = now()
  where id = v_req.id
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id
  )
  values (v_req.id, v_uid, 'cancelled', 'cancelled', v_uid);

  perform public.notify_finance(
    v_uid, 'withdrawal_cancelled',
    jsonb_build_object('withdrawal_id', v_req.id, 'amount_minor', v_req.amount_minor)
  );

  return v_req;
end;
$$;

-- Yönetici durum geçişi. Sağlayıcı tanımlı değilken processing/completed yapılamaz.
create or replace function public.admin_transition_withdrawal(
  p_withdrawal_id uuid,
  p_status public.withdrawal_status,
  p_reason text default null,
  p_provider_reference text default null,
  p_idempotency_key text default null
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.withdrawal_requests;
  v_settings public.finance_settings;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_allowed boolean := false;
  v_kind text;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if p_idempotency_key is not null then
    if exists (
      select 1 from public.withdrawal_events where idempotency_key = p_idempotency_key
    ) then
      select * into v_req from public.withdrawal_requests where id = p_withdrawal_id;
      return v_req;
    end if;
  end if;

  select * into v_req
  from public.withdrawal_requests
  where id = p_withdrawal_id
  for update;
  if not found then
    raise exception 'withdrawal_not_found';
  end if;

  v_allowed := case v_req.status
    when 'pending' then p_status in ('under_review', 'approved', 'rejected', 'cancelled')
    when 'under_review' then p_status in ('approved', 'rejected', 'cancelled')
    when 'approved' then p_status in ('processing', 'rejected', 'cancelled')
    when 'processing' then p_status in ('completed', 'failed')
    else false
  end;
  if not v_allowed then
    raise exception 'invalid_state_transition';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if p_status in ('processing', 'completed') and v_settings.payout_provider is null then
    raise exception 'payout_provider_not_configured';
  end if;
  if p_status = 'completed' and v_ref is null then
    raise exception 'provider_reference_required';
  end if;
  if p_status in ('failed', 'rejected') and v_reason is null then
    raise exception 'withdrawal_reason_required';
  end if;

  if p_status = 'completed' then
    update public.earnings_wallets
    set in_transaction_minor = in_transaction_minor - v_req.amount_minor,
        withdrawn_minor = withdrawn_minor + v_req.amount_minor
    where user_id = v_req.user_id;
  elsif p_status in ('failed', 'rejected', 'cancelled') then
    update public.earnings_wallets
    set in_transaction_minor = in_transaction_minor - v_req.amount_minor,
        available_minor = available_minor + v_req.amount_minor
    where user_id = v_req.user_id;
  end if;

  update public.withdrawal_requests
  set status = p_status,
      provider = case when p_status in ('processing', 'completed')
        then coalesce(provider, v_settings.payout_provider) else provider end,
      provider_reference = coalesce(v_ref, provider_reference),
      failure_reason = case when p_status in ('failed', 'rejected') then v_reason
        else failure_reason end,
      resolved_at = case when p_status in ('completed', 'failed', 'rejected', 'cancelled')
        then now() else resolved_at end
  where id = v_req.id
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id,
    provider_reference, reason, idempotency_key
  )
  values (
    v_req.id, v_req.user_id, 'admin_' || p_status::text, p_status, v_uid,
    v_ref, v_reason, p_idempotency_key
  );

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    v_uid, 'withdrawal_status_changed', v_req.user_id,
    'withdrawal_requests', v_req.id,
    jsonb_build_object('status', p_status::text, 'reason', v_reason)
  );

  v_kind := case p_status
    when 'under_review' then 'withdrawal_review'
    when 'approved' then 'withdrawal_approved'
    when 'processing' then 'withdrawal_processing'
    when 'completed' then 'withdrawal_completed'
    when 'failed' then 'withdrawal_failed'
    when 'rejected' then 'withdrawal_rejected'
    when 'cancelled' then 'withdrawal_cancelled'
    else null
  end;
  if v_kind is not null then
    perform public.notify_finance(
      v_req.user_id, v_kind,
      jsonb_build_object(
        'withdrawal_id', v_req.id,
        'amount_minor', v_req.amount_minor,
        'reason', v_reason
      )
    );
  end if;

  return v_req;
end;
$$;

-- Bekleme süresi dolmuş kazançları çekilebilir bakiyeye taşır.
-- earnings_hold_hours NULL ise otomatik geçiş yapılmaz (parametre tanımsız).
create or replace function public.release_matured_earnings_internal(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_hold integer;
  v_total bigint := 0;
  v_row record;
begin
  select earnings_hold_hours into v_hold from public.finance_settings where id = 1;
  if v_hold is null then
    return 0;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  perform 1 from public.earnings_wallets where user_id = p_user_id for update;

  for v_row in
    select el.id, el.net_minor
    from public.earnings_ledger el
    where el.user_id = p_user_id
      and el.status = 'pending'
      and el.net_minor is not null
      and el.net_minor > 0
      and el.created_at <= now() - make_interval(hours => v_hold)
      and not exists (
        select 1 from public.earnings_releases er
        where er.earnings_ledger_id = el.id
      )
    order by el.created_at
  loop
    insert into public.earnings_releases (earnings_ledger_id, user_id, amount_minor)
    values (v_row.id, p_user_id, v_row.net_minor);
    v_total := v_total + v_row.net_minor;
  end loop;

  if v_total > 0 then
    update public.earnings_wallets
    set pending_minor = pending_minor - v_total,
        available_minor = available_minor + v_total
    where user_id = p_user_id;

    perform public.notify_finance(
      p_user_id, 'earnings_available',
      jsonb_build_object('amount_minor', v_total)
    );
  end if;

  return v_total;
end;
$$;

create or replace function public.release_my_earnings()
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  return public.release_matured_earnings_internal(v_uid);
end;
$$;

-- Zamanlanmış çağrı için servis rolü; tüm kullanıcıların vadesi gelen kazançlarını açar.
create or replace function public.release_all_matured_earnings()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_hold integer;
  v_user uuid;
  v_count integer := 0;
begin
  select earnings_hold_hours into v_hold from public.finance_settings where id = 1;
  if v_hold is null then
    return 0;
  end if;

  for v_user in
    select distinct el.user_id
    from public.earnings_ledger el
    where el.status = 'pending'
      and el.net_minor is not null
      and el.net_minor > 0
      and el.created_at <= now() - make_interval(hours => v_hold)
      and not exists (
        select 1 from public.earnings_releases er
        where er.earnings_ledger_id = el.id
      )
  loop
    perform public.release_matured_earnings_internal(v_user);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- Kazanç ekranının tek okuma noktası: cüzdan, toplamlar, çağrı istatistikleri,
-- çekim kuralları ve KYC durumu. Yalnızca çağıran kullanıcının verisidir.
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
      'payout_provider_configured', fs.payout_provider is not null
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

create or replace function public.mark_finance_notifications_read(p_notification_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  update public.finance_notifications
  set read_at = now()
  where user_id = v_uid
    and read_at is null
    and (p_notification_id is null or id = p_notification_id);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Yönetici çekim parametreleri. Sağlayıcı/kur gibi çözülmemiş değerler burada
-- merkezi olarak tanımlanır; kod içine gömülmez.
create or replace function public.set_payout_settings(
  p_payout_provider text,
  p_earnings_hold_hours integer,
  p_min_withdrawal_minor integer,
  p_max_withdrawal_minor integer
)
returns public.finance_settings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.finance_settings;
  v_provider text := nullif(btrim(coalesce(p_payout_provider, '')), '');
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  if v_provider is not null and char_length(v_provider) > 40 then
    raise exception 'invalid_payout_provider';
  end if;
  if p_earnings_hold_hours is not null
     and (p_earnings_hold_hours < 0 or p_earnings_hold_hours > 720) then
    raise exception 'invalid_hold_hours';
  end if;
  if p_min_withdrawal_minor is null or p_min_withdrawal_minor <= 0 then
    raise exception 'invalid_min_withdrawal';
  end if;
  if p_max_withdrawal_minor is not null
     and p_max_withdrawal_minor < p_min_withdrawal_minor then
    raise exception 'invalid_max_withdrawal';
  end if;

  update public.finance_settings
  set payout_provider = v_provider,
      earnings_hold_hours = p_earnings_hold_hours,
      min_withdrawal_minor = p_min_withdrawal_minor,
      max_withdrawal_minor = p_max_withdrawal_minor
  where id = 1
  returning * into v_settings;

  return v_settings;
end;
$$;

-- Kur kaydı dış servisten (Worker) servis rolüyle yazılır. İstemci yazamaz.
create or replace function public.upsert_exchange_rate(
  p_base text,
  p_quote text,
  p_rate_micros bigint,
  p_source text
)
returns public.exchange_rates
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_base text := upper(btrim(coalesce(p_base, '')));
  v_quote text := upper(btrim(coalesce(p_quote, '')));
  v_source text := btrim(coalesce(p_source, ''));
  v_row public.exchange_rates;
begin
  if v_base !~ '^[A-Z]{3}$' or v_quote !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency_pair';
  end if;
  if p_rate_micros is null or p_rate_micros <= 0 then
    raise exception 'invalid_exchange_rate';
  end if;
  if char_length(v_source) not between 1 and 80 then
    raise exception 'invalid_rate_source';
  end if;

  insert into public.exchange_rates (base, quote, rate_micros, source, fetched_at)
  values (v_base, v_quote, p_rate_micros, v_source, now())
  on conflict (base, quote) do update
  set rate_micros = excluded.rate_micros,
      source = excluded.source,
      fetched_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

-- Yetkiler: iç yardımcılar kapalı; istemci yalnızca kendi işlem fonksiyonlarını çağırır.
revoke all on function public.is_valid_iban(text) from public;
revoke all on function public.notify_finance(uuid, text, jsonb) from public;
revoke all on function public.upsert_payout_method(uuid, text, text, text, text, text, text, text, boolean) from public;
revoke all on function public.remove_payout_method(uuid) from public;
revoke all on function public.submit_kyc_request() from public;
revoke all on function public.admin_review_kyc_verification(uuid, public.kyc_status, text, text) from public;
revoke all on function public.create_withdrawal_request(integer, uuid, text) from public;
revoke all on function public.cancel_withdrawal_request(uuid) from public;
revoke all on function public.admin_transition_withdrawal(uuid, public.withdrawal_status, text, text, text) from public;
revoke all on function public.release_matured_earnings_internal(uuid) from public;
revoke all on function public.release_my_earnings() from public;
revoke all on function public.release_all_matured_earnings() from public;
revoke all on function public.get_earnings_overview() from public;
revoke all on function public.mark_finance_notifications_read(uuid) from public;
revoke all on function public.set_payout_settings(text, integer, integer, integer) from public;
revoke all on function public.upsert_exchange_rate(text, text, bigint, text) from public;

grant execute on function public.upsert_payout_method(uuid, text, text, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.remove_payout_method(uuid) to authenticated;
grant execute on function public.submit_kyc_request() to authenticated;
grant execute on function public.admin_review_kyc_verification(uuid, public.kyc_status, text, text) to authenticated;
grant execute on function public.create_withdrawal_request(integer, uuid, text) to authenticated;
grant execute on function public.cancel_withdrawal_request(uuid) to authenticated;
grant execute on function public.admin_transition_withdrawal(uuid, public.withdrawal_status, text, text, text) to authenticated;
grant execute on function public.release_my_earnings() to authenticated;
grant execute on function public.get_earnings_overview() to authenticated;
grant execute on function public.mark_finance_notifications_read(uuid) to authenticated;
grant execute on function public.set_payout_settings(text, integer, integer, integer) to authenticated;

grant execute on function public.release_all_matured_earnings() to service_role;
grant execute on function public.upsert_exchange_rate(text, text, bigint, text) to service_role;

commit;
