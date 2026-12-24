# Kullanıcılar bizi nereden bulup indiriyor? — 24 Aralık 2026 geniş analiz

## Kısa cevap

Bugün elimizdeki tek doğru kaynak verisi, uygulamanın kendi kaydettiği "nereden geldim" bilgisi **değil** — o alanlar bomboş. Tabloyu cihaz kayıtları, bildirim kayıtları ve sitemizin ziyaret verilerinden geri kurduk. Sonuç: **iki ayrı kanal, iki ayrı kitle var.** 13 Aralık'ta App Store'a çıkıştan sonra **günde 20–40 iPhone kullanıcısı** geldi (Mısır, ABD, Pakistan, Türkiye, Hindistan, Brezilya, Körfez). 20 Aralık'ta Play'e 1.2.0 sürümü düşüp 21 Aralık'tan itibaren **günde 30–42 Android kullanıcısı** gelmeye başladı (Filipinler, Venezuela, Kolombiya). Android dalgasının ülkeleri, Instagram hesabımızın Aralık ayındaki İspanyolca/Filipince "videollamada para kazan" gönderileriyle birebir örtüşüyor. Sitemiz ise en çok **görülüyor ama en az indiren** kanal: Google aramasından günde ~150–380 ziyaretçi geliyor, indirme sayfasına ulaşan günde 3–7 kişi.

## Ölçümün dayandığı kanıtlar

641 hesap var, tamamı 10–24 Aralık arasında açılmış. Bunların 220'sinde "kaynak" satırı var; **hiçbirinde** gelen site adresi, kampanya etiketi, mağaza referansı, davet kodu veya ajans kodu yok. Kaynak sütunu ya "direct" ya "unknown" yazıyor — yani sistem bilinçli olarak "bilmiyoruz" diyor. En güvenilir vekil, kullanıcının uygulamayı ilk açtığında düşürdüğü bildirim cihazı kaydı: **218 iPhone, 116 Android** kullanıcısı. Sürüm/cihaz sayacı ile oturum sayacı 20 Aralıktan sonra iPhone tarafında neredeyse suskun (109 Apple girişli yeni hesabın 49'unda iPhone bildirim kaydı var ama hiçbiri cihaz/sürüm kaydında görünmüyor) — bu yüzden üç sayaç üç farklı tablo gösteriyor. Uyarı: bildirim izni vermeyen kullanıcılar sayılmaz, Android'de Google servisleri olmayan cihazlar hiç sayılmaz; gerçek Android hacmi bu 116'dan muhtemelen daha yüksek.

## Gerçek indirme (ilk açılış) eğrisi

| Gün | iPhone | Android |
| --- | --- | --- |
| 15.12 | 6 | 0 |
| 16.12 | 12 | 0 |
| 17.12 | 26 | 0 |
| 18.12 | 36 | 0 |
| 19.12 | 23 | 0 |
| 20.12 | 24 | 5 |
| 21.12 | 18 | 36 |
| 22.12 | 40 | 31 |
| 23.12 | 29 | 42 |
| 24.12 (yarım gün) | 5 | 4 |

## Hangi mağaza, hangi ülke

| Ülke | iPhone | Android |
| --- | --- | --- |
| Mısır | 35 | 0 |
| Filipinler | 0 | 34 |
| ABD | 18 | 0 |
| Venezuela | 0 | 17 |
| Pakistan | 15 | 0 |
| Türkiye | 13 | 6 |
| Hindistan | 12 | 0 |
| Brezilya | 9 | 0 |
| Fas | 8 | 0 |
| Suudi Arabistan | 6 | 0 |
| Kolombiya | 0 | 4 |
| Lübnan / Irak / Cezayir | 12 | 0 |

İki kitle birbirine değmiyor: iPhone trafiği Arapça + Güney Asya + ABD, Android trafiği Latin Amerika + Filipinler. Arayüz dili de bunu doğruluyor: 499 İngilizce, 47 İspanyolca, 26 Arapça, **24 Türkçe**. 641 hesabın yalnız 36'sı Türkiye'den.

