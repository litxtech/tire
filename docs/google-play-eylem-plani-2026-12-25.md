# Google Play eylem planı — 25 Aralık 2026

Kaynak: 25 Aralık 2026'da doğrudan sorgulanan canlı Play sayfaları (TR/EN/ES/PT/FIL),
`C:\tire\app` kodu, `C:\tire\sigo-web` ve Supabase şeması. Her bölümde "doğrulandı" ile
"senin konsolda yapılacak" ayrı yazıldı; konsol ekranı görülmeden hiçbir madde tamamlandı
sayılmaz.

## 0. Canlı tespitler

| Alan | Değer |
| --- | --- |
| Ad | Sigo: Canlı Görüntülü Sohbet (TR) / Sigo: Live Video Chat & Meet (EN) |
| Kategori / içerik | Social / PEGI 18 |
| Fiyat | ₺0; satın alma aralığı "Öğe başına ₺26,99–₺4.839,99" |
| Son güncelleme | 25 Ara 2026 (1.2.1 / versionCode 14) |
| Ekran görüntüsü | 10 adet; tanıtım videosu sayfada yok |
| Puan | `aggregateRating` BEŞ dilde de yok — hiç yıldız toplanmamış |
| Veri güvenliği | "Üçüncü taraflarla veri paylaşımı yok" + "Konum, Kişisel bilgiler ve 5 tür daha" |
| Yerelleştirme | EN, ES, PT, FIL, TR listeleri aktif (başlık ve kısa açıklama dile göre farklı) |
| Play Billing | Derlemede `com.android.billingclient:billing:9.1.0` (31 Ağu 2026'da zorunlu olan 8.0.0 eşiği karşılanıyor) |
| Hesap silme | `https://sigochat.com/legal/delete-account` HTTP 200, başlık "Account Deletion — Sigo" |
| Diğer legal URL | `legal/privacy`, `legal/terms`, `https://litxtech.com/sigo` — hepsi HTTP 200 |

## 1. Veri güvenliği beyanı (düzeltme gerekli)

Kod denetimi sonucu mevcut **"Üçüncü taraflarla veri paylaşımı yok" ifadesi doğru değil** ve
beyanın düzeltilmesi gerekiyor. Aşağıdaki akışların her biri veri kullanıcının cihazından
çıktığı anda doğrulanabiliyor; hiçbiri "yalnızca kendi altyapımız" kapsamına girmiyor.

| Alıcı | Ne gidiyor | Neden "paylaşım" sayılır | Kod kanıtı |
| --- | --- | --- | --- |
| Google (FCM) | Push token, cihaz tanımı, kullanıcı kimliği, bildirim yükü | Bildirim Google'ın servisi üzerinden işlenir | `expo-notifications`; işçi tarafında `FCM_SERVICE_ACCOUNT_JSON` sırrı ve `FCM_PROJECT_ID = sigo-5594b` (wrangler.toml), `push_devices` tablosu |
| Google Play Billing 9.1.0 | Ürün kimlikleri, satın alma jetonları, `obfuscatedAccountId` | Satın alma doğrulaması Google API'sinden geçer | `cloudflare/src/index.ts:1513` (androidpublisher çağrısı) |
| Google (Sign-In / OAuth) | E-posta, profil, sağlayıcı kimliği, Google idToken | Kimlik doğrulama Google'da çözülür | `@react-native-google-signin/google-signin` + `signInWithBrowserOAuth('google')` (`app/src/features/auth/social.ts:64,92,133`); Apple/X/Twitch aynı dosyada |
| LiveKit Cloud | Canlı ses + görüntü akışı, Supabase kullanıcı UUID'si | SFU LiveKit'in sunucularında döner | `LIVEKIT_URL = wss://tire-986d04vg.livekit.cloud` |
| Mapbox | Enlem/boylam + public (pk.) token | Harita, statik görüntü ve adres çözümleme Mapbox'ta yapılır | `app/src/config/env.ts:9,21` (public token zorunlu), `features/maps/api.ts:190` (api.mapbox.com çağrısı) |
| Google (konuşma tanıma) | Ses verisi | Android'de cihazın konuşma tanıyıcısı sesi Google hizmetine gönderir | `expo-speech-recognition ^58.2.0`, kullanım: `app/src/features/calls/useCallSpeechToText.ts` |
| Metin çevirisi: DeepSeek **veya** Cloudflare Workers AI | Mesaj metni (≤2000 karakter) ve dil çifti | Sağlayıcı çalışma zamanında seçiliyor | `AI_BASE_URL = https://api.deepseek.com/v1` (varsayılan). `resolveAiConfig()` (index.ts:2441): panelde şifreli anahtar varsa DeepSeek/panel adresi, yoksa `[ai] binding = "AI"` ile Workers AI. **Canlıda hangisinin etkin olduğunu admin → AI ayarları ekranından doğrulaman gerekir** — `AI_API_KEY` işçi sırları arasında yok (19 sır listelendi). |
| Utopay / Stripe | Ödeme ve payouts bilgileri | Ödeme sağlayıcı | `payments.ts`, `payouts` |
| Hostinger SMTP, Telegram | E-posta, başvuru/destek mesajları | Dış hizmetler | mail + telegram worker yolları |

Kendi işleyenlerin (Supabase Postgres + Storage, Cloudflare Workers/R2) "paylaşım" değil
"process" kutucuklarına girip girmeyeceği, Google'ın 2026 form ayrımına bağlı: bir taraf
veriyi **kendi amaçlarıyla** kullanıyorsa paylaşım, yalnızca senin adına işliyorsa işlem.
FCM, LiveKit, Mapbox ve Google Play Billing için güvenli cevap **paylaşım = evet**. Çeviri
tarafında cevap yapılandırmaya bağlı: DeepSeek seçiliyse paylaşım, Cloudflare Workers AI
kullanılıyorsa işlem (kendi işlemen) olarak işaretlenmeli.

Doğrulanmayan: Google'ın ekranında işaretli kutuların bugünkü tam durumu (konsol ekranı
görülmedi). 0. bölümdeki satır mağaza sayfasından okundu.

