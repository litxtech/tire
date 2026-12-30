-- Serbest ödeme yöntemi + "Ücret gönderildi" yönetim eylemi
--
-- 1) payout_methods.payout_details: kullanıcı ülkesine/bankasına göre ödeme
--    almak istediği bilgiyi serbest yazar (IBAN zorunluluğu yok).
-- 2) upsert_payout_method: 'custom' türü eklendi.
-- 3) create_withdrawal_request: snapshot'a payout_details dondurulur.
-- 4) erase_financial_records: payout_details kişisel veri olarak maskelenir.
-- 5) admin_complete_withdrawal: yönetici "ücret gönderildi" der; isteğe bağlı
--    belge (PDF/görsel) cüzdana eklenir ve kullanıcıya bildirim gider.
-- 6) notifications_enqueue_push: gönderim metni + belgeye derin bağlantı.
-- 7) admin_get_user: payout_methods çıktısına payout_details eklenir.

begin;

-- ---------------------------------------------------------------------------
-- 1) Kullanıcının serbestçe yazdığı ödeme bilgisi kolonu
-- ---------------------------------------------------------------------------
alter table public.payout_methods
  add column if not exists payout_details text;

alter table public.payout_methods
  drop constraint if exists payout_methods_payout_details_length_check;
alter table public.payout_methods
  add constraint payout_methods_payout_details_length_check
  check (payout_details is null or char_length(btrim(payout_details)) between 2 and 500);

alter table public.payout_methods
  drop constraint if exists payout_methods_method_check;
alter table public.payout_methods
  add constraint payout_methods_method_check
  check (method in ('iban', 'local_transfer', 'crypto', 'custom'));

alter table public.payout_methods
  drop constraint if exists payout_methods_channel;
alter table public.payout_methods
  add constraint payout_methods_channel check (
    (
      method = 'iban'
      and iban is not null and account_number is null
      and asset is null and network is null and address is null
      and payout_details is null
    )
    or (
      method = 'local_transfer'
      and account_number is not null and iban is null
      and asset is null and network is null and address is null
      and payout_details is null
    )
    or (
      method = 'crypto'
      and address is not null and iban is null and account_number is null
      and payout_details is null
    )
    or (
      method = 'custom'
      and payout_details is not null and iban is null and account_number is null
      and asset is null and network is null and address is null
    )
  );

-- ---------------------------------------------------------------------------
-- 2) upsert_payout_method — 'custom' dalı
-- ---------------------------------------------------------------------------
drop function if exists public.upsert_payout_method(
  uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text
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
  p_payout_details text default null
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
      address_last4, confirmed_at, payout_details
    )
    values (
      v_uid, v_method, v_holder, v_bank, v_iban, v_account,
      v_country, nullif(btrim(coalesce(p_bank_address, '')), ''), v_default,
      v_asset, v_network, v_address,
      case when v_address is not null then right(v_address, 4) else null end,
      case when v_address is not null then now() else null end,
      v_details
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
        payout_details = v_details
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
  uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text, text
) from public;
grant execute on function public.upsert_payout_method(
  uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text, text
) to authenticated;


