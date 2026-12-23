# POS / Sanal POS Başvuru Kiti — sigochat.com (LITXTECH LTD — İngiltere) — 2026-12-22

Web sitesine (sigochat.com) coin satışı için sanal POS / kart tahsilatı altyapısı başvuruları.
**Başvuran şirket 22 Aralık 2026'da kullanıcı talimatıyla Türkiye şirketinden LITXTECH LTD'ye (İngiltere) çevrildi** — site (sigochat.com/llms.txt) zaten işletmeci olarak LITXTECH LTD'yi gösteriyor; seyahat acentesi tescilli Türkiye şirketiyle uyumsuzluk itirazını önlemek için. Muhatap **Soner Toprak**. Türkiye şirketi (TOPRAK TRAVEL...) bilgileri bölüm 2b'de yedek/alternatif olarak duruyor.
Başvuru metinlerinde **kumar / casino / bahis geçmez** (henüz canlı değil); mevcut ürün dürüstçe anlatılır: 18+ sosyal keşif, özel mesaj, birebir görüntülü/sesli görüşme, dakika başına coin ücreti, coin kazançları, sanal hediyeler.

> **DURUM — 22 Aralık 2026 (LITXTECH LTD'ye güncellendi):**
> - **1) Rapyd — satış/iletişim formu İKİ KEZ GÖNDERİLDİ ✓ (güncelleme ile).**
>   - İlk gönderim (Türkiye şirketiyle): 22 Ara 2026, onay: "Thank you, a member of our team will be in touch shortly."
>   - **Düzeltme/ikinci gönderim (LITXTECH LTD ile): GÖNDERİLDİ ✓** — https://www.rapyd.net/contact/ HubSpot formu: Soner / Toprak / **LITXTECH LTD** / support@litxtech.com / Country: **United Kingdom** / Annual TPV: "New business, under $1M" / mesaj 1308 krkt ("Please update our earlier enquiry: the applicant merchant is LITXTECH LTD (Company No. 16745093...)"). Onay ekranı: **"Thank you, a member of our team will be in touch shortly."**
> - **1b) Rapyd kayıt (dashboard.rapyd.net/sign-up, sekme 25) — ENGELLENDİ ✗.** Cloudflare Turnstile kullanıcı tarafından geçildi, ad soyad (Soner Toprak), telefon (TR +90 533 048 30 61), SMS kodu ve şifre adımları tamamlandı; ancak "Password" adımında Continue → `POST /v1/merchants-portal/users/finish-registration` **HTTP 400 `MERCHANTS_PORTAL_ERROR_UNSUPPORTED_SIGN_UP_COUNTRY`** döndürdü. Yani Rapyd'in **self-service kayıt akışı Türkiye'yi (TR +90 telefon) desteklemiyor**; hesap oluşmadı. Bu kanal kapatıldı gibi; geriye **satış/iletişim formu (1) üzerinden manuel onboarding** kalıyor. (İngiltere desteklenen ülke olsa da SMS doğrulaması için TR numarası kullanıldı; farklı desteklenen ülke numarası yoksa self-signup mümkün değil.)
> - **2) Worldline — GÖNDERİLDİ ✓.** LITXTECH LTD / United Kingdom ile doldurulup Friendly Captcha çözüldükten sonra kullanıcı "Send"e bastı; onay sayfası: **"Thank you for your message. It has been successfully sent."** (`https://worldline.com/en/home/main-navigation/git/contact/thanks`).
> - **3) TransferGo — kapsam dışı** (POS değil; bkz. bölüm 1).

---

## 1) Sağlayıcı uygunluk tablosu

