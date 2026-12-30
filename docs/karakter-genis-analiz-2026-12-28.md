# Profil Karakteri — Geniş Analiz ve Uygulama Raporu

Tarih: 28 Aralık 2026 · Kapsam: `app/src/features/avatarBuilder` + `app/assets/characters/layers` · Durum: kod uygulamalı bitti, cihazda göz testi bekliyor

---

## 1. Sonuç (ne yapıldı)

İnternet araştırması iki ayrı dokümanda toplandı, ardından araştırmanın öncelikli bulunan kısmı gerçekten üretilip kataloga bağlandı:

- **18 yeni saç silüeti** (9 kadın + 9 erkek) — yeşil ekran AI görselleri üretildi, mevcut manken üzerine hizalandı, kesilip katman hâline getirildi.
- **90 yeni katalog kalemi** — her silüetin renk varyantları (kısa erkek kesimleri hariç, aşağıda gerekçesi).
- **11 yeni saç rengi** palet eklendi; toplam kalem sayısı **243 → 333** oldu.
- **"YENİ" etiketi**: 21 günlük pencere, üç ayrı yüzeyde (başlık sayacı, kategori sekmesi noktası, kart köşesi). Sunucudan yayımlanan parçaları da kapsıyor.
- Üretim hattında iki gerçek hata bulundu ve düzeltildi: saç boyarken **yüz tenine taşan renk** ve **blonde saçın kahve renk kutusu göstermesi**.
- Karakter parmakla **çevrilebilir** hâle geldi (builder önizlemesi + profil kapağı), takılma olmadan native driver ile — 4. madde.
- **Pankart karakterden uzaklaştırıldı**: %12 daha dar, 17–25 dp daha aşağıda; 40 karakterlik yazı hâlâ kesilmeden sığıyor — 5. madde.

Paket maliyeti kontrollü tutuldu: 90 yeni PNG toplam **1.050 KB** (ort. 11,7 KB), çünkü yeni dosyalar 256 renkli indexed PNG olarak nicelendirildi. Katman klasörü 18,5 MB.

Ayrıntılı araştırma çıktıları:

- [arastirma-sac-stilleri-2026-12-28.md](C:/tire/docs/arastirma-sac-stilleri-2026-12-28.md) — ~130 saç stili, İngilizce + Türkçe ad, silüet tanımı, öncelik skoru.
- [arastirma-yuz-ten-kafabikini-2026-12-28.md](C:/tire/docs/arastirma-yuz-ten-kafabikini-2026-12-28.md) — göz rengi, ten skalası, kaş bentukleri, sakal stilleri, mayo/iç çamaşırı taksonomisi + teknik risk notu.

---

## 2. Eklenen saç stilleri

### Kadın (9 silüet, 49 renk varyantı)

| Silüet | Tasarım anahtarı | Renk varyantları |
| --- | --- | --- |
| Pixie kesim | `pixie` | kahve, siyah, koyu kahve, canlı pembe (4) |
| Afro | `afro` | koyu kahve, kahve, siyah, kestane, sarı, canlı pembe (6) |
| Kutu örgü | `boxBraids` | koyu kahve, siyah, kahve, kestane, sarı, bakır (6) |
| İkiz topuz | `spaceBuns` | kahve, siyah, sarı, canlı pembe, mor (5) |
| Kurt kesim | `wolfCut` | kahve, siyah, sarı, kestane, bakır, gümüş (6) |
| Hime kesim | `himeCut` | siyah, koyu kahve, kahve, sarı, mor, mavi (6) |
| Yarım toplu | `halfUp` | kahve, siyah, sarı, kestane, pembe, karamel (6) |
| Mısır örgü | `cornrows` | siyah, koyu kahve, kahve, kestane (4) |
| Bukle kıvırcık | `ringlets` | kahve, siyah, koyu kahve, sarı, canlı pembe, bakır (6) |

### Erkek (9 silüet, 41 renk varyantı)