-- ---------------------------------------------------------------------------
-- 3) create_withdrawal_request — snapshot'a payout_details dondurulur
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
    'iban_masked', case when v_method.iban is not null
      then repeat('*', greatest(char_length(v_method.iban) - 4, 0)) || right(v_method.iban, 4)
      else null end,
    'account_last4', case when v_method.account_number is not null
      then right(v_method.account_number, 4) else null end,
    'asset', v_method.asset,
    'network', v_method.network,
    -- Tam adres dondurulur: ödeme günü kullanıcı adresini değiştirse bile
    -- talep edildiği anki hedef kanıt olarak kalır.
    'address', v_method.address,
    'address_masked', public.crypto_address_mask(v_method.address),
    'address_last4', v_method.address_last4,
    -- Serbest ödeme bilgisi talebin oluştuğu andaki haliyle dondurulur.
    'payout_details', v_method.payout_details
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
-- 4) erase_financial_records — payout_details de kişisel veri olarak maskelenir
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
                                 'payout_details')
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
-- 5) admin_complete_withdrawal — "hesap kapandı / ücret gönderildi"
-- ---------------------------------------------------------------------------
-- Yönetici ödemenin yapıldığını işaretler; isteğe bağlı olarak PDF/görsel
-- belge (dekont, gönderim belgesi) cüzdana eklenir. Kullanıcıya
-- `withdrawal_completed` bildirimi gider; belge ekliyse bildirim doğrudan o
-- belgeyi açar ("Belgeler" sekmesi). Sağlayıcı referansı zorunlu değildir.
create or replace function public.admin_complete_withdrawal(
  p_withdrawal_id uuid,
  p_provider_reference text default null,
  p_idempotency_key text default null,
  p_document_storage_path text default null,
  p_document_mime_type text default null,
  p_document_size_bytes bigint default null,
  p_document_original_name text default null,
  p_document_title text default null,
  p_document_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_req public.withdrawal_requests;
  v_settings public.finance_settings;
  v_before jsonb;
  v_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_path text := btrim(coalesce(p_document_storage_path, ''));
  v_title text := btrim(coalesce(p_document_title, ''));
  v_note text := nullif(btrim(coalesce(p_document_note, '')), '');
  v_mime text := lower(btrim(coalesce(p_document_mime_type, '')));
  v_original text := nullif(left(btrim(coalesce(p_document_original_name, '')), 160), '');
  v_doc_id uuid;
  v_provider text;
begin
  perform public.admin_require('withdrawals.manage');

  if p_idempotency_key is not null then
    if exists (
      select 1 from public.withdrawal_events where idempotency_key = p_idempotency_key
    ) then
      select * into v_req from public.withdrawal_requests where id = p_withdrawal_id;
      return jsonb_build_object(
        'id', v_req.id,
        'status', v_req.status::text,
        'resolved_at', v_req.resolved_at,
        'provider_reference', v_req.provider_reference,
        'document_id', null
      );
    end if;
  end if;

  select * into v_req
  from public.withdrawal_requests
  where id = p_withdrawal_id
  for update;
  if not found then
    raise exception 'withdrawal_not_found';
  end if;

  if v_req.status not in ('pending', 'under_review', 'approved', 'processing') then
    raise exception 'invalid_state_transition';
  end if;

  if v_ref is not null and (char_length(v_ref) < 3 or char_length(v_ref) > 200) then
    raise exception 'invalid_provider_reference';
  end if;

  -- Belge doğrulaması hiçbir şey değiştirilmeden önce yapılır.
  if v_path <> '' then
    perform public.admin_require('users.wallet_documents.manage');
    if v_title = '' then
      v_title := 'Ödeme gönderim belgesi';
    end if;
    if char_length(v_title) < 2 or char_length(v_title) > 120 then
      raise exception 'invalid_document_title';
    end if;
    if v_note is not null and char_length(v_note) > 500 then
      raise exception 'invalid_document_note';
    end if;
    if v_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
      raise exception 'invalid_document_type';
    end if;
    if p_document_size_bytes is null
       or p_document_size_bytes < 1
       or p_document_size_bytes > 10485760 then
      raise exception 'invalid_document_size';
    end if;
    if split_part(v_path, '/', 1) <> v_req.user_id::text then
      raise exception 'invalid_document_path';
    end if;
    if v_path !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9_-]{0,80}(\.[A-Za-z0-9]{1,8})?$' then
      raise exception 'invalid_document_path';
    end if;
    if not exists (
      select 1 from storage.objects o
       where o.bucket_id = 'wallet-documents' and o.name = v_path
    ) then
      raise exception 'document_file_missing';
    end if;
  else
    v_title := null;
  end if;

  v_before := jsonb_build_object(
    'status', v_req.status::text,
    'provider', v_req.provider,
    'provider_reference', v_req.provider_reference
  );

  select * into v_settings from public.finance_settings where id = 1;
  -- Manuel gönderimde sağlayıcı anahtarı yoksa bile işlem kapanabilir.
  v_provider := coalesce(
    nullif(btrim(coalesce(v_req.provider, '')), ''),
    nullif(btrim(coalesce(v_settings.payout_provider, '')), ''),
    'Manual'
  );

  if v_path <> '' then
    insert into public.wallet_documents (
      user_id, kind, title, note, storage_path, mime_type, size_bytes, original_name, uploaded_by
    )
    values (
      v_req.user_id, 'transfer', v_title, v_note, v_path, v_mime,
      p_document_size_bytes, v_original, v_uid
    )
    returning id into v_doc_id;

    perform public.admin_log(
      'wallet_document_added',
      'wallet_documents',
      v_doc_id::text,
      null,
      jsonb_build_object(
        'target_user_id', v_req.user_id,
        'kind', 'transfer',
        'title', v_title,
        'note', v_note,
        'mime_type', v_mime,
        'size_bytes', p_document_size_bytes,
        'storage_path', v_path,
        'withdrawal_id', v_req.id
      ),
      v_title
    );
  end if;

  update public.earnings_wallets
  set in_transaction_minor = in_transaction_minor - v_req.amount_minor,
      withdrawn_minor = withdrawn_minor + v_req.amount_minor
  where user_id = v_req.user_id;

  update public.withdrawal_requests
  set status = 'completed',
      provider = v_provider,
      provider_reference = coalesce(v_ref, provider_reference),
      resolved_at = now()
  where id = v_req.id
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id,
    provider_reference, reason, idempotency_key
  )
  values (
    v_req.id, v_req.user_id, 'admin_completed', 'completed', v_uid,
    v_ref, null, p_idempotency_key
  );

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    v_uid, 'withdrawal_status_changed', v_req.user_id,
    'withdrawal_requests', v_req.id,
    jsonb_build_object('status', 'completed', 'document_id', v_doc_id)
  );

  perform public.notify_finance(
    v_req.user_id,
    'withdrawal_completed',
    jsonb_build_object(
      'withdrawal_id', v_req.id,
      'amount_minor', v_req.amount_minor,
      'reason', null,
      'document_id', v_doc_id,
      'document_kind', case when v_doc_id is not null then 'transfer' else null end,
      'title', case when v_doc_id is not null then v_title else null end
    )
  );

  perform public.admin_log(
    'withdrawal_status_changed', 'withdrawal_requests', v_req.id::text,
    v_before,
    jsonb_build_object(
      'status', v_req.status::text,
      'provider', v_req.provider,
      'provider_reference', v_req.provider_reference,
      'document_id', v_doc_id
    ),
    case when v_doc_id is not null then 'Ödeme gönderildi; belge eklendi' else 'Ödeme gönderildi' end
  );

  return jsonb_build_object(
    'id', v_req.id,
    'status', v_req.status::text,
    'resolved_at', v_req.resolved_at,
    'provider_reference', v_req.provider_reference,
    'document_id', v_doc_id
  );
