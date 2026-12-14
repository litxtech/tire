# SIGO ORIGINAL GIFTS — Koleksiyon Şartnamesi

Sürüm 1.0 · 12.12.2026 · Koleksiyon: 18 hediye · Para birimi: coin

---

## 1. Teslimat özeti

Bu paket, SIGO görüntülü görüşme deneyimi için tasarlanmış **18 özgün dijital hediyenin** üretilmiş görsellerini, animasyon senaryolarını ve geliştirici entegrasyon şartnamesini içerir. Her hediye ayrı bir dosyadır; katalog kolajı veya tek parça görsel kullanılmamıştır.

| Katman | Format | Ölçü | Konum |
|---|---|---|---|
| Master görsel | PNG, RGBA (şeffaf) | 1024 × 1024 | `png/sigo_gift_*.png` |
| Uygulama görseli | WebP, alfa | 512 × 512 | `webp/sigo_gift_*.webp` |
| Küçük kart / thumbnail | WebP, alfa | 256 × 256 | `thumbs/sigo_gift_*.webp` |
| Ham render (siyah zemin) | PNG | 1024 × 1024 | `raw/sigo_gift_*.png` |
| Makine-okunur katalog | JSON | — | `catalog.json` |
| Görsel inceleme sayfası | HTML | — | `index.html` |

Ölçülen dosya boyutları: master PNG 1,4–2,1 MB · WebP 512 150–220 KB · thumbnail 35–50 KB.

**Bu aşamada teslim edilen:** statik görseller + tasarım açıklamaları + animasyon senaryoları + ses önerileri + entegrasyon şartnamesi.
**Henüz üretilmeyen:** Rive/Lottie/3D animasyon dosyaları ve ses dosyaları. Bunlar Bölüm 6'daki senaryolara göre ayrı üretim adımıdır; bu pakette "çalışan animasyon" olarak sunulmaz.

---

## 2. Tasarım dili

Tüm hediyeler ortak bir görsel dil kullanır, böylece tek koleksiyon gibi okunur:

- Premium sinematik 3D render; oyun kalitesinde model estetiği.
- Neon magenta, elektrik moru, cyan ve sıcak altın vurgular; krom/platin ve cilalı yüzeyler.
- Koyu boşlukta yüzen, zeminsiz kompozisyon (kaide, gölge zemini, çerçeve yok).
- Kare kompozisyon, ana nesne ortada, kenarlarda nefes payı.
- Gömülü yazı, fiyat, coin simgesi, filigran veya arayüz öğesi yok. Tek istisna: Aşk Balonu gövdesindeki **SIGO** yazısı (brief gereği).
- Küçük boyutta silüet kaybı minimum; 110 px testinde 18/18 hediye ayırt edilebilir.
- Şeffaf alfa: render'lar saf siyah boşlukta üretildi; alfa kanalı nesne parlaklığından türetildi, böylece neon ışıma kenarları korunur.

---

## 3. Koleksiyon tablosu

| # | ID | Hediye | Koleksiyon | Nadirlik | Coin | Süre | Dosya |
|---|---|---|---|---|---|---|---|
| 1 | heart_storm | Kalp Fırtınası | Aşk | Efsanevi | 320 | 5,0 sn | `sigo_gift_heart_storm.png` |
| 2 | ruby_rose | Yakut Gül | Aşk | Mini | 40 | 2,0 sn | `sigo_gift_ruby_rose.png` |
| 3 | love_capsule | Aşk Kapsülü | Aşk | Mini | 90 | 2,4 sn | `sigo_gift_love_capsule.png` |
| 4 | love_balloon | Aşk Balonu | Aşk | Premium | 160 | 4,0 sn | `sigo_gift_love_balloon.png` |
| 5 | star_rain | Yıldız Yağmuru | Doğa ve Evren | Premium | 120 | 3,5 sn | `sigo_gift_star_rain.png` |
| 6 | moonlight | Ay Işığı | Doğa ve Evren | Premium | 120 | 4,0 sn | `sigo_gift_moonlight.png` |
| 7 | aurora | Kutup Işıkları | Doğa ve Evren | Premium | 500 | 4,5 sn | `sigo_gift_aurora.png` |
| 8 | mermaid | Deniz Kızı | Doğa ve Evren | Premium | 700 | 4,5 sn | `sigo_gift_mermaid.png` |
| 9 | dragon_flame | Ejder Alevi | Efsanevi | Efsanevi | 750 | 5,0 sn | `sigo_gift_dragon_flame.png` |
| 10 | legendary_meteor | Efsane Meteor | Efsanevi | Efsanevi | 1.600 | 5,0 sn | `sigo_gift_legendary_meteor.png` |
| 11 | galaxy_portal | Galaksi Kapısı | Efsanevi | Efsanevi | 3.200 | 6,0 sn | `sigo_gift_galaxy_portal.png` |
| 12 | golden_lion | Altın Aslan | Lüks | Efsanevi | 900 | 4,5 sn | `sigo_gift_golden_lion.png` |
| 13 | royal_throne | Kraliyet Tahtı | Lüks | Efsanevi | 1.200 | 5,0 sn | `sigo_gift_royal_throne.png` |
| 14 | diamond_fall | Elmas Şelale | Lüks | Efsanevi | 2.000 | 5,0 sn | `sigo_gift_diamond_fall.png` |
| 15 | sigo_jet | SIGO Jet | Teknoloji | Efsanevi | 1.450 | 4,5 sn | `sigo_gift_sigo_jet.png` |
| 16 | ocean_yacht | Okyanus Yatı | Teknoloji | Premium | 600 | 4,0 sn | `sigo_gift_ocean_yacht.png` |
| 17 | infinity_ring | Sonsuzluk Yüzüğü | Özel | Efsanevi | 3.500 | 5,5 sn | `sigo_gift_infinity_ring.png` |
| 18 | imperial_car | İmparatorluk Arabası | Özel | Efsanevi | 5.000 | 5,5 sn | `sigo_gift_imperial_car.png` |

