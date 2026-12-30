begin;

-- ---------------------------------------------------------------------------
-- Fastcoin sohbet satışı: kart/kripto siparişlerinde otomatik ödeme bağlantısı
--
-- Akış:
--   1. Kullanıcı teklif kartında paket + yöntem (Kart/Kripto) seçer,
--      seller_start_order siparişi (awaiting_payment) açar ve sipariş kartı
--      mesajını sohbete gönderir.
--   2. İstemci Worker'a POST /payments/seller-order { orderId } gönderir.
--      Worker seller_prepare_payment ile payments kaydını oluşturur/bulur,
--      merkezi yönlendirme (payment_routes → UTOPAY) üzerinden sağlayıcı
--      siparişini açar, attach_payment_provider_order +
--      seller_order_attach_payment_link ile bağlantıyı sipariş kartına yazar.
--      Aynı sipariş için açık ödeme varsa yeni bağlantı üretilmez, mevcut
--      bağlantı döner (idempotent).
--   3. Ödeme webhook'u apply_payment_capture ile coinleri yükler; payments
--      tablosundaki tetikleyici siparişi otomatik tamamlar, eski kartları
--      günceller ve sohbete "ödeme alındı" mesajıyla bildirim düşer.
--   4. Banka transferi akışı değişmez: IBAN bilgileri + dekont + yönetici onayı.
--
-- Test modu (environment = 'test') coin yüklemez ve siparişi tamamlamaz;
-- sandbox işlemleri gerçek bakiyeye dokunmaz.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1) Ödeme kaydı satıcı siparişine bağlanabilir
--    - payments.package_id: satıcı paketi coin_packages'ta olmadığı için boş
--      kalabilir.
--    - payments.seller_order_id: ödeme ↔ satıcı siparişi bağı (tek siparişin
--      başarısız denemeleri için birden çok kayıt olabilir).
--    - seller_orders.payment_id: siparişin güncel/aktif ödeme kaydı.
-- ---------------------------------------------------------------------------
alter table public.payments
  alter column package_id drop not null;

alter table public.payments
  add column if not exists seller_order_id uuid
    references public.seller_orders(id) on delete set null;

create index if not exists payments_seller_order_idx
  on public.payments (seller_order_id, created_at desc)
  where seller_order_id is not null;

alter table public.seller_orders
  add column if not exists payment_id uuid
    references public.payments(id) on delete set null;

create index if not exists seller_orders_payment_idx
  on public.seller_orders (payment_id)
  where payment_id is not null;

-- ---------------------------------------------------------------------------
-- 2) Varsayılan ödeme talimatları: kart/kripto artık sohbetteki ödeme
--    bağlantısıyla ödenir, dekont istenmez. (Migration 100000 daha önce
--    uygulanmış bir ortam varsa eski metinler burada yenilenir; yeni
--    kurulumlarda 100000 zaten güncel metni yazar, bu UPDATE eşleşmez.)
-- ---------------------------------------------------------------------------
update public.seller_payment_methods m
   set instructions = 'Pay online by card. Tap the payment button on your order card to open the secure payment page; your coins are added to your wallet automatically once the payment is confirmed.',
       updated_at = now()
  from public.sellers s
 where s.id = m.seller_id
   and m.method = 'card'
   and m.instructions like 'Pay online by card. Our team will send you a secure payment link%';

update public.seller_payment_methods m
   set instructions = 'Pay with crypto (USDT, BTC or ETH). Tap the payment button on your order card to open the secure payment page; your coins are added to your wallet automatically once the payment is confirmed.',
       updated_at = now()
  from public.sellers s
 where s.id = m.seller_id
   and m.method = 'crypto'
   and m.instructions like 'Pay with crypto (USDT, BTC or ETH). Our team will share the wallet address%';

