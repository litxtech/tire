begin;

-- ---------------------------------------------------------------------------
-- Avatar çerçeve mağazası, seviye sistemi ve koleksiyon.
-- Mevcut coin cüzdanı/ledger altyapısı kullanılır; yeni bir para sistemi yok.
-- ---------------------------------------------------------------------------

create table public.avatar_levels (
  code text primary key check (code ~ '^[a-z0-9_]{3,32}$'),
  name jsonb not null check (jsonb_typeof(name) = 'object'),
  min_total_coins bigint not null unique check (min_total_coins >= 0),
  sort_order smallint not null default 100 check (sort_order between 1 and 1000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger avatar_levels_set_updated_at
before update on public.avatar_levels
for each row execute function public.set_updated_at();

insert into public.avatar_levels (code, name, min_total_coins, sort_order)
values
  ('bronze',        '{"tr":"Bronz","en":"Bronze"}',                5000,    10),
  ('silver',        '{"tr":"Gümüş","en":"Silver"}',                20000,   20),
  ('gold',          '{"tr":"Altın","en":"Gold"}',                  50000,   30),
  ('platinum',      '{"tr":"Platin","en":"Platinum"}',             100000,  40),
  ('diamond',       '{"tr":"Elmas","en":"Diamond"}',               250000,  50),
  ('diamond_elite', '{"tr":"Diamond Elite","en":"Diamond Elite"}', 500000,  60),
  ('royal_vip',     '{"tr":"Royal VIP","en":"Royal VIP"}',         1000000, 70),
  ('legend',        '{"tr":"Legend","en":"Legend"}',               2500000, 80),
  ('sigo_black',    '{"tr":"Sigo Black","en":"Sigo Black"}',       5000000, 90)
on conflict (code) do nothing;

create table public.avatar_frames (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  name jsonb not null check (jsonb_typeof(name) = 'object'),
  description jsonb not null default '{}'::jsonb check (jsonb_typeof(description) = 'object'),
  rarity text not null default 'common'
    check (rarity in ('common', 'rare', 'epic', 'legendary', 'mythic')),
  collection text check (collection is null or collection ~ '^[a-z0-9_]{2,40}$'),
  -- Yerleşik çerçeve tasarımı; görsel URL yoksa istemci bu paleti kullanır.
  design text not null default 'classic' check (design ~ '^[a-z0-9_]{2,40}$'),
  image_url text check (image_url is null or image_url ~ '^https://'),
  price_coins integer check (price_coins is null or price_coins >= 0),
  level_code text references public.avatar_levels (code) on delete set null,
  is_active boolean not null default true,
  sort_order smallint not null default 100 check (sort_order between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint avatar_frames_price_or_level check (
    not (level_code is not null and price_coins is not null)
  )
);

create unique index avatar_frames_level_uidx
  on public.avatar_frames (level_code) where level_code is not null;

create index avatar_frames_active_sort_idx
  on public.avatar_frames (is_active, sort_order);

create trigger avatar_frames_set_updated_at
before update on public.avatar_frames
for each row execute function public.set_updated_at();

insert into public.avatar_frames
  (code, name, description, rarity, collection, design, price_coins, level_code, sort_order)
values
  ('level_bronze',        '{"tr":"Bronz Halka","en":"Bronze Ring"}',
   '{"tr":"Bronz seviyesine ulaşanlara özel.","en":"Exclusive to the Bronze level."}',
   'common',    null, 'bronze',        null, 'bronze',        10),
  ('level_silver',        '{"tr":"Gümüş Halka","en":"Silver Ring"}',
   '{"tr":"Gümüş seviyesine ulaşanlara özel.","en":"Exclusive to the Silver level."}',
   'rare',      null, 'silver',        null, 'silver',        20),
  ('level_gold',          '{"tr":"Altın Halka","en":"Gold Ring"}',
   '{"tr":"Altın seviyesine ulaşanlara özel.","en":"Exclusive to the Gold level."}',
   'rare',      null, 'gold',          null, 'gold',          30),
  ('level_platinum',      '{"tr":"Platin Halka","en":"Platinum Ring"}',
   '{"tr":"Platin seviyesine ulaşanlara özel.","en":"Exclusive to the Platinum level."}',
   'epic',      null, 'platinum',      null, 'platinum',      40),
  ('level_diamond',       '{"tr":"Elmas Halka","en":"Diamond Ring"}',
   '{"tr":"Elmas seviyesine ulaşanlara özel.","en":"Exclusive to the Diamond level."}',
   'epic',      null, 'diamond',       null, 'diamond',       50),
  ('level_diamond_elite', '{"tr":"Diamond Elite","en":"Diamond Elite"}',
   '{"tr":"Diamond Elite seviyesine ulaşanlara özel.","en":"Exclusive to the Diamond Elite level."}',
   'legendary', null, 'diamond_elite', null, 'diamond_elite', 60),
  ('level_royal_vip',     '{"tr":"Royal VIP","en":"Royal VIP"}',
   '{"tr":"Royal VIP seviyesine ulaşanlara özel.","en":"Exclusive to the Royal VIP level."}',
   'legendary', null, 'royal_vip',     null, 'royal_vip',     70),
  ('level_legend',        '{"tr":"Legend","en":"Legend"}',
   '{"tr":"Legend seviyesine ulaşanlara özel.","en":"Exclusive to the Legend level."}',
   'mythic',    null, 'legend',        null, 'legend',        80),
  ('level_sigo_black',    '{"tr":"Sigo Black","en":"Sigo Black"}',
   '{"tr":"Sigo Black seviyesine ulaşanlara özel.","en":"Exclusive to the Sigo Black level."}',
   'mythic',    null, 'sigo_black',    null, 'sigo_black',    90),
  ('sigo_classic',        '{"tr":"Sigo Klasik","en":"Sigo Classic"}',
   '{"tr":"Herkes için ücretsiz başlangıç çerçevesi.","en":"Free starter frame for everyone."}',
   'common',    null, 'classic',       0,    null,            100),
  ('neon_pulse',          '{"tr":"Neon Nabız","en":"Neon Pulse"}',
   '{"tr":"Neon koleksiyonundan canlı bir halka.","en":"A vivid ring from the Neon collection."}',
   'rare',      'neon',    'neon',      1200, null,            110),
  ('sakura_bloom',        '{"tr":"Sakura Çiçeği","en":"Sakura Bloom"}',
   '{"tr":"Sakura koleksiyonundan yumuşak tonlar.","en":"Soft tones from the Sakura collection."}',
   'epic',      'sakura',  'sakura',    2500, null,            120),
  ('ocean_wave',          '{"tr":"Okyanus Dalgası","en":"Ocean Wave"}',
   '{"tr":"Okyanus koleksiyonundan derin mavi.","en":"Deep blue from the Ocean collection."}',
   'epic',      'ocean',   'ocean',     4000, null,            130),
  ('midnight_gold',       '{"tr":"Gece Altını","en":"Midnight Gold"}',
   '{"tr":"Gece koleksiyonundan altın detaylar.","en":"Gold details from the Midnight collection."}',
   'legendary', 'midnight','midnight',  7500, null,            140)
on conflict (code) do nothing;

-- Kullanıcı koleksiyonu: her satır bir kez verilir (idempotent).
create table public.user_avatar_frames (
  user_id uuid not null references auth.users (id) on delete cascade,
  frame_id uuid not null references public.avatar_frames (id) on delete cascade,
  source text not null check (source in ('level', 'purchase', 'free', 'grant', 'campaign')),
  price_paid_coins integer check (price_paid_coins is null or price_paid_coins >= 0),
  granted_at timestamptz not null default now(),
  primary key (user_id, frame_id)
);

create index user_avatar_frames_frame_idx on public.user_avatar_frames (frame_id);

-- Takılı çerçeve profil üzerinde tutulur; yalnızca RPC ile değiştirilebilir.
alter table public.profiles
  add column equipped_frame_id uuid references public.avatar_frames (id) on delete set null;

create index profiles_equipped_frame_idx
  on public.profiles (equipped_frame_id) where equipped_frame_id is not null;

-- coin_ledger: çerçeve satın alma geçmişi.
alter table public.coin_ledger
  add column frame_id uuid references public.avatar_frames (id) on delete set null;

alter table public.coin_ledger drop constraint coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or frame_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
);

create index coin_ledger_frame_idx on public.coin_ledger (frame_id) where frame_id is not null;

-- ---------------------------------------------------------------------------
-- Seviye ödülleri: toplam gerçek satın alınan coin (iade düşülür).
-- ---------------------------------------------------------------------------
create or replace function public.user_total_purchased_coins(p_user_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(sum(l.delta), 0)
  from public.coin_ledger l
  where l.user_id = p_user_id
    and l.coin_kind = 'purchased'
    and l.status = 'completed'
    and l.entry_type in ('purchase', 'refund');
$$;

revoke all on function public.user_total_purchased_coins(uuid) from public;

-- Idempotent: aynı seviye çerçevesi iki kez verilmez; bildirim dedupe anahtarıyla korunur.
create or replace function public.sync_avatar_level_rewards(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_total bigint;
  v_frame record;
  v_granted integer := 0;
  v_inserted integer;
begin
  if p_user_id is null then
    return 0;
  end if;

  v_total := public.user_total_purchased_coins(p_user_id);

  for v_frame in
    select f.id, f.code, f.name, f.level_code
    from public.avatar_frames f
    join public.avatar_levels l on l.code = f.level_code
    where l.is_active
      and f.is_active
      and l.min_total_coins <= v_total
    order by l.min_total_coins
  loop
    insert into public.user_avatar_frames (user_id, frame_id, source)
    values (p_user_id, v_frame.id, 'level')
    on conflict (user_id, frame_id) do nothing;
    get diagnostics v_inserted = row_count;

    if v_inserted > 0 then
      v_granted := v_granted + 1;
      insert into public.task_notifications (user_id, kind, payload, dedupe_key)
      values (
        p_user_id,
        'reward_credited',
        jsonb_build_object(
          'type', 'avatar_level',
          'frame_id', v_frame.id,
          'level_code', v_frame.level_code,
          'title', jsonb_build_object(
            'tr', 'Yeni çerçeve kazandın: ' || coalesce(v_frame.name ->> 'tr', v_frame.code),
            'en', 'You earned a new frame: ' || coalesce(v_frame.name ->> 'en', v_frame.code)
          )
        ),
        'avatar_level:' || p_user_id::text || ':' || v_frame.id::text
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;

  return v_granted;
end;
$$;

revoke all on function public.sync_avatar_level_rewards(uuid) from public;
grant execute on function public.sync_avatar_level_rewards(uuid) to authenticated;

create or replace function public.handle_coin_ledger_avatar_levels()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'completed'
     and new.coin_kind = 'purchased'
     and new.entry_type in ('purchase', 'refund') then
    perform public.sync_avatar_level_rewards(new.user_id);
  end if;
  return new;
end;
$$;

revoke all on function public.handle_coin_ledger_avatar_levels() from public;

drop trigger if exists coin_ledger_avatar_levels on public.coin_ledger;
create trigger coin_ledger_avatar_levels
after insert on public.coin_ledger
for each row execute function public.handle_coin_ledger_avatar_levels();

-- ---------------------------------------------------------------------------
-- İstemci RPC'leri
-- ---------------------------------------------------------------------------
create or replace function public.get_avatar_frame_store()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_total bigint;
  v_equipped uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_total := public.user_total_purchased_coins(v_uid);
  select p.equipped_frame_id into v_equipped from public.profiles p where p.id = v_uid;

  return jsonb_build_object(
    'total_purchased_coins', v_total,
    'equipped_frame_id', v_equipped,
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', l.code,
        'name', l.name,
        'min_total_coins', l.min_total_coins,
        'sort_order', l.sort_order
      ) order by l.min_total_coins)
      from public.avatar_levels l
      where l.is_active
    ), '[]'::jsonb),
    'frames', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id,
        'code', f.code,
        'name', f.name,
        'description', f.description,
        'rarity', f.rarity,
        'collection', f.collection,
        'design', f.design,
        'image_url', f.image_url,
        'price_coins', f.price_coins,
        'level_code', f.level_code,
        'sort_order', f.sort_order,
        'owned', uf.user_id is not null,
        'source', uf.source,
        'granted_at', uf.granted_at
      ) order by f.sort_order, f.created_at)
      from public.avatar_frames f
      left join public.user_avatar_frames uf
        on uf.frame_id = f.id and uf.user_id = v_uid
      where f.is_active or uf.user_id is not null
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_avatar_frame_store() from public;
grant execute on function public.get_avatar_frame_store() to authenticated;