Fiyatlar öneridir; mevcut cüzdan/coin ekonomisine göre ayarlanabilir. Nadirlik seviyesi oynatım boyutunu ve ses kullanımını belirler (Bölüm 5).

---

## 4. Hediye detayları

Her kartta: özgün tasarım açıklaması, animasyon senaryosu (giriş / ana hareket / parçacıklar / çıkış), önerilen süre, ses efekti, dosya adı ve format bilgisi yer alır.

### 4.1 Kalp Fırtınası — `sigo_gift_heart_storm.png`
- **Tasarım:** Fuşya-mor çok yüzeyli kristal kalp, iki neon pembe enerji halkası; yörüngede kristal kırıkları ve mini kalpler. Koleksiyonun amiral gemisi.
- **Giriş (0–0,4 sn):** Neon parlama; kalp %60 ölçekten hafif dönüşle büyür.
- **Ana hareket (0,4–2,8 sn):** Halkalar zıt yönde döner, kalp nabız gibi atar, yüzeylerde ışık süpürmesi.
- **Parçacıklar (1,0–4,2 sn):** Kırıklar ve mini kalpler yörüngede; 2,8 sn'de pembe kristal patlaması.
- **Çıkış (4,0–5,0 sn):** Kalp pembe parçacıklara çözülür, ışıma söner.
- **Süre:** 5,0 sn · **Ses:** Yükselen kristal çınlaması + shimmer patlaması (`sfx_gift_heart_storm`).
- **Format:** PNG 1024² RGBA · WebP 512² · Thumb 256².

### 4.2 Yakut Gül — `sigo_gift_ruby_rose.png`
- **Tasarım:** Tamamen yakut kristalinden taç yapraklar, altın damarlar ve altın gövde; çiy damlaları.
- **Giriş (0–0,3 sn):** Tomurcuk altın izle düşer.
- **Ana hareket (0,3–1,2 sn):** Yapraklar üç aşamada açılır, yakutlarda ışık kayması.
- **Parçacıklar (0,6–1,6 sn):** Altın toz ve çiy parıltıları.
- **Çıkış (1,6–2,0 sn):** Hızlı küçülme ve parıltı kırılması.
- **Süre:** 2,0 sn · **Ses:** Yumuşak yaprak açılması + altın parıltı (`sfx_gift_ruby_rose`).

### 4.3 Aşk Kapsülü — `sigo_gift_love_capsule.png`
- **Tasarım:** Gül-altın kapaklı kristal cam kapsül; içinde dolanan iki pembe kalp, dönen aşk buharı, kırılmalar.
- **Giriş (0–0,35 sn):** Cam kırılma parlamasıyla belirir.
- **Ana hareket (0,35–1,4 sn):** İki kalp yörüngeye girer, buhar döner, sıvı ışıması yükselir.
- **Parçacıklar (0,8–1,8 sn):** Camdan kaçan minik baloncuklar.
- **Çıkış (1,8–2,4 sn):** Kapak kapanır, kapsül nabız atıp kaybolur.
- **Süre:** 2,4 sn · **Ses:** Cam çınlaması + iki vuruşluk kalp atışı (`sfx_gift_love_capsule`).

### 4.4 Aşk Balonu — `sigo_gift_love_balloon.png`
- **Tasarım:** Kalp biçimli pembe-fuşya sıcak hava balonu; gövdede SIGO yazısı, altın dokuma sepet, ışıyan halatlar.
- **Giriş (0–0,5 sn):** Alt kenardan yükselerek girer.
- **Ana hareket (0,5–2,8 sn):** Sağa-sola salınır, gövde şişer, SIGO dikişi ışır.
- **Parçacıklar (1,2–3,4 sn):** Sepet çevresinde altın kıvılcımlar.
- **Çıkış (2,8–4,0 sn):** Yukarı süzülüp çıkar, halatlardan parıltı izi kalır.
- **Süre:** 4,0 sn · **Ses:** Sıcak hava üflemesi + neşeli parıltı (`sfx_gift_love_balloon`).

