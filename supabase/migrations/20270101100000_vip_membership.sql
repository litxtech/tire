-- SIGO VIP üyelik çekirdeği: ürünler, ülke fiyatları, mağaza abonelikleri,
-- sunucu taraflı yetki (entitlement), olay/denetim günlüğü, keşfet görünürlüğü,
-- VIP çerçeveler, profil temaları, öncelikli destek ve bildirimler.
-- VIP, coin cüzdanından ve kazanç sisteminden tamamen bağımsızdır.

begin;

-- ---------------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------------

create table public.vip_products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  display_name text not null check (char_length(display_name) between 2 and 80),
  billing_period text not null check (billing_period in ('month', 'year')),
  apple_product_id text unique check (apple_product_id is null or char_length(apple_product_id) <= 100),
  google_product_id text unique check (google_product_id is null or char_length(google_product_id) <= 100),
  web_product_id text unique check (web_product_id is null or char_length(web_product_id) <= 100),
  is_active boolean not null default true,
  sort_order smallint not null default 100 check (sort_order between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger vip_products_set_updated_at
before update on public.vip_products
for each row execute function public.set_updated_at();

insert into public.vip_products
  (code, display_name, billing_period, apple_product_id, google_product_id, sort_order)
values
  ('sigo_vip_monthly', 'SIGO VIP Aylık', 'month', 'sigo_vip_monthly', 'sigo_vip_monthly', 10),
  ('sigo_vip_yearly',  'SIGO VIP Yıllık', 'year',  'sigo_vip_yearly',  'sigo_vip_yearly',  20)
on conflict (code) do nothing;

create table public.vip_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.vip_products (id) on delete cascade,
  country_code text not null default '*' check (country_code = '*' or country_code ~ '^[A-Z]{2}$'),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  price_minor integer not null check (price_minor >= 0 and price_minor <= 100000000),
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (product_id, country_code)
);

create trigger vip_prices_set_updated_at
before update on public.vip_prices
for each row execute function public.set_updated_at();

insert into public.vip_prices (product_id, country_code, currency, price_minor)
select p.id, v.country_code, v.currency, v.price_minor
from public.vip_products p
join (
  values
    ('sigo_vip_monthly', '*',  'USD', 1499),
    ('sigo_vip_monthly', 'US', 'USD', 1499),
    ('sigo_vip_monthly', 'TR', 'TRY', 49999),
    ('sigo_vip_yearly',  '*',  'USD', 14999),
    ('sigo_vip_yearly',  'US', 'USD', 14999),
    ('sigo_vip_yearly',  'TR', 'TRY', 499999)
) as v(code, country_code, currency, price_minor) on v.code = p.code
on conflict (product_id, country_code) do nothing;

create table public.vip_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.vip_products (id) on delete restrict,
  platform text not null check (platform in ('apple', 'google', 'web')),
  store_transaction_id text not null check (char_length(store_transaction_id) between 3 and 500),
  original_transaction_id text check (original_transaction_id is null or char_length(original_transaction_id) between 3 and 500),
  status text not null default 'active' check (status in (
    'trialing', 'active', 'grace_period', 'billing_retry',
    'cancelled', 'expired', 'refunded', 'revoked'
  )),
  environment text not null default 'production' check (environment in ('production', 'sandbox')),
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  price_minor integer check (price_minor is null or price_minor >= 0),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  auto_renew boolean not null default true,
  cancelled_at timestamptz,
  last_verified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform, store_transaction_id)
);

create trigger vip_subscriptions_set_updated_at
before update on public.vip_subscriptions
for each row execute function public.set_updated_at();

create index vip_subscriptions_user_idx
  on public.vip_subscriptions (user_id, created_at desc);

create index vip_subscriptions_status_expires_idx
  on public.vip_subscriptions (status, expires_at);

create unique index vip_subscriptions_one_active_uidx
  on public.vip_subscriptions (user_id)
  where status in ('trialing', 'active', 'grace_period');

create table public.vip_entitlements (
  code text primary key check (code ~ '^[a-z0-9_]{3,40}$'),
  display_name text not null,
  description text,
  is_enabled boolean not null default true,
  configuration jsonb not null default '{}'::jsonb check (jsonb_typeof(configuration) = 'object'),
  updated_at timestamptz not null default now()
);

create trigger vip_entitlements_set_updated_at
before update on public.vip_entitlements
for each row execute function public.set_updated_at();

insert into public.vip_entitlements (code, display_name, description)
values
  ('vip_badge', 'VIP rozeti', 'İsimlerin yanında ve avatarlarda altın VIP rozeti.'),
  ('vip_frames', 'VIP çerçeveleri', 'Altın, neon, elmas ve premium avatar çerçeveleri.'),
  ('vip_filters', 'Gelişmiş keşfet filtreleri', 'Dil, yaş aralığı, ülke ve görüntülü-hazır filtreleri.'),
  ('vip_visibility', 'Görünürlük avantajı', 'Keşfette kontrollü sıralama avantajı.'),
  ('vip_themes', 'VIP profil temaları', 'Altın, gece, neon ve gül profil temaları.'),
  ('vip_support_priority', 'Öncelikli destek', 'Destek taleplerinde öncelikli sıralama ve VIP etiketi.')
on conflict (code) do nothing;

create table public.vip_settings (
  id smallint primary key default 1 check (id = 1),
  visibility_enabled boolean not null default true,
  visibility_boost_percent smallint not null default 30 check (visibility_boost_percent between 0 and 50),
  expiry_reminder_days smallint not null default 3 check (expiry_reminder_days between 1 and 14),
  updated_at timestamptz not null default now()
);

insert into public.vip_settings (id) values (1) on conflict (id) do nothing;

create trigger vip_settings_set_updated_at
before update on public.vip_settings
for each row execute function public.set_updated_at();

create table public.vip_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subscription_id uuid references public.vip_subscriptions (id) on delete set null,
  event_type text not null check (event_type in (
    'started', 'renewed', 'payment_failed', 'expiring', 'expired',
    'cancelled', 'reactivated', 'refunded', 'revoked', 'replaced'
  )),
  platform text,
  product_code text,
  store_transaction_id text,
  dedupe_key text unique,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now()
);

create index vip_events_user_created_idx on public.vip_events (user_id, created_at desc);
create index vip_events_type_created_idx on public.vip_events (event_type, created_at desc);

-- VIP profil teması (yalnızca RPC ile yazılır; etkinlik sunucuda doğrulanır).
alter table public.profiles
  add column if not exists profile_theme text
  check (profile_theme is null or profile_theme in ('gold', 'midnight', 'neon', 'rose'));

-- ---------------------------------------------------------------------------
-- RLS ve izinler
-- ---------------------------------------------------------------------------

alter table public.vip_products enable row level security;
alter table public.vip_prices enable row level security;
alter table public.vip_subscriptions enable row level security;
alter table public.vip_entitlements enable row level security;
alter table public.vip_settings enable row level security;
alter table public.vip_events enable row level security;

revoke all on public.vip_products, public.vip_prices, public.vip_subscriptions,
  public.vip_entitlements, public.vip_settings, public.vip_events
  from public, anon, authenticated;

grant select on public.vip_products to authenticated;
grant select on public.vip_prices to authenticated;
grant select on public.vip_entitlements to authenticated;

create policy vip_products_read on public.vip_products
  for select to authenticated using (is_active);

