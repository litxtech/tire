-- Ödeme merkezi: banka bilgisi veren kullanıcılar + yönetici ödeme başlatma
--
-- Ön koşul: 20270320000000_custom_payout_and_paid_action.sql (payout_details,
-- admin_complete_withdrawal) uygulanmış olmalı.
--
-- 1) payout_methods.note: kullanıcının ödeme bilgisiyle birlikte bıraktığı not
--    (isteğe bağlı, 1..300 karakter). Kripto yöntemlerinde saklanmaz.
-- 2) upsert_payout_method: p_note parametresi eklendi (16 argüman).
-- 3) create_withdrawal_request: snapshot'a ödemenin yapılabilmesi için tam
--    banka bilgileri (iban, account_number, bank_address) + note dondurulur.
-- 4) erase_financial_records: note da kişisel veri olarak maskelenir.
-- 5) admin_list_bank_method_users: banka/ödeme bilgisi kaydetmiş kullanıcıların
--    canlı cüzdan + ödeme geçmişi özeti (yönetici listesi).
-- 6) admin_get_payout_user: tek kullanıcının ödeme merkezi detayı (yöntemler,
--    açık talep, son talepler, belge akışı için özet).
-- 7) admin_start_payout: yöneticinin kullanıcı adına ödeme başlatması
--    (under_review + available -> in_transaction + snapshot + bildirim).
--    Sonraki adımlar mevcut admin_transition_withdrawal / admin_complete_withdrawal
--    ile yürür.

begin;

-- ---------------------------------------------------------------------------
-- 1) Ödeme notu kolonu
-- ---------------------------------------------------------------------------
alter table public.payout_methods
  add column if not exists note text;

alter table public.payout_methods
  drop constraint if exists payout_methods_note_check;
alter table public.payout_methods
  add constraint payout_methods_note_check
  check (note is null or char_length(btrim(note)) between 1 and 300);

-- ---------------------------------------------------------------------------
-- 2) upsert_payout_method — p_note eklendi
-- ---------------------------------------------------------------------------
drop function if exists public.upsert_payout_method(
  uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text, text
);

