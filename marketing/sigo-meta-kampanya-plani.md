# Sigo — Meta (Facebook/Instagram) Uygulama İndirme Reklamı ve Gönderi Planı

Tarih: 13 Aralık 2026 · Uygulama: Sigo (`com.sigo.litxtech`) · iOS App ID: `6845802520`

---

## 1. Şu anki durum (13 Aralık 2026 akşam)

| Konu | Durum |
|---|---|
| App Store mağaza sayfası | **Yayında** — iOS 1.0 (13 Aralık 2026) |
| Google Play mağaza sayfası | İncelemede — Android yayınlanınca ayrı Play kampanyası |
| Meta uygulaması | **Oluşturuldu** — "Sigo", App ID `1831440751456794` |
| Meta iOS platformu | **Kaydedildi** — Bundle `com.sigo.litxtech`, iPhone Store ID `6845802520`, otomatik uygulama içi satın alma günlüğü açık |
| Gizlilik / koşullar / veri silme URL'leri | **Eklendi** — sigochat.com/legal/{privacy,terms,delete-account} |
| Kategori | Mesajlaşma |
| İşletme portföyü bağlantısı | **Bekliyor** — Meta, Business Home'da geçiş anahtarı/parmak izi doğrulaması istiyor (`Litxtech LLC`, business `1248618140649796`) |
| Reklam hesapları | litxtech 1 `1518064475935949` (MasterCard ···· 8945, otomatik ödeme açık) · Litxtech LLC 2 `2948658485526794` · Litxtech LLC 3 `968532159051695` (2 ve 3'ün faturalandırma sayfası aynı doğrulamayı istiyor) |
| Facebook Sayfası | **Sigo sayfası bulunamadı** — yönetilen sayfalar: Trabzone, Litxtech, Tamuso. Kampanya için Sigo sayfası gerekli |
| Reklam görselleri | **Hazır** — `assets/ios/` 9 dosya (3 boyut × TR/EN/ES, App Store CTA) |
| Reklam metinleri | **Hazır** — aşağıda |

**Sıradaki iki adım:**
1. Tarayıcıda Business Home açılınca geçiş anahtarı/parmak izi doğrulaması yapılmalı; sonra uygulamaya Litxtech LLC portföyü + reklam hesapları bağlanır.
2. Sigo Facebook Sayfası oluşturulup (veya mevcut sayfa bağlanıp) kampanya taslağı açılır. Harcama yalnızca onay sonrası başlatılır.

---

## 1b. Eski durum notu (arşiv)

| Konu | Durum |
|---|---|
| Google Play mağaza sayfası | **Yayında değil (404)** — 1.0.1 (6) incelemede |
| App Store mağaza sayfası | **Yayında değil** — 1.0 incelemede |
| Meta reklam hesabı erişimi | Facebook oturumu **kapalı** (Qoder tarayıcısında giriş ekranı) |
| Reklam görselleri | **Hazır** — 6 dosya, 3 boyut × TR/EN (bu klasörde) |
| Reklam metinleri | **Hazır** — aşağıda |

**İki engel var:**

1. **Facebook girişi:** Reklam hesabına, sayfaya ve Ads Manager'a erişmek için Qoder'in tarayıcı panelindeki Facebook sekmesinde giriş yapılması gerekiyor. Şifre/2FA sohbete yazılmamalı; giriş panelde yapılmalı.
2. **Mağaza yayını:** Meta'da "Uygulama tanıtımı" kampanyası, uygulamayı mağazadan (Play/App Store) çekmek zorunda. Mağaza sayfası 404 iken kampanya **oluşturulabilir ama yayına alınamaz / harcama başlatılamaz**. İnceleme onaylandığı anda kampanya açılabilir.

Bu sırada hazırlanabilecek her şey hazırlandı: görseller, metinler, hedefleme ve bütçe planı.

---

## 2. Hazır reklam görselleri

**iOS seti — `assets/ios/`** (App Store CTA, Apple logosu, çift telefon kompozisyonu; üretim: `build-meta-ads-ios.mjs`)

| Dosya | Boyut | Kullanım |
|---|---|---|
| `sigo-ios-1080x1080-tr.png` | 1:1 | FB/IG akış — TR |
| `sigo-ios-1080x1350-tr.png` | 4:5 | FB/IG akış — TR (en çok yer kaplayan oran) |
| `sigo-ios-1080x1920-tr.png` | 9:16 | Story / Reels — TR |
| `sigo-ios-1080x1080-en.png` / `-1350` / `-1920` | 1:1 / 4:5 / 9:16 | FB/IG akış + Story — EN |
| `sigo-ios-1080x1080-es.png` / `-1350` / `-1920` | 1:1 / 4:5 / 9:16 | FB/IG akış + Story — ES (Latin) |

Görsellerde uygulamanın gerçek ekranları kullanıldı; demo profil isimleri kurgudur. "18+" ibaresi ve yaş uyarısı her görselde var.

**Android seti (eski)** — `assets/sigo-meta-*.png`, Google Play CTA; Play yayını sonrası güncellenecek.

---

## 2b. Eski görsel listesi (arşiv)

| Dosya | Boyut | Kullanım |
|---|---|---|
| `assets/sigo-meta-1080x1080-tr.png` | 1:1 | FB/IG akış (feed) — TR |
| `assets/sigo-meta-1080x1350-tr.png` | 4:5 | FB/IG akış — TR (en çok yer kaplayan oran) |
| `assets/sigo-meta-1080x1920-tr.png` | 9:16 | Story / Reels — TR |
| `assets/sigo-meta-1080x1080-en.png` | 1:1 | FB/IG akış — EN |
| `assets/sigo-meta-1080x1350-en.png` | 4:5 | FB/IG akış — EN |
| `assets/sigo-meta-1080x1920-en.png` | 9:16 | Story / Reels — EN |
| `assets/sigo-meta-1080x1080-es.png` | 1:1 | FB/IG akış — ES (Latin kadın) |
| `assets/sigo-meta-1080x1350-es.png` | 4:5 | FB/IG akış — ES (Latin kadın) |
| `assets/sigo-meta-1080x1920-es.png` | 9:16 | Story / Reels — ES (Latin kadın) |

Görsellerde uygulamanın gerçek ekranları kullanıldı; demo profil isimleri kurgudur. "18+" ibaresi ve yaş uyarısı her görselde var. Üretim betiği: `build-meta-ads.mjs`.

---

## 3b. Latin kadın önceliği (güncel karar)

Suriye hedeflemeden çıkarıldı. Tedarik tarafında öncelik: **İspanya, Venezuela, Kolombiya kadınları**. Uygulama içi İspanyolca yerel ayarı mevcut (`es.ts`, `es-ES`), yani onboarding ve arayüz İspanyolca çalışıyor.

**Hedefleme**

| Reklam seti | Ülke | Cinsiyet/Yaş | Dil | Kreatif |
|---|---|---|---|---|
| Latin-1 | Venezuela + Kolombiya | Kadın 18–35 | İspanyolca | ES 4:5 + 1:1 |
| Latin-2 | İspanya | Kadın 18–35 | İspanyolca | ES 4:5 + 9:16 |
| Latin-3 (test) | Venezuela + Kolombiya | Erkek 18–35 | İspanyolca | EN/ES, küçük bütçe |

Kadın reklam setlerinde **erkekleri tamamen hariç tut**; karışık hedefleme kadın CPI'sini yükseltir ve kreatif mesajını bozar. İlgi alanı olarak "Language learning / Online communities / Social networking" yeterli; çok daraltma.

**Maliyet (1000 kadın kurulumu)**

| Pazar | Tahmini CPI | 1000 kurulum |
|---|---|---|
| Venezuela + Kolombiya | $0,15–0,35 | $150–350 |
| İspanya | $0,60–1,20 | $600–1.200 |
| Harman (%65 VE/CO, %35 ES) | $0,30–0,65 | $300–650 |

**Kreatif dili:** Tigo'nun ekran görüntülerindeki gibi müstehcen görseller kullanılmamalı; Meta bunları reddeder, mağaza da işaretler. Sigo'nun farkı "temiz, doğrulanmış, gerçek sohbet". Kadınlara yönelik mesaj: güvenlik, doğrulanmış profil, dil pratiği, farklı ülkelerden insanlar. "Arkadaş bul / konuş" çerçevesi; flört iddiası yok.

**Tedarik avantajları (reklamdan daha ucuz)**
- Ülke başına ilk 500 kadına "Kurucu Üye" rozeti + 100 coin.
- Doğrulanmış rozet ilk ay ücretsiz.
- Arkadaş davetinde karşılıklı coin (sahte hesap riski için doğrulama şartı).
- Lansman haftasında kadınlara 2× hoş geldin bonusu.

**Dil ve eşleşme uyarısı:** Latin kadınlar ağırlıklı İspanyolca konuşuyor. Erkek tarafı Türkiye/Körfez olacaksa sohbet çevirisi kritik; görüntülü aramada dil bariyeri kalır. İlk aşamada Latin kadınları **İspanya + Latin Amerika erkekleriyle** eşleştirmek dönüşümü yükseltir; Körfez erkekleriyle eşleştirme ikinci dalga ve küçük bütçeli test olmalı.

---

## 3. Kampanya yapısı (öneri)

İki kampanya, her biri 2 reklam seti — toplam 4 hedef kitle:

### Kampanya A — Türkiye (TR, Türkçe kreatif)
| Reklam seti | Hedefleme | Not |
|---|---|---|
| A1 — TR Kadın | Türkiye · Kadın · 18–40 · Türkçe | Kadın kullanıcı arzı için |
| A2 — TR Erkek | Türkiye · Erkek · 18–45 · Türkçe | Talep tarafı; kadın profillerle eşleşir |

### Kampanya B — İngilizce köprü (EN kreatif)
| Reklam seti | Hedefleme | Not |
|---|---|---|
| B1 — PH / VE / CO Kadın | Filipinler, Venezuela, Kolombiya · Kadın · 18–40 · İngilizce + İspanyolca ilgi | İngilizce bilen pazarlar |
| B2 — Körfez Expat Erkek | Suudi Arabistan, BAE, Kuveyt · Erkek · 21–45 · İngilizce | Göçmen/expat erkekler; yerel Arapça hedefleme sonraki aşama |

**Suriye notu:** Google Play Suriye'de resmi olarak sunulmuyor; uygulama indirilemediği için Suriye'ye kurulum reklamı verilmez. Daha önceki analizde de bu nedenle çıkarılmıştı.

**İspanya:** İngilizce yeterliliği orta seviyede (EF EPI 2025: 539, "moderate"). İlk aşamada İngilizce kreatifle denenebilir; CPI yüksek çıkarsa İspanyolca varyant eklenir.

**Bütçe önerisi:** Başlangıç toplam **$30–40/gün** (A: $12–15, B: $18–25). İlk 7 gün "kurulum başına maliyet" (CPI) ölçülür, 14. günde iyi çalışan set 2–3× ölçeklenir, kötü çalışan kapatılır. Yaş alt sınırı **18**, üst sınır 45; ilgi alanı olarak "Online communities / Social networking / Video chatting" kullanılabilir, çok dar ilgi seçmekten kaçının.

---

## 4. Reklam metinleri

### Türkçe — birincil metin (A kampanyası)

**Varyant 1 (kısa):**
> Yeni insanlarla tanış, dilediğin an sohbet et. Sigo'da keşfet, mesajlaş, dilersen görüntülü konuş. 18+.

**Varyant 2 (özellik odaklı):**
> Profilleri keşfet, ilgi alanına göre yeni insanlar bul ve sohbeti başlat. Özel mesaj, görüntülü arama ve sanal hediyeler tek uygulamada. Sigo 18+ içindir.

**Başlık (40 karakter):** `Sigo — Yeni İnsanlarla Sohbet` (29)
**Açıklama (30 karakter):** `Keşfet, mesajlaş, konuş` (23)

### İngilizce — birincil metin (B kampanyası)

**Varyant 1:**
> Meet new people and start a conversation anytime. Discover profiles, send a message, and hop on a video call when you both want to. Sigo is for adults 18+.

**Varyant 2:**
> New people, real conversations. Chat privately, share virtual gifts, and video call from one app. Download Sigo — 18+ only.

**Headline (40):** `Sigo — Meet New People` (22)
**Description (30):** `Chat, call, connect` (18)

> Not: Reklam metinlerinde "dating / flört / sevgili bul" ifadesi kullanılmadı. Meta, flört odaklı reklamları ayrı kategoriye alıyor ve ön izin istiyor; "sosyal/iletişim" konumlandırması hem politika hem mağaza konumlandırmasıyla tutarlı.

---

## 5. Ads Manager kurulum adımları (giriş sonrası)

1. `business.facebook.com` → geçiş anahtarı doğrulaması → Litxtech LLC portföyü ve reklam hesaplarını Meta uygulaması `1831440751456794` ile ilişkilendir.
2. **Facebook Sayfası:** Sigo için sayfa oluştur (veya mevcut sayfayı bağla). Kategori: "Uygulama sayfası" / "İnternet şirketi". Profil + kapak görseli olarak `assets/ios/sigo-ios-1080x1350-tr.png` kullanılabilir.
3. Ads Manager → **Oluştur** → Amaç: **Uygulama tanıtımı (App promotion)** → platform **iOS**.
4. Uygulama seçimi: App Store ID `6845802520` / `com.sigo.litxtech` ile "Sigo" bulunur; bağlı Meta uygulaması `1831440751456794`.
5. Kampanya bütçesi: CBO açık, günlük $30. Reklam setlerinde ülke/cinsiyet/yaş/dil yukarıdaki gibi.
6. Yerleşim: **Advantage+ otomatik yerleşim**; 1:1 + 4:5 + 9:16 birlikte yüklenir (`assets/ios/`).
7. Reklam düzeyi: görsel + metin + başlık; "Call to action" → **İndir**.
8. Yayına almadan önce önizleme; mağaza sayfası hazır olduğundan yayın onayı kullanıcıda.

---

## 6. Organik gönderi planı ("resimli gönderim")

Sayfa açıldıktan sonra paylaşılacak 3 gönderi (görsel + metin):

**Gönderi 1 — Lansman duyurusu (TR)**
Görsel: `sigo-meta-1080x1350-tr.png`
> Sigo yayında! 🎉 Yeni insanlarla tanışmanın, sohbet etmenin ve dilediğinde görüntülü konuşmanın en kolay yolu. Keşfet, mesajlaş, bağlantı kur. Google Play'den indir. 18+.

**Gönderi 2 — Özellik tanıtımı (TR)**
Görsel: `sigo-meta-1080x1920-tr.png` (story olarak da paylaşılabilir)
> Profilini keşfet, ilgi alanına göre insanlar bul, özel mesajla sohbeti başlat. Görüntülü arama ve sanal hediyeler tek uygulamada. Sigo 18+.

**Gönderi 3 — Global/EN**
Görsel: `sigo-meta-1080x1080-en.png`
> New people, real conversations. Discover profiles, chat privately, and video call — all in one app. Download Sigo on Google Play. 18+.

> Not: Uygulama mağazada yayında olmadan "indir" bağlantılı gönderi paylaşılmamalı; önce "çok yakında" görseliyle duyuru yapılabilir (mevcut `sigo-story-1080x1920-tr.png`).

---

## 7. Yayın kontrol listesi

- [ ] Facebook girişi (Qoder tarayıcı panelinde)
- [ ] İşletme portföyü + reklam hesabı + ödeme yöntemi
- [ ] Sigo Facebook Sayfası
- [ ] Google Play onayı (1.0.1 / 6) → mağaza URL'si 200 dönüyor
- [ ] App Store onayı (1.0) → iOS kurulum kampanyası ayrıca
- [ ] Kampanya taslağı (A + B), görseller ve metinler yüklü
- [ ] Önizleme onayı → yayın
