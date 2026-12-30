# Sigo Karakter Oluşturucu Araştırması — Göz Rengi, Ten Rengi, Kaş, Sakal, Mayo/İç Giyim, Kıyafet Kategorizasyonu

**Tarih:** 2026-12-28 · **Hazırlayan:** web araştırması (Vikipedi, GQ, Healthline, NHS/Unicode referansları, TechCrunch, Roblox DevForum, Duolingo blog, ZEPETO Studio dokümanları, joysportwear vb.)
**Amaç:** Mevcut slotlara (üst, alt, ayakkabı, terlik, saç, sakal) eklenecek yeni özelleştirme boyutlarının (göz rengi, ten rengi, kaş, mayo/lingerie, kıyafet kategorileri) tam taksonomisi.

> HEX değerleri "stilize karton render" için önerilen değerlerdir; gerçek iris/ten renklerinin ortalamalarından türetilmiş pratik paletlerdir, klinik ölçüm değildir.

---

## 1. İnsan Göz Renkleri (İris Paleti)

### 1.1 Bilimsel arka plan (kaynak: Wikipedia "Eye color")
- İris rengini belirleyen temel faktör **melanin yoğunluğu** ve iris tabakalarındaki **yapısal ışık saçılmasıdır** (Tyndall/Rayleigh etkisi). Mavi ve gri, pigmentten değil ışık saçılmasından gelir; stroma'da melanin yoksa iris mavi görünür.
- **Yeşil ve ela (hazel):** düşük-orta melanin + sarımsı pigment (lipokrom/lipofuscin) birleşimi. **Amber:** neredeyse yalnızca sarı-altın lipokrom; kırmızı-sarı saçılımı yoktur, bu yüzden mavi halka görülmez.
- **Gri:** maviyle aynı mekanizma ama farklı saçılım dağılımı (Mie saçılması); genelde daha az kollajen/ince stroma.
- **Kırmızı/mor (albinizm):** ciddi albinizmde iris arkasında hiç melanin olmadığı için retina/kapiller kanının kırmızısı öne sızar → pembe-kırmızı iris; transilluminasyon (ışıktan geçme) belirgindir.
- **Yaygınlık (dünya, Wikipedia/derleme):** kahverengi ~%70–79, mavi ~%8–10, ela ~%5, gri ~%3, yeşil ~%2, kırmızı/mor ve heterokromi < %1.
- **Heterokromi:** (a) **Tam (complete):** iki göz farklı renk (ör. biri kahve biri mavi); (b) **Sektörel (sectoral):** aynı irisde farklı renkli dilim (ör. mavi irisde kahve sektör); (c) **Merkez (central/uni-auricular ring):** pupil çevresi halka dış renkten farklı (ör. mavi gözde altın halka). Nedeni düzensiz melanin; kimera, Waardenburg, Horner sendromu, travma, X-inaktivasyonu ile ilişkili.
- **Limbal halka:** kornea-iris sınırındaki koyu halka; gençlikte belirgin, karton stillerde gözü "çerçeveleyen" önemli bir detay olarak önerilir.

### 1.2 Önerilen stilize iris paleti + Türkçe adlar

| # | Türkçe ad | İngilizce / orijinal | Önerilen HEX (iris gövde) | HEX (merkez/halka varyantı) | Not / yaygınlık |
|---|---|---|---|---|---|
| 1 | Açık kahverengi (bal) | Light brown | `#8B5A2B` | dış `#6E4522`, iç `#A97442` | En yaygın aile; sıcak bal tonu |
| 2 | Orta kahverengi | Medium brown | `#5C4033` | `#4A3226` | Fındık-kahve |
| 3 | Koyu kahverengi | Dark brown | `#3B2416` | `#2A180E` | Neredeyse siyah; çoğu nüfus |
| 4 | Siyaha çalan (çok koyu) kahve | "Black-looking" brown | `#1E120C` | parlaklık `#33221A` | Gerçekte çok koyu kahve; iris deseni neredeyse görünmez |
| 5 | Ela | Hazel | `#7B6035` | merkez `#A87E3F`, dış halka `#4E4227` | Yeşil-altın karışımı, ~%5 |
| 6 | Amber (bal-kehribar) | Amber | `#B8860B` | `#C97F15` | Düz altın; saf sarı pigment, nadir |
| 7 | Yeşil | Green | `#4C7A4E` | `#3F6B41` + altın halka `#9C8A46` | ~%2; en "zor" tutturulan ton |
| 8 | Gri | Gray | `#8E9AA5` | koyu varyant `#5F6B75` | Yapısal renk; maviye kayan gri |
| 9 | Açık mavi | Light blue | `#A8C8DC` | `#93BCD9` | Melaninsiz stroma, en yaygın "soğuk" ton |
| 10 | Çelik mavi | Steel blue | `#5D8AA8` | `#4C7A99` | Griden maviye geçiş tonu |
| 11 | Parlak/royal mavi | Royal blue | `#1F4E9C` | `#2A62C4` | Koyu ama doygun mavi |
| 12 | Gece/derin navy | Deep navy | `#12355B` | `#0D2745` | "Koyu göz" mavi ucu |
| 13 | Menekşe/mor | Violet / purple | `#7F6197` | `#6A5ACD` | Gerçekte mavi+kırmızı karışım illüzyonu; fantezi slotu |
| 14 | Pembe-kırmızı (albinizm) | Red/pink (albinism) | `#C97A7A` | `#A83C3C` (kan kırmızısı) | < %1; beyaz saç + soluk tenle eşleşir |
| 15a | Heterokromi — tam | Complete | göz A: `#5C4033` / göz B: `#5D8AA8` | — | Her göze ayrı renk ataması (2 layer seti) |
| 15b | Heterokromi — sektörel | Sectoral | taban `#5D8AA8` + dilim `#5C4033` | — | İrisde renkli "dilim" maskesi |
| 15c | Heterokromi — merkez halkası | Central | dış `#5D8AA8`, iç halka `#B8860B` | — | Pupil çevresi altın/bronx ring |

