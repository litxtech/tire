# Sigo Ajans Programı — Genel Analiz

**Tarih:** 23 Aralık 2026 · **Kaynak:** canlı Supabase (proje `jcgrzizdcnelaitenczl`), `agency_*` / `payments` / `user_acquisition` tabloları

---

## 1. Bir cümlelik cevap

**Ajansların kazancı şu an 0 USD.** Program altyapısı (tablolar, komisyon motoru, tetikleyiciler, cüzdan, ödeme akışı, admin + mobil panel) kurulmuş ve canlı; ancak kullanıcı tarafında ajans kodunu bağlayacak akış ekranlara takılı olmadığı için hiçbir kullanıcı bir ajansa atfedilemiyor, dolayısıyla komisyon üreten tek satır bile yok.

---

## 2. Rakamlarla şu anki durum

| Metrik | Değer |
| --- | --- |
| Aktif ajans | **3** (üçü de `verification_status = pending`) |
| Ajans komisyon defteri satırı | **0** |
| Cüzdan bakiyeleri (available / pending / on hold) | **0 / 0 / 0** (2 cüzdan, lifetime_paid = 0) |
| Ödeme (payout) talebi | **0** |
| Ödeme profili | **0** |
| Temsilci (representative) | **0** |
| Ekip üyesi | **2** (sadece iki owner, staff yok) |
| Yönetilen yayıncı (creator membership) | **1** — kendi QA hesabın, durumu `invited/pending` |
| Referans kodu | **1** — `honey` ajansının kodu `AG149AD463`, durumu **paused** |
| Ajansa atfedilen kullanıcı | **0** |
| Referans etkinliği (referral event) | **0** |
| Geri alınan (reverse) komisyon | **0** |
| Ajans başvurusu (uygulama içi) | 3 → 2 onaylı (21 Ara), 1 geri çekilmiş |
| Web'den (sigochat.com) başvuru | 2 creator başvurusu (17 Ara, `submitted`), **0 ajans başvurusu** |

### Ajanslar kim?

| Ajans | Ülke | Sahip | Onay | Durum |
| --- | --- | --- | --- | --- |
| Toprak | TR | support@litxtech.com (senin QA hesabın) | 13 Ara | doğrulama bekliyor, plan var, 1 davetli yayıncı |
| honey | PH | nicabasilan2@gmail.com | 21 Ara | doğrulama bekliyor, tek kodu **durdurulmuş** |
| comfort zone | FR | sbocalig5@gmail.com | 21 Ara | doğrulama bekliyor, **hiç kodu yok** |

Yani gerçek dış ajans sayısı **2**, ikisi de onaylanalı 2 gün oldu ve ikisi de henüz link paylaşır durumda değil.

---

## 3. Program ne işe yarıyor (tasarlanan model)

Ajans = Sigo'ya dışarıdan **kullanıcı** ve **yayıncı** getiren ortak (medya ajansı, influencer menajeri, topluluk yöneticisi). İki gelir kalemi var, ikisi de canlıda **%20** olarak seed edilmiş:

1. **Edinme komisyonu (acquisition):** ajansın linki/koduyla gelen kullanıcının ilk satın alımının net tutarı üzerinden %20.
2. **Yayıncı geliri komisyonu (creator_revenue):** ajansın yönettiği yayıncının ürettiği kazanç üzerinden %20.

Yaşam döngüsü: komisyon `pending` doğar → `commission_hold_days` olgunlaşma süresinden sonra `released` olur → ajans cüzdanında `available`'a geçer → ajans ödeme profili + doğrulama ile payout çeker. İade/chargeback olursa otomatik ters kayıt düşer (append-only, para kayıtları silinmez).

Motor tarafında eksik yok — tetikleyiciler canlıda doğrulandı:

- `payments` → `agency_payments_qualified` (first_purchase)
- `vip_subscriptions` → `agency_vip_qualified` (first_subscription)
- `earnings_releases` → `agency_earnings_release_qualified` (yayıncı komisyonu)
- `payment_refunds` + `earnings_clawbacks` → otomatik geri alma
- Worker günlük bakımı: `agency_release_matured_commissions` + `agency_refresh_creator_performance` çalışıyor (`creator_performance_daily` 26 satır / 20 yayıncı, 11–23 Aralık güncel)

**Sorun motorun değil, borunun bağlı olmaması.**

---

## 4. Neden para üretmiyor — üç ayrı tıkanma

### 4.1 Bağlama (attribution) hattı ekranlara takılmamış — en kritik madde

- `agency_apply_code(p_code, p_source)` RPC'si canlıda var ve `authenticated` yetkili.
- İstemci sarmalayıcısı yazılmış: `app/src/features/agency/api.ts:208`.
- **Ama hiçbir ekran bu fonksiyonu çağırmıyor** (tüm `app/src` + `sigo-web/src` taraması: 0 kullanım). Kayıt ekranında, onboarding'de veya ajans panelinde "kod gir / linki aç" akışı yok.
- `AttributionGate` + `features/attribution/capture.ts` `agency_code` parametresini URL'den okuyor, **ancak sadece `record_user_acquisition` ile pazarlama analiz tablosuna (`user_acquisition`) yazıyor.** Bu tablo komisyon motorunu beslemiyor; komisyon motoru `agency_referral_attributions` satırı arıyor.

Kanıt (146 acquisition kaydı, 10–23 Aralık):

| Kanal | Sayı |
| --- | --- |
| `unknown` | 121 |
| `direct` | 25 |
| `agency` | **0** |
| agency_code dolu kayıt | **0** |
| invite_code dolu kayıt | **0** |

Yani bugün ajans linkiyle gelse bile kullanıcı ajansa sayılmıyor. Bu düzeltilmeden programın gelir üretmesi matematiksel olarak imkânsız.