| Sağlayıcı | Ne sunuyor | Başvuran şirket uygun mu? (kanıt) | Sigo için değerlendirme | Başvuru kanalı | Öncelik |
|---|---|---|---|---|---|
| **Rapyd** | Global fintech: online tahsilat (Cards), payout (Bank/Cards/Stablecoins), 183 ülke | **Evet — İngiltere Ltd (LITXTECH LTD) ve Türkiye tüzel kişiliği kabul.** rapyd.net/network FAQ: "Rapyd works with businesses that have legal entities in one or more of the countries below" listesinde **Turkey** var (mevcut başvuru **United Kingdom — LITXTECH LTD** üzerinden yapıldı; UK uygunluğu Rapyd'in cevabında netleşecek). TR için payments: Cards, Stablecoins | **Restricted (ön onay + ek belge) — Prohibited değil.** Yasaklı/Kısıtlı listesinde (yürürlük 10 Haz 2026) "Online dating services", "Video texting or paid subscriptions to live-streaming where it involves adult erotic content or conversations", "Video game or virtual world credits", "Digital Wallets", "Sweepstakes / Social Gaming", "Travel Agencies / Tour Operators" → **Restricted**. "Gambling providers or transactions including games of chance" da Restricted; yasaklı (Prohibited) olanlar: yasadışı/yanlış kodlanmış kumar, binary options, izlenemeyen/denetlenemeyen canlı yayın yüklemeleri. Risk ekibi ek belge isteyecek | Kayıt: https://dashboard.rapyd.net/sign-up → Satış formu: https://www.rapyd.net/contact/ (HubSpot formId 0cf8ab76-d161-418b-9057-a1e8803724f4, portalId 5246303) | **1** |
| **Worldline / Global Collect** | Worldline Connect (eski GlobalCollect): kurumsal online ödeme geçidi, kart tahsilatı | **Belirsiz.** Worldline'ın Türkiye'de yerleşik operasyonu yok; "Lidio ile TCMB izinli sınır ötesi iş birliği" iddiası bağımsız kaynakta doğrulanamadı. Formda **LITXTECH LTD (United Kingdom)** için doğrudan onboarding soruluyor | Kurumsal, satış üzerinden çalışır; ret olasılığı yüksek, düşük maliyetli deneme | Satış iletişim formu: https://worldline.com/en/home/main-navigation/git/contact | **3 (düşük)** |
| **TransferGo** | Business: uluslararası iş para transferi (FCA onaylı, İngiltere; 160+ ülke, 9M+ müşteri) | — | **POS / kart tahsilatı DEĞİL** (para transferi hizmeti). Web sanal POS için uygun değil. Yalnızca kazanç ödemeleri (payout) için ayrı değerlendirilebilir; POS başvurusu yapılmayacak | — | **Kapsam dışı** |

**Not:** Mevcut canlı altyapı **UTOPAY** (web coin satışı, `sigochat.com/api/webhooks/utopay`). Yeni POS onaylanırsa ikinci kanal/geçiş planı olarak eklenir; mevcut akış bozulmaz.

---

## 2) Başvurularda kullanılacak sabit bilgiler

- **Muhatap / yetkili kişi:** Soner Toprak — Director (Müdür)
  - E-posta: sonertoprak97@gmail.com · support@litxtech.com
  - Telefon: +90 533 048 30 61
- **Başvuran şirket (22 Aralık 2026 itibarıyla — kullanıcı kararı): LITXTECH LTD (İngiltere)**
  - Tam ad: **LITXTECH LTD** — private limited company, registered in England and Wales
  - Şirket numarası (Company No.): **16745093**
  - Kuruluş: 26 Eylül 2025 · Durum: Active
  - Kayıtlı merkez adresi: **71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom**
  - Tek direktör / tek hisse sahibi / PSC: **Soner Toprak** (1 ordinary share, £1, %75+ sahiplik) — başvuru muhatabı
  - SIC kodları: 58290 (yazılım yayıncılığı), 62011, 62012, 62020 (bilgisayar programlama / BT danışmanlığı)
  - HMRC Corporation Tax UTR: 70818 04208 (Tax Office 623) · İlk hesap dönemi sonu 30 Eylül 2026 (beyan son tarihi 26 Haziran 2027)
  - ⚠️ İlk confirmation statement son tarihi 9 Ekim 2026 — **gecikmiş görünüyor** (sağlayıcılar Companies House kaydını kontrol edebilir)
  - ⚠️ 15 Aralık 2026: **Stripe LITXTECH LTD'yi kalıcı olarak reddetti** ("We can no longer support your business", Past due). Aynı iş modeliyle başka sağlayıcıların benzer reddi verebileceği baştan bilinmeli; başvurularda gerçek beyan ve ek belgeye hazır olma tek yol.
  - Web sitesi işletmecisi: sigochat.com/llms.txt zaten **LITXTECH LTD** yazıyor ✓ (uyum notu: sitede eskiden kalma "LitxTech LLC" metni varsa düzeltilmeli)
- **Web sitesi:** https://sigochat.com

### 2b) Yedek / alternatif: Türkiye şirketi (22 Aralık 2026'da kullanıcının verdiği bilgiler — ilk gönderimde kullanıldı, sonra LITXTECH LTD ile değiştirildi)

- Ticaret unvanı (TR): **TOPRAK TRAVEL TURİZM ACENTELİĞİ TİCARET LİMİTED ŞİRKETİ** · İngilizce adı: **TOPRAK TRAVEL TOURISM AGENCY TRADE LIMITED COMPANY**
- Kuruluş / işe başlama: 20 Eylül 2023 · Ticaret sicil no: 23708 · MERSİS: 0854138404600001 · Oda sicil no: 26810 · Sermaye: 3.000.000 TRY
- Vergi dairesi: Karadeniz Vergi Dairesi · Vergi türü: Kurumlar Vergisi · NACE kodu: 79.11.01 – Seyahat acentesi faaliyetleri
- Adres (TR): Pelitli Mahallesi, Pelitli Çiğdem 1 Nolu Sokak, No: 2B, Ortahisar / Trabzon · Adres (EN): PELITLI MAH. PELITLI CIGDEM 1 NOLU SK. NO: 2B, ORTAHISAR, TRABZON, TURKIYE · Posta kodu: 61080
- İmzalayacak kişi: **Soner Toprak** (münferiden temsil)
- Banka: Halkbankası — IBAN: `TR24 0001 2001 5970 002L 0008 29` ⚠️ **içinde "L" harfi var; Türkiye IBAN'ı yalnızca rakam olur — düzeltme istenmişti**
- Vergi numarası (VKN): MERSİS'in ilk 10 hanesi olan **0854138404** olduğu varsayılıyor (teyit edilmedi)
- Geçmiş ciro: 2023 Eylül 0 · 2024 Ocak 100.000,00 · Şubat 273.333,33 · Mart 0,00 · Haziran 597.216,80 · Temmuz 690.925,89 · Ağustos 143.704,79 TL; **kümülatif Ağustos 2024: 2.614.528,24 TL**; 2024 geçici vergi: dönem zararı 156.739,05 TL. 2025–2026 verisi yok.
- Kuruluş belgelerindeki müdürler (hepsi **münferiden temsil**): **İlker Toprak** — Müdürler Kurulu Başkanı · **Soner Toprak** — Müdür · **Sezer Toprak** — Müdür
- ⚠️ **Uyum notu:** seyahat acentesi tescilli şirket sigochat.com coin satışı için POS istediğinde "neden?" sorusu + Rapyd'de Travel Agencies Restricted → bu yüzden başvurular LITXTECH LTD'ye çevrildi. Türkiye şirketi ileride gerekirse (örn. TR'de yerel POS) yeniden değerlendirilebilir.

---

## 3) Ana iş tanımı (formlara kopyalanacak)

### 3.1 Kısa versiyon (İngilizce — ~480 karakter, mesaj alanı kısa olan formlar için)

> SigoChat (sigochat.com) is an 18+ social discovery and video-chat platform (web + iOS + Android, 17 languages). Coins purchased on the website are spent on private chats, per-minute one-to-one video/voice calls (20–70 coins/min) and virtual gifts; hosts earn 60% of call revenue and withdraw after KYC (min. 75 USD, bank transfer or USDC). We need a card payment provider for coin purchases on our website. Operated by LITXTECH LTD (Company No. 16745093, England & Wales); contact: Soner Toprak, Director.

### 3.2 Tam versiyon (İngilizce — "Tell us about your business" alanları için)

> SigoChat (sigochat.com) is an 18+ social discovery and communication platform operated by LITXTECH LTD, a private limited company registered in England and Wales (Company No. 16745093, registered office 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom), available on the web and as native iOS and Android apps in 17 languages. Users create profiles, chat privately, and have one-to-one video and voice calls. Calls are billed by the minute in platform coins: the user pays 20–70 coins per minute depending on the host's rate, and the host earns a 60% share of the call revenue (recorded as call earnings). Users also send virtual gifts to each other in chats and during calls. Coins are purchased by card on the website (currently through a licensed payment institution) and inside the mobile apps. Hosts (creators) withdraw their call earnings after identity verification (KYC): minimum 75 USD, paid by bank transfer in USD or USDC after a 72-hour hold. An agency network helps creators manage their accounts. Unused purchased coins are refundable within 24 hours; spent coins are non-refundable. We are looking for a payment service provider for our website to accept card payments for coin packages and to pay out creator earnings.

### 3.3 Türkçesi (özet)

SigoChat (sigochat.com), İngiltere'de (England and Wales) kurulu LITXTECH LTD (Şirket No. 16745093) tarafından işletilen 18+ sosyal keşif ve iletişim platformudur; web + iOS + Android uygulamaları ve 17 dil vardır. Kullanıcılar profil oluşturur, özel mesajlaşır, birebir görüntülü/sesli görüşme yapar. Görüşme dakika başına coin ile ücretlendirilir: kullanıcı dakikada 20–70 coin öder, karşı taraf (yayıncı) görüşme gelirinin %60'ını kazanç olarak alır. Kullanıcılar sohbette ve görüşme sırasında birbirine sanal hediye gönderir. Coinler web sitesinde kartla (şu an lisanslı ödeme kuruluşu üzerinden) ve mobil uygulamalarda satın alınır. Yayıncılar kimlik doğrulaması sonrası kazançlarını çeker: minimum 75 USD, 72 saat bekletme sonrası banka havalesi veya USDC. Ajans ağı yayıncılara hesap yönetiminde yardım eder. Harcanmamış satın alınmış coinler 24 saat içinde iade edilebilir; harcanmış coinler iade edilmez. Web sitemizde coin paketi satışı için kart tahsilatı ve yayıncı kazanç ödemeleri için ödeme hizmeti sağlayıcısı arıyoruz.

---

## 4) Sağlayıcıya özel mesajlar

### 4.1 Rapyd — satış formu mesajı (İngilizce — **LITXTECH LTD ile GÖNDERİLEN GÜNCEL METİN, 1308 krkt**)

**Form alanları (2. gönderim):** First name: Soner · Last name: Toprak · Company: **LITXTECH LTD** · Email: support@litxtech.com · Country: **United Kingdom** · Annual TPV: "New business, under $1M" · Message: aşağıdaki metin. Onay: **"Thank you, a member of our team will be in touch shortly."**

> Hello Rapyd team,
>
> Please update our earlier enquiry: the applicant merchant is LITXTECH LTD (Company No. 16745093, registered in England and Wales, registered office 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK), the company behind sigochat.com.
>
> SigoChat (sigochat.com) is an 18+ social discovery and one-to-one video/voice-call platform with its own coin wallet (web + iOS/Android apps, 17 languages). Users buy coin packages on sigochat.com with cards and spend them on private chats, per-minute calls (20-70 coins/min; hosts earn 60% of call revenue) and virtual gifts. Hosts withdraw earnings after KYC (min. 75 USD, bank transfer or USDC).
>
> We would like to open a Rapyd merchant account to accept card payments on sigochat.com and to pay out creator earnings. We saw that online dating services, paid video conversations and virtual world credits are on your restricted (not prohibited) list - we are happy to provide any additional documentation your risk team needs.
>
> Could you tell us: 1) can a UK Ltd onboard for card payments and payouts; 2) which documents you need for this business model; 3) pricing, settlement times and integration options (Hosted Checkout / API)?
>
> Contact: Soner Toprak, Director - sonertoprak97@gmail.com / support@litxtech.com / +90 533 048 30 61. Thank you.