create or replace function public.upsert_payout_method(
  p_id uuid,
  p_method text,
  p_account_holder text,
  p_bank_name text,
  p_iban text default null,
  p_account_number text default null,
  p_bank_country text default null,
  p_bank_address text default null,
  p_is_default boolean default false,
  p_asset text default null,
  p_network text default null,
  p_address text default null,
  p_address_confirm text default null,
  p_platform text default null,
  p_payout_details text default null,
  p_note text default null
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
  v_details text := nullif(btrim(coalesce(p_payout_details, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_iban text;
  v_account text;
  v_address text;
  v_asset text := lower(btrim(coalesce(p_asset, '')));
  v_network text := lower(btrim(coalesce(p_network, '')));
  v_confirm text := lower(btrim(coalesce(p_address_confirm, '')));
  v_gate record;
  v_settings public.finance_settings;
  v_default boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  perform public.ensure_finance_accounts(v_uid);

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
    -- Kullanıcı ülkesine ve bankasına göre ödeme bilgisini serbestçe yazar;
    -- IBAN/hesap numarası/kripto adresi zorunlu değildir.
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
    -- ---- crypto varış adresi -------------------------------------------------
    v_details := null;
    v_note := null;
    select * into v_settings from public.finance_settings where id = 1;
    select g.enabled, g.reason into v_gate
    from public.crypto_payout_gate(v_country, p_platform) g;
    if not coalesce(v_gate.enabled, false) then
      if v_gate.reason = 'country_blocked' then
        raise exception 'crypto_country_not_supported';
      end if;
      if v_gate.reason = 'platform_blocked' then
        raise exception 'crypto_platform_not_supported';
      end if;
      raise exception 'crypto_payouts_disabled';
    end if;

    if not (v_asset = any (v_settings.crypto_assets)) then
      raise exception 'invalid_crypto_asset';
    end if;
    if not (v_network = any (v_settings.crypto_networks)) then
      raise exception 'invalid_crypto_network';
    end if;

    -- Boşluk/none-ASCII temizliği; harf büyüklüğü korundu (EVM checksum olabilir).
    v_address := btrim(regexp_replace(coalesce(p_address, ''), '[[:space:]]', '', 'g'));
    if not public.is_valid_crypto_address(v_asset, v_network, v_address) then
      raise exception 'invalid_crypto_address';
    end if;

    -- Kullanıcı adresi tam kopyaladığını kanıtlamak zorundadır (kopyala-yapıştır
    -- hatası ve clipboard-swap saldırısına karşı tek pratik savunma).
    if char_length(v_confirm) < 6 then
      raise exception 'crypto_address_confirm_required';
    end if;
    if lower(right(v_address, 6)) <> lower(right(v_confirm, 6)) then
      raise exception 'crypto_address_confirm_required';
    end if;

    v_iban := null;
    v_account := null;
    v_bank := nullif(v_bank, '');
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

  if p_id is not null then
    select * into v_row
    from public.payout_methods
    where id = p_id and user_id = v_uid
    for update;
    if not found then
      raise exception 'payout_method_not_found';
    end if;
    -- Hedef bilgi değiştirilemez kıl: talep geçmişte dondurulmuş olsa bile,
    -- açık talep varsa hedef değişirse para yanlış yere gider.
    if exists (
         select 1 from public.withdrawal_requests wr
         where wr.payout_method_id = v_row.id
           and wr.status in ('pending', 'under_review', 'approved', 'processing')
       )
       and (
         (v_method = 'crypto'
           and v_row.address is not null
           and v_row.address <> v_address)
         or (v_method = 'custom'
           and v_row.payout_details is not null
           and (v_row.method <> 'custom' or v_row.payout_details is distinct from v_details))
       )
    then
      raise exception 'payout_method_in_use';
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
      bank_country, bank_address, is_default, asset, network, address,
      address_last4, confirmed_at, payout_details, note
    )
    values (
      v_uid, v_method, v_holder, v_bank, v_iban, v_account,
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
    where user_id = v_uid and id <> v_row.id and is_default;
  end if;

  return v_row;
end;
$$;

revoke all on function public.upsert_payout_method(
  uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text, text, text
) from public;
grant execute on function public.upsert_payout_method(
  uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text, text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) create_withdrawal_request — snapshot'a tam banka bilgisi + note dondurulur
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
-- 4) erase_financial_records — note da maskelenir
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erase_financial_records(p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_open_withdrawals boolean;
  v_ledger integer := 0;
  v_ledger_left integer := 0;
  v_charges integer := 0;
  v_payments integer := 0;
  v_rewards integer := 0;
  v_wallet_coins integer := 0;
  v_private_purchases integer := 0;
  v_voice_unlocks integer := 0;
  v_wallet_docs integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Uçan ödeme/ödeme talebi varsa kazanç defteri kanıt olarak kalır.
  select exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = p_uid and wr.resolved_at is null
  ) into v_open_withdrawals;

  select count(*) into v_ledger from public.coin_ledger where user_id = p_uid;

  -- Sohbet medyası 30 günlük itiraz süresi sonrası kuyruğa girer.
  perform public.queue_media_purge(p_uid, 'financial');

  perform set_config('app.erasure', 'on', true);

  -- Cüzdan belgeleri (dekont / resmi belge) kişisel veri taşır. Satır silinince
  -- AFTER DELETE tetikleyicisi dosyayı storage.objects üzerinden de kaldırır.
  select count(*) into v_wallet_docs from public.wallet_documents where user_id = p_uid;
  delete from public.wallet_documents where user_id = p_uid;

  -- task_rewards <-> coin_ledger arasında karşılıklı RESTRICT FK döngüsü var.
  -- Döngü task_rewards tarafından kırılır; coin_ledger.task_reward_id
  -- boşaltılmaz, çünkü coin_ledger_relation beklemesi entry_type
  -- 'task_reward' satırının en az bir bağ taşımasını zorunlu kılıyor ve
  -- boşaltma 23514 ile tüm mali silmeyi iptal ediyordu (canlı testte görüldü).
  -- Bekleyen ödeme talebi olan hesapta görev ödülleri ve defter satırları
  -- kazancın dayanağı olarak kalır; kimlik zaten silinmiş profil maskeyle
  -- örtüldüğü için kişisel veri taşımazlar.
  if not v_open_withdrawals then
    select count(*) into v_rewards
      from public.task_rewards where user_id = p_uid;

    update public.task_rewards tr
       set ledger_id = null
     where tr.user_id = p_uid and tr.ledger_id is not null;

    delete from public.coin_ledger cl
     where cl.task_reward_id in (
       select tr.id from public.task_rewards tr where tr.user_id = p_uid
     );

    delete from public.task_rewards where user_id = p_uid;
  end if;

  if v_open_withdrawals then
    -- IBAN ve hesap bilgisi silinir, talep ve kazanç satırları kalır.
    -- account_holder/bank_name NOT NULL, payout_methods_channel ise
    -- iban <-> account_number tekini zorunlu tutuyor; bu yüzden maskeleme
    -- boşaltarak değil yer tutucuyla yapılır (canlı testte 23502/23514
    -- verildiği için bu şekli aldı).
    update public.payout_methods
       set account_holder = 'REDACTED',
           bank_name = 'REDACTED',
           iban = case when iban is not null then 'REDACTED' else null end,
           account_number = case when account_number is not null then 'REDACTED' else null end,
           payout_details = case when payout_details is not null then 'REDACTED' else null end,
           note = case when note is not null then 'REDACTED' else null end,
           bank_address = null,
           updated_at = now()
     where user_id = p_uid;

    -- Talep satırı kanıt olarak kalsa da içindeki IBAN kopyası aynı kişisel
    -- veridir; anahtar adı korunarak maskelenir.
    update public.withdrawal_requests
       set payout_snapshot = coalesce((
             select jsonb_object_agg(k, case
                      when k in ('iban', 'account_number', 'account_holder',
                                 'bank_name', 'bank_address', 'holder',
                                 'payout_details', 'note')
                        then '"REDACTED"'::jsonb else v end)
             from jsonb_each(payout_snapshot) as t(k, v)
           ), '{}'::jsonb),
           updated_at = now()
     where user_id = p_uid;
  else
    delete from public.earnings_releases where user_id = p_uid;
    delete from public.commission_ledger where callee_id = p_uid;
    -- Kendi kazanç satırları önce gider: call_charges üzerindeki
    -- earnings_ledger_call_charge_id_fkey (RESTRICT) aksi halde ücret
    -- silmeyi iptal ettiriyor (canlı testte 23503 görüldü).
    delete from public.earnings_ledger where user_id = p_uid;

    -- Silinecek ücretin dayandığı coin_ledger satırı KALIR: o satır çağıran
    -- kullanıcının kendi harcama kanıtıdır ve RESTRICT FK ile ücreti tutar.
    -- Böyle bir satır varsa ücret silinmez (ürün kararı: karşı tarafın
    -- kaydına dokunma), fonksiyon 23503 ile iptal olmaz.
    select count(*) into v_charges
      from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    delete from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    -- cc.caller_id = p_uid olan çağrı ücretleri KALIR: o kayıt karşı
    -- kullanıcının kazancının dayanağıdır (ürün kararı).
    delete from public.earnings_ledger where user_id = p_uid;

    delete from public.withdrawal_events where user_id = p_uid;
    delete from public.withdrawal_requests where user_id = p_uid;
    delete from public.payout_methods where user_id = p_uid;
    delete from public.earnings_wallets where user_id = p_uid;
  end if;

  -- Satın alma tarafı: son 90 günün ödemeleri iade eşleştirmesi için durur.
  delete from public.payment_events pe
   where pe.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  delete from public.payment_refunds pr
   where pr.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  select count(*) into v_payments from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  delete from public.coin_ledger cl
   where cl.user_id = p_uid
     and (cl.payment_id is null
          or not exists (
            select 1 from public.payments pp
             where pp.id = cl.payment_id
               and pp.paid_at >= now() - interval '90 days'
          ))
     -- Bekleyen ödeme talebi olan hesapta task_rewards satırları kanıt olarak
     -- duruyor; onların defter satırı silinirse RESTRICT FK fonksiyonu
     -- iptal ettirir (canlı testte 23503 görüldü).
     and not exists (
       select 1 from public.task_rewards tr where tr.ledger_id = cl.id
     );

  delete from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  select coalesce(sum(total_coins), 0) into v_wallet_coins
    from public.coin_wallets where user_id = p_uid;

  delete from public.coin_wallets where user_id = p_uid;

  if not v_open_withdrawals then
    -- Bağlı defter satırları silindiyse kalan coin_ledger satırları da gider.
    delete from public.coin_ledger where user_id = p_uid;

    -- Özel fotoğraf satın alma kayıtları mali kayıttır; çağıran tarafta
    -- (alıcı ya da satıcı) temizlenir. İlan satırı varsa erişimi zaten
    -- kapatılmıştır; karşı tarafın defterindeki bağ bozulmaz.
    delete from public.private_photo_purchases pu
     where pu.buyer_id = p_uid or pu.seller_id = p_uid;
    get diagnostics v_private_purchases = row_count;

    -- Mikrofon açma kayıtları defter satırlarından sonra silinir;
    -- coin_ledger.call_voice_unlock_id RESTRICT bağı buna izin verir.
    delete from public.call_voice_unlocks vu
     where vu.user_id = p_uid;
    get diagnostics v_voice_unlocks = row_count;
  end if;

  select count(*) into v_ledger_left from public.coin_ledger where user_id = p_uid;

  perform set_config('app.erasure', 'off', true);

  return jsonb_build_object(
    'coin_ledger_deleted', greatest(0, v_ledger - v_ledger_left),
    'coin_ledger_retained', v_ledger_left,
    'task_rewards_deleted', v_rewards,
    'call_charges_deleted', v_charges,
    'payments_deleted', v_payments,
    'private_purchases_deleted', v_private_purchases,
    'voice_unlocks_deleted', v_voice_unlocks,
    'coins_forfeited', v_wallet_coins,
    'wallet_documents_deleted', v_wallet_docs,
    'earnings_retained_for_withdrawal', v_open_withdrawals
  );
end;
$function$;
-- ---------------------------------------------------------------------------
-- 5) admin_list_bank_method_users — banka bilgisi veren kullanıcılar
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_bank_method_users(
  p_search text default null,
  p_scope text default 'bank',
  p_filter text default 'all',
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
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text := '%' || coalesce(nullif(btrim(coalesce(p_search, '')), ''), '') || '%';
  v_scope text := lower(coalesce(nullif(btrim(p_scope), ''), 'bank'));
  v_filter text := lower(coalesce(nullif(btrim(p_filter), ''), 'all'));
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_min integer;
  v_summary jsonb;
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('withdrawals.view');

  if v_scope not in ('bank', 'crypto', 'all') then
    v_scope := 'bank';
  end if;
  if v_filter not in ('all', 'open', 'ready', 'paid') then
    v_filter := 'all';
  end if;

  select fs.min_withdrawal_minor into v_min
  from public.finance_settings fs
  where fs.id = 1;

  with scoped as (
    select
      pm.user_id,
      count(*) as methods_count,
      count(*) filter (where pm.method in ('iban', 'local_transfer', 'custom')) as bank_methods_count,
      max(pm.updated_at) as method_updated_at
    from public.payout_methods pm
    where pm.active
      and (
        v_scope = 'all'
        or (v_scope = 'bank' and pm.method in ('iban', 'local_transfer', 'custom'))
        or (v_scope = 'crypto' and pm.method = 'crypto')
      )
    group by pm.user_id
  ),
  base as (
    select
      s.user_id,
      s.methods_count,
      s.bank_methods_count,
      s.method_updated_at,
      pr.username,
      u.email,
      pr.avatar_url,
      pr.country_code,
      pp.status as account_status,
      pr.created_at as member_since,
      coalesce(kv.status::text, 'required') as kyc_status,
      coalesce(w.pending_minor, 0) as pending_minor,
      coalesce(w.available_minor, 0) as available_minor,
      coalesce(w.in_transaction_minor, 0) as in_transaction_minor,
      coalesce(w.withdrawn_minor, 0) as withdrawn_minor,
      w.updated_at as wallet_updated_at,
      req.id as open_id,
      req.amount_minor as open_amount_minor,
      req.status as open_status,
      req.requested_at as open_requested_at,
      req.provider as open_provider,
      req.provider_reference as open_provider_reference,
      coalesce(paid.total_minor, 0) as paid_total_minor,
      coalesce(paid.cnt, 0) as paid_count,
      lastw.last_withdrawal_at,
      greatest(w.updated_at, s.method_updated_at, lastw.last_withdrawal_at) as activity
    from scoped s
    join public.profiles pr on pr.id = s.user_id
    join auth.users u on u.id = s.user_id
    left join public.profiles_private pp on pp.user_id = s.user_id
    left join public.kyc_verifications kv on kv.user_id = s.user_id
    left join public.earnings_wallets w on w.user_id = s.user_id
    left join lateral (
      select wr.id, wr.amount_minor, wr.status, wr.requested_at, wr.provider, wr.provider_reference
      from public.withdrawal_requests wr
      where wr.user_id = s.user_id
        and wr.status in ('pending', 'under_review', 'approved', 'processing')
      order by wr.requested_at desc
      limit 1
    ) req on true
    left join lateral (
      select coalesce(sum(wr.amount_minor), 0) as total_minor, count(*) as cnt
      from public.withdrawal_requests wr
      where wr.user_id = s.user_id and wr.status = 'completed'
    ) paid on true
    left join lateral (
      select max(wr.requested_at) as last_withdrawal_at
      from public.withdrawal_requests wr
      where wr.user_id = s.user_id
    ) lastw on true
  ),
  filtered as (
    select b.*
    from base b
    where (
        v_search is null
        or b.username ilike v_like
        or (v_email_ok and b.email ilike v_like)
        or exists (
          select 1 from public.payout_methods pm2
          where pm2.user_id = b.user_id and pm2.active
            and (
              pm2.account_holder ilike v_like
              or coalesce(pm2.bank_name, '') ilike v_like
              or coalesce(pm2.payout_details, '') ilike v_like
              or coalesce(pm2.note, '') ilike v_like
              or coalesce(pm2.iban, '') ilike v_like
              or coalesce(pm2.account_number, '') ilike v_like
            )
        )
      )
      and (
        v_filter = 'all'
        or (v_filter = 'open' and b.open_id is not null)
        or (v_filter = 'ready' and b.open_id is null and b.available_minor > 0)
        or (v_filter = 'paid' and (b.paid_count > 0 or b.withdrawn_minor > 0))
      )
  ),
  paged as (
    select
      b.user_id,
      (b.open_id is not null) as has_open,
      (b.open_id is null and b.available_minor > 0) as has_ready,
      b.activity,
      jsonb_build_object(
        'user_id', b.user_id,
        'username', b.username,
        'email', case when v_email_ok then b.email else null end,
        'avatar_url', b.avatar_url,
        'country_code', b.country_code,
        'account_status', b.account_status,
        'member_since', b.member_since,
        'kyc_status', b.kyc_status,
        'pending_minor', b.pending_minor,
        'available_minor', b.available_minor,
        'in_transaction_minor', b.in_transaction_minor,
        'withdrawn_minor', b.withdrawn_minor,
        'wallet_updated_at', b.wallet_updated_at,
        'paid_total_minor', b.paid_total_minor,
        'paid_count', b.paid_count,
        'open_withdrawal', case when b.open_id is null then null else jsonb_build_object(
          'id', b.open_id,
          'amount_minor', b.open_amount_minor,
          'status', b.open_status::text,
          'requested_at', b.open_requested_at,
          'provider', b.open_provider,
          'provider_reference', b.open_provider_reference
        ) end,
        'last_withdrawal_at', b.last_withdrawal_at,
        'methods_count', b.methods_count,
        'bank_methods_count', b.bank_methods_count,
        'methods', coalesce(m.methods, '[]'::jsonb),
        'latest_activity_at', b.activity
      ) as row
    from filtered b
    left join lateral (
      select jsonb_agg(jsonb_build_object(
        'id', pm.id,
        'method', pm.method,
        'account_holder', pm.account_holder,
        'bank_name', pm.bank_name,
        'iban', pm.iban,
        'account_number', pm.account_number,
        'bank_country', pm.bank_country,
        'bank_address', pm.bank_address,
        'payout_details', pm.payout_details,
        'note', pm.note,
        'currency', pm.currency,
        'is_default', pm.is_default,
        'active', pm.active,
        'asset', pm.asset,
        'network', pm.network,
        'address', pm.address,
        'address_last4', pm.address_last4,
        'created_at', pm.created_at,
        'updated_at', pm.updated_at
      ) order by (pm.method = 'crypto'), pm.is_default desc, pm.updated_at desc) as methods
      from public.payout_methods pm
      where pm.user_id = b.user_id and pm.active
    ) m on true
    order by
      (b.open_id is not null) desc,
      (b.open_id is null and b.available_minor > 0) desc,
      b.activity desc nulls last
    limit v_limit offset v_offset
  )
  select
    (select count(*) from filtered),
    (
      select jsonb_build_object(
        'users', count(*),
        'bank_users', count(*) filter (where bank_methods_count > 0),
        'crypto_users', count(*) filter (where methods_count > bank_methods_count),
        'open_count', count(*) filter (where open_id is not null),
        'open_minor', coalesce(sum(open_amount_minor) filter (where open_id is not null), 0),
        'available_minor', coalesce(sum(available_minor), 0),
        'in_transaction_minor', coalesce(sum(in_transaction_minor), 0),
        'withdrawn_minor', coalesce(sum(withdrawn_minor), 0),
        'ready_count', count(*) filter (where open_id is null and available_minor > 0),
        'kyc_verified', count(*) filter (where kyc_status = 'verified'),
        'min_withdrawal_minor', v_min
      )
      from base
    ),
    (
      select coalesce(
        jsonb_agg(p.row order by p.has_open desc, p.has_ready desc, p.activity desc nulls last),
        '[]'::jsonb
      )
      from paged p
    )
  into v_total, v_summary, v_rows;

  return jsonb_build_object(
    'scope', v_scope,
    'filter', v_filter,
    'summary', v_summary,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;


-- ---------------------------------------------------------------------------
-- 6) admin_get_payout_user — ödeme merkezi kullanıcı detayı
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_payout_user(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_profile jsonb;
  v_wallet jsonb;
  v_kyc jsonb;
  v_methods jsonb;
  v_open jsonb;
  v_withdrawals jsonb;
  v_summary jsonb;
begin
  perform public.admin_require('withdrawals.view');

  select jsonb_build_object(
    'user_id', pr.id,
    'username', pr.username,
    'email', case when v_email_ok then u.email else null end,
    'avatar_url', pr.avatar_url,
    'country_code', pr.country_code,
    'gender', pr.gender,
    'account_status', pp.status,
    'language', pp.language,
    'identity_verified', pr.identity_verified,
    'member_since', pr.created_at
  )
  into v_profile
  from public.profiles pr
  join auth.users u on u.id = pr.id
  left join public.profiles_private pp on pp.user_id = pr.id
  where pr.id = p_user_id;

  if v_profile is null then
    raise exception 'user_not_found';
  end if;

  select jsonb_build_object(
    'pending_minor', coalesce(w.pending_minor, 0),
    'available_minor', coalesce(w.available_minor, 0),
    'in_transaction_minor', coalesce(w.in_transaction_minor, 0),
    'withdrawn_minor', coalesce(w.withdrawn_minor, 0),
    'receivable_minor', coalesce(w.receivable_minor, 0),
    'updated_at', w.updated_at
  )
  into v_wallet
  from (select 1) one
  left join public.earnings_wallets w on w.user_id = p_user_id;

  select jsonb_build_object(
    'status', coalesce(kv.status::text, 'required'),
    'decision_reason', kv.decision_reason,
    'submitted_at', kv.submitted_at,
    'reviewed_at', kv.reviewed_at
  )
  into v_kyc
  from (select 1) one
  left join public.kyc_verifications kv on kv.user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pm.id,
    'method', pm.method,
    'account_holder', pm.account_holder,
    'bank_name', pm.bank_name,
    'iban', pm.iban,
    'account_number', pm.account_number,
    'bank_country', pm.bank_country,
    'bank_address', pm.bank_address,
    'payout_details', pm.payout_details,
    'note', pm.note,
    'currency', pm.currency,
    'is_default', pm.is_default,
    'active', pm.active,
    'asset', pm.asset,
    'network', pm.network,
    'address', pm.address,
    'address_last4', pm.address_last4,
    'created_at', pm.created_at,
    'updated_at', pm.updated_at
  ) order by pm.active desc, (pm.method = 'crypto'), pm.is_default desc, pm.updated_at desc), '[]'::jsonb)
  into v_methods
  from public.payout_methods pm
  where pm.user_id = p_user_id;

  select jsonb_build_object(
    'id', wr.id,
    'amount_minor', wr.amount_minor,
    'currency', wr.currency,
    'status', wr.status::text,
    'payout_method_id', wr.payout_method_id,
    'payout_snapshot', wr.payout_snapshot,
    'client_reference', wr.client_reference,
    'provider', wr.provider,
    'provider_reference', wr.provider_reference,
    'failure_reason', wr.failure_reason,
    'requested_at', wr.requested_at,
    'resolved_at', wr.resolved_at,
    'updated_at', wr.updated_at
  )
  into v_open
  from public.withdrawal_requests wr
  where wr.user_id = p_user_id
    and wr.status in ('pending', 'under_review', 'approved', 'processing')
  order by wr.requested_at desc
  limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', wr.id,
    'amount_minor', wr.amount_minor,
    'currency', wr.currency,
    'status', wr.status::text,
    'payout_snapshot', wr.payout_snapshot,
    'provider', wr.provider,
    'provider_reference', wr.provider_reference,
    'failure_reason', wr.failure_reason,
    'requested_at', wr.requested_at,
    'resolved_at', wr.resolved_at
  ) order by wr.requested_at desc), '[]'::jsonb)
  into v_withdrawals
  from (
    select *
    from public.withdrawal_requests wr
    where wr.user_id = p_user_id
    order by wr.requested_at desc
    limit 25
  ) wr;

  select jsonb_build_object(
    'paid_total_minor', coalesce(paid.total_minor, 0),
    'paid_count', coalesce(paid.cnt, 0),
    'open_minor', case when v_open is null then 0 else (v_open ->> 'amount_minor')::bigint end,
    'withdrawals_count', coalesce(allw.cnt, 0),
    'documents_count', (select count(*) from public.wallet_documents wd where wd.user_id = p_user_id),
    'kyc_verified', (v_kyc ->> 'status') = 'verified',
    'min_withdrawal_minor', fs.min_withdrawal_minor,
    'payout_provider', fs.payout_provider
  )
  into v_summary
  from (select 1) one
  left join public.finance_settings fs on fs.id = 1
  left join lateral (
    select coalesce(sum(wr.amount_minor), 0) as total_minor, count(*) as cnt
    from public.withdrawal_requests wr
    where wr.user_id = p_user_id and wr.status = 'completed'
  ) paid on true
  left join lateral (
    select count(*) as cnt
    from public.withdrawal_requests wr
    where wr.user_id = p_user_id
  ) allw on true;

  return jsonb_build_object(
    'profile', v_profile,
    'wallet', v_wallet,
    'kyc', v_kyc,
    'methods', v_methods,
    'open_withdrawal', v_open,
    'withdrawals', v_withdrawals,
    'summary', v_summary
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7) admin_start_payout — yönetici kullanıcı adına ödeme başlatır
-- ---------------------------------------------------------------------------
create or replace function public.admin_start_payout(
  p_user_id uuid,
  p_amount_minor integer,
  p_payout_method_id uuid default null,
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
  v_kyc text;
  v_provider text;
  v_existing uuid;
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
        'reused', true
      );
    end if;
  end if;

  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if p_amount_minor is null or p_amount_minor < 1 then
    raise exception 'invalid_amount';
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

  if not found or v_wallet.available_minor < p_amount_minor then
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
    'note', v_method.note
  );

  update public.earnings_wallets
  set available_minor = available_minor - p_amount_minor,
      in_transaction_minor = in_transaction_minor + p_amount_minor
  where user_id = p_user_id;

  v_ref := 'ADM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
  v_provider := coalesce(
    nullif(btrim(coalesce(v_settings.payout_provider, '')), ''),
    case when v_method.method = 'crypto'
      then 'Crypto stablecoin (manual)' else 'Manual' end
  );

  insert into public.withdrawal_requests (
    user_id, amount_minor, status, payout_method_id, payout_snapshot,
    client_reference, provider, provider_reference, failure_reason, requested_at
  )
  values (
    p_user_id, p_amount_minor, 'under_review', v_method.id, v_payload,
    v_ref, v_provider, null, null, now()
  )
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id, idempotency_key
  )
  values (
    v_req.id, p_user_id, 'admin_started', 'under_review', v_uid, p_idempotency_key
  );

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    v_uid, 'withdrawal_status_changed', p_user_id,
    'withdrawal_requests', v_req.id,
    jsonb_build_object(
      'status', 'under_review',
      'source', 'admin',
      'amount_minor', p_amount_minor,
      'payout_method_id', v_method.id,
      'method', v_method.method,
      'kyc_status', v_kyc
    )
  );

  perform public.notify_finance(
    p_user_id, 'withdrawal_review',
    jsonb_build_object(
      'withdrawal_id', v_req.id,
      'amount_minor', v_req.amount_minor,
      'reason', null
    )
  );

  perform public.admin_log(
    'withdrawal_started', 'withdrawal_requests', v_req.id::text,
    null,
    jsonb_build_object(
      'status', 'under_review',
      'amount_minor', p_amount_minor,
      'payout_method_id', v_method.id,
      'method', v_method.method,
      'kyc_status', v_kyc
    ),
    'Yönetici ödeme başlattı'
  );

  return jsonb_build_object(
    'id', v_req.id,
    'user_id', v_req.user_id,
    'amount_minor', v_req.amount_minor,
    'status', v_req.status::text,
    'reused', false
  );
end;
$$;

revoke all on function public.admin_list_bank_method_users(text, text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_bank_method_users(text, text, text, integer, integer) to authenticated, service_role;

revoke all on function public.admin_get_payout_user(uuid) from public, anon;
grant execute on function public.admin_get_payout_user(uuid) to authenticated, service_role;

revoke all on function public.admin_start_payout(uuid, integer, uuid, text) from public, anon;
grant execute on function public.admin_start_payout(uuid, integer, uuid, text) to authenticated, service_role;

commit;
