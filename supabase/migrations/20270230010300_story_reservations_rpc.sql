-- Hikâye rezervasyonu — yazar ayarı, seçim paneli, rezerve etme, iptal ve
-- escrow hareketleri.
--
-- Para akışının üç hali vardır ve hepsi `coin_ledger`'a yalnızca YENİ satır
-- yazar (mevcut iade sözleşmesi: ters telafi hareketi, silme yok):
--   reserve -> reservation_spend (rezerve eden, -)
--   görüşme oldu -> reservation_earning (yazar, +bonus)
--   görüşme olmadı -> reservation_refund (rezerve eden, +; yatırıldığı cüzdan
--   kırılımıyla, yani bonus bonusa, satın alınan satın alınana döner)

begin;

-- ---------------------------------------------------------------------------
-- 1) Ortak çıktı
-- ---------------------------------------------------------------------------

create or replace function public.story_reservation_receipt(
  p_reservation public.story_reservations,
  p_viewer uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_clock jsonb;
begin
  if p_reservation.id is null then
    return null;
  end if;
  v_clock := public.story_reservation_clock(p_reservation.starts_at, p_reservation.author_tz);
  return jsonb_build_object(
    'id', p_reservation.id,
    'story_id', p_reservation.story_id,
    'author_id', p_reservation.author_id,
    'reserver_id', p_reservation.reserver_id,
    'starts_at', p_reservation.starts_at,
    'status', p_reservation.status,
    'price_coins', p_reservation.price_coins,
    'call_price_per_minute', p_reservation.call_price_per_minute,
    'prepaid_minutes', p_reservation.prepaid_minutes,
    'author_tz', p_reservation.author_tz,
    'author_clock', v_clock,
    'call_id', p_reservation.call_id,
    'outcome', p_reservation.outcome,
    'cancel_reason', p_reservation.cancel_reason,
    'created_at', p_reservation.created_at,
    'is_author', p_reservation.author_id = p_viewer,
    'is_reserver', p_reservation.reserver_id = p_viewer
  );
end;
$$;

revoke all on function public.story_reservation_receipt(public.story_reservations, uuid) from public, anon;
grant execute on function public.story_reservation_receipt(public.story_reservations, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 2) Yazar: hikâyeye seans bedeli koy / kaldır
-- ---------------------------------------------------------------------------

create or replace function public.story_set_reservation(
  p_story_id uuid,
  p_price_coins integer default null,
  p_tz text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_story public.stories;
  v_settings public.story_settings;
  v_price integer;
  v_tz text := public.story_timezone_name(p_tz);
  v_call_price smallint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if public.feed_is_restricted(v_uid) then
    raise exception 'forbidden';
  end if;
  if p_story_id is null then
    raise exception 'story_not_found';
  end if;

  select * into v_story from public.stories where id = p_story_id and user_id = v_uid for update;
  if not found then
    raise exception 'story_not_found';
  end if;

  select * into v_settings from public.story_settings where id = 1;
  select p.price_per_minute into v_call_price from public.profiles p where p.id = v_uid;

  v_price := p_price_coins;

  -- Kaldırma: yalnızca henüz rezerve edilmemiş hikâyeler için serbest.
  if v_price is null then
    if exists (
      select 1 from public.story_reservations r
      where r.story_id = p_story_id and r.status in ('scheduled', 'dialing', 'connected')
    ) then
      raise exception 'reservation_in_use';
    end if;
    update public.stories
    set reservation_price_coins = null,
        reservation_tz = coalesce(v_tz, reservation_tz)
    where id = p_story_id;
    return jsonb_build_object(
      'reservation_price_coins', null,
      'author_tz', coalesce(v_tz, v_story.reservation_tz)
    );
  end if;

  if not coalesce(v_settings.reservation_allowed, true) then
    raise exception 'reservations_disabled';
  end if;
  if v_story.status <> 'visible' then
    raise exception 'story_not_available';
  end if;
  if v_story.expires_at <= now() then
    raise exception 'story_expired';
  end if;
  if v_price < v_settings.reservation_min_coins::integer
     or v_price > v_settings.reservation_max_coins::integer then
    raise exception 'invalid_price';
  end if;
  -- Dakika başına görüşme ücreti yoksa "ilk dakikalara sayılır" kurulamaz.
  if v_call_price is null then
    raise exception 'call_price_missing';
  end if;

  update public.stories
  set reservation_price_coins = v_price::smallint,
      reservation_tz = coalesce(v_tz, reservation_tz)
  where id = p_story_id;

  return jsonb_build_object(
    'reservation_price_coins', v_price,
    'call_price_per_minute', v_call_price::integer,
    'prepaid_minutes', least(30, floor(v_price / v_call_price)::smallint)::integer,
    'author_tz', coalesce(v_tz, v_story.reservation_tz),
    'author_clock', public.story_reservation_clock(now(), coalesce(v_tz, v_story.reservation_tz))
  );
end;
$$;

revoke all on function public.story_set_reservation(uuid, integer, text) from public, anon;
grant execute on function public.story_set_reservation(uuid, integer, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) İzleyici: seçim paneli
-- ---------------------------------------------------------------------------

create or replace function public.story_reservation_panel(p_story_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_story public.stories;
  v_settings public.story_settings;
  v_profile public.profiles;
  v_private_ok boolean;
  v_open public.story_reservations;
  v_balance bigint := 0;
  v_reason text := 'ok';
  v_opts jsonb;
  v_needed integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_story_id is null then
    raise exception 'story_not_found';
  end if;

  select * into v_story from public.stories where id = p_story_id and status <> 'deleted';
  if not found then
    raise exception 'story_not_found';
  end if;

  select * into v_settings from public.story_settings where id = 1;
  select p.* into v_profile from public.profiles p where p.id = v_story.user_id;

  -- Yazarın aranabilir olması gerekir: aksi halde ayırtılan saatte çalınacak
  -- bir kapı yoktur (create_call'ın muhatap kontrolüyle aynı).
  select exists (
    select 1
    from public.profiles pp
    join public.profiles_private pv on pv.user_id = pp.id
    left join public.age_verifications av on av.user_id = pp.id
    where pp.id = v_story.user_id
      and pv.status = 'active'
      and pv.birth_date <= (current_date - interval '18 years')::date
      and pp.discoverable
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) into v_private_ok;

  select * into v_open
  from public.story_reservations r
  where r.author_id = v_story.user_id
    and r.reserver_id = v_uid
    and r.status in ('scheduled', 'dialing', 'connected')
  order by r.starts_at
  limit 1;

  select coalesce(w.purchased_coins, 0) + coalesce(w.bonus_coins, 0) into v_balance
  from public.coin_wallets w where w.user_id = v_uid;

  if not coalesce(v_settings.enabled, true)
     or not coalesce(v_settings.reservation_allowed, true) then
    v_reason := 'disabled';
  elsif v_story.user_id = v_uid then
    v_reason := 'self';
  elsif v_story.reservation_price_coins is null then
    v_reason := 'no_price';
  elsif v_story.status <> 'visible' or v_story.expires_at <= now() then
    v_reason := 'expired';
  elsif not public.story_visible_to(v_story.user_id, v_uid) then
    v_reason := 'blocked';
  elsif not v_private_ok then
    v_reason := 'author_unavailable';
  elsif v_open.id is not null then
    v_reason := 'open_exists';
  end if;

  v_needed := coalesce(v_story.reservation_price_coins::integer, 0)
    + coalesce(v_profile.price_per_minute::integer, 0);

  -- Göreli seçenekler sunucuda üretilir: iki tarafın "şimdi"si aynı andan
  -- ölçülmüş olur. Kesin saat, rezerve etmede yeniden hesaplanır.
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'minutes', o.mins,
             'starts_at', x.ts,
             'author_clock', public.story_reservation_clock(x.ts, v_story.reservation_tz)
           )
           order by o.mins
         ), '[]'::jsonb)
  into v_opts
  from (
    select (e.value)::integer as mins
    from jsonb_array_elements(v_settings.reservation_offsets) e
    where jsonb_typeof(e.value) = 'number'
  ) o
  cross join lateral (
    select date_trunc('minute', now() + make_interval(mins => o.mins)) as ts
  ) x
  where o.mins between 1 and v_settings.reservation_max_hours * 60;

  return jsonb_build_object(
    'story_id', v_story.id,
    'author_id', v_story.user_id,
    'username', v_profile.username,
    'avatar_url', v_profile.avatar_url,
    'price_coins', v_story.reservation_price_coins,
    'call_price_per_minute', v_profile.price_per_minute,
    'prepaid_minutes', case
      when v_profile.price_per_minute is not null and v_story.reservation_price_coins is not null
      then least(30, floor(v_story.reservation_price_coins / v_profile.price_per_minute)::smallint)::integer
      else 0
    end,
    'author_tz', v_story.reservation_tz,
    'author_now', public.story_reservation_clock(now(), v_story.reservation_tz),
    'min_offset_minutes', 5,
    'max_hours', v_settings.reservation_max_hours,
    'reminder_minutes', v_settings.reservation_reminder_minutes,
    'offsets', v_opts,
    'reason', v_reason,
    'can_reserve', v_reason = 'ok',
    'balance', v_balance,
    'balance_needed', v_needed,
    'balance_ok', v_balance >= v_needed,
    'my_reservation', public.story_reservation_receipt(v_open, v_uid),
    'server_time', now()
  );
end;
$$;

revoke all on function public.story_reservation_panel(uuid) from public, anon;
grant execute on function public.story_reservation_panel(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) Rezerve et (kapora escrow'a alınır)
-- ---------------------------------------------------------------------------

create or replace function public.story_reserve(
  p_story_id uuid,
  p_offset_minutes integer default null,
  p_starts_at timestamptz default null,
  p_author_tz text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_story public.stories;
  v_settings public.story_settings;
  v_author public.profiles;
  v_existing public.story_reservations;
  v_key text := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );
  v_author_id uuid;
  v_start timestamptz;
  v_tz text := public.story_timezone_name(coalesce(nullif(btrim(p_author_tz), ''), ''));
  v_price integer;
  v_call_price smallint;
  v_prepaid smallint;
  v_wallet public.coin_wallets;
  v_finance public.finance_settings;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_open integer := 0;
  v_res public.story_reservations;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if public.feed_is_restricted(v_uid) then
    raise exception 'forbidden';
  end if;
  if p_story_id is null then
    raise exception 'story_not_found';
  end if;

  -- Aynı istemci anahtarı: ikinci deneme para harcamaz, makbuzu döner.
  select * into v_existing from public.story_reservations where idempotency_key = v_key;
  if found then
    if v_existing.reserver_id = v_uid and v_existing.story_id = p_story_id then
      return public.story_reservation_receipt(v_existing, v_uid);
    end if;
    raise exception 'idempotency_conflict';
  end if;

  select * into v_story from public.stories where id = p_story_id and status <> 'deleted';
  if not found then
    raise exception 'story_not_found';
  end if;
  v_author_id := v_story.user_id;

  select * into v_settings from public.story_settings where id = 1;
  if not coalesce(v_settings.enabled, true) or not coalesce(v_settings.reservation_allowed, true) then
    raise exception 'reservations_disabled';
  end if;
  if v_story.reservation_price_coins is null then
    raise exception 'reservation_disabled';
  end if;
  if v_story.user_id = v_uid then
    raise exception 'self_reservation';
  end if;
  if v_story.status <> 'visible' or v_story.expires_at <= now() then
    raise exception 'story_expired';
  end if;
  if not public.story_visible_to(v_author_id, v_uid) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select p.* into v_author from public.profiles p where p.id = v_author_id;
  if not exists (
    select 1
    from public.profiles pp
    join public.profiles_private pv on pv.user_id = pp.id
    left join public.age_verifications av on av.user_id = pp.id
    where pp.id = v_author_id
      and pv.status = 'active'
      and pv.birth_date <= (current_date - interval '18 years')::date
      and pp.discoverable
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) then
    raise exception 'author_unavailable';
  end if;
  if v_author.price_per_minute is null then
    raise exception 'author_unavailable';
  end if;

  v_price := v_story.reservation_price_coins::integer;
  v_call_price := v_author.price_per_minute;
  if v_price < v_settings.reservation_min_coins::integer
     or v_price > v_settings.reservation_max_coins::integer then
    raise exception 'invalid_price';
  end if;

  -- An: göreli seçim sunucuda hesaplanır, takvim seçimi dakikaya yuvarlanır.
  if p_offset_minutes is not null and p_starts_at is not null then
    raise exception 'ambiguous_time';
  end if;
  if p_offset_minutes is not null then
    if p_offset_minutes < 1 or p_offset_minutes > v_settings.reservation_max_hours * 60 then
      raise exception 'invalid_time';
    end if;
    v_start := date_trunc('minute', now() + make_interval(mins => p_offset_minutes));
  elsif p_starts_at is not null then
    v_start := date_trunc('minute', p_starts_at);
    if v_start < now() + interval '5 minutes'
       or v_start > now() + make_interval(hours => v_settings.reservation_max_hours) then
      raise exception 'invalid_time';
    end if;
  else
    raise exception 'invalid_time';
  end if;

  -- Yazar yazarına kilit: aynı anda iki kişi aynı pencereyi ayırtamasın.
  perform pg_advisory_xact_lock(hashtextextended(v_author_id::text, 11));

  if v_tz is null then
    v_tz := v_story.reservation_tz;
  end if;

  -- Bu izleyicide bu yazara ait açık bir seans varsa: aynı dakikaya dönük
  -- tekrar deneme makbuzu geri döner (çift dokunma sigortası, para düşmez),
  -- farklı bir saat isteği ise 'reservation_open' ile durur — istemci zaten
  -- ayırtılmış seansı gösterir, ikinci kapora asla kesilmez.
  select * into v_existing
  from public.story_reservations r
  where r.author_id = v_author_id and r.reserver_id = v_uid
    and r.status in ('scheduled', 'dialing', 'connected')
  order by r.starts_at
  limit 1;
  if found then
    if abs(extract(epoch from (v_existing.starts_at - v_start))) < 600 then
      return public.story_reservation_receipt(v_existing, v_uid);
    end if;
    raise exception 'reservation_open';
  end if;

  -- Pencere çakışması: yazar aynı saatte iki kişiyle görüşemez.
  if exists (
    select 1 from public.story_reservations r
    where r.author_id = v_author_id
      and r.status in ('scheduled', 'dialing')
      and abs(extract(epoch from (r.starts_at - v_start))) < 600
  ) then
    raise exception 'slot_taken';
  end if;

  select count(*) into v_open
  from public.story_reservations r
  where r.reserver_id = v_uid and r.status in ('scheduled', 'dialing');
  if v_open >= 5 then
    raise exception 'too_many_open';
  end if;

  v_prepaid := least(30, floor(v_price / v_call_price)::smallint);

  perform public.ensure_finance_accounts(v_uid);
  perform public.ensure_finance_accounts(v_author_id);

  -- Cüzdanlar rezervasyon satırından önce kilitlenir: kırılım, satır yazılırken
  -- bilinmek zorundadır (deposit_bonus + deposit_purchased = price_coins
  -- kısıtı bozulmasın) ve alt transaction geri alınınca kilitler kaybolmaz.
  perform 1
  from public.coin_wallets
  where user_id in (v_uid, v_author_id)
  order by user_id
  for update;

  select * into v_wallet from public.coin_wallets where user_id = v_uid;
  if coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0) < v_price then
    raise exception 'insufficient_balance';
  end if;

  -- Harcama önceliği tek merkezden: platform finans ayarı neyse kapora da
  -- aynı sırayla düşer (bonus önce), böylece iade aynı kırılımla döner.
  select * into v_finance from public.finance_settings where id = 1;

  if coalesce(v_finance.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(coalesce(v_wallet.bonus_coins, 0), 0), v_price), 0);
    v_purchased_used := v_price - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(coalesce(v_wallet.purchased_coins, 0), 0), v_price), 0);
    v_bonus_used := v_price - v_purchased_used;
  end if;

  begin
    insert into public.story_reservations (
      story_id, author_id, reserver_id, starts_at, author_tz,
      price_coins, call_price_per_minute, prepaid_minutes,
      deposit_bonus, deposit_purchased, idempotency_key
    )
    values (
      p_story_id, v_author_id, v_uid, v_start, v_tz,
      v_price, v_call_price, v_prepaid,
      v_bonus_used::integer, v_purchased_used::integer, v_key
    )
    returning * into v_res;
  exception when unique_violation then
    select * into v_existing
    from public.story_reservations
    where idempotency_key = v_key;
    if found and v_existing.reserver_id = v_uid then
      return public.story_reservation_receipt(v_existing, v_uid);
    end if;
    raise exception 'slot_taken';
  end;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, reservation_id, idempotency_key
    )
    values (
      v_uid, 'reservation_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_res.id, 'reservation:' || v_res.id::text || ':bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, reservation_id, idempotency_key
    )
    values (
      v_uid, 'reservation_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_res.id, 'reservation:' || v_res.id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
     set purchased_coins = purchased_coins - v_purchased_used,
         bonus_coins = bonus_coins - v_bonus_used,
         spent_coins = spent_coins + v_price,
         updated_at = now()
   where user_id = v_uid;

  perform public.story_reservation_notify(
    v_author_id, v_res, v_uid, 'confirmed_author',
    jsonb_build_object('author_side', true),
    '/sessions?tab=incoming',
    v_settings.reservation_reminder_minutes::integer
  );
  perform public.story_reservation_notify(
    v_uid, v_res, v_author_id, 'confirmed_reserver',
    jsonb_build_object('author_side', false),
    '/sessions?tab=mine',
    v_settings.reservation_reminder_minutes::integer
  );

  return public.story_reservation_receipt(v_res, v_uid);
end;
$$;

revoke all on function public.story_reserve(uuid, integer, timestamptz, text, text) from public, anon;
grant execute on function public.story_reserve(uuid, integer, timestamptz, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Escrow boşaltma: yazara kazanç ya da rezerve edene iade
-- ---------------------------------------------------------------------------

create or replace function public.story_reservation_payout(
  p_reservation_id uuid,
  p_mode text,
  p_outcome text default null,
  p_reserver_stage text default null,
  p_author_stage text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_res public.story_reservations;
  v_wallet public.coin_wallets;
begin
  if p_reservation_id is null or p_mode not in ('earn', 'refund') then
    raise exception 'invalid_mode';
  end if;

  select * into v_res from public.story_reservations where id = p_reservation_id for update;
  if not found then
    raise exception 'reservation_not_found';
  end if;

  -- Idempotent: zaten boşaltılmışsa ikinci çağrı para üretmez.
  if v_res.status not in ('scheduled', 'dialing', 'connected') then
    return public.story_reservation_receipt(v_res, null);
  end if;

  perform public.ensure_finance_accounts(v_res.author_id);
  perform public.ensure_finance_accounts(v_res.reserver_id);

  perform 1
  from public.coin_wallets
  where user_id in (v_res.author_id, v_res.reserver_id)
  order by user_id
  for update;

  if p_mode = 'earn' then
    -- Kaporanın sahibi yazara geçer; USD kazanç hattına girmez (özel fotoğraf
    -- satışıyla aynı desen: coin, bonus cüzdanı).
    select * into v_wallet from public.coin_wallets where user_id = v_res.author_id;
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, reservation_id, idempotency_key
    )
    values (
      v_res.author_id, 'reservation_earning', 'bonus', v_res.price_coins,
      v_wallet.bonus_coins, v_wallet.bonus_coins + v_res.price_coins,
      'completed', v_res.id, 'reservation:' || v_res.id::text || ':earn'
    );
    update public.coin_wallets
       set bonus_coins = bonus_coins + v_res.price_coins,
           updated_at = now()
     where user_id = v_res.author_id;

    update public.story_reservations
    set status = 'earned', settled_at = now(), outcome = coalesce(p_outcome, 'completed')
    where id = v_res.id
    returning * into v_res;
  else
    select * into v_wallet from public.coin_wallets where user_id = v_res.reserver_id;
    if v_res.deposit_bonus > 0 then
      insert into public.coin_ledger (
        user_id, entry_type, coin_kind, delta, balance_before, balance_after,
        status, reservation_id, idempotency_key
      )
      values (
        v_res.reserver_id, 'reservation_refund', 'bonus', v_res.deposit_bonus,
        v_wallet.bonus_coins, v_wallet.bonus_coins + v_res.deposit_bonus,
        'completed', v_res.id, 'reservation:' || v_res.id::text || ':refund:bonus'
      );
    end if;
    if v_res.deposit_purchased > 0 then
      insert into public.coin_ledger (
        user_id, entry_type, coin_kind, delta, balance_before, balance_after,
        status, reservation_id, idempotency_key
      )
      values (
        v_res.reserver_id, 'reservation_refund', 'purchased', v_res.deposit_purchased,
        v_wallet.purchased_coins,
        v_wallet.purchased_coins + v_res.deposit_purchased,
        'completed', v_res.id, 'reservation:' || v_res.id::text || ':refund:purchased'
      );
    end if;
    update public.coin_wallets
       set bonus_coins = bonus_coins + v_res.deposit_bonus,
           purchased_coins = purchased_coins + v_res.deposit_purchased,
           updated_at = now()
     where user_id = v_res.reserver_id;

    update public.story_reservations
    set status = 'refunded', settled_at = now(), outcome = coalesce(p_outcome, 'refunded')
    where id = v_res.id
    returning * into v_res;
  end if;

  if p_reserver_stage is not null then
    perform public.story_reservation_notify(
      v_res.reserver_id, v_res, v_res.author_id, p_reserver_stage,
      jsonb_build_object('author_side', false), '/sessions?tab=mine', 5
    );
  end if;
  if p_author_stage is not null then
    perform public.story_reservation_notify(
      v_res.author_id, v_res, v_res.reserver_id, p_author_stage,
      jsonb_build_object('author_side', true), '/sessions?tab=incoming', 5
    );
  end if;

  return public.story_reservation_receipt(v_res, null);
end;
$$;

revoke all on function public.story_reservation_payout(uuid, text, text, text, text)
  from public, anon;
grant execute on function public.story_reservation_payout(uuid, text, text, text, text)
  to service_role;

-- ---------------------------------------------------------------------------
-- 6) İptal
-- ---------------------------------------------------------------------------
-- Kural: çalmadan önce iptal kimden gelirse gelsin tam iade. Sistem yazarı
-- çaldırdıktan ya da yazar yanıtladıktan sonra rezerve eden vazgeçerse kapora
-- yazara kalır (kapora işte budur); yazar vazgeçerse iade edilir.

create or replace function public.story_cancel_reservation(
  p_reservation_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_res public.story_reservations;
  v_mine boolean;
  v_by_author boolean;
  v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 60);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_reservation_id is null then
    raise exception 'reservation_not_found';
  end if;

  select * into v_res from public.story_reservations where id = p_reservation_id for update;
  if not found then
    raise exception 'reservation_not_found';
  end if;
  if v_res.status not in ('scheduled', 'dialing', 'connected') then
    return public.story_reservation_receipt(v_res, v_uid);
  end if;

  v_by_author := v_res.author_id = v_uid;
  v_mine := v_by_author or v_res.reserver_id = v_uid;
  if not v_mine then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.story_reservations
  set cancel_reason = coalesce(v_reason, case when v_by_author then 'author_cancelled' else 'reserver_cancelled' end)
  where id = v_res.id;

  if v_by_author then
    return public.story_reservation_payout(
      v_res.id, 'refund', 'author_cancelled', 'cancelled_by_author', null
    );
  end if;

  if v_res.status = 'scheduled' then
    return public.story_reservation_payout(
      v_res.id, 'refund', 'reserver_cancelled', 'refunded', 'cancelled_by_reserver'
    );
  end if;

  return public.story_reservation_payout(
    v_res.id, 'earn', 'reserver_no_show', null, 'earned'
  );
end;
$$;

revoke all on function public.story_cancel_reservation(uuid, text) from public, anon;
grant execute on function public.story_cancel_reservation(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7) Benim seanslarım
-- ---------------------------------------------------------------------------

create or replace function public.story_reservations_mine(
  p_scope text default 'all',
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_rows jsonb;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(s.item), '[]'::jsonb)
  into v_rows
  from (
    select jsonb_build_object(
             'reservation', public.story_reservation_receipt(r, v_uid),
             'author_username', ap.username,
             'author_avatar_url', ap.avatar_url,
             'reserver_username', rp.username,
             'reserver_avatar_url', rp.avatar_url,
             'viewer_clock', public.story_reservation_clock(r.starts_at, r.author_tz)
           ) as item
    from public.story_reservations r
    join public.profiles ap on ap.id = r.author_id
    join public.profiles rp on rp.id = r.reserver_id
    where (
      (p_scope = 'all' and (r.author_id = v_uid or r.reserver_id = v_uid))
      or (p_scope = 'incoming' and r.author_id = v_uid)
      or (p_scope = 'mine' and r.reserver_id = v_uid)
      or (p_scope = 'open' and (r.author_id = v_uid or r.reserver_id = v_uid)
          and r.status in ('scheduled', 'dialing', 'connected'))
    )
    order by r.starts_at desc
    limit v_limit
  ) s;

  return jsonb_build_object('items', coalesce(v_rows, '[]'::jsonb), 'server_time', now());
end;
$$;

revoke all on function public.story_reservations_mine(text, integer) from public, anon;
grant execute on function public.story_reservations_mine(text, integer) to authenticated, service_role;

commit;
