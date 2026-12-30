# SigoChat Global Agency Network — Mevcut Durum Analizi ve Faz Durumu

Tarih: 2026-12-25
Kapsam: `SIGOCHAT GLOBAL AGENCY NETWORK — MASTER DEVELOPMENT PROMPT` (bölüm 1–31)
Kural: Mevcut ajans altyapısı korunur; ikinci bir ajans sistemi kurulmaz; komisyon oranları (`%20` kullanıcı edinme, `%20` creator revenue, `%60` creator payı) izinsiz değiştirilmez.

---

## 1. Mevcut sistem envanteri (dokunulmadan korunan altyapı)

| Katman | Mevcut durum |
|---|---|
| Şema | 24+ ajans tablosu: ajanslar, üyeler, creator üyelikleri, davetler, kodlar, atıflar, komisyon planları, komisyon defteri, cüzdanlar, cüzdan hareketleri, ödeme talepleri, ödeme hesapları, anlaşmalar, kampanyalar, bildirimler, denetim kayıtları, doğrulama belgeleri, `agency_settings` vb. |
| Komisyon motoru | `agency_create_creator_commission`, plan tabanlı hesaplama (`net_after_platform` varsayılanı, 2000 bps = %20), mükerrer komisyon engeli (tek kayıt), `agency_commission_ledger` immutable finansal kayıt. |
| Tetikleyiciler | `earnings_ledger` → `agency_earnings_release_qualified` / `agency_live_earnings_release_sync` / yeni `agency_live_on_earning` + `agency_live_on_earning_release`; `earnings_releases` tabanlı release akışı; çağrı (`calls`) değişiminden canlı oturum türetimi. |
| Cüzdan & ödeme | Ajans cüzdanı (çoklu para birimi), payout talepleri, banka hesabı doğrulama, hold/available/pending muhasebesi. |
| RLS & RBAC | Ajans tabloları RPC-only; `agency_require_member`, roller: owner/admin/manager/representative/finance/viewer; admin `admin_require`. |
| Mobil ajans paneli | 18 ekran dosyası: index, apply, status, dashboard, team, creators, codes, campaigns, performance, live, earnings, wallet, ledger, payouts, settings, agreements, notifications, creator, verification. |
| Admin paneli | Mobil admin + web admin (finance, earnings, settings, announcements, moderation vb.). |
| Doğrulama akışı | `20270228450000_agency_verification_flow.sql`; net-matrah onarımı `20270228440000_agency_net_basis.sql`; atıf backfill `20270228460000_agency_backfill_attribution.sql`; release cron `20270228470000_agency_earnings_release_cron.sql`. |
| Web partner başvuruları | `partner_applications` + `submit_partner_application` (service_role), 6 program (`20270228480000_partner_program_global_agency.sql` ile country_manager/investor eklendi). |

---

## 2. Prompt bölümlerinin eşlemesi

