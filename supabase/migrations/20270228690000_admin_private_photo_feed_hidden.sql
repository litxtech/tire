-- SIGO Özel Koleksiyon — yönetici "listeden gizleme" (feed_hidden) bayrağı.
--
-- İstenen: yönetici bir özel fotoğraf ilanını kullanıcılara kapatabilsin;
-- * satıcıya bildirim/mesaj gitmez (bu migration hiçbir notification yazar),
-- * ilan satıcısında görünmeye devam eder (durum 'active' kalır),
-- * diğer kullanıcıların listelerinden düşer.
--
-- Gönderilerdeki 20270219000000_feed_hidden_flag.sql kalıbının birebir karşılığıdır:
--   * private_photo_list_active: satıcının kendi görüntülemesi hariç gizlenen
--     ilanlar akıştan düşer.
--   * private_photo_get / private_photo_purchase: gizlenen ilana satıcı ve
--     (satın aldıysa) alıcı dışında erişilemez; derin bağlantı sızıntısı kapanır.
--   * admin_set_private_photo_feed_hidden: tek yazma ucu. Yalnızca
--     feed.moderate yetkisini ister, kararı admin_audit_log'a yazar ve
--     ilan içeriğine (durum, fiyat, şikâyet sayacı, dosya) dokunmaz.
-- Okuma RPC'leri canlı tanımların birebir kopyasıdır; yalnızca filtre satırı
-- eklenmiştir. Denetim kayıtları ve istemciye dönen jsonb orijinal R2
-- anahtarını (original_key) taşımaz.

-- ---------------------------------------------------------------------------
-- 1) Bayrak kolonları
-- ---------------------------------------------------------------------------

alter table public.private_photos
  add column if not exists feed_hidden boolean not null default false,
  add column if not exists feed_hidden_at timestamptz,
  add column if not exists feed_hidden_by uuid references auth.users(id) on delete set null,
  add column if not exists feed_hidden_reason text;

create index if not exists private_photos_feed_hidden_idx
  on public.private_photos (created_at desc, id desc)
  where feed_hidden = true;

comment on column public.private_photos.feed_hidden is
  'Yönetici gizlemesi: ilan satıcıya görünür, diğer kullanıcıların listelerinde yayında değil.';
comment on column public.private_photos.feed_hidden_reason is
  'Gizleme gerekçesi; yalnızca denetim kaydında ve yönetici ekranında görünür.';

-- ---------------------------------------------------------------------------
-- 2) Okuma/yazma akışları: gizleme filtresi
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.private_photo_list_active(p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if public.feed_is_restricted(v_uid) then
    return jsonb_build_object('items', '[]'::jsonb, 'next_cursor', null);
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
      -- Yönetici gizlemesi: satıcının kendi akışı hariç herkes için listeden düşer.
      and (ph.seller_id = v_uid or not ph.feed_hidden)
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
$function$;

CREATE OR REPLACE FUNCTION public.private_photo_get(p_photo_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_photo public.private_photos;
  v_seller_active boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if public.feed_is_restricted(v_uid) then
    raise exception 'photo_not_found';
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
    -- Gizlenen ilan satıcı ve alıcı dışında kimseye açılmaz.
    if v_photo.feed_hidden then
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
$function$;

CREATE OR REPLACE FUNCTION public.private_photo_purchase(p_photo_id uuid, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  if public.feed_is_restricted(v_uid) then
    raise exception 'forbidden';
  end if;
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
  if v_photo.feed_hidden then
    raise exception 'not_available';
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
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_price), 0);
    v_purchased_used := v_price - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_price), 0);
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
$function$;

