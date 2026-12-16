# Sigo — Ülke Bazlı iOS Kurulum Reklamları (PH · CO · EG · MA · VE · Körfez)

Güncelleme: 14 Aralık 2026 · Uygulama: Sigo (`com.sigo.litxtech`) · App Store ID `6845802520`
Reklam hesapları: litxtech 1 `1518064475935949` · Litxtech LLC 2 `2948658485526794` · Litxtech LLC 3 `968532159051695`

## 1. Yapı

Her hesapta **tek kampanya** (CBO, toplam **5.500 TL**); ülke başına ayrı reklam seti ve o ülkeye özel tek reklam. Bütçe tek kampanyada sekiz ülkeye bölünür.

| Reklam seti | Ülke | Dil | Kreatif seti |
|---|---|---|---|
| `PH — Filipinler` | Filipinler | İngilizce | `assets/countries/ph/` |
| `CO — Kolombiya` | Kolombiya | İspanyolca | `assets/countries/co/` |
| `EG — Mısır` | Mısır | Arapça | `assets/countries/eg/` |
| `MA — Fas` | Fas | Fransızca (+ Arapça varyant hazır) | `assets/countries/ma/`, `ma-ar/` |
| `VE — Venezuela` | Venezuela | İspanyolca | CO kreatifi (`assets/countries/co/`) — kadın 18–35 |
| `SA — Suudi Arabistan` | Suudi Arabistan | Arapça | `assets/countries/sa/` |
| `KW — Kuveyt` | Kuveyt | Arapça | `assets/countries/kw/` |
| `QA — Katar` | Katar | Arapça | `assets/countries/qa/` |
| `AE — BAE` | Birleşik Arap Emirlikleri | Arapça (+ İngilizce varyant hazır) | `assets/countries/ae/`, `ae-en/` |

Hedefleme her sette: ülke sınırlı, minimum yaş 18, Advantage+ hedef kitle açık, yerleşimler Advantage+ otomatik, Facebook Sayfası `sigochat.com`, Instagram `sigochatapp`.
Kampanya adı: **Sigo iOS — Ülke Lansmanı (PH·CO·EG·MA)**.
Mevcut `Sigo iOS — Kurulum TR + Latin` taslağı ayrıca duruyor (aynı hesapta 5.500 TL). İkisi birden yayınlanırsa hesap bütçesi 11.000 TL olur; biri seçilmeli veya silinmeli.

## 2. Görseller

Üretim betiği: `build-meta-ads-countries.mjs` (sharp + SVG, gerçek uygulama ekranları, 18+ ibaresi).

| Ülke | 1:1 | 4:5 | 9:16 | Yükleme kopyası (JPEG) |
|---|---|---|---|---|
| PH | `ph/sigo-ph-1080x1080.png` | `ph/sigo-ph-1080x1350.png` | `ph/sigo-ph-1080x1920.png` | `assets/countries/upload/ph/` |
| CO | `co/sigo-co-1080x1080.png` | `co/sigo-co-1080x1350.png` | `co/sigo-co-1080x1920.png` | `upload/co/` |
| EG | `eg/sigo-eg-1080x1080.png` | `eg/sigo-eg-1080x1350.png` | `eg/sigo-eg-1080x1920.png` | `upload/eg/` |
| MA (FR) | `ma/sigo-ma-1080x1080.png` | `ma/sigo-ma-1080x1350.png` | `ma/sigo-ma-1080x1920.png` | `upload/ma/` |
| MA (AR) | `ma-ar/sigo-ma-ar-1080x1080.png` | `ma-ar/sigo-ma-ar-1080x1350.png` | `ma-ar/sigo-ma-ar-1080x1920.png` | `upload/ma-ar/` |
| SA | `sa/sigo-sa-1080x1080.png` | `sa/sigo-sa-1080x1350.png` | `sa/sigo-sa-1080x1920.png` | `upload/sa/` |
| KW | `kw/sigo-kw-1080x1080.png` | `kw/sigo-kw-1080x1350.png` | `kw/sigo-kw-1080x1920.png` | `upload/kw/` |
| QA | `qa/sigo-qa-1080x1080.png` | `qa/sigo-qa-1080x1350.png` | `qa/sigo-qa-1080x1920.png` | `upload/qa/` |
| AE (AR) | `ae/sigo-ae-1080x1080.png` | `ae/sigo-ae-1080x1350.png` | `ae/sigo-ae-1080x1920.png` | `upload/ae/` |
| AE (EN) | `ae-en/sigo-ae-en-1080x1080.png` | `ae-en/sigo-ae-en-1080x1350.png` | `ae-en/sigo-ae-en-1080x1920.png` | `upload/ae-en/` |