**Türkçesi (özet):** Merhaba Rapyd ekibi, önceki başvurumuzu güncelleyin: başvuran işletme, sigochat.com'un arkasındaki şirket olan LITXTECH LTD (Şirket No. 16745093, İngiltere'de tescil, kayıtlı adres 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK). SigoChat (sigochat.com), kendi coin cüzdanı olan 18+ sosyal keşif ve birebir görüntülü/sesli görüşme platformudur (web + iOS/Android, 17 dil). Kullanıcılar sigochat.com'da kartla coin paketi alıp özel sohbet, dakika başına görüşme (20–70 coin/dk; yayıncı gelirin %60'ını alır) ve sanal hediyelerde harcıyor. Yayıncılar KYC sonrası kazanç çekiyor (min. 75 USD, banka veya USDC). sigochat.com'da kart tahsilatı ve yayıncı kazanç ödemeleri için Rapyd tüccar hesabı açmak istiyoruz. Online dating, ücretli görüntülü görüşme ve sanal dünya kredilerinin kısıtlı (yasaklı değil) listede olduğunu gördük; risk ekibinin istediği ek belgeleri memnuniyetle sağlarız. Sorularımız: 1) Bir İngiltere Ltd kart tahsilatı ve payout için hesap açabilir mi; 2) bu iş modeli için hangi belgeler gerekli; 3) fiyatlandırma, mutabakat süresi ve entegrasyon seçenekleri (Hosted Checkout / API)? İletişim: Soner Toprak, Direktör.

**İlk gönderim (Türkiye şirketiyle, 22 Ara 2026, 1352 krkt — artık geçersiz, yukarıdakiyle güncellendi):** "…We are SigoChat (sigochat.com), an 18+ social discovery and one-to-one video/voice-call platform… Our Turkish limited company would like to open a Rapyd merchant account… Turkey is among the countries where Rapyd works with local legal entities… Contact: Soner Toprak, Director." (Company: TOPRAK TRAVEL TURİZM ACENTELİĞİ TİCARET LİMİTED ŞİRKETİ, Country: Turkey). Aynı onay mesajı alınmıştı.

### 4.2 Worldline — satış iletişim formu

**Formda kullanılan GÜNCEL mesaj (İngilizce, 200/300 karakter — Worldline formu mesaj alanı 300 karakterle sınırlı; LITXTECH LTD ile güncellendi):**

> Online card acquiring for sigochat.com (18+ social video-call platform, coins & virtual gifts). Merchant: LITXTECH LTD (England & Wales, company no. 16745093, London). Contact: Soner Toprak, Director.

**Türkçesi:** sigochat.com için online kart tahsilatı (18+ sosyal görüntülü görüşme platformu, coinler ve sanal hediyeler). Ticari işletme: LITXTECH LTD (İngiltere ve Galler, şirket no 16745093, Londra). İletişim: Soner Toprak, Direktör.

**Form alanlarına yazılanlar (güncel):** First name: Soner · Last name: Toprak · Email: support@litxtech.com · Company: **LITXTECH LTD** · Country: **United Kingdom** · Solution: "MS | Online & mobile payments" · In-store payments: No · Sales volume: "100K - 1 million" · Business region: Europe · Phone: +905330483061 · Message: yukarıdaki 200 krkt · Marketing opt-in: işaretlenmedi. CIEtax / Industry alanları bu seçimlerle görünür hale gelmedi (koşullu alanlar). Not: "100K - 1 million" formun **en düşük** hacim kovasıdır; LITXTECH LTD'nin doğrulanmış işlem hacmi bilinmediğinden en muhafazakâr seçenek seçildi — kullanıcı teyit etmeli.

**Önceki (Türkiye şirketiyle doldurulan, gönderilmeyen) mesaj (229 krkt):** "Online card acquiring for sigochat.com (18+ social video-call platform, coins & virtual gifts). Merchant: TOPRAK TRAVEL TURİZM ACENTELİĞİ TİCARET LTD. ŞTİ. (Turkey). Can a Turkish company onboard directly? Soner Toprak, Director."

**Uzun versiyon (e-posta ile ayrıca gönderilecekse — İngilizce):**

