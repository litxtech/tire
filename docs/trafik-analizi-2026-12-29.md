# Trafik ve Kayıt Patlaması Analizi — 29 Aralık 2026

Kapsam: Google Play, App Store, web (sigochat.com) ve Telegram tarafındaki tüm trafik kanalları;
`auth.users`, `user_acquisition`, `visitor_sessions`, `visitor_events`, `invites`,
`earnings_ledger`, `signup_risk_accounts`, `signup_block_rules`, `user_client_info`,
`push_devices`, `calls`, `messages` tabloları üzerinden **salt okunur** sorgular.
Bu analizde canlı veritabanına, yayına veya store konsollarına hiçbir değişiklik uygulanmadı.

Saatler İstanbul (UTC+3). Sorgu dosyaları: `app/.tmp/s3.sql` … `app/.tmp/s93.sql`.

---

## 1. Sonuç (tek cümle)

28 Aralık 20:00–21:00 arasındaki patlama (%85 saatlik kayıt, normalin ~7 katı) bir bot
farmı değil; **@lorraine adlı yeni bir "satıcı" hesabının davet bağlantısının
(`/sigo/invite/96DA99B2`) bizim dışımızdaki bir uygulamada (Specula Live) paylaşılması**
ve bu trafiğin Play install ile gerçek kullanıcılara dönmesi. Aynı saatlerde ayrıca
kendiliğinden büyüyen bir organik Play/iOS artışı var. "Gece 3 yoğunluğu" ise
gerçek kullanıcı değil, bizim kendi `/login` testlerimiz. Paralelde devam eden ve
tespit edilemeyen ikinci bir sorun var: çok hesaplı disposable-e-posta çiftliği
(63 hesap) ve bu iki dalganın hiçbiri son 24 saatte risk skoruna girmemiş.

---

## 2. Patlama zaman çizelgesi

| Saat | Kayıt | Not |
|---|---|---|
| 28.12 17:00–19:00 | 11–15/saat | Günlük taban çizgisi |
| **28.12 20:00** | **85** | Günün ve dönemin zirvesi |
| — 20:30–20:40 | 41 | 10 dakikada gelen çekirdek dalga |
| 28.12 21:00 | 7 | Hızlı söndü |
| 28.12 22:00 | 24 | İkinci, daha küçük dalga |
| 29.12 00:00–02:00 | 16 / 11 / 18 | Normal seviyeye dönüş |
| 29.12 03:00–06:00 | 7 / 9 / 6 / 6 | Sessiz |

Günlük toplam: 119 → 149 → 193 → 278 → **330** (28.12). Yani taban da büyüyor;
patlama bunun üstüne binmiş bir sivri.

20:00–06:00 penceresinde 198 hesap: 22 silinmiş, **23 banlanmış**, 84 mesaj atmış,
60 arama başlatmış, `signup_risk_accounts` kaydı: **0**.

## 3. Kaynak: @lorraine'in davet bağlantısı

Kanıt zinciri:

- `/sigo/invite/96DA99B2` son 18 saatte **72 oturum, 69 tekil ziyaretçi, 23 ülke**
  (sitenin en yüksek 4. girişi; `/login` test trafiği hariç tutulursa 2.).
- 5 dakikalık eğri kayıtlarla neredeyse 1:1: 17:25→5/5, 17:30→21/22, 17:35→17/19,
  17:45→14/11 (UTC). Yani kayıtlar bağlantı tıklamalarını takip ediyor.
