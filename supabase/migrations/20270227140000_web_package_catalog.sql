-- Web coin kataloğu.
-- Mobil IAP fiyat/coin değerleri değişmez; web paketleri web_* alanlarıyla
-- yönetilir. 6 USD altındaki web tutarları UTOPAY'de yalnızca Coinbase Pay
-- gösterdiği için (TR ağından erişilemiyor) web kataloğunda yayınlanmaz.

alter table public.coin_packages
  add column if not exists web_visible boolean not null default true,
  add column if not exists web_only boolean not null default false;

comment on column public.coin_packages.web_visible is
  'Whether the package is listed in the web checkout catalog. Mobile IAP ignores this column.';
comment on column public.coin_packages.web_only is
  'Web-only package: never sold through mobile IAP; active stays false.';

-- Mini ($2.00) web'de kart sağlayıcısı bulamıyor; uygulamada $1.99 olarak kalır.
update public.coin_packages
set web_visible = false
where code = 'mini';

-- Web değerleri mobil paketlerin taban değerlerine göre hesaplandı:
-- taban 100-130 coin/USD, bonus %8-18 arasında; UTOPAY komisyonu (~%4,5)
-- sonrası net gelir/coin mobil mağaza komisyonundan (%30) sonraki değerin
-- üzerinde kalıyor.
update public.coin_packages
set web_price_minor = 600,
    web_base_coins = 600,
    web_bonus_coins = 60
where code = 'starter';

update public.coin_packages
set web_price_minor = 1000,
    web_base_coins = 1200,
    web_bonus_coins = 100
where code = 'standard';

update public.coin_packages
set web_price_minor = null,
    web_base_coins = 2500,
    web_bonus_coins = 400
where code = 'popular';

update public.coin_packages
set web_price_minor = null,
    web_base_coins = 5500,
    web_bonus_coins = 1000
where code = 'premium';

update public.coin_packages
set web_price_minor = null,
    web_base_coins = null,
    web_bonus_coins = null
where code = 'vip';

-- Web'e özel $15 basamak: 1.800 taban + 240 bonus = 2.040 coin (136/USD).
-- active=false olduğu için mobil uygulama listesinde görünmez.
insert into public.coin_packages (
  code, name, price_minor, currency, base_coins, bonus_coins,
  active, web_visible, web_only, sort_order, highlighted, store_product_id
)
select
  'web_value', 'Value Pack', 1500, 'USD', 1800, 240,
  false, true, true, 35, false, null
where not exists (
  select 1 from public.coin_packages where code = 'web_value'
);

-- Web istemcisi web_only satırları okuyabilsin; mobil liste aktif olmayanları
-- zaten istemiyor (.eq('active', true)).
drop policy if exists coin_packages_select_active on public.coin_packages;
create policy coin_packages_select_active on public.coin_packages
  for select to authenticated
  using (active or (web_only and web_visible) or is_admin());

-- Web ödeme kaydı web_visible + (active veya web_only) paketleri kabul eder.
create or replace function public.create_web_payment_record(
  p_user_id uuid,
  p_package_id uuid,
  p_provider text,
  p_idempotency_key text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_package public.coin_packages;
  v_price integer;
  v_base integer;
  v_bonus integer;
  v_payment public.payments;
begin
  if p_user_id is null or p_package_id is null then
    raise exception 'invalid_payment';
  end if;
  if p_provider is null or char_length(trim(p_provider)) < 1 then
    raise exception 'invalid_payment';
  end if;
  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 8 then
    raise exception 'invalid_payment';
  end if;

  select * into v_package
  from public.coin_packages
  where id = p_package_id
    and web_visible
    and (active or web_only);

  if not found then
    raise exception 'package_unavailable';
  end if;

  v_price := coalesce(v_package.web_price_minor, v_package.price_minor);
  v_base := coalesce(v_package.web_base_coins, v_package.base_coins);
  v_bonus := coalesce(v_package.web_bonus_coins, v_package.bonus_coins);

  if v_price is null or v_price <= 0 then
    raise exception 'invalid_package_price';
  end if;
  if v_base is null or v_base <= 0 or v_bonus is null or v_bonus < 0 then
    raise exception 'invalid_package_coins';
  end if;

  insert into public.payments (
    user_id, package_id, provider, amount_minor, currency,
    base_coins, bonus_coins, idempotency_key
  )
  values (
    p_user_id, v_package.id, trim(p_provider), v_price, v_package.currency,
    v_base, v_bonus, trim(p_idempotency_key)
  )
  on conflict (user_id, idempotency_key) do nothing
  returning * into v_payment;

  if v_payment.id is null then
    select * into v_payment
    from public.payments
    where user_id = p_user_id and idempotency_key = trim(p_idempotency_key);
  end if;

  return v_payment;
end;
$$;

revoke all on function public.create_web_payment_record(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.create_web_payment_record(uuid, uuid, text, text)
  to service_role;

-- Admin listesi web alanlarını da görsün; admin upsert web-only satırı
-- mobilde aktif hale getiremez.
create or replace function public.admin_list_coin_packages()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require('coin_packages.view');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.sort_order), '[]'::jsonb)
  into v_rows
  from (
    select
      cp.id, cp.code, cp.name, cp.price_minor, cp.currency,
      cp.base_coins, cp.bonus_coins, cp.total_coins,
      cp.active, cp.sort_order, cp.highlighted, cp.store_product_id,
      cp.web_price_minor, cp.web_base_coins, cp.web_bonus_coins,
      cp.web_visible, cp.web_only,
      cp.created_at, cp.updated_at,
      (select count(*) from public.payments p where p.package_id = cp.id and p.status = 'paid') as paid_purchase_count
    from public.coin_packages cp
  ) t;

  return jsonb_build_object('rows', v_rows);