Konsolda cevap önerileri:

- **Toplanan veri:** Konum — ham enlem/boylam `profiles_private.latitude/longitude`
  (`20261217090000_maps.sql:8-13`), yalnızca ön plan izniyle (`autoCountry.ts:61,75`,
  `LocationPickerModal.tsx:89`); **arka plan konum izleme yok** ve `share_location`
  varsayılan `false`, başkalarına yuvarlanmış `approximate_latitude` gösteriliyor.
  Ad/soyad ve kullanıcı adı, e-posta, doğum tarihi, cinsiyet, foto/video (avatar, medya,
  görev kanıtları), ses (mesaj + konuşma tanıma), mesajlar, satın alma geçmişi,
  cihaz/push tanıtıcı, uygulama etkileşimi (`visitor_events`), KYC kimlik belgeleri.
- **Telefon:** Normal kullanıcı kaydında yok; **partner/creator başvurusunda zorunlu**
  (`partner_applications.phone not null`, `20270219000000_partner_applications.sql:48`) ve
  ajans başvurusunda toplanıyor (`contact_phone`, `20270119100000_agency_schema.sql:237`).
  Ayrıca OAuth metadata'daki `phone_number` dizine taşınabiliyor
  (`20270228160000_user_mail_directory.sql:178`). Formda telefon kutusu işaretlenecekse
  amaç "uygulama işlevi / hesap yönetimi", toplama koşulunun başvuru ekranı olduğu belirtilmeli.
- **Amaçlar:** Uygulama işlevi, hesap yönetimi, ödeme, iletişim, kişiselleştirme
  (eşleşme/keşfet). **Reklam amacıyla toplanmıyor** — reklam SDK'i ve `AD_ID` yok; Firebase
  Analytics de entegre değil.
- **Üçüncü taraflarla paylaşım:** Evet → Yukarıdaki alıcılar (Google, LiveKit, Mapbox,
  çeviri sağlayıcısı, ödeme sağlayıcıları).
- **Şifreleme:** Aktarımda HTTPS/WSS doğrulandı; **dururken** tüm alanlar için "şifreli"
  denemez (Postgres düz metin sütunlar, R2 nesneleri). Formda "encrypted in transit: yes",
  "at rest: kısmen" yaklaşımı dürüst olandır.
- **Silme:** İki aşamalı `delete_my_account` RPC'si uygulama içinde çalışıyor; web tarafında
  öz-servis silme yok (yalnızca e-posta ile talep). Beyandaki "kullanıcı verisini silebilir"
  satırı bunu karşılar; 9. bölümdeki URL ile birlikte tutarlı olmalı.
- **Hassas veri onayı:** Konum ve sağlık/cinsiyet alanları için form "kullanıcı onayı"
  istiyor; kayıt akışında konum izni çalışma anında soruluyor — onay metninde konumun
  keşfet amaçlı kullanıldığı açık olmalı.

## 2. Yapay zeka uygulamaları beyanı

Kod denetimi sonucu Sigo'da AI kullanımı **yalnızca makine çevirisi**. Moderasyon, içerik
üretimi veya karar alma AI'sı yok. Beyan bu dar kapsamda yapılmalı; "AI moderasyonumuz var"
gibi bir ifade şu anki koda aykırı olur.