-- ---------------------------------------------------------------------------
-- 3) Yönetici yazma ucu (tek yer)
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_private_photo_feed_hidden(
  p_photo_id uuid,
  p_hidden boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('feed.moderate');
  if p_hidden is null then
    raise exception 'invalid_hidden';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  -- Orijinal anahtar ne denetim kaydına ne istemciye düşer.
  select to_jsonb(p) - 'original_key' into v_before
  from public.private_photos p where p.id = p_photo_id;
  if v_before is null then
    raise exception 'photo_not_found';
  end if;

  update public.private_photos
     set feed_hidden = p_hidden,
         feed_hidden_at = case when p_hidden then now() else null end,
         feed_hidden_by = case when p_hidden then (select auth.uid()) else null end,
         feed_hidden_reason = case when p_hidden then v_reason else null end
   where id = p_photo_id;

  select to_jsonb(p) - 'original_key' into v_after
  from public.private_photos p where p.id = p_photo_id;

  perform public.admin_log(
    case when p_hidden then 'private_photo.feed_hide' else 'private_photo.feed_show' end,
    'private_photos',
    p_photo_id::text,
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_private_photo_feed_hidden(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_private_photo_feed_hidden(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Yönetici denetim ekranı bayrağı gösterir
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_private_photos(
  p_status text default null,
  p_query text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('reports.view');

  if v_status is not null and v_status not in ('active', 'sold', 'withdrawn', 'removed') then
    raise exception 'invalid_status';
  end if;

  select count(*)
  into v_total
  from public.private_photos ph
  join public.profiles su on su.id = ph.seller_id
  left join public.profiles bu on bu.id = ph.buyer_id
  where (v_status is null or ph.status = v_status)
    and (v_query is null
         or ph.caption ilike '%' || v_query || '%'
         or su.username ilike '%' || v_query || '%'
         or bu.username ilike '%' || v_query || '%'
         or ph.id::text = v_query);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      ph.id,
      ph.seller_id,
      su.username as seller_username,
      su.avatar_url as seller_avatar_url,
      coalesce(su.identity_verified, false) as seller_verified,
      ph.buyer_id,
      bu.username as buyer_username,
      ph.caption,
      ph.price_coins,
      ph.status,
      nullif(ph.preview_url, '') as preview_url,
      ph.original_key <> '' as has_original,
      ph.report_count,
      ph.created_at,
      ph.sold_at,
      ph.removed_at,
      ph.removal_reason,
      ph.feed_hidden,
      ph.feed_hidden_at,
      ph.feed_hidden_reason,
      (
        select count(*)
        from public.reports r
        where r.content_type = 'private_photo'
          and r.content_id = ph.id
          and r.status in ('open', 'reviewing')
      ) as open_reports,
      (
        select count(*)
        from public.screenshot_attempts sa
        where sa.entity_type = 'private_photo'
          and sa.entity_id = ph.id::text
      ) as screenshot_attempts
    from public.private_photos ph
    join public.profiles su on su.id = ph.seller_id
    left join public.profiles bu on bu.id = ph.buyer_id
    where (v_status is null or ph.status = v_status)
      and (v_query is null
           or ph.caption ilike '%' || v_query || '%'
           or su.username ilike '%' || v_query || '%'
           or bu.username ilike '%' || v_query || '%'
           or ph.id::text = v_query)
    order by ph.created_at desc, ph.id desc
    limit v_limit
    offset v_offset
  ) t;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;


create or replace function public.admin_get_private_photo(p_photo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_photo public.private_photos;
  v_detail jsonb;
begin
  perform public.admin_require('reports.view');

  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;

  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found';
  end if;

  select jsonb_build_object(
    'id', ph.id,
    'seller_id', ph.seller_id,
    'seller', jsonb_build_object(
      'id', su.id,
      'username', su.username,
      'avatar_url', su.avatar_url,
      'verified', coalesce(su.identity_verified, false),
      'country_code', su.country_code,
      'account_status', pp_s.status::text
    ),
    'buyer_id', ph.buyer_id,
    'buyer_username', bu.username,
    'caption', ph.caption,
    'price_coins', ph.price_coins,
    'status', ph.status,
    'preview_url', nullif(ph.preview_url, ''),
    'has_original', ph.original_key <> '',
    'content_type', ph.original_content_type,
    'report_count', ph.report_count,
    'created_at', ph.created_at,
    'updated_at', ph.updated_at,
    'sold_at', ph.sold_at,
    'removed_at', ph.removed_at,
    'removal_reason', ph.removal_reason,
    'feed_hidden', ph.feed_hidden,
    'feed_hidden_at', ph.feed_hidden_at,
    'feed_hidden_reason', ph.feed_hidden_reason,
    'purchase', (
      select jsonb_build_object(
        'id', pu.id,
        'buyer_id', pu.buyer_id,
        'price_coins', pu.price_coins,
        'seller_coins', pu.seller_coins,
        'commission_coins', pu.commission_coins,
        'bonus_coins_spent', pu.bonus_coins_spent,
        'purchased_coins_spent', pu.purchased_coins_spent,
        'created_at', pu.created_at
      )
      from public.private_photo_purchases pu
      where pu.photo_id = ph.id
    ),
    'reports', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'status', r.status::text,
          'reason', r.reason::text,
          'details', r.details,
          'priority', r.priority,
          'reporter_username', rp.username,
          'created_at', r.created_at,
          'resolution', r.resolution,
          'resolved_at', r.resolved_at
        )
        order by r.created_at desc
      )
      from public.reports r
      join public.profiles rp on rp.id = r.reporter_id
      where r.content_type = 'private_photo'
        and r.content_id = ph.id
    ), '[]'::jsonb),
    'screenshot_attempts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sa.id,
          'username', sa.username,
          'target_username', sa.target_username,
          'surface', sa.surface,
          'platform', sa.platform,
          'protection_state', sa.protection_state,
          'created_at', sa.created_at
        )
        order by sa.created_at desc
      )
      from (
        select *
        from public.screenshot_attempts
        where entity_type = 'private_photo'
          and entity_id = ph.id::text
        order by created_at desc
        limit 10
      ) sa
    ), '[]'::jsonb)
  )
  into v_detail
  from public.private_photos ph
  join public.profiles su on su.id = ph.seller_id
  left join public.profiles_private pp_s on pp_s.user_id = ph.seller_id
  left join public.profiles bu on bu.id = ph.buyer_id
  where ph.id = p_photo_id;

  perform public.admin_log(
    'private_photo_reviewed',
    'private_photos',
    p_photo_id::text,
    null,
    jsonb_build_object(
      'status', v_photo.status,
      'seller_id', v_photo.seller_id,
      'buyer_id', v_photo.buyer_id,
      'price_coins', v_photo.price_coins,
      'report_count', v_photo.report_count,
      'has_original', v_photo.original_key <> '',
      'feed_hidden', v_photo.feed_hidden
    ),
    null
  );

  return v_detail;
end;
$$;


comment on function public.admin_set_private_photo_feed_hidden(uuid, boolean, text) is
  'Özel fotoğraf ilanını kullanıcı listelerinden gizler/açar; satıcıya bildirim gitmez, denetim kaydına yazılır.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270228690000', 'admin_private_photo_feed_hidden')
on conflict (version) do nothing;