end;
$$;

revoke all on function public.admin_list_coin_packages() from public;
grant execute on function public.admin_list_coin_packages() to authenticated;

create or replace function public.admin_upsert_coin_package(
  p_id uuid default null,
  p_code text default null,
  p_name text default null,
  p_price_minor integer default null,
  p_base_coins integer default null,
  p_bonus_coins integer default 0,
  p_active boolean default true,
  p_sort_order smallint default null,
  p_highlighted boolean default false,
  p_store_product_id text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_store text := nullif(btrim(coalesce(p_store_product_id, '')), '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_row public.coin_packages;
  v_sort smallint;
  v_web_only boolean;
begin
  perform public.admin_require('coin_packages.manage');

  if v_code !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'invalid_package_code';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'invalid_package_name';
  end if;
  if p_price_minor is null or p_price_minor <= 0 then
    raise exception 'invalid_package_price';
  end if;
  if p_base_coins is null or p_base_coins <= 0 then
    raise exception 'invalid_package_coins';
  end if;
  if coalesce(p_bonus_coins, 0) < 0 then
    raise exception 'invalid_package_bonus';
  end if;
  if v_store is not null and char_length(v_store) > 200 then
    raise exception 'invalid_store_product_id';
  end if;

  if p_id is null then
    if exists (select 1 from public.coin_packages where code = v_code) then
      raise exception 'package_code_exists';
    end if;
    v_sort := coalesce(
      p_sort_order,
      (select (coalesce(max(sort_order), 0) + 10)::smallint from public.coin_packages)
    );

    insert into public.coin_packages (
      code, name, price_minor, base_coins, bonus_coins,
      active, sort_order, highlighted, store_product_id
    )
    values (
      v_code, v_name, p_price_minor, p_base_coins, coalesce(p_bonus_coins, 0),
      coalesce(p_active, true), v_sort, coalesce(p_highlighted, false), v_store
    )
    returning * into v_row;

    perform public.admin_log(
      'coin_package_created', 'coin_packages', v_row.id::text,
      null, to_jsonb(v_row), v_reason
    );
  else
    select to_jsonb(cp), cp.web_only into v_before, v_web_only
    from public.coin_packages cp where cp.id = p_id;
    if v_before is null then
      raise exception 'package_not_found';
    end if;
    if exists (select 1 from public.coin_packages where code = v_code and id <> p_id) then
      raise exception 'package_code_exists';
    end if;
    if v_reason is null and (
      (v_before ->> 'price_minor')::integer <> p_price_minor
      or (v_before ->> 'base_coins')::integer <> p_base_coins
      or (v_before ->> 'bonus_coins')::integer <> coalesce(p_bonus_coins, 0)
    ) then
      raise exception 'reason_required';
    end if;

    update public.coin_packages
    set code = v_code,
        name = v_name,
        price_minor = p_price_minor,
        base_coins = p_base_coins,
        bonus_coins = coalesce(p_bonus_coins, 0),
        active = case when v_web_only then false else coalesce(p_active, true) end,
        sort_order = coalesce(p_sort_order, sort_order),
        highlighted = coalesce(p_highlighted, false),
        store_product_id = v_store
    where id = p_id
    returning * into v_row;

    perform public.admin_log(
      'coin_package_updated', 'coin_packages', v_row.id::text,
      v_before, to_jsonb(v_row), v_reason
    );
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_upsert_coin_package(uuid, text, text, integer, integer, integer, boolean, smallint, boolean, text, text) from public;
grant execute on function public.admin_upsert_coin_package(uuid, text, text, integer, integer, integer, boolean, smallint, boolean, text, text) to authenticated;
