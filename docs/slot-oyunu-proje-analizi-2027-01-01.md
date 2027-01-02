# Sigo Slot Oyunu — Proje Analizi

Tarih: 2027-01-01
Kapsam: Uygulama içi slot oyunu (resimdeki Gates of Olympus tarzı), Sigo'ya özel tasarım, tab bar üstü taşınabilir başlatıcı buton ve çıkışta yüzen baloncuk.

---

## 1. Kısa cevap

| Soru | Cevap |
|---|---|
| Resimdeki tasarımı yapabilir miyiz? | **Evet, mekanik olarak.** 6 sütun × 5 satır ızgara, "her yerde öde" küme mantığı, çarpan küreleri, ücretsiz çevrim, sol toplam çarpan paneli — hepsi React Native ile akıcı yapılabilir. **Görsel birebir kopyalanamaz** (Zeus/Athena/Olympus sanatı Pragmatic Play'in IP'si); Sigo'ya özel orijinal tema ile aynı "hissi" verilir. |
| "Gerçek olacak" ne demek? | İki anlamı var, ikisi çok farklı sonuç doğurur: (a) **gerçek RNG'li, gerçekten kazandıran/ kaybettiren oyun** → evet, yapılır; (b) **gerçek paraya çevrilebilir oyun** → uygulama içinde lisanssız gerçek para kumarı olur; Play/Apple kaldırır, ödeme kanalı kesilir. Öneri: (a) + ayrı `game_coin` cüzdanı, ana coin'e/ajans çekimine kapalı. |
| Uygulamaya yük biner mi? | Doğru mimariyle **hayır**: oyun ayrı ve tembel açılan bir route, native sürücülü `Animated`, sunucu tarafı Cloudflare DO (Supabase'e spin başına yazı yok), asset'ler lazy. Hedef: JS +~50 KB, asset ~4–6 MB (sadece oyun açılınca iner). |
| Tab bar üstü taşınabilir buton | **Kolay.** Kök layout'a global bir katman; `PanResponder` + `Animated.ValueXY` (reanimated/gesture-handler kurulu değil, gerek de yok). |
| Uygulamadan çıkınca yüzen baloncuk | **Android'de evet** (sistem overlay servisi, kullanıcı izniyle), **iOS'ta hayır** (diğer uygulamaların üstüne çizim yasak; alternatif: Live Activity / bildirim ya da sadece uygulama içi kenar baloncuğu). |

---

## 2. Resimdeki oyunun çözümlemesi

Görsel, Pragmatic Play'in **Gates of Olympus** oyununun bir karesi. Ekrandaki yapı taşları:

- **6 sütun × 5 satır** ızgara (30 hücre), altın çerçeve, mor makara zemini.
- **Her yerde öde (pay anywhere):** sembol ızgarada nerede olursa olsun 8+ aynı sembol ödeme yapar.
- **Çarpan küreleri:** sembollerin üzerinde altın küreler (resimde 50x, 500x, 12x, 4x, 250x, 20x, 5x). Zeus çakması küreleri patlatır ve toplam çarpana eklenir.
- **Ücretsiz çevrim:** 4+ scatter ile açılır; tur içinde toplanan çarpanlar kalıcı olur (resimde "FREE SPIN 1,973.0" birikimli çarpan göstergesi).
- **Sol panel:** "TOTAL MULTIPLIER" ve "FREE SPINS 0" + küre değerleri listesi.
- **Alt bar:** WIN / BET / SPIN; üstte kazanç tutarı.

Bunların hepsi **oyun mekaniği** — telif koruması dışında, taklit edilebilir. Kopyalanamayacak olan: Zeus karakteri, Olympus sahnesi, sembol sanatı, renk paleti birebir, oyun adı ve ses/müzik. Sigo'ya özel sürümde aynı akış, farklı kostüm olmalı.

---

## 3. Görsel yön: Sigo'ya özel tema

Mevcut altyapıda `avatarBuilder` karakter üretim hattı var; oyunun ana karakteri/maskotu oradan çıkan özgün bir Sigo karakteri olabilir. Tema önerileri (biri seçilecek):

- **"Sigo Yıldız Kapısı"** — kozmik/altın, maskot: Sigo karakteri; çarpan küreleri yıldız taşları.
- **"Altın Şölen"** — sıcak altın-kırmızı, hediye/şölen motifi (Sigo'nun hediye kültürüne yakın).
- **"Gece Pazarı"** — fener, halı, mücevher; mevcut koyu tema paletiyle uyumlu.

Ekran taslağı (mevcut yüzen kapsül tab bar ile uyumlu):

```
┌──────────────────────────────┐
│  bakiye ●   ses   ⏸   ✕      │   üst şerit
├────────┬─────────────────────┤
│ TOPLAM │  [6 × 5 ızgara]     │
│ ÇARPAN │   semboller +       │
│  x1    │   çarpan küreleri   │
│        │                     │
│ FREE   │                     │
│ SPIN 0 │                     │
├────────┴─────────────────────┤
│ KAZANÇ: 0   ──────────────── │
│ [ − ]  BAHİS 50  [ + ]  [⟳ ] │   spin butonu büyük
│  otomatik  ·  tur hızı       │
└──────────────────────────────┘
```

Varlık bütçesi (öneri): 8 ödeyen sembol + 1 scatter + 4 çarpan küresi (her biri 2 boyut) + arka plan + spin butonu + 3–4 ikon → WebP olarak toplam **~3–5 MB**, oyun açılırken yüklenir.

---

## 4. "Gerçek olacak" — uyum kararı (kritik)

Daha önce 2026-12-22'de bu konu netleşmişti; özet:

| Seçenek | Ne demek | Sonuç |
|---|---|---|
| **A. Sosyal kumarhane (önerilen)** | Oyun gerçek RNG ile çalışır, oyuncu gerçekten kazanır/kaybeder — ama birim `game_coin`. `game_coin` yalnızca IAP ile alınır, **ana coin'e, hediyeye, ajans çekimine kapalıdır**; harcama yeri oyun içi (ekstra çevrim, kozmetik, VIP). | Play/Apple'da "Simulated Gambling" olarak izinli. IARC formunda simüle kumar işaretlenir, yaş kapısı eklenir. Lisans gerekmez. |
| **B. Gerçek para** | Kazanç ana coin'e geçer, hediye→host→ajans→nakit zinciriyle çekilebilir. | Tanım gereği **lisanssız gerçek para kumarı** (TR/UK dahil), Play "Real-Money Gambling" ihlali, Apple reddi, UTOPAY/banka kesme riski. Uygulama içine konulamaz. |
| **C. Lisanslı web** | Oyun ayrı web adresinde, lisanslı operatör altında. | Uygulama dışı iş; bu projenin kapsamı değil. |

Öneri: **A** ile inşa et, motoru `game_coin ↔ main_coin` dönüşümü kapalı bayrakla kur; lisans/hukuk kararı olmadan bu bayrak açılmaz. Böylece ileride karar değişirse motor yeniden yazılmaz.

### 4.1 Kullanıcı kararı (2027-01-01): "kazanılan coin aynı cüzdana gider, aynı coinle oynanır"

Bu, yukarıdaki **B seçeneğidir** ve net söylemek gerekirse uygulama içinde lisanssız gerçek para kumarı anlamına gelir. Nedeni basit:

- Sigo coin'i IAP veya ajans yüklemesiyle **parayla satın alınıyor** (bedel),
- slot **şans** oyunu, kazanç **aynı coin cüzdanına** geri dönüyor (ödül),
- aynı coin hediye → yayıncı → ajans → **nakit çekime** açık (nakde çevrilebilirlik).

Bedel + şans + nakde çevrilebilir ödül üçlüsü tamamlandığı anda bu, mevzuat ve mağaza tanımıyla **gerçek para kumarıdır**. Sonuçları: Play "Real-Money Gambling" ihlali (lisans + ülke bazlı kısıt şartı) → uygulama kaldırılır; App Store reddi; TR'de lisanssız kumar suç kapsamı; UK'de Gambling Commission; ödeme sağlayıcısı (UTOPAY) hesap kesme. Uygulamayı incelemeden gizlemek (oyunu bazı kullanıcılara göstermeme vb.) de ayrı bir mağaza ihlali olduğu için o yol da önerilmez.

Aynı "tek cüzdan, aynı coin" hissini koruyup uyumlu kalmak için tek gerçekçi teknik yol, **cüzdan içinde kaynak bayrağı** tutmaktır:

| Yaklaşım | Ekranda | Gerçekte | Uyum |
|---|---|---|---|
| D1. Ayrı `game_wallet` | İki bakiye | Tamamen ayrı | Temiz (önerilen) |
| D2. Tek cüzdan, "oyun kaynaklı" bakiye dilimi | Tek bakiye görünür (oyun dilimi ayrı gösterilir) | Oyun dilimi: oyunda harcanır, ana coin'e/hediyeye/ajansa **geçemez**; ana coin oyuna aktarılabilir (tek yönlü) | Uyumlu — görünüş tek cüzdan |
| D3. Tek cüzdan, tam dönüşüm (kullanıcının istediği) | Tek bakiye | Kazanç hediye/ajans/nakit zincirine açık | **Uyumsuz: lisanssız RMG** |

D2 ile "kazanılan coin aynı ekrandaki bakiyeye eklenir ve yine oyunda kullanılır" — yani oyuncunun beklediği deneyim — korunur; tek farkla: oyun kazancı hediye/ajans/nakit zincirine giremez. Bu fark lisans kararı verilene kadar kapatılmamalıdır (tek bayrak arkasında, varsayılan kapalı).

Uyum sınırları (A için):
- Ekranda **hiçbir yerde "₺/$" yok** — sadece coin ikonu ve sayı.
- "Çek / para kazan / nakit" kelimeleri yok; "coin" ve "oyun içi ödül" dili.
- 18+ yaş kapısı (mevcut doğum tarihi alanı ile doğrulanır), günlük harcama limiti, oturum hatırlatıcısı.
- IARC anketi güncellenir → uygulama mağaza derecelendirmesi değişir (Apple'da Simulated Gambling üst yaş sınıfına iter), mağaza formu yeniden gönderilir.
- Kayıp/kazanç istatistiği kullanıcıya gösterilir, "yakında çıkar" vaadi yok.

---

## 5. Teknik mimari

### 5.1 İstemci (Expo SDK 58 / RN 0.88)

- **Ayrı route grubu:** `src/app/game/...` (tab bar'sız tam ekran). Oyun kodu ve asset'leri yalnızca bu route açılınca yüklenir; ana bundle'a sadece küçük başlatıcı buton girer.
- **WebView kullanılmaz.** İkinci bir JS runtime, native köprü gecikmesi ve mağaza açısından WebView içi kumar görünümü riski demek. Grid 30 `View` + `Image` ile native çizilir.
- **Animasyon:** `react-native-reanimated` ve `gesture-handler` projede kurulu değil (bilinçli olarak eklenmemiş). Bu iş için de gerekmiyor:
  - Makara dönüşü: her sütun için `translateY` — `Animated.timing(..., { useNativeDriver: true })`, native sürücüde 60 fps.
  - Sembol düşüşü: stagger'lı `translateY` + hafif ölçek.
  - Küre patlaması/kazanç sayacı: `scale`/`opacity` transform + `setNativeProps` benzeri düşük maliyetli güncelleme; layout tetikleyen özellik animasyonu yok.
  - Sürükleme: `PanResponder` + `Animated.ValueXY`.
- **Varlıklar:** `expo-image` (bellek + disk önbellek), WebP sprite'lar; `expo-asset` ile oyun açılmadan önden indirme opsiyonu.
- **Ses/titreşim:** `expo-audio` (kısa efektler, düşük ses seviyesi, kapatılabilir), `expo-haptics` (kazanç/küre patlaması).
- **Süreklilik:** uygulama arka plana atılırsa (`AppState`) dönüş animasyonu duraklar, sunucudaki tur durumu ön planda çözülür (idempotency sayesinde çift ödeme yok).

### 5.2 Sunucu (Cloudflare Worker + Durable Object)

Daha önce HZURA sandbox'ı için kurulan `HzuraSandboxWallet` DO deseni birebir yeniden kullanılır (`cloudflare/src/hzura-wallet.ts`).

- **Tek uç nokta:** `POST /games/slot/round`
  - Gövde: `{ game_id, bet, idempotency_key, client_seed? }`
  - DO (`GameWallet`, kullanıcı başına `idFromName(userId)`) atomik adımlar: bakiyeyi kontrol et → `DEBIT bet` → RNG sonucu üret → `CREDIT win` → tur kaydı → yanıt `{ round_id, grid, multiplier_events, total_win, free_spins_left, balance }`.
  - Aynı `idempotency_key` ile tekrar istek → aynı sonuç döner (ağ kopması/çift tıklama güvenli).
- **RNG:** `crypto.getRandomValues` (CSPRNG), ağırlıklı makara şeritleri / ağırlıklı sembol tablosu. Hedef RTP örn. **%95**, maksimum kazanç 5.000×, volatilite yüksek. İstenirse "provably fair": tur öncesi `server_seed` hash'i, tur sonrası açıklama + `client_seed` karışımı.
- **Supabase'e spin başına yazı yok** (disk IO bütçesi daha önce patlamıştı). DO kendi SQLite'ında tur kayıtlarını tutar; günlük/ saatlik toplu özet `game_rounds` tablosuna ve `game_wallets` bakiyesine mutabakatla yazılır.
- **Yük:** spin başına 1 istek (~1–3 KB). 1.000 oyuncu × 100 spin/gün ≈ 300 bin istek/gün → Workers Paid ($5/ay) rahat yeter; sohbet/arama/push trafiğinden tamamen ayrı yol.
- **Gecikme:** istemci butona basınca makara animasyonu hemen başlar, sonuç yanıtı gelince animasyon sonucu gösterir (min. dönüş süresi ~1,2 sn). Kullanıcı ağı beklemez.

### 5.3 Ekonomi — karar: tek cüzdan görünümü (D2)

Kullanıcı kararı: aynı coin ile oynanır, kazanılan aynı cüzdana döner. Uyum için uygulama biçimi **D2** (tek cüzdan + kaynak dilimi):

- **Görünüm:** oyunda tek bakiye; oyun ekranında "oyun bakiyesi" tüm cüzdanı (ana + oyun dilimi) gösterir. Kazanç anında bakiyeye eklenir, bir sonraki çevrimde yine kullanılır.
- **Kayıt:** DO içinde `balance_main` ve `balance_game` iki alan; toplam = oyuncunun gördüğü bakiye. Bahis önce `balance_main`'den düşer (kullanıcı isterse), kazanç `balance_game`'e yazılır.
- `balance_game` → hediye, ajans çekimi, ana coin'e dönüşüm **kapalı** (varsayılan bayrak; lisans/hukuk kararı olmadan açılmaz). `balance_main` → oyuna aktarılabilir (tek yönlü).
- Satın alma: mevcut `expo-iap` ve coin paketleri altyapısı + ayrı "oyun jetonu" paketleri (mağaza komisyonu %15–30 fiyata yansıtılır).
- Ücretsiz giriş: günlük ücretsiz jeton (dönüş başına 1–2 jeton) → para harcamadan da oynanabilir.
- Bütçe: oyuncu başına günlük harcama uyarısı + sert limit seçeneği (sorumlu oyun).
- Ekranda **hiçbir yerde "₺/$" yok**, "çek / nakit" dili yok.

### 5.3.1 Diğer kararlar (2027-01-01)

- **Tema:** Sigo Yıldız Kapısı (kozmik/altın, maskot Sigo karakteri, çarpan küreleri yıldız taşı; koyu tema paletiyle uyumlu).
- **Baloncuk:** yalnız uygulama içi kenar baloncuğu (iki platformda çalışır, ek izin yok, yeni native derleme yok). Sistem geneli Android overlay ve iOS Live Activity bu sürümün kapsamı dışında.

### 5.4 Tab bar üstü taşınabilir buton

- `GameLauncherHost` bileşeni `src/app/_layout.tsx` içinde, mevcut `CallStageProvider` / `GiftBroadcastHost` gibi global konakların yanına eklenir (tab bar'ın bir kardeşi olarak en üstte).
- Görünürlük: yalnız ana sekme ekranlarında (`usePathname()` ile) ve arama/arama modalı, klavye açıkken gizli.
- Başlangıç konumu: tab bar kapsülünün hemen üstü (`TAB_BAR_HEIGHT 58 + TAB_BAR_EDGE_GAP 10 + insets.bottom + 8`), sağ kenardan `TAB_BAR_SIDE_MARGIN + 6`.
- Sürükleme: `PanResponder` + `Animated.ValueXY`, sürüklerken ölçek 1,08, bırakınca en yakın kenara yapışma (snap) ve dikeyde güvenli alan içine clamp; konum `AsyncStorage`'da saklanır.
- Dokunma: `/game` route'una `router.push`; haptic geri bildirim; uzun basınca "gizle" seçeneği.
- Maliyet: tek `Animated.View`, JS'te sürükleme dışında render yok; ana akış FPS'ine etkisi yok denecek kadar az.

### 5.5 Yüzen baloncuk ("uygulamadan çıkınca")

İki farklı ihtiyaç var; ikisi ayrı ayrı değerlendirilmeli:

**A. Uygulama içi kenar baloncuğu (her iki platformda çalışır):**
Oyun ekranından çıkınca tab butonunun yerini alan, ekran kenarına yapışan küçük yuvarlak (oyun ikonu + kalan bedava çevrim sayacı). Tab bar üstü butonla aynı bileşenin "daraltılmış" hali gibi düşünülebilir; sürüklenir, kenara yapışır, tıklayınca oyuna döner. Ek izin gerekmez, mağaza riski yok.

**B. Sistem geneli overlay (diğer uygulamaların üzerinde):**
- **Android:** mümkün. `app/modules/sigo-bubble` adında yerel Expo modülü (mevcut `sigo-call-notifications` deseni), Kotlin'de ön plan servisi + `WindowManager` `TYPE_APPLICATION_OVERLAY` penceresi; bildirim kanalı zorunlu (Android 8+), `singleTask` MainActivity'yi `sigo://game` deep link'iyle öne getirir.
  - İzin: `SYSTEM_ALERT_WINDOW` manifest'te zaten var; kullanıcı "Diğer uygulamaların üzerinde göster" ayarını bir kez açmalı (`ACTION_MANAGE_OVERLAY_PERMISSION` ekranına yönlendirme).
  - Play tarafı: overlay izni çekirdek işlevle açıklanmalı; ön plan servisi `specialUse` türü + Play Console beyanı; baloncuk yalnızca kapatılabilir/sürüklenebilir kısayol olmalı, içerik üstünü kapatmamalı, oyunun kendisi overlay içinde oynanmamalı (cuci/engelleyici davranış sayılır).
  - Ek maliyet: native modül + yeni bir native derleme (EAS build) gerekir; JS tarafında sadece "baloncuğu göster/gizle" çağrısı.
- **iOS:** diğer uygulamaların üstüne çizim **yapılamaz**. Alternatifler:
  - **Live Activity / Dynamic Island:** "Sigo Oyunu — 3 bedava çevrim seni bekliyor" + tıklayınca deep link. Sistem izinli, mağaza dostu.
  - Yerel bildirim hatırlatıcısı (izinsiz değil, kullanıcı onayıyla).
  - Yalnızca uygulama içi kenar baloncuğu (A).

Öneri: Faz 1'de **A**; Android sistem baloncuğu ayrı ve **varsayılan kapalı** bir bayrakla Faz 3'te; iOS'ta Live Activity/ bildirim alternatifi.

---

## 6. "Uygulamaya yük binmesin" kuralları

| Kalem | Hedef / kural |
|---|---|
| Ana JS bundle artışı | ≤ ~50 KB (gzip); oyun kodu ayrı route chunk'ında |
| Asset | ~3–5 MB, WebP, yalnız oyun açılınca iner; oyun dışında ön yükleme yok |
| Yeni native bağımlılık | Yok (Skia, Reanimated, Lottie, WebView eklenmez) |
| Animasyon | Yalnızca `transform`/`opacity`, `useNativeDriver: true`; layout animasyonu yok |
| Ağ | Spin başına 1 istek; WebSocket/polling yok |
| Sunucu | Supabase'e spin başına yazı yok; Cloudflare DO + günlük mutabakat |
| Pil/ısı | Oyun dışı ekranlarda çalışan zamanlayıcı yok; arka planda ses/animasyon durur |
| Bellek | Oyun kapanınca büyük görseller serbest bırakılır (expo-image cache sınırı) |

---

## 7. Fazlar (tahmini)

| Faz | İçerik | Süre (tahmini) |
|---|---|---|
| 0. Kararlar | "Gerçek" kapsamı, tema, baloncuk kapsamı netleşir | 0,5 gün |
| 1. Çekirdek prototip | `game_coin` cüzdanı + DO `POST /games/slot/round` + 6×5 motor, tek tema, sahte olmayan RNG, RTP simülasyonu (1M spin) | 3–5 iş günü |
| 2. Görsel + ses | Orijinal semboller, çarpan küreleri, animasyonlar, ücretsiz çevrim turu, kazanç sunumu | 3–4 iş günü |
| 3. Entegrasyon | Tab üstü taşınabilir buton, uygulama içi baloncuk, (opsiyonel) Android overlay modülü, IAP paketleri | 2–4 iş günü |
| 4. Uyum + mağaza | IARC güncelleme, yaş kapısı, sorumlu oyun araçları, test, derleme/sürüm notu | 2–3 iş günü |

Toplam: ~10–16 iş günü (tema ve overlay kapsamına göre değişir).

---

## 8. Riskler

1. **Uyum riski (en yüksek):** Oyun kazancı ana coin'e veya ajans çekimine bağlanırsa uygulama "gerçek para kumarı" olur → mağazadan kaldırma, ödeme kesme. Önlem: ayrı cüzdan + kapalı dönüşüm bayrağı + yaş kapısı.
2. **IP riski:** Zeus/Olympus görselleri veya oyun adının benzeri kullanılırsa fikri mülkiyet şikâyeti. Önlem: orijinal tema ve isim.
3. **Android overlay izni:** Kullanıcıların çoğu izni açmaz; Play incelemesi ek soru sorabilir. Önlem: opsiyonel özellik, izin istenmeden önce tek cümlelik açıklama.
4. **Ekonomi dengesi:** Yanlış RTP/volatilite oyuncuyu kaçırır veya jeton enflasyonu yaratır. Önlem: 1M spin Monte Carlo simülasyonu, maksimum kazanç tavanı, günlük ücretsiz jeton bütçesi.
5. **Kapsam şişmesi:** Tek oyundan çoklu oyun/canlı casino beklentisine kaymak. Önlem: ilk sürüm tek oyun, tek tema.

---

## 9. Kararlar ve açık noktalar

Kararlaşanlar (2027-01-01):
1. Tema: **Sigo Yıldız Kapısı**.
2. Baloncuk: **yalnız uygulama içi** kenar baloncuğu.
3. Ekonomi: **tek cüzdan görünümü, aynı coin** — uyum için D2 (kaynak dilimi; oyun kazancı hediye/ajans/nakit zincirine kapalı bayrak).

Hâlâ netleşmesi gerekenler:
1. D2 kabul mü, yoksa D3 (tam dönüşüm) ile lisans riski açıkça göze alınıp hukuk görüşü mü alınacak? D3 için uygulama içi sürüm önerilmez.
2. İlk jeton paketi fiyatları ve günlük ücretsiz jeton miktarı.
3. Faz 1 prototipine bu analizle başlanması onayı.
