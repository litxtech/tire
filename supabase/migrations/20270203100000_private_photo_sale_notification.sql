-- Özel fotoğraf satışı bildirimi.
--
-- Bir kullanıcı başka birinin özel fotoğrafını satın aldığında satıcıya
-- ("@kullanici özel resmini satın aldı.") uygulama içi bildirim yazılır ve
-- kayıtlı etkin cihazı varsa push kuyruğuna satır eklenir. Yalnızca yeni
-- satın alma yolunda çalışır; idempotent tekrar çağrıları (aynı anahtar veya
-- zaten satılmış fotoğraf) yeni bildirim/push üretmez.

begin;

-- ---------------------------------------------------------------------------
-- 1) Bildirim türü: private_photo_sale
-- ---------------------------------------------------------------------------

alter table public.notifications
  drop constraint if exists notifications_kind_check;

alter table public.notifications
  add constraint notifications_kind_check check (kind in (
    'like', 'comment', 'friend_request', 'friend_accept',
    'message', 'missed_call', 'task', 'finance', 'system',
    'profile_view', 'gift', 'private_photo_sale'
  ));

-- ---------------------------------------------------------------------------
-- 2) Tercih eşlemesi: satış bildirimi "finance" tercihine bağlanır
-- ---------------------------------------------------------------------------

