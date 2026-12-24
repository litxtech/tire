# Dizine eklenmeyen 9 bin sayfa — 24 Aralık 2026 kontrolü

## Kısa cevap

**Hayır, sitede bir arıza yok ve Google bizi cezalandırmıyor.** O 9 bin sayının **9.024'ü "Keşfedildi – şu anda dizine eklenmiş değil"** — yani Google o adresleri kuyruğa almış ama **henüz açıp bakmamış**. Tarayıp da "bunu dizine koymuyorum" dediği sayfa sayısı **99**. Zaten **8.740 sayfamız dizinde**; bu, iki haftalık bir domain için normalin üstü. Rakam korkutucu görünüyor ama sebebi teknik değil, **hacim ve gençlik**.

## Google'ın dediği (Search Console, veri günü 21.12)

| Durum | Sayfa |
| --- | --- |
| Dizine eklenen | 8.740 |
| **Dizine eklenmedi (toplam)** | **9.160** |
| — Keşfedildi, henüz taranmamış | 9.024 |
| — Tarandı, yine de eklenmedi | 99 |
| — Yönlendirmeli sayfa | 30 |
| — Bulunamadı (404) | 7 |
| — "noindex" nedeniyle hariç | 1 |

Site haritası ekranı: 24 Aralık'ta gönderilmiş, son okuma 24 Aralık, durum **Başarılı**, keşfedilen sayfa **8.438**.

## Neden 9.160? Hesap tutmuyor, sebebi bu

Bugün site haritasında **8.438** adres var. Google'ın tanıdık toplam adres sayısı ise 8.740 + 9.160 ≈ **17.900**. Yani **~9.400 adres artık site haritamızda değil** — bunlar 18 Aralık'ta budadığımız eski dalganın (ilçe, mahalle, dünya-geneli ülke-katmanları; o gün ~17.800 sayfamız vardı) Google'ın belleğinde kalmış adresleri. Bu adreslerin hepsi ya canlı bir sayfaya kalıcı yönlendirme veriyor ya da yönlenmiş hâlde duruyor; Google'ın kuyruğunda ise haftalarca "keşfedildi, taranmadı" yazılı kalırlar. **Bu yüzden 9.024'ün büyük kısmının budadığımız eski sayfalar olduğu sonucu yukarıdaki hesaptan çıkıyor** — aşağıda tek doğrulanmamış nokta olarak duruyor.

## Teknik tarafı tek tek kontrol ettim

- **robots.txt** temiz: tüm site açık, sadece uygulama, api, yönetim, hesap, mesaj ve ödeme klasörleri kapalı. Site haritası satırı doğru.
- **Canlı 171 sayfa örneği çektim** (her kümeden, rastgele aralıklarla): **200 dışı tek bir yanıt yok** (0 kırık), **kendi adresini göstermeyen tek sayfa yok**, **gizleme etiketi taşıyan tek sayfa yok**, yanıt süresi **84–120 ms**, sayfa başına **662–2.179 kelime**. Yani "tarayıcı geliyor, bir şey bulamıyor" durumu yok.
- **Kopya içerik ölçümü** (kelime dizisi benzerliği): benzersizliğe en yakın küme blog %6 ve dünya saati %8; en kalabalık benzerlik şehir sayfalarında %59, cinsiyet-ülke sayfalarında %49, iniş sayfalarında %23. **Birebir kopya (>%90) tek sayfa çıkmadı.** Şablonlu ama kopya değil — Google'ın "düşük değerli" diye toplu red vermesinin sebebi bu değil.
- **İç link**: site haritasındaki her adresin en az bir yerden bağlandığı testle kilitli; budanan katmanlar 404 değil kalıcı yönlendirme veriyor. Bu zaten daha önce yapılmış.

## Ama burada bakılması gereken gerçek sayı şu

Search Console Performans (12–22 Aralık): **18.900 gösterim, ortalama %7,4 tıklama oranı, ortalama 14,4. sıra** → kabaca **1.400 tıklama**. İki haftalık domain için bu iyi.