> Hello Worldline team,
>
> We are SigoChat (sigochat.com), an 18+ social discovery and one-to-one video/voice-call platform with its own coin wallet, operated by LITXTECH LTD (Company No. 16745093, registered in England and Wales, registered office 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom) and available on the web and as iOS/Android apps in 17 languages. Users purchase coin packages on our website by card and spend them on private chats, per-minute calls and virtual gifts; hosts withdraw earnings after KYC.
>
> We are looking for an online card-acquiring / payment gateway partner. Could you confirm whether LITXTECH LTD can onboard directly with Worldline (Worldline Connect / Global Collect heritage), which entity would serve a UK merchant, and what the application process and wallet/currency options are? If direct onboarding is not possible, we would appreciate any guidance on the correct route.
>
> Contact: Soner Toprak, Director — sonertoprak97@gmail.com / support@litxtech.com / +90 533 048 30 61. Thank you.

**Türkçesi (özet):** SigoChat'iz; 18+ sosyal keşif ve birebir görüntülü/sesli görüşme platformuyuz, kendi coin cüzdanımız var; LITXTECH LTD (Şirket No. 16745093, İngiltere) tarafından işletiliyoruz, web + iOS/Android, 17 dil. Kullanıcılar sitemizde kartla coin paketi alıp özel sohbet, dakikalık görüşme ve sanal hediyede harcıyor; yayıncılar KYC sonrası kazanç çekiyor. Online kart tahsilatı / ödeme geçidi ortağı arıyoruz. LITXTECH LTD Worldline ile doğrudan anlaşabilir mi, İngiltere tüccarına hangi şirket hizmet verir, başvuru süreci ve cüzdan/para birimi seçenekleri nedir? Doğrudan mümkün değilse doğru yol hakkında yönlendirme rica ederiz.

### 4.3 TransferGo — mesaj YOK

POS/kart tahsilatı sunmuyor; başvuru yapılmayacak. (Yalnızca ileride yayıncılara uluslararası payout için ayrıca değerlendirilebilir.)

---

## 5) LITXTECH LTD başvurusu için kalan bilgiler / belgeler (kontrol listesi)

**Elimizde olanlar (Companies House / HMRC kayıtlarından, 2026-12-15):** LITXTECH LTD, Company No. 16745093, England and Wales, kuruluş 26 Eylül 2025, Active, merkez 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK; tek direktör/hisse sahibi/PSC Soner Toprak (1 ordinary share, £1); SIC 58290, 62011, 62012, 62020; HMRC Corporation Tax UTR 70818 04208 (Tax Office 623).

**Hâlâ eksik / teyit bekleyenler (sağlayıcılar onay/KYC aşamasında isteyecek):**
- [ ] **Yetkili/direktör kimlik doğrulaması:** Soner Toprak T.C. kimlik no / pasaport no, doğum tarihi, adres, uyruk (başvuru formlarında henüz sorulmadı)
- [ ] **Şirket belgeleri (tarama):** Certificate of Incorporation, HMRC UTR mektubu, son confirmation statement / hisse kaydı, banka ekstresi/hesap bilgisi (LITXTECH LTD hesabı — para birimi USD/GBP/EUR)
- [ ] **⚠️ Confirmation statement gecikmesi (son tarih 9 Ekim 2026):** sağlayıcı Companies House'ta gecikme görürse sorar — mümkünse başvuru öncesi/sırasında düzeltilmesi önerilir
- [ ] **⚠️ Stripe reddi (15 Aralık 2026, kalıcı):** başka sağlayıcılar da aynı iş modeli için benzer karar verebilir; "daha önce bir PSP başvurunuz reddedildi mi?" sorusuna dürüst cevap hazırlanmalı
- [ ] **sigochat.com'daki "LitxTech LLC" eski metni** varsa LITXTECH LTD ile uyumlu hale getirilmeli (başvuru sahibi ile site işletmecisi aynı görünsün)
- [ ] Ödeme hacmi / işlem adedi / ortalama sepet (Worldline formunda en düşük kova "100K–1 million" seçildi — teyit)
- [ ] Mevcut UTOPAY akışı (sözleşme LITXTECH LTD'de mi, ödemeler hangi hesaba düşüyor) — ikinci kanal olarak yeni sağlayıcı eklenecek
- [ ] Yayıncı ödemeleri (payout) bu sağlayıcıdan mı yapılacak, yoksa yalnızca tahsilat mı? (Rapyd mesajında ikisi de soruldu)
- [ ] Chargeback / itiraz geçmişi (varsa) ve iade süreci (harcanmamış coin 24 saat içinde iade)
- [ ] Hedef pazarlar (hangi ülkeler), 18+ yaş kapısı uygulamanın neresinde
- [ ] Entegrasyon tercihi: Hosted Checkout (hızlı) mı, API (mevcut ödeme sayfasına gömme) mı
- [ ] Türkiye şirketi (bölüm 2b) ileride gerekecekse: VKN teyidi (0854138404?), düzeltilmiş IBAN, KEP, müdür kimlik/pay bilgileri, 2025–26 ciro

Aşağıdaki orijinal Türkiye şirketi listesi (bölüm 2b için referans) geçerliliğini korur:

**Şirket kimliği**
- [ ] Tam ticaret unvanı (örn. "... Limited Şirketi")
- [ ] Vergi dairesi + vergi numarası
- [ ] MERSİS numarası
- [ ] Ticaret sicil numarası, kuruluş tarihi, kayıtlı merkez adresi
- [ ] NACE / faaliyet kodu ve ana faaliyet konusu (tescil edilmiş)
- [ ] Ödenmiş sermaye, ortaklık yapısı ve pay oranları, gerçek fayda sahibi (UBO)
- [ ] KEP adresi, şirket telefonu, kurumsal e-posta (varsa)

**Müdürler / yetkililer** (kuruluş belgelerinde görünen 3 kişi)
- [ ] İlker Toprak — Müdürler Kurulu Başkanı, münferiden temsil: T.C. kimlik no, doğum tarihi, uyruk, adres, pay oranı
- [ ] Soner Toprak — Müdür, münferiden temsil: aynı bilgiler (başvuru muhatabı)
- [ ] Sezer Toprak — Müdür, münferiden temsil: aynı bilgiler

**Belgeler (tarama)**
- [ ] Ticaret sicil gazetesi
- [ ] Vergi levhası
- [ ] Faaliyet belgesi / imza sirküleri
- [ ] Müdürlerin kimlik fotokopileri
- [ ] Banka hesabı / IBAN (tahsilat ve mutabakat için)

**İş modeli / ödeme akışı**
- [ ] Tahsilatı hangi şirket alacak (Türkiye şirketi mi, LITXTECH LTD mi) ve sözleşmeyi kim imzalayacak? Türkiye şirketi ile LITXTECH LTD / sigochat.com arasındaki ilişki (marka lisansı, hizmet, tahsilat vekâleti vb.)
- [ ] Sitede satılan coin paketleri (fiyat/TL veya USD) ve tahmini aylık ciro, işlem adedi, ortalama sepet
- [ ] Mevcut UTOPAY akışı: sözleşme kimde, ödemeler hangi hesaba düşüyor, wiki'deki "iade" politikası (harcanmamış coin 24 saat içinde iade)
- [ ] Chargeback / itiraz geçmişi (varsa) ve iade süreci
- [ ] Hedef pazarlar (Türkiye + hangi ülkeler), 18+ yaş kapısı uygulamanın neresinde
- [ ] Entegrasyon tercihi: Hosted Checkout (hızlı) mı, API (mevcut ödeme sayfasına gömme) mı

---

## 6) Dürüstlük ve risk notları (önemli)

- **Kumar/casino yazılmaması doğru:** henüz üründe yok. Ancak form "sektör/kategori" sorduğunda doğru beyan şart: *social discovery / online dating, paid one-to-one video calling (creator economy), virtual coins/gifts*. Rapyd'de bu kategoriler **Restricted** (yasaklı değil) → ek belge + risk incelemesi istenir; gizlenirse hesap dondurma/rezerv/iptal riski (Stripe'da yaşandı).
- **Casino oyunları ileride canlıya alınınca POS sağlayıcısına önceden yazılı bildirim ve onay gerekir.** Rapyd listesinde "Gambling providers or transactions including games of chance" Restricted; izinsiz eklenirse sözleşme ihlali olur.
- **Rapyd Prohibited listesi:** "Streaming including uploads of content that cannot be monitored or vetted" yasaklı. Sigo kapalı birebir görüşmedir, herkese açık yayın akışı yoktur; başvuruda bunu ve moderasyon/şikâyet mekanizmasını net yazmak gerekir.
- **Lisanssız kumar/şans oyunu vurgusu yapılmamalı**; başvuru metinlerinde hiçbir yerde "gambling/casino/bet/bonus" geçmiyor (kontrol edildi).
- **TransferGo POS değil** — yanlış kanala POS başvurusu yapıp zaman kaybetmeye gerek yok.
- **Rapyd self-service kayıt TR'yi desteklemiyor:** dashboard.rapyd.net/sign-up'ta telefon TR +90 seçilince akış sonunda `MERCHANTS_PORTAL_ERROR_UNSUPPORTED_SIGN_UP_COUNTRY` (HTTP 400) alındı; hesap açılmadı. Rapyd'in TR'de yerel tüzel kişilikle çalışması, TR telefonla self-signup yapılabildiği anlamına gelmiyor → **satış/iletişim formu (gönderildi) üzerinden manuel onboarding** yoluna gidilecek; satış ekibi dönüşünde bu hata kısaca not edilebilir. Desteklenen bir ülke numarası (ör. UK) yoksa self-signup denenmemeli.
- **LITXTECH LTD'ye geçişin artıları/riskleri:** sigochat.com/llms.txt işletmeci olarak LITXTECH LTD'yi gösteriyor → şirket↔site uyumu sağlandı (seyahat acentesi itirazı ortadan kalktı). Ancak (1) LITXTECH LTD 15 Aralık 2026'da Stripe tarafından **kalıcı reddedildi**, (2) ilk confirmation statement 9 Ekim 2026'da **gecikmiş** görünüyor, (3) şirket genç (kuruluş 26 Eylül 2025) ve işlem geçmişi yok. Sağlayıcılar bunları görebilir; gizlemek yerine açıklama + belge hazırlığı yapılmalı.
- UTOPAY canlı akışı etkilenmez; yeni sağlayıcı onaylanınca ikinci kanal olarak eklenir.