| Prompt başlığı | Durum | Not |
|---|---|---|
| Mevcut analiz (Bölüm 1) | **Tamam (bu belge)** | Kod + migration + PGlite ile doğrulandı. |
| 16 sayfalık çok dilli SEO sitesi, DB ülke/şehir sayfaları, 14 dil | **Kısmi — ajans kümesi tamam + canlı** | Sitede 8.600 indekslenebilir sayfa var; ajans lokasyon kümesi (81 il + 98 ülke, 8 dil) `agency-local.mjs` ile üretildi ve `sitemaps/agency-local.xml`'e bağlandı. **Canlı (2026-12-25 deploy):** Worker `864cf1d6-d716-42b5-a717-56430754159b`; destek bandı, il/ülke üret sayfaları, şehir/ülke çapraz bağlantıları ve 179 URL'li `agency-local.xml` yayında; `http-smoke` canlı 29,531 kontrol geçti, IndexNow 8.608 URL gönderdi. Ajans dışı fazlar (dizin, `/agency/:slug`) ayrı. |
| Hesapsız public ajans başvurusu + e-posta OTP + Agency ID + DRAFT..CLOSED + güvenli aktivasyon linki | **Kısmi** | `partner_applications` + web formu mevcut; OTP, Agency ID, genişletilmiş durum kümesi, tek kullanımlık/hash'li aktivasyon bağlantısı yok. |
| Promoter seviyesi | **Yapılmadı** | Mevcut rollerde `representative` var; promoter kariyer seviyesi yok. |
| Public `/agency/:slug` + global ajans dizini | **Yapılmadı** | Slug kolonu/rota yok. |
| **Gerçek zamanlı canlı creator takibi (Faz 6)** | **Tamamlandı (DB + RPC + mobil)** | `20270228840000_agency_live_creator_tracking.sql` + `app/src/app/agency/live.tsx`. Ayrıntı §3. |
| Canlı hedef yapılandırması (ülke/ajans/creator/global) + hedef bildirimleri | **Backend tamam, admin UI yok** | `agency_live_goals`, `admin_live_goals`, `admin_upsert_live_goal`, `admin_set_live_goal_defaults`; mobil admin ekranı eklenmedi. |
| Creator bazlı doğrulanmış kazanç kırılımı | **Tamam** | `agency_creator_earnings_breakdown` (yalnız `earnings_ledger` doğrulanmış kayıtlar) + mobil "Kırılım" paneli. |
| Ajans paneli (web, premium light/dark, tarih filtreli dashboard, finance USD, marketing center, support center, QR, ayrılma/kapanış akışları) | **Kısmi — web portalı yerelde hazır** | `agency/` bağımsız web portalı, 21 ekran: Login/Signup/Forgot/Reset/VerifyOtp/Onboarding, Overview, Creators, Live, Performance, Earnings, Wallet, Payouts, Team, Codes, Campaigns, Agreements, Contact (support), Notifications, Verification, Settings; light/dark tema. Destek e-posta taslağı üst barda ve Contact sayfasında. QR, creator katılım/onay/özel anlaşma akışları ve ayrılma/kapanış yok; portal deploy edilmedi. |
| Country Manager rolü | **Yapılmadı** | Yeni rol + RLS + komisyon planı gerektirir; mevcut komisyon oranlarına dokunulmadan ayrı faz. |
| Super Admin (SEO/analytics, canlı hedef yönetimi UI) | **Kısmi** | Canlı hedef RPC'leri hazır; admin ekranı ve SEO/analytics yok. |
| 25 kabul testi + faz raporları | **Kısmi** | Kanıt: 169 PGlite assertion, 1815 contract check, typecheck, lint, i18n testleri. Uçtan uca cihaz/canlı ortam kabul testleri yapılmadı (canlı DB erişimi yok). |

---

## 3. Bu oturumda tamamlanan: Faz 6 — Canlı Yayın Takibi

### 3.1 Veritabanı (`supabase/migrations/20270228840000_agency_live_creator_tracking.sql`)

Ek-yönlü (additive) migration; mevcut satır, oran ve para tabloları değiştirilmez.

- `agency_settings`: `live_daily_target_seconds` (7200), `live_weekly_target_seconds` (43200), `live_monthly_target_seconds` (180000) varsayılanları (60..2592000 sn).
- Tablolar (RPC-only, `revoke all` + yalnız `service_role` grant):
  - `agency_live_sessions`: kaynak (`call` vb.) başına `unique (creator_user_id, source_type, source_id)` ve creator başına tek açık oturum (partial unique). `ended` ise `ended_at` zorunlu.
  - `agency_live_daily`: `(creator_user_id, agency_id, day)` PK; UTC gün bazlı saniye.
  - `agency_live_goals`: kapsam `creator/agency/country/global`, dönem `daily/weekly/monthly`; kapsam+dönem başına tek aktif hedef; hedef 60..2592000 sn; `effective_from` sonrası geçerli.
  - `agency_live_events`: 14 olay tipi (`creator_live_started/paused/resumed/ended`, `video_call_started/ended`, `gift_sent`, `creator_earning_created/settled`, `creator_goal_completed/missed`, `user_registered`, `user_first_purchase`, `agency_attribution_created`); `idempotency_key` unique; `BEFORE UPDATE` tetikleyicisi ile **immutable** (`immutable_event_log`, 55000).
  - `agency_live_feed`: bigint identity; 6 feed tipi; RLS `agency_live_feed_select_member` → `agency_live_feed_can_read(agency_id)` (aktif üye, roller: owner/admin/manager/finance/viewer). `supabase_realtime` publication'a eklendi.
