# SIX7 (Sigo) — Tüm Uygulama Öğretim Rehberi

> Bu dosya, SIX7/Sigo projesinin tamamını tek yerden öğrenmek ve hatırlamak için hazırlanmış kalıcı bilgi haritasıdır. Kod değiştirmeden önce ilgili bölümü ve `app/AGENTS.md` kurallarını okuyun.
>
> Son güncelleme: 2027-01-02

---

## 1. Ürün Kimliği ve Temel Kurallar

- **Ürün:** SIX7 / Sigo — 18+ kullanıcılar için uluslararası, bire bir görüntülü/sesli görüşme ve dakika başına coin sistemi. Ayrıca canlı yayın, sesli oda, sohbet, feed, hikâye, hediye, VIP, ajans ağı ve oyunlaştırılmış görevler içerir.
- **Marka alan adları:** `sigochat.com` (tanıtım/SEO/deep link), `tire.litxtech.com` (Cloudflare Worker medya + API).
- **Şirketler:** LITXTECH LTD (İngiltere) ve LitxTech LLC (Wyoming, ABD). Türkiye tarafı: Karadeniz Vergi Dairesi kayıtlı TOPRAK TRAVEL.
- **Diller:** Uygulama arayüzü Türkçe/İngilizce ve ek diller (i18n altyapısı); kullanıcı Türkçe konuşur, yanıtlar Türkçe verilir.
- **Bağlayıcı altyapı (DEĞİŞTİRİLMEZ):**
  - Supabase auth + DB istemcisi: `app/src/services/supabase.ts`
  - LiveKit: oda token'ı yalnızca Worker üzerinden `POST https://tire.litxtech.com/livekit/token`; API secret istemcide ASLA bulunmaz. İstemci çağrısı `app/src/features/livekit/api.ts`.
  - Cloudflare R2 medya API: `https://tire.litxtech.com` (`app/src/features/media/upload.ts`).
  - Medya API yetkilendirmesi Supabase oturum JWT'si iledir; istemcide statik API token yoktur.

### Kritik Operasyon Kuralları
1. **Canlı migration onayı:** Supabase canlı ortamına migration uygulamak için kullanıcının açık onayı şarttır. Paylaşılan fonksiyonları yeniden tanımlamadan önce canlı `pg_get_functiondef` çıktısı okunur.
2. **Sürüm derlemesi hariç:** Kullanıcı görevleri bitirirken release build adımı hariç tutulur; yayın doğrulamasını kullanıcı kendisi canlı sitede/ konsolda yapar. Expo dev sunucusu istenirse başlatılır.
3. **Kapsam disiplini:** Yalnız istenen iş yapılır; çalışan yapı bozulmaz; yeni özellik yeni dosyalarla yazılır.
4. **Ödeme metrikleri:** Kurucu/test hesapları hariç tutulur ve sunucu tabloları esas alınır (`payments`, sunucu tarafı tablolar), istemci/ziyaretçi olayları metrik sayılmaz.
5. **Admin koruması:** `src/app/admin/_layout.tsx` asla kaldırılmaz. İstemci admin kontrolü yalnız UX içindir; asıl yetki Supabase RLS + `profiles.role` + `security definer` RPC'lerdir.
6. **Expo SDK 58:** Expo/RN API kodu yazmadan önce `https://docs.expo.dev/versions/v58.0.0/` dokümanına bakılır; paketler `npx expo install` ile eklenir; `ios/` ve `android/` dizinleri elle düzenlenmez.
7. **Bitirmeden önce:** `npx expo lint` ve `npx tsc --noEmit` çalıştırılır (app; admin için `npm run typecheck`).
8. **Eşzamanlı çalışma:** Çalışma alanı başka süreççe değiştirilebilir; düzenleme öncesi ilgili bölge yeniden okunur. Satır sonları CRLF/LF olabilir; desen eşleşmeleri normalize edilmelidir.
9. **Bekleyen canlı migration'lar (onay bekliyor):**
   - `supabase/migrations/20270616000000_unified_support_fastcoin_chat.sql`
   - `supabase/migrations/20270621000100_view_once_media.sql`
   - `supabase/migrations/20270628000000_room_voice_admin_moderation.sql`

---

## 2. Depo Haritası