### 4.5 Yıldız Yağmuru — `sigo_gift_star_rain.png`
- **Tasarım:** Altın çok yüzlü yıldızların çapraz akışı; uzun ışık izleri, yoğun yıldız tozu.
- **Giriş (0–0,5 sn):** İlk yıldız sağ üstten çapraz kayar.
- **Ana hareket (0,5–2,4 sn):** 12–18 yıldız kademeli akar, izler parlar, yıldızlar döner.
- **Parçacıklar (1,0–3,0 sn):** Altın toz ve pırıltılar.
- **Çıkış (2,4–3,5 sn):** Yıldızlar toza dönüşür.
- **Süre:** 3,5 sn · **Ses:** Yıldız kayması whoosh + kristal çan (`sfx_gift_star_rain`).

### 4.6 Ay Işığı — `sigo_gift_moonlight.png`
- **Tasarım:** Gümüş-mor dolunay, büyülü bulut kıvrımları, altında ışıklı deniz yansıması.
- **Giriş (0–0,6 sn):** Ay ufuktan haleli patlamayla yükselir.
- **Ana hareket (0,6–2,8 sn):** Bulutlar kenara çekilir, denizdeki ışık yolu genişler.
- **Parçacıklar (1,2–3,4 sn):** Su üzerinde ateşböceği ışıkları.
- **Çıkış (2,8–4,0 sn):** Hale yumuşar, sahne kararır.
- **Süre:** 4,0 sn · **Ses:** Yumuşak dalga + gece ambiyansı (`sfx_gift_moonlight`).

### 4.7 Kutup Işıkları — `sigo_gift_aurora.png`
- **Tasarım:** Zümrüt-mor aurora şeritleri, içten ışıyan kristal buz dağları, kar parıltıları.
- **Giriş (0–0,6 sn):** Dağ siluetleri; aurora yukarıdan tutuşur.
- **Ana hareket (0,6–3,2 sn):** Üç şerit dalgalanır (yeşil→cyan→mor), dağlar içten ışır.
- **Parçacıklar (1,4–3,8 sn):** Düşen buz kıvılcımları.
- **Çıkış (3,2–4,5 sn):** Şeritler yukarı sönümlenir.
- **Süre:** 4,5 sn · **Ses:** Kristal rüzgar + aurora pad (`sfx_gift_aurora`).

### 4.8 Deniz Kızı — `sigo_gift_mermaid.png`
- **Tasarım:** İnci ışıltılı saçlı, turkuaz-mor pullu kuyruğu kıvrılan fantastik deniz kızı; mavi enerji dalgaları.
- **Giriş (0–0,6 sn):** Su girdabı ve mavi enerji halkası açılır.
- **Ana hareket (0,6–3,0 sn):** Deniz kızı yükselir, kuyruk kıvrılır, saç ve enerji şeritleri akar.
- **Parçacıklar (1,0–4,0 sn):** Baloncuklar ve mavi ışık zerreleri.
- **Çıkış (3,0–4,5 sn):** Girdaba dalar, su sıçraması parıldar.
- **Süre:** 4,5 sn · **Ses:** Su dalgası + büyülü arp (`sfx_gift_mermaid`).

### 4.9 Ejder Alevi — `sigo_gift_dragon_flame.png`
- **Tasarım:** Kızıl yakut pullu, altın boynuzlu güçlü ejderha; ağzından altın-turuncu alev ve kor akışı.
- **Giriş (0–0,5 sn):** Kenarlardan kor spirali toplanır.
- **Ana hareket (0,5–3,2 sn):** Ejderha dumanın içinden yükselir, gözler tutuşur, kükrer; alev kameraya kıvrılır (ekran sarsıntısı yok).
- **Parçacıklar (1,2–4,2 sn):** Korlar ve duman lifleri.
- **Çıkış (4,2–5,0 sn):** Ejderha korlara karışarak çekilir.
- **Süre:** 5,0 sn · **Ses:** Ejder kükremesi + ateş whoosh (`sfx_gift_dragon_flame`).

### 4.10 Efsane Meteor — `sigo_gift_legendary_meteor.png`
- **Tasarım:** Çatlaklarından mor erimiş çekirdek sızan kristal gök taşı; altın-mor alev kuyruğu.
- **Giriş (0–0,5 sn):** Sağ üstten uzun ateş iziyle girer.
- **Ana hareket (0,5–2,5 sn):** Merkezde yavaşlar, döner, çatlaklardan ışık nabzı.
- **Parçacıklar (1,0–3,6 sn):** Kuyruktan kopan parçalar ve kıvılcımlar.
- **Çıkış (3,0–3,4 sn):** Işık patlaması (yalnızca parlaklık, sarsıntı yok); 3,6–5,0 sn parçalar dağılır.
- **Süre:** 5,0 sn · **Ses:** Yaklaşan gök taşı uğultusu + patlama (`sfx_gift_legendary_meteor`).

