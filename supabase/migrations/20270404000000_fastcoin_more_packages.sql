-- 20270404000000_fastcoin_more_packages.sql
-- FASTCOIN paket ailesi: 3 -> 8 paket + mevcut teklif kartlarının güncellenmesi.
--
-- Amaç: Sohbetteki Fastcoin teklif kartında alıcı paketi seçer, ardından
-- Kart / Kripto / Banka transferi yöntemlerinden birine dokunur; kart ve
-- kriptoda güvenli ödeme sayfası uygulama içinde açılır, ödeme onaylanınca
-- sunucu siparişi tamamlayıp coinleri cüzdana otomatik yükler; banka
-- havalesinde sipariş kartındaki bilgilerle dekont gönderilir.
--
-- 1) Paket kademesi (8 paket, sıralı):
--    fc_1000   1,000 Coins   $6.49   (mağaza karşılığı yok)
--    fc_1300   1,300 Coins   $7.49   mağaza: standard  $9.99  (~%25 indirim)
--    fc_1800   1,800 Coins  $10.29   (mağaza karşılığı yok)
--    fc_2500   2,500 Coins  $13.99   mağaza: popular  $19.99  (~%30 indirim) [popüler]
--    fc_3500   3,500 Coins  $18.99   (mağaza karşılığı yok)
--    fc_5000   5,000 Coins  $25.99   mağaza: premium  $39.99  (~%35 indirim) [en avantajlı]
--    fc_7500   7,500 Coins  $37.99   (mağaza karşılığı yok)
--    fc_10000 10,000 Coins  $49.99   mağaza: vip      $79.99  (~%38 indirim) [premium]
--    Coin başına fiyat kademeyle düşer (0.649 -> 0.500 $/coin); üst paketler
--    her zaman daha avantajlıdır. En düşük paket $6.49: UTOPAY'de kart
--    sağlayıcısı (Stix) asgari $6 tutarında açıldığı için kart seçeneği her
--    pakette çalışır. Mağaza karşılığı olmayan kademelerde üstü çizili
--    "mağaza fiyatı" gösterilmez (yanıltıcı karşılaştırma olmasın).
--    Güncelleme canlı admin_seller_package_upsert RPC'si ile yapılır
--    (admin denetim kaydı admin_audit_log'a düşer).
--
-- 2) Mevcut teklif kartları: bugüne kadar gönderilmiş 1.306 Fastcoin teklif
--    mesajının packages anlık görüntüsü yalnızca 3 eski paketi içeriyordu.
--    packages listesi tam olarak {fc_1300, fc_2500, fc_5000} olan teklif
--    mesajlarında paketler canlı katalogdan (seller_offer_json) 8 kademeli
--    listeyle değiştirilir; eski paketlerin kartta yazan fiyat/rozet
--    anlık görüntüsü korunur (kampanya fiyatı garantisi). Mesaj gövdesi,
--    yöntemler, dil alanı ve sipariş kartlarına dokunulmaz. Özel teklif
--    kartları (farklı paket kümesi) olduğu gibi kalır.
--
-- Canlı tanımlar uygulamadan önce Management API ile okundu:
-- admin_seller_package_upsert, seller_operator_require, seller_offer_json,
-- seller_custom_offer_json, seller_start_order. Yeni fonksiyon/tetikleyici
-- eklenmez; mevcut sunucu akışı (sipariş -> ödeme bağlantısı -> webhook /
-- durum doğrulama -> seller_complete_paid_order ile coin yükleme) değişmez.

begin;

-- ---------------------------------------------------------------------------
-- 1) Paket kademesi (idempotent: aynı değerlerle ikinci çalıştırma bir şey yapmaz)
-- ---------------------------------------------------------------------------

do $fastcoin_packages$
declare
  v_seller_id uuid;
  v_admin uuid;
  v_t jsonb;
  v_old public.seller_packages;
  v_added integer := 0;
  v_updated integer := 0;
  v_same integer := 0;
  v_reason text := 'Fastcoin paket ailesi 8 kademeye genişletildi (1.000 - 10.000 coin).';
  v_targets jsonb := jsonb_build_array(
    jsonb_build_object('code', 'fc_1000',  'name', '1,000 Coins',  'coins', 1000,  'price_minor', 649,  'compare_store_code', null,       'badge', null,         'sort_order', 5),
    jsonb_build_object('code', 'fc_1300',  'name', '1,300 Coins',  'coins', 1300,  'price_minor', 749,  'compare_store_code', 'standard', 'badge', null,         'sort_order', 10),
    jsonb_build_object('code', 'fc_1800',  'name', '1,800 Coins',  'coins', 1800,  'price_minor', 1029, 'compare_store_code', null,       'badge', null,         'sort_order', 15),
    jsonb_build_object('code', 'fc_2500',  'name', '2,500 Coins',  'coins', 2500,  'price_minor', 1399, 'compare_store_code', 'popular',  'badge', 'popular',    'sort_order', 20),
    jsonb_build_object('code', 'fc_3500',  'name', '3,500 Coins',  'coins', 3500,  'price_minor', 1899, 'compare_store_code', null,       'badge', null,         'sort_order', 25),
    jsonb_build_object('code', 'fc_5000',  'name', '5,000 Coins',  'coins', 5000,  'price_minor', 2599, 'compare_store_code', 'premium',  'badge', 'best_value', 'sort_order', 30),
    jsonb_build_object('code', 'fc_7500',  'name', '7,500 Coins',  'coins', 7500,  'price_minor', 3799, 'compare_store_code', null,       'badge', null,         'sort_order', 35),
    jsonb_build_object('code', 'fc_10000', 'name', '10,000 Coins', 'coins', 10000, 'price_minor', 4999, 'compare_store_code', 'vip',      'badge', 'premium',    'sort_order', 40)
  );
