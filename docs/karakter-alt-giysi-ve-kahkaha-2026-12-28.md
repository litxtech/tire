# Profilde alt giysi düzeltmesi + ziyaret kahkahası — 2026-12-28

İstenen: (1) "profil karakterde alt giysi değişmiyor, sabit kalıyor" hatası
giderilsin; (2) karakter profil ziyaretlerinde kahkaha atsın.

Onaylanan ürün kararları: kahkaha **sadece animasyon** (ses yok), sıklık **her
ziyarette bir kez**.

## 1. Hatanın kaynağı

Katmanlı gardırop doğru çalışıyordu; sorun çizimde değil, profilin hangi
görseli seçtiğindeydi:

`catalog.ts > resolveFigureConfig()` özel (preset = `custom`) kombinleri,
**yalnızca üst giysi anahtar kelimesine** bakarak hazır tek parça figürlere
(hoodie / bomber·denim·jacket / casual) eşliyordu. Hazır figürler
`assets/characters/<gender>-<outfit>.png` içinde giysiler kumaşa gömülü
olarak çizili; 768×1024'lük `layers/<gender>/base.png` üzerine oturan alt
giysi sprite'larıyla oranları da farklı. Sonuç: kullanıcı alt giysisini,
ayakkabısını, saçını, tenini veya yüzünü değiştirsa da profil hep aynı tek
parça figürü çiziyordu — alt giysi "sabit" kalıyordu. Giydirme ekranı
(`avatar-builder.tsx`) ise katmanlı mankeni kullandığı için orada seçim
görünüyordu; hata yalnız profilde görünürdü.

Kanıt olarak 61 alt giysi sprite'ının hepsi kendi cinsiyetinin temeline
alfa-kaynak-üstü (source-over) birleştirilip temas sayfasına döküldü:
`C:/tire/.tmp/wardrobe/bottoms-sheet.png` (1280×1712, 61 girdi, eksik dosya 0).
Hepsinde bel, kalça ve paça hizası doğru; hiçbir sprite taşmıyor. Yani
`wardrobe.generated.ts` koordinatları sağlam, düzeltme veri tarafında değil
seçim tarafında olmalıydı.

## 2. Yapılan değişiklikler

### 2.1 Alt giysi (hata)

`app/src/features/avatarBuilder/catalog.ts`

`resolveFigureConfig()` artık özel kombin için **null** döner; üst anahtar
kelimesine göre figür eşleme bloğu kaldırıldı. `ProfileHero` null gördüğünde
kullanıcının kendi `avatarCharacter` yapılandırmasını `LayeredCharacter` ile
çizer, dolayısıyla alt giysi/ayakkabı/terlik/saç/sakal/ten/yüz seçimi kapakta
gerçekten görünür ve her değişimde güncellenir.

Korunan davranışlar:

- Hazır kombinler eskisi gibi tek parça figürle çizilir (giysileri figürün
  içinde, doğru duruyor).
- Teni/yüzü değiştirilmiş hazır kombinler de figüre döner; o seçimler figürde
  görünmez kalır — bu, kapsam dışı bilinen bir sadakat eksiği (bkz. 4).
- "Üşüyen" temel manken null döner; "Beni giydir" akışı katmanlı mankeniyle kalır.

Ödün (bilinçli): katmanlı karakterde hazır "eğilme/öpücük" poz görselleri
üretilemediği için özel kombinli profillerde pankart, perde biçiminde karakterin
**arkasından** tutulur (`bannerText && !bannerPose` → `CharacterBanner`) ve
ziyaret gösterisinin kaldır/eğil bölümleri oynamaz; duruş, öpücük kalpleri ve
yeni kahkaha oynar.

### 2.2 Kahkaha (yeni özellik)

Yeni dosya `app/src/features/avatarBuilder/components/LaughBurst.tsx` —
`KissHearts` deseninin kardeşi: tek bir `burst` (0→1) değeri beş kabarcığı
farklı gecikmeyle başının iki yanından yükseltir, büyütüp küçültür, döndürür ve
söndürür. İkonlar paketin glyph haritasından doğrulandı (`emoticon-lol`,
`emoticon-excited`, `emoticon-happy`; `emoticon-laugh` kurulu sürümde yok).
Renkler sıcak amber→altın. Ses yok.

`app/src/features/avatarBuilder/components/CharacterStage.tsx`

- Yeni `laughToken?: number` prop'u; değer her arttığında tek seferlik nöbet.
- `laughedFor` ref'i aynı sayacı yineler: gösteri sırasında katman değişse ya
  da bileşen yeniden kurulsa kahkaha tekrarlamaz.
- Nöbet iki paralel hareket: gövde salınımı (`laugh` 1 → −0.8 → 0.9 → −0.55 →
  0.6 → spring 0; ~1,4 sn) ve `laughBurst` zamanlaması. `laughTransform`
  (±5° yatma, çökme, %1,2 genişleme) mevcut dönüşüm yığınına
  `shiver → laugh → cute` olarak eklendi; `laugh` 0'dayken tüm bileşenler
  etkisiz, boşta duran karakter eskisi gibi çizilir.
- Hareket kapalıysa (`motion`) ya da sabit poz çiziliyorsa (`posed`) nöbet
  oynatılmaz; sayaç yine tüketilir.

`app/src/features/profile/components/ProfileHero.tsx`

- `VisitPhase`'e `laugh` evresi, `VISIT_LAUGH_MS = 1700` ve `laughTick` sayacı
  eklendi. `runVisit()` zaman merdiveninde öpücüğün kapanışı artık
  kiss → laugh → rest: üç dalın hepsinde `at(kissAt + VISIT_KISS_MS,
  startLaugh)` ve ardından rest.
- `startLaugh` yalnız `visitPhase`'i değiştirir ve sayacı bir artırır. Ekran her
  odağa gelişinde (`useFocusEffect`) gösteri baştan oynadığı için kahkaha da
  **her ziyarette bir kez** koşulunu kendiliğinden kurar; aynı ziyaret içinde
  ikinci kez artmaz.
- `showStandLayer` `laugh` evresini de kapsayacak şekilde genişletildi; ayrıca
  `showBendCloth`'a `laugh` eklendi — yoksa yerdeki pankart kumaşı kahkaha
  boyunca kaybolup rest'te geri geliyor, gösteri ortasında titriyordu.
- Duruş katmanı `laughToken={laughTick}` alır. Ziyaret gösterisi zaten
  `visitShow` (yalnızca başka kullanıcının profili), `!reduceMotion` ve
  `!pairMode` ile koşullu; kahkaha bu kapıların dışına çıkmaz. Kendi profilinde
  ve çift (sarılma) düzeninde oynamaz.

## 3. Doğrulama

- `npx tsc --noEmit` → hata yok.
- `npx eslint CharacterStage.tsx LaughBurst.tsx catalog.ts ProfileHero.tsx` → uyarı yok.
- 61 alt giysi sprite'ının tamamı temas sayfasında hizalı, eksik dosya yok.
- Veritabanı/Worker değişikliği yoktur; migrasyon gerekmez, yayın sırası normal
  derleme + OTA (kullanıcının kendi adımı).

## 4. Kapsam dışı kalan / bilinen eksikler

- Hazır kombin seçip yalnız ten/yüz değiştiren kullanıcılar o değişikliği
  profilde hâlâ göremez (figürde gömülü). İstenirse ayrı iş.
- `f-bottom-shorts-white` / `m-bottom-shorts-white` bilinçli olarak
  `layer: null`; seçilirse alt giysi çizilmez.
- Yuvarlak avatar, `save.ts` yedeğinde temel mankene düşebilir.