### 4.11 Galaksi Kapısı — `sigo_gift_galaxy_portal.png`
- **Tasarım:** Mavi-mor enerji halkası; içinde sarmal galaksi, yıldız akışı ve nebula tozu.
- **Giriş (0–0,7 sn):** Halka parça parça tutuşur.
- **Ana hareket (0,7–4,2 sn):** Girdap hızlanır, yıldızlar içeri sarmalanır, nebula parlar.
- **Parçacıklar (1,5–5,2 sn):** Yıldız çizgileri ve toz akışı.
- **Çıkış (4,2–6,0 sn):** Portal parlak bir noktaya çöker; nokta yıldız patlamasına dönüşür.
- **Süre:** 6,0 sn · **Ses:** Derin uzay uğultusu + portal açılışı (`sfx_gift_galaxy_portal`).

### 4.12 Altın Aslan — `sigo_gift_golden_lion.png`
- **Tasarım:** Sıvı altından akan yeleli, kehribar gözlü heybetli aslan başı; işlemeli altın-bronz yüzey.
- **Giriş (0–0,5 sn):** Altın tozu merkeze akar.
- **Ana hareket (0,5–2,8 sn):** Yele sıvı altın dalgalarıyla oluşur, baş hafif döner, gözler tutuşur, kükreme halkası yayılır.
- **Parçacıklar (1,0–3,6 sn):** Altın pullar ve kıvılcımlar.
- **Çıkış (3,6–4,5 sn):** Altın toza dağılır.
- **Süre:** 4,5 sn · **Ses:** Metalik kükreme + altın parıltı (`sfx_gift_golden_lion`).

### 4.13 Kraliyet Tahtı — `sigo_gift_royal_throne.png`
- **Tasarım:** Mor kadife ve altın işlemeli taht; safir-yakut taşlar, tepesinde ışıyan taç motifi.
- **Giriş (0–0,6 sn):** Altın çerçeve ışık çizgilerinden birleşir.
- **Ana hareket (0,6–3,2 sn):** Kadife belirir, mücevherler sırayla yanar, taç motifi parlar.
- **Parçacıklar (1,4–4,0 sn):** Yüzen altın toz.
- **Çıkış (4,0–5,0 sn):** Işıklar söner, taht aşağı çözülür.
- **Süre:** 5,0 sn · **Ses:** Kısa kraliyet fanfarı + taş yerleşme (`sfx_gift_royal_throne`).

### 4.14 Elmas Şelale — `sigo_gift_diamond_fall.png`
- **Tasarım:** Safir-mavi elmaslardan çağlayan şelale; kristal kaya kenarları, cyan su şeridi, kırılmalar.
- **Giriş (0–0,5 sn):** İlk elmaslar üstten düşer.
- **Ana hareket (0,5–3,4 sn):** Şelale akar, elmaslar ışık havuzuna sıçrar.
- **Parçacıklar (1,0–4,2 sn):** Cyan damlalar ve toz.
- **Çıkış (4,2–5,0 sn):** Akış durur, son elmaslar düşer.
- **Süre:** 5,0 sn · **Ses:** Kristal şelale + su damlaları (`sfx_gift_diamond_fall`).

### 4.15 SIGO Jet — `sigo_gift_sigo_jet.png`
- **Tasarım:** Grafit-magenta krom gövdeli fütüristik jet; elektrik mavisi kokpit, mor-mavi ışık izleri.
- **Giriş (0–0,4 sn):** Motor ışıması tutuşur, izler oluşur.
- **Ana hareket (0,4–2,6 sn):** Jet hafif yatışla merkezden geçer, afterburner parlar.
- **Parçacıklar (0,8–3,4 sn):** İz boyunca kıvılcımlar.
- **Çıkış (3,4–4,5 sn):** Jet kadrajdan çıkar, izler dağılır.
- **Süre:** 4,5 sn · **Ses:** Jet afterburner geçişi (`sfx_gift_sigo_jet`).

### 4.16 Okyanus Yatı — `sigo_gift_ocean_yacht.png`
- **Tasarım:** Beyaz-grafit lüks süper yat; sıcak iç aydınlatma, magenta-cyan neon şeritler, suda canlı yansıma.
- **Giriş (0–0,6 sn):** Neon su parıltısı belirir.
- **Ana hareket (0,6–2,8 sn):** Yat sağdan merkeze süzülür, ışıklar nabız atar, yansıma dalgalanır.
- **Parçacıklar (1,0–3,6 sn):** Su üstünde parıltılar.
- **Çıkış (2,8–4,0 sn):** Yat sola süzülür, yansıma söner.
- **Süre:** 4,0 sn · **Ses:** Su üstü motor + lounge pad (`sfx_gift_ocean_yacht`).

