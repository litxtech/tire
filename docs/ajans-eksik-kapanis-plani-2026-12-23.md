# Ajans Sistemi — Eksik Kapanış Planı (Aşama 1 + Aşama 2)

> **2026-12-26 güncellemesi:** Plandaki ajans doğrulama maddesi sonraki işte **tamamen kaldırıldı**:
> belge/kimlik/banka onayı ve yöneticinin bilgi istemesi yok; yönetici onayı ajansı doğrudan
`verified` doğurur ve ajans panelinde talep düğmesi/ekranı da kaldırıldı. Aşağıdaki
> doğrulama ve ödeme profili maddeleri bugünkü durumu değil, o günki kapanış planını anlatır.
> Ayrıntı: `docs/ajans-dogrulama-akisi-2026-12-23.md` başındaki geçersizlik notu ve
> `supabase/migrations/20270228930000_agency_verification_auto.sql`.

**Tarih:** 23 Aralık 2026 · **Kaynak:** `ajans-programi-analiz-2026-12-23.md` + canlı Supabase (`jcgrzizdcnelaitenczl`) doğrulaması + kod taraması

## Madde durumu (güncel — 23 Aralık akşamı)

| Madde | Durum |
| --- | --- |
| 1) Ajans kodu bağlama → kayıt/oturum akışı | Bitti (istemci + RPC, migration gerekmedi) |
| 2) Referansla gelen kullanıcının atıf tablosuna düşmesi | **Bitti.** Geri doldurma RPC'si canlıya alındı (20270228460000). Canlı kuru koşu: `scanned 0` — bugün doldurulacak kayıt yok (hiçbir `user_acquisition` satırında ajans kodu yok); mekanizma bundan sonra gelen kodlar için devrede. |
| 3) Referans linkleri + panelde kopyalanabilir paylaşım | **Bitti.** Kod operasyonları yapıldı: honey `AG149AD463` tekrar active + süresi kaldırıldı, comfort zone `AGC9D472C7`, Toprak `AG6916002A` üretildi. Bu sırada Toprak'ın **hiç üyesi olmadığı** görüldü; sahip ortaklığı + anlaşma satırı onarıldı. |
| 4) Doğrulama + ödeme profili akışı | Bitti ve **canlıya uygulandı** (20270228450000) · Web yönetici paneli **yayında** (admin.sigochat.com), mobil Android derlemesi EAS'ta. |
| 5) `revenue_basis` brüt/net tutarsızlığı | Bitti ve **canlıya uygulandı** (20270228440000) |
| 6) `earnings_releases` → `creator_revenue` doğrulaması | **Bitti.** `earnings_hold_hours` boş değilmiş: **72**. Yeni cron işi `earnings_release` (`*/30 * * * *`, 20270228470000) canlıda. İlk çalıştırma: 5 kullanıcı / 30 satır / 4,01 USD çekilebilir oldu, ikinci çalıştırma 0 (idempotent), ajans komisyon defteri 0 (etkin yayıncı ortaklığı yok). |
| 7) Uçtan uca test | Offline yeşil (`agency-check` 69/69, `agency-net-basis-check` 79/79, `agency-verification-check` 75/75, `agency-backfill-check` 27/27). Canlıda para üretmeyen kısım doğrulandı (kazanç salımı + ajans kod/üyelik işlemleri). **Kalan:** gerçek bir QA hesabıyla `agency_apply_code` atfı ve panel ekranlarının gerçek cihazda denenmesi. |

## 0. Kural seti (bu plandan sapmaz)

- 24 ajans tablosu, komisyon motoru, tetikleyiciler, cüzdan, payout akışı, RLS politikaları, audit log ve 12 sekmeli ajans paneli **korunur**. Yeni tablo/sütun yalnızca **eklenir** (additive), hiçbir nesne silinmez veya yeniden yazılmaz.
- Mağazalardaki 1.2.0 (Play + App Store) çalışmaya devam eder: mevcut RPC imzaları değişmez, istemci değişiklikleri yalnızca yeni build/OTA ile gider, eski istemci yeni davranışa bağımlı değildir.
- **%20 acquisition / %20 creator_revenue planlarına dokunulmaz.** Oran veya matrah değişikliği, finansal etki analizi + onay olmadan canlıya uygulanmaz.
- Gerçek olmayan finansal kayıt üretilmez. Para matematiği offline Postgres (PGlite) zincirinde test edilir; canlıda sahte sipariş/komisyon/payout açılmaz.
- Her canlı SQL değişikliği önce DDL olarak gösterilir, onay sonrası `supabase/migrations` dosyası + `schema_migrations` kaydıyla uygulanır.

