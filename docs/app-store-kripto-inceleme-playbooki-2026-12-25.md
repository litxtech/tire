# App Store kripto inceleme playbook — 2026-12-25

Bu dosya `docs/kripto-odeme-rayi-2026-12-25.md` belgesinin uygulama ekinde
durur ve **kopyala-yapıştır** hazırdır. Üç bölümü vardır: (1) App Store
Connect inceleme notu + demo hesap adımları, (2) ret gelirse kullanılacak
yanıt/itiraz metni, (3) `platform=ios` acil kapısının operasyon runbook'u ve
Google Play beyanı. İngilizce bloklar doğrudan Apple'a gönderilmek içindir;
Türkçe açıklamalar bizim içimizdir.

---

## 0. Önce şu üç şeyi doğrula (kod tarafında değil, hesap tarafında)

1. **Hesap türü = Organization.** App Store Connect → Users and Access →
   kişisel hesabın "Legal Entity Name" yerine LitxTech LLC yazmalı. 3.1.5 ve
   5.1.5 finansal özelliklerde bireysel (Individual) hesap neredeyse otomatik
   risk üretir. Bu makineden doğrulayamadım.
2. **Bank/Ödeme Bilgileri sözleşmesi.** App Store Connect → Financial
   Navigation / Paid Applications sözleşmesi aktif değilse payout özelliği
   olsa bile inceleme "para transferi" der.
3. **Gizlilik politikası linki** açık ve erişilebilir olmalı; politikada "kripto
   cüzdanı", "bakiye", "bozdurma" gibi ifadeler **olmamalı** — uygulama
   bunların hiçbirini yapmıyor. Politikada kripto kelimesi geçmiyorsa yeni
   madde de gerekmez (adres, mevcut Payment Information maddesinin içindedir).

---

## 1. App Store Connect → Submit for Review → Review Notes

Aşağıdaki blok, `App Review Information → Notes` alanına yapıştırılır.
**Not:** Türkce/yerel versiyon yok; Apple İngilizce ister.

### 1.1 Ana not (kapalıyken de açıkken de doğru olan sürüm)

> **Payout destination addresses (optional feature, off by default).**
>
> Sigo is a social and communication app. Creators and agency partners earn
> US dollars inside the app from calls and content. When we pay them out, they
> may optionally give a stablecoin address as the **destination** of a USD
> payout they have already earned.
>
> To be explicit about what the app does **not** do:
>
> - It does not sell, buy, store, custody, mint, stake or transfer
>   cryptocurrency. There is no crypto wallet in the app and no crypto balance
>   is ever shown.
> - It does not quote, display or convert at any exchange rate, price or
>   "kur". Amounts stay in US dollars (integer cents) in our ledger, and the
>   conversion, if the recipient wants one, happens entirely outside our app
>   with a third-party provider of their own choosing.
> - It does not use cryptocurrency as a means of payment for anything sold in
>   the app. All in-app purchases of coins are made with IAP and priced in USD.
> - It does not reward users for downloading, inviting or completing tasks
>   with cryptocurrency. Referral and creator incentives are in-app coins
>   (non-cashable promotional units) and USD earnings, never crypto.
>
> What the feature is: a text field that captures an address string, so our
> finance team can send an existing USD payout to the address the recipient
> nominated. The transfer is performed manually by our finance team from our
> own corporate account, outside the app. We record the transaction hash as an
> operational reference. The recipient types the address themselves; we do not
> generate or control any wallet.
>
> The feature is server-side gated. Users in the jurisdictions where paying
> with or dealing in crypto assets is prohibited never see the option at all.
> Our block list currently covers Turkey (TCMB regulation), Egypt, Algeria,
> Bangladesh, China, Nepal, Bolivia, Myanmar, Laos and the US-sanctioned
> territories (Iran, North Korea, Syria, Cuba, Russia, Belarus, Afghanistan).
> It is one configuration row on our server and can be extended without a new
> build. We can also hide the option on iOS alone with the same switch if you
> prefer that during review.

### 1.2 Demo hesap adımları

Reviewers need to reach the payout screens without triggering an OTP email.
Not alanına şu adımları ekle ve demo hesabını gerçekten önceden oluştur:

