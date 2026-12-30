# Sigo Karakter Stüdyosu — Saç Stili & Renk Taksonomisi Araştırması

**Tarih:** 28 Aralık 2026
**Amaç:** 3D karton avatar "karakter builder" için saç kataloğunu genişletme. Kes-out katman (silüet) + tek renk boyama (recolor) mimarisine göre önceliklendirme.

---

## 0. Mevcut Durum (kod doğrulaması)

`C:\tire\app\src\features\avatarBuilder\wardrobe.generated.ts` içindeki `designKey: 'character.design.*'` taraması:

| Slot | Mevcut designKey'ler | Not |
|---|---|---|
| Kadın hair | `sleek` (katmansız temel), `longStraight`, `longWavy`, `ponytail`, `bun`, `bob` | 5 aktif silüet + temel |
| Erkek hair | `buzz` (katmansız temel), `quiff`, `curly`, `sidePart`, `longFlow`, `manBun` | 5 aktif silüet + temel |
| Bearded | `fullBeard`, `shortBeard`, `stubble`, `mustache`, `goatee`, `cleanShaven` | — |
| Saçta kullanılmış colorKey | `black`, `brown`, `blonde`, `auburn`, `pink` | Sistemde ayrıca `blue`, `red`, `green`, `lavender`, `burgundy`, `grey`, `white`, `beige`, `blush` gibi anahtarlar kıyafet için mevcut; çoğu saçta yeniden kullanılabilir. |

**Kural:** Bangs (kâkül) hattı, toplam uzunluk, volüm kütlesi ve toplanma şekli değişiyorsa → yeni silüet. Sadece dalga kıvrımı/ton değişiyorsa → recolor veya doku varyantı.

---

## 1. Kadın / Kız Saç Stilleri

### 1.1 Bob & kısa kesim ailesi

| İngilizce ad | Türkçe ad | Siluet tarifi | Mevcut mu? | Öncelik |
|---|---|---|---|---|
| Classic blunt bob | Düz Bob | Çene hattında keskin, düz, katmansız kapanış | Var (bob) | — |
| French bob | Fransız Bob | Çok kısa çene üstü, alın kâkülüyle dikdörtgen küt | Yok | P1 |
| Stacked / graduated bob | Kademeli Bob | Enseye doğru yığılan hacim, önde uzun | Yok | P1 |
| A-line bob | A Kesim Bob | Öne inen keskin açı, arkada kısa üçgen | Yok | P1 |
| Asymmetric bob | Asimetrik Bob | Tek taraf çene, diğer taraf omuz uzunluğu | Yok | P2 |
| Wavy lob | Dalgalı Uzun Bob | Omuz hizası, gevşek S dalgaları, dağınık uç | Yok | P1 |
| Curly bob | Kıvırcık Bob | Çene çevresinde yuvarlak bukle kütlesi | Yok | P1 |
| Bixie | Bixie (Bob-Pixie) | Bob uzunluğunda ama pixie gibi katmanlı, kulak açık | Yok | P2 |
| Pixie cut | Pixie | Çok kısa, ense ve kulaklar açık, yuvarlak kafa formu | Yok | P1 |
| Side-swept pixie | Yan Süpürmeli Pixie | Tek omza/aşağı süpürülen uzun perçem, kısa geri | Yok | P2 |
| Undercut pixie | Kazıntılı Pixie | Yan/ense kazılı, üstte yumuşak kısa kütle | Yok | P2 |
| Long pixie / shaggy pixie | Uzun Pixie | Ense ve perçem uzun, dağınık kısa kütle | Yok | P3 |
| Bowl / mushroom cut | Kâse Kesim | Kafayı çevreleyen kesintisiz yuvarlak kasket hattı | Yok | P2 |
| Buzz (kadın) | Kazıtma | Sıfıra yakın tek tip tıraş, kafa derisi görünür | Yok | P3 |
| Shingle bob | Shingle Bob | Razörle V kırpılmış ense, kubbe üst | Yok | P3 |
| Pageboy | Pageboy | Bob uçları içe kıvrık, perçemli, kask gibi | Yok | P3 |

### 1.2 Katmanlar & orta/uzun kesimler