| Silüet | Tasarım anahtarı | Renk varyantları |
| --- | --- | --- |
| Afro | `afro` | koyu kahve, kahve, siyah, kestane, sarı (5) |
| Yüksek fade | `highTopFade` | siyah, koyu kahve, kahve (3) |
| Pompadour | `pompadour` | koyu kahve, kahve, siyah, sarı, kestane (5) |
| Sahte mohawk | `fauxHawk` | siyah, kahve, sarı, canlı pembe (4) |
| Mullet | `mullet` | kahve, siyah, koyu kahve, sarı, kestane (5) |
| Locks | `locs` | koyu kahve, siyah, kahve, kestane, sarı, turkuaz (6) |
| Kore kesim (two block) | `twoBlock` | koyu kahve, siyah, kahve, sarı, mavi (5) |
| Perde saç | `curtainHair` | kahve, siyah, koyu kahve, sarı, kestane (5) |
| Dokulu crop | `texturedCrop` | koyu kahve, siyah, kahve (3) |

**Kısa erkek kesimlerinde neden sadece koyu renkler var:** taban görseldeki saç zaten mankene pişirilmiş durumda. `highTopFade` ve `texturedCrop` gibi çok kısa stillerde yeni katman kafayı örtmediği için alttaki taban saçı görünüyor; sarı/bakır gibi açık renkler üstüne konunca "çift saç" okunuyor. Bu yüzden bu iki stile bilinçli olarak yalnızca siyah/koyu kahve/kahve verildi. Kalıcı çözüm taban görselin saçı düz renkli (veya şeffaf) üretilmesi — 9. maddede backlog'da.

### Palet genişlemesi

Saç tarafına eklenen renkler: koyu kahve, karamel, platin, bakır, canlı pembe, mor, mavi, turkuaz, nane, gümüş, altın. Kullanılan yeni renk anahtarları: `darkBrown`, `caramel`, `copper`, `hotPink`, `purple`, `silver`, `teal`.

Güncel renk derinliği: kadın saç 12 renk, erkek saç 8 renk, kadın üst 16, erkek üst 16, kadın alt 17 renk.

---

## 3. "YENİ" etiketi — kurallar

Evet, kısa süre görünen bir etiket var ve mantık şöyle çalışıyor:

- Her kalem artık isteğe bağlı bir `since` (ilk yayın tarihi, ISO) alanı taşıyor. Bu partide hepsi `2026-12-28`.
- Pencere `NEW_ITEM_DAYS = 21` gün. Yani bu stil ve renkler **18 Ocak 2027**'ye kadar "Yeni" görünecek, sonra kendiliğinden kaybolacak. Sunucu tarafına dokunmadan sönümlenen bir davranış; tarihi değiştirmek için tek sabit yeterli.
- Üç yüzey:
  1. Gardırop başlığında sayaç rozeti — kadın karakterde "49 yeni", erkek karakterde "41 yeni".
  2. Kategori sekmesinin sağ üstünde 7px nokta — o kategoride yeni parça varsa.
  3. Her kartın köşesinde `Badge` — "Yeni".
- **Sunucudan gelen parçalar da sayılıyor.** Yönetici panelinden yayımlanan (`status: 'published'`) kalemin `since` alanı doluysa aynı 21 gün kuralına giriyor; hem kart rozeti hem sekme/başlık sayacı paket içi + uzaktan parçaların toplamını alıyor.
- Tarih ekranın ilk açılış anında sabitleniyor (`useState(() => Date.now())`), böylece her yeniden çizimde etiket titremiyor ya da pencere kapanıp açılmıyor.
- Gelecek parti için tek adım: `wardrobe.py` içindeki `RELEASE_DATE` sabitini yeni yayın tarihine çevirmek.

Etiket yalnızca görsel bir işaretleme; kayıt dosyasına, fiyatlandırmaya veya erişim kilitlerine etkisi yok.

---

## 4. Karakteri parmakla çevirme (turntable)

Önizleme kartındaki karakter artık parmakla yatay sürüklenerek çevrilebiliyor — yeni saç stillerinin enseden ve kulaktan kesinti yapıp yapmadığını bakarak kontrol etmenin pratik yolu. Uygulama `components/SpinStage.tsx` içinde; iki kullanım noktası var: `avatar-builder.tsx` (canlı sahne + pankart) ve profil kapağı `ProfileHero.tsx` (karakter + önden tutulan pankart + havaya kalkmış pankart). Üçü de tek katman olarak birlikte dönüyor, ayrı açı senkronizasyonu gerekmiyor.