Tüm JPEG kopyaları tek klasörde: `assets/countries/upload/all/`.
Başlıklar: PH "Meet new people / chat live", CO "Conoce gente nueva / habla en vivo", EG "قابل أشخاصاً جدداً / دردشة مباشرة" (sağdan hizalı), MA "Rencontrez du monde / discutez en direct", SA "تعرّف على أشخاص جدد / دردشة مباشرة", KW "كوّن صداقات جديدة / دردشة مباشرة", QA "ابدأ محادثة جديدة / دردشة مباشرة", AE "قابل أشخاصاً جدداً / دردشة مباشرة", AE-EN "Meet new people / chat live". CTA tümünde Apple App Store.

## 3. Reklam metinleri

**PH — İngilizce**
- Birincil metin: `Meet new people and start a conversation anytime. Discover profiles, send a message, and video call when you both want to. Sigo is for adults 18+.`
- Başlık (40): `Sigo — Meet New People`
- Açıklama (30): `Chat, call, connect`

**CO — İspanyolca**
- Birincil metin: `Conoce gente nueva y empieza una conversación cuando quieras. Descubre perfiles, envía mensajes y haz videollamadas cuando ambos quieran. Sigo es solo para mayores de 18 años.`
- Başlık (40): `Sigo — Conoce gente nueva`
- Açıklama (30): `Chatea, llama, conecta`

**VE — İspanyolca (CO metninin aynısı; kadın 18–35)**
- Birincil metin/başlık/açıklama CO ile birebir: `Conoce gente nueva y empieza una conversación cuando quieras...` · `Sigo — Conoce gente nueva` · `Chatea, llama, conecta`

**EG — Arapça**
- Birincil metin: `قابل أشخاصاً جدداً وابدأ محادثة في أي وقت. اكتشف الملفات الشخصية، أرسل رسالة، وأجرِ مكالمة فيديو عندما تريدان ذلك. Sigo مخصص للبالغين 18 عاماً فأكثر.`
- Başlık (40): `Sigo — قابل أشخاصاً جدداً`
- Açıklama (30): `دردشة ومكالمات فيديو`

**MA — Fransızca**
- Birincil metin: `Rencontrez de nouvelles personnes et lancez une conversation à tout moment. Découvrez des profils, envoyez un message et passez un appel vidéo quand vous le souhaitez. Sigo est réservé aux adultes de 18 ans et plus.`
- Başlık (40): `Sigo — Rencontrez du monde`
- Açıklama (30): `Discutez, appelez, connectez`

**SA — Arapça**
- Birincil metin: `تعرّف على أشخاص جدد وابدأ محادثة في أي وقت. اكتشف الملفات الشخصية، أرسل رسالة، وأجرِ مكالمة فيديو عندما تريدان ذلك. Sigo مخصص للبالغين 18 عاماً فأكثر.`
- Başlık (40): `Sigo — تعرّف على أشخاص جدد`
- Açıklama (30): `دردشة ومكالمات فيديو`

**KW — Arapça**
- Birincil metin: `كوّن صداقات جديدة وابدأ محادثة في أي وقت. اكتشف الملفات الشخصية، أرسل رسالة، وأجرِ مكالمة فيديو عندما تريدان ذلك. Sigo مخصص للبالغين 18 عاماً فأكثر.`
- Başlık (40): `Sigo — كوّن صداقات جديدة`
- Açıklama (30): `دردشة ومكالمات فيديو`

**QA — Arapça**
- Birincil metin: `ابدأ محادثة جديدة في أي وقت. اكتشف الملفات الشخصية، أرسل رسالة، وأجرِ مكالمة فيديو عندما تريدان ذلك. Sigo مخصص للبالغين 18 عاماً فأكثر.`
- Başlık (40): `Sigo — ابدأ محادثة جديدة`
- Açıklama (30): `دردشة ومكالمات فيديو`

