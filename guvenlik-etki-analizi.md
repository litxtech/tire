# Sigo — Güvenlik Düzeltmelerinin Etki Analizi (2027-01-01)

Amaç: raporladığım hiçbir düzeltme mevcut bir özelliği bozmasın. Her madde için canlıda
kontrol ettim: hangi ekranlar/veriler buna bağlı, değiştirirsem ne durur, güvenli sıra ne.

**Kısa cevap: 8 maddeden yalnızca 4'ü bugün bozmadan uygulanabilir. Geri kalan 4'ü
olduğu gibi yapılırsa canlıda özellik kırar; hepsinin bozmayan bir yolu var ama
kod + yeni sürüm (build) gerektiriyor.**

Bozmadan bugün yapılabilecekler: R2 genel adresini kapatmak, çeviri ucuna makul limit,
kayıt proxy'sine yalnız-uyarı modu, fonksiyon izinlerini daraltma.
Build gerektirenler: sohbet medyasına oturum/imalı adres, EXIF temizleme, cihaz imzası,
Realtime özel kanal.

---

## 1) R2 kovasının `pub-….r2.dev` adresini kapatmak — GÜVENLİ, bozmaz

Neyi etkiler diye baktım:

- Veritabanında bu adrese gömülü **hiç kayıt yok**: mesaj ekleri (2.865), profil/sohbet
  avatarları, bildirim, hikâye, besleme, giysi, çerçeve, vitrin, para çekme kanıtları, KYC
  ve destek ekleri dahil 70 metin/adres alanı tarandı → **0 satır**.
- `PUBLIC_BASE_URL` ayarı hiçbir adres üretiminde kullanılmıyor; adresler istek adresinden
  üretiliyor.
- Tek gerçek bağlı olduğu yer: **`https://tire.litxtech.com/media/downloads/sigo-android.apk`**
  — kontrol ettim, 200 dönüyor, doğru tür (`application/vnd.android.package-archive`),
  220.551.886 bayt. Yani APK indirme adresi Worker üzerinden de çalışıyor.
- sigo-web'de (sigochat.com) başka kullanım yok; tek yerde `render.mjs` içinde örnek metin
  olarak geçmiş (canlı bağlantı değil).

Uygulama sırası:

1. `sigo-web/public/indir.html` içindeki APK bağlantısını `/media/downloads/…` adresine çevir.
2. Web sitesini yayınla, butonu gerçek cihazla dene.
3. Cloudflare panelinde kovanın `r2.dev` genel erişimini kapat (ücretsiz, tek ayar, geri alınabilir).
4. Kapatınca 15 saniye sonra sohbet fotoğrafı/ve APK bağlantılarını yeniden test et.

Risk: kapatma anında listeye sızmış bir `r2.dev` adresi olursa o adres 403 verir. Veride 0
satır olduğu için eski mesaj resimleri etkilenmez.

## 2) Sohbet fotoğraflarına oturum/imalı adres (K1) — DOĞRUDAN YAPILIRSA KIRAR

Şu an bu adreslere bağımlı olan yerler:

- Uygulama: sohbet balonları, medya ızgarası, tam ekran görüntüleyici, video oynatıcı.
  Hepsi sunucudan gelen adresi doğrudan `<Image source={{uri}}>` / `<Video source={{uri}}>`
  içine veriyor (`app/src/features/messages/components/MediaGroupGrid.tsx:58`,
  `MediaViewerModal.tsx`, `MessageBubble.tsx`, `VideoPlayerModal.tsx`). **İstek başlığı
  eklenecek merkezi bir yer yok** — bu yüzden koruma adrese (süreli imza) konulmalı,
  başlığa değil.
- Yönetici paneli (web): Sohbet denetimi ekranı tarayıcı `<img>` ile yüklüyor. Bu istekte
  oturum başlığı gönderilmiyor → kapı gelirse **denetim ekranındaki resimlerin hepsi kırılır**.
- Yönetici telefonu: aynı şekilde.
- Web sitesi: bağlı değil.
- Depolama anahtarlarının biçimi: hepsi kullanıcı kimliği önekiyle üretiliyor
  (`chat/<kullanıcı>/…`, `avatars/<kullanıcı>`, `private/<kullanıcı>/…`, `stories/<kullanıcı>/…`;
  kanıt: `cloudflare/src/index.ts:279-280,297-300`) ve önek sunucuda doğrulanmış oturumdan
  geliyor — **sahte kimlikle yazma riski yok**. Bu anahtarlar veritabanına yazılı, yani adres
  biçimini değiştirmek **eski kayıtları bozmaz**; imzayı yol değil sorgu parametresi olarak
  eklemek en güvenlisi.

Kırılmadan tasarım:

- Eski adres biçimi çalışmaya devam etsin, yeni nesil adreslere `?e=<ts>&s=<imza>` eklensin.
  (İki biçimi birden kabul eden kapı = kademeli geçiş, geri dönüşü olan tek yol.)
- Yönetici ekranları için ayrı kısa ömürlü yönetim imzası; aksi hal denetim ekranı kararır.
- Önbellek başlığı: özel sohbet medyası için `private`, ama **herkese açık olanlar**
  (avatar, çerçeve, vitrin, hikâye, sistem) `public` kalmalı — orada `private` yapmak
  sayfaların her açılışında yeniden indirme demektir (cihaza ve kotaya zarar).
- Bu değişiklik sunucu tarafında (Worker) yapılır; **yalnız sunucu değişimiyle uygulama
  tarafında hiçbir şey kırılmaz** çünkü uygulama hâlen adresi olduğu gibi kullanıyor.
  Asıl koruma, adresin süresinin dolduğu yeni nesille gelir — o da uygulama sürümü ister.

Özet: sunucu kısmı (imza kabulü + `r2.dev` kapatma) güvenle bugün yapılabilir; **eski
adresleri kapatmak** ise ancak yeni uygulama sürümü telefonlara ulaştıktan sonra.

## 3) Çeviri ucuna kota/limit (Y5) — DÜŞÜK RİSK, ölçülü yapılırsa bozmaz

Bağımlı özellikler: mesaj çevirisi (uygulama), yönetici AI çevirisi (zaten limitli),
önbellek. `force: true` ile önbellek atlanabiliyor.

Kırılma senaryosu: limiti dar tutarsak yoğun sohbetlerde çeviri "çalışmıyor" gibi görünür.
Güvenli değer: kullanıcı başına dakikada 120 istek, dakika başına 60.000 karakter
(gerçek kullanımın çok üstünde, sadece döngüyü keser). Aşınca hata değil **nasıl olsa
aynı çeviri** → önbellekteki son değeri dön, yoksa metni çevrilmeden bırak. Böylece
kullanıcı hiçbir şeyin bozulduğunu görmez, fatura ise sabit kalır.
Dağıtık sayaç yok (yalnız örnek içi), bu yüzden limit kaba ama yeter; KV sayacı sonra eklenir.

## 4) Kayıt proxy'sinde tam S3 imza doğrulaması (Y1) — DOĞRUDAN YAPILIRSA KAYITLAR DURUR

Bağımlı: görüşme kayıtlarının yüklenmesi/indirilmesi (LiveKit Egress → bu proxy).
LiveKit'ın gönderdiği imza biçimi beklenenden farklı çıkarsa (eksik başlık, saat farkı,
`UNSIGNED-PAYLOAD`) **yeni kayıt yüklemeleri reddedilir** ve bu sessizce olur — kullanıcı
kaydın açıldığını sanır, sonra boş gelir. Bu, en pahalı kırılmalardan biri.

Güvenli sıra: önce **yalnız logla** modu (imza doğrulanır, tutmazsa kabul edilir + ölçüm
yazılır), 2–3 gün canlı trafik izlenir, tutmaz oranı %0 ise zorunlu moda geç.
Aynı işin içinde: teşhis uçlarındaki ham cevaptaki kimlik alanlarını maskelemek — bu
hiçbir özelliği etkilemez (yalnız yöneticinin gördüğü metin temizlenir).

## 5) Yetkili oturum değişimini geri alınabilir yapmak (Y2) — ORTA RİSK

Bağımlı: yöneticinin "kullanıcı gibi bak" ekranı ve o oturumun telefon belleğine yazılması.
Kırılma senaryoları:

- "Bitir" deyince **hedef kullanıcının tüm oturumları** kapatılırsa: o kullanıcı uygulamada
  aniden çıkış yapar, aktif görüşmesi düşebilir. Kabul edilebilir ama bilinçli yapılmalı —
  yalnız yeni başlatılmış yetkili oturumu kapatılmalı, kullanıcının kendi oturumu değil.
  (Ayrı tablo olmadan bu ayrım yapılamaz; bu yüzden ek tablo şart.)
- Süre/iptal kontrolü eklenirken mevcut açık oturumlar reddedilirse: şu an panelde
  duran yönetici ortada kalır. Geçiş: süresi dolmuş/yeni kayıtta olmayan eski oturumlara
  24 saatlik hoşgörü.

Uygulamanın 1. adımı yalnız tablo + denetim yazımı (hiçbir şeyi engellemez), 2. adımı
kontrol, 3. adımı istemci butonu. 1. adım tek başına da faydalı ve risksiz.

## 6) Yöneticide iki adımlı doğrulama (Y3) — **AYNI ANDA YAPILIRSA KENDİNİ DIŞARIDA BIRAKIRSIN**

Kanıtlar:

- Canlı sorgu: 1 aktif süper yönetici, `mfa_required = false`.
- `is_admin()` ve `admin_has_permission()`: bayrak `true` olunca JWT'de `aal = aal2` arıyor.
  `20270228560000_admin_upsert_mfa_default_off.sql` açıklaması: **daha önce `true` varsayılan
  olduğu için yöneticiler tüm admin RPC'lerinde kilitlendi** ve default `false`'a alındı.
- Neden aal2 olamıyor: telefon panelinde giriş **6 haneli kapı kodu** ile (TOTP değil,
  `app/src/app/admin/permissions.tsx:83-85` bunu açıkça yazıyor). Web panelinde de
  `admin/src/App.tsx:109` **`VerifyGate`**'i bağlıyor (kapı kodu `localStorage`'ta,
  `admin/src/lib/gateCode.ts:10-23`); hazır yazılmış `MfaGate.tsx` **hiçbir yere bağlı değil**
  (grep: tek kullanım kendi dosyası).
- İyi haber: web paneli gerçek Supabase şifre girişi kullanıyor (`admin/src/pages/Login.tsx:52`
  `signInWithPassword`) → orada TOTP eklenip `aal2` üretilebilir. Telefon paneli kapı kodu
  kullandığı için aal2 üretemez.
  Supabase Proje Ayarları'nda MFA faktörü açık değilse aal2 hiç üretilemez.

Yani sıralama şöyle olmalı, tersi paneli kapatır:

1. Supabase panelinde MFA'yı **kullanılabilir** yap (TOTP faktörü açık), kendi hesabına
   kimlik doğrulayıcı ekle, giriş akışını `aal2` üretecek hale getir.
2. Web panelinde `MfaGate`'i rota ağacına bağla (kod hazır, sadece takılmamış).
3. Telefon paneli kapı kodu kullandığı için aal2 üretemez → ya telefondan yönetimi bırak
   ya da telefona TOTP adımı ekle (uygulama sürümü gerektirir).
4. Bunlar bitmeden `admin_members.mfa_required = true` yapma.

Ayrıca `admin_upsert_admin_member` çağrısı şu an `p_mfa_required: false` **gönderiyor**
(telefonda), yani bayrağı elle açsan bile paneldeki her kayıt düzenlemede geri iner.
Bu satır da düzeltilmeli.

## 7) Mesaj eki adres doğrulaması (Y4) — DÜŞÜK RİSK, ama tek istisna var

Canlı veri: `message_attachments.url` içinde 2.863 kayıt kendi medya adresimizde
(`tire.litxtech.com/media/…`), 2 kayıt `openstreetmap.org` (konum bağları, meşru).
Kırılma: kuralı "yalnız kendi medyamız" diye düz yazarsan **konum paylaşma özelliği**
çöker ve var olan 2 satır yüzünden migration doğrulamada patlar.
Güvenli: kuralı türe göre uygula — `kind in ('image','video','file')` için kendi
alan adlarımız zorunlu, `kind = 'location'` için https + izinli alan adı listesi
(openstreetmap + harita sağlayıcıları). Mevcut satırlar için `not valid` ekle, sonra
ayrı adımda `validate constraint` çalıştır (ilgili 2 satır zaten uygun olacak şekilde
liste hazırlanır).

## 8) Anon'a açık fonksiyonlar (O6, D1) — DÜŞÜK RİSK, bir istisna ile

Canlı: `anon`'a EXECUTE verilmiş 298 fonksiyon, 114'ü `admin_*`. Hepsi gövdeden
reddediyor; ama koruma tek satıra bağlı.
Güvenli: 114 admin fonksiyonundan `anon` ve `public` yetkisini geri al
(`grant … to authenticated` zaten var, yönetici etkilenmez).
**Dokunma:** `is_username_available` ve `get_country_user_counts` bilerek anon'a açık —
biri kayıt ekranında kullanıcı adı kontrolü, diğeri Keşif'te ülke sayaçları için oturumsuz
çalıştırılıyor (kanıt: `app/src/features/auth/api.ts:32-36`,
`app/src/features/discover/api.ts:338`). Bunları kapatmak **kayıtı ve Keşif'i kırar**.
Bunların yerine hız limiti/ölçüm gerekir, kapatma değil.

## 9) Cihaz imzasını cihaza özgü yapmak (O7) — MEVCUT KÜMELERİ BÖLER, ŞİMDİ YAPMA

Yeni kurulan "Cihazdaki hesaplar" ekranı ve kümeler **bugünkü imza hash'ine** bağlı.
İmza formülü değişirse eski hesaplarla yeni hesaplar farklı cihaz sayılır → çiftlik
tespiti sıfırdan başlar, 16 hesaplık küme gibi mevcut bulgular dağılır.
Güvenli yol: ikinci bir sürüm alanı ekle (`v2`), bir süre ikisini birlikte yaz,
kümeleri v1'den v2'ye taşırken eşleme tablosu tut. Bu ayrı bir iş, acil güvenlik
kazanımı yok.

