-- Web checkout fiyatı, mağaza (IAP) fiyatından bağımsız yönetilebilsin.
-- Mobil uygulama ve App Store/Google Play kayıtları price_minor kullanmaya
-- devam eder; yalnızca web ödeme akışı web_price_minor değerini kullanır.
alter table public.coin_packages
  add column if not exists web_price_minor integer
  check (web_price_minor is null or web_price_minor > 0);

comment on column public.coin_packages.web_price_minor is
  'Optional web checkout price (minor units). Null means use price_minor. Mobile IAP always uses price_minor.';

-- 1.99 USD paketi UTOPAY'in 2.00 USD minimumunu karşılamadığı için webde
-- görünmüyordu. Web fiyatı 2.00 USD yapılır; uygulama fiyatı 1.99 USD kalır.
update public.coin_packages
set web_price_minor = 200
where code = 'mini'
  and price_minor = 199
  and web_price_minor is null;

-- Web ödeme kaydı, web_price_minor varsa onu kullanır. Mobil IAP çağrıları
-- mevcut create_payment_record fonksiyonunu kullanmaya devam eder.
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
  if v_price is null or v_price <= 0 then
    raise exception 'invalid_package_price';
  end if;

  insert into public.payments (
    user_id, package_id, provider, amount_minor, currency,
    base_coins, bonus_coins, idempotency_key
  )
  values (
    p_user_id, v_package.id, trim(p_provider), v_price, v_package.currency,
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

revoke all on function public.create_web_payment_record(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.create_web_payment_record(uuid, uuid, text, text)
  to service_role;
