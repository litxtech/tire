-- =============================================================================
-- 20270228860000_crypto_payout_rail.sql
-- Kripto (stablecoin) ÖDEME RAYI — kullanıcı ve ajans varış adresi
-- =============================================================================
--
-- ÜRÜN KARARI
--   Kullanıcı ve ajanslar, banka hesabı yerine USDT/USDC ödeme adresi
--   kaydedebilir. Bu yalnızca bir VARış ADRESİDİR: kazanç hâlâ USD minor
--   olarak hesaplanır, coin bakiyesi kripto'ya çevrilmez, uygulamada hiçbir
--   kur/fees/bakiye gösterilmez. Ödeme manuel olarak admin tarafından yapılır
--   ve tx hash mevcut `provider_reference` alanına yazılır.
--
-- MEVCUT SİSTEMİ GENİŞLETİR, İKİNCİ BİR HAT KURMAZ
--   creator: payout_methods + withdrawal_requests + admin_transition_withdrawal
--   agency : agency_payout_profiles + agency_payouts + admin_agency_payout_action
--   Hattaki para matematiği, durum makinesi, hold/blok accounting ve
--   immutable kayıtlar bu migration'da DEĞİŞMEZ.
--
-- MAĞAZA GÜVENLİĞİ (Apple 3.1.5 / 2.5.19 / 2.3.1(a), Google Blockchain policy)
--   * Varsayılan KAPALI: finance_settings.crypto_payouts_enabled = false.
--     Kod depoda bulunur, üretimde kapalıdır; Review notlarında beyan edilir.
--   * crypto_blocked_countries varsayılan ['TR'] — TCMB 16.04.2021/31456
--     kripto varlıkların ödemede kullanılmasını yasaklar.
--   * crypto_blocked_platforms ('ios' / 'android') mağaza incelemesi için
--     cihaz bazlı acil kapıdır: yeni adres kaydı derlemeye göre kapanır,
--     AMA mevcut adresin ödemesi engellenmez — para cihazdan bağımsız akar.
--   * Alan/adlandırma nötr: "ödeme adresi", kayıtta "wallet/cüzdan" sözcüğü
--     yoktur; RPC adları ve hata tokenları bank rayıyla aynı düzledir.
--   * Zincir üstü bir şey satıcısı değiliz: adres doğrulama + manuel settlement.
--
-- İLKE: finansal kayıt silinmez. Düzeltme/reversal mevcut hatlarda; burada
-- yalnızca ek kolon, ek kontrol ve ek okuma/yazma uçları vardır.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) finance_settings — tek anahtar + ağ/asset/ülke izin listesi
-- -----------------------------------------------------------------------------
alter table public.finance_settings
  add column if not exists crypto_payouts_enabled boolean not null default false,
  add column if not exists crypto_assets text[] not null default array['usdt', 'usdc'],
  add column if not exists crypto_networks text[] not null default array['tron', 'ethereum', 'polygon'],
  add column if not exists crypto_blocked_countries text[] not null default array['TR'],
  -- Mağaza incelemesi için cihaz bazlı acil kapı: 'ios' / 'android'.
  -- Boş liste = hiçbir platform engelli değil (bugünkü davranış).
  add column if not exists crypto_blocked_platforms text[] not null default '{}'::text[],
  add column if not exists crypto_updated_at timestamptz;

do $$ begin
  alter table public.finance_settings
    add constraint finance_settings_crypto_assets check (
      coalesce(array_length(crypto_assets, 1), 0) between 1 and 2
      and crypto_assets <@ array['usdt', 'usdc']::text[]
    );
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.finance_settings
    add constraint finance_settings_crypto_networks check (
      coalesce(array_length(crypto_networks, 1), 0) between 1 and 3
      and crypto_networks <@ array['tron', 'ethereum', 'polygon']::text[]
    );
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.finance_settings
    add constraint finance_settings_crypto_platforms check (
      crypto_blocked_platforms is not null
      and coalesce(array_length(crypto_blocked_platforms, 1), 0) <= 2
      and crypto_blocked_platforms <@ array['ios', 'android']::text[]
    );
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.finance_settings
    add constraint finance_settings_crypto_blocked check (
      crypto_blocked_countries is not null
      and coalesce(array_length(crypto_blocked_countries, 1), 0) <= 250
      and array_to_string(coalesce(crypto_blocked_countries, '{}')::text[], ',')
          ~ '^([A-Z]{2}(,[A-Z]{2})*)?$'
    );
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 2) payout_methods — üçüncü varış türü: crypto
--    Format doğrulaması IBAN'daki gibi tablo CHECK'i içinde değil,
--    doğrulama fonksiyonu + RPC içindedir (erasure 'REDACTED' ile bozulmaz).
-- -----------------------------------------------------------------------------
alter table public.payout_methods
  add column if not exists asset text,
  add column if not exists network text,
  add column if not exists address text,
  add column if not exists address_last4 text,
  add column if not exists confirmed_at timestamptz;

