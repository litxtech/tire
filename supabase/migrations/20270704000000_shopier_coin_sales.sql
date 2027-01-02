-- =============================================================================
-- 20270704000000_shopier_coin_sales.sql
--
-- Shopier (sigochat.com mağazası) üzerinden coin satışı canlı entegrasyonu:
--   1) `coin_packages` üzerine Shopier ürün eşlemesi eklenir
--      (`shopier_product_id`, `shopier_price_minor` — kuruş cinsinden TL fiyat)
--      ve 8 canlı listede oluşturulan ürün ID'leri işlenir.
--   2) `payments` para birimi kontrolü TRY'yi kapsayacak şekilde genişletilir
--      (Shopier TL tahsil eder; USD akışları aynen devam eder).
--   3) Eşleşmeyen/ele alınması gereken siparişler için servis-yazmalı denetim
--      tablosu `shopier_unmatched_orders` oluşturulur.
--   4) `shopier_process_paid_order` RPC'si: webhook yükünden kullanıcı adı +
--      ürün + tutarı doğrular, `payments` satırını idempotent oluşturur ve
--      `apply_payment_capture` ile birebir aynı muhasebe adımlarıyla
--      (ledger + coin_wallets + paid) coin yüklemesini tek transaction'da yapar.
--      Bu RPC yalnızca Worker (service_role) içinden çağrılır; imza doğrulama
--      Worker'da SHOPIER_WEBHOOK_TOKEN secret'ı ile yapılır.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) coin_packages -> Shopier ürün eşlemesi
-- ---------------------------------------------------------------------------
alter table public.coin_packages
  add column if not exists shopier_product_id bigint,
  add column if not exists shopier_price_minor integer;

comment on column public.coin_packages.shopier_product_id is
  'Shopier mağaza ürün ID''si (webhook lineItems[].productId ile eşleşir).';
comment on column public.coin_packages.shopier_price_minor is
  'Shopier listesindeki TL fiyatı, kuruş cinsinden (tutar mutabakatı kontrolü).';

create unique index if not exists coin_packages_shopier_product_uidx
  on public.coin_packages (shopier_product_id)
  where shopier_product_id is not null;

update public.coin_packages cp
   set shopier_product_id = v.product_id,
       shopier_price_minor = v.price_minor
  from (values
    ('micro',    54901982::bigint, 3590),
    ('small',    54901984::bigint, 6190),
    ('mini',     54901989::bigint, 10390),
    ('starter',  54901990::bigint, 25890),
    ('standard', 54901992::bigint, 51890),
    ('popular',  54901994::bigint, 103690),
    ('premium',  54901995::bigint, 207390),
    ('vip',      54901996::bigint, 414790)
  ) as v(code, product_id, price_minor)
 where cp.code = v.code;

-- ---------------------------------------------------------------------------
-- 2) payments.currency: TRY'ye izin ver (USD kontrolü korunur)
-- ---------------------------------------------------------------------------
alter table public.payments drop constraint if exists payments_currency_check;
alter table public.payments
  add constraint payments_currency_check check (currency in ('USD', 'TRY'));

-- ---------------------------------------------------------------------------
-- 3) Eşleşmeyen Shopier siparişleri için denetim tablosu
-- ---------------------------------------------------------------------------
create table if not exists public.shopier_unmatched_orders (
  id                 bigint generated always as identity primary key,
  provider_order_id  text    not null,
  shopier_product_id bigint,
  raw_note           text,
  buyer_email        text,
  amount_minor       integer,
  currency           text    not null default 'TRY',
  reason             text    not null,
  payload            jsonb   not null default '{}'::jsonb,
  created_at         timestamptz not null default now(),
  constraint shopier_unmatched_reason_check
    check (reason in ('unknown_product', 'amount_mismatch', 'missing_username',
                      'unknown_user', 'multi_line', 'invalid_payload'))
);

comment on table public.shopier_unmatched_orders is
  'Shopier webhook''unda otomatik yüklenemeyen siparişler; elle takip için.';

alter table public.shopier_unmatched_orders owner to postgres;
revoke all on table public.shopier_unmatched_orders from public, anon, authenticated;
grant select, insert on table public.shopier_unmatched_orders to service_role;
grant usage, select on sequence public.shopier_unmatched_orders_id_seq to service_role;

