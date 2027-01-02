# Sigo Güvenlik Denetimi — 31 Aralık 2026

Salt-okunur denetim. Hiçbir kod, ayar, sır veya veri değiştirilmedi. Uygulama bozulmadı.

## Net sonuç

Kritik açık yok, ama **iki yüksek risk** var: yönetici ikinci adımı (MFA) sunucuda artık zorunlu değil, ve çağrı kaydı deposunun (S3 aracısı) kimlik doğrulaması imza doğrulamıyor. Geri kalan bulguların çoğu maliyet/istismar sınırı (hız sınırı, kota) ve düşük seviyeli sertleştirme işleri.

---

## 1) Yönetici paneli (admin.sigochat.com)

**Yüksek — MFA sunucuda kapalı, kapı kodu sadece tarayıcıda kontrol ediliyor.**
Tüm yöneticiler için `mfa_required=false` yapılmış (migration 20270220100000; varsayılanı da false: 20270228560000). Yerine konan 6 haneli kapı kodu yalnızca tarayıcıda/hafızada karşılaştırılıyor (`admin/src/lib/gateCode.ts`, `VerifyGate.tsx`; uygulama içindeki karşılığı `app/src/features/admin/gateCode.ts`). Veritabanındaki ikinci faktör (aal2) kontrolü duruyor ama hiç çalışmıyor.
Sonuç: çalınmış bir yönetici oturumu ikinci faktör olmadan tüm yönetici işlemlerini yapabilir.
Öneri: `mfa_required`'ı geri açın ya da kapı kodunu sunucuda doğrulayın.

**Orta — Panel kapısı çerezi 12 saat geçerli, sunucuda iptal edilemiyor.**
Çıkış sadece çerezi siliyor (`admin/worker.js`). Yetkisi alınan yönetici bile 12 saat panel kabuğunu açabilir; veri çağrıları yine veritabanında `admin_require` ile reddedildiği için veri sızmaz.

**Doğru çalışanlar:** Panelin tüm veri çağrıları Supabase tarafında yönetici yetkisiyle korunuyor. 402 yönetici fonksiyonu tarandı; korumasız yok. Sunucudaki `/admin/*` uçları hem Cloudflare hem veritabanında iki kez doğruluyor. Yönetici tablolarında satır güvenliği (RLS) açık ve yetkiler dar. Güvenlik başlıkları tam (CSP `script-src 'self'`, tıklama kaçırma yasak, arama motorlarına kapalı). Canlı deneme: `/` → `/login` yönlendiriyor, `/assets/...` yoksa 404.

**Düşük:** Oturum tarayıcı hafızasında; 30 dakika boşta çıkışı sadece tarayıcıda uygulanıyor. Impersonate gibi jeton döndüren uçlarda CORS `*` (çerez gönderilmiyor, risk düşük).

## 2) Anahtarlar ve sırlar

- Repo ve 37 commitlik git geçmişinde **gerçek sır yok**. Bulunanlar yalnızca yayınlanması normal olan Supabase anon/publishable anahtarları ve Firebase istemci dosyası (`app/google-services.json`, depoya kayıtlı; istemcide durması normal).
- Gerçek sırlar yalnız yerelde ve git dışında: `app/.env`, `app/credentials.json`, `app/credentials/` (Apple .p8, keystore, provisioning), `app/credentials.dev.backup.json`, `cloudflare/.dev.vars`, `admin/.env`.
- **Riskli nokta:** Kök `.easignore` (EAS yalnızca bunu okur) `app/credentials.dev.backup.json` dosyasını kapsamıyor; dosyada `keystorePassword` ve `keyPassword` açık duruyor. Derleme arşivine bu dosya giriyor. Aksiyon: `.easignore`'a bir satır ekleyin veya dosyayı silin.
- `reports/` altındaki sohbet yedeği JSON'ları gerçek kullanıcı mesajları içeriyor (sır değil, kişisel veri). Git'e girmemiş; orada kalmalı, paylaşılmamalı.

## 3) Web sitesi ve ajans portalı

