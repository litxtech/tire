-- ---------------------------------------------------------------------------
-- Fastcoin: yetkili satıcı hesapları, coin paketleri, siparişler ve gelen kutusu.
--
-- Akış:
--   1. Admin panelinden satıcı hesabı açılır (ör. Fastcoin). Satıcı, resmî
--      hesap altyapısıyla (official_accounts) normal bir kullanıcı hesabıdır;
--      kullanıcılar onunla birebir yazışır. Mesajlar satıcı hesabından gider.
--   2. Yeni kayıt olan herkese (onboarding tamamlanınca) aktif ve tanıtımı
--      açık satıcılar tek seferlik İngilizce tanıtım + teklif kartı gönderir.
--      Metin İngilizce yazılır; uygulamanın otomatik çevirisi kullanıcının
--      diline çevirir.
--   3. Mevcut üyelere (tümü / yeni / seçili hesaplar, cinsiyet süzgeciyle)
--      kampanya mesajı + kampanya fiyatlı teklif kartı seller_campaigns ve
--      seller_broadcast_queue üzerinden dakikalık cron işiyle (seller_jobs)
--      parça parça gönderilir. Kampanya paket fiyatları indirimli ya da
--      zamlı olabilir; siparişte fiyat, tıklanan teklif mesajındaki karttan
--      okunur.
--   4. Teklif kartında (messages.seller_offer) paketler USD kuruş fiyatıyla
--      ve mağaza fiyatıyla karşılaştırmalı taşınır; istemci her ülkenin kendi
--      para birimine (dolara endeksli) çevirip gösterir.
--   5. Kullanıcı paket + ödeme yöntemini seçince seller_start_order sipariş
--      açar, satıcı hesabından sipariş kartı mesajı gönderir ve satıcı
--      ekibine bildirim düşer. Dekont (görsel/dosya) sohbete gelince sipariş
--      "dekont alındı" durumuna geçer.
--   6. Yetkili, panelden siparişi onaylayınca coin alıcının cüzdanına
--      yüklenir (coin_ledger: admin_adjustment / purchased), alıcıya makbuz
--      mesajı ve bildirimi gider. İptal de aynı panelden yapılır.
--   7. Satıcı ekibi = admin_members içindeki seçili yetkililer
--      (seller_members). Sohbetler admin panelindeki satıcı gelen kutusunda
--      en son mesajlaşılan en üstte olacak şekilde listelenir.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1) Yetki izinleri
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values
  ('sellers.view', 'Satıcı hesapları görünümü'),
  ('sellers.reply', 'Satıcı gelen kutusu ve satıcı adına yanıt'),
  ('sellers.orders', 'Satıcı siparişlerini onaylama ve coin yükleme'),
  ('sellers.manage', 'Satıcı oluşturma, üye/paket/ödeme yönetimi')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
select 'super_admin'::public.admin_role, permission
from public.admin_permissions_catalog
where permission like 'sellers.%'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2) "Yetkili Satıcı" unvan rozeti
-- ---------------------------------------------------------------------------
insert into public.name_badges (
  code, kind, label, description, design, icon, color, color_secondary,
  text_color, placement_profile, placement_feed, placement_list,
  placement_message, tick_order, sort_order, is_active
)
select
  'seller_title',
  'title',
  jsonb_build_object(
    'tr', 'Yetkili Satıcı',
    'en', 'Authorized Seller',
    'de', 'Autorisierter Verkäufer',
    'es', 'Vendedor autorizado',
    'fr', 'Vendeur agréé',
    'pt', 'Vendedor autorizado',
    'ru', 'Авторизованный продавец',
    'ar', 'بائع معتمد',
    'fa', 'فروشنده مجاز',
    'hi', 'अधिकृत विक्रेता',
    'id', 'Penjual Resmi',
    'ms', 'Penjual Dizahirkan',
    'ja', '公認販売者',
    'ko', '공인 판매자',
    'th', 'ผู้ขายที่ได้รับอนุญาต',
    'zh', '授权卖家',
    'fil', 'Awtorisadong Nagbebenta'
  ),
  jsonb_build_object(
    'tr', 'Sigo platformunun yetkili satıcısı. Coin paketlerini mağazadan daha ucuza sunar.',
    'en', 'Authorized seller of the Sigo platform. Offers coin packages cheaper than the store.'
  ),
  'heavy_blaze',
  'ribbon',
  '#d97706',
  '#f59e0b',
  null,
  'after', 'after', 'after', 'after', 'after',
  6,
  true
where not exists (select 1 from public.name_badges where code = 'seller_title');

-- ---------------------------------------------------------------------------
-- 3) Mesaj teklif/sipariş kartı alanı
-- ---------------------------------------------------------------------------
alter table public.messages
  add column if not exists seller_offer jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'messages_seller_offer_shape_check'
  ) then
    alter table public.messages
      add constraint messages_seller_offer_shape_check
      check (seller_offer is null or jsonb_typeof(seller_offer) = 'object');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4) Tablolar (yalnızca security definer fonksiyonlardan erişilir)
-- ---------------------------------------------------------------------------
create table if not exists public.sellers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  official_kind text not null unique references public.official_accounts(kind) on update cascade,
  slug text not null unique check (slug ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  title_label text not null default 'Yetkili Satıcı',
  badge_code text,
  active boolean not null default true,
  promo_enabled boolean not null default true,
  welcome_body text,
  sort_order integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.seller_members (
  seller_id uuid not null references public.sellers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  added_by uuid,
  created_at timestamptz not null default now(),
  primary key (seller_id, user_id)
);

create table if not exists public.seller_packages (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{3,24}$'),
  name text not null check (char_length(name) between 1 and 60),
  coins integer not null check (coins > 0),
  price_minor integer not null check (price_minor > 0),
  compare_store_code text,
  compare_price_minor integer check (compare_price_minor is null or compare_price_minor > 0),
  badge text,
  active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (seller_id, code)
);

create table if not exists public.seller_payment_methods (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  method text not null check (method in ('card', 'crypto', 'bank_transfer')),
  title text not null check (char_length(title) between 1 and 60),
  instructions text,
  details jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (seller_id, method)
);

create table if not exists public.seller_orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity (start with 1001) unique,
  seller_id uuid not null references public.sellers(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  package_id uuid references public.seller_packages(id) on delete set null,
  package_code text,
  package_name text not null,
  coins integer not null check (coins > 0),
  price_minor integer not null check (price_minor > 0),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  payment_method text not null check (payment_method in ('card', 'crypto', 'bank_transfer')),
  payment_title text not null,
  payment_instructions text,
  payment_details jsonb not null default '{}'::jsonb,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'receipt_sent', 'completed', 'cancelled')),
  receipt_message_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  completed_by uuid,
  cancelled_at timestamptz,
  cancel_reason text,
  note text
);

create index if not exists seller_orders_seller_status_idx
  on public.seller_orders (seller_id, status);
create index if not exists seller_orders_buyer_idx
  on public.seller_orders (buyer_id, created_at desc);
create index if not exists seller_orders_seller_created_idx
  on public.seller_orders (seller_id, created_at desc);

create table if not exists public.seller_message_log (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  target_user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('welcome', 'manual', 'broadcast', 'reply', 'system')),
  template text,
  message_id uuid,
  order_id uuid references public.seller_orders(id) on delete set null,
  sent_by uuid,
  created_at timestamptz not null default now()
);

create unique index if not exists seller_message_log_welcome_uidx
  on public.seller_message_log (seller_id, target_user_id, template)
  where kind = 'welcome';

create index if not exists seller_message_log_seller_target_idx
  on public.seller_message_log (seller_id, target_user_id, kind);

-- Kampanyalar: aynı metin + (isteğe bağlı) kampanya fiyatlı teklif kartı
-- tek seferde bir alıcı kitlesine (tümü / yeni / seçili hesaplar) ve cinsiyet
-- süzgeciyle (tümü / kadın / erkek) kuyruğa alınır. Metin ve kart anlık
-- görüntüsü kampanyada saklanır; kuyruk satırları kampanyaya bağlıdır.
create table if not exists public.seller_campaigns (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  offer jsonb not null default '{}'::jsonb
    check (jsonb_typeof(offer) = 'object'),
  audience text not null default 'all'
    check (audience in ('all', 'new', 'selected')),
  gender text not null default 'all'
    check (gender in ('all', 'female', 'male')),
  recipient_count integer not null default 0,
  reason text,
  created_by uuid,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);

create index if not exists seller_campaigns_seller_idx
  on public.seller_campaigns (seller_id, created_at desc);

create table if not exists public.seller_broadcast_queue (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.seller_campaigns(id) on delete cascade,
  seller_id uuid not null references public.sellers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'sent', 'skipped', 'failed')),
  error text,
  message_id uuid,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (campaign_id, user_id)
);

create index if not exists seller_broadcast_queue_queued_idx
  on public.seller_broadcast_queue (status, id);

alter table public.sellers enable row level security;
alter table public.seller_members enable row level security;
alter table public.seller_packages enable row level security;
alter table public.seller_payment_methods enable row level security;
alter table public.seller_orders enable row level security;
alter table public.seller_message_log enable row level security;
alter table public.seller_campaigns enable row level security;
alter table public.seller_broadcast_queue enable row level security;

revoke all on public.sellers from public, anon, authenticated;
revoke all on public.seller_members from public, anon, authenticated;
revoke all on public.seller_packages from public, anon, authenticated;
revoke all on public.seller_payment_methods from public, anon, authenticated;
revoke all on public.seller_orders from public, anon, authenticated;
revoke all on public.seller_message_log from public, anon, authenticated;
revoke all on public.seller_campaigns from public, anon, authenticated;
revoke all on public.seller_broadcast_queue from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Mesaj JSON'u: seller_offer alanı eklenir (canlı tanımla birebir aynı,
--    yalnızca 'seller_offer' satırı eklendi).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.messaging_message_json(p_message_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'id', m.id,
    'conversation_id', m.conversation_id,
    'sender_id', m.sender_id,
    'client_id', m.client_id,
    'body', case when m.deleted_for_all then null else m.body end,
    'kind', m.kind,
    'reply_to_id', m.reply_to_id,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', m.deleted_for_all,
    'created_at', m.created_at,
    'gift', case when m.deleted_for_all then null else m.gift end,
    'call', case when m.deleted_for_all then null else m.call end,
    'seller_offer', case when m.deleted_for_all then null else m.seller_offer end,
    -- Oda alanları (DM'de null/boş gelir; istemci dalı buna göre açılır).
    'mentions', case when m.deleted_for_all then null else m.mentions end,
    'read_count', m.read_count,
    'pinned_at', m.pinned_at,
    'forwarded_from', m.forwarded_from,
    'sent_as_agency', m.sent_as_agency,
    'sent_by_person', m.sent_by_person,
    'as_agency', case
      when m.sent_as_agency is null then null
      else jsonb_build_object(
        'id', ag.id,
        'name', ag.name,
        'slug', ag.slug,
        'logo_url', case when ag.logo_url like 'https://%' then ag.logo_url else null end,
        'username', ap.username,
        'by_person', case
          when pp.id is null then null
          else jsonb_build_object('id', pp.id, 'username', pp.username, 'first_name', pp.first_name)
        end
      )
    end,
    'sender', jsonb_build_object(
      'id', m.sender_id,
      'username', coalesce(p.username, 'deleted-user'),
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'position', a.position,
        'metadata', a.metadata
      ) order by a.position, a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb) end,
    'reactions', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb) end,
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rc.user_id,
        'delivered_at', rc.delivered_at,
        'read_at', rc.read_at
      ))
      from public.message_receipts rc
      where rc.message_id = m.id
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_object_agg(t.language, t.body)
      from public.message_translations t
      where t.message_id = m.id
        and t.user_id = (select auth.uid())
    ), '{}'::jsonb)
  )
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  left join public.agencies ag on ag.id = m.sent_as_agency
  left join public.profiles ap on ap.id = ag.agency_user_id
  left join public.profiles pp on pp.id = m.sent_by_person
  where m.id = p_message_id
    and (
      (select auth.uid()) is null
      or exists (
        select 1
        from public.conversation_participants cp
        where cp.conversation_id = m.conversation_id
          and cp.user_id = (select auth.uid())
      )
    );
$function$;

-- ---------------------------------------------------------------------------
-- 6) İç yardımcılar
-- ---------------------------------------------------------------------------