## 1. Rapordan düzeltilen üç nokta (kod/veri doğrulaması)

| Rapor demişti | Doğru durum |
| --- | --- |
| `agency_apply_code`'u hiçbir ekran çağırmıyor | **Bir çağıran var:** `app/src/app/agency/index.tsx:121` (ajans merkezinde elle kod girme). Otomatik bağlantı/atıf akışı yok; bu yüzden pratikte hâlâ 0 atıf var. |
| Worker günlük bakım yapıyor | `cloudflare/src/agency.ts` **hiçbir yerden çağrılmıyor (ölü kod)**. Bakımı yapan şey veritabanındaki `pg_cron` işi **15 `agency_jobs`** (`*/10 * * * *`: `agency_release_matured_commissions` + `agency_refresh_creator_performance`). |
| `revenue_basis` hiç uygulanmıyor | Yalnızca **acquisition** hattında uygulanmıyor. `creator_revenue` hattı (`agency_create_creator_commission`) `agency_revenue_base(plan.revenue_basis, gross, net)` kullanıyor. Düzeltme tek fonksiyona iniyor. |

Ayrıca: `release_all_matured_earnings()` **hiçbir yerden çağrılmıyor** (ne cron ne worker; yalnızca kullanıcının kendi `release_my_earnings` çağrısı). Bu yüzden `earnings_releases` = 0; oysa 56 kazanç satırından **30'u olgunlaşmış** (72 saat bekleme geçmiş).

## 2. Aşama 1 — iş kalemleri ve etkilenecek mevcut nesneler

### 1) Ajans kodu bağlamayı kayıt/oturum akışına tak
- **Değişen dosyalar:** `app/src/features/attribution/capture.ts` (bekleyen ajans kodu işareti), yeni `app/src/features/agency/bindReferral.ts`, `app/src/features/referrals/AttributionGate.tsx`, `app/src/app/(auth)/register.tsx` (opsiyonel "Ajans kodu" alanı), `app/src/features/agency/api.ts`, i18n sözlükleri (en/tr + override).
- **Okunan/yazılan DB nesneleri (migration yok):** RPC `agency_apply_code` → `agency_referral_attributions` (insert), `agency_referral_events` (`registered`), `agency_audit_log`, `agency_notify` → `notifications`; okuma: `agency_referral_codes`, `agencies`, `agency_settings`.
- **Canlı riski:** yok. Yeni RPC yok, imza değişmiyor, çağrı başarısız olursa akış sessizce devam eder (ölçüm akışı kayıt engellemez).

### 2) Referansla gelen kullanıcının `agency_referral_attributions`'a düşmesini garanti et
- Bağlama 1. maddeyle kapanır; ek olarak **var olan 146 `user_acquisition` kaydında agency_code 0** olduğu için geçmişe dönük doldurulacak satır yok. Yine de ileride web'den gelen kodları bağlamak için **yalnızca admin/service_role** bir dry-run destekli geri doldurma RPC'si eklenir (onaylı çalıştırılır).
- **Etkilenen nesneler:** `user_acquisition` (salt okuma), `agency_referral_attributions`, `agency_referral_events`, `agency_audit_log`.
- **Migration:** `20270228440000_agency_backfill_attribution.sql` (yalnızca yeni fonksiyon; veri yazmaz, `p_dry_run default true`).