- Sızıntı bir referrer'da görünüyor: `https://app.specula.live/` (Specula Live —
  Ocluse Interactive LLP'nin Android yayın uygulaması). Kalanı "direct" geliyor,
  bu da bağlantının bir sohbet/uygulama WebView'inden açıldığı anlamına gelir
  (WebView referrer'ı düşürür).
- Gerçek tarayıcı parmak izleri: Chrome, Samsung Internet, Firefox; 64 ayrı IP;
  UA kümesi insan karışımı.
- Hesap profili: `lorraine`, 27.12 17:17'de açılmış, PH beyanlı, Play-install
  kanalında, `signup_ip 217.131.107.17`.

**Ama aynı IP ve aynı cihazla açılmış bir hesap daha var:** `prince` (CO beyanlı,
22.12) — `217.131.107.17` + "iOS 27.3 / iPhone 16 Pro Max". Tek operatör, iki
"satıcı" kimliği.

### Bu dalga sahte mi?

Hayır. 85 kişilik saat diliminin 67'sinde `user_client_info` ve uygulama oturumu var,
28 itilmiş cihaz kaydı, 14'ü mesajlaştı, 31'i arama yaptı, cüzdanda 81 hareket var.
Avatar sahiplik oranı %21 = taban oranı. Yani gerçek kurulum; ancak 13'ü çoktan
hesabını sildi ve profilleri yüzeysel.

### 3.1 @lorraine bağlantısı ne kadar kesin? (28.12 akşamı ikinci doğrulama)

Kod sahipliği kesin: `invite_codes` ve `referral_codes` tablolarının ikisinde de
`96DA99B2 → user_id 5be0792d… → lorraine`, oluşturma 27.12 17:19 (İstanbul).

| Kanıt | Sonuç |
|---|---|
| Davet sayfası trafiği saatlik (27–29.12) | `/sigo/invite/96DA99B2` sadece 28.12 20:00 saatinde patlıyor: **67 oturum / 67 tekil ziyaretçi**. Aynı aralıkta diğer davet kodları 3–7 oturum (6CF19690 27.12'de 5–7, 8034A1AE 3, BAEF6781 5). Yani linkin tek başına bu kadar açılması dönemde tek olay. |
| Dakika dakika (20:00–21:00) | 20:16–20:26: kayıt 0, davet 0. **20:27 ilk davet açılışı**, 20:28'te kayıt 4'e sıçrıyor; 20:33'te 8 kayıt / 6 davet. 20:51'den sonra ikisi birlikte sönüyor. |
| Doğrudan kayıt kanıtı (landing_path) | **2 hesap** `landing_path = sigochat.com/sigo/invite/96DA99B2`, `install_referrer = com.android.chrome`, `platform = android` (deleted_241b306141 20:33, deleted_5be7782afa 20:36). |
| Doğrudan kayıt kanıtı (beacon) | **2 hesap** davet sayfasını girişliyken görüntülemiş: `noerez` (20:29 kayıt, 20:33 sayfa), `deleted_86823cbf76` (20:37 kayıt, 20:38 sayfa). |
| Sızan referrer | 20:41'de tek satır: `https://app.specula.live/` (FR, Chrome). Kalan 66 oturum referrer'sız = WebView/uygulama içi tarayıcı. |
| Play kurulum referrer'ı | O saatte 85 kaydın 37'si tarayıcı kaynaklı kurulum (Chrome 29, Samsung Internet 5, Brave 3) — dışarıdan linke tıklama deseni. |

Sınırlar (dürüst olmak gerekirse):

- Kurulum ile davet linki arasında kişi bazlı kesin eşleşme **yok**: davet sayfası
  oturumlarının hiçbirinde `user_id` yok (0/70), `user_acquisition.invite_code` de
  85 kaydın tamamında **boş**. Yani "şu 85 kişi lorraine'in linkiyle geldi" diye
  satır satır listelemek mümkün değil; çünkü link kodu Play kurulumuna ve
  kayıt formuna taşınmıyor (ayrıca raporun 9. maddesi).
- Saat toplamı 85 kayıt, davet sayfası oturumu 67 → 18 kayıt açıkta kalıyor
  (organik Play akışı: 15'i `google-play organic`, 4'ü SEO Store CTA, bir kısmı
  referrer'sız). Yani link baskın kaynak ama tek kaynak değil.
- Davet ziyaretçileri ülke dağılımı (US 17, GB 10, DE 9, BR 6, ES 5) ile kayıt
  ülke beyanları (US 13, BR 5, EG 5, CO 3, ES 3, DE 3, IN 3, PK 3, GB 3) kısmen
  örtüşüyor; Mısır/Hindistan/Pakistan kayıtları davet ziyaretçilerinde yok —
  bu da 18 kayıtlık organik kısmı işaret ediyor.
- 22:00 saatindeki ikinci dalga (24 kayıt) aynı linkten gelmiyor: o saatte
  `8034A1AE` 3 ziyaretçi, birkaç SEO `store-cta` kurulumu ve organik Play var;
  bağlantılı tek bir patlama yok.

## 4. Paralel gerçek büyüme (bunu ayırmak önemli)

- Play-organik referrer'lar günlük: 4 → 46 → 69.
- `signup_provider = apple` kayıtları günlük: 17 → 39 → 53 → 53 → 67 → 77.
- 20:00–06:00 kanal dağılımı: `direct` 77, **`app_store / play.google.com` 71**,
  `campaign / sigochat` 29, `referral_site (not set)` 14.
- Web hunisi: insan oturumları 20:00 saatinde 227 oturum / 180 ziyaretçi;
  `store_click` olayları günlük 5 → 105 → 152 → 185.
- Play mağaza sayfası canlı ve indekste: "Sigo: Live Video Chat & Meet", LITXTECH,
  **100+ indirme**, PEGI 18, güncelleme 27.12.2026; puan/yorum sayısı yayımlanmış
  değil (çok az yorum).

Yani tabandaki yükseliş kendiliğinden; davet dalgası sadece bir gecelik sivri.

## 5. Web/Telegram tarafı

- 27.12'de `telegram_entry` olayları **7.315**'e fırladı. Bunlar insan değil:
  `is_bot = true`, Windows/Mac UA'ları, her sayfa için tek oturum, yüzlerce dil
  sayfası. Anlamı: 27.12'de sigochat.com bağlantıları Telegram'da toplu halde
  paylaşıldı (veya taratıldı) ve önizleme botları her bağlantıyı çekti.
- Baidu ghost-referrer spam'i de var (`m.baidu.com/s?wd=mirrory2i` vb.).
- SEO sayfa kümeleri çalışıyor: `/en/tigo-alternative/` 23, `/en/adult-video-chat/`
  16, `/en/nigeria-women-earn/` 11 ziyaretçi (sonuncu 2 ülkeden — hedefli ama
  tek tip).
- Son 18 saatin `/login` yoğunluğu: **471 oturum / 7 ziyaretçi**. Bu 7 anahtar
  Türkiye çıkışlı ve kurucu hesabı (sonertoprak97@gmail.com) + bavul9761@gmail.com
  (buğra tok) ile eşleşiyor; 1.3.1 testi. Yani **"gece 3'teki yoğunluk" gerçek
  kullanıcı davranışı değil**, ve o saatte yalnızca 18 + 7 kayıt var.

## 6. İkinci, hâlâ aktif sorun: çok hesap çiftliği

26.12'den beri şüpheli küme: **63 hesap** (13'ü silinmiş, 42'si mesajlaşmış,
39'u aramış, 3'ü kazanıyor). IP kümeleri:

| IP | Hesap | Cihaz | E-posta alanları |
|---|---|---|---|
| 223.188.80.250 | 10 | CPH2767 | gmail, nex.edu.kg, vbgvd, yopmail |
| 38.137.31.48 | 4 | CPH2767 | acebote, jgkcr, vbgvd, wzjpj |
| 181.42.21.116 | 5 | SM-A566E | 3'ü silinmiş |
| 171.48.99.29 | 3 | — | — |
| 49.37.241.31 | 3 | — | — |

Tek kullanımlık alan adı toplamı: acebote 14, getslabel 12, beykoo 7, indoroot 5,
konceptuel 4, yopmail 3, vbgvd 3, nex.edu.kg 2, fpmale 2.

**Tespit gecikti/kaçırdı:** `signup_block_rules` hâlâ 13 satır ve son kural
28.12 00:19'da (27.12 çiftliğine ait). `signup_risk_accounts` 27.12'de 47 satır
(ort. skor 91) üretmiş, son 24 saatte **5**. 28.12 gecesinin 198 hesabından
sıfırı skorlanmış.

## 7. Para tarafı: kim kazandı

Son 30 saat en çok kazananlar (`earnings_ledger`, net_minor = ¢):

| Kullanıcı | Brüt coin | Net coin | Net ≈ USD | Beyan / IP ülkesi |
|---|---|---|---|---|
| majo | 8.300 | 4.122 | $41,22 | CO / CO |
| ella | 4.120 | 2.318 | $23,18 | NG / Cezayir IP (105.113.x) |
| lorraine | 2.565 | 1.265 | $12,65 | PH / 217.131.107.17 |
| rim_1345maram | 1.450 | 830 | $8,30 | BH |
| danitha_02 | 1.370 | 684 | $6,84 | CU |
| greatboy | 1.110 | 552 | $5,52 | NG |
| prince | 950 | 562 | $5,62 | CO / 217.131.107.17 |
| pride3_agency | 885 | 515 | $5,15 | NG |

28.12 gün toplamı: brüt 17.675 coin, net_minor 9.121. Yeni gelen kullanıcıların
aramaları, neredeyse tamamı ajans üyesi olmayan, çok yeni açılmış "satıcı"
hesaplarda toplanıyor. 20:00–06:00 kohortunda `invite_code` **hiçbir kayıtta
dolu değil** (198/198 boş) ve `invites` tablosunda 96DA99B2 için 4 satır var,
tamamlanan 0 — yani davet oranı çalışsa bile ödeme/atıf zinciri kurulmamış.

## 8. Doğrulanamayan

- **Play Console edinme raporu**: tarayıcıda `developer@litxtechuk.com` ile
  oturum açık (hesap: LITXTECH), ancak hesap seçici (developer picker) otomatik
  tıklamalarla ilerlemedi; 9. sekmede tek bir elle tıklama gerekiyor. Tüm
  yüklenen script kaynakları Google'a ait (gstatic/googleusercontent/
  googletagmanager), bu yüzden oylama/phishing bulgusu yok.
- **App Store Connect**: bilinen kimlik yok, hiç denenmedi.
- Bundan sonraki doğrulama mağaza konsollarından elle yapılacak; sonuçları
  30–31.12'de Play Console ile tekrar kontrol etmek mantıklı.

## 9. Önerilen karşı önlemler (hiçbiri uygulanmadı — onay bekliyor)

1. **Atıf boşluğunu kapat**: davet bağlantısı `?ic=` / deep-link olarak Play'e
   taşınmıyor; `install_referrer` veya `pending_invites` ile eşleştir. Bu olmadan
   ne kimin getirdiğini görebilir ne de davet ödülü ödeyebiliriz.
2. **Davet linki hız limiti**: aynı davet kodu için dakika başına benzersiz
   ziyaretçi/kayıt eşiği + eşik aşımında otomatik `reward_hold`.
3. **İlk arama ödülü beklemede kalsın**: yeni açılmış satıcıya 24 saatlik
   tutma (escrow), özellikle ajans üyesi olmayan ve kaydı 48 saatten yeni
   hesaplarda.
4. **Kural güncelle**: `signup_block_rules`'a acebote/getslabel/beykoo/indoroot/
   konceptuel/vbgvd/wzjpj/jgkcr/nex.edu.kg/fpmale alanlarını, 223.188.80.250,
   38.137.31.48, 181.42.21.116, 171.48.99.29, 49.37.241.31 IP'lerini ve
   217.131.107.17 + iPhone 16 Pro Max / iOS 27.3 eşleşmesini ekle.
5. **Risk skorunu yeniden ateşle**: `signup_risk_accounts` son 24 saatte 5 satır
   üretiyor; kohort 198. cron tetiklenmiyor olabilir — kontrol edilmeli.
6. **Satıcı halkasını elle incele**: majo / ella / lorraine / prince / danitha_02 /
   pride3_agency / greatboy / rim_1345maram — kimlik doğrulama ve ödeme
   aşamasında durdur, özellikle prince+lorraine aynı IP olduğu için.
7. **Ülke–IP tutarsazlığı kontrolü**: NG beyanlı ama Cezayir IP'li hesaplarda
   (ella 105.113.83.222) otomatik inceleme bayrağı.
8. Telegram crawler dalgası için `robots`/beacon tarafında `is_bot` zaten
   doğru işaretliyor; analitik raporlardan çıkarmak yeterli, ek önlem gerekmiyor.