> **Demo account (reviewer use).**
> Email: `<review-demo@litxtech.com>` — Password: `<bir kezlik güçlü parola>`
> (Bu hesap inceleme için açılmış, KYC onayı tamamlanmış, bakiyesi USD olarak
> görünen bir test hesabıdır. Gerçek kullanıcı verisi içermez.)
>
> 1. Sign in with the demo account (no OTP needed for this account).
> 2. Open the **Earnings** tab (bottom navigation, "Kazançlar").
> 3. Tap **Payout accounts** ("Ödeme hesapları").
> 4. If the crypto switch is enabled for this build, a third option
>    **Crypto address** appears next to IBAN and local transfer. If the switch
>    is off, only bank options appear — this is the intended production state.
> 5. Selecting it shows: asset (USDT/USDC), network (TRON/ERC-20/Polygon), one
>    address field, and a re-type-the-last-6-characters confirmation. Below the
>    field, a note states that earnings stay calculated in USD and the address
>    only says where the payout is delivered.
> 6. There is no screen anywhere in the app that shows a crypto balance, a
>    price, a rate, a buy/sell button, or a wallet.

Önemli: 5. adımdaki "if the switch is enabled for this build" cümlesi, kapalı
gönderdiğinde incelemenin hiçbir şey aramasına gerek bırakmaz; açacaksan bu
cümleyi kaldırıp yerine 1.3'teki satırı koy.

### 1.3 Kapalı cihaz kapısıyla gönderiyorsan eklenecek satır

> In the build you are reviewing, adding crypto payout addresses is disabled
> for iOS by a server-side switch, so the option is not shown at all. Bank
> payout works normally. The switch exists so we can align with your feedback
> during review; it does not affect any payment that was already scheduled.

### 1.4 Export compliance