create policy vip_prices_read on public.vip_prices
  for select to authenticated using (is_active);

create policy vip_entitlements_read on public.vip_entitlements
  for select to authenticated using (true);

grant select on public.vip_subscriptions to authenticated;
grant select on public.vip_events to authenticated;

create policy vip_subscriptions_select_own on public.vip_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

create policy vip_events_select_own on public.vip_events
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Sunucu taraflı yetki kontrolü
-- ---------------------------------------------------------------------------

create or replace function public.vip_active_for(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_uid is not null and exists (
    select 1
    from public.vip_subscriptions s
    where s.user_id = p_uid
      and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
      and s.expires_at > now()
  );
$$;

revoke all on function public.vip_active_for(uuid) from public;
grant execute on function public.vip_active_for(uuid) to authenticated;

create or replace function public.vip_entitled(p_uid uuid, p_code text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.vip_active_for(p_uid)
    and exists (
      select 1 from public.vip_entitlements e
      where e.code = p_code and e.is_enabled
    );
$$;

revoke all on function public.vip_entitled(uuid, text) from public;
grant execute on function public.vip_entitled(uuid, text) to authenticated;

-- Toplu rozet/tema çözümü (sohbet, arama, bildirim listeleri).
create or replace function public.get_vip_flags(p_user_ids uuid[])
returns table (user_id uuid, is_vip boolean, show_badge boolean, profile_theme text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with ids as (
    select distinct t.user_id
    from unnest((coalesce(p_user_ids, '{}'::uuid[]))[1:100]) as t(user_id)
  ),
  flags as (
    select
      i.user_id,
      public.vip_active_for(i.user_id) as is_vip,
      public.vip_entitled(i.user_id, 'vip_badge') as show_badge,
      public.vip_entitled(i.user_id, 'vip_themes') as show_theme
    from ids i
  )
  select
    f.user_id,
    f.is_vip,
    f.show_badge,
    case when f.show_theme then p.profile_theme else null end
  from flags f
  join public.profiles p on p.id = f.user_id;
$$;

revoke all on function public.get_vip_flags(uuid[]) from public;
grant execute on function public.get_vip_flags(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Bildirim üretimi (yalnızca sunucu içinden çağrılır)
-- ---------------------------------------------------------------------------

create or replace function public.vip_emit_event(
  p_user_id uuid,
  p_subscription_id uuid,
  p_event text,
  p_dedupe_key text,
  p_payload jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text;
  v_title text;
  v_body text;
  v_data jsonb;
  v_inserted uuid;
  v_product_code text;
begin
  insert into public.vip_events
    (user_id, subscription_id, event_type, dedupe_key, payload,
     platform, product_code, store_transaction_id)
  select
    p_user_id, p_subscription_id, p_event, p_dedupe_key,
    coalesce(p_payload, '{}'::jsonb),
    s.platform, pr.code, s.store_transaction_id
  from public.vip_subscriptions s
  join public.vip_products pr on pr.id = s.product_id
  where s.id = p_subscription_id
    and p_subscription_id is not null
  on conflict (dedupe_key) do nothing
  returning id into v_inserted;

  if v_inserted is null and p_subscription_id is not null then
    return false;
  end if;

  -- Plan değişimi iç olayıdır; kullanıcıya ayrı bildirim gönderilmez.
  if p_event = 'replaced' then
    return true;
  end if;

  select case when pp.language = 'tr' then 'tr' else 'en' end
  into v_lang
  from public.profiles_private pp
  where pp.user_id = p_user_id;

  v_lang := coalesce(v_lang, 'en');

  select pr.code into v_product_code
  from public.vip_subscriptions s
  join public.vip_products pr on pr.id = s.product_id
  where s.id = p_subscription_id;

  v_title := case p_event
    when 'started' then case when v_lang = 'tr' then 'SIGO VIP aktif!' else 'SIGO VIP is active!' end
    when 'renewed' then case when v_lang = 'tr' then 'VIP üyeliğin yenilendi' else 'Your VIP membership renewed' end
    when 'payment_failed' then case when v_lang = 'tr' then 'Ödeme alınamadı' else 'Payment failed' end
    when 'expiring' then case when v_lang = 'tr' then 'VIP üyeliğin yakında sona eriyor' else 'Your VIP membership ends soon' end
    when 'expired' then case when v_lang = 'tr' then 'VIP üyeliğin sona erdi' else 'Your VIP membership ended' end
    when 'cancelled' then case when v_lang = 'tr' then 'Otomatik yenileme kapatıldı' else 'Auto-renew turned off' end
    when 'reactivated' then case when v_lang = 'tr' then 'VIP üyeliğin yeniden aktif' else 'Your VIP membership is active again' end
    when 'refunded' then case when v_lang = 'tr' then 'VIP ödemen iade edildi' else 'Your VIP payment was refunded' end
    when 'revoked' then case when v_lang = 'tr' then 'VIP üyeliği iptal edildi' else 'Your VIP membership was revoked' end
    else case when v_lang = 'tr' then 'SIGO VIP' else 'SIGO VIP' end
  end;

  v_body := case p_event
    when 'started' then case when v_lang = 'tr' then 'Ayrıcalıkların hemen kullanılabilir. İyi eğlenceler!' else 'Your benefits are ready to use. Enjoy!' end
    when 'renewed' then case when v_lang = 'tr' then 'Ayrıcalıkların kesintisiz devam ediyor.' else 'Your benefits continue without interruption.' end
    when 'payment_failed' then case when v_lang = 'tr' then 'VIP üyeliğini sürdürmek için ödeme yöntemini güncelle.' else 'Update your payment method to keep your VIP membership.' end
    when 'expiring' then case when v_lang = 'tr' then 'Bitiş tarihini ve yenileme seçeneklerini VIP yönetim ekranında görebilirsin.' else 'See your end date and renewal options in VIP management.' end
    when 'expired' then case when v_lang = 'tr' then 'Ayrıcalıklar kapatıldı. İstediğin zaman yeniden katılabilirsin.' else 'Benefits are now off. You can rejoin anytime.' end
    when 'cancelled' then case when v_lang = 'tr' then 'Üyeliğin dönem sonuna kadar geçerli kalacak.' else 'Your membership stays active until the end of the period.' end
    when 'reactivated' then case when v_lang = 'tr' then 'Tüm VIP ayrıcalıkların yeniden açıldı.' else 'All your VIP benefits are back on.' end
    when 'refunded' then case when v_lang = 'tr' then 'VIP ayrıcalıkları kapatıldı.' else 'VIP benefits have been turned off.' end
    when 'revoked' then case when v_lang = 'tr' then 'VIP ayrıcalıkları kapatıldı.' else 'VIP benefits have been turned off.' end
    else case when v_lang = 'tr' then 'VIP yönetim ekranını açabilirsin.' else 'Open the VIP management screen.' end
  end;

  v_data := jsonb_build_object(
    'source', 'vip',
    'vip_event', p_event,
    'title', v_title,
    'body', v_body,
    'deep_link', '/vip/manage',
    'subscription_id', p_subscription_id,
    'product_code', v_product_code
  );

  insert into public.notifications (user_id, kind, entity_type, entity_id, data)
  values (p_user_id, 'system', 'vip_subscription', p_subscription_id, v_data);

  if exists (
    select 1 from public.push_devices d
    where d.user_id = p_user_id and not d.disabled
  ) and coalesce((
    select ppref.announcements from public.push_preferences ppref
    where ppref.user_id = p_user_id
  ), true) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'system',
      'vip:' || p_dedupe_key,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'kind', 'system',
        'data', v_data
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return true;
end;
$$;

revoke all on function public.vip_emit_event(uuid, uuid, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Mağaza doğrulama sonrası abonelik yazımı (yalnızca service_role)
-- ---------------------------------------------------------------------------

create or replace function public.vip_apply_store_subscription(
  p_user_id uuid,
  p_platform text,
  p_product_code text,
  p_store_transaction_id text,
  p_original_transaction_id text default null,
  p_status text default 'active',
  p_expires_at timestamptz default null,
  p_started_at timestamptz default now(),
  p_auto_renew boolean default true,
  p_environment text default 'production',
  p_country_code text default null,
  p_currency text default null,
  p_price_minor integer default null,
  p_raw jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_claims_role text := coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  );
  v_product public.vip_products;
  v_existing public.vip_subscriptions;
  v_sub public.vip_subscriptions;
  v_status text := lower(coalesce(p_status, 'active'));
  v_expires timestamptz;
  v_event text;
  v_dedupe text;
  v_price integer;
  v_currency text;
  v_country text;
  v_is_vip boolean;
  v_replaced integer := 0;
begin
  if v_claims_role not in ('', 'service_role') then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  if p_platform not in ('apple', 'google', 'web') then
    raise exception 'invalid_platform' using errcode = '22023';
  end if;
  if v_status not in (
    'trialing', 'active', 'grace_period', 'billing_retry',
    'cancelled', 'expired', 'refunded', 'revoked'
  ) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_store_transaction_id is null or char_length(p_store_transaction_id) < 3 then
    raise exception 'invalid_transaction' using errcode = '22023';
  end if;

  select * into v_product
  from public.vip_products
  where code = p_product_code and is_active
  limit 1;
  if not found then
    raise exception 'unknown_product' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtext('vip:' || p_platform || ':' || p_store_transaction_id));

  select * into v_existing
  from public.vip_subscriptions
  where platform = p_platform and store_transaction_id = p_store_transaction_id;

  if found and v_existing.user_id <> p_user_id then
    raise exception 'subscription_owned_by_other' using errcode = '42501';
  end if;

  v_expires := coalesce(p_expires_at, now());
  if v_status in ('refunded', 'revoked') then
    v_expires := least(v_expires, now());
  elsif v_existing.id is not null
        and v_status in ('active', 'trialing', 'grace_period', 'cancelled')
        and v_existing.expires_at > v_expires then
    -- Eski bir mağaza olayı yenilemeyi geriye saramaz.
    v_expires := v_existing.expires_at;
  end if;

  if v_status = 'active' and not coalesce(p_auto_renew, true) and v_expires > now() then
    v_status := 'cancelled';
  end if;

  v_country := nullif(upper(btrim(coalesce(p_country_code, ''))), '');
  v_currency := nullif(upper(btrim(coalesce(p_currency, ''))), '');
  v_price := p_price_minor;

  if v_price is null or v_currency is null then
    select pri.price_minor, pri.currency
    into v_price, v_currency
    from public.vip_prices pri
    where pri.product_id = v_product.id
      and pri.is_active
      and pri.country_code = coalesce(v_country, '*')
    limit 1;

    if v_price is null then
      select pri.price_minor, pri.currency
      into v_price, v_currency
      from public.vip_prices pri
      where pri.product_id = v_product.id and pri.is_active and pri.country_code = '*'
      limit 1;
    end if;
  end if;

  if v_country is null then
    select p.country_code::text into v_country
    from public.profiles p where p.id = p_user_id;
  end if;

  -- Aynı kullanıcı için başka bir aktif abonelik varsa yeni kayıttan ÖNCE
  -- kapatılır; böylece tek aktif abonelik kısıtı ihlal edilmez.
  if v_status in ('trialing', 'active', 'grace_period') and v_expires > now() then
    update public.vip_subscriptions s
    set status = 'expired',
        expires_at = now(),
        auto_renew = false,
        cancelled_at = coalesce(s.cancelled_at, now()),
        last_verified_at = now()
    where s.user_id = p_user_id
      and s.id <> coalesce(v_existing.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and s.status in ('trialing', 'active', 'grace_period')
      and s.expires_at > now();

    get diagnostics v_replaced = row_count;
  end if;

  if v_existing.id is null then
    v_event := 'started';

    insert into public.vip_subscriptions
      (user_id, product_id, platform, store_transaction_id, original_transaction_id,
       status, environment, country_code, currency, price_minor,
       started_at, expires_at, auto_renew, cancelled_at, last_verified_at)
    values
      (p_user_id, v_product.id, p_platform, p_store_transaction_id,
       coalesce(p_original_transaction_id, p_store_transaction_id),
       v_status, case when p_environment = 'sandbox' then 'sandbox' else 'production' end,
       v_country, v_currency, v_price,
       coalesce(p_started_at, now()), v_expires, coalesce(p_auto_renew, true),
       case when v_status = 'cancelled' then now() else null end, now())
    returning * into v_sub;

    v_dedupe := 'started:' || v_sub.id::text;
  else
    v_sub := v_existing;

    if v_status in ('refunded', 'revoked') and v_existing.status <> v_status then
      v_event := v_status;
    elsif v_status = 'billing_retry' and v_existing.status <> 'billing_retry' then
      v_event := 'payment_failed';
    elsif v_status in ('active', 'trialing', 'grace_period')
          and v_existing.status in ('expired', 'billing_retry', 'revoked', 'refunded', 'cancelled') then
      v_event := 'reactivated';
    elsif v_status in ('active', 'trialing', 'grace_period')
          and v_existing.status in ('active', 'trialing', 'grace_period')
          and v_expires > v_existing.expires_at + interval '1 minute' then
      v_event := 'renewed';
    elsif v_status = 'cancelled' and v_existing.status <> 'cancelled' then
      v_event := 'cancelled';
    elsif v_status = 'expired' and v_existing.status <> 'expired' then
      v_event := 'expired';
    end if;

    update public.vip_subscriptions set
      product_id = v_product.id,
      original_transaction_id = coalesce(v_existing.original_transaction_id, p_original_transaction_id, p_store_transaction_id),
      status = v_status,
      environment = case when p_environment = 'sandbox' then 'sandbox' else 'production' end,
      country_code = coalesce(v_country, v_existing.country_code),
      currency = coalesce(v_currency, v_existing.currency),
      price_minor = coalesce(v_price, v_existing.price_minor),
      started_at = least(v_existing.started_at, coalesce(p_started_at, v_existing.started_at)),
      expires_at = v_expires,
      auto_renew = coalesce(p_auto_renew, v_existing.auto_renew),
      cancelled_at = case
        when v_status = 'cancelled' then coalesce(v_existing.cancelled_at, now())
        when v_status in ('active', 'trialing', 'grace_period') then null
        else v_existing.cancelled_at
      end,
      last_verified_at = now()
    where id = v_existing.id
    returning * into v_sub;

    v_dedupe := case
      when v_event = 'renewed' then 'renewed:' || v_sub.id::text || ':' || extract(epoch from v_expires)::bigint::text
      when v_event = 'reactivated' then 'reactivated:' || v_sub.id::text || ':' || extract(epoch from v_expires)::bigint::text
      when v_event = 'cancelled' then 'cancelled:' || v_sub.id::text || ':' || extract(epoch from v_expires)::bigint::text
      when v_event = 'payment_failed' then 'failed:' || v_sub.id::text || ':' || to_char(now(), 'YYYYMMDD')
      when v_event in ('refunded', 'revoked', 'expired') then v_event || ':' || v_sub.id::text
      else 'event:' || v_sub.id::text || ':' || extract(epoch from now())::bigint::text
    end;
  end if;

  -- Eski plan kapatıldıysa iç olay kaydı düşülür (kullanıcıya bildirim gitmez).
  if v_replaced > 0 then
    perform public.vip_emit_event(
      p_user_id, v_sub.id, 'replaced',
      'replaced:' || v_sub.id::text,
      jsonb_build_object('raw', coalesce(p_raw, '{}'::jsonb))
    );
  end if;

  if v_event in ('started', 'renewed', 'payment_failed', 'cancelled', 'reactivated', 'refunded', 'revoked', 'expired') then
    perform public.vip_emit_event(
      p_user_id, v_sub.id, v_event, v_dedupe,
      jsonb_build_object(
        'platform', p_platform,
        'environment', p_environment,
        'raw', coalesce(p_raw, '{}'::jsonb)
      )
    );
  end if;

  v_is_vip := public.vip_active_for(p_user_id);

  return jsonb_build_object(
    'ok', true,
    'is_vip', v_is_vip,
    'event', v_event,
    'subscription', jsonb_build_object(
      'id', v_sub.id,
      'status', v_sub.status,
      'expires_at', v_sub.expires_at,
      'auto_renew', v_sub.auto_renew,
      'product_code', v_product.code
    )
  );
end;
$$;

revoke all on function public.vip_apply_store_subscription(
  uuid, text, text, text, text, text, timestamptz, timestamptz,
  boolean, text, text, text, integer, jsonb
) from public, anon, authenticated;
grant execute on function public.vip_apply_store_subscription(
  uuid, text, text, text, text, text, timestamptz, timestamptz,
  boolean, text, text, text, integer, jsonb
) to service_role;

-- Cron: süresi dolan/bitmek üzere olan abonelikleri işler (service_role).
create or replace function public.vip_process_expirations()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_claims_role text := coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  );
  v_sub public.vip_subscriptions;
  v_expired integer := 0;
  v_reminded integer := 0;
  v_reminder_days integer;
begin
  if v_claims_role not in ('', 'service_role') then
    raise exception 'service_role_required' using errcode = '42501';
  end if;

  select coalesce(expiry_reminder_days, 3) into v_reminder_days
  from public.vip_settings where id = 1;
  v_reminder_days := coalesce(v_reminder_days, 3);

  for v_sub in
    select * from public.vip_subscriptions
    where status in ('trialing', 'active', 'grace_period', 'cancelled', 'billing_retry')
      and expires_at <= now()
  loop
    update public.vip_subscriptions
    set status = 'expired', auto_renew = false, last_verified_at = now()
    where id = v_sub.id;

    if public.vip_emit_event(
      v_sub.user_id, v_sub.id, 'expired', 'expired:' || v_sub.id::text, '{}'::jsonb
    ) then
      v_expired := v_expired + 1;
    end if;
  end loop;

  for v_sub in
    select * from public.vip_subscriptions
    where status in ('trialing', 'active', 'grace_period', 'cancelled')
      and expires_at > now()
      and expires_at <= now() + make_interval(days => v_reminder_days)
  loop
    if public.vip_emit_event(
      v_sub.user_id, v_sub.id, 'expiring',
      'expiring:' || v_sub.id::text || ':' || extract(epoch from v_sub.expires_at)::bigint::text,
      jsonb_build_object('expires_at', v_sub.expires_at, 'auto_renew', v_sub.auto_renew)
    ) then
      v_reminded := v_reminded + 1;
    end if;
  end loop;

  return jsonb_build_object('expired', v_expired, 'reminded', v_reminded);
end;
$$;

revoke all on function public.vip_process_expirations() from public, anon, authenticated;
grant execute on function public.vip_process_expirations() to service_role;

-- ---------------------------------------------------------------------------
-- Kendi üyelik durumu
-- ---------------------------------------------------------------------------

create or replace function public.get_my_vip_status()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.vip_subscriptions;
  v_effective text := 'none';
  v_is_vip boolean := false;
  v_products jsonb;
  v_entitlements jsonb;
  v_history jsonb;
  v_theme text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.vip_subscriptions
  set status = 'expired', auto_renew = false
  where user_id = v_uid
    and status in ('trialing', 'active', 'grace_period', 'cancelled', 'billing_retry')
    and expires_at <= now();

  select * into v_sub
  from public.vip_subscriptions s
  where s.user_id = v_uid
  order by
    (s.expires_at > now()
      and s.status in ('trialing', 'active', 'grace_period', 'cancelled', 'billing_retry')) desc,
    s.expires_at desc
  limit 1;

  if v_sub.id is not null then
    v_effective := v_sub.status;
    v_is_vip := v_sub.expires_at > now()
      and v_sub.status in ('trialing', 'active', 'grace_period', 'cancelled');
  end if;

  select p.profile_theme into v_theme from public.profiles p where p.id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', pr.code,
    'display_name', pr.display_name,
    'billing_period', pr.billing_period,
    'apple_product_id', pr.apple_product_id,
    'google_product_id', pr.google_product_id,
    'web_product_id', pr.web_product_id,
    'sort_order', pr.sort_order,
    'prices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country_code', pri.country_code,
        'currency', pri.currency,
        'price_minor', pri.price_minor
      ) order by (pri.country_code = '*'), pri.country_code)
      from public.vip_prices pri
      where pri.product_id = pr.id and pri.is_active
    ), '[]'::jsonb)
  ) order by pr.sort_order), '[]'::jsonb)
  into v_products
  from public.vip_products pr
  where pr.is_active;

  select coalesce(jsonb_agg(e.code order by e.code), '[]'::jsonb)
  into v_entitlements
  from public.vip_entitlements e
  where e.is_enabled and v_is_vip;

  select coalesce(jsonb_agg(jsonb_build_object(
    'event_type', h.event_type,
    'created_at', h.created_at,
    'product_code', h.product_code,
    'platform', h.platform
  ) order by h.created_at desc), '[]'::jsonb)
  into v_history
  from (
    select * from public.vip_events
    where user_id = v_uid
    order by created_at desc
    limit 20
  ) h;

  return jsonb_build_object(
    'is_vip', v_is_vip,
    'status', v_effective,
    'server_now', now(),
    'profile_theme', v_theme,
    'subscription', case when v_sub.id is null then null else jsonb_build_object(
      'id', v_sub.id,
      'product_code', (select pr.code from public.vip_products pr where pr.id = v_sub.product_id),
      'product_name', (select pr.display_name from public.vip_products pr where pr.id = v_sub.product_id),
      'billing_period', (select pr.billing_period from public.vip_products pr where pr.id = v_sub.product_id),
      'platform', v_sub.platform,
      'status', v_effective,
      'started_at', v_sub.started_at,
      'expires_at', v_sub.expires_at,
      'auto_renew', v_sub.auto_renew,
      'cancelled_at', v_sub.cancelled_at,
      'price_minor', v_sub.price_minor,
      'currency', v_sub.currency,
      'country_code', v_sub.country_code
    ) end,
    'entitlements', v_entitlements,
    'products', v_products,
    'history', v_history
  );
