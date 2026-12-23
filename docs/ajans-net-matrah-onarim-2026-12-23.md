# Ajans komisyonunda brüt/net matrah onarımı — özet ve uygulama kaydı

Tarih: 2026-12-23 · Kapsam: Analiz raporundaki 5. madde (`revenue_basis` tutarsızlığı)

## Sonuç

**Uygulandı.** `20270228440000_agency_net_basis.sql` 2026-12-23 14:40 UTC'de canlıya tek transaction olarak uygulandı; canlı doğrulama sorguları aşağıdaki "Uygulama sonrası canlı durum" bölümünde. Geriye dönük hiçbir kayıt değişmedi (ajans para defterleri hâlâ 0 satır).

Komisyon oranlarına dokunulmadı: acquisition %20, creator_revenue %20, iki plan da `net_after_platform` olarak duruyor.

## Uygulama sonrası canlı durum (ölçüldü)

| Kontrol | Sonuç |
|---|---|
| `agency_provider_net_rates` | 6 seed satırı, RLS açık, 0 politika, tablo yorumu tanımlı, 2 indeks |
| İzinler | `anon` ve `authenticated`: tablo okuma yok, helper çağrısı yok · `service_role`: select + execute |
| Canlı helper matematiği | Apple kesintisi 8500 bps, Play 8500, tanımsız sağlayıcı 10000 fallback |
| Gerçek ödeme üzerinden | `$26,92` Apple ödemesi → net matrah **2288**; çözülemeyen kaynak → brüt **2692** (geri dönüş doğru) |
| `agency_record_referral_event` | 1 overload, `security definer`, gövde `agency_event_net` kullanıyor, imza değişmedi |
| Ajans para defterleri | ledger 0 · events 0 · wallet_tx 0 · payouts 0 (değişmedi) |
| Planlar | `acquisition:2000:net_after_platform` · `creator_revenue:2000:net_after_platform` |
| Göç kaydı | `20270228440000` artık `supabase_migrations.schema_migrations` içinde |


## Sorun neydi

Komisyon planı "platform kesintisinden sonraki net üzerinden hesapla" diyor. Ajans edinme komisyonunu yazan fonksiyon ise matrahı **ham sipariş tutarından (brüt)** hesaplıyordu. Yani ajanslara planlanandan fazla komisyon birikecekti. (creator_revenue hattı zaten neti kullanıyordu; hata yalnızca edinme hattındaydı.)

## Ne değişiyor

Yeni tablo `agency_provider_net_rates` sağlayıcı başına "kesinti sonrası kalan pay"ı tutuyor (10000 = brüt):

| Sağlayıcı | Kalan pay | Anlamı |
|---|---|---|
| apple_app_store | 8500 | Apple komisyonu %15 (Small Business Program) |
| google_play | 8500 | Play komisyonu %15 (ilk 1M USD) |
| utopay | 9650 | Web tahsilat işleme ücreti ~%3,5 |
| stripe | 9710 | Stripe işleme ücreti ~%2,9 |
| web_checkout | 9650 | Web kasası |
| qa_test | 10000 | Sentetik test sağlayıcısı, kesinti yok |

Edinme komisyonu artık `brüt × kalan pay` üzerinden birikiyor. Sağlayıcı çözülemezse **brüt döner** (sessizce küçültme yapılmaz, eski davranış korunur). Deftere ayrıca `gross_amount_minor` (gerçek brüt) ve `note` (`basis=…; gross=…; net=…`) yazılıyor, böylece muhasebe brüt/net farkını kayıttan okuyabiliyor.

Somut örnek — Apple üzerinden $26,92 alış:

- Önceki: matrah 2692 → ajansa biriken **$5,38**
- Şimdi: matrah 2288 (%85) → ajansa biriken **$4,58**

## Canlı verinin güncel durumu (uygulama öncesi ölçüldü)

| Ölçü | Değer |
|---|---|
| agency_commission_ledger | 0 satır |
| agency_referral_attributions / events | 0 / 0 |
| agency_wallet_transactions / payouts | 0 / 0 |
| Ajans sayısı (doğrulanmış) | 3 (0 doğrulanmış) |
| creator_revenue komisyonu (aktif üye) | 0 (0) |
| earnings_ledger / earnings_releases | 56 / 0 |
| Son 90 gün ödenmiş ödeme | 8 × apple_app_store ($26,92) + 1 × qa_test ($39,99) |