-- Ödeme yöntemi detaylarını ("IBAN: TR..." gibi) satır satır metne çevirir.
create or replace function public.seller_format_details(p_details jsonb)
returns text
language sql
immutable
security definer
set search_path = public, pg_temp
as $$
  select nullif(
    string_agg(kv.key || ': ' || btrim(kv.value), E'\n' order by kv.key),
    ''
  )
  from jsonb_each_text(
    case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end
  ) as kv
  where nullif(btrim(kv.value), '') is not null;
$$;

-- Teklif kartı yükü. Fiyatlar USD kuruş cinsindendir; mağaza karşılaştırması
-- coin_packages.price_minor'dan (veya pakete özel karşılaştırma fiyatından)
-- gelir. İstemci yerel para birimine çevirir.
--
-- p_packages null ise tüm aktif paketler normal fiyatıyla listelenir. Doluysa
-- yalnızca verilen paketler, verilen kampanya fiyatıyla (indirim ya da zam)
-- listelenir: [{ "id": "<paket uuid>", "price_usd_minor": 599 }, ...].
-- Paket adı, coin miktarı, rozeti, mağaza karşılaştırması ve ödeme yöntemleri
-- her zaman veritabanından okunur; dışarıdan yalnızca paket kimliği + fiyat
-- kabul edilir.
create or replace function public.seller_custom_offer_json(
  p_seller_id uuid,
  p_packages jsonb default null
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
        'coins', sp.coins,
        'price_usd_minor', coalesce(ov.price_minor, sp.price_minor),
        'store_usd_minor', coalesce(sp.compare_price_minor, cp.price_minor),
        'store_coins', cp.total_coins,
        'badge', sp.badge
      ) order by sp.sort_order, sp.coins)
      from public.seller_packages sp
      left join public.coin_packages cp on cp.code = sp.compare_store_code
      left join (
        select x.package_id, max(x.price_minor) as price_minor
        from (
          select
            case
              when (e ->> 'id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                then (e ->> 'id')::uuid
            end as package_id,
            case
              when (e ->> 'price_usd_minor') ~ '^[0-9]{1,9}$'
                then (e ->> 'price_usd_minor')::integer
            end as price_minor
          from jsonb_array_elements(
            case when jsonb_typeof(p_packages) = 'array' then p_packages else '[]'::jsonb end
          ) e
        ) x
        where x.package_id is not null
          and x.price_minor between 1 and 100000000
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
$$;

-- Güncel (kampanyasız) teklif kartı yükü.
create or replace function public.seller_offer_json(p_seller_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.seller_custom_offer_json(p_seller_id, null);
$$;

-- Sipariş kartı yükü (sohbet içinde mesajın seller_offer alanında taşınır).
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
    'cancel_reason', o.cancel_reason
  )
  from public.seller_orders o
  where o.id = p_order_id;
$$;

-- Ortak gönderim: satıcı hesabı adına sohbeti açar, mesajı ve makbuzları
-- yazar, sohbet önizlemesini günceller. Yalnızca sunucu içinden çağrılır.
create or replace function public.seller_deliver(
  p_seller_id uuid,
  p_target uuid,
  p_body text,
  p_kind text default 'manual',
  p_template text default null,
  p_offer jsonb default null,
  p_order_id uuid default null,
  p_sent_by uuid default null,
  p_dedupe boolean default false
)
returns table (delivered_message_id uuid, delivered_conversation_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_seller public.sellers;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_kind text := coalesce(nullif(btrim(coalesce(p_kind, '')), ''), 'manual');
  v_template text := coalesce(nullif(btrim(coalesce(p_template, '')), ''), v_kind);
  v_pair_key text;
  v_conv uuid;
  v_msg uuid;
  v_log uuid;
begin
  if p_seller_id is null or p_target is null then
    return;
  end if;

  select * into v_seller from public.sellers s where s.id = p_seller_id;
  if not found or p_target = v_seller.user_id then
    return;
  end if;

  if v_kind not in ('welcome', 'manual', 'broadcast', 'reply', 'system') then
    return;
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    return;
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = p_target and b.blocked_id = v_seller.user_id)
       or (b.blocker_id = v_seller.user_id and b.blocked_id = p_target)
  ) then
    return;
  end if;

  -- Karşılama tekillik kaydı: aynı satıcıdan ikinci karşılama yazılmaz.
  if p_dedupe then
    insert into public.seller_message_log (seller_id, target_user_id, kind, template)
    values (p_seller_id, p_target, 'welcome', v_template)
    on conflict (seller_id, target_user_id, template) where kind = 'welcome' do nothing
    returning id into v_log;

    if v_log is null then
      return;
    end if;
  else
    insert into public.seller_message_log (
      seller_id, target_user_id, kind, template, order_id, sent_by
    )
    values (p_seller_id, p_target, v_kind, v_template, p_order_id, p_sent_by)
    returning id into v_log;
  end if;

  v_pair_key := least(p_target::text, v_seller.user_id::text)
                || ':'
                || greatest(p_target::text, v_seller.user_id::text);

  insert into public.conversations (pair_key, created_by)
  values (v_pair_key, v_seller.user_id)
  on conflict (pair_key) do update
    set updated_at = now()
  returning id into v_conv;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv, v_seller.user_id),
         (v_conv, p_target)
  on conflict do nothing;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, created_at, seller_offer
  )
  values (
    v_conv, v_seller.user_id, gen_random_uuid(), v_body, 'text', now(), p_offer
  )
  returning id into v_msg;

  insert into public.message_receipts (message_id, user_id)
  values (v_msg, v_seller.user_id),
         (v_msg, p_target)
  on conflict do nothing;

  update public.message_receipts
     set delivered_at = coalesce(delivered_at, now()),
         read_at = coalesce(read_at, now())
   where message_id = v_msg
     and user_id = v_seller.user_id;

  update public.conversations
     set last_message_at = (
           select created_at from public.messages where id = v_msg
         ),
         last_message_preview = left(regexp_replace(v_body, '\s+', ' ', 'g'), 140),
         last_message_kind = 'text'
   where id = v_conv;

  update public.seller_message_log
     set message_id = v_msg
   where id = v_log;

  return query select v_msg, v_conv;
end;
$$;

-- Satıcı ekibindeki aktif yetkililere bildirim + push kuydu yazar.
create or replace function public.seller_notify_members(
  p_seller_id uuid,
  p_event text,
  p_title_tr text,
  p_title_en text,
  p_body_tr text,
  p_body_en text,
  p_deep_link text,
  p_entity_type text,
  p_entity_id uuid,
  p_subject_id uuid,
  p_extra jsonb default '{}'::jsonb,
  p_exclude uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member record;
  v_title text;
  v_body text;
  v_dedupe text;
begin
  if p_deep_link is null or p_deep_link not like '/admin%' then
    return;
  end if;

  v_dedupe := p_event || ':' || coalesce(p_entity_id::text, p_subject_id::text, '');

  for v_member in
    select sm.user_id, coalesce(nullif(pp.language, ''), 'tr') as language
    from public.seller_members sm
    join public.admin_members am on am.user_id = sm.user_id and am.active
    left join public.profiles_private pp on pp.user_id = sm.user_id
    where sm.seller_id = p_seller_id
      and (p_exclude is null or sm.user_id <> p_exclude)
    order by sm.user_id
  loop
    if not public.notifications_enabled(v_member.user_id, 'admin_alert') then
      continue;
    end if;

    if exists (
      select 1 from public.notifications n
       where n.user_id = v_member.user_id
         and n.kind = 'system'
         and n.data ->> 'source' = 'admin_alert'
         and n.data ->> 'dedupe_key' = v_dedupe
    ) then
      continue;
    end if;

    if v_member.language = 'tr' then
      v_title := p_title_tr;
      v_body := p_body_tr;
    else
      v_title := p_title_en;
      v_body := p_body_en;
    end if;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      v_member.user_id,
      'system',
      p_subject_id,
      p_entity_type,
      p_entity_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', p_event,
        'title', v_title,
        'body', v_body,
        'deep_link', p_deep_link,
        'dedupe_key', v_dedupe,
        'user_id', p_subject_id::text,
        'entity_id', p_entity_id::text,
        'seller_id', p_seller_id::text
      ) || coalesce(p_extra, '{}'::jsonb)
    );

    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_member.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_member.user_id,
        'admin_alert',
        'admin_alert:' || v_dedupe || ':' || v_member.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', p_deep_link,
            'type', 'admin_alert',
            'event', p_event,
            'user_id', p_subject_id::text,
            'seller_id', p_seller_id::text
          ) || coalesce(p_extra, '{}'::jsonb)
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;
end;
$$;

