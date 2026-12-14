# Sigo — 2026 büyüme ve organik trafik planı

Bu plan, `sigochat.com` üzerindeki SEO altyapısını (17 dil, 119 dizinlenebilir sayfa, ülke ve niyet sayfaları) gerçek ürün özellikleriyle birleştirir. Sayısal bütçe ve maliyet aralıkları **planlama varsayımıdır**; kanal testleriyle doğrulanmadan taahhüt olarak kullanılmamalıdır.

## 1. Ürünün doğru konumu

Sigo, herkese açık bir akış veya takipçi yarışı değil; yakındaki yetişkinlerle **özel sohbet**, isteğe bağlı sesli/görüntülü arama, sohbet içi çeviri ve aynı hesabın web + mobilde çalışması üzerine kurulu. Pazarlama dili de bunu yansıtmalı:

- “Sahne alma, sohbet et.”
- “Herkese açık akış yok. Özel konuşma var.”
- “Arama bir zorunluluk değil; iki taraf da isterse.”
- “Aynı hesap, telefon ve web.”

Bu konum, Tinder/Badoo gibi “herkes herkesle eşleşsin” uygulamalarından ve Tigo/Azar gibi canlı yayın/coin ekonomisinden ayrışır. Reklam görsellerinde çıplaklık veya cinsel vaat kullanılmamalı; 18+ yaş ve güvenlik mesajı korunmalı.

## 2. Pazar önceliği

| Öncelik | Pazar | Neden | İlk kanal |
|---|---|---|---|
| 1 | Filipinler | İngilizce/Filipino, yüksek sosyal medya ve görüntülü sohbet kullanımı, düşük test maliyeti | TikTok organik + mikro influencer, ASO |
| 2 | Türkiye | Büyük mobil pazar, güçlü TikTok/Instagram kullanımı, mevcut Türkçe içerik | TikTok/Reels, dil değişimi toplulukları |
| 3 | İspanya | Latin Amerika için giriş kapısı, daha yüksek ödeme gücü | Instagram Reels, SEO, App Campaigns |
| 4 | Venezuela + Kolombiya | İspanyolca ortak içerik, yüksek etkileşim, düşük CPI | TikTok, referral, üniversite toplulukları |
| 5 | Suudi Arabistan + Kuveyt | Arapça ve RTL hazır; yüksek mobil kullanım | Yerel içerik, güvenlik vurgusu, influencer |
| — | Suriye | Reklam yok; yalnızca organik bilgi sayfası | SEO, reklam dışı |

Latin Amerika’da “latin kadınlar dünya erkekleriyle konuşsun” mesajı, kadınları bir ürün öğesi gibi gösteren bir dille değil; **karşılıklı rıza, dil çeşitliliği ve güvenli sohbet** diliyle kurulmalı. Kadın kullanıcılar için güvenlik ve kontrol mesajları, erkek kullanıcılar için “gerçek konuşma” mesajları ayrı test edilmeli.

## 3. Huni ve ölçüm

Ana huni:

`görüntüleme → mağaza tıklaması → kurulum → kayıt → profil tamamlama → ilk mesaj → ilk yanıt → 7. gün dönüş → ilk arama → ödeme`

GA4’te izlenen olaylar:

- `download_click` (mağaza ve platform)
- `web_app_open`
- `language_switch`
- `consent_accept`

Öneri: `download_click` ve `web_app_open` GA4’te **anahtar olay** olarak işaretlenmeli. Uygulama tarafında `signup_complete`, `profile_complete`, `first_message_sent`, `first_call_connected`, `purchase` olayları sunucu tarafından ölçülmeli; web ve uygulama arasında ortak bir `user_id` köprüsü kurulmalı.

Kanal bazlı UTM standardı:

`utm_source=tiktok|instagram|google|bing|yandex|referral&utm_medium=organic|paid|social&utm_campaign=<pazar>_<yaratıcı>_<tema>`

## 4. Edinme kanalları

### 4.1 TikTok ve Reels (ilk 90 günün ana motoru)

Üç içerik sütunu:

1. **İlk mesaj / sohbet anı**: “Ne yazacağını bilemediğin an” gibi relatable kısa videolar; uygulama ekranı son 2 saniyede.
2. **Dil değişimi**: Türkçe-İngilizce, İspanyolca-Filipince konuşan iki kişinin Sigo çevirisiyle sohbeti.
3. **Güvenlik ve kontrol**: Engelleme, bildirme, “aramayı reddetme”, “aynı hesap webde” gibi özellikler.

Format: 9:16, 8–20 saniye, yüz ve gerçek ekran kaydı, altyazı. Reklamda “ücretsiz indir” ve mağaza bağlantısı; “hemen aşk bul” gibi doğrulanamaz vaat yok. Mikro influencer (10K–100K) ile başlanmalı; tek büyük influencer yerine 10–20 küçük hesap test edilmeli.

### 4.2 ASO

- Mağaza başlığı ve alt başlığında “private chat”, “meet nearby”, “18+” ve yerel dilde karşılıkları.
- İlk üç ekran görüntüsü: özel sohbet, çeviri, güvenlik/engelleme. Çıplaklık yok.
- Yorum istemi: yalnızca olumlu anlardan sonra (ilk yanıt, ilk arama) ve gerçek kullanıcıdan.
- Anahtar kelime araştırması: ülke bazlı “video chat”, “meet people”, “language exchange”, “chat app” varyantları.

### 4.3 SEO ve içerik

Mevcut 119 sayfa korunmalı; yeni içerik üç kümede büyütülmeli:

- **Niyet**: “video chat app”, “meet people nearby”, “private chat app”, “language exchange chat”.
- **Ülke/şehir**: İspanya, Venezuela, Kolombiya, Filipinler, Türkiye, Suudi Arabistan, Kuveyt.
- **Güvenlik**: “online chat safety”, “how to block and report”, “video call consent”.

Her yeni sayfa için: benzersiz başlık, 70–190 karakter açıklama, tek H1, FAQPage (yalnızca görünen SSS), BreadcrumbList, iç bağlantı ve sitemap kaydı. Yeni sayfalar `src/seo/landings.mjs` veya blog modeline eklenmeli; statik kopya üretilmemeli.

Dış bağlantı (backlink) için gerçekçi ilk adımlar:

- Uygulama dizinleri ve startup listeleri (Product Hunt, BetaList, alternativeto).
- Dil değişimi ve expat topluluklarına faydalı rehber içerikleri.
- LitxTech kurumsal sayfasından Sigo’ya bağlantı.
- Yerel teknoloji bloglarına “yeni uygulama” tanıtımı; ücretli yorum değil.

### 4.4 Referral

Uygulamada davet altyapısı var. Web’de davet bağlantısı `cid` parametresini koruyor. Öneri:

- Davet eden ve edilen için ödül **yalnızca doğrulanmış kayıt + ilk mesaj** sonrası.
- Aynı cihaz/IP/cihaz parmak iziyle kötüye kullanım engeli.
- Ödül miktarı ve koşulları net; “davet et, sınırsız kazan” değil.
- 60 bonus coin hoş geldin hediyesi canlıya alınmadan hiçbir sayfada “yeni üyeye 60 coin” denmemeli.

### 4.5 Ücretli reklam

Başlangıç bütçesi kanal başına küçük testlerle:

- TikTok Spark Ads + Meta Reels: Filipinler ve Türkiye’de günlük 20–50 USD test.
- Google App Campaigns: İspanya ve Körfez’de kurulum başına maliyet testi.
- Bing/Microsoft Advertising: düşük hacimli ama düşük rekabetli arama niyetleri.

Planlama aralıkları (garanti değil): Filipinler 0,30–1,00 USD CPI; Türkiye 0,50–1,50 USD; İspanya 1,50–4,00 USD; Latin Amerika 0,40–1,20 USD. Gerçek değerler kreatif, yaş ve hedeflemeye göre değişir; 7. gün tutundurma ve ilk ödeme olmadan ölçeklenmemeli.

## 5. 30 / 60 / 90 gün

**0–30 gün**
- Yeni “Sigo yeni” sayfalarını canlıya al ve GSC’de dizinle.
- IndexNow ile Bing/Yandex/Seznam’a 119 URL gönder.
- GA4 anahtar olaylarını işaretle; UTM standardını uygula.
- Filipinler ve Türkiye’de 10’ar mikro influencer testi.

**30–60 gün**
- En iyi 3 kreatifi ölçekle; kötü kreatifleri kapat.
- İlk 20 gerçek kullanıcı görüşmesi: neden kayıt oldu, ilk mesajı ne tetikledi?
- Blog: “ilk mesaj”, “dil değişimi”, “güvenli görüntülü sohbet” rehberleri (EN/TR/ES/FIL).
- Mağaza yorumlarını ve ASO anahtar kelimelerini güncelle.

**60–90 gün**
- Referral ödülünü canlıya al (fraud kontrolüyle).
- İspanya ve Körfez’de ücretli test; Suriye’yi hariç tut.
- Web ve uygulama arasında dönüşüm hunisini karşılaştır.
- Backlink: 10 gerçek dizin/topluluk kaydı.

## 6. Temel KPI’lar

- Mağaza sayfası → kurulum dönüşümü
- Kayıt → profil tamamlama
- Kayıt → ilk mesaj (24 saat)
- İlk mesaj → ilk yanıt
- 7. gün ve 30. gün tutundurma
- İlk arama bağlantısı
- Ödeme yapan kullanıcı oranı ve ARPPU
- Organik oturum başına mağaza tıklaması
- Ülke/dil bazında indekslenen sayfa ve tıklama

## 7. Yapılmaması gerekenler

- Sahte puan, sahte kullanıcı sayısı, “milyonlarca üye” iddiası.
- Canlı olmayan hoş geldin bonusunu varmış gibi göstermek.
- Çıplaklık, cinsel vaat veya “hemen seks” çağrışımı.
- Suriye’ye reklam göstermek.
- Google’ı yanıltacak gizli metin, kapı sayfası veya sahte yorum.
- Aynı anda GA4 ve GTM’ye aynı sayfa görüntülemesini iki kez göndermek.

## Kaynaklar

- [IndexNow FAQ](https://www.indexnow.org/faq)
- [Bing Webmaster Tools](https://www.bing.com/webmasters)
- [Yandex Webmaster](https://webmaster.yandex.com/)
- [Google Search Console yardımı](https://support.google.com/webmasters)
- [GA4 etkinlikleri ve anahtar olaylar](https://support.google.com/analytics/answer/9267568)
- [Apple App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play politika merkezi](https://support.google.com/googleplay/android-developer/answer/9876937)
- [Social discovery software market, The Insight Partners](https://www.theinsightpartners.com/reports/social-discovery-software-market)
- [Mobile user acquisition guide, Appalize](https://github.com/appalize/aso-blog/blob/main/user-acquisition/mobile-user-acquisition-complete-2026-guide.md)
- [User acquisition strategy, Tenjin](https://tenjin.com/blog/blog-app-user-acquisition-strategy/)