update public.sellers
   set welcome_body = replace(
         replace(
           welcome_body,
           'Pick a package below, select your payment method, and send your payment receipt in this chat. ',
           'Pick a package below and choose how to pay: Card or Crypto opens a secure payment link right here in the chat and your coins are added automatically. For Bank Transfer, send your payment receipt in this chat. '
         ),
         'Our team checks it quickly and loads your coins straight to your wallet.',
         'Your coins are loaded straight to your wallet.'
       ),
       updated_at = now()
 where welcome_body like '%select your payment method, and send your payment receipt in this chat%';

-- ---------------------------------------------------------------------------
-- 3) Sipariş kartı yükü: bağlı ödeme kaydı (bağlantı + durum) eklenir.
-- ---------------------------------------------------------------------------
create or replace function public.seller_order_payload(p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'type', 'order',
    'order_id', o.id,
    'order_no', o.order_no,
    'status', o.status,
    'package', jsonb_build_object(
      'id', o.package_id,
      'code', o.package_code,
      'name', o.package_name,
      'coins', o.coins,
      'price_usd_minor', o.price_minor
    ),
    'method', o.payment_method,
    'method_title', o.payment_title,
    'instructions', o.payment_instructions,
    'details', coalesce(o.payment_details, '{}'::jsonb),
    'created_at', o.created_at,
    'completed_at', o.completed_at,
    'cancel_reason', o.cancel_reason,
    'payment', case when p.id is null then null else jsonb_build_object(
      'id', p.id,
      'provider', p.provider,
      'status', p.status::text,
      'checkout_url', case when p.status = 'requires_action' then p.checkout_url else null end,
      'amount_minor', p.amount_minor,
      'currency', p.currency::text,
      'environment', p.environment,
      'expires_at', p.expires_at
    ) end
  )
  from public.seller_orders o
  left join public.payments p on p.id = o.payment_id
  where o.id = p_order_id;
$$;