alter table public.payout_methods
  drop constraint if exists payout_methods_method_check;
alter table public.payout_methods
  add constraint payout_methods_method_check
  check (method in ('iban', 'local_transfer', 'crypto'));

alter table public.payout_methods
  drop constraint if exists payout_methods_asset_check;
alter table public.payout_methods
  add constraint payout_methods_asset_check
  check (asset is null or asset in ('usdt', 'usdc'));

alter table public.payout_methods
  drop constraint if exists payout_methods_network_check;
alter table public.payout_methods
  add constraint payout_methods_network_check
  check (network is null or network in ('tron', 'ethereum', 'polygon'));

alter table public.payout_methods
  drop constraint if exists payout_methods_address_length_check;
alter table public.payout_methods
  add constraint payout_methods_address_length_check
  check (address is null or char_length(address) between 8 and 62);

-- Kripto varışlarında banka adı anlamsızdır; zorunlu tutmak uydurma veri doğurur.
alter table public.payout_methods alter column bank_name drop not null;
alter table public.payout_methods
  drop constraint if exists payout_methods_bank_name_check;
alter table public.payout_methods
  add constraint payout_methods_bank_name_check
  check (bank_name is null or char_length(btrim(bank_name)) between 1 and 120);

alter table public.payout_methods
  drop constraint if exists payout_methods_channel;
alter table public.payout_methods
  add constraint payout_methods_channel check (
    (
      method = 'iban'
      and iban is not null and account_number is null
      and asset is null and network is null and address is null
    )
    or (
      method = 'local_transfer'
      and account_number is not null and iban is null
      and asset is null and network is null and address is null
    )
    or (
      method = 'crypto'
      and address is not null and iban is null and account_number is null
    )
  );

create index if not exists payout_methods_crypto_idx
  on public.payout_methods (user_id, created_at desc)
  where method = 'crypto';

-- -----------------------------------------------------------------------------
-- 3) Doğrulama yardımcıları
-- -----------------------------------------------------------------------------

-- Adres biçimi: TRON base58 (T + 33), EVM 0x + 40 hex.
-- EVM zincirlerinde tüm-sıfır ve tüm-dEaD adresleri reddedilir. TRON'un
-- null adresi (41 + 20 sıfır bayt, base58check) doğrulanmış sabittir.
create or replace function public.is_valid_crypto_address(
  p_asset text,
  p_network text,
  p_address text
)
returns boolean
language sql
immutable
as $$
  select coalesce(
    p_asset in ('usdt', 'usdc')
    and p_address is not null
    and (
      (
        p_network = 'tron'
        and p_address ~ '^T[1-9A-HJ-NP-Za-km-z]{33}$'
        and p_address <> 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb'
      )
      or (
        p_network in ('ethereum', 'polygon')
        and p_address ~ '^0x[0-9a-fA-F]{40}$'
        and lower(p_address) not in (
          '0x0000000000000000000000000000000000000000',
          '0x000000000000000000000000000000000000dead'
        )
      )
    ),
    false
  );
$$;

-- Panel/liste göstergesi. Ham adres yalnızca sahibine ve yetkili yöneticiye.
create or replace function public.crypto_address_mask(p_address text)
returns text
language sql
immutable
as $$
  select case
    when p_address is null then null
    when char_length(p_address) <= 12 then p_address
    else left(p_address, 6) || '…' || right(p_address, 6)
  end;
$$;

