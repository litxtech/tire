-- Kripto/Android mağaza kapısındaki `is_admin()` muafiyetini kaldırır.
--
-- Gözlenen hata (2026-12-25, canlı):
--   coin_package_store_visible() içindeki `when public.is_admin() then true`
--   dalı, yönetici hesabının **iOS** uygulamasında coins_micro / coins_small
--   satırlarını da görünür yapıyordu. App Store Connect'te bu iki ürün hiç
--   oluşturulmadığı için Cüzdan → Coin Paketleri ekranında "Mikro Paket" ve
--   "Küçük Paket" basılıyordu ve satın alma `Ödeme başlatılamadı` ile
--   bitiyordu. Canlı RLS simülasyonu (authenticated rolü, rollback'lı):
--     75e65104 (ios 1.2.2, admin_members.active=true) -> micro+small GÖRÜNÜYORDU
--     da277012 (ios 1.2.2, admin değil)               -> micro+small görünmüyor
--     0fa9bd66 (ios, app_version null)                -> micro+small görünmüyor
--   Yani kapı normal kullanıcılar için doğru çalışıyordu; tek sızıntı muafiyetti.
--
-- Neden güvenli:
--   Yönetici katalog ekranı (app/src/app/admin/coins.tsx ve web admin)
--   coin_packages tablosunu doğrudan değil, SECURITY DEFINER olan
--   admin_list_coin_packages() RPC'si ile okur; o yol bu politikadan
--   bağımsızdır ve etkilenmez. Dolayısıyla muafiyetin katalog yönetimi
--   açısından hiçbir işlevi yoktur.
--
-- Kural artık tek ve mağaza gerçeklerine bağlı: coins_micro / coins_small
-- yalnızca user_client_info satırı platform='android' ve app_version >= 1.2.2
-- olan oturumlarda listelenir. Admin olmak bunu değiştirmez; Android 1.2.2+
-- bir yönetici yine görür.
--
-- Bu dosya transaction kontrolü içermez ve kendi göç kaydını yazar.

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
    -- Muafiyet yok: iOS'ta bu SKU'lar App Store Connect'te tanımlı değil,
    -- admin hesabı da görünemez (2026-12-25, "Ödeme başlatılamadı" şikâyeti).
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
  'Android-only store gate for gated coin SKUs (coins_micro, coins_small). No admin bypass: admin catalog screens read admin_list_coin_packages() instead. Reads user_client_info as definer; true means the row may be listed.';

-- Yetkiler aynı; create or replace ACL'yi korur ama açıkça sabitleyelim.
revoke all on function public.coin_package_store_visible(text) from public;
grant execute on function public.coin_package_store_visible(text) to authenticated;

-- Politika değişmedi (aynı ifade, aynı ad); yalnızca fonksiyon gövdesi değişti.
-- Yine de idempotentlik için yeniden kurulur.
drop policy if exists coin_packages_store_android_gate on public.coin_packages;

create policy coin_packages_store_android_gate
on public.coin_packages
as restrictive
for select
to authenticated
using ( public.coin_package_store_visible(store_product_id) );

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228880000', 'coin_gate_no_admin_bypass')
on conflict (version) do update set name = excluded.name;
