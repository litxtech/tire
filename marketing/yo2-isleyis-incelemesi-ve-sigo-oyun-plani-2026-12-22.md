# Yo2 işleyiş incelemesi ve Sigo oyun/coin sistemi planı — 2026-12-22

Kaynak: kullanıcı isteği ("Yo2 coin aldırıyor oynatıyor, ajans üzerinden satıyor… araştır, bende bilgi vereceğim, toplayıp analiz yapıp kuracağız").
Bu dosya bir araştırma/analiz notudur; hiçbir şey uygulanmadı/dağıtılmadı.

---

## 1. Yo2 nedir (doğrulanan kimlik bilgileri)

| Alan | Değer | Kaynak |
|---|---|---|
| Android uygulaması | "Yo2 - Voice Chat Room & Game", paket `com.yotwo.sealion` | Play sayfası |
| Play geliştirici | G-WINZ CLEANING SERVICES (Lafia, Nasarawa, Nijerya adresi; e-posta carlosfx.com@gmail.com; +852 telefon) | Play sayfası |
| Play ölçek | 100K+ indirme, 4.5★, 1.84K yorum, PG (Parental Guidance), IAP var, kategori Entertainment, güncelleme 18 Ara 2026 | Play sayfası |
| iOS uygulaması | "Yo2", id 6758004847, bundle `mokui.com.yoTwoProject`, satıcı **Hong Kong Wurui Technology Co., Limited**, 16+, kategori Social Networking, 5 puanlama | App Store |
| Web sitesi | yo2chat.com (Vue şablon; `_app_name`, `_company_name` placeholder'ları); telif "Hong Kong Love Code Technology Co., Limited" | site kaynağı |
| Gizlilik politikası | https://front.yo2chat.com/agreement/protocol_1/privacy_policy.html | Play sayfası |
| Recharge sayfası | https://yo2chat.com/web_official/index.html | site kaynağı |

Not: Play geliştiricisi (Nijerya), iOS satıcısı (HK Wurui), site telifi (HK Love Code) **üç farklı tüzel kişi**. Recharge sayfası kodunda `chan=1 → front.yogochat.com`, `chan=2 → view.voca7.com` yönlendirmeleri ve placeholder metinler var. Bu, Yo2'nun beyaz etiket (white-label) bir sesli sohbet uygulama şablonunun kurulumu olduğuna işaret ediyor (muhtemelen Çin menşeli "yogo/voca/mokui" tarzı script). Bu tür script'lerde sohbet odası + hediye + coin + "games" + "agent/agency" modülleri birlikte gelir.

Yo2'nun **kumar lisansı olduğuna dair hiçbir iz yok** (lisans, RNG sertifikası, denetim raporu yok; Play'de "Gambling" değil Entertainment/PG, App Store'da 16+ Social Networking).

## 2. Coin fiyatı ve para birimi

iOS IAP fiyat listesi (App Store sayfası, 2026-12-22):

| Paket | Fiyat | Yaklaşık birim |
|---|---|---|
| 50.000 coin | $0,99 | 50.000 coin ≈ $1 |
| 250.000 coin | $4,99 | |
| 500.000 coin | $9,99 | |
| 2.500.000 coin | $49,99 | |
| 5.000.000 coin | $99,99 | |

Yani resmî IAP kuru: **1 $ ≈ 50.000 coin** (1 coin ≈ $0,00002). Play tarafında da IAP var (mağaza "In-app purchases").

Sürüm geçmişi (iOS):
- 1.1.0 (28 Nisan): "Users can purchase virtual currency via Apple In-App Purchase. The virtual currency can be used to send gifts in voice chat rooms… All payments are processed through Apple's In-App Purchase system. No external payment methods are used."
- 1.3.0 (29 Mayıs): Lucky Bag etkileşimleri, özel mesaj, çok dilli destek, aile/arkadaşlık özellikleri, profil süslemeleri.

**Ama** mağaza dışı bir web recharge sayfası da var: kullanıcı ID'si girilir, hesap doğrulanır, USD tutar + "gold coins" seçilir, ödeme Razer Visa (ShareIt) ve Mısır Fawry / Tayland TrueMoney–PromptPay yönlendirmeleriyle alınır. Yani Yo2 pratikte hem IAP hem web checkout kullanıyor (iOS açıklamasındaki "harici ödeme yok" ifadesiyle çelişebilir; sayfa şu an placeholder/ölü olabilir).

## 3. Ajans / host modeli (bulunan en önemli kaynak: Filipinler hedefli ajans ilanı)

Facebook'ta Yo2 için BD (business developer), agency owner ve aktif host işe alım ilanı (2026-12-22'de çekildi):