-- Tek kapı noktası: hem kullanıcı hem ajans tarafı bunu sorar.
-- p_country NULL ise yalnızca global anahtara bakılır.
-- Eski tek argümanlı imza düşürülür: aksi hâlde PostgREST iki overload arasında
-- karar veremez (PGRST203). Çağrı noktaları zaten pozitif ilk argümanı verir.
drop function if exists public.crypto_payout_gate(text);

create or replace function public.crypto_payout_gate(
  p_country text default null,
  p_platform text default null
)
returns table (enabled boolean, reason text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    fs.crypto_payouts_enabled
      and (p_country is null or not (upper(p_country) = any (fs.crypto_blocked_countries)))
      and (v_plat = '' or not (v_plat = any (fs.crypto_blocked_platforms))) as enabled,
    case
      when not fs.crypto_payouts_enabled then 'disabled'
      when p_country is not null and upper(p_country) = any (fs.crypto_blocked_countries)
        then 'country_blocked'
      when v_plat <> '' and v_plat = any (fs.crypto_blocked_platforms)
        then 'platform_blocked'
      else null
    end as reason
  from public.finance_settings fs
  -- Yalnızca mağaza inceleme riski taşıyan iki gerçek cihaz ailesi tanınır;
  -- 'web', 'windows' gibi diğer istemciler kapıyı etkilemez.
  cross join lateral (
    select case
      when lower(btrim(coalesce(p_platform, ''))) in ('ios', 'iphone', 'ipad') then 'ios'
      when lower(btrim(coalesce(p_platform, ''))) in ('android') then 'android'
      else ''
    end as v_plat
  ) plat
  where fs.id = 1;
$$;

revoke all on function public.crypto_payout_gate(text, text) from public;
grant execute on function public.crypto_payout_gate(text, text) to authenticated;
grant execute on function public.is_valid_crypto_address(text, text, text) to authenticated;
grant execute on function public.crypto_address_mask(text) to authenticated;

-- İstemcinin "seçenek var mı, hangi asset/ağ" sorusunu sunucudan alması için.
-- Görüntleme amaçlıdır; yazma anında kapı tekrar sunucuda kontrol edilir.
drop function if exists public.crypto_payout_status(text);

create or replace function public.crypto_payout_status(
  p_country text default null,
  p_platform text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_country text := upper(btrim(coalesce(p_country, '')));
  v_gate record;
  v_settings public.finance_settings;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if v_country = '' then
    select coalesce(nullif(upper(btrim(p.country_code)), ''), '')
      into v_country
    from public.profiles p
    where p.id = v_uid;
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  select enabled, reason into v_gate
  from public.crypto_payout_gate(nullif(v_country, ''), nullif(lower(btrim(coalesce(p_platform, ''))), ''))
  limit 1;

  return jsonb_build_object(
    'available', coalesce(v_gate.enabled, false),
    'reason', v_gate.reason,
    'assets', coalesce(v_settings.crypto_assets, '{}'::text[]),
    'networks', coalesce(v_settings.crypto_networks, '{}'::text[]),
    'blocked_platforms', coalesce(v_settings.crypto_blocked_platforms, '{}'::text[])
  );
end;
$$;

revoke all on function public.crypto_payout_status(text, text) from public;
grant execute on function public.crypto_payout_status(text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 4) upsert_payout_method — crypto dalı ile yeniden tanımlanır
--    (aynı ad, aynı sıralı argümanlar + 4 yeni varsayılanlı argüman;
--     eski imza düşürülür ki PostgREST "function is not unique" vermesin)
-- -----------------------------------------------------------------------------
drop function if exists public.upsert_payout_method(
  uuid, text, text, text, text, text, text, text, boolean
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
  -- Kayıt hangi mağaza derlemesinden geliyor? Acil kapı yalnızca beyaz
    -- listelenen iki cihaz ailesini engeller; bilgi boşsa engelleme yok.
  p_platform text default null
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

  if v_method not in ('iban', 'local_transfer', 'crypto') then
    raise exception 'invalid_payout_method';
  end if;
  if char_length(v_holder) not between 2 and 120 then
    raise exception 'invalid_account_holder';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_bank_country';
  end if;

  if v_method = 'iban' then
    if char_length(v_bank) not between 1 and 120 then
      raise exception 'invalid_bank_name';
    end if;
    v_iban := upper(regexp_replace(coalesce(p_iban, ''), '\s', '', 'g'));
    if not public.is_valid_iban(v_iban) then
      raise exception 'invalid_iban';
    end if;
    v_account := null;
  elsif v_method = 'local_transfer' then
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
    -- Adresi değiştirilemez kıl: talep geçmişte dondurulmuş olsa bile, açık
    -- talep varsa hedef değişirse para yanlış yere gider.
    if v_method = 'crypto'
       and v_row.address is not null
       and v_row.address <> v_address
       and exists (
         select 1 from public.withdrawal_requests wr
         where wr.payout_method_id = v_row.id
           and wr.status in ('pending', 'under_review', 'approved', 'processing')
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
      address_last4, confirmed_at
    )
    values (
      v_uid, v_method, v_holder, v_bank, v_iban, v_account,
      v_country, nullif(btrim(coalesce(p_bank_address, '')), ''), v_default,
      v_asset, v_network, v_address,
      case when v_address is not null then right(v_address, 4) else null end,
      case when v_address is not null then now() else null end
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
        end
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
  uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text
) from public;
grant execute on function public.upsert_payout_method(
  uuid, text, text, text, text, text, text, text, boolean, text, text, text, text, text
) to authenticated;

-- -----------------------------------------------------------------------------
-- 5) create_withdrawal_request — snapshot'a kripto alanları + kapı yeniden kontrol
--    Para matematiği, advisory lock, hold/blok ve durum akışı aynen korunur.
-- -----------------------------------------------------------------------------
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
    'address_last4', v_method.address_last4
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

revoke all on function public.create_withdrawal_request(integer, uuid, text) from public;
grant execute on function public.create_withdrawal_request(integer, uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 6) Ajans tarafı — mevcut profile/ödemeye yalnızca adres doğrulaması eklenir
-- -----------------------------------------------------------------------------
alter table public.agency_payout_profiles
  drop constraint if exists agency_payout_profiles_payout_method_check;
alter table public.agency_payout_profiles
  add constraint agency_payout_profiles_payout_method_check check (
    payout_method = any (array[
      'bank_transfer', 'iban', 'local_transfer', 'mobile_money', 'paypal',
      'wise', 'payoneer', 'usdc', 'usdt', 'crypto', 'manual'
    ]::text[])
  );

-- destination_details = { network, address, asset?, label? } varış bilgisinin
-- tek makine-okur yuvasıdır; yeni kolon/tablo açmadan eski RPC'yi korur.
-- Guard, hem ajans RPC'sini hem de olası başka yazma yollarını kapatır.
create or replace function public.agency_guard_crypto_destination()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_network text := lower(btrim(coalesce(NEW.destination_details ->> 'network', '')));
  v_address text := btrim(coalesce(NEW.destination_details ->> 'address', ''));
  v_asset text := lower(btrim(coalesce(
    nullif(NEW.destination_details ->> 'asset', ''),
    case when NEW.payout_method in ('usdc') then 'usdc'
         when NEW.payout_method in ('usdt') then 'usdt'
         else '' end
  )));
  v_is_crypto boolean := NEW.payout_method in ('usdc', 'usdt', 'crypto');
  v_gate record;
begin
  -- Hesap silme akışı adresi 'REDACTED' yapar; doğrulama o anda geçersiz olamaz.
  if coalesce(current_setting('app.erasure', true), '') = 'on' then
    return NEW;
  end if;

  if not v_is_crypto then
    return NEW;
  end if;

  select g.enabled, g.reason into v_gate from public.crypto_payout_gate(NEW.country_code) g;
  if not coalesce(v_gate.enabled, false) then
    if v_gate.reason = 'country_blocked' then
      raise exception 'crypto_country_not_supported' using errcode = '22023';
    end if;
    raise exception 'crypto_payouts_disabled' using errcode = '22023';
  end if;

  if v_network not in ('tron', 'ethereum', 'polygon') then
    raise exception 'invalid_crypto_network' using errcode = '22023';
  end if;
  if v_asset not in ('usdt', 'usdc') then
    raise exception 'invalid_crypto_asset' using errcode = '22023';
  end if;
  if not public.is_valid_crypto_address(v_asset, v_network, v_address) then
    raise exception 'invalid_crypto_address' using errcode = '22023';
  end if;

  -- provider_reference ajansın yazdığı serbest metindir; kripto varışlarında
  -- adres parmak iziyle ezilir. Böylece admin ekranı tek bakışta hedefi tanır
  -- ve aynı adres aynı ajansa iki kez kaydedilemez.
  NEW.provider_reference := v_network || ':' || right(v_address, 12);

  if exists (
    select 1 from public.agency_payout_profiles other
    where other.agency_id = NEW.agency_id
      and other.active
      and other.id is distinct from NEW.id
      and lower(other.provider_reference) = lower(NEW.provider_reference)
  ) then
    raise exception 'payout_profile_exists' using errcode = '23505';
  end if;

  NEW.destination_details := jsonb_set(
    jsonb_set(NEW.destination_details, '{network}', to_jsonb(v_network), true),
    '{address}', to_jsonb(v_address), true
  );
  NEW.destination_details := NEW.destination_details
    || jsonb_build_object('asset', v_asset, 'masked', public.crypto_address_mask(v_address));

  return NEW;
end;
$$;

revoke all on function public.agency_guard_crypto_destination() from public;

drop trigger if exists agency_payout_profiles_destination_guard on public.agency_payout_profiles;
create trigger agency_payout_profiles_destination_guard
before insert or update on public.agency_payout_profiles
for each row execute function public.agency_guard_crypto_destination();

-- Ajans kendi kaydettiği adresi teyit edebilsin (maskeli) + ağ/asset görünsün.
-- agency_save_payout_profile kanal listesini kendisi taşıyordu
-- (20270218160000_agency_integrity_fixes.sql sürümü); tablo CHECK'i
-- genişletilmiş olsa da fonksiyon 'crypto'/'usdt' değerlerini
-- invalid_payout_method ile reddediyordu. Aşağıdaki sürüm yalnızca kripto
-- dalını ekler; para hesabı, denetim kaydı, bildirim ve tekil başvuru
-- davranışı önceki sürümle birebir aynıdır.
--
-- Kripto varışlarında provider_reference ajansın yazdığı serbest metin
-- değildir: tablo guard'ı ile aynı parmak izine (network:adresin son 12
-- hanesi) zorlanır. Böylece fonksiyonun kendi mükerrer kontrolü de guard'ın
-- kontrolüyle aynı anahtarı görür ve istemci adresi iki kez göndermek
-- zorunda kalmaz.
create or replace function public.agency_save_payout_profile(p_agency_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_method text := lower(btrim(coalesce(p_data ->> 'payout_method', '')));
  v_country text := upper(btrim(coalesce(p_data ->> 'country_code', '')));
  v_holder text := btrim(coalesce(p_data ->> 'account_holder_name', ''));
  v_bank text := nullif(btrim(coalesce(p_data ->> 'bank_name', '')), '');
  v_ref text := nullif(btrim(coalesce(p_data ->> 'provider_reference', '')), '');
  v_currency text := upper(btrim(coalesce(p_data ->> 'currency_code', 'USD')));
  v_details jsonb := coalesce(p_data -> 'destination_details', '{}'::jsonb);
  v_network text;
  v_address text;
  v_is_crypto boolean := false;
  v_row public.agency_payout_profiles;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'finance']);

  if v_method not in ('bank_transfer', 'iban', 'local_transfer', 'mobile_money',
      'paypal', 'wise', 'payoneer', 'usdc', 'usdt', 'crypto', 'manual') then
    raise exception 'invalid_payout_method' using errcode = '22023';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;
  if char_length(v_holder) < 2 or char_length(v_holder) > 120 then
    raise exception 'invalid_account_holder' using errcode = '22023';
  end if;
  if jsonb_typeof(v_details) <> 'object' then
    raise exception 'invalid_payout_profile' using errcode = '22023';
  end if;

  v_is_crypto := v_method in ('usdc', 'usdt', 'crypto');
  if v_is_crypto then
    -- Banka alanları kripto varışında anlamsızdır; guard adresi doğrular.
    v_bank := null;
    v_network := lower(btrim(coalesce(v_details ->> 'network', '')));
    v_address := btrim(coalesce(v_details ->> 'address', ''));
    if v_network <> '' and char_length(v_address) >= 12 then
      v_ref := v_network || ':' || right(v_address, 12);
    end if;
  end if;

  if v_ref is null then
    raise exception 'provider_reference_required' using errcode = '22023';
  end if;
  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency_code' using errcode = '22023';
  end if;
  if not public.agency_payout_currency_supported(p_agency_id, v_currency) then
    raise exception 'payout_currency_mismatch' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.agency_payout_profiles pp
    where pp.agency_id = p_agency_id and pp.active
      and lower(pp.provider_reference) = lower(v_ref)
  ) then
    raise exception 'payout_profile_exists' using errcode = '23505';
  end if;

  insert into public.agency_payout_profiles (
    agency_id, country_code, payout_method, account_holder_name, bank_name,
    provider_reference, destination_details, currency_code, verification_status
  )
  values (
    p_agency_id, v_country::char(2), v_method, v_holder, v_bank,
    v_ref, v_details, v_currency::char(3), 'pending'
  )
  returning * into v_row;

  perform public.agency_audit(
    p_agency_id, 'payout_profile_created', 'agency_payout_profiles', v_row.id::text,
    null, jsonb_build_object('payout_method', v_method, 'country_code', v_country,
      'currency_code', v_currency), null, v_uid
  );

  perform public.agency_notify_admins(
    p_agency_id, 'payout_profile_review',
    'Payout profile awaiting verification',
    'An agency added a payout destination that needs compliance verification.',
    jsonb_build_object('payout_profile_id', v_row.id, 'agency_id', p_agency_id)
  );

  return jsonb_build_object(
    'id', v_row.id, 'verification_status', v_row.verification_status,
    'payout_method', v_row.payout_method, 'currency_code', v_row.currency_code
  );