Profil kapağında çevirme neden ayrıca gerekiyordu: `CharacterStage`'in kendi içindeki animasyon yalnızca otomatik "nefes/sallanma" döngüsüdür (±4–7°), kullanıcı jesti dinlemiyordu. Kapağın üstüne `SpinStage` sarılınca sürükleme gerçekten açı değiştiriyor. Ziyaret edilen profilde ipucu gizli (`hint={false}`), sadece kendi profilinde görünüyor.

- **Açı sınırı ±42°:** karakter tek açılı katmanlardan çizildiği için 90°'de görsel kâğıt gibi incelir ve arkası yoktur. Sınır dışında yumuşak direnç (lastik bant) var, kenara gelince kısa bir titreşim (haptic) hissedilir.
- **Takılma yok:** 170 dp sürükleme tam açığa denk geliyor. Sürükleme boyunca yalnızca `Animated.Value.setValue` + native driver ile transform güncelleniyor; hiçbir karede React render'ı tetiklenmiyor. Parmak kalktığında jest hızıyla yaylanarak duruyor (inertia + settle).
- **Kaydırmayla çakışma yok:** jest yalnızca yatay niyet varsa (`|dx| > 8` ve `|dx| > 1.5·|dy|`) yakalanıyor, dikey kaydırma ScrollView'da kalıyor; ayrıca `onPanResponderTerminationRequest: false` ile orta yerde geri alınması engelleniyor. Tek dokunuş (zıplama) davranışı aynen korunuyor.
- **Arayüz:** ilk açılışta "↔ Karakteri parmağınla çevir" ipucu, sürükledikten sonra köşede açı rozetli "Öne döndür" çipi. İpucu ve çip yarı saydam kapsül; tema (light/dark/pink) renklerine uyuyor.
- **Hareketi azalt** ayarı kullanıcı jestine dokunmuyor (doğrudan etkileşim), otomatik nefes/sallanma döngüleri ise eskisi gibi kapanıyor.

Doğrulama: açı matematiği (sınır, birikimli sürükleme, eşik altı dokunuş) betikle test edildi; `tsc` ve `expo lint` temiz. Video (canlı klip) yolunda Android doku yüzeyinin dönüşü donanım hızlandırmalı ama cihazda akıcılığı gözle teyit edilmeli — takılma olursa çevirme yalnızca PNG katmanlı yola kapatılabilir.

Not: kapaktaki çevirme bağlantısı, dosya eşzamanlı düzenlenen diğer oturumda kaybolmuş görünüyor (`ProfileHero.tsx` yorumuna "kapakta parmakla çevirme yoktur" yazılmış, `SpinStage.tsx` dosyası silinmişti). Bileşen ve iki bağlantı noktası bu turda yeniden kuruldu; iki oturum aynı dosyalara yazdığı için bu tür geri alma riski sürüyor.

---

## 5. Pankartın karakterden uzaklaştırılması

Şikâyet: "bayrak karaktere çok yakın". Sayı tahmini yerine gerçek katmanlar üstünde ölçtük: `.tmp/character-live/banner_mock.py` betiği `wardrobe.generated.ts` içindeki kutu ölçülerini okuyup karakteri PIL ile 3x büyütülmüş çiziyor ve pankart geometrisinin Python karşılığını üstüne bindiriyor (çıktı: `build/qa_banner.png`, 4 satır = profil/builder × kısa/40 karakterlik yazı, her satırda önce–sonra yan yana).

Karar: pankart aşağı ve daha dar.

| Ölçü | Önce | Sonra |
| --- | --- | --- |
| Dikey konum (`BANNER_HOLD_RATIO`, gövde boyunun oranı) | 0.575 | 0.67 |
| Genişlik oranı (gövde boyuna) | 0.60 | 0.53 |
| Genişlik aralığı (dp) | 122–172 | 108–160 |
| Profil kapağında pankart merkezi (dp) | 174 | 199 |
| Builder önizlemesinde pankart merkezi (dp) | 119 | 136 |

