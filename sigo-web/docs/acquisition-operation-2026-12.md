# Sigo — 7 Günlük Kullanıcı Edinme ve Lansman Operasyonu (Aralık 2026)

Bu belge, `sigochat.com` üzerindeki 7.182 sayfalık SEO altyapısını, App Store’da indirilebilir iOS uygulamasını ve Google Play’de birkaç gün içinde yayına girecek Android sürümünü tek bir 7 günlük edinme sprintine bağlar. Amaç; Sugo ve benzeri rakip aramalarında görünürlüğü artırmak, mağaza tıklamalarını ve nitelikli indirmeleri hızlandırmaktır. **7 gün içinde sıralama veya indirme sayısı garanti edilemez**; burada yapılan her adım ölçülebilir, dürüst ve tekrarlanabilir bir operasyon kurar.

Yasaklar (her kanalda geçerli): sahte yorum/puan, bot trafik, tıklama satın alma, rakip logoları veya telifli içerik kullanımı, “onlar biziz” izlenimi, doğrulanmamış üye/ödeme vaadi, canlı olmayan bonus coin duyurusu, cinsel içerikli görsel veya “seks” ifadesi, gizli metin / kapı sayfası. Karşılaştırmalarda rakip adı yalnızca tarafsız ve gerçek özelliklerle anılır, bağlantısızlık notu bulunur.

## 0. Gün 0 — Canlıya alma doğrulaması

- `https://sigochat.com/feed.xml` geçerli RSS (`application/rss+xml`) dönüyor ve son yazıları listeliyor mu?
- Yeni dalga örnekleri:
  - `https://sigochat.com/ja/amerika/`
  - `https://sigochat.com/fr/guides/securite-et-consentement-en-chat/`
- `https://sigochat.com/sitemap.xml` 9 alt sitemap gösteriyor mu? (`languages.xml`, `pages.xml`, `countries.xml`, `cities.xml`, `districts.xml`, `neighborhoods.xml`, `landing-pages.xml`, `world-time.xml`, `blog.xml`)
- Toplam URL 7.182 mi? (`node tools/indexnow.mjs --dry-run`)
- Örnek sayfalar 200 dönüyor ve App Store / Google Play butonları + mağaza durumu görünüyor mu?
  - `https://sigochat.com/tr/sigo-coin/` (veya `landing-pages.xml` içindeki Türkçe coin slug’ı)
  - `https://sigochat.com/en/sigo-coins/`
  - `https://sigochat.com/en/philippines/manila/ermita/`
  - `https://sigochat.com/tr/turkiye/istanbul/kadikoy/`
  - `https://sigochat.com/tr/turkiye/trabzon/ortahisar/degirmendere/`
  - `https://sigochat.com/en/philippines/manila/ermita/padre-faura/`
  - `https://sigochat.com/en/adult-video-chat/`
- Google Search Console: `sitemap.xml` zaten gönderildi; yeni sitemap alt dosyalarını **Sitemaps → yeni sitemap ekle** ile tek tek eklemek yerine indeksin kendisini yeniden gönderin; `districts.xml` ve `landing-pages.xml` için URL Denetimi ile 5–10 örnek URL isteyin.
- Bing Webmaster Tools ve Yandex Webmaster: `sitemap.xml` ekli mi? Değilse ekleyin. IndexNow canlı gönderimi: `node tools/indexnow.mjs` (7.182 URL).
- GA4: `download_click` ve `web_app_open` anahtar olay olarak işaretli mi? `utm_source` parametreleri çalışıyor mu?

## 1. Gün — Teknik dizinleme ve ölçüm

- IndexNow gönderimini doğrula (Bing/Yandex 200/202).
- GSC’de son 24 saatte taranan/gönderilen URL raporunu not al; hangi dillerde indeksleme gecikiyor bak.
- GA4’te `download_click` olayını platform (`app_store` / `google_play`), dil ve sayfa tipine göre segmentle. UTM standardı:
  `?utm_source=tiktok&utm_medium=social&utm_campaign=ph_launch_webcam`
- Store linklerinde tıklama takibi varsa App Store campaign token’ı / Play `referrer` parametresi ile kampanya adlarını eşle.
- 5 öncelikli pazar için haftalık hedef tablosu aç: Filipinler, Türkiye, İspanya, Suudi Arabistan/Kuveyt, Brezilya (+ Hindistan, Endonezya, Mısır/Fas).

## 2. Gün — ASO ve mağaza sayfası