-- ---------------------------------------------------------------------------
-- 4) seller_start_order: kart/kripto siparişlerinde mesaj gövdesi dekont
--    istemez; ödeme bağlantısı karta düşecektir. Banka transferi aynı kalır.
-- ---------------------------------------------------------------------------
create or replace function public.seller_start_order(
  p_conversation_id uuid,
  p_package_id uuid,
  p_method text,
  p_message_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_seller public.sellers;
  v_pkg public.seller_packages;
  v_method public.seller_payment_methods;
  v_method_key text := lower(nullif(btrim(coalesce(p_method, '')), ''));
  v_order public.seller_orders;
  v_recent integer;
  v_buyer_username text;
  v_unit_price integer;
  v_msg_price integer;
  v_price text;
  v_details text;
  v_body text;
  v_payload jsonb;
  v_delivered record;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;

  if p_conversation_id is null or p_package_id is null or v_method_key is null then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_uid
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  select s.* into v_seller
  from public.sellers s
  join public.conversation_participants cp
    on cp.conversation_id = p_conversation_id
   and cp.user_id = s.user_id
  where s.active
    and s.user_id <> v_uid
  order by s.sort_order, s.created_at
  limit 1;

  if not found then
    raise exception 'seller_not_found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = v_seller.user_id)
       or (b.blocker_id = v_seller.user_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  select * into v_pkg
  from public.seller_packages sp
  where sp.id = p_package_id
    and sp.seller_id = v_seller.id
    and sp.active;

  if not found then
    raise exception 'package_not_found' using errcode = 'P0002';
  end if;

  -- Sipariş fiyatı: normalde paketin güncel fiyatı; kullanıcı bir teklif/
  -- kampanya mesajındaki karttan sipariş açtıysa (mesaj aynı sohbete satıcı
  -- hesabından gitmiş bir teklif kartıysa ve paket o kartta varsa) kartta
  -- yazan kampanya fiyatı (indirim ya da zam) uygulanır.
  v_unit_price := v_pkg.price_minor;

  if p_message_id is not null then
    select case
             when (pkg ->> 'price_usd_minor') ~ '^[0-9]{1,9}$'
               then (pkg ->> 'price_usd_minor')::integer
           end
      into v_msg_price
    from public.messages m
    cross join lateral jsonb_array_elements(
      case
        when jsonb_typeof(m.seller_offer -> 'packages') = 'array'
          then m.seller_offer -> 'packages'
        else '[]'::jsonb
      end
    ) as pkg
    where m.id = p_message_id
      and m.conversation_id = p_conversation_id
      and m.sender_id = v_seller.user_id
      and m.seller_offer ->> 'type' = 'offer'
      and pkg ->> 'id' = p_package_id::text
    limit 1;

    if v_msg_price between 1 and 100000000 then
      v_unit_price := v_msg_price;
    end if;
  end if;

  select * into v_method
  from public.seller_payment_methods m
  where m.seller_id = v_seller.id
    and m.method = v_method_key
    and m.active
  order by m.sort_order, m.created_at
  limit 1;

  if not found then
    raise exception 'payment_method_not_found' using errcode = 'P0002';
  end if;

  -- Aynı paket + yöntem + fiyat için son 15 dakikada açık sipariş varsa
  -- yeniden kullan (kampanya fiyatı değiştiyse yeni fiyatla sipariş açılır).
  select * into v_order
  from public.seller_orders o
  where o.seller_id = v_seller.id
    and o.buyer_id = v_uid
    and o.package_id = v_pkg.id
    and o.payment_method = v_method.method
    and o.price_minor = v_unit_price
    and o.status = 'awaiting_payment'
    and o.created_at > now() - interval '15 minutes'
  order by o.created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'order_id', v_order.id,
      'order_no', v_order.order_no,
      'message_id', null,
      'conversation_id', p_conversation_id,
      'payload', public.seller_order_payload(v_order.id),
      'existing', true
    );
  end if;

  -- Kötüye kullanım sınırı: 24 saatte en fazla 10 sipariş.
  select count(*) into v_recent
  from public.seller_orders o
  where o.buyer_id = v_uid
    and o.created_at > now() - interval '24 hours';

  if v_recent >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  insert into public.seller_orders (
    seller_id, buyer_id, conversation_id, package_id, package_code,
    package_name, coins, price_minor, currency, payment_method,
    payment_title, payment_instructions, payment_details, status
  )
  values (
    v_seller.id, v_uid, p_conversation_id, v_pkg.id, v_pkg.code,
    v_pkg.name, v_pkg.coins, v_unit_price, 'USD', v_method.method,
    v_method.title, v_method.instructions, coalesce(v_method.details, '{}'::jsonb),
    'awaiting_payment'
  )
  returning * into v_order;

  v_price := to_char(v_order.price_minor::numeric / 100.0, 'FM999999990.00');
  v_body := 'Order #FC-' || v_order.order_no || ' — ' || v_order.coins || ' Coins — $'
    || v_price || ' · ' || v_order.payment_title;

  if v_order.payment_instructions is not null and btrim(v_order.payment_instructions) <> '' then
    v_body := v_body || E'\n\n' || btrim(v_order.payment_instructions);
  end if;

  if v_order.payment_method in ('card', 'crypto') then
    -- Ödeme talimatı zaten karttaki ödeme düğmesini ve otomatik coin
    -- yüklemeyi anlatır; tekrar etmemek için yalnızca talimat boşsa yedek
    -- metin eklenir.
    if v_order.payment_instructions is null
       or btrim(v_order.payment_instructions) = '' then
      v_body := v_body || E'\n\n'
        || 'Tap the payment button on this card to open the secure payment page. Your coins are added to your wallet automatically once the payment is confirmed.';
    end if;
  else
    v_details := public.seller_format_details(v_order.payment_details);
    if v_details is not null then
      v_body := v_body || E'\n' || v_details;
    end if;

    -- Talimatlar zaten havale + dekont adımını anlatır (panelden banka
    -- bilgileriyle birlikte yazılır); tekrar etmemek için yalnızca talimat
    -- boşsa yedek metin eklenir.
    if v_order.payment_instructions is null
       or btrim(v_order.payment_instructions) = '' then
      v_body := v_body || E'\n\n'
        || 'Please complete the payment, then send your payment receipt (photo or screenshot) in this chat. Your coins are loaded once the receipt is verified.';
    end if;
  end if;

  v_payload := public.seller_order_payload(v_order.id);

  select * into v_delivered
  from public.seller_deliver(
    v_seller.id, v_uid, v_body, 'system', 'order', v_payload, v_order.id, v_uid, false
  );

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  select p.username into v_buyer_username from public.profiles p where p.id = v_uid;

  perform public.seller_notify_members(
    v_seller.id,
    'seller_new_order',
    v_seller.display_name || ' · Yeni sipariş',
    v_seller.display_name || ' · New order',
    '@' || coalesce(v_buyer_username, 'üye') || ' · #FC-' || v_order.order_no
      || ' · ' || v_order.coins || ' coin · $' || v_price || ' · ' || v_order.payment_title,
    '@' || coalesce(v_buyer_username, 'member') || ' · #FC-' || v_order.order_no
      || ' · ' || v_order.coins || ' coins · $' || v_price || ' · ' || v_order.payment_title,
    '/admin/sellers?seller=' || v_seller.id::text
      || '&conversation=' || v_delivered.delivered_conversation_id::text
      || '&user=' || v_uid::text,
    'message',
    v_delivered.delivered_message_id,
    v_uid,
    jsonb_build_object(
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'target_user_id', v_uid::text,
      'message_id', v_delivered.delivered_message_id::text,
      'order_id', v_order.id::text,
      'order_no', v_order.order_no::text
    )
  );

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_no', v_order.order_no,
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id,
    'payload', v_payload,
    'existing', false
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) seller_prepare_payment (yalnızca service_role / Worker çağırır)
--    Sipariş için açık ödeme kaydını döndürür; yoksa yeni kayıt oluşturur.
--    - Sipariş alıcıya ait değilse order_not_found (varlık sızdırılmaz).
--    - Banka transferi / kapanmış sipariş → method_not_link / order_cancelled /
--      order_already_paid.
--    - Önceden açık (pending/requires_action) ödeme varsa aynısı döner.
-- ---------------------------------------------------------------------------
create or replace function public.seller_prepare_payment(
  p_order_id uuid,
  p_user_id uuid,
  p_provider text,
  p_environment text default 'live'
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.seller_orders;
  v_payment public.payments;
  v_provider text := left(lower(btrim(coalesce(p_provider, ''))), 40);
  v_env text := case when lower(btrim(coalesce(p_environment, ''))) = 'test' then 'test' else 'live' end;
  v_attempt integer;
begin
  if p_order_id is null or p_user_id is null or v_provider = '' then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;

  select * into v_order
  from public.seller_orders o
  where o.id = p_order_id
  for update;

  if not found or v_order.buyer_id is distinct from p_user_id then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  if v_order.payment_method not in ('card', 'crypto') then
    raise exception 'method_not_link' using errcode = '22023';
  end if;

  if v_order.status = 'completed' then
    raise exception 'order_already_paid' using errcode = '22023';
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'order_cancelled' using errcode = '22023';
  end if;

  if v_order.payment_id is not null then
    select * into v_payment from public.payments p where p.id = v_order.payment_id;
    if found then
      if v_payment.status = 'paid' then
        raise exception 'order_already_paid' using errcode = '22023';
      end if;
      if v_payment.status in ('pending', 'requires_action') then
        return v_payment;
      end if;
    end if;
  end if;

  select count(*) into v_attempt
  from public.payments p
  where p.seller_order_id = v_order.id;

  insert into public.payments (
    user_id, package_id, seller_order_id, provider, amount_minor, currency,
    base_coins, bonus_coins, idempotency_key, environment, payment_method
  )
  values (
    v_order.buyer_id, null, v_order.id, v_provider, v_order.price_minor, 'USD',
    v_order.coins, 0, 'seller_order:' || v_order.id::text || ':' || (v_attempt + 1),
    v_env, 'card'
  )
  returning * into v_payment;

  update public.seller_orders
     set payment_id = v_payment.id,
         updated_at = now()
   where id = v_order.id;

  return v_payment;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6) Siparişin tüm kart mesajlarını güncel yük ile eşitler (eski kartlarda
--    da ödeme düğmesi/durumu güncellenir; realtime UPDATE mesajı tazeler).
-- ---------------------------------------------------------------------------
create or replace function public.seller_sync_order_messages(
  p_order_id uuid,
  p_exclude_message_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.seller_orders;
  v_payload jsonb;
  v_count integer := 0;
begin
  select * into v_order from public.seller_orders o where o.id = p_order_id;
  if not found then
    return 0;
  end if;

  v_payload := public.seller_order_payload(v_order.id);

  update public.messages m
     set seller_offer = v_payload
   where m.conversation_id = v_order.conversation_id
     and (p_exclude_message_id is null or m.id <> p_exclude_message_id)
     and m.seller_offer ->> 'type' = 'order'
     and m.seller_offer ->> 'order_id' = v_order.id::text
     and m.seller_offer is distinct from v_payload;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7) seller_order_attach_payment_link (yalnızca service_role / Worker)