end;
$$;

revoke all on function public.agency_save_payout_profile(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.agency_save_payout_profile(uuid, jsonb) to authenticated;

create or replace function public.agency_payout_profiles(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'finance', 'viewer']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pp.id,
    'country_code', pp.country_code,
    'payout_method', pp.payout_method,
    'account_holder_name', pp.account_holder_name,
    'bank_name', pp.bank_name,
    'provider_reference_masked', case when pp.provider_reference is null then null
      else left(pp.provider_reference, 4) || '••••' || right(pp.provider_reference, 2) end,
    'currency_code', pp.currency_code,
    'verification_status', pp.verification_status,
    'active', pp.active,
    'created_at', pp.created_at,
    'crypto_network', nullif(lower(btrim(coalesce(pp.destination_details ->> 'network', ''))), ''),
    'crypto_asset', nullif(lower(btrim(coalesce(pp.destination_details ->> 'asset', ''))), ''),
    'crypto_address_masked', nullif(btrim(coalesce(pp.destination_details ->> 'masked', '')), '')
  ) order by pp.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_payout_profiles pp
  where pp.agency_id = p_agency_id and pp.active;

  return v_rows;
end;
$$;

revoke all on function public.agency_payout_profiles(uuid) from public;
grant execute on function public.agency_payout_profiles(uuid) to authenticated;

