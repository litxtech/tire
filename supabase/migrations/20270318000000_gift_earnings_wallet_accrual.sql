begin;

-- ---------------------------------------------------------------------------
-- Hediye kazançlarının cüzdanlara yansıtılması + bilgilendirme bildirimi.
--
-- Kural (kullanıcı kararı):
--   * Tüm hediye kanallarında (canlı yayın, arama, sohbet, gönderi, profil)
--     hediyenin %40'ı alıcıya, %60'ı platforma yazılır.
--     Satır üzerinde commission_rate_bps = 6000 (platform komisyonu) tutulur;
--     net = hediyenin %40'ı.
--   * Bu değişiklikten önce canlı yayın hediyeleri %60 net ile yazılıyordu,
--     diğer kanallar hiç yazılmıyordu. accrue_live_gift_earning imzası
--     korunarak yeni ortak fonksiyon accrue_gift_earning'e yönlendirilir;
--     send_call_gift / send_post_gift / send_profile_gift gövdelerine canlı
--     tanımları korunarak tek satır tahakkuk çağrısı eklenir (sohbet hediyesi
--     de send_profile_gift üzerinden geçer).
--   * Yönetim (admin_members), black, qa_test ve silinmiş hesaplara hediye
--     kazancı yazılmaz.
--   * Geçmiş hediyeler (84 işlem, 25 hesap, net $46.28) bekleyen kazanca
--     yazılır; pazartesi kapanış kuralına tabidir.
--   * Her alıcıya tek bilgilendirme bildirimi gider (kind 'system',
--     data.title/body; eski sürümlerde de görünür).
-- ---------------------------------------------------------------------------