> "Why YO2???
> ✅ Walang paoras at pa-araw (günlük mesai yok)
> ✅ Walang trading, time, o live streaming (ticaret/zaman/yayın zorunluluğu yok)
> ✅ **Fixed rate ₱58 = 1$ USD**
> ✅ **Self Withdrawal** 💰
> Ways to Earn:
> • Daily Sign-in Bonus
> • Invitation Rewards (optional)
> • **Gifting 1:1 Self Love**
> • **Coin Back ratio 20%**
> • **Weekly Room Rewards 10%**
> • **Excess target coinsback 50%**
> • Can play Youtube
> • **Lucky Bag & Treasure Box**
> • **More 40 Games!!!!!**
> **Recharge Benefits (offline & online)**
> 🏆 Extra Perks:
> ✨ Monthly excess quota bonus
> ✨ Top Ranking Rewards (Agent, Games, Sent, PK, CP)"

Çeviri/okuma: Hostlar/ajanlar PHP cinsinden sabit kurla (₱58 = 1$) kendi kendine para çekebiliyor. Kazanç yolları: günlük giriş bonusu, davet, **kendine hediye (1:1)** ve bunun %20 coinback'i, haftalık oda ödülü %10, hedef aşımı coinback %50, Lucky Bag/Treasure Box ve 40+ oyun. Ajanlar için "Recharge Benefits (offline & online)": kullanıcılara coin yükleme (offline/online) yapıp komisyon alıyorlar. Sıralamalarda "Agent, Games, Sent, PK, CP" ödülleri var.

Play yorumları (kullanıcı beyanı, doğrulanmadı): bir kullanıcı "$1.500 coin aldım, kazanç 0, hedef 0… sahte, para kaybettiren uygulama" diyor; başka bir yorum sunucu kesintisinden şikâyet ediyor. Bu, oyunların **coin yatırılıp kaybedilebilen/kazanılabilen** (şans oyunu tarzı) oyunlar olduğunu destekliyor.

Önceki aramada görülen "COINS EXCHANGE COINS 1$ = 11,200 coins AGENCY ID yotwo.sealion" ifadesi bu turda doğrulanamadı; bu dosyada hesaba katılmadı.

## 4. Yo2 döngüsü (özet)

1. Kullanıcı coin alır: iOS'ta IAP (50.000 = $1), Android'de IAP, ya da web recharge / ajan üzerinden ("offline & online recharge") — ajan buradan komisyon alır.
2. Coin harcanır:
   - sesli odalarda **hediye** (host bunun bir kısmını "host kazancı" olarak alır),
   - **Lucky Bag / Treasure Box / 40+ oyun** (coin yatırılıp kazanç/kayıp),
   - PK, profil süslemeleri.
3. Host/ajan tarafında kazanç geri beslemeleri var: kendine hediye 1:1, coinback %20, haftalık oda %10, hedef aşımı %50, günlük giriş.
4. **Self Withdrawal** ₱58 = $1 kuru üzerinden: host/ajan kazandığı bakiyeyi kendisi çekebiliyor (kanal muhtemelen GCash/banka — doğrulanmadı).
5. Mağaza tarafı ise "voice chat room & game" + "sanal para hediye için" görüyor; gerçek para çıkışı **kullanıcı cüzdanından değil, host/ajan kazanç settlement'ından** yapılıyor.

