# Ajans doğrulama sistemi kaldırıldı (26 Aralık 2026)

**Karar (kullanıcı, iki adım):** 1) Belge yükleme, kimlik doğrulama, kurum beyanı, adminden bilgi
isteme ve ödeme hesabı admin onayı **tamamen kaldırıldı**. 2) Ardından ajans tarafındaki
**"Doğrulama talebi gönder" düğmesi de kaldırıldı** — ajans, yönetici başvuruyu onayladığı anda
`verified` doğuyor; panelde doğrulamaya dair hiçbir adım yok. Ödeme talebi için tek koşul:
**etkin (`active`) bir ödeme profili**.

## Durum

| Parça | Durum |
| --- | --- |
| `supabase/migrations/20270228930000_agency_verification_auto.sql` | **CANLIYA UYGULANDI (2026-12-26, tek transaction, HTTP 201) + `schema_migrations` satırı yazıldı.** Backfill kullanıcı kararıyla daraltıldı: yalnız başvurusu `approved` olan ajanslar. |
| Mobil uygulama (`app/`) | `src/app/agency/verification.tsx` **silindi**; dashboard karesi, başvuru durumu butonu ve `submitAgencyVerification` API'si kaldırıldı. `tsc` temiz. |
| Mobil yönetici paneli (`app/src/features/admin/agency/`) | `VerificationSection.tsx` silindi; onay sonrası not "ajans doğrulanmış olarak oluşturuldu" metnine çekildi. |
| Web yönetici paneli (`admin/`) | Belge inceleme arayüzü yok; ajans doğrulama alanı yalnızca yöneticinin elle işareti için duruyor. `tsc` 0 hata. |
| Ajans web portalı (`agency/`) | `pages/Verification.tsx` silindi, `/verification` route'u ve "Doğrulama" menü maddesi kaldırıldı (route artık `/` adresine yönlenir), `submitAgencyVerification` API'si silindi. Üst bilgideki doğrulama rozeti kalır. `tsc` 0 hata. |
| 15 ara yüz (locale) dosyası — 11 düzeltilmiş + 6 yeni anahtar | Hepsi çift tırnaklı tek satır, `verify-localization` görüyor. Kullanılmayan anahtarlar bilinçli olarak sözlükte bırakıldı. |
| Canlı veritabanı | **Migration uygulandı ve ölçüldü.** Öncesinde salt-okunur envanter, sonrasında doğrulama tablosu aşağıda. CLI `db query --linked` hâlâ 401; Management API token'ı kullanıldı, veritabanı şifresi gerekmedi. |

## Migration ne yapıyor (609 satır, idempotent, hiçbir nesne silmez)

1. `agency-documents` kovasının 3 depolama politikasını söker (belge akışı istemciye kapanır).
2. `agency_documents_attach_on_approval` tetikleyicisini ve 6 belge RPC'sini düşürür:
   `admin_review_agency_document`, `agency_delete_document`, `agency_register_document`,
   `agency_required_doc_kinds`, `agency_path_registered`, `agency_document_is_reviewer`.
3. `agency_verification_overview` — belge/bilgi kapıları olmadan yeniden yazar (tek veri kaynağı).
4. `agency_submit_verification` **mağazalardaki eski sürümler için yaşar**: çağrılırsa yine
   `verified` üretir, zaten doğrulanmışsa hata değil mevcut durumu döner. Yeni akışta bu adıma
   gerek yok ve ajans panelinde düğmesi yok.
5. `agency_request_payout` — iki kapı çıkarıldı (ajans doğrulaması + ödeme profili doğrulaması).
   **Para matematiği, eşikler, askı (suspend) ve referans doğrulamaları aynen korunur.**
6. `admin_review_application` — `request_info` (adminden bilgi isteme) şubesi kaldırıldı;
   o değer artık `invalid_action` verir. **Onaylanan ajans `verification_status = 'verified'` ile
   yaratılır**; sahibine giden bildirim "rozet hazır, etkin ödeme hesabı ekle" metnini taşır.