-- Satıcı işlemleri yetki kapısı:
--   * p_manage = true  -> sellers.manage gerekir.
--   * p_manage = false -> sellers.manage olan herkes ya da sellers.reply
--     iznine sahip VE o satıcının ekibinde (seller_members) olan yetkili.
create or replace function public.seller_operator_require(
  p_seller_id uuid,
  p_manage boolean default false
)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if p_seller_id is null
     or not exists (select 1 from public.sellers s where s.id = p_seller_id) then
    raise exception 'seller_not_found' using errcode = 'P0002';
  end if;

  if p_manage then
    perform public.admin_require('sellers.manage');
    return;
  end if;

  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if public.admin_has_permission('sellers.manage') then
    return;
  end if;

  perform public.admin_require('sellers.reply');

  if not exists (
    select 1
    from public.seller_members sm
    join public.admin_members am on am.user_id = sm.user_id and am.active
    where sm.seller_id = p_seller_id
      and sm.user_id = v_uid
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

-- Kampanya alıcı uygunluğu: aktif, onboarding'i tamamlamış, satıcı hesabı,
-- resmî hesap veya ajans kimliği olmayan üye.
create or replace function public.seller_audience_ok(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where p.id = p_user_id
      and pp.status = 'active'
      and pp.onboarding_completed
      and not exists (select 1 from public.sellers s where s.user_id = p.id)
      and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
      and not public.account_is_agency_identity(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and not public.account_is_agency_personal_subaccount(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
  );
$$;

-- Kampanya kuyruğu: bir metin + (isteğe bağlı) kampanya fiyatlı teklif kartı
-- anlık görüntüsünü, seçilen kitleye ve cinsiyet süzgecine göre kuyruğa alır.
--   p_offer: null -> güncel satıcı teklif kartı; doluysa yalnızca
--            {"packages":[{"id":"<paket uuid>","price_usd_minor":599}, ...]}
--            biçiminde paket kimliği + kampanya fiyatı kabul edilir; diğer
--            alanlar (ad, coin, mağaza fiyatı, yöntemler) sunucudan gelir.
--   p_audience: 'all' (tüm kayıtlı hesaplar), 'new' (bu satıcıdan hiç
--            tanıtım/kampanya almamış), 'selected' (p_user_ids içindekiler).
--   p_gender: 'all' | 'female' | 'male' (profiles.gender).
-- Yalnızca sunucu içinden çağrılır (admin_seller_campaign_send, seed).
create or replace function public.seller_campaign_enqueue(
  p_seller_id uuid,
  p_body text,
  p_offer jsonb default null,
  p_audience text default 'all',
  p_gender text default 'all',
  p_user_ids uuid[] default null,
  p_sent_by uuid default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_audience text := coalesce(nullif(btrim(coalesce(p_audience, '')), ''), 'all');
  v_gender text := coalesce(nullif(btrim(coalesce(p_gender, '')), ''), 'all');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_ids uuid[];
  v_offer jsonb;
  v_campaign_id uuid;
  v_queued integer := 0;
begin
  if not exists (
    select 1 from public.sellers s where s.id = p_seller_id and s.active
  ) then
    if exists (select 1 from public.sellers s where s.id = p_seller_id) then
      raise exception 'seller_inactive' using errcode = 'P0001';
    end if;
    raise exception 'seller_not_found' using errcode = 'P0002';
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  if v_audience not in ('all', 'new', 'selected') then
    raise exception 'invalid_audience' using errcode = '22023';
  end if;

  if v_gender not in ('all', 'female', 'male') then
    raise exception 'invalid_gender' using errcode = '22023';
  end if;

  if v_audience = 'selected' then
    select array_agg(distinct x)
      into v_ids
      from unnest(coalesce(p_user_ids, '{}'::uuid[])) as x
     where x is not null;

    if v_ids is null or cardinality(v_ids) = 0 then
      raise exception 'no_recipients' using errcode = '22023';
    end if;

    if cardinality(v_ids) > 2000 then
      raise exception 'too_many_recipients' using errcode = '22023';
    end if;
  end if;

  if p_offer is null then
    v_offer := public.seller_offer_json(p_seller_id);
  else
    if jsonb_typeof(p_offer) <> 'object'
       or jsonb_typeof(p_offer -> 'packages') is distinct from 'array' then
      raise exception 'invalid_offer' using errcode = '22023';
    end if;

    if jsonb_array_length(p_offer -> 'packages') not between 1 and 20 then
      raise exception 'invalid_offer' using errcode = '22023';
    end if;

    v_offer := public.seller_custom_offer_json(p_seller_id, p_offer -> 'packages');
  end if;

  if v_offer is null then
    raise exception 'invalid_offer' using errcode = '22023';
  end if;

  if coalesce(jsonb_array_length(case when jsonb_typeof(v_offer -> 'packages') = 'array'
                                       then v_offer -> 'packages' else '[]'::jsonb end), 0) = 0
     or coalesce(jsonb_array_length(case when jsonb_typeof(v_offer -> 'methods') = 'array'
                                          then v_offer -> 'methods' else '[]'::jsonb end), 0) = 0 then
    raise exception 'invalid_offer' using errcode = '22023';
  end if;

  insert into public.seller_campaigns (
    seller_id, body, offer, audience, gender, reason, created_by
  )
  values (
    p_seller_id, v_body, v_offer, v_audience, v_gender,
    nullif(btrim(coalesce(p_reason, '')), ''), p_sent_by
  )
  returning id into v_campaign_id;

  insert into public.seller_broadcast_queue (campaign_id, seller_id, user_id)
  select v_campaign_id, p_seller_id, p.id
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where pp.status = 'active'
    and pp.onboarding_completed
    and not exists (select 1 from public.sellers s where s.user_id = p.id)
    and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
    and not public.account_is_agency_identity(
      p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
    )
    and not public.account_is_agency_personal_subaccount(
      p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
    )
    and (v_gender = 'all' or p.gender = v_gender)
    and (
      case v_audience
        when 'selected' then p.id = any(v_ids)
        when 'new' then not exists (
          select 1 from public.seller_message_log l
          where l.seller_id = p_seller_id
            and l.target_user_id = p.id
            and l.kind in ('welcome', 'broadcast')
        )
        else true
      end
    )
  on conflict (campaign_id, user_id) do nothing;

  get diagnostics v_queued = row_count;

  if v_queued = 0 then
    raise exception 'no_recipients' using errcode = 'P0001';
  end if;

  update public.seller_campaigns
     set recipient_count = v_queued
   where id = v_campaign_id;

  return jsonb_build_object(
    'campaign_id', v_campaign_id,
    'queued', v_queued,
    'audience', v_audience,
    'gender', v_gender
  );
end;
$$;

-- Kuyruktan parça gönderimi. Cron işi her dakika çağırır; admin paneli de
-- "şimdi gönder" için çağırabilir. Metin ve teklif kartı kampanyadaki anlık
-- görüntüden okunur (kampanya fiyatları sonradan değişse bile kuyruktakiler
-- gönderildikleri andaki kampanya fiyatıyla gider). Yalnızca satıcının
-- aktifliği ve kampanyanın iptal edilmemiş olması gerekir.
create or replace function public.seller_broadcast_run(
  p_batch integer default 500,
  p_seller_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_sent integer := 0;
  v_skipped integer := 0;
  v_failed integer := 0;
  v_batch integer := least(greatest(coalesce(p_batch, 500), 1), 2000);
  v_cached_id uuid;
  v_ok boolean := false;
  v_s_user uuid;
  v_s_name text;
  v_c_body text;
  v_c_offer jsonb;
  v_c_by uuid;
  v_name text;
  v_body text;
  v_delivered record;
begin
  for v_row in
    select q.id as queue_id, q.campaign_id, q.seller_id, q.user_id
    from public.seller_broadcast_queue q
    where q.status = 'queued'
      and (p_seller_id is null or q.seller_id = p_seller_id)
    order by q.id
    limit v_batch
    for update of q skip locked
  loop
    begin
      if v_cached_id is distinct from v_row.campaign_id then
        v_cached_id := v_row.campaign_id;
        v_ok := false;
        v_c_offer := null;
        v_c_body := null;
        v_c_by := null;
        select s.user_id, s.display_name, c.body, c.offer, c.created_by
          into v_s_user, v_s_name, v_c_body, v_c_offer, v_c_by
          from public.seller_campaigns c
          join public.sellers s on s.id = c.seller_id
         where c.id = v_row.campaign_id
           and c.seller_id = v_row.seller_id
           and s.active
           and c.cancelled_at is null;
        if found then
          v_ok := true;
        end if;
      end if;

      if not v_ok then
        update public.seller_broadcast_queue
           set status = 'skipped', error = 'campaign_inactive', sent_at = now()
         where id = v_row.queue_id;
        v_skipped := v_skipped + 1;
        continue;
      end if;

      select p.first_name into v_name from public.profiles p where p.id = v_row.user_id;
      v_name := coalesce(nullif(btrim(coalesce(v_name, '')), ''), 'there');
      v_body := trim(replace(replace(coalesce(v_c_body, ''), '{name}', v_name), '{seller}', v_s_name));

      if char_length(v_body) = 0 or char_length(v_body) > 4000 then
        update public.seller_broadcast_queue
           set status = 'skipped', error = 'invalid_body', sent_at = now()
         where id = v_row.queue_id;
        v_skipped := v_skipped + 1;
        continue;
      end if;

      select * into v_delivered
      from public.seller_deliver(
        v_row.seller_id, v_row.user_id, v_body, 'broadcast', 'promo',
        v_c_offer, null, coalesce(v_c_by, v_s_user), false
      );

      if v_delivered.delivered_message_id is null then
        update public.seller_broadcast_queue
           set status = 'skipped', error = 'not_delivered', sent_at = now()
         where id = v_row.queue_id;
        v_skipped := v_skipped + 1;
      else
        update public.seller_broadcast_queue
           set status = 'sent',
               sent_at = now(),
               message_id = v_delivered.delivered_message_id,
               error = null
         where id = v_row.queue_id;
        v_sent := v_sent + 1;
      end if;
    exception when others then
      update public.seller_broadcast_queue
         set status = 'failed', error = left(sqlerrm, 240), sent_at = now()
       where id = v_row.queue_id;
      v_failed := v_failed + 1;
    end;
  end loop;

  return jsonb_build_object('sent', v_sent, 'skipped', v_skipped, 'failed', v_failed);
end;
$$;

-- Yeni kayıt olan (onboarding'i tamamlayan) üyeye tüm aktif satıcıların
-- İngilizce tanıtım mesajını + teklif kartını yazar. Her satıcı için tektir.
create or replace function public.seller_onboarding_welcome(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_first text;
  v_status public.account_status;
  v_name text;
  v_seller record;
  v_body text;
  v_delivered record;
  v_count integer := 0;
begin
  if p_user_id is null then
    return 0;
  end if;

  select p.first_name, pp.status
    into v_first, v_status
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = p_user_id;

  if not found or v_status <> 'active' then
    return 0;
  end if;

  -- Satıcı hesapları, resmî hesaplar, ajans kimliği ve ajans alt hesapları hariç.
  if exists (select 1 from public.sellers s where s.user_id = p_user_id) then
    return 0;
  end if;
  if exists (select 1 from public.official_accounts oa where oa.user_id = p_user_id) then
    return 0;
  end if;
  if public.account_is_agency_identity(
       p_user_id, (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)
     ) then
    return 0;
  end if;
  if public.account_is_agency_personal_subaccount(
       p_user_id, (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)
     ) then
    return 0;
  end if;

  v_name := coalesce(nullif(btrim(coalesce(v_first, '')), ''), 'there');

  for v_seller in
    select s.id, s.user_id, s.display_name, s.welcome_body
    from public.sellers s
    where s.active
      and s.promo_enabled
      and s.welcome_body is not null
    order by s.sort_order, s.created_at
  loop
    v_body := trim(replace(replace(v_seller.welcome_body, '{name}', v_name), '{seller}', v_seller.display_name));

    if char_length(v_body) = 0 or char_length(v_body) > 4000 then
      continue;
    end if;

    select * into v_delivered
    from public.seller_deliver(
      v_seller.id, p_user_id, v_body, 'welcome', 'promo',
      public.seller_offer_json(v_seller.id), null, v_seller.user_id, true
    );

    if v_delivered.delivered_message_id is null then
      continue;
    end if;

    v_count := v_count + 1;

    if public.notifications_enabled(p_user_id, 'system') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        p_user_id,
        'system',
        v_seller.user_id,
        'seller_welcome',
        v_seller.id,
        jsonb_build_object(
          'source', 'seller_welcome',
          'seller_id', v_seller.id::text,
          'title', v_seller.display_name,
          'body', left(v_body, 180),
          'deep_link', '/chat/' || v_delivered.delivered_conversation_id::text,
          'conversation_id', v_delivered.delivered_conversation_id::text,
          'message_id', v_delivered.delivered_message_id::text
        )
      );
    end if;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7) İstemci RPC'leri
-- ---------------------------------------------------------------------------

-- Aktif satıcıların herkese açık listesi (cüzdan ekranındaki kart için).
create or replace function public.seller_public_list()
returns table (
  id uuid,
  user_id uuid,
  display_name text,
  title_label text,
  username text,
  avatar_url text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id, s.user_id, s.display_name, s.title_label, p.username, p.avatar_url
  from public.sellers s
  join public.profiles p on p.id = s.user_id
  join public.profiles_private pp on pp.user_id = s.user_id and pp.status = 'active'
  where s.active
  order by s.sort_order, s.created_at;
$$;

-- Kullanıcının satıcı sohbetinde paket + ödeme yöntemi seçerek sipariş
-- açması. Sipariş kartı satıcı hesabından sohbete düşer ve satıcı ekibine
-- bildirim gider.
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

  v_details := public.seller_format_details(v_order.payment_details);
  if v_details is not null then
    v_body := v_body || E'\n' || v_details;
  end if;

  v_body := v_body || E'\n\n'
    || 'Please complete the payment, then send your payment receipt (photo or screenshot) in this chat. Your coins are loaded once the receipt is verified.';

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
-- 8) Admin RPC'leri
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_sellers()
returns table (
  id uuid,
  user_id uuid,
  slug text,
  official_kind text,
  display_name text,
  title_label text,
  username text,
  avatar_url text,
  active boolean,
  promo_enabled boolean,
  created_at timestamptz,
  member_count integer,
  package_count integer,
  promo_sent integer,
  open_orders integer,
  completed_orders integer,
  revenue_usd_minor bigint,
  queue_pending integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('sellers.view');

  return query
  select
    s.id,
    s.user_id,
    s.slug,
    s.official_kind,
    s.display_name,
    s.title_label,
    p.username,
    p.avatar_url,
    s.active,
    s.promo_enabled,
    s.created_at,
    (select count(*)::integer from public.seller_members m where m.seller_id = s.id),
    (select count(*)::integer from public.seller_packages sp where sp.seller_id = s.id and sp.active),
    (select count(*)::integer from public.seller_message_log l where l.seller_id = s.id and l.kind in ('welcome', 'broadcast')),
    (select count(*)::integer from public.seller_orders o where o.seller_id = s.id and o.status in ('awaiting_payment', 'receipt_sent')),
    (select count(*)::integer from public.seller_orders o where o.seller_id = s.id and o.status = 'completed'),
    (select coalesce(sum(o.price_minor), 0)::bigint from public.seller_orders o where o.seller_id = s.id and o.status = 'completed'),
    (select count(*)::integer from public.seller_broadcast_queue q where q.seller_id = s.id and q.status = 'queued')
  from public.sellers s
  join public.profiles p on p.id = s.user_id
  order by s.active desc, s.sort_order, s.created_at;
end;
$$;

create or replace function public.admin_seller_detail(p_seller_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select jsonb_build_object(
    'seller', jsonb_build_object(
      'id', s.id,
      'user_id', s.user_id,
      'slug', s.slug,
      'official_kind', s.official_kind,
      'display_name', s.display_name,
      'title_label', s.title_label,
      'badge_code', s.badge_code,
      'active', s.active,
      'promo_enabled', s.promo_enabled,
      'welcome_body', s.welcome_body,
      'sort_order', s.sort_order,
      'created_at', s.created_at,
      'updated_at', s.updated_at,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'identity_verified', p.identity_verified
    ),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', sm.user_id,
        'username', mp.username,
        'display_name', coalesce(nullif(am.display_name, ''), mp.first_name),
        'first_name', mp.first_name,
        'last_name', mp.last_name,
        'avatar_url', mp.avatar_url,
        'role', am.role::text,
        'active', am.active,
        'added_at', sm.created_at
      ) order by sm.created_at, sm.user_id)
      from public.seller_members sm
      left join public.admin_members am on am.user_id = sm.user_id
      left join public.profiles mp on mp.id = sm.user_id
      where sm.seller_id = s.id
    ), '[]'::jsonb),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sp.id,
        'code', sp.code,
        'name', sp.name,
        'coins', sp.coins,
        'price_minor', sp.price_minor,
        'compare_store_code', sp.compare_store_code,
        'compare_price_minor', sp.compare_price_minor,
        'store_price_minor', coalesce(sp.compare_price_minor, cp.price_minor),
        'store_coins', cp.total_coins,
        'store_name', cp.name,
        'badge', sp.badge,
        'active', sp.active,
        'sort_order', sp.sort_order
      ) order by sp.sort_order, sp.coins)
      from public.seller_packages sp
      left join public.coin_packages cp on cp.code = sp.compare_store_code
      where sp.seller_id = s.id
    ), '[]'::jsonb),
    'methods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'method', m.method,
        'title', m.title,
        'instructions', m.instructions,
        'details', m.details,
        'active', m.active,
        'sort_order', m.sort_order
      ) order by m.sort_order, m.created_at)
      from public.seller_payment_methods m
      where m.seller_id = s.id
    ), '[]'::jsonb),
    'stats', jsonb_build_object(
      'welcome_sent', (select count(*)::integer from public.seller_message_log l where l.seller_id = s.id and l.kind = 'welcome'),
      'broadcast_sent', (select count(*)::integer from public.seller_message_log l where l.seller_id = s.id and l.kind = 'broadcast'),
      'manual_sent', (select count(*)::integer from public.seller_message_log l where l.seller_id = s.id and l.kind = 'manual'),
      'reply_sent', (select count(*)::integer from public.seller_message_log l where l.seller_id = s.id and l.kind = 'reply'),
      'system_sent', (select count(*)::integer from public.seller_message_log l where l.seller_id = s.id and l.kind = 'system'),
      'total_sent', (select count(*)::integer from public.seller_message_log l where l.seller_id = s.id),
      'queue_pending', (select count(*)::integer from public.seller_broadcast_queue q where q.seller_id = s.id and q.status = 'queued'),
      'queue_sent', (select count(*)::integer from public.seller_broadcast_queue q where q.seller_id = s.id and q.status = 'sent'),
      'queue_skipped', (select count(*)::integer from public.seller_broadcast_queue q where q.seller_id = s.id and q.status = 'skipped'),
      'queue_failed', (select count(*)::integer from public.seller_broadcast_queue q where q.seller_id = s.id and q.status = 'failed'),
      'orders_open', (select count(*)::integer from public.seller_orders o where o.seller_id = s.id and o.status in ('awaiting_payment', 'receipt_sent')),
      'orders_completed', (select count(*)::integer from public.seller_orders o where o.seller_id = s.id and o.status = 'completed'),
      'orders_cancelled', (select count(*)::integer from public.seller_orders o where o.seller_id = s.id and o.status = 'cancelled'),
      'revenue_usd_minor', (select coalesce(sum(o.price_minor), 0)::bigint from public.seller_orders o where o.seller_id = s.id and o.status = 'completed')
    )
  )
  into v_result
  from public.sellers s
  join public.profiles p on p.id = s.user_id
  where s.id = p_seller_id;

  return coalesce(v_result, '{}'::jsonb);