begin
  select s.id into v_seller_id
  from public.sellers s
  where s.slug = 'fastcoin'
  limit 1;

  if v_seller_id is null then
    raise exception 'fastcoin_seller_not_found' using errcode = 'P0002';
  end if;

  select am.user_id into v_admin
  from public.admin_members am
  join public.profiles_private pp on pp.user_id = am.user_id
  where am.role = 'super_admin'
    and am.active
    and pp.status = 'active'
  order by am.user_id
  limit 1;

  if v_admin is null then
    raise exception 'super_admin_not_found_for_seller_package_update' using errcode = '22023';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', v_admin::text,
      'role', 'authenticated',
      'aal', 'aal2'
    )::text,
    true
  );

  for v_t in select value from jsonb_array_elements(v_targets) loop
    select * into v_old
    from public.seller_packages sp
    where sp.seller_id = v_seller_id
      and sp.code = v_t ->> 'code'
    for update;

    if not found then
      perform public.admin_seller_package_upsert(
        p_seller_id => v_seller_id,
        p_package_id => null,
        p_code => v_t ->> 'code',
        p_name => v_t ->> 'name',
        p_coins => (v_t ->> 'coins')::integer,
        p_price_minor => (v_t ->> 'price_minor')::integer,
        p_compare_store_code => v_t ->> 'compare_store_code',
        p_compare_price_minor => null,
        p_badge => v_t ->> 'badge',
        p_active => true,
        p_sort_order => (v_t ->> 'sort_order')::integer,
        p_reason => v_reason
      );
      v_added := v_added + 1;
    elsif v_old.name = v_t ->> 'name'
      and v_old.coins = (v_t ->> 'coins')::integer
      and v_old.price_minor = (v_t ->> 'price_minor')::integer
      and v_old.compare_store_code is not distinct from (v_t ->> 'compare_store_code')
      and v_old.compare_price_minor is null
      and v_old.badge is not distinct from (v_t ->> 'badge')
      and v_old.active
      and v_old.sort_order = (v_t ->> 'sort_order')::integer then
      v_same := v_same + 1;
    else
      -- RPC güncelleme dalı tüm alanları doğrudan yazar; tam küme gönderilir.
      perform public.admin_seller_package_upsert(
        p_seller_id => v_seller_id,
        p_package_id => v_old.id,
        p_code => null,
        p_name => v_t ->> 'name',
        p_coins => (v_t ->> 'coins')::integer,
        p_price_minor => (v_t ->> 'price_minor')::integer,
        p_compare_store_code => v_t ->> 'compare_store_code',
        p_compare_price_minor => null,
        p_badge => v_t ->> 'badge',
        p_active => true,
        p_sort_order => (v_t ->> 'sort_order')::integer,
        p_reason => v_reason
      );
      v_updated := v_updated + 1;
    end if;
  end loop;

  perform set_config('request.jwt.claims', '', true);

  raise notice 'fastcoin_packages: added %, updated %, unchanged %', v_added, v_updated, v_same;
end;
$fastcoin_packages$;

-- ---------------------------------------------------------------------------
-- 2) Mevcut Fastcoin teklif kartlarının paket listesini 8 kademeye tamamla
-- ---------------------------------------------------------------------------

do $fastcoin_offers$
declare
  v_seller_id uuid;
  v_live jsonb;
  v_updated integer := 0;
  v_total integer := 0;
begin
  select s.id into v_seller_id
  from public.sellers s
  where s.slug = 'fastcoin'
  limit 1;

  if v_seller_id is null then
    return;
  end if;

  v_live := public.seller_offer_json(v_seller_id);

  if coalesce(jsonb_array_length(v_live -> 'packages'), 0) < 8 then
    raise exception 'fastcoin_catalogue_incomplete' using errcode = '22023';
  end if;

  with live as (
    select p.value as pkg, p.ordinality as pos
    from jsonb_array_elements(v_live -> 'packages') with ordinality as p(value, ordinality)
  ),
  targets as (
    select m.id, m.seller_offer
    from public.messages m
    where m.seller_offer is not null
      and m.seller_offer ->> 'type' = 'offer'
      and (
        select array_agg(e.value ->> 'code' order by e.value ->> 'code')
        from jsonb_array_elements(
          case
            when jsonb_typeof(m.seller_offer -> 'packages') = 'array'
              then m.seller_offer -> 'packages'
            else '[]'::jsonb
          end
        ) e
      ) = array['fc_1300', 'fc_2500', 'fc_5000']::text[]
  ),
  merged as (
    select
      t.id,
      jsonb_agg(
        coalesce(
          (
            select e.value
            from jsonb_array_elements(t.seller_offer -> 'packages') e
            where e.value ->> 'id' = l.pkg ->> 'id'
            limit 1
          ),
          l.pkg
        )
        order by l.pos
      ) as packages
    from targets t
    cross join live l
    group by t.id
  )
  update public.messages m
     set seller_offer = jsonb_set(m.seller_offer, '{packages}', merged.packages, false)
    from merged
   where m.id = merged.id
     and m.seller_offer -> 'packages' is distinct from merged.packages;

  get diagnostics v_updated = row_count;

  select count(*) into v_total
  from public.messages m
  where m.seller_offer is not null
    and m.seller_offer ->> 'type' = 'offer';

  raise notice 'fastcoin_offers: updated %, offer messages total %', v_updated, v_total;
end;
$fastcoin_offers$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270404000000', 'fastcoin_more_packages')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