end;
$$;

revoke all on function public.get_my_vip_status() from public;
grant execute on function public.get_my_vip_status() to authenticated;

-- ---------------------------------------------------------------------------
-- Profil temaları
-- ---------------------------------------------------------------------------

create or replace function public.set_profile_theme(p_theme text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_theme text := nullif(btrim(coalesce(p_theme, '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_theme is not null and v_theme not in ('gold', 'midnight', 'neon', 'rose') then
    raise exception 'invalid_theme' using errcode = '22023';
  end if;
  if v_theme is not null and not public.vip_entitled(v_uid, 'vip_themes') then
    raise exception 'vip_required' using errcode = '42501';
  end if;

  update public.profiles set profile_theme = v_theme where id = v_uid;
  return jsonb_build_object('profile_theme', v_theme);
end;
$$;

revoke all on function public.set_profile_theme(text) from public;
grant execute on function public.set_profile_theme(text) to authenticated;

-- ---------------------------------------------------------------------------
-- VIP avatar çerçeveleri
-- ---------------------------------------------------------------------------

alter table public.avatar_frames
  add column if not exists vip_only boolean not null default false;

insert into public.avatar_frames
  (code, name, description, rarity, collection, design, vip_only, sort_order)
values
  ('vip_gold_ring',
   '{"tr":"VIP Altın","en":"VIP Gold"}',
   '{"tr":"SIGO VIP üyelerine özel altın çerçeve.","en":"Gold frame exclusive to SIGO VIP members."}',
   'legendary', 'vip', 'gold', true, 210),
  ('vip_neon_ring',
   '{"tr":"VIP Neon","en":"VIP Neon"}',
   '{"tr":"SIGO VIP üyelerine özel neon çerçeve.","en":"Neon frame exclusive to SIGO VIP members."}',
   'epic', 'vip', 'neon', true, 211),
  ('vip_diamond_ring',
   '{"tr":"VIP Elmas","en":"VIP Diamond"}',
   '{"tr":"SIGO VIP üyelerine özel elmas çerçeve.","en":"Diamond frame exclusive to SIGO VIP members."}',
   'legendary', 'vip', 'diamond', true, 212),
  ('vip_premium_ring',
   '{"tr":"VIP Premium","en":"VIP Premium"}',
   '{"tr":"SIGO VIP üyelerine özel premium çerçeve.","en":"Premium frame exclusive to SIGO VIP members."}',
   'mythic', 'vip', 'royal_vip', true, 213)
on conflict (code) do nothing;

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
  v_is_vip boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_total := public.user_total_purchased_coins(v_uid);
  v_is_vip := public.vip_entitled(v_uid, 'vip_frames');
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
        'vip_only', f.vip_only,
        'sort_order', f.sort_order,
        'owned', uf.user_id is not null or (f.vip_only and v_is_vip),
        'source', coalesce(uf.source, case when f.vip_only and v_is_vip then 'vip' else null end),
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
  where p.id = any (coalesce(p_user_ids, '{}'::uuid[]))
    and (not f.vip_only or public.vip_entitled(p.id, 'vip_frames'));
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
  v_frame public.avatar_frames;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_frame from public.avatar_frames where id = p_frame_id;
  if not found then
    raise exception 'frame_not_found';
  end if;
  if v_frame.vip_only then
    if not public.vip_entitled(v_uid, 'vip_frames') then
      raise exception 'vip_required';
    end if;
  elsif not exists (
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

-- ---------------------------------------------------------------------------
-- Keşfet: VIP rozeti, gelişmiş filtreler ve kontrollü görünürlük avantajı
-- ---------------------------------------------------------------------------

drop function if exists public.discover_users(text[], boolean, integer, integer, text, integer, integer);

create or replace function public.discover_users(
  p_country_codes text[] default null,
  p_online_only boolean default false,
  p_min_price integer default 20,
  p_max_price integer default 70,
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0,
  p_language_codes text[] default null,
  p_min_age integer default null,
  p_max_age integer default null,
  p_video_ready boolean default false
)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  country_code text,
  price_per_minute smallint,
  created_at timestamptz,
  is_online boolean,
  last_seen_at timestamptz,
  is_vip boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_flags as (
    select
      v.uid,
      public.vip_entitled(v.uid, 'vip_filters') as can_filter,
      public.vip_active_for(v.uid) as viewer_is_vip
    from viewer v
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  settings as (
    select
      coalesce((select visibility_enabled from public.vip_settings where id = 1), true) as vis_enabled,
      coalesce((select visibility_boost_percent from public.vip_settings where id = 1), 30) as boost_percent
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join viewer_flags vf
    cross join term t
    where vf.uid is not null
      and p.id <> vf.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = vf.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = vf.uid)
      )
      and (
        p_country_codes is null
        or cardinality(p_country_codes) = 0
        or p.country_code::text = any (p_country_codes)
      )
      and p.price_per_minute >= least(greatest(coalesce(p_min_price, 20), 20), 70)
      and p.price_per_minute <= greatest(least(coalesce(p_max_price, 70), 70), 20)
      and (
        t.q is null
        or p.username_lower like '%' || t.q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.bio, '')) like '%' || t.q || '%'
      )
      and (
        not p_online_only
        or coalesce(up.last_seen_at > now() - interval '2 minutes', false)
      )
      -- VIP filtreleri yalnızca yetkili üyeler için uygulanır; diğerleri yok sayılır.
      and (
        not vf.can_filter
        or p_language_codes is null
        or cardinality(p_language_codes) = 0
        or pp.language = any (p_language_codes)
      )
      and (
        not vf.can_filter
        or p_min_age is null
        or pp.birth_date <= (current_date - make_interval(years => least(greatest(p_min_age, 18), 99)))::date
      )
      and (
        not vf.can_filter
        or p_max_age is null
        or pp.birth_date >= (current_date - make_interval(years => least(greatest(p_max_age, 18), 99) + 1))::date
      )
      and (
        not p_video_ready
        or not vf.can_filter
        or (
          coalesce(up.last_seen_at > now() - interval '2 minutes', false)
          and not exists (
            select 1 from public.calls c
            where c.status = 'accepted'
              and (c.caller_id = p.id or c.callee_id = p.id)
          )
        )
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip
  from candidates c
  cross join settings st
  order by
    c.is_online desc,
    (
      extract(epoch from (now() - coalesce(c.raw_last_seen, now() - interval '30 days')))
      * case
          when c.is_vip and st.vis_enabled and public.vip_entitled(c.id, 'vip_visibility')
            then 1 - (st.boost_percent / 100.0)
          else 1
        end
    ) asc,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.discover_users(
  text[], boolean, integer, integer, text, integer, integer,
  text[], integer, integer, boolean
) from public;
grant execute on function public.discover_users(
  text[], boolean, integer, integer, text, integer, integer,
  text[], integer, integer, boolean
) to authenticated;

-- ---------------------------------------------------------------------------
-- Öncelikli destek: VIP etiketi, sıralama ve yanıt bildirimi
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_support_tickets(
  p_status text default null,
  p_search text default null,
  p_assigned_to_me boolean default false,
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
  perform public.admin_require('support.view');

  select count(*)
  into v_total
  from public.support_tickets s
  join public.profiles pr on pr.id = s.user_id
  where (nullif(p_status, '') is null or s.status = p_status::public.support_ticket_status)
    and (not coalesce(p_assigned_to_me, false) or s.assigned_to = (select auth.uid()))
    and (v_search is null
         or s.id::text ilike '%' || v_search || '%'
         or s.subject ilike '%' || v_search || '%'
         or pr.username ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.priority desc, t.last_message_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id, s.user_id, pr.username, s.category, s.subject, s.status,
      s.assigned_to, ap.username as assigned_username,
      s.last_message_at, s.created_at, s.updated_at, s.closed_at,
      public.vip_active_for(s.user_id) as is_vip,
      (s.status not in ('resolved', 'closed') and public.vip_entitled(s.user_id, 'vip_support_priority')) as priority,
      (select count(*) from public.support_ticket_messages m where m.ticket_id = s.id) as message_count
    from public.support_tickets s
    join public.profiles pr on pr.id = s.user_id
    left join public.profiles ap on ap.id = s.assigned_to
    where (nullif(p_status, '') is null or s.status = p_status::public.support_ticket_status)
      and (not coalesce(p_assigned_to_me, false) or s.assigned_to = (select auth.uid()))
      and (v_search is null
           or s.id::text ilike '%' || v_search || '%'
           or s.subject ilike '%' || v_search || '%'
           or pr.username ilike '%' || v_search || '%')
    order by s.last_message_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_support_tickets(text, text, boolean, integer, integer) from public;
grant execute on function public.admin_list_support_tickets(text, text, boolean, integer, integer) to authenticated;

create or replace function public.admin_get_support_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ticket jsonb;
  v_messages jsonb;
begin
  perform public.admin_require('support.view');

  select to_jsonb(t) into v_ticket
  from (
    select
      s.*, pr.username, pr.country_code,
      ap.username as assigned_username,
      public.vip_active_for(s.user_id) as is_vip,
      case when public.admin_has_permission('users.email.view')
        then (select u.email from auth.users u where u.id = s.user_id) else null end as email
    from public.support_tickets s
    join public.profiles pr on pr.id = s.user_id
    left join public.profiles ap on ap.id = s.assigned_to
    where s.id = p_ticket_id
  ) t;

  if v_ticket is null then
    raise exception 'ticket_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'author_id', m.author_id,
    'author_role', m.author_role,
    'author_username', (select p.username from public.profiles p where p.id = m.author_id),
    'body', m.body,
    'created_at', m.created_at
  ) order by m.created_at), '[]'::jsonb)
  into v_messages
  from public.support_ticket_messages m
  where m.ticket_id = p_ticket_id;

  return jsonb_build_object('ticket', v_ticket, 'messages', v_messages);
end;
$$;

revoke all on function public.admin_get_support_ticket(uuid) from public;
grant execute on function public.admin_get_support_ticket(uuid) to authenticated;

create or replace function public.vip_support_reply_notify()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ticket public.support_tickets;
  v_lang text;
  v_title text;
  v_body text;
begin
  if new.author_role <> 'admin' then
    return new;
  end if;

  select * into v_ticket from public.support_tickets where id = new.ticket_id;
  if not found then
    return new;
  end if;

  select case when pp.language = 'tr' then 'tr' else 'en' end
  into v_lang
  from public.profiles_private pp
  where pp.user_id = v_ticket.user_id;
  v_lang := coalesce(v_lang, 'en');

  v_title := case when v_lang = 'tr' then 'Destek talebine yanıt geldi' else 'New reply to your support ticket' end;
  v_body := left(new.body, 140);

  insert into public.notifications (user_id, kind, entity_type, entity_id, data)
  values (
    v_ticket.user_id,
    'system',
    'support_ticket',
    v_ticket.id,
    jsonb_build_object(
      'source', 'support',
      'title', v_title,
      'body', v_body,
      'ticket_id', v_ticket.id,
      'subject', v_ticket.subject,
      'deep_link', '/help/' || v_ticket.id::text
    )
  );

  if exists (
    select 1 from public.push_devices d
    where d.user_id = v_ticket.user_id and not d.disabled
  ) and coalesce((
    select ppref.announcements from public.push_preferences ppref
    where ppref.user_id = v_ticket.user_id
  ), true) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_ticket.user_id,
      'system',
      'support_reply:' || new.id::text,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'kind', 'system',
        'data', jsonb_build_object(
          'source', 'support',
          'ticket_id', v_ticket.id,
          'deep_link', '/help/' || v_ticket.id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists vip_support_reply_notify on public.support_ticket_messages;
create trigger vip_support_reply_notify
after insert on public.support_ticket_messages
for each row execute function public.vip_support_reply_notify();

-- ---------------------------------------------------------------------------
-- Admin yetkileri
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values
  ('vip.view', 'VIP aboneliklerini, ürünleri ve raporları görüntüleme'),
  ('vip.manage', 'VIP ürünlerini, fiyatlarını, ayrıcalıklarını ve görünürlüğünü yönetme')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'vip.view'),
  ('super_admin', 'vip.manage'),
  ('admin', 'vip.view'),
  ('admin', 'vip.manage'),
  ('finance', 'vip.view'),
  ('support', 'vip.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Admin uçları
-- ---------------------------------------------------------------------------

create or replace function public.admin_vip_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.admin_require('vip.view');

  select jsonb_build_object(
    'total', (select count(*) from public.vip_subscriptions),
    'active', (
      select count(*) from public.vip_subscriptions s
      where s.status in ('trialing', 'active', 'grace_period')
        and s.expires_at > now()
    ),
    'trialing', (
      select count(*) from public.vip_subscriptions s
      where s.status = 'trialing' and s.expires_at > now()
    ),
    'grace', (
      select count(*) from public.vip_subscriptions s
      where s.status = 'grace_period' and s.expires_at > now()
    ),
    'billing_retry', (
      select count(*) from public.vip_subscriptions s
      where s.status = 'billing_retry' and s.expires_at > now()
    ),
    'cancelled', (
      select count(*) from public.vip_subscriptions s
      where s.status = 'cancelled' and s.expires_at > now()
    ),
    'expired', (select count(*) from public.vip_subscriptions where status = 'expired'),
    'refunded_revoked', (
      select count(*) from public.vip_subscriptions where status in ('refunded', 'revoked')
    ),
    'monthly_active', (
      select count(*) from public.vip_subscriptions s
      join public.vip_products pr on pr.id = s.product_id
      where pr.billing_period = 'month'
        and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        and s.expires_at > now()
    ),
    'yearly_active', (
      select count(*) from public.vip_subscriptions s
      join public.vip_products pr on pr.id = s.product_id
      where pr.billing_period = 'year'
        and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        and s.expires_at > now()
    ),
    'new_7d', (select count(*) from public.vip_events where event_type = 'started' and created_at > now() - interval '7 days'),
    'new_30d', (select count(*) from public.vip_events where event_type = 'started' and created_at > now() - interval '30 days'),
    'churn_30d', (
      select count(*) from public.vip_events
      where event_type in ('expired', 'refunded', 'revoked') and created_at > now() - interval '30 days'
    ),
    'by_platform', coalesce((
      select jsonb_agg(jsonb_build_object(
        'platform', t.platform,
        'count', t.cnt
      ) order by t.cnt desc)
      from (
        select platform, count(*) as cnt
        from public.vip_subscriptions
        where expires_at > now()
          and status in ('trialing', 'active', 'grace_period', 'cancelled')
        group by platform
      ) t
    ), '[]'::jsonb),
    'by_country', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country_code', t.country_code,
        'count', t.cnt
      ) order by t.cnt desc)
      from (
        select coalesce(country_code, '??') as country_code, count(*) as cnt
        from public.vip_subscriptions
        where expires_at > now()
          and status in ('trialing', 'active', 'grace_period', 'cancelled')
        group by coalesce(country_code, '??')
        order by count(*) desc
        limit 12
      ) t
    ), '[]'::jsonb),
    'revenue_by_currency', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency', t.currency,
        'active_count', t.active_count,
        'mrr_minor', t.mrr_minor
      ) order by t.mrr_minor desc)
      from (
        select
          coalesce(s.currency, 'USD') as currency,
          count(*) as active_count,
          sum(
            case when pr.billing_period = 'year'
              then coalesce(s.price_minor, 0) / 12.0
              else coalesce(s.price_minor, 0)
            end
          )::bigint as mrr_minor
        from public.vip_subscriptions s
        join public.vip_products pr on pr.id = s.product_id
        where s.expires_at > now()
          and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        group by coalesce(s.currency, 'USD')
      ) t
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_vip_overview() from public;
grant execute on function public.admin_vip_overview() to authenticated;

