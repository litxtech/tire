-- Android mağaza paketlerini (coins_micro / coins_small) yalnızca yeterli Android
-- buildine sahip kullanıcılara gösteren KISITLAYICI (restrictive) RLS politikası.
--
-- Neden gerekli:
--   coin_packages_select_active (permissive) `active` satırlarını tüm
--   authenticated istemcilere açıyor. `active=true` yapıldığında bu iki paket
--   (a) iOS uygulamasında ve (b) hâlâ 1.2.0/1.2.1 kullanan Android
--   uygulamalarında da listelenir; fakat App Store ürünleri henüz oluşturulmadı
--   ve 1.2.2 öncesi istemcilerin SKU eşlemesi sabit (coins_micro/coins_small
--   bilinmiyor). Sonuç: kullanılamayan paketler görünür ve satın alma hatası
--   verir. Yeni build 1.2.2'de SKU eşlemesi sunucudan geldiği için
--   (coin_packages.store_product_id) tek ihtiyaç sürüm/magaza kapısıdır.
--
-- Neden build gerektirmez:
--   İstemci sorgusu değişmez (`.eq('active', true)`); satır süzme sunucuda
--   yapılır. app_version/platform bilgisi istemcinin zaten yazdığı
--   user_client_info tablosundan okunur.
--
-- Neden SECURITY DEFINER:
--   authenticated rolünün user_client_info üzerinde SELECT yetkisi yok
--   (yalnızca postgres + service_role). Politika ifadesi bu rolle çalıştığı
--   için doğrudan alt sorgu 42501 verir ve coin_packages okumasını komple
--   kırardı. Fonksiyon postgres sahibi olduğu için user_client_info RLS'ini
--   ve yetki eksikliğini aşar; yalnızca tek bir kullanıcıya ait tek satırı
--   döndürür.
--
-- Politika RESTRICTIVE olduğundan mevcut permissive politika ile VE'lenir;
-- listelenen iki SKU dışındaki hiçbir satırın görünürlüğü değişmez
-- (store_product_id null veya liste dışı ise fonksiyon true döner).
-- Web kanalı (platform='web') ve iOS kasıtlı olarak dışarıda; admin mobil
-- ekranı admin_list_coin_packages (definer) üzerinden okuduğu için
-- etkilenmez, yine de is_admin() açık tutuldu.

create or replace function public.coin_package_store_visible(p_store_product_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    -- Kapalı liste dışındaki tüm paketler eskisi gibi görünür.
    when p_store_product_id is null
      or p_store_product_id not in ('coins_micro', 'coins_small')
    then true
    -- Yönetici katalog ekranı kapıdan etkilenmesin.
    when public.is_admin()
    then true
    else exists (
      select 1
      from public.user_client_info u
      where u.user_id = (select auth.uid())
        and u.platform = 'android'
        -- Sadece nokta ile ayrılmış sayısal sürümleri karşılaştır;
        -- '1.2.2-beta' gibi değerler kapıdan geçmez.
        and u.app_version ~ '^[0-9]+(\.[0-9]+)*$'
        and string_to_array(u.app_version, '.')::int[] >= array[1, 2, 2]::int[]
    )
  end;
$$;

comment on function public.coin_package_store_visible(text) is
  'Android-only store gate for gated coin SKUs (coins_micro, coins_small). Reads user_client_info as definer; true means the row may be listed.';

revoke all on function public.coin_package_store_visible(text) from public;
grant execute on function public.coin_package_store_visible(text) to authenticated;

-- Tek kısıtlayıcı politika: düşüncesi "görünebilir mi".
drop policy if exists coin_packages_store_android_gate on public.coin_packages;

create policy coin_packages_store_android_gate
on public.coin_packages
as restrictive
for select
to authenticated
using ( public.coin_package_store_visible(store_product_id) );