## Sitemizin çektiği trafik (keşif yüksek, dönüşüm kopuk)

24 Aralık'a kadar 2.295 site oturumu ölçüldü. Giriş kaynağına göre: **Google araması 1.514 oturum (%66)**, adresi yazarak/iz bırakmayan 715 oturum (%31), sitemizden 25, Yandex 12, Facebook/Instagram 7, Telegram bağlantısı 1. Cihaz dağılımı %79 telefon (Android Chrome 929 + iPhone Safari 879 oturum) — yani vitrin sayfa telefonlarda görünüyor.

En çok girilen sayfalar: İngilizce ana sayfa 322 oturum, **"Tigo alternative" 95**, **"videollamada 1v1" (İspanyolca) 76**, **"Tigo badil" (Arapça) 75**, "görüntülü sohbet" (Türkçe) 65, web uygulaması keşfet sayfası 59, "en iyi görüntülü sohbet uygulamaları" (Arapça) 40, **"indir" sayfası yalnız 27 oturum**. Dil katmanı: İngilizce 291, İspanyolca 276, Türkçe 220, Arapça 216, Rusça 149, Portekizce 120, Fransızca 55, Tayca 47.

Kritik çelişki: Android patlamasının yaşandığı 21–23 Aralık'ta indirme sayfasına gelen oturum sayısı 7, 3, 4. Yani **Android dalgası sitemizden geçmedi**; insanlar mağaza bağlantusuna doğrudan bastı.

## Kanal kanal durum

**App Store (doğrulanmış, birinci kanal).** 13 Aralık'ta yayına girdi, 20 Aralıka kadar neredeyse tüm yeni kullanıcılar iPhone tarafındaydı. Türkiye vitrininde 1 değerlendirme (5,0), ABD'de 0 oy. Apple, mağaza dışı kaynağı bize hiç göstermiyor; burada bilebileceğimiz tek şey "iPhone'dan geldiği".

**Google Play (doğrulanmış, ikinci kanal ve büyüyen).** Sürüm 1.2.0 için sayfa 20 Aralıkta güncellendi, 21 Aralıktan itibaren Android ilk açılışları sıfırdan günde 36–42'ye çıktı. Dışarıdan görünen indirme rozeti hâlâ "50+" — 116 Android açılış kaydımızla çelişiyor; ya Google'ın rozeti gecikiyor ya da bir kısmı mağaza dışı kuruldu. **Bu, teyit edilmesi gereken tek kritik sayı.**

**Instagram (en güçlü şüphe, ölçülemiyor).** @sigochatapp hesabı Aralık ayında İspanyolca ve Filipince, "videollamada para kazan" temalı host çekme gönderileri paylaşıyor (Venezuela, Filipinler, Android ilanı). Android dalgasının ülkeleri tam bunlar. Gönderilerin linklerinde hiçbir kampanya etiketimiz olmadığı için bu kanalı veritabanımızda göremiyoruz.

**Davet / viral döngü (ölü).** 37 kullanıcı davet kodu üretmiş; kod bağlantısı **6 kez** tıklanmış, 0 kayıtla eşleşmiş, davet tablosunda 1 satır var. Yani yeni kullanıcıların neredeyse hiçbiri mevcut kullanıcısından gelmiyor.

**Ajans / elçilik programı (henüz sıfır).** 3 ajans, 3 davet kodu, 0 atıf, 0 etkinlik. Ajans başvuru sayfasında 2 kayıt var, ikisi de test. Sitenin "para kazan" country/city sayfaları (günde 2–7 oturum) şu an tek ajans trafiği.

**Ücretli reklam (iz yok).** Hiçbir kaynak satırında kampanya/etiket yok; dışarıdan da görünür reklam örneği bulunamadı. Reklam verilmediğini kesin olarak söyleyemiyoruz ama gelseydi şimdi görünürlüğü olmazdı.

