# Sigo — mevcut durum analizi ve büyüme yolu (2026-12-25)

Tüm sayılar canlı veritabanından (Supabase `jcgrzizdcnelaitenczl`) aynı gün çekildi.
Sorgular: bu dosyanın §6'sında.

## 1. Web sitesi (sigochat.com) — trafiği var, getirisi ölçümsüz

| Metrik | Değer |
| --- | --- |
| Benzersiz ziyaretçi (14 Aralık'tan beri) | 2.844 |
| Oturum / sayfa görüntüleme | 3.212 / 24.008 |
| Oturumların süresi | %36 ≤3 sn, %42 4–30 sn, %22 30 sn+ |
| Bot/kravlayıcı oturum payı | 615 / 3.241 = **%19** |
| Ülke dağılımı (UV) | US 787, TR 303, BR 138, DE 80, IN 71, ES 72, TH 68, EG 61 |
| İndirme sayfasını gören oturum | 39 |
| **Mağazaya yönlendirme (kendi DB)** | 25.12'de açıldı — öncesi **0** |
| **Web'den atfedilebilen kurulum** | **0** |

Sonuç: SEO sitesi ~300–500 ziyaretçi/gün getiriyor ama bugüne kadar hiçbirinin
mağazaya gidip gitmediği kayıt altına alınmıyordu. Sayfa hacmi (11.630 dizinlenebilir
sayfa) artık trafik üretiyor; **üretmediği şey dönüşüm.**

## 2. Kayıt tarafı — hesap geliyor, kullanıcı gelmiyor

| Metrik (son 7 gün) | Değer |
| --- | --- |
| Yeni hesap | 747 (günde 116–130) |
| Giriş yöntemi | Google 328, Apple 105, e-posta 12 (425'i OAuth avatarlı) |
| Kayıt patlaması | 20.12'de 5 → 21.12'de 50 → 23.12'de 112 (Apple 24 → 40) |
| `profiles.avatar_url` dolu | 55 / 871 = **%6** |
| `profiles.bio` dolu | 27 / 871 = **%3** |
| Cinsiyet | erkek 517 (**%86**), kadın 89 (**%15**), boş 240 |
| Keşfe açık kadın | 87 |
| Mesaj atan | 160 / 747 = **%21** |
| Arama başlatan | 171 / 747 = %23 · arkadaşlık isteği %14 |

## 3. Değer anı çökmüş — asıl sorun burada

| Gün | Arama | Bağlanan | Bağlanma |
| --- | --- | --- | --- |
| 12.12 | 27 | 15 | **%56** |
| 20.12 | 50 | 6 | %12 |
| 23.12 | 165 | 15 | %9 |
| 24.12 | 383 | 32 | %8 |
| 25.12 | 370 | 15 | **%4** |

- Konuşmaların **1.069 / 1.234'ü (%87) tek taraflı** — karşı taraf hiç yazmıyor.
- 25.12'de 1.811 mesaj **40 kişiden** geldi (kişi başı ~45): otomatik mesaj akışı
  gerçek etkileşim gibi görünüyor, ölçümü kirletiyor.
- Ödeme tarafında görünen `purchase_failed` 535 / `checkout_failed` 483 satırı
  **ölçüm kirliliği**: 553'ü tek iOS hesabından (kurucu cihazı, takılı StoreKit
  işlemi) geliyor. Gerçek kart kanalında 30 günde 9 sipariş, 0 ödeme; mağaza
  kanalları çalışıyor (Apple 12 ödemeli/$52.88, Google 6/$75.94). Ayrıntı ve
  bulunan hata: `odeme-sizintisi-2026-12-25.md`.

## 4. Teşhis

1. **Kıtlık kadın arzında, trafikde değil.** %86 erkek kullanıcının 87 keşfe açık
   kadınla eşleştiği bir yapıda bağlanma oranı %4'e düşer; SEO, reklam veya ajans
   bunun üstüne hiçbir şey ekleyemez — daha çok erkek getirir, daha çok yakar.
2. **Profil kabuk.** OAuth avatarı `profiles`'a kopyalanmıyor; keşfet/akış boş görünüyor.
   Her yeni kullanıcıya boş bir vitrin gösteriliyor.
3. **Ölçüm kör noktası yeni kapandı.** Mağaza tıklaması ve kurulum atfı için build
   gerekiyor; web tarafı bugün itibarıyla çalışıyor.
4. **UGC/SEO sayfaları için içerik yok.** 25 post, %6 avatar → herkese açık
   profil/post sayfaları bugün açılsa "scaled content abuse" olur (§5-e).

## 5. Yol (öncelik sırası)

**a) Hafta 1 — sızıntıyı ölç ve kabuğu doldur** *(25.12'de yapıldı, bkz.
`avatar-aynasi-2026-12-25.md`)*
- OAuth avatarı artık kayıtta değil ama sunucuda (Worker cron) `profiles.avatar_url`
  + `avatar_key`'e yazılıyor. Doluluk %6 → **%16** (58 → 141 profil). Planlanan
  %55 tavanı tutmadı: Apple girişleri (298 hesap) hiç fotoğraf vermiyor, Google
  fotoğraflarının ~%70'i harf/siluet placeholder'ı — kopyalanmadı, çünkü
  uygulama avatar yokken kendi baş harf kutusunu çiziyor. Kalan boşluk
  teknik değil, "kullanıcı fotoğraf yüklemiyor" davranışı.