7. `pending` ajanslardan **yalnızca başvurusu `approved` olanlar** `verified` sayılır (canlıda 4/5;
   başvurusu olmayan elle kayıt `pending` kaldı — kullanıcı kararı). İşlem satır satır
   `agency_audit_log`a yazılır, sonra aynı transaction içinde güncellenir.

**Bilerek korunanlar:** `public.agency_documents` tablosu, `agency-documents` kovası ve mevcut
satırlar (KVKK/uyum geçmişi, istemciye kapalı), `agencies.verification_status` kolonu (admin elle
işaretleyebilsin), `agency_payout_profiles.active` emeklilik yolu, `admin_verify_payout_profile`
(defter tutma işareti, kapı değil).

## Doğrulama sonuçları

- `.scratch/agency-verification-auto-check.mjs` (PGlite, migration zincirinin tamamı
  `20270228860000_crypto_payout_rail` ve `2027022887*` dahil): **41 doğrulama, 0 hata.**
  Anon'un dokunulan 4 RPC'de EXECUTE olmadığı, `authenticated`'ın yaşadığı, suspend ve tutar
  doğrulamalarının bozulmadığı ölçüldü. Yeni G5 doğrulaması: başvurusu onaylı olmayan `pending`
  ajans backfill'den etkilenmemeli; G4 "hiç pending kalmaz" yerine "yalnız onaysız 1 ajans kalır".
- **Canlı topoloji modu** (`TOPOLOGY=1 node .scratch/agency-verification-auto-check.mjs`): canlıda
  930000'dan büyük numaralar (`20270228950000`, `20270228960000`, `20270229600000`) zaten uygulanmış
  olduğu için zincir önce tavan dosyaya kadar (273 migration) oynatılır, sonra 930000 üstüne bir daha
  çalıştırılır. Sonuç: düşürülen 7 nesne yok, 4 hayatta RPC duruyor, 3 politika ve tetikleyici yok,
  onay `verified` üretiyor, `request_info` ve iki ödeme kapısı gövdede yok — **exit 0**.
- `node scripts/test-agency-contract.cjs`: ajans doğrulama tarafında hata yok; beklenen ekran
  listesinden `verification.tsx` çıkarıldı ve yerine **negatif sözleşme** eklendi:
  "ajans doğrulama ekranı ve `/agency/verification` bağlantısı geri gelmemeli".
  Kalan 41 başarısızlığın tamamı bu işle ilgisi olmayan `agencyJoin.*` / `agency.notify.join_request*`
  anahtarları (eşzamanlı başka bir oturumun yarım işi).
- `node scripts/test-localization.cjs`: **61/61.**
- `npx tsc --noEmit`: `admin/` ve `agency/` 0 hata; `app/`'de bu işin dosyalarında 0 hata
  (kalan 43 hata başka oturumun yarım `src/features/agencies/*` işinden).
- Düşürülen RPC adlarına (`agency_register_document` vb.) hiçbir `ts/tsx` dosyasında referans yok.
  Tekrar doğrulandı (2026-12-26): `app/src`, `admin/src`, `agency/src`, `sigo-web`, `cloudflare`
  taramasında tek eşleşme `api.ts` içindeki açıklamadır.

## Canlı ölçüm (2026-12-26, salt-okunur, Management API)

Erişim: CLI `db query --linked` hâlâ `401 Invalid access token`; `~/.supabase/access-token`
üzerinden `POST /projects/jcgrzizdcnelaitenczl/database/query` çalışıyor, bu yüzden **veritabanı
şifresine gerek kalmadı**. Hiçbir yazma yapılmadı.

