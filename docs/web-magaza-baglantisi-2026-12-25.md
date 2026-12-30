# Web mağazasına yönlendirme (link-out) — 2026-12-25

Uygulama içinde **"coinleri web sitemizden al, daha az öde"** bağlantısı ve bu
bağlantının yasal ülke/derleme kapısı. Kaynak kod: `supabase/migrations/20270228890000_web_checkout_linkout_gate.sql`.

## 1. Neden kapı zorunlu

| Platform | Program | Coğrafya | Şart |
| --- | --- | --- | --- |
| Google Play | External Content Links | **yalnızca ABD** | kayıt + onay, ECL API (bilgi ekranı, ebeveyn kontrolü, işlem bildirimi), müşteri destek + iade yolu, 1 Ekim 2026'dan itibaren %10 (yeni kurulum) / %20 (mevcut kurulum) servis ücreti |
| Apple iOS | StoreKit external purchase link entitlement | **AB 27 ülke + BR + JP** (ABD ve Türkiye yok) | entitlement başvurusu + onayı |

Türkiye, Filipinler, Pakistan, Mısır, Hindistan gibi ana kitlede mağaza dışı
ödeme bağlantısı göstermek iki mağazada da **steering ihlali**. Bu yüzden
kapı **izin listesi** ile çalışır: listeye yazılmayan hiçbir ülke veya derleme
bağlantıyı görmez; "herkes görsün, şunlar hariç" modeli bilinçli olarak
tercih edilmedi.

## 2. Sunucu tarafı (canlıda doğrulandı)

`finance_settings` satırında beş kolon:

- `web_linkout_enabled` (varsayılan **false**)
- `web_linkout_countries text[]` — ISO-3166 alpha-2 izin listesi, ≤250
- `web_linkout_platforms text[]` — `ios` / `android`, ≤2
- `web_linkout_url` — yalnızca `https://…`, ≤300 karakter
- `web_linkout_updated_at`

Fonksiyonlar: `web_linkout_gate(country, platform)` → `(enabled, reason)`;
`web_linkout_status(country, platform)` → `{show, reason, url, country,
allowed_countries, allowed_platforms, updated_at}` (SECURITY DEFINER,
`authenticated`'a grant'li); `admin_get_web_linkout_settings()`
(`finance.view`) ve `admin_set_web_linkout_settings(enabled, countries,
platforms, url, reason)` (`finance.settings`, gerekçe zorunlu, her değişiklik
`finance_audit_log` + `admin_audit_log` satırı).

Ret kodları: `reason_required`, `invalid_flag`, `invalid_country_code`,
`too_many_countries`, `invalid_platform`, `invalid_linkout_url`,
`linkout_needs_country_and_platform` (anahtar açıkken liste boş olamaz).

Kapı nedenleri: `disabled`, `platform_not_allowed`, `country_unknown`,
`country_not_allowed`. Ülke boşsa `profiles.country_code`'a düşer; orası da
boşsa **göstermez** (`country_unknown`) — kripto rayındaki bilinen açık burada
tekrarlanmadı.

## 3. Canlı durum (2026-12-25 18:31 UTC)

`enabled=false`, `countries={US}`, `platforms={android}`,
`url=https://sigochat.com/app/coins`. Göç kaydı `20270228890000` yazıldı, iki
denetim satırı mevcut.

Canlı kanıt (tek transaction içinde anahtar geçici açılıp kapatıldı, yani
hiçbir oturum açık durumu görmedi; `set_config` ile kullanıcı kimliği
verilerek `web_linkout_status` gerçek SECURITY DEFINER yolundan çağrıldı):

| Oturum / girdi | Sonuç |
| --- | --- |
| US Android | `show=true`, `url=https://sigochat.com/app/coins` |
| US iOS | `show=false`, `platform_not_allowed` |
| TR Android | `show=false`, `country_not_allowed` |
| DE (açık verildi) Android | `show=false`, `country_not_allowed` |
| ülke kodu boş kullanıcı | `show=false`, `country_unknown` |
| anahtar kapalıyken tüm girdiler | `show=false`, `disabled` |

Yedi olumsuz senaryonun yedisi de beklenen hatayı fırlattı (boş ülke listesi,
boş derleme listesi, `http://`, `javascript:`, `web` platformu, `turkiye`
kodü, boş gerekçe).

## 4. İstemci tarafı

- `app/src/features/coins/webLinkout.ts` — RPC çağrısı, 10 dk önbellek,
  tekilleştirilmiş istek; hata/boş yanıt daima "gösterme".
- `app/src/features/coins/eclLinkout.ts` — **Play External Content Links
  akışı**: `isBillingProgramAvailableAndroid('external-content-link')` →
  `createBillingProgramReportingDetailsAndroid(...)` (her link-out için taze
  token, önbellek yok) → `launchExternalLinkAndroid({launchMode:
  'launch-in-external-browser-or-app', linkType: 'link-to-digital-content-offer',
  linkUri: url + '?ecl_token=…'})`. Play uygun değilse bağlantı **hiç
  açılmaz**; "olmazsa düz tarayıcı" yedeği bilinçli olarak yok, o yol ihlal.
  Gerekli native yüzey `expo-iap` 6.7.3 + openiap-google 4.4.1 içinde var ve
  çözülü Play Billing Library sürümü 9.1.0 (>= 8.2.1 şartını karşılar).
