# Web → mağaza hunisi ölçümü — 2026-12-25

Soru: "Sitemizden kaç kullanıcı edindim ve kaç kişi Play/App Store'a yöneldi?"
Cevap iki katmanlı: **bugün ölçülen** ve **ölçülmesi için dağıtım gereken**.

## 1. Bugünkü canlı rakamlar (Supabase, `source='web'`)

| Metrik | Değer |
| --- | --- |
| Benzersiz web ziyaretçisi (`visitor_sessions.visitor_key`) | 2.844 |
| Web oturumu | 3.212 |
| Sayfa görüntüleme (`visitor_events.type='page_view'`) | 24.008 |
| Web aksiyon satırı | 3.073 (tamamı `telegram_entry`) |
| **`store_click` (kendi DB'mizde mağaza tıklaması)** | 25.12 öncesi **0**; bugün 3 (test tıkları) |
| İndirme sayfasını gören oturum (`%download%`) | 39 oturum / 66 görüntüleme |
| `user_acquisition` satırı | 448 |
| — içinden `install_referrer` dolu | 2 (ikisi de organik `play.google.com`) |
| — içinden `utm_source` dolu | 0 |
| Web oturumu ↔ kullanıcı eşleşmesi (`user_id` dolu) | 0 |
| Son 7 gün | 2.331 web ziyaretçisi / 745 kayıt |

Kanıt tabanlı sonuç: **web sitesinden gelen kurulum sayısı bugün 0 olarak ölçülüyor.**
Üç ölçüm boşluğu var: (a) mağaza tıklamaları yalnızca GA4'te ve consent banner'ına
bağımlı, kendi veritabanımıza hiç yazılmıyor; (b) `attribution/capture.ts` sadece
2026-12-24 anlık görüntüsünde var, mağazadaki kurulu build'lerde yok (expo-updates
kapalı), bu yüzden `install_referrer` toplanamıyor; (c) web oturumları `user_id`
taşımıyor, "ziyaretçi → kayıt" bağı kurulamıyor.

## 2. Kapatılan boşluk: birinci taraf `store_click`

İki dosya, GA4 ve consent'ten bağımsız çalışır:

- `cloudflare/src/activity.ts` → `handleWebActivity` artık `type='action'` kabul eder;
  `visitor_events` satırı `source='web', type='action', name='store_click'` olarak
  `metadata` ile yazılır. Oturum yoksa rate-limit'li sessiz oturum açar.
- `sigo-web/public/activity.js` → capture-phase tıklama dinleyicisi: Play/App Store
  hostname'i (veya `data-track-store`) bulunan her `a[href]` için
  `{store, slot, language, utm_source..utm_term}` beacon'lar. Play bağlantılarındaki
  işareti `referrer=` yükünün içinden çözer. `window.sigoActivity.action()` dışa açık.

Doğrulama (2026-12-25): yerel sunucu + gerçek tarayıcı, `/en/download/` üzerinde
`#play`, `#playtagged`, `#apple`, `#other` tıklamaları → 3 `store_click` + 1 `view`,
`language:"en"`, Play `referrer` çözülmesi doğru, `example.com` için olay yok.
`node --check` ve `cloudflare/` içinde `npx tsc --noEmit` temiz.

**Dağıtım sonrası bulunan ikinci boşluk:** `sigo-web/src/worker.js` içindeki
`proxyActivity()` gövdeyi beyaz listeyle yeniden kuruyor ve `name` / `meta` alanlarını
düşürüyordu; canlı tıklama bu yüzden Worker'a `type:'action'` ama adsız gidiyordu.
Alanlar proxy'ye eklendi (ad 60 karaktere kırpılır, meta yalnızca düz nesne).

Canlı test (2026-12-25 19:33 UTC, sigochat.com üzerinden gerçek tarayıcı):
`/en/download/` sayfasında 3 mağaza bağlantısı → `visitor_events` içinde 3 satır:

```
name=store_click  store=google_play  slot=body  lang=en  utm_source=sigochat  utm_medium=seo-download
name=store_click  store=google_play  slot=body  lang=en  ...
name=store_click  store=app_store    slot=body  lang=en  ...
```

Bu 3 satır test tıkıdır; raporlarda "1" ziyaretçi olarak görünür.

## 3. Durum ve kalan sıra

1. ~~`cloudflare/` Worker dağıtımı~~ **YAPILDI** — `tire-media-api`
   sürüm `ec9848f8-dc36-4c8c-a9b5-785b9818394a`. Kanıt: `type:'action'` isteği artık
   `invalid_type` değil `invalid_name` dönüyor, `/health` 200.
2. ~~`sigo-web` dağıtımı~~ **YAPILDI** — sürüm `30fa7859-ec1e-4d5e-9180-0e0ad62f243a`,
   `ASSET_VERSION` `20261223b` → `20261225a` (bir yıllık immutable önbellek kırımı için).
   Kanıt: canlı `/activity.js` içinde `store_click`, sayfa `?v=20261225a` istiyor.
3. **Yeni Android (ve iOS) build'i** hâlâ gerekiyor → `captureFromUrl` +
   `captureInstallReferrer` mağazadaki sürüme girsin; aksi halde kurulum atfı hep 0 kalır.
4. Zorunlu değil ama paralel: GA4 `download_click` (consent'e takılı) ile
   kendi `store_click` sayımızı haftalık karşılaştır.


## 4. Sorgular (yine kullanılabilir)

```sql
-- Huni özeti
select
  (select count(distinct visitor_key) from visitor_sessions where source='web')  as web_uv,
  (select count(*) from visitor_sessions where source='web')                     as web_sessions,
  (select count(*) from visitor_events where source='web' and type='page_view')  as web_views,
  (select count(*) from visitor_events where source='web' and name='store_click') as store_clicks;

-- Mağazaya yönelme: mağaza + slot + gün
select created_at::date as day,
       metadata->>'store' as store,
       metadata->>'slot'  as slot,
       count(*) as clicks,
       count(distinct session_id) as sessions
from visitor_events
where source='web' and name='store_click'
group by 1,2,3 order by 1 desc, 4 desc;

-- Web kaynaklı kurulum (yeni build sonrası anlam kazanır)
select created_at::date as day, channel, utm_source, utm_medium, count(*)
from user_acquisition
where coalesce(btrim(utm_source),'') <> '' or coalesce(platform,'') = 'web'
group by 1,2,3,4 order by 1 desc;
```

Yerel koşucu: `node .tmp/q.cjs .tmp/qv.sql` (salt-okunur Supabase sorguları).
