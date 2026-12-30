# Ajans işleri — canlıya alınanlar ve ölçülen sonuçlar (23 Aralık 2026, akşam)

> **2026-12-26:** Bu belgedeki doğrulama ve ödeme profili davranışı sonraki işte kaldırıldı
> (belge/kimlik/banka onayı yok; yönetici onayı ajansı doğrudan `verified` doğurur, ajans
> panelinde doğrulama düğmesi/ekranı da kaldırıldı; ödeme talebi yalnızca etkin hesap ister).
> O gün canlıya alınanlar doğrudur ama **bugünün akışı değildir**; `agency_verification_required` ve
> `payout_profile_not_verified` artık üretilmez.

## Özet (tek bakışta)

Bugün akşam ajans sisteminde **4 canlı işlem** yapıldı, hepsi doğrulandı. Mağazalardaki uygulama
çalışmaya devam ediyor; hiçbir para kaydı uydurulmadı, mevcut oranlar (%20 / %20) değişmedi.

| # | Canlıya alınan | Sonuç |
| --- | --- | --- |
| 1 | `20270228450000` ajans doğrulama akışı | Belge yükleme/inceleme/ödeme profili akışı canlıda. Test 75/75. |
| 2 | `20270228460000` ajans atıf geri doldurma | RPC canlıda, **kuru koşu: 0 aday** (doldurulacak kayıt yok). Test 27/27. |
| 3 | `20270228470000` kazanç salım cron'u | `earnings_release` her 30 dk; ilk çalıştırmada 5 kullanıcı / 30 satır / **4,01 USD** çekilebilir oldu. |
| 4 | Web yönetici paneli yayını | `admin.sigochat.com` yeni sürümde; doğrulama kartı ve belge inceleme ekranda. |

Ayrıca ajans kodlarındaki açıklar kapatıldı ve mobil Android derlemesi (vc9) başlatıldı.

## 1) Ajans doğrulama akışı canlıda

Canlı doğrulama (uygulama sonrası ölçüldü): yeni tablo RLS açık + 0 politika, 10 fonksiyon (hepsi
SECURITY DEFINER, search_path sabit), 1 tetikleyici, kova özel (10 MB / 4 MIME / 3 politika).
Müşteri rolleri tabloyu okuyamıyor; sadece RPC'ler üzerinden. Ajanslar arası erişim ve yabancı
depolama okuması canlıda reddedildi; platform yöneticisi her ajansı görebiliyor.
**Para tabloları değişmedi:** komisyon defteri 0, cüzdan hareketi 0, ödeme 0.

## 2) Atıf geri doldurma (madde 2'nin ek kısmı)

`agency_backfill_attribution(kuru_koşu, sınır, gün)` — `user_acquisition.agency_code` dolu ama
hiç etkin ajans atfı olmayan kullanıcıları, **mevcut** `agency_apply_code` kapılarından geçirerek
bağlar. Yeni mantık kopyalanmadı; hedef kullanıcının JWT claims'i satır boyunca geçici kurulur ve
her yolda (başarı/hata) eski değerine döndürülür — bu, offline testte de doğrulandı.

- Varsayılan **kuru koşu**: hiçbir satır yazmaz, sadece "şunu yapardım" listesi verir.
- Yalnızca `service_role` çağırabilir; istemci/panel butonu yok; anon/authenticated reddedilir.
- Kapı gerekçeleri: `self_referral`, `code_inactive`, `agency_inactive`, `country_mismatch`.
- **Canlı durum:** `scanned 0` — bugün hiçbir kayıt ajans koduyla yakalanmamış. Yani bu araç
  bundan sonra web/link üzerinden gelecek kodlar için hazır bekliyor.
- Atıf penceresi **first_touch**: etkin atıfı olan kullanıcı aday havuzuna hiç girmez (mevcut
  atıf sessizce başka ajansa devredilmez).

## 3) Kazanç salımı açıldı (madde 6)

Önceki notta `earnings_hold_hours` boş görülmüştü; canlı ölçüm **72 saat** diyor. Asıl eksik,
`release_all_matured_earnings()` fonksiyonunu çağıran hiçbir zamanlayıcının olmamasıydı.

- Yeni cron işi: `earnings_release`, `*/30 * * * *`, komut `select public.release_all_matured_earnings()`.
- İlk çalıştırma: **5 kullanıcı, 30 kazanç satırı, 4,01 USD** bekleyen → çekilebilir bakiye.
- Korunum kontrolü: cüzdan bekleyen 878 → 477, çekilebilir 0 → 401 (toplam 878, fire yok).
- **İkinci çalıştırma 0 kullanıcı** döndürdü (aynı satır iki kez salınmıyor).
- 5 kullanıcıdan hiçbirinde etkin ajans yayıncı ortaklığı yok → ajans komisyon defterine satır
  inmedi (hâlâ 0). Kullanıcı başına `earnings_available` bildirimi düştü (5 kayıt, okunmamış).
- Ödeme eşiği 75 USD olduğu için bu tutar henüz çekilebilir değil; amaç bakiyenin doğru görünmesi.