### 4.17 Sonsuzluk Yüzüğü — `sigo_gift_infinity_ring.png`
- **Tasarım:** Dev mavi pırlanta taşlı lüks yüzük; platin bant, küçük elmaslar, sonsuzluk gravürü.
- **Giriş (0–0,5 sn):** Bir parıltı noktasından yüzük oluşur.
- **Ana hareket (0,5–3,6 sn):** Yüzük 3/4 tur döner, elmas ışınları fışkırır, bantta sonsuzluk ışık izi dolaşır.
- **Parçacıklar (1,2–4,6 sn):** Yıldız parıltıları.
- **Çıkış (4,6–5,5 sn):** Yüzük eğilir, elmas parlamasına çökerek kaybolur.
- **Süre:** 5,5 sn · **Ses:** Elmas parıltısı + orkestral vurgu (`sfx_gift_infinity_ring`).

### 4.18 İmparatorluk Arabası — `sigo_gift_imperial_car.png`
- **Tasarım:** Altın krom gövdeli fütüristik süper otomobil; magenta-mor vurgular, neon yer ışığı, hız izleri.
- **Giriş (0–0,5 sn):** Yer ışığı tutuşur, hız izleri belirir.
- **Ana hareket (0,5–3,4 sn):** Araba kayarak girer, 30° döner, altın gövdede ışık süpürmesi, jantlar döner.
- **Parçacıklar (1,0–4,6 sn):** Hız kıvılcımları.
- **Çıkış (4,6–5,5 sn):** Araba hızlanıp sağdan çıkar, iz söner.
- **Süre:** 5,5 sn · **Ses:** Motor kükremesi + neon geçiş (`sfx_gift_imperial_car`).

---

## 5. Oynatım akışı (gönderen / karşı taraf)

**Gönderen:** Hediye seçimi → backend doğrulaması ve coin düşümü **onaylandıktan sonra** bottom sheet kapanır → cüzdan güncellenir → animasyon yerel olarak oynar → "Kalp Fırtınası gönderildi" onayı görünür → görüşme kesintisiz devam eder. Backend onayı gelmeden animasyon başlatılmaz.

**Karşı taraf:** Kimliği doğrulanmış hediye olayı gelir → ilgili animasyon yüklenir → görüşme görüntüsünün **üzerinde** oynar → gönderen avatarı, kullanıcı adı, hediye adı ve adet gösterilir → animasyon bitince overlay kaldırılır → görüşme bozulmaz. Karşı taraf sunumu gönderenden **daha belirgin**dir.

**Nadirlik bazlı sunum:**

| Seviye | Boyut | Süre | Sunum |
|---|---|---|---|
| Mini | ~%22 ekran genişliği | 2,0–2,4 sn | Küçük overlay, minimum parçacık, kimlik etiketi opsiyonel |
| Premium | ~%45–55 | 3,5–4,5 sn | Orta sinematik, parçacıklı, gönderen kimliği görünür |
| Efsanevi | ~%65–75 | 4,5–6,0 sn | Büyük sinematik overlay, hafif karartma vinyeti, özel ses, giriş/çıkış efektleri |

Kontroller kalıcı olarak kapanmaz; efsanevi overlay sırasında bile ses/kamera/bitirme butonları erişilebilir kalır.

---

## 6. Teknik entegrasyon şartnamesi

Bu bölüm, proje brief'indeki **"SIGO – Real-Time Gift Animation Playback System"** promptunun Türkçe özeti ve bu koleksiyona eşlenmesidir; geliştiriciye her iki metin birlikte verilir.

Mevcut yığın: React Native + TypeScript, Supabase, LiveKit.

### 6.1 İşlem akışı

1. İstemci `gift_id`, `recipient_id`, `room_id`, `quantity` ve **idempotency key** ile backend RPC/Edge Function çağırır.
2. Backend tek transaction içinde: bakiye kontrolü → atomik coin düşümü → benzersiz işlem kaydı → cüzdan defteri satırı.
3. Transaction başarılıysa hediye olayı LiveKit Data Channel üzerinden yayınlanır.
4. Gönderen, RPC yanıtındaki `event_id` ve `server_sequence` ile yerel oynatımı başlatır.
5. Karşı taraf olayı alır, `event_id` ile tekilleştirir ve oynatır.

İstemcinin ürettiği hiçbir hediye olayı ödeme kanıtı sayılmaz. Aynı idempotency key ile gelen tekrar çağrılar yeni düşüm yapmaz.

### 6.2 Olay yükü (payload)

