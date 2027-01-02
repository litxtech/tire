# Sigo — Güvenlik Denetimi (2026-12-31)

Kapsam: mesaj, resim/video, admin paneli, API'ler (Cloudflare Worker), Supabase.
Yöntem: kod okuma + canlı veritabanı sorguları + canlı HTTP testleri. Hiçbir dosya değiştirilmedi, hiçbir sır değeri okunup yazılmadı.

Özet: **2 kritik, 5 yüksek, 7 orta, 5 düşük** bulgu. Supabase tarafı (satır seviyesi güvenlik, fonksiyon korumaları) beklenenden çok daha sağlam; risklerin çoğu medya sunumu ve admin oturum yönetimi tarafında.

**Durum güncellemesi (2027-01-01):** K2 kapatıldı (aşağıda kanıtı). Kalan kritik: K1.
Ayrıca "İLK ÜÇ ADIM" başlığındaki MFA maddesi düzeltildi — o adım tek başına yapılırsa yönetim paneli kilitleniyor.
Bozmayan uygulama sırası: `guvenlik-etki-analizi.md`.

---

## KRİTİK

### K1. Sohbet fotoğrafları ve videoları oturum istemiyor
- Kanıt (canlı test): `https://tire.litxtech.com/media/chat/d20d49da-…/20261231-45840272-img_0118.jpg` → **HTTP 200, 355 KB, giriş yapmadan**. Başlıklar: `access-control-allow-origin: *`, `cache-control: public, max-age=31536000, immutable`.
- Kod: `cloudflare/src/index.ts:330` (`publicUrl`), `:336-356` (`handleMedia` — sadece `private/` ve `_system/` öneklerini reddediyor), `:372-373` (genel önbellek + CORS `*`), `:294-296` (sohbet anahtarları herkese açık kovuya gidiyor).
- Veri: `message_attachments` içinde **2.737** `chat/…` kaydı var.
- Nasıl istismar edilir: URL'i ele geçiren herkes (iletme, bildirim geçmişi, tarayıcı/webview logu, kenar önbelleği, bir arkadaşın telefonu) o fotoğrafı kalıcı olarak görür. URL'in kendisi tek sırdır ve süresi dolmaz.
- Onarım: `handleMedia` içine `chat/` (ve gerekirse `stories/`) için oturum + katılımcı kontrolü ekle; `Cache-Control: private, no-store` yap; yeni nesiller için kısa ömürlü imzalı URL (HMAC + exp) üret. Eski kayıtlar için ön koşul: kovadaki nesnelerin erişim modelini değiştirmek (aşağıdaki K2 ile birlikte planla).

### K2. R2 kovasının genel önizleme adresi tüm nesneleri açıyor — **KAPATILDI (2027-01-01)**
- Yapılan: `wrangler r2 bucket dev-url disable tire-media` (hesap `acf99dc4…`).
- Doğrulama (canlı): aynı sohbet nesnesi `pub-….r2.dev/chat/…jpg` → **401** (öncesi 200);
  kök liste → 401; Worker `tire.litxtech.com/media/chat/…jpg` → **200, 55.917 bayt**;
  avatar → Worker 200 / r2.dev 401; APK → Worker 206 (bağlantı aralıklı indirme çalışıyor).
- Ön koşul yapılan: `sigo-web/public/indir.html:53` APK bağlantısı `https://tire.litxtech.com/media/downloads/sigo-android.apk`
  olarak değiştirildi ve sigochat.com yayınlandı (sürüm `1092cc73-c5a5-4d91-a6fc-393081af73d4`).
- Etki analizi: veritabanında 70 adres/metin alanında `r2.dev` içeren **0 satır**; kod, `.env`
  ve worker ayarlarında bu adresi üreten hiçbir yol yok (`PUBLIC_BASE_URL` hiç okunmuyor).
- Kalan: K1 (aynı fotoğraflar Worker `/media/chat/…` üzerinden hâlâ oturumsuz okunabiliyor) —
  bu kapı kapanmadı, imzalı adres işi duruyor.
- Kanıt (öncesi): `https://pub-ab30e13cc8d94cd3a71c6fa64895d808.r2.dev/chat/…/…jpg` → **HTTP 200**. Liste istegi 404 ( enumerate edilemiyor, bu iyi).
- Ayar: `cloudflare/wrangler.toml` içinde `PUBLIC_BASE_URL = "https://pub-…r2.dev"`.
- Neden tehlikeli: Worker'ın `private/` ve `_system/` engeli, hız limitleri ve ileride eklenecek tüm kontroller bu adres üzerinden **atlanır**. Kovada ne varsa anahtarını bilen onu indirir.
- Onarım: Cloudflare panelinde bu bucket'ın "public bucket / r2.dev" erişimini kapat (ücretsiz, tek ayar) ve `PUBLIC_BASE_URL` değişkenini kaldır.

