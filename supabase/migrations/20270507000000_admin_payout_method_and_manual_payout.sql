-- Yönetici ödeme merkezi eklentileri: ödeme bilgisi düzenleme + manuel ödeme kaydı
--
-- Ön koşul: 20270324000000_payout_center.sql (admin_start_payout,
-- admin_get_payout_user) ve 20270320000000_custom_payout_and_paid_action.sql
-- (admin_complete_withdrawal) uygulanmış olmalı.
--
-- 1) admin_upsert_payout_method: yönetici, kullanıcının ödeme bilgisini
--    (IBAN / yerel hesap / kripto adresi / serbest ödeme bilgisi) telefonundan
--    ekleyebilir veya düzeltebilir. Doğrulamalar kullanıcı akışındaki
--    upsert_payout_method ile aynıdır (kripto adresi onayı hariç; alıcı
--    yönetici olduğu için). Açık bir çekim talebi bu yöntemi kullanıyorsa
--    hedef bilgiler (yöntem, IBAN, hesap no, adres, serbest bilgi)
--    değiştirilemez: talep anında dondurulan hedef ile canlı kayıt kopmasın.
--    Her ekleme/düzenleme admin_log denetim kaydına yazılır.
-- 2) admin_manual_payout: yönetici manuel ödeme yaptığında tek çağrıda:
--      * çekilebilir bakiyeyi (available_minor) ödenen tutar kadar düşer,
--      * tutarı ödenenlere (withdrawn_minor) aktarır,
--      * tamamlanmış ("completed") bir çekim talebi oluşturur (kullanıcının
--        hesap ekstresinde "Ödendi" olarak görünür),
--      * kullanıcıya "ödeme gönderildi" bildirimi (withdrawal_completed) yazar,
--      * denetim kayıtlarını (withdrawal_events, finance_audit_log, admin_log)
--        tek işlemde tamamlar.
--    Tutar boş bırakılırsa (p_amount_minor null) çekilebilir bakiyenin
--    tamamı ödenir ("hesabı sıfırla"). Açık talep varsa veya yeterli bakiye
--    yoksa işlem durur. Hedef ödeme yöntemi zorunludur (eksikse önce
--    admin_upsert_payout_method ile eklenir).

begin;

