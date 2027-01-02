# WhatsApp numarası talebi + admin iletişim rehberi — 2027-01-02

İstenen: Admin panelinden kullanıcılardan WhatsApp numarası talep edilebilsin,
talebe açıklama/not yazılabilsin; kripto adresi veya WhatsApp numarası
gönderenler için admine bildirim gelsin. Admin gönderilen iletişim bilgilerini
modern bir rehber (kişi dizini) ekranında görebilsin; karta dokununca WhatsApp
açılsın, numara/adres tek dokunuşla kopyalanabilsin. Kullanıcıya düşen talep
kartı ve form da modern ve anlaşılır olsun.

Bu özellik, mevcut kripto ödeme adresi talebi altyapısının (`20270727000100`)
üzerine kuruludur ve onu bozmadan genişletir.

## 1. Ürün kuralları

| Konu | Kural |
| --- | --- |
| Yeni tür | `info_request_kind.whatsapp`; kullanıcıya görünen ad "WhatsApp Numarası" |
| İstenen alan | Yalnızca yerleşik `whatsapp_number` alanı (grup: `whatsapp` / "WhatsApp numarası"); alan seçimi otomatik |
| Numara doğrulama | Sunucuda `normalize_whatsapp_number`: boşluk, `-`, `(`, `)` temizlenir; `00` öneki `+` olur; rakam uzunluğu 8–15; en fazla bir `+` (yalnız başta); harf/geçersiz biçim reddedilir |
| Saklama | Gönderilen numara normalize edilmiş hâliyle (`+905321234567` gibi) saklanır; kullanıcı varsayılanlarına (`user_info_defaults`) yazılmaz |
| Maskeleme | Admin listelerinde numara `ilk5…son2` biçiminde maskelenir; ham değere yalnız detay RPC'si ve rehber RPC'si ile erişilir |
| Tekrar gönderim | Gönderimden sonra aynı tür için yeniden talep açılabilir; yeni gönderim `revision` artırır, eski revizyonlar korunur |
| Eşzamanlılık | Hedef kullanıcıda aynı türde bekleyen talep varsa yeni talep açılmaz (toplu gönderimde `skipped_pending`) |
| Hedef kitle | `all`, `female`, `male`, `selected` (tek tek kullanıcılar); kripto/WhatsApp talep türü hedef aramanın `p_kind` filtresine göre bekleyen kaydı kontrol eder |
| Not | Talep mesajı (açıklama) en fazla 600 karakter; WhatsApp alanı tek giriş alanıdır, `phone-pad` klavyesi ve ülke kodlu ipucuyla gelir |
| Rehber kapsamı | Kullanıcı başına tür başına yalnızca en güncel `submitted` veya `accepted` kayıt listelenir; `pending`, `rejected`, `cancelled` rehberde görünmez |
| Rehber arama | Kullanıcı adı, ad/soyad, WhatsApp rakamları, biçimli numara veya kripto adresi alt dizgisiyle aranır; `%` ve `_` joker olarak yorumlanmaz |
| Yetki | Rehber ve ham değerler `users.info_requests.manage` ister; her rehber sorgusu `admin_log('info_contact_directory_viewed', …)` ile denetim kaydına yazılır |

## 2. Kullanıcı tarafı davranış

1. Yönetici WhatsApp talebi gönderdiğinde mevcut bilgi talebi bildirimi gider;
   derin bağlantı `/info-requests?request=<id>` olarak üretilir.
2. Kullanıcı uygulamadayken ekranın üstüne modern kart düşer:
   - Başlık: "WhatsApp numarası istendi" (`infoRequests.card.whatsappTitle`),
   - Gövde: "Ekip WhatsApp numaranı istiyor. Dokun ve ülke koduyla numaranı gir."
     (`infoRequests.card.whatsappBody`),
   - "Numarayı gir" (`infoRequests.card.whatsappCta`) → `/info-requests?request=<id>`,
   - "Sonra" → kart yalnız bu oturum için kapanır; bildirime tekrar
     dokunulduğunda form otomatik açılır.