## 4) Ajans kodları ve Toprak'ın ortaklığı

Ölçülen: 3 ajans var, 1 kod var (honey) ve o da duraklatılmış; diğer iki ajansın kodu yok.

- `honey` / `AG149AD463` → **active** yapıldı ve **süresi kaldırıldı** (2027-01-20'de kendiliğinden
  bitecek şekilde kaydedilmişti; diğer kodlarda süre yok).
- `comfort zone` → yeni kod **AGC9D472C7** (active, süresiz).
- `Toprak` → yeni kod **AG6916002A** (active, süresiz).
- Bu işlem sırasında **Toprak ajansının hiç üyesi olmadığı** görüldü (sahip `agency_members`
  satırı yoktu; panel açılamaz, kod üretilemez durumdaydı). Onay akışındaki ile aynı şekilde
  sahip ortaklığı + ajans anlaşma satırı eklendi (additive, silme yok).
- Denetim kaydı 9 → 12 satır (3 kod işlemi kayıtlı). Komisyon defteri/ödemeler 0 kaldı.

## 5) Yayınlar

- **Web yönetici paneli:** `npm run build` + `wrangler deploy` → `sigo-admin` sürümü
  `2c655a9b-4cc2-427e-bb99-44c1032b78c1`, `admin.sigochat.com` yayında. Canlı bundle içinde
  `agency_verification_overview`, `admin_review_agency_document`, "Başvuru belgeleri" ve
  `agency-documents` imzalı bağlantı kodu doğrulandı.
- **Mobil:** `app.json` Android `versionCode` elle 7 → 8 yapıldı; EAS `autoIncrement` tetiklemede
  **8 → 9**'a çıkardı, yani mağazaya gidecek artefakt **versionCode 9** (build id
  `5173dee0-f457-4671-b457-94c8bfe705f4`, `production` profili, yerel Android imza anahtarı).
  iOS bilerek bekletiliyor — 1.2.0 şu anda incelemede, yeni derleme bu sürüme eklenemez
  (`ios.buildNumber` 10'da bırakıldı, yeni iOS derlemesi yok).

## 6) Kapanış doğrulaması (aynı gece, son ölçüm)

Canlı veritabanından yeniden ölçüldü — rapordaki her satır verilerle teyitli:

| Kontrol | Ölçülen |
| --- | --- |
| Göç kayıtları (`schema_migrations`) | 440000 / 450000 / 460000 / 470000 **dördü de kayıtlı**, eksik dosya 0 |
| `cron.job` | `earnings_release` `*/30 * * * *` **aktif** (yanında `agency_jobs`, `wealth_jobs`, `push_queue_purge`…) |
| `agency_backfill_attribution(true,…)` kuru koşulu | `scanned 0`, `applied 0`, `items []` — hiçbir satır yazmadı |
| Atıf / ajans komisyon defteri | 0 / 0 (para üretilmedi) |
| `earnings_releases` | **30 satır** (zamanlayıcı çalışıyor, tekrar salım yok) |
| Cüzdan toplamları | bekleyen **477** + çekilebilir **401** = 878 minor (korunum, fire yok) |
| Ajanslar | 3 ajans · her birinde 1 aktif **owner** üyeliği + 1 anlaşma · kodlar `AG149AD463` (honey), `AGC9D472C7` (comfort zone), `AG6916002A` (Toprak) — hepsi **active**, süre **yok** |
| Doğrulama durumları | 3 ajans da `pending`, belge 0, ödeme profili 0 (beklenen: kimse belge yüklemedi) |
| Kimlik taklidi | Canlıda `request.jwt.claims` kurulunca `auth.uid()` doğru kullanıcıyı döndürüyor (`claim.sub` kurulu değil) — geri doldurmanın dayandığı mekanizma doğrulandı |

Kod kapıları: `npm run test:agency` **1626 kontrol geçti** (sözleşme testine 460000/450000/440000 eklendi),
`npx tsc --noEmit` (uygulama) temiz, ajans dosyalarında eslint hatası 0 (api.ts'teki 9 uyarı önceden var olan
`array-type` stil uyarıları), panel derlemesi `tsc --noEmit` + `vite build` başarılı.

## Kalanlar (sıra sende)

1. Android derlemesi bitince Play Console > **Internal testing** > yeni AAB'yi yükle (**vc9**). Play
   internal linki/QR'ı ile kendi cihazında dene.
2. Derleme sonrası gerçek cihaz kontrolü: ajans paneli → Doğrulama kartı → belge yükle →
   "İncelemeye gönder" → `admin.sigochat.com` üzerinden kabul/ret.
3. Madde 7'nin canlı kısmı: QA hesabıyla `AG149AD463`/yeni kodlardan birini kullanarak gerçek atıf
   oluşturmak (para üretmez, tek atıf satırı yazar) — onayınla yapılır.
4. Aşama 2 (Global Partner entegrasyonu): enum genişletme + başvuru→ajans dönüşümü + muhasebe
   görünümü migration'ları (480000+).
