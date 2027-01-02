-- Android (Google Play) coin paketi fiyatlarını kademeli olarak yükseltir.
--
-- ÖNEMLİ: Google Play'de tahsil edilen ve gösterilen fiyat Play Console'daki
-- tek seferlik ürün (`coins_*`) fiyatıdır; bu migration tek başına Play'deki
-- tahsilatı değiştirmez. Play Console'daki ürün fiyatları da aşağıdaki yeni
-- Android fiyatlarıyla uyumlu güncellenmelidir. Aksi halde kullanıcı Play'de
-- eski fiyatı görür, Worker ise ödeme kaydına yeni android_price_minor
-- değerini yazar.
--
-- Web fiyatları (`web_price_minor` / `price_minor`) ve iOS `price_minor`
-- değerleri değişmez; yalnızca provider='google_play' ödeme kaydı
-- android_price_minor kullanır. Coin miktarları ve bonuslar da değişmez.
--
-- Önerilen yeni Android fiyatları (USD, eski -> yeni):
--   micro     0.69 -> 0.79   (80 coin)
--   small     1.19 -> 1.29   (140 coin)
--   mini      1.99 -> 2.19   (220 coin)
--   starter   4.99 -> 5.49   (610 coin)
--   standard  9.99 -> 11.49  (1300 coin)  (marj için +15%)
--   popular  19.99 -> 21.99  (2500 coin)
--   premium  39.99 -> 43.99  (5000 coin)
--   vip      79.99 -> 87.99  (10000 coin)
-- Play Console'da bu tutarların yerel para birimi karşılıkları (GBP baz +
-- US/TR override) aynı oranda güncellenmelidir.
--
-- Canlıya uygulamak kullanıcı onayı gerektirir.

begin;

alter table public.coin_packages
  add column if not exists android_price_minor integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'coin_packages_android_price_minor_check'
      and conrelid = 'public.coin_packages'::regclass
  ) then
    alter table public.coin_packages
      add constraint coin_packages_android_price_minor_check
      check (android_price_minor is null or android_price_minor > 0);
  end if;
end $$;

comment on column public.coin_packages.android_price_minor is
  'Google Play (Android) için geçerli fiyat (minor birim, USD). Boşsa price_minor kullanılır. Play Console ürün fiyatı bu değerle uyumlu tutulmalıdır.';

update public.coin_packages
set
  android_price_minor = case code
    when 'micro' then 79
    when 'small' then 129
    when 'mini' then 219
    when 'starter' then 549
    when 'standard' then 1149
    when 'popular' then 2199
    when 'premium' then 4399
    when 'vip' then 8799
    else android_price_minor
  end,
  updated_at = now()
where code in ('micro', 'small', 'mini', 'starter', 'standard', 'popular', 'premium', 'vip');

-- Google Play ödeme kaydı android_price_minor varsa onu, yoksa price_minor'u
-- satın alma anında dondurur. Diğer sağlayıcıların davranışı değişmez.
create or replace function public.create_payment_record(
  p_user_id uuid,
  p_package_id uuid,
  p_provider text,
  p_idempotency_key text
)
returns public.payments
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_package public.coin_packages;
  v_payment public.payments;
  v_price integer;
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

  v_price := case
    when lower(trim(p_provider)) = 'google_play'
      then coalesce(v_package.android_price_minor, v_package.price_minor)
    else v_package.price_minor
  end;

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

comment on function public.create_payment_record(uuid, uuid, text, text) is
  'Yeni ödeme kaydını paket fiyatı ve coin değerleriyle oluşturur. Google Play için android_price_minor (varsa) kullanılır; diğer sağlayıcılar price_minor kullanır.';

revoke all on function public.create_payment_record(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_payment_record(uuid, uuid, text, text) to service_role;

-- Admin paket listesine Android fiyatını ekler (mevcut alanlar korunur).
create or replace function public.admin_list_coin_packages()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require('coin_packages.view');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.sort_order), '[]'::jsonb)
  into v_rows
  from (
    select
      cp.id, cp.code, cp.name, cp.price_minor, cp.android_price_minor, cp.currency,
      cp.base_coins, cp.bonus_coins, cp.total_coins,
      cp.active, cp.sort_order, cp.highlighted, cp.store_product_id,
      cp.android_visible, cp.ios_visible,
      cp.web_price_minor, cp.web_base_coins, cp.web_bonus_coins,
      cp.web_visible, cp.web_only,
      cp.created_at, cp.updated_at,
      (select count(*) from public.payments p where p.package_id = cp.id and p.status = 'paid') as paid_purchase_count
    from public.coin_packages cp
  ) t;

  return jsonb_build_object('rows', v_rows);
end;
$$;

comment on function public.admin_list_coin_packages() is
  'Admin coin paketleri listesi; web taban fiyatı yanında Android fiyatını (android_price_minor) da döner.';

revoke all on function public.admin_list_coin_packages() from public, anon, authenticated;
grant execute on function public.admin_list_coin_packages() to authenticated, service_role;

commit;
