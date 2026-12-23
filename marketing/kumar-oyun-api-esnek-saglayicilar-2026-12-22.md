# HZURA Gibi Esnek Casino Oyun API Servisleri — Google Araştırması (22 Aralık 2026)

sigochat.com (LITXTECH LTD) için coin tabanlı oyun API'si başvurusu yapılacak sağlayıcıların "HZURA gibi esnek" olanlarının taraması. Tüm bilgiler 22 Aralık 2026'da herkese açık kaynaklardan (karşılaştırma yazıları + sağlayıcıların kendi siteleri) derlendi. Rakamların ve şartların çoğu **sağlayıcının kendi beyanı**; bağlayıcı olan teklif/onboarding şartı değildir — e-posta ile teyit gerekir.

## Kısa cevap

Google'da 2026 karşılaştırma yazılarında adı geçen **~30 casino game aggregator / API servisi** var. "HZURA gibi" tanımı = *operatörün kendi kumar lisansı olmadan başlayabilmesi + kendi (seamless) cüzdanının kullanılması + GGR payı + kurulum/aylık ücret olmaması + sandbox*. Bu tanıma sitede açıkça uyan:

- **Birebir uyan (lisans gerekmez diyen): 2** → **HZURA** (başvuruldu: HZ-20261221-5273) ve **B2BSlots / gameaggregator.id** (kendi iddiası; footer'da çelişki var, aşağıda).
- **Farklı model ama "lisans gerekmez" diyen: 1** → **MetaBlock iGaming** (sadece ABD sweepstakes / Sweeps Coins modeli; klasik global casino lisansı değil).
- **Kısmen esnek (lisans ister ama mali şartlar hafif / sandbox lisanssız / lisans sürecine yardım / white-label ile lisanssız başlangıç): ~10** → SoftAPI Solutions, SoftAggregator, Alea, EveryMatrix, Hub88, SoftGamings, Slotegrator, NuxGame, Vyking, QTech Games (+ başvurduğumuz GammaPlus/GammaStack ve Games Valley).
- **Standart (operatörün kendi B2C lisansı şart, genelde Curacao/Anjouan kabul): kalan ~15-18** → SOFTSWISS, BetConstruct, Digitain, St8, GR8 Tech, Pariplay Fusion, Bragg Hub, Relax Gaming, IGP, Groove, SolveByte, Infingame, NoviSoft (doğrulanamadı), OMG API, AG Game API vb.

**Cüzdan gerçeği:** Seamless / single wallet (bakiye operatörde kalır, her bahis/kazanç operatör cüzdan API'sine yazılır) modern agregatörlerin neredeyse tamamında standart (HZURA, SoftAPI, SoftAggregator, Hub88, QTech, Alea, NuxGame, GR8 Tech, EveryMatrix, SoftGamings, St8, Slotegrator, SOFTSWISS, Vyking). Transfer (custodial) cüzdan eski model. Yani "cüzdanı siz mi veriyorsunuz, şartı var mı" sorusu çoğunda "hayır, bizim cüzdanımız var" diye cevaplanır; bizim açımızdan sorun yok.

---

## Tier A — HZURA seviyesi esnek (lisans gerekmez diyen)

| Servis | Katalog | Cüzdan | Ticari |
|---|---|---|---|
| **HZURA** (başvuruldu ✓) | 15.000+ oyun / 170+ stüdyo | Seamless **veya** transfer | GGR %8–15 (~%8 çoğu slot), kurulum yok, aylık minimum yok, ücretsiz sandbox, ~7 gün entegrasyon. "HZURA does not require a gaming license. Licensing guidance is available." |
| **B2BSlots** — gameaggregator.id (Jakarta, 2017; info@gameaggregator.id) | 10.000+ oyun / 200+ sağlayıcı (başka sayfada 15.000+/50+ yazıyor) | Operatör cüzdanı (API) + kripto/fiat 100+ ödeme yöntemi iddiası | **$500 bağlantı ücreti + %5–6 oyun komisyonu, aylık minimum yok.** FAQ: "No. B2BSlots operates under its own licensing framework, so operators can launch without obtaining a separate gambling licence." "All GEOs", tam RTP kontrolü iddiası, API-only 3–5 iş günü / turnkey ~2 hafta. **UYARI:** Site alt bilgisi: "The responsibility for licensing and compliance with legislation lies entirely with the client." → pazarlama ile çelişiyor; teyit şart. |
| **MetaBlock iGaming** — metablockigaming.com (info@ / sales@metablockigaming.com; WhatsApp +91 92515 54155) | 15.000+ sertifikalı oyun, API agregatör + platform | İkili para birimi (Gold Coins / Sweeps Coins) | **ABD sweepstakes modeli:** "No Gambling License Required", 44+ eyalet (WA, ID, NV, MT, MI, CT kısıtlı), 30 gün kurulum iddiası; ayrıca normal lisans danışmanlığı (Curacao, Anjouan, MGA, UKGC, vb.) ve white-label/turnkey platform veriyor. **Bizim coin modeliyle birebir aynı değil**; "ABD'ye lisanssız girebiliriz" argümanı için ilginç. |

## Tier B — Lisans ister ama mali/teknik şartlar esnek

| Servis | Neden esnek |
|---|---|
| **SoftAPI Solutions** — softapisolutions.com (business@softapisolutions.com; Telegram @Garry_software) | 150+ stüdyo / 18.000+ oyun. **Sıfır kurulum, sıfır platform, sıfır oyun-başı ücret.** 3 fiyat modeli: revenue share / sabit aylık / hibrit (hepsi ön ödemeli bakiyeden). **Sandbox 100 USDT ön ödemeyle açılır (bakiyeye eklenir, lisans gerekmez; "credentials in under 24 hours")**; "live in 24 hours". Seamless wallet. **Sınırsız kademeli agent-under-agent (ajans ağı) sistemi** — sigochat'ın ajans modeline en yakın sağlayıcı. 20+ pazarda otomatik kısıt. **Ama footer: "B2B casino games aggregation technology to licensed operators only"** → canlı için lisans gerekiyor (hangi lisans, sorulmalı). |
| **SoftAggregator** — softaggregator.com (kendi sitesi, reklam içerikli) | 55.000+ oyun / 200+ sağlayıcı iddiası. **"$0 entry fee — no setup fee, no integration fee, no monthly minimum"**; self-service kayıt, aynı gün API kimlik bilgileri, public API dokümantasyonu, günler içinde canlı; seamless wallet; 38 oyuncu para birimi (TRY dahil: BDT, INR, PKR, TRY, ETB, TND, BRL, IDR, THB, VND...). **Lisans şartı sayfada açık değil → e-postada sorulmalı.** |
| **Alea** — alea.com | 25.000–26.000 oyun / ~171–250 sağlayıcı; **"no minimum fees"** (kendi beyanı); MGA + Curaçao lisansı; AWS %99,95 uptime. Lisans şartı standart (operatör lisansı istenir). |
| **EveryMatrix (SlotMatrix)** | 45.000+ oyun / 355+ stüdyo; üçüncü taraf listelerinde **"zero platform fees"**; 380+ jackpot; UKGC + MGA. Kurumsal onboarding, lisans şart. |
| **Hub88** — hub88.io | 26.000+ oyun / 200+ sağlayıcı; **3 günden hızlı go-live** iddiası; self-serve; kripto dostu; back-office (fraud uyarıları, segmentasyon). MGA B2B + UAE GCGRA vendor onayı (Eki 2025); Yolo Group/Coingaming kökenli. Operatör lisansı istenir. |

## Tier C — White-label / lisans danışmanlığı (kendi lisansın olmadan yayına başlama yolu)

| Servis | Not |
|---|---|
| **SoftGamings** — softgamings.com | 300+ sağlayıcı / 40.000+ oyun; white-label sayfası: **"No need for your own gambling license"** (sağlayıcının lisansı altında ~6 hafta iddiası); lisans danışmanlığı (MGA, Curaçao vb.); Malta, Isle of Man, Curaçao, Anjouan, Belçika, İtalya, Letonya lisansları; ISO 27001. Saf API (APIgrator içeriği) için lisans şartı ayrıca sorulmalı. |
| **Slotegrator (APIgrator)** — slotegrator.pro | 20.000–40.000 oyun / 150–180+ sağlayıcı; turnkey + white-label + ödeme (Moneygrator) + **lisans danışmanlığı** (Curaçao, Anjouan, vb.); Litvanya, Gürcistan, Isle of Man sertifikaları. Yeni başlayanlar için tek çatı altında çözüm. |
| **NuxGame** — nuxgame.com | 18.500 oyun / 140+ sağlayıcı; **turnkey, white-label veya API-only**; Anjouan lisansı; 180+ para birimi, 30+ kripto; gelişen pazarlar ve kripto operatörleri odaklı. |
| **Vyking** — vyking.com | 25.000+ oyun / 250+ stüdyo (2018); **white-label "Launch under our licence"** + kendi agregasyonu + turnkey/self-service platform; kripto dostu; Avrupa/Asya/Afrika. |
| **QTech Games** — qtechgames.com | 14.000+ oyun / 150 stüdyo, 1.400+ marka; Curaçao B2B lisansı; **"all-inclusive licence fee"** (tek lisans bedeli); **operatörün mevcut cüzdanına karşı tek API, fiat veya kripto; günler içinde entegrasyon.** **UK, ABD, Fransa, İspanya, Hollanda, Avustralya'daki yapılara hizmet vermiyor.** Lisans şartı: "licensed operators only" → QTech'in kendi lisansı altında mı, operatör lisansıyla mı → sorulmalı. |
| **GammaPlus / GammaStack** (başvuruldu ✓) | 10.000+ RNG sertifikalı oyun / 50+ sağlayıcı; site "licensed B2B operators only" diyor; **lisans danışmanlığı hizmeti var** (Curaçao, Anjouan, Malta, Kahnawake, UKGC, Gibraltar, Isle of Man). E-postada "lisans başvurusu sürerken onboarding başlayabilir mi" soruldu. |
| **Games Valley** (başvuruldu ✓) | 200+ stüdyo; lisans şartı ve cüzdan modeli sitede yazmıyor → e-postada soruldu. Malta şirketi (C 117107); ONJN, Anjouan, SPA (Brezilya), MINCETUR (Peru) bağlantıları. |

## Tier D — Standart: operatörün kendi B2C lisansı şart (çoğunluk)

Kaynakların ortak tespiti: "Operator license required; the aggregator checks it once." Kabul edilen lisanslar tipik olarak Anjouan, Curaçao, Kahnawake, MGA. solvebyte SSS: "Evet, agregatör kullansanız bile operatör her pazarda B2C lisansına ihtiyaç duyar."

Adı geçenler: **SOFTSWISS** (40–50k oyun / 300+ sağlayıcı; MGA B2B; 25+ düzenlenmiş pazar; sözleşmeden ~3 hafta), **BetConstruct** (58.000+), **Digitain** (55.000+), **EveryMatrix** (45k+/355+), **SoftGamings** (40k+/300+), **Hub88** (26k+/200+), **St8** (19–21k / 200+; UKGC B2B, Romanya, Malta, IoM), **GR8 Tech** (20k+/250+; 160+ para birimi), **Slotegrator** (20k+/150+), **NuxGame** (18,5k/140+), **Alea** (25–27k/171–250), **Pariplay Fusion / Aristocrat** (14–15k/100–150), **Bragg Hub** (15k+/120+), **Relax Gaming** (4k+/70), **IGP** (18k+/150+), **Groove** (15k+/200+), **SolveByte** (20k+/70+), **Infingame**, **Vyking**, **QTech Games**, **NoviSoft**, ayrıca GitHub'da API dokümanı olan **OMG API** (omgapi/omg-api-integration), **AG Game API** (aggameapi/ag-game-api-docs: "1.200+ oyun, ayarlanabilir RTP, 35 ülke"), **fiverscan** (açık kaynaklı agent paneli).

---

## Dikkat / doğrulanamayanlar

- **B2BSlots çelişkisi:** Pazarlamada "lisans gerekmez" ↔ footer "lisans ve uyum sorumluluğu tamamen müşteride". Ayrıca "full RTP control" iddiası: köklü stüdyoların (Pragmatic, Evolution, NetEnt vb.) oyunlarının RTP'si değiştirilemez; bu iddia ancak kendi/gri sağlayıcılar için anlamlıdır → ihtiyatlı yaklaş.
- **SoftAPI çelişkisi:** Sandbox için "no license required" ↔ footer "licensed operators only" (canlı yayın için lisans isteniyor).
- **MetaBlock:** "No License Required" yalnızca ABD sweepstakes modeli için geçerli; global kumar lisansı muafiyeti değil.
- **Fiyat iddiaları:** Örn. B2BSlots'un "SoftSwiss $5.000 peşin + aylık $2.500 min + %10–15" ve "Slotegrator $6.000 + aylık $3.000 min" iddiaları rakip pazarlamasıdır, bağımsız doğrulanmadı. mygaminglicense ~€5.000/ay minimum ücretlerin tipik olduğunu yazıyor.
- **Açılamayan siteler:** sologe.net (NoviSoft) 403; www.gammastack.com bağlantı hatası (ERR_CONNECTION_RESET); gr8.tech fetch edilemedi → bu üçünden yalnızca üçüncü taraf yazılarından bilgi var.
- **Doğrulanamayan isim:** "1Stake" iddiası teyit edilemedi → sayılmadı.
- **OMG API / AG Game API** gibi GitHub'daki servisler "ayarlanabilir RTP" ile pazarlanıyor → dürüst oyun, ödeme sağlayıcıları ve mağaza politikaları açısından riskli.
- Genel: Hiçbir kaynak "LITXTECH LTD lisanssız haliyle sizinle kesin çalışırız" garantisi vermiyor; en net ifade HZURA'da ("does not require a gaming license") ve o da e-posta cevabıyla teyit edilmeli (başvuru gönderildi).

## Başvurular — durum (22 Aralık 2026)

Kullanıcı talimatı: "para ödemeden lisans istemeyen hepsine sırayla başvur". Sıra: B2BSlots → MetaBlock → SoftAPI Solutions. Ardından kullanıcının "başka nereler var bize uygun" sorusu üzerine 5 sağlayıcı daha önerildi ve "YAP" talimatıyla başvuruldu: SoftAggregator → SoftGamings → NuxGame → Vyking → Slotegrator. Her sağlayıcının kendi web formu kullanıldı (e-posta hesabı erişilebilir değil).

| # | Sağlayıcı | Kanal | Durum | Onay / kayıt |
|---|---|---|---|---|
| 1 | **B2BSlots** (gameaggregator.id) | https://gameaggregator.id/contacts/ formu → POST https://betinhell.games/api/form.php | **GÖNDERİLDİ ✓** — HTTP 200 `{"ok":true,"message":"Application sent successfully"}` (22:28:20 UTC, 452 krkt kısa mesaj, hız sınırı penceresi dolunca) | Ekranda "Application successfully submitted." (`form-status is-success`) |
| 2 | **MetaBlock iGaming** | https://metablockigaming.com/contact 2 adımlı form → POST https://apigaming.metablockigaming.com/api/contact | **GÖNDERİLDİ ✓** — HTTP 201 "Inquiry submitted successfully!" | Kayıt `_id: 6b29a424eb1c9c7ad53531ab`, subject "Global Lead Generation Form"; /thank-you sayfasına yönlendirdi |
| 3 | **SoftAPI Solutions** | https://softapisolutions.com/contact formu (Web3Forms, inquiry_type=demo) | **GÖNDERİLDİ ✓** — HTTP 200 `{"success":true}` | Ekranda "✓ Message sent — we'll be in touch within the same business day." |

Notlar:
- **B2BSlots formu:** gizli honeypot alanı `company` doldurulursa sahte "Request sent successfully" gösteriyor; alan boş bırakıldı. Alanlar: `contact` (e-posta/Telegram), `request_msg` (script max 2000 diyor ama sunucu 1990/1195/948/592 karakterde "Request is too long" verdi). İlk denemelerden sonra IP hız sınırı (429) devreye girdi; ~14 dk beklendikten sonra 452 karakterlik kısa mesajla `form.requestSubmit()` üzerinden gönderildi → **başarılı**. Alternatif kanallar (gerekirse): canlı sohbet (https://b2bslotsdata.com API — bu ortamdan "Failed to fetch") ve info@gameaggregator.id.
- **MetaBlock formu:** 1. adım ad/e-posta/WhatsApp (+90 seçili) → Continue; 2. adım: Company LITXTECH LTD, Country United Kingdom, Role Casino Operator, Preferred Contact Email, Interested In "Game API Integration", Project Stage "Planning to Launch", Timeline "Within 30 Days", Budget "Under $10,000", Source "Google Search", Telegram boş, "Select Products" seçilmedi, Project Brief = aşağıdaki mesaj. İlk adım sonrası sayfa "Thanks, Soner! Your basic details have been received. Form 50% complete." gösterdi; gönderim 201 ile onaylandı.
- **SoftAPI formu:** Ad Soner Toprak, e-posta support@litxtech.com, şirket LITXTECH LTD, Inquiry type "Demo / sandbox request", Markets "Global (17 languages); web-only launch; prohibited countries geo-blocked", Message = aşağıdaki mesaj.

### Gönderilen mesajlar (birebir)

**MetaBlock iGaming — Project Brief (1662 krkt):**

```
MetaBlock — Casino Game Aggregator API application from LITXTECH LTD (UK, Co. 16745093)

I am Soner Toprak from LITXTECH LTD (71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK). We want to integrate your game aggregation API (15,000+ certified games) into sigochat.com — a social video-chat and messaging platform (17 languages, iOS/Android apps) with our own internal coin wallet and an agency network. Our web traffic grew roughly ninefold in the first week of our December 2026 acquisition campaign.

Plan: slots, crash, table/card and live games paid with our coins, on the sigochat.com website only at first (not in our mobile apps), 18+, prohibited countries geo-blocked. Winnings can be gifted to other users or converted via our agency network.

Questions:
1) Do you offer aggregation API only (we keep our own platform and wallet), or is the full platform mandatory?
2) Licensing: LITXTECH LTD holds no gambling licence. Your No Licence Required model appears to be the US sweepstakes (Gold/Sweeps Coins) model. For global non-US markets, which operator licence do you require, or can we launch coin-based, web-only under your own licence?
3) Wallet: we prefer a seamless wallet (balance stays in our wallet; your API calls our debit/credit/rollback endpoints).
4) Commercial terms: setup fee, revenue share, monthly minimums, contract term; is the 30-day setup standard and is a sandbox/demo available?
5) Geo-blocking per country, game, studio or category?
6) KYC documents, sandbox access and realistic timeline.
7) Is coin-based settlement acceptable?

sonertoprak97@gmail.com | support@litxtech.com | +90 533 048 30 61 | https://sigochat.com
```

**SoftAPI Solutions — Message (1918 krkt):**

```
SoftAPI — game aggregation API / sandbox request from LITXTECH LTD (UK, Co. 16745093)

I am Soner Toprak from LITXTECH LTD (71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK). We want to apply for your casino game aggregation API for sigochat.com — a social video-chat and messaging platform (17 languages, iOS/Android apps) with our own internal coin wallet and an agency network. Our web traffic grew roughly ninefold in the first week of our December 2026 acquisition campaign.

Plan: slots, crash, table/card and live games paid with our coins, on the sigochat.com website only at first (not in our mobile apps), 18+, prohibited countries geo-blocked. Winnings can be gifted to other users or converted via our agency network. We would like to start with the 100 USDT sandbox.

Questions:
1) Sandbox: please confirm the 100 USDT prepayment is credited to our balance, no licence is needed for sandbox, and credentials come within 24 hours.
2) Production licence: your footer says B2B aggregation technology is provided to licensed operators only. LITXTECH LTD holds no gambling licence — which licence do you require for live (Curacao/Anjouan or similar), do you assist with licensing, and can onboarding start while it is pending?
3) Commercial terms: confirm zero setup/platform/per-game fees; please share revenue-share ranges and the fixed monthly / hybrid options and their minimums.
4) Wallet: we prefer seamless wallet (balance stays in our coin wallet; your API calls our debit/credit/rollback endpoints). Supported? Or do you provide a wallet, on what terms?
5) Agent system: we run an agency network for coin transactions — can it map to your unlimited agent-under-agent tiers?
6) Catalogue, demo play, geo-blocking per market/game/studio, KYC documents, and web-only launch (no in-app games) — acceptable?

sonertoprak97@gmail.com | support@litxtech.com | +90 533 048 30 61 | https://sigochat.com
```

**B2BSlots — Contacts formu (452 krkt, GÖNDERİLDİ ✓):**

```
Hello B2BSlots, Soner Toprak, LITXTECH LTD (UK, Co. 16745093). We want your casino games API for sigochat.com (social video-chat, coin wallet, agency network; traffic up ~9x in Dec 2026): coin games on our website only, not apps; 18+, banned countries blocked. Which licence do we need (FAQ says none, footer says client responsibility)? Seamless wallet OK? Confirm $500 fee, 5-6%. KYC, sandbox, timeline? sonertoprak97@gmail.com | support@litxtech.com
```

### Ek 5 sağlayıcı — başvuru denemesi (22 Aralık 2026, "YAP" talimatı)

| # | Sağlayıcı | Kanal | Sonuç | Neden / Not |
|---|---|---|---|---|
| 4 | **SoftAggregator** | https://softaggregator.com kayıt formu → POST https://api.softaggregator.com/api/public/register (JSON) | **ENGELLİ — Telegram @handle gerekli** | Form doğrulaması 400: "Please enter a valid Telegram handle (e.g. @yourname)". Şirket, ad, e-posta (`support@litxtech.com`), telefon, web sitesi, oyun para birimleri (USD + TRY), rastgele güçlü şifre ve Cloudflare Turnstile token'ı sorunsuz doldu; kullanıcının Telegram kullanıcı adı olmadığı için sahte yazılmadı. Kullanıcı `@handle` verirse kayıt hemen tamamlanabilir (başarıda portal token'ı döner: `portal_url + '#token='`). Formda serbest mesaj alanı yok. |
| 5 | **SoftGamings** | https://www.softgamings.com/contact/ , /contact-us/ | **ULAŞILAMADI** | In-app tarayıcı: ERR_CONNECTION_RESET; Node fetch: ETIMEDOUT/ECONNRESET; curl: TLS "Connection was reset"/zaman aşımı. Bu ağdan site açılmıyor (muhtemelen bölgesel/ISP engeli). İletişim: sales@softgamings.com (başka ağdan e-posta). |
| 6 | **NuxGame** | https://www.nuxgame.com/contact | **ULAŞILAMADI** | ECONNRESET (tarayıcı + Node fetch + curl; http/https/www hepsi). İletişim: sales@nuxgame.com (başka ağdan e-posta). |
| 7 | **Vyking** | https://www.vyking.com/contact formu (POST, JSON yanıt) | **ENGELLİ — reCAPTCHA robot kontrolü** | Form eksiksiz dolduruldu (ad: Soner Toprak, şirket LITXTECH LTD, ülke United Kingdom, e-posta `support@litxtech.com`, telefon +90 533 048 30 61, tercih edilen iletişim: email, "i_am": solution, demo: No, kaynak: Online Search Engine, çözüm: Game_Aggregation, gizlilik onayı işaretli, mesaj = aşağıdaki vyMsg) → sunucu HTTP 400 `{"errors":["Sorry, but you look like a robot."]}`. Sayfadaki görünür reCAPTCHA v2 (g-recaptcha-response boş) nedeniyle gizli tarayıcıdan geçilemiyor; sayfada mailto/tel/WhatsApp/Telegram linki yok (sadece LinkedIn). Kullanıcı formu kendi görünür tarayıcısında açıp reCAPTCHA'yı işaretlerse — veya LinkedIn'den yazılırsa — gönderilebilir. |
| 8 | **Slotegrator** | https://slotegrator.com/contact/ | **ULAŞILAMADI** | In-app tarayıcı: ERR_CONNECTION_RESET; Node fetch: https → ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE, http → HTTP 409; curl: TLS reset. İletişim: sales@slotegrator.com (başka ağdan e-posta). |

Not: SoftGamings / NuxGame / Slotegrator için engel başvuru değil, ağ erişimi — bu üçü başka bir internet bağlantısından (mobil veri vb.) veya e-posta ile denenebilir. Vyking formu kullanıcının görünür tarayıcısında reCAPTCHA ile gönderilebilir; mesaj metni hazır (aşağıda).

**Vyking — Message alanına yazılan mesaj (1716 krkt, gönderim denemesi robot kontrolüne takıldı):**

```
Game aggregation / white-label enquiry from LITXTECH LTD (UK, Co. 16745093)

I am Soner Toprak from LITXTECH LTD (71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK). We want to launch casino-style games — slots, crash, table/card and live casino — paid with our platform coins on sigochat.com, a social video-chat and messaging platform launched in 2026 (17 languages, iOS/Android apps) with its own internal coin wallet and an agency network. Our web traffic grew roughly ninefold in the first week of our December 2026 acquisition campaign.

Plan: games initially on the sigochat.com website only, not inside our mobile apps; 18+ only; prohibited countries geo-blocked. Coins won can be gifted to other users or converted to money through our agency network.

Questions:
1) Licence: LITXTECH LTD holds no gambling licence. Your white-label option says Launch under our licence — which licence(s) is that (Curacao/Anjouan/MGA/other), what does it cover for a coin-based, web-only launch, and what are the fees and timeline (~how many weeks)?
2) API-only with our own platform/wallet: is that possible without our own licence, or is an operator licence required?
3) Wallet: we prefer a seamless wallet (balance stays in our coin wallet; your API calls our debit/credit/rollback endpoints). Supported?
4) Commercial terms: setup fee, revenue share, monthly minimums, contract term.
5) Geo-blocking per country/game/studio; catalogue size (25,000+ games / 250+ studios?) and demo/sandbox access.
6) KYC documents, sandbox and realistic go-live timeline.
7) Is an internal-coin settlement / coin-based product acceptable?

support@litxtech.com | sonertoprak97@gmail.com | +90 533 048 30 61 | https://sigochat.com
```

## Sonraki adım önerisi (22 Aralık 2026 itibarıyla 1–3 gönderildi ✓, 4–5 duruyor)

Aynı e-posta şablonuyla başvurulacak en güçlü adaylar (ilk 3'ü artık gönderildi — bkz. yukarıdaki durum tabloları):

1. ~~**B2BSlots**~~ — **GÖNDERİLDİ ✓** (gameaggregator.id formu, 22:28 UTC).
2. ~~**SoftAPI Solutions**~~ — **GÖNDERİLDİ ✓** (softapisolutions.com formu). Alternatifler (gerekirse): business@softapisolutions.com / Telegram @Garry_software.
3. ~~**MetaBlock iGaming**~~ — **GÖNDERİLDİ ✓** (metablockigaming.com formu, `_id: 6b29a424eb1c9c7ad53531ab`). Not: "No License Required" sadece ABD sweepstakes modeli; global değil.
4. **SoftAggregator** — kayıt formu dolduruldu, yalnızca geçerli Telegram @handle bekliyor (kullanıcıdan alınınca tamamlanacak).
5. **Alea / QTech Games** — henüz başvurulmadı (QTech "all-inclusive licence fee" + operatör cüzdanına tek API; UK/ABD hariç).

## Kaynaklar

- https://www.hzura.com/
- https://gameaggregator.id/b2b-casino-platform-for-operators/
- https://metablockigaming.com/sweepstakes-license
- https://softapisolutions.com/
- https://softapisolutions.com/providers/pragmatic-play/
- https://softaggregator.com/best-casino-game-aggregators/
- https://onlyigaming.com/news/top-10-casino-game-aggregators-2026
- https://www.vyking.com/news/10-casino-aggregators-to-evaluate-in-2026
- https://gambling-soft.com/blog-en/casino-game-aggregator-cost/
- https://solvebyte.com/blogs/best-casino-game-aggregators-features-costs-and-operator-comparison
- https://www.mygaminglicense.com/blog/the-best-igaming-aggregators
- https://www.softgamings.com/blog/white-label-casino-pros-cons/
- https://www.softgamings.com/products/licensing/
- https://github.com/topics/game-aggregation