### 3) Ajans referans linklerini aktifleştir + panelde kopyalanabilir paylaşım bağlantısı
- **Değişen dosyalar:** `app/src/features/agency/links.ts` (`agencyReferralLink(code)` → `https://litxtech.com/sigo/agency?ag=CODE`, `buildAgencyShareText`), `app/src/app/agency/codes.tsx` (kod + tam link, kopyala/paylaş), `app/src/app/agency/index.tsx` (`ag` parametresini otomatik oku), i18n.
- **Güncelleme (2026-12-26):** paylaşım kökü `https://sigochat.com/sigo/agency` oldu (`AGENCY_SHARE_BASE`); kullanıcıya artık şirket alan adı değil Sigo alan adı paylaşılır. Aynı migration (`20270228960000_share_links_sigochat_domain.sql`) SIGO INVITE kampanyasının sunucu tarafındaki `share_base_url` varsayılanını ve aktif satırını `https://sigochat.com/sigo/invite/`'a taşıdı. Eski litxtech bağlantıları `INVITE_SHARE_HOSTS` ve her iki alan adının manifest ilanları sayesinde çözülmeye devam eder.
- **DB:** `agency_referral_codes` (okuma/güncelleme mevcut RPC'lerle), `app/src/app/sigo/[...path].tsx` zaten `/sigo/agency` → `/agency` yönlendirmesini yapıyor; `capture.ts` `agency_code` alias'ları `agency_code|agency|ag` içeriyor — linkin çalışması için tek gereken panele linki koymak.
- **Canlı veri aksiyonu (onay bekliyor):** `honey` kodu `AG149AD463` şu an **paused**, `comfort zone` ajansının **kod yok**; `Toprak` (QA) kod üretmemiş. Onay verirsen mevcut `agency_update_code` / `agency_create_code` ile düzeltilir (schema değişmez).
- **Web yakası (Aşama 2 ile kesişir):** sigochat.com üzerinde `?ag=` taşıyan ajans landing linkleri + CTA'nın `litxtech.com/sigo/agency?ag=` olması.

### 4) Ajans doğrulama ve ödeme profili tamamlama akışını bitir
- **Mevcut durum:** admin tarafı tam (`admin_update_agency` ile `verification_status`, `admin_verify_payout_profile`, `admin_review_application`, `admin_update_agency_settings`); istemci tarafında `agency/payouts.tsx` ödeme profili oluşturmayı ve `agency/settings.tsx` durum rozetini gösteriyor. **Eksik:** ajansın doğrulama belgesi yüklemesi/özetlemesi için hiçbir arayüz yok (`agencies.business_documents` jsonb boş kalıyor), `agency_settings.verification_required_countries = []` (hiçbir ülke doğrulama zorunlu tutmuyor), panelde "next step" yönlendirmesi yok.
- **Değişen dosyalar:** `app/src/app/agency/settings.tsx` (doğrulama kartı + belge yükleme + eksik alan listesi), `app/src/app/agency/status.tsx`, `app/src/features/agency/api.ts`, `admin/src/pages/Agencies.tsx` (belge görüntüleme), i18n.
- **Migration:** `20270228450000_agency_verification_flow.sql` — yeni RPC'ler: `agency_verification_checklist(agency_id)`, `agency_submit_documents(agency_id, documents jsonb)` (mevcut `agencies.business_documents` alanına yazar, audit + ajans sahibine bildirim); Storage bucket `agency-documents` (yalnızca ajans sahibi yazar/admin okur, RLS).
- **Oran/finans etkisi:** yok.

### 5) `revenue_basis` brüt/net tutarsızlığını düzelt
- **Kök neden:** `agency_on_payment_paid` → `agency_record_referral_event(..., new.amount_minor, ...)`; `agency_record_referral_event` matrahı `v_base = convert(gross)` alıp `agency_plan_compute`'e veriyor — `agency_revenue_base` hiç çağrılmıyor. Plan `net_after_platform` diyor ama hesap brüt.
- **Eksik bilgi:** `payments` tablosunda net/komisyon sütunu yok (yalnızca `amount_minor`, `provider`, `currency='USD'`). Yani "platform sonrası net" bugün hiçbir yerde tutulmuyor.
- **Çözüm (additive):** sağlayıcı bazlı net pay tablosu + tek noktadan matrah hesabı:
  - Yeni tablo `agency_provider_net_rates(provider text pk, net_share_bps int, note text, updated_at)` — seed önerisi (onaya sunulur): `app_store 8500`, `play_store 8500`, `stripe 9700`, `utopay 9500`, varsayılan `10000`.
  - `agency_record_referral_event` içinde: `v_net = gross * net_share_bps / 10000`, `v_base = agency_revenue_base(v_plan.revenue_basis, gross, v_net)`. `gross_amount_minor` brüt, `eligible_base_minor` gerçek matrah olarak yazılmaya devam eder (denetlenebilirlik artar).
- **Oran değişmez** (2000 bps durur); yalnızca taban küçülür → finansal etki: bugünkü 26,92 USD'lik gerçek ciroda ajansa ödenecek komisyon ~5,38 USD'den ~4,57 USD'ye düşer (Apple %15 varsayımı). **Canlıya uygulamadan önce onay + finansal etki özeti isteniyor.**
- **Migration:** `20270228460000_agency_net_basis.sql`.

### 6) `earnings_releases` → `creator_revenue` akışını doğrula
- **Doğrulanan zincir:** `release_matured_earnings_internal()` → `earnings_releases` insert → trigger `agency_earnings_release_qualified` → `agency_on_earnings_release()` → `agency_create_creator_commission()` (bu hatta `agency_revenue_base` **doğru kullanılıyor**).
- **Tıkanma:** tetikleyiciyi besleyen tabloya satır hiç düşmüyor; `release_all_matured_earnings()` service_role'e grant'li ama çağıranı yok.
- **Aksiyonlar:** (a) offline PGlite zincirinde gerçek fonksiyonlarla uçtan uca test; (b) canlı için `pg_cron` işi önerisi (`agency_earnings_release`, `*/30 * * * *`, `select public.release_all_matured_earnings();`) — bu, yayıncı kazançlarını **çekilebilir** yapacağı için ayrı onay ister; (c) `earnings_hold_hours = 72` ve `commission_hold_days = 14` değerleri raporlanır, değiştirilmez.
- **Etkilenen nesneler:** `earnings_ledger` (okuma), `earnings_releases` (insert), `agency_commission_ledger`, `agency_wallets`, `agency_wallet_transactions`, `agency_creator_memberships`, `cron.job`.

### 7) Uçtan uca test (başvuru → komisyon → cüzdan → ödeme talebi)
- **Offline (birincil):** `.tmp/star-check` PGlite tam-migration zinciri (`wealth-override-check.mjs` şablonu, `pg_net`/`pg_cron`/`rich_badge` skip'leri ile) üzerinde: başvuru → onay → kod üretimi → `agency_apply_code` ile atıf → `create_payment_record`/`apply_payment_capture` ile ödeme → `first_purchase` komisyonu → olgunlaştırma → cüzdan → `agency_request_payout`. Ayrıca RLS/izolasyon: ajans A, ajans B'nin satırlarını göremez; istemci rolleri finans tablolarına yazamaz.
- **Canlı (sınırlı, para üretmeden):** gerçek bir QA hesabıyla `agency_apply_code` → `agency_referral_attributions` + `registered` olayı + ajans bildirimini doğrula; ödeme/komisyon kısmına dokunma. Gerçek satın alma testi senin onayınla ve gerçek IAP ile yapılır (sahte kayıt açılmaz).
- **Kontrol listesi:** geriye dönük uyumluluk (eski istemci `agency_apply_code(text,text)` imzasını kullanmaya devam eder), grant'ler (`authenticated` execute), ajanslar arası izolasyon, para matematiği.

## 3. Aşama 2 — Global Partner platformu entegrasyonu

| İş | Mevcut | Eksik / yapılacak |
| --- | --- | --- |
| Başvuru kategorileri | `partner_application_program` enum: `agency, acquisition_agency, creator_agency, creator`; 4 SEO başvuru sayfası (en/tr/es) var (`sigo-web/src/seo/apply.mjs`) | `country_manager` + `investor` enum değerleri **eklenir** (ALTER TYPE ADD VALUE, additive); "Host / Creator" ve "Investor / Strategic Partner" etiketleri UI/SEO metinlerinde güncellenir. Mevcut `creator` değeri korunur (geriye dönük uyumluluk). |
| Başvuru → ajans dönüşümü | `admin_partner_application_action` yalnızca durum değiştirir + e-posta kuyruklar; **ajans kaydı oluşturmaz** | Yeni RPC `admin_convert_partner_application_to_agency(p_id, p_owner_user_id, p_plan_options)` → mevcut `agency_apply`/onay hattını kullanarak `agencies` + owner `agency_members` + agreement sürümü üretir, `partner_applications.agency_id` (yeni sütun) ile bağlar. Bu, ajans tablolarını yeniden yazmadan mevcut onay akışını çağırır. |
| Ülke yönetimi | `countries` tablosu + admin'de mevcut (Localization sayfası: `admin_upsert_country`, `admin_set_country_active`) | Yeniden oluşturulmaz; Global Partner'a ülke bazlı komisyon planı bağlantısı eklenir (`commission_plans.country_code` zaten var). |
| Şehir/mahalle yönetimi | `cities` tablosu **yok**; şehir içerikleri statik (`sigo-web/src/seo/cities*.mjs`, `neighborhoods.mjs`, `local-intents*.mjs`; `districts.xml`/`neighborhoods.xml` legacy sitemap olarak 301'lenmiş) | Yalnızca gerçek yerel içerik olduğunda: `cities` tablosu + admin CRUD + `neighborhoods` (opsiyonel) — her sayfa için ülke+şehir+özgün metin koşulu; boş/kopya sayfalar `noindex` ve sitemap dışı. |
| SEO yönetimi | Redirect/slug katalogları kodda (iki dosyada kopya), sitemap `sitemaps.mjs` | Yeniden kurulmaz; yeni kategori sayfaları mevcut `apply.mjs`/`routes.mjs`/`sitemaps.mjs` içine eklenir, dizin kuralı korunan dosyada tutulur. |
| Komisyon planı yönetimi | admin'de var: `admin_commission_plans`, `admin_save_commission_plan`, `admin_set_plan_status`, `admin_set_default_commission_plan` | Oranlar değişmez; ülke/yeni kategori bazlı plan şablonu ekranı eklenir. |
| Finansal raporlar + muhasebe | admin: Agencies 'Raporlar' sekmesi (`admin_agency_report`), `Finance.tsx`, `Commission.tsx`, `Earnings.tsx` | Ajans tarafında tek eksik: **muhasebe görünümü** (dönem bazlı: bekleyen/olgun/ödenen/geri alınan + FX + provider bazlı net kırılımı). Yeni RPC `admin_agency_accounting_period(p_period)` — salt okuma. |

## 4. Migration dosyaları (güncel durum — 23 Aralık 2026)

| Dosya | Ne yapar | Durum |
| --- | --- | --- |
| `20270228440000_agency_net_basis.sql` | `agency_provider_net_rates` + brüt/net matrah düzeltmesi (madde 5) | **Canlıya uygulandı** · Bkz. `ajans-net-matrah-onarim-2026-12-23.md` |
| `20270228450000_agency_verification_flow.sql` | Doğrulama akışı: belge tablosu/kova/10 RPC + onay devir tetikleyicisi (madde 4) | **Canlıya uygulandı** · Bkz. `ajans-dogrulama-akisi-2026-12-23.md` (canlı ölçümler dahil) |
| `20270228460000_agency_backfill_attribution.sql` | `agency_backfill_attribution(dry_run, limit, since_days)` — `user_acquisition.agency_code` dolu ama atfı olmayan kullanıcıları mevcut `agency_apply_code` kapılarından geçirerek bağlar (madde 2 eki) | **Canlıya uygulandı** · offline 27/27 · canlı kuru koşu `scanned 0` (doldurulacak kayıt yok) · varsayılan kuru koşu, yalnız `service_role`, para kaydına dokunmaz |
| `20270228470000_agency_earnings_release_cron.sql` | `earnings_release` pg_cron işi (`*/30 * * * *` → `release_all_matured_earnings()`), madde 6 | **Canlıya uygulandı** · job id 20, aktif · ilk çalıştırma 5 kullanıcı/30 satır/4,01 USD, tekrar çalıştırma 0 |
| `20270228480000_partner_program_expansion.sql` | Aşama 2: enum + `partner_applications.agency_id` + dönüşüm RPC'si | Planlandı, yazılmadı (numara 470000 cron'a geçtiği için kaydırıldı) |
| `20270228490000_agency_accounting_report.sql` | Aşama 2: `admin_agency_accounting_period` (salt okuma) | Planlandı, yazılmadı |
| `20270228500000_geo_cities.sql` | Yalnızca şehir yönetimi onaylanırsa | Planlandı, yazılmadı |

Numaralar 440000/450000 canlıya alındığı için planlanan listeden farklı sıraya oturdu; atıf geri doldurma 460000,
kazanç salım cron'u 470000'a yerleşti ve Aşama 2 dosyaları 480000+ olarak kaydırıldı.

Hiçbiri mevcut tablo/sütun/trigger/policy silmez; hepsi `supabase/migrations` + `schema_migrations` ile kayda geçer.

## 5. Uygulama sırası

1. İstemci: 1–3. maddeler (canlı DB riski yok) → typecheck + lint + offline test.
2. SQL: 4–5–6 numaralı migration dosyaları yazılır, PGlite'ta çalışır, **DDL sana gösterilir**, onay sonrası canlıya alınır.
3. Aşama 2: enum + dönüşüm RPC'si + admin/SEO ekranları, aynı test kapısıyla.
