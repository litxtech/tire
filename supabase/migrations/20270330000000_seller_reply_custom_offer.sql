-- Fastcoin: tek kişilik sohbete ÖZEL teklif kartı gönderme.
--
-- Admin paneli ve uygulama, bir kullanıcıya yanıt gönderirken paket
-- seçebileceği, coin adedini ve fiyatı düzenleyebileceği bir teklif kartı
-- ekleyebilsin diye üç fonksiyon genişletilir:
--
-- 1. seller_custom_offer_json: p_packages öğelerindeki "coins" artık bir
--    üstazdır (coalesce(ov.coins, sp.coins)). Fiyat verilmeyen seçimler de
--    paketi listeye dahil eder (önceden yalnızca fiyatlı öğeler seçiyordu).
-- 2. admin_seller_reply: sonda "p_offer jsonb" parametresi. Verilirse kart bu
--    seçimden üretilir, verilmezse eski davranış (tüm aktif katalog).
-- 3. seller_start_order: kullanıcı bir teklif kartındaki düğmeye bastığında
--    coin adedi de karttan alınır (fiyattaki gibi). Ödeme ve cüzdan yatırması
--    sipariş satırını okuduğu için ek değişiklik gerekmez.
--
-- Canlı imzalar kontrol edilmiştir: admin_seller_reply(uuid, uuid, text,
-- boolean, text) ve seller_custom_offer_json(uuid, jsonb).

-- ── 1. Özel teklif JSON üreteci: coin üstazı ───────────────────────────────
create or replace function public.seller_custom_offer_json(
  p_seller_id uuid,
  p_packages jsonb default null
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $fn$
  select jsonb_build_object(
    'type', 'offer',
    'seller_id', s.id,
    'seller_name', s.display_name,
    'seller_title', s.title_label,
    'seller_username', p.username,
    'seller_avatar_url', p.avatar_url,
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sp.id,
        'code', sp.code,
        'name', sp.name,
        'coins', coalesce(ov.coins, sp.coins),
        'price_usd_minor', coalesce(ov.price_minor, sp.price_minor),
        'store_usd_minor', coalesce(sp.compare_price_minor, cp.price_minor),
        'store_coins', cp.total_coins,
        'badge', sp.badge
      ) order by sp.sort_order, sp.coins)
      from public.seller_packages sp
      left join public.coin_packages cp on cp.code = sp.compare_store_code
      left join (
        select x.package_id,
               max(x.price_minor) as price_minor,
               max(x.coins) as coins
        from (
          select
            case
              when (e ->> 'id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                then (e ->> 'id')::uuid
            end as package_id,
            case
              when (e ->> 'price_usd_minor') ~ '^[0-9]{1,9}$'
                then (e ->> 'price_usd_minor')::integer
            end as price_minor,
            case
              when (e ->> 'coins') ~ '^[0-9]{1,9}$'
                then (e ->> 'coins')::integer
            end as coins
          from jsonb_array_elements(
            case when jsonb_typeof(p_packages) = 'array' then p_packages else '[]'::jsonb end
          ) e
        ) x
        where x.package_id is not null
          -- Geçersiz (boş olmayan ama kapsam dışı) değer paketi eler; hiç
          -- verilmeyen alan katalog değerini korur.
          and (x.price_minor is null or x.price_minor between 1 and 100000000)
          and (x.coins is null or x.coins between 1 and 100000000)
        group by x.package_id
      ) ov on ov.package_id = sp.id
      where sp.seller_id = s.id
        and sp.active
        and (
          p_packages is null
          or jsonb_typeof(p_packages) <> 'array'
          or ov.package_id is not null
        )
    ), '[]'::jsonb),
    'methods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'method', x.method,
        'title', x.title,
        'details', coalesce(x.details, '{}'::jsonb)
      ) order by x.sort_order, x.method)
      from (
        select distinct on (m.method) m.method, m.title, m.details, m.sort_order
        from public.seller_payment_methods m
        where m.seller_id = s.id
          and m.active
        order by m.method, m.sort_order, m.created_at
      ) x
    ), '[]'::jsonb)
  )
  from public.sellers s
  join public.profiles p on p.id = s.user_id
  where s.id = p_seller_id
    and s.active;
$fn$;

-- ── 2. Ekip yanıtı: isteğe bağlı özel teklif kartı ─────────────────────────
drop function if exists public.admin_seller_reply(uuid, uuid, text, boolean, text);