| Yetenek | Nerede çalışıyor | Model / sağlayıcı | Ne görüyor | İnsan onayı | Kullanıcıya söyleniyor mu |
| --- | --- | --- | --- | --- | --- |
| Özel mesaj çevirisi | Cloudflare Worker `tire.litxtech.com` → `/messages/translate` (`cloudflare/src/index.ts:708`), istemci `features/messages/api.ts:497` | Birincil DeepSeek `deepseek-chat`, yedek Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (`index.ts:2075, 3446, 3495`) | Kullanıcının yazdığı mesaj metni, 17 hedef dil | Hayır | Kısmen: çağrı ekranındaki çip "Translation" diyor, "AI" demiyor (`calls.chatTranslated`, `i18n/en.ts:408`); SSS otomatik çeviriyi anlatıyor (`en.ts:1915`) |
| Çağrı içi sohbet çevirisi | Aynı uç; önbellek `message_translations` | aynı | mesaj metni | Hayır | Çip var, "makine çevirisi" ibaresi yok |
| Destek/ticket thread çevirisi | Worker; önbellek `user_ticket_message_translations`, `admin_ticket_message_translations` | aynı | destek yazışması | Hayır | Yönetici tarafı, gerekmez |
| Duyuru içerik çevirisi | Worker `/content/translate` (`index.ts:705`) | aynı | duyuru metni | Yönetici "makine/tamamlandı" durumunu görüyor (`PreviewPanel.tsx:270`) | Kullanıcı tarafında makine çevirisi etiketi **yok** |
| Yönetici AI asistanı | Worker `handleAiChat` (`index.ts:2882+`), panel `admin/src/pages/Ai.tsx` | DeepSeek | Yönetici panel bağlamı: kullanıcı, rapor, KYC, çekim, coin, ülke | **Evet** — her eylemi operatör onaylar, yalnızca sabit `AI_ACTIONS` listesi (`index.ts:2080+`, prompt `index.ts:2822`) | Kullanıcıya görünmez |

Denetimde **bulunamayan** şeyler (beyanda "yok" diye işaretlenecekler): NSFW/görsel
sınıflandırma, CSAM taraması, yüz/liveness, otomatik KYC, AI ile içerik kaldırma,
AI üretimi görsel/metin, öneri sisteminde makine öğrenmesi. Akış/kesfet/yakında/
Sigo Star sıralamalarının hepsi deterministik SQL (`feed: created_at desc`,
`discover: çevrimiçi+yenilik`, `nearby: mesafe`, `star: Bayesian ağırlıklı ortalama`,
`wealth: coin hacmi`); `acquisition_classify()` SQL LIKE tabanlı kural.

Konsolda doldurulacak alanlar (Uygulama içeriği → Yapay zeka uygulamaları):

1. "Uygulaman AI özelliği sunuyor mu?" → **Evet**, tür: *metin çevirisi*.
2. Kullanıcıya gösterilen AI içeriği → çevrilmiş mesaj metni; kullanım amacı: iletişim
   kurmayı sağlamak; risk: düşük (kullanıcının kendi yazdığı metnin çevirisi).
3. AI üretimi görsel/ses/video → **Hayır**.
4. AI ile moderasyon/otomatik karar → **Hayır**; KYC ve raporlar insan tarafından
   karara bağlanıyor (`admin_review_kyc_verification`).
5. Güvenlik önlemleri → çeviri yalnızca kullanıcının kendi gönderdiği metne uygulanıyor,
   günlük kota sunucu tarafında (`consume_translation_quota`, `index.ts:3602`), çeviri
   önbelleği kullanıcı bazlı, yönetici asistanı salt-okunur bağlam + onaylı eylem listesi.

Eksik iki şey var ve ikisi de senin onayını bekliyor:

- **Duyurularda makine çevirisi etiketi.** Kullanıcıya sunulan tek AI çıktısı bu; Play'ın AI
  beyanı tek başına yetmez, uygulamanın da "bu çeviri otomatik" demesi beklenir.
- **Gizlilik politikasında DeepSeek satırı doğrulaması.** `app/cms-policies/privacy.md:34,93`
  DeepSeek'i sağlayıcı olarak sayıyor — iyi; ama Play Console'daki veri güvenliği beyanında
  "üçüncü tarafla paylaşım yok" denmesiyle çelişiyor (bkz. 1. bölüm).

## 3. Play In-App Review (kod tamam, cihaz testi bekliyor)

`app/src/features/storeReview/prompt.ts` yazıldı ve `app/src/app/call/[id].tsx` içindeki
kapatma akışına bağlandı. Kurallar:

- Yalnızca **tamamlanmış** ve ≥90 saniye sürmüş görüntülü aramanın ardından, ekran kapandıktan
  1,2 saniye sonra sorulur (akışın ortasında değil).
- Son 365 günde en fazla 2 kez, ardışık iki soruma arasında en az 90 gün. Zaman damgaları
  istekte bulunmadan **önce** yazılır; sistem diyaloğu göstermese bile sayaç tekrar tekrar
  denemez.
- `StoreReview.isAvailableAsync()` ile destek kontrolü, web'de hiç denememe; hata olursa
  sessizce yutulur (kullanıcı hata mesajı görmez) ve hiçbir ödül/bonus bağlanmaz — Play
  politikası bunu yasaklar.