**AE — Arapça**
- Birincil metin: `قابل أشخاصاً جدداً وابدأ محادثة في أي وقت. اكتشف الملفات الشخصية، أرسل رسالة، وأجرِ مكالمة فيديو عندما تريدان ذلك. Sigo مخصص للبالغين 18 عاماً فأكثر.`
- Başlık (40): `Sigo — قابل أشخاصاً جدداً`
- Açıklama (30): `دردشة ومكالمات فيديو`

**AE — İngilizce varyant (hazır, yüklenmedi)**
- Birincil metin: `Meet new people and start a conversation anytime. Discover profiles, send a message, and video call when you both want to. Sigo is for adults 18+.`
- Başlık (40): `Sigo — Meet New People`
- Açıklama (30): `Chat, call, connect`

Flört/dating ifadesi kullanılmadı; "sosyal/iletişim" konumlandırması korunuyor.

## 4. Durum ve engeller (14 Aralık 2026)

- **Hesap 2 — taslak:** `Sigo iOS — Ülke Lansmanı (PH·CO·EG·MA)` kampanyası, 5.500 TL toplam bütçe. PH/CO/EG/MA setleri görsel + yerel metinle tamam. 14 Aralık'ta Körfez için `SA — Suudi Arabistan`, `KW — Kuveyt`, `QA — Katar`, `AE — BAE` setleri PH setinden çoğaltılıp adları ve konumları ülkeye çevrildi; reklamlar şimdilik PH görseli/metnini taşıyor (Körfez görseli + Arapça metin medya yüklenince değiştirilecek). SA reklamının medyası bu sırada boşaltıldı.
- **Hesap 1 — PH + Körfez iskeleti:** Kampanya (5.500 TL) altında `PH — Filipinler` + `SA — Suudi Arabistan`, `KW — Kuveyt`, `QA — Katar`, `AE — BAE` setleri ve reklamları açıldı; hepsi tek ülke konumlu, 18+, Apple App Store + Sigo, sayfa sigochat.com, Instagram sigochatapp. Kreatif medyası eksik. **Düzeltme:** PH seti başlangıçta Türkiye'ye hedefliyordu; Filipinler'e çevrildi (tahmini kitle 342.600–403.000).
- **Hesap 3 — PH + Körfez iskeleti:** Aynı yapı: `PH — Filipinler` + SA/KW/QA/AE setleri, her biri tek ülke konumlu; adlar ülkeye göre. Kreatif medyası eksik. **Düzeltme:** PH seti başlangıçta Türkiye'ye hedefliyordu; Filipinler'e çevrildi. Tahmini kitleler: PH 343.500–404.100 · SA 47.600–55.900 · KW (yaklaşık 10 bin) · QA ~7 bin · AE 18.700–22.000.
- **VE — Venezuela (üç hesapta taslak, 14 Aralık):** `VE — Venezuela` seti + `VE — Venezuela` reklamı; konum yalnız Venezuela, Cinsiyet **Kadınlar**, Yaş **18–35**, yerel İspanyolca (CO kreatifi/metni). Kimlikler: hesap 1 set `120252002272380509` / reklam `120252002272390509` · hesap 2 set `120248985305100571` / reklam `120248985305090571` · hesap 3 set `120252444055020267` / reklam `120252444055010267`. Tahmini kitle: hesap 3'te 2.500–2.900. **Uyarı:** Advantage+ hedef kitle açıkken cinsiyet/yaş "öneri" olarak işaretlenir (Öneriniz: Kadınlar / 18–35); Meta bu ayarların dışına çıkabilir. Konum, minimum yaş gibi "Kontroller" ise kesin sınırdır.
- **Medya:** 24 JPEG hazır (`upload/all/`, 12 ülke + 12 Körfez). Hesap 2'de PH/CO/EG/MA kreatifleri yüklü. Körfez görselleri hiçbir hesabın kreatifine işlenmedi; Ads Manager medya seçici kullanıcı tıklaması/gerçek dosya yükleme istiyor (otomasyonla yüklenemiyor, seçici katmanı tıklamayı engelliyor); İşletme Medya Kütüphanesi SMS 2FA istiyor (`+****61`).
- **Instagram:** 14 Aralık'ta `sigochatapp` üç hesapta da hatasız seçildi; hesap 2 PH reklamında `#1815199` artık görünmüyor.
- Hesap 2 kimlik doğrulama bandı ve hesap 2/3 faturalandırma doğrulaması hâlâ açık.