---

## 7) Başvuru durumu

| Sağlayıcı | Kanal | Durum |
|---|---|---|
| Rapyd — satış formu | https://www.rapyd.net/contact/ | **GÖNDERİLDİ ✓ (2 kez)** — 1) Türkiye şirketiyle (ilk); 2) **LITXTECH LTD / United Kingdom ile güncelleme mesajı** (1308 krkt) → "Thank you, a member of our team will be in touch shortly." (22 Ara 2026; TPV: New business, under $1M) |
| Rapyd — kayıt (self-service) | https://dashboard.rapyd.net/sign-up (sekme 25) | **ENGELLENDİ ✗** — Turnstile ✓, ad soyad ✓, telefon (TR +90) ✓, SMS kodu ✓, şifre ✓; ancak `finish-registration` → HTTP 400 **`MERCHANTS_PORTAL_ERROR_UNSUPPORTED_SIGN_UP_COUNTRY`**. Rapyd self-signup Türkiye'yi desteklemiyor; hesap oluşmadı. Satış formu üzerinden manuel onboarding bekleniyor |
| Worldline | https://worldline.com/en/home/main-navigation/git/contact (sekme 26) | **GÖNDERİLDİ ✓** — LITXTECH LTD / United Kingdom; onay: "Thank you for your message. It has been successfully sent." (…/contact/thanks) |
| TransferGo | — | Kapsam dışı (POS değil) |

---

## 8) Alternatif sağlayıcı önerileri — LITXTECH LTD (UK Ltd) + direktör Türkiye'de (22 Ara 2026 akşam)

**Soru:** "Direktörü İngiltere'de yaşamayan (Türkiye'de yaşayan) UK Ltd için en uygun, en kolay onay alınabilecek POS şirketleri hangileri?"

**Kısa cevap:** 18+ dating / görüntülü görüşme / coin–hediye modelinde "basit onay" veren sağlayıcı yok; gerçekçi yol **high-risk uzmanı** sağlayıcılar. UK Ltd + direktörün Türkiye'de yaşaması genelde tek başına engel değil (sağlayıcı şirketi onboard eder; direktörden kimlik + adres + gerekirse görüntülü KYC ister; Türkiye yaptırım ülkesi değil). Asıl belirleyici: şirket kaydı temiz mi (confirmation statement!), Stripe reddinin açıkça beyanı, site/yaş kapısı/chargeback politikası.