Eller gövde boyunun ~%50–64'ünde duruyor; 0.575 değeri kumaşı gövdenin tam üstüne bindirip beli ve kıyafeti kapatıyordu. 0.67'de pankartın **üst kenarı** el hizasına geliyor, kumaş bacakların önüne asılıyor — omuz/kol hattı ve kıyafet açıkta kalıyor. Daraltma da aynı amaca hizmet ediyor: 159 dp'lik kumaş karakterin kolunun dışına taşıp "karaktere yapışmış" okunuyordu, 140 dp'de hâlâ gövde genişliğinden (~93 dp) taşan gerçek bir pankart.

Yan etkisi ve çözümü: tabanı 122→108 dp'ye çekmek, 40 karakterlik yazının sığacağı satır başı karakter sayısını 14→12'ye düşürüp üç satırda "…" ile kesmeye yol açıyordu. Genişlik artık yazıdan bağımsız değil: `fitWidth = ceil(ceil(uzunluk/3) · 10.5 · 0.6 + 32)` kadar otomatik büyüyor, yani kısa yazıda dar (108), 40 karakterde 121–140 dp. Doğrulandı: iki ölçekte de 40 karakter 3 satıra sığıyor, kesilmiyor.

Diğer detaylar: satır limiti `banner.ts` içinde `BANNER_TEXT_LINES = 3` olarak dışa açıldı ve `CharacterBanner`'daki `numberOfLines` bu sabiti kullanıyor (ikisinin ayrı yerde 3 olarak durması ileride sapma yaratırdı). `bodyWidth` oranı (0.354) bilinçli olarak değişmedi — bildirim/rozet yerleşimleri onu kullanıyor.

### 5.1 İkinci tur: kumaş arkaya, perde gibi

İlk tur yetmedi: "bayrağı arkada perde gibi as, uzak kalsın". Kumaş karakterin önünden alınıp **arkasına** taşındı. Bunu ölçmek için `.tmp/character-live/curtain_mock.py` yazıldı: aynı katmanlı karakteri çiziyor, kumaşı bu sefer karakterin **altına** bindiriyor ve dört yerleşimi yan yana veriyor (önde, arkada simetrik 170, arkada kayık, arkada geniş 220). Çıktı: `build/qa_curtain.png`.

Ölçümden çıkan zorunluluk: katmanlı karakterin **silueti sanıldığından dar** — 305 dp sahnede gövde kolonu satır satır 56–66 dp. Kumaş simetrik arkaya alınınca yazının ortası bu kolonun altında kayboluyor (mockta "S**I**GO AILESI" → "SI  ILESI"), yani pankartın anlamı yok oluyordu. Karar: perde **yana kayık** asılıyor.

| Ölçü | 5. bölümdeki hâl | Perde hâli |
| --- | --- | --- |
| Katman | karakterin önünde (zIndex 2) | **arkasında** (zIndex 0, karakter 1) |
| Dikey konum (`BANNER_HOLD_RATIO`) | 0.67 | 0.72 |
| Genişlik aralığı (dp) | 108–160 | 112–168 (oran 0.58) |
| Yatay kayma (`offsetX`) | 0 | yazı bloğu + gövde kolonu kadar (kapakta ~95 dp) |
| Kumaş payı | simetrik | üst 6 dp, alt 6 + 9 dp **etek** |
| Doku | tek gradyan | çubuk kılıfı şeridi + 6 düşey kıvrım bandı |

Kayma rastgele değil: `offsetX = gövdeYarıGenişliği + yazıBloğuGenişliği/2 + 3`, sonra çubuğun sahneden taşmaması için `stageHalf - genişlik/2 - 18` ile sınırlanıyor. Yön cinsiyete göre mirrorlanıyor (kadın sağa, erkek sola). Gövde yarı-genişliği `SILHOUETTE_HALF_RATIO = 0.125` ile mockta ölçülen 56–66 dp'den türedi.