end;
$$;

revoke all on function public.admin_complete_withdrawal(
  uuid, text, text, text, text, bigint, text, text, text
) from public, anon;
grant execute on function public.admin_complete_withdrawal(
  uuid, text, text, text, text, bigint, text, text, text
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6) Bildirim metni ve bağlantısı (canlı tanımdan yamalı)
-- ---------------------------------------------------------------------------

create or replace function public.notifications_enqueue_push()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_lang text;
  v_username text;
  v_title text;
  v_body text;
  v_link text;
  v_post_id text;
  v_preview text;
  v_task_kind text;
  v_finance_kind text;
  v_title_json jsonb;
  v_coins text;
  v_amount text;
  v_relation_kind text;
begin
  -- Push'u başka bir tetikleyici/RPC tarafından üretilen türleri atla.
  if new.kind not in ('like', 'comment', 'friend_accept', 'task', 'finance') then
    return new;
  end if;

  -- Tercih ve cihaz yoksa kuyruk şişirilmez.
  if not public.notifications_enabled(new.user_id, new.kind) then
    return new;
  end if;
  if not exists (
    select 1 from public.push_devices d
    where d.user_id = new.user_id and not d.disabled
  ) then
    return new;
  end if;

  select pp.language into v_lang
  from public.profiles_private pp
  where pp.user_id = new.user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if new.actor_id is not null then
    select pr.username into v_username
    from public.profiles pr
    where pr.id = new.actor_id;
  end if;
  v_username := coalesce(nullif(v_username, ''), 'Sigo');

  if new.kind = 'like' then
    v_post_id := new.data ->> 'post_id';
    v_title := case when v_lang = 'tr' then 'Yeni beğeni' else 'New like' end;
    v_body := case
      when v_lang = 'tr' then '@' || v_username || ' gönderini beğendi.'
      else '@' || v_username || ' liked your post.'
    end;
    v_link := case
      when v_post_id is not null then '/post/' || v_post_id
      else '/notifications'
    end;

  elsif new.kind = 'comment' then
    v_post_id := new.data ->> 'post_id';
    v_preview := left(coalesce(new.data ->> 'body', ''), 120);
    v_title := case when v_lang = 'tr' then 'Yeni yorum' else 'New comment' end;
    if v_preview <> '' then
      v_body := '@' || v_username || ': ' || v_preview;
    elsif coalesce((new.data ->> 'reply')::boolean, false) then
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' yorumuna yanıt verdi.'
        else '@' || v_username || ' replied to your comment.'
      end;
    else
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' gönderine yorum yaptı.'
        else '@' || v_username || ' commented on your post.'
      end;
    end if;
    v_link := case
      when v_post_id is not null then '/post/' || v_post_id
      else '/notifications'
    end;

  elsif new.kind = 'friend_accept' then
    v_relation_kind := new.data ->> 'relation_kind';
    if v_relation_kind = 'partner' then
      v_title := case
        when v_lang = 'tr' then 'Sevgili isteğin kabul edildi'
        else 'Partner request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' sevgili isteğini kabul etti.'
        else '@' || v_username || ' accepted your partner request.'
      end;
    elsif v_relation_kind = 'dost' then
      v_title := case
        when v_lang = 'tr' then 'Dostluk isteğin kabul edildi'
        else 'Close friend request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' dostluk isteğini kabul etti.'
        else '@' || v_username || ' accepted your close friend request.'
      end;
    else
      v_title := case
        when v_lang = 'tr' then 'Arkadaşlık isteğin kabul edildi'
        else 'Friend request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' arkadaşlık isteğini kabul etti.'
        else '@' || v_username || ' accepted your friend request.'
      end;
    end if;
    v_link := case
      when v_relation_kind in ('dost', 'partner') then '/u/' || v_username
      else '/friends'
    end;

  elsif new.kind = 'task' then
    v_task_kind := new.data ->> 'task_kind';
    v_title_json := new.data -> 'title';
    if jsonb_typeof(v_title_json) = 'object' then
      v_title := coalesce(
        v_title_json ->> v_lang,
        v_title_json ->> 'en',
        v_title_json ->> 'tr'
      );
    elsif jsonb_typeof(v_title_json) = 'string' then
      v_title := v_title_json #>> '{}';
    end if;

    if v_title is null or v_title = '' then
      v_title := case v_task_kind
        when 'daily_tasks' then
          case when v_lang = 'tr' then 'Günlük görevlerin hazır' else 'Your daily tasks are ready' end
        when 'task_completed' then
          case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
        when 'reward_credited' then
          case when v_lang = 'tr' then 'Ödül cüzdanına eklendi' else 'Reward added to your wallet' end
        when 'weekly_expiring' then
          case when v_lang = 'tr' then 'Haftalık görevin süresi doluyor' else 'Weekly task is expiring' end
        when 'campaign_started' then
          case when v_lang = 'tr' then 'Yeni kampanya başladı' else 'A new campaign started' end
        else
          case when v_lang = 'tr' then 'Yeni görev bildirimi' else 'New task notification' end
      end;
    end if;

    v_coins := new.data ->> 'coins';
    if v_task_kind = 'reward_credited' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin cüzdanına eklendi.'
        else v_coins || ' coins added to your wallet.'
      end;
    elsif v_task_kind = 'task_available' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin kazanmak için göreve dokun.'
        else 'Tap the task to earn ' || v_coins || ' coins.'
      end;
    else
      v_body := case
        when v_lang = 'tr' then 'Görevlerine göz at.'
        else 'Open your tasks to see the details.'
      end;
    end if;
    v_link := coalesce(nullif(new.data ->> 'deep_link', ''), '/tasks');

  elsif new.kind = 'finance' then
    v_finance_kind := new.data ->> 'finance_kind';
    v_title := case v_finance_kind
      when 'earning_created' then
        case when v_lang = 'tr' then 'Yeni kazanç eklendi' else 'New earnings added' end
      when 'earnings_available' then
        case when v_lang = 'tr' then 'Kazancın çekilebilir durumda' else 'Your earnings are available' end
      when 'wallet_document' then
        case when v_lang = 'tr' then 'Cüzdanına belge eklendi' else 'A document was added to your wallet' end
      when 'coin_purchase' then
        case when v_lang = 'tr' then 'Coinler hesabına yüklendi' else 'Coins added to your account' end
      when 'coin_payment_refunded' then
        case when v_lang = 'tr' then 'Coin yüklemen iade edildi' else 'Coin purchase refunded' end
      when 'refund_clawback' then
        case when v_lang = 'tr' then 'Kazancın geri alındı' else 'Your earnings were reversed' end
      when 'withdrawal_requested' then
        case when v_lang = 'tr' then 'Para çekme talebin alındı' else 'Withdrawal request received' end
      when 'withdrawal_review' then
        case when v_lang = 'tr' then 'Para çekme talebin inceleniyor' else 'Withdrawal under review' end
      when 'withdrawal_approved' then
        case when v_lang = 'tr' then 'Para çekme talebin onaylandı' else 'Withdrawal approved' end
      when 'withdrawal_processing' then
        case when v_lang = 'tr' then 'Ödemen işleniyor' else 'Your payout is processing' end
      when 'withdrawal_completed' then
        case when v_lang = 'tr' then 'Ödemen gönderildi' else 'Your payout was sent' end
      when 'withdrawal_failed' then
        case when v_lang = 'tr' then 'Ödeme tamamlanamadı' else 'Payout could not be completed' end
      when 'withdrawal_rejected' then
        case when v_lang = 'tr' then 'Para çekme talebin reddedildi' else 'Withdrawal rejected' end
      when 'withdrawal_cancelled' then
        case when v_lang = 'tr' then 'Para çekme talebin iptal edildi' else 'Withdrawal cancelled' end
      when 'kyc_pending' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman inceleniyor' else 'Your identity check is under review' end
      when 'kyc_verified' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman tamamlandı' else 'Your identity is verified' end
      when 'kyc_rejected' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman reddedildi' else 'Your identity check was rejected' end
      when 'kyc_resubmission' then
        case when v_lang = 'tr' then 'Kimlik belgeni yeniden yükle' else 'Please upload your ID again' end
      else
        case when v_lang = 'tr' then 'Kazanç bildirimi' else 'Earnings notification' end
    end;

    v_amount := case
      when new.data ->> 'net_minor' is not null
        then to_char((new.data ->> 'net_minor')::numeric / 100, 'FM999999990.00')
      when new.data ->> 'amount_minor' is not null
        then to_char((new.data ->> 'amount_minor')::numeric / 100, 'FM999999990.00')
      else null
    end;

    v_coins := new.data ->> 'coins';
    if v_finance_kind = 'wallet_document' then
      v_body := case
        when v_lang = 'tr' then
          case when coalesce(new.data ->> 'title', '') <> ''
            then 'Cüzdanına yeni bir belge eklendi: ' || (new.data ->> 'title') || '. Görmek için dokun.'
            else 'Cüzdanına yeni bir belge eklendi. Görmek için dokun.'
          end
        else
          case when coalesce(new.data ->> 'title', '') <> ''
            then 'A new document was added to your wallet: ' || (new.data ->> 'title') || '. Tap to view.'
            else 'A new document was added to your wallet. Tap to view.'
          end
      end;
    elsif v_finance_kind = 'coin_purchase' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin cüzdanına yüklendi.'
        else v_coins || ' coins were added to your wallet.'
      end;
    elsif v_finance_kind = 'coin_payment_refunded' then
      v_body := case
        when v_lang = 'tr' then 'Coin yüklemen için yapılan ödeme iade edildi.'
        else 'The payment for your coin purchase was refunded.'
      end;
    elsif v_finance_kind = 'earning_created' and v_amount is not null then
      v_body := case
        when v_lang = 'tr' then 'Kazancın cüzdanına eklendi: $' || v_amount
        else 'Earnings added to your wallet: $' || v_amount
      end;
    elsif v_finance_kind = 'withdrawal_completed' then
      v_body := case
        when v_lang = 'tr' then
          case when v_amount is not null
            then 'Paranız gönderildi: $' || v_amount
              || '. Bankanın işlem süresine göre hesabınıza iletilecektir.'
            else 'Paranız gönderildi. Bankanın işlem süresine göre hesabınıza iletilecektir.'
          end
        else
          case when v_amount is not null
            then 'Your payment of $' || v_amount
              || ' has been sent. It will reach your account according to your bank''s processing time.'
            else 'Your payment has been sent. It will reach your account according to your bank''s processing time.'
          end
      end;
    else
      v_body := case
        when v_lang = 'tr' then 'Cüzdanındaki son hareketi görmek için dokun.'
        else 'Tap to see the latest wallet activity.'
      end;
    end if;

    v_link := case
      when v_finance_kind = 'wallet_document' then
        case when coalesce(new.data ->> 'document_id', '') <> ''
          then '/wallet?tab=documents&doc=' || (new.data ->> 'document_id')
          else '/wallet?tab=documents'
        end
      when v_finance_kind = 'withdrawal_completed'
        and coalesce(new.data ->> 'document_id', '') <> '' then
        '/wallet?tab=documents&doc=' || (new.data ->> 'document_id')
      when v_finance_kind = 'coin_purchase' then '/wallet'
      when v_finance_kind like 'withdrawal%' then '/earnings/withdrawals'
      when v_finance_kind like 'kyc%' then '/earnings/kyc'
      else '/earnings/history'
    end;
  end if;

  if v_title is null or v_title = '' or v_body is null or v_body = '' then
    return new;
  end if;
  if v_link is null or v_link !~ '^/' then
    v_link := '/notifications';
  end if;

  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  values (
    new.user_id,
    new.kind,
    'notification:' || new.id::text,
    jsonb_build_object(
      'title', v_title,
      'body', v_body,
      'data', jsonb_build_object(
        'deep_link', v_link,
        'type', new.kind,
        'notification_id', new.id::text
      )
    )
  )
  on conflict (dedupe_key) do nothing;

  return new;