- Anlık kapatma anahtarı: `app.store_review_prompt` (feature control, `store` grubu; hem
  app hem admin kataloğuna eklendi). Özellik listesi "izin listesi" modeli çalışıyor:
  satır yokken açık, `enabled=false` yazılınca kapalı. Canlı `feature_controls`ta bu satır
  henüz yok (REST kontrolü), yani sürüm çıktığında varsayılan olarak açık olur; build
  almadan kapatmak admin ekranından o satırı `false` yapmakla mümkün — kod değişikliği
  gerektirmez.
- `expo-store-review@~58.0.3` ve `expo-application@~58.1.2` kuruldu.

Doğrulanan: `npx tsc --noEmit` exit 0; hedef lint 0 bulgu (6 dosya). Doğrulanmayan: gerçek
cihazda diyaloğun çıkması — Google yalnızca mağaza sürümlerinde ve kendi hızında gösterir,
bu yüzden "çalışıyor" demek için build + internal test gerekir. **Build senin onayınla.**

## 4. Android satın alma akışı

Önceki oturumdaki "işçi hesabı sırları tanımlı değil, bu yüzden sessiz 503 dönüyor"
hipotezi **yanlış çıktı**: `wrangler secret list` (canlı `tire-media`) 19 anahtar adından
ikisinin `GOOGLE_PLAY_SA_EMAIL` ve `GOOGLE_PLAY_SA_PRIVATE_KEY` olduğunu gösteriyor. Değerler
okunmadı. Yani Android doğrulaması yapılandırma eksikliği nedeniyle başlamıyor değil.

Kodda doğrulanan mevcut davranış (değiştirilmedi, sadece okundu):

- `submit → purchaseState` kontrolü: `pending` durumunda doğrulama erteleniyor, jeton
  kilitlenmiyor (`useCoinBilling.tsx:170`).
- Uygulama kapalıyken/ağ hatasında kaybolan satın alma yok: açılışta ve öne gelişte
  `getAvailablePurchases` ile bekleyen işlemler sessizce yeniden doğrulanıyor
  (`useCoinBilling.tsx:294-337`).
- Coin **yalnızca** sunucu doğrulamasından sonra yazılıyor; `finishTransaction` doğrulama
  başarılı olduktan sonra çağrılıyor.
- Sunucu idempotency anahtarı `gplay:<orderId|token>`; `create_payment_record` +
  `apply_payment_capture` servisle, RPC'ler `service_role` üzerinden.
- İade/geri alma için `voidedPurchaseNotification` işleniyor (`vip.ts:611`).

Kalan gerçek açıklar ve bu oturumda yapılan:

1. **Gözlemlenebilirlik:** `/payments/status` artık `providers.google_play.configured` ve
   `reason` alanlarını döndürüyor (`payments.ts:878-908`). Böylece ileride bir anahtar
   kaybolursa "sessiz 503" yerine okunabilir bir neden çıkar. **Deploy edilmedi.**
2. **Tüketim:** `:consume` çağrısı `void fetch(...)` — sonuç beklenmiyor,
   `acknowledgementState` hiç okunmuyor. İstemci `finishTransaction` ile zaten
   acknowledge+consume ettiği için çift tüketim riski düşük, ama sunucu tarafı başarısızlığı
   hiçbir yerde görünmüyor. (Kod değişikliği yapılmadı; kasıtlı — ölçmeden dokunmak istemiyorum.)
3. **RTDN kapsamı:** Pub/Sub abonesi `subscriptionNotification` ve `voidedPurchaseNotification`
   işliyor; `oneTimeProductNotification` hiç parse edilmiyor. Coin paketleri için başlangıç
   doğrulaması istemciden geldiğinden bu şu an bir boşluk yaratmıyor, ancak Play Console'da
   RTDN ayarında tek seferlik ürün bildirimlerinin kapalı/devre dışı bırakılmış olması gerekir.
4. **Ürün eşleme kırılganlığı:** `store_product_id` yönetici paket düzenlemede
   ezilebiliyor; yanlış yazılırsa doğrulama `product_unmapped` (409) verir.

Sonuç: 8 coin satışının tümünün iOS tarafında olması **Android akışının bozuk olduğunu
kanıtlamıyor** — örneklem küçük ve Play'in veri sayfasında Android satışı görünmüyor.
Kesin teşhis için tek şey gerekli: Play Console → **License tester** ile gerçek bir test
satın alması, ardından işçi günlüğünde (`workers.dev`/logs veya Cloudflare dashboard) hangi
`play_verify_*` satırının düştüğüne bakmak. Gerçek etiketler ve anlamları:

| Log | Anlamı |
| --- | --- |
| `play_verify_ok` | Akış çalışıyor; sorun yok |
| `play_verify_oauth_failed` | Servis hesabı ile Google token'ı alınamadı (anahtar/e-posta hatalı) |
| `play_verify_api_unreachable` / `play_verify_api_error` | Ağ hatası / 401-403 → SA'nın Play Console'da "Reports and API access" yetkisi yok |
| `play_verify_empty_response` | 404 → jeton veya paket adı uyuşmuyor (`GOOGLE_PLAY_PACKAGE_NAME = com.sigo.litxtech`) |
| `play_verify_purchase_pending` | Kullanıcı ödemeyi tamamlamadı (pending); normal, sonraki denemede çözülür |
| `play_verify_purchase_invalid` | Satın alma Play'de onaylı değil (purchaseState ≠ 1) |
| `play_verify_product_unmapped` | `store_product_id` eşlenemedi → 4. maddedeki kırılganlık |
| `play_verify_payment_record_failed` / `_payment_record_missing` / `_payment_capture_failed` | Doğrulama geçti ama coin yazımı/mutabakatı başarısız — kullanıcı öder, bakiye düşmez |

Bu tek gözlem, yukarıdaki dört maddeden hangisinin gerçek olduğunu ayırır.

## 5. Play Integrity ile görev ödülleri

Mimari (istemci "cihazım temiz" demiyor; kararı Google veriyor):

1. Yerel Expo modülü `app/modules/sigo-play-integrity` klasik Play Integrity API'sini çağırır
   (`IntegrityManagerFactory` + `setNonce`); 16 karakterlik nonce'u istemci üretir.
2. `app/src/features/deviceIntegrity/attest.ts` jetonu `POST /integrity/attest` ile işçiye
   gönderir; 12 saatlik deneme soğutması, her hata yolunda `null` (ödül akışını durdurmaz).
3. `cloudflare/src/integrity.ts` jetonu Google'dan `decodeIntegrityToken` ile çözer,
   `classifyIntegrity` ile yargı üretir ve kullanıcı başına tek satıra yazar.
4. `supabase/migrations/20270228830000_play_integrity_attestation.sql` o satırı
   `task_earn_risk` içine sinyal olarak sokar.

Sınıflandırma kuralları (bilinçli olarak `unknown ≠ fail`):

| Koşul | Yargı | Neden |
| --- | --- | --- |
| nonce veya paket uyuşmuyor | fail | Başka bir isteğe/pakete ait jetonun yeniden sunulması |
| `UNLICENSED` veya `UNRECOGNIZED_VERSION` | fail | Tadil edilmiş APK |
| `deviceRecognitionVerdict` boş | fail | Google bunu kompromise işareti olarak belgeliyor |
| `LICENSED` + `PLAY_RECOGNIZED` + güvenilir cihaz etiketi | pass | Temiz Play cihazı |
| `UNEVALUATED` / eksik sinyal | unknown | Kota, eski cihaz, ağ hatası — gerçek kullanıcı cezalanmaz |

Doğrulanan: işçi `tsc --noEmit` exit 0 ve `wrangler deploy --dry-run` başarılı (339.90 KiB /
gzip 74.73 KiB); autolinking modülü tanıyor — `npx expo-modules-autolinking resolve
--platform android` çıktısında paket `sigo-play-integrity`, sınıf
`expo.modules.sigointegrity.SigoPlayIntegrityModule`; Kotlin tarafı
`IntegrityManagerFactory.create()` + `IntegrityTokenRequest.builder().setNonce()` kullanıyor
ve `android/build.gradle` `com.google.android.play:integrity:1.7.0` bildiriyor; uygulama
`tsc` + hedef lint temiz; migration offline Postgres doğrulayıcısında **69/69 PASS**
(`.tmp/star-check/play-integrity-check.mjs`).

Doğrulanmayan: Kotlin derlemesi — build alınmadığı için `.kt` dosyası ve Gradle bağımlılığı
hiç derlenmedi; `tsc` yalnızca TypeScript köprüsünü kontrol eder. İlk EAS/Gradle derlemesi bu
modülün gerçek testidir.

Doğrulayıcının kanıtladığı asıl şey, migration'ın **davranış değiştirmemesi**: config 0/0 iken
`fail`/`unknown`/`pass` beyan satırlarının hiçbirinde `task_earn_risk` çıktısı (skor ve
`risk_flags`) temel tanımın çıktısıyla birebir aynı; `submit_task_earn` kaydında
`risk_score`/`risk_flags`/`suspicious` değişmiyor ve yönetici onayının yazdığı coin miktarı
değişmiyor. Yönetici `fail_score=40` girerse aynı gönderim `suspicious=true` oluyor,
`60` girerse submission risk anotu 60'a çıkıyor; skorlar 0'a çekilince davranış anında eski
haline dönüyor. Bu test sırasında bulunan bir kusur da düzeltildi: bayraklar başta skor 0 olsa
bile yazılıyordu — şimdi bayrak yalnızca ilgili skor > 0 iken ekleniyor.

Yapılmayan (bilinçli): `referral_risk_score` aynı sinyale bağlanmadı. Önce görev tarafında
ölçülüp admin ekranında görülmesi, blast radius'un tek RPC'de tutulması tercih edildi.

Bilinen sınırlar — abartmadan okunmalı:

- Nonce'u **istemci** üretiyor (8 rastgele bayt → 16 hex karakter) ve aynı istekte işçiye de
  gönderiyor. İşçi, Google'ın çözdiği jetondaki nonce ile istekte gelen nonce'u
  karşılaştırıyor; yani "başka bir isteğin jetonu" yakalanır, ama aynı jeton+nonce çiftini
  yeniden göndermek (replay) engellenmez — jetonların kısa ömrü ve tek satır üzerine yazma
  davranışı bunu pratikte sınırlar, kesin çözüm için nonce'un sunucuda üretilip kullanılmış
  nonce'un saklanması gerekir (yeni tablo = ek migration, şu an yapılmadı).
- Karşılaştırma, Google'ın yüklediği nonce veya beklenen nonce boşsa atlanır (`integrity.ts:190`).
- `requestDetails.timestampMicros` okunmuyor; yani jeton tazeliği ölçülmüyor.
- Ödül kapısı varsayılan olarak **kapalı**: sinyal yalnızca yönetici `fail_score`/`unknown_score`
  girerse hareket eder ve o da coin miktarını değil yöneticinin gördüğü risk anotunu
  (`risk_score`/`risk_flags`/`suspicious`) değiştirir. Otomatik ödeme yolu zaten yok.
- iOS'ta modül yok, web'de çağrı yapılmıyor; ölçüm Android ile sınırlı.

Durum: **migration uygulanmadı, işçi deploy edilmedi, build alınmadı.** Canlı doğrulaması:
REST şemasında `user_device_integrity` ve `play_integrity_config` hâlâ 404 (yok), yani sinyal
üretim tarafı çalışsa bile yazacak tablo bulunmuyor — işçi bu durumda uyarı loglayıp
sessizce düşüyor (`integrity_store_failed`). Üçü de senin onayını bekliyor. İşçi tarafında
ayrıca Google Cloud projesinde "Play Integrity API" etkin olmalı ve
servis hesabının bağlı bulundurduğu proje Play Console ile eşleşmeli — klasik API kullanıldığı
için client'a proje numarası gömme ve Play Console proje eşleştirme adımı gerekmiyor.

## 6. Mağaza girişi metinleri

Sınırlar: başlık ≤ 30 karakter, kısa açıklama ≤ 80, tam açıklama ≤ 4000. Aşağıdaki tüm
önerilerin karakter sayıları ölçüldü ve sınırların içinde. Google'ın metadata politikası
başlık tekrarı, anahtar kelime yığını, "en iyi / 1 numara / bedava indir" kalıpları ve
ekran görüntüsünün %20'sinden fazla yazı için red veriyor.

Mevcut tam açıklama `Sigo – Canlı Görüntülü Sohbet ve Yeni Arkadaşlar (18+)` satırıyla
başlıyor; yani uygulama adını tekrar ederek en değerli satırı harcıyor.

### 6.1 Başlık önerileri

| Dil | Mevcut | Öneri | Karakter | Gerekçe |
| --- | --- | --- | --- | --- |
| TR | Sigo: Canlı Görüntülü Sohbet | Sigo: Canlı Sohbet ve Tanış | 27 | "tanış" aramasını yakalar, "canlı sohbet" kalır |
| EN | Sigo: Live Video Chat & Meet | değişmez | 28 | "Meet" zaten niyeti karşılıyor |
| ES | Sigo: Videochat y Conoce Gente | değişmez | 30 | Tam sınırda, dokunma |
| PT | Sigo: Videochat e Chamadas | Sigo: Videochat e Conhecer | 26 | "tanışma" niyeti eklenir; "chamadas" varyantı A/B için saklı |
| FIL | (EN başlık görünüyor) | Sigo: Live Video Chat PH | 24 | Filipinler pazarında yerel sinyal |

### 6.2 Kısa açıklama önerileri

| Dil | Metin | Karakter |
| --- | --- | --- |
| TR | `18+ canlı görüntülü sohbet: yeni insanlarla tanış, hediye gönder, coin kazan.` | 77 |
| EN | `Live video chat for adults 18+. Meet new people, send gifts, earn coins.` | 72 |
| ES | `Video chat en vivo para adultos 18+. Conoce gente, envía regalos, gana coins.` | 77 |
| PT | `Bate-papo em vídeo ao vivo 18+. Conheça pessoas, envie presentes, ganhe coins.` | 78 |
| FIL | `Live video chat para 18+. Makipag-kilala, mag-regalo, kumita ng coins.` | 70 |

Üç öğe bilerek var: yaş şartı (18+), tek farklaştırıcı (canlı görüntülü), ve "coin".
"Kazan" ifadesi yalnızca coin için kullanılıyor; nakit/para vaadi yok — kazanç vaadi
Play'de en sık red sebebi.

### 6.3 Tam açıklamanın ilk satırı

İlk satır fayda + yaş + kanıt vermeli, başlığı tekrarlamamalı.

- TR: `Sigo'da dünyanın her yerinden yetişkinlerle kurallı bir ortamda görüntülü konuşursun: profilden tek dokunuşla arama başlat, gönderi puanla, hediye gönder, coinleri günlük görevlerle ücretsiz topla.`
- EN: `Start a live video call from any profile and talk face to face with adults worldwide — 18+, moderated, with coins you earn from daily tasks.`