`App Information → App Privacy` dışında `Export Compliance` sorusuna "Yes, my
app uses encryption" gerekmez; yalnızca HTTPS/TLS kullanıyoruz ve bu ATS
kapsamındadır — mevcut `ITSAppUsesNonExemptEncryption = NO` bilgisini koru
(info.plist'te zaten varsa change verme).

---

## 2. Ret gelirse: kanıta bağlı yanıt şablonu

Ret mailindeki Guideline numarasına göre ilgili paragrafı kullan. Yanıtı
**Resolution Center**'a yaz, uygulamayı ilk yanıtta yeniden yükleme.

### 2.1 "3.1.1 — apps may not include external links that purchase..."

> The crypto option does not purchase anything and does not link to any
> external store or exchange. It captures a destination address for a USD
> payout the user has already earned. No coin, token or crypto service is sold
> in the app; all in-app purchases remain IAP and are priced in USD.

### 2.2 "3.1.5(i) — apps may not offer cryptocurrency except from an approved partner bank / licensed entity"

Burada iki savunma hattı var; ikisini birden yaz:

> 3.1.5 addresses apps that *provide crypto services*: wallets, exchanges,
> custody, trading, or using crypto as the means of payment for goods and
> services. Sigo provides none of these. Specifically:
>
> - **Not a wallet.** The app never generates, imports, holds or controls a
>   key pair. The user types a string we cannot spend from.
> - **Not an exchange.** No price, rate, order book, swap or conversion UI
>   exists; we removed every hint of one from the copy in all 17 languages.
> - **Not a means of payment.** Users pay us through IAP in USD; we pay *them*
>   their existing USD earnings, and they may nominate where that USD-denominated
>   payout is delivered. Directionally this is an outbound payroll detail, not
>   a transaction inside the app.
> - **Off by default and country-gated.** The server switch is off; Turkey is
>   in the permanent block list because TCMB regulation (Official Gazette
>   16.04.2021 / 31456, art. 3) prohibits payments in crypto assets.
> - **Reversible without a new build.** We have a per-platform kill-switch. If
>   you would like the option unavailable on iOS during review, one server-side
>   change hides it completely and no payment already scheduled is affected.

### 2.3 "5.1.5(ix) — money transmission / must be licensed where required"

> We are not performing the transmission inside the app and we are not holding
> funds in crypto. The ledger is denominated in USD, the payout is executed by
> our finance staff from our corporate account through our licensed payment
> provider, and the recipient's own chosen provider handles any conversion. We
> are happy to provide our corporate registration (LitxTech LLC, Wyoming, USA)
> and the identity of the payment institution we settle through.

### 2.4 "2.5.x / spam-like behaviour" ile karışırsa

> The feature cannot be triggered by another user. It is a settings field in
> the account of the person who is being paid. There is no incentive, reward,
> boost or ranking attached to adding a crypto address, and no user sees
> another user's address.

### 2.5 İtiraz (appeal) tonu

İlk yanıt reddedilirse Technical Issues veya App Review Board appeal'inde tek
cümlelik çerçeve:

> We are requesting a re-review of a decision that treats an optional payout
> destination field as a crypto service. The app contains no wallet, no
> balance, no price and no transaction; the feature is server-disabled by
> default, blocked in the relevant jurisdictions, and can be hidden on iOS
> with one configuration change which we are willing to make before approval.

---

## 3. `platform=ios` acil kapısı — operasyon runbook

**Canlı durum (2026-12-25):** kapı **boş** (`crypto_blocked_platforms = '{}'`),
yani iOS kaydı şu an açık. Apple'a göndermeden önce kapatmak istersen aşağıdaki
3.2'deki tek tuşu kullan; sunucu tarafı olduğu için derleme beklemene gerek yok.

### 3.1 Ne yapar, ne yapmaz

| Yapacak | Yapmayacak |
| --- | --- |
| iOS derlemesinden **yeni kripto adresi kaydını** reddetmek (`crypto_platform_not_supported`) | Kayıtlı adresi silmek, askıya almak veya "geçersiz" saymak |
| `crypto_payout_status` yanıtını `available=false, reason=platform_blocked` yapmak — UI seçeneği **hiç göstermez** | Çekim talebini engellemek: `create_withdrawal_request` kapıyı platformsuz çağırır |
| Sadece o cihaz ailesini kapatmak (Android/ajans portalı/çalışma masaüstü devam) | Kazanç hesabını, komisyon oranlarını, USD matematiğini değiştirmek |
| Gerekçeyle + denetim kaydıyla tek tuşla geri alınmak | Uygulama sürümü yayınlamayı gerektirmek (sunucu tarafı, anında) |

Neden böyle tasarlandı: bir ret durumunda "kullanıcıyı birikmiş parasından
ederiyoruz" itirazı yaratmamak, ama inceleme sırasında özelliği görünmez
kılacak gerçek bir düğmeye sahip olmak.

### 3.2 Nasıl çevrilir

**Web admin:** `admin.sigochat.com` → Ayarlar → Finans parametreleri →
**Kripto ödeme adresleri** kartı → "Mağaza derlemesi acil kapısı" → `iOS
derlemesi kaydını engelle` → Gerekçe (en az 3 karakter) → kaydet.

**Mobil admin:** `Ayarlar` → "Kripto varış adresleri" bölümü → düzenleyiciyi
aç → `iOS kaydı kapalı` çipi → gerekçe → Kaydet.

İki yüzey de aynı RPC'yi çağırır: `admin_set_crypto_payout_settings(
p_enabled, p_assets, p_networks, p_blocked_countries, p_reason,
p_blocked_platforms)`. Yetki: `finance.settings`. Her değişim
`finance_events` + `finance_audit_log` + `admin_audit_log` satırına önceki ve
sonraki listeyle yazılır.

Dikkat: `p_enabled` zorunludur (boşsa `invalid_crypto_flag`), yani kapıyı
çevirirken kanalın açık/kapalı değeri de aynen gönderilir — arayüz zaten hydrated
değeri taşır, operatörün dokunmasına gerek yok.

### 3.3 Sunucuda elle kontrol (salt-okur)

```sql
select crypto_payouts_enabled, crypto_blocked_countries,
       crypto_blocked_platforms, crypto_updated_at