create or replace function public.admin_list_vip_subscriptions(
  p_search text default null,
  p_status text default null,
  p_platform text default null,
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
  perform public.admin_require('vip.view');

  select count(*)
  into v_total
  from public.vip_subscriptions s
  join public.profiles pr on pr.id = s.user_id
  where (v_search is null
         or pr.username ilike '%' || v_search || '%'
         or pr.public_id ilike '%' || v_search || '%'
         or s.store_transaction_id ilike '%' || v_search || '%')
    and (nullif(p_status, '') is null
         or s.status = p_status
         or (p_status = 'active_effective' and s.status in ('trialing', 'active', 'grace_period', 'cancelled') and s.expires_at > now()));

  select coalesce(jsonb_agg(to_jsonb(t) order by t.expires_at desc, t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id, s.user_id, pr.username, pr.public_id, pr.avatar_url,
      pr.country_code as profile_country, s.status as stored_status,
      case
        when s.status in ('trialing', 'active', 'grace_period', 'cancelled') and s.expires_at <= now() then 'expired'
        else s.status
      end as status,
      s.platform, s.environment,
      p.code as product_code, p.display_name as product_name, p.billing_period,
      s.started_at, s.expires_at, s.auto_renew, s.cancelled_at,
      s.price_minor, s.currency, s.country_code,
      s.last_verified_at, s.created_at,
      s.store_transaction_id, s.original_transaction_id
    from public.vip_subscriptions s
    join public.profiles pr on pr.id = s.user_id
    join public.vip_products p on p.id = s.product_id
    where (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or pr.public_id ilike '%' || v_search || '%'
           or s.store_transaction_id ilike '%' || v_search || '%')
      and (nullif(p_platform, '') is null or s.platform = p_platform)
      and (nullif(p_status, '') is null
           or s.status = p_status
           or (p_status = 'active_effective' and s.status in ('trialing', 'active', 'grace_period', 'cancelled') and s.expires_at > now()))
    order by s.expires_at desc, s.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_vip_subscriptions(text, text, text, integer, integer) from public;
grant execute on function public.admin_list_vip_subscriptions(text, text, text, integer, integer) to authenticated;

create or replace function public.admin_list_vip_products()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require('vip.view');

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'code', p.code,
    'display_name', p.display_name,
    'billing_period', p.billing_period,
    'apple_product_id', p.apple_product_id,
    'google_product_id', p.google_product_id,
    'web_product_id', p.web_product_id,
    'is_active', p.is_active,
    'sort_order', p.sort_order,
    'prices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pri.id,
        'country_code', pri.country_code,
        'currency', pri.currency,
        'price_minor', pri.price_minor,
        'is_active', pri.is_active,
        'updated_at', pri.updated_at
      ) order by (pri.country_code = '*') desc, pri.country_code)
      from public.vip_prices pri
      where pri.product_id = p.id
    ), '[]'::jsonb)
  ) order by p.sort_order, p.code), '[]'::jsonb)
  into v_rows
  from public.vip_products p;

  return jsonb_build_object('products', v_rows);