Mevcut gövde (bölüm bölüm, büyük harf başlıklar) iyi; yalnızca ilk satır değişir ve
"SIGO ÜCRETSİZ İNDİRİLEBİLİR" gibi tekrar eden satış satırları kısaltılır.

### 6.4 Ekran görüntüsü sırası

Hazır malzeme: `store-images/source/01-discover.jpeg`, `02-profile.jpeg`,
`03-messages.jpeg`, `04-landscape-small.jpeg`, `05-landscape-login.jpeg`,
`store-images/out/{masters,duo,iphone-6.3}` ve ülke setleri
`marketing/assets/countries/{ph,co,ma,ae,ae-en,sa,qa,kw,eg}/`.

Önerilen sıra — ilk üç ekran arama niyetini cevaplamalı:

1. Canlı görüntülü arama ekranı (karşı taraf görünür, bağlantının canlı olduğu hissedilir)
2. Keşfet akışı (farklı ülkelerden profiller — "içeride gerçek insan var" itirazını kapatır)
3. Gönderi puanlama / Sigo Star (topluluk kanıtı)
4. Hediye gönderme + cüzdan
5. Günlük görevler (coin kazanma)
6. Güvenlik: engelle/bildir + moderasyon
7. VIP, animasyonlu çerçeveler
8. Mesajlaşma + çeviri

Bu sıra her dil listingine ayrı ayrı uygulanmalı; tek global set pazarlara göre çalışmaz.

### 6.5 Tanıtım videosu ve "recommendations" varlıkları

- Sayfada video yok. 30 saniyelik dikey video (ekran kaydı + iki altyazı) dönüşümü en çok
  etkileyen tek eksik. YouTube'a "gizli (unlisted)" yükle, embed açık, reklamsız olmalı;
  ilk 30 saniye gösterilir.
- Play'in öneri karuselinde görünmek için ayrıca en az 4 adet 1080×1920 (9:16) dikey
  ekran görüntüsü gerekiyor. Mevcut yatay setler bu şartı karşılamıyor.

### 6.6 Özel mağaza girişi (custom store listing) planı

Her biri için "Mevcut girişi kopyala" ile ilgili dil listingi temel alınmalı. Dahili ad
sonradan değiştirilemez, kullanıcıya hiç gösterilmez.

| Dahili ad | Hedef kitle | `listing` parametresi |
| --- | --- | --- |
| `kw-tanis-tr` | TR arama: tanış, sohbet, görüntülü | `tanis-tr` |
| `kw-meet-en` | EN/PH arama: meet new people, video chat | `meet-en` |
| `kw-conoce-es` | ES/VE/CO arama: conocer gente, videollamada | `conoce-es` |
| `kw-videochat-pt` | PT/BR arama: bate-papo por video | `videochat-pt` |
| `url-coin-tasks` | görev/coin içerikli pazarlama | `coin-tasks` |
| `url-creator-host` | sunucu/creator davet linkleri | `host` |

URL biçimi: `https://play.google.com/store/apps/details?id=com.sigo.litxtech&listing=<parametre>`.
Her özel giriş Google incelemesinden geçmeden yayına girmez; rekleme bağlanacaksa
kampanyadan haftalar önce gönder. Bir ülke aynı anda yalnızca bir özel girişe ait olabilir.

## 7. Nereden geldiğini ölçme

### 7.1 Senin konsolda yapılacak

- Play Console → Grow → "Campaign links" ile `utm_source` ve `referrer` içeren bağlantılar
  üretilir; kazanım raporlarında kanal bazında görünür.
- `sigo-web/public/*` içindeki düz Play bağlantıları UTM'li hale getirilir ve 6.6'daki
  `listing` parametreleriyle eşleştirilir.

### 7.2 Kod tarafı (yazıldı)

- `app/src/features/attribution/capture.ts` → `captureInstallReferrer()`: Android'de
  `expo-application`'ın `getInstallReferrerAsync()` çağrısı Play Install Referrer API'sini
  okur. Play servisi ilk anda hazır olmayabilir; bu yüzden 12 saat soğutmalı en fazla
  6 deneme sayacı var ve sideload/Play servisi yok hataları akışı kırmaz.
- Google'ın kendi dolgusu `utm_source=google-play&utm_medium=organic` kampanya sanılmasın
  diye `referrer=play.google.com` olarak normalize edilir; sunucu sınıflandırması bunu
  `app_store` sayar. Gerçek `utm_*` taşınıyorsa alanlar ayrı yazılır.
- İlk temas (first-touch) kuralı: dolu alan sonraki açılışlarla ezilmez;
  `install_referrer` sunucuda son yazanı korur, bu yüzden referrer kayıttan sonra
  gelirse de ölçüme girer. Yakalanan snapshot hem kayıt metadata'sına
  (`acquisitionSignupMetadata`) hem oturum açıldıktan sonra
  `record_user_acquisition` RPC'sine gider — sosyal girişte metadata taşınmadığı için
  bu ikinci yol tek kanaldır.