| Öncelik | Sağlayıcı | Neden uygun | Şartlar / notlar | Başvuru |
|---|---|---|---|---|
| **1** | **eCom Pay** (E Commerce Professionals Ltd, Hitchin UK, Co. 12563051) | UK high-risk uzmanı; "Industries we approve" listesinde **Adult content platforms and dating**, Dating services, Digital entertainment (streaming, in-app purchases, digital downloads) var. Adult sayfası: content/creator platformları, subscription, **live chat & cam platformları**; "registered companies only", individual escort hizmeti yok. Dating sayfası: dating web/app, niche communities, membership. Ön onay formunda "Startup" ve "Limited company" seçenekleri var. | UK ve EU'da kayıtlı şirketler (LITXTECH LTD ✓). Site iddiası: belgeler tamamlanınca **24 saatte onay**, **ertesi iş günü settlement, rolling reserve yok**, "başka yerde reddedildiyse çoğu durumda onaylanır". Direktörün UK'de yaşaması şartı sitede yazmıyor → ön onay formunda/telefonda sorulmalı. Ön onayda sektör: "Adult platform or dating (registered company)" veya "Digital entertainment". | https://ecompay.co.uk/apply/ · 0345 548 0072 (+44 345 548 0072) — önce 60 sn'lik ön onay formu |
| **2** | **Verotel** (Amsterdam IPSP, 1998) | Adult / dating / streaming / subscription uzmanı; kategoriye aşina | Basic: €500/yıl Visa/MC kayıt + **%15,5 satış başına**, %10 rezerv (6 ayda bir dönen); Premium: haftalık ≥€100 işlem yapan işletmelere ücretsiz başvuru. Yüksek maliyet → 2. sıra | https://controlcenter.verotel.com/register-merchant?type=BASIC (Premium: `?type=PREMIUM`) |
| **3** | **ccNetPay** (Leicester, UK) | UK/EU/HK/US şirketlerine high-risk merchant account; adult, gaming, digital wallets | €98/yıl hesap + €20/ay + €24 chargeback + €49/yıl 3DS | https://merchantmachine.co.uk/high-risk/ccnetpay/ |
| **4** | **Ikajo International** / **GSPAY** | Dating/adult odaklı PSP'ler | Ikajo dating/adult %2,5+; GSPAY dating/adult %4+; rezerv/şartlar teklifte netleşir | https://ikajo.com/ · https://merchantmachine.co.uk/high-risk/gspay/ |
| **5** | **Epoch / Instabill / Shift4** | Yedek (ABD/global high-risk) | Şartlar ve UK Ltd kabulü teklif aşamasında | https://merchantmachine.co.uk/high-risk/ |
| — | Önceki notlardan: **PayerMax**, EMS, Realisto | Daha önce "yedek" olarak işaretlenmişti | PayerMax Tigo benzeri cashier + acquiring/payout; UK Ltd kabulü teyit edilmeli | — |
| — | Rapyd (satış formu gönderildi ✓), Worldline (gönderildi ✓) | Yanıt bekleniyor | — | — |

**Önerilmeyenler:** CCBill (kullanıcı talimatı), Stripe/Adyen/PayPal/Checkout.com doğrudan (Stripe LITXTECH LTD'yi kalıcı reddetti), iyzico/PayTR/Shopier (daha önce uygunsuz bulundu).

**Başvurudan önce düzeltilecekler (onay şansını artırır):**
1. **Confirmation statement gecikmesi (9 Eki 2026)** — Companies House'a hemen verilmeli; sağlayıcılar Companies House kaydına bakar.
2. sigochat.com'daki eski "LitxTech LLC" ifadesi **LITXTECH LTD** ile uyumlanmalı.
3. Hazır belgeler: Certificate of Incorporation, direktör kimliği + adres kanıtı (TR), şirket banka bilgileri (GBP/USD), UTR mektubu (70818 04208), 18+ yaş kapısı, KYC, iade/chargeback politikası, fiyat sayfası/coin paketleri, UTOPAY mevcut akışı, Stripe reddinin dürüst açıklaması (kategori risk modeli reddi — sahtekârlık değil), gerçekçi ciro projeksiyonu (uydurma trafik rakamı yok; tek doğrulanmış metrik: 14–21 Ara 2026 ilk hafta web trafiği ~9x).

**Önerilen sıra:** (1) eCom Pay ön onay formu + kısa İngilizce mesaj → (2) Verotel başvurusu → (3) ccNetPay → (4) Ikajo/GSPAY. Rapyd/Worldline yanıtları gelirse onlar öncelikli (Rapyd zaten 2 kez gönderildi).

**Kaynaklar (ek):** https://ecompay.co.uk/high-risk-payment-solutions/industries-we-approve/ · https://ecompay.co.uk/high-risk-payment-solutions/adult-industry-payment-gateway/ · https://ecompay.co.uk/high-risk-payment-solutions/dating-website-payment-gateway/ · https://ecompay.co.uk/apply/ · https://merchantmachine.co.uk/high-risk/ · https://www.forbes.com/advisor/business/best-high-risk-merchant-account-providers/ · https://ems-ltd.global/best-adult-merchant-account-providers/ · https://actionman.capital/tools/provider-matcher

---

## 9) 22 Ara 2026 (gece) — 8. bölümdeki sağlayıcılara yapılan başvurular

| Sağlayıcı | Sonuç | Giden bilgiler |
|---|---|---|
| **eCom Pay** — https://ecompay.co.uk/apply/ | **GÖNDERİLDİ ✓** — sayfa `?sent=1`'e yönlenip "Application received — Thank you. A UK specialist is picking this up and will come back to you, usually the same working day." gösterdi | Business name: **SigoChat (LITXTECH LTD)** · Website: https://sigochat.com · Industry: **Adult platform or dating (registered company)** · Monthly card volume: **Under £5,000** · What you need: **Online payments** · Name: **Soner Toprak** · Email: **support@litxtech.com** · Phone: **+905330483061** · "Where did you hear about us": Google search. Sonraki adım: site **Photo ID + adres kanıtı + 3 aylık şirket banka ekstresi** istiyor (sekme: "Upload your documents now") |
| **Verotel (Premium)** — https://controlcenter.verotel.com/register-merchant?type=PREMIUM | **GÖNDERİLDİ ✓** — "An account registration confirmation email has just been sent to support@litxtech.com." → **mail doğrulaması kullanıcıda** (Hostinger webmail) | Email support@litxtech.com · Tel +90 533 048 30 61 · Given/Last: Soner/Toprak · Company: **LITXTECH LTD** · Trading name: **SigoChat** · Country: **United Kingdom (GB)** · Website: https://sigochat.com · Açıklama: "18+ social discovery and chat platform: private messages, one-to-one video/voice calls and virtual gifts, paid with platform coins. Web, iOS and Android." · `merchant_type=VEROTEL_PREMIUM` |
| **MerchantScout (eski ccNetPay)** — https://www.merchantscout.com/contact | **GÖNDERİLDİ ✓** — "Your message has been sent. Thank you!" | E-posta support@litxtech.com, 1000 karakterlik İngilizce mesaj (aşağıda). Şirket: Teranet d.o.o. (Slovenya) — ofisler Londra + Amsterdam; Ekim 2026 duyurusu: "New acquiring for EU adult merchants". İletişim: support@merchantscout.com · +44 20 3289 2405 (Londra) |
| **GSPAY** — https://www.gspay.com/php/apply.php | **FORM DOLDURULDU, GÖNDERİLMEDİ ⏸** — 2 şifre alanı kullanıcının kendisi tarafından doldurulacak (sekme 28) | Full name Soner Toprak · Email support@litxtech.com · URL https://sigochat.com · Country of incorporation **United Kingdom** · Monthly turnover **5000 USD** (kabul edilebilir tahmin — farklıysa düzeltilecek) · Login **litxtech** · Şartlar kutucuğu işaretli |
| **Ikajo International** — https://ikajo.com/get-started | **FORM DOLDURULDU, GÖNDERİLMEDİ ⏸** — reCAPTCHA "I'm not a robot" kutusu kullanıcı tarafından işaretlenecek (sekme 29) | First/Last: Soner/Toprak · Email support@litxtech.com · Tel 5330483061 (+90) · Company **LITXTECH LTD** · Website https://sigochat.com · Country **United Kingdom** · Role: **Online Business** · Need: **Other** + 700 karakterlik mesaj · Gizlilik onayı işaretli |
| **Instabill** — instabill.com | **YAPILAMADI** — site "Site Offline" | — |
| **Shift4** — shift4.com/get-started | **BAŞVURU YAPILMADI (bilinçli)** — formdaki sektör listesi Restaurants / Hotels & Resorts / Sports & Entertainment / Gaming / Airlines & Travel / Retail / Nonprofit / Transit; dating/adult/dijital içerik kategorisi yok, ayrıca reCAPTCHA istiyor → bizim model için uygun değil | — |

### MerchantScout'a gönderilen mesaj (İngilizce, 1000 krkt)

> Hello MerchantScout team,
>
> We are LITXTECH LTD (Company No. 16745093, registered in England and Wales, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK). We operate sigochat.com - an 18+ social discovery and chat platform (web + iOS/Android, 17 languages) where users buy coins and spend them on private messages, per-minute one-to-one video/voice calls (hosts earn 60% of call revenue) and virtual gifts. There is no gambling or casino product today.
>
> We are looking for card acquiring for coin package sales on our website, plus payouts of creator/host earnings. The company is UK-registered; the sole director lives in Turkey.
>
> Could you tell us: 1) can you onboard a UK Ltd with a non-UK-resident director; 2) which KYC documents you need; 3) MCC, rates, rolling reserve and settlement terms; 4) your policy on live chat / cam style adult-adjacent content; 5) integration options and time to go live?
>
> Contact: Soner Toprak, Director - support@litxtech.com / +90 533 048 30 61. Thank you.

