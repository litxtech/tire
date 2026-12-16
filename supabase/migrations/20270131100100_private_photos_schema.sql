-- SIGO Özel Koleksiyon: tek kişiye özel fotoğraf ilanı, satın alma ve koleksiyon.
--
-- Tasarım ilkeleri:
--   * Orijinal dosya `private/<uid>/` öneki altında R2'de tutulur; /media/...
--     herkese açık yolundan servis edilmez. Yalnızca yetkili kullanıcı için
--     Worker üzerinden `private_photo_access` RPC'si ile akıtılır.
--   * İstemciye yalnızca düşük çözünürlüklü, bulanıklaştırılmış önizleme
--     (avatars/<uid>/ altında) gösterilir.
--   * Her ilan en fazla bir kez satılır: `private_photo_purchases.photo_id`
--     UNIQUE + ilan satırı FOR UPDATE kilidi eşzamanlı yarışı tek sıraya alır.
--   * Komisyon yalnızca sunucuda hesaplanır: satıcı %60, Sigo %40. Aynı
--     cüzdan/defter altyapısı (coin_wallets, coin_ledger) kullanılır.
--   * Tüm tablolara doğrudan erişim kapalıdır; yalnızca security definer RPC.

begin;

-- ---------------------------------------------------------------------------
-- 1) Tablolar
-- ---------------------------------------------------------------------------

create table if not exists public.private_photos (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete restrict,
  buyer_id uuid references public.profiles (id) on delete restrict,
  caption text
    constraint private_photos_caption_len check (caption is null or char_length(caption) <= 500),
  price_coins integer not null
    constraint private_photos_price_check check (price_coins between 10 and 1000000),
  preview_url text not null default '',
  original_key text not null default '',
  original_content_type text not null default 'image/jpeg'
    constraint private_photos_content_type_check
    check (original_content_type in ('image/jpeg', 'image/png', 'image/webp')),
  status text not null default 'active'
    constraint private_photos_status_check
    check (status in ('active', 'sold', 'withdrawn', 'removed')),
  report_count integer not null default 0
    constraint private_photos_report_count_check check (report_count >= 0),
  sold_at timestamptz,
  removed_at timestamptz,
  removal_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint private_photos_state_check check (
    (status = 'sold' and buyer_id is not null and sold_at is not null)
    or (status in ('active', 'withdrawn') and buyer_id is null and sold_at is null)
    or (status = 'removed')
  )
);

create index if not exists private_photos_active_feed_idx
  on public.private_photos (created_at desc, id desc)
  where status = 'active';
create index if not exists private_photos_seller_created_idx
  on public.private_photos (seller_id, created_at desc);
create index if not exists private_photos_buyer_idx
  on public.private_photos (buyer_id)
  where buyer_id is not null;

alter table public.private_photos enable row level security;
revoke all on public.private_photos from public, anon, authenticated;

create table if not exists public.private_photo_purchases (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null unique references public.private_photos (id) on delete restrict,
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  seller_id uuid not null references public.profiles (id) on delete restrict,
  price_coins integer not null
    constraint private_photo_purchases_price_check check (price_coins >= 10),
  seller_coins integer not null
    constraint private_photo_purchases_seller_check check (seller_coins >= 0),
  commission_coins integer not null
    constraint private_photo_purchases_commission_check check (commission_coins >= 0),
  seller_share_bps integer not null default 6000
    constraint private_photo_purchases_share_check check (seller_share_bps = 6000),
  bonus_coins_spent integer not null default 0
    constraint private_photo_purchases_bonus_check check (bonus_coins_spent >= 0),
  purchased_coins_spent integer not null default 0
    constraint private_photo_purchases_purchased_check check (purchased_coins_spent >= 0),
  idempotency_key text not null unique
    constraint private_photo_purchases_idem_check check (char_length(idempotency_key) between 1 and 120),
  created_at timestamptz not null default now(),
  constraint private_photo_purchases_distinct_check check (buyer_id <> seller_id),
  constraint private_photo_purchases_split_math check (
    seller_coins + commission_coins = price_coins
    and seller_coins = (price_coins * 60) / 100
  ),
  constraint private_photo_purchases_spend_math check (
    bonus_coins_spent + purchased_coins_spent = price_coins
  )
);

create index if not exists private_photo_purchases_buyer_idx
  on public.private_photo_purchases (buyer_id, created_at desc);
create index if not exists private_photo_purchases_seller_idx
  on public.private_photo_purchases (seller_id, created_at desc);

alter table public.private_photo_purchases enable row level security;
revoke all on public.private_photo_purchases from public, anon, authenticated;

-- Satın alma kayıtları mali kayıttır: yalnızca erasure fazında silinebilir.
drop trigger if exists private_photo_purchases_immutable on public.private_photo_purchases;
create trigger private_photo_purchases_immutable
before update or delete on public.private_photo_purchases
for each row execute function public.prevent_financial_mutation();

drop trigger if exists private_photos_updated_at on public.private_photos;
create trigger private_photos_updated_at
before update on public.private_photos
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2) Defter bağı ve şikâyet türü
-- ---------------------------------------------------------------------------

alter table public.coin_ledger
  add column if not exists private_photo_id uuid references public.private_photos (id) on delete restrict;

create index if not exists coin_ledger_private_photo_idx
  on public.coin_ledger (private_photo_id)
  where private_photo_id is not null;

alter table public.coin_ledger drop constraint if exists coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or task_earn_reward_id is not null
  or frame_id is not null
  or gift_transaction_id is not null
  or referral_reward_id is not null
  or private_photo_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
  or entry_type = 'star_reward'
  or entry_type = 'identity_reward'
  or entry_type = 'welcome_bonus'
);