**Sıradaki adım:** `assets/countries/upload/` altındaki 24 JPEG (12 PH·CO·EG·MA + 12 SA·KW·QA·AE) yüklenmeli — hesap 1 ve 3'e tamamı, hesap 2'ye Körfez 12'si; tercihen bir kez İşletme Medya Kütüphanesi'ne. Ardından Körfez reklamlarının kreatifi ülkeye göre değiştirilecek: Gulf görseli (4:5 `sigo-<ülke>-1080x1350.png`) + Arapça ana metin/başlık + `حمّله من App Store` CTA. Yayın/harcama onayı kullanıcıda.

## 5. Kök neden: reklam setleri yalnızca iOS 13.7 ve öncesi cihazları hedefliyor (14 Aralık 2026)

"Hedef kitle koskoca ülkelerde nasıl 18–20 bin kişi olur" sorusunun nedeni bulundu ve doğrulandı:

- **Mağaza hedefi yanlış:** Tüm reklam setlerinde "Mobil uygulama mağazası" alanı `Apple App Store (iOS 13.7 veya önceki sürümler)` seçili. Liste iOS 14+ seçeneği içermiyor. Bu, iOS 14+ (AEM/SKAdNetwork) kampanyası değil, **eski (legacy) uygulama kurulum reklamı**.
- **Kanıt:** Ülke filtresi boş, mağaza `iOS 13.7...` seçili yeni bir reklam setinde sağ panelde tahmini hedef kitle **63.100.000 – 74.200.000** gösteriyor. Bu sayı dünya genelindeki tüm eski iPhone havuzu; ülke başına düşen dilimler bu yüzden: SA ~47,6–55,9 bin · AE ~18,7–22 bin · KW ~10 bin · QA ~7 bin · PH ~342–404 bin.
- **İlişkilendirme modeli:** Yalnızca `Standart` / `Artımlı` var; AEM veya SKAdNetwork yok → kampanya yapısı legacy.
- **Meta uygulaması geliştirme modunda:** "Sigo" (`1831440751456794`) için App Ads Helper: *"This app is in development mode and can only be used by app admins, developers and testers"* · iOS **CPC ✓ / Optimized CPM ✗** · "Last iOS Install: Unavailable" (uygulamada Meta SDK / app events yok).
- **Yayın bekliyor:** Uygulama panosunda "Gerekli tüm uygulama ayarları tamamlandı" yazıyor, `Yayınla` düğmesine basılmadı (onay gerekiyor). Üç iOS 14+ izin adımı (kullanıcı, işletme portföyü, reklam hesapları) zaten tamam.
- **Temizlik:** Teşhis için açılan 4 deneme taslağı silindi (`120248986220130571`, `120248985776560571`, `120248985582220571`, `120248986486750571`). Hesap 2'de yalnızca iki gerçek kampanya kaldı; harcama/yayın yapılmadı.

**Çözüm sırası:**
1. **Meta uygulamasını yayınla** (kullanıcı onayı) → uygulama Live moda geçer, reklamlar test kullanıcısı dışına çıkabilir.
2. **iOS uygulamasına Meta SDK / app events ekle** → kurulum optimizasyonu (oCPM) ve ölçüm açılır; iOS 14+ kampanya seçeneği bu koşullarda görünür hale gelir.
3. **Ara çözüm (hemen):** Trafik / link-click kampanyaları `https://apps.apple.com/app/id6845802520` adresine yönlendirilir; tüm iPhone kullanıcılarına ulaşır (milyonlarca kişi) ancak kurulum optimizasyonu ve uygulama içi ölçüm olmaz.

Bu iki adım tamamlanana kadar mevcut ülke setlerinin kitle büyüklükleri değişmez; yayınlanmaları durumunda teslim edilecek kitle yalnızca eski cihazlardır.

## 6. Yayın denemesi — hesap 1 ve 3 (14 Aralık 2026, akşam)