-- Avatar bileşenlerinin toplu çerçeve sorgusu (sohbet/keşfet/arama listeleri).
create or replace function public.get_equipped_frames(p_user_ids uuid[])
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', p.id,
    'frame', jsonb_build_object(
      'id', f.id,
      'code', f.code,
      'design', f.design,
      'image_url', f.image_url
    )
  )), '[]'::jsonb)
  from public.profiles p
  join public.avatar_frames f on f.id = p.equipped_frame_id
  where p.id = any (coalesce(p_user_ids, '{}'::uuid[]));
$$;

revoke all on function public.get_equipped_frames(uuid[]) from public;
grant execute on function public.get_equipped_frames(uuid[]) to authenticated;

create or replace function public.equip_avatar_frame(p_frame_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.user_avatar_frames
    where user_id = v_uid and frame_id = p_frame_id
  ) then
    raise exception 'frame_not_owned';
  end if;

  update public.profiles
  set equipped_frame_id = p_frame_id
  where id = v_uid;
end;
$$;

revoke all on function public.equip_avatar_frame(uuid) from public;
grant execute on function public.equip_avatar_frame(uuid) to authenticated;

create or replace function public.unequip_avatar_frame()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.profiles set equipped_frame_id = null where id = v_uid;
end;
$$;

revoke all on function public.unequip_avatar_frame() from public;
grant execute on function public.unequip_avatar_frame() to authenticated;