do $$
declare
  v_name text;
begin
  for v_name in
    select conname
    from pg_constraint
    where conrelid = 'public.reports'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%content_type%'
  loop
    execute format('alter table public.reports drop constraint %I', v_name);
  end loop;
end $$;

alter table public.reports add constraint reports_content_type_check
  check (content_type is null or content_type in ('feed_post', 'feed_comment', 'private_photo'));

-- ---------------------------------------------------------------------------
-- 3) İç yardımcılar (istemciye açılmaz)
-- ---------------------------------------------------------------------------

create or replace function public.private_photo_item_json(p_photo_id uuid, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', ph.id,
    'seller_id', ph.seller_id,
    'caption', ph.caption,
    'price_coins', ph.price_coins,
    'preview_url', nullif(ph.preview_url, ''),
    'status', ph.status,
    'sold_at', ph.sold_at,
    'created_at', ph.created_at,
    'is_owner', ph.seller_id = p_viewer,
    'purchased_by_me', ph.buyer_id = p_viewer,
    'price_paid', (
      select pu.price_coins from public.private_photo_purchases pu
      where pu.photo_id = ph.id and pu.buyer_id = p_viewer
    ),
    'purchased_at', (
      select pu.created_at from public.private_photo_purchases pu
      where pu.photo_id = ph.id and pu.buyer_id = p_viewer
    ),
    'my_report', (
      select jsonb_build_object(
        'status', r.status,
        'reason', r.reason,
        'created_at', r.created_at,
        'resolution', r.resolution,
        'resolved_at', r.resolved_at
      )
      from public.reports r
      where r.reporter_id = p_viewer
        and r.content_type = 'private_photo'
        and r.content_id = ph.id
      order by r.created_at desc
      limit 1
    ),
    'seller', jsonb_build_object(
      'id', pr.id,
      'username', pr.username,
      'avatar_url', pr.avatar_url,
      'verified', coalesce(pr.identity_verified, false),
      'gender', pr.gender::text,
      'identity_gender', pr.identity_gender::text,
      'country_code', pr.country_code,
      'price_per_minute', pr.price_per_minute
    )
  )
  from public.private_photos ph
  join public.profiles pr on pr.id = ph.seller_id
  where ph.id = p_photo_id;
$$;

revoke all on function public.private_photo_item_json(uuid, uuid) from public, anon, authenticated;
grant execute on function public.private_photo_item_json(uuid, uuid) to service_role;

create or replace function public.private_photo_receipt_json(p_purchase_id uuid, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'purchase_id', pu.id,
    'photo_id', pu.photo_id,
    'buyer_id', pu.buyer_id,
    'seller_id', pu.seller_id,
    'price_coins', pu.price_coins,
    'seller_coins', pu.seller_coins,
    'commission_coins', pu.commission_coins,
    'bonus_coins_spent', pu.bonus_coins_spent,
    'purchased_coins_spent', pu.purchased_coins_spent,
    'purchased_at', pu.created_at,
    'photo', public.private_photo_item_json(pu.photo_id, p_viewer)
  )
  from public.private_photo_purchases pu
  where pu.id = p_purchase_id;
$$;