## 10) Kaybolan sohbet, bildirim metni, Realtime özel kanal — HEPSİ ÖZELLİĞE DOKUNUYOR

- `call_chat_logs`: "Sakıncalı Platform Yönlendirmesi" tespiti bu tabloyu okuyor.
  Süre/silme eklemek korumayı zayıflatır → yalnız metin yerine **yalnızca 30 gün +
  tespit sonrası kısaltma** planlanmalı, şu an dokunma.
- Bildirimde mesaj metnini kaldırmak: kullanıcı "kim ne yazdı"yı göremez; tercih
  olarak eklenmeli (opt-in), varsayılanı bozma.
- Realtime özel kanal (`private: true`): sohbet, typing ve sesli oda kanalları açık
  `broadcast` ile çalışıyor (kanıt: `app/src/features/messages/useChat.ts:281` ve
  `app/src/app/rooms/[id].tsx:499`; `app/src` içinde hiçbir kanalda `private` bayrağı yok).
  Açarsan RLS değerlendirmesi gerekir; yanlış kurulumda **mesajlar canlı düşmez, "yazıyor…"
  göstergesi kaybolur, sesli odalar sessizleşir**. Bu, en riskli madde — ancak testli,
  ayrı iş olarak.

## 11) Oturum anahtarları ve EXIF (O1, D4) — İKİSİ DE UYGULAMA SÜRÜMÜ İSTER

- `expo-secure-store`'a geçmek: mevcut kullanıcıların oturumunu taşımazsan **herkes
  çıkış yapar**. Taşıma kodu (AsyncStorage → Secure Store göçü) zorunlu.
- EXIF temizleme: küçük fotoğraf olduğu gibi geçiriliyor; temizlemek konum etiketini
  kaldırır → "çekim yeri" bekleyen kullanıcı için davranış değişimi. Sohbet medyası
  zaten sunucuda yeniden kodlanıyorsa (büyük boy) etkili; küçük boyuta da uygulamak
  için uygulama sürümü gerekir.

---

## Uygulama sırası (bozmayan)

| # | İş | Kırar mı | Durum |
|---|-----|----------|-------|
| 1 | APK linkini `/media/…` çevir + siteyi yayınla | Hayır | **YAPILDI** (sürüm 1092cc73) |
| 2 | `r2.dev` genel erişimini kapat | Hayır (veride 0) | **YAPILDI** (canlı test 401) |
| 3 | 114 admin fonksiyonundan anon yetkisini geri al | Hayır | bekliyor |
| 4 | Çeviri ucuna geniş limit + önbellek-iade davranışı | Hayır | bekliyor |
| 5 | Kayıt proxy'sinde imza doğrulamayı "yalnız logla" aç | Hayır | bekliyor |
| 6 | Teşhis cevabındaki kimlik alanlarını maskela | Hayır | bekliyor |
| 7 | Eki adresi kuralı (konum istisnalı) + `not valid` | Hayır | bekliyor |
| 8 | `/media/chat/…` için imza **kabulünü** aç (eski biçim çalışmaya devam eder) | Hayır | bekliyor |
| 9 | Cihaz-imzası `v2` çift yazım | Hayır | bekliyor (kod + uygulama sürümü) |
| — | Eski sohbet adreslerini gerçekten kapatmak | **Evet** (eski sürümler resim göremez) | yeni uygulama sürümü yaygınlaşınca |
| — | `mfa_required = true` | **Evet** (paneli kilitler) | önce 6. madde sırası |
| — | Realtime özel kanal | **Evet** (canlı mesaj/typing) | ayrı, testli iş |

---

## 1–2 uygulandı (2027-01-01, canlı doğrulamalı)

- `sigo-web/public/indir.html:53` → `https://tire.litxtech.com/media/downloads/sigo-android.apk`;
  sigochat.com + www yayınlandı (Worker sürümü `1092cc73-c5a5-4d91-a6fc-393081af73d4`).
- `wrangler r2 bucket dev-url disable tire-media` (hesap `acf99dc4d05885166e2c3300aff7b2ef`).
  Diğer üç kovada (`tire-media-archive`, `tire-recordings`, `vora`) r2.dev zaten kapalıydı.
- Canlı test sonucu: sohbet fotoğrafı r2.dev'de **401** (öncesi 200), Worker'da **200**;
  avatar Worker'da 200 / r2.dev'de 401; APK Worker'da 206 (bağlantı parçalı indirme çalışıyor).
- Kalan açık: K1 — aynı sohbet fotoğrafı `tire.litxtech.com/media/chat/…` üzerinden
  hâlâ oturumsuz okunabiliyor. Kapanması 8. madde + yeni uygulama sürümüne bağlı.