end;
$$;

revoke all on function public.admin_list_vip_products() from public;
grant execute on function public.admin_list_vip_products() to authenticated;

create or replace function public.admin_upsert_vip_product(
  p_id uuid default null,
  p_code text default null,
  p_display_name text default null,
  p_billing_period text default 'month',
  p_apple_product_id text default null,
  p_google_product_id text default null,
  p_web_product_id text default null,
  p_is_active boolean default true,
  p_sort_order integer default 100,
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
  v_id uuid := p_id;
begin
  perform public.admin_require('vip.manage');

  if p_display_name is null or char_length(btrim(p_display_name)) < 2 then
    raise exception 'invalid_display_name';
  end if;
  if p_billing_period not in ('month', 'year') then
    raise exception 'invalid_billing_period';
  end if;
  if p_sort_order is null or p_sort_order < 1 or p_sort_order > 1000 then
    raise exception 'invalid_sort_order';
  end if;

  if v_id is not null then
    select to_jsonb(p) into v_before from public.vip_products p where p.id = v_id;
    if v_before is null then
      raise exception 'product_not_found';
    end if;

    update public.vip_products p set
      display_name = btrim(p_display_name),
      billing_period = p_billing_period,
      apple_product_id = nullif(btrim(coalesce(p_apple_product_id, '')), ''),
      google_product_id = nullif(btrim(coalesce(p_google_product_id, '')), ''),
      web_product_id = nullif(btrim(coalesce(p_web_product_id, '')), ''),
      is_active = coalesce(p_is_active, true),
      sort_order = p_sort_order
    where p.id = v_id;
  else
    if p_code is null or p_code !~ '^[a-z0-9_]{3,40}$' then
      raise exception 'invalid_product_code';
    end if;

    insert into public.vip_products
      (code, display_name, billing_period, apple_product_id, google_product_id,
       web_product_id, is_active, sort_order)
    values
      (p_code, btrim(p_display_name), p_billing_period,
       nullif(btrim(coalesce(p_apple_product_id, '')), ''),
       nullif(btrim(coalesce(p_google_product_id, '')), ''),
       nullif(btrim(coalesce(p_web_product_id, '')), ''),
       coalesce(p_is_active, true), p_sort_order)
    on conflict (code) do update set
      display_name = excluded.display_name,
      billing_period = excluded.billing_period,
      apple_product_id = excluded.apple_product_id,
      google_product_id = excluded.google_product_id,
      web_product_id = excluded.web_product_id,
      is_active = excluded.is_active,
      sort_order = excluded.sort_order
    returning id into v_id;

    select to_jsonb(p) into v_before from public.vip_products p where p.id = v_id;
  end if;

  select to_jsonb(p) into v_after from public.vip_products p where p.id = v_id;

  perform public.admin_log(
    'vip_product_upserted', 'vip_products', v_id::text,
    v_before, v_after, nullif(btrim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$$;

revoke all on function public.admin_upsert_vip_product(uuid, text, text, text, text, text, text, boolean, integer, text) from public;
grant execute on function public.admin_upsert_vip_product(uuid, text, text, text, text, text, text, boolean, integer, text) to authenticated;

create or replace function public.admin_upsert_vip_price(
  p_product_id uuid,
  p_country_code text,
  p_currency text,
  p_price_minor integer,
  p_is_active boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_country text := upper(btrim(coalesce(p_country_code, '*')));
  v_currency text := upper(btrim(coalesce(p_currency, '')));
  v_before jsonb;
  v_after jsonb;
  v_id uuid;
begin
  perform public.admin_require('vip.manage');

  if not exists (select 1 from public.vip_products where id = p_product_id) then
    raise exception 'product_not_found';
  end if;
  if v_country <> '*' and v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country';
  end if;
  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency';
  end if;
  if p_price_minor is null or p_price_minor < 0 or p_price_minor > 100000000 then
    raise exception 'invalid_price';
  end if;

  select to_jsonb(pri), pri.id into v_before, v_id
  from public.vip_prices pri
  where pri.product_id = p_product_id and pri.country_code = v_country;

  insert into public.vip_prices
    (product_id, country_code, currency, price_minor, is_active)
  values
    (p_product_id, v_country, v_currency, p_price_minor, coalesce(p_is_active, true))
  on conflict (product_id, country_code) do update set
    currency = excluded.currency,
    price_minor = excluded.price_minor,
    is_active = excluded.is_active
  returning id into v_id;

  select to_jsonb(pri) into v_after from public.vip_prices pri where pri.id = v_id;

  perform public.admin_log(
    'vip_price_upserted', 'vip_prices', v_id::text,
    v_before, v_after, nullif(btrim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$$;

revoke all on function public.admin_upsert_vip_price(uuid, text, text, integer, boolean, text) from public;
grant execute on function public.admin_upsert_vip_price(uuid, text, text, integer, boolean, text) to authenticated;

create or replace function public.admin_list_vip_entitlements()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require('vip.view');

  select coalesce(jsonb_agg(to_jsonb(e) order by e.code), '[]'::jsonb)
  into v_rows
  from public.vip_entitlements e;

  return jsonb_build_object('entitlements', v_rows);
end;
$$;

revoke all on function public.admin_list_vip_entitlements() from public;
grant execute on function public.admin_list_vip_entitlements() to authenticated;

create or replace function public.admin_set_vip_entitlement(
  p_code text,
  p_enabled boolean,
  p_configuration jsonb default null,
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
begin
  perform public.admin_require('vip.manage');

  select to_jsonb(e) into v_before from public.vip_entitlements e where e.code = p_code;
  if v_before is null then
    raise exception 'entitlement_not_found';
  end if;

  update public.vip_entitlements e set
    is_enabled = coalesce(p_enabled, e.is_enabled),
    configuration = coalesce(p_configuration, e.configuration)
  where e.code = p_code;

  select to_jsonb(e) into v_after from public.vip_entitlements e where e.code = p_code;

  perform public.admin_log(
    'vip_entitlement_updated', 'vip_entitlements', p_code,
    v_before, v_after, nullif(btrim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_vip_entitlement(text, boolean, jsonb, text) from public;
grant execute on function public.admin_set_vip_entitlement(text, boolean, jsonb, text) to authenticated;

create or replace function public.admin_get_vip_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
begin
  perform public.admin_require('vip.view');

  select to_jsonb(s) into v_row from public.vip_settings s where s.id = 1;
  return coalesce(v_row, '{}'::jsonb);
end;
$$;

revoke all on function public.admin_get_vip_settings() from public;
grant execute on function public.admin_get_vip_settings() to authenticated;

create or replace function public.admin_set_vip_settings(
  p_visibility_enabled boolean default null,
  p_visibility_boost_percent integer default null,
  p_expiry_reminder_days integer default null,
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
begin
  perform public.admin_require('vip.manage');

  if p_visibility_boost_percent is not null
     and (p_visibility_boost_percent < 0 or p_visibility_boost_percent > 50) then
    raise exception 'invalid_boost_percent';
  end if;
  if p_expiry_reminder_days is not null
     and (p_expiry_reminder_days < 1 or p_expiry_reminder_days > 14) then
    raise exception 'invalid_reminder_days';
  end if;

  select to_jsonb(s) into v_before from public.vip_settings s where s.id = 1;

  update public.vip_settings set
    visibility_enabled = coalesce(p_visibility_enabled, visibility_enabled),
    visibility_boost_percent = coalesce(p_visibility_boost_percent, visibility_boost_percent),
    expiry_reminder_days = coalesce(p_expiry_reminder_days, expiry_reminder_days)
  where id = 1;

  select to_jsonb(s) into v_after from public.vip_settings s where s.id = 1;

  perform public.admin_log(
    'vip_settings_updated', 'vip_settings', '1',
    v_before, v_after, nullif(btrim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_vip_settings(boolean, integer, integer, text) from public;
grant execute on function public.admin_set_vip_settings(boolean, integer, integer, text) to authenticated;

create or replace function public.admin_vip_report(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  v_since timestamptz := now() - make_interval(days => v_days);
  v_result jsonb;
begin
  perform public.admin_require('vip.view');

  select jsonb_build_object(
    'days', v_days,
    'events_by_type', coalesce((
      select jsonb_object_agg(t.event_type, t.cnt)
      from (
        select event_type, count(*) as cnt
        from public.vip_events
        where created_at >= v_since
        group by event_type
      ) t
    ), '{}'::jsonb),
    'revenue_by_currency', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency', t.currency,
        'gross_minor', t.gross_minor,
        'transactions', t.transactions
      ) order by t.gross_minor desc)
      from (
        select
          coalesce(s.currency, 'USD') as currency,
          sum(coalesce(s.price_minor, 0))::bigint as gross_minor,
          count(*) as transactions
        from public.vip_subscriptions s
        where s.created_at >= v_since
        group by coalesce(s.currency, 'USD')
      ) t
    ), '[]'::jsonb),
    'by_country', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country_code', t.country_code,
        'count', t.cnt
      ) order by t.cnt desc)
      from (
        select coalesce(country_code, '??') as country_code, count(*) as cnt
        from public.vip_subscriptions
        where created_at >= v_since
        group by coalesce(country_code, '??')
        order by count(*) desc
        limit 20
      ) t
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', d.day,
        'started', coalesce(e.started, 0),
        'renewed', coalesce(e.renewed, 0),
        'expired', coalesce(e.expired, 0),
        'refunded', coalesce(e.refunded, 0)
      ) order by d.day)
      from generate_series(
        (v_since)::date,
        current_date,
        interval '1 day'
      ) as d(day)
      left join (
        select
          created_at::date as day,
          count(*) filter (where event_type = 'started') as started,
          count(*) filter (where event_type = 'renewed') as renewed,
          count(*) filter (where event_type = 'expired') as expired,
          count(*) filter (where event_type in ('refunded', 'revoked')) as refunded
        from public.vip_events
        where created_at >= v_since
        group by created_at::date
      ) e on e.day = d.day::date
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_vip_report(integer) from public;
grant execute on function public.admin_vip_report(integer) to authenticated;

notify pgrst, 'reload schema';

commit;