Kritik nokta: Yo2'nun mağaza kurallarına "takılma"mış olması, yaptığının temiz olduğu anlamına gelmiyor. Yapı, coin'in para ile alınıp (cash-in), şans oyununda kaybedilip/kazanılıp (oyun), hediye→host→ajans zinciriyle nakde çevrilmesinden (cash-out) oluşuyor. Bu, tanımı gereği **gerçek para kumarı**dır; Yo2 bunu "host kazancı" ve "oyun ödülü" kisvesiyle yürütüyor. Bir kullanıcı şikâyeti/denetimi halinde Play/Apple kural ihlali (Real-Money Gambling policy), lisanssız kumar (TR/UK dahil) ve ödeme kuruluşu riski doğar. Kullanıcı yorumlarındaki "$1.500 kaybettim" tipi şikâyetler bu riski artırıyor.

## 5. Yo2'nun ekonomisi hakkında bilinmeyenler (kullanıcıdan toplanacak)

- Coin → nakde çevrim oranı: 1 $ = 50.000 coin alım; peki host/ajan çekiminde kaç coin = 1 $? (₱58 = 1$ sadece döviz kuru mu, yoksa coin/usd payout kuru da mı var?)
- Host hediye payı: hediye edilen coin'in yüzde kaçı host kazancına yazılıyor? (ör. %50–70?)
- `Gifting 1:1 Self Love` tam olarak ne: kendi odana/hesabına hediye edince %100'ü kazanç mı sayılıyor, +%20 coinback mi?
- "Coin Back %20", "Weekly Room Rewards %10", "Excess target coinback %50": hangi tabana uygulanıyor, coin olarak mı nakitten mi, kim ödüyor (platform/ajan)?
- Ajan recharge komisyon oranı ve ajanın kullanıcıya sattığı coin fiyatı (IAP'den ucuz mu, örn. 50.000 coin = ₱50?).
- "40+ games" listesi ve oyun mekaniği: Lucky Bag, Treasure Box, çark/slot/crash var mı; bahis oranları, RTP/house edge; kazançlar ne oluyor (coin bakiyesine mi, çekilebilir kazanca mı)?
- Minimum çekim, KYC/vergi kesintisi, çekim sıklığı, settlement dönemi.
- Self Withdrawal hangi kanaldan (GCash/online wallet/banka/havale)?

## 6. Sigo için iki mimari

Sigo'nun elinde zaten var: coin cüzdanı (IAP + web/UTOPAY), hediye (arama/sohbet/gönderide), host/yayıncı kazancı, ajans modülü ve ajans üzerinden nakit çekim hattı. Yani Yo2'nun "coin → hediye → host → ajans → nakit" hattının aynısı Sigo'da kurulu. Eksik olan tek parça: **coin harcanan/kazanılan şans oyunları**.

### Yol A — Temiz sosyal kumarhane (mağaza güvenli)

- Ayrı cüzdan: `game_coin` (ayrı bakiye, ayrı defter). Ana Sigo coin'inden ayrı; hediye edilemez, ajans/çekim zincirine **kapalı**, ana coin'e geri çevrilemez.
- game_coin yalnızca IAP/web ödemesiyle satın alınır (ya da mağaza dışı ücretsiz günlük bonus).
- Oyunlardan kazanılan game_coin sadece oyunda, kozmetik/VIP/oda süsünde harcanır; nakde/hediyeye dönüşemez.
- Play: "Simulated Gambling" (IARC) derecelendirmesi + yaş kapısı; Apple: 17+ simüle kumar derecelendirmesi gerekir. Uygulama "Games / Casino" değil, sosyal olarak kalır.
- Uyumlu, lisans gerekmez, UTOPAY/mağaza riski yok; ama gelir tavanı düşük (sadece IAP satışı, cash-out yok, ajans ekonomisi oyun gelirine bağlanmaz).

### Yol B — Yo2 modeli (Sigo coin ile oyun + mevcut hediye/ajans zinciri)

- Oyunlar doğrudan Sigo coin bakiyesiyle oynanır; kazançlar coin bakiyesine döner; hediye → host → ajans → nakit zinciri olduğu gibi çalışır.
- Avantaj: mevcut coin IAP/web/ajans ekonomisini büyütür, Yo2'nun gelir motoru kopyalanmış olur, ek geliştirme az (tek cüzdan).
- Risk: hukuken **lisanssız gerçek para kumarı** (UK'de LITXTECH LTD için ciddi; TR'de yasak); Play/App Store Real-Money Gambling policy ihlali → uygulama kaldırma; PG/16+ derecelendirmenin "Simulated Gambling / Mature" olması ya da reddedilmesi; UTOPAY benzeri ödeme kuruluşunun hesap kapatması; kullanıcı kayıp şikâyetleri.
- HZURA ile konuşulan "web-only, lisanssız" planla birleştirilecekse: oyunlar sadece web'de, uygulamada değil; ayrı marka/alan adı; TR/UK geo-block.

### Tavsiye (mühendislik açısından): iki yolu birden destekleyen tek bir "oyun motoru"

Önce Yol A olarak inşa et, `game_coin → main_coin` dönüşümünü **varsayılan kapalı bir yapılandırma anahtarı** olarak tasarla. Böylece:
1. Mağaza uyumlu sürüm hemen yayına alınabilir (IAP satışı + sosyal casino),
2. Lisans/hukuk kararı netleşince (Anjouan/Curaçao lisansı ya da white-label) ya da sadece web'de olmak üzere Yol B modu açılır — kod yeniden yazılmaz.
3. Kullanıcı son kararını verene kadar lansman riski alınmaz.

### Teknik taslak (Sigo stack'i ile)

- **Oyun sonucu tamamen sunucuda**: istemci yalnızca bahis tutarını gönderir; RNG Worker/Durable Object ya da Postgres RPC'sinde üretilir; istemciye RNG/seed verilmez (adalet istersi provably-fair commitment ile yapılabilir).
- **Tek "spin" uç noktası** (ör. `POST /games/round`): bahis kaydı (DEBIT) + sonuç + kazanç (CREDIT) tek atomik işlemde. HZURA'da test ettiğimiz seamless-wallet mantığının aynısı; idempotent `round_id`.
- **Yük**: spin başına 1–3 küçük Worker/DO işlemi; Supabase'e spin başına yazmak Disk IO uyarısını geri getirir → mutabakat/günlük toplu aktarım; DO ledger + günlük Supabase'e özet.
- **Oyunlar (ilk sürüm)**: Lucky Wheel (çark), Treasure Box / chest (sandık), Crash benzeri mini oyun; her biri için house edge (GGR) yapılandırılabilir. Canlı krupiye yok, sadece RNG.
- **Bakiye modeli**: `game_wallet` ayrı tablo (Yol A) + `game_coin_to_main_coin` bayrağı (kapalı). Yol B'de oyun doğrudan `coin_ledger` ile konuşur (mevcut coin ledger spend türü eklenir; "coin_ledger_relation_check" yeni harcama türlerini kısıtlıyor, migration gerekir).
- **Mağaza**: IARC anket güncellemesi (Simulated Gambling), yaş kapısı 18+; Play açıklamasında kumar/casino kelimesi kullanılmaz, "oyun/çark/sandık" gibi oyunlaştırma dili.
- **Ekonomi kurgusu**: IAP satış fiyatı (Sigo coin paketleri) + oyun GGR'si + mevcut ajans komisyon/çekim oranları. Yo2'nun coinback/reward oranları (20/10/50) bizde de uygulanabilir ama her biri coin enflasyonu yaratır; çekim oranıyla birlikte net marj hesaplanmalı.

## 7. Kaynaklar

- Play Store: https://play.google.com/store/apps/details?id=com.yotwo.sealion
- App Store: https://apps.apple.com/us/app/yo2/id6758004847
- Site: https://yo2chat.com/ ; Recharge: https://yo2chat.com/web_official/index.html ; Kullanım Şartları: https://yo2chat.com/agreement/protocol_1/terms_of_service.html
- Facebook ajans ilanı (yo2, "Mariam Rose Albania"): https://www.facebook.com/groups/506955323954742/posts/1185167086133559/ (sayfa 2026-12-22'de çekildi; içerik metni yukarıda)
- Benzer ajans/economy ilanları: https://www.facebook.com/groups/2013000119054049/posts/2801660086854711/ ; https://www.facebook.com/groups/420062277542815/