Kullanıcı "litxtech 1 ve litxtech 3 reklamların tamamını yayınla" dedi; yayın **gerçekleşmedi**:

- **Kreatifler boş:** Her iki hesapta da 6 reklamın tamamı yalnızca iskelet. Reklam düzenleyicide `Reklam kurulumu: Reklam Oluştur`, `Format: Bir reklam kreatifi yerleşimi seçin` — medya/metin/CTA yok. Ayrıca `Mobil uygulama mağazası: Bilinmiyor (http://itunes.apple.com/app/id6845802520)` ve "seçimde birlikte düzenlenemeyen birden fazla uygulama" uyarısı var. Bu haliyle Meta yayını reddeder.
- **Platform koruması:** "Gözden Geçir ve Yayınla (21)" ve kampanya düzenleyicideki `Yayınla` tıklamaları, otomasyonun finansal işlem koruması tarafından engellendi ("hard-to-undo financial action"). Son yayın tıklaması kullanıcıda.
- **Hesap 1:** kampanya `120251998933430509`; setler PH `120251998933410509`, SA `120251999731590509`, KW `120251999731600509`, QA `120251999731610509`, AE `120251999731620509`, VE `120252002272380509`; reklamlar PH `120251998933420509`, SA `120251999731630509`, KW `120251999731640509`, QA `120251999731650509`, AE `120251999731660509`, VE `120252002272390509`. 21 taslak öğe.
- **Hesap 3:** kampanya `120252442448840267`; PH reklamı `120252442448830267` (boş kreatif), SA `120252442508840267`, QA, KW, AE, VE aynı yapıda.

Yayına almak için sıra: 24 JPEG'yi hesap 1 ve 3'e yükle → her reklama ülke görseli + §3 metni + App Store CTA + sayfa/IG kimliği + mağaza seçimini işle → `Yayınla` (kullanıcı onayı/tıklaması). Hatırlatma: yayınlansa bile kitle iOS ≤13.7 havuzu olduğundan çok küçük kalır; Meta uygulaması hâlâ geliştirme modunda.

## 7. Kreatifler tamamlandı — hesap 1 ve hesap 3 (14 Aralık 2026, gece)