| Nesne | Canlıda ölçülen |
| --- | --- |
| `supabase_migrations.schema_migrations` | En yüksek kayıtlar `20270228950000` (agency_profile_page_and_join_requests) ve `20270228960000` (share_links_sigochat_domain). **`20270228930000` kayıtlı değil** (940000 de yok). Numara sırası manuel uygulamada bağlayıcı değil; dosya uygulanıp satırı eklenir. |
| Düşürülecek 6 belge RPC'si + tetikleyici fonksiyonu | Hepsi duruyor: `agency_register_document`, `agency_delete_document`, `admin_review_agency_document`, `agency_required_doc_kinds`, `agency_path_registered`, `agency_document_is_reviewer`, `agency_documents_attach_on_approval`. 11 fonksiyonun tamamı `prosecdef true`, `search_path=public, pg_temp`, istemci taraflıları `authenticated` EXECUTE / `anon` yok. |
| `agency_documents_attach_on_approval` tetikleyicisi | `agency_applications` üzerinde, `tgenabled = 'O'` (aktif). |
| `agency-documents` kova politikaları | 3 politika duruyor: `agency_documents_upload_own`, `..._read_own_or_admin`, `..._delete_own`. |
| `public.agency_documents` | Tablo var, **0 satır** (hiç belge yüklenmemiş). |
| Ajanslar | 5 ajans, **hepsi `verification_status = 'pending'`**, hepsi `status = 'active'`; 4'ünün başvurusu `approved`, 13 Aralık'ta elle açılan `Toprak` kaydı başvurusuz. |
| `agency_payout_profiles` | **0 satır** → ödeme profili kapısı kaldırılmasının bugün veri etkisi yok; ajanslar yine önce etkin profil eklemeli. |
| Para tabloları | `agency_wallets 5`, `agency_wallet_transactions 0`, `agency_commission_ledger 0`, `agency_referral_attributions 0`, `agency_payouts 0`, `agency_audit_log 25`. |
| `agency_request_payout` (canlı gövde) | İki kapı da duruyor: `payout_profile_not_verified` ve `agency_verification_required` dizeleri tanımda mevcut. |
| `admin_review_application` (canlı gövde) | `request_info` dalı var; ajans yaratırken `verified` **geçmiyor** (başvuru onayı ajansı `pending` bırakıyor — paneldeki butonun nedeni). |
| Sonraki migration'larla çakışma | `20270228950000` ve `20270228960000` bu 11 nesnenin hiçbirini yeniden tanımlamıyor; 950000 `verification_status`'u yalnız okuyor (`agency_leaderboard`, `agency_public_profile`, `search_suggestions`, `agency_settings_for`) ve `verified` filtresi eklemiyor. |

**Ölçümden çıkan yeni yan etki:** `public.agency_release_matured_commissions` da
`a.verification_status = 'verified'` şartıyla çalışıyor. Hiçbir ajans doğrulanmadığı için bu
iş kolu (pg_cron 15 `agency_jobs`) fiilen hiç komisyon olgunlaştırmıyordu. Doğrulama kalkınca
ajans komisyonları `commission_hold_days` sonunda cüzdana olgunlaşmaya **başlar** — oran, matrah
ve eşik değişmez, yalnız kapı kalkar. Migration başlığına bu not eklendi.

## Canlıya uygulama (2026-12-26) — ölçülen sonuçlar

`node .tmp/apply-migration.mjs supabase/migrations/20270228930000_agency_verification_auto.sql`
→ HTTP 201, tek transaction, `pg_notify('pgrst','reload schema')` ile önbellek tazelendi.

| Kontrol | Ölçülen |
| --- | --- |
| `schema_migrations` | `20270228930000 / agency_verification_auto` kayıtlı |
| Düşürülen nesneler | 7'si de yok: 6 belge RPC'si + `agency_documents_attach_on_approval` (tetikleyici sayımı 0) |
| Kovanın 3 depolama politikası | 0 — tablo (`agency_documents`, 0 satır) ve `agency-documents` kovası duruyor |
| Kalan 4 RPC | `agency_verification_overview`, `agency_submit_verification`, `agency_request_payout`, `admin_review_application`; hepsi `security definer`, `authenticated` EXECUTE var, `anon` yok |
| Gövde işaretleri (yorum satırları elenmiş) | `admin_review_application` → `'verified'` var, `request_info` dalı yok; `agency_request_payout` → iki kapı da yok (adlar yalnız yorumda geçiyor); `agency_verification_overview` → `auto_verified` |
| Ajans durumları | **4 `verified`, 1 `pending`** — `pending` kalan, başvurusu olmayan 13 Aralık'taki elle `Toprak` kaydı (kullanıcı kararı) |
| Denetim kaydı | `verification_auto_approved` 4 satır; `agency_audit_log` 25 → **29** |
| Para tabloları | `agency_wallets 5`, `wallet_transactions 0`, `commission_ledger 0`, `agency_payouts 0`, `referral_attributions 0`, `payout_profiles 0`, bakiyeler `available/pending/on_hold = 0/0/0` — **hiçbir para kaydı değişmedi** |
| Canlı uçtan uca (geri alma ile) | `begin; … rollback;` içinde etkin süper yönetici kimliğiyle `admin_review_application('<submitted>', 'approve')` → yeni ajans **`verified`** doğdu; `rollback` sonrası sayımlar eski halinde (ajans 5, başvuru `submitted`, denetim 29, test ajansı yok) |
| Dizin | Uygulama sonrası `agency_directory()` `total = 4`: comfort zone, honey, Sigooffical, Toprak |