**UI önerisi:** 12 düz renk + 3 heterokromi preset'i; kahverengi ailesi (4) → ela/amber (2) → yeşil/gri (2) → mavi ailesi (4) → mor + albinizm (2) şeklinde soğuk/sıcak kromatik sıralama.

---

## 2. Ten Renkleri

### 2.1 Fitzpatrick I–V skalası (kaynak: Healthline / NHS / dermatoloji standardı)

| Tip | Türkçe ad | Açıklama | Yanık/bronzlaşma | Tipik HEX (stilize) |
|---|---|---|---|---|
| I | Çok açık, solgun | Her zaman yanar, hiç bronzlaşmaz; çilli, genelde açık saç/göz | Daima yanar | `#F9E7DB` |
| II | Açık | Kolay yanar, minimal bronzlaşır | Genelde yanar | `#F3D6BB` |
| III | Buğday | Önce hafif yanar, kademeli bronzlaşır | Bazen yanar | `#E3B98F` |
| IV | Hafif esmer / zeytuni | Nadiren yanar, kolay koyulaşır | Nadiren | `#C99A6E` |
| V | Koyu esmer | Çok nadiren yanar, derin koyulaşır | Çok nadiren | `#9A6A44` |
| VI | Siyah / abanoz | Hiç yanmaz | Asla | `#4E3126`–`#2E1B14` |

**Referans sektör verileri:**
- **Unicode/Apple emoji** Fitzpatrick modifiyörleri: Type‑1‑2, Type‑3, Type‑4, Type‑5, Type‑6 → pratikte **6 basamak**; standart Unicode 8.0 (2015) ile geldi (Unicode L2 dokümanı, emojipedia, LOINC).
- **Bitmoji (Deluxe, 2018):** TechCrunch'a göre **40 ten rengü** (eski ücretsiz sürümde 25'ti) + 50 saç rengi.
- **Roblox:** 2022'de UAP (User Avatar Program) sonrası ten rengi seçici **renk paleti (color picker)** seviyesine genişletildi — sınırlı preset yerine serbest RGB.
- **Duolingo avatar (2023):** "customise almost everything… hairstyle, body shape, piercings, **skin tones**, accessories"; onlarca kombinasyon, preset ten tonu şeridi.
- **Apple Memoji:** deri tonu, göz, kıl vb. serbest ayar; tonlar **kademeli (ramp) seçici** ile verilir.

### 2.2 Önerilen 10 adımlı avatar ten rampası (çok açık → abanoz)

| Adım | Türkçe ad | HEX | Undertone (alt ton) | Fitzpatrick karşılığı |
|---|---|---|---|---|
| 1 | Porselen | `#F9E7DB` | Soğuk (pembe) | I |
| 2 | Fildişi | `#F3D3B5` | Nötr–sıcak | I–II |
| 3 | Kum beji | `#ECC49E` | Nötr | II |
| 4 | Bal beji | `#E0AE7F` | Sıcak (sarı) | III |
| 5 | Zeytin | `#CFA072` | Sıcak-yeşilimsı (olive) | III–IV |
| 6 | Bronz ten | `#C08A57` | Sıcak | IV |
| 7 | Açık kahve | `#A56E45` | Nötr-sıcak | IV–V |
| 8 | Orta kahve | `#875A38` | Nötr | V |
| 9 | Koyu kahve | `#66422A` | Sıcak-kızıl | V–VI |
| 10 | Abanoz | `#3F2A1F` (derin varyant `#2E1B14`) | Soğuk (kül/mavi alt tonlu) | VI |