- Fonksiyonlar: `agency_live_utc_day`, `agency_live_overlap_seconds`, `agency_live_target_seconds` (creator → ajans → ülke → global önceliği), `agency_live_record_event`, `agency_live_accrue_daily` (UTC gün sınırında böler, segment başına 24 sa sınırı), `agency_live_check_goal_day` (hedef tamam/kaçırıldı + bildirim + feed), `agency_live_ingest_event`, `agency_live_heartbeat`, `agency_live_expire_stale` (varsayılan 300 sn kalp atışı yokluğu; creator başına 4 sa sert üst sınır), `agency_live_evaluate_missed_goals`.
- Sunucu güveni: canlı süre istemci zamanından değil, `calls.billing_started_at` ve `coalesce(billing_last_verified_at, billing_started_at) + 30 sn` üst sınırından türetilir (`agency_live_on_call_change` tetikleyicisi, hata durumunda çağrı akışını bozmaz). Kazanç olayları `earnings_ledger` INSERT ve `earnings_releases` INSERT tetikleyicilerinden gelir.
- Cron: `agency_live_expire_stale` her 5 dakikada; `agency_live_missed_goals` her gün 00:10 UTC.
- RPC'ler:
  - `agency_live_monitor(p_agency_id, p_from, p_to, p_status, p_search, p_limit=50, p_offset=0)`: STABLE; roller owner/admin/manager/finance/viewer; `invalid_range`, `range_too_large` (>366 gün), `agency_not_found` (P0002); ajansın **tüm** creator özeti + `filtered_total` + sayfalı creator listesi (durum, canlı süre, günlük/haftalık/aylık hedef ve tamamlanma, doğrulanmış net ve ajans payı). `p_status` yalnız görüntülenen duruma (`display_status`) göre birebir filtreler.
  - `agency_creator_earnings_breakdown(p_agency_id, p_creator_user_id, p_from, p_to)`: 30 gün varsayılan; `earnings_ledger` entry_type kırılımı (gross/platform komisyon/net/pending/available/paid/reversed), toplamlar, fiyatlanmamış kayıt sayısı, `agency_commission_ledger` (creator_revenue, rejected hariç) toplamı, `note: 'verified_ledger_only'`.
  - Admin: `admin_live_goals`, `admin_upsert_live_goal`, `admin_set_live_goal_defaults` (audit + rol doğrulaması).
- Migration kaydı: `('20270228840000','agency_live_creator_tracking')`.

### 3.2 Mobil

- `app/src/app/agency/live.tsx` (yeni ekran): tarih ön ayarları (Bugün/Dün/7g/30g/Bu ay/Geçen ay, UTC gün), durum çipleri, üretici arama (450 ms gecikmeli), sunucu doğrulamalı özet kartları, creator kartları (canlı sayaç, günlük hedef çubuğu, kalan/hedef üstü, hafta/ay/aralık süreleri, doğrulanmış net ve ajans payı, son hareket/yayın/görülme), "Kırılım" paneli, sayfalama ("Daha fazla yükle").
- Gerçek zamanlılık: `agency_live_feed` INSERT dinleyicisi (`filter: agency_id=eq.<id>`, `realtimeTopic` ile benzersiz konu), 1200 ms debounce ile tek yenileme, 5 sn'de yeniden bağlanma, bağlantı durumu göstergesi; ek odaktayken 30 sn yedek tazeleme ve uygulama öne gelince yenileme. Sunucu `server_time` gösterilir.
- `app/src/app/agency/dashboard.tsx`: "Canlı yayın izleme" kısayolu (`/agency/live`).
- `app/src/features/agency/api.ts`: `fetchAgencyLiveMonitor`, `fetchAgencyCreatorEarningsBreakdown`; hata anahtarları (`invalid_range`, `range_too_large`, `agency_not_found`, `creator_not_found`).
- `types.ts`, `labels.ts` (LIVE_STATUS/GOAL/SOURCE eşlemeleri), `format.ts` (`durationClock`, `completionPercent`).
- i18n: `agency.live.*` 76 anahtar; `en.ts`, `tr.ts` ve 15 dil dosyasının tamamına açık çeviri eklendi (script/placeholder doğrulaması temiz).
- `app/scripts/test-agency-contract.cjs`: yeni migration, `live.tsx` ve `verification.tsx` ekran listesine eklendi.

