# Sigo — 2026 büyüme ve organik trafik planı

Bu plan, `sigochat.com` üzerindeki SEO altyapısını (17 dil, 7.182 dizinlenebilir sayfa: 935 niyet/marka/coin sayfası + 125 ülke sayfası + 831 şehir sayfası + 2.481 ilçe/semt sayfası + 973 mahalle sayfası + 1.241 dünya saati sayfası + 17 blog dizini + 511 blog yazısı + 68 temel/ürün sayfası) gerçek ürün özellikleriyle birleştirir. Mağaza durumu sayfalarda dürüstçe belirtilir: App Store indirilebilir; Google Play birkaç gün içinde yayında. Sayısal bütçe ve maliyet aralıkları **planlama varsayımıdır**; kanal testleriyle doğrulanmadan taahhüt olarak kullanılmamalıdır.

7 günlük lansman ve kullanıcı edinme operasyonu: `docs/acquisition-operation-2026-12.md`.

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
| 6 | Mısır + Fas | Büyük genç mobil nüfus, Arapça içerik ve Meta reklam taslakları; Fas'ta Fransızca arama etkisi | Arapça ülke sayfaları, Meta test |
| 7 | Brezilya | Portekizce flört/chat aramaları ve yüksek sosyal medya kullanımı | Portekizce SEO + Reels |
| 8 | Hindistan | İngilizce/Hintçe büyük mobil pazar; rekabet yüksek, flört kelimeleri daha güvenli | Hintçe SEO, düşük bütçeli test |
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

Mevcut 7.182 sayfa korunmalı; yeni içerik dört kümede büyütülmeli:

- **Niyet**: “video chat app”, “meet people nearby”, “private chat app”, “language exchange chat”.
- **Ülke/şehir**: Türkiye, İspanya, Venezuela, Kolombiya, Filipinler, Suudi Arabistan, Kuveyt, Mısır, Fas, Brezilya, Hindistan.
- **Yeni pazarlar (Aralık 2026)**: Almanya, Fransa, Rusya, Endonezya, Tayland, Japonya, Güney Kore, Çin, Malezya ve İran için 10 yerelleştirilmiş ülke sayfası (`countries.xml`), 100 şehir sayfası (`cities.xml`) ve bu dillerde online sohbet, tanışma ve özel mesaj niyet sayfaları (30 sayfa) eklendi. Mağaza görünürlüğünün ülkeye ve mağazaya göre değişebileceği dürüstçe belirtilir.
- **Genişletilmiş dünya ülkeleri (Aralık 2026)**: ABD, Birleşik Krallık, Kanada, Avustralya, Nijerya, Kenya, Gana, Güney Afrika; Meksika, Arjantin, Peru, Şili, Ekvador, Guatemala, Bolivya, Dominik Cumhuriyeti, Uruguay, Kosta Rika; Portekiz, Angola, Mozambik; Cezayir, Tunus, Ürdün, Lübnan, Irak, Libya; Belçika, İsviçre, Kanada (fr), Fildişi Sahili, Senegal, Kamerun, Demokratik Kongo Cumhuriyeti; Avusturya, İsviçre (de), Belçika (de); Kazakistan, Özbekistan, Belarus, Kırgızistan, Ermenistan, Azerbaycan, Gürcistan; Tayvan, Hong Kong; Brunei; Afganistan ve Tacikistan için 49 yerelleştirilmiş ülke sayfası ve 245 şehir sayfası eklendi. Ülke adları blog yazılarında geçiyor; her dilde dünya rehberi yazısı tüm ülkelere bağlanıyor ve ülke rehberi blogları yeni ülkeler için de üretiliyor.
- **Şehir sayfaları (270)**: Her ülke sayfası için 10 büyük şehir; URL yapısı `/{dil}/{ülke}/{şehir}/` (ör. `/tr/turkiye/istanbul/`, `/hi/india/mumbai/`, `/ar/saudi-arabia/riyadh/`, `/es/colombia/bogota/`). Şehir sayfaları ülke sayfasına bağlanır, aynı dildeki diğer şehirlerle iç bağlantı kurar ve `cities.xml` sitemap dosyasında listelenir.
- **Güvenlik**: “online chat safety”, “how to block and report”, “video call consent”.
- **Para kazanma, davet ve ajans (Aralık 2026)**: 17 dilin tamamında `earn` (para kazanma) ve `invite` (arkadaşını davet et) niyet sayfaları ile eksik 11 dilde ajans programı sayfası yayında (toplam 173 niyet sayfası). Sayfalar davet kodunu, uygun/doğrulanmış davet kurallarını, sunucuda hesaplanan komisyonu, doğrulanmış ödeme sürecini ve ajansını toplu taşıyan ekipler için yazılı sözleşmede tanımlı operasyonel kurulum desteğini anlatır; nakit bonus veya kazanç garantisi verilmez. Her dilde “video call guide” ve “agency & earn guide” blogları (34 yazı) yayında; yazılar ilgili video/ajans/davet sayfalarına iç bağlantı verir.
- **Marka ve isim netleştirme (Aralık 2026)**: `Sigo Chat` marka sayfası, `Sigo mu Sugo mu?` karşılaştırması ve `Sugo alternatifi` sayfaları 7 dilde (en, tr, es, ar, fil, pt, hi) yayında; aynı dillerde 4 marka rehberi (Sigo nedir, Sigo–Sugo farkı, Sugo alternatifi, güvenli indirme) bloglara eklendi. SUGO farklı bir geliştiricinin sesli sohbet/parti uygulaması olarak tarafsız ve doğrulanabilir biçimde anlatılır; taklit, sahte yorum veya bağlantı iddiası yoktur. Organization/WebSite/MobileApplication schema `alternateName` (Sigo Chat, sigochat) ve `disambiguatingDescription` ile güçlendirildi.
- **Blog (17 dil, 176 yazı)**: en, tr, es, ar, fil, pt, hi dillerinde 10 ortak rehber konusu (ilk mesaj, güvenlik, görüntülü arama, dil değişimi, rıza/sınırlar, dolandırıcılık işaretleri, profil fotoğrafı, durgun sohbet, arama gizliliği, yakındaki biriyle güvenli tanışma), 7 dilde 4’er marka rehberi ve 17 ülke için 2’şer yerel rehber; ayrıca tüm 17 dilde “sigo”, “sigo chat” ve “chat” konularında birer rehber (7 mevcut dilde Sigo Chat kullanımı + çevrimiçi sohbet, 10 yeni dilde Sigo/Sigo Chat/sohbet) yayında. Ülke yazıları ilgili ülke ve şehir sayfalarına iç bağlantı verir; blog dizinleri 17 dilde açıktır ve tüm yazılar `blog.xml` sitemap’inde listelenir.
- **Gece sohbeti, coin/ödeme ve rakip karşılaştırma dalgası (Aralık 2026)**: Gece sohbeti (`nightChat`) kümesi 17 dile çıkarıldı (11 yeni dilde 1v1 canlı gece sohbeti sayfası; her sayfa 4 bölüm + 3 SSS ile rastgele rulet veya herkese açık oda olmadığını, yaklaşık mesafeyi ve karşılıklı rızalı aramayı anlatır). Coin/cüzdan/banka sistemi rehberi 17 dilde bloglara eklendi; Sigo’nun banka olmadığı, coinlerin nakit değeri/faizi olmadığı, iade politikasının mağazaya bağlı olduğu ve ajans ödemelerinin ayrı doğrulama süreci olduğu anlatılır. Marka sayfaları 17 dile, karşılaştırma blogları (`brand-vs-sugo`, `brand-sugo-alt`) 17 dile genişletildi. `chat-app-compare` hub yazısı 17 dilde Sigo’yu SUGO, BIGO Live, Azar, OmeTV, Chatroulette, Litmatch ve Tigo ile tarafsız biçimde format bazlı karşılaştırır. Rakip alternatif sayfaları (`omegleAlt`, `azarAlt`, `ometvAlt`, `chatrouletteAlt`, `bigoAlt`, `litmatchAlt`, `tigoAlt`) 17 dilde yayında (111 yeni sayfa). Tüm bu sayfalarda marka isimleri yalnızca karşılaştırma için anılır; logo/kopya kullanılmaz, başlık ve açıklamalarda tıklanabilir arama niyeti korunur ve gövdede “Sigo, X değildir, bağlantılı değildir” açıklaması bulunur. Bu dalga sonrası toplam 563 niyet/marka sayfası ve 335 blog yazısı.
- **Global keyword dalgası (Aralık 2026)**: 8 ek rakip alternatifi markası (Monkey, Chatspin, CamSurf, Shagle, Flingster, CooMeet, Emerald Chat, HOLLA) 17 dilde 136 sayfa olarak eklendi. Ayrıca 17 dilde 4 editoryal küme (`bestVideoApps`, `globalVideo`, `strangers`, `freeVideo` — 68 sayfa) ve 2 tarafsız karşılaştırma kümesi (`vsAzar`, `vsOmetv` — 34 sayfa) yayında. Türkçe başlıklar hedef tabloya göre hizalandı: `Azar Alternatifi: Yeni Nesil Görüntülü Sohbet`, `OmeTV Alternatifi: Yeni İnsanlarla Tanış`, `Sugo Alternatifi: Global Video Chat`, `Litmatch Alternatifi: Birebir Görüntülü Sohbet`, `Azar mı Sigo mu?`, `OmeTV mi Sigo mu?` ve `En İyi Görüntülü Sohbet Uygulamaları`. Sayfalar gerçek ürün özelliklerini (yakındaki profiller, özel mesaj, karşılıklı rızalı arama, sohbet içi çeviri, herkese açık akış/rulet olmaması, coinlerin isteğe bağlı ve nakit olmadığı) anlatır; rakip logoları/görselleri kullanılmaz, kopya içerik üretilmez ve gövde/SSS’te bağlantısızlık açıklaması bulunur. Bu dalga sonrası toplam 563 niyet/marka sayfası, 1574 dizinlenebilir sayfa.
- **Dünya saati dalgası (Aralık 2026)**: 17 dilin tamamında birer dünya saati merkezi (`/{dil}/{worldClockSlug}/`, ör. `/en/world-clock/`, `/tr/dunya-saati/`, `/ar/waqt-al-alam/`, `/ja/sekai-tokei/`, `/ms/waktu-dunia/`) ve 72 ülke için ayrı canlı saat sayfası (`/{dil}/{worldClockSlug}/{ülke}/`, ör. `/tr/dunya-saati/united-states/`, `/ar/waqt-al-alam/saudi-arabia/`) yayında: toplam 17 hub + 1224 ülke sayfası = 1241 yeni sayfa, sitemap `world-time.xml`. Her sayfada sunucuda ön-render edilmiş saat/tarih/saat dilimi ofseti bulunur; `/world-clock.js` tarayıcıda saniyede bir günceller, sekme gizliyken durur. Hub sayfasında ziyaretçinin yerel saati ve UTC saati; ülke sayfasında ana saat dilimi + çok saat dilimli ülkelerde ek bölgeler, ülkeden paylaşım ve sohbet ipuçları, diğer ülkelere iç bağlantılar, 3 SSS ve App Store / Google Play indirme butonları vardır. `Intl.DisplayNames` ve yerelleştirilmiş şablonlarla ülke adları 17 dilde üretilir. Tüm sayfalarda ayrıca yerelleştirilmiş “Uygulamayı indir” kartı gösterilir; kapatınca `localStorage` (`sigo-app-card-dismissed`) ile kalıcı olarak gizlenir.
- **1v1 görüşme ve yeni niyet dalgası (Aralık 2026)**: Altı yeni niyet kümesi (`oneOnOneCall`, `voiceCall`, `liveCall`, `chatNow`, `languageExchange`, `newFriends` — 102 sayfa) ve eksik 32 dil/konu sayfası eklendi; böylece 41 niyet/marka konusunun tamamı 17 dilde yayında (697 niyet/marka sayfası). Yeni sayfalar başlık ve açıklamalarda tıklanabilir arama dili (“1v1 görüntülü görüşme”, “sesli sohbet”, “canlı görüntülü görüşme”, “hemen sohbet”, “dil değişimi sohbeti”, “internetten arkadaş bulma”) kullanır; gövdelerde 18+, yaklaşık mesafe, özel mesajla başlama, karşılıklı rıza ile arama, herkese açık akış/grup/rastgele rulet olmaması, isteğe bağlı coinler ve arama ücretinin bağlanmadan önce gösterilmesi anlatılır. Ayrıca tüm sayfalarda alt bilgiye yerelleştirilmiş dünya saati bağlantısı eklendi, niyet sayfalarının sitemap `lastmod` değeri kendi güncelleme tarihinden geliyor, sitemap indeksi alt dosyaların en güncel tarihini hesaplıyor ve sitemap görselleri sayfa tipine göre seçilerek toplam görsel girdisi 2086’ya düşürüldü (ülke/şehir sayfalarında tekrarlanan görsel yok).
- **Ülke/şehir genişletme + ilçe/semt dalgası (Aralık 2026)**: 35 yeni yerelleştirilmiş ülke sayfası ve 175 yeni şehir sayfası eklendi (toplam 111 ülke, 690 şehir). Her şehrin mevcut semt/mahalle listesinden otomatik olarak 2–4 ilçe/semt sayfası üretildi: `/{dil}/{ülke}/{şehir}/{semt}/` (ör. `/en/philippines/manila/ermita/`, `/tr/turkiye/istanbul/kadikoy/`), toplam 2.058 ilçe/semt sayfası. Her ilçe sayfası ülke → şehir → ilçe breadcrumb'ı, yerelleştirilmiş 3 uzun içerik bölümü + 3 SSS, komşu ilçe/şehir iç bağlantıları, FAQPage/BreadcrumbList schema ve `districts.xml` sitemap kaydı içerir; şehir sayfaları ilçe kartlarını listeler. İçerik dili şehir sayfasının diliyle aynıdır.
- **Coin, webcam, güvenli görüntülü sohbet ve alternatif dalgası (Aralık 2026)**: 17 dilin tamamında 11 yeni niyet sayfası (`adultVideo`, `webcamChat`, `webChat`, `safeVideoChat`, `longDistanceCall`, `chatFirstDating`, `talkSomeone`, `flirtVideoChat`, `chatrandomAlt`, `chatkiAlt`, `randochatAlt`) ve 3 coin sayfası (`coins`, `gifts`, `wallet`) — toplam 238 yeni sayfa — yayında. Coin sayfaları paketleri, bonus kurallarını, coinlerin nakit olmadığını, iade/mağaza kurallarını ve cüzdan senkronizasyonunu gerçek ürün kurallarıyla anlatır; “seks” kelimesi kullanılmaz, 18+ / rıza / sınır dili tercih edilir. Tüm sayfalarda indirme butonları ve indirme kartı bulunur; indirme alanlarında yerelleştirilmiş mağaza durumu (“App Store: şimdi indirilebilir. Google Play: birkaç gün içinde yayında”) statik HTML olarak yazılır. Yeni coin ve büyüme sayfaları ana sayfa/niyet sayfalarındaki ilgili bağlantı bloklarına eklendi; 17 dilin tamamı kapsanır.
- **Çapraz pazar, güvenlik ve RSS dalgası (Aralık 2026)**: Düşük kapsamlı 10 dil için 14 yeni yerelleştirilmiş ülke sayfası (tr/ru Almanya; fil Suudi Arabistan + BAE; id Malezya + Suudi Arabistan; ms Singapur; fr/de ABD; th Japonya; ja/ko/zh ABD; fa BAE), 70 şehir ve 210 ilçe/semt sayfası eklendi (toplam 125 ülke, 760 şehir, 2.268 ilçe). Bu 10 dilde güvenlik ve rıza konulu birer yeni blog yazısı yayınlandı (toplam 411 yazı). Tüm sayfalara RSS keşif bağlantısı (`/feed.xml`, son 80 yazı) eklendi; `/feed.xml` Worker rotası ve `llms.txt` güncellendi. Ayrıca tüm dillerde ve statik sayfalarda VIP aboneliğin isteğe bağlı olduğu, mağaza hesabından yönetilip iptal edildiği doğru biçimde yazıldı; “abonelik yok” ifadeleri kaldırıldı. Blog ilgili sayfa blokları coin/cüzdan ve görüntülü sohbet niyet sayfalarına bağlanacak şekilde genişletildi.
- **Türkiye 81 il + mahalle dalgası (Aralık 2026)**: Eksik 71 il için gerçek ilçe adlarıyla 71 yeni şehir sayfası ve 213 ilçe sayfası eklendi; böylece Türkiye'nin 81 ilinin tamamı 3'er ilçeyle kapsandı (toplam 831 şehir, 2.481 ilçe). Ardından 17 dilde 324 gerçek ilçede 973 mahalle sayfası yayınlandı: `/{dil}/{ülke}/{şehir}/{ilçe}/{mahalle}/` (ör. `/tr/turkiye/trabzon/ortahisar/degirmendere/`, `/en/philippines/manila/ermita/padre-faura/`). Başlık ve H1'ler yerelleştirilmiş dikkat çekici kalıplar kullanır (“Değirmendere, Ortahisar, Trabzon: Yalnız mısın? Sigo'yu İndir”); ilçe sayfaları mahalle kartlarını listeler; mahalle sayfaları ülke → şehir → ilçe → mahalle breadcrumb'ı, 3 içerik bölümü, 3 SSS, FAQPage/BreadcrumbList schema ve `neighborhoods.xml` sitemap kaydı içerir (toplam 7.182 sayfa, 9 alt sitemap).
- **10 dilde 10 temel rehber dalgası (Aralık 2026)**: fr, de, ru, id, th, ja, ko, zh, ms ve fa dillerinde daha önce yalnızca 7 dilde bulunan 10 temel rehber konusu (`first-message`, `safety`, `video-ready`, `language-exchange`, `consent-boundaries`, `scam-signs`, `profile-photos`, `boring-chat`, `call-privacy`, `nearby-meet`) yerel dillerde yazılarak 100 yeni blog yazısı yayınlandı (toplam 511 yazı, 5.925 sayfa). Her yeni yazı 17 dilli hreflang kümesine bağlanır; başlık/açıklama uzunlukları, 3–4 bölüm ve 4 ipucu kuralları korunur. İçerikler 18+, rıza, yaklaşık mesafe, isteğe bağlı coin/VIP ve Google Play’in birkaç gün içinde yayına gireceği gerçeğiyle uyumludur.
- **Statik sayfa indirme çağrıları (Aralık 2026)**: Legal, iletişim, iade ve 404 gibi statik HTML sayfalarına da App Store / Google Play indirme bandı ve mağaza durumu eklendi; böylece sitedeki tüm HTML sayfalarında mobil uygulama butonları bulunur.
- **Görsel SEO (Aralık 2026)**: Sigo logosu her sayfanın başlığında ve alt bilgisinde anlamlı alt metinle; ayrıca tüm sayfalarda 5 gerçek uygulama görseli + logodan oluşan yerelleştirilmiş “Sigo uygulaması” galerisi (`/assets/sigo-app-discover.webp`, `/assets/sigo-app-messages.webp`, `/assets/phone-discover.webp`, `/assets/phone-chat.webp`, `/assets/og-sigo.jpg`) lazy loading ve sabit width/height ile yer alır. `og:image:alt`, `twitter:image:alt`, WebPage `primaryImageOfPage`/`image`, MobileApplication `screenshot`, BlogPosting `image` ve Organization `logo`/`image` alanları dolduruldu; sitemap dosyaları `image:image` girdileri, görsel başlıkları ve `image:caption` açıklamalarıyla genişletildi. Blog yazılarına yerelleştirilmiş uygulama görseli ve başlığı eklendi; her sayfada `site.webmanifest` bağlantısı, ana sayfada LCP görseli için preload, kök dizinde AI arama motorları için `/llms.txt` bulunur.

