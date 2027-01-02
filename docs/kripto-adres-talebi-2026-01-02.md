# Kripto ödeme adresi talebi (toplu + tek tek) — 2026-01-02

İstenen: Admin panelinden seçilen kripto varlığı ve ağı için kullanıcılardan
ödeme adresi talep edilebilsin. Hedef kitle kadınlar, erkekler, tüm uygun
hesaplar veya tek tek seçilen kullanıcılar olabilsin. Talep açıldığında
kullanıcının ekranına kart düşsün; kullanıcı "Sonra" derse talep bildirimi
kalıcı olsun, bildirime tekrar dokunduğunda ilgili talep formu kendiliğinden
açılsın.

## 1. Ürün kuralları

| Konu | Kural |
| --- | --- |
| Varlık | `usdt`, `usdc` |
| Ağ | `tron` (TRC-20), `ethereum` (ERC-20), `polygon` (PoS) |
| Adres doğrulama | Sunucuda `is_valid_crypto_address`; seçilen ağın adres biçimiyle uyuşmayan adres reddedilir |
| İstenen alan | Yalnızca yerleşik `crypto_address` alanı (grup: `crypto` / "Ödeme adresi") |
| Maskeleme | Liste/geçmiş görünümünde adres `ilk6…son6` biçiminde maskelenir; ham değer yalnız detay RPC'sinde ve erişim denetim kaydıyla görünür |
| Dil | Kullanıcıya nötr "ödeme adresi / payout address" ifadesi kullanılır |
| Eşzamanlılık | Hedef kullanıcıda aynı türde (kripto) bekleyen talep varsa yeni talep açılmaz; toplu gönderimde bu hesaplar `skipped_pending` olarak raporlanır |
| Hedef kitle | `all` (tüm uygun hesaplar), `female`, `male`, `selected` (tek tek kullanıcı listesi) |
| Cinsiyet grupları | `discovery_gender()` → `female` (`female`, `trans_woman`), `male` (`male`, `trans_man`) |
| Uygunluk dışı | Satıcılar, resmi hesaplar, ajans kimlik/alt hesapları, pasif veya onboarding'i tamamlanmamış hesaplar |
| Tekrar açma | Reddetmeden `admin_reopen_info_request`; gönderilen adres korunur, form dolu açılır |
| Süre | 1–365 gün (veya süresiz); mesaj en fazla 600 karakter |

## 2. Kullanıcı tarafı davranış

1. Talep oluşturulduğunda mevcut bilgi talebi bildirimi gider. Push tetikleyicisi
   deep link'i `/info-requests?request=<id>` olarak üretir; mevcut altyapı bunu
   `/notifications` + `deep_link_v2` + `min_version` ile taşır, `PushBridge`
   `deep_link_v2`'yi önceliklendirir.
2. Kullanıcı uygulamadayken kök düzen (`app/src/app/_layout.tsx`) içindeki
   `InfoRequestCardHost` ekranın üstüne kart düşürür:
   - Başlık: yeni kripto talebi, gövde: varlık · ağ bilgisi,
   - "Adresi gir" → `/info-requests?request=<id>`,
   - "Sonra" → kart yalnızca bu oturum için kapanır
     (`userId:requestId:revision:updated_at` anahtarıyla).
   - Kart katmanı `zIndex 930`; duyuru (940) ve çevrimdışı arama kartı (950)
     üstünde kalır. `(auth)`, `call`, `live`, `story`, `agency`, `admin`
     bölümlerinde gösterilmez.
3. Bildirime (veya karta) tekrar dokunulduğunda `info-requests` ekranı
   `request` parametresiyle açılır; `useFocusEffect` ilgili talebi bulup formu
   otomatik açar. Kullanıcı adresi yazar, gönderir; gönderim mevcut
   `submit_info_request_response` akışından geçer.
4. Reddetme/iptal dışında kullanıcı "Sonra" dediğinde talep `pending` kalır;
   bildirim ve kart bir sonraki oturumda yeniden görünür.