-- ---------------------------------------------------------------------------
-- 1) admin_upsert_payout_method — yönetici kullanıcının ödeme bilgisini yazar
-- ---------------------------------------------------------------------------
create or replace function public.admin_upsert_payout_method(
  p_user_id uuid,
  p_id uuid default null,
  p_method text default null,
  p_account_holder text default null,
  p_bank_name text default null,
  p_iban text default null,
  p_account_number text default null,
  p_bank_country text default null,
  p_bank_address text default null,
  p_is_default boolean default false,
  p_asset text default null,
  p_network text default null,
  p_address text default null,
  p_payout_details text default null,
  p_note text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.payout_methods;
  v_before jsonb;
  v_method text := lower(btrim(coalesce(p_method, '')));
  v_holder text := btrim(coalesce(p_account_holder, ''));
  v_bank text := btrim(coalesce(p_bank_name, ''));
  v_country text := upper(btrim(coalesce(p_bank_country, '')));
  v_details text := nullif(btrim(coalesce(p_payout_details, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_iban text;
  v_account text;
  v_address text;
  v_asset text := lower(btrim(coalesce(p_asset, '')));
  v_network text := lower(btrim(coalesce(p_network, '')));
  v_gate record;
  v_settings public.finance_settings;
  v_default boolean;
  v_created boolean := false;
  v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 500);
begin
  perform public.admin_require('withdrawals.manage');

  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  if v_method not in ('iban', 'local_transfer', 'crypto', 'custom') then
    raise exception 'invalid_payout_method';
  end if;
  if char_length(v_holder) not between 2 and 120 then
    raise exception 'invalid_account_holder';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_bank_country';
  end if;
  if v_note is not null and char_length(v_note) > 300 then
    raise exception 'invalid_payout_note';
  end if;

  if v_method = 'custom' then
    -- Kullanıcının ülkesine/bankasına göre serbest ödeme bilgisi; IBAN veya
    -- kripto adresi zorunlu değildir.
    if char_length(v_details) not between 2 and 500 then
      raise exception 'invalid_payout_details';
    end if;
    v_bank := nullif(v_bank, '');
    if v_bank is not null and char_length(v_bank) > 120 then
      raise exception 'invalid_bank_name';
    end if;
    if p_bank_address is not null and btrim(p_bank_address) <> '' then
      raise exception 'invalid_bank_address';
    end if;
    v_iban := null;
    v_account := null;
  elsif v_method = 'iban' then
    v_details := null;
    if char_length(v_bank) not between 1 and 120 then
      raise exception 'invalid_bank_name';
    end if;
    v_iban := upper(regexp_replace(coalesce(p_iban, ''), '\s', '', 'g'));
    if not public.is_valid_iban(v_iban) then
      raise exception 'invalid_iban';
    end if;
    v_account := null;
  elsif v_method = 'local_transfer' then
    v_details := null;
    if char_length(v_bank) not between 1 and 120 then
      raise exception 'invalid_bank_name';
    end if;
    v_account := btrim(coalesce(p_account_number, ''));
    if char_length(v_account) not between 4 and 34 then
      raise exception 'invalid_account_number';
    end if;
    v_iban := null;
  else
    -- ---- kripto varış adresi -------------------------------------------------
    v_details := null;
    v_note := null;
    select * into v_settings from public.finance_settings where id = 1;
    select g.enabled, g.reason into v_gate
    from public.crypto_payout_gate(v_country, null) g;
    if not coalesce(v_gate.enabled, false) then
      if v_gate.reason = 'country_blocked' then
        raise exception 'crypto_country_not_supported';
      end if;
      raise exception 'crypto_payouts_disabled';
    end if;

    if not (v_asset = any (v_settings.crypto_assets)) then
      raise exception 'invalid_crypto_asset';
    end if;
    if not (v_network = any (v_settings.crypto_networks)) then
      raise exception 'invalid_crypto_network';
    end if;

    -- Boşluk temizliği; EVM checksum harf büyüklüğü korunur.
    v_address := btrim(regexp_replace(coalesce(p_address, ''), '[[:space:]]', '', 'g'));
    if not public.is_valid_crypto_address(v_asset, v_network, v_address) then
      raise exception 'invalid_crypto_address';
    end if;

    v_iban := null;
    v_account := null;
    v_bank := null;
  end if;

  if v_method = 'crypto' then
    if p_bank_address is not null and btrim(p_bank_address) <> '' then
      raise exception 'invalid_bank_address';
    end if;
  else
    v_address := null;
    v_asset := null;
    v_network := null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('payout_method:' || p_user_id::text, 0));

  if p_id is not null then
    select * into v_row
    from public.payout_methods
    where id = p_id and user_id = p_user_id
    for update;
    if not found then
      raise exception 'payout_method_not_found';
    end if;

    v_before := jsonb_build_object(
      'method', v_row.method,
      'account_holder', v_row.account_holder,
      'bank_name', v_row.bank_name,
      'iban', v_row.iban,
      'account_number', v_row.account_number,
      'bank_country', v_row.bank_country,
      'bank_address', v_row.bank_address,
      'asset', v_row.asset,
      'network', v_row.network,
      'address', v_row.address,
      'payout_details', v_row.payout_details,
      'note', v_row.note,
      'is_default', v_row.is_default,
      'active', v_row.active
    );

    -- Açık bir çekim talebi bu yöntemi kullanıyorsa hedef bilgiler
    -- değiştirilemez; talebin dondurulmuş hedefi ile canlı kayıt kopmasın.
    if exists (
         select 1 from public.withdrawal_requests wr
         where wr.payout_method_id = v_row.id
           and wr.status in ('pending', 'under_review', 'approved', 'processing')
       )
       and (
         v_row.method <> v_method
         or (v_iban is distinct from v_row.iban)
         or (v_account is distinct from v_row.account_number)
         or (v_address is distinct from v_row.address)
         or (v_details is distinct from v_row.payout_details)
       )
    then
      raise exception 'payout_method_in_use';
    end if;
  end if;

  if coalesce(p_is_default, false) then
    update public.payout_methods
    set is_default = false
    where user_id = p_user_id and is_default and (p_id is null or id <> p_id);
  end if;

  if v_row.id is null then
    v_created := true;
    v_default := coalesce(p_is_default, false)
      or not exists (
        select 1 from public.payout_methods
        where user_id = p_user_id and active
      );
    insert into public.payout_methods (
      user_id, method, account_holder, bank_name, iban, account_number,
      bank_country, bank_address, is_default, asset, network, address,
      address_last4, confirmed_at, payout_details, note
    )
    values (
      p_user_id, v_method, v_holder, v_bank, v_iban, v_account,
      v_country, nullif(btrim(coalesce(p_bank_address, '')), ''), v_default,
      v_asset, v_network, v_address,
      case when v_address is not null then right(v_address, 4) else null end,
      case when v_address is not null then now() else null end,
      v_details,
      v_note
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
        bank_address = nullif(btrim(coalesce(p_bank_address, '')), ''),
        is_default = v_default,
        asset = v_asset,
        network = v_network,
        address = v_address,
        address_last4 = case when v_address is not null then right(v_address, 4) else null end,
        confirmed_at = case
          when v_address is null then null
          when v_row.address is distinct from v_address then now()
          else v_row.confirmed_at
        end,
        payout_details = v_details,
        note = v_note
    where id = v_row.id
    returning * into v_row;
  end if;

  if v_row.is_default then
    update public.payout_methods
    set is_default = false
    where user_id = p_user_id and id <> v_row.id and is_default;
  end if;

  perform public.admin_log(
    case when v_created then 'payout_method_created' else 'payout_method_updated' end,
    'payout_methods',
    v_row.id::text,
    v_before,
    jsonb_build_object(
      'user_id', p_user_id,
      'method', v_row.method,
      'account_holder', v_row.account_holder,
      'bank_name', v_row.bank_name,
      'iban', v_row.iban,
      'account_number', v_row.account_number,
      'bank_country', v_row.bank_country,
      'bank_address', v_row.bank_address,
      'asset', v_row.asset,
      'network', v_row.network,
      'address', v_row.address,
      'payout_details', v_row.payout_details,
      'note', v_row.note,
      'is_default', v_row.is_default,
      'active', v_row.active
    ),
    coalesce(
      v_reason,
      case when v_created then 'Yönetici ödeme bilgisi ekledi' else 'Yönetici ödeme bilgisini düzenledi' end
    )
  );

  return jsonb_build_object(
    'id', v_row.id,
    'user_id', v_row.user_id,
    'created', v_created,
    'method', v_row.method,
    'is_default', v_row.is_default,
    'active', v_row.active
  );
end;
$$;

revoke all on function public.admin_upsert_payout_method(
  uuid, uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text, text
) from public, anon;
grant execute on function public.admin_upsert_payout_method(
  uuid, uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text, text
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) admin_manual_payout — yönetici manuel ödemesi: çekilebilir düşer, kayıt
--    "ödendi" (completed) olarak ekstreye işlenir
-- ---------------------------------------------------------------------------
create or replace function public.admin_manual_payout(
  p_user_id uuid,
  p_amount_minor integer default null,
  p_payout_method_id uuid default null,
  p_provider_reference text default null,
  p_note text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_settings public.finance_settings;
  v_wallet public.earnings_wallets;
  v_method public.payout_methods;
  v_req public.withdrawal_requests;
  v_payload jsonb;
  v_ref text;
  v_provider_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_amount integer;
  v_provider text;
  v_existing uuid;
  v_kyc text;
begin
  perform public.admin_require('withdrawals.manage');

  if p_idempotency_key is not null then
    select e.withdrawal_id into v_existing
    from public.withdrawal_events e
    where e.idempotency_key = p_idempotency_key
    limit 1;
    if v_existing is not null then
      select * into v_req from public.withdrawal_requests where id = v_existing;
      return jsonb_build_object(
        'id', v_req.id,
        'user_id', v_req.user_id,
        'amount_minor', v_req.amount_minor,
        'status', v_req.status::text,
        'provider_reference', v_req.provider_reference,
        'reused', true
      );
    end if;
  end if;

  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if p_amount_minor is not null and p_amount_minor < 1 then
    raise exception 'invalid_amount';
  end if;
  if v_provider_ref is not null
     and (char_length(v_provider_ref) < 3 or char_length(v_provider_ref) > 200) then
    raise exception 'invalid_provider_reference';
  end if;
  if v_note is not null and char_length(v_note) > 300 then
    raise exception 'invalid_payout_note';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('withdrawal:' || p_user_id::text, 0));
  perform public.ensure_finance_accounts(p_user_id);

  if exists (
    select 1 from public.withdrawal_requests wr
    where wr.user_id = p_user_id
      and wr.status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'withdrawal_already_open';
  end if;

  select * into v_settings from public.finance_settings where id = 1;

  select * into v_wallet
  from public.earnings_wallets
  where user_id = p_user_id
  for update;

  if not found or v_wallet.available_minor < 1 then
    raise exception 'insufficient_earnings';
  end if;

  -- Tutar boşsa çekilebilir bakiyenin tamamı ödenir ("hesabı sıfırla").
  v_amount := coalesce(p_amount_minor, v_wallet.available_minor);
  if v_amount > v_wallet.available_minor then
    raise exception 'insufficient_earnings';
  end if;

  if p_payout_method_id is not null then
    select * into v_method
    from public.payout_methods
    where id = p_payout_method_id and user_id = p_user_id and active
    for update;
  else
    select * into v_method
    from public.payout_methods
    where user_id = p_user_id and active
    order by is_default desc, updated_at desc, created_at desc
    limit 1
    for update;
  end if;
  if not found then
    raise exception 'payout_method_not_found';
  end if;

  select coalesce(kv.status::text, 'required') into v_kyc
  from public.kyc_verifications kv
  where kv.user_id = p_user_id;

  v_payload := jsonb_build_object(
    'method', v_method.method,
    'account_holder', v_method.account_holder,
    'bank_name', v_method.bank_name,
    'bank_country', v_method.bank_country,
    'currency', v_method.currency,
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
    'address', v_method.address,
    'address_masked', public.crypto_address_mask(v_method.address),
    'address_last4', v_method.address_last4,
    'payout_details', v_method.payout_details,
    'note', v_method.note,
    'source', 'admin_manual'
  );

  -- Çekilebilir bakiyeden düşer, ödenenlere aktarılır.
  update public.earnings_wallets
  set available_minor = available_minor - v_amount,
      withdrawn_minor = withdrawn_minor + v_amount
  where user_id = p_user_id;

  v_ref := 'MAN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
  v_provider := coalesce(
    nullif(btrim(coalesce(v_settings.payout_provider, '')), ''),
    case when v_method.method = 'crypto'
      then 'Crypto stablecoin (manual)' else 'Manual' end
  );

  -- Önce under_review olarak eklenir: INSERT tetikleyicisi finans olayını
  -- yazar; ardından aynı işlemde completed'a geçilir ve UPDATE tetikleyicisi
  -- "withdrawal_completed" (başarı) olayını üretir.
  insert into public.withdrawal_requests (
    user_id, amount_minor, status, payout_method_id, payout_snapshot,
    client_reference, provider, provider_reference, failure_reason, requested_at
  )
  values (
    p_user_id, v_amount, 'under_review', v_method.id, v_payload,
    v_ref, v_provider, v_provider_ref, null, now()
  )
  returning * into v_req;

  update public.withdrawal_requests
  set status = 'completed',
      resolved_at = now()
  where id = v_req.id
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id,
    provider_reference, reason, idempotency_key
  )
  values (
    v_req.id, p_user_id, 'admin_manual_paid', 'completed', v_uid,
    v_provider_ref, v_note, p_idempotency_key
  );

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    v_uid, 'withdrawal_status_changed', p_user_id,
    'withdrawal_requests', v_req.id,
    jsonb_build_object(
      'status', 'completed',
      'source', 'admin_manual',
      'amount_minor', v_amount,
      'payout_method_id', v_method.id,
      'method', v_method.method,
      'provider_reference', v_provider_ref,
      'note', v_note,
      'kyc_status', v_kyc
    )
  );

  perform public.notify_finance(
    p_user_id, 'withdrawal_completed',
    jsonb_build_object(
      'withdrawal_id', v_req.id,
      'amount_minor', v_amount,
      'reason', null,
      'document_id', null,
      'document_kind', null,
      'title', null
    )
  );

  perform public.admin_log(
    'withdrawal_manual_paid', 'withdrawal_requests', v_req.id::text,
    null,
    jsonb_build_object(
      'status', 'completed',
      'user_id', p_user_id,
      'amount_minor', v_amount,
      'payout_method_id', v_method.id,
      'method', v_method.method,
      'provider_reference', v_provider_ref,
      'kyc_status', v_kyc
    ),
    coalesce(v_note, 'Manuel ödeme yapıldı')
  );

  return jsonb_build_object(
    'id', v_req.id,
    'user_id', v_req.user_id,
    'amount_minor', v_req.amount_minor,
    'status', v_req.status::text,
    'provider_reference', v_req.provider_reference,
    'available_minor', v_wallet.available_minor - v_amount,
    'withdrawn_minor', v_wallet.withdrawn_minor + v_amount,
    'reused', false
  );
end;
$$;

revoke all on function public.admin_manual_payout(uuid, integer, uuid, text, text, text)
  from public, anon;
grant execute on function public.admin_manual_payout(uuid, integer, uuid, text, text, text)
  to authenticated, service_role;

commit;
