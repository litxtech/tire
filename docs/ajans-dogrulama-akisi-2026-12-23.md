# Ajans doğrulama ve ödeme profili akışı — canlıya uygulandı

> **Geçersiz kılındı (2026-12-26):** Ajans doğrulama sistemi kaldırıldı. Belge yükleme, yöneticinin
> bilgi istemesi, kimlik doğrulama ve banka onayı adımları artık yok. Yönetici başvuruyu onayladığında
> ajans doğrudan `verified` doğar; ajans panelindeki "Doğrulama talebini gönder" düğmesi ve
> doğrulama ekranı da kaldırıldı. Ödeme talebi de
> doğrulanmış ödeme hesabı istemez, tek koşul hesabın `active` olmasıdır. Bu belgenin aşağıdaki akışı
> **tarihsel kayıt**tır. Sunucu tarafı: `supabase/migrations/20270228930000_agency_verification_auto.sql`
> (2026-12-26'da canlıya uygulandı; backfill yalnız başvurusu onaylı ajanslarla sınırlı). `public.agency_documents` tablosu,
> `agency-documents` kovası ve mevcut satırlar KVKK geçmişi için korunur; düşürülenler toplama ve
> inceleme yetenekleridir (RPC'ler, tetikleyici, depolama politikaları).

Tarih: 2026-12-23 · Kapsam: Analiz raporundaki 4. madde (ajans doğrulama + ödeme profili tamamlama)

## Sonuç

**Migration 2026-12-23 tarihinde canlı Supabase projesine (`jcgrzizdcnelaitenczl`) tek transaction olarak
uygulandı ve canlıda doğrulandı.** Uygulanan migration:
`supabase/migrations/20270228450000_agency_verification_flow.sql` (829 satır; 1 tablo, 1 kova,
3 depolama politikası, 10 fonksiyon, 1 tetikleyici).

Canlı doğrulamanın tamamı bu belgenin son bölümünde ölçülmüş sayılarla kayıtlı. Özetle: yeni ekranlar
çalışıyor, veri izolasyonu sağlam, **hiçbir para kaydı değişmedi**.

Bununla birlikte:

- Ajans sahibi artık belgelerini **uygulamanın içinden** yükleyebiliyor (kamera/galeri), eksik belge türünü görüyor,
  ödeme hesabının durumunu izleyebiliyor ve "İncelemeye gönder" diyebiliyor.
- Reddedilen/yanlış girilen **ödeme hesabı emekliye ayrılabiliyor** (silme yok, `active = false`), ödemesi olan hesap korunuyor.
- Yönetici tarafında **hem web paneli hem mobil yönetici paneli** belge listesini, eksik türleri ve kabul/ret
  düğmelerini görüyor; karar ajans sahibine bildirim olarak gidiyor.
- Eski başvuru ekranındaki `JSON.stringify(business_documents)` çirkin dökümü, gerçek belge listesine dönüştü.

Test sonucu: **75 doğrulama, 0 hata** (PGlite üzerinde 210 migration'lık gerçek zincir).
Uygulama tarafı: `npx tsc --noEmit` temiz, hedefli `eslint` temiz, `i18n` 114 kontrol geçti
(kalan 2 başarısızlık bu işten önce de vardı: dinamik anahtar listesi ve sabit Türkçe metin sayacı).

## Etkilenen mevcut nesneler (hiçbiri silinmiyor/değiştirilmiyor)

| Mevcut nesne | Bu işten sonrası |
|---|---|
| 24 ajans tablosu | Yapısı aynı. Yalnızca `agency_applications.agency_id` dolduğunda **yeni bir AFTER UPDATE tetikleyicisi** çalışıyor; o da sadece yeni `agency_documents` satırlarının `agency_id` alanını dolduruyor. |
| `agency_applications.business_documents` | Alan aynı; içine `documents` dizisi **ekleniyor** (yönetici ekranı oradan okuyor). Eski elle girilmiş değerler bozulmaz, ekranda "Ek alanlar" olarak görünür. |
| `agencies.verification_status` | Mevcut değer kümesi kullanılıyor (`unverified/pending/verified/rejected/expired`). Yalnızca "incelemeye gönder" adımı `pending` yapıyor. |
| `agency_payout_profiles` | Yeni `active = false` emeklilik yolu; silme yok. |
| Komisyon motoru, cüzdan, ödeme akışı, RLS politikaları, denetim kaydı | Dokunulmadı. Uçtan uca testte **hiç para kaydı üretilmedi** (ledger/wallet/attribution 0 satır kaldı). |
| `storage.objects` | Yalnızca yeni `agency-documents` kovası için 3 politika; diğer kovalar `bucket_id` filtresiyle etkilenmiyor. |

## Yeni nesneler

1. **`public.agency_documents`** — belge kaydı. RLS açık, **0 politika** (istemci tabloyu hiç okuyamıyor, yalnız RPC'ler),
   `service_role` yalnızca select. Türler: `business_registration, tax_document, id_document, proof_of_address,
   website_screenshot, contract, other`. Durumlar: `submitted, accepted, rejected, removed`.
   Kısıtlar: tekil `storage_path` (6–300 karakter), MIME `image/jpeg|image/png|image/webp|application/pdf`,
   boyut ≤ 10 MB, ajans **veya** başvuru zorunlu.
2. **`agency-documents` kova** — özel (`public = false`), 10 MB sınır, 4 MIME türü.
   Politikalar: kullanıcı yalnız kendi `<uid>/` klasörüne yazar; okuma sahip veya platform yöneticisi;
   silme ancak sunucuda kaydı yoksa (sunucuda kayıtlı belge silinemez).
3. **10 fonksiyon**
   - `agency_path_registered(text)`, `agency_document_is_reviewer()` — politikaların ihtiyaç duyduğu yardımcıları
     (not: `agency_is_platform_admin` istemci rollerine kapalı olduğu için politika bu sarmalayıcıyı kullanıyor).
   - `agency_required_doc_kinds(uuid)` — ajansın ülkesine/iş türüne göre zorunlu belge türleri.
   - `agency_register_document(...)` — yetki → dosyanın kovada varlığı → kısıtlar sırasıyla doğrular, satırı yazar,
     başvuru jsonb aynasını günceller, denetim kaydı + yönetici bildirimi yazar.
   - `agency_delete_document(uuid)` — yalnızca sahibi/ajans yöneticisi, yalnızca `submitted` belgede; kayıt `removed` olur.
   - `agency_verification_overview(uuid)` — ajans paneli ile yönetici panelinin tek veri kaynağı
     (zorunlu/mevcut/eksik türler, belgeler, ödeme hesapları, kontrol listesi, `can_submit`).
   - `agency_submit_verification(uuid, jsonb, text)` — eksiksiz ve yalnız sahip tarafından; beyan alanları ak kara listeli.
   - `agency_remove_payout_profile(uuid)` — ödeme hesabını emekliye ayırır; ödemesi olan hesabı kapatmayı reddeder.
   - `admin_review_agency_document(uuid, text, text)` — kabul/ret; ret gerekçesi zorunlu; ajans sahibine bildirim.
   - `agency_documents_attach_on_approval()` — tetikleyici gövdesi.
4. **Denetim/izleme** — her işlem `agency_audit_log`a kim/ne/niçin olarak yazılıyor; `immutable_financial_record`
   kalkanını aşan hiçbir şey yok. Migration'ın kendisi de `supabase_migrations.schema_migrations`a 20270228450000 satırını ekliyor.

## Çevrimdışı test kapsamı (75 doğrulama)

| Blok | Ne kanıtlandı |
|---|---|
| E (10) | Şema, izinler, kova, politikalar, migration'ın tekrar çalıştırılabilirliği |
| F (12) | Depolama izolasyonu: sahip kendi klasörü, yabancı klasör yasağı, yönetici uyum okuması, kayıtlı nesnenin silinememesi |
| G (14) | Belge kaydı: tür/MIME/boyut/yol doğrulamaları, hedef zorunluluğu, kapalı başvuru, 30 belge limiti, jsonb aynası, denetim kaydı, ajanslar arası izolasyon |
| H (8) | Özet doğruluğu: eksik tür listesi, belge sayaçları, başka ajansın özetine erişememe |
| I (14) | Gönderme kapıları: eksik belgeyle gönderememe, yalnız sahip, çift gönderim, beyan ak kara listesi, bildirimler, yöneticinin belge kabul/ret kilidi |
| J (9) | Ödeme hesabı emekliliği, yeniden ekleme, ödemesi olan hesabın kapatılamaması |
| K (5) | Regresyon: eski `agency_payout_profiles`/`agency_settings_for` RPC'leri çalışıyor, **para tablolarında 0 kayıt** |
| L (3) | Onay sonrası başvuru belgesinin ajansa devrolması ve ajans panelinde görünmesi |

## Canlı doğrulama sonuçları (uygulama sonrası ölçüldü)

| Kontrol | Beklenen | Canlıda ölçülen |
|---|---|---|
| `agency_documents` tablosu | var, RLS açık, 0 politika | `docs_table 1`, `docs_rls true`, `docs_policies 0`, `docs_indexes 5` |
| Yeni fonksiyonlar | 10 | `fns 10` · **hepsi** `prosecdef true` ve `search_path=public, pg_temp` sabitlenmiş |
| Onay tetikleyicisi | 1 | `attach_trigger 1` (`agency_applications` üzerinde AFTER UPDATE) |
| Migration kaydı | 20270228450000 | `migration_row 1` |
| İzinler | istemci tabloyu okuyamıyor | `anon_read false`, `auth_read false`, `svc_read true`; `auth_overview true`, `anon_overview false`, `admin_review true`, `auth_register true`, `auth_reviewer true` |
| Kova | özel, 10 MB, 4 MIME | `public false`, `file_size_limit 10485760`, `mime_count 4`, `storage_policies 3` |
| Para tabloları | değişmedi | `ledger 0`, `wallet_tx 0`, `payouts 0`, `attrs 0`, `events 0`, `documents 0`, `audit_rows 9` |
| Ajans/başvuru sayıları | değişmedi | `agencies 3`, `applications 3` |
| Komisyon planları | değişmedi | `acquisition 2000 bps / net_after_platform / active`, `creator_revenue 2000 bps / net_after_platform / active` |
| Doğrulama durumları | değişmedi | 3 ajansın hepsi `pending` (migration uygulanırken hiçbir ajans satırına dokunulmuyor; güncellemeler yalnızca fonksiyon çağrıldığında oluyor) |
| Migration envanteri | +1 satır | 228 kayıt, en güncel `20270228450000` |
| Ajans paneli (sahip kimliğiyle) | özet dönüyor | `verification_status pending`, `document_count 0`, zorunlu = eksik = `business_registration, website_screenshot`, `payout_ready false`, `agreement false`, `contact true`, `can_submit false`, kontrol listesi 4 madde |
| Ajanslar arası izolasyon | reddedilmeli | başka ajansın özeti → `ERROR 42501: forbidden` |
| Yabancı depolama erişimi | 0 nesne | düz kullanıcı: `is_reviewer false`, `readable_objects 0` |
| Yönetici depolama erişimi | okuyabilmeli | platform yöneticisi: `is_reviewer true`, kendi dışındaki ajansın özeti okunabiliyor, kovada henüz `0` nesne |

## Kalan işler (bu migration'ın dışında)

- Web yönetici panelinin (`C:\tire\admin`) canlıya alınması ve mobil yönetici ekranının yeni mağaza
  derlemesine girmesi — her ikisi de ayrı onaylı yayın adımı. Kod tarafında `tsc` temiz.
- Kullanıcı akışının gerçek cihazda denenmesi: ajans panelinin açılışı, dashboard CTA'sı, belge yükleme,
  incelemeye gönderme, yöneticinin kabul/ret kararı ve ajans sahibine ulaşan bildirim.