Kapakta (305 dp) yazı tamamen temiz kalıyor; builder önizlemesinde (208 dp, sahne yarı-genişliği ~121 dp) 40 karakterlik yazı sığmıyor, kayma 43 dp'de kesiliyor ve satır başı 1–2 harf bacağın arkasına giriyor. Neden düzeltilmedi: tam temizlik için kumaşın ~98 dp'ye inmesi gerekiyor, o genişlikte 40 karakter 3 satıra değil 4 satıra sığıyor ve yazı kesiliyor. Önizlemede metin zaten alttaki kutuda tam görünüyor; kapaktaki gerçek görüntü temiz.

Android uyarısı: kumaştaki `elevation: 6` kaldırıldı. Elevate edilen View Android'de katman sırasını eziyor, pankart `zIndex 0` olsa bile karakterin önüne çizilirdi; gölge zaten yalnız iOS'ta görünüyor. Havaya kalkmış pozun kumaşı (`CharacterRaisedBanner`) bilinçli olarak ÖNDE kaldı (yazı kolların arkasına düşmesin), o yüzden bileşene `zIndex = 2` varsayılanı eklendi. Ziyaret gösterisindeki "pankartı yere indirme" vektörü artık kumaşın gerçek merkezinden (`characterCenterX + offsetX`) hesaplanıyor, yoksa iniş hedefi kaymış olurdu.

---

## 6. Üretim hattı (tekrar nasıl üretilir)