3. Formda tek WhatsApp giriş alanı (`keyboardType="phone-pad"`), canlı
   normalizasyon/doğrulama ve açıklayıcı ipucu (`infoRequests.whatsappHint`,
   `infoRequests.invalidWhatsappNumber`) bulunur. Gönderim
   `submit_info_request_response` içindeki sunucu doğrulamasından geçer.
4. Çeviriler `en`, `tr` ve 15 locale dosyasına eklendi:
   `infoRequests.kind.whatsapp`, `group.whatsapp`, `invalidWhatsappNumber`,
   `whatsappHint`, `card.badge`, `card.whatsappTitle`, `card.whatsappBody`,
   `card.whatsappCta`.

## 3. Admin bildirimleri

- Kullanıcı WhatsApp numarası gönderdiğinde `admin_notifications` / admin alert
  akışına `info_request_whatsapp_submitted` olayı düşer; gövdede ham numara
  **yer almaz**.
- Kripto adresi gönderiminde de aynı rehber akışına yönlenen
  `info_request_crypto_submitted` olayı üretilir.
- Web admin zilinde (`AdminAlertBell`) başlıklar:
  "WhatsApp numarası geldi", "Ödeme adresi geldi", "Kimlik bilgisi geldi",
  "Banka bilgisi geldi".
- Derin bağlantı: `/admin/info-requests?tab=directory` (ve mümkünse
  `&request=<id>`). Web ve mobil admin bağlantı normalizasyonu
  (`notifications/adminLinks.ts`, `AdminAlertsStrip.tsx`) bu iki parametreyi
  tanır; bildirimden gelindiğinde Rehber sekmesi açılır, ilgili kayıt
  vurgulanır ve talep detayı otomatik açılır.

## 4. Veritabanı tasarımı

Migration: `supabase/migrations/20270728000100_info_request_whatsapp_directory.sql`

- `info_request_kind` enum'ına `whatsapp` eklendi.
- `normalize_whatsapp_number(text)` (restricted) eklendi; gönderim doğrulaması,
  talep oluşturma ve rehber bu fonksiyonu kullanır.
- Yerleşik katalog: `whatsapp` türü ve `whatsapp_number` alanı; grup etiketi
  "WhatsApp numarası"; alan yönetimi (`admin_list_info_fields`,
  `admin_save_info_field`, `admin_delete_info_field`) ve maskeleme bu türe göre
  güncellendi.
- `info_request_notify_created` WhatsApp dalı eklendi; bildirim başlığı/gövdesi
  ve derin bağlantısı tür duyarlı.
- Gönderim doğrulaması: `whatsapp` türünde yalnız `whatsapp_number` kabul
  edilir, normalize edilir ve `user_info_defaults` dışında tutulur.
- Sunucu tarafı admin bildirimi: `info_request_whatsapp_submitted` ve
  `info_request_crypto_submitted` olayları + rehber derin bağlantısı.
- RPC'ler:
  - `admin_create_info_request` / `admin_create_info_request_bulk` —
    `whatsapp` türü desteği; WhatsApp'ta alan otomatik `whatsapp_number`,
    kripto alanları ve doküman zorunluluğu temizlenir.
  - `admin_info_request_target_search(p_search, p_limit, p_kind default null)` —
    mevcut 2 argümanlı çağrıyla geriye uyumlu; `p_kind` verilirse yalnız o türde
    bekleyen talep kontrol edilir, bilinmeyen tür reddedilir.
  - `admin_info_contact_directory(p_kind default null, p_search default null,
    p_limit default 60, p_offset default 0)` → `{rows, total_count, limit,
    offset, counts:{all, whatsapp, crypto}}`. `rows` alanları: `request_id,
    user_id, username, first_name, last_name, display_name, avatar_url,
    country_code, gender_group, kind, crypto_asset, crypto_network, value,
    whatsapp_digits, revision, submitted_at, status`. Yalnızca manage yetkili
    kullanıcılar çağırabilir; her çağrı denetim kaydına yazılır.
- Yetkiler (`authenticated` grant/revoke), şema yenileme (`notify pgrst`) ve
  migration kaydı aynı dosyada korunur.

