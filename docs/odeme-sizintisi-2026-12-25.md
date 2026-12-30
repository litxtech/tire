# Ödeme sızıntısı teşhisi — 2026-12-25

Analizdeki "kart kanalı sızıyor (checkout_failed 483 / purchase_failed 535)" iddiası
veriyle çürütüldü. Asıl sızıntı başka ve kodda.

## 1. Olay satırları ölçüm kirliliğiydi

| Gözlem | Değer |
| --- | --- |
| `purchase_failed` 558 satır | **5 kişi**, 553'ü tek iOS hesabı: `sonertoprak97@gmail.com` (kurucu cihazı) |
| `checkout_failed` 501 satır | **6 kişi**, 489'u aynı hesap; `reason: "failed"`, `channel: "store"` |
| `packageCode` | hepsinde `null` → ürün kimliği katalogda çözülemedi |

Neden döngüye giriyor: `app/src/features/payments/useCoinBilling.tsx:170` —
`!token || !code` dalında hata yayınlanıp **`finishTransaction` çağrılmadan** return
ediliyor. StoreKit açık işlemi her oturumda/ön plana geçişte yeniden iletiyor →
her seferinde `purchase_failed`. Aynı dal `productId` taşımıyor, bu yüzden hangi
SKU olduğu da görülemiyor.

Sonuç: para sızmıyor, tek bir takılı iOS işlemi iki günde 1042 olay satırı üretti.

## 2. Kart kanalının gerçek hali (30 gün, `payments` tablosu)

| Kanal | Durum | Sipariş | Kişi | Tutar |
| --- | --- | --- | --- | --- |
| apple_app_store | paid | 12 | 10 | $52.88 |
| google_play | paid | 6 | 3 | $75.94 |
| utopay (kart) | failed / `expired` | 6 | 3 | $53.99 |
| utopay (kart) | requires_action (bugün) | 3 | 2 | $26.00 |

- Mağaza kanalları çalışıyor; gelir orada.
- Kart siparişlerinin hepsinde `checkout_url` dolu ve UTOPAY yalnızca **expiry**
  bildirimi göndermiş (`payment_events` = 1 satır/sipariş) → ödeme sayfasına
  geçiş olmuş ama ödeme tamamlanmamış.
- Hesap kırılımı: 6 expired siparişin 4'ü **18.12'de 20 dakika içinde 4 kez
  deneyip sonra hesabını silen** kullanıcıda (`e36ec815`), 1'i kurucunun ikinci
  hesabı, 1'i `faturatakip2`. Bugün: `theflappybirdz@gmail.com` 30 saniyede 2
  sipariş (aynı işaret: sayfa açılmıyor, kullanıcı tekrar basıyor).

## 3. Bulunan hata: checkout bağlantısı iki yüzeyde hiç açılmıyor

`/payments/checkout` yanıtı `redirectUrl` döndürüyor ve sunucu bunu
`payments.checkout_url` olarak saklıyor. İstemci tarafı:

| Yüzey | Kod | Bağlantıyı açıyor mu |
| --- | --- | --- |
| Cüzdan ekranı | `src/app/wallet.tsx:583` | **Evet** — `window.location.assign` / `WebBrowser.openBrowserAsync` + 5 dk durum kuyruğu |
| Keşfet satın alma sheet'i | `src/features/coins/components/CoinPurchaseSheet.tsx:295` | **Hayır** — `await startCoinPurchase(pkg.id);` sonucu atılıyor, yalnız "ödeme başladı" uyarısı |
| Görüşme içi coin mağazası | `src/features/calls/CallCoinShop.tsx:134` | **Hayır** — aynı; ayrıca huni olayı da yazmıyor (`checkout_ev = 0`) |

Kullanıcı deneyimi: butona bas → "ödeme başladı" → hiçbir şey olmuyor → tekrar bas
→ 24 saat sonra sipariş `expired`. Görüşme sırasında coini biten kullanıcı tam bu
yüzeyde (CallCoinShop) yakalanıyor; 4 deneyip hesabını silen kullanıcı bu desenle
örtüşüyor.

## 4. Ölçüm tarafında eksik

`theflappybirdz` ve `040fc2bb` için `visitor_sessions` satırı yok → kurulumları
olay bildiren build'den önce. Yani huni verisi yalnızca yeni build kullananlarda
var; mağaza tıklaması ve kurulum atfı için bekleyen build işi bunu da kapatıyor.

## 5. Yapılacak (küçük, kod hazır)

1. **Checkout bağlantısını aç:** `CoinPurchaseSheet` ve `CallCoinShop`'ta
   `startCoinPurchase` sonucu `wallet.tsx`'teki deseniyle kullan —
   `redirectUrl` varsa `WebBrowser.openBrowserAsync`, sonra `pollPaymentStatus`
   ile `checkout_succeeded / checkout_cancelled / checkout_unconfirmed` yaz.
   (İki dosya, ~30 satır; yeni altyapı yok, mevcut desenin kopyası değil çağrısı.)
2. **Takılı iOS işlemini durdur:** `useCoinBilling.tsx` `!code` dalında VIP/other
   önekli ürünleri sessizce yut (coin hook'u bitirmesin, VIP hook'una bırak),
   gerçekten bilinmeyen SKU'larda `finishTransaction` çağır ve olaya `productId`
   ekle. Aynı jeton için `purchase_failed`'i oturumda tekille.
3. **Metrik hijyeni:** `checkout_failed`/`purchase_failed` raporları kurucu
   hesapları hariç tutularak okunsun (analizdeki 483/535 rakamı bu yüzden yanlış).
4. Kart kanalını kapatmak yerine **yedek rail** olarak konumlandır: 30 günde
   $128 gelir zaten mağazadan geliyor; asıl kayıp ödeme duvarına ulaşan kişi
   sayısı (14 günde 7 kişi "satın al"a bastı, 4'ü tamamladı).

1 ve 2 uygulama derlemesi gerektirir (mevcut kurulumlara ulaşmaz); kod bu hafta
girebilir, build ayrı karardır.