-- Ücretsiz çerçeve (price 0) koleksiyona eklenir; ledger hareketi oluşmaz.
create or replace function public.claim_free_avatar_frame(p_frame_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_frame public.avatar_frames;
  v_inserted integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_frame from public.avatar_frames where id = p_frame_id for update;
  if not found or not v_frame.is_active then
    raise exception 'frame_unavailable';
  end if;
  if v_frame.price_coins is distinct from 0 or v_frame.level_code is not null then
    raise exception 'frame_not_claimable';
  end if;

  insert into public.user_avatar_frames (user_id, frame_id, source, price_paid_coins)
  values (v_uid, p_frame_id, 'free', 0)
  on conflict (user_id, frame_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    raise exception 'already_owned';
  end if;

  return jsonb_build_object('frame_id', p_frame_id);
end;
$$;

revoke all on function public.claim_free_avatar_frame(uuid) from public;
grant execute on function public.claim_free_avatar_frame(uuid) to authenticated;

-- Coin ile çerçeve satın alma: tek transaction, çift kesinti yok.
create or replace function public.purchase_avatar_frame(p_frame_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_frame public.avatar_frames;
  v_wallet public.coin_wallets;
  v_inserted integer;
  v_bonus_spent integer := 0;
  v_purchased_spent integer := 0;
  v_price integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_frame from public.avatar_frames where id = p_frame_id for update;
  if not found or not v_frame.is_active then
    raise exception 'frame_unavailable';
  end if;
  if v_frame.level_code is not null then
    raise exception 'level_reward_only';
  end if;
  v_price := v_frame.price_coins;
  if v_price is null or v_price <= 0 then
    raise exception 'frame_not_for_sale';
  end if;
  if exists (
    select 1 from public.user_avatar_frames
    where user_id = v_uid and frame_id = p_frame_id
  ) then
    raise exception 'already_owned';
  end if;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet from public.coin_wallets where user_id = v_uid for update;
  if v_wallet.purchased_coins + v_wallet.bonus_coins < v_price then
    raise exception 'insufficient_coin_balance';
  end if;

  insert into public.user_avatar_frames (user_id, frame_id, source, price_paid_coins)
  values (v_uid, p_frame_id, 'purchase', v_price)
  on conflict (user_id, frame_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    raise exception 'already_owned';
  end if;

  v_bonus_spent := least(v_wallet.bonus_coins, v_price)::integer;
  v_purchased_spent := v_price - v_bonus_spent;

  if v_bonus_spent > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, frame_id, idempotency_key
    )
    values (
      v_uid, 'frame_purchase', 'bonus', -v_bonus_spent,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_spent,
      'completed', p_frame_id,
      'frame:' || v_uid::text || ':' || p_frame_id::text || ':bonus'
    );
  end if;

  if v_purchased_spent > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, frame_id, idempotency_key
    )
    values (
      v_uid, 'frame_purchase', 'purchased', -v_purchased_spent,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_spent,
      'completed', p_frame_id,
      'frame:' || v_uid::text || ':' || p_frame_id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
  set
    bonus_coins = bonus_coins - v_bonus_spent,
    purchased_coins = purchased_coins - v_purchased_spent,
    spent_coins = spent_coins + v_price,
    updated_at = now()
  where user_id = v_uid
  returning * into v_wallet;

  return jsonb_build_object(
    'frame_id', p_frame_id,
    'price_paid', v_price,
    'bonus_balance', v_wallet.bonus_coins,
    'purchased_balance', v_wallet.purchased_coins,
    'total_balance', v_wallet.bonus_coins + v_wallet.purchased_coins
  );
end;
$$;

revoke all on function public.purchase_avatar_frame(uuid) from public;
grant execute on function public.purchase_avatar_frame(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS ve yetkiler
-- ---------------------------------------------------------------------------
alter table public.avatar_levels enable row level security;
alter table public.avatar_frames enable row level security;
alter table public.user_avatar_frames enable row level security;

revoke all on public.avatar_levels from anon, authenticated;
revoke all on public.avatar_frames from anon, authenticated;
revoke all on public.user_avatar_frames from anon, authenticated;

grant select on public.avatar_levels to authenticated;
grant select on public.avatar_frames to authenticated;
grant select (user_id, frame_id, source, price_paid_coins, granted_at)
  on public.user_avatar_frames to authenticated;

create policy avatar_levels_select_authenticated
  on public.avatar_levels for select to authenticated
  using (true);

create policy avatar_frames_select_authenticated
  on public.avatar_frames for select to authenticated
  using (true);

create policy user_avatar_frames_select_own
  on public.user_avatar_frames for select to authenticated
  using (user_id = (select auth.uid()));

grant select (equipped_frame_id) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Yönetim RPC'leri
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values
  ('frames.view', 'Avatar çerçeve mağazası ve koleksiyonlar'),
  ('frames.manage', 'Avatar çerçevesi oluşturma, seviye ve atama yönetimi')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'frames.view'),
  ('super_admin', 'frames.manage'),
  ('admin', 'frames.view'),
  ('admin', 'frames.manage'),
  ('moderator', 'frames.view')
on conflict do nothing;

create or replace function public.admin_list_avatar_frames()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('frames.view');

  return jsonb_build_object(
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', l.code,
        'name', l.name,
        'min_total_coins', l.min_total_coins,
        'sort_order', l.sort_order,
        'is_active', l.is_active
      ) order by l.min_total_coins)
      from public.avatar_levels l
    ), '[]'::jsonb),
    'frames', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id,
        'code', f.code,
        'name', f.name,
        'description', f.description,
        'rarity', f.rarity,
        'collection', f.collection,
        'design', f.design,
        'image_url', f.image_url,
        'price_coins', f.price_coins,
        'level_code', f.level_code,
        'is_active', f.is_active,
        'sort_order', f.sort_order,
        'owned_count', (
          select count(*) from public.user_avatar_frames uf where uf.frame_id = f.id
        )
      ) order by f.sort_order, f.created_at)
      from public.avatar_frames f
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_list_avatar_frames() from public;
grant execute on function public.admin_list_avatar_frames() to authenticated;