Paylaşılan fonksiyonlar yeniden tanımlanmadan önce canlı Supabase tanımları
dökülüp fark kontrolü yapıldı (`.scratch/live-info/`).

## 5. Admin arayüzü

### Web admin (`admin/`)

- `admin/src/components/InfoContactsDirectory.tsx` (yeni) — rehber sekmesi:
  - 3 istatistik kartı (rehberdeki kişi / WhatsApp / kripto),
  - tür segmenti (Tümü / WhatsApp / Kripto + sayaçlar), arama, limit seçimi
    (24/48/96), Yenile ve filtre temizleme, sayfalama,
  - kişi kartı: avatar, ad/kullanıcı adı/ülke/cinsiyet, tür rozeti; WhatsApp
    değeri `wa.me` bağlantısı ("WhatsApp'ta aç", yeni sekme), kripto değeri
    varlık/ağ etiketiyle monospaced kutu; "Numara kopyala"/"Adres kopyala"
    düğmesi, "Talep detayı", kullanıcı profiline bağlantı, durum ve göreli
    zaman/revizyon bilgisi,
  - bildirimden `request` parametresiyle gelindiğinde ilgili kartı vurgular ve
    talep detay modalını açar.
- `admin/src/pages/InfoRequests.tsx` — "Talepler" / "Rehber" sekmeleri
  (`?tab=directory`), tür filtresine WhatsApp, başlık/alt başlık ve alt bilgi
  güncellemeleri, bildirim derin bağlantısı desteği.
- `admin/src/lib/infoRequests.ts`,
  `admin/src/components/AdminAlertBell.tsx`,
  `admin/src/components/Layout.tsx` ve ilgili etiket/ikon dosyaları — `whatsapp`
  türü, API tipleri, rehber RPC sarmalayıcısı, admin zil olay etiketleri ve
  derin bağlantı yönlendirmesi.
- `admin/src/components/InfoRequestCampaignModal.tsx`,
  `admin/src/components/InfoRequests.tsx`,
  `admin/src/components/InfoFieldCatalog.tsx`,
  `admin/src/components/UserInfoDeclarationsCard.tsx` — WhatsApp talep
  oluşturma, detay ve katalog desteği.
- `admin/src/components/ui.tsx` — `copyToClipboard` dışa açıldı.
- `admin/src/styles.css` — rehber istatistikleri, kart ızgarası, WhatsApp yeşili
  ve kripto vurgusu, kopyalama durumu, mobil uyumlu kurallar.

### Mobil uygulama içi admin (`app/src/features/admin`, `app/src/app/admin`)

- `app/src/features/admin/InfoContactsDirectory.tsx` (yeni) — mobil rehber:
  istatistik karoları, tür segmenti + sayaçlar, arama, sayfalama; WhatsApp
  kartına dokununca `whatsapp://send?phone=<rakam>` (kuruluysa) yoksa
  `https://wa.me/<rakam>` açılır, açılamazsa numara panoya kopyalanır ve uyarı
  gösterilir; "Numara/Adres kopyala" düğmesi `expo-clipboard` ile çalışır;
  "Talep detayı" sayfası tüm değerleri ve denetim uyarısını gösterir.
- `app/src/app/admin/info-requests.tsx` — ekranın üstünde "Talep gönder" /
  "Rehber" segment kontrolü; `?tab=directory&request=<id>` parametreleriyle
  rehber açılışı ve otomatik detay; WhatsApp türünde açıklama kartı, tür duyarlı
  yer tutucu ve özet; kripto/WhatsApp'da alan seçimi otomatik.
- `app/src/features/admin/infoRequests.ts` — `whatsapp` türü/sabitleri, katalog
  tipi, `p_kind` destekli hedef arama, `fetchInfoContactDirectory`,
  `infoWhatsappDigits`, `infoWhatsappUrl`, `openInfoWhatsapp`.
- `app/src/features/admin/InfoRequestQuickActions.tsx` — kullanıcı detayındaki
  "WhatsApp numarası iste" kısayolu (not + süre).