revoke all on function public.private_photo_receipt_json(uuid, uuid) from public, anon, authenticated;
grant execute on function public.private_photo_receipt_json(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Satıcı: ilan açma ve kaldırma
-- ---------------------------------------------------------------------------

create or replace function public.private_photo_create(
  p_caption text,
  p_price_coins integer,
  p_preview_url text,
  p_original_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_preview text := btrim(coalesce(p_preview_url, ''));
  v_key text := btrim(coalesce(p_original_key, ''));
  v_active integer;
  v_id uuid;
  v_content_type text;
begin
  if p_price_coins is null or p_price_coins < 10 or p_price_coins > 1000000 then
    raise exception 'invalid_price';
  end if;
  if v_caption is not null and char_length(v_caption) > 500 then
    raise exception 'caption_too_long';
  end if;
  -- Önizleme yalnızca satıcının kendi herkese açık klasörüne yüklenmiş olabilir.
  if not public.feed_media_owned(v_preview, v_uid) then
    raise exception 'invalid_preview';
  end if;
  -- Orijinal yalnızca kendi özel klasörüne yüklenmiş olabilir.
  if v_key = ''
     or v_key like '%..%'
     or v_key !~ ('^private/' || v_uid::text || '/[A-Za-z0-9._%\-]+$') then
    raise exception 'invalid_media';
  end if;

  select count(*) into v_active
  from public.private_photos
  where seller_id = v_uid and status = 'active';
  if v_active >= 100 then
    raise exception 'too_many_listings';
  end if;

  v_content_type := case
    when v_key ~* '\.png$' then 'image/png'
    when v_key ~* '\.webp$' then 'image/webp'
    else 'image/jpeg'
  end;

  insert into public.private_photos (
    seller_id, caption, price_coins, preview_url, original_key, original_content_type
  )
  values (v_uid, v_caption, p_price_coins, v_preview, v_key, v_content_type)
  returning id into v_id;

  return public.private_photo_item_json(v_id, v_uid);
end;
$$;

revoke all on function public.private_photo_create(text, integer, text, text) from public, anon;
grant execute on function public.private_photo_create(text, integer, text, text) to authenticated, service_role;

create or replace function public.private_photo_withdraw(p_photo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_photo public.private_photos;
begin
  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;
  select * into v_photo from public.private_photos where id = p_photo_id for update;
  if not found or v_photo.seller_id <> v_uid then
    raise exception 'photo_not_found';
  end if;
  if v_photo.status = 'sold' then
    raise exception 'already_sold';
  end if;
  if v_photo.status = 'removed' then
    raise exception 'not_available';
  end if;
  if v_photo.status = 'active' then
    update public.private_photos
       set status = 'withdrawn', updated_at = now()
     where id = p_photo_id;
  end if;
  return jsonb_build_object('id', p_photo_id, 'status', 'withdrawn');
end;
$$;

revoke all on function public.private_photo_withdraw(uuid) from public, anon;
grant execute on function public.private_photo_withdraw(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Keşfet: aktif ilanlar (kilitli kartlar) ve ilan detayı
-- ---------------------------------------------------------------------------

create or replace function public.private_photo_list_active(
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 24
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select ph.id, ph.created_at
    from public.private_photos ph
    join public.profiles pr on pr.id = ph.seller_id
    join public.profiles_private pp
      on pp.user_id = ph.seller_id and pp.status = 'active'
    where ph.status = 'active'
      and (p_cursor is null or (ph.created_at, ph.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, ph.seller_id)
    order by ph.created_at desc, ph.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.private_photo_item_json(page.id, v_uid)
        order by page.created_at desc, page.id desc
      )
      from page
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$$;

revoke all on function public.private_photo_list_active(timestamptz, uuid, integer) from public, anon;
grant execute on function public.private_photo_list_active(timestamptz, uuid, integer) to authenticated, service_role;

create or replace function public.private_photo_get(p_photo_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_photo public.private_photos;
  v_seller_active boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;
  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found';
  end if;
  if v_photo.seller_id <> v_uid and v_photo.buyer_id is distinct from v_uid then
    if v_photo.status <> 'active' then
      raise exception 'photo_not_found';
    end if;
    select exists (
      select 1 from public.profiles_private pp
      where pp.user_id = v_photo.seller_id and pp.status = 'active'
    ) into v_seller_active;
    if not coalesce(v_seller_active, false) then
      raise exception 'photo_not_found';
    end if;
    if public.feed_blocked(v_uid, v_photo.seller_id) then
      raise exception 'photo_not_found';
    end if;
  end if;
  return public.private_photo_item_json(p_photo_id, v_uid);
end;
$$;

revoke all on function public.private_photo_get(uuid) from public, anon;
grant execute on function public.private_photo_get(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6) Satın alma: tek alıcı, tek çekim, %60/%40 sunucu tarafı komisyon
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

  return public.private_photo_receipt_json(v_purchase.id, v_uid);
end;
$$;

revoke all on function public.private_photo_purchase(uuid, text) from public, anon;
grant execute on function public.private_photo_purchase(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7) Koleksiyonlarım (alıcı) ve Satışlarım (satıcı)
-- ---------------------------------------------------------------------------

create or replace function public.private_photo_my_collection()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_items jsonb;
begin
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'photo_id', pu.photo_id,
      'caption', ph.caption,
      'status', ph.status,
      'available', (ph.status = 'sold' and ph.original_key <> ''),
      'preview_url', nullif(ph.preview_url, ''),
      'price_paid', pu.price_coins,
      'purchased_at', pu.created_at,
      'seller_id', ph.seller_id,
      'seller', jsonb_build_object(
        'id', pr.id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'verified', coalesce(pr.identity_verified, false),
        'gender', pr.gender::text,
        'identity_gender', pr.identity_gender::text
      )
    )
    order by pu.created_at desc
  ), '[]'::jsonb)
  into v_items
  from public.private_photo_purchases pu
  join public.private_photos ph on ph.id = pu.photo_id
  join public.profiles pr on pr.id = ph.seller_id
  where pu.buyer_id = v_uid;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.private_photo_my_collection() from public, anon;
grant execute on function public.private_photo_my_collection() to authenticated, service_role;

create or replace function public.private_photo_my_sales()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_items jsonb;
  v_summary jsonb;
begin
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ph.id,
      'caption', ph.caption,
      'status', ph.status,
      'price_coins', ph.price_coins,
      'preview_url', nullif(ph.preview_url, ''),
      'created_at', ph.created_at,
      'sold_at', ph.sold_at,
      'removed_at', ph.removed_at,
      'seller_coins', case when pu.id is not null then pu.seller_coins else null end,
      'commission_coins', case when pu.id is not null then pu.commission_coins else null end,
      'buyer', case
        when pu.id is not null and bp.id is not null then jsonb_build_object(
          'id', bp.id,
          'username', bp.username,
          'avatar_url', bp.avatar_url
        )
        else null
      end
    )
    order by ph.created_at desc
  ), '[]'::jsonb)
  into v_items
  from public.private_photos ph
  left join public.private_photo_purchases pu on pu.photo_id = ph.id
  left join public.profiles bp on bp.id = pu.buyer_id
  where ph.seller_id = v_uid;

  select jsonb_build_object(
    'active_count', count(*) filter (where ph.status = 'active'),
    'sold_count', count(*) filter (where ph.status = 'sold'),
    'withdrawn_count', count(*) filter (where ph.status = 'withdrawn'),
    'removed_count', count(*) filter (where ph.status = 'removed'),
    'total_gross_coins', coalesce(sum(pu.price_coins) filter (where pu.id is not null), 0),
    'total_seller_coins', coalesce(sum(pu.seller_coins) filter (where pu.id is not null), 0),
    'total_commission_coins', coalesce(sum(pu.commission_coins) filter (where pu.id is not null), 0),
    'pending_coins', 0,
    'available_coins', coalesce(sum(pu.seller_coins) filter (where pu.id is not null), 0)
  )
  into v_summary
  from public.private_photos ph
  left join public.private_photo_purchases pu on pu.photo_id = ph.id
  where ph.seller_id = v_uid;

  return jsonb_build_object('items', v_items, 'summary', v_summary);
