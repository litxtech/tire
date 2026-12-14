-- ---------------------------------------------------------------------------
-- SIGO Original Gifts — katalog ve çağrı içi hediye işlemleri (1/2)
--
-- Hediyeler platform geliridir; alıcıya kazanç yazılmaz. Fiyat ve süre
-- sunucudaki katalogdan okunur, istemciden gelen tutara asla güvenilmez.
-- Enum değeri bu migration'da commit edilir; fonksiyonlar bir sonraki
-- migration'da onu kullanır (aynı transaction'da yeni enum kullanılamaz).
-- ---------------------------------------------------------------------------

begin;

alter type public.coin_entry_type add value if not exists 'gift_spend';

create table if not exists public.gift_catalog (
  id text primary key
    constraint gift_catalog_id_format check (id ~ '^[a-z0-9_]{3,40}$'),
  name_tr text not null,
  name_en text not null,
  collection text not null
    constraint gift_catalog_collection_check
    check (collection in ('love', 'nature', 'legendary', 'luxury', 'tech', 'special')),
  rarity text not null
    constraint gift_catalog_rarity_check
    check (rarity in ('mini', 'premium', 'legendary')),
  coin_price integer not null
    constraint gift_catalog_price_check check (coin_price between 1 and 100000),
  duration_ms integer not null
    constraint gift_catalog_duration_check check (duration_ms between 1000 and 15000),
  asset_key text not null unique,
  sort_order smallint not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.gift_catalog enable row level security;
revoke all on public.gift_catalog from public, anon, authenticated;
grant select on public.gift_catalog to authenticated;

create policy gift_catalog_select_active
  on public.gift_catalog for select to authenticated
  using (active);

insert into public.gift_catalog
  (id, name_tr, name_en, collection, rarity, coin_price, duration_ms, asset_key, sort_order)
values
  ('heart_storm',      'Kalp Fırtınası',      'Heart Storm',      'love',      'legendary',  320, 5000, 'sigo_gift_heart_storm',      1),
  ('ruby_rose',        'Yakut Gül',           'Ruby Rose',        'love',      'mini',        40, 2000, 'sigo_gift_ruby_rose',        2),
  ('love_capsule',     'Aşk Kapsülü',         'Love Capsule',     'love',      'mini',        90, 2400, 'sigo_gift_love_capsule',     3),
  ('love_balloon',     'Aşk Balonu',          'Love Balloon',     'love',      'premium',    160, 4000, 'sigo_gift_love_balloon',     4),
  ('star_rain',        'Yıldız Yağmuru',      'Star Rain',        'nature',    'premium',    120, 3500, 'sigo_gift_star_rain',        5),
  ('moonlight',        'Ay Işığı',            'Moonlight',        'nature',    'premium',    120, 4000, 'sigo_gift_moonlight',        6),
  ('aurora',           'Kutup Işıkları',      'Aurora',           'nature',    'premium',    500, 4500, 'sigo_gift_aurora',           7),
  ('mermaid',          'Deniz Kızı',          'Mermaid',          'nature',    'premium',    700, 4500, 'sigo_gift_mermaid',          8),
  ('dragon_flame',     'Ejder Alevi',         'Dragon Flame',     'legendary', 'legendary',  750, 5000, 'sigo_gift_dragon_flame',     9),
  ('legendary_meteor', 'Efsane Meteor',       'Legendary Meteor', 'legendary', 'legendary', 1600, 5000, 'sigo_gift_legendary_meteor', 10),
  ('galaxy_portal',    'Galaksi Kapısı',      'Galaxy Portal',    'legendary', 'legendary', 3200, 6000, 'sigo_gift_galaxy_portal',    11),
  ('golden_lion',      'Altın Aslan',         'Golden Lion',      'luxury',    'legendary',  900, 4500, 'sigo_gift_golden_lion',      12),
  ('royal_throne',     'Kraliyet Tahtı',      'Royal Throne',     'luxury',    'legendary', 1200, 5000, 'sigo_gift_royal_throne',     13),
  ('diamond_fall',     'Elmas Şelale',        'Diamond Fall',     'luxury',    'legendary', 2000, 5000, 'sigo_gift_diamond_fall',     14),
  ('sigo_jet',         'SIGO Jet',            'SIGO Jet',         'tech',      'legendary', 1450, 4500, 'sigo_gift_sigo_jet',         15),
  ('ocean_yacht',      'Okyanus Yatı',        'Ocean Yacht',      'tech',      'premium',    600, 4000, 'sigo_gift_ocean_yacht',      16),
  ('infinity_ring',    'Sonsuzluk Yüzüğü',    'Infinity Ring',    'special',   'legendary', 3500, 5500, 'sigo_gift_infinity_ring',    17),
  ('imperial_car',     'İmparatorluk Arabası', 'Imperial Car',    'special',   'legendary', 5000, 5500, 'sigo_gift_imperial_car',     18)
on conflict (id) do update
  set name_tr = excluded.name_tr,
      name_en = excluded.name_en,
      collection = excluded.collection,
      rarity = excluded.rarity,
      coin_price = excluded.coin_price,
      duration_ms = excluded.duration_ms,
      asset_key = excluded.asset_key,
      sort_order = excluded.sort_order;

create table if not exists public.gift_transactions (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.calls (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  gift_id text not null references public.gift_catalog (id) on delete restrict,
  quantity smallint not null
    constraint gift_transactions_quantity_check check (quantity between 1 and 10),
  unit_price integer not null
    constraint gift_transactions_unit_price_check check (unit_price >= 1),
  total_coins integer not null
    constraint gift_transactions_total_check check (total_coins = unit_price * quantity),
  bonus_coins_spent integer not null default 0
    constraint gift_transactions_bonus_check check (bonus_coins_spent >= 0),
  purchased_coins_spent integer not null default 0
    constraint gift_transactions_purchased_check check (purchased_coins_spent >= 0),
  rarity text not null
    constraint gift_transactions_rarity_check
    check (rarity in ('mini', 'premium', 'legendary')),
  duration_ms integer not null
    constraint gift_transactions_duration_check check (duration_ms between 1000 and 15000),
  animation_asset_key text not null,
  status text not null default 'sent'
    constraint gift_transactions_status_check check (status in ('sent', 'reversed')),
  server_sequence bigint not null
    constraint gift_transactions_sequence_check check (server_sequence >= 1),
  idempotency_key text not null unique
    constraint gift_transactions_idempotency_check
    check (char_length(idempotency_key) between 1 and 120),
  created_at timestamptz not null default now(),
  constraint gift_transactions_distinct_participants check (sender_id <> recipient_id),
  constraint gift_transactions_split_math
    check (bonus_coins_spent + purchased_coins_spent = total_coins)
);

create unique index if not exists gift_transactions_call_sequence_idx
  on public.gift_transactions (call_id, server_sequence);
create index if not exists gift_transactions_call_created_idx
  on public.gift_transactions (call_id, created_at desc);
create index if not exists gift_transactions_sender_created_idx
  on public.gift_transactions (sender_id, created_at desc);
create index if not exists gift_transactions_recipient_created_idx
  on public.gift_transactions (recipient_id, created_at desc);

-- Sipariş kaydı da mali kayıttır: yalnızca erasure fazında silinebilir.
drop trigger if exists gift_transactions_immutable on public.gift_transactions;
create trigger gift_transactions_immutable
before update or delete on public.gift_transactions
for each row execute function public.prevent_financial_mutation();

alter table public.gift_transactions enable row level security;
revoke all on public.gift_transactions from public, anon, authenticated;
grant select on public.gift_transactions to authenticated;

create policy gift_transactions_select_participants
  on public.gift_transactions for select to authenticated
  using (
    sender_id = (select auth.uid())
    or recipient_id = (select auth.uid())
  );

alter table public.coin_ledger
  add column if not exists gift_transaction_id uuid
  references public.gift_transactions (id);

create index if not exists coin_ledger_gift_transaction_idx
  on public.coin_ledger (gift_transaction_id)
  where gift_transaction_id is not null;

notify pgrst, 'reload schema';

commit;