**Telegram (yanlış yorum tuzağı).** Veride 2.157 "Telegram girişi" etiketi var; bu trafiğin Telegram'dan geldiği anlamına gelmiyor — bizim her yeni site ziyaretini kendi Telegram izleme kanalımıza yazdığımız bildirim kaydı. Gerçek Telegram kaynaklı ziyaret: **1 oturum.**

**APK, Aptoide, indir-siteleri, basın, TikTok, X, Reddit, YouTube (iz yok).** Paket adımını hiçbir APK aynasında/dizinde bulamadık; tek bağımsız haber-inceleme yok; TikTok/X/Reddit'te resmi hesap yok; YouTube'da tek kısa video, 5 izlenme.

## Kanal başına kalite ve para

İlk 48 saat davranışı: iPhone'dan gelen 218 kullanıcının %37'si profil gezdi, %19'u mesaj yazdı, %22'si görüşmeye girdi. Android'den gelen 116 kullanıcının %21'i gezdi ama **%37'si mesaj yazdı, %35'i görüşme yaptı** — Latin Amerika/Filipinler dalgası daha hızlı eyleme geçiyor.

Para tarafı hâlâ çok ince: bugüne kadar **9 kişi** ödeme yaptı, toplam yaklaşık **49 ABD doları**. Play üzerinden Türkiye'den 2 ödeme ($21.98, 2.700 coin); App Store üzerinden ABD, Mısır, Suudi Arabistan, Brezilya ve bir bölgesiz kayıttan $27. Web'den kartla coin almada 18 Aralıkta 5 deneme başarısız, 23 Aralıkta 1 deneme "aksiyon bekliyor" — **web üzerinden satış fiilen yok**, Google SEO trafiği paraya dönmüyor. Ücretsiz coin dağıtımı ise çok daha yüksek: görev ödülleri 4.462, hoş geldin 5.760, avatar 525, admin 5.000 — satıştan fazla hediye verdiğimiz tablo devam ediyor.

## Bilmek isteyip bilemediğimiz her şey

Uygulama, mağazadan gelen "bu kullanıcı şu bağlantıyla geldi" bilgisini hiç okumuyor; alan hazır, bağlantı kurulmamış. Sitemiz mağaza linklerine kampanya etiketi ekliyor ama uygulama okumadığı için bu bilginin bizdeki kısmı ziyan oluyor — etiketli link sayesinde **tek gerçek veri şu anda Play Konsol'unda duruyor**. Sitedeki mağaza butonu tıklamaları kayıt altına alınmıyor, bu yüzden "hangi sayfa indirme getiriyor" sorusu cevaplanamıyor. Web'de hesap açan kişi ile telefona kuran kişi eşleştirilemiyor. Kayıtların %21'inde (134 hesap) ülke hiç yok, iPhone sürüm/cihaz kaydı 20 Aralıktan beri yeni kayıt üretmiyor, ve hiçbir yerde kullanıcıya "bizi nereden duydun" diye sormuyoruz. Kaynak raporunu üreten hazır bir rapor var ama hiçbir yönetim ekranından açılmıyor — panelde kaynak ekranı bulunmuyor.

## Tek karar

Kod beklemeden bugün yapılacak tek iş: **Play Console → Performans/Edinimler → Kampanya ve trafik kaynağı raporuna** 21–23 Aralık için bakmak (site linkleri zaten etiketli olduğu için oradaki sayınlamalar gerçek ve bizi bekliyor) ve **App Store Connect → Sales and Trend → Sources** ekranına aynı tarihler için bakmak. Bu iki ekran, "kullanıcılar bizi nereden buluyor" sorusunun tek doğrulanabilir cevabını verir; Android tarafında "50+" rozetinin sebebi de (mağaza araması mı, bizim Instagram linkimiz mi, başka bir paylaşım mı) oradan çıkar. Sonucu gördükten sonra sıradaki sürüme iki iş koyacağız: mağazadan gelen referans bilgisini okuyup kaydetmek ve kayıt akışına tek dokunuşluk "Bizi nereden buldun?" sorusu eklemek — iOS'ta başka türlü kaynak ölçmek mümkün değil.