**Aralık 2026 flört/yakınlık kümesi (canlı):** Rakip analizinde Azar/OmeTV'nin ülke ve ilgi alanı filtreli küresel rastgele görüntülü sohbet sayfalarına, Lokum'un ise Türkçe niyet sayfaları + karşılaştırma + SSS düzenine yaslandığı görüldü. Doğrudan "sex" kelimeli yetişkin chat siteleri sert rekabetli ve mağaza/ilan politikaları açısından riskli; bunun yerine 18+ rıza ve sınır diliyle flört, çekim, yakınlık, gizem ve gizlilik kelimeleri seçildi:

- `flirtChat` (10 dil: tr, en, es, ar, fil, pt, hi, id, fr, de): flört sohbeti / flört chat / flirt chat / chat de flirteo / chat de flerte / दर्दशा... yerine `फ्लर्ट चैट` / chat flirty / chat flirt / Flirtchat.
- `intimateChat` (6 dil: tr, en, es, ar, fil, pt): gizli sohbet / intimate chat / chat íntimo / دردشة حميمية.
- Yeni ülke sayfaları: Mısır (`ar/egypt`), Fas (`ar/morocco`), Brezilya (`pt/brasil`), Hindistan (`hi/india`).
- Ton: “hemen aşk bul” veya cinsel vaat yok; her sayfada 18+, rıza, engelleme/bildirme, yaklaşık konum ve ücretsiz temel kullanım açıkça yazılı. Başlıklar tıklama için merak/duygu dili kullanır, açıklamalar 80–185 karakter aralığındadır.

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
- IndexNow ile Bing/Yandex/Seznam’a 7.190 URL gönder (7.182 sayfa + 8 statik sayfa; Aralık 2026'da güncellendi).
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
