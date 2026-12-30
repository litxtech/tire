# Yeni coin paketi — uygulama derlemesi olmadan (2026-12-26)

Canlıda doğrulandı: `supabase/migrations/20270229610000_coin_store_gate_no_build.sql`
uygulandıktan sonra yeni bir coin paketi eklemek için **yeni derleme gerekmez**.
Tek seferlik koşul: 1.2.2 derlemesi (dinamik SKU kaydı) sahada olmalı.

## Kural (RLS)

`public.coin_package_store_visible(store_product_id, android_visible, ios_visible)`
kısıtlayıcı politikası `coin_packages_store_gate`:

1. `store_product_id` boşsa → paket eskisi gibi görünür (webOnly/vitrinsiz).
2. Eski derlemelerin sabit 6 SKU'su (`coins_mini`, `coins_starter`, `coins_standard`,
   `coins_popular`, `coins_premium`, `coins_vip`) → her sürümde görünür. Bu liste **donduruldu**,
   yeni paket eklerken büyütülmez.
3. Geri kalan her SKU (bugünkü ve gelecekteki tüm paketler) → `app_version >= 1.2.2`
   olan istemcide ve yalnızca mağaza bayrağı açıksa görünür.

Admin muafiyeti yok; yönetim ekranları `admin_list_coin_packages()` okur (politikadan bağımsız).
Sürüm, `user_client_info` satırındaki **son görülen cihazdan** alınır (kullanıcı başına tek satır).

## Yeni paket açma akışı

1. **Google Play Console** → Ürünler → Tek seferlik ürün: SKU `coins_<ad>`, durum **Etkin**,
   fiyat tüm ülkelerde (toplu fiyat düzenleyici ile GBP tabanı verilir, Play diğerlerini çevirir),
   ikon + "Satın alma seçeneği" (eski sürümlerle uyumlu), vergi kategorisi
   "Dijital uygulama satışları".
2. İsteğe bağlı **App Store Connect**: tüketilebilir ürün, aynı SKU; Apple onayı gerekir.
3. **Admin → Coin Paketleri** (web veya uygulama içi yönetici): kod, ad, fiyat, temel/bonus coin,
   `Mağaza ürün ID` = 1. adımdaki SKU, sonra **Google Play vitrininde göster** /
   **App Store vitrinde göster** kutuları ve gerekçe → Kaydet.
4. İstemci kataloğu sunucudan çeker; katalog değişince fiyatlar arka planda yeniden sorgulanır.
   Kod değişikliği, göç veya derleme adımı yok.

Bayrağı işaretlemediğin mağazada paket **hiç listelenmez** (2026-12-25 iOS hatasının kalıcı çözümü).
Bayrak açık ama ürün mağazada yoksa kart kilitli ve "—" fiyatla görünür, dokununca hata vermez.

## Bugünkü durum

| Paket | Play | App Store |
|---|---|---|
| micro (`coins_micro`), small (`coins_small`) | Etkin, 1.2.2+ | kapalı (`ios_visible = false`, ASC'te ürün yok) |
| mini, starter, standard, popular, premium, vip | Etkin | Etkin |

## Yayına alınacaklar (kod tarafı)

DB canlıda. Yönetim ekranından bayrakları değiştirebilmek için iki dağıtım gerekiyor
(uygulama derlemesi değil):

- Worker argüman akışı: `cd cloudflare && npx wrangler deploy`
  (`admin_upsert_coin_package` argüman listesine `p_android_visible`, `p_ios_visible` eklendi).
- Web admin: `cd admin && npm run build && <mevcut dağıtım komutu>`.

Bu ikisi dağıtılana kadar bayraklar yalnızca SQL ile değiştirilebilir; paket oluşturma,
fiyat ve `store_product_id` alanları bugünkü gibi çalışır.