Kullanıcı arayüzü i18n anahtarları (`infoRequests.kind.crypto`,
`infoRequests.group.crypto`, `infoRequests.invalidCryptoAddress`,
`infoRequests.cryptoNetworkHint`, `infoRequests.card.*`) `en`, `tr` ve 15
locale dosyasına eklendi.

## 3. Veritabanı tasarımı

Tek migration: `supabase/migrations/20270727000100_info_request_crypto.sql`

- `info_request_kind` enum'ına `crypto` eklendi.
- `admin_info_requests` tablosuna `crypto_asset` ve `crypto_network` kolonları
  + check kısıtları eklendi (mevcut `identity`/`bank` satırlarında `null`).
- `info_request_builtin_catalog` içine `crypto` türü ve `crypto_address` alanı
  eklendi; katalog, alan yönetimi, maskeleme, public satır, `my_info_requests`,
  bildirim, gönderim doğrulama ve `info_request_notify_created` fonksiyonları
  bu türe göre yenilendi.
- Yeni / güncellenen RPC'ler:
  - `admin_create_info_request(p_user_id, p_kind, p_fields, p_message,
    p_due_days, p_require_documents, p_crypto_asset, p_crypto_network)` —
    tek kullanıcıya talep.
  - `admin_info_request_audience_counts()` → `{total, female, male}` uygun
    hesap sayaçları.
  - `admin_info_request_target_search(p_search, p_limit)` → kullanıcı arama
    sonuçları; `pending` alanı yalnız bekleyen kripto taleplerini kontrol eder.
  - `admin_create_info_request_bulk(p_kind, p_fields, p_message, p_due_days,
    p_require_documents, p_crypto_asset, p_crypto_network, p_audience,
    p_gender, p_user_ids)` → `{ok, created, skipped_pending,
    skipped_missing, eligible, total}`. `p_audience` `all` veya `selected`;
    `p_gender` `all`/`female`/`male`; geçersiz kitle `invalid_audience`
    hatası verir.
- Yetkiler mevcut `users.info_requests.*` izinleriyle uyumlu; ACL revoke/grant
  ve göç kaydı (`schema_migrations` + `notify pgrst, 'reload schema'`) aynı
  dosyada.

Canlıya uygulanmadan önce paylaşılan fonksiyon tanımları canlı Supabase'den
dökülüp (`.scratch/live-info/`) fark kontrolü yapıldı; migration bu tanımların
üzerine uyumlu biçimde yazıldı.

## 4. Admin arayüzü

### Web admin (`admin/`)

- `admin/src/pages/InfoRequests.tsx` — tür filtresine "Kripto ödeme adresi"
  eklendi; başlık eylemleri "Toplu talep" (yeni birincil eylem),
  "Tek kişiye talep", "Alan kataloğu", "Liste PDF", "Yenile".
- `admin/src/components/InfoRequestCampaignModal.tsx` — toplu talep gönderimi:
  tür seçimi (varsayılan kripto), varlık/ağ seçimi, alıcı kitlesi
  (tümü/kadınlar/erkekler/tek tek + sayaçlar), tek tek seçimde en az 2 karakter
  arama, avatar/isim/ülke/cinsiyet bilgisi ve "bekleyen kripto talebi var"
  uyarısıyla devre dışı satırlar, seçilen chip'ler, mesaj (600), süre
  (1–365 + 3/7/14/30 çipleri), onay adımı, sonuç özeti (yeni talep, zaten
  bekleyen, hesap bulunamadı, ulaşılan kayıt) ve "Yeni talep gönder".
- `admin/src/components/InfoRequests.tsx` — tek kişilik talep modalına kripto
  varlık/ağ çipleri, koşullu kripto açıklaması, detayda maskeli adres satırı,
  listede varlık · ağ alt etiketi.
- `admin/src/lib/infoRequests.ts` — türler, sabitler, RPC sarmalayıcıları;
  `createInfoRequestBulk` kitle/cinsiyet normalizasyonu.