| İngilizce ad | Türkçe ad | Siluet tarifi | Mevcut mu? | Öncelik |
|---|---|---|---|---|
| Long layers | Uzun Katlı | Omuz altı, basamaklı V uçlar, üstte hacim | Yok (longStraight düz uçlu) | P1 |
| Face-framing layers | Yüz Çevreleyen Katlar | Önde yüze inen kısa basamaklar, arkada uzun | Yok | P2 |
| Butterfly cut | Kelebek Kesim | Yüz çevresi kısa kat + arkada uzun, kanat açılımı | Yok | P2 |
| Shag | Shag | Dağınık choppy katlar, perçem, 70'ler kütlesi | Yok | P1 |
| Modern shag with bangs | Kâküllü Shag | Kalın düz kâkül + omuzda tüylü katlar | Yok (shag ile paylaşır) | P2 |
| Wolf cut | Kurt Kesim | Tepede yoğun külah hacmi, uçlarda seyrelerek mullet | Yok | P1 |
| Feathered layers | Tüylü Katlar | Dışa kavisli tüy uçlar, orta uzunluk, yan ayrım | Yok | P2 |
| Blunt cut / one-length | Tek Uzunluk Düz | Omuz altı, makasla kesilmiş düz ağırlık perdesi | Yok | P2 |
| Collarbone cut | Köprücük Kesim | Tam köprücük hizası, hafif içe kavis | Yok | P3 |
| The Rachel | Rachel Kesim | Omuz çevresi kare katlar, içe kıvrık uçlar | Yok | P3 |
| Curtain bangs + long | Perde Kâkül | Ortadan ayrılan perçem, uzun düz gövde | Yok | P1 |
| Micro bangs + long | Mikro Kâkül | Alın ortasında kısa ince perçem, gerisi uzun | Yok | P3 |
| Hime cut | Hime Kesim | Yanlarda çene hizası iki tutam, arkada düz uzun | Yok | P1 |
| U-cut / V-cut back | Arkadan V/U | Uzun düz, arkada derin V ya da yuvarlak bitiş | Yok | P3 |
| Taper cut | İnce Uçlu Kesim | Ense doğru kademeli kısalan düz, doğal bitiş | Yok | P3 |
| Mullet (feminen) | Mullet | Önde kısa-orta, arkada dik uzun kuyruk perdesi | Yok | P2 |
| Broccoli/taper hybrid | Brokoli Kesim | Tepede yuvarlak dolgun, ensede ince perçem | Yok | P3 |
| Surfer waves | Sörf Dalgası | Orta-uzun, tuzlu dağınık geniş S dalgalar | Kısmen (longWavy'ye yakın) | P3 |
| Mermaid waves | Deniz Kızı Dalga | Bele yakın uzunluk, çok geniş derin bukle bandı | Kısmen | P2 |
| Big hair / 80s blowout | 80'ler Fön | Yüzü çevreleyen dev rüzgârlı hacim küresi | Yok | P2 |

### 1.3 Kıvırcık & afro tekstür ailesi (2A–4C)

| İngilizce ad | Türkçe ad | Siluet tarifi | Mevcut mu? | Öncelik |
|---|---|---|---|---|
| Type 2 wave long | 2. Tip Dalgalı Uzun | Geniş S dalgası, düzden kabarık geçiş | Var (longWavy) | — |
| 3A loose curls | Gevşek Bukle | Parmak kalınlığında spiral bukleler, omuz hacmi | Yok | P1 |
| 3B-3C tight curls | Sık Kıvırcık | Kalem kıvrımı yoğun bukle, yuvarlak geniş kütle | Yok | P1 |
| 4A-4C coils / TWA | Bükümlü Kısa | Kafa derisine yapışık mini kıvrım/boncuk dokusu | Yok | P2 |
| Afro | Afro | Kafa çevresinde tam yuvarlak hale, geniş hacim | Yok | P1 |
| Fro-hawk | Fro-Hawk | Oval dikleştirilmiş afro, yanlar basık | Yok | P2 |
| Twist-out | Büküm Açık | Belirli S-zincir kıvrımlar, omuzda canlı kütle | Yok | P3 |
| Sponge twist | Sünger Kıvırcık | Silindir mini kıvrımlar, orta küresel hacim | Yok | P3 |
| Wash-and-go curls | Doğal Kıvırcık | Omuzda ıslak görünümlü dağınık bukle kümesi | Yok | P2 |
| Ringlets | Zülüf Bukle | Düzenli dikey spiral tel ziller, uzun | Yok | P3 |
| Finger waves | Parmak Dalgası | Başa yapışık S yatık dalga dokusu, kısa bob | Yok | P3 |
| Perm curly bob | Permalı Bob | Eşit küçük burgu bukleler, çene çevresi kafa | Yok | P3 |

### 1.4 Örgü, büküm & locs

| İngilizce ad | Türkçe ad | Siluet tarifi | Mevcut mu? | Öncelik |
|---|---|---|---|---|
| Box braids | Kutu Örgü | Ense boyunca çok sayıda uzun ince örgü ipi | Yok | P1 |
| Knotless braids | Knotless Örgü | Köksüz başlayıp bele inen yumuşak uzun ipler | Kısmen (box ile paylaşır) | P3 |
| Cornrows | Mısır Örgü | Kafa derisine işlenmiş paralel düz sıralar | Yok | P1 |
| Fulani / side cornrows | Fulani Örgü | Yanlara toplanan uzun sıralar, yüzü çerçeveler | Yok | P3 |
| French braid | Fransız Örgü | Tepeden inen tek kalın örgü sırt şeridi | Yok | P2 |
| Dutch braids (boxer) | Hollanda Örgü | İki kabartılı örgü, at kuyruğu gibi dışarıda | Yok | P1 |
| Fishtail braid | Balık Kuyruğu Örgü | Tek ince dokulu uzun kuyruk, kıyafet üstü | Yok | P3 |
| Goddess braids | Tanrıça Örgü | Kalın kabartılı sıralar + açık bukle uçlar | Yok | P2 |
| Boho braids | Boho Örgü | İpler arasına dağınık açık saç halkaları | Yok | P3 |
| Crown braid | Taç Örgü | Baş çevresinde halka olmuş tek örgü bandı | Yok | P2 |
| Braided ponytail | Örgü At Kuyruğu | Yüksek topuz + tek uzun örgü kuyruk | Yok | P2 |
| Bubble braid | Balonlu Saç | Bantlarla şişirilmiş yuvarlak topuzlu kuyruk | Yok | P3 |
| Locs / dreadlocks | Locks | Uzun kalın ipli/rope kütle, omuz ve sırt | Yok | P1 |
| Starter locs | Başlangıç Locs | Kısa sık büküm silindirleri, kafaya yakın | Yok | P3 |
| Man bun locs | Locks Topuz | Yuvarlak topuzda sarılı uzun locks | Yok | P3 |
| Stitch braids | Dikiş Örgü | Yatay çizgili dikiş desenli düz sıralar | Yok | P3 |
| Micro braids | Mikro Örgü | Yüzlerce çok ince uzun tel örgü | Yok | P3 |

### 1.5 Topuzlar & yarım toplamalar

| İngilizce ad | Türkçe ad | Siluet tarifi | Mevcut mu? | Öncelik |
|---|---|---|---|---|
| Top knot | Tepede Topuz | Tepede sıkı yuvarlak topuz, boyun çıplak | Var (bun) | — |
| Messy bun | Dağınık Topuz | Pürüzlü, saçlıktan kaçan telli yuvarlak topuz | Var (recolor/doku) | — |
| Chignon | Chignon | Ense dibinde sıkı düşük yassı topuz | Yok | P1 |
| French twist | Fransız Büküm | Ense boyunca dikey bükülmüş ince uzun kule | Yok | P2 |
| Space buns / double buns | Uzay Topuzları | İki yanda simetrik ikiz topuz küresi | Yok | P1 |
| Half-up half-down | Yarım Topuz | Üst topon, alt uzun dökümlü; iki katmanlı silüet | Yok | P1 |
| Low ponytail | Alçak At Kuyruğu | Ense hizasında yumuşak dökülen kuyruk | Kısmen (ponytail yüksek) | P2 |
| Side ponytail | Yan At Kuyruğu | Tek omza düşen yana alınmış kuyruk | Yok | P2 |
| High sleek pony | Sıkı Yüksek Kuyruk | Kazınmış gibi gergin, çok uzun ince kuyruk | Kısmen (ponytail) | P3 |
| Pigtails (double) | İki Büklüm | İki yanda simetrik sarkan kısa-orta kütle | Yok | P2 |
| Ponyhawk | Mohawk Kuyruk | Sırt şeridi dik, uçları kuyruk gibi bağlı | Yok | P3 |
| Updo with tendrils | Perçemli Total | Yuvarlak ense topuzu + yüze düşen ince teller | Yok | P2 |
| Beehive | Kovan Saç | Dikey yükselen kubbe, tepe bombeli | Yok | P3 |
| Bouffant | Kabartma | Perçemde tepe hacmi, arkada döküm | Yok | P3 |
| Victory rolls | Zafer Kıvrımı | Perçemde iki simetrik içe rulo | Yok | P3 |

---

## 2. Erkek / Erkek Çocuk Saç Stilleri

### 2.1 Kısa kesimler & fade ailesi

| İngilizce ad | Türkçe ad | Siluet tarifi | Mevcut mu? | Öncelik |
|---|---|---|---|---|
| Buzz cut | Kazıtma | Tek tip çok kısa, kafa formu yuvarlak | Var (buzz) | — |
| Induction cut | Asker Tıraşı | Sıfıra yakın, neredeyse kel parlaklık | Yok | P3 |
| Crew cut | Kısa Askeri | Önde dik kısa tepe, arkaya kademeli kısalma | Yok | P2 |
| Ivy League | Kolej Tıraşı | Tarağa izin verecek uzunlukta düzgün kısa | Yok | P3 |
| Caesar cut | Sezar Kesim | Öne taralı kısa, alında düz kısa kâkül şeridi | Yok | P2 |
| French crop | Fransız Krop | Doku­lu öne düşen perçem + bitişik yan fade | Yok | P1 |
| Textured crop | Doku­lu Krop | Üstte dağınık kırpık tutaklar, karmakarışık kısa | Yok | P1 |
| Edgar / bro tassel | Edgar Kesim | Alında düz ağır küt perçem, yanlar fade | Yok | P2 |
| Flat top | Düz Tepe | Üstü masa gibi düz, kutu siluetli kısa | Yok | P2 |
| High top fade | Yüksek Fade | Yanlar kazılı, tepede dik dörtgen yüksek blok | Yok | P1 |
| Buzz with fade | Fade'li Kazıtma | Sıfır üst + kulağa tırmanan degrade; minimal | Yok | P2 |
| Taper fade | Kademeli Bitiş | Şakak-ense yumuşak kısalma, üst uzun | Yok | P3 |
| Skin fade | Sıfıra Fade | Kulak üstü tıraş parlak degrade | Yok | P3 |
| Burst fade | Patlama Fade | Kulak çevresi yarım daire tıraş, ense uzun | Yok | P2 |
| Drop fade | Düşen Fade | Kulak arkasına inen kavisli degrade hattı | Yok | P3 |
| Bald / shaved | Kel / Tıraşlı | Saç katmanı tamamen yok, çizgi hat yok | Yok | P2 |
| Buzz with design | Desenli Kazıtma | Kazıtmada çizilmiş figür/çizgi deseni | Yok | P3 |

### 2.2 Orta uzunluk & şekillendirilmiş

| İngilizce ad | Türkçe ad | Siluet tarifi | Mevcut mu? | Öncelik |
|---|---|---|---|---|
| Quiff | Karizma | Önde yukarı-geri kalkık hacim, yanlar kısa | Var (quiff) | — |
| Pompadour | Pompadour | Alından yukarı büyük boru hacim, arkada döküm | Yok | P1 |
| Slick back | Taralı Geri | Baştan sona geriye düz parlak, hacimsiz hat | Yok | P1 |
| Side part | Yan Ayırma | Net yan ayrım, tarakla simetrik kanat | Var (sidePart) | — |
| Comb over | Tarama Geçiş | Uzun üst, bir yana atlanmış geniş örtü | Yok | P2 |
| Middle part / curtains | Perde Ortadan | Ortadan ayrılan iki simetrik perçem kanadı | Yok | P1 |
| Textured fringe | Doku­lu Perçem | Alına dağınık düşen kısa ön tutaklar | Yok | P1 |
| Side-swept fringe | Yan Perçem | Tek kaş üstüne çapraz süpürülen uzun perçem | Yok | P2 |
| Two block | Kore Kesim | Kısa yanların üstüne düşen ağır kapak üst | Yok | P1 |
| Two block curtain | Perde Kore Kesim | İki blok, ortadan ayrılan kalın perçem | Yok | P3 |
| Undercut | Disconnected Kazıma | Yanlar kazılı, uzun üst tek parça kayar | Yok | P1 |
| Slick undercut | Taralı Kazımalı | Geri taralı uzun üst + keskin kazılı yan | Yok | P2 |
| Faux hawk | Sahte Mohawk | Ortada sırt çizgisi gibi dik şerit, yanlar kısa | Yok | P1 |
| Mohawk | Mohawk | Yanlar tamamen kazılı, dikey yüksek şerit | Yok | P1 |
| Spiky hair | Dikendir | Her yöne fırlayan kısa sert dikenler | Yok | P2 |
| Liberty spikes | Uzun Dikenler | Tepede yukarı dikilen uzun kalın kıla | Yok | P3 |
| Curly top | Kıvırcık Tepe | Üstte sıkı bukle küresi, kenarlar fade | Var (curly) | — |
| Mop top / mod cut | Mop Top | Yuvarlak kalın kâkül, kulakları örten kask | Yok | P2 |
| Bowl cut (male) | Kâse (Erkek) | Etrafı tek hizada kesilmiş yuvarlak kasket | Yok | P2 |
| Emo / scene fringe | Emo Perçem | Gözü kapatan uzun çapraz düz siyah perçem | Yok | P1 |
| Bowl / skullet combo | Skullet | Tepe uzun, çevresi kazımalı karışım | Yok | P3 |

### 2.3 Uzun, tekstürlü & örülü

| İngilizce ad | Türkçe ad | Siluet tarifi | Mevcut mu? | Öncelik |
|---|---|---|---|---|
| Bro flow | Döküm Orta Uzun | Yakanın üstünde geriye/yanlara dökülen dalga | Kısmen (longFlow) | P2 |
| Long flow | Uzun Döküm | Omuz altı gür, geriye atılmış dalgalı kütle | Var (longFlow) | — |
| Man bun / top knot | Tepede At Kuyruğu | Üst/tepe topuz, sarkan kısa uçlar | Var (manBun) | — |
| Top knot fade | Kazıtma Tepesi | Kazılı yan + tepe sıkı küçük düğüm | Yok | P2 |
| Samurai knot | Samuray Düğümü | Enseden öne katlanan ince uzun topuz kuyruğu | Yok | P3 |
| Warrior cut | Savaşçı Kesim | Dağınık orta uzun, düşük küt hacim | Yok | P3 |
| Mullet (male) | Mullet (Erkek) | Kısa-orta tepe, ensede küt uzun kuyruk | Yok | P1 |
| Wolf cut (male) | Kurt Kesim (Erkek) | Tepe shag hacmi, arkada uzun tüy bitiş | Yok | P1 |
| Surfer hair | Sörfçü Saçı | Omuzda tuzlu dağınık dalgalı uzun katman | Yok | P2 |
| Afro (male) | Afro (Erkek) | Kafayı saran yuvarlak sıkı kıvırcık hale | Yok | P1 |
| 360 waves | 360 Dalga | Kısa, başı saran su dalgası bant deseni | Yok | P2 |
| Durag waves | Dalga Deseni | Kenarları bastırılmış dalgalar, yüksek kontrast | Yok | P3 |
| Curly mohawk | Kıvırcık Mohawk | Kazılı yan + şerit dizilmiş bukle adaları | Yok | P3 |
| Sponge twists | Sünger Büküm | Orta uzunluk sık burgu kıvrımlar, küresel | Yok | P3 |
| Two-strand twists | İki Büküm Örgü | Belirli ip gibi burgulu orta kısa sıralar | Yok | P2 |
| Locs / dreadlocks (male) | Locks (Erkek) | Omuz/sırt uzunlukta kalın ipli rope kütleleri | Yok | P1 |
| Bun with locs | Locks Düğüm | Tepede toplanmış locks kümesi | Yok | P3 |
| Cornrows (male) | Mısır Örgü (Erkek) | Başa işlenmiş paralel düz örgü şeritleri | Yok | P1 |
| Front sweeper cornrows | Öne Düşen Örgü | Alna doğru kıvrılan derin örgü sıralar | Yok | P3 |
| Man braid / single braid | Tek Örgü | Arkadan sarkan kalın tek örgü şeridi | Yok | P2 |
| Braided ponytail (male) | Örgü Kuyruk (Erkek) | Topuzdan başlayan uzun sıkı örgü kuyruk | Yok | P3 |
| Jheri curl | Jheri Bukle | Islatılmış görünümlü parlak sıkı zülüf | Yok | P3 |
| Conk / straightened | Düzleştirilmiş | 50'ler parlak düz, geriye ağır perçem | Yok | P3 |
| Rattail / tail on back | Fare Kuyruğu | Kazıtma + ensede tek ince uzun kuyruk | Yok | P3 |
| Oseledets / Cossack | Kazak Düğümü | Tıraşlı başta tepe uzun bere saç örgüsü | Yok | P3 |
| Payot / sidelocks | Yan Zülüf | Kısa saç + kulak önü uzun iki tutam | Yok | P3 |
| Mop / Beatle cut | Beatles Kesim | Düz alın şeridi, kulak kapatan yuvarlak küt | Yok | P3 |

---

## 3. Saç Renkleri (Recolor)

Mevcut hair colorKey'leri: `black`, `brown`, `blonde`, `auburn`, `pink` (sistemde anahtarı hazır: `red`, `blue`, `green`, `lavender`, `burgundy`, `grey`, `white`, `blush`, `lightBlue`, `darkBlue`, `charcoal`, `sky`).

| İngilizce ad | Türkçe ad | Öneri HEX | Tip | Sistemde anahtar var mı? | Öncelik |
|---|---|---|---|---|---|
| Jet black | Simsiyah | #14141A | Doğal | Var (black) | — |
| Dark brown | Koyu Kahve | #4A2F24 | Doğal | Yok (brown orta) | P1 |
| Medium brown | Kahve | #8B5E3C | Doğal | Var (brown) | — |
| Light brown | Açık Kahve | #A9744F | Doğal | Yok | P2 |
| Auburn / chestnut | Kestane | #8E4A2B | Doğal | Var (auburn) | — |
| Chocolate | Çikolata | #563324 | Doğal | Yok | P3 |
| Warm brown / caramel | Karamel | #B5763D | Doğal | Yok | P1 |
| Golden blonde | Altın Sarı | #D9A441 | Doğal | Yok | P1 |
| Honey blonde | Bal Sarı | #E0B05E | Doğal | Yok | P2 |
| Champagne | Şampanya | #E8D3A9 | Doğal | Yok | P3 |
| Platinum blonde | Platin | #EDE4CF | Doğal | Yok | P1 |
| Ash blonde | Kül Sarı | #CBBFA3 | Doğal | Yok | P3 |
| Strawberry blonde | Çilek Sarı | #D98E63 | Doğal | Yok | P2 |
| Copper / ginger | Bakır | #B5502A | Doğal | Yok | P1 |
| Red / crimson | Kızıl | #9E2B25 | Fashion | Var (red) | P1 |
| Burgundy / wine | Bordo | #6E1E2F | Fashion | Var (burgundy) | P1 |
| Silver | Gümüş | #C9CDD3 | Natural/aging | Yok (grey'e yakın) | P2 |
| Grey / salt&pepper | Kır Gri | #8A8D91 | Doğal | Var (grey) | P2 |
| White | Beyaz | #F1F1EF | Doğal | Var (white) | P2 |
| Pastel pink | Pastel Pembe | #F4C2D7 | Fashion | Var (blush/pink) | P1 |
| Hot pink | Parlak Pembe | #E84C9A | Fashion | Yok | P1 |
| Lavender | Lavanta | #B9A7E0 | Fashion | Var (lavender) | P1 |
| Purple | Mor | #7B4FBF | Fashion | Yok | P1 |
| Midnight violet | Gece Moru | #4C2A85 | Fashion | Yok | P3 |
| Blue | Mavi | #3E7BE0 | Fashion | Var (blue) | P1 |
| Navy / electric | Gece Mavisi | #1B2A6B | Fashion | Var (darkBlue) | P3 |
| Teal | Turkuaz | #16949A | Fashion | Yok | P2 |
| Sky blue | Gökyüzü | #8FC7F0 | Fashion | Var (sky/lightBlue) | P3 |
| Mint green | Nane Yeşili | #A8E6C3 | Fashion | Yok | P2 |
| Green | Yeşil | #3E9B4F | Fashion | Var (green) | P2 |
| Orange | Turuncu | #E67E22 | Fashion | Yok | P3 |
| Gold | Altın | #C9A227 | Fashion | Yok | P3 |
| Charcoal / smoke | İsis Gri | #3A3D40 | Fashion | Var (charcoal) | P3 |
| Turquoise | Firuze | #2FBFC4 | Fashion | Yok | P3 |
| Rainbow (split panels) | Gökkuşağı | çoklu | Efekt | Yok | P3 |
| Two-tone / split dye | İki Renk | çoklu | Efekt | Yok | P2 |
| Ombre / balayage | Ombre | gradyan | Efekt | Yok | P2 |
| Highlights | Balyaj Telleri | ikili ton | Efekt | Yok | P3 |
| Henna | Kına | #8D3B1F | Doğal | Yok | P3 |

**Not:** Ombre/balayage/two-tone/highlights düz colorKey ile üretilmez; ya iki katman (göjde + uç) ya gradient maskesi gerekir. Düz tonlar tek PNG katmanı + recolor ile bedava; gradient'ler ayrı üretim kalemi olarak sonraya bırakılmalı.

---

## 4. Önceliklendirilmiş Öneri — ~20 Yeni Kadın Silüeti

Uzunluk (çok kısa → bel), tekstür (düz → kıvırcık → bükümlü), bangs, updo, fade ve örgü dengesi gözetildi:

| # | İngilizce ad | Türkçe ad | Siluet farkı (var olana göre) | Öncelik |
|---|---|---|---|---|
| 1 | Pixie cut | Pixie | En kısa yeni form; uzunluk skalasını açar | P1 |
| 2 | French bob | Fransız Bob | Mevcut boba kâkül + çene üstü kısalık ekler | P1 |
| 3 | Stacked bob | Kademeli Bob | Arkaya yığılan hacim; bob'dan farklı kütle | P1 |
| 4 | A-line bob | A Kesim Bob | Keskin üçgen açı, bob'dan köşeli | P1 |
| 5 | Wavy lob | Dalgalı Uzun Bob | Omuz hizası; bob-uzun arası boşluk doldurulur | P1 |
| 6 | Curly bob | Kıvırcık Bob | Bukle kütlesi ilk kez temsil edilir | P1 |
| 7 | Shag | Shag | Choppy kat + kâkül; düz silüetlerden ayrılır | P1 |
| 8 | Wolf cut | Kurt Kesim | Tepe hacmi + sönümlenen uç; trend, ayırt edilir | P1 |
| 9 | Butterfly cut | Kelebek Kesim | Yüz çevresi kısa kat, arkada uzun | P1 |
| 10 | Long layers | Uzun Katlı | longStraight'a basamaklı V uç getirir | P1 |
| 11 | Curtain bangs long | Perde Kâkül Uzun | Alın bölgesi silüetini kökten değiştirir | P1 |
| 12 | Hime cut | Hime Kesim | Yan çene tutamları; anime/oyun dili | P1 |
| 13 | Afro | Afro | 4C dairesel hale; en güçlü tekstur farkı | P1 |
| 14 | 3B tight curls | Sık Kıvırcık | Omuzda yuvarlak bukle küresi | P1 |
| 15 | Box braids | Kutu Örgü | İplik dokusu; uzunluk + doku birlikte | P1 |
| 16 | Cornrows | Mısır Örgü | Başa yapışık sıralar; silüet çehresi değişir | P1 |
| 17 | Dutch braids | Hollanda Örgü | İki kabartılı örgü; örgü ailesi ikinci temsil | P1 |
| 18 | Locs | Locks | Uzun rope kütle, unisex çalışır | P1 |
| 19 | Space buns | Uzay Topuzları | İkiz topuz; bun'dan tamamen farklı | P1 |
| 20 | Half-up half-down | Yarım Topuz | Topuz + döküm iki katman; ponytail/bun'dan farklı | P1 |
| — | Chignon | Chignon | Enseye inen düşük topuz; bun'un yüksek alternatifi | P2 |
| — | Messy top knot | Dağınık Topuz | Mevcut bun'un doku varyantı (ucuz ek) | P2 |
| — | Bubble braid | Balonlu Saç | Oyunlarda popüler, ayrık silüet | P2 |
| — | Beehive | Kovan Saç | Vintage dramatik hacim | P3 |

**Renk kilidi önerisi (kadın):** dark brown, caramel, golden blonde, platinum, copper, hot pink, purple, teal, mint, silver + mevcut pink. Grayscale (grey/white) yaşlı karakter efekti için ayrı tutulur.

---

## 5. Önceliklendirilmiş Öneri — ~20 Yeni Erkek Silüeti

| # | İngilizce ad | Türkçe ad | Siluet farkı (var olana göre) | Öncelik |
|---|---|---|---|---|
| 1 | Crew cut | Kısa Askeri | buzz'dan uzun, hafif tepe bloğu | P1 |
| 2 | French crop | Fransız Krop | Öne düşen perçem şeridi; alında küt hat | P1 |
| 3 | Textured crop | Doku­lu Krop | Kısa ama dikenli karışık üst; buzz'dan farklı | P1 |
| 4 | Slick back | Taralı Geri | Hacimsiz geri yatık; quiff'in zıttı silüet | P1 |
| 5 | Pompadour | Pompadour | Büyük boru hacim; quiff'ten kat kat dolgun | P1 |
| 6 | Middle part / curtains | Perde Kesim | Ortadan simetrik iki kanat; sidePart'tan farklı | P1 |
| 7 | Textured fringe | Doku­lu Perçem | Alına dağınık perçem; trend silüet | P1 |
| 8 | Two block | Kore Kesim | Kapak üst + kısa yan; K-pop okunu­yor | P1 |
| 9 | Undercut | Kazımalı Uzun Üst | Keskin disconnect; fade'lerden farklı hat | P1 |
| 10 | Faux hawk | Sahte Mohawk | Ortada sırt şeridi; quiff'ten dik | P1 |
| 11 | Mohawk | Mohawk | Kazılı yan + yüksek şerit; en agresif | P1 |
| 12 | High top fade | Yüksek Fade | Dörtgen blok; 90'lar ikonik | P1 |
| 13 | Afro (male) | Afro (Erkek) | Dairesel hale; curly'den büyük hacim | P1 |
| 14 | Cornrows (male) | Mısır Örgü (Erkek) | Düz sıralı scalp dokusu | P1 |
| 15 | Locs (male) | Locks (Erkek) | Uzun ipli kütle, fade'li | P1 |
| 16 | Mullet | Mullet | Önde kısa arkada uzun; çok ayırt edici | P1 |
| 17 | Wolf cut (male) | Kurt Kesim (Erkek) | Shag + mullet arası tüylü | P1 |
| 18 | Emo / scene fringe | Emo Perçem | Göz kapatan çapraz perçem; oyun/dönem estetiği | P1 |
| 19 | Bowl cut | Kâse Kesim | Yuvarlak kasket; komik-ikonik | P2 |
| 20 | Caesar | Sezar Kesim | Alın şeridi kâkül + kısa; crop'tan düz | P2 |
| — | Spiky hair | Dikendir | Radial dikenli kısa | P2 |
| — | 360 waves | 360 Dalga | Desenli kısa; buzz'a doku farkı | P2 |
| — | Man braid | Tek Örgü (Erkek) | longFlow'a örgü dokusu | P2 |
| — | Top knot fade | Kazıtma Topuz | manBun'un sıkılığının fade'li hali | P2 |
| — | Bald | Kel | Üretim neredeyse bedava (boş katman) | P2 |
| — | Surfer hair | Sörfçü Saçı | longFlow'dan kısa dalgası | P3 |
| — | Flat top | Düz Tepe | high top ile paylaşır; sonra | P3 |
| — | Samurai knot | Samuray Düğümü | Niche | P3 |

**Renk kilidi önerisi (erkek):** koyu kahve, karamel, platin, bakır/kızıl, gri, beyaz (aksakal uyumu), mor, mavi, yeşil, burgundy.

---

## 6. Uygulama Notları

1. **Recolor bedava, silüet pahalı:** Bangs/uzunluk/volüm değiştirmeyen stiller (side pony, sleek pony, 2C vs 3A doku, mermaid waves) mevcut silüetin renk/doku varyantı olarak ele alınmalı.
2. **Unisex paylaşım:** Locs, cornrows, box braids, afro, mullet, wolf cut, bowl cut iki cinsiyette de benzer katmanla üretilebilir → üretim maliyeti yarıya iner.
3. **Fade'ler silüet değil kenar:** Taper/skin/drop fade tek başına yeni silüet değil, üst stillerin alt varyantı; yalnızca `high top fade`, `mohawk`, `undercut`, `burst fade mohawk` gibi "kontürü belirgin" olanlar ayrı katman hak eder.
4. **Gradient efektler (ombre, split dye, highlights):** Tek colorKey yeterli değil; gölge+uç iki katman ya gradient shader gerekir → yol haritasında ikinci faz.
5. **Kazanım sırası:** İlk parti olarak 20 P1 kadın + 20 P1 erkek; ikinci parti P2 (chignon, bubble braid, bowl, waves, bald); P3 (beehive, victory rolls, oseledets, rattail) ancak niyet/etkileşim verisiyle.
6. **Türkçe UI metinleri** doğal görünmeli: "Dalgalı Uzun Bob" gibi çeviri kalıbı; "Kurt Kesim" (wolf cut) ve "Kazıtma" gibi yerleşik adlar tercih edilmeli.

---

## Sources

- [List of hairstyles — Wikipedia](https://en.wikipedia.org/wiki/List_of_hairstyles)
- [Men's Hairstyles: 42 Types of Haircuts for Men (With Pictures) — Burst & Taper](https://burstandtaper.com/mens-hairstyles/)
- [22 Classic Haircut Shapes for Women — Herbloomly](https://herbloomly.com/hair-length/best-haircuts-for-women/)
- [19 Different Types of Braids — Byrdie](https://www.byrdie.com/types-of-braids-4606728)
- [Ultimate Guide to Different Types of Braids — FroHub](https://frohub.com/guide-to-different-types-of-braids)
- [Andre Walker Hair Typing System — Wikipedia](https://en.wikipedia.org/wiki/Andre_Walker_Hair_Typing_System)
- [Hair Types — The 12 Types (1A–4C) — StyleLookLab](https://stylelooklab.com/hair-types)
- [11 Wolf Cut Hairstyles — WhoWhatWear](https://www.whowhatwear.com/beauty/hair/wolf-cut-hairstyles)
- [64 Short Haircuts for Women — Vogue](https://www.vogue.com/slideshow/short-hairstyles-for-women-2026)