| Dizin | Görev |
|---|---|
| `app/` | Expo SDK 58 / React Native 0.88.2 / React 19.3 / TypeScript mobil uygulama (202 rota dosyası, 82 feature klasörü) |
| `admin/` | React + Vite + TS yönetim paneli (71 sayfa, `src/lib` + `src/pages`) |
| `agency/` | React + Vite ajans portalı (20 sayfa; giriş/kayıt/doğrulama + dashboard rotaları) |
| `cloudflare/` | Cloudflare Worker `tire-media-api` (medya, LiveKit token, ödeme webhook, push, AI, güvenlik) |
| `sigo-web/` | `sigochat.com` Cloudflare Worker: SEO sayfaları, kanonik yönlendirme, deep link, sitemap, duyurular, aktivite beacon |
| `supabase/` | 547 SQL migration ve RLS/RPC/trigger tanımları |
| `docs/` | Türkçe analiz, plan ve denetim belgeleri (33 dosya) |
| `marketing/`, `growth/`, `reports/`, `scripts/`, `demo/`, `builds/`, `assets/` | Pazarlama, büyüme, rapor, betik ve varlık dosyaları |
| Kök dizin raporları | `guvenlik-denetim-raporu.md`, `sigo-supabase-optimizasyon-raporu.md`, ajans analizleri vb. |
| `.tmp/`, `.scratch/` | Geçici doğrulama betikleri (canlı sorgu, PGlite harness'ları) — ürüne dahil değil |

### Mevcut `docs/` belgeleri
`agency-system.md`, `ajans-*` (canlı işlemler, doğrulama akışı, doğrulama kaldırılması, eksik kapanış planı, kimlik yeniden yapılanma, net matrah onarım), `app-store-kripto-inceleme-playbooki-2026-12-25.md`, `arastirma-sac-stilleri-2026-12-28.md`, `arastirma-yuz-ten-kafabikini-2026-12-28.md`, `avatar-aynasi-2026-12-25.md`, `buyume-analizi-2026-12-25.md`, `duyuru-merkezi-master-plan-2026-12-24.md`, `gap-audit-2026-12-25.md`, `global-agency-network-analiz-2026-12-25.md`, `google-play-eylem-plani-2026-12-25.md`, `karakter-*` (alt giysi/kahkaha, geniş analiz), `kripto-odeme-rayi-2026-12-25.md`, `magaza-yorum-yanit-rehberi.md`, `odeme-sizintisi-2026-12-25.md`, `signup-farm-2026-12-27.md`, `slot-oyunu-proje-analizi-2027-01-01.md`, `story-plani-2026-12-26.md`, `tasarim/`, `toplu-mesaj-2026-12-28.md`, `trafik-analizi-2026-12-29.md`, `trafik-kaynagi-2026-12-28.md`, `trust-safety-compliance-audit-2026-12-18.md`, `web-magaza-baglantisi-2026-12-25.md`, `web-olcum-hunisi-2026-12-25.md`, `yeni-coin-paketi-derlemesiz.md`.

---

## 3. Mobil Uygulama (`app/`)

### 3.1 Teknoloji ve Bağımlılıklar
- **Çekirdek:** Expo SDK 58, React Native 0.88.2 (Fabric), React 19.3.0, expo-router ~58.0.35, TypeScript.
- **Expo modülleri:** audio, blur, camera, clipboard, constants, crypto, dev-client, device, document-picker, file-system, font, haptics, iap, image, image-manipulator, image-picker, linear-gradient, linking, localization, location, notifications, print, router, screen-capture, sharing, speech-recognition, splash-screen, status-bar, store-review, video, video-thumbnails, web-browser.
- **Diğer:** `@livekit/react-native` + `livekit-client` + WebRTC, `@supabase/supabase-js`, `@react-native-google-signin/google-signin`, `expo-apple-authentication`, AsyncStorage, compressor, safe-area-context, screens, view-shot, webview, patch-package.
- **Animasyon:** RN `Animated` + `useDecorativeMotion()` (ekran odakta + uygulama ön planda iken dekoratif döngüler). Reanimated/Moti/Lottie yok.
- **Betikler (`app/package.json`):** `start`, `android`, `ios`, `web`, `typecheck`, `lint`, `i18n:translate`, `i18n:verify`, `i18n:test`, `test:agency`, `test:links`, `test:live`, `postinstall` (patch-package).

### 3.2 Ortam Değişkenleri (`app/src/config/env.ts`)
Statik olarak okunur (`process.env.EXPO_PUBLIC_*`, dinamik erişim inline edilmez):
- `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY`
- `EXPO_PUBLIC_MEDIA_API_URL`
- `EXPO_PUBLIC_MAPBOX_TOKEN` (yalnız `pk.` ile başlayan public token kabul edilir)
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_NATIVE`
- `required()` eksik zorunlu değerde hata fırlatır.
- Diğer config: `src/config/admin.ts` (yönetici UUID'leri), `src/config/links.ts`.
- `.env` git'e girmez; Expo çalışırken `DEEPSEEK_API_KEY`, `TRANSLATE_*` gibi değişkenler de ortama yüklenir.

### 3.3 Klasör Yapısı (`app/src`)
- `app/`: Expo Router rotaları (202 dosya). Sekmeler `app/(tabs)/` altında.
- `features/` (82 klasör): iş mantığı, api/servis, tip ve bileşenler.
- `components/ui/`: tasarım sistemi bileşenleri — AppText, Avatar, AvatarFrame, BackHeader, Badge, Button, Card, Checkbox, FullscreenImageModal, HeaderGlassButton, Input, LaunchSplash, ListRow, Notice, PageHeader, Placeholder, PublisherBadge, PulseDot, RichBadge, Screen, TextButton, VerifiedBadge, VipBadge, VipMemberChip.
- `constants/theme.ts`: `colors`, `spacing`, `radius`, `themedStyles`, `ThemeMode = 'light' | 'dark' | 'pink'`, `SIGO_BRAND`.
- `contexts/AuthContext.tsx`: oturum/kullanıcı bağlamı.
- `hooks/useDecorativeMotion.ts`
- `i18n/`: `tr.ts` (kaynak anahtarlar, `TranslationKey = keyof typeof tr`), `en.ts`, `languages.ts`, `formatting.ts` (`formatNumberValue`), `locales/`, `index.tsx` (`useI18n` çeviri, dil, RTL).
- `services/`: `supabase.ts`, `apiClient.ts` (`mediaApiFetch` — Worker'a JWT'li istek), `errors.ts` (`ApiError`), `storageUpload.ts`, `retry.ts`, `realtimeTopic.ts`, `localFileBytes.ts`, `dataErrors.ts`.
- `types/models.ts`: Profile, Wallet, CoinTransaction, CallSession vb.

### 3.4 Feature Klasörleri (82)
account, activity, admin, agencies, agency, announcements, appLaunch, appLayout, appUpdate, attribution, auth, autoMessage, avatarBuilder, broadcasterLevels, bulkMessage, calls, campaigns, characterNotices, chatMediaExport, coins, countries, deviceIntegrity, discover, earnings, featureControls, featureIntros, feed, forms, frames, friends, gifts, guide, identitySwitch, impersonation, infoRequests, legal, liveContent, livekit, lives, localization, maps, media, mentions, messages, nameBadges, network, notifications, officialBroadcast, onboarding, partnerBanks, payments, payouts, platformOversight, presence, privatePhotos, profile, publisher, publishers, referrals, reputation, roomVoice, safety, security, sellers, star, stats, stickers, storeReview, stories, suggestions, support, supporter, tabs, taskEarn, tasks, theme, verification, vip, wallet, warmup, wealth, worldClock.

### 3.5 Rota Envanteri (202 dosya)
- **Kimlik doğrulama:** `auth/login`, `register`, `complete-profile`, `forgot`, `reset`, `verify-email`.
- **Ana sekmeler (`(tabs)`):** `index` (keşfet/ana), `messages`, `profile`.
- **Admin (mobil, `admin/`):** dashboard, users/[id], person/[id], chats/[id], chats/index, calls, live-calls, finance, finance-center, reports, moderation, kyc, sellers, official/*, support/*, user-mails, wallet-coins, invite, tasks/task-earn, platform-health, oversight, publishers, agencies, announcements, banners, features, settings ve diğer modüller (~60 rota).
- **Ajans (mobil):** `agency/*` (ajans paneli ekranları).
- **Arama / sohbet:** `call/[id]`, `calls`, `chat/[id]`, `fastcoin/index`, `fastcoin/[sellerId]/[conversationId]`, `messages/broadcast`, `messages/compose`, `rooms/[id]`, `rooms/index`, `rooms/voice/[id]`, `support/*` (destek).
- **Kazanç / cüzdan:** `earnings/dashboard`, `earnings/earning/[id]`, `history`, `kyc`, `methods`, `withdraw`, `withdrawals`, `withdrawal/[id]`, `wallet`, `wealth/index`, `vip/*` (index, manage, theme), `publisher/index`, `publisher/payouts`, `task/[id]`, `tasks`, `star/index`.
- **Sosyal / içerik:** `feed/new`, `feed/upload`, `post/[id]`, `story/[id]`, `story/composer`, `story/upload`, `story/viewers/[id]`, `u/[username]`, `friends`, `frames`, `gifts`, `private-photos/*`, `profile/*` (avatar-builder, edit, relations, verification), `discover` bileşenleri, `live/index`, `live/[id]`, `live/go`.
- **Ayarlar / güvenlik / yasal:** `settings/*` (appearance, auto-message, call-effects, delete-account, hidden, info-details, language, linked-accounts, localization, sessions, share-app, stickers), `safety/blocked`, `safety/reports`, `report/[userId]`, `legal/*` (privacy, terms, refund-policy, child-safety, index), `notification-settings`, `notification/[id]`, `notifications`, `info-requests`, `invite/index`, `invite/[code]`, `guide/index`, `guide/cards`, `help/*`, `world-clock/index`, `world-clock/[code]`, `official/broadcast`, `sigo/[...path]`, `update-required`.

### 3.6 Tasarım, Tema, i18n Kuralları
- Ham renk/ölçü yerine `src/constants/theme.ts` ve `components/ui/*` kullanılır.
- 3 tema modu: `light`, `dark`, `pink`; `themedStyles` tema bazlı stil üretir; `SIGO_BRAND` marka sabitleri.
- i18n: metinler `tr.ts` → `en.ts`; `TranslationKey = keyof typeof tr`; sayı biçimi `formatNumberValue(value, locale)`; `useI18n()` `t`, `locale`, `isRTL` verir. Yeni anahtar eklenince `npm run i18n:verify` / `i18n:test` ile doğrulanır.
- Para birimi/ülke verileri `features/countries`, `Intl` biçimlendirme ve harita için Photon geocoder (`/maps/*` Worker uçları).

### 3.7 Kritik Akışlar ve Davranışlar
- **Görüntülü/sesli çağrı:** Kabul edilmiş `callId` için Worker'dan LiveKit token alınır; dakika başı coin `billing/heartbeat` ile düşülür; çağrı kapanınca `livekit/close`.
- **Canlı yayın & PK:** `/live/token`, `/live/tokens`, `/live/close`; `lives`, `liveContent` feature'ları; PK savaşları, hikâyeler, yıldız puanlama.
- **Sesli odalar:** `/rooms/voice-token`; `roomVoice` feature'ı; yönetici moderation (pending migration `20270628000000_room_voice_admin_moderation.sql`).
- **Mesajlaşma:** birebir sohbet, grup odaları, yanıt baloncuğu, tek seferlik foto/video (view-once — Telegram tarzı: ekran görüntüsünde kapanır, önizleme tekrar açılmaz), çeviri, toplu mesaj, destek sohbeti. View-once UI `features/messages/components/ViewOnceViewer.tsx` (pending migration `20270621000100_view_once_media.sql`).
- **Fastcoin / Satıcı mesajları:** `sellers` (`slug='fastcoin'`), `seller_message_log` (welcome/manual/broadcast/reply/system), `seller_campaigns`, `seller_broadcast_queue`, `seller_orders`. Seller mesajları satıcı kullanıcısı adına gider. Karşılama `seller_welcome_on_onboarding` trigger'ı üzerinden `profiles_private`'e girişte çalışır; `seller_onboarding_welcome` fonksiyonu `s.promo_enabled` kontrol eder. Cron `seller_jobs`.
  - **Güncel durum (2027-01-01):** Fastcoin otomatik tanıtımı **duraklatıldı** (`promo_enabled=false`) ve otomatik karşılama/yayın mesajları temizlendi (`20270701000000_fastcoin_pause_and_cleanup.sql`, canlıya uygulandı). `seller_campaign_enqueue` kapalıyken `seller_promo_disabled` (P0001) hatası verir; `seller_broadcast_run` kapalı kampanyayı atlar. Manuel yanıtlar ve sipariş sistemi çalışmaya devam eder.
  - **Admin sohbeti gizleme:** `admin_get_chat_conversation` artık fastcoin satıcı kullanıcısının gönderdiği mesajları listeden/sayımlardan gizler (hem mobil `admin/chats/[id]` hem web `ChatAudit.tsx`). Satıcı ekibi konsolunun kullandığı `admin_seller_thread` filtresiz kalır.
  - **Mesajlar sayfası:** Fastcoin akışı `scope: 'inbox'` ile çekilir ve yalnızca `inboundCount > 0` (kullanıcı yanıt verdiyse) olan sohbetler listede görünür.
  - **Admin web (`Sellers.tsx`):** tanıtım kapalıyken uyarı bandı gösterilir, kampanya gönderimi engellenir; Ayarlar sekmesinden `promo_enabled` yeniden açılabilir. `rpc.ts` `MESSAGES` sözlüğünde `seller_promo_disabled` eklendi.
- **Coin / cüzdan:** coin paketleri (`coins`, `wallet`), satın alma sayfası Telegram tarzı paket kartları (`features/coins/components/CoinPackageCard.tsx`, `CoinHeroPackage.tsx`, `useCoinCardMotion.ts`), mağaza içi satın alma (StoreKit/Play Billing + `expo-iap`), kart ödemeleri Worker ödeme sağlayıcıları (şu an birincil `utopay`, ayrıca Shopier, Stripe, Apple/Google), çekim/payout akışı, VIP abonelikleri, hediye ve bahşişler, kazanç (creator/agency paylaşımı), FIFO coin lot defteri ve clawback borç mahsubu, `wealth` (Haftanın Zenginleri).
- **Keşfet / feed / profil:** `discover`, `feed`, `stories`, `privatePhotos` (özel foto moderasyonu + `/private-photo/*` imzalı erişim), `profile`, `avatarBuilder` / karakter sanatı, çerçeveler, isim rozetleri, doğrulama, yayıncı programı, ajans ağı.
- **Güvenlik / uyumluluk:** engelleme/şikâyet, KYC, cihaz bütünlüğü (`/integrity/attest`, `/integrity/status`), çoklu hesap tespiti (`deviceAccounts`), yasak merkezi (`banCenter`, `callPatternAutoBans`, `deviceAutoBans`), ekran görüntüsü denemeleri, hesap silme (`account_deletions`, silinmiş avatar arşivi), yasal metinler ve onay snapshot'ları, referans / davet sistemi (`/referral/click`, `invite`), görev-kazan (`tasks`, `taskEarn`).
- **Bildirimler / canlı destek:** Expo push (`/push/call`, `push_queue` trigger → `/push/wake`), bildirim merkezi, destek inbox, duyurular, resmi yayın.

---

## 4. Supabase Backend (`supabase/`)

- **Canlı proje:** ref `jcgrzizdcnelaitenczl`, URL `https://jcgrzizdcnelaitenczl.supabase.co`.
- **Erişim araçları (yerel `.tmp/`):**
  - `.tmp/live_query_full.mjs` — salt okunur SQL sorgusu (HTTP durumu + ham JSON).
  - `.tmp/apply-sql-file.mjs <dosya>` — SQL dosyasını Management API `/v1/projects/.../database/query` üzerinden uygular.
  - Yönetim token'ı `~/.supabase/access-token` dosyasındadır.
- **Migration disiplini:** 547 migration; yeni migration timezone'suz timestamp adıyla `supabase/migrations/YYYYMMDDHHMMSS_ad.sql`. Paylaşılan fonksiyon değişecekse önce canlı `pg_get_functiondef` alınır (`.tmp/live_*.sql`), CRLF normalize edilir, çıktıya kapanış noktalı virgülü eklenir. Migration sonunda `notify pgrst, 'reload schema';` ve `supabase_migrations.schema_migrations` tablosuna kayıt eklenir.
- **Çevrimdışı doğrulama (PGlite):** `@electric-sql/pglite` 0.6.3 (`.tmp/star-check/node_modules`); harness'lar `.scratch/agency-verification-auto-check.mjs` stubları (`auth`, `storage`, `cron` vb.) ve drift atlama + dönüş tipi değişince eski imza düşürme mantığı kullanır. PGlite parametre çıkarımı için `$n::tip` cast'i gerekir. Son harness örneği: `.tmp/star-check/fastcoin-pause-check.mjs` (17/17).
- **Şema desenleri:** RLS açık tablolar, `security definer` RPC'ler, idempotent ödeme işleme (`idempotency key`), `profiles` / `profiles_private` ayrımı, `profiles.role` ile yetki, admin RPC'leri, audit log snapshot'ları, `push_queue.direct_devices`, `visitor_sessions`, `visitor_events` (analitik gürültüsü nedeniyle ödeme metriğinde kullanılmaz), mali değiştirilemezlik kısıtları.
- **Mali tablolar:** `payments`, `wallet` / coin ledger, `coin_transactions`, `gift_transactions`, `payouts`, `sellers`, `seller_orders`, `agency_*` (komisyon defteri, creator roster). Ödeme metrikleri sunucu tablolarından hesaplanır ve kurucu test hesapları hariç tutulur.

---

## 5. Cloudflare Worker (`cloudflare/`, ad: `tire-media-api`)

- **Özel alan adı:** `tire.litxtech.com`
- **Bağlar (bindings):** R2 `BUCKET` (`tire-media`), `ARCHIVE` (`tire-media-archive`), `RECORDINGS` (`tire-recordings`); AI binding.
- **Ortam değişkenleri:** `PAYMENTS_PRIMARY=utopay`, `SUPABASE_URL`, `LIVEKIT_URL`, `AI_BASE_URL=https://api.deepseek.com/v1`, `AI_MODEL=deepseek-chat`, çeviri zinciri (Anthropic → OpenAI uyumlu → DeepSeek → yedekler → Workers AI), `PUBLIC_SITE_URL=https://sigochat.com`, `GOOGLE_PLAY_PACKAGE_NAME=com.sigo.litxtech`, `APPLE_BUNDLE_ID=com.sigo.litxtech`, `FCM_PROJECT_ID=sigo-5594b`, `PUSH_BATCH_LIMIT=12`. Sırlar (token'lar) kodda tutulmaz.
- **Kaynak modülleri:** activity, admin-impersonate, agency, agency-session, auto-match, avatar-mirror, deleted-users, hzura-wallet, index, integrity, link-preview, live, payments, payment-providers/{index, shopier, utopay, types}, platform-health, push, ratelimit, recordings, roomVoice, security, telegram, translation-style, url-safety, vip.

### 5.1 Public / İmzasız Rotalar
| Rota | Açıklama |
|---|---|
| `GET /health` | Sağlık kontrolü |
| `GET/HEAD /speedtest` | Hız ölçüm yükü |
| `GET /push/diag` | Push teşhisi (`x-diag-token`) |
| `POST /push/wake` | push_queue trigger'ı (`x-push-token` / Vault `PUSH_WAKE_TOKEN`) |
| `POST /internal/avatar-mirror` | OAuth avatarlarını R2'ye aynalama (`x-maintenance-token`) |
| `POST /internal/deleted-avatars` | Silinmiş hesap avatarlarını arşivleme (cron 30 dk + toplu) |
| `POST /internal/auto-match` | DeepSeek ile otomatik sohbet odası eşleştirme |
| `GET/HEAD /media/*` | R2 medya sunumu |
| `/tire-recordings*` | LiveKit Egress S3 proxy (imza doğrulamalı) |
| `GET/HEAD /admin/call-recordings/file/*` | Admin için kısa ömürlü imzalı kayıt bağlantısı |
| `POST /activity/web` | sigochat.com ziyaretçi beacon'ı (hız sınırlı) |
| `POST /referral/click` | Davet tıklama kaydı (`record_referral_click` RPC, hız sınırlı) |
| `POST /payments/webhook` | Stripe imza doğrulamalı webhook |
| `POST /payments/utopay/webhook` | UTOPAY webhook |
| `POST /payments/shopier/webhook` | Shopier HMAC webhook (dijital coin paketleri) |
| `POST /payments/apple/webhook` | Apple mağaza sunucu bildirimi |
| `POST /payments/google/webhook` | Google Play sunucu bildirimi |
| `POST /payouts/webhook` | 503 stub (payout sağlayıcı yok) |
| `POST /casino/hzura/wallet` | HZURA Casino seamless-wallet callback (HMAC-SHA256: BALANCE/DEBIT/CREDIT/ROLLBACK) |

### 5.2 Kimlik Doğrulamalı (Supabase JWT) Rotalar
- **Medya yükleme:** `/upload`, `/upload/init`, `/upload/part`, `/upload/complete`, `/upload/abort` (çok parçalı S3/R2 yükleme), `/files`.
- **Özel medya:** `/private-photo/*`, `/admin/private-photo/*` (imzalı erişim).
- **LiveKit / canlı:** `/livekit/status`, `/livekit/token`, `/livekit/admin-token`, `/livekit/close`, `/push/call`, `/live/token`, `/live/tokens`, `/live/close`, `/rooms/voice-token`.
- **Faturalama:** `/billing/heartbeat`, `/payments/status`, `/payments/card-availability`, `/payments/charge`, `/payments/seller-order`, `/payments/order-status`, `/payouts/status`, `/payments/checkout`, `/payments/portal`, `/payments/play/verify`, `/payments/apple/verify`, `/payments/google/subscription/verify`, `/payments/apple/subscription/verify`.
- **Finans yardımcı:** `/fx/rates`.
- **AI / çeviri:** `/ai/status`, `/ai/config`, `/ai/config/test`, `/ai/context`, `/ai/chat`, `/ai/translate`, `/content/translate`, `/messages/translate`, `/admin/translations`, `/ai/translations` (GET/PUT).
- **Harita / önizleme:** `/maps/reverse`, `/maps/places`, `/link/preview`.
- **Bütünlük:** `/integrity/attest`, `/integrity/status`.
- **Ajans:** `/agency/session/request`, `/agency/session/verify`, `/agency/session/revoke`.
- **Admin:** `/admin/user-actions`, `/admin/call-recordings/link`, `/admin/call-recordings/diag`, `/admin/impersonate/start`, `/admin/impersonate/end`, `/admin/payment-providers/test`, `/admin/platform-health/probe`, `/telegram/notify`.
- Hesap askıya alınmışsa `isAccountGuardedRequest` **403 `account_suspended`** döner.
- **Zamanlanmış işler / cron:** avatar aynası, silinmiş avatar arşivi, push kuyruğu yedeği, auto-match, seller_jobs (DB cron), LiveKit/oda temizliği, platform sağlık probu.

---

## 6. Web Yüzeyleri

### 6.1 Admin Paneli (`admin/`)
- React + Vite + TS; `npm run typecheck`, `vite build`.
- **`src/lib/`:** ai, announcementSeo, announcements, appLaunch, appUpdate, audit, badgeLanguages, banCenter, command, featureCatalog, featureSim, format, gate, gateCode, globalSearch, hooks, infoRequests, labels, layoutCatalog, liveActivitySignal, liveCalls, mediaExport, pdfImages, personIdentity, privatePhotos, rpc, sellers, stories, supabase, supportUpload, traffic, types, userReport, walletCoins, walletDocuments, zip.
- **Sayfalar (71):** Activity, Agencies, AgencySuccession, Ai, Announcements, Audit, AvatarFrames, AvatarWardrobe, BanCenter, CallPackageSales, CallPatternAutoBans, CallRecordings, Calls, CharacterNotices, ChatAudit, CoinPackages, CommandCenter, Commission, Dashboard, DeletedUsers, Designer, DeviceAccounts, DeviceAutoBans, Earnings, EarningsBankUsers, FeatureIntros, Features, Feed, Finance, FinanceCenter (`finance-center/`), InfoRequests, Invite, Kyc, Leaders, LiveCalls, Localization, Login, NameBadges, Official, Oversight, PartnerApplications, PaymentProviders, PlatformHealth, PlatformInvites, Policies, Pricing, PrivatePhotos, ProblemAccounts, Publishers, Purchases, Reports, ResetPassword, ScreenshotAttempts, SelfDeletedUsers, Sellers, Settings, Star, Stories, SupportMoved, SystemCenter (`system-center/`), Takedowns, TaskEarn, Tasks, Today, Traffic, UserDetail, UserInvites, UserMails, UserReport, Users, WalletCoins, Wealth.
- **Rol:** kullanıcı/kişi arama, sohbet denetimi (`ChatAudit` → `admin_get_chat_conversation`), çağrı ve kayıt yönetimi, finans/ödeme sağlayıcıları, KYC ve belge doğrulama, içerik moderasyonu (feed, story, private photo, takedown), ban merkezi ve otomatik banlar, cihaz hesapları, satıcılar (`Sellers.tsx` — Fastcoin kampanya/ayar), resmi hesaplar/yayın, duyurular/banner/feature bayrakları, görevler/task-earn, ajanslar ve komisyon, kripto/ödeme, platform sağlığı, AI ayarları, denetim kaydı, kullanıcı e-postaları (PDF çıktıları), impersonation.

### 6.2 Ajans Portalı (`agency/`)
- React + Vite; `src/App.tsx` rotaları: login, signup, verify (OTP), forgot, reset, onboarding, contact; dashboard: overview, live, performance, applications, creators, team, codes, campaigns, earnings, wallet, payouts, agreements, notifications, settings.
- Worker `/agency/session/*` ile ajans oturumu; Supabase `agency_*` RPC ve tabloları; ajans creator roster, kodlar, kampanyalar, komisyon/net matrah (KDV/stopaj) hesapları, cüzdan/payout, sözleşmeler.

### 6.3 sigochat.com (`sigo-web/`)
- Cloudflare Worker (`src/worker.js`) + `src/seo/*`.
- **Kanonik alan adı:** `sigochat.com`; eski alan adları kalıcı yönlendirme.
- **Özellikler:** SEO landing sayfaları, `sitemap`, RSS/feed, duyurular, `indir.html` (APK bağlantısı `https://tire.litxtech.com/media/...`), `/app` ve `/sigo` deep link yönlendirmeleri, `/.well-known/assetlinks.json` (Android App Links), `apple-app-site-association` (iOS Universal Links), `/auth/start` SSO başlangıcı (yalnız `jcgrzizdcnelaitenczl.supabase.co/auth/v1/authorize` kabul eder), `/activity.js` + `/activity/web` proxy'si, referans tıklama proxy'si (`/api/webhooks/utopay` dahil), güvenlik başlıkları.
- `public/` ve `documentation/` altında statik varlık/doküman; `wrangler.toml` yapılandırmaları.
- Tüm paylaşım bağlantıları `sigochat.com` üzerinden üretilir (`litxtech.com` değil).

---

## 7. Ödeme ve Para Akışı

- **Birincil kart ödeme sağlayıcısı:** UTOPAY (`PAYMENTS_PRIMARY=utopay`). Alternatifler: Shopier (dijital coin paketleri), Stripe (eski/webhook), Apple In-App Purchase / Google Play Billing (mağaza kuralları gereği dijital içerik ve VIP abonelikleri).
- **Coin paketleri:** `payments/checkout`, `payments/charge`, `payments/seller-order`; mağaza doğrulama uçları (`play/verify`, `apple/verify`, abonelik doğrulama). Paket kataloğu ve fiyatlar Supabase + admin `CoinPackages`/`Pricing` sayfalarından yönetilir; mağazada fiyatı olmayan SKU vitrinde "satışta değil" olarak kilitlenir.
- **VIP:** `features/vip`, Worker `vip.ts`, Apple/Google abonelik webhook'ları, admin `Pricing`/`CoinPackages`/`CallPackageSales`.
- **Çekim / payout:** Ajans ve yayıncı banka profilleri (`partnerBanks`, `EarningsBankUsers`), `earnings`/`withdraw`, `payouts/status`; `/payouts/webhook` henüz 503.
- **HZURA Casino cüzdan köprüsü:** `/casino/hzura/wallet` HMAC callback; `cloudflare/src/hzura-wallet.ts`.
- **Güvenlik:** Ödeme webhook'ları imza doğrulamalı ve idempotent; sunucu tarafı `payments` tablosu tek doğruluk kaynağıdır. Kurucu/test hesapları metriklerden dışlanır.
- **Kripto ödeme rayı:** `docs/kripto-odeme-rayi-2026-12-25.md` ve App Store kripto inceleme playbook'u.

---

## 8. Admin / Yetki / Denetim Modeli

- **Mobil admin:** `src/config/admin.ts` UUID listesi; `src/app/admin/_layout.tsx` koruması; yeni modül `src/app/admin/<modul>/` + `ADMIN_MODULES` kaydı.
- **Web admin:** Supabase oturumu + `adminRpc`/`rpc.ts` sarmalayıcıları; sunucu tarafı yetki zorunlu.
- **Sunucu tarafı:** `security definer` admin RPC'leri, `profiles.role`, audit log tabloları, finansal işlemlerde değiştirilemezlik ve snapshot, RLS politikaları. Admin RPC sözleşmeleri ve izin kataloğu migration'larda tanımlıdır.
- **Ban merkezi:** manuel ban/askıya alma (`suspension_reason`, `suspended_until`), cihaz bazlı otomatik banlar, çağrı deseni otomatik banları, şikâyet karar akışı, ekran görüntüsü denemeleri kaydı.
- **Impersonation (destek amaçlı kullanıcı olarak görme):** Worker `/admin/impersonate/start|end`, mobil `features/impersonation`, `identitySwitch`.
- **Hesap silme:** `account_deletions` snapshot + Worker silinmiş avatar arşivi; admin `DeletedUsers`, `SelfDeletedUsers`.

---

## 9. Güvenlik ve Uyumluluk Özeti

- RLS tüm kullanıcı tablolarında; `profiles_private` ayrı tablo; cüzdan satırları için RLS (kullanıcı yalnız kendi bakiyesini görür, yazma yalnız RPC/`security definer`).
- İstemci tarafı admin/rol kontrolü sadece UX; asla yetki sınırı sayılmaz.
- Supabase JWT'siz Worker istekleri 401; medya yükleme/indirme imzalı veya JWT'li.
- Rate limit Worker içinde (`ratelimit.ts`); referral/activity uçlarında ayrı sınırlar.
- URL güvenliği (`url-safety.ts`), link önizleme (`link-preview.ts`), cihaz bütünlüğü (`integrity.ts`), güvenlik skorları, signup abuse fingerprint, çoklu hesap tespiti.
- Yasal: KVKK/GDPR kapsamında gizlilik, kullanım şartları, iade politikası, çocuk güvenliği ekranları (`app/src/app/legal/*`, `features/legal`); içerik onay snapshot'ları.
- 18+ içerik ve mağaza politikası: `docs/trust-safety-compliance-audit-2026-12-18.md`, `docs/google-play-eylem-plani-2026-12-25.md`, `docs/app-store-kripto-inceleme-playbooki-2026-12-25.md`.

---

## 10. Geliştirme, Doğrulama ve Yayın Akışları

### 10.1 Mobil
```bash
cd app
npx expo start          # geliştirme sunucusu (Metro http://localhost:8081)
npx expo install <paket> # SDK uyumlu paket
npx expo lint           # lint
npx tsc --noEmit        # tip kontrolü
```
- Expo Router dosya tabanlı yönlendirme: `src/app/` altındaki her dosya ekran, `_layout.tsx` navigatördür; ekran olmayan kod `components/`, `features/`, `hooks/` altında kalır.
- Yeni özellik: `src/features/<ozellik>/` (api, types, components) + `src/app/...` ekranı + UI için `src/components/ui` ve tema token'ları. Aynı işi yapan ikinci servis yazılmaz.
- Ağ çağrıları Worker için `mediaApiFetch` (`src/services/apiClient.ts`), hatalar `ApiError`; Supabase için mevcut doğrudan `supabase.rpc` / `from` desenleri.
- i18n: `tr.ts`'ye anahtar ekle → `npm run i18n:verify` / `i18n:test`; `npm run i18n:translate` çeviri üretimi için Worker `/ai/translate` kullanır.

### 10.2 Supabase migration doğrulama
1. Migration dosyasını yaz (mevcut canlı fonksiyon varsa `pg_get_functiondef`'i `.tmp/live_*.sql` olarak al).
2. PGlite harness ile çevrimdışı doğrula (`.tmp/star-check/...` veya `.scratch/...` desenleri; drift/fonksiyon imza onarımı ve `$n::tip` cast'leri).
3. Kullanıcıdan **açık onay** al.
4. Canlıya uygula: `node .tmp/apply-sql-file.mjs supabase/migrations/<dosya>.sql` (beklenen `201` + `[]`).
5. Uygulama sonrası doğrulama SQL'i çalıştır (`pg_get_functiondef`, sayımlar, migration satırı).

### 10.3 Admin / Agency
```bash
cd admin && npm run typecheck && npx vite build
cd agency && npm run typecheck   # varsa build
```

### 10.4 Özel test betikleri (`app/`)
`test:agency`, `test:links`, `test:live` — ajans, bağlantı ve canlı yayın mantığı için Node testleri.

---

## 11. Sık Karşılaşılan Tuzaklar ve Çözümler (Ders Kaydı)

- **Windows CRLF:** `pg_get_functiondef` çıktısı ve dosyalar CRLF olabilir; karşılaştırma/değiştirme öncesi `\r\n` → `\n` normalize et.
- **Fonksiyon tanımı sonu:** Canlı `pg_get_functiondef` çıktısında kapanış noktalı virgülü yoktur; migration'a eklenirken açılış `AS $function$` satırına değil kapanış `$function$` satırına eklenmelidir.
- **PGlite:** `$n` parametre tipi çıkarımı hatalı olabilir; `$n::uuid` / `$n::text` cast'leri kullan. Cron şeması stub'ı eklemeyi unutma; aynı stub'ı iki kez tanımlamak parametre adı hatası verir.
- **Hareketli dosyalar:** Aynı çalışma alanında başka bir süreç değişiklik yapabilir; düzenlemeden hemen önce bölgeyi yeniden oku.
- **Fastcoin:** `promo_enabled=false` iken karşılama/kampanya gitmez; manuel yanıt ve siparişler çalışır. Admin sohbetinde fastcoin satıcı mesajları `admin_get_chat_conversation` içinde sunucu tarafında gizlenir; satıcı ekibi konsolu (`admin_seller_thread`) filtrelenmemelidir. Mesajlar sayfasında fastcoin sohbeti yalnız kullanıcı yanıt verdiyse (`inboundCount > 0`) görünür.
- **Tek seferlik medya (view once):** Native `Modal` kullanılmaz (FLAG_SECURE/güvenli canvas delinebilir); aynı pencerede `absoluteFill` overlay + `expo-screen-capture` (`preventScreenCaptureAsync`, `addScreenshotListener`) kullanılır.
- **LiveKit:** İstemcide API secret yok; token yalnız kabul edilmiş `callId` için Worker'dan alınır. iOS'ta uzak video siyah kalma sorunu için `singlePeerConnection` davranışı not edilmişti.
- **Supabase realtime:** Kanal adları benzersiz topic olmalı (`realtimeTopic.ts`); aynı topic yeniden kullanımı çökme yaratır.
- **Expo/RN API:** Varsayımla yazma; SDK 58 dokümanına başvur. Native modül eklenince development build gerekir. `ios/`/`android/` elle düzenlenmez.
- **Paylaşım bağlantıları:** `sigochat.com` kullan; `litxtech.com` yalnız API/medya altyapısı içindir.
- **Ödeme metrikleri:** `visitor_events` analitik gürültüsünden arındırılmış olmasına rağmen metrik kaynağı değildir; `payments` tablosundan, kurucu test hesapları hariç hesaplanır.

---

## 12. Tek Bakışta Mimari

```
[Mobil Expo (app/)] ── Supabase Auth/DB/Realtime (RLS + RPC)
        │  JWT
        └──► Cloudflare Worker tire.litxtech.com
                ├─ R2 medya + kayıtlar + S3 proxy
                ├─ LiveKit token (birebir, canlı, sesli oda)
                ├─ Ödeme sağlayıcıları + webhook'lar (utopay/shopier/stripe/apple/google)
                ├─ AI (DeepSeek) + çeviri + link önizleme + harita
                ├─ Push (FCM/APNs) + integrity + platform health
                └─ Ajans/admin oturum & aksiyon uçları
[Admin Web (admin/)]  ── Supabase (admin RPC + RLS) + Worker admin uçları
[Agency Web (agency/)] ── Supabase (agency RPC) + Worker /agency/session/*
[sigochat.com (sigo-web/)] ── SEO + deep link + beacon + auth SSO başlatıcı
```

---

## DeepSeek Yönetim Asistanı (2027-01-02)

DeepSeek, yönetici hesabı için tüm uygulamaya hâkim kişisel yardımcıdır. Web panelinde **Yapay Zekâ → Asistan** ve **Eğitim / Hafıza** sekmeleri; mobil yönetim panelinde **DeepSeek Asistan** modülü (`/admin/ai`) olarak açılır.

### Yetenekler

- **Araç çağıran asistan (`POST /ai/chat`)**: Model yalnızca yöneticinin izinli olduğu Supabase RPC'lerini (kişi arama, kişi görünümü, kullanıcı raporu, sohbet listesi/mesajları, denetim kaydı, komuta rayları) araç olarak çağırır. Böylece "bu kullanıcı kimlerle ne konuştu, tüm hareketleri neler?" gibi sorulara canlı veriden yanıt verir. Sonuçlar 14 bin karakterle sınırlanır, gizli anahtar/parola alanları maskelenir.
- **Kalıcı eğitim / hafıza (`GET/PUT /ai/training`)**: Yöneticinin yazdığı talimatlar R2 `private/_system/ai-training.json` altında saklanır; tüm sohbet, yanıt önerisi ve görüşme analizlerine sistem talimatı olarak eklenir. Yazma `settings.manage`, okuma `dashboard.view` ister; `ai.training.update` denetim kaydı düşer. Güvenlik, izin ve onay kuralları her zaman eğitim notlarının üstündedir.
- **Onaylı işlemler**: Asistan `AI_ACTIONS` listesindeki işlemleri önerebilir (`admin_ban_user`, `admin_toggle_call_recording_user` dahil). İstemci RPC'yi izinli liste (`ADMIN_AI_ACTION_RPCS` / `AI_ACTION_RPCS`) dışına çıkarmaz; her işlem gerekçe (`p_reason`) ve açık onay ister, denetim kaydına yazılır.
- **Yanıt önerisi (`POST /ai/suggest-reply`)**: Destek talebi ve @sigo sohbetlerinde son mesajlara göre kullanıcının dilinde yanıt, Türkçe karşılığı, gerekçe, risk uyarıları ve en fazla 2 alternatif üretir. Model mesajı göndermez; mobil arayüz "AI yanıt önerisi" → incele/düzenle → **"Gönderelim mi?"** onayı akışını kullanır. Fastcoin kanalı da aynı uca `kind: 'fastcoin'` ile bağlanabilir.
- **Canlı görüşme kaydı analizi (`POST /admin/call-recordings/transcribe`)**: `calls.recordings.manage` ister. R2'deki kayıt dosyasını (en fazla 6 MB) Workers AI Whisper modelleriyle (`@cf/openai/whisper-large-v3-turbo`, `@cf/openai/whisper`) deşifre eder, DeepSeek ile algılanan dili, Türkçe ve İngilizce özeti, risk işaretlerini, yönetici önerisini ve her konuşma turunun orijinal / English / Türkçe karşılığını üretir. Sonuç R2 `private/_system/recording-transcripts/<recording_id>.json` altında önbelleğe alınır; `refresh: true` ile yeniden analiz edilir. Konuşmacı ayrımı yapılmaz, model konuşmacı uydurmamak üzere yönlendirilir. Web: Görüşme Kayıtları → kullanıcı görüşmeleri → **AI Analiz**; mobil: kullanıcı görüşmeleri → **AI analiz**. 6 MB üzeri kayıtlar `recording_too_large_for_transcription` döner; dosya yine İzle/İndir ile açılabilir.

### Dosyalar

- Worker: `cloudflare/src/index.ts` (`/ai/chat`, `/ai/training`, `/ai/suggest-reply`, `/admin/call-recordings/transcribe`, `AI_READ_TOOLS`, `ASSISTANT_APP_KNOWLEDGE`, `handleAiChat`, `handleRecordingTranscribe`).
- Web: `admin/src/pages/Ai.tsx` (chat + eğitim), `admin/src/lib/ai.ts`, `admin/src/pages/CallRecordings.tsx`, `admin/src/styles.css` (`.ai-shell`, `.ai-chat--clean`, `.ai-orb`).
- Mobil: `app/src/app/admin/ai.tsx`, `app/src/features/admin/aiAssistant.ts`, `app/src/features/admin/AiReplyAssistant.tsx`, `app/src/app/admin/call-recordings/[user_id].tsx`, `app/src/app/destek/ticket.tsx`, `app/src/app/destek/official.tsx`, `app/src/features/admin/modules.ts` (`ai-assistant` modülü).
- R2 özel nesneleri: `private/_system/ai-training.json`, `private/_system/recording-transcripts/*.json`.