- `admin/src/components/InfoFieldCatalog.tsx`,
  `admin/src/components/UserInfoDeclarationsCard.tsx`,
  `admin/src/lib/rpc.ts` — kripto grubu ve hata metni uyumu.

### Mobil uygulama içi admin (`app/src/features/admin`, `app/src/app/admin`)

- `app/src/app/admin/info-requests.tsx` — ayrı "Kripto / Bilgi Talepleri"
  ekranı: sayaçlar, varlık/ağ, kitle seçimi, tek tek arama + seçim, not/süre,
  onay sayfası ve sonuç özeti.
- `app/src/features/admin/modules.ts` — modül kaydı
  ("Kripto Adres Talepleri", `/admin/info-requests`,
  `users.info_requests.manage`) ve "people" bölümüne yerleşim.
- `app/src/features/admin/infoRequests.ts` — mobil admin API tipleri ve
  `fetchInfoRequestAudience`, `searchInfoRequestTargets`,
  `createInfoRequestBulk`, `createInfoRequest` kripto parametreleri.
- `app/src/features/admin/InfoRequestQuickActions.tsx` — kullanıcı detayındaki
  kısayol olarak "Kripto adresi iste" (varlık/ağ + not + süre).
- `app/src/features/admin/InfoRequestsPanel.tsx` — kullanıcı sekmesindeki
  talep oluşturma sayfasına kripto desteği.
- `app/src/features/admin/AdminProfilePanel.tsx` — profil paneli hızlı talep
  formuna kripto türü.
- `app/src/features/admin/InfoFieldCatalogSheet.tsx` — alan kataloğunda
  `crypto` türü ve grubu.
- `app/src/app/admin/users/[id].tsx` — hızlı eylem sırası
  `['crypto','bank','identity']`.

## 5. Dosyalar (özet)

- `supabase/migrations/20270727000100_info_request_crypto.sql` (yeni)
- `.tmp/star-check/info-crypto-check.mjs` (çevrimdışı PGlite doğrulama)
- `.tmp/add-info-crypto-i18n.mjs` (i18n anahtar ekleme betiği)
- `app/src/features/infoRequests/api.ts`, `crypto.ts` (yeni),
  `InfoRequestCardHost.tsx` (yeni)
- `app/src/app/_layout.tsx`, `app/src/app/info-requests.tsx`
- `app/src/i18n/en.ts`, `tr.ts` + 15 locale dosyası
- Yukarıdaki admin dosyaları (web + mobil)

## 6. Doğrulama

- PGlite çevrimdışı migration testi (`node .tmp/star-check/info-crypto-check.mjs`):
  **89 passed, 0 failed** — enum/kolonlar, katalog, tek talep, bildirim,
  push deep link (`deep_link_v2`), adres doğrulama + ağ uyumu, maskeleme,
  tekrar açma, kitle sayaçları, hedef arama, toplu gönderim (kadın/erkek/
  tümü/tek tek), hata kodları, yetki kontrolleri ve identity/bank regresyonu.
- `admin/`: `npm run typecheck` temiz (exit 0).
- `app/`: `npx tsc --noEmit` temiz; değişen dosyalarda `npx eslint` temiz.
- `app/`: `npm run i18n:test` **61/61**. `npm run i18n:verify` mevcut
  (bu özellikten bağımsız) eksik çeviri ve sabit metin uyarılarını raporluyor;
  eklenen yeni anahtarlar 17 dil dosyasında mevcut.

## 7. Canlıya alma durumu

- Migration **canlıya uygulandı** (`20270727000100_info_request_crypto`;
  göç kaydı ve `crypto_asset`/`crypto_network` kolonları canlıda doğrulandı).
- Web admin **yayınlandı** (`admin.sigochat.com`); mobil taraftaki JS
  değişiklikleri için OTA/release paketi **yapılmadı** (projede EAS Update
  yapılandırması yok; native build kullanıcı tarafından alınır).
- Canlıda doğrulama için yönetici hesabıyla `admin.sigochat.com` üzerinden
  kripto talebi gönderip kullanıcı ekranında kart/bildirim akışını test et.
