# Devam Notu — 2 Ocak 2027

Bu dosya, bilgisayar kapatıldıktan sonra başka bir cihazda / AI oturumunda kaldığımız yerden devam etmek için hazırlanmıştır.

## Son durum

- Son commit: `d189948` — `Snapshot: 1.3.5 release polish, faster cached data, legal refresh and personalized email campaign`
- Branch: `main` (`origin/main` ile senkron)
- Repo: `https://github.com/litxtech/tire` (public)

## Yeni cihazda devam adımları

1. Repoyu klonla:
   ```bash
   git clone https://github.com/litxtech/tire.git
   cd tire
   git pull
   ```
2. GitHub'a push yapacaksan `gh auth login` ile giriş yap.
3. Gitignore kapsamındaki özel dosyaları güvenli şekilde taşı (içerikleri asla chat'e yapıştırma):
   - `.env` dosyaları
   - `app/credentials/` (App Store Connect `.p8` anahtarı, keystore vb.)
   - `builds/` (APK/AAB/IPA çıktıları)
   - `.tmp/` scriptleri (opsiyonel)
4. Supabase erişimi için yeni makinede `supabase login` yap (veya kendi access token'ını kullan).
5. Proje klasörünü AI aracında açıp bu dosyayı ve `git log -5` çıktısını referans ver.

## Yayın durumu

- **Android:** 1.3.5 (versionCode 21) Play production'da yayında. Play mağaza liste güncellemeleri (38 değişiklik) incelemede.
- **iOS:** 1.3.5 build 18 App Store incelemesinde (`WAITING_FOR_REVIEW`).
- **TestFlight:**
  - Public link `https://testflight.apple.com/join/uh5XMr6g` aktif (`Sigo Testers`, sınırsız).
  - Public/external test kullanıcıları şu an yalnızca onaylı build 2 (1.0.1) kurabilir.
  - Build 18 (1.3.5) external beta incelemesinde (`WAITING_FOR_BETA_REVIEW`).
  - `Sigo Internal` grubunda build 18 `IN_BETA_TESTING`; internal tester eklenirse 1.3.5 hemen kurulabilir.
- **Mail kampanyası:** 2.928 kullanıcı için İngilizce güncelleme maili kuyruğa alındı; sunucudaki pg_cron job'ı (2 dakikada bir kontrol, 75 kişilik dalgalar) bilgisayardan bağımsız gönderiyor. Son zamanlanmış dalga ~5 Ocak 2027 11:16 UTC. Kişiselleştirme `{{first_name}}`, alt kısımda Unsubscribe butonu ve tek tıkla `List-Unsubscribe` header'ı mevcut. Edge function: `send-user-email` (deploy edildi).

## Bekleyen işler

- `supabase/migrations/20270102180000_legal_policy_refresh.sql` — commit edildi, **canlıya uygulanmadı** (kullanıcı onayı gerekli).
- `supabase/migrations/20270730000000_call_caller_device.sql` — **uygulanmadı** (onay gerekli).
- `supabase/migrations/20270726000000_view_once_media.sql` — **uygulanmadı** (onay gerekli).
- Play one-time product fiyatlarının Android DB fiyatlarıyla eşitlenmesi.
- iOS 1.3.5 App Store / TestFlight external beta inceleme sonucunun takibi.
- Play mağaza listesi 38 değişiklik inceleme sonucu ve onay sonrası public açıklamaların güncellenmesi.
- Android gerçek Play Store indirme smoke testi (emülatörde Play hesabı oturumu kapalı olduğu için ertelendi).

## Önemli kurallar

- Kullanıcı onayı olmadan migration/DB değişikliği uygulama.
- Token, şifre, `.p8` içeriği, credential dosyalarını chat'e veya log'a yazma.
- `marketing/pos-basvurulari-2026-12-22.md` dosyasını değiştirme.
- Native `ios/` / `android/` klasörlerini elle düzenleme; sürüm alanları `app/app.json` üzerinden.
- Kullanıcıya Türkçe cevap ver.