- Başvuru formu (`sigo-web`): IP başına hız sınırı, bot tuzağı, 5 MB sınır, dosya türü listesi var; service-role anahtarı yalnız sunucuda.
- **Orta — Ajans girişinde e-posta tahmini:** bilinen e-postada şifre denemesi sunucuya gidiyor, bilinmeyende hemen reddediliyor; zamanlama farkıyla kayıtlı ajans e-postaları sezilebilir. Fonksiyon içi hız sınırı yok, Supabase'in kendi sınırına bırakılmış (`supabase/functions/agency-personal-account/index.ts`).
- **Orta/Düşük — Ajans davetinde zorla şifre değişimi:** başvuru sahibi, başka bir ajansa bağlı bir hesabın e-postasını yazarsa o hesabın şifresi sıfırlanıp yeni geçici şifre hesap sahibine e-postayla gider. Hesap ele geçirilmiyor; yalnızca rahatsızlık/şifre döndürme (`supabase/functions/agency-portal-credentials`).
- **Düşük:** E-posta gönderim fonksiyonundaki sabit sır karşılaştırması zamanlama-güvenli değil.
- Ajans portalının kendisi kapı çerezi kullanmıyor; her işlem veritabanında üyelik/rol kontrolünden geçiyor.

## 4) Mesaj API'leri ve medya sunucusu (tire.litxtech.com)

- **Yüksek — Çağrı kaydı S3 aracısı imzayı doğrulamıyor** (`cloudflare/src/recordings.ts`). Yalnızca "Credential=..." içindeki erişim anahtarı kimliği karşılaştırılıyor; imza hiç hesaplanmıyor. Anahtar kimliği `LIVEKIT_API_SECRET`'tan türetildiği için kolay ele geçmez, ama bir kez bilinirse kayıtlar okunabilir, yüklenebilir, silinebilir.
- **Orta — Çeviri ucu sınırsız:** `/messages/translate` her oturumlu kullanıcıya sınırsız açık (günlük kota bilerek kaldırılmış); `force: true` önbelleği atlıyor. Ücretli yapay zekâ maliyeti üretilebilir (`cloudflare/src/index.ts`).
- **Orta — Hız sınırı olmayan uçlar:** ödeme uçları (charge, checkout, order-status, play/verify, apple/verify, seller-order), `/livekit/token`, `/push/call`, `/billing/heartbeat`, `/livekit/close`.
- **Orta — Medya önbelleği silinemiyor:** `/media` 1 yıl "değişmez" önbellekle sunuluyor; fotoğraf silinse de URL'si bilinen içerik önbellekten gelmeye devam eder.
- **Düşük:** Hız sınırı bellek içi (her sunucu örneği ayrı, 10 bin kayıtta sıfırlanıyor). `/upload` gövdeyi sınırdan önce ayrıştırıyor. `/file DELETE` `private/` anahtarlarında yanlış kovaya bakıyor. `/speedtest` anonim ve sınırsız (256 KB). `/payments/status` hangi ortam değişkenlerinin tanımlı olduğunu söylüyor. Yönetici AI uçlarında hız sınırı yok (yalnız yönetici).
- **Doğru çalışanlar:** Tüm ödeme webhook'ları imza/JWS doğrulamalı, 5 dakikalık zaman penceresi, idempotent, sır yoksa 503 (Stripe, UTOPAY, HZURA, Apple kök sertifika sabitli, Google aud/e-posta). Medya yollarında `private/` ve `..` engelli. İmzalı kayıt linki 10 dakika. Dosya/oda/arama uçlarında sahiplik kontrolleri yerinde. Arama süresi istemciden değil LiveKit katılımcı listesinden doğrulanıyor. Mesaj RPC'leri (`send_message`, `get_messages`, `search_messages`, çeviri kaydı, toplu mesaj) katılımcı, blok, kota ve hız kontrolü yapıyor. Yönetici toplu mesaj RPC'leri yetki kontrollü.

## 5) Supabase: kenar fonksiyonları ve veritabanı

- 6 kenar fonksiyonun hepsi ya oturum ya da `x-dispatch-secret` istiyor; service-role anahtarı istemciye dönmüyor. CORS `*` (çerez yok).
- **Anon (girişsiz) fonksiyon yüzeyi:** Canlı denemede 12 hassas fonksiyon (çeviri kaydı okuma/yazma, profil istatistiği, görüntülenme sayısı, otomatik ban değerlendirme, başvuru kaydı, kayıt risk skoru vb.) anon için "permission denied" verdi. Anon'a açık kalanlar kozmetik/kamusal: VIP rozetleri, avatar çerçeveleri, komisyon oranı, ülke sayıları, açılış yapılandırması.
  Bu iyi haber, ama migration geçmişi tek başına güvenilir değil: 23 Aralık raporu canlıda 324 anon açık fonksiyon sayıyordu. Tam listenin canlı katalogdan bir kez daha çekilmesi önerilir (doğrulanamadı).
- RLS: Hassas tablolarda satır güvenliği açık, RLS'siz tablo yok. Yönetici tabloları dar yetkili. `admin_role_permissions` her oturumluya okunur (bilgi).
- Bilgi: `info-request-docs` kovasında kullanıcı kendi klasöründeki belgeleri silebiliyor (kendi yüklediği dahil).