Ajans defterleri boş olduğu için bu düzeltme **hiçbir mevcut kaydı değiştirmiyor**, yalnızca bundan sonra birikecek komisyonların matrahını doğruyor.

## Test kanıtı (çevrimdışı, gerçek şema üzerinde)

Tam göç zinciri PGlite üzerinde ayağa kaldırılıp gerçek RPC'ler çağrıldı; **79 doğrulama, 0 hata**.

- Uçtan uca: başvuru → yönetici onayı → kod üretimi → `agency_apply_code` atfı → kayıt eventi → ödeme → **net matrahlı komisyon** → cüzdan `pending` → bekleme süresi → `available` → ödeme profili doğrulama → ödeme talebi → yönetici "paid".
- Kontrol grubu: `revenue_basis = 'gross'` olan ajans eskisi gibi brüt üzerinden birikmeye devam ediyor (5000 → taban 5000 → komisyon 1000).
- Güvenlik: `anon` ve `authenticated` yeni tabloyu okuyamıyor, helper'ları çağıramıyor; düz kullanıcı ajans para tablolarını hiç göremiyor; ajans A, ajans B'nin cüzdan/kod verisini çekemiyor ama kendi verisini çekebiliyor.
- Para değişmezliği: komisyon, cüzdan hareketi ve kazanç defteri satırları silinemiyor; ödeme satırı, kendisine bakan kayıt referansıyla korunuyor.
- Geriye dönük uyumluluk: `agency_record_referral_event` imzası ve izin listesi (ACL) canlıdaki ile birebir aynı — mağazadaki 1.2.0 yapıları etkilenmez.

Test dosyası: `.scratch/agency-net-basis-check.mjs` (çevrimdışı; canlıya hiçbir şey yazmaz).

## Dokunulan ve dokunulmayan nesneler

Yalnızca eklemeli: 1 yeni tablo + 2 yeni helper fonksiyon + 1 fonksiyonun imzası korunarak yeniden tanımı.

Korunanlar: 24 ajans tablosu, komisyon motoru oranları, tetikleyiciler, cüzdan, ödeme akışı, RLS politikaları, audit log, 12 sekmeli ajans paneli, yönetici modülleri.

## Uygulama sonrası yapılanlar

1. `20270228440000_agency_net_basis.sql` canlıya uygulandı (tek transaction, sonunda `notify pgrst, 'reload schema'`).
2. Canlı doğrulama sorguları çalıştırıldı: tablo + 6 seed satır, izinler, fonksiyon tanımı/ACL, ajans defterlerinin hâlâ 0 satır olduğu (yukarıdaki tablo).
3. Kalan: onaylı QA hesabıyla, para kaydı uydurmadan atıf zincirinin canlıda görülmesi (başvuru → kod → atıf → kayıt eventi; komisyon doğması için gerçek ödeme gerekir, uydurma kayıt açılmayacak).


## Bekleyen iki ayrı karar (bu onayın dışında)

- **creator_revenue komisyonları şu anda doğmuyor:** `finance_settings.earnings_hold_hours` NULL olduğu için `release_all_matured_earnings()` hiçbir kazanç serbest bırakmıyor (56 kazanç satırı, 0 release) ve bu yüzden ajans creator komisyonu da hiç yazılmıyor. Ayrıca bu fonksiyonu çağıran hiçbir zamanlanmış görev yok (ajans komisyonlarını serbest bırakan `agency_jobs` cron'u 10 dakikada bir çalışıyor ama kazanç release'ini çağırmıyor). Para akışını etkileyen bu değişiklik ayrıca onay istiyor.
- **creator hattında `gross_amount_minor` matrahı taşıyor** (3000 değil 2100 yazılıyor); gerçek brüt `earnings_ledger`'da duruyor. Tutar doğru, yalnızca etiket eksik. Muhasebe görünümünde brüt, kazanç defterinden okunacak; istenirse ayrı küçük bir düzeltmeyle deftere gerçek brüt yazılabilir.