end;
$$;

-- Yeni satıcı hesabı: auth kullanıcısı + profil + resmî hesap kimliği + rozet
-- + satıcı kaydı + varsayılan 3 paket ve 3 ödeme yöntemi.
create or replace function public.admin_seller_create(
  p_display_name text,
  p_username text,
  p_title_label text default null,
  p_welcome_body text default null,
  p_member_ids uuid[] default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_username text := lower(nullif(btrim(coalesce(p_username, '')), ''));
  v_title text := coalesce(nullif(btrim(coalesce(p_title_label, '')), ''), 'Yetkili Satıcı');
  v_welcome text := coalesce(
    nullif(btrim(coalesce(p_welcome_body, '')), ''),
    'Hello {name}! I am {seller}, the authorized coin seller of the Sigo platform.'
      || E'\n\nCoins in the app store are a bit more expensive because of platform fees. '
      || 'At {seller} you can buy bulk coin packages directly, much cheaper than the store — '
      || 'and you choose how to pay: Card, Crypto or Bank Transfer.'
      || E'\n\nPick a package below and choose how to pay: Card or Crypto opens a secure payment link right here in the chat and your coins are added automatically. For Bank Transfer, send your payment receipt in this chat. '
      || 'Your coins are loaded straight to your wallet.'
      || E'\n\nFast, secure and cheaper than the store.'
  );
  v_user uuid := gen_random_uuid();
  v_email text;
  v_kind text;
  v_seller_id uuid;
  v_member uuid;
  v_badge uuid;
  v_reason text := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Satıcı hesabı oluşturuldu');
begin
  perform public.admin_require('sellers.manage');

  if v_name is null or char_length(v_name) > 60 then
    raise exception 'invalid_display_name' using errcode = '22023';
  end if;
  if v_username is null or v_username !~ '^[a-z_][a-z0-9_]{2,23}$' then
    raise exception 'invalid_username' using errcode = '22023';
  end if;
  if char_length(v_title) > 40 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if v_welcome is null or char_length(v_welcome) > 4000 then
    raise exception 'invalid_welcome' using errcode = '22023';
  end if;

  if exists (select 1 from public.profiles p where p.username_lower = v_username) then
    raise exception 'username_taken' using errcode = '23505';
  end if;
  if exists (select 1 from public.sellers s where s.slug = v_username) then
    raise exception 'slug_taken' using errcode = '23505';
  end if;

  v_email := v_username || '@sellers.sigochat.com';
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'username_taken' using errcode = '23505';
  end if;

  select b.id into v_badge from public.name_badges b where b.code = 'seller_title' limit 1;
  if v_badge is null then
    raise exception 'seller_badge_missing' using errcode = 'P0002';
  end if;

  insert into auth.users (
    id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at
  )
  values (
    v_user, v_email, now(),
    jsonb_build_object('provider', 'sigo', 'providers', jsonb_build_array('sigo')),
    '{}'::jsonb, now(), now()
  );

  insert into public.profiles (
    id, username, first_name, last_name, bio, avatar_url, country_code,
    discoverable, identity_verified
  )
  values (
    v_user, v_username, v_name, 'Seller',
    'Authorized coin seller of the Sigo platform · Sigo yetkili satıcısı',
    'https://sigochat.com/assets/apple-touch-icon.png', 'TR',
    false, true
  )
  on conflict (id) do update
    set username = excluded.username,
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        bio = excluded.bio,
        avatar_url = excluded.avatar_url,
        country_code = excluded.country_code,
        discoverable = false,
        identity_verified = true,
        updated_at = now();

  insert into public.profiles_private (
    user_id, birth_date, language, role, status, onboarding_completed
  )
  values (v_user, '1990-01-01'::date, 'en', 'user', 'active', false)
  on conflict (user_id) do update
    set birth_date = excluded.birth_date,
        language = excluded.language,
        role = excluded.role,
        status = 'active',
        onboarding_completed = false,
        updated_at = now();

  delete from public.notifications n
   where n.kind = 'system'
     and n.data ->> 'source' = 'admin_alert'
     and n.data ->> 'event' = 'registered'
     and n.data ->> 'user_id' = v_user::text;

  delete from public.push_queue q
   where q.dedupe_key like 'admin_alert:registered:' || v_user::text || ':%';

  insert into public.user_name_badges (user_id, badge_id, assigned_by, assigned_at)
  values (v_user, v_badge, v_uid, now())
  on conflict (user_id, badge_id) do nothing;

  v_kind := case
    when v_username ~ '^[a-z_]{3,32}$' then v_username
    else 'seller_' || substr(md5(v_user::text), 1, 12)
  end;
  while exists (select 1 from public.official_accounts oa where oa.kind = v_kind) loop
    v_kind := left(v_kind, 24) || '_' || substr(md5(gen_random_uuid()::text), 1, 6);
  end loop;

  insert into public.official_accounts (kind, user_id, display_name)
  values (v_kind, v_user, v_name);

  insert into public.sellers (
    user_id, official_kind, slug, display_name, title_label, badge_code,
    active, promo_enabled, welcome_body, created_by
  )
  values (
    v_user, v_kind, v_username, v_name, v_title, 'seller_title',
    true, true, v_welcome, v_uid
  )
  returning id into v_seller_id;

  insert into public.seller_packages (
    seller_id, code, name, coins, price_minor, compare_store_code, badge, active, sort_order
  )
  values
    (v_seller_id, 'fc_1300', '1,300 Coins', 1300, 749, 'standard', null, true, 1),
    (v_seller_id, 'fc_2500', '2,500 Coins', 2500, 1399, 'popular', 'popular', true, 2),
    (v_seller_id, 'fc_5000', '5,000 Coins', 5000, 2599, 'premium', 'best_value', true, 3);

  insert into public.seller_payment_methods (
    seller_id, method, title, instructions, details, active, sort_order
  )
  values
    (v_seller_id, 'card', 'Card',
     'Pay online by card. Tap the payment button on your order card to open the secure payment page; your coins are added to your wallet automatically once the payment is confirmed.',
     '{}'::jsonb, true, 1),
    (v_seller_id, 'crypto', 'Crypto',
     'Pay with crypto (USDT, BTC or ETH). Tap the payment button on your order card to open the secure payment page; your coins are added to your wallet automatically once the payment is confirmed.',
     '{}'::jsonb, true, 2),
    (v_seller_id, 'bank_transfer', 'Bank Transfer',
     'Pay by bank transfer using the account details below (or the details our team shares in this chat). After the transfer, send a photo or PDF of your receipt here.',
     '{}'::jsonb, true, 3);

  if p_member_ids is not null then
    foreach v_member in array p_member_ids loop
      if v_member is null then
        continue;
      end if;
      if not exists (
        select 1 from public.admin_members am
        where am.user_id = v_member and am.active
      ) then
        raise exception 'member_not_admin' using errcode = '22023';
      end if;

      insert into public.seller_members (seller_id, user_id, added_by)
      values (v_seller_id, v_member, v_uid)
      on conflict do nothing;

      insert into public.admin_member_permissions (user_id, permission, granted_by, granted_at)
      values (v_member, 'sellers.view', v_uid, now()),
             (v_member, 'sellers.reply', v_uid, now()),
             (v_member, 'sellers.orders', v_uid, now())
      on conflict do nothing;
    end loop;
  end if;

  perform public.admin_log(
    'seller.created',
    'sellers',
    v_seller_id::text,
    null,
    jsonb_build_object(
      'user_id', v_user,
      'username', v_username,
      'display_name', v_name,
      'official_kind', v_kind,
      'members', coalesce(array_length(p_member_ids, 1), 0)
    ),
    v_reason
  );

  return jsonb_build_object(
    'seller_id', v_seller_id,
    'user_id', v_user,
    'official_kind', v_kind,
    'username', v_username
  );
end;
$$;

create or replace function public.admin_seller_update(
  p_seller_id uuid,
  p_display_name text default null,
  p_title_label text default null,
  p_active boolean default null,
  p_promo_enabled boolean default null,
  p_welcome_body text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before public.sellers;
  v_after public.sellers;
  v_name text;
  v_title text;
  v_welcome text;
  v_active boolean;
  v_promo boolean;
begin
  perform public.seller_operator_require(p_seller_id, true);

  select * into v_before from public.sellers s where s.id = p_seller_id;

  v_name := coalesce(nullif(btrim(coalesce(p_display_name, '')), ''), v_before.display_name);
  v_title := coalesce(nullif(btrim(coalesce(p_title_label, '')), ''), v_before.title_label);
  v_welcome := coalesce(nullif(btrim(coalesce(p_welcome_body, '')), ''), v_before.welcome_body);
  v_active := coalesce(p_active, v_before.active);
  v_promo := coalesce(p_promo_enabled, v_before.promo_enabled);

  if char_length(v_name) > 60 or char_length(v_title) > 40 then
    raise exception 'invalid_seller' using errcode = '22023';
  end if;
  if v_welcome is not null and char_length(v_welcome) > 4000 then
    raise exception 'invalid_welcome' using errcode = '22023';
  end if;

  update public.sellers
     set display_name = v_name,
         title_label = v_title,
         active = v_active,
         promo_enabled = v_promo,
         welcome_body = v_welcome,
         updated_at = now()
   where id = p_seller_id
  returning * into v_after;

  if v_name <> v_before.display_name then
    update public.profiles
       set first_name = v_name, updated_at = now()
     where id = v_before.user_id;
    update public.official_accounts
       set display_name = v_name
     where kind = v_before.official_kind;
  end if;

  perform public.admin_log(
    'seller.updated',
    'sellers',
    p_seller_id::text,
    jsonb_build_object(
      'display_name', v_before.display_name,
      'title_label', v_before.title_label,
      'active', v_before.active,
      'promo_enabled', v_before.promo_enabled
    ),
    jsonb_build_object(
      'display_name', v_after.display_name,
      'title_label', v_after.title_label,
      'active', v_after.active,
      'promo_enabled', v_after.promo_enabled
    ),
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Satıcı ayarları güncellendi')
  );

  return jsonb_build_object(
    'seller_id', p_seller_id,
    'display_name', v_after.display_name,
    'title_label', v_after.title_label,
    'active', v_after.active,
    'promo_enabled', v_after.promo_enabled
  );
end;
$$;

create or replace function public.admin_seller_add_member(
  p_seller_id uuid,
  p_user_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_username text;
begin
  perform public.seller_operator_require(p_seller_id, true);

  if p_user_id is null or not exists (
    select 1 from public.admin_members am
    where am.user_id = p_user_id and am.active
  ) then
    raise exception 'member_not_admin' using errcode = '22023';
  end if;

  insert into public.seller_members (seller_id, user_id, added_by)
  values (p_seller_id, p_user_id, v_uid)
  on conflict do nothing;

  insert into public.admin_member_permissions (user_id, permission, granted_by, granted_at)
  values (p_user_id, 'sellers.view', v_uid, now()),
         (p_user_id, 'sellers.reply', v_uid, now()),
         (p_user_id, 'sellers.orders', v_uid, now())
  on conflict do nothing;

  select p.username into v_username from public.profiles p where p.id = p_user_id;

  perform public.admin_log(
    'seller_member.added',
    'sellers',
    p_seller_id::text,
    null,
    jsonb_build_object('user_id', p_user_id, 'username', v_username),
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Satıcı ekibine yetkili eklendi')
  );

  return jsonb_build_object('seller_id', p_seller_id, 'user_id', p_user_id, 'username', v_username);
end;
$$;

create or replace function public.admin_seller_remove_member(
  p_seller_id uuid,
  p_user_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text;
begin
  perform public.seller_operator_require(p_seller_id, true);

  if p_user_id is null then
    raise exception 'invalid_member' using errcode = '22023';
  end if;

  delete from public.seller_members sm
   where sm.seller_id = p_seller_id
     and sm.user_id = p_user_id;

  select p.username into v_username from public.profiles p where p.id = p_user_id;

  perform public.admin_log(
    'seller_member.removed',
    'sellers',
    p_seller_id::text,
    jsonb_build_object('user_id', p_user_id, 'username', v_username),
    null,
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Satıcı ekibinden yetkili çıkarıldı')
  );

  return jsonb_build_object('seller_id', p_seller_id, 'user_id', p_user_id, 'removed', true);
end;
$$;

create or replace function public.admin_seller_package_upsert(
  p_seller_id uuid,
  p_package_id uuid default null,
  p_code text default null,
  p_name text default null,
  p_coins integer default null,
  p_price_minor integer default null,
  p_compare_store_code text default null,
  p_compare_price_minor integer default null,
  p_badge text default null,
  p_active boolean default true,
  p_sort_order integer default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old public.seller_packages;
  v_row public.seller_packages;
  v_code text := lower(nullif(btrim(coalesce(p_code, '')), ''));
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_compare text := nullif(btrim(coalesce(p_compare_store_code, '')), '');
  v_badge text := nullif(btrim(coalesce(p_badge, '')), '');
begin
  perform public.seller_operator_require(p_seller_id, true);

  if p_package_id is not null then
    select * into v_old
    from public.seller_packages sp
    where sp.id = p_package_id and sp.seller_id = p_seller_id;
    if not found then
      raise exception 'package_not_found' using errcode = 'P0002';
    end if;
  end if;

  if p_coins is not null and (p_coins <= 0 or p_coins > 100000000) then
    raise exception 'invalid_coins' using errcode = '22023';
  end if;
  if p_price_minor is not null and (p_price_minor <= 0 or p_price_minor > 100000000) then
    raise exception 'invalid_price' using errcode = '22023';
  end if;
  if p_compare_price_minor is not null and (p_compare_price_minor <= 0 or p_compare_price_minor > 100000000) then
    raise exception 'invalid_compare_price' using errcode = '22023';
  end if;
  if v_compare is not null and not exists (select 1 from public.coin_packages cp where cp.code = v_compare) then
    raise exception 'store_package_not_found' using errcode = '22023';
  end if;
  if v_badge is not null and char_length(v_badge) > 30 then
    raise exception 'invalid_badge' using errcode = '22023';
  end if;

  if p_package_id is null then
    if v_code is null or v_code !~ '^[a-z0-9_]{3,24}$' then
      raise exception 'invalid_code' using errcode = '22023';
    end if;
    if v_name is null or char_length(v_name) > 60 then
      raise exception 'invalid_name' using errcode = '22023';
    end if;
    if p_coins is null or p_price_minor is null then
      raise exception 'invalid_package' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.seller_packages sp
      where sp.seller_id = p_seller_id and sp.code = v_code
    ) then
      raise exception 'package_code_taken' using errcode = '23505';
    end if;

    insert into public.seller_packages (
      seller_id, code, name, coins, price_minor, compare_store_code,
      compare_price_minor, badge, active, sort_order
    )
    values (
      p_seller_id, v_code, v_name, p_coins, p_price_minor, v_compare,
      p_compare_price_minor, v_badge, coalesce(p_active, true),
      coalesce(
        p_sort_order,
        (select coalesce(max(sp.sort_order), 0) + 1 from public.seller_packages sp where sp.seller_id = p_seller_id)
      )
    )
    returning * into v_row;
  else
    update public.seller_packages
       set name = coalesce(v_name, v_old.name),
           coins = coalesce(p_coins, v_old.coins),
           price_minor = coalesce(p_price_minor, v_old.price_minor),
           compare_store_code = v_compare,
           compare_price_minor = p_compare_price_minor,
           badge = v_badge,
           active = coalesce(p_active, v_old.active),
           sort_order = coalesce(p_sort_order, v_old.sort_order),
           updated_at = now()
     where id = p_package_id
    returning * into v_row;
  end if;

  perform public.admin_log(
    'seller_package.upserted',
    'sellers',
    p_seller_id::text,
    case when p_package_id is not null then to_jsonb(v_old) else null end,
    jsonb_build_object(
      'package_id', v_row.id,
      'code', v_row.code,
      'name', v_row.name,
      'coins', v_row.coins,
      'price_minor', v_row.price_minor,
      'compare_store_code', v_row.compare_store_code,
      'compare_price_minor', v_row.compare_price_minor,
      'badge', v_row.badge,
      'active', v_row.active,
      'sort_order', v_row.sort_order
    ),
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Satıcı paketi güncellendi')
  );

  return jsonb_build_object(
    'id', v_row.id,
    'seller_id', v_row.seller_id,
    'code', v_row.code,
    'name', v_row.name,
    'coins', v_row.coins,
    'price_minor', v_row.price_minor,
    'compare_store_code', v_row.compare_store_code,
    'compare_price_minor', v_row.compare_price_minor,
    'badge', v_row.badge,
    'active', v_row.active,
    'sort_order', v_row.sort_order
  );
end;
$$;

create or replace function public.admin_seller_payment_method_upsert(
  p_seller_id uuid,
  p_method_id uuid default null,
  p_method text default null,
  p_title text default null,
  p_instructions text default null,
  p_details jsonb default null,
  p_active boolean default true,
  p_sort_order integer default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old public.seller_payment_methods;
  v_row public.seller_payment_methods;
  v_method text := lower(nullif(btrim(coalesce(p_method, '')), ''));
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_instructions text := nullif(btrim(coalesce(p_instructions, '')), '');
  v_details jsonb := case
    when p_details is null then '{}'::jsonb
    when jsonb_typeof(p_details) = 'object' then p_details
    else null
  end;
begin
  perform public.seller_operator_require(p_seller_id, true);

  if p_method_id is not null then
    select * into v_old
    from public.seller_payment_methods m
    where m.id = p_method_id and m.seller_id = p_seller_id;
    if not found then
      raise exception 'payment_method_not_found' using errcode = 'P0002';
    end if;
  end if;

  if v_instructions is not null and char_length(v_instructions) > 2000 then
    raise exception 'invalid_instructions' using errcode = '22023';
  end if;
  if char_length(coalesce(p_details::text, '')) > 4000 then
    raise exception 'invalid_details' using errcode = '22023';
  end if;

  if p_method_id is null then
    if v_method is null or v_method not in ('card', 'crypto', 'bank_transfer') then
      raise exception 'invalid_method' using errcode = '22023';
    end if;
    if v_title is null or char_length(v_title) > 60 then
      raise exception 'invalid_title' using errcode = '22023';
    end if;
    if v_details is null then
      raise exception 'invalid_details' using errcode = '22023';
    end if;
    if exists (
      select 1 from public.seller_payment_methods m
      where m.seller_id = p_seller_id and m.method = v_method
    ) then
      raise exception 'payment_method_taken' using errcode = '23505';
    end if;

    insert into public.seller_payment_methods (
      seller_id, method, title, instructions, details, active, sort_order
    )
    values (
      p_seller_id, v_method, v_title, v_instructions, v_details,
      coalesce(p_active, true),
      coalesce(
        p_sort_order,
        (select coalesce(max(m.sort_order), 0) + 1 from public.seller_payment_methods m where m.seller_id = p_seller_id)
      )
    )
    returning * into v_row;
  else
    if p_details is not null and v_details is null then
      raise exception 'invalid_details' using errcode = '22023';
    end if;
    update public.seller_payment_methods
       set title = coalesce(v_title, v_old.title),
           instructions = coalesce(v_instructions, v_old.instructions),
           details = coalesce(v_details, v_old.details),
           active = coalesce(p_active, v_old.active),
           sort_order = coalesce(p_sort_order, v_old.sort_order),
           updated_at = now()
     where id = p_method_id
    returning * into v_row;
  end if;

  perform public.admin_log(
    'seller_payment_method.upserted',
    'sellers',
    p_seller_id::text,
    case when p_method_id is not null then to_jsonb(v_old) else null end,
    jsonb_build_object(
      'method_id', v_row.id,
      'method', v_row.method,
      'title', v_row.title,
      'active', v_row.active,
      'sort_order', v_row.sort_order
    ),
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Satıcı ödeme yöntemi güncellendi')
  );

  return jsonb_build_object(
    'id', v_row.id,
    'seller_id', v_row.seller_id,
    'method', v_row.method,
    'title', v_row.title,
    'instructions', v_row.instructions,
    'details', v_row.details,
    'active', v_row.active,
    'sort_order', v_row.sort_order
  );
end;
$$;

-- Kampanya gönderimi: mesaj metni + (isteğe bağlı) kampanya fiyatlı teklif
-- kartı, seçilen kitleye ve cinsiyete göre kuyruğa alınır.
--   * Toplu gönderim (tümü / yeni hesaplar) sellers.manage ister.
--   * Seçili hesaplara gönderim satıcı ekibindeki sellers.reply yetkilisine
--     de açıktır (tek tek mesaj gönderme).
create or replace function public.admin_seller_campaign_send(
  p_seller_id uuid,
  p_body text,
  p_offer jsonb default null,
  p_audience text default 'all',
  p_gender text default 'all',
  p_user_ids uuid[] default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_audience text := coalesce(nullif(btrim(coalesce(p_audience, '')), ''), 'all');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_result jsonb;
begin
  perform public.seller_operator_require(p_seller_id, v_audience <> 'selected');

  v_result := public.seller_campaign_enqueue(
    p_seller_id, p_body, p_offer, v_audience, p_gender, p_user_ids,
    (select auth.uid()), v_reason
  );

  perform public.admin_log(
    'seller.campaign_sent',
    'sellers',
    p_seller_id::text,
    null,
    jsonb_build_object(
      'campaign_id', v_result ->> 'campaign_id',
      'audience', v_result ->> 'audience',
      'gender', v_result ->> 'gender',
      'queued', (v_result ->> 'queued')::integer
    ),
    coalesce(v_reason, 'Satıcı kampanyası kuyruğa alındı')
  );

  return v_result;
end;
$$;

-- Kampanya geçmişi: her kampanya için metin, kitle, cinsiyet, kampanya
-- paketleri + fiyatları ve kuyruk durum sayıları.
create or replace function public.admin_seller_campaign_list(
  p_seller_id uuid,
  p_limit integer default 20
)
returns table (
  campaign_id uuid,
  body text,
  audience text,
  gender text,
  recipient_count integer,
  sent integer,
  skipped integer,
  failed integer,
  pending integer,
  cancelled boolean,
  packages jsonb,
  creator_username text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.seller_operator_require(p_seller_id, false);

  return query
  select
    c.id,
    c.body,
    c.audience,
    c.gender,
    c.recipient_count,
    coalesce(q.sent, 0)::integer,
    coalesce(q.skipped, 0)::integer,
    coalesce(q.failed, 0)::integer,
    coalesce(q.pending, 0)::integer,
    c.cancelled_at is not null,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', x.elem ->> 'name',
        'coins', case when (x.elem ->> 'coins') ~ '^[0-9]{1,9}$'
                      then (x.elem ->> 'coins')::integer end,
        'price_usd_minor', case when (x.elem ->> 'price_usd_minor') ~ '^[0-9]{1,9}$'
                                then (x.elem ->> 'price_usd_minor')::integer end,
        'store_usd_minor', case when (x.elem ->> 'store_usd_minor') ~ '^[0-9]{1,9}$'
                                then (x.elem ->> 'store_usd_minor')::integer end
      ) order by x.ord)
      from jsonb_array_elements(
        case when jsonb_typeof(c.offer -> 'packages') = 'array'
             then c.offer -> 'packages' else '[]'::jsonb end
      ) with ordinality as x(elem, ord)
    ), '[]'::jsonb),
    pr.username,
    c.created_at
  from public.seller_campaigns c
  left join public.profiles pr on pr.id = c.created_by
  left join lateral (
    select
      count(*) filter (where q.status = 'sent') as sent,
      count(*) filter (where q.status = 'skipped') as skipped,
      count(*) filter (where q.status = 'failed') as failed,
      count(*) filter (where q.status = 'queued') as pending
    from public.seller_broadcast_queue q
    where q.campaign_id = c.id
  ) q on true
  where c.seller_id = p_seller_id
  order by c.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$$;

-- Kampanyayı iptal eder: kuyrukta bekleyen alıcılar atlanır, kampanya
-- "iptal" işaretlenir. Gönderilmiş mesajlar geri alınmaz.
create or replace function public.admin_seller_campaign_cancel(
  p_seller_id uuid,
  p_campaign_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_campaign public.seller_campaigns;
  v_skipped integer := 0;
begin
  perform public.seller_operator_require(p_seller_id, true);

  select * into v_campaign
  from public.seller_campaigns c
  where c.id = p_campaign_id
    and c.seller_id = p_seller_id
  for update;

  if not found then
    raise exception 'campaign_not_found' using errcode = 'P0002';
  end if;

  update public.seller_broadcast_queue q
     set status = 'skipped', error = 'cancelled', sent_at = now()
   where q.campaign_id = p_campaign_id
     and q.status = 'queued';
  get diagnostics v_skipped = row_count;

  update public.seller_campaigns c
     set cancelled_at = coalesce(c.cancelled_at, now())
   where c.id = p_campaign_id;

  perform public.admin_log(
    'seller.campaign_cancelled',
    'sellers',
    p_seller_id::text,
    null,
    jsonb_build_object('campaign_id', p_campaign_id::text, 'skipped', v_skipped),
    coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Kampanya iptal edildi')
  );

  return jsonb_build_object(
    'campaign_id', p_campaign_id,
    'cancelled', true,
    'skipped', v_skipped
  );
end;
$$;

-- Kampanya besteci için alıcı sayıları: tüm kayıtlı hesaplar ve yeni
-- hesaplar; cinsiyet kırılımıyla (all / new -> total / female / male).
create or replace function public.admin_seller_audience_counts(p_seller_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.seller_operator_require(p_seller_id, false);

  with eligible as (
    select
      p.gender,
      not exists (
        select 1 from public.seller_message_log l
        where l.seller_id = p_seller_id
          and l.target_user_id = p.id
          and l.kind in ('welcome', 'broadcast')
      ) as is_new
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where pp.status = 'active'
      and pp.onboarding_completed
      and not exists (select 1 from public.sellers s where s.user_id = p.id)
      and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
      and not public.account_is_agency_identity(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and not public.account_is_agency_personal_subaccount(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
  )
  select jsonb_build_object(
    'all', jsonb_build_object(
      'total', count(*),
      'female', count(*) filter (where e.gender = 'female'),
      'male', count(*) filter (where e.gender = 'male')
    ),
    'new', jsonb_build_object(
      'total', count(*) filter (where e.is_new),
      'female', count(*) filter (where e.is_new and e.gender = 'female'),
      'male', count(*) filter (where e.is_new and e.gender = 'male')
    )
  )
  into v_result
  from eligible e;

  return coalesce(v_result, jsonb_build_object(
    'all', jsonb_build_object('total', 0, 'female', 0, 'male', 0),
    'new', jsonb_build_object('total', 0, 'female', 0, 'male', 0)
  ));
end;
$$;

-- Tek tek gönderim için alıcı arama: uygun üyeler arasında kullanıcı adı /
-- ad / soyad eşleşmesi (en az 2 karakter). Sonuç: [{user_id, username,
-- first_name, last_name, avatar_url, country_code, gender, has_chat}].
create or replace function public.admin_seller_target_search(
  p_seller_id uuid,
  p_search text,
  p_limit integer default 10
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_q text := regexp_replace(lower(btrim(coalesce(p_search, ''))), '^@+', '');
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 20);
  v_result jsonb;
begin
  perform public.seller_operator_require(p_seller_id, false);

  if char_length(v_q) < 2 then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', x.user_id,
    'username', x.username,
    'first_name', x.first_name,
    'last_name', x.last_name,
    'avatar_url', x.avatar_url,
    'country_code', x.country_code,
    'gender', x.gender,
    'has_chat', x.has_chat
  ) order by x.rank, x.username, x.user_id), '[]'::jsonb)
  into v_result
  from (
    select
      p.id as user_id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code,
      p.gender,
      exists (
        select 1
        from public.conversations c
        join public.conversation_participants a
          on a.conversation_id = c.id and a.user_id = p.id
        join public.conversation_participants b
          on b.conversation_id = c.id and b.user_id = s.user_id
      ) as has_chat,
      case
        when lower(coalesce(p.username, '')) = v_q then 0
        when lower(coalesce(p.username, '')) like v_q || '%' then 1
        when lower(coalesce(p.username, '')) like '%' || v_q || '%' then 2
        when lower(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) like '%' || v_q || '%' then 3
        else 4
      end as rank
    from public.sellers s
    cross join public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where s.id = p_seller_id
      and pp.status = 'active'
      and pp.onboarding_completed
      and not exists (select 1 from public.sellers x where x.user_id = p.id)
      and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
      and not public.account_is_agency_identity(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and not public.account_is_agency_personal_subaccount(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and (
        lower(coalesce(p.username, '')) like '%' || v_q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || v_q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || v_q || '%'
        or lower(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) like '%' || v_q || '%'
      )
    order by rank, coalesce(p.username, ''), p.id
    limit v_limit
  ) x;

  return coalesce(v_result, '[]'::jsonb);
end;
$$;

-- Kuyruğu hemen işle. Mesaj üretmez; yalnızca kuyrukta bekleyen (yetkili
-- tarafından onaylanmış) kampanya satırlarını gönderir. Bu yüzden satıcı
-- ekibindeki sellers.reply yetkilileri de tetikleyebilir.
create or replace function public.admin_seller_broadcast_run(p_seller_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.seller_operator_require(p_seller_id, false);
  return public.seller_broadcast_run(500, p_seller_id);
end;
$$;

create or replace function public.admin_seller_inbox(
  p_seller_id uuid,
  p_scope text default 'inbox',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  conversation_id uuid,
  peer_user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  gender text,
  country_code text,
  account_status text,
  is_online boolean,
  last_seen_at timestamptz,
  inbound_count integer,
  unread_count integer,
  last_inbound_at timestamptz,
  last_reply_at timestamptz,
  last_message_at timestamptz,
  last_preview text,
  waiting boolean,
  open_orders integer,
  total bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_seller uuid;
  v_term text;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select s.user_id into v_seller from public.sellers s where s.id = p_seller_id;
  v_term := nullif(lower(btrim(coalesce(p_search, ''))), '');

  if v_seller is null then
    return;
  end if;

  return query
  with mine as (
    select cp.conversation_id
    from public.conversation_participants cp
    where cp.user_id = v_seller
  ),
  peers as (
    select distinct on (cp.conversation_id) cp.conversation_id, cp.user_id as peer_user_id
    from public.conversation_participants cp
    where cp.conversation_id in (select m.conversation_id from mine m)
      and cp.user_id <> v_seller
    order by cp.conversation_id, cp.joined_at
  ),
  stats as (
    select
      m.conversation_id,
      count(*) filter (
        where m.sender_id <> v_seller
          and not m.deleted_for_all
          and m.deleted_at is null
      )::integer as inbound_count,
      count(*) filter (
        where m.sender_id <> v_seller
          and not m.deleted_for_all
          and m.deleted_at is null
          and mr.read_at is null
      )::integer as unread_count,
      max(m.created_at) filter (where m.sender_id <> v_seller) as last_inbound_at,
      max(m.created_at) filter (where m.sender_id = v_seller) as last_reply_at
    from public.messages m
    join mine mn on mn.conversation_id = m.conversation_id
    left join public.message_receipts mr
      on mr.message_id = m.id and mr.user_id = v_seller
    group by m.conversation_id
  ),
  ord as (
    select
      o.conversation_id,
      count(*) filter (where o.status in ('awaiting_payment', 'receipt_sent'))::integer as open_orders
    from public.seller_orders o
    where o.seller_id = p_seller_id
    group by o.conversation_id
  )
  select
    c.id,
    pr.peer_user_id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    p.gender,
    p.country_code::text,
    pp.status::text,
    coalesce(up.last_seen_at > now() - interval '2 minutes', false),
    up.last_seen_at,
    coalesce(s.inbound_count, 0),
    coalesce(s.unread_count, 0),
    s.last_inbound_at,
    s.last_reply_at,
    c.last_message_at,
    c.last_message_preview,
    coalesce(s.inbound_count, 0) > 0
      and (s.last_reply_at is null or s.last_inbound_at > s.last_reply_at),
    coalesce(od.open_orders, 0),
    count(*) over ()
  from mine mn
  join public.conversations c on c.id = mn.conversation_id
  join peers pr on pr.conversation_id = c.id
  join public.profiles p on p.id = pr.peer_user_id
  join public.profiles_private pp on pp.user_id = pr.peer_user_id
  left join public.user_presence up on up.user_id = pr.peer_user_id
  left join stats s on s.conversation_id = c.id
  left join ord od on od.conversation_id = c.id
  where (
    v_term is null
    or p.username_lower like '%' || v_term || '%'
    or lower(coalesce(p.first_name, '')) like '%' || v_term || '%'
    or lower(coalesce(p.last_name, '')) like '%' || v_term || '%'
  )
    and (
      case coalesce(nullif(btrim(p_scope), ''), 'inbox')
        when 'all' then true
        when 'unread' then coalesce(s.unread_count, 0) > 0
        when 'waiting' then coalesce(s.inbound_count, 0) > 0
          and (s.last_reply_at is null or s.last_inbound_at > s.last_reply_at)
        when 'orders' then coalesce(od.open_orders, 0) > 0
        else coalesce(s.inbound_count, 0) > 0
      end
    )
  -- En son mesajlaşılan sohbet en üstte.
  order by
    coalesce(greatest(s.last_inbound_at, s.last_reply_at), c.last_message_at) desc nulls last,
    coalesce(s.unread_count, 0) desc,
    c.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_seller_inbox_stats(p_seller_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_seller uuid;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select s.user_id into v_seller from public.sellers s where s.id = p_seller_id;

  return jsonb_build_object(
    'unread_total', (
      select count(*)::integer
      from public.messages m
      join public.conversation_participants cp
        on cp.conversation_id = m.conversation_id and cp.user_id = v_seller
      left join public.message_receipts mr
        on mr.message_id = m.id and mr.user_id = v_seller
      where m.sender_id <> v_seller
        and not m.deleted_for_all
        and m.deleted_at is null
        and mr.read_at is null
    ),
    'open_orders', (
      select count(*)::integer from public.seller_orders o
      where o.seller_id = p_seller_id and o.status in ('awaiting_payment', 'receipt_sent')
    ),
    'completed_orders', (
      select count(*)::integer from public.seller_orders o
      where o.seller_id = p_seller_id and o.status = 'completed'
    ),
    'cancelled_orders', (
      select count(*)::integer from public.seller_orders o
      where o.seller_id = p_seller_id and o.status = 'cancelled'
    ),
    'promo_sent', (
      select count(*)::integer from public.seller_message_log l
      where l.seller_id = p_seller_id and l.kind in ('welcome', 'broadcast')
    ),
    'queue_pending', (
      select count(*)::integer from public.seller_broadcast_queue q
      where q.seller_id = p_seller_id and q.status = 'queued'
    ),
    'members', (
      select count(*)::integer from public.seller_members sm
      where sm.seller_id = p_seller_id
    ),
    'total_sent', (
      select count(*)::integer from public.seller_message_log l
      where l.seller_id = p_seller_id
    )
  );
end;
$$;

create or replace function public.admin_seller_thread(
  p_seller_id uuid,
  p_conversation_id uuid,
  p_limit integer default 200
)
returns table (
  message_id uuid,
  conversation_id uuid,
  sender_id uuid,
  is_from_seller boolean,
  body text,
  kind text,
  gift jsonb,
  seller_offer jsonb,
  created_at timestamptz,
  edited_at timestamptz,
  deleted_for_all boolean,
  reply_to_body text,
  attachments jsonb,
  is_read boolean,
  peer_user_id uuid,
  peer_username text,
  peer_first_name text,
  peer_last_name text,
  peer_avatar_url text,
  peer_gender text,
  peer_country_code text,
  peer_account_status text,
  peer_is_online boolean,
  peer_last_seen_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_seller uuid;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select s.user_id into v_seller from public.sellers s where s.id = p_seller_id;

  if p_conversation_id is null or v_seller is null or not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_seller
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  return query
  with peer as (
    select cp.user_id as peer_user_id
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id <> v_seller
    order by cp.joined_at
    limit 1
  ),
  recent as (
    select m.*
    from public.messages m
    where m.conversation_id = p_conversation_id
    order by m.created_at desc, m.id desc
    limit least(greatest(coalesce(p_limit, 200), 1), 500)
  )
  select
    r.id,
    r.conversation_id,
    r.sender_id,
    r.sender_id = v_seller,
    case when r.deleted_for_all then null else r.body end,
    r.kind,
    case when r.deleted_for_all then null else r.gift end,
    case when r.deleted_for_all then null else r.seller_offer end,
    r.created_at,
    r.edited_at,
    r.deleted_for_all,
    (select left(rb.body, 140) from public.messages rb where rb.id = r.reply_to_id),
    coalesce(
      (
        select jsonb_agg(
                 jsonb_build_object(
                   'kind', a.kind,
                   'url', a.url,
                   'file_name', a.file_name,
                   'width', a.width,
                   'height', a.height
                 )
                 order by a.created_at
               )
        from public.message_attachments a
        where a.message_id = r.id
      ),
      '[]'::jsonb
    ),
    case
      when r.sender_id = v_seller then true
      when r.deleted_for_all then true
      else mr.read_at is not null
    end,
    pe.peer_user_id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    p.gender,
    p.country_code::text,
    pp.status::text,
    coalesce(up.last_seen_at > now() - interval '2 minutes', false),
    up.last_seen_at
  from recent r
  cross join peer pe
  left join public.profiles p on p.id = pe.peer_user_id
  left join public.profiles_private pp on pp.user_id = pe.peer_user_id
  left join public.user_presence up on up.user_id = pe.peer_user_id
  left join public.message_receipts mr
    on mr.message_id = r.id and mr.user_id = v_seller
  order by r.created_at asc, r.id asc;
end;
$$;

create or replace function public.admin_seller_conversation_orders(
  p_seller_id uuid,
  p_conversation_id uuid
)
returns table (
  order_id uuid,
  order_no bigint,
  package_name text,
  coins integer,
  price_minor integer,
  payment_method text,
  payment_title text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  completed_at timestamptz,
  completed_by_username text,
  cancel_reason text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_seller uuid;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select s.user_id into v_seller from public.sellers s where s.id = p_seller_id;

  if p_conversation_id is null or v_seller is null or not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_seller
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  return query
  select
    o.id,
    o.order_no,
    o.package_name,
    o.coins,
    o.price_minor,
    o.payment_method,
    o.payment_title,
    o.status,
    o.created_at,
    o.updated_at,
    o.completed_at,
    (select p.username from public.profiles p where p.id = o.completed_by),
    o.cancel_reason
  from public.seller_orders o
  where o.seller_id = p_seller_id
    and o.conversation_id = p_conversation_id
  order by o.created_at desc, o.id desc;
end;
$$;

create or replace function public.admin_seller_mark_read(
  p_seller_id uuid,
  p_conversation_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_seller uuid;
  v_created integer := 0;
  v_count integer := 0;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select s.user_id into v_seller from public.sellers s where s.id = p_seller_id;

  if v_seller is null or p_conversation_id is null then
    return 0;
  end if;

  if not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_seller
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  select m.id, v_seller, now(), now()
  from public.messages m
  where m.conversation_id = p_conversation_id
    and m.sender_id <> v_seller
  on conflict do nothing;
  get diagnostics v_created = row_count;

  update public.message_receipts mr
     set delivered_at = coalesce(mr.delivered_at, now()),
         read_at = coalesce(mr.read_at, now())
    from public.messages m
   where mr.message_id = m.id
     and m.conversation_id = p_conversation_id
     and m.sender_id <> v_seller
     and mr.user_id = v_seller
     and mr.read_at is null;
  get diagnostics v_count = row_count;

  return v_created + v_count;
end;
$$;

create or replace function public.admin_seller_reply(
  p_seller_id uuid,
  p_conversation_id uuid,
  p_body text default null,
  p_attach_offer boolean default false,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_seller public.sellers;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_peer uuid;
  v_username text;
  v_status public.account_status;
  v_offer jsonb;
  v_delivered record;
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

  if v_body is null and coalesce(p_attach_offer, false) then
    v_body := 'Here are our current ' || v_seller.display_name || ' packages:';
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

  if coalesce(p_attach_offer, false) then
    v_offer := public.seller_offer_json(p_seller_id);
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

  perform public.seller_notify_members(
    p_seller_id,
    'seller_inbox_reply',
    v_seller.display_name || ' hesabı yanıt verdi',
    v_seller.display_name || ' account replied',
    '@' || coalesce(v_username, 'üye') || ': ' || left(v_body, 120),
    '@' || coalesce(v_username, 'member') || ': ' || left(v_body, 120),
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
      'offer', v_offer is not null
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
$$;

create or replace function public.admin_seller_orders(
  p_seller_id uuid,
  p_status text default null,
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  order_id uuid,
  order_no bigint,
  buyer_user_id uuid,
  buyer_username text,
  buyer_first_name text,
  buyer_last_name text,
  buyer_avatar_url text,
  conversation_id uuid,
  package_name text,
  coins integer,
  price_minor integer,
  currency text,
  payment_method text,
  payment_title text,
  status text,
  receipt_message_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  completed_at timestamptz,
  cancel_reason text,
  completed_by_username text,
  total bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_term text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  perform public.seller_operator_require(p_seller_id, false);

  return query
  with base as (
    select
      o.*,
      p.username as buyer_username,
      p.first_name as buyer_first_name,
      p.last_name as buyer_last_name,
      p.avatar_url as buyer_avatar_url,
      (select pr.username from public.profiles pr where pr.id = o.completed_by) as completed_by_username
    from public.seller_orders o
    join public.profiles p on p.id = o.buyer_id
    where o.seller_id = p_seller_id
      and (
        v_status is null
        or (v_status = 'open' and o.status in ('awaiting_payment', 'receipt_sent'))
        or (v_status = 'past' and o.status in ('completed', 'cancelled'))
        or o.status = v_status
      )
      and (
        v_term is null
        or p.username_lower like '%' || v_term || '%'
        or lower(coalesce(p.first_name, '')) like '%' || v_term || '%'
        or lower(coalesce(p.last_name, '')) like '%' || v_term || '%'
        or ('fc-' || o.order_no::text) like '%' || v_term || '%'
        or o.order_no::text = v_term
      )
  )
  select
    b.id,
    b.order_no,
    b.buyer_id,
    b.buyer_username,
    b.buyer_first_name,
    b.buyer_last_name,
    b.buyer_avatar_url,
    b.conversation_id,
    b.package_name,
    b.coins,
    b.price_minor,
    b.currency::text,
    b.payment_method,
    b.payment_title,
    b.status,
    b.receipt_message_id,
    b.created_at,
    b.updated_at,
    b.completed_at,
    b.cancel_reason,
    b.completed_by_username,
    count(*) over ()
  from base b
  order by b.created_at desc, b.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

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
-- 9) Tetikleyiciler
-- ---------------------------------------------------------------------------

-- Satıcı hesabının katılımcısı olduğu sohbete karşı taraftan mesaj gelince:
--   * görsel/dosya geldiyse açık sipariş "dekont alındı" durumuna geçer,
--   * satıcı ekibindeki yetkililere bildirim + push gider.
create or replace function public.seller_inbox_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_seller_id uuid;
  v_seller_name text;
  v_seller_user uuid;
  v_name text;
  v_snippet text;
begin
  select s.id, s.display_name, s.user_id
    into v_seller_id, v_seller_name, v_seller_user
    from public.sellers s
    join public.conversation_participants cp
      on cp.conversation_id = new.conversation_id
     and cp.user_id = s.user_id
   where s.active
   order by s.sort_order, s.created_at
   limit 1;

  if v_seller_id is null or new.sender_id = v_seller_user then
    return new;
  end if;

  -- Yetkili kendi hesabından yazıyorsa kutu kendine bildirim üretmez.
  if exists (select 1 from public.admin_members am where am.user_id = new.sender_id) then
    return new;
  end if;

  -- Alıcı dekont (görsel veya dosya) gönderdiyse açık banka havalesi siparişini
  -- "dekont alındı" yap. Kart/kripto siparişleri ödeme bağlantısıyla otomatik
  -- tamamlanır; dekont adımı yoktur.
  if new.kind in ('image', 'file') then
    update public.seller_orders o
       set status = 'receipt_sent',
           receipt_message_id = new.id,
           updated_at = now()
     where o.seller_id = v_seller_id
       and o.conversation_id = new.conversation_id
       and o.buyer_id = new.sender_id
       and o.payment_method = 'bank_transfer'
       and o.status = 'awaiting_payment';
  end if;

  select coalesce(p.username, 'üye')
    into v_name
    from public.profiles p
   where p.id = new.sender_id;

  v_snippet := case
    when new.kind = 'text' then left(coalesce(nullif(btrim(new.body), ''), '…'), 120)
    when new.kind = 'image' then '[görsel]'
    when new.kind = 'video' then '[video]'
    when new.kind = 'audio' then '[sesli mesaj]'
    when new.kind = 'file' then '[dosya]'
    when new.kind = 'location' then '[konum]'
    when new.kind = 'gift' then '[hediye]'
    else '[' || new.kind || ']'
  end;

  begin
    perform public.seller_notify_members(
      v_seller_id,
      'seller_inbox_message',
      v_seller_name || ' hesabına yeni mesaj',
      v_seller_name || ' account · New message',
      '@' || coalesce(v_name, 'üye') || ': ' || v_snippet,
      '@' || coalesce(v_name, 'member') || ': ' || v_snippet,
      '/admin/sellers?seller=' || v_seller_id::text
        || '&conversation=' || new.conversation_id::text
        || '&user=' || new.sender_id::text,
      'message',
      new.id,
      new.sender_id,
      jsonb_build_object(
        'conversation_id', new.conversation_id::text,
        'target_user_id', new.sender_id::text,
        'message_id', new.id::text
      )
    );
  exception when others then
    -- Bildirim hattı sohbet yazımını asla düşürmez.
    null;
  end;

  return new;
end;
$$;

revoke all on function public.seller_inbox_on_message() from public;
drop trigger if exists messages_seller_inbox_alert on public.messages;
create trigger messages_seller_inbox_alert
after insert on public.messages
for each row execute function public.seller_inbox_on_message();

-- Onboarding tamamlanınca satıcı tanıtımlarını gönderir; hata kayıt akışını
-- asla durdurmaz.
create or replace function public.seller_welcome_on_onboarding()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(new.onboarding_completed, false) then
    begin
      perform public.seller_onboarding_welcome(new.user_id);
    exception when others then
      raise warning 'seller welcome failed for %: %', new.user_id, sqlerrm;
    end;
  end if;
  return new;
end;
$$;

revoke all on function public.seller_welcome_on_onboarding() from public;
drop trigger if exists profiles_private_seller_welcome on public.profiles_private;
create trigger profiles_private_seller_welcome
after insert or update of onboarding_completed on public.profiles_private
for each row execute function public.seller_welcome_on_onboarding();

-- ---------------------------------------------------------------------------
-- 10) Dakikalık tanıtım kuyruğu işi
-- ---------------------------------------------------------------------------
do $$
begin
  perform cron.unschedule('seller_jobs');
exception when others then
  null;
end $$;

select cron.schedule(
  'seller_jobs',
  '* * * * *',
  'select public.seller_broadcast_run(500)'
);

-- ---------------------------------------------------------------------------
-- 11) Fastcoin satıcı hesabı (ilk yetkili satıcı)
--
-- Paket fiyatları (USD): 1.300 coin $7.49 (mağaza $9.99, %25 ucuz),
-- 2.500 coin $13.99 (mağaza $19.99, %30 ucuz), 5.000 coin $25.99
-- (mağaza $39.99, %35 ucuz). Yerel fiyatlar istemcide güncel kura göre
-- kullanıcının para birimine çevrilir. Tanıtım metni İngilizcedir;
-- uygulama otomatik çevirisi kullanıcının diline çevirir.
-- ---------------------------------------------------------------------------
do $$
declare
  v_uid uuid := '5160c0de-0000-4000-8000-000000000fc1';
  v_badge uuid;
  v_seller_id uuid;
  v_member uuid;
  v_welcome text := $w$Hello {name}! I'm Fast Coin, the authorized coin seller of the Sigo platform.

Coins in the app store are a bit more expensive because of platform fees. At Fastcoin you can buy bulk coin packages directly, much cheaper than the store — and you choose how to pay: Card, Crypto or Bank Transfer.

Pick a package below and choose how to pay: Card or Crypto opens a secure payment link right here in the chat and your coins are added automatically. For Bank Transfer, send your payment receipt in this chat. Your coins are loaded straight to your wallet.

Fast, secure and cheaper than the store.$w$;
begin
  if exists (select 1 from public.sellers s where s.slug = 'fastcoin') then
    return;
  end if;

  insert into auth.users (
    id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at
  )
  values (
    v_uid, 'fastcoin@sigochat.com', now(),
    jsonb_build_object('provider', 'sigo', 'providers', jsonb_build_array('sigo')),
    '{}'::jsonb, now(), now()
  )
  on conflict (id) do nothing;

  insert into public.profiles (
    id, username, first_name, last_name, bio, avatar_url, country_code,
    discoverable, identity_verified
  )
  values (
    v_uid, 'fastcoin', 'Fastcoin', 'Seller',
    'Authorized coin seller of the Sigo platform · Sigo yetkili satıcısı',
    'https://admin.sigochat.com/fastcoin-avatar.png', 'TR',
    false, true
  )
  on conflict (id) do update
    set username = excluded.username,
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        bio = excluded.bio,
        avatar_url = excluded.avatar_url,
        country_code = excluded.country_code,
        discoverable = excluded.discoverable,
        identity_verified = excluded.identity_verified,
        updated_at = now();

  insert into public.profiles_private (
    user_id, birth_date, language, role, status, onboarding_completed
  )
  values (v_uid, '1990-01-01'::date, 'en', 'user', 'active', false)
  on conflict (user_id) do update
    set birth_date = excluded.birth_date,
        language = excluded.language,
        role = excluded.role,
        status = 'active',
        onboarding_completed = false,
        updated_at = now();

  insert into public.official_accounts (kind, user_id, display_name)
  values ('fastcoin', v_uid, 'Fastcoin')
  on conflict (kind) do update
    set user_id = excluded.user_id,
        display_name = excluded.display_name;

  delete from public.notifications n
   where n.kind = 'system'
     and n.data ->> 'source' = 'admin_alert'
     and n.data ->> 'event' = 'registered'
     and n.data ->> 'user_id' = v_uid::text;

  delete from public.push_queue q
   where q.dedupe_key like 'admin_alert:registered:' || v_uid::text || ':%';

  select b.id into v_badge from public.name_badges b where b.code = 'seller_title' limit 1;
  if v_badge is not null then
    insert into public.user_name_badges (user_id, badge_id, assigned_by, assigned_at)
    values (v_uid, v_badge, null, now())
    on conflict (user_id, badge_id) do nothing;
  end if;

  insert into public.sellers (
    user_id, official_kind, slug, display_name, title_label, badge_code,
    active, promo_enabled, welcome_body, sort_order
  )
  values (
    v_uid, 'fastcoin', 'fastcoin', 'Fastcoin', 'Yetkili Satıcı', 'seller_title',
    true, true, v_welcome, 1
  )
  returning id into v_seller_id;

  insert into public.seller_packages (
    seller_id, code, name, coins, price_minor, compare_store_code, badge, active, sort_order
  )
  values
    (v_seller_id, 'fc_1300', '1,300 Coins', 1300, 749, 'standard', null, true, 1),
    (v_seller_id, 'fc_2500', '2,500 Coins', 2500, 1399, 'popular', 'popular', true, 2),
    (v_seller_id, 'fc_5000', '5,000 Coins', 5000, 2599, 'premium', 'best_value', true, 3);

  insert into public.seller_payment_methods (
    seller_id, method, title, instructions, details, active, sort_order
  )
  values
    (v_seller_id, 'card', 'Card',
     'Pay online by card. Tap the payment button on your order card to open the secure payment page; your coins are added to your wallet automatically once the payment is confirmed.',
     '{}'::jsonb, true, 1),
    (v_seller_id, 'crypto', 'Crypto',
     'Pay with crypto (USDT, BTC or ETH). Tap the payment button on your order card to open the secure payment page; your coins are added to your wallet automatically once the payment is confirmed.',
     '{}'::jsonb, true, 2),
    (v_seller_id, 'bank_transfer', 'Bank Transfer',
     'Pay by bank transfer using the account details below (or the details our team shares in this chat). After the transfer, send a photo or PDF of your receipt here.',
     '{}'::jsonb, true, 3);

  -- Aktif süper yöneticiler satıcı ekibine eklenir.
  for v_member in
    select am.user_id
    from public.admin_members am
    where am.active
      and am.role = 'super_admin'::public.admin_role
    order by am.user_id
  loop
    insert into public.seller_members (seller_id, user_id)
    values (v_seller_id, v_member)
    on conflict do nothing;

    insert into public.admin_member_permissions (user_id, permission, granted_by, granted_at)
    values (v_member, 'sellers.view', null, now()),
           (v_member, 'sellers.reply', null, now()),
           (v_member, 'sellers.orders', null, now())
    on conflict do nothing;
  end loop;

  -- Mevcut aktif üyelere tanıtım kampanyası kuyruğa alınır (cron dakikalık
  -- gönderir). Kampanya kaydı metni ve güncel teklif kartı anlık görüntüsünü
  -- saklar; kuyruk satırları bu kampanyaya bağlıdır. Uygun alıcı yoksa
  -- (ör. yeni kurulum) kampanya atlanır; satıcı tohumu yine de tamamlanır.
  begin
    perform public.seller_campaign_enqueue(
      v_seller_id, v_welcome, null, 'all', 'all', null, null, 'İlk tanıtım gönderimi'
    );
  exception when others then
    raise warning 'fastcoin seed campaign skipped: %', sqlerrm;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- 12) Yetkiler
-- ---------------------------------------------------------------------------
-- İç yardımcılar: yalnızca sunucu içi.
revoke all on function public.seller_format_details(jsonb) from public, anon, authenticated;
revoke all on function public.seller_custom_offer_json(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.seller_offer_json(uuid) from public, anon, authenticated;
revoke all on function public.seller_order_payload(uuid) from public, anon, authenticated;
revoke all on function public.seller_deliver(uuid, uuid, text, text, text, jsonb, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.seller_notify_members(uuid, text, text, text, text, text, text, text, uuid, uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.seller_operator_require(uuid, boolean) from public, anon, authenticated;
revoke all on function public.seller_audience_ok(uuid) from public, anon, authenticated;
revoke all on function public.seller_campaign_enqueue(uuid, text, jsonb, text, text, uuid[], uuid, text) from public, anon, authenticated;
revoke all on function public.seller_broadcast_run(integer, uuid) from public, anon, authenticated;
revoke all on function public.seller_onboarding_welcome(uuid) from public, anon, authenticated;

-- İstemci RPC'leri.
revoke all on function public.seller_public_list() from public;
grant execute on function public.seller_public_list() to authenticated;

revoke all on function public.seller_start_order(uuid, uuid, text, uuid) from public;
grant execute on function public.seller_start_order(uuid, uuid, text, uuid) to authenticated;

-- Admin RPC'leri.
revoke all on function public.admin_list_sellers() from public;
grant execute on function public.admin_list_sellers() to authenticated;

revoke all on function public.admin_seller_detail(uuid) from public;
grant execute on function public.admin_seller_detail(uuid) to authenticated;

revoke all on function public.admin_seller_create(text, text, text, text, uuid[], text) from public;
grant execute on function public.admin_seller_create(text, text, text, text, uuid[], text) to authenticated;

revoke all on function public.admin_seller_update(uuid, text, text, boolean, boolean, text, text) from public;
grant execute on function public.admin_seller_update(uuid, text, text, boolean, boolean, text, text) to authenticated;

revoke all on function public.admin_seller_add_member(uuid, uuid, text) from public;
grant execute on function public.admin_seller_add_member(uuid, uuid, text) to authenticated;

revoke all on function public.admin_seller_remove_member(uuid, uuid, text) from public;
grant execute on function public.admin_seller_remove_member(uuid, uuid, text) to authenticated;

revoke all on function public.admin_seller_package_upsert(uuid, uuid, text, text, integer, integer, text, integer, text, boolean, integer, text) from public;
grant execute on function public.admin_seller_package_upsert(uuid, uuid, text, text, integer, integer, text, integer, text, boolean, integer, text) to authenticated;

revoke all on function public.admin_seller_payment_method_upsert(uuid, uuid, text, text, text, jsonb, boolean, integer, text) from public;
grant execute on function public.admin_seller_payment_method_upsert(uuid, uuid, text, text, text, jsonb, boolean, integer, text) to authenticated;

revoke all on function public.admin_seller_campaign_send(uuid, text, jsonb, text, text, uuid[], text) from public;
grant execute on function public.admin_seller_campaign_send(uuid, text, jsonb, text, text, uuid[], text) to authenticated;

revoke all on function public.admin_seller_campaign_list(uuid, integer) from public;
grant execute on function public.admin_seller_campaign_list(uuid, integer) to authenticated;

revoke all on function public.admin_seller_campaign_cancel(uuid, uuid, text) from public;
grant execute on function public.admin_seller_campaign_cancel(uuid, uuid, text) to authenticated;

revoke all on function public.admin_seller_audience_counts(uuid) from public;
grant execute on function public.admin_seller_audience_counts(uuid) to authenticated;

revoke all on function public.admin_seller_target_search(uuid, text, integer) from public;
grant execute on function public.admin_seller_target_search(uuid, text, integer) to authenticated;

revoke all on function public.admin_seller_broadcast_run(uuid) from public;
grant execute on function public.admin_seller_broadcast_run(uuid) to authenticated;

revoke all on function public.admin_seller_inbox(uuid, text, text, integer, integer) from public;
grant execute on function public.admin_seller_inbox(uuid, text, text, integer, integer) to authenticated;

revoke all on function public.admin_seller_inbox_stats(uuid) from public;
grant execute on function public.admin_seller_inbox_stats(uuid) to authenticated;

revoke all on function public.admin_seller_thread(uuid, uuid, integer) from public;
grant execute on function public.admin_seller_thread(uuid, uuid, integer) to authenticated;

revoke all on function public.admin_seller_conversation_orders(uuid, uuid) from public;
grant execute on function public.admin_seller_conversation_orders(uuid, uuid) to authenticated;

revoke all on function public.admin_seller_mark_read(uuid, uuid) from public;
grant execute on function public.admin_seller_mark_read(uuid, uuid) to authenticated;

revoke all on function public.admin_seller_reply(uuid, uuid, text, boolean, text) from public;
grant execute on function public.admin_seller_reply(uuid, uuid, text, boolean, text) to authenticated;

revoke all on function public.admin_seller_orders(uuid, text, text, integer, integer) from public;
grant execute on function public.admin_seller_orders(uuid, text, text, integer, integer) to authenticated;

revoke all on function public.admin_seller_order_action(uuid, text, text) from public;
grant execute on function public.admin_seller_order_action(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 13) Migration kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270310000000', 'fastcoin_seller')
on conflict (version) do update set name = excluded.name;