## 6) İkinci tur — canlı doğrulamalar (31 Aralık, aynı gün tekrar bakış)

- **Admin paneli canlıda kodla uyumlu:** `/` → 302 `/login`, `/index.html` → 307 `/`, `/users` → 302, `/__gate/session` ve `/__media/private-photo/...` geçersiz jetonla 401, `/assets/yok.js` 404. Güvenlik başlıkları tam (CSP `script-src 'self'`, HSTS, X-Frame DENY, no-referrer, noindex).
- **Medya sunucusu canlıda:** oturumsuz `/admin/users`, `/admin/private-photo/...`, `/admin/call-recordings/link`, `/messages/translate` → 401; `/tire-recordings/recordings/x.mkv` imzasız → 403 AccessDenied; `/media/private/...` ve `/media/_system/...` → 404; `/health` 200. Kod ile canlı aynı.
- **Ajans portalı ve site canlıda:** HSTS + CSP + X-Frame DENY var; ajans portalı giriş sayfası herkese açık (tasarım).
- **Kenar fonksiyonları — önceki "doğrulanamadı" maddesi kapandı:** 6 fonksiyonun hepsi Supabase geçidine (verify_jwt) takılmadan çalışıyor (JWT'siz istekte fonksiyonun kendi 401 yanıtı dönüyor). Yani kapı ayarı kapalı; güvenlik tamamen fonksiyon kodunun kendi kontrolüne bağlı. Okunan kodda hepsi ya oturum ya da dağıtım sırrı istiyor; `send-user-email` / `send-partner-email` herhangi bir "Bearer ..." başlığını kabul ediyor ama sonraki veritabanı çağrısı yönetici yetkisi istediği için sahte jetonla işlem yapılamıyor.
- **Girişsiz (anon) veritabanı fonksiyonları — canlı örneklem:** 12 hassas fonksiyon "permission denied" verdi (çeviri kaydı okuma/yazma, profil istatistikleri, görüntülenme sayısı, otomatik ban değerlendirme, işlem risk skoru, başvuru kaydı, satıcı listesi vb.). Girişsiz açık kalanlar: VIP rozetleri, avatar çerçeveleri, komisyon oranı, ülke kullanıcı sayıları, açılış yapılandırması — kozmetik/kamusal.
- **`.easignore`:** Resmî Expo belgesine göre EAS yalnızca git kökündeki `.easignore` dosyasını okur; yani kökteki dosya geçerli. Bu dosya `.env`, `credentials.json`, `credentials/` klasörünü, `*.p8`, `*.p12`, `*.keystore` dosyalarını kapsıyor; **yalnız `app/credentials.dev.backup.json` açıkta** (içinde `keystorePassword`, `keyPassword` alanları var; dosya hâlâ yerinde). Tek satır eklemek yeterli.
- Admin/ajans/site kodunda `innerHTML` / `eval` yok. Özel fotoğraf orijinalleri özel arşiv kovasında, herkese açık kovada değil; yükleme yolları kullanıcı klasörüne kilitli.

## 7) Doğrulanamayanlar

- Cloudflare'de tanımlı gerçek sır değerleri (yalnız isimler listelendi).
- Supabase panel ayarları: anonim giriş açık mı, panelde MFA zorunlu mu.
- EAS derleme arşivinin gerçek içeriği (kural dosyasına göre yedek kimlik dosyası dışarıda kalmıyor, ama arşiv içi görülmedi).
- APK içindeki sıkıştırılmış dosyalar.
- Anon açık fonksiyonların tam canlı listesi (yalnız örneklem test edildi; tam liste için canlı katalog sorgusu gerekir).
- Firebase API anahtarının paket/imza kısıtlaması.

## Öneri sırası

1. Yönetici MFA'sını sunucuda zorunlu hale getir.
2. Kayıt S3 aracısına gerçek imza (SigV4) doğrulaması ekle.
3. `/messages/translate`, ödeme ve LiveKit uçlarına kullanıcı/IP başına hız sınırı ve kota koy.
4. `.easignore`'a `credentials.dev.backup.json` ekle veya dosyayı kaldır.
5. Anon açık fonksiyonların tam listesini canlıdan çekip gereksizleri kapat.
6. Medya silmede önbellek geçersizleştirme ekle.

---
Not: Depoda bu denetimden önce var olan değiştirilmiş dosyalar (app/src altında) bana ait değil; bu denetimde hiçbir dosya değiştirilmedi.