---

## YÜKSEK

### Y1. Görüşme kayıtları proxy'si S3 imzasını doğrulamıyor
- Kod: `cloudflare/src/recordings.ts:209-214` — gelen `Authorization` başlığından yalnız **access key ID** okunup karşılaştırılıyor; SigV4 imzası hiç kontrol edilmiyor. `:323-332` bu kontrole bakarak HEAD/GET/PUT/DELETE izni veriyor. `:200-207` access key, `LIVEKIT_API_SECRET`'ten türetiliyor.
- Rota auth'suz: `cloudflare/src/index.ts:675-677` (oturum öncesi). Canlı test: imzasız istek 403 dönüyor (yani kapı var, ama tek bildiği şey kimlik metni).
- Sızıntı yolu: tanı/teşhi uçları (`handleRecordingDiag`, `recordings.ts:1377-1387`) LiveKit'ten gelen ham cevabı döndürüyor; orada uploader'ın access key'i görünür. O metni öğrenen herkes **herhangi bir kaydı indirir, üzerine yazar veya siler**.
- Onarım: `s3AuthMatches` yerine tam SigV4 doğrulaması (canonical request → string-to-sign → `secretKey` ile HMAC, time skew kontrolü); teşhi yanıtındaki kimlik alanlarını maskela.

### Y2. Yetkili oturum değişimi (impersonation) geri alınamıyor
- Kod: `cloudflare/src/admin-impersonate.ts:135-173` — hedef kullanıcının **tam access + refresh token**'ı yönetici istemcisine veriliyor.
- Sunucu: `supabase/migrations/20270325000000_admin_impersonation.sql:111-171` — `admin_impersonate_end` yalnız denetim kaydı yazıyor. Canlı kontrol: oturum/grant tablosu **yok** (`information_schema` sorgusu boş).
- Sonuç: paneli kapatmak, yetkiyi geri almak veya "bitir" demek o oturumu sonlandırmaz; token Supabase oturum ömrü boyunca geçerli ve telefonun AsyncStorage'ına yazılıyor (`app/src/features/impersonation/store.ts:18,60`).
- Onarım: `admin_impersonation_grants(user_id, admin_id, expires_at, active)` tablosu + `end` içinde hedef kullanıcının oturumlarını sonlandırma (`sign_out` scope global) + istemcide süre kontrolü.

### Y3. Yönetici hesabında iki adımlı doğrulama zorunlu değil
- Canlı sorgu: `admin_members` → **1 aktif süper yönetici, `mfa_required = false`** (2 pasif kayıt da false).
- Etki: panel şifresi ele geçerse coin düzenleme, ban, KYC ve destek dahil tüm veritabanı yönetim işlemleri tek faktörle yapılır. `is_admin()` aal2 şartını yalnız `mfa_required = true` olduğunda arıyor, yani şu an hiç aramıyor.
- Kod: `supabase/migrations/20270228560000_admin_upsert_mfa_default_off.sql:8-143`; Worker'da `jwtAal` tanımlı ama kullanılmıyor (`cloudflare/src/index.ts:2697`), `requireAiAdmin` aal istemiyor (`:2710-2719`).
- Onarım: kendi hesabında MFA'yı aç, `admin_members.mfa_required = true` yap; kritik RPC'lerde (`admin_ban_user`, `admin_adjust_coin_wallet`, impersonate) `aal2` zorunlu kıl.

### Y4. Mesaj eklerinde adres doğrulaması yok (izleme pixeli / dış medya)
- Canlı sorgu: `message_attachments` üzerinde URL kontrolü yalnız `char_length(url) between 8 and 2048`. Şema/alan kontrolü yok.
- Veride örnek: 2 kayıt `https://www.openstreetmap.org/...` (konum bağlantıları, meşru) — ama aynı sütuna herhangi bir sunucu adresi yazılabilir.
- Etki: gönderen, platformun kendi medya akışını ve moderasyonunu atlar; alıcının ekranı görseli otomatik yüklerse alıcının IP/coğraf/cihaz bilgisi gönderenin sunucusuna düşer.
- Onarım: `kind in ('image','video','file')` için URL'in `https://tire.litxtech.com/media/…` (ve kovamızın diğer izinli alan adları) ile başlamasını zorunlu kıl; konum türünü ayrı tut.

### Y5. Çeviri ucunda kota ve hız limiti yok
- Kod: `cloudflare/src/index.ts:4591-4598` — "günlük kota kaldırıldı" notu; `force: true` önbellekleri atlıyor. `:885` rota oturum istiyor ama `allowRate` çağrısı yok (karşılaştır: `:4867` admin çevirisi limitli, `:2223` yükleme limitli).
- Etki: tek hesap, 4000 karakterlik istekleri döngüye alarak ücretli çeviri sağlayıcısında sınırsız harcama yaptırabilir.
- Onarım: `handleMessageTranslate` başına `allowRate(\`translate:${user.id}\`, N, 60_000)` + `force` için ayrı (daha düşük) kota; mümkünse Dağıtık sayaç (KV/DO).