-- Admin onay ekranı ham adresi görmek zorundadır; ödeme başka türlü yapılamaz.
create or replace function public.admin_agency_payout_profiles(
  p_status text default 'pending',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_filter text := lower(coalesce(p_status, 'pending'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 25));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.payouts.manage');

  select count(*) into v_total
  from public.agency_payout_profiles pp
  where (v_filter = 'all' or pp.verification_status::text = v_filter) and pp.active;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pp.id, 'agency_id', pp.agency_id, 'agency_name', a.name,
    'country_code', pp.country_code, 'payout_method', pp.payout_method,
    'account_holder_name', pp.account_holder_name, 'bank_name', pp.bank_name,
    'provider_reference', pp.provider_reference,
    'currency_code', pp.currency_code,
    'verification_status', pp.verification_status,
    'created_at', pp.created_at,
    'crypto_network', nullif(lower(btrim(coalesce(pp.destination_details ->> 'network', ''))), ''),
    'crypto_asset', nullif(lower(btrim(coalesce(pp.destination_details ->> 'asset', ''))), ''),
    'crypto_address', nullif(btrim(coalesce(pp.destination_details ->> 'address', '')), '')
  ) order by pp.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.agency_payout_profiles pp
    where (v_filter = 'all' or pp.verification_status::text = v_filter) and pp.active
    order by pp.created_at desc
    limit v_limit offset v_offset
  ) pp
  join public.agencies a on a.id = pp.agency_id;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_agency_payout_profiles(text, integer, integer) from public;