```json
{
  "event_id": "uuid",
  "gift_id": "heart_storm",
  "sender_id": "uuid",
  "sender_display_name": "Mina",
  "recipient_id": "uuid",
  "room_id": "livekit-room",
  "quantity": 1,
  "animation_asset_key": "sigo_gift_heart_storm",
  "rarity": "legendary",
  "created_at": "2026-12-12T12:00:00Z",
  "server_sequence": 42
}
```

### 6.3 Senkronizasyon

- Oynatımın kaynağı sunucu zaman damgası ve `server_sequence`'dir.
- Geç gelen istemci animasyonu baştan başlatmaz; geçen süreyi hesaplayıp doğru konuma atlar (catch-up). Kalan süre eşik altındaysa yalnızca kısa bitiş efekti oynatılır.
- Aynı `event_id` ikinci kez çalınamaz.
- Bağlantı koparsa işlem kaydı korunur; yeniden bağlanmada son olaylar sıralı şekilde uzlaştırılır. Görüşme kapalıysa hediye bildirimi (notification) fallback'i devreye girer.

### 6.4 Görsel ve animasyon yönetimi

- Her hediye için: `gift_id`, thumbnail, statik yedek görsel, animasyon asset anahtarı, süre, ses, nadirlik, coin fiyatı.
- Seçilen hediye önceden yüklenir (preload); tüm 3D assetler aynı anda belleğe alınmaz.
- Animasyon yüklenemezse statik PNG/WebP + basit ölçek/parıltı fallback'i gösterilir.
- Rive önerilir (görsel katman deformasyonu + parçacık); alternatif olarak Lottie (katman animasyonu) veya önceden render edilmiş sprite sheet. Ağır 3D sahneler (ejderha, araba) için 60 fps ön-render sprite sheet en güvenli yol.
- `prefers-reduced-motion` açıksa animasyon yerine 1 sn'lik yumuşak geçişli statik görsel gösterilir.

### 6.5 Ses

- Ses yalnızca Premium ve Efsanevi hediyelerde çalar; Mini hediyeler sessizdir.
- Cihaz sessizi, kulaklık yönlendirmesi ve görüşme ses ayarlarına uyulur; mikrofon/hoparlör akışı kesilmez.
- Aynı anda en fazla bir hediye sesi; yeni olay geldiğinde önceki ses kısa fade-out ile kısılır.
- Kullanıcı ayarlarında "hediye sesleri" anahtarı bulunur.

### 6.6 Performans

- JS thread'i bloklanmaz; animasyon native sürücüde çalışır.
- Parçacık sayısı cihaz sınıfına göre ölçeklenir (düşük segmentte %50).
- Görüşme çözünürlüğü/FPS'i hediye oynatımı sırasında düşürülmez; overlay ayrı katmanda render edilir.
- Assetler cache'lenir; sık kullanılan ilk 6 hediye uygulama açılışında sessizce ön-yüklenebilir.

### 6.7 Test matrisi

Gönderen ve karşı taraf oynatımı · eşzamanlı çift gönderim · çoklu hediye kuyruğu · yüksek gecikme · geç olay (catch-up) · kopma/yeniden bağlanma · tekrarlı olay · başarısız coin işlemi · asset yükleme hatası · düşük performanslı cihaz · arka plan/ön plan geçişi · LiveKit oda yeniden bağlanması · sessiz mod ve reduced-motion.

---

## 7. Koleksiyon tutarlılık raporu

Kontrol edilenler ve sonuçlar:

- **Palet:** 18/18 hediye magenta–mor–cyan–altın ailesinde; hiçbirinde koleksiyon dışı renk hâkimiyeti yok.
- **Silüet:** Kalp, gül, kapsül, balon, yıldız akışı, ay, aurora, deniz kızı, ejderha, meteor, portal, aslan, taht, şelale, jet, yat, yüzük, otomobil — hiçbiri diğerinin tekrarı değil.
- **Küçük boyut:** 110 px'lik ızgarada 18/18 ayırt edilebilir; en zayıf ayrım jet/yat ve meteor/şelale çiftlerinde olmakla birlikte renk ve silüet ayrımı korunuyor.
- **Şeffaflık:** Alfa kenarları koyu (#121020) ve açık (#EBEBF0) zeminlerde test edildi; neon ışıma kenarları korunuyor, siyah hale yok.
- **Metin/UI:** Gömülü fiyat, coin, filigran veya arayüz yok. Tek bilinçli istisna Aşk Balonu'ndaki SIGO yazısı.
- **Kompozisyon:** Tüm görseller kare, ortalanmış ve kenar paylı; kırpma gerektirmeden kart ve overlay'de kullanılabilir.
- **Teknik:** Tüm master dosyalar 1024×1024 RGBA; WebP ve thumbnail'lar aynı alfa kanalından üretildi, renk kayması yok.

---

## 8. Yeniden üretim notları

Yeni hediye eklerken kullanılan ortak prompt iskeleti:

> Premium cinematic 3D render of **[hediye]**, **[materyal ve renk]**, **[karakteristik ışık]**, deep black void background (pure black #000000), object centered in square composition with generous empty margin, ultra-detailed game asset quality, octane render, no text, no letters, no logo, no watermark, no UI, no pedestal, no ground plane.

Kurallar: tek nesne/kompozisyon, saf siyah zemin, metin yasağı, ortalanmış kare, 1024×1024. Alfa, render sonrası parlaklık tabanlı maskeleme ile üretilir; böylece ışıma kaybı olmadan şeffaflık elde edilir.

---

## 9. Bilinen sınırlar

- Animasyon dosyaları (Rive/Lottie/sprite sheet) ve ses dosyaları bu pakette **yoktur**; senaryolar ve süreler üretim için hazırdır.
- Coin fiyatları ve nadirlik dağılımı öneridir; ekonomi ayarı ürün kararıdır.
- Görseller yapay zekâ ile üretilmiş statik render'lardır; 3D model dosyaları (.blend/.glb) teslim edilmemiştir.

---

## 10. Sonraki adımlar

1. Fiyat/nadirlik onayı → `gifts` tablosu ve coin kataloğuna işleme.
2. Rive/Lottie üretimi: Bölüm 4 senaryolarına göre 18 animasyon, 60 fps, 1080×1080 tuval.
3. Ses tasarımı: Bölüm 4'teki `sfx_gift_*` anahtarlarıyla eşleşen 18 efekt.
4. LiveKit Data Channel + Supabase RPC entegrasyonu ve Bölüm 6.7 test matrisi.

---

## 11. Uygulama entegrasyonu (v1.1)

Hediye sistemi uçtan uca uygulamaya bağlandı. Görsel katman, statik WebP render üzerinde **yerel (prosedürel) RN animasyonu** kullanır: giriş/çıkış ölçeği, nadirliğe göre renklenen halkalar, parçacıklar ve ışık patlaması. Rive/Lottie üretimi hâlâ ayrı iştir; aşağıdaki overlay, Bölüm 4'teki senaryoların birebir animasyonu değil, o senaryoların oynatma iskeletidir.

### 11.1 Backend (Supabase)

Uygulama sırası korunmalıdır:

1. `supabase/migrations/20270110100000_call_gifts_schema.sql`
   - `coin_entry_type` enum'ına `gift_spend` eklenir (aynı transaction'da kullanılmaz).
   - `gift_catalog`: 18 hediye; fiyat, süre, nadirlik, koleksiyon, `asset_key`. İstemci fiyatı yalnızca önizlemedir.
   - `gift_transactions`: çağrı, gönderen, alıcı, hediye, adet (1–10), birim/toplam coin, bonus/satın alınmış dağılımı, `server_sequence`, `idempotency_key`, mali kayıt değişmezlik tetikleyicisi.
   - `coin_ledger.gift_transaction_id` FK + indeks.
   - RLS: katalog herkese açık/aktif; işlem satırları yalnızca taraflara okunur; yazma yalnızca RPC.
2. `supabase/migrations/20270110100100_call_gifts_functions.sql`
   - `coin_ledger_relation` kısıtı `gift_transaction_id` içerecek şekilde yenilenir.
   - `send_call_gift(call_id, gift_id, quantity, idempotency_key)`: katılımcı ve `accepted` çağrı doğrulaması, çağrı satırı kilidi, idempotent tekrar, bonus-önce harcama, defter satırları, cüzdan güncellemesi, doğrulanmış olay JSON'u döner.
   - `get_call_gift_events(call_id, after_sequence, limit)`: yalnızca katılımcıya, sıra bazlı senkron.
   - `build_gift_event`: olay gövdesini (gönderen/alıcı adı, oda, tutar, süre, sıra) üretir; istemciye doğrudan açılmaz.

**Gelir politikası:** Hediye bedeli platform geliridir; alıcıya kazanç/komisyon yazılmaz. Harcama, `finance_settings.bonus_spend_first` kuralına göre önce bonus sonra satın alınmış coinlerden düşer. İstemciden gelen fiyat/adet dışı hiçbir alan güvenilmez.

**Silme (KVKK) notu:** Faz B'de kullanıcının `coin_ledger` satırları silinir; `gift_transactions` sipariş kaydı olarak kimliksiz (yalnızca uuid ve tutar) kalır — ödeme kayıtlarıyla aynı saklama yaklaşımı. Yeni bir sert silme politikası istenirse `erase_financial_records` ayrıca güncellenmelidir.

**Yönetim paneli notu:** Mevcut `admin_finance_overview` harcama toplamları yalnızca `call_spend` filtresi kullanır; hediye geliri bu toplamlara eklenmez. Raporlama gerekiyorsa ilgili admin fonksiyonları `gift_spend` içerecek şekilde ayrı bir migration ile güncellenmelidir.

### 11.2 İstemci (Expo / React Native)

- `app/assets/gifts/sigo_gift_*.webp`: 18 × 512 px alfalı WebP (paket 2,7 MB).
- `src/features/gifts/catalog.ts`: statik metadata + `require()` görsel haritası; fiyatlar DB tohumuyla aynı.
- `src/features/gifts/api.ts`: RPC çağrıları, snake_case olay eşleme, hata anahtarları, Data Channel gövdesi; ağ hatasında aynı idempotency anahtarıyla tek otomatik yeniden deneme.
- `src/features/gifts/useCallGifts.ts`: `sigo.gift` topic dinleyicisi; paket oynatılmadan önce `get_call_gift_events` ile teyit, `event_id` ile tekilleştirme, yeniden bağlanmada ≤20 sn taze olay yakalama, tek seferde tek overlay kuyruğu, uçuştaki isteği paylaşan tek uçuşlu gönderim.
- `src/features/gifts/GiftSheet.tsx`: alt sayfa; koleksiyon filtreleri, 4'lü ızgara, adet 1–10, toplam, bakiye/yetersiz durum, coin mağazasına geçiş.
- `src/features/gifts/GiftOverlay.tsx`: nadirlik renkli halkalar, parçacıklar, ışık patlaması, gönderen/alıcı metni; `duration_ms` ile otomatik kapanır; `pointerEvents="none"`; azaltılmış hareket desteği.
- `src/features/calls/CallStage.tsx`: alt giriş satırına hediye düğmesi, geri tuşu yönetimi, gönderim sonrası cüzdan tazeleme, sheet + overlay bağlantısı.
- `src/features/coins/types.ts`, `src/features/wallet/ui.ts`, `src/i18n/{tr,en}.ts`: `gift_spend` defter türü, simge/etiket ve tüm hediye metinleri.

### 11.3 Akış

1. Gönderen sheet'ten hediye ve adet seçer → `send_call_gift`.
2. Sunucu bakiyeyi ve çağrıyı doğrular, coin düşer, olayı döndürür.
3. Gönderen kendi overlay'ini anında oynatır ve olayı `reliable` Data Channel (`sigo.gift`) ile yayınlar.
4. Alıcı paketi çözer; gönderen kimliği katılımcıyla eşleşmeli ve olay `get_call_gift_events` ile doğrulanmalıdır. Doğrulanamayan/tekrar paket oynatılmaz.
5. Bağlantı koparsa yeniden bağlanmada son sıradan sonraki olaylar çekilir; yalnızca son 20 saniyenin hediyeleri gösterilir, eski akış atlanır.

### 11.4 Doğrulama durumu

- `npx tsc --noEmit`: temiz.
- `npx eslint` (yeni/değişen dosyalar): hata yok.
- `npx expo export --platform android`: başarılı; 18 hediye WebP'sinin tamamı paket çıktısına girdi (hash eşleşmesiyle doğrulandı).
- Migration'lar **canlıya uygulandı** (2026-12-12, Supabase Management API `/database/query`): `gift_catalog` 18 satır, `gift_transactions` boş, enum `gift_spend` mevcut, `coin_ledger.gift_transaction_id` ve yeni `coin_ledger_relation` kısıtı doğrulandı. Sürümler `supabase_migrations.schema_migrations` tablosuna `20270110100000` / `20270110100100` olarak elle kaydedildi.
- RPC duman testi (gerçek demo hesapları, `begin; … rollback;`): 40×2 hediye bonus-önce düşüldü (10 bonus + 70 satın alınmış), aynı idempotency anahtarı ikinci kez coin düşürmeden aynı olayı döndürdü, ikinci hediye sıra 2 aldı, yetersiz bakiye `insufficient_balance`, katılımcı olmayan okuma `forbidden`, alıcı iki olayı da okudu, defter satırları `gift_spend` + `gift_transaction_id` ile yazıldı.
- **`supabase db push` kullanılmamalıdır:** geçmişte doğrudan SQL ile uygulanmış ve `schema_migrations`'a yazılmamış migration'lar yeniden çalıştırılmaya çalışılır. Yeni migration'lar da Management API ile uygulanıp sürümü elle kaydedilmelidir.
- İki cihazlı uçtan uca test (gönderen/alıcı overlay senkronu, idempotent tekrar, yetersiz bakiye, çağrı sonu) henüz yapılmadı.

### 11.5 Açık işler

1. İki cihazda gönder/al ve yeniden bağlanma senaryosunu doğrula; iOS'ta overlay ve sheet'i görsel olarak kontrol et.
2. Katalog fiyatı DB'den değişirse istemci statik fiyatı eskir; yönetim paneli fiyat düzenlemesi açılırsa sheet açılışında `gift_catalog` okuması ekle.
3. Rive/Lottie ve `sfx_gift_*` sesleri üretildiğinde `GiftOverlay` yerine oynatıcı bağlanmalı; veri sözleşmesi (`duration_ms`, `asset_key`) aynı kalır.