**Undertone notu:** Gerçek ten üç alt ton ailesi taşır — **sıcak** (sarı/altın), **soğuk** (pembe/kırmızı, en koyu ve en açık uçlarda baskın), **nötr/olive** (yeşilimsi; Akdeniz/Orta Doğu'da yaygın). Ürün kararına yansıyan pratik: tek 10 adımlık rampa + her adım için opsiyonel **warm/cool/neutral** varyantı (Bitmoji bunu rampa+undertone çaprazıyla 40 ton üretir: 10×4). Gölge/highlight'lar taban rengin koyu/açık türevleri olarak (hue korunarak) üretilmeli; karton stillerde ten değişimi overlay değil **base image recolor**'dur (bkz. §7).

---

## 3. Kaş Şekilleri

Vocab: Benefit/Byrdie listeleri + Wikipedia "Eyebrow" (kozmetik modifikasyon) + The Conversation (tarihî şekiller: iğne ucunda ince 1920'ler kaşı, 1940'larda tekrar kalın; Çin'de "uzak dağ / sarkan incelik / söğüt dalı" adlı şekiller; Heian Japonya'da alın yüksekğine çizilen *hikimayu*; 1871 "kalın kaş" tavsiyesi; birleşik kaş övgüsü - Theocritus).

| # | Türkçe ad | İngilizce | Silüet (5–10 kelime) |
|---|---|---|---|
| 1 | Doğal | Natural | Kemik hattını izler, şekillendirilmemiş, düzensiz uçlar |
| 2 | Kalın/dolgun | Bold/Thick | Baştan kuyruğa yoğun, geniş, düz-çerçeveli blok |
| 3 | Düz | Straight/Flat | Kavis yok; yatay düz şerit, yumuşak köşeli |
| 4 | Yumuşak kavisli | Soft arch | Tepe hafif yuvarlak; klasik, nazik yükselme |
| 5 | Yüksek kavisli | High arch | Belirgin keskin tepe; dramatik kalkık bakış |
| 6 | Açılı | Angled | Keskin köşeli tepe; dışa sivri yükselen V |
| 7 | Yuvarlak | Rounded | Orbita çemberini izler; tam yay, tepe yok |
| 8 | İncelen uçlu | Tapered | İçte geniş, dışa doğru kalem ucu gibi incelir |
| 9 | Tüycük/dağınık | Wispy/Feathered | Seyrek, dağınık kıla benzer teller; yumuşak uç |
| 10 | Birleşik | Unibrow | Burun üstünde ortada birleşen tek continuous şerit |
| 11 | Yüksek yerleşimli | High-set | Küçük gözden uzak durur; geniş alın mesafesi |
| 12 | Alçak yerleşimli | Low-set | Göze yakın oturur; yoğun, kararlı ifade |
| 13 | Çentikli/rajlı | Slit/Shaved brow | Şerit içine atılmış dikey tıraş çizgisi(leri) |
| 14 | İnce kalem kaş | Pencil-thin | 1920'ler stili; son derece ince, kıvrımlı çizgi |
| 15 | Erkek — doğal düz | Male natural | Sütur hizasında düz, geniş, kavis-siz erkek kaşı |
| 16 | Erkek — kalın kirpi | Male bushy | Kırçıl, birbirine girmiş yoğun teller, dağınık uç |
| 17 | Erkek — düşük çatık | Male low-set | Alçak, hafif içe eğik; sert/ciddi bakış |
| 18 | Erkek — düzeltikli | Groomed tapered | Temiz alın, kuyruğu düzenlenmiş, ince-orta kalınlık |

**Ek (tarihî/stil preset adayı):** "Hikimayu" (Heian Japonya: kaşlar tamamen alınıp alın üstüne yeniden çizilir) — fantezi/kostüm preset'i olarak uçlarda durabilir.

---

## 4. Sakal / Bıyık (Yüz Kılı) Stilleri

Ana kaynaklar: Wikipedia "Beard" (Styles bölümü, CC BY‑SA), GQ UK "Every beard style" listesi, joys/grooming literatürü. Kullanıcının istediği tam liste + Türkçe adlar:

### 4.1 Sakal tabanlı stiller

| İngilizce | Türkçe ad | Silüet tanımı |
|---|---|---|
| Clean-shaven | Tıraşlı | Yüzde hiç kıllar yok; sadece gölge yokluğu |
| Light stubble (3-day) | Hafif kireç / 3 günlük | 1–3 mm eşit gölge; çene+üst dudak konturu |
| Medium stubble | Orta kireç (designer) | 4–7 mm sık gölge; yanaklar hafif kontürlü |
| Heavy stubble (5 o'clock) | Ağır kireç | ~1 cm dolgun kireç; boyun temiz, hat belirgin |
| Goatee | Keçi sakalı | Yalnızca çenede bitişik kıl demeti; bıyıksız |
| Circle beard | Çember sakal | Bıyık ağız çevresinde halka olup çene kılla birleşir |
| Chin strap | Çene kayışı | Favorilerden çene altına uzanan ince tek hat çizgisi |
| Chin curtain / Lincoln | Çene perdesi / Lincoln | Çene kayışı + tüm çene kaplı; bıyıksız, "V" perde |
| Balbo | Balbo | Çene kıllı + bıyık, birbirine bağlı değil; favoriler temiz |
| Van Dyke | Van Dyke | Şekilli bıyık + ayrık sivri keçi sakalı, yanaklar tıraşlı |
| Mutton chops | Kuzu pirzola | Dolgun favoriler ağız köşesine iner; çene ve üst dudak temiz |
| Lamb chop | Uzun kuzu pirzola | Mutton chop'un çeneye kadar uzatılmış, gür varyantı |
| Friendly mutton chops | Dost pirzola | Bıyık + uzun favori, çene ve boyun kazılı (Wikipedia) |
| Sideburns only | Yalnız favori | Şakaktan yanak ortasına kadar tek dikey şerit |
| Bandholz | Bandholz | Çok uzun, doğal, taranmamış tam sakal + birleşik bıyık |
| Lincoln short / short beard | Kısa tam sakal | Çene ve çene hattını kaplayan kısa, düzgün tam sakal |
| Full beard | Tam / dolgun sakal | Yanak-çene-çene hattı kıl; bıyık entegre veya ayrı |
| Boxed beard | Kutu kesim | Sert köşeli yanak ve boyun hattıyla çerçeveli tam sakal |
| Anchor | Çapa sakal | Çene hattını izleyen çapa/kanca biçimli kayış; yanaksız |
| Wizard | Büyücü sakalı | Göğse kadar akan çok uzun, dağınık beyaz renkli sakal |
| Ducktail | Ördek kuyruğu | Uca (çene ortasına) doğru genişleyip sivrilerek daralan sakal |
| Verdi | Verdi | Yuvarlak dipli kısa sakal + belirgin bıyık, hafif tıraşlı yanak |
| Fréchet | Fréchet | Uzun ama son derece bakımlı, kenar hattı jilet-net tam sakal |
| Garibaldi | Garibaldi | Geniş, uzun, yuvarlak dipli, "dağınık-temiz" + birleşik bıyık |
| Royal | Royal | Dolgun tam sakal + geniş kıvrık handlebar bıyık |
| Neck beard / neckbeard | Boyun sakalı | Çene/çene hattı kazılı, yalnız boyun bölgesinde kıl |
| Sea captain | Deniz kaptanı | Ortadan uzun, dipte yuvarlak gövdeli, kısa yanaklı sakal |
| Hollywoodian | Holivudyan | Bıyık + çene/çene hattı sakalı, favorilere bağlamaz |
| Reed | Reed | Bıyıklı alt sakal, kulaklara doğru incelen kesik tam sakal |
| Brett | Brett | Çene perdesi fakat favorilere değmeyen ayrık varyant |
| Closed/tied beard | Bağlı sakal | Sikh geleneğinde jel ile aşağı sabitlenmiş sert tam sakal |
| Muslim beard | Sünnet sakalı | Bıyığı kısaltılmış, tam uzatılmış dinsel sakal |
| Designer stubble | Modaya uygun kireç | 80'ler-2010'lar kontürlü kısa sakal, 3–5 mm |
| 10-day stubble | 10 günlük kireç | Uzun, düzensiz ve dağınık geçiş kireci |
| Incipient / patchy | Başlangıç/yer yer | Ergen sakalı; çene ve bıyıkta seyrek çıkıntılar |
| Point / musketeer | Sivri nokta sakal | Çene ucunda sivri nokta gibi toplanan dar üçgen |
| Wickett | Wickett | Çene üstü üçgen keçi sakalı + bıyık, favorilere değmez |
| Walsh | Walsh | Bıyık + favoriler + çene üçgeni, yanaklar kazılı (kurt adam) |
| Walker | Walker | Bıyık çene kıla bağlanır, favoriler ayrık; geniş V |
| Shenandoah | Shenandoah | Uzun, sarkık favori+çene perdesi birleşik gür hat |
| Musketeer | Musketeer | Yuvarlak tam sakal + ayrık düz bıyık; yanak tıraşlı değil |
| Gasometer | Gasometer | Ayrı kıvrık bıyık + ayrı çene sakalı; yanak ve çene hattı temiz |
| Old Dutch | Eski Felemenk | Favorilerden bağlanan, dipte dışa açılan çok geniş bıyıksız sakal |
| Hulihee | Hulihee | Çene tıraşlı; bıyığa bağlı iri pirzolalar (ters mutton chop) |
| Stashburns / Lemmy | Lemmy tarzı | Favoriler çenede bıyık üstüne kıvrılır; çene açık |
| Monkey tail | Maymun kuyruğu | Favoriden çene çevresine dolaşan tek continuous hat |
| Glitter beard | Simli sakal | Sim/pul kaplı dekoratif sakal (efekt preset adayı) |
| Oakley | Oakley | "Ne Fransız ne tam" hibrit; çene+yanak karışık hacim |

### 4.2 Bıyık (mustache) tabanlı stiller

| İngilizce | Türkçe ad | Silüet tanımı |
|---|---|---|
| Pencil mustache | Kalem bıyık | Üst dudakta ince, düz kurşun kalem çizgisi |
| Walrus | Valentine / mors bıyığı | Kalın, bol, dudakları örten aşağı sarkık küt bıyık |
| Handlebar | Kıvrık bıyık | Uçları yukarı kıvrılmış, simetrik kanatlı geniş bıyık |
| Chevron | Chevron | Geniş yay biçimli, aşağı sarkmayan düz dolgun bıyık |
| English | İngiliz bıyığı | Çok ince; ağız köşelerinin ötesine yatay uzar |
| Imperial | İmparatorluk bıyığı | Uzun, sivri, yana/kırıkça kıvrılmış Fu Manchu varyantı |
| Fu Manchu | Fu Manchu | İnce, uzun, dudakların iki yanından aşağı sarkar |
| Horseshoe | At nalı bıyık | Bıyık çene hattına bağlı uzar; U/at nalı çerçeve |
| Royal | Royal bıyık | Handlebar + çene üçgeni ile birlikte geniş çift stil |
| Barista / stubble mustache | Kireç bıyık | Kısa, bakımlı; dudak üstü gri gölge şerit |
| Gabor | Gabor | Dolgun kıvrık handlebar; ucuna doğru yukarı burkulur |
| Toothbrush | Diş fırçası | Dar dikdörtgen; dudak ortasında kısa blok (Chaplin) |
| Dali | Dalí bıyığı | Aşırı uzun, yukarı-filtre şeklinde iki sivri anten kıvrım |
| Soul patch | Ruh bitişi | Alt dudak ile çene arasında tek küçük üçgen küm |
| Freemasonry | Mason bıyığı | Kalın, geniş; burun tabanına dayanan küt üst çizgi |
| Hungarian | Macar bıyığı | Aşağı sarkık bol teller; dudak köşelerinden çeneye iner |
| Natural | Doğal bıyık | Bakımsız, yayvan ve eşit; orijinal hat ile bırakılır |

> **Slot mimarisi önerisi:** Sakal ve bıyık ayrı slot olabilir (15 sakal × 8 bıyık kombinasyon patlamasını önlemek için Wikipedia'nın gösterdiği gibi "combo stiller" — Circle beard, Van Dyke, Royal vb. — tek bir preset olarak paketlendi).

---

## 5. Mayo / Bikini / İç Giyim (Kadın + Erkek) — Siluet Kapsama Analizi

Referans manken: **beyaz atlet (askılı üst) + beyaz şort** giyen基础 gövde. "Kapsama" = katmanın bu bölgeyi ne ölçüde boyadığı; "açığa çıkan" = atlet/şortun örttüğü ama mayonun örtmediği alan.

### 5.1 Kadın

| Öğe | Türkçe ad | Kapsama (torso/alt gövde) | Atlet+şorta göre fark |
|---|---|---|---|
| Classic one-piece (maillot) | Klasik tek parça mayo | Omuz askısı hariç gövde: göğüsten kalça altı | Atlet yerine geçer + şortu da kapsar; tek layer |
| Plunge one-piece | Derin V'li tek parça | Aynı, göğüste derin V açılır | V çizgisi içindeki göğüs dekoltesi açık |
| High-cut one-piece | Yüksek kesim (80s) mayo | Belden yukarısı mayonun; bacak oyukları kalça kemiğinde | Yan kalça/kasık açık; şort paçaları görünür |
| Cut-out one-piece | Kesik/oyuklu mayo | Gövdede bel veya göğüs altı "delik" | Bel bölgesinde skin visible (alpha hole) |
| Monokini | Monokini | Yalnız üst kup + alt parça; orta göbek çıplak | Torso büyük ölçüde açık; iki ayrı bant |
| Tankini | Tankini | Uzan atlet-benzeri üst + ayrı alt | Atalet en yakın; kumaş kaplama daha bol |
| Swim dress | Etekli mayo | Üst mayo + kalçaya kısa etek fistan | Şort yerine etek silueti; uyluk üstü açık |
| Triangle bikini top | Üçgen bikini üstü | Sadece areola+memenin alt-üst üçgeni | Üst meme, dekolte, omuz tamamen açık |
| Bandeau | Strapless bandeau | Düz şerit; meme hattı boydan boya | Üst göğüs + omuzlar açık, askısız şerit |
| Halter | Boyun bağlamalı | Üçgen + ense bandı | Yan göğüs açık, omuz/ense bandı çizgisi |
| Underwire/padded | Destekli/telsiz sütyen tipi | Kupa biçimli, tel çizgili, göğsü kaldırır | Kupa üst hattı atletten daha dar kesim |
| Bikini bottom (classic) | Bikini alt (klasik) | Bikini hattı: kasık + kalça yarısı | Şortun bel/boy uyluk örtüsü kalkar |
| High-waisted bottom | Bel altı yüksek | Göbeği de örten eski-usul | Bel üstü kapatılır — atletin altında birleşir |
| Hipster bottom | Kalça kesim | Bel kemiğine oturan geniş yan panel | Kasık + yan kalça; orta uyluk serbest |
| Boyshort bottom | Boxer/short alt | Kasık + uyluk üstü kısa paça | Şorta en yakın alt parça; bacakta dar paça |
| Cheeky / Brazilian | Yarım kaplı (Brazilian) | Kalçanın yarısı açık; çapraz kesim | Arka kaplama şorttan belirgin küçük |
| Thong | String alt | Kasık şeridi + bel bandı; kalça tamamen açık | Arkada neredeyse hiç kapsama (back-view risk) |
| Bikini set (takım) | İki parça bikini | Üçgen/düz üst + alt | Atlet+şort ikilisinin renkli versiyonu |
| Rash guard | Rashguard (UVC tişört) | Tam gövde tişört örtüsü, uzun/yarım kol | Atletten daha tam; omuz+kol eklenir |
| Burkini | Burkini / örtünme mayosu | Baş-üst-torso-kol-bacak tüm örtü + eşarp | En yüksek kapsama; silhouette tam kumaş |
| Wetsuit | Dalış tulumu (neopren) | Belden boyun + kol/bacak, %80–90 gövde | Ağırlık/parlak malzeme kartonunda farklı |
| Bralette | Soft bralette | Sadece iki meme üçgeni, ince şerit askı | Atletin çok daha dar karşılığı |
| Longline bra | Uzun bantlı sütyen | Meme + kaburga hattına kadar şerit | Bandı altına uzanan geniş bant |
| Bodysuit | Tulum body | Gövde iç çamaşırı; sütyen+brief birleşik | Monokini benzeri ama kumaş dokusu şeffaf/dantel |
| Chemise / babydoll | Gömlik / babydoll | Gece giyim; geniş A-kesim üst, kısa etek | Atletten geniş; şort tamamen açıkta kalabilir |
| High-waisted brief (iç) | Bel altı külot (iç) | Göbek + tüm kalça ve kasık | Şorta göre daha dar ve yüksek bel çizgisi |
| Thong (iç) | String külot (iç) | Dar bel şeridi + üçgen ön | Minimal kapsama; yandan neredeyse çizgi |
| Garter / korset set | Jartiyer korset set | Bel-kalça iskelet; bacak bandı + askılar | Dikey şeritler + yatay kemer; çoğu bölge açık |

### 5.2 Erkek

| Öğe | Türkçe ad | Kapsama | Şort örtüsüne göre fark |
|---|---|---|---|
| Swim briefs | Slip mayo | Kasık + kalça yarısı; Y-bantlı üçgen | Şort paçaları tamamen kalkar |
| Square-cut briefs | Yarım slip mayo | Slip + kare paça uyluk başı | Slip'in aşağı genişletilmiş hali |
| Swim trunks | Mayşort (kısa) | Bel-üstü uyluk; şortla aynı bölge | Şort katmanının doğrudan renkli karşılığı |
| Board shorts | Boardshort (uzun) | Dize kadar gevşek şort | Şorttan daha uzun paça; alt bacak açık |
| Jammers | Jammer / dizi | Diz üstü sıkı eşofmay tipi | Şort + boksor paça birleşimi |
| Speedo jam | Yarım jammer | Uyluk ortasına kadar sıkı şort | Trunks ile jammer arası |
| Rash guard | Rashguard | Tam gövde + kol, sıkı | Atlet yok — tişört tam kapatma |
| Swim shirt | Yüzme gömleği | Gevşek yarım kol üst | Atlet+Kollu arası |
| Wetsuit (shorty) | Shorty tulum | Gövde + diz üstü paçalar, kollu/kolsuz | Tam torso + uyluk üstü neopren |
| Full wetsuit | Tam dalış tulumu | Bilek-boyun komple, %95 örtü | Vücut neredeyse tamamen kapanır |
| Beach pants | Plaj pantolonu | Bileğe kadar gevşek paça | Şort + uzun bacak kumaşı (alt slot) |
| Towel sarong | Pareo / havlu sarma | Bel-altı tek omuz veya bel örtü | Tek çapraz/kısa katman; simetri bozar |

> **Slot eşlemesi:** Mayolar mevcut `top`+`bottom` (veya tek parçalı için `dress`) slotlarına; bikini setleri `top`+`bottom` ikilisiyle; iç giyim aynı slotların "iç" etiketli alt kümesine gider.

---

## 6. Yaygın Avatar Uygulamalarında Kıyafet Kategorizasyonu

**ZEPETO Studio (dokümante kategoriler):** Dress (mini dress, long dress, casual, suit), Top (T-shirt, shirt, hoodie, crop top), Outwear (short/medium/long), Pants (short/medium/long), Skirt (short/medium/long), Socks (low cut, ankle, knee high, thigh high, high waist), Footwear (shoes, sneakers, sandal, boots), Hair (short/medium/long/tails/special), Headwear (mask, accessory, hat), Eyewear (fashion, shades, contacts), Jewelry (bracelet, necklace, earring), ACC (bags, handwear, nail art, accessory mask, wing), Special bodysuit (special mask/bodysuit). → **Vücut parçası bazlı slot + alt-tür listesi; "occasion" (partiya/plaj) arama/tema etiketiyle çözülür.**

**Bitmoji:** Editörde vücut parçası sekmeleri (Body, Face, Hair, Tops, Bottoms, Shoes, Accessories); mağaza tarafında **koleksiyon/tema paketleri** (okul, spor, parti, bayram, meslek kostümleri) + Deluxe'ta ten/saç/genişleyen seçenekler (TechCrunch: 40 skin tones, 50 hair colors).

**Roblox:** Katalog vücut bölgesi + aksesuar türlerine göre (Upper Body, Lower Body, Dress, Shoes, Accessories); "occasion" yerine **tag/tema araması** (casual, formal, beach, gym). UAP ile ten rengi serbest palet.

**Duolingo:** Vücut parçası değil **"look" temalı avatar kıyafet suit'leri** + mix-match (saç, ten, aksesuar, piercing); kıyafet grupları eğlence temalı (wizard, uzay, sporcu vb.).

**Apple Memoji:** Kıyafet yok (baş/omuz portresi) → sadece yüz özellikleri.

**Pratik çıkarım (Sigo için):** İki eksen birleştir: **(A) mekanik slot** — üst/alt/tüm-beden/ayakkabı/baş/aksesuar — PNG katman mimarisinin gereği; **(B) bağlam etiketi/koleksiyonu** — `günlük`, `parti/gece`, `plaj-havuz`, `uyku-pijama`, `spor`, (opsiyonel `resmi/iş`, `mevsimlik`). Aynı "top" slotundaki crop top hem günlük hem parti etiketi taşıyabilir; kategori = arama/raflama etiketi, slot = render katmanı. Plaj ürünleri (mayo/bikini) mekanik olarak top/bottom/dress slotlarını yeniden kullanır → yeni slot gerekmez; lingerie ayrı "iç" etiketiyle aynı slotlarda durur.

---

## 7. Teknik Risk Notu (768×1024 tuval, ~100 px genişlikte kafa, PNG overlay pipeline)

Mevcut pipeline: `base_male.png` / `base_female.png` 768×1024; kıyafetler `wardrobe.py` / `layerize.py` ile tam-pozisyon PNG overlay (manifest: `f1/f2/m1… top/bottom/shoes` katmanları). Bu geometride **kafa ~100 px** → tek göz **~12–16 px genişlik, ~8–12 px yükseklik**, iris ise ~**4–6 px**. Değerlendirme:

| Özellik | Overlay (PNG katman) | Base recolor (gerekli/yüksek risk) | Gerekçe |
|---|---|---|---|
| **Göz rengi** | ⚠️ ancak **önerilmez** | ✅ **iris bölgesi yeniden renklendirme** (~6 px mask) | 12 px'lik katmanda kenar yumuşatma/aliasing baskın; sub-piksel kaydırma her kompozisyonda titreme yapar. İris ~4–6 px → desen (halka, heterokromi dilimi) okunmaz. Çözüm: taban yüzde iris maskesi + ton-tint (her göz için 2–3 px'lik "gradient"ı base art'a gömülü tut) ya da 2× (1536×2048) asset + downsample. |
| **Heterokromi** | ❌ overlay yetmez | ✅ iki ayrı iris tint'i (sol/sağ maske) | Sektörel/tam heterokromi göz başına farklı renk = kombinasyon çarpanı; programatik tint (sol/sağ + dilim maskesi) asset patlamasını önler. |
| **Ten rengi** | ❌ (overlay olarak imkânsız değil ama yanlış) | ✅ **base image recolouring** | Tüm vücut (kafa, boyun, kol, bacak ~%40 piksel) + her gölge/highlight aynı anda kaymalı; alpha-overlay saç/kıyafet kenarlarında halo üretir. Doğru yol: mevcut `process.py` hattına hue-LUT/duotone-tint adımı — 10 rampa tonu × 2 base (m/f) = 20 render; Undertone varyantı (warm/cool/neutral) LUT ile 3×'e çıkar ama overlay sayısını artırmaz. |
| **Kaş** | ✅ **uygun overlay** | — | Her kaş ~35–45 px genişlik, 6–12 px kalınlık; 100 px kafada yeter çözünürlük. İnce "kalem kaş" (1–2 px) ve "çentik" (1 px şerit) aliasing riskli → 2× render + downsample. Konum sabit (base çizim), varyasyon yalnız silüet PNG. |
| **Sakal/bıyık** | ✅ **uygun overlay** (zaten slot var) | — | Çene genişliği ~90 px; en ince stiller (kalem bıyık 2 px) kenar yumuşatmalı ama okunur. Kireç (stubble) stilları için doku noise'u 1×'de çamurlaşır → %25 opaklık + hafif desen yerine render-time stipple önerilir. Kombinasyon sayısı (sakal×bıyık) için preset combo'lar. |
| **Mayo/lingerie (kadın)** | ✅ overlay (mevcut top/bottom/dress slot) | — | Bikini üçgeni ~30–50 px bölgeler; atlet-şort bazlı mankene tam oturur (aynı mask alanı). ⚠️ Askılar 2–3 px: string/thong bel bandı ve monokini şeritleri aliasing'e duyarlı — 2× render. ⚠️ Thong/cheeky **arka görünüm** gerektirir; şu an yalnız ön frame var → back-view base yoksa "kaplama iddiası" okunmaz. |
| **Mayo (erkek)** | ✅ overlay | — | Slip ~40×45 px, boardshorts mevcut şort katmanıyla aynı alan; en düşük riskli grup. |
| **Kategori/raflama** | — | — | Slot sayısı sabit kalır (üst/alt/tüm-beden/ayak/baş); occasion yalnız metadata etiketi — teknik risk yok, UI kararı. |

**Özet risk sırası (yüksek→düşük):** ten rengi (recolor zorunlu) > heterokromi/iris deseni (≤6 px detay) > ince askı/bant overlay'leri > kaş/kalem bıyık > standart mayo/bikini overlay'leri > sakal-bıyık overlay'leri > uzun kol/pantolon overlay'leri (mevcut pipeline'da kanıtlı).

---

## Sources

- [Wikipedia — Eye color](https://en.wikipedia.org/wiki/Eye_color) (mechanisms, heterochromia, albinism, limbal ring, prevalence)
- [Wikipedia — Beard](https://en.wikipedia.org/wiki/Beard) (Styles bölümü: Garibaldi, chin curtain, chin strap, circle beard, Van Dyke, Verdi, Hollywoodian, Reed, Royale/Imperial, neckbeard, Brett, Hulihee, friendly mutton chops, Lemmy, Old Dutch, designer stubble, sea captain, soul patch, tied/Oakley vb.)
- [GQ UK — Every beard style and inspiration image a man could need](https://www.gq-magazine.co.uk/grooming/article/best-beard-styles) (anchor, chin strap, full, long, goatee, close stubble, boxed, mutton chops, frechet vb.)
- [Wikipedia — Eyebrow](https://en.wikipedia.org/wiki/Eyebrow) (kozmetik modifikasyon: unibrow, pencil brow, shaving/slitting, hikimayu, thick brows)
- [The Conversation — Friday essay: shaved, shaped and slit – eyebrows through the ages](https://theconversation.com/friday-essay-shaved-shaped-and-slit-eyebrows-through-the-ages-123872) (tarihî şekiller: iğne-ince 1920'ler, 1940 kalın, Çin/JP şekil adları, threading)
- [Healthline — Fitzpatrick Scale for Skin Types](https://www.healthline.com/health/fitzpatrick-scale) (I–VI tanımları)
- [Unicode L2 — Emoji Modifier Fitzpatrick proposal](https://www.unicode.org/L2/L2015/14173r-emoji-fitzpatrick.pdf) (Type-1-2 … Type-6, 6 basamak)
- [TechCrunch — Snapchat enhances Bitmoji with 1.9 septillion avatar options](https://techcrunch.com/2018-01-30/bitmoji-deluxe/) (40 skin tones, 50 hair colors)
- [Refinery29 — How To Use Bitmoji Deluxe Skin Tone Hair Color Options](https://www.refinery29.com/en-us/2018-01-189347/bitmoji-deluxe-snapchat) (Deluxe 40 vs eski 25 ton)
- [Roblox DevForum — expanding skin tone options in the avatar editor](https://devforum.roblox.com/t/1779557) (UAP ten rengi color picker, 2022)
- [Duolingo Blog — Become a Duolingo character with our new Avatars!](https://blog.duolingo.com/avatar-creator/) (skin tones + hairstyle/body/accessory customization)
- [Apple Support — Create a Memoji in Messages](https://support.apple.com/guide/iphone/create-a-memoji-iph87a2e0a49/ios) (özelleştirilebilir ten/göz)
- [ZEPETO Studio — Category Guidelines](https://docs.zepeto.me/studio-guide/category-guidelines) (dress/top/outwear/pants/skirt/socks/footwear/hair/headwear/eyewear/jewelry/ACC/special bodysuit slot taksonomisi)
- [Joy Sports Wear — Types of Swimwear Guide (women & men)](https://www.joysportwear.com) (one-piece varyantları, top/bottom kesimler, tankini, board shorts, jammers, burkini, rash guard)
- [Wikipedia — List of hairstyles](https://en.wikipedia.org/wiki/List_of_hairstyles) (saç/kaş/yüz-kılı adlandırma referansı)
- [Burst & Taper — Men's Hairstyles: 42 Types of Haircuts for Men](https://burstandtaper.com/) (erkek silüet adı referansı)