- App Store başlık/alt başlık/anahtar kelimelerde “private chat”, “video call”, “meet nearby”, “18+” ve yerel karşılıklarını kullan; açıklamada gerçek özellikleri yaz (özel sohbet, sohbet içi çeviri, karşılıklı rızalı 1v1 arama, herkese açık akış yok, coinlerin isteğe bağlı ve nakit olmadığı).
- İlk üç ekran görüntüsü: keşfet, özel sohbet/çeviri, güvenlik/engelleme. Çıplaklık yok; ekranlardaki profiller örnek/fantazi olduğunu belirtecek şekilde.
- Google Play sayfası yayına alınınca aynı görselleri ve açıklama dili kullan; yayın öncesi sayfalarda “Google Play birkaç gün içinde yayında” bilgisi kalır.
- Yorum istemi: yalnızca gerçek kullanıcıya, ilk yanıt veya ilk aramadan sonra uygulama içi nazik istem; teşvikli yorum/puan yok.

## 3. Gün — Kısa video üretimi (TikTok / Reels / Shorts)

Tek oturumda 9:16, 8–20 saniyelik, altyazılı 12 video çek:

1. “İlk mesajı atmak zor geliyorsa” — ekran kaydı + tek cümlelik ipucu.
2. Dil değişimi: iki dilde selamlaşma, Sigo çevirisinin orijinali koruyarak konuşmayı sürdürmesi.
3. “Aramayı reddetmek ayıp değil” — kameranın isteğe bağlı olduğunu gösteren güvenlik videosu.
4. Aynı hesap telefonda ve webde: sohbeti bilgisayarda açmaya devam etme.
5. Coin cüzdanı: coinlerin neye yaradığı ve ne olmadığı (banka değil, nakit değil).
6. Gece sohbeti: herkese açık oda/rulet değil, 1v1 özel sohbet.
7. Yeni ülke/şehir sayfası tanıtımı: “Manila’da yakınındaki insanlarla özel sohbet”.
8. Sigo vs Sugo: “Sugo neyse o; biz Sigo’yu anlatıyoruz” — sakin, tarafsız, karşılaştırma vurgusu.
9. İlk buluşma değil, ilk sohbet: “tanışma sohbetle başlar”.
10. Güvenlik: engelleme/bildirme adımları.
11. 18+ sınırı ve hesap silme.
12. Davet/ajans programı: kuralları net, kazanç garantisi yok.

Yayın notları: profil biyografisinde tek bağlantı (`sigochat.com/<dil>/` veya kampanya UTM’li sayfa); video başlığında merak + netlik; açıklamada “18+”. Aynı videoyu farklı dillere altyazı/başlıkla yeniden yükle; 10–20 küçük hesap (10K–100K takipçi) ile tohumlama yap.

## 4. Gün — Topluluk, davet ve geri dönüş

- Uygulama içi davet bağlantılarını `cid` parametresiyle paylaş; davet ödülü kuralları doğrulanmış kayıt + ilk mesaja bağlı.
- Dil değişimi / expat / üniversite topluluklarında (Facebook grupları, Discord, Reddit uygun topluluk kurallarıyla) soru sorup faydalı yanıt ver; spam atmadan yalnızca ilgili sayfaya bağlantı ver.
- İlk 20 kullanıcıyla kısa görüşme: nereden geldi, neden indirdi, ilk mesajı ne tetikledi, nerede vazgeçti?
- Destek gelen kutusu: yeni kullanıcılara 24 saat içinde dönüş; hesap silme, güvenlik ve coin soruları için hazır yanıt şablonları.

## 5. Gün — Arama görünürlüğü ve içerik desteği

- GSC’de en çok gösterim alan ama düşük tıklamalı 20 sayfayı bul; başlık/açıklamalarını (70–190 karakter) tıklanabilir hale getir. Şişirme veya gizli anahtar kelime yok.
- Yeni coin/webcam/güvenli sohbet sayfalarından 3 tanesini sosyal medya paylaşımlarına bağla; ilgili blog yazılarına iç bağlantı ekle.
- Dünya saati sayfalarını “saat kaç” aramaları için haftalık içerik serisine bağla (ör. “Tokyo’da saat kaç? Uzaktaki arkadaşına ne zaman yazmalısın?”).
- Backlink: alternativeto/Product Hunt/BetaList gibi gerçek dizin kayıtları; LitxTech kurumsal sayfasından Sigo’ya bağlantı; yerel teknoloji bloglarına bilgi amaçlı kısa e-posta (ücretli sahte yorum değil).