**Türkçesi:** "Merhaba MerchantScout ekibi, İngiltere'de kayıtlı LITXTECH LTD'yiz (şirket no 16745093, Londra). sigochat.com'ı işletiyoruz — 18+ sosyal keşif ve sohbet platformu (web + iOS/Android, 17 dil); kullanıcılar coin satın alır ve özel mesajlar, dakika başına ücretli birebir görüntülü/sesli aramalar (ev sahibi cironun %60'ını alır) ve sanal hediyeler için harcar. Bugün kumar/casino ürünü yok. Web sitemizde coin paketi satışı için kart tahsilatı ve ev sahibi ödemeleri istiyoruz. Şirket İngiltere'de kayıtlı; tek direktör Türkiye'de yaşıyor. Şunları soruyoruz: 1) İngiltere'de oturmayan direktörü olan UK Ltd'yi onboard edebiliyor musunuz, 2) hangi KYC belgeleri gerekiyor, 3) MCC, oranlar, bloke (rolling reserve) ve settlement şartları, 4) canlı sohbet/cam tarzı içeriğe politikınız, 5) entegrasyon seçenekleri ve canlıya geçiş süresi? İletişim: Soner Toprak, Direktör."

### Ikajo'ya yazılan mesaj (İngilizce, 700 krkt — gönderilecek)

> We are LITXTECH LTD (UK, Company No. 16745093, London) and we operate sigochat.com - an 18+ social discovery and chat platform (web + iOS/Android, 17 languages). Users buy coins with cards and spend them on private messages, per-minute one-to-one video/voice calls (hosts earn 60% of call revenue) and virtual gifts. We need card acquiring for coin package sales plus payouts to hosts. The company is UK-registered; the sole director resides in Turkey. No gambling or casino product today. Questions: do you onboard a UK Ltd with a non-UK-resident director, which documents do you require, what are your rates / rolling reserve / settlement terms for this category, and how long does onboarding take?

**Türkçesi:** "LITXTECH LTD'yiz (UK, şirket no 16745093, Londra) ve sigochat.com'ı işletiyoruz — 18+ sosyal keşif/sohbet platformu. Kullanıcılar kartla coin alıp özel mesaj, dakika başına birebir görüntülü/sesli arama (ev sahibi %60) ve sanal hediyeye harcar. Coin satışı için kart tahsilatı + ev sahibi ödemesi lazım. Şirket UK kayıtlı, tek direktör Türkiye'de. Bugün kumar/casino yok. Sorular: İngiltere'de oturmayan direktörlü UK Ltd'yi onboard eder misiniz, hangi belgeler gerekir, bu kategoride oran/bloke/settlement nasıldır, onboarding ne kadar sürer?"

### GSPAY'e yazılan açıklama (İngilizce, 460 krkt — gönderilecek)

> SigoChat (sigochat.com) - 18+ social discovery and chat platform operated by LITXTECH LTD (Company No. 16745093, England and Wales, London). Web + iOS/Android apps, 17 languages. Users buy coin packages by card and spend coins on private messages, per-minute one-to-one video/voice calls (hosts earn 60% of call revenue) and virtual gifts; hosts withdraw earnings after KYC. Applying for card acquiring for coin sales plus creator payouts. No gambling or casino product today.

**Türkçesi:** "SigoChat — LITXTECH LTD tarafından işletilen 18+ sosyal keşif/sohbet platformu. Web + iOS/Android, 17 dil. Kullanıcılar kartla coin paketi alıp özel mesaj, dakika başına birebir arama (ev sahibi %60) ve sanal hediyeye harcar; ev sahipler KYC sonrası kazancını çeker. Coin satışı için kart tahsilatı + ev sahibi ödemesi başvurusu. Bugün kumar/casino ürünü yok."

---

## 10) Stripe hesap denetimi — 22 Aralık 2026 (gece)

Giriş yapan kullanıcı: **SONER TOPRAK — Super administrator**. Erişim: 3 organizasyon + 1 bağımsız hesap = **7 Stripe hesabı**. Durumlar her hesabın kendi `Settings → Account status` sayfasından ve organizasyon hesap listesinden okundu.