---

## 4. Güvenlik değerlendirmesi

- Yeni tablolara `authenticated/anon` doğrudan erişimi yok; tüm okuma/yazma SECURITY DEFINER RPC'ler ve `service_role` üzerinden. `agency_live_feed` yalnız SELECT RLS ile üyelere açık, Realtime bu RLS'e tabi.
- Her RPC ajans üyeliğini ve rolü yeniden doğrular; ajans dışı creator verisi döndürülmez (`agency_creator_memberships` + `agency_id` filtresi).
- İdempotency: olaylar `idempotency_key` unique; oturumlar kaynak başına unique; tek açık oturum kısıtı. Olay defteri UPDATE'e kapalı (trigger).
- Süre güveni: istemci kalp atışı yalnız tazelik göstergesi; süre sunucu çağrı doğrulama zamanından türetilir, 30 sn doğrulama tamponu + 4 sa üst sınır; kopan çağrılar `agency_live_expire_stale` ile kapatılır, süresiz açık oturum kalmaz.
- Finansal değişmezlik: yeni migration hiçbir mevcut defter satırını güncellemez/silmez; kazanç kırılımı yalnız `earnings_ledger` ve `agency_commission_ledger` doğrulanmış kayıtlarını okur; ajans komisyonu tek kayıttır (mükerrer komisyon testi K bölümünde doğrulandı).
- Service role anahtarı istemcide yok; mobil yalnız `authenticated` RPC çağırır.

---

## 5. Test ve doğrulama sonuçları (bu oturum)

| Kontrol | Sonuç |
|---|---|
| PGlite offline migration harness (`node .tmp/star-check/agency-live-tracking-check.mjs`) | **169 passed, 0 failed** (EXIT=0) |
| `npm --prefix app run typecheck` | Başarılı (0 hata) |
| `npx eslint src/app/agency src/features/agency` | 0 hata; 1 önceden var olan uyarı (`apply.tsx` kullanılmayan `useFeature`) |
| `npm --prefix app run test:agency` | **1815 checks passed** |
| `npm --prefix app run i18n:test` | **61 passed, 0 failed** |
| `npm --prefix app run i18n:verify` | `agency.live.*` için hata yok (placeholder 0, script 0). Önceden var olan hatalar sürüyor: 15 dilde 33 eksik anahtar (`frames.detail.*`, `update.*`, `campaignWeb.*`, `settings.rateStore*`, `wallet.purchaseHelpCta`, `campaign.tag/webTitle`), `discover.*` dinamik anahtarlar, 4898 sabit Türkçe metin. |

---

## 6. Çalışmayan / canlıya uygulanmayanlar (dürüst sınırlar)

1. **Migration canlı veritabanına uygulanmadı.** Bu makinede `SUPA_DB_URL` tanımlı değil; doğrulama yalnız offline embedded PGlite iledir. Canlıya uygulama ve PostgREST şema yenilemesi yapılmalıdır.
2. **Cihazda/emülatörde uçtan uca test yapılmadı.** Yeni ekranın gerçek Realtime aboneliği ve RLS davranışı canlı Supabase üzerinde denenmedi.
3. **Sigo'da grup canlı yayını yoktur.** "Canlı" = 1:1 görüntülü/sesli arama; süre `calls` üzerinden doğrulanır.
4. **Hediye gelirleri nakit kazanç olarak bölünemez.** `earnings_ledger` doğrulanmış kayıtları yalnız `call_earning`, `adjustment`, `reversal` tiplerini içerir; `gift_sent` olayı izlenir ama defterde doğrulanmış hediye nakit kaydı olmadığından nakit olarak gösterilmez.
5. **Admin canlı hedef ekranı yok.** RPC'ler hazırdır; mobil admin UI bağlanmadı.
6. **`finance_settings.commission_rate_bps` offline harness'te null** olduğundan `%60` creator payı PGlite'da assert edilemedi; canlı ayar değiştirilmedi.
7. Aşağıdaki prompt bölümleri henüz uygulanmadı: SEO sitesi/DB sayfaları, OTP'li public başvuru + Agency ID + aktivasyon linki, promoter seviyesi, `/agency/:slug` + dizin, web ajans paneli (light/dark), Marketing Center, Support Center, QR, creator katılım/onay/özel anlaşma akışı, ajans ayrılma/kapanış, Country Manager rolü, Super Admin SEO/analytics paneli, 25 uçtan uca kabul testi.
8. Önceden var olan i18n eksikleri (33 anahtar) bu fazın kapsamı dışında bırakıldı; mevcut çalışan ekranlar bozulmadı.