end;
$$;

revoke all on function public.private_photo_my_sales() from public, anon;
grant execute on function public.private_photo_my_sales() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8) Orijinale erişim yetkisi (Worker bu RPC ile doğrular; anahtar istemciye
--    asla dönmez, yalnızca Worker'a döner)
-- ---------------------------------------------------------------------------

create or replace function public.private_photo_access(p_photo_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_photo public.private_photos;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'error', 'not_authenticated');
  end if;
  if p_photo_id is null then
    return jsonb_build_object('allowed', false, 'error', 'not_found');
  end if;
  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found or v_photo.original_key = '' then
    return jsonb_build_object('allowed', false, 'error', 'not_found');
  end if;

  if v_photo.seller_id = v_uid and v_photo.status in ('active', 'sold', 'withdrawn') then
    return jsonb_build_object(
      'allowed', true,
      'original_key', v_photo.original_key,
      'content_type', v_photo.original_content_type
    );
  end if;

  if v_photo.buyer_id = v_uid and v_photo.status = 'sold' then
    return jsonb_build_object(
      'allowed', true,
      'original_key', v_photo.original_key,
      'content_type', v_photo.original_content_type
    );
  end if;

  return jsonb_build_object('allowed', false, 'error', 'forbidden');
end;
$$;

revoke all on function public.private_photo_access(uuid) from public, anon;
grant execute on function public.private_photo_access(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 9) Şikâyet: özel fotoğraf ve kullanıcı bildirimi mevcut reports altyapısını
--    kullanır; içerik yalnızca yönetici kararıyla kaldırılır.
-- ---------------------------------------------------------------------------

create or replace function public.private_photo_report(
  p_photo_id uuid,
  p_reason public.report_reason,
  p_details text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_photo public.private_photos;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_report_id uuid;
begin
  if p_photo_id is null then
    raise exception 'content_not_found';
  end if;
  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found then
    raise exception 'content_not_found';
  end if;
  if v_photo.seller_id = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if v_photo.status not in ('active', 'sold') then
    raise exception 'content_not_available';
  end if;
  if v_photo.buyer_id is not null and v_photo.buyer_id = v_uid then
    -- Satın alan kullanıcı içeriği zaten görebilir; yine de telif/uygunsuzluk
    -- bildirimi yapabilir (satıcıyı şikâyet etme hakkı saklı).
    null;
  end if;
  if public.feed_blocked(v_uid, v_photo.seller_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id
  )
  values (v_uid, v_photo.seller_id, p_reason, v_details, 'private_photo', p_photo_id)
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  update public.private_photos
     set report_count = report_count + 1
   where id = p_photo_id;

  return jsonb_build_object('status', 'received');
end;
$$;

revoke all on function public.private_photo_report(uuid, public.report_reason, text) from public, anon;
grant execute on function public.private_photo_report(uuid, public.report_reason, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 10) Yönetici moderasyonu: rapor listesi/detayı/kararı private_photo içerir
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_reports(
  p_status text default null,
  p_reason text default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('reports.view');

  select count(*)
  into v_total
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id
  join public.profiles tp on tp.id = r.reported_user_id
  where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
    and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
    and (v_search is null
         or r.id::text ilike '%' || v_search || '%'
         or rp.username ilike '%' || v_search || '%'
         or tp.username ilike '%' || v_search || '%')
    and (p_from is null or r.created_at >= p_from)
    and (p_to is null or r.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      r.id, r.status, r.reason, r.details, r.created_at, r.updated_at,
      r.reporter_id, rp.username as reporter_username,
      r.reported_user_id, tp.username as reported_username,
      r.admin_note, r.resolution, r.handled_by, r.resolved_at,
      r.content_type, r.content_id,
      case
        when r.content_type = 'feed_post' then (
          select fp.status::text from public.feed_posts fp where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          case
            when exists (select 1 from public.feed_comments fc where fc.id = r.content_id)
              then 'visible'
            else 'deleted'
          end
        )
        when r.content_type = 'private_photo' then (
          select ph.status from public.private_photos ph where ph.id = r.content_id
        )
      end as content_status,
      case
        when r.content_type = 'feed_post' then (
          select left(coalesce(fp.caption, ''), 140) from public.feed_posts fp where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          select left(fc.body, 140) from public.feed_comments fc where fc.id = r.content_id
        )
        when r.content_type = 'private_photo' then (
          select coalesce(nullif(left(coalesce(ph.caption, ''), 140), ''), 'Özel Fotoğraf')
          from public.private_photos ph where ph.id = r.content_id
        )
      end as content_preview,
      (select p.username from public.profiles p where p.id = r.handled_by) as handled_by_username
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    join public.profiles tp on tp.id = r.reported_user_id
    where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
      and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
      and (v_search is null
           or r.id::text ilike '%' || v_search || '%'
           or rp.username ilike '%' || v_search || '%'
           or tp.username ilike '%' || v_search || '%')
      and (p_from is null or r.created_at >= p_from)
      and (p_to is null or r.created_at <= p_to)
    order by r.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_reports(text, text, text, timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.admin_list_reports(text, text, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_get_report(p_report_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
begin
  perform public.admin_require('reports.view');

  select to_jsonb(t) into v_row
  from (
    select
      r.*,
      rp.username as reporter_username,
      tp.username as reported_username,
      rpp.country_code as reporter_country,
      tpp.country_code as reported_country,
      (select p.username from public.profiles p where p.id = r.handled_by) as handled_by_username,
      case
        when r.content_type = 'feed_post' then (
          select jsonb_build_object(
            'type', 'feed_post',
            'id', fp.id,
            'status', fp.status,
            'text', fp.caption,
            'username', author.username,
            'created_at', fp.created_at,
            'media', coalesce((
              select jsonb_agg(
                jsonb_build_object('kind', m.kind, 'url', m.url, 'thumb_url', m.thumb_url)
                order by m.position
              )
              from public.feed_media m where m.post_id = fp.id
            ), '[]'::jsonb)
          )
          from public.feed_posts fp
          join public.profiles author on author.id = fp.user_id
          where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          select jsonb_build_object(
            'type', 'feed_comment',
            'id', fc.id,
            'status', 'visible',
            'text', fc.body,
            'username', author.username,
            'created_at', fc.created_at,
            'post_id', fc.post_id,
            'media', '[]'::jsonb
          )
          from public.feed_comments fc
          join public.profiles author on author.id = fc.user_id
          where fc.id = r.content_id
        )
        when r.content_type = 'private_photo' then (
          select jsonb_build_object(
            'type', 'private_photo',
            'id', ph.id,
            'status', ph.status,
            'text', ph.caption,
            'username', author.username,
            'created_at', ph.created_at,
            'price_coins', ph.price_coins,
            'media', case
              when ph.preview_url = '' then '[]'::jsonb
              else jsonb_build_array(
                jsonb_build_object('kind', 'photo', 'url', ph.preview_url, 'thumb_url', ph.preview_url)
              )
            end
          )
          from public.private_photos ph
          join public.profiles author on author.id = ph.seller_id
          where ph.id = r.content_id
        )
      end as content
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    join public.profiles tp on tp.id = r.reported_user_id
    left join public.profiles rpp on rpp.id = r.reporter_id
    left join public.profiles tpp on tpp.id = r.reported_user_id
    where r.id = p_report_id
  ) t;

  if v_row is null then
    raise exception 'report_not_found';
  end if;

  return v_row;
end;
$$;

revoke all on function public.admin_get_report(uuid) from public, anon;
grant execute on function public.admin_get_report(uuid) to authenticated;

create or replace function public.admin_decide_feed_report(
  p_report_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_report public.reports;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_post public.feed_posts;
  v_photo public.private_photos;
  v_content_status text;
begin
  perform public.admin_require('reports.manage');

  if p_decision not in ('remove', 'dismiss') then
    raise exception 'invalid_decision';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select * into v_report from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'report_not_found';
  end if;
  if v_report.content_type is null or v_report.content_id is null then
    raise exception 'not_content_report';
  end if;
  if v_report.status not in ('open', 'reviewing') then
    raise exception 'report_already_closed';
  end if;

  if p_decision = 'remove' then
    perform public.admin_require('feed.moderate');

    if v_report.content_type = 'feed_post' then
      select * into v_post
      from public.feed_posts where id = v_report.content_id for update;
      if not found then
        raise exception 'content_not_found';
      end if;
      if v_post.status = 'deleted' then
        raise exception 'post_deleted';
      end if;
      update public.feed_posts
         set status = 'removed',
             removed_at = now(),
             removed_by = (select auth.uid()),
             removal_reason = v_reason,
             updated_at = now()
       where id = v_post.id;
      v_content_status := 'removed';
    elsif v_report.content_type = 'private_photo' then
      select * into v_photo
      from public.private_photos where id = v_report.content_id for update;
      if not found then
        raise exception 'content_not_found';
      end if;
      -- Kaldırılan özel fotoğrafın orijinaline alıcı ve satıcı erişimi kapanır;
      -- koleksiyon kaydı 'içerik kaldırıldı' olarak görünür.
      update public.private_photos
         set status = 'removed',
             removed_at = coalesce(removed_at, now()),
             removal_reason = v_reason,
             updated_at = now()
       where id = v_photo.id;
      v_content_status := 'removed';
    else
      delete from public.feed_comments where id = v_report.content_id;
      v_content_status := 'removed';
    end if;

    update public.reports
       set status = 'resolved',
           resolution = coalesce(resolution, 'İçerik kaldırıldı: ' || v_reason),
           handled_by = (select auth.uid()),
           resolved_at = coalesce(resolved_at, now())
     where content_type = v_report.content_type
       and content_id = v_report.content_id
       and status in ('open', 'reviewing');
  else
    update public.reports
       set status = 'dismissed',
           resolution = v_reason,
           handled_by = (select auth.uid()),
           resolved_at = now()
     where id = p_report_id;

    v_content_status := case
      when v_report.content_type = 'feed_post' then (
        select fp.status::text from public.feed_posts fp where fp.id = v_report.content_id
      )
      when v_report.content_type = 'private_photo' then (
        select ph.status from public.private_photos ph where ph.id = v_report.content_id
      )
      when exists (select 1 from public.feed_comments fc where fc.id = v_report.content_id) then 'visible'
      else 'deleted'
    end;
  end if;

  perform public.admin_log(
    case p_decision when 'remove' then 'feed.report.remove' else 'feed.report.dismiss' end,
    'reports',
    p_report_id::text,
    to_jsonb(v_report),
    jsonb_build_object(
      'decision', p_decision,
      'content_type', v_report.content_type,
      'content_id', v_report.content_id,
      'content_status', v_content_status
    ),
    v_reason
  );

  return jsonb_build_object(
    'report_id', p_report_id,
    'decision', p_decision,
    'content_type', v_report.content_type,
    'content_id', v_report.content_id,
    'content_status', v_content_status
  );
end;
$$;

revoke all on function public.admin_decide_feed_report(uuid, text, text) from public, anon;
grant execute on function public.admin_decide_feed_report(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 11) Hesap silme entegrasyonu: özel R2 öneki kuyruğa girer, satıcının
--     satılmamış ilanları silinir, satılanların içeriği/erişimi kapatılır.
-- ---------------------------------------------------------------------------

create or replace function public.queue_media_purge(p_uid uuid, p_phase text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  if p_uid is null then
    return 0;
  end if;

  insert into public.media_purge_queue (user_id, scope, prefix, phase)
  values
    -- Kişisel faz: avatar, gönderi önizlemeleri ve özel fotoğraf orijinalleri.
    (p_uid, 'r2-avatars', 'avatars/' || p_uid::text || '/', 'personal'),
    (p_uid, 'r2-private', 'private/' || p_uid::text || '/', 'personal'),
    (p_uid, 'storage-kyc', p_uid::text || '/', 'personal'),
    -- Mali faz: sohbet medyası 30 gün bekler; karşı tarafın görüntüleme
    -- hakkı var ve yönetici iptal edebilir.
    (p_uid, 'r2-chat', 'chat/' || p_uid::text || '/', 'financial')
  on conflict (prefix) do update
    set phase = excluded.phase,
        status = 'queued',
        next_attempt_at = least(public.media_purge_queue.next_attempt_at, now());

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.queue_media_purge(uuid, text) from public, anon;
grant execute on function public.queue_media_purge(uuid, text) to service_role;

create or replace function public.erase_personal_data(p_uid uuid, p_actor text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $$
declare
  v_posts integer;
  v_comments integer;
  v_notifications integer;
  v_messages integer;
  v_friends integer;
  v_private_photos integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Sayaçlar silmeden önce alınır: özet raporda anlamı olan değerler bunlar.
  select count(*) into v_posts from public.feed_posts where user_id = p_uid;
  select count(*) into v_comments from public.feed_comments where user_id = p_uid;
  select count(*) into v_notifications
    from public.notifications where user_id = p_uid or actor_id = p_uid;
  select count(*) into v_messages from public.messages where sender_id = p_uid;
  select count(*) into v_friends
    from public.friendships
   where (requester_id = p_uid or addressee_id = p_uid)
     and status = 'accepted';
  select count(*) into v_private_photos
    from public.private_photos where seller_id = p_uid;

  -- Nesne önekleri satırlar silinmeden kuyruğa alınmalı.
  perform public.queue_media_purge(p_uid, 'personal');

  -- Mesajlaşma: gövdeler kalır (ürün kararı), kişiye özel yan veriler silinir.
  delete from public.message_receipts where user_id = p_uid;
  delete from public.message_reactions where user_id = p_uid;
  delete from public.message_deletions where user_id = p_uid;
  delete from public.message_translations where user_id = p_uid;
  delete from public.translation_usage where user_id = p_uid;

  -- İçerik: profil satırı silinmediği için profiles_feed_cleanup tetiklenmez;
  -- çocuk -> ebeveyn sırasıyla açıkça temizlenir.
  delete from public.feed_post_views where viewer_id = p_uid;
  delete from public.feed_comments where user_id = p_uid;
  delete from public.feed_likes where user_id = p_uid;
  delete from public.friendships where requester_id = p_uid or addressee_id = p_uid;
  delete from public.feed_posts where user_id = p_uid;

  -- Özel fotoğraflar: satılmamış ilanlar silinir; satılanların aslı, önizlemesi
  -- ve açıklaması temizlenir, durum 'removed' olur. Satın alma kayıtları mali
  -- fazda (erase_financial_records) temizlenir; alıcının koleksiyonunda içerik
  -- "kullanılamıyor" olarak görünür.
  delete from public.private_photos ph
   where ph.seller_id = p_uid
     and ph.status in ('active', 'withdrawn')
     and not exists (
       select 1 from public.private_photo_purchases pu where pu.photo_id = ph.id
     );
  update public.private_photos
     set status = 'removed',
         removed_at = coalesce(removed_at, now()),
         removal_reason = coalesce(removal_reason, 'account_erased'),
         original_key = '',
         preview_url = '',
         caption = null,
         updated_at = now()
   where seller_id = p_uid;

  -- Sosyal ve kişisel kayıtlar
  delete from public.blocks where blocker_id = p_uid or blocked_id = p_uid;
  delete from public.reports where reporter_id = p_uid or reported_user_id = p_uid;
  delete from public.profile_views where viewer_id = p_uid or viewed_id = p_uid;
  delete from public.notifications where user_id = p_uid or actor_id = p_uid;
  delete from public.invites where inviter_id = p_uid or invitee_id = p_uid;
  delete from public.invite_codes where user_id = p_uid;
  delete from public.user_presence where user_id = p_uid;
  delete from public.user_devices where user_id = p_uid;
  delete from public.user_activity_days where user_id = p_uid;
  delete from public.task_notifications where user_id = p_uid;
  delete from public.finance_notifications where user_id = p_uid;
  delete from public.user_avatar_frames where user_id = p_uid;
  delete from public.support_ticket_messages where author_id = p_uid;
  delete from public.support_tickets where user_id = p_uid;
  delete from public.kyc_documents where user_id = p_uid;
  delete from public.kyc_verifications where user_id = p_uid;
  delete from public.age_verifications where user_id = p_uid;
  delete from public.admin_members where user_id = p_uid;

  -- Push ve haftalık servet üyeliği
  delete from public.push_queue where user_id = p_uid;
  delete from public.push_devices where user_id = p_uid;
  delete from public.push_preferences where user_id = p_uid;
  delete from public.weekly_wealth_membership where user_id = p_uid;

  -- Arşivdeki satır toplamı koruyarak anonimleştirilir (sıralama bozulmaz).
  update public.weekly_wealth_archives a
     set entries = (
       select jsonb_agg(
                case
                  when e.value ->> 'user_id' = p_uid::text then
                    (e.value - 'user_id' - 'avatar_url')
                    || jsonb_build_object('username', 'Silinmiş kullanıcı')
                  else e.value
                end
                order by e.ordinality)
       from jsonb_array_elements(a.entries) with ordinality as e(value, ordinality)
     )
   where exists (
     select 1
       from jsonb_array_elements(a.entries) as x(value)
      where x.value ->> 'user_id' = p_uid::text
   );

  -- Çığıran tarafın call_charge bağları kesilir ki Faz B o kaydı silebilsin;
  -- çağrı satırının kendisi karşı tarafın geçmişi için kalır.
  update public.calls
     set call_charge_id = null
   where (caller_id = p_uid or callee_id = p_uid)
     and call_charge_id is not null;

  update public.calls
     set status = 'cancelled',
         end_reason = coalesce(end_reason, 'unavailable'),
         ended_at = coalesce(ended_at, now())
   where status in ('ringing', 'accepted')
     and (caller_id = p_uid or callee_id = p_uid);

  -- Profil tombstone: kimlik alanları temizlenir, satır karşı tarafın akışını
  -- çökertmemek için var kalır. username_lower GENERATED kolondur, username
  -- değişince kendisi yeniden üretilir (elle yazmak 428C9 verir).
  -- discoverable kapanır ki arama/keşfet tombstone'u hiç geri getirmesin.
  update public.profiles
     set username = 'deleted_' || left(replace(p_uid::text, '-', ''), 10),
         first_name = null,
         last_name = null,
         bio = null,
         gender = null,
         avatar_url = null,
         avatar_key = null,
         country_code = null,
         equipped_frame_id = null,
         discoverable = false,
         updated_at = now()
   where id = p_uid;

  -- Doğum tarihi, rol, konum: tamamen silinir.
  delete from public.profiles_private where user_id = p_uid;

  -- Oturumlar, yenileme tokenları (user_id burada text), ikinci faktorler.
  delete from auth.sessions where user_id = p_uid;
  delete from auth.refresh_tokens where user_id = p_uid::text;
  delete from auth.mfa_factors where user_id = p_uid;
  delete from auth.one_time_tokens where user_id = p_uid;

  update auth.identities
     set provider_id = p_uid::text,
         identity_data = jsonb_build_object('sub', p_uid::text),
         updated_at = now()
   where user_id = p_uid;

  -- E-posta boşaltılır: aynı adres yeniden kullanılabilir, kabuk anonim kalır.
  -- auth.users'ta email_confirm yok; doğrulama alanları *_confirmed_at
  -- şeklinde ve confirmed_at bunlardan türetilen GENERATED kolondur.
  -- deleted_at GoTrue'nun kendi işareti: admin kullanıcı listesi bu satırı
  -- düşürür, yani kabuk panelde de görünmez olur.
  update auth.users
     set email = 'deleted+' || replace(p_uid::text, '-', '') || '@deleted.invalid',
         phone = null,
         encrypted_password = '',
         email_confirmed_at = null,
         phone_confirmed_at = null,
         invited_at = null,
         confirmation_token = '',
         confirmation_sent_at = null,
         recovery_token = '',
         recovery_sent_at = null,
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_sent_at = null,
         email_change_confirm_status = 0,
         phone_change = '',
         phone_change_token = '',
         phone_change_sent_at = null,
         reauthentication_token = '',
         reauthentication_sent_at = null,
         last_sign_in_at = null,
         raw_user_meta_data = '{}'::jsonb,
         raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                             - 'role' - 'provider_role',
         is_sso_user = false,
         deleted_at = now(),
         banned_until = now() + interval '100 years',
         updated_at = now()
   where id = p_uid;

  return jsonb_build_object(
    'feed_posts_deleted', v_posts,
    'feed_comments_deleted', v_comments,
    'notifications_deleted', v_notifications,
    'friends_removed', v_friends,
    'messages_kept', v_messages,
    'private_photos_processed', v_private_photos,
    'actor', p_actor
  );
end;
$$;

revoke all on function public.erase_personal_data(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_personal_data(uuid, text) to service_role;

create or replace function public.erase_financial_records(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $$
declare
  v_open_withdrawals boolean;
  v_ledger integer := 0;
  v_ledger_left integer := 0;
  v_charges integer := 0;
  v_payments integer := 0;
  v_rewards integer := 0;
  v_wallet_coins integer := 0;
  v_private_purchases integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Uçan ödeme/ödeme talebi varsa kazanç defteri kanıt olarak kalır.
  select exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = p_uid and wr.resolved_at is null
  ) into v_open_withdrawals;

  select count(*) into v_ledger from public.coin_ledger where user_id = p_uid;

  -- Sohbet medyası 30 günlük itiraz süresi sonrası kuyruğa girer.
  perform public.queue_media_purge(p_uid, 'financial');

  perform set_config('app.erasure', 'on', true);

  -- task_rewards <-> coin_ledger arasında karşılıklı RESTRICT FK döngüsü var.
  -- Döngü task_rewards tarafından kırılır; coin_ledger.task_reward_id
  -- boşaltılmaz, çünkü coin_ledger_relation beklemesi entry_type
  -- 'task_reward' satırının en az bir bağ taşımasını zorunlu kılıyor ve
  -- boşaltma 23514 ile tüm mali silmeyi iptal ediyordu (canlı testte görüldü).
  -- Bekleyen ödeme talebi olan hesapta görev ödülleri ve defter satırları
  -- kazancın dayanağı olarak kalır; kimlik zaten silinmiş profil maskeyle
  -- örtüldüğü için kişisel veri taşımazlar.
  if not v_open_withdrawals then
    select count(*) into v_rewards
      from public.task_rewards where user_id = p_uid;

    update public.task_rewards tr
       set ledger_id = null
     where tr.user_id = p_uid and tr.ledger_id is not null;

    delete from public.coin_ledger cl
     where cl.task_reward_id in (
       select tr.id from public.task_rewards tr where tr.user_id = p_uid
     );

    delete from public.task_rewards where user_id = p_uid;
  end if;

  if v_open_withdrawals then
    -- IBAN ve hesap bilgisi silinir, talep ve kazanç satırları kalır.
    -- account_holder/bank_name NOT NULL, payout_methods_channel ise
    -- iban <-> account_number tekini zorunlu tutuyor; bu yüzden maskeleme
    -- boşaltarak değil yer tutucuyla yapılır (canlı testte 23502/23514
    -- verildiği için bu şekli aldı).
    update public.payout_methods
       set account_holder = 'REDACTED',
           bank_name = 'REDACTED',
           iban = case when iban is not null then 'REDACTED' else null end,
           account_number = case when account_number is not null then 'REDACTED' else null end,
           bank_address = null,
           updated_at = now()
     where user_id = p_uid;

    -- Talep satırı kanıt olarak kalsa da içindeki IBAN kopyası aynı kişisel
    -- veridir; anahtar adı korunarak maskelenir.
    update public.withdrawal_requests
       set payout_snapshot = coalesce((
             select jsonb_object_agg(k, case
                      when k in ('iban', 'account_number', 'account_holder',
                                 'bank_name', 'bank_address', 'holder')
                        then '"REDACTED"'::jsonb else v end)
             from jsonb_each(payout_snapshot) as t(k, v)
           ), '{}'::jsonb),
           updated_at = now()
     where user_id = p_uid;
  else
    delete from public.earnings_releases where user_id = p_uid;
    delete from public.commission_ledger where callee_id = p_uid;
    -- Kendi kazanç satırları önce gider: call_charges üzerindeki
    -- earnings_ledger_call_charge_id_fkey (RESTRICT) aksi halde ücret
    -- silmeyi iptal ettiriyor (canlı testte 23503 görüldü).
    delete from public.earnings_ledger where user_id = p_uid;

    -- Silinecek ücretin dayandığı coin_ledger satırı KALIR: o satır çağıran
    -- kullanıcının kendi harcama kanıtıdır ve RESTRICT FK ile ücreti tutar.
    -- Böyle bir satır varsa ücret silinmez (ürün kararı: karşı tarafın
    -- kaydına dokunma), fonksiyon 23503 ile iptal olmaz.
    select count(*) into v_charges
      from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    delete from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    -- cc.caller_id = p_uid olan çağrı ücretleri KALIR: o kayıt karşı
    -- kullanıcının kazancının dayanağıdır (ürün kararı).
    delete from public.earnings_ledger where user_id = p_uid;

    delete from public.withdrawal_events where user_id = p_uid;
    delete from public.withdrawal_requests where user_id = p_uid;
    delete from public.payout_methods where user_id = p_uid;
    delete from public.earnings_wallets where user_id = p_uid;
  end if;

  -- Satın alma tarafı: son 90 günün ödemeleri iade eşleştirmesi için durur.
  delete from public.payment_events pe
   where pe.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  delete from public.payment_refunds pr
   where pr.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  select count(*) into v_payments from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  delete from public.coin_ledger cl
   where cl.user_id = p_uid
     and (cl.payment_id is null
          or not exists (
            select 1 from public.payments pp
             where pp.id = cl.payment_id
               and pp.paid_at >= now() - interval '90 days'
          ))
     -- Bekleyen ödeme talebi olan hesapta task_rewards satırları kanıt olarak
     -- duruyor; onların defter satırı silinirse RESTRICT FK fonksiyonu
     -- iptal ettirir (canlı testte 23503 görüldü).
     and not exists (
       select 1 from public.task_rewards tr where tr.ledger_id = cl.id
     );

  delete from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  select coalesce(sum(total_coins), 0) into v_wallet_coins
    from public.coin_wallets where user_id = p_uid;

  delete from public.coin_wallets where user_id = p_uid;

  if not v_open_withdrawals then
    -- Bağlı defter satırları silindiyse kalan coin_ledger satırları da gider.
    delete from public.coin_ledger where user_id = p_uid;

    -- Özel fotoğraf satın alma kayıtları mali kayıttır; çağıran tarafta
    -- (alıcı ya da satıcı) temizlenir. İlan satırı varsa erişimi zaten
    -- kapatılmıştır; karşı tarafın defterindeki bağ bozulmaz.
    delete from public.private_photo_purchases pu
     where pu.buyer_id = p_uid or pu.seller_id = p_uid;
    get diagnostics v_private_purchases = row_count;
  end if;

  select count(*) into v_ledger_left from public.coin_ledger where user_id = p_uid;

  perform set_config('app.erasure', 'off', true);

  return jsonb_build_object(
    'coin_ledger_deleted', greatest(0, v_ledger - v_ledger_left),
    'coin_ledger_retained', v_ledger_left,
    'task_rewards_deleted', v_rewards,
    'call_charges_deleted', v_charges,
    'payments_deleted', v_payments,
    'private_purchases_deleted', v_private_purchases,
    'coins_forfeited', v_wallet_coins,
    'earnings_retained_for_withdrawal', v_open_withdrawals
  );
end;
$$;

revoke all on function public.erase_financial_records(uuid) from public, anon, authenticated;
grant execute on function public.erase_financial_records(uuid) to service_role;

notify pgrst, 'reload schema';

commit;