---

## ORTA

### O1. Uygulama oturum anahtarları şifreli alanda değil
`app/src/services/supabase.ts:44` — `storage: AsyncStorage`. Köklü cihaz veya yedek çıkarımı ile access/refresh token okunabilir. Fix: `expo-secure-store` adaptörü (en azından refresh token için).

### O2. Bildirimlerde mesaj metni düz metin taşınıyor
`supabase/migrations/20270102110000_message_push.sql:24` (`left(new.body, 140)`) ve `:106-123` (`push_queue.payload`). Kilit ekranı + sunucudaki kuyrukta içerik görünür. Fix: varsayılanı "@kullanıcı mesaj yazdı" yap, içeriği kullanıcı açsın (opt-in).

### O3. "Görüşme içi kaybolan sohbet" aslında sunucuda saklanıyor
`app/src/features/calls/useCallChat.ts:229,290` → `log_call_chat_message` tam metni yazıyor; aynı dosyadaki belgeleme (88-95) "veritabanına yazılmaz" diyor. Fix: ya belgeleme/privacy metnini düzelt, ya saklama süresi ekle.

### O4. Üç ayrı iş aynı sırdan türetiliyor
`cloudflare/src/recordings.ts:200-207` (kayar S3 anahtarları) ve `index.ts:2738-2743` (AI anahtarlarını AES-GCM ile şifreleme) tek `LIVEKIT_API_SECRET`'e bağlı. Bir sızıntı = token basma + kayıt erişimi + sağlayıcı anahtarlarını çözme. Fix: amaç başına ayrı secret + rotasyon planı.

### O5. Admin uçlarında brute-force koruması zayıf
`cloudflare/src/ratelimit.ts:12,23` — sayaç yalnız o Worker örneğinin belleğinde (izolasyon bazlı), dağıtık değil. `/admin/user-actions`, `/admin/call-recordings/*`, `/livekit/admin-token` için limit çağrısı yok (`index.ts:798, 955-1004`). Fix: KV/Durable Object sayacı + işleme dayalı limit.

### O6. Anon 298 fonksiyonu çağırabiliyor (koruma içeride, ama fazladan risk)
Canlı sorgu: `pg_proc` — `anon`'a EXECUTE verilmiş 298 public fonksiyon; 114'ü `admin_*`. Canlı oturum testinde hepsi `forbidden`/`not_authenticated` ile reddedildi (113/114 gövdede `admin_require`; kalan `admin_me` kendi kontrolünü yapıyor). Yani şu an sömürülebilir değil, ama koruma bir satıra bağlı. Fix: `revoke execute on function … from anon` (admin fonksiyonları için tek migration).

### O7. Cihaz imzası cihaza özgü değil
`app/src/features/deviceIntegrity/signupDevice.ts` — `Device.getDeviceIdAsync` hiç kullanılmıyor; imza model + iOS + dil + saat dilimi + ekran ölçüsünden üretiliyor. Aynı model iki telefon aynı imzayı verir → cihaz çiftliği tespiti yanlış pozitif/negatif üretir. Fix: kalıcı bir cihaz kimliğini (iOS: `identifierForVendor` düşündüğümüz kadar kararlı değil; Android: `Settings.Secure.ANDROID_ID`) imzaya ekle; mevcut kümeleri böleceği için geçiş planı gerekir.

---

## DÜŞÜK

- **D1.** Kullanıcı adı uygunluğu ve ülke sayaçları anon'a açık → kullanıcı sayımı/ enumeration (`20261210090000_accounts.sql:103`).
- **D2.** Tüm yanıtlarda `access-control-allow-origin: *` (`cloudflare/src/index.ts:175-180`) — admin uçları dahil.
- **D3.** Web admin'de şema kontrolsüz `href` kullanımları (`admin/src/pages/ChatAudit.tsx:404,440,1671,1684` vb.) → `javascript:` React 19'da engelli, yine de merkezî `safeHref()` olmalı.
- **D4.** EXIF/konum verisi: küçük kamera fotoğrafları yeniden kodlanmadan, çekim koordinatlarıyla yükleniyor (`app/src/features/media/compress.ts:365-390`). K1/K2 ile birleşince ciddi, tek başına düşük-orta.
- **D5.** Ekran görüntüsü koruması uyarıcı düzeyde ve istemci raporu güvenine dayalı (`app/src/features/security/captureContext.ts:130-152`); iOS canlı aramada zaten askıda, web'de yok.

---

## TEMİZ ÇIKAN KONTROLLER (kanıtlı)

