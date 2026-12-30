# Trafik kaynağı ölçümü — 2026-12-28

Soru: "Bu kişi sitesine/app'ine nereden geldi — ChatGPT'den mi, Google'dan mı,
mağazadan mı, direkt mi?" Bu doküman ölçümün nasıl çalıştığını, canlı rakamları
ve bilinen sınırları anlatır.

## 1. Ne ölçülüyor

Yönetici panelinde iki ekran var:

- **Trafik Kaynağı** (`/traffic`) — `admin_traffic_sources` RPC'si. Kanal kırılımı,
  yapay zekâ asistanları, yönlendiren siteler, utm etiketleri, günlük akış,
  açılış sayfaları, mağaza tıklamaları ve kayıt kanalları.
- **Ziyaretçiler** (`/activity`) — tek tek oturumlar. Yeni **Nereden** sütunu,
  kanal süzgeci, "botları göster" anahtarı ve oturum detayında
  referrer / utm / hesabın kayıt kaynağı blokları.

Ölçülen kanallar: `ai_assistant` (chatgpt, gemini, perplexity, copilot, claude,
grok, deepseek, meta_ai, le_chat, other_ai), `organic_search`, `app_store`,
`direct`, `campaign`, `paid_ads`, `email`, `telegram`, `whatsapp`, `instagram`,
`tiktok`, `youtube`, `facebook`, `twitter_x`, `threads`, `linkedin`, `pinterest`,
`reddit`, `discord`, `snapchat`, `referral_site`, `app_open`, `unknown`.

## 2. Mimari

```
sigochat.com  →  public/activity.js  →  sigo-web worker (proxyActivity)
                                          └─ referrer + query forwarding
                     →  tire.litxtech.com  →  POST /activity/web  (cloudflare/src/activity.ts)
                                                └─ INSERT visitor_sessions (referrer,
                                                   source_query, utm_*)
                                                   └─ DB tetikleyicisi siniflandirir
                                                      on_row_classify_visitor_source
                                                      → acquisition_classify()
                                                      → channel, sub_channel,
                                                        referrer_host, is_bot
```

Tek doğruluk kaynağı SQL'dedir: sınıflandırıcı `public.acquisition_classify`
üzerinde durur, Worker kendi kuralını tekrarlamaz; yazdıktan sonra kanalı
satırdan geri okur. Böylece kural değişikliği için Worker dağıtımı gerekmez.

Göç dosyası: `supabase/migrations/20270312000000_traffic_source_channels.sql`
(yeni kolonlar, tetikleyici, indeksler, `backfill_visitor_sources`,
`admin_traffic_sources`, güncellenmiş `admin_activity_sessions` /
`admin_activity_timeline` / `admin_activity_overview`).

## 3. Geçmişe dönük doldurma (çalıştırıldı)

`select public.backfill_visitor_sources(365, 6000)` üç turda **14.805 oturumu**
sınıflandırdı ve `remaining_unclassified = 0` verdi. Oturumun **ilk**
`page_view` olayının `metadata.referrer` / `metadata.query` değerleri kolonlara
taşındı; sınıflandırma tetikleyici tarafından yapıldı. Fonksiyon idempotenttir
(tekrar çalıştırma 0 satır günceller).

## 4. Canlı rakamlar (2026-12-28, tüm zamanlar)

| Ölçüm | Değer |
| --- | --- |
| Toplam oturum | 14.806 |
| Bot oturumu | **8.081 (%55)** |
| İnsan oturumu | 6.725 |
| Sınıflandırılmamış | 0 |