grant execute on function public.admin_agency_payout_profiles(text, integer, integer) to authenticated;

-- -----------------------------------------------------------------------------
-- 7) Admin: tek tuşla aç/kapa + ülke listesi
-- -----------------------------------------------------------------------------
drop function if exists public.admin_set_crypto_payout_settings(
  boolean, text[], text[], text[], text
);

create or replace function public.admin_set_crypto_payout_settings(
  p_enabled boolean,
  p_assets text[] default null,
  p_networks text[] default null,
  p_blocked_countries text[] default null,
  p_reason text default null,
  p_blocked_platforms text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before public.finance_settings;
  v_after public.finance_settings;
  v_assets text[];
  v_networks text[];
  v_blocked text[];
  v_platforms text[];
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('finance.settings');
  if v_reason is null then
    raise exception 'reason_required';
  end if;
  if p_enabled is null then
    raise exception 'invalid_crypto_flag';
  end if;

  select * into v_before from public.finance_settings where id = 1 for update;

  v_assets := case
    when p_assets is null then v_before.crypto_assets
    else array(select distinct lower(btrim(x)) from unnest(p_assets) x where btrim(x) <> '')
  end;
  v_networks := case
    when p_networks is null then v_before.crypto_networks
    else array(select distinct lower(btrim(x)) from unnest(p_networks) x where btrim(x) <> '')
  end;
  v_blocked := case
    when p_blocked_countries is null then v_before.crypto_blocked_countries
    else array(select distinct upper(btrim(x)) from unnest(p_blocked_countries) x where btrim(x) <> '')
  end;
  -- null = dokunma; '{}' = tüm engelleri kaldır.
  v_platforms := case
    when p_blocked_platforms is null then v_before.crypto_blocked_platforms
    else array(select distinct lower(btrim(x)) from unnest(p_blocked_platforms) x where btrim(x) <> '')
  end;

  if coalesce(array_length(v_assets, 1), 0) = 0
     or exists (select 1 from unnest(v_assets) a where a not in ('usdt', 'usdc')) then
    raise exception 'invalid_crypto_asset';
  end if;
  if coalesce(array_length(v_networks, 1), 0) = 0
     or exists (
       select 1 from unnest(v_networks) n
       where n not in ('tron', 'ethereum', 'polygon')
     ) then
    raise exception 'invalid_crypto_network';
  end if;
  if exists (
    select 1 from unnest(coalesce(v_blocked, '{}'::text[])) c
    where c !~ '^[A-Z]{2}$'
  ) then
    raise exception 'invalid_country_code';
  end if;
  if exists (
    select 1 from unnest(coalesce(v_platforms, '{}'::text[])) pl
    where pl not in ('ios', 'android')
  ) then
    raise exception 'invalid_crypto_platform';
  end if;
  update public.finance_settings
  set crypto_payouts_enabled = p_enabled,
      crypto_assets = v_assets,
      crypto_networks = v_networks,
      crypto_blocked_countries = v_blocked,
      crypto_blocked_platforms = coalesce(v_platforms, '{}'::text[]),
      crypto_updated_at = now()
  where id = 1
  returning * into v_after;

  insert into public.finance_audit_log (actor_id, action, entity, details)
  values (
    v_uid, 'crypto_payout_settings', 'finance_settings',
    jsonb_build_object(
      'reason', v_reason,
      'before', jsonb_build_object(
        'enabled', v_before.crypto_payouts_enabled,
        'assets', v_before.crypto_assets,
        'networks', v_before.crypto_networks,
        'blocked_countries', v_before.crypto_blocked_countries,
        'blocked_platforms', v_before.crypto_blocked_platforms
      ),
      'after', jsonb_build_object(
        'enabled', v_after.crypto_payouts_enabled,
        'assets', v_after.crypto_assets,
        'networks', v_after.crypto_networks,
        'blocked_countries', v_after.crypto_blocked_countries,
        'blocked_platforms', v_after.crypto_blocked_platforms
      )
    )
  );

  perform public.admin_log(
    'crypto_payout_settings', 'finance_settings', '1',
    jsonb_build_object('enabled', v_before.crypto_payouts_enabled),
    jsonb_build_object('enabled', v_after.crypto_payouts_enabled),
    v_reason
  );

  return jsonb_build_object(
    'enabled', v_after.crypto_payouts_enabled,
    'assets', v_after.crypto_assets,
    'networks', v_after.crypto_networks,
    'blocked_countries', v_after.crypto_blocked_countries,
    'blocked_platforms', v_after.crypto_blocked_platforms,
    'updated_at', v_after.crypto_updated_at
  );
end;
$$;

revoke all on function public.admin_set_crypto_payout_settings(
  boolean, text[], text[], text[], text, text[]
) from public;
grant execute on function public.admin_set_crypto_payout_settings(
  boolean, text[], text[], text[], text, text[]
) to authenticated;

create or replace function public.admin_get_crypto_payout_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v public.finance_settings;
begin
  perform public.admin_require('finance.view');
  select * into v from public.finance_settings where id = 1;
  return jsonb_build_object(
    'enabled', v.crypto_payouts_enabled,
    'assets', v.crypto_assets,
    'networks', v.crypto_networks,
    'blocked_countries', v.crypto_blocked_countries,
    'blocked_platforms', v.crypto_blocked_platforms,
    'updated_at', v.crypto_updated_at,
    'allowed_asset_options', array['usdt', 'usdc'],
    'allowed_network_options', array['tron', 'ethereum', 'polygon'],
    'allowed_platform_options', array['ios', 'android']
  );
end;
$$;

revoke all on function public.admin_get_crypto_payout_settings() from public;
grant execute on function public.admin_get_crypto_payout_settings() to authenticated;

-- -----------------------------------------------------------------------------
-- 8) admin_get_user — kripto varışları banka bloğu içinde görünür (finance.view)
-- -----------------------------------------------------------------------------
create or replace function public.admin_get_user(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
begin
  perform public.admin_require('users.view');

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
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

  return jsonb_build_object(
    'user_id', v_profile.id,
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
end;
$$;

-- -----------------------------------------------------------------------------
-- 9) Hesap silme: yeni adres kolonları da aynı "REDACTED" sözleşmesine tabi.
--    Mevcut erasure fonksiyonunu yeniden yazmak yerine BEFORE tetikleyiciyle
--    eklenir; app.erasure='on' dışında hiçbir akışı etkilemez.
-- -----------------------------------------------------------------------------
create or replace function public.payout_methods_erase_crypto()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(current_setting('app.erasure', true), '') <> 'on' then
    return NEW;
  end if;
  if NEW.address is not null then
    NEW.address := 'REDACTED';
  end if;
  NEW.address_last4 := null;
  NEW.confirmed_at := null;
  return NEW;
end;
$$;

revoke all on function public.payout_methods_erase_crypto() from public;

drop trigger if exists payout_methods_erase_crypto on public.payout_methods;
create trigger payout_methods_erase_crypto
before update on public.payout_methods
for each row execute function public.payout_methods_erase_crypto();

-- Silme akışı payout_snapshot'te tanımadığı anahtarları koruyor; kripto adresi
-- de aynı kurala sokulur.
create or replace function public.withdrawal_requests_erase_crypto()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(current_setting('app.erasure', true), '') <> 'on' then
    return NEW;
  end if;
  if NEW.payout_snapshot ? 'address' then
    NEW.payout_snapshot := jsonb_set(NEW.payout_snapshot, '{address}', '"REDACTED"'::jsonb, true);
  end if;
  if NEW.payout_snapshot ? 'address_masked' then
    NEW.payout_snapshot := jsonb_set(NEW.payout_snapshot, '{address_masked}', '"REDACTED"'::jsonb, true);
  end if;
  return NEW;
end;
$$;

revoke all on function public.withdrawal_requests_erase_crypto() from public;

drop trigger if exists withdrawal_requests_erase_crypto on public.withdrawal_requests;
create trigger withdrawal_requests_erase_crypto
before update on public.withdrawal_requests
for each row execute function public.withdrawal_requests_erase_crypto();

-- -----------------------------------------------------------------------------
-- 10) Kayıt
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228860000', 'crypto_payout_rail')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