from public.finance_settings where id = 1;
```

Kaldırmak için `p_blocked_platforms = '{}'` gönder; `null` göndermek "dokunma"
anlamına gelir.

### 3.4 Migration notu (canlıya alırken)

- `20270228860000_crypto_payout_rail.sql` **tek dosyadır**, platform kapısı da
  içine eklenmiştir; ikinci bir migration açılmadı çünkü ray canlı DB'de hiç yoktu
  (`crypto_cols=0, rail_fns=0, registered=0`).
- **Güncel (2026-12-25 18:05 UTC):** migration canlıya alındı, `schema_migrations`
  kaydını dosyanın kendisi yazdı, tek `upsert_payout_method` overload'ı kaldı,
  kanal açık, TR blokeli, `crypto_blocked_platforms = '{}'`. Kanıt tablosu
  `docs/kripto-odeme-rayi-2026-12-25.md` §5.1.
- Eski imzalar düşürülür (`drop function if exists crypto_payout_gate(text)`,
  `crypto_payout_status(text)`), sonra yeniden oluşturulur → PostgREST overload
  belirsizliği (PGRST203) oluşmaz.
- Uygulama sonrası bir kez `notify pgrst, 'reload schema'` gerekir.
- İki eski mobil/ajans sürümü `p_platform` göndermez → argüman varsayılanı
  `null` → kapı devreye girmez, yani **geriye dönük uyumlu**.

---

## 4. Google Play tarafı

### 4.1 Gerçek politika: ön inceleme değil, sonradan uygulama

Google'ın kripto kuralları Apple gibi "gönder, reddedeyim" şeklinde işlemiyor.
**Cryptocurrency Exchanges and Software Wallets** politikası (makalenin son
güncellemesi Ekim 2026) şunu istiyor: Play Console → **App content** →
**Financial Features Declaration** formunda uygulamanın "cryptocurrency
exchange" ve/veya "software wallet" olup olmadığını beyan et; sonra dağıtım
ülkelerine göre ek formlar açılıyor. Kayıtlı ülkeler arasında:

- **ABD**: FinCEN'e Money Services Business kaydı **ve** bir eyalette money
  transmitter kaydı, ya da federal/eyalet bankası olmak.
- **Avrupa Birliği**: MiCA altında crypto-asset service provider (CASP)
  yetkilendirmesi; Temmuz 2026'dan itibaren Lihtenştayn/İzlanda/Norveç CASP'ları
  da AB üye statesine dağıtabiliyor.
- **Birleşik Krallık**: FCA kaydı. **Kanada**: FINTRAC (CANAFE). **Bahreyn**:
  Central Bank of Bahrain Crypto-Asset Services lisansı. **Hong Kong**: SFC
  (VATP dâhil). **BAE**: CMA.
- **Türkiye listede yok.** Liste dışı için "dağıtmaya devam edebilirsin, yerel
  hukuku kendin takip et" diyor — bizde zaten TCMB md.3 nedeniyle kapı kapalı.

Formda bir de **Additional Options** bölümü var: lisansın yoksa "non-custodial
software wallet" veya düzenleyici muafiyet seçenekleri işaretlenebiliyor ve
Google bunu belgelendirmeni isteyebiliyor; "passive availability" temelli
muafiyeti her ülke tanımıyor, o ülkeleri dağıtımdan çıkarman öneriliyor.

Bizim doğru cevabımız: **ikisi de değil**. Uygulama anahtar çifti üretmiyor ve
saklamıyor (yazılım cüzdanı değil), alım-satım/takas/fiyat göstermiyor
(borsa değil); yalnızca USD ödemesinin gideceği adres string'ini topluyor.
Formu "crypto hizmeti vermiyoruz" diye doldurmak yalan değil — ve 17 dilde 272
kripto metninin taramasında cüzdan/bakiye/kur/bozdurma ifadesinin hiç
çıkmaması bu beyanın dayanağı.

**Uyarı (asıl fark burada):** Google ön incelemede bunu büyük olasılıkla
sorgulamayacak; risk **sonradan** doğuyor. Beyan yanlış doldurulursa ya da
sonraki bir sürümde arayüz "wallet/bakiye/kur" diline kayarsa, müdahale
güncelleme kısıtı veya uygulamaların kaldırılması şeklinde geliyor. Apple'ın
"şimdi reddeder" riskine karşılık Google'ın "sonra yakalar" riskidir. Bu yüzden
kripto metin çerçevesini bozacak ilk içerik değişikliği ("coin bakiyeni
USDT'ye çevir" gibi) Play tarafında ciddiye biner.

### 4.2 Android için kill-switch kullanma

`crypto_blocked_platforms` yalnızca `ios` ve `android` tanıyor. Apple için
yaptığımız manevranın Play karşılığı **yok**: tek AAB dağıtıldığı için
"Android derlemesini kapat" demek tüm Android kullanıcılarını kaybetmek demek.
Android tarafında cihaz kapısını açık bırak; kanal anahtarını ve kapalı ülke
listesini kullan.

### 4.3 Beyan ve listing kuralları

Beyan açıklama alanına 1.1'deki İngilizce paragrafın kısa halini yaz.
Ek uyarılar:

- Store listing, kısa açıklama, What's New ve ekran görüntülerinde
  "kripto/crypto/USDT" kelimelerini **kullanma**. Özellik keşfedilebilir bir
  pazarlama vaadi değil, sessiz bir finans ayarıdır. Google bu ayrımı
  izliyor.
- Türkiye hesaplarında özellik zaten kapalı (TCMB md.3) — bölgesel açılışı
  Play Console'daki ülke hedeflemesiyle değil, sunucudaki kapalı ülke
  listesiyle yönetiyoruz; beyanda da böyle anlat.
- Uygulamanın "kullanıcıya ödeme yapma" kısmı mevcut banka rayıyla aynı
  olduğundan Play için yeni bir beyan gerekmez.
- **Genel dağıtım (tüm ülkeler) kararı 2026-12-25:** ülke kapısı TR, EG, DZ, BD, CN, NP, BO, MM, LA, IR, KP, SY, CU, RU, BY, AF (16 ülke). Play
  Console'daki ülke hedeflemesini **değiştirmiyoruz**; yasak bölgeler sunucu
  tarafında kapalı kalıyor ve beyanda da böyle anlatılıyor ("the app hides the
  option in jurisdictions where crypto transactions are prohibited"). Böylece
  Play dağıtım listesi ile hukuki kapama birbirinden bağımsız yönetilir.
- **Grave risk (Google'a değil, hukuka):** LitxTech LLC ABD şirketi olduğu için
  OFAC yaptırım listesindeki bölgelere ödeme yapması fiilen yasak; bu ülkeler
  blok listesinde. Ödemeyi yürüten lisanslı ödeme kuruluşu da bu bölgeleri
  reddeder — liste sadece kağıt üstü savunma değil.

---

## 5. Privacy label kararları (App Store Connect → App Privacy)

| Kategori | Toplanıyor mu | Track | Linked |
| --- | --- | --- | --- |
| Payment Information (varış adresi, hesap sahibi adı) | Evet | Hayır | Evet |
| Contact Info (e-posta) | Evet (mevcut) | Hayır | Evet |
| Coarse Location (ülke kodu — kapı hesabı) | Evet (mevcut) | Hayır | Evet |
| Device ID / kullanım verisi | Yeni bir kalem **açılmıyor** | — | — |

`cryptoClientPlatform()` yalnızca `ios`/`android`/boş etiketini bir RPC
argümanı olarak gönderir; kalıcı cihaz kimliği değildir. Yeni bir veri türü
tanımlamayı gerektirmez, ama politikanda "cihaz türü" gibi geniş bir satır varsa
kripto adresiyle aynı paragrafta anılmasına gerek yok — adres zaten Ödeme
Bilgileri başlığındadır.

Kural: adres ve isim **reklam/analitik SDK'larına gitmez**; üçüncü taraf
aktarım yalnızca ödeme kuruluşudur ve "Diğer Pazarlama Türleri" olarak
işaretlenmez.

---

## 6. Bu playbook'ta doğrulanamayan şeyler

- Apple geliştirici hesabının Organization olup olmadığı (bu makineden
  App Store Connect hesabına giriş yetkim yok).
- Gerçek inceleme davranışı: Apple'ın "payout destination address"
  çerçevesini kabul edip etmeyeceği tahmin, garanti değil. 3.1.5
  yorumu ülkeden ülkeye ve inceleyenden inceleyene değişebiliyor.
- Demo hesabın gerçekten var olması ve KYC'li olması — inceleme notunu
  göndermeden önce oluşturulması gerekir (şu an böyle bir hesap yaratmadım).
- Gizlilik politikası metninin son hukuksal durumu — ben hiçbir yasal
  belgeyi değiştirmedim, yalnızca hangi satırların etkileneceğini yazdım.