- `app/src/features/referrals/AttributionGate.tsx` mount'ta (kayıttan önce) ve oturum
  açılınca bir kez daha çağırır.
- Sunucu tarafı `user_acquisition` tablosu canlıda mevcut (REST kontrolü: tablo var,
  anonim okuma 401 → RLS/izin kapalı, beklenen davranış). Ajans komisyon atfı bundan
  bağımsız olarak `agency_apply_code` üzerinden çalışmaya devam eder.

Doğrulanan: `tsc --noEmit` exit 0, hedef lint temiz, sınıflandırma kuralları offline
Postgres doğrulayıcısında (`attribution-check.mjs`) test edilmişti. Doğrulanmayan:
gerçek Android kurulumunda referrer metninin okunması — cihaz/build gerekir.

## 8. VIP abonelik teklifleri

Kod tarafı hazır: `cloudflare/src/vip.ts` Play abonelik doğrulamasını
`lineItems` + `externalAccountIdentifiers` üzerinden yapıyor, App Store tarafı StoreKit 2 JWS
imzasını doğruluyor. Teklif (offer) eklemek kod değişikliği gerektirmez; mağaza teklif
kimliğini satın alma jetonundan kendisi taşır.

Konsolda yapılacak (Play Console → Monetization → Products → Subscriptions):

- Mevcut iki VIP aboneliği için **base plan** tanımlı mı bakılmalı; Play'de base plan
  olmadan satın alma açılmaz. iOS tarafı App Store Connect'te kurulu.
- Yeni kullanıcı için aylık base plana **Free trial (3 gün)** veya **Intro price**; kayıp
  kullanıcı için **Win-back offer** (Play'de teklif, kullanıcının önceki aboneliğine bağlı
  olarak otomatik eligibilite kontrolüyle gelir).
- Fiyat sayfasındaki "Öğe başına ₺26,99–₺4.839,99" aralığı teklif eklendikten sonra
  güncellenir; veri güvenliği beyanında fiyat değişikliği bildirimi gerekir.
- 6. bölümdeki özel mağaza girişlerinden `url-coin-tasks` ve `url-creator-host` teklif
  kampanyalarıyla eşleştirilebilir.

Doğrulanmamış: Play Console'daki mevcut base plan/offer kurulumu — ekran görülmeden bu madde
"hazır" sayılmaz.

## 9. Hesap silme URL'si

Doğrulandı: `https://sigochat.com/legal/delete-account` yayında, HTTP 200.
Konsolda yapılacak tek iş: Play Console → Uygulama içeriği → "Hesap silme" alanına bu URL'yi
girmek. Açıklamada `support@litxtech.com` yazması şartı karşılamıyor.

## Durum tablosu

| # | Madde | Kod | Doğrulama | Senden beklenen |
| --- | --- | --- | --- | --- |
| 1 | Data safety beyanı | — | Kod denetimi (1. bölüm tablosu) | Formu 1. bölümdeki alıcılara göre düzeltmek |
| 2 | AI uygulamaları beyanı | — | Kod denetimi: kullanıcıya görünen tek AI çeviri | 5 cevap, 2. bölümdeki tablo |
| 3 | Play In-App Review | Tamam | tsc + lint; cihazda denenmedi | Build + internal test |
| 4 | Android satın alma | Kısmi (readiness raporu) | Kod okuması; canlı log yok | License tester ile 1 test satın alması + SA yetki kontrolü |
| 5 | Play Integrity ödül kapısı | Tamam | 69/69 offline; tsc/lint/dry-run | Migration onayı, işçi deploy, GCP'de API'yi açmak, build |
| 6 | Mağaza girişi metin/görsel | 6.1-6.6 hazır | Canlı sayfa ölçümü | Konsola girmek + 2 yeni görsel |
| 7 | Install referrer ölçümü | Tamam | tsc/lint; sınıflandırma offline doğrulanmıştı | Build |
| 8 | VIP teklifleri | Gerekli değil | — | Play Console base plan + offer |
| 9 | Hesap silme URL'si | Zaten yayında | HTTP 200 | URL'yi konsola yazmak |

Deploy/build/migration işlemlerinin hiçbiri bu oturumda yapılmadı. Bu oturumun kodu
commit'lenmedi: `app/modules/`, `app/src/features/storeReview/`,
`app/src/features/deviceIntegrity/`, `cloudflare/src/integrity.ts`, yeni migration ve bu
belge untracked; `app`, `admin`, `sigo-web`, `cloudflare` içindeki değişiklikler staged
değil. Ayrıca `main` deposunda **push edilmemiş 2 commit** var (`f90325d` deep-link
alan adı, `2042d2c` 1.2.1 sürüm numarası) — GitHub anlık görüntüsü almak istersen
önce onları göndermek gerekir.