## 6. Gün — Ölçüm ve optimizasyon

- GA4 raporu: kanal bazında `görüntüleme → download_click → app_open/login → first_message`.
- Ülke/dil bazında en yüksek `download_click` dönüşümü veren 3 sayfayı belirle; o ülkelerde organik video ve topluluk paylaşımını yoğunlaştır.
- Hangi videonun 3 saniye izlenme oranı yüksekse onun formatını çekmeye devam et; düşük olanları durdur.
- Google Play yayına girdiğinde tüm dillerdeki `storeStatus`/statik sayfa metinlerini “indirilebilir” durumuna güncelle ve mağaza bağlantısını duyur.

## 7. Gün — Sprint kapanışı ve sonraki hafta

- KPI özeti: organik oturum, mağaza tıklaması, indirme, kayıt, ilk mesaj, ilk yanıt, 7. gün dönüşü.
- En iyi 3 kreatifi ölçekle; en zayıf 3’ü kapat.
- Sonraki hafta için 2 ülke ve 2 içerik kümesi seç (ör. Endonezya + Fas; güvenli görüntülü sohbet + dil değişimi).
- Mağaza yorumlarını ve GSC UTM verisini haftalık rutine bağla.

## Hazır mesajlar (kopyala-yapıştır)

**Türkçe kısa video açıklaması:** “Yeni biriyle tanışmak için sahne almana gerek yok. Sigo’da yakınındaki yetişkinlerle özel sohbet et, çeviriyle dil engelini aş, görüntülü aramayı iki taraf da isterse aç. 18+ · ücretsiz indir · App Store’da şimdi, Google Play birkaç gün içinde.”

**English:** “No public feed, no follower race. Private chat with adults nearby, in-chat translation, and video calls only when both agree. 18+ · free download · App Store now, Google Play in a few days.”

**Español:** “Sin feed público ni carrera de seguidores. Chat privado con adultos cerca, traducción en el chat y videollamadas solo con acuerdo. 18+ · descarga gratis · App Store ya, Google Play en unos días.”

**العربية:** “بدون موجز عام أو سباق متابعين. دردشة خاصة مع بالغين قريبين، ترجمة داخل المحادثة، ومكالمات فيديو فقط بموافقة الطرفين. 18+ · تنزيل مجاني · App Store الآن وGoogle Play خلال أيام.”

**Filipino:** “Walang public feed, walang follower race. Pribadong chat sa mga adultong malapit, translation sa loob ng usapan, at video call lang kapag parehong pumayag. 18+ · libre i-download · App Store ngayon, Google Play sa ilang araw.”

**Português:** “Sem feed público e sem disputa por seguidores. Chat privado com adultos por perto, tradução na conversa e chamada de vídeo só com acordo. 18+ · download grátis · App Store agora, Google Play em poucos dias.”

## Ölçüm tablosu (haftalık doldur)

| Gün | Organik oturum | Mağaza tıklaması | İndirme | Kayıt | İlk mesaj | İlk yanıt | Not |
|---|---:|---:|---:|---:|---:|---:|---|
| 0 | | | | | | | |
| 1 | | | | | | | |
| 2 | | | | | | | |
| 3 | | | | | | | |
| 4 | | | | | | | |
| 5 | | | | | | | |
| 6 | | | | | | | |
| 7 | | | | | | | |

## Öncelikli sayfalar

- Coin: `https://sigochat.com/en/sigo-coins/`, `/en/sigo-coin-gifts/`, `/en/sigo-coin-wallet/` ve her dildeki karşılıkları (`landing-pages.xml`).
- Webcam / 18+ / güvenli görüntülü sohbet: `/en/webcam-chat/`, `/en/adult-video-chat/`, `/en/safe-video-chat/`, `/en/flirt-video-chat/`, `/en/chat-first-dating/`, `/en/talk-to-someone-online/`, `/en/long-distance-video-call/`, `/en/sigo-web-chat/`.
- Alternatifler: `/en/sugo-alternative/`, `/en/sigo-vs-sugo/`, `/en/chatrandom-alternative/`, `/en/chatki-alternative/`, `/en/randochat-alternative/`, `/en/monkey-alternative/`.
- Yerel: `/en/philippines/manila/ermita/`, `/tr/turkiye/istanbul/kadikoy/`, `/ar/saudi-arabia/riyadh/`, `/es/espana/madrid/`, `/pt/brasil/sao-paulo/`.