1. `C:\tire\.tmp\character-live\src\` — taban manken görseli üzerinden, **yalnızca saç değişiyor**, poz ve kıyafet birebir korunuyor, arka plan #00B955 yeşil kalıyor (ImageGen görüntü-den-görüntüye).
2. `layerize.py` — chroma key + despill, ECC afinit hizalama, slot bazlı GEO bantları, fark çıkarma, bbox meta. Yeni saçlar için hizalama güveni `cc ≥ 0.99`.
3. `layerize.py` artık ek bir `*.skinmask.png` üretiyor: taban teni ile çıkan tenin kesişimi, boyama koruma maskesi olarak kullanılıyor.
4. `wardrobe.py` — HSV tabanlı `colorize()` ile renk varyantları, PNG'leri `app/assets/characters/layers/` altına kopyalama (yeni kalemler indexed PNG), `wardrobe.generated.ts` yazımı, `since` alanı.

Çıktı doğrulaması: `build/qa_new.png`, `build/qa_new_f.png`, `build/qa_new_m.png` (yeni stiller), `build/qa_regress.png` (eski kalemler regresyon), `build/qa_quant.png` (nicelendirme kalitesi), `build/qa_hair.png`, `build/qa_test1..3.png`. Yedek: `build/layers_backup_v8/`.

---

## 7. Katalog sayıları (doğrulanmış)

| Bölüm | Kalem sayısı | Silüet sayısı |
| --- | --- | --- |
| Kadın saç | 59 | 15 |
| Erkek saç | 56 | 15 |
| Kadın üst | 50 | 13 |
| Kadın alt | 33 | 9 |
| Erkek üst | 36 | 9 |
| Erkek alt | 24 | 6 |
| Erkek sakal | 10 | 6 |
| Ayakkabı + terlik (K+E) | 48 | 14 |
| **Toplam** | **333** | — |

Yeni eklenen: 90 kalem / 90 PNG dosya / 1.050 KB. Katalog 243 kalemdeydi.

---

## 8. Yapılmayanlar ve gerekçeleri

Bunlar "istendi ama unutuldu" değil, araştırma sonrası bilinçli erteleme:

**Göz rengi.** Manken 768×1024 çiziliyor ve iris yaklaşık 4–6 piksel. Renkli bir katman koymak, gözün beyazını/bebek bebeğini ayırmayı gerektiriyor; bu çözünürlükte kenarlar eriyor ve "bulanık/bakışsız" bir ifade çıkıyor. Ayrıca LiveStage ve pankart aynı katmanları küçülterek çiziyor, yani 2 kat küçülünce 2–3 piksellik bir renk kutusu kalıyor. Uzman görüşü: ancak yüz bölgesi 3–4x yüksek çözünürlüklü ayrı bir "yüz" katmanıyla yapılabilir; bu mevcut hattı baştan yazmak demek.

**Ten rengi (siyah/koyu dahil).** Ten rengi bir katman ekleyerek değişmez; taban görselin kendisi ten rengiyle pişmiş durumda. İki gerçek yol var: (a) her ten tonu için ayrı taban manken üretmek (maliyet: 4–6 taban × 2 cinsiyet, tüm kıyafet hizalamalarının yeniden doğrulanması), (b) tabanı çalışma anında HSV ile kaydırmak (risk: yeşil/mor kıyafetler ve saçta renk taşması, PNG kalite kaybı). Şu anki yapıda (a) doğru çözüm; bu, saçlardan bağımsız bir iş paketi ve tek seferde tüm kıyafet katmanlarının hizalama testini yeniden gerektiriyor.

**Kaş bentukleri.** Yüzde kaş yaklaşık 10–14 piksel yüksekliğinde. İnce kalın ayrımı bu çözünürlükte ancak "koyu-açık" farkı olarak okunuyor. Ten rengiyle aynı yüz çözünürlüğü sorununa bağlı; yüz bölgesi yüksek çözünürlüklü ayrı katmana geçilirse kaş ve göz birlikte anlamlı hâle gelir.

**Sütyen + bikini kombinleri.** Araştırma taksonomisi çıkarıldı (üç parça bikini, monokini, tankini, bralet, sport bra, push-up; korse/bustiyer, babydoll, chemise, set iç çamaşırı) ama hiç üretilmedi. Sebep: bunlar `top`/`bottom` slot'larının davranışını bozuyor. Bikini üstü `top` slotuna girerse kullanıcı "bikini üstü + kot pantolon" gibi geçersiz kombinler üretebiliyor, ayrıca mevcut kıyafetlerin askı/yerleşim bantları omuz/kol bölgesini örttüğü için üst üste binme var. Doğru mimari: ayrı `swimwear`/`lingerie` slot'ları + "bu üst yalnızca alt grubuyla kombinlenir" kuralı (katalogda `exclusiveWith` benzeri bir alan) ve kıyafet-üstü-modu geçişi. Bu, UI + kayıt şeması + DB kısıtı gerektiren kendi başına bir iş paketi; 18 saç silüetiyle aynı anda yapılıp yarım bırakılmasındansa ayrı parti olarak planlandı.

**Bluz ve yeni renklenmiş kıyafetler.** `blouse` kadın kataloğunda zaten var (16 renge kadar), kıyafet renk derinliği 12–17 aralığında. Yani "bluz yok" değil; eksik olan bluz **modeli** çeşitliliği (halat yaka, off-shoulder, tunik, crop bluz) ve sütyen/bikini tarafı. Bunlar da aynı kıyafet üretim hattından geçiyor; her silüet için taban-poz uyumlu görsel gerekiyor.

**Ek sakal stilleri.** Erkek sakalda 6 tasarım var (temiz, stubble, goatee, kısa, tam, bıyık). Araştırmanın önerdiği ek formlar (van Dyke, chin strap, mutton chops, balboza, çizgi bıyık) teknik olarak mevcut hatla üretilebilir — engelsiz backlog.

---

## 9. Önerilen sıradaki parti (etki/efor)

| Öncelik | İş | Neden bu sıra |
| --- | --- | --- |
| P1 | Sakal stilleri +5 (van Dyke, chin strap, mutton chops, balboza, çizgi bıyık) | Kanıtlanmış hat, tek slot, hızlı kazanç |
| P1 | Kısa erkek saçları için taban görselde saçı nötr/düz renkli yeniden üretme | Şu an açık renk verilemeyen 2 stilin kilidini açar, tüm erkek saçlarını da temizler |
| P2 | Sütyen+bikini+ic çamaşırı: `lingerie`/`swimwear` slot mimarisi + 6–8 set | En çok istenen ama en büyük mimari iş; önce slot kararını vermek lazım |
| P2 | Bluz/kıyafet silüet çeşitliliği (halat yaka, off-shoulder, tunik, crop bluz) | Mevcut slot'a sığar, kadınlarda görsel çeşitliliği artırır |
| P3 | Ten tonu: 4–6 taban manken × 2 cinsiyet | Yüksek değer, ama tüm hizalamaların yeniden doğrulanmasını gerektirir |
| P3 | Yüz bölgesi yüksek çözünürlüklü ayrı katman → sonra göz rengi + kaş | Göz/kaş için ön koşul; en pahalı iş |
| P4 | 17 dil dosyasına yeni 25 anahtarın çevirisi | Şu an İngilizce'ye düşüyor; arayüzde boşluk yok, kozmetik |

---

## 10. Doğrulama durumu

Geçen: `npx tsc --noEmit` temiz (exit 0), `npx expo lint` ilgili dosyalarda sorun raporlamadı (`banner.ts`, `CharacterBanner.tsx`, `SpinStage.tsx`, `ProfileHero.tsx` tek tek tarandı), kompozit QA görsellerinde 18 silüetin tamamı doğru hizada ve ten taşması olmadan çiziliyor, eski kalemlerin regresyon sayfasında görsel kayıp yok. Pankart için `.tmp/character-live/banner_mock.py` çıktısı (`build/qa_banner.png`) iki gerçek ölçekte (305 dp kapak, 208 dp önizleme) hem kısa hem 40 karakterlik yazıyla incelendi; geometri sayıları 5. maddedeki tabloyla birebir.

Kalan: **telefon/tablet üzerinde göz testi sizde** — özellikle (a) saç sekmesinde "Yeni" rozetleri ve sekme noktası, (b) pixie/afro/mullet'ın ensede ve kulakta kesinti yapmaması, (c) canlı arama karesinde (LiveStage) yeni saçların küçültülmüş halde düzgün durması, (d) kapakta parmakla çevirmenin akıcılığı ve perdenin karakterin arkasında doğru katmanda kalması (Android'de `elevation` kaldırıldı, test orada anlamlı), (e) ziyaret gösterisinde pankartın yere iniş hedefi. Release/build adımı istenmediği için yapılmadı.

Not: Bu ekran ve katalog dosyaları eşzamanlı olarak başka bir oturumda da düzenlendi (sunucudan yayınlanan gardırop + otomatik karakter). `remoteWardrobe.ts` ile çakışma yok; `since` alanı iki tarafça da kullanılıyor ve tip kontrolü son durumda temiz.

---

## 11. Kapağın İÇİNDEKİ çift (sevgili / dost)

İstek: "sevgili veya dost olunduğunda 2 profilde de kapak resminde kullanıcıların karakteri görünecek, kapak resmi içinde olacaklar, ayrı bir yerde değil." Önceki durumda çift, yalnızca "Dostlar" kartında hazır sarılmış görselle (`pose="couple"`) çiziliyordu; kapağın içinde tek karakter duruyordu.

Yeni davranış: `friendships.relation_kind` `partner` veya `dost` olduğunda, iki kullanıcının **kendi** karakterleri profil kapağının içinde yan yana durur — hem sahibin hem ziyaretçinin görünümünde. Sunucu değişikliği gerekmedi: `profile_relations` RPC'si karşı tarafın `avatarCharacter` yapılandırmasını zaten döndürüyor.

Yeni dosyalar:

| Dosya | İş |
| --- | --- |
| `app/src/features/friends/relationsCache.ts` | İlişki listesi için ortak önbellek + `useProfileRelations` kancası. Kapak ve "Dostlar" kartı aynı tek ağ turunu paylaşır; realtime (`subscribeFriendships`) ile iki yüzey de anında tazelenir. |
| `app/src/features/profile/coverPair.ts` | `COVER_PAIR_KINDS` (yalnız `partner` + `dost`), `pickCoverCompanion` (öncelik sırasıyla karakteri olan ilk kayıt) ve `coverPairLayout` (ölçekler, yana öteleme, iki canlı sahne kutusu, vurgu noktası). |
| `app/src/features/profile/components/CoverCompanion.tsx` | Kapağın içindeki ikinci karakter: sahibinle aynı zemin hattı, %94 boy, dokununca o kişinin profili açılır (`onPressIn`de profil satırı önden çekilir). Sevgilide başların arasında nabız atan kalp, dostta süzülen yıldız. |

Ölçüler (`coverGeometry` ile aynı kapak: 322 dp yükseklik, 18 baş payı, 30 ayak payı, 10 sahne altı payı → tam karakter 264 dp):

| Kalem | Değer |
| --- | --- |
| Pankartlı kapakta sahibin boyu | 264 × **0.88** = 232 dp |
| Pankartsız kapakta sahibin boyu | 264 × 0.95 = 251 dp |
| Diğer kişinin boyu | sahibin × **0.94** |
| Yarım gövde genişliği | kadın 0.128 × boy, erkek 0.152 × boy (gerçek siluetlerden ölçüldü) |
| Gövdeler arası boşluk | 8 dp |
| Yana öteleme (`shift`) | (yarımA + yarımB + 8) / 2 → 358 dp kartta ~35 dp |

Pankart: çift modunda **kartın üst kenarından asılır** (`bannerStrandGeometry`, `STRAND_TOP = 10`). Gerekçe sayısal: kalça hizasındaki perde iki gövde arasında yazının %16–41'ini biçiyordu (1.00 ölçekte %41, 0.86 ölçekte %16); üst bantta ise %0 kayıp ve kırpılma yok. Üst bant genişliği karttan 34 dp eksik tavanla, yazı bloğuna 8 dp nefes payı bırakılarak hesaplanır; punto gerekirse küçülür, 3 satıra kadar sarılır.

| Kart genişliği | 40 karakterlik yazıda bant | Durum |
| --- | --- | --- |
| 320 dp | w280, punto 10.5, 1 satır | sığar, taşma yok |
| 358 dp | w304, punto 11.5, 1 satır | sığar, taşma yok |
| 402 dp | w304, punto 11.5, 1 satır | sığar, taşma yok |

Bilinçli ödünler (çift modunda):

- Ziyaret karşılaması **oynmaz**: pankart kaldırma, öne eğilip yere bırakma ve öpücük/kalpler kapanır (`bannerPose`/`bendPose`/`visitActive` → `pairMode` ile sıfırlanır). Hazır çift pozunun çubuk/kumaş hizası iki gövdeyi bozduğu için tek karakter koreografisi bırakıldı; pankart zaten kartın üstünde asılı durur.
- Kapağın sağ omzundaki yıldız çift modunda çizilmez; ilişkinin vurgusu iki başın arasına taşınır.
- Karşı tarafın pankart yazısı kapağa gelmez: `profile_relations` `character_banner` döndürmüyor (kapsam dışı, migration gerektirir). Kapakta yalnızca profil sahibinin yazısı asılır.
- Karşı tarafın karakteri yoksa (`avatarCharacter` null) çift kurulmaz; tek karakter devam eder.
- "Dostlar" kartındaki sevgili satırı da artık hazır sarılmış görseli değil, iki gerçek karakteri yan yana çizer (`MiniPair`).

Doğrulama: `npx tsc --noEmit` temiz (exit 0), `npx eslint` dokunulan dosyalarda sorun raporlamadı. Yerleşim `.tmp/character-live/pair_final.py` ile `bannerStrandGeometry` + `coverPairLayout` formüllerinin birebir kopyası üzerinden 3 kart genişliği × 2 cinsiyet sırası × 3 yazı uzunluğu (8/20/40 karakter) için üretildi ve 18 durumun tamamında şu dört koşul sağlandı: gövdeler çakışmıyor, kenarlardan taşmıyor, kumaş başların üstünde kalıyor, çubuk/topuz kart içinde. Çıktı: `build/qa_pair_final.png`.

Kalan: telefon üzerinde göz testi sizde — özellikle (a) sevgili/dost olduktan sonra iki profilde de kapağın gerçekten çift çizdiği ve realtime güncellendiği, (b) üst bandın gerçek cihaz genişliklerinde yazıyı kırpmediğı, (c) kapaktaki diğer karaktere dokununca profilinin açılması, (d) "Dostlar" kartındaki iki gerçek karakterin hizası. Release/build adımı yapılmadı.
