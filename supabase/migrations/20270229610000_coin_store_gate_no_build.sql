-- Yeni coin paketi eklemek için artık UYGULAMA DERLEMESİ gerekmez.
--
-- Gözlenen durum (2026-12-26, canlı):
--   coins_micro / coins_small Google Play'de açıldı ama vitrinde "satışta değil"
--   görünüyor. Neden: coin_package_store_visible() içinde SKU'ların TEK TEK yazıldığı
--   kapalı bir liste var ('coins_micro', 'coins_small'). Yeni bir paket eklendiğinde
--   bu göç dosyasını yeniden yazmak gerekiyordu; yani her paket için kod değişimi.
--
-- Bu göç kuralı SKU listesinden kurtarıp YETENEK kuralına çevirir:
--   1) Mağaza ürünü olmayan satırlar (store_product_id null) etkilenmez.
--   2) 1.2.2 ÖNCESİ derlemelerin sabit listesındaki 6 SKU her derlemede satılabilir
--      (geriye dönük uyumluluk; mevcut kullanıcıların vitrini daralmaz).
--   3) Listeye girmeyen HERhangi bir SKU — bugün ve gelecekte — yalnızca dinamik
--      katalog yeteneği taşıyan derlemelerde (>= 1.2.2) ve ilgili mağaza bayrağı
--      açıksa görünür. Yeni paket eklemek 3. dalın otomatik kapsama alanına girer;
--      göç veya derleme gerekmez.
--
-- 1.2.2 yeteneğinin dayanağı (app/src/features/payments/coinProducts.ts):
--   registerCoinPackageProducts() mağaza kimliğini DB kataloğundan öğrenir,
--   coinProductIdList() sabit listeyle birleştirir, useCoinBilling() katalog
--   değişince fiyatları yeniden sorgular ve CoinPackageCard `unavailable` durumu
--   mağazada olmayan ürünü kilitli kart olarak gösterir. Bu satır kodu 1.2.2 ile
--   ilk kez sahaya çıktığı için taban sürüm 1.2.2'dir; sonraki paketlerde değişmez.
--
-- Mağaza bayrakları neden gerekli: coins_micro / coins_small yalnızca Google
-- Play'de var, App Store Connect'te hiç oluşturulmadı. Bayraksız genel kural iOS
-- kullanıcılarında "Ödeme başlatılamadı" üretirdi (2026-12-25 hatası). Artık
-- admin, paketi hangi mağazada yayına aldığını tek işaretlemeyi (canlı DB) ile
-- söyler; yönetim ekranı ve Worker argüman listesi bu göçte birlikte güncellenir.
--
-- Yönetici muafiyeti YOK (20270228880000 kararını korur): katalog ekranı
-- admin_list_coin_packages() RPC'sini okur, bu politikadan bağımsızdır.
--
-- Bu dosya transaction kontrolü içermez ve kendi göç kaydını yazar.

-- ---------------------------------------------------------------------------
-- 1) Mağaza görünürlük bayrakları
-- ---------------------------------------------------------------------------
alter table public.coin_packages
  add column if not exists android_visible boolean not null default true;

alter table public.coin_packages
  add column if not exists ios_visible boolean not null default true;

comment on column public.coin_packages.android_visible is
  'Paket Google Play vitrininde görünebilir mi. Yalnızca store_product_id dolu ve Play ürünü Etkin ise true bırakılmalı.';

comment on column public.coin_packages.ios_visible is
  'Paket App Store vitrininde görünebilir mi. App Store Connect''te tüketilebilir ürün oluşturulmadıysa false olmalı.';

-- Mevcut 6 paket iki mağazada da satılıyor; micro/small yalnızca Play'de.
update public.coin_packages set ios_visible = true where ios_visible is distinct from true;
update public.coin_packages set android_visible = true where android_visible is distinct from true;
update public.coin_packages set ios_visible = false
where store_product_id in ('coins_micro', 'coins_small');