Botların kaynağı (user-agent'dan): `meta-webindexer` 5.747, `OAI-SearchBot`
1.400, `Baiduspider-render` 502, `Reflectionbot` 93, `Googlebot` 90,
`ExaSearchBot` 59. **Bu yüzden raporlar botları varsayılan olarak hariç tutar**;
"Botları dahil et" anahtarıyla açılır.

### Son 30 gün, site, botlar hariç

| Kanal | Ziyaretçi | Oturum | Mağaza tıklama | Ort. süre |
| --- | --- | --- | --- | --- |
| Arama motoru (organik) | 2.294 | 2.465 | 114 | 100 sn |
| Direkt giriş | 710 | 883 | 24 | 243 sn |
| **Yapay zekâ asistanı** | **261** | **271** | **143** | **169 sn** |
| Threads | 12 | 12 | 15 | 52 sn |
| Facebook | 12 | 12 | 0 | 31 sn |
| Uygulama mağazası | 8 | 8 | 0 | 154 sn |
| Başka site | 2 | 2 | 0 | 146 sn |
| Kampanya | 1 | 1 | 0 | — |
| Telegram | 1 | 1 | 0 | — |

### En önemli bulgu

Yapay zekâ trafiği hacim olarak küçük (**%7 ziyaretçi**) ama mağazaya
yönlendirmede en verimli kanal: 271 oturumdan **143 mağaza tıklaması**
(oturum başına 0,53). Organik aramada bu 2.465 oturumda 114 (oturum başına
0,046). Yani ChatGPT'den gelen ziyaretçi, Google'dan gelene göre
**~11 kat daha sık** mağaza bağlantısına tıklıyor.

Tüm zamanların yapay zekâ kırılımı: **271 oturum / 262 tekil ziyaretçi**,
tamamı ChatGPT. 257 oturum yalnızca `utm_source=chatgpt.com` etiketiyle
(referrer başlığı boş), 14 oturum `chatgpt.com` referrer'ıyla geldi.

Bugün (28 Aralık) siteye insan olan 98 tekil ziyaretçiden 25'i yapay
zekâsistanlarından geldi.

## 5. Bilinen sınırlar

- **İki ayrı katman, birleştirilmiş huni değil.** Web oturumları `user_id`
  taşımıyor; `visitor_key` ile hesap arasında köprü yok. Bu yüzden "X
  kanalından gelen kaç kişi kayıt oldu" sorusu **kanal bazında cevaplanamaz**;
  panelde ziyaret kanalları ve kayıt kanalları (`user_acquisition`) yan yana,
  ayrı bloklar olarak gösterilir. Köprü için `activity.js`'in ziyaretçi
  kimliğini kayıt isteğine eklemesi gerekir (uygulama derlemesi gerektirir).
- **Etiketsiz ChatGPT trafiği.** Ekim 2026 sonrası bazı ChatGPT sürümleri
  `utm_source` eklemiyor ve referrer'ı `gpt.openai.com` gibi farklı
  gönderebiliyor; bunlar "Direkt giriş"e düşer. `ai_assistant` sayısı **alt
  sınırdır**.
- **`app_open`** bir "kaynak" değil, uygulamanın ana ekrandan açılmasıdır;
  reklam/attribution ölçümü App Store Connect / Play Console tarafındadır.
- **Referrer kaybı.** HTTPS→HTTPS geçişlerinde `Referrer-Policy` ve iOS
  özelinde engelleme nedeniyle kaynak bilgisi hiç gelmeyebilir; bu oturumlar
  `direct` görünür.
- Backfill 365 günlük pencereyle çalıştı; daha eski oturum yok.

## 6. Çalıştırma notları (tekrar gerektiğinde)

```bash
# canliya uygulama (idempotent)
node .scratch/migraw.mjs supabase/migrations/20270312000000_traffic_source_channels.sql

# gecmise donuk siniflandirma (kalan 0 olana kadar tekrarla)
# select public.backfill_visitor_sources(365, 6000);

# cevrimdisi dogrulama (73 oneri)
node .tmp/star-check/traffic-run.mjs
```

Yeni kolon/kanal kuralı eklemek için tek yer `acquisition_classify` dal
sırasıdır: `direct → kendi sitemiz → paid_ads → oauth → ai_assistant →
app_store → email → organic_search → sosyal → campaign → referral_site`.
Sıra önemlidir; ör. `play.google.com` organik aramadan önce yakalanmalıdır.