--    Ödeme kaydını siparişin kartına bağlar ve sipariş kartı mesajlarını
--    ödeme bilgisiyle (checkout_url + status) günceller. Idempotenttir.
-- ---------------------------------------------------------------------------
create or replace function public.seller_order_attach_payment_link(
  p_order_id uuid,
  p_payment_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.seller_orders;
  v_payment public.payments;
begin
  if p_order_id is null or p_payment_id is null then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;

  select * into v_order
  from public.seller_orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  select * into v_payment from public.payments p where p.id = p_payment_id;

  if not found or v_payment.seller_order_id is distinct from v_order.id then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;

  if v_order.payment_id is distinct from v_payment.id then
    update public.seller_orders
       set payment_id = v_payment.id,
           updated_at = now()
     where id = v_order.id;
  end if;

  perform public.seller_sync_order_messages(v_order.id, null);

  return public.seller_order_payload(v_order.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8) Ödeme alınınca siparişi otomatik tamamla
--    apply_payment_capture coinleri zaten yükler (purchase/bonus defteri);
--    burada yalnızca sipariş durumu, sohbet mesajı ve bildirim yazılır.
--    Hata fırlatılmaz: tamamlama başarısız olsa bile tahsilat ve coin yükleme
--    geri alınmamalıdır.
-- ---------------------------------------------------------------------------
create or replace function public.seller_complete_paid_order(
  p_order_id uuid,
  p_payment_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.seller_orders;
  v_seller public.sellers;
  v_delivered record;
  v_body text;
  v_notif_body text;
  v_payload jsonb;
begin
  select * into v_order
  from public.seller_orders o
  where o.id = p_order_id
  for update;

  if not found then
    return;
  end if;

  <<part_paid>>
  begin
    if v_order.status = 'completed' then
      perform public.seller_sync_order_messages(v_order.id, null);
      return;
    end if;

    select * into v_seller from public.sellers s where s.id = v_order.seller_id;

    update public.seller_orders
       set status = 'completed',
           completed_at = now(),
           completed_by = null,
           cancelled_at = null,
           cancel_reason = null,
           updated_at = now()
     where id = v_order.id
    returning * into v_order;

    v_payload := public.seller_order_payload(v_order.id);

    v_body := 'Payment received. Order #FC-' || v_order.order_no || ' is complete — '
      || v_order.coins || ' coins have been added to your wallet. Thank you for choosing '
      || coalesce(v_seller.display_name, 'Fastcoin') || '!';

    select * into v_delivered
    from public.seller_deliver(
      v_order.seller_id, v_order.buyer_id, v_body, 'system', 'order_paid',
      v_payload, v_order.id, null, false
    );

    perform public.seller_sync_order_messages(
      v_order.id, v_delivered.delivered_message_id
    );

    v_notif_body := v_order.coins || ' coins added to your wallet · Order #FC-' || v_order.order_no;

    if public.notifications_enabled(v_order.buyer_id, 'system') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        v_order.buyer_id,
        'system',
        v_seller.user_id,
        'seller_order',
        v_order.id,
        jsonb_build_object(
          'source', 'seller_order',
          'seller_id', v_order.seller_id::text,
          'title', coalesce(v_seller.display_name, 'Fastcoin'),
          'body', v_notif_body,
          'deep_link', '/chat/'
            || coalesce(v_delivered.delivered_conversation_id, v_order.conversation_id)::text,
          'conversation_id',
            coalesce(v_delivered.delivered_conversation_id, v_order.conversation_id)::text,
          'message_id', v_delivered.delivered_message_id::text,
          'order_id', v_order.id::text,
          'order_no', v_order.order_no,
          'coins', v_order.coins,
          'status', 'completed'
        )
      );
    end if;

    insert into public.finance_audit_log (
      actor_id, action, target_user_id, entity, entity_id, details
    )
    values (
      null, 'seller_order_auto_completed', v_order.buyer_id, 'coin_wallets', v_order.buyer_id,
      jsonb_build_object(
        'order_id', v_order.id,
        'order_no', v_order.order_no,
        'seller_id', v_order.seller_id,
        'coins', v_order.coins,
        'price_minor', v_order.price_minor,
        'currency', v_order.currency,
        'payment_method', v_order.payment_method,
        'payment_id', p_payment_id
      )
    );
  exception when others then
    raise warning 'seller_complete_paid_order failed for %: %', p_order_id, sqlerrm;
  end part_paid;
end;
$$;

create or replace function public.seller_payment_order_complete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Test modu tahsilatı gerçek bakiye yüklemez; sipariş de tamamlanmaz.
  if new.environment = 'live' and new.seller_order_id is not null then
    perform public.seller_complete_paid_order(new.seller_order_id, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists payments_seller_order_complete on public.payments;
create trigger payments_seller_order_complete
after update of status on public.payments
for each row
when (new.status = 'paid' and old.status is distinct from 'paid' and new.seller_order_id is not null)
execute function public.seller_payment_order_complete();

-- Ödeme durumu değiştiğinde (bağlantı açıldı, süresi doldu, başarısız oldu…)
-- sipariş kartlarındaki ödeme bilgisi de eşitlenir; sohbet realtime UPDATE
-- ile kartı tazeler. Hata fırlatılmaz; ödeme durumu her hâlükârda yazılır.
create or replace function public.seller_payment_order_sync()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.seller_order_id is not null then
    <<sync_msgs>>
    begin
      perform public.seller_sync_order_messages(new.seller_order_id, null);
    exception when others then
      raise warning 'seller_payment_order_sync failed for %: %', new.seller_order_id, sqlerrm;
    end sync_msgs;
  end if;
  return new;
end;
$$;

drop trigger if exists payments_seller_order_sync on public.payments;
create trigger payments_seller_order_sync
after update of status on public.payments
for each row
when (new.seller_order_id is not null and new.status is distinct from old.status)
execute function public.seller_payment_order_sync();

-- ---------------------------------------------------------------------------
-- 9) admin_seller_order_action: manuel tamamlama ödemesi açık (canlı) bir
--    bağlantı varken engellenir (çifte coin yükleme riski); tamamla/iptal
--    sonrası eski kart mesajları da güncellenir.
-- ---------------------------------------------------------------------------
create or replace function public.admin_seller_order_action(
  p_order_id uuid,
  p_action text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_order public.seller_orders;
  v_payment public.payments;
  v_prev_status text;
  v_seller public.sellers;
  v_action text := lower(nullif(btrim(coalesce(p_action, '')), ''));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_wallet public.coin_wallets;
  v_delivered record;
  v_body text;
  v_notif_body text;
begin
  if p_order_id is null then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  select * into v_order from public.seller_orders o where o.id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  perform public.seller_operator_require(v_order.seller_id, false);

  if v_action = 'complete' then
    if not (public.admin_has_permission('sellers.orders') or public.admin_has_permission('sellers.manage')) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  select * into v_seller from public.sellers s where s.id = v_order.seller_id;
  v_prev_status := v_order.status;

  if v_action = 'complete' then
    if v_order.status = 'completed' then
      return jsonb_build_object('order_id', v_order.id, 'order_no', v_order.order_no, 'status', v_order.status, 'already', true);
    end if;
    if v_order.status not in ('awaiting_payment', 'receipt_sent') then
      raise exception 'order_not_open' using errcode = '22023';
    end if;

    -- Bağlı canlı ödeme bağlantısı hâlâ açıkken elle tamamlama çifte coin
    -- yükleyebilir; ödeme tamamlanması veya bağlantının düşmesi beklenir.
    if v_order.payment_id is not null then
      select * into v_payment from public.payments p where p.id = v_order.payment_id;
      if found and v_payment.environment = 'live'
         and v_payment.status in ('pending', 'requires_action') then
        raise exception 'order_payment_pending' using errcode = '55000';
      end if;
    end if;

    perform public.ensure_finance_accounts(v_order.buyer_id);
    select * into v_wallet from public.coin_wallets w where w.user_id = v_order.buyer_id for update;

    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, idempotency_key
    )
    values (
      v_order.buyer_id, 'admin_adjustment', 'purchased', v_order.coins,
      v_wallet.purchased_coins, v_wallet.purchased_coins + v_order.coins,
      'completed', 'seller_order:' || v_order.id::text
    );

    update public.coin_wallets
       set purchased_coins = purchased_coins + v_order.coins,
           updated_at = now()
     where user_id = v_order.buyer_id
    returning * into v_wallet;

    insert into public.finance_audit_log (
      actor_id, action, target_user_id, entity, entity_id, details
    )
    values (
      v_uid, 'seller_order_completed', v_order.buyer_id, 'coin_wallets', v_order.buyer_id,
      jsonb_build_object(
        'order_id', v_order.id,
        'order_no', v_order.order_no,
        'seller_id', v_order.seller_id,
        'coins', v_order.coins,
        'price_minor', v_order.price_minor,
        'currency', v_order.currency,
        'payment_method', v_order.payment_method,
        'reason', v_reason
      )
    );

    update public.seller_orders
       set status = 'completed',
           completed_at = now(),
           completed_by = v_uid,
           updated_at = now()
     where id = v_order.id
    returning * into v_order;

    v_body := 'Payment received. Order #FC-' || v_order.order_no || ' is complete — '
      || v_order.coins || ' coins have been added to your wallet. Thank you for choosing '
      || v_seller.display_name || '!';

    select * into v_delivered
    from public.seller_deliver(
      v_order.seller_id, v_order.buyer_id, v_body, 'system', 'order_complete',
      public.seller_order_payload(v_order.id), v_order.id, v_uid, false
    );

    if v_delivered.delivered_message_id is null then
      raise exception 'message_not_delivered' using errcode = 'P0001';
    end if;

    perform public.seller_sync_order_messages(
      v_order.id, v_delivered.delivered_message_id
    );

    v_notif_body := v_order.coins || ' coins added to your wallet · Order #FC-' || v_order.order_no;

    if public.notifications_enabled(v_order.buyer_id, 'system') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        v_order.buyer_id,
        'system',
        v_seller.user_id,
        'seller_order',
        v_order.id,
        jsonb_build_object(
          'source', 'seller_order',
          'seller_id', v_order.seller_id::text,
          'title', v_seller.display_name,
          'body', v_notif_body,
          'deep_link', '/chat/' || v_delivered.delivered_conversation_id::text,
          'conversation_id', v_delivered.delivered_conversation_id::text,
          'message_id', v_delivered.delivered_message_id::text,
          'order_id', v_order.id::text,
          'order_no', v_order.order_no,
          'coins', v_order.coins,
          'status', 'completed'
        )
      );
    end if;

    perform public.admin_log(
      'seller_order.completed',
      'seller_orders',
      v_order.id::text,
      jsonb_build_object('status', v_prev_status),
      jsonb_build_object(
        'status', 'completed',
        'order_no', v_order.order_no,
        'seller_id', v_order.seller_id::text,
        'buyer_id', v_order.buyer_id::text,
        'coins', v_order.coins,
        'price_minor', v_order.price_minor,
        'balance_after', v_wallet.purchased_coins,
        'message_id', v_delivered.delivered_message_id::text
      ),
      coalesce(v_reason, 'Satıcı siparişi onaylandı, coin yüklendi')
    );

    return jsonb_build_object(
      'order_id', v_order.id,
      'order_no', v_order.order_no,
      'status', 'completed',
      'coins', v_order.coins,
      'balance_after', v_wallet.purchased_coins,
      'message_id', v_delivered.delivered_message_id,
      'conversation_id', v_delivered.delivered_conversation_id,
      'already', false
    );
  elsif v_action = 'cancel' then
    if v_order.status = 'cancelled' then
      return jsonb_build_object('order_id', v_order.id, 'order_no', v_order.order_no, 'status', v_order.status, 'already', true);
    end if;
    if v_order.status = 'completed' then
      raise exception 'order_already_completed' using errcode = '22023';
    end if;

    update public.seller_orders
       set status = 'cancelled',
           cancelled_at = now(),
           cancel_reason = v_reason,
           updated_at = now()
     where id = v_order.id
    returning * into v_order;

    v_body := 'Order #FC-' || v_order.order_no || ' has been cancelled.'
      || case when v_reason is not null then ' Reason: ' || v_reason else '' end
      || ' If you already made a payment, please let us know in this chat.';

    select * into v_delivered
    from public.seller_deliver(
      v_order.seller_id, v_order.buyer_id, v_body, 'system', 'order_cancelled',
      public.seller_order_payload(v_order.id), v_order.id, v_uid, false
    );

    perform public.seller_sync_order_messages(
      v_order.id, v_delivered.delivered_message_id
    );

    perform public.admin_log(
      'seller_order.cancelled',
      'seller_orders',
      v_order.id::text,
      jsonb_build_object('status', v_prev_status),
      jsonb_build_object(
        'status', 'cancelled',
        'order_no', v_order.order_no,
        'seller_id', v_order.seller_id::text,
        'buyer_id', v_order.buyer_id::text,
        'reason', v_reason,
        'message_id', v_delivered.delivered_message_id::text
      ),
      coalesce(v_reason, 'Satıcı siparişi iptal edildi')
    );

    return jsonb_build_object(
      'order_id', v_order.id,
      'order_no', v_order.order_no,
      'status', 'cancelled',
      'message_id', v_delivered.delivered_message_id,
      'conversation_id', v_delivered.delivered_conversation_id,
      'already', false
    );
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 10) Yetkiler
-- ---------------------------------------------------------------------------
revoke all on function public.seller_order_payload(uuid) from public, anon, authenticated;

revoke all on function public.seller_start_order(uuid, uuid, text, uuid) from public;
grant execute on function public.seller_start_order(uuid, uuid, text, uuid) to authenticated;

revoke all on function public.seller_prepare_payment(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.seller_prepare_payment(uuid, uuid, text, text) to service_role;

revoke all on function public.seller_order_attach_payment_link(uuid, uuid) from public, anon, authenticated;
grant execute on function public.seller_order_attach_payment_link(uuid, uuid) to service_role;

revoke all on function public.seller_sync_order_messages(uuid, uuid) from public, anon, authenticated;
grant execute on function public.seller_sync_order_messages(uuid, uuid) to service_role;

revoke all on function public.seller_complete_paid_order(uuid, uuid) from public, anon, authenticated;
revoke all on function public.seller_payment_order_complete() from public, anon, authenticated;
revoke all on function public.seller_payment_order_sync() from public, anon, authenticated;

revoke all on function public.admin_seller_order_action(uuid, text, text) from public;
grant execute on function public.admin_seller_order_action(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 11) Migration kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20270311000000', 'seller_payment_links', array['select 1'])
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