- **RLS kapsamı:** public şemadaki tüm tablolar RLS açık — istisna **0** (`pg_class.relrowsecurity` taraması).
- **search_path:** 1428 `security definer` fonksiyonun **tamamında** `set search_path` tanımlı → privilege-escalation yolu kapalı.
- **Admin kapıları:** `admin_require('…')` çağrısı oturumsuz ve sıradan kullanıcı oturumuyla canlı test edildi; hepsi `forbidden`/`not_authenticated`. Coin düzenleme, KYC listeleme, cihaz kardeşleri dahil.
- **Yazmalar sunucuda:** mesaj yazmaları yalnız RPC üzerinden; `authenticated`'ın `messages`/`conversations` üzerinde INSERT/UPDATE/DELETE yetkisi yok. `blocks_insert_own` ve `reports_insert_own` `WITH CHECK` içinde `auth.uid()` bağlı.
- **Para tabloları:** `coin_wallets`, `earnings_wallets`, `coin_ledger`, `withdrawal_requests`, `support_tickets` — hepsi "kendi satırı veya yönetici" politikası.
- **PII:** `profiles_private`, `user_device_stable`, `feed_posts` tabloları `authenticated`'a kapalı; e-posta/telefon içeren ve anon'un çağırabildiği **hiç** fonksiyon yok.
- **Sohbet erişim denetimi:** her mesaj RPC'si `messaging_assert_participant` ile katılımcılığı sunucuda doğruluyor; destek bileti `user_id = auth.uid()` ile sınırlı.
- **LiveKit:** `/livekit/token` yalnız kabul edilmiş çağrının taraflarına, `identity = user.id`, 300 sn TTL, oda adı tahmin edilemez (`six7_<uuid>`); API sırrı yalnız Worker'da. Yönetici izleme jetonu `canPublish: false` + denetim kaydı zorunlu.
- **Depolama (Supabase):** herkese açık 5 kovaya (`avatar-frames`, `feature-intros`, `notification-media`, `site-announcements`, `wardrobe-layers`) yalnız `is_admin()` yazabiliyor; belge/kanıt kovaları `auth.uid()` klasörüne kilitli.
- **Yükleme akışı (R2):**Bearer token Supabase'de doğrulanıyor, anahtarlar sunucuda üretiliyor, kullanıcı kendi öneki dışına yazamıyor, MIME listesi SVG/HTML'i dışlıyor, boyut hem önce hem sonra kontrol ediliyor.
- **Webhook'lar:** Stripe imza, UTOPAY doğrulama, Apple JWS, Google ID-token audience, HZURA HMAC + zaman toleransı. Tutarlar istemciden değil katalogdan.
- **SSRF:** `cloudflare/src/url-safety.ts` loopback/RFC1918/link-local ve kısa IPv4/IPv6 biçimlerini kesiyor; yönlendirmeler her adımda yeniden doğrulanıyor.
- **Sır kontrolü:** `app/src`, `admin/src`, `cloudflare/src` içinde gömülü service_role / LiveKit sırrı / Firebase JSON / ödeme anahtarı bulunamadı; `app/.env` ve `admin/.env` gitignore'da.

---

## İLK ÜÇ ADIM (en kısa yoldan en büyük kapanış)

> **Düzeltme (2027-01-01):** Aşağıdaki 3. madde olduğu gibi yapılırsa **yönetim paneli
> kilitlenir** — kanıt ve güvenli sıra için `guvenlik-etki-analizi.md` madde 6. Önce MFA
> altyapısı (Supabase TOTP + `MfaGate` bağlama) kurulmalı, sonra bayrak açılmalı.

1. **R2 kovasının `pub-….r2.dev` genel erişimini kapat** — tek ayar, kod değişikliği gerektirmez, K2'yi bitirir.
   (Ön koşul: `sigo-web/public/indir.html:53` APK bağlantısı önce `https://tire.litxtech.com/media/downloads/sigo-android.apk`
   adresine çevrilsin — canlıda 200 + doğru MIME doğrulandı. Veritabanında `r2.dev` içeren **0 satır** var,
   yani kapatma hiçbir mesaj/resim/kapak bağlantısını kırmaz.)
2. **`/media/chat/…` için oturum + katılımcı kontrolü ve `private, no-store` önbellek** — K1'i bitirir; eski URL'ler için imzalı geçiş (yeni nesiller imzalı, eski adres biçimi çalışmaya devam eder). Dikkat: istemciler adresi düz `<img>`/`<Image>` ile yüklüyor (başlıksız GET), bu yüzden imza adresin kendisinde olmalı; yönetici ekranları (ChatAudit) da başlık göndermiyor.
3. **Impersonation'a sonlandırma ekle (Y2)** ve iki adımlı doğrulamayı **altyapısı hazır olunca** aç (Y3).