- `app/src/features/payments/useCoinBilling.tsx` — Android'de `useIAP({
  enableBillingProgramAndroid: 'external-content-link' })`: program
  bildirimi olmayan istemcide ECL API'leri yanıt vermiyor. Coin satın alma
  akışına etkisi yok; Play uygun olmayan cihazda API reddedilir.
- `app/src/features/wallet/components/WebLinkoutCard.tsx` — cüzdan → coin
  paketleri ekranında, paketlerin altında. Yalnızca **Android** derlemesinde
  ve sunucu `show=true` derse çizilir (iOS'ta entitlement olmadığı için kart
  sunucu listeye `ios` eklense bile görünmez; web derlemesi zaten mağazadır).
  Bağlantı `?from=app&ecl_token=…` ile açılır; `web_linkout_shown` /
  `web_linkout_tap` / `web_linkout_ecl` etkinlikleri ölçülür.
- `sigo-web/client/src/pages/CoinsPage.tsx` — `from=app` işaretini oturum
  boyunca taşır ve ödeme dönüşünde **Back to the Sigo app** köprüsünü gösterir.
  Köprü `/sigo/wallet?checkout=success|cancelled` açılış sayfasına gider; o
  sayfa `sigo://` + Android intent ile uygulamayı geri açar, olmazsa mağaza
  rozetlerine iner. Uygulama zaten `?checkout=` parametresini işliyor.
- Yönetim yüzeyleri: `admin/src/components/WebLinkoutCard.tsx`
  (web admin → Sistem Ayarları) ve `app/src/app/admin/settings.tsx` içinde
  "Web mağazası bağlantısı" kartı + editör. Her ikisi de migration yoksa
  sessizce kaybolur.
- Çeviri: `wallet.webStore.title|body|note` en + tr, 15 locale makine
  çevirisiyle dolu; `i18n:verify` yeni anahtar açısından temiz (kalan iki
  başarısızlık bu özellikten önce de vardı).

## 5. Açmak için sıra (başvuru 2026-12-25'te başlatılamadı)

Play Console oturumu (`developer@litxtechuk.com`) şifre istiyor; otomasyon
giriş yapamaz, kullanıcı girişi gerekiyor. Girişten sonraki sıra:

1. Play Console → **Manage account > Play apps settings > Monetization
   settings > External content links** → başvuru + "terms payment profile".
   Kabul edilen şeyler: işlem başına servis ücreti (ilk 1M ABD doları için
   %10/%10, üzerinde standart ücretler; yeni kurulum %10, mevcut kurulum %20),
   24 saat içinde `externaltransactions` bildirimi, mağaza dışı işlemler için
   müşteri desteği + yetkisiz işlem itiraz yolu ve iade yöntemi.
2. Kalan teknik zincir (kapı açılmadan önce bitmeli): web tarafı
   `?ecl_token=…` değerini `/payments/charge` isteğiyle ödeme kaydına
   yazmalı, ödeme yakalandığında worker `POST
   /androidpublisher/v3/applications/com.sigo.litxtech/externalTransactions`
   çağrmalı (servis hesabına **Manage orders and subscriptions** yetkisi
   gerekir), iade durumunda `refundexternaltransaction` gönderilmeli. Son
   raporlama/ödeme tarihi: **1 Şubat 2027**.
3. Yeni Android derlemesi (yukarıdaki `enableBillingProgramAndroid` bildirimi
   ve ECL akışı derleme ister) + lisans testçisiyle uçtan uca deneme: Play
   bilgi ekranı çıkmalı, `isBillingProgramAvailableAndroid` `true` dönmeli,
   ABD dışı testte `false`/`BILLING_UNAVAILABLE` dönmeli.
4. Anahtarı `countries={US}`, `platforms={android}` ile aç. Apple entitlement
   onayı gelmeden iOS listeye eklenmez.
5. Onay öncesi tek güvenli deneme, hedefli iç test cihazlarının ülke/derleme
   listesine eklenmesidir — genel dağıtım değil.

## 6. Bilinen eksikler

- Yönlendirme **yalnızca bağlantıdır**: sepetteki paket URL'ye taşınmaz,
  web'de satın alma sonrası cüzdan yenilemesi `checkout=success` bildirimine
  dayanır. Uçtan uca (gerçek ödeme → uygulamaya dönüş) canlıda henüz
  denenmedi; bunun için önce kapının açılması gerekiyor.
- **Token sunucuya ulaşmıyor:** `ecl_token` bağlantıya ekleniyor ama web
  tarafı onu ödeme kaydına yazmıyor, `externaltransactions` bildirimi de hiç
  yok. Kapı açılırsa link-out çalışır, işlem bildirilmez → 5.2 bitmeden anahtar
  açılmamalı.
- `sigo-web/public/app` derlenmiş paket bu kaynak değişikliklerini içermiyor;
  web tarafının görünür olması için SPA yeniden derlenip yayınlanmalı.
- Play servis ücreti (%10/%20) web fiyat avantajını kısmen eritir; fiyat
  karşılaştırması yayına girmeden önce web mağazası fiyatları üzerinden
  yeniden hesaplanmalı.