- Kart ödeme kanalı: "483 satırlık sızıntı" yanlış teşhisti (bkz. §3). Gerçek hata:
  `CoinPurchaseSheet` ve `CallCoinShop` ödeme bağlantısını hiç açmıyor — düzeltme
  `odeme-sizintisi-2026-12-25.md` §5'te, build bekliyor.
- `store_click` ölçümü için 7 gün veri topla: hangi dil/sayfa/mağaza yönlendiriyor.

**b) Hafta 1–2 — ilk 60 saniye (aktivasyon)**
- Kayıt sonrası hedef: "sana yazan biri var" hissi → yanıt oranı yüksek havuza
  (PH/VE/TR/UA) eşleşme; boş keşfet yerine filtrelı listeleme.
- Cevapsız aramada 30 sn içinde mesaj bırakma akışı; erkek tarafına "yanıt alma
  olasılığı" geri bildirimi.
- Otomatik mesajları ölçümde ayrı `name` ile işaretle, metrikleri gerçek etkileşim
  üzerinden yeniden kur.

**c) Hafta 2–5 — kadın arzı (tek gerçek büyüme kısıtı)**
- Mikro-influencer + creator programı: PH, VE/CO, TR, UA. Mevcut **%60 creator payı
  değişmeden**, ajans ağı üzerinden davet (ajans yalnızca kendi creatorlarını görür).
- Creator tarafında değer önerisi dakika başı kazanç + hızlı ödeme; kadın kullanıcı
  deneyiminde güvenlik/gizlilik kontrolü öne çıkarılır.
- Ölçüt: kadın keşfe açık sayısı 87 → 400, bağlanma oranı %4 → %25.

**d) Hafta 5+ — SEO/UGC sayfaları (eşikler sağlanınca)**
- Eşik: avatar+bio'lu profil ≥ 500, `review_safe` + altyazılı post ≥ 1.000.
- Sıra: (1) `noindex,follow` paylaşım linkleri → sosyal/WhatsApp trafiği;
  (2) eşikleri geçen profiller `index,follow` + `ProfilePage` schema + kendi sitemap;
  (3) post sayfaları yalnızca denetimli ve özgün içerikli olanlar.
- 25.12 öncesi hiçbir profil/post sayfası indekslenmeye açılmaz.

**e) Neden şimdi değil:** 871 kabuk profil + 25 post ile açılacak UGC sayfaları,
11.630 sayfalık mevcut SEO varlığının domain kalite sinyalini aşağı çeker; ayrıca
kullanıcı fotoğrafının Google'a açılması rıza + kaldırma akışı gerektirir (KVKK/GDPR).

## 6. Sorgular (tekrar koşulur)

```sql
-- web hunisi
select count(distinct visitor_key) uv, count(*) sessions from visitor_sessions where source='web';
select count(*) from visitor_events where source='web' and name='store_click';
-- bot payı
select case when user_agent ilike '%bot%' or user_agent ilike '%spider%'
              or user_agent ilike '%crawl%' or coalesce(btrim(user_agent),'')='' then 'bot'
              else 'insan' end as ua, count(*)
from visitor_sessions where source='web' group by 1;
-- profil doluluk + cinsiyet
select coalesce(nullif(gender,''),'(bos)') g, count(*) toplam,
       count(*) filter (where coalesce(nullif(btrim(avatar_url),''),'') <> '') avatarli
from profiles group by 1 order by 2 desc;
-- kayıt → ilk etkileşim
with coh as (select id from auth.users where created_at >= current_date - 7)
select (select count(*) from coh) kayit,
       (select count(distinct sender_id) from messages where sender_id in (select id from coh)) mesaj,
       (select count(distinct caller_id) from calls where caller_id in (select id from coh)) arama;
-- arama bağlanma oranı (günlük)
select created_at::date d, count(*) aranan,
       count(*) filter (where coalesce(duration_seconds,0) > 0) baglanan
from calls where created_at >= current_date - 13 group by 1 order by 1;
-- tek taraflı konuşma oranı
with conv as (select conversation_id, count(distinct sender_id) sides from messages group by 1)
select count(*) filter (where sides = 1) tek_taraf, count(*) toplam from conv;
```