create or replace function public.admin_seller_reply(
  p_seller_id uuid,
  p_conversation_id uuid,
  p_body text default null,
  p_attach_offer boolean default false,
  p_reason text default null,
  p_offer jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := (select auth.uid());
  v_seller public.sellers;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_peer uuid;
  v_username text;
  v_status public.account_status;
  v_offer jsonb;
  v_wants_offer boolean := coalesce(p_attach_offer, false) or p_offer is not null;
  v_delivered record;
  v_lang text;
  v_localized boolean := false;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select * into v_seller from public.sellers s where s.id = p_seller_id;
  if not found then
    raise exception 'seller_not_found' using errcode = 'P0002';
  end if;

  if p_conversation_id is null or not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_seller.user_id
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  select cp.user_id
    into v_peer
    from public.conversation_participants cp
   where cp.conversation_id = p_conversation_id
     and cp.user_id <> v_seller.user_id
   order by cp.joined_at
   limit 1;

  if v_peer is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  -- Yalnızca teklif kartı eklenirken mesaj yazılmadıysa varsayılan giriş
  -- metni gönderilir; bu metin alıcının dilinde katalogdan üretilir.
  if v_body is null and v_wants_offer then
    v_lang := public.fastcoin_lang(v_peer);
    v_body := coalesce(
      public.fastcoin_text('offer.intro', v_lang, jsonb_build_object(
        'seller', v_seller.display_name
      )),
      'Here are our current ' || v_seller.display_name || ' packages:'
    );
    v_localized := v_lang is not null;
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  select pr.username, pp.status
    into v_username, v_status
    from public.profiles pr
    join public.profiles_private pp on pp.user_id = pr.id
   where pr.id = v_peer;

  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'account_not_active' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_peer and b.blocked_id = v_seller.user_id)
       or (b.blocker_id = v_seller.user_id and b.blocked_id = v_peer)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  if v_wants_offer then
    if p_offer is null then
      v_offer := public.seller_offer_json(p_seller_id);
    else
      -- Seçili paketler + coin/fiyat düzenlemesi. Yalnızca bu satıcının aktif
      -- katalogundaki paket id'leri geçerlidir (seller_custom_offer_json
      -- sp.seller_id = s.id ve sp.active ile süzer).
      if jsonb_typeof(p_offer) <> 'object'
         or jsonb_typeof(p_offer -> 'packages') is distinct from 'array' then
        raise exception 'invalid_offer' using errcode = '22023';
      end if;

      if jsonb_array_length(p_offer -> 'packages') not between 1 and 20 then
        raise exception 'invalid_offer' using errcode = '22023';
      end if;

      v_offer := public.seller_custom_offer_json(p_seller_id, p_offer -> 'packages');

      if coalesce(jsonb_array_length(
        case when jsonb_typeof(v_offer -> 'packages') = 'array'
             then v_offer -> 'packages' else '[]'::jsonb end
      ), 0) = 0 then
        raise exception 'invalid_offer' using errcode = '22023';
      end if;
    end if;

    if v_localized and v_offer is not null then
      v_offer := v_offer || jsonb_build_object('lang', v_lang);
    end if;
  end if;

  select * into v_delivered
  from public.seller_deliver(
    p_seller_id, v_peer, v_body, 'reply',
    case when v_offer is not null then 'offer' else 'reply' end,
    v_offer, null, v_uid, false
  );

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  -- Yanıt verildiğine göre bekleyen iletiler satıcı tarafında okunmuş sayılır.
  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  select m.id, v_seller.user_id, now(), now()
    from public.messages m
   where m.conversation_id = v_delivered.delivered_conversation_id
     and m.sender_id <> v_seller.user_id
  on conflict do nothing;

  update public.message_receipts mr
     set delivered_at = coalesce(mr.delivered_at, now()),
         read_at = coalesce(mr.read_at, now())
    from public.messages answered
   where mr.message_id = answered.id
     and answered.conversation_id = v_delivered.delivered_conversation_id
     and mr.user_id = v_seller.user_id
     and answered.sender_id <> v_seller.user_id
     and mr.read_at is null;

  perform public.seller_notify_members_i18n(
    p_seller_id,
    'seller_inbox_reply',
    'notify.reply.title',
    'notify.reply.body',
    jsonb_build_object(
      'seller', v_seller.display_name,
      'username', v_username,
      'preview', left(v_body, 120)
    ),
    '/admin/sellers?seller=' || p_seller_id::text
      || '&conversation=' || v_delivered.delivered_conversation_id::text
      || '&user=' || v_peer::text,
    'message',
    v_delivered.delivered_message_id,
    v_peer,
    jsonb_build_object(
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'target_user_id', v_peer::text,
      'message_id', v_delivered.delivered_message_id::text
    ),
    v_uid
  );

  perform public.admin_log(
    'seller_message.reply',
    'seller_message',
    v_delivered.delivered_message_id::text,
    null,
    jsonb_build_object(
      'seller_id', p_seller_id::text,
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'target_user_id', v_peer::text,
      'target_username', v_username,
      'body_preview', left(v_body, 160),
      'offer', v_offer is not null,
      'custom_offer', p_offer is not null
    ),
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Satıcı hesabından gelen kutusu yanıtı')
  );

  return jsonb_build_object(
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id,
    'target_user_id', v_peer,
    'target_username', v_username
  );