-- ---------------------------------------------------------------------------
-- 2) Yetenek tabanlı mağaza kapısı
-- ---------------------------------------------------------------------------
create or replace function public.coin_package_store_visible(
  p_store_product_id text,
  p_android_visible boolean,
  p_ios_visible boolean
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  -- 1.2.2 öncesi derlemelerin sabit COIN_PRODUCT_IDS listesi. Bu liste DONDURULMUŞTUR;
  -- yeni paket eklerken büyütülmez, yalnızca eski bir derlemeye geri destek
  -- verilecekse dokunulur.
  v_legacy_skus text[] := array[
    'coins_mini', 'coins_starter', 'coins_standard',
    'coins_popular', 'coins_premium', 'coins_vip'
  ];
  -- Dinamik SKU kaydının sahaya çıktığı ilk derleme.
  v_dynamic_floor int[] := array[1, 2, 2];
  v_platform text;
  v_version text;
begin
  if p_store_product_id is null then
    return true;
  end if;

  if p_store_product_id = any (v_legacy_skus) then
    return true;
  end if;

  select u.platform, u.app_version
  into v_platform, v_version
  from public.user_client_info u
  where u.user_id = (select auth.uid());

  if v_platform is null or v_version is null then
    return false;
  end if;

  -- Bütünlüğü doğrulanmış, taşma riski olmayan sürüm dizisi: 1-4 basamak, en çok 4 bölüm.
  if v_version !~ '^[0-9]{1,4}(\.[0-9]{1,4}){0,3}$' then
    return false;
  end if;

  if string_to_array(v_version, '.')::int[] < v_dynamic_floor then
    return false;
  end if;

  if v_platform = 'android' then
    return coalesce(p_android_visible, false);
  end if;

  if v_platform = 'ios' then
    return coalesce(p_ios_visible, false);
  end if;

  -- web / other / bilinmeyen: mağaza ürünü gerektiren paket listelenmez.
  return false;
end;
$$;

comment on function public.coin_package_store_visible(text, boolean, boolean) is
  'Coin paketini mağaza vitrininde gösterebilir mi? Eski derlemelerin 6 SKU''su her zaman açık; diğer SKU''lar (yeni paketler dahil) >= 1.2.2 derleme + ilgili mağaza bayrağı ister. Admin muafiyeti yoktur; yönetim ekranı admin_list_coin_packages() okur. user_client_info satırını definer yetkisiyle okur.';

revoke all on function public.coin_package_store_visible(text, boolean, boolean) from public;
grant execute on function public.coin_package_store_visible(text, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Kısıtlayıcı politika (yeni imzayla)
-- ---------------------------------------------------------------------------
-- Sıra önemli: eski 1 argümanlı fonksiyon, ona bağımlı politika düşürülmeden
-- düşürülemez (ERROR 2BP01).
drop policy if exists coin_packages_store_android_gate on public.coin_packages;
drop policy if exists coin_packages_store_gate on public.coin_packages;

drop function if exists public.coin_package_store_visible(text);

create policy coin_packages_store_gate
on public.coin_packages
as restrictive
for select
to authenticated
using ( public.coin_package_store_visible(store_product_id, android_visible, ios_visible) );

-- ---------------------------------------------------------------------------
-- 4) Yönetim RPC'leri
-- ---------------------------------------------------------------------------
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
      cp.android_visible, cp.ios_visible,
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

-- Eski imza düşürülür: PostgREST aynı adlı iki overload'ı "ambiguous function"
-- ile reddeder. Çağrılar adlandırılmış parametre kullandığı için p_* sırası önemli değil.
drop function if exists public.admin_upsert_coin_package(
  uuid, text, text, integer, integer, integer, boolean, smallint, boolean, text, text
);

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
  p_android_visible boolean default null,
  p_ios_visible boolean default null,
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
      active, sort_order, highlighted, store_product_id,
      android_visible, ios_visible
    )
    values (
      v_code, v_name, p_price_minor, p_base_coins, coalesce(p_bonus_coins, 0),
      coalesce(p_active, true), v_sort, coalesce(p_highlighted, false), v_store,
      coalesce(p_android_visible, true), coalesce(p_ios_visible, true)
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
        store_product_id = v_store,
        -- Yayındaki yönetim ekranı bu parametreleri henüz göndermez; null
        -- "değiştirme" anlamına gelir, mevcut bayrak korunur.
        android_visible = coalesce(p_android_visible, android_visible),
        ios_visible = coalesce(p_ios_visible, ios_visible)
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

revoke all on function public.admin_upsert_coin_package(
  uuid, text, text, integer, integer, integer, boolean, smallint, boolean, text, boolean, boolean, text
) from public;
grant execute on function public.admin_upsert_coin_package(
  uuid, text, text, integer, integer, integer, boolean, smallint, boolean, text, boolean, boolean, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270229610000', 'coin_store_gate_no_build')
on conflict (version) do update set name = excluded.name;
