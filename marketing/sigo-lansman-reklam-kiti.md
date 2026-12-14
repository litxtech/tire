# Sigo — Lansman Öncesi Reklam ve Mağaza Konumlandırma Kiti

Tarih: 13 Aralık 2026 · Uygulama: Sigo (`com.sigo.litxtech`) · Sürüm: 1.0.1 (5)

---

## 1. Bugünkü durum (kısa özet)

| Konu | Durum |
|---|---|
| Üretim sürümü 1.0.1 (5) | **İncelemede** (13 Ara 00:53'te gönderildi, %100 kademeli yayın, 177 ülke) |
| Dahili test sürümü 1.0.1 (5) | Yayınlandı |
| Mağaza girişi (varsayılan) | **Yalnızca İngilizce (en-US)** — Türkçe çeviri yok, durum "İncelemede" |
| Ön kayıt (pre-registration) | Paket yüklendi (cihaz listesinde görünüyor); **"Ön kaydı başlat" pasif**, durum "Etkin değil" |
| Google Ads hesabı | **Yok** — `developer@litxtechuk.com` için hesap oluşturulmamış, ödeme yöntemi tanımlı değil |
| Reklam görselleri | Hazır (bu klasörde, 3 boyut) |
| Reklam metinleri | Hazır (aşağıda, karakter limitleri doğrulandı) |

### Neden bazı adımlar tamamlanamadı

- **Ön kayıt:** Cihaz paketi yüklendi ve listede görünüyor, ancak "Ön kaydı başlat" düğmesi pasif kaldı; ülke seçimi de bu yüzden düzenlenemiyor. Muhtemel neden: üretim sürümü zaten incelemeye gönderildiği için ön kayıt aracı kapatılmış durumda. Üretim incelemesi sonuçlandığında bu araç zaten devre dışı kalacak.
- **Türkçe mağaza girişi:** Play Console'da dil ekleme açılır listesi ve onay pencereleri, arka planda (görünmeyen) tarayıcı sekmesinde render edilmiyor. Doğrudan `.../store-listings/tr-TR/edit` adresi de sayfayı yüklemiyor. Bu adımın tarayıcı paneli görünürken veya elle yapılması gerekiyor — metinler aşağıda hazır.
- **Google Ads:** Reklam hesabı ve faturalandırma olmadan kampanya oluşturulamaz. Hesabı açmak oturum/ödeme adımı gerektirdiği için sizin tarafınızdan yapılmalı; kampanya yapısı ve metinler hazır.

> Not: Google Play arama sonuçlarında **anahtar kelimeyle reklam satın alınamaz**. Play'de sıralamayı mağaza girişi (başlık, kısa/tam açıklama), indirme ve puanlar belirler. Google Ads ise Play dışında (Google arama, YouTube, Discover, Gmail, uygulama içi ağ) reklam gösterir ve mağaza sayfasına trafik gönderir. İkisi birlikte çalışır.

---

## 2. Hazır reklam görselleri

| Dosya | Boyut | Kullanım |
|---|---|---|
| `assets/sigo-app-campaign-1200x628-tr.png` | 1200×628 | Google Ads uygulama kampanyası yatay görsel |
| `assets/sigo-app-campaign-1200x1200-tr.png` | 1200×1200 | Google Ads kare görsel, Instagram gönderisi |
| `assets/sigo-story-1080x1920-tr.png` | 1080×1920 | Instagram/TikTok hikâye, lansman duyurusu |

Görsellerde Play mağaza girişindeki tanıtım ekran görüntüleri kullanıldı. Ekranlardaki isimler tanıtım amaçlı demo profillerdir; gerçek kullanıcı görseli kullanılacaksa açık izin gerekir. Google Ads uygulama kampanyası ayrıca mağaza girişindeki simge, özellik grafiği ve ekran görüntülerini otomatik kullanır.

**Video:** Uygulama kampanyalarında video performansı belirgin şekilde artırır. 10–30 saniyelik dikey bir video (ekran kaydı + müzik, yüz/kişi görüntüsü) eklendiğinde kampanya tam kapasite çalışır. Video yoksa Google otomatik üretir; ancak marka kontrolü için kendi videonuz tercih edilir.

---

## 3. Google Ads kurulumu (sizin yapmanız gereken 10 adım)

1. `ads.google.com` → **Yeni hesap oluştur** (mevcut Google hesabıyla). Para birimi **TRY**, saat dilimi **İstanbul**.
2. **Uzman modu**na geç (akıllı mod değil).
3. **Faturalandırma** ekle (kart). Türkiye'de faturalandırma adresi ve vergi bilgisi istenir.
4. Play Console ile bağlantı kur: Google Ads → Araçlar → **Bağlı hesaplar** → Google Play. (Uygulama yayına girdikten sonra gerekir.)
5. Dönüşüm ölçümü: Play kurulumları otomatik izlenir; uygulama içi kayıt/abonelik dönüşümü için Firebase veya GA4 bağlantısı ekle.
6. Lansman öncesi: **Arama kampanyası** → hedef `https://litxtech.com/sigo` (aşağıdaki anahtar kelimeler).
7. Lansman sonrası: **Uygulama kampanyası** → Sigo / `com.sigo.litxtech`.
8. Bütçe: lansman öncesi arama için **100–150 TL/gün**, lansman sonrası uygulama kampanyası için **200–300 TL/gün** test bütçesi. 14 gün sonra CPI'ya göre ölçekle.
9. Teklif: Uygulama kampanyasında **hedef CPS (kurulum başına maliyet)** ile başla; ilk 2 hafta "daha fazla kurulum" hedefi de kullanılabilir.
10. Konum: Türkiye; dil: Türkçe. Yaş: 18+ (hesap/uygulama 18+ olduğu için reklam metinlerinde ve hedeflemede bunu koru).

### Lansman öncesi arama kampanyası (siteye trafik)

Anahtar kelimeler (öbek/ifade eşleme):

- `"görüntülü sohbet uygulaması"`
- `"canlı görüntülü sohbet"`
- `"yabancı arkadaş bulma"`
- `"sesli sohbet uygulaması"`
- `"video chat uygulaması"`
- `"dil pratiği yapmak"`

Zorunlu negatifler: `escort`, `cinsel`, `18+ film`, `canlı yayın`, `kamera`, `sohbet odası`, `bedava sohbet hattı`, `iş arama`, `oyun`.

Reklam başlıkları (30 karakter):

- `Sigo: Görüntülü Sohbet` (22)
- `Yeni Arkadaşlar Bul` (19)
- `18+ Canlı Sohbet` (16)

Açıklamalar (90 karakter):

- `Yeni insanlarla canlı görüntülü sohbet edin. Sigo yetişkinler içindir, 18+.` (75)
- `Profilleri keşfedin, mesajlaşın ve dünyanın dört bir yanından insanlarla tanışın.` (81)

> Site notu: `litxtech.com/sigo` sayfası hâlâ "yakındaki kişiler / konum" vurgusu yapıyor ve **Google Play düğmesi içermiyor**. Reklam trafiği için sayfaya "Google Play'den indir" düğmesi eklenmeli; ayrıca konum özelliği profilden kaldırıldığı için metin güncellenmeli. Site kaynağı bu depoda değil; bu değişiklik siteyi yönettiğiniz yerden yapılmalı.

### Lansman sonrası uygulama kampanyası metinleri

Başlıklar (≤30):

1. `Sigo: Görüntülü Sohbet` (22)
2. `Yeni Arkadaşlar Bul` (19)
3. `Canlı Video Sohbet` (18)
4. `Dünyayla Tanış` (14)
5. `18+ Güvenli Sohbet` (18)

Açıklamalar (≤90):

1. `Yeni insanlarla görüntülü sohbet edin, arkadaş bulun. Sigo 18+ içindir.` (71)
2. `Sesli ve görüntülü sohbetle dünyanın dört bir yanından insanlarla tanışın.` (74)
3. `Profilleri keşfedin, özel mesaj gönderin, sanal hediyelerle bağ kurun.` (70)
4. `Canlı sohbet edin, dil pratiği yapın ve yeni arkadaşlıklar kurun.` (65)
5. `Sigo, yetişkinler için canlı görüntülü sohbet uygulamasıdır.` (60)

İngilizce kampanya için:

Başlıklar: `Sigo: Live Video Chat` (21), `Meet New Friends` (16), `Live Video Chat 18+` (19), `Chat With The World` (19), `Sigo: Video Chat & Friends` (26).

Açıklamalar: `Meet new people with live video chat, private messages and virtual gifts.` (73), `Discover profiles worldwide, start a video call and make new friends.` (69), `Sigo is a live video chat app for adults 18+. Meet people worldwide.` (68), `Chat, make friends and practice languages with people around the world.` (71), `Private messages, virtual gifts and real-time conversations. 18+ only.` (70).

---

## 4. Mağaza girişi (ASO) — en kritik eksik

Şu anda **yalnızca varsayılan İngilizce giriş** var. Türkiye'de reklam verirken kullanıcı Türkçe mağaza sayfası görmeli; aksi hâlde dönüşüm düşer. Ayrıca başlık yalnızca "Sigo" olduğu için "görüntülü sohbet" gibi aramalarda görünürlük zayıf.

### Türkçe giriş (yeni dil olarak eklenecek)

**Uygulama adı (22/30):** `Sigo: Görüntülü Sohbet`

**Kısa açıklama (64/80):** `Canlı görüntülü sohbet, özel mesaj ve yeni arkadaşlar. Sigo 18+.`

**Tam açıklama:**

```
Sigo – Canlı Görüntülü Sohbet ve Yeni Arkadaşlar (18+)

Sigo, yetişkinler için tasarlanmış canlı görüntülü sohbet uygulamasıdır. Dünyanın dört bir yanından yeni insanlarla tanışın, gerçek zamanlı sohbet edin ve arkadaşlıklar kurun.

CANLI GÖRÜNTÜLÜ SOHBET
Bire bir görüntülü sohbet başlatın, yüz yüze konuşun ve her sohbette yeni bağlantılar keşfedin. Canlı görüntülü sohbet, sesli sohbet ve metin mesajları tek uygulamada.

YENİ İNSANLAR KEŞFEDİN
Farklı ülkelerden profillere göz atın, dil tercihlerine göre keşfedin ve çevrimiçi olan kişileri bulun. Farklı kültürlerden insanlarla tanışın, dil pratiği yapın ve yeni arkadaşlıklar kurun.

ÖZEL MESAJLAŞMA
Görüntülü sohbet bittikten sonra da konuşmaya devam edin. Özel mesajlar gönderin, anlarınızı paylaşın ve tanıştığınız kişilerle bağınızı koruyun.

COIN VE SANAL HEDİYELER
Coin bakiyenizi yönetin; desteklenen uygulama içi özellikler ve sanal hediyeler için coin kullanın. Uygun etkinliklerle ödüller kazanın.

PROFİL VE ÇERÇEVELER
Kişiliğinizi yansıtan bir profil oluşturun. Fotoğraf ekleyin, biyografinizi yazın, animasyonlu profil çerçeveleriyle görünümünüzü özelleştirin ve yeni seviyeler açın.

GÜVENLİK VE MODERASYON
Güvenliğiniz bizim için önemli. Profillerden ve sohbetlerden kullanıcıları engelleyin veya bildirin. Sigo; çıplaklık, cinsel içerik, taciz, nefret söylemi, şiddet ve yasa dışı faaliyetlere karşı topluluk kurallarını uygular. İhlaller hesap askıya alma veya kalıcı kaldırma ile sonuçlanabilir. Gizlilik ayarlarınızı yönetin ve hesabınızın silinmesini doğrudan uygulama içinden talep edin.

YALNIZCA 18 YAŞ VE ÜZERİ
Sigo, 18 yaş ve üzeri yetişkinlere yöneliktir. Tüm kullanıcılar yaş koşullarına, güvenlik önlemlerine ve Topluluk Kurallarına uymak zorundadır.

Sigo'yu indirin ve dünyanın dört bir yanından yeni insanlarla tanışmaya başlayın!
```

### İngilizce giriş güncellemesi

- Başlık: `Sigo` → `Sigo: Live Video Chat` (21/30)
- Kısa açıklama: `Live video chat, private messages and new friends. Adults 18+ only.` (67/80)
- Tam açıklama mevcut hâliyle yeterli; başlık ve kısa açıklama güncellenince "video chat" aramalarında görünürlük artar.

### Nasıl eklenecek

Play Console → **Mağaza girişleri** → **Girişi düzenle** → "Düzenlenecek dili seçin" → **Dil ekle** → Türkçe (tr-TR). Metinleri yapıştır → **Kaydet** → **İleri** → **İnceleme için gönder**.

> Zamanlama: Uygulama sürümü şu anda incelemede. Mağaza girişi değişikliği gönderildiğinde Play "İncelemenizi yeniden başlatmak istiyor musunuz?" diyebilir. Bu, sürüm incelemesini baştan başlatabilir. Öncelik sırası: (a) sürüm onayı beklenir, sonra giriş güncellenir; veya (b) dönüşüm için erken avantaj isteniyorsa şimdi gönderilip inceleme yeniden başlatılır. Karar sizin; ben (a) öneriyorum.

---

## 5. Lansman öncesi tanıtım planı (7 gün)

Play ön kayıt başlatılamadığı için lansman öncesi tanıtım harici kanallardan yürütülmeli. Hepsi 18+ tonunda, abartısız ve Play politikalarına uygun olmalı.

**Gün -7 — Teaser**
- Instagram/TikTok hikâye: `sigo-story-1080x1920-tr.png`
- Metin: "Yeni insanlarla tanışmanın daha sade yolu. Sigo çok yakında Google Play'de. 18+"

**Gün -4 — Özellik tanıtımı**
- Kare görsel + metin: "Canlı görüntülü sohbet, özel mesaj, sanal hediyeler. Sigo çok yakında. 18+"
- Instagram gönderisi, X paylaşımı, WhatsApp durumu.

**Gün -2 — Merak / topluluk**
- "Sigo'da ilk sohbetini kiminle yapmak isterdin?" soru gönderisi.
- Yorumlarda Play bağlantısı için "yayında haber vereceğiz" notu.

**Gün 0 — Lansman**
- Play bağlantısı: `https://play.google.com/store/apps/details?id=com.sigo.litxtech`
- UTM'li bağlantı (aşağıda) ile indirme kaynağını ölç.
- Hikâye + gönderi + kısa ekran kaydı videosu.
- Desteklenen dillerde (TR/EN) iki metin.

**Gün +1…+7 — Süreklilik**
- Haftada 3 gönderi: güvenlik özellikleri, profil çerçeveleri, görüntülü sohbet ipuçları.
- Kullanıcı yorumlarına yanıt; mağaza yorumlarına yanıt.
- İlk 20 kullanıcıdan geri bildirim; CPI ve kayıt dönüşümünü izle.

**Örnek lansman metni (TR):**

> Sigo artık Google Play'de. Yeni insanlarla canlı görüntülü sohbet edin, özel mesaj gönderin, dil pratiği yapın. 18 yaş ve üzeri yetişkinler içindir.
> İndir: https://play.google.com/store/apps/details?id=com.sigo.litxtech

**Örnek lansman metni (EN):**

> Sigo is now on Google Play. Meet new people with live video chat, send private messages, and practice languages. For adults 18+.
> Get it: https://play.google.com/store/apps/details?id=com.sigo.litxtech

---

## 6. Ölçüm ve UTM

Play Console kurulum kaynaklarını görmek için mağaza bağlantısına `referrer` ekle:

```
https://play.google.com/store/apps/details?id=com.sigo.litxtech&referrer=utm_source%3Dinstagram%26utm_medium%3Dsocial%26utm_campaign%3Dlansman
```

- `utm_source`: instagram, tiktok, google, whatsapp, x
- `utm_medium`: social, cpc, referral
- `utm_campaign`: lansman, teaser, appcampaign

Takip edilecek metrikler: mağaza ziyaretçisi → kurulum oranı, kurulum başına maliyet (CPI), ilk gün kayıt oranı, 7. gün elde tutma, ilk görüntülü arama oranı, abonelik/coin dönüşümü. Google Ads uygulama kampanyası kurulumları otomatik raporlar; uygulama içi dönüşüm için Firebase/GA4 olayları gerekir.

---

## 7. Uyumluluk kontrolü

- **Google Play reklam politikası:** Uygulama kendi tanıtımı için reklam verebilir. Uygulama içinde reklam yoksa Play "Uygulama reklam içeriyor mu?" beyanı **Hayır** kalmalı; reklam SDK'sı eklenirse güncellenmeli.
- **18+ ve flört/sosyal uygulama:** Reklamlarda cinsel içerik iması, çıplaklık, escort/sex work çağrışımı olmamalı. Google Ads flört kategorisi bazı ülkelerde kısıtlıdır; hesap politikası gereği yalnızca izin verilen ülkelerde ve 18+ hedefleme ile yayınlanır.
- **Yanıltıcı vaat yok:** "Hemen aşkını bul", "en iyi sohbet uygulaması", "ücretsiz" gibi garanti/abartılı ifadeler kullanılmamalı. Coin ve abonelikler ücretlidir; reklamda "ücretsiz" denmemeli.
- **Meta veri politikası:** Başlıkta tekrar/anahtar kelime yığını, emoji veya rakip marka adı olmamalı. Önerilen başlıklar marka + kategori tanımıdır.
- **Görsel izinleri:** Reklam görsellerindeki kişiler demo/tanıtım profilleridir. Gerçek kullanıcı fotoğrafı kullanılacaksa yazılı izin alınmalı.
- **KVKK/GDPR:** Google Ads ve Play install referrer verileri için gizlilik politikasında pazarlama/ölçümleme açıklaması bulunmalı; Firebase/GA4 eklenirse Veri güvenliği formu güncellenmeli.
- **Teşvikli kurulum/yorum yok:** Kurulum veya 5 yıldız karşılığı ödül verilmemeli.

---

## 8. Lansman günü kontrol listesi

- [ ] Üretim incelemesi onaylandı, 1.0.1 (5) yayında
- [ ] Türkçe mağaza girişi eklendi ve incelemeden geçti
- [ ] İngilizce başlık/kısa açıklama güncellendi
- [ ] `litxtech.com/sigo` sayfasına Google Play düğmesi eklendi, konum metinleri güncellendi
- [ ] Google Ads hesabı + faturalandırma hazır, Play/Firebase bağlı
- [ ] Uygulama kampanyası yayında (metin + 3 görsel + video)
- [ ] Lansman öncesi arama kampanyası siteye trafik gönderiyor
- [ ] UTM'li sosyal bağlantılar hazır
- [ ] İlk hafta günlük CPI/kurulum/kayıt kontrolü
- [ ] Mağaza yorumlarına yanıt planı hazır

---

## 9. Sizin tarafınızdan gerekenler

1. **Google Ads hesabı + ödeme yöntemi** (hesap açma ve kart doğrulama oturum gerektirir).
2. **Türkçe mağaza girişini ekleme adımı**: tarayıcı paneli görünürken ben yapabilirim; aksi hâlde Play Console'dan 2 dakikalık manuel işlem (metinler hazır).
3. **Site erişimi**: `litxtech.com/sigo` sayfasına Play düğmesi ve güncel metin. Site kaynağı bu depoda değil.
4. **Onay**: Mağaza girişi değişikliği gönderilirse sürüm incelemesi yeniden başlayabilir. Erken gönderim isteyip istemediğinizi belirtin.