- `app/src/features/admin/InfoRequestsPanel.tsx`,
  `app/src/features/admin/AdminProfilePanel.tsx`,
  `app/src/features/admin/InfoFieldCatalogSheet.tsx` — WhatsApp türü desteği.
- `app/src/features/admin/modules.ts` — modül adı "Kripto / WhatsApp
  Talepleri", açıklama ve `book-outline` ikonu; arama anahtar kelimeleri.
- `app/src/features/admin/AdminAlertsStrip.tsx`,
  `app/src/features/notifications/adminLinks.ts` — yeni admin olay etiketleri,
  rehber/derin bağlantı yönlendirmesi.
- `app/src/app/admin/users/[id].tsx` — hızlı talep türü sırası
  `['whatsapp','crypto','bank','identity']`.

## 6. Dosyalar (özet)

- `supabase/migrations/20270728000100_info_request_whatsapp_directory.sql` (yeni)
- `.tmp/star-check/info-whatsapp-check.mjs` (çevrimdışı PGlite doğrulama)
- `admin/src/components/InfoContactsDirectory.tsx` (yeni),
  `admin/src/pages/InfoRequests.tsx`, `admin/src/styles.css`,
  `admin/src/components/ui.tsx` ve yukarıdaki web admin dosyaları
- `app/src/features/admin/InfoContactsDirectory.tsx` (yeni),
  `app/src/app/admin/info-requests.tsx`,
  `app/src/features/admin/infoRequests.ts` ve yukarıdaki mobil admin dosyaları
- `app/src/i18n/en.ts`, `tr.ts` + 15 locale dosyası
- `app/src/features/notifications/adminLinks.ts`

## 7. Doğrulama

- PGlite çevrimdışı migration testi (`node .tmp/star-check/info-whatsapp-check.mjs`):
  **165 passed, 0 failed** — WhatsApp enum/katalog/normalizasyon, tekli ve toplu
  talep oluşturma, bildirim + push deep link, gönderim doğrulama/revizyon,
  kullanıcı varsayılanlarına yazılmama, admin alert (ham numarasız), maskeleme,
  `p_kind` hedefli arama, rehber (en güncel kayıt, filtre, arama, joker
  kaçışı, sayfalama, denetim, yetki reddi) ve kripto/identity/bank regresyonu;
  ayrıca sıfırdan şema kurulumu.
- `admin/`: `npm run typecheck` temiz (exit 0).
- `app/`: `npx tsc --noEmit` temiz; değişen dosyalarda `npx eslint` temiz.
- `app/`: `npm run i18n:test` **61/61**.

## 8. Canlıya alma durumu

- Migration **canlıya uygulandı** (`20270728000100_info_request_whatsapp_directory`):
  göç kaydı, `whatsapp` enum değeri ve `admin_info_contact_directory`,
  `normalize_whatsapp_number`, 3 argümanlı `admin_info_request_target_search`,
  `admin_create_info_request_bulk` imzaları canlıda doğrulandı. Anonim çağrı
  `42501 permission denied` döndü; PostgREST şema yenilemesi alındı.
- Web admin **yayınlandı** (`admin.sigochat.com`, Worker sürümü
  `b62d1fc4-3a29-4d47-af10-f148ac32dbe3`); canlı JS paketinde rehber RPC'si,
  `info-dir-card` stilleri ve WhatsApp/rehber metinleri doğrulandı.
- Mobil uygulama tarafı için **OTA/release paketi yapılmadı**: projede
  `expo-updates`/EAS Update yapılandırması yok, native build kullanıcı
  tarafından alınır. Yeni JS'in cihazlara ulaşması için yeni build gerekir.
- Canlıda doğrulama için: yönetici hesabıyla `admin.sigochat.com` →
  Kullanıcı/İletişim talepleri → Rehber sekmesinde gönderilmiş bir WhatsApp
  numarasına dokunup WhatsApp açılışını ve kopyalamayı test et.
- Migration'ın `begin; … commit;` sarmalı ve göç kaydı satırı korundu;
  `pgrst` şema yenilemesi migration içinde yapıldı.