end;
$function$;


-- ---------------------------------------------------------------------------
-- 7) admin_get_user — payout_methods çıktısına payout_details eklenir
-- ---------------------------------------------------------------------------

create or replace function public.admin_get_user(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_finance_ok boolean := public.admin_has_permission('finance.view');
  v_profile public.profiles;
  v_private public.profiles_private;
  v_email text;
  v_confirmed timestamptz;
  v_presence timestamptz;
  v_wallet jsonb;
  v_earnings jsonb;
  v_methods jsonb := '[]'::jsonb;
  v_counts jsonb;
  v_del jsonb;
  v_out jsonb;
begin
  perform public.admin_require('users.view');

  select * into v_profile from public.profiles where id = p_user_id;

  -- Silinmiş hesap ayırt edici: profil satırı tombstone (kendi silme) veya
  -- hiç yok (yönetici sert silmesi / geri yükleme bekleyen). Her iki durumda
  -- de arşiv kaydı varsa sayfa boş kabuk yerine KİMLİĞİ gösterir.
  v_del := public.deleted_user_identity(p_user_id);

  if not found and v_del is null then
    raise exception 'user_not_found';
  end if;

  select * into v_private from public.profiles_private where user_id = p_user_id;

  begin
    select email, email_confirmed_at into v_email, v_confirmed
    from auth.users where id = p_user_id;
  exception when others then
    v_email := null;
    v_confirmed := null;
  end;

  -- Anonimleştirilmiş kablo adresi (`deleted+…@deleted.invalid`) kimlik
  -- sayılmaz; arşivde gerçek adres varsa o kullanılır.
  if v_email like 'deleted+%@deleted.invalid' then
    v_email := null;
    v_confirmed := null;
  end if;

  select last_seen_at into v_presence from public.user_presence where user_id = p_user_id;

  select jsonb_build_object(
    'purchased_coins', cw.purchased_coins,
    'bonus_coins', cw.bonus_coins,
    'spent_coins', cw.spent_coins,
    'total_coins', cw.purchased_coins + cw.bonus_coins
  )
  into v_wallet
  from public.coin_wallets cw where cw.user_id = p_user_id;

  select jsonb_build_object(
    'pending_minor', ew.pending_minor,
    'available_minor', ew.available_minor,
    'in_transaction_minor', ew.in_transaction_minor,
    'withdrawn_minor', ew.withdrawn_minor
  )
  into v_earnings
  from public.earnings_wallets ew where ew.user_id = p_user_id;

  if v_finance_ok then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', pm.id,
      'method', pm.method,
      'account_holder', pm.account_holder,
      'bank_name', pm.bank_name,
      'bank_country', pm.bank_country,
      'iban', pm.iban,
      'account_number', pm.account_number,
      'bank_address', pm.bank_address,
      'payout_details', pm.payout_details,
      'iban_last4', case when pm.iban is not null then right(pm.iban, 4) else null end,
      'account_last4', case when pm.account_number is not null then right(pm.account_number, 4) else null end,
      'asset', pm.asset,
      'network', pm.network,
      'address', pm.address,
      'crypto_last4', pm.address_last4,
      'crypto_confirmed_at', pm.confirmed_at,
      'is_default', pm.is_default,
      'active', pm.active,
      'created_at', pm.created_at
    ) order by pm.created_at desc), '[]'::jsonb)
    into v_methods
    from public.payout_methods pm
    where pm.user_id = p_user_id;
  end if;

  select jsonb_build_object(
    'calls_total', (select count(*) from public.calls c where c.caller_id = p_user_id or c.callee_id = p_user_id),
    'reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id),
    'open_reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id and r.status in ('open', 'reviewing')),
    'blocks_made', (select count(*) from public.blocks b where b.blocker_id = p_user_id),
    'withdrawals_total', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id),
    'pending_withdrawals', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id and w.status in ('pending', 'under_review', 'approved', 'processing')),
    'support_tickets_open', (select count(*) from public.support_tickets s where s.user_id = p_user_id and s.status in ('open', 'in_progress', 'waiting_user'))
  )
  into v_counts;

  v_out := jsonb_build_object(
    'user_id', coalesce(v_profile.id, p_user_id),
    'username', v_profile.username,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'bio', v_profile.bio,
    'avatar_url', v_profile.avatar_url,
    'country_code', v_profile.country_code,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at,
    'price_per_minute', v_profile.price_per_minute,
    'discoverable', v_profile.discoverable,
    'email', case when v_email_ok then v_email else null end,
    'email_confirmed_at', case when v_email_ok then v_confirmed else null end,
    'birth_date', v_private.birth_date,
    'language', v_private.language,
    'status', v_private.status,
    'legacy_role', v_private.role,
    'show_last_seen', v_private.show_last_seen,
    'age_verification', (
      select jsonb_build_object('status', av.status, 'provider', av.provider, 'reviewed_at', av.reviewed_at)
      from public.age_verifications av where av.user_id = p_user_id
    ),
    'kyc', (
      select jsonb_build_object(
        'status', kv.status,
        'provider', kv.provider,
        'provider_reference', kv.provider_reference,
        'decision_reason', kv.decision_reason,
        'submitted_at', kv.submitted_at,
        'reviewed_at', kv.reviewed_at
      )
      from public.kyc_verifications kv where kv.user_id = p_user_id
    ),
    'admin_member', (
      select jsonb_build_object(
        'role', am.role, 'active', am.active, 'mfa_required', am.mfa_required,
        'display_name', am.display_name, 'created_at', am.created_at
      )
      from public.admin_members am where am.user_id = p_user_id
    ),
    'last_seen_at', v_presence,
    'online', coalesce(v_presence >= now() - interval '5 minutes', false),
    'coin_wallet', coalesce(v_wallet, jsonb_build_object(
      'purchased_coins', 0, 'bonus_coins', 0, 'spent_coins', 0, 'total_coins', 0
    )),
    'earnings_wallet', coalesce(v_earnings, jsonb_build_object(
      'pending_minor', 0, 'available_minor', 0, 'in_transaction_minor', 0, 'withdrawn_minor', 0
    )),
    'payout_methods', v_methods,
    'counts', v_counts
  );

  -- Arşiv kimliği YALNIZCA dolu alanları taşır (jsonb_strip_nulls), bu yüzden
  -- canlı bir değeri asla silemez; silinmiş hesapta ise tombstone artığının
  -- tamamı gerçek bilgiyle örtülür.
  if v_del is not null then
    v_out := v_out || (v_del -> 'identity')
             || jsonb_build_object('deletion', v_del -> 'deletion');
  end if;

  return v_out;
end;
$function$;

revoke all on function public.admin_get_user(uuid) from public;
grant execute on function public.admin_get_user(uuid) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270320000000', 'custom_payout_and_paid_action')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