## Yan etkiler (bilinmesi gereken)

- `public.agency_directory(...)` (`20270228870001:603`) yalnızca `verification_status = 'verified'`
  ajansları listeler (canlıda doğrulandı). Yeni akışta **yönetici onayı ajansı doğrudan dizine sokar**;
  ajansın hiçbir şey yapması gerekmez. Dizin fiilen "yönetici başvuruyu onayladı mı" sinyaliyle çalışıyor. Uygulama sonrası canlıda
  dizinde **4 ajans** var (backfill yalnız başvurusu onaylı 4 ajansı kapsadı, beşincisi `pending`).
- `agency-documents` kovasına yeni nesne yazılmaz; eski nesneler/admin okuması RPC'ler söküldüğü
  için panelden görüntülenemez (ham veri durur, gerekirse `service_role` ile erişilir).
- `payout_profile_not_verified` ve `agency_verification_required` hata kodları artık üretilmez.

## Kapsam dışı bırakılanlar (bilinçli)

- **Kullanıcı düzeyi** bilgi isteme sistemi (`20270228561000_admin_info_requests.sql`,
  `admin_info_requests`, kimlik/banka türleri, `users.info_requests.manage`) — ajans bağlantısı yok,
  dokunulmadı.
- Web başvuru karşılama ekranındaki "Bilgi İste" (`admin/src/pages/PartnerApplications.tsx`,
  `PartnerApplicationsTab.tsx`) — davranışı aynı.
- `admin/src/generated/locales.json` bayat kopyası (yalnızca `admin/src/pages/Ai.tsx` okuyor).
- `.scratch/agency-net-basis-check.mjs` B26 doğrulaması: `UP_TO = 20270228440000` olduğu için
  kendi oynatma penceresinde hâlâ doğru; beklenti değiştirilmedi, üzerine tarihsel not eklendi.

## Canlıya alma (yapıldı — 2026-12-26)

Erişim: CLI 401 vermeye devam ediyor ama **veritabanı şifresine gerek kalmadı**; Management API
token'ı (`~/.supabase/access-token`) yeterli, tek komut uyguladı:

```
node .tmp/apply-migration.mjs supabase/migrations/20270228930000_agency_verification_auto.sql
```

Çalıştırıcı dosyayı `begin; … select pg_notify('pgrst','reload schema'); commit;` içine alır (tek
transaction), migration'ın kendi sonundaki `insert` `schema_migrations` satırını yazar. Bu oturumda
ayrıca çalıştırıcının `notify pgrst, 'reload schema';` satırı `select pg_notify(...)` biçimine
çekildi — Management API düz `notify`i SELECT gibi yorumlayıp `42703 column "notify" does not exist`
verebiliyor. Uygulama sonrası ölçümler yukarıdaki "Canlıya uygulama" tablosunda.

**Backfill kararı (kullanıcı):** yalnız başvurusu `approved` olan 4 ajans `verified` oldu;
başvurusu olmayan elle `Toprak` kaydı `pending` bırakıldı. Migration'ın 8. bölümü bu koşulla
çalışıyor (`exists (select 1 from agency_applications aa where aa.agency_id = a.id and
aa.application_status = 'approved')`) ve canlı topoloji testiyle (G4/G5) kilitlendi.

Uygulama öncesi mağazalardaki 1.2.0 etkilenmez: RPC imzaları değişmedi, eski istemci
`agency_submit_verification`'ı çağırsa artık `verified` döner (davranış yumuşar, kırılmaz).