-- ---------------------------------------------------------------------------
-- 4) shopier_process_paid_order — idempotent kayıt + coin yükleme
--    apply_payment_capture muhasebe adımlarını birebir taklit eder.
-- ---------------------------------------------------------------------------
create or replace function public.shopier_process_paid_order(
  p_provider_order_id  text,
  p_shopier_product_id bigint,
  p_username           text,
  p_amount_minor       integer,
  p_currency           text default 'TRY',
  p_raw_note           text default null,
  p_buyer_email        text default null,
  p_payload            jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_pkg        public.coin_packages;
  v_user_id    uuid;
  v_payment    public.payments;
  v_wallet     public.coin_wallets;
  v_order_id   text := btrim(coalesce(p_provider_order_id, ''));
  v_username   text;
  v_currency   text := upper(btrim(coalesce(p_currency, 'TRY')));
begin
  if char_length(v_order_id) < 1 or char_length(v_order_id) > 64 then
    return jsonb_build_object('status', 'invalid_order');
  end if;
  if p_shopier_product_id is null or p_amount_minor is null or p_amount_minor <= 0 then
    return jsonb_build_object('status', 'invalid_amount');
  end if;
  if v_currency <> 'TRY' then
    return jsonb_build_object('status', 'invalid_currency');
  end if;

  select * into v_pkg
    from public.coin_packages
   where shopier_product_id = p_shopier_product_id
     and active
   limit 1;
  if not found then
    insert into public.shopier_unmatched_orders
      (provider_order_id, shopier_product_id, raw_note, buyer_email, amount_minor, currency, reason, payload)
    values
      (v_order_id, p_shopier_product_id, p_raw_note, p_buyer_email, p_amount_minor, 'TRY', 'unknown_product',
       coalesce(p_payload, '{}'::jsonb));
    return jsonb_build_object('status', 'unknown_product');
  end if;

  if v_pkg.shopier_price_minor is not null and p_amount_minor <> v_pkg.shopier_price_minor then
    insert into public.shopier_unmatched_orders
      (provider_order_id, shopier_product_id, raw_note, buyer_email, amount_minor, currency, reason, payload)
    values
      (v_order_id, p_shopier_product_id, p_raw_note, p_buyer_email, p_amount_minor, 'TRY', 'amount_mismatch',
       coalesce(p_payload, '{}'::jsonb));
    return jsonb_build_object('status', 'amount_mismatch', 'package', v_pkg.code);
  end if;

  -- Kullanıcı adı: '@' öneki ve boşluklar temizlenir, küçük harfle eşleşilir.
  v_username := lower(btrim(regexp_replace(coalesce(p_username, ''), '^@+', '')));
  if char_length(v_username) < 2 then
    insert into public.shopier_unmatched_orders
      (provider_order_id, shopier_product_id, raw_note, buyer_email, amount_minor, currency, reason, payload)
    values
      (v_order_id, p_shopier_product_id, p_raw_note, p_buyer_email, p_amount_minor, 'TRY', 'missing_username',
       coalesce(p_payload, '{}'::jsonb));
    return jsonb_build_object('status', 'missing_username', 'package', v_pkg.code);
  end if;

  select p.id into v_user_id
    from public.profiles p
   where lower(p.username) = v_username
   limit 1;
  if v_user_id is null then
    insert into public.shopier_unmatched_orders
      (provider_order_id, shopier_product_id, raw_note, buyer_email, amount_minor, currency, reason, payload)
    values
      (v_order_id, p_shopier_product_id, p_raw_note, p_buyer_email, p_amount_minor, 'TRY', 'unknown_user',
       coalesce(p_payload, '{}'::jsonb));
    return jsonb_build_object('status', 'unknown_user', 'package', v_pkg.code, 'username', v_username);
  end if;

  -- Sipariş zaten kayıtlı mı? (provider='shopier' + provider_payment_id)
  select * into v_payment
    from public.payments
   where provider = 'shopier'
     and provider_payment_id = v_order_id
   for update;

  if found then
    if v_payment.status = 'paid' then
      return jsonb_build_object(
        'status', 'duplicate',
        'payment_id', v_payment.id,
        'coins', v_payment.base_coins + v_payment.bonus_coins
      );
    end if;
    if v_payment.status <> 'pending' then
      return jsonb_build_object('status', 'not_creditable', 'payment_status', v_payment.status);
    end if;
    -- pending satır yakalandı: muhasebe adımı aşağıda çalışacak.
  else
    insert into public.payments
      (user_id, package_id, provider, status, amount_minor, currency,
       base_coins, bonus_coins, provider_payment_id,
       idempotency_key, platform, environment, payment_method)
    values
      (v_user_id, v_pkg.id, 'shopier', 'pending', p_amount_minor, 'TRY',
       v_pkg.base_coins, v_pkg.bonus_coins, v_order_id,
       'shopier:' || v_order_id, 'web', 'live', 'shopier')
    returning * into v_payment;
  end if;

  -- Muhasebe: apply_payment_capture ile birebir aynı adımlar.
  perform public.ensure_finance_accounts(v_payment.user_id);

  select * into v_wallet
    from public.coin_wallets
   where user_id = v_payment.user_id
   for update;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, payment_id, idempotency_key
  )
  values (
    v_payment.user_id, 'purchase', 'purchased', v_payment.base_coins,
    v_wallet.purchased_coins, v_wallet.purchased_coins + v_payment.base_coins,
    'completed', v_payment.id, 'payment:' || v_payment.id::text || ':purchase'
  );

  if v_payment.bonus_coins > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'bonus', 'bonus', v_payment.bonus_coins,
      v_wallet.bonus_coins, v_wallet.bonus_coins + v_payment.bonus_coins,
      'completed', v_payment.id, 'payment:' || v_payment.id::text || ':bonus'
    );
  end if;

  update public.coin_wallets
     set purchased_coins = purchased_coins + v_payment.base_coins,
         bonus_coins     = bonus_coins + v_payment.bonus_coins,
         updated_at      = now()
   where user_id = v_payment.user_id;

  update public.payments
     set status = 'paid',
         paid_at = now(),
         failure_code = null
   where id = v_payment.id
   returning * into v_payment;

  return jsonb_build_object(
    'status', 'paid',
    'payment_id', v_payment.id,
    'user_id', v_payment.user_id,
    'package', v_pkg.code,
    'coins', v_payment.base_coins + v_payment.bonus_coins
  );
end;
$function$;

alter function public.shopier_process_paid_order(text, bigint, text, integer, text, text, text, jsonb)
  owner to postgres;
revoke all on function public.shopier_process_paid_order(text, bigint, text, integer, text, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.shopier_process_paid_order(text, bigint, text, integer, text, text, text, jsonb)
  to service_role;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270704000000', 'shopier_coin_sales')
on conflict (version) do nothing;

commit;
