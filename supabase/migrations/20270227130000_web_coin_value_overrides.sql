-- Web paketlerini UTOPAY sağlayıcı minimumlarına göre ayarla.
-- Mağaza (IAP) fiyatları ve coin miktarları değişmez; yalnızca web
-- checkout bu override değerlerini kullanır.
alter table public.coin_packages
  add column if not exists web_base_coins integer
    check (web_base_coins is null or web_base_coins > 0),
  add column if not exists web_bonus_coins integer
    check (web_bonus_coins is null or web_bonus_coins >= 0);

comment on column public.coin_packages.web_base_coins is
  'Optional web checkout base coins. Null means use base_coins. Mobile IAP always uses base_coins.';
comment on column public.coin_packages.web_bonus_coins is
  'Optional web checkout bonus coins. Null means use bonus_coins. Mobile IAP always uses bonus_coins.';

-- Mini: 2.00 USD (Coinbase minimumu). 200 coin korunur.
update public.coin_packages
set web_price_minor = 200,
    web_base_coins = 200,
    web_bonus_coins = 0
where code = 'mini';

-- Starter: kart sağlayıcısı Stix minimumu 6.00 USD. Coin değeri korunsun
-- diye 500 yerine 600 coin verilir (100 coin / USD).
update public.coin_packages
set web_price_minor = 600,
    web_base_coins = 600,
    web_bonus_coins = 0
where code = 'starter';

-- Standard: Apple Pay ve Transak minimumu 10.00 USD. 1.300 coin korunur.
update public.coin_packages
set web_price_minor = 1000
where code = 'standard';

-- Web ödeme kaydı fiyat, base coin ve bonus coin override'larını birlikte
-- kullanır. Mobil IAP çağrıları mevcut create_payment_record'ta kalır.
create or replace function public.create_web_payment_record(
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
  v_price integer;
  v_base integer;
  v_bonus integer;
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

  v_price := coalesce(v_package.web_price_minor, v_package.price_minor);
  v_base := coalesce(v_package.web_base_coins, v_package.base_coins);
  v_bonus := coalesce(v_package.web_bonus_coins, v_package.bonus_coins);

  if v_price is null or v_price <= 0 then
    raise exception 'invalid_package_price';
  end if;
  if v_base is null or v_base <= 0 or v_bonus is null or v_bonus < 0 then
    raise exception 'invalid_package_coins';
  end if;

  insert into public.payments (
    user_id, package_id, provider, amount_minor, currency,
    base_coins, bonus_coins, idempotency_key
  )
  values (
    p_user_id, v_package.id, trim(p_provider), v_price, v_package.currency,
    v_base, v_bonus, trim(p_idempotency_key)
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

revoke all on function public.create_web_payment_record(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.create_web_payment_record(uuid, uuid, text, text)
  to service_role;