Kendi ölçümümüz ise şunu söylüyor: o **8.438 adresin yalnız 690'u (%8)** 13 günde en az bir ziyaret almış.

| Küme | Site haritasındaki adres | Ziyaret alan | Oturum payı |
| --- | --- | --- | --- |
| İniş sayfaları | 2.670 | 319 | %51 |
| Dil ana sayfaları | 17 | 14 | %15 |
| Şehir sayfaları | 831 | 149 | %10 |
| Cinsiyet/kitlesi sayfaları | 3.567 | 110 | %7 |
| Ülkeler | 125 | 37 | %3 |
| Özellik/hakkımızda sayfaları | 71 | 15 | %1 |
| Blog | 579 | 18 | %1 |
| Ülke-konu sayfaları | 500 | 16 | %1 |

En çarpıcı satır: cinsiyet-ülke katmanının **şehir sayfaları — 2.593 adres, yalnız 40'ı ziyaret almış, toplam 47 oturum.** Sitemap yükünün **%31'i**, trafiğin **%2'si**.

Ayrıca site haritasındaki 8.438 adresin **5.743'ü (%68) aynı tarihi (18 Aralık) taşıyor** ve en büyük dosya (iniş sayfaları) tek başına ~5 MB. Google'a "hepsi aynı gün değişti" diyen bir toplu güncelleme izlenimi veriyoruz; bu, taramayı önceliklendirmesini zorlaştırır.

## Tek karar

**Site haritasını talepten düşür, sayfaları yayından düşürme.** Cinsiyet-ülke **şehir** katmanını (2.593 adres) ve ülke-konu katmanını (500 adres) site haritası gönderiminden çıkarıyoruz; sayfalar yayında ve içeriden bağlı kalmaya devam eder, sadece Google'a "bunları öncelikli tara" demekten vazgeçeriz. Kalan ~5.300 adresi çocuk dosyalar halinde (12 ayrı site haritası) ayrıca göndereceğiz ki blog ve şehir/ülke sayfaları tek dosyanın kuyruğunda bekmesin, ve son-değişim tarihlerini toplu 18 Aralık damgasından gerçek değişim tarihine çevireceğiz. Bu, gönderdiğimiz tarama talebini **%37 azaltır** ve ölçülmüş trafiğin **%97'sini** olduğu gibi bırakır.

Beklenti ayarı: bu değişiklik **9.024 sayısını hemen düşürmez.** Kuyruktaki eski adresler kendi kendine, tahminen 4–8 hafta içinde erir. Bu sayının önemi de yok zaten; **8.740 sayfamız dizinde ve 1.400 tıklama alıyoruz.**

## Asıl delik başka yerde

Dizine giren sayfa sayısı bizi indirmeye taşımıyor: 13 günde **indirme sayfasına 33 oturum** düştü ve **ölçülebilir tek bir kurulum** yok. Yani sorun "Google sayfalarımızı bulmuyor" değil, **"bulan kişi mağaza bağlantusuna gelmeden çıkıyor"**. Bu delik, onay bekleyen Android sürümündeki ölçümleme işinin içinde (mağaza butonu tıklamalarının kaydı ve mağazadan gelen referansın okunması) — orası kapanmadan SEO tarafına yapılacak her iş gösteri olur.

## Okuyamadığım tek satır

Search Console'un "yalnızca gönderilmemiş sayfalar" kırılımı ve örnek adres listesi açılamadı (rapor ekranındaki filtre listesi bu arayüzden tıklamayı reddediyor). Bu yüzden 9.024'ün ne kadarının eski dalga, ne kadarının bugünkü 8.438 içinde henüz taranmamış olduğu **tahmin değil, doğrulanmamış** tek nokta. İki ayrı veriyle kapanır: ya o ekrana elle bir bakış, ya 1.400 tıklamanın hangi sayfalara geldiğini gösteren Performans Sayfalar sekmesi.