### 4.2 Platform ödeme hacmi henüz çok küçük

| Dönem: 11–23 Aralık | Değer |
| --- | --- |
| Gerçek ödenen sipariş (qa_test hariç) | 8 sipariş / **26,92 USD** / 7 kullanıcı (hepsi Apple App Store) |
| QA siparişi | 1 / 39,99 USD |
| İade edilmiş | 2 / 119,98 USD |
| Başarısız deneme | 5 / 43,99 USD |
| VIP abonesi | **0** |
| Kullanıcı profili | 565 (son 7 günde 513) · çağrı 390 |

%20 komisyonla, bugünkü tüm platform cirosunu tek bir ajansa atfetsen bile ortaya çıkacak rakam **~5 USD**. Ajans programının anlamlı olması önce ödeme hacminin büyümesine bağlı.

### 4.3 Yayıncı tarafı henüz settlement'a girmedi

`earnings_releases` = **0 satır**. Yayıncı kazanç defteri (`earnings_ledger`) 56 satır olsa da serbest bırakma (release) akışı henüz işlemediği için `creator_revenue` komisyonunu doğuran tetikleyici hiç çalışmıyor. Ajansın ikinci — ve uzun vadede asıl sürdürülebilir — gelir kalemi şu an kapalı.

### 4.4 Doğrulama ve ödeme profili boşluğu

Üç ajans da `verification_status = pending`, ödeme profili sayısı 0. Komisyon üretilse bile ajanslar parayı çekemez durumda; uyarı/kuyruk mekanizması da çalışmıyor.

---

## 5. Tespit ettiğim bir tutarsızlık (para doğru hesaplanmıyor)

Komisyon planı `revenue_basis = net_after_platform` diyor (yani platform kesintisi düşülmüş net üzerinden %20). Oysa ödeme tetikleyicisi taban olarak **ham sipariş tutarını** geçiriyor:

```sql
perform public.agency_record_referral_event(
  new.user_id, 'first_purchase', new.id::text, new.amount_minor, new.currency::text
);
```

`agency_plan_compute()` yalnızca oranı uyguluyor, `revenue_basis`'e göre hiçbir indirim yapmıyor. Sonuç: komisyonlar kağıt üstündeki "net" değil **brüt** üzerinden birikir — ajanslara planlanandan fazla ödeme doğar. Hacim büyümeden önce netleştirilip tek yerde uygulanmalı.

---

## 6. Gerçekçi ölçek senaryosu

| Ayda ödenen sipariş | Ort. sepet | Platform cirosu | Tek ajans %20 tam atıfta | 10 ajansa eşit dağılırsa |
| --- | --- | --- | --- | --- |
| bugünkü hız (~20) | 3,37 USD | ~67 USD | ~13 USD | ~1 USD |
| 1.000 | 3,37 USD | 3.370 USD | 674 USD | 67 USD |
| 10.000 | 3,37 USD | 33.700 USD | 6.740 USD | 674 USD |

Ajans programı bugünkü hacimde bir gelir kanalı değil, **hazır altyapılı bir büyüme kaldıracı**. Önce kullanıcı ve ciro, sonra ajans sayısı büyümeli.

---

## 7. Önerilen aksiyonlar (öncelik sırası)

1. **Bağlama hattını kapat.** `AttributionGate` oturum açtığında, yakalanan `agency_code` için `agency_apply_code` çağrısı ekle (veya kayıt akışına ajans kodu alanı koy). Bu tek değişiklik olmadan program para üretmez.
2. **Ajans panelinde paylaşım akışını görünür yap.** Onaylanan ajansa otomatik aktif kod + kopyalanabilir link (`?ag=`) ver; `honey`'in kodu paused, `comfort zone`'un kodu yok — onay sonrası kimse yönlendirilmemiş.
3. **Doğrulama kuyruğu aç.** 3 ajans da pending; doğrulanmazsa payout çekilemez. Ajans panelinde ve admin'de net bir "doğrulanmayı bekliyor" durumu ve tamamlama adımı göster.
4. **Uçtan uca bir ödeme turu test et.** 0 payout / 0 payout profili var; başvuru → komisyon → olgunlaşma → cüzdan → payout zinciri gerçek veriyle hiç dönmedi.
5. **`revenue_basis` tutarsızlığını düzelt** (brüt mü net mi, tek yerde hesapla).
6. **Yayıncı release akışını devreye al.** `creator_revenue` komisyonu, programın uzun vadeli yakıtı; `earnings_releases` çalışmadan ajanslara sadece cüzi edinme komisyonu doğar.
7. **Kısa vadede beklentiyi yönet.** Ajans sayısını artırmak (başvuru onaylarını hızlandırmak) gelir artırmaz; önce ödeme dönüşümü ve kullanıcı hacmi.

---

## 8. Özet tablo

| Boyut | Durum |
| --- | --- |
| Altyapı / şema | Hazır, 24 tablo, RLS + append-only korumalar, denetim kaydı çalışıyor |
| Komisyon motoru | Canlı tetikleyiciler bağlı, planlar seed'li (%20 + %20) |
| Ajans paneli (web + mobil) | 12 sekme, onay akışı çalışıyor |
| Gerçek ajans sayısı | 2 (PH + FR), 2 günlük |
| Kullanıcı bağlama akışı | **Kapalı — ekranlara takılmamış** |
| Üretilen komisyon | **0 USD** |
| Çekilen ödeme | **0 USD** |
| Platform cirosu (12 gün) | 26,92 USD gerçek + 39,99 USD QA |
| Yayıncı settlement | **0 release** → ikinci gelir kalemi kapalı |