create or replace function public.admin_upsert_avatar_frame(
  p_id uuid default null,
  p_code text default null,
  p_name jsonb default null,
  p_description jsonb default '{}'::jsonb,
  p_rarity text default 'common',
  p_collection text default null,
  p_design text default 'classic',
  p_image_url text default null,
  p_price_coins integer default null,
  p_level_code text default null,
  p_is_active boolean default true,
  p_sort_order smallint default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_design text := lower(btrim(coalesce(p_design, 'classic')));
  v_collection text := nullif(lower(btrim(coalesce(p_collection, ''))), '');
  v_level text := nullif(btrim(coalesce(p_level_code, '')), '');
  v_image text := nullif(btrim(coalesce(p_image_url, '')), '');
  v_row public.avatar_frames;
  v_before jsonb;
  v_sort smallint;
begin
  perform public.admin_require('frames.manage');

  if v_code !~ '^[a-z0-9_]{3,40}$' then
    raise exception 'invalid_frame_code';
  end if;
  if p_name is null or jsonb_typeof(p_name) <> 'object'
     or char_length(coalesce(p_name ->> 'en', '')) < 1 then
    raise exception 'invalid_frame_name';
  end if;
  if p_description is not null and jsonb_typeof(p_description) <> 'object' then
    raise exception 'invalid_frame_description';
  end if;
  if p_rarity not in ('common', 'rare', 'epic', 'legendary', 'mythic') then
    raise exception 'invalid_frame_rarity';
  end if;
  if v_design !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'invalid_frame_design';
  end if;
  if v_collection is not null and v_collection !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'invalid_frame_collection';
  end if;
  if v_image is not null and v_image !~ '^https://' then
    raise exception 'invalid_frame_image';
  end if;
  if p_price_coins is not null and p_price_coins < 0 then
    raise exception 'invalid_frame_price';
  end if;
  if p_price_coins is not null and v_level is not null then
    raise exception 'invalid_frame_price';
  end if;
  if v_level is not null and not exists (select 1 from public.avatar_levels where code = v_level) then
    raise exception 'invalid_frame_level';
  end if;

  if p_id is null then
    if exists (select 1 from public.avatar_frames where code = v_code) then
      raise exception 'frame_code_exists';
    end if;

    v_sort := coalesce(
      p_sort_order,
      (select (coalesce(max(sort_order), 0) + 10)::smallint from public.avatar_frames)
    );

    insert into public.avatar_frames (
      code, name, description, rarity, collection, design, image_url,
      price_coins, level_code, is_active, sort_order
    )
    values (
      v_code, p_name, coalesce(p_description, '{}'::jsonb), p_rarity,
      v_collection, v_design, v_image, p_price_coins, v_level,
      coalesce(p_is_active, true), v_sort
    )
    returning * into v_row;

    perform public.admin_log(
      'avatar_frame_created', 'avatar_frames', v_row.id::text,
      null, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
    );
  else
    select to_jsonb(f) into v_before from public.avatar_frames f where f.id = p_id;
    if v_before is null then
      raise exception 'frame_not_found';
    end if;

    update public.avatar_frames
    set
      code = v_code,
      name = p_name,
      description = coalesce(p_description, '{}'::jsonb),
      rarity = p_rarity,
      collection = v_collection,
      design = v_design,
      image_url = v_image,
      price_coins = p_price_coins,
      level_code = v_level,
      is_active = coalesce(p_is_active, true),
      sort_order = coalesce(
        p_sort_order,
        (select sort_order from public.avatar_frames where id = p_id)
      )
    where id = p_id
    returning * into v_row;

    perform public.admin_log(
      'avatar_frame_updated', 'avatar_frames', v_row.id::text,
      v_before, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
    );
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_upsert_avatar_frame(
  uuid, text, jsonb, jsonb, text, text, text, text, integer, text, boolean, smallint, text
) from public;
grant execute on function public.admin_upsert_avatar_frame(
  uuid, text, jsonb, jsonb, text, text, text, text, integer, text, boolean, smallint, text
) to authenticated;

create or replace function public.admin_upsert_avatar_level(
  p_code text,
  p_name jsonb,
  p_min_total_coins bigint,
  p_sort_order smallint default null,
  p_is_active boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_row public.avatar_levels;
  v_before jsonb;
  v_sort smallint;
begin
  perform public.admin_require('frames.manage');

  if v_code !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'invalid_level_code';
  end if;
  if p_name is null or jsonb_typeof(p_name) <> 'object'
     or char_length(coalesce(p_name ->> 'en', '')) < 1 then
    raise exception 'invalid_level_name';
  end if;
  if p_min_total_coins is null or p_min_total_coins < 0 then
    raise exception 'invalid_level_threshold';
  end if;
  if exists (
    select 1 from public.avatar_levels
    where min_total_coins = p_min_total_coins and code <> v_code
  ) then
    raise exception 'level_threshold_exists';
  end if;

  select to_jsonb(l) into v_before from public.avatar_levels l where l.code = v_code;

  if v_before is null then
    v_sort := coalesce(
      p_sort_order,
      (select (coalesce(max(sort_order), 0) + 10)::smallint from public.avatar_levels)
    );
    insert into public.avatar_levels (code, name, min_total_coins, sort_order, is_active)
    values (v_code, p_name, p_min_total_coins, v_sort, coalesce(p_is_active, true))
    returning * into v_row;
  else
    update public.avatar_levels
    set
      name = p_name,
      min_total_coins = p_min_total_coins,
      sort_order = coalesce(
        p_sort_order,
        (select sort_order from public.avatar_levels where code = v_code)
      ),
      is_active = coalesce(p_is_active, true)
    where code = v_code
    returning * into v_row;
  end if;

  perform public.admin_log(
    'avatar_level_upserted', 'avatar_levels', v_code,
    v_before, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
  );

  -- Eşik değişiklikleri mevcut satın alımlara hemen yansısın.
  perform public.sync_avatar_level_rewards(u) from (
    select distinct user_id as u from public.coin_ledger
  ) ledger_users;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_upsert_avatar_level(text, jsonb, bigint, smallint, boolean, text) from public;
grant execute on function public.admin_upsert_avatar_level(text, jsonb, bigint, smallint, boolean, text) to authenticated;

create or replace function public.admin_list_user_avatar_frames(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('frames.view');

  return jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'frame_id', uf.frame_id,
        'code', f.code,
        'name', f.name,
        'rarity', f.rarity,
        'source', uf.source,
        'price_paid_coins', uf.price_paid_coins,
        'granted_at', uf.granted_at
      ) order by uf.granted_at desc)
      from public.user_avatar_frames uf
      join public.avatar_frames f on f.id = uf.frame_id
      where uf.user_id = p_user_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_list_user_avatar_frames(uuid) from public;
grant execute on function public.admin_list_user_avatar_frames(uuid) to authenticated;

create or replace function public.admin_grant_avatar_frame(
  p_user_id uuid,
  p_frame_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inserted integer;
begin
  perform public.admin_require('frames.manage');

  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if p_frame_id is null or not exists (select 1 from public.avatar_frames where id = p_frame_id) then
    raise exception 'frame_not_found';
  end if;

  insert into public.user_avatar_frames (user_id, frame_id, source)
  values (p_user_id, p_frame_id, 'grant')
  on conflict (user_id, frame_id) do nothing;
  get diagnostics v_inserted = row_count;

  perform public.admin_log(
    'avatar_frame_granted', 'user_avatar_frames',
    p_user_id::text || ':' || p_frame_id::text,
    null,
    jsonb_build_object('user_id', p_user_id, 'frame_id', p_frame_id, 'inserted', v_inserted > 0),
    nullif(btrim(coalesce(p_reason, '')), '')
  );

  return jsonb_build_object('inserted', v_inserted > 0);
end;
$$;

revoke all on function public.admin_grant_avatar_frame(uuid, uuid, text) from public;
grant execute on function public.admin_grant_avatar_frame(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Yönetici çerçeve görseli yükleme (public okuma, yönetici yazma).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatar-frames', 'avatar-frames', true, 2097152,
        array['image/png', 'image/webp', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists avatar_frames_storage_read on storage.objects;
create policy avatar_frames_storage_read
  on storage.objects for select
  using (bucket_id = 'avatar-frames');

drop policy if exists avatar_frames_storage_insert on storage.objects;
create policy avatar_frames_storage_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatar-frames' and public.is_admin());

drop policy if exists avatar_frames_storage_update on storage.objects;
create policy avatar_frames_storage_update
  on storage.objects for update to authenticated
  using (bucket_id = 'avatar-frames' and public.is_admin())
  with check (bucket_id = 'avatar-frames' and public.is_admin());

drop policy if exists avatar_frames_storage_delete on storage.objects;
create policy avatar_frames_storage_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatar-frames' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Mevcut satın alımlar için geriye dönük ödül dağıtımı (idempotent).
-- ---------------------------------------------------------------------------
select public.sync_avatar_level_rewards(p.id) from public.profiles p;

commit;