create or replace function public.notifications_enabled(p_uid uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select case p_kind
      when 'like' then likes
      when 'comment' then comments
      when 'friend_request' then friend_requests
      when 'friend_accept' then friend_requests
      when 'message' then messages
      when 'missed_call' then calls
      when 'profile_view' then profile_views
      when 'task' then tasks
      when 'finance' then finance
      when 'private_photo_sale' then finance
      when 'system' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$$;

revoke all on function public.notifications_enabled(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Satın alma RPC'si: başarılı yeni satışta satıcıya bildirim + push
-- ---------------------------------------------------------------------------

create or replace function public.private_photo_purchase(
  p_photo_id uuid,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_photo public.private_photos;
  v_existing public.private_photo_purchases;
  v_key text := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );
  v_wallet public.coin_wallets;
  v_seller_wallet public.coin_wallets;
  v_settings public.finance_settings;
  v_price bigint;
  v_seller_coins bigint;
  v_commission_coins bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_available bigint;
  v_purchase public.private_photo_purchases;
  v_buyer_username text;
  v_seller_lang text;
  v_title text;
  v_body text;
begin
  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;

  -- Aynı istemci anahtarıyla yeniden deneme: yeni bir mali hareket olmaz.
  select * into v_existing
  from public.private_photo_purchases
  where idempotency_key = v_key;
  if found then
    if v_existing.buyer_id = v_uid and v_existing.photo_id = p_photo_id then
      return public.private_photo_receipt_json(v_existing.id, v_uid);
    end if;
    raise exception 'idempotency_conflict';
  end if;

  -- İlan satırı kilidi: eşzamanlı iki alıcıdan yalnızca ilki ilerler.
  select * into v_photo from public.private_photos where id = p_photo_id for update;
  if not found then
    raise exception 'photo_not_found';
  end if;
  if v_photo.seller_id = v_uid then
    raise exception 'cannot_buy_own';
  end if;
  if v_photo.status = 'sold' then
    if v_photo.buyer_id = v_uid then
      select * into v_purchase
      from public.private_photo_purchases
      where photo_id = p_photo_id;
      if found and v_purchase.buyer_id = v_uid then
        return public.private_photo_receipt_json(v_purchase.id, v_uid);
      end if;
    end if;
    raise exception 'already_sold';
  end if;
  if v_photo.status <> 'active' then
    raise exception 'not_available';
  end if;

  if not exists (
    select 1 from public.profiles_private pp
    where pp.user_id = v_photo.seller_id and pp.status = 'active'
  ) then
    raise exception 'not_available';
  end if;
  if public.feed_blocked(v_uid, v_photo.seller_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_price := v_photo.price_coins::bigint;
  -- Komisyon yalnızca burada hesaplanır: satıcı %60, Sigo %40 (kuruş yok).
  v_seller_coins := (v_price * 60) / 100;
  v_commission_coins := v_price - v_seller_coins;

  perform public.ensure_finance_accounts(v_uid);
  perform public.ensure_finance_accounts(v_photo.seller_id);

  -- Deterministik kilit sırası (deadlock önleme): iki cüzdan da kilitlenir.
  perform 1
  from public.coin_wallets
  where user_id in (v_uid, v_photo.seller_id)
  order by user_id
  for update;

  select * into v_wallet from public.coin_wallets where user_id = v_uid;
  select * into v_seller_wallet from public.coin_wallets where user_id = v_photo.seller_id;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < v_price then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := least(v_wallet.bonus_coins, v_price);
    v_purchased_used := v_price - v_bonus_used;
  else
    v_purchased_used := least(v_wallet.purchased_coins, v_price);
    v_bonus_used := v_price - v_purchased_used;
  end if;

  begin
    insert into public.private_photo_purchases (
      photo_id, buyer_id, seller_id, price_coins, seller_coins, commission_coins,
      seller_share_bps, bonus_coins_spent, purchased_coins_spent, idempotency_key
    )
    values (
      p_photo_id, v_uid, v_photo.seller_id, v_price::integer,
      v_seller_coins::integer, v_commission_coins::integer,
      6000, v_bonus_used::integer, v_purchased_used::integer, v_key
    )
    returning * into v_purchase;
  exception when unique_violation then
    select * into v_existing
    from public.private_photo_purchases
    where idempotency_key = v_key;
    if found and v_existing.buyer_id = v_uid and v_existing.photo_id = p_photo_id then
      return public.private_photo_receipt_json(v_existing.id, v_uid);
    end if;
    raise;
  end;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, private_photo_id, idempotency_key
    )
    values (
      v_uid, 'private_photo_purchase', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', p_photo_id,
      'private_photo:' || p_photo_id::text || ':buyer:bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, private_photo_id, idempotency_key
    )
    values (
      v_uid, 'private_photo_purchase', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', p_photo_id,
      'private_photo:' || p_photo_id::text || ':buyer:purchased'
    );
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, private_photo_id, idempotency_key
  )
  values (
    v_photo.seller_id, 'private_photo_sale', 'bonus', v_seller_coins,
    v_seller_wallet.bonus_coins, v_seller_wallet.bonus_coins + v_seller_coins,
    'completed', p_photo_id,
    'private_photo:' || p_photo_id::text || ':seller'
  );

  update public.coin_wallets
     set purchased_coins = purchased_coins - v_purchased_used,
         bonus_coins = bonus_coins - v_bonus_used,
         spent_coins = spent_coins + v_price,
         updated_at = now()
   where user_id = v_uid;

  update public.coin_wallets
     set bonus_coins = bonus_coins + v_seller_coins,
         updated_at = now()
   where user_id = v_photo.seller_id;

  update public.private_photos
     set status = 'sold',
         buyer_id = v_uid,
         sold_at = now(),
         updated_at = now()
   where id = p_photo_id;

  -- Satıcıya uygulama içi bildirim + (cihazı varsa) push kuyruğu.
  -- Buraya yalnızca yeni satışta gelinir; yukarıdaki erken dönüşler
  -- idempotent tekrarlarda bildirim üretmez.
  if public.notifications_enabled(v_photo.seller_id, 'private_photo_sale') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    values (
      v_photo.seller_id,
      'private_photo_sale',
      v_uid,
      'private_photo',
      p_photo_id,
      'private_photo_sale:' || v_purchase.id::text,
      nullif(v_photo.preview_url, ''),
      jsonb_build_object(
        'photo_id', p_photo_id,
        'purchase_id', v_purchase.id,
        'buyer_id', v_uid,
        'price_coins', v_price::integer,
        'seller_coins', v_seller_coins::integer
      )
    );

    if exists (
      select 1 from public.push_devices d
      where d.user_id = v_photo.seller_id and not d.disabled
    ) then
      select pr.username into v_buyer_username
      from public.profiles pr
      where pr.id = v_uid;

      select pp.language into v_seller_lang
      from public.profiles_private pp
      where pp.user_id = v_photo.seller_id;
      v_seller_lang := coalesce(nullif(v_seller_lang, ''), 'en');

      v_title := case
        when v_seller_lang = 'tr' then 'Özel fotoğrafın satıldı'
        else 'Your private photo was purchased'
      end;
      v_body := case
        when v_seller_lang = 'tr' then
          '@' || coalesce(nullif(v_buyer_username, ''), 'Bir kullanıcı')
          || ' özel resmini satın aldı.'
        else
          '@' || coalesce(nullif(v_buyer_username, ''), 'A user')
          || ' purchased your private photo.'
      end;

      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_photo.seller_id,
        'private_photo_sale',
        'private_photo_sale:' || v_purchase.id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', '/private-photos/sales',
            'type', 'private_photo_sale',
            'photo_id', p_photo_id::text,
            'purchase_id', v_purchase.id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  return public.private_photo_receipt_json(v_purchase.id, v_uid);
end;
$$;

revoke all on function public.private_photo_purchase(uuid, text) from public, anon;
grant execute on function public.private_photo_purchase(uuid, text) to authenticated, service_role;

commit;