| # | Hesap | Organizasyon | Ülke | Hesap ID | Durum (Stripe) | Detay |
|---|---|---|---|---|---|---|
| 1 | **LITXTECH LTD** | LITXTECH LTD (`org_6VwKgY1OSQ4C7p5lemSOU9I`) | United Kingdom | `acct_1SRbY1A8xdy6RRiQ` | **Rejected / Past due** | Görev: "We can no longer support your business." — **23 Kas 2026**'da durduruldu; Payments, Payouts, Amazon Pay, Bancontact, Cartes Bancaires, EPS, Kakao Pay, Link, Naver Pay, PAYCO, Revolut Pay, Samsung Pay **Paused** (Afterpay/Clearpay ve Klarna "Active" görünüyor). İşlem geçmişi boş ($0). Kurulum rehberi hâlâ Connect ürünlerine yönlendiriyor. |
| 2 | **Sigo** | LITXTECH LTD | United States | `acct_1UmAfZPIxiFTrSbp` | **Restricted** | Yalnızca "Activate your products → Continue setup" ekranı açılıyor; onboarding hiç tamamlanmamış. Canlı ayar sayfaları bağlı sandbox'a (`acct_1Um26wPORC1HtWEM`, "New business" [Test]) yönlendiriyor → entegrasyon test modunda kalmış. |
| 3 | **LITXTECH LLC** | Tamuso (`org_6VNWTKYXSQYOYjUUJWEPQam`) | United States | `acct_1SRrGJ27tEJKaeVn` | **Rejected / Past due** | Aynı mesaj: "We can no longer support your business." — **6 Eki 2026**'da Payments + Payouts durduruldu. Bakiye sıfır: Mart 2026'da $1.00 charge, −$0.09 Stripe fee, −$0.81 payout ("STRIPE PAYOUT", 30 Mar 2026) yapılmış; içeride para yok. |
| 4 | **tamuso sesli chat** | Tamuso | United States | `acct_1UE8W0S6z189apJJ` | **Rejected / Past due** | "We can no longer support your business." — **24 Eki 2026**, Payments/Payouts + ACH, BLIK, Pix, SEPA, UK/US Bank Transfer vb. paused; "Verified" yeteneği de past due. |
| 5 | **MYBAVUL - Valoria** | trabzone (`org_6Vg17xNvSQtiY21DYc1zCRk`) | United States | `acct_1SHLNlEJbw9cbGat` | **Rejected / Past due** | "We can no longer support your business." — **6 Eyl 2026** (financial accounts etkilendi); ayrıca **24 Tem 2026**'da WeChat Pay yeteneği kapatılmış. |
| 6 | **vora (trabzone içindeki)** | trabzone | United States | `acct_1Tf0z1PASvd15hvh` | **Rejected / Past due** | Görev: "**Provide additional information**" — **10 Kas 2026**'da paused; Payments, Payouts, ACH, Bacs, SEPA, Financial accounts vb. kapalı. Bu 6 red içinde tek "eksik bilgi" kaynaklı olan. |
| 7 | **vora (bağımsız)** | — (bağımsız standart hesap) | United States | `acct_1UeXARIhYK6xITQE` | **Verified — Payments + Payouts ACTIVE** | Tek çalışan hesap. İşletme tipi **Individual (bireysel)**; site https://vorakaradeniz.com; statement descriptor **VORAKARADENIZ**; iş adresi 15442 Ventura Blvd Ste 201-1834, Sherman Oaks, CA (sanal ofis); destek telefonu +90 533 048 30 61; temsilci "soner toprak", e-posta **x@litxtech.com**. Sadece Cartes Bancaires, Financial accounts, Scalapay paused. "Get Stripe Verified" başlatılmamış. |

**Örgüt performansı (LITXTECH LTD org):** son 4 hafta gross volume **$0.00** (önceki dönem $1.00), net $0.00, dispute 0, high-risk payment 0 → Stripe üzerinden hiç satış yürümamış.

**Dikkat / risk notları:**
- **Hem LitxTech LLC hem LITXTECH LTD kalıcı reddedilmiş** ("We can no longer support your business" = geri dönüşü zor red). Aynı iş modeliyle (18+ sosyal Sohbet/coin) yeni Stripe hesabı açmak **yasağın delinmesi** sayılır → yapılmamalı; tespitte hesap tekrar dondurulur ve bakiye bloke edilebilir.
- Çalışan tek hesap **vora**, ama bireysel tip + "Vorakaradeniz" kimliğiyle açık. SigoChat coin satışlarını bu hesap üzerinden almak sağlayıcıya **yanlış beyan** (isim/MCC/site uyuşmazlığı) → 6 redde yol açan aynı sonuç riski. Ayrıca statement descriptor müşterilerin ekstrelerinde "VORAKARADENIZ" görünür.
- **Beyan tutarsızlıkları:** UK/LLC hesaplarında temsilci doğum tarihi **May 1, 1997**, vora'da **January 5, 1997**. UK hesabın destek telefonu **+1 (307) 271-5151** (ABD numarası), vora'nınki +90; temsilci e-postaları farklı (`sonertoprak97@gmail.com` vs `x@litxtech.com`). İtiraz/başka PSP KYC'sinde bu farklar sorun çıkarır → tekleştirilmeli.
- sigochat.com'daki eski **"LitxTech LLC"** ifadesi, ABD LLC hesabının red yemiş olmasıyla birlikte duruyor → site metni LITXTECH LTD'ye eşitlenmeli.
- Sonuç: **Stripe kanalı kapalı**; POS başvurularında Stripe referansı verme, red geçmişi sorulursa dürüstçe belirt (kullanıcı beyanı: "past due/rejected – We can no longer support your business").

**Bu geceki sekme durumu:** GSPAY (eski tab 28) ve Ikajo (eski tab 29) sekmeleri kapanmıştı → **yeniden açılıp dolduruldu: GSPAY = tab 32, Ikajo = tab 33** (aynı değerler; Ikajo'da descrhelp 700 krkt, rol Online Business=878004, how_help Other=11079, onay kutusu işaretli; GSPAY'de açıklama 476 krkt, ülke "United Kingdom", turnover 5000, login litxtech, onay işaretli, şifre alanları boş). **İkisi de hâlâ GÖNDERİLMEDİ** — GSPAY için kullanıcının şifre yazması, Ikajo için reCAPTCHA işaretlemesi gerekiyor.

---

## Kaynaklar (doğrulama)

- Rapyd ağ/ülke sayfası: https://www.rapyd.net/network/ (Turkey: legal entity ✓; payments Cards + Stablecoins; payouts Bank + Cards + Stablecoins; 183 ülke)
- Rapyd Yasaklı ve Kısıtlı İşletmeler (yürürlük 10 Haziran 2026): https://www.rapyd.net/security-compliance/restricted-businesses/
- Rapyd iletişim: https://www.rapyd.net/contact/ · Kayıt: https://dashboard.rapyd.net/sign-up
- Rapyd sektörler: https://www.rapyd.net/solutions/industries/gaming/ · https://www.rapyd.net/solutions/industries/creator-economy/
- Rapyd ürünler: https://www.rapyd.net/products/payments/ · https://docs.rapyd.net/en/rapyd-collect.html
- Worldline iletişim: https://worldline.com/en/home/main-navigation/git/contact
- TransferGo Business (TR): https://www.transfergo.com/tr/isletme/uluslararasi-is-odemeleri
- Sigo ürün gerçekleri: https://sigochat.com/llms.txt