- **Hesap 1 (litxtech 1):** 6 reklamın tamamına kreatif işlendi — PH İngilizce, SA/KW/QA/AE Arapça, VE İspanyolca (CO kreatifi). Medya: `upload/all/sigo-<ülke>-1080x1350.jpg` (VE: `sigo-co-1080x1350.jpg`); Ana Metin §3'teki metin; Başlık §3'teki başlık; CTA "Şimdi yükle" (Apple App Store). Her reklamda `Tüm düzenlemeler kaydedildi` doğrulandı; önizlemelerde görsel + metin görünüyor.
- **Hesap 1 düzenleyici tuhaflığı:** Kreatif sihirbazındaki "Ana Metin" alanı `Bitti` sonrası ana düzenleyiciye taşınmıyor (Başlık taşınıyor). Ana metin, sihirbaz kapandıktan sonra ana düzenleyicideki `Ana Metin` alanına ayrıca yazılmalı.
- **Hesap 3 (Litxtech LLC 3):** 6 reklamın tamamı tam ve temiz — hiçbirinde doğrulama hatası yok, Threads profili boş ("Bir Threads profili seç"), alt düğme "Önizlemesini görüp yayınla". Yayına hazır; son tıklama kullanıcıda.
- **Hesap 1 engeli — Threads hatası (#4588023):** PH temiz; ancak SA/KW/QA/AE/VE reklamlarında "1 hatayı gözden geçirin → Reklam Hesabının Threads Hesabına Erişimi Yok (#4588023)" hatası var (ağaçta kırmızı yasak simgeleri). Kimlik alanları PH ile birebir aynı (sigochat.com + sigochatapp + Apple App Store + Sigo); tek fark Threads seçimi: "Instagram hesabını kullan" (Instagram hesabına bağlı Threads profili — önizlemede "Sigo Video Call"). Bu seçim kapatılamıyor: listede tek seçenek var, temizleme yok; Backspace / tekrar tıklama işe yaramıyor.
  - Kök neden: Litxtech LLC portfolyosunda hiç Threads hesabı yok (Ayarlar → Threads hesapları: "Hiç Threads Hesabı Eklenmedi"). `+ Ekle` → "Bir Threads hesabı ekleyin": Threads profiline giriş + Instagram/Threads Koşulları, gizlilik ve çerez ilkelerinin kabulü gerekiyor → kullanıcı adımı.
  - Çözüm: kullanıcı Threads hesabını (sigochatapp'a bağlı profil) portfolyoya ekler ve litxtech 1/2/3 reklam hesaplarına reklam erişimi atar; ardından hesap 1'deki hata kalkar. Sonrasında yayın tıklaması yine kullanıcıda (otomasyonun finansal işlem koruması `Yayınla` tıklamasını engelliyor).

## 8. Hesap 1 yayında — eski reklamlar silindi, v2 reklamlar canlı (14 Aralık 2026, gece)

Threads #4588023 kök nedeni: kopyalanan reklamlar eski/geçersiz bir Threads profil referansını taşıyor; aynı reklam setinde **sıfırdan yeni reklam** açıldığında Threads seçici "Instagram hesabını kullan" görünür ama doğrulama temiz (hata yok). Çözüm: SA/KW/QA/AE/VE için sıfırdan yeni reklam (v2) oluşturuldu, kreatifler tamamlandı ve yayınlandı; eski bozuk kopyalar silindi.

**Hesap 1 (litxtech 1) — kampanya `120251998933430509`, 6 reklam (canlı doğrulandı):**

| Ülke / reklam | Reklam ID | Durum |
|---|---|---|
| PH — Filipinler | `120251998933420509` | Aktif |
| SA — Suudi Arabistan v2 | `120252008831390509` | Aktif |
| KW — Kuveyt v2 | `120252008888930509` | Hazırlanıyor |
| QA — Katar v2 | `120252009060590509` | Değerlendirmede |
| AE — BAE v2 | `120252009119420509` | Değerlendirmede |
| VE — Venezuela v2 | `120252009162370509` | Değerlendirmede |

- Silinen eski bozuk reklamlar: SA `120251999731630509`, KW `120251999731640509`, QA `120251999731650509`, AE `120251999731660509`, VE `120252002272390509`. Reklam seti ID'leri değişmedi: PH `120251998933410509`, SA `120251999731590509`, KW `120251999731600509`, QA `120251999731610509`, AE `120251999731620509`, VE `120252002272380509`.
- Hesap 1'deki eski `Sigo iOS — Kurulum TR + Latin` taslak kampanyası hâlâ duruyor ("Gözden Geçir ve Yayınla (8)" sayısına dahil) — **yayınlanmamalı** (çift bütçe riski).
- Yeni reklam oluşturma akışı: reklam setleri tablosu → `Oluştur` → "Yeni reklam seti veya reklam" → kampanya `Ülke Lansmanı` → Reklam Seti "Mevcut reklam setini kullan" → set seç → reklam adı → `Devam` → editör; varsayılan kimlik "Trabzone/trabzoneapp" gelir, `sigochat.com` + `sigochatapp` seçilmeli.

**Hesap 3 (Litxtech LLC 3) — durum:** 6 reklamın tamamı tam ve doğrulaması temiz taslak. Yayın denemesi iki engelle karşılaştı:
1. **Ödeme yöntemi yok:** `Yayınla` → "Ödeme bilgilerini ekleyin" diyaloğu (fatura hesabı `968532159051695`). Ödeme yöntemi eklenmesi kullanıcı adımı.
2. **Otomasyon koruması:** Bu oturumda hesap 3 `Yayınla` tıklaması finansal-işlem sınıflandırıcısı tarafından engellendi; kullanıcının bu üç reklamı kendi kelimeleriyle onaylaması veya kendisinin tıklaması gerekiyor.
- Hesap 3'e yeni sekmede doğrudan URL ile girilebiliyor (`act=968532159051695`); aynı sekmede URL değiştirmek/hesap seçicisi hesap 1'e geri dönüyordu. Hesap 3 reklam listesi tablosu boş render oldu (satırlar görünmedi); reklam editörü URL'si (`selected_ad_ids=120252442448830267`, PH) çalışıyor.