---

## 7. Bu oturumda tamamlandı: ajans SEO'su + `support@litxtech.com` iletişim katmanı

Denetim sonucunda iki gerçek eksik bulundu ve kapatıldı: ajans kümesi dışarıdan
**hiç inbound link almıyordu** (medyan 7, hepsi kendi içinden) ve hiçbir ajans
yüzeyinde **görünür bir iletişim aksiyonu** yoktu.

- **Destek bandı** (`agency-copy.mjs` → `SUPPORT_EMAIL`, `AGENCY_CONTACT_UI`,
  `supportMailto()`; `render.mjs` → `agencyContactBand()`): 17 dilde
  `support@litxtech.com` adresine tek tıkla önceden dolu taslak açan primary buton,
  düz adres tekrarı ve support sayfası bağlantısı. Lokasyon sayfalarında yer adı
  subject'e taşınır (`Sigo Ajans Programı hakkında soru — İstanbul`), gelenposta
  kendiliğinden yönlendirilir. Yer adında kesme işareti olan dillerde (ör.
  `/fr/programme-agences/cote-divoire/`) HTML entity kaçışı testte gözetilir.
- **Yüzey kapsamı (ölçülen):** 216 ajans sayfasının tamamında
  `id="agency-contact"` + `class="btn btn--primary" href="mailto:support@litxtech.com…"
  + düz adres bandı var; placeholder/`{}` sızıntısı 0, Türkçe harf sızıntısı 0.
  Kapsam: 179 lokasyon + 17 hub + başvuru sayfaları + ajans rehber yazıları.
  `/en/blog/` gibi ajans dışı sayfalarda band **yok** (doğrulandı).
- **Kümeler arası otorite** (`agency-local.mjs` → `agencyPathForPlace`,
  `agencyLinkForCity`, `agencyLinkForCountry`; `render.mjs` → `AGENCY_LABELS`
  dışa aktarıldı): şehir sayfaları kendi il/ülke ajans sayfasına, ülke sayfaları
  kendi ajans sayfasına coğra eşleşen anchor ile bağlanır. Ölçülen: **656/831
  şehir** ve **125/125 ülke** sayfasında pill render ediliyor; kalan 175 şehir,
  dilinde ajans lokasyon sayfası olmayan 9 hub-only locale (+ TR'deki Almanya
  şehirleri) yüzünden hedefsiz. Tüm hedefler `resolvePath` ile çözülüyor, kırık
  link 0.
- **Tıklama (CTR) işi:** TR + EN ajans hub title/description yeniden yazıldı
  (61/159 ve 63/141 karakter, limitler dahilinde); 81 il için 3 başlık varyantı
  `görüntülü ajans / ajans para / ajans programı` niyetlerini kapsayacak şekilde
  güncellendi.
- **Statik sayfalar:** `public/legal/agency.html` EN + TR tek tık mail butonları;
  `public/llms.txt` ajans lokasyon kümesi bölümü + `agency-local.xml` sitemap
  kaydı + sayfa toplamı 8.600 olarak düzeltildi.
- **Portal:** `agency/src/components/Shell.tsx` üst barına mail aksiyonu
  (ajans adı/no, giriş e-postası, sayfa; şifre/banka bilgisi yazılmaması uyarısı),
  `Contact.tsx`'e kategori+mesajdan üretilen "E-posta ile gönder" butonu,
  `styles.css`'e `.topbar-support` kuralları.
- **Yapısal karar:** migration yok, `build-css.mjs` çalıştırılmadı,
  `ASSET_VERSION` değişmedi (`20261223b`) — yalnız mevcut class'lar kullanıldı.
  Mobil uygulama bilinçli olarak değiştirilmedi (ajans paneli zaten izlenen
  `contact_requests` üretiyor; mailto satırı 17 dilde yeni i18n anahtarı gerektirirdi).

### 7.1 Bu fazın gerçek gate çıktıları

| Kontrol | Sonuç |
|---|---|
| `node src/seo/test.mjs` | **2,723,840 checks passed** (8.600 indekslenebilir sayfa, 8.583 sitemap URL'i, 13 çocuk sitemap) |
| `node tools/worker-routing-check.mjs` | **213 checks passed** (7 yeni ajans bandı/çapraz link beklentisi dahil) |
| `node tools/cta-pilot-check.mjs` | **1,431 checks passed** (18 tipte 341 sayfa örneği) |
| `npm --prefix app run test:agency` | **1,948 checks passed** |
| `agency`: `npm run typecheck` | temiz (0 hata) |
| `agency`: `npm run test:contract` | **passed=572 failed=0** (46 RPC, 205 CSS belirteci, 41 kaynak dosya) |
| Final lokalizasyon/link taraması | 1.172 yüzey; band 216, buton 216, sızıntı 0, kırık çapraz link 0 |
| **Deploy** `npx wrangler deploy --config wrangler.sigo.toml` | Success — Worker version `864cf1d6-d716-42b5-a717-56430754159b`, `sigochat.com` + `www.sigochat.com` custom domain, 2 yeni statik asset (`/legal/agency.html`, `/llms.txt`) |
| `node tools/http-smoke.mjs` (canlı) | **29,531 checks passed** — ajans bandı, mail butonu, şehir/ülke pill'leri, 179 URL'li `agency-local.xml`, sitemap index kaydı, `llms.txt` 8.600, `/en/blog/`'da band yok |
| `node tools/indexnow.mjs` (canlı) | **8,608 URL** → `api.indexnow.org` 200, `bing.com` 200, `yandex.com` 200 |

---

## 8. Bu fazın canlı durumu ve dürüst sınırları

1. **SEO sitesi canlıya alındı (bu oturumda, 2026-12-25).**
   `npx wrangler deploy --config wrangler.sigo.toml` → Worker version
   `864cf1d6-d716-42b5-a717-56430754159b`; `sigochat.com` + `www.sigochat.com`. Canlı
   doğrulama: `node tools/http-smoke.mjs` **29,531 kontrol geçti** — il/ülke/hub/
   başvuru/rehber sayfalarında `id="agency-contact"` + `support@litxtech.com` butonu,
   şehir/ülke ajans pill'leri, 179 URL'li `sitemaps/agency-local.xml`, sitemap index
   kaydı, `llms.txt` 8.600; `/en/blog/`da band yok (beklenen). IndexNow **8.608 URL**
   gönderdi: indexnow.org / bing.com / yandex.com hepsi 200.
2. **Ajans web portalı (`agency/`) deploy edilmedi.** DNS ve
   `20270228850000_agency_portal.sql` uygulaması bekliyor; bu yayın yalnız `sigo-web`
   Worker'ını kapsadı. Canlı `mailto` davranışı e-posta istemcisine bağlıdır, tarayıcıdan
   otomatik test edilemez — bağlantı ve konu satırı HTML üzerinden doğrulandı.
3. **Başvuru hunisi 3 dilde yerelleştirilmiş durumda:** `type:'apply'` +
   `program:'agency'` sayfaları 3 dilde yayında, diğer locale'ler
   `/en/apply/agency/`'ye 301 gidiyor. Hub 17 dilde, lokasyon sayfaları 8 dilde.
4. **9 locale hub-only** (fil, hi, id, ja, ko, ms, th, zh, fa): o dillerde il/ülke
   ajans sayfası yok; bu faz onları uydurma veriyle doldurmak yerine başvuru ve
   iletişim aksiyonuna bağladı.
5. **Ülke adı dil bilgisi:** pill anchor'ları ve mevcut 125 ülke sayfasının sesi
   site genelindeki kuralı izler (belirli article/hâl farkları). Yalnız ajans
   kümesini değiştirmek site genelinde tutarsızlık yaratacağı için bilinçli olarak
   dokunulmadı; bu bir bilinen kısıt, hata değil.
6. **Tıklama/başvuru sayısı iddia edilmiyor.** Henüz canlıda olmayan yüzeyler için
   görüntülenme, tıklama veya başvuru rakamı uydurulmadı; ölçüm deploy + Search
   Console verisinden sonra yapılabilir.