create or replace function public.accrue_gift_earning(
  p_transaction_id uuid,
  p_user_id uuid,
  p_gross_coins bigint
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_settings public.finance_settings;
  v_commission_coins bigint;
  v_net_coins bigint;
  v_gross_minor bigint;
  v_commission_minor bigint;
  v_net_minor bigint;
  v_status public.earnings_status;
  v_inserted integer;
begin
  if p_transaction_id is null or p_user_id is null
     or coalesce(p_gross_coins, 0) <= 0 then
    return;
  end if;

  -- Yönetim/test ve silinmiş hesaplara hediye kazancı yazılmaz.
  if exists (select 1 from public.admin_members am where am.user_id = p_user_id)
     or exists (
       select 1 from public.profiles pr
       where pr.id = p_user_id
         and (pr.username = 'black' or pr.username like 'deleted_%')
     )
     or exists (
       select 1 from public.payments pay
       where pay.user_id = p_user_id and pay.provider = 'qa_test'
     ) then
    return;
  end if;

  select * into v_settings from public.finance_settings where id = 1;

  if v_settings.commission_rate_bps is null then
    -- Finans ayarları eksik: oran hesaplanamaz, brüt coin yazılır.
    v_status := 'pending_configuration';
  else
    -- Hediye bölüşümü sabittir: alıcı %40, platform %60 (komisyon 6000 bps).
    v_commission_coins := (p_gross_coins * 6000 + 5000) / 10000;
    v_net_coins := p_gross_coins - v_commission_coins;

    if v_settings.usd_per_coin_micros is null then
      v_status := 'pending_configuration';
    else
      v_gross_minor := (p_gross_coins * v_settings.usd_per_coin_micros + 5000) / 10000;
      v_commission_minor := (v_gross_minor * 6000 + 5000) / 10000;
      v_net_minor := v_gross_minor - v_commission_minor;
      v_status := 'pending';
    end if;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  insert into public.earnings_ledger (
    user_id, live_gift_transaction_id, entry_type,
    gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor, status
  )
  values (
    p_user_id, p_transaction_id, 'gift_earning', p_gross_coins::integer,
    v_commission_coins::integer, v_net_coins::integer,
    6000, v_settings.usd_per_coin_micros,
    v_gross_minor, v_commission_minor, v_net_minor, v_status
  )
  on conflict (live_gift_transaction_id, user_id) do nothing;

  -- Çakışma = aynı hediye bu kişi için zaten yazılmış; cüzdan ikinci kez artmaz.
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return;
  end if;

  if v_status = 'pending' then
    update public.earnings_wallets
    set
      pending_minor = pending_minor + coalesce(v_net_minor, 0),
      updated_at = now()
    where user_id = p_user_id;
  end if;
end;
$function$;

revoke all on function public.accrue_gift_earning(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function public.accrue_gift_earning(uuid, uuid, bigint) to service_role;

create or replace function public.accrue_live_gift_earning(
  p_transaction_id uuid,
  p_user_id uuid,
  p_gross_coins bigint
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  -- Canlı yayın hediyeleri de ortak hediye tahakkukuna bağlanır (%40 alıcıya).
  perform public.accrue_gift_earning(p_transaction_id, p_user_id, p_gross_coins);
end;
$function$;

CREATE OR REPLACE FUNCTION public.send_call_gift(p_call_id uuid, p_gift_id text, p_quantity integer DEFAULT 1, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
  v_gift public.gift_catalog;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_existing public.gift_transactions;
  v_tx public.gift_transactions;
  v_qty integer := coalesce(p_quantity, 1);
  v_key text;
  v_recipient uuid;
  v_total bigint;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_sequence bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_call_id is null then
    raise exception 'invalid_call';
  end if;
  if v_qty < 1 or v_qty > 10 then
    raise exception 'invalid_quantity';
  end if;
  if p_gift_id is null or btrim(p_gift_id) = '' then
    raise exception 'invalid_gift';
  end if;

  v_key := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );

  -- Çağrı satırı kilidi: aynı çağrıdaki eşzamanlı hediye/sıra üretimi
  -- ve idempotent yeniden denemeler tek sıraya girer.
  select * into v_call from public.calls where id = p_call_id for update;
  if not found then
    raise exception 'invalid_call';
  end if;
  if v_uid <> v_call.caller_id and v_uid <> v_call.callee_id then
    raise exception 'forbidden';
  end if;

  -- Yeniden deneme: aynı anahtar aynı gönderimi döndürür, ikinci kez
  -- coin düşmez. Çağrı bu arada bitmiş olsa bile yanıt başarılıdır.
  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid or v_existing.call_id <> p_call_id then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_gift_event(v_existing.id);
  end if;

  if v_call.status <> 'accepted' then
    raise exception 'call_not_active';
  end if;

  select * into v_gift
  from public.gift_catalog
  where id = p_gift_id and active;

  if not found then
    raise exception 'invalid_gift';
  end if;

  v_recipient := case
    when v_uid = v_call.caller_id then v_call.callee_id
    else v_call.caller_id
  end;
  v_total := v_gift.coin_price::bigint * v_qty;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_uid
  for update;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < v_total then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_total), 0);
    v_purchased_used := v_total - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_total), 0);
    v_bonus_used := v_total - v_purchased_used;
  end if;

  select coalesce(max(server_sequence), 0) + 1 into v_sequence
  from public.gift_transactions
  where call_id = p_call_id;

  begin
    insert into public.gift_transactions (
      call_id, sender_id, recipient_id, gift_id, quantity, unit_price,
      total_coins, bonus_coins_spent, purchased_coins_spent, rarity,
      duration_ms, animation_asset_key, server_sequence, idempotency_key
    )
    values (
      p_call_id, v_uid, v_recipient, v_gift.id, v_qty, v_gift.coin_price,
      v_total::integer, v_bonus_used::integer, v_purchased_used::integer,
      v_gift.rarity, v_gift.duration_ms, v_gift.asset_key, v_sequence, v_key
    )
    returning * into v_tx;
  exception when unique_violation then
    -- Aynı anahtar eşzamanlı iki istekte geldiyse kazanan satır döner.
    select * into v_existing
    from public.gift_transactions
    where idempotency_key = v_key;

    if found and v_existing.sender_id = v_uid and v_existing.call_id = p_call_id then
      return public.build_gift_event(v_existing.id);
    end if;
    raise;
  end;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, gift_transaction_id, idempotency_key
    )
    values (
      v_uid, 'gift_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_tx.id, 'gift:' || v_tx.id::text || ':bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, gift_transaction_id, idempotency_key
    )
    values (
      v_uid, 'gift_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_tx.id, 'gift:' || v_tx.id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins - v_purchased_used,
    bonus_coins = bonus_coins - v_bonus_used,
    spent_coins = spent_coins + v_total,
    updated_at = now()
  where user_id = v_uid;

  -- Hediye kazancı: alıcıya hediyenin %40'ı anında tahakkuk eder.
  perform public.accrue_gift_earning(v_tx.id, v_recipient, v_total);

  return public.build_gift_event(v_tx.id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.send_post_gift(p_post_id uuid, p_gift_id text, p_quantity integer DEFAULT 1, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_post public.feed_posts;
  v_gift public.gift_catalog;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_existing public.gift_transactions;
  v_tx public.gift_transactions;
  v_qty integer := coalesce(p_quantity, 1);
  v_key text;
  v_owner uuid;
  v_total bigint;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_sequence bigint;
  v_preview text;
  v_media_kind text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_post_id is null then
    raise exception 'invalid_post';
  end if;
  if v_qty < 1 or v_qty > 10 then
    raise exception 'invalid_quantity';
  end if;
  if p_gift_id is null or btrim(p_gift_id) = '' then
    raise exception 'invalid_gift';
  end if;

  v_key := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );

  -- Gönderi satırı kilidi: aynı gönderide eşzamanlı sıra üretimi ve
  -- idempotent yeniden denemeler tek sıraya girer.
  select * into v_post from public.feed_posts where id = p_post_id for update;
  if not found or v_post.status <> 'visible' or v_post.removed_at is not null then
    raise exception 'invalid_post';
  end if;

  v_owner := v_post.user_id;
  if v_uid = v_owner then
    raise exception 'forbidden';
  end if;
  if public.feed_blocked(v_owner, v_uid) then
    raise exception 'forbidden';
  end if;

  -- Yeniden deneme: aynı anahtar aynı gönderimi döndürür.
  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid or v_existing.post_id <> p_post_id then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_post_gift_receipt(v_existing.id);
  end if;

  select * into v_gift
  from public.gift_catalog
  where id = p_gift_id and active;

  if not found then
    raise exception 'invalid_gift';
  end if;

  v_total := v_gift.coin_price::bigint * v_qty;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_uid
  for update;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < v_total then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_total), 0);
    v_purchased_used := v_total - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_total), 0);
    v_bonus_used := v_total - v_purchased_used;
  end if;

  select coalesce(max(server_sequence), 0) + 1 into v_sequence
  from public.gift_transactions
  where post_id = p_post_id;

  begin
    insert into public.gift_transactions (
      call_id, post_id, sender_id, recipient_id, gift_id, quantity, unit_price,
      total_coins, bonus_coins_spent, purchased_coins_spent, rarity,
      duration_ms, animation_asset_key, server_sequence, idempotency_key
    )
    values (
      null, p_post_id, v_uid, v_owner, v_gift.id, v_qty, v_gift.coin_price,
      v_total::integer, v_bonus_used::integer, v_purchased_used::integer,
      v_gift.rarity, v_gift.duration_ms, v_gift.asset_key, v_sequence, v_key
    )
    returning * into v_tx;
  exception when unique_violation then
    select * into v_existing
    from public.gift_transactions
    where idempotency_key = v_key;

    if found and v_existing.sender_id = v_uid and v_existing.post_id = p_post_id then
      return public.build_post_gift_receipt(v_existing.id);
    end if;
    raise;
  end;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, gift_transaction_id, idempotency_key
    )
    values (
      v_uid, 'gift_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_tx.id, 'gift:' || v_tx.id::text || ':bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, gift_transaction_id, idempotency_key
    )
    values (
      v_uid, 'gift_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_tx.id, 'gift:' || v_tx.id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins - v_purchased_used,
    bonus_coins = bonus_coins - v_bonus_used,
    spent_coins = spent_coins + v_total,
    updated_at = now()
  where user_id = v_uid;

  -- Alıcıya uygulama içi bildirim (itme kanalı bu türü şimdilik atlar).
  if public.notifications_enabled(v_owner, 'gift') then
    select coalesce(m.thumb_url, m.url), m.kind::text
      into v_preview, v_media_kind
    from public.feed_media m
    where m.post_id = p_post_id
    order by m.position
    limit 1;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    values (
      v_owner, 'gift', v_uid, 'post', p_post_id,
      'gift:' || v_tx.id::text, v_preview,
      jsonb_build_object(
        'post_id', p_post_id,
        'transaction_id', v_tx.id,
        'gift_id', v_gift.id,
        'gift_name_tr', v_gift.name_tr,
        'gift_name_en', v_gift.name_en,
        'quantity', v_qty,
        'total_coins', v_total::integer,
        'media_kind', v_media_kind
      )
    );
  end if;

  -- Hediye kazancı: gönderi sahibine hediyenin %40'ı anında tahakkuk eder.
  perform public.accrue_gift_earning(v_tx.id, v_owner, v_total);

  return public.build_post_gift_receipt(v_tx.id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.send_profile_gift(p_recipient_id uuid, p_gift_id text, p_quantity integer DEFAULT 1, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_gift public.gift_catalog;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_existing public.gift_transactions;
  v_tx public.gift_transactions;
  v_qty integer := coalesce(p_quantity, 1);
  v_key text;
  v_total bigint;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_sequence bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_recipient_id is null then
    raise exception 'invalid_recipient';
  end if;
  if v_qty < 1 or v_qty > 10 then
    raise exception 'invalid_quantity';
  end if;
  if p_gift_id is null or btrim(p_gift_id) = '' then
    raise exception 'invalid_gift';
  end if;
  if v_uid = p_recipient_id then
    raise exception 'forbidden';
  end if;

  v_key := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );

  -- Yeniden deneme: aynı anahtar aynı profil hediyesini döndürür.
  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid
       or v_existing.recipient_id <> p_recipient_id
       or v_existing.call_id is not null
       or v_existing.post_id is not null then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_profile_gift_receipt(v_existing.id);
  end if;

  -- Alıcı bazlı sıra üretimi ve eşzamanlı istekler tek sıraya girer.
  perform pg_advisory_xact_lock(hashtextextended('profile_gift:' || p_recipient_id::text, 0));

  -- Kilit beklenirken aynı anahtarlı başka istek tamamlanmış olabilir.
  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid
       or v_existing.recipient_id <> p_recipient_id
       or v_existing.call_id is not null
       or v_existing.post_id is not null then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_profile_gift_receipt(v_existing.id);
  end if;

  if not exists (select 1 from public.profiles where id = p_recipient_id)
     or public.account_is_hidden(p_recipient_id) then
    raise exception 'invalid_recipient';
  end if;
  if public.feed_blocked(v_uid, p_recipient_id) then
    raise exception 'forbidden';
  end if;

  select * into v_gift
  from public.gift_catalog
  where id = p_gift_id and active;

  if not found then
    raise exception 'invalid_gift';
  end if;

  v_total := v_gift.coin_price::bigint * v_qty;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_uid
  for update;

  if not found then
    raise exception 'insufficient_balance';
  end if;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < v_total then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_total), 0);
    v_purchased_used := v_total - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_total), 0);
    v_bonus_used := v_total - v_purchased_used;
  end if;

  select coalesce(max(server_sequence), 0) + 1 into v_sequence
  from public.gift_transactions
  where recipient_id = p_recipient_id
    and call_id is null
    and post_id is null;

  begin
    insert into public.gift_transactions (
      call_id, post_id, sender_id, recipient_id, gift_id, quantity, unit_price,
      total_coins, bonus_coins_spent, purchased_coins_spent, rarity,
      duration_ms, animation_asset_key, server_sequence, idempotency_key
    )
    values (
      null, null, v_uid, p_recipient_id, v_gift.id, v_qty, v_gift.coin_price,
      v_total::integer, v_bonus_used::integer, v_purchased_used::integer,
      v_gift.rarity, v_gift.duration_ms, v_gift.asset_key, v_sequence, v_key
    )
    returning * into v_tx;
  exception when unique_violation then
    select * into v_existing
    from public.gift_transactions
    where idempotency_key = v_key;

    if found
       and v_existing.sender_id = v_uid
       and v_existing.recipient_id = p_recipient_id
       and v_existing.call_id is null
       and v_existing.post_id is null then
      return public.build_profile_gift_receipt(v_existing.id);
    end if;
    raise;
  end;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, gift_transaction_id, idempotency_key
    )
    values (
      v_uid, 'gift_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_tx.id, 'gift:' || v_tx.id::text || ':bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, gift_transaction_id, idempotency_key
    )
    values (
      v_uid, 'gift_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_tx.id, 'gift:' || v_tx.id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins - v_purchased_used,
    bonus_coins = bonus_coins - v_bonus_used,
    spent_coins = spent_coins + v_total,
    updated_at = now()
  where user_id = v_uid;

  -- Alıcıya uygulama içi bildirim (hediye tercihi kapatılamaz; mevcut kural).
  if public.notifications_enabled(p_recipient_id, 'gift') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    values (
      p_recipient_id, 'gift', v_uid, 'profile', v_uid,
      'gift:' || v_tx.id::text, null,
      jsonb_build_object(
        'profile_gift', true,
        'recipient_id', p_recipient_id,
        'transaction_id', v_tx.id,
        'gift_id', v_gift.id,
        'gift_name_tr', v_gift.name_tr,
        'gift_name_en', v_gift.name_en,
        'quantity', v_qty,
        'total_coins', v_total::integer
      )
    );
  end if;

  -- Hediye kazancı: alıcıya hediyenin %40'ı anında tahakkuk eder (sohbet hediyesi de buradan geçer).
  perform public.accrue_gift_earning(v_tx.id, p_recipient_id, v_total);

  return public.build_profile_gift_receipt(v_tx.id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 1) Geçmiş hediyelerin toplu yansıtılması.
--    Yönetim (admin_members), black, qa_test alıcıları ve silinmiş hesaplar
--    hariç; defterinde karşılığı olmayan her hediye işlemi kendi tarihiyle
--    gift_earning satırı olur. Satır başına 'earning_created' bildirimi
--    oluşmaması için bildirim tetikleyicisi yalnızca bu blokta kapatılır.
-- ---------------------------------------------------------------------------
create temporary table _gift_backfill (
  user_id uuid not null,
  net_minor bigint not null
) on commit drop;

alter table public.earnings_ledger disable trigger earnings_ledger_notify;

with ins as (
  insert into public.earnings_ledger (
    user_id, live_gift_transaction_id, entry_type,
    gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor,
    currency, status, created_at
  )
  select
    g.recipient_id,
    g.id,
    'gift_earning',
    g.total_coins,
    (g.total_coins * 6000 + 5000) / 10000,
    g.total_coins - (g.total_coins * 6000 + 5000) / 10000,
    6000,
    fs.usd_per_coin_micros,
    (g.total_coins * fs.usd_per_coin_micros + 5000) / 10000,
    ((g.total_coins * fs.usd_per_coin_micros + 5000) / 10000 * 6000 + 5000) / 10000,
    (g.total_coins * fs.usd_per_coin_micros + 5000) / 10000
      - ((g.total_coins * fs.usd_per_coin_micros + 5000) / 10000 * 6000 + 5000) / 10000,
    'USD',
    'pending',
    g.created_at
  from public.gift_transactions g
  cross join public.finance_settings fs
  where fs.id = 1
    and g.status = 'sent'
    and not exists (
      select 1 from public.earnings_ledger l
      where l.live_gift_transaction_id = g.id
    )
    and g.recipient_id not in (
      select am.user_id from public.admin_members am
      union select pr.id from public.profiles pr where pr.username = 'black'
      union select pay.user_id from public.payments pay where pay.provider = 'qa_test'
    )
    and not exists (
      select 1 from public.profiles pd
      where pd.id = g.recipient_id and pd.username like 'deleted_%'
    )
  on conflict (live_gift_transaction_id, user_id) do nothing
  returning user_id, net_minor
)
insert into _gift_backfill (user_id, net_minor)
select user_id, net_minor from ins;

alter table public.earnings_ledger enable trigger earnings_ledger_notify;

do $backfill_wallets$
declare
  v_user uuid;
begin
  for v_user in select distinct user_id from _gift_backfill loop
    perform public.ensure_finance_accounts(v_user);
  end loop;
end;
$backfill_wallets$;

update public.earnings_wallets w
   set pending_minor = w.pending_minor + b.amount_minor,
       updated_at = now()
  from (
    select user_id, sum(net_minor)::bigint as amount_minor
    from _gift_backfill
    group by user_id
  ) b
 where w.user_id = b.user_id;

-- ---------------------------------------------------------------------------
-- 2) Alıcılara tek bilgilendirme bildirimi (uygulama içi) + push kaydı.
--    kind 'system' + data.title/body eski sürümlerde de doğrudan gösterilir;
--    metin kullanıcı diline göre TR/EN seçilir.
-- ---------------------------------------------------------------------------
insert into public.notifications (user_id, kind, entity_type, data)
select
  b.user_id,
  'system',
  'gift_earnings',
  jsonb_build_object(
    'source', 'gift_earnings',
    'event', 'gift_earnings_reflected',
    'title', case
      when left(coalesce(pp.language, ''), 2) = 'tr'
        then 'Hediye kazancın cüzdanına yansıdı'
        else 'Your gift earnings are in your wallet'
    end,
    'body', case
      when left(coalesce(pp.language, ''), 2) = 'tr'
        then 'Hediyelerden kazandığın $' || to_char(b.amount_minor / 100.0, 'FM999999990.00')
          || ' cüzdanına yansıdı. Bundan sonra ek güvenlik kaldırıldı; aldığın hediyelerin kazancı anlık olarak cüzdanında görünecek.'
        else 'Your $' || to_char(b.amount_minor / 100.0, 'FM999999990.00')
          || ' gift earnings are now in your wallet. The extra security hold has been removed; earnings from gifts you receive will appear in your wallet instantly.'
    end,
    'amount_minor', b.amount_minor,
    'deep_link', '/wallet',
    'dedupe_key', 'gift_earnings_reflected:' || b.user_id::text
  )
from (
  select user_id, sum(net_minor)::bigint as amount_minor
  from _gift_backfill
  group by user_id
) b
left join public.profiles_private pp on pp.user_id = b.user_id;

insert into public.push_queue (user_id, kind, dedupe_key, payload)
select
  n.user_id,
  'system',
  'gift_earnings_reflected:' || n.user_id::text,
  jsonb_build_object(
    'title', n.data ->> 'title',
    'body', n.data ->> 'body',
    'data', jsonb_build_object(
      'deep_link', '/wallet',
      'type', 'system',
      'source', 'gift_earnings',
      'amount_minor', n.data -> 'amount_minor'
    )
  )
from public.notifications n
where n.entity_type = 'gift_earnings'
  and n.kind = 'system'
  and n.data ->> 'dedupe_key' like 'gift_earnings_reflected:%'
  and public.notifications_enabled(n.user_id, 'system')
  and exists (
    select 1 from public.push_devices d
    where d.user_id = n.user_id and not d.disabled
  )
on conflict (dedupe_key) do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270318000000', 'gift_earnings_wallet_accrual')
on conflict (version) do nothing;

commit;