end;
$fn$;

comment on function public.admin_seller_reply(uuid, uuid, text, boolean, text, jsonb) is
  'Satıcı hesabı adına ekip yanıtı; p_offer verilirse karta yalnızca seçili paketler (düzenli coin/fiyatla) girer.';

revoke all on function public.admin_seller_reply(uuid, uuid, text, boolean, text, jsonb) from public;
grant execute on function public.admin_seller_reply(uuid, uuid, text, boolean, text, jsonb) to authenticated;

-- ── 3. Sipariş: coin adedi de karttan ──────────────────────────────────────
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
as $fn$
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
  v_msg_coins integer;
  v_coins integer;
  v_price text;
  v_details text;
  v_body text;
  v_payload jsonb;
  v_delivered record;
  v_lang text;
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

  -- Sipariş fiyatı ve coin adedi: normalde paketin güncel değerleri; kullanıcı
  -- bir teklif/kampanya mesajındaki karttan sipariş açtıysa (mesaj aynı sohbete
  -- satıcı hesabından gitmiş bir teklif kartıysa ve paket o kartta varsa)
  -- kartta yazan özel değerler uygulanır.
  v_unit_price := v_pkg.price_minor;
  v_coins := v_pkg.coins;

  if p_message_id is not null then
    select case
             when (pkg ->> 'price_usd_minor') ~ '^[0-9]{1,9}$'
               then (pkg ->> 'price_usd_minor')::integer
           end,
           case
             when (pkg ->> 'coins') ~ '^[0-9]{1,9}$'
               then (pkg ->> 'coins')::integer
           end
      into v_msg_price, v_msg_coins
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

    if v_msg_coins between 1 and 100000000 then
      v_coins := v_msg_coins;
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

  -- Aynı paket + yöntem + fiyat + coin için son 15 dakikada açık sipariş varsa
  -- yeniden kullan (özel değer değiştiyse yeni sipariş açılır).
  select * into v_order
  from public.seller_orders o
  where o.seller_id = v_seller.id
    and o.buyer_id = v_uid
    and o.package_id = v_pkg.id
    and o.payment_method = v_method.method
    and o.price_minor = v_unit_price
    and o.coins = v_coins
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
    v_pkg.name, v_coins, v_unit_price, 'USD', v_method.method,
    v_method.title, v_method.instructions, coalesce(v_method.details, '{}'::jsonb),
    'awaiting_payment'
  )
  returning * into v_order;

  -- Mesaj gövdesi tamamen alıcının hesap dilinde katalogdan üretilir; kart
  -- içeriği (tutarlar, banka bilgileri, ödeme düğmesi) aynı dilde gösterilir.
  v_lang := public.fastcoin_lang(v_uid);
  v_price := to_char(v_order.price_minor::numeric / 100.0, 'FM999999990.00');
  v_body := coalesce(
    public.fastcoin_text('order.header', v_lang, jsonb_build_object(
      'no', v_order.order_no::text,
      'coins', v_order.coins::text,
      'price', v_price,
      'method', public.fastcoin_method_name(v_order.payment_method, v_order.payment_title, v_lang)
    )),
    'Order #FC-' || v_order.order_no || ' — ' || v_order.coins || ' coins — $' || v_price
      || ' · ' || v_order.payment_title
  );

  if v_order.payment_method in ('card', 'crypto') then
    v_body := v_body || E'\n\n' || coalesce(
      public.fastcoin_text('order.hint.online', v_lang),
      'Tap the payment button on this card to open the secure payment page. Your coins are added to your wallet automatically once the payment is confirmed.'
    );
  else
    v_details := public.seller_format_details(v_order.payment_details, v_lang);
    if v_details is not null then
      v_body := v_body || E'\n\n' || v_details;
    end if;
    v_body := v_body || E'\n\n' || coalesce(
      public.fastcoin_text('order.hint.bank', v_lang),
      'Please complete the payment, then send your payment receipt (photo or screenshot) in this chat. Your coins are loaded once the receipt is verified.'
    );
  end if;

  v_payload := public.seller_order_payload(v_order.id) || jsonb_build_object('lang', v_lang);

  select * into v_delivered
  from public.seller_deliver(
    v_seller.id, v_uid, v_body, 'system', 'order', v_payload, v_order.id, v_uid, false
  );

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  select p.username into v_buyer_username from public.profiles p where p.id = v_uid;

  perform public.seller_notify_members_i18n(
    v_seller.id,
    'seller_new_order',
    'notify.new_order.title',
    'notify.new_order.body',
    jsonb_build_object(
      'seller', v_seller.display_name,
      'username', v_buyer_username,
      'no', v_order.order_no::text,
      'coins', v_order.coins::text,
      'price', v_price,
      'method_key', v_order.payment_method,
      'method_title', v_order.payment_title
    ),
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
    ),
    null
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
$fn$;
