# Sigo Hikâye (Story) — Teknik Plan ve Ürün Taslağı

Tarih: 2026-12-26 · Kapsam: `app/` (Expo SDK 58), `supabase/migrations/`, `cloudflare/`, `admin/`

Bu doküman "Instagram'da nasıl ise birebir aynısı" isteğinin bu kod tabanında nasıl
karşılık bulacağını, hangi mevcut parçaların yeniden kullanılacağını ve hangi
noktalarda yeni iş gerektiğini anlatır. Kod örnekleri taslaktır; uygulanmadan önce
typecheck/lint/migration kapılarından geçirilecektir.

---

## 1. Mimari özet (5 madde)

1. **Feed'e dokunmuyoruz.** `feed_posts` ayrı kalır; hikâye için `stories` +
   `story_media` adında kardeş tablolar gelir. Mevcut `feed_media` şablonu
   (position/kind/url/thumb_url/width/height/duration_ms/size_bytes) birebir
   kopyalanır, üstüne `overlays jsonb` ve `expires_at` eklenir.
2. **Okuma yalnızca RPC üzerinden.** `feed_posts`'ta olduğu gibi RLS açık,
   `anon`/`authenticated`'e hiçbir yetki yok; her şey `security definer` RPC'lerle
   döner. Böylece blok/restricted/gizli hesap kuralları `feed_post_json`'daki
   `feed_blocked()` korunumu hikâyede de otomatik geçerli olur.
3. **Süre dolması istemcide değil sunucuda hesaplanır.** `expires_at` kolonu ve
   `status` üzerinden filtrelenir; istemcideki geri sayım sadece görseldir.
   Erişkin nesneler için Worker'ın mevcut `*/5 * * * *` cron'u ve R2 lifecycle
   kuralı temizlik sigortası olur.
4. **Metin/lokasyon/link "patlatılmış" (baked) değildir, JSON olarak saklanır.**
   Olay: `story_media.overlays = [{type:'text',x:0.42,y:0.31,...}]`. İzleyicide
   gerçek bileşen olarak çizilir. Sonuç: yazılar retina net kalır, yeniden
   encode/lod maliyeti yok, düzenleme-geri alma bedava, dosya boyutu artmaz.
5. **Yükleme, composer'ı kapatmayan mevcut kuyruğa bağlanır.**
   `features/feed/uploadQueue.ts` kalıbı (queued → compressing → uploading →
   publishing → done + `useUploadJobs()` aboneliği) `features/stories/uploadQueue.ts`
   olarak yeniden kullanılır; `UploadBanner` zaten progress gösteriyor.

---

## 2. Kullanıcı akışı

### 2.1 Hikâyeler şeridi (Home/Discover ekranının tepesi)

Sıra kuralları, senin yazdıklarınla birebir:

| Konum | İçerik | Neden |
|---|---|---|
| 1 | **Senin avatarın + üstünde ince `+`** | Yeni hikâye ekleme girişidir. Hikâyen varsa avatarın kendisi halka olur, `+` köşede kalır. |
| 2 | Okunmamış hikâyeler, en yeni eklenene göre | "yeni paylaşılan storyler kenar çerçeve kalın" |
| 3 | Okunmuş hikâyeler | "storyler izlendiğinde en sona kayma" |
| 4 | (varsa) Önerilen/keşfet halkaları | Faz 3 |

Halka stilleri: okunmamış = kalın (3dp) gradyan, okunmuş = ince (1.5dp) gri,
kendi hikâyen = gri halka + içinde son medya thumbnailsı. Mevcut
`components/ui/AvatarFrame.tsx` çerçeve altyapısı buna temel olur; "kalın/ince"
durumu frame rarity mantığıyla aynı yerden çözülür.

Şerit `app/src/app/(tabs)/index.tsx` içine ekran kodunda eklenir (sekme
yerleşimleri backend config'te değil, ekran kodunda tanımlı — mevcut kural).
Yeni sekme açmıyoruz; 3 sekmeli floating tab bar bozulmaz.

### 2.2 İzleme

Aç → 9:16 tam ekran, üstte segment başına bir bar → süre biter → aynı kullanıcının
bir sonraki segmenti → kullanıcı biter → şeritteki bir sonraki kullanıcı →
hepsi biter → ekrana dokununca kapanır (veya aşağı sürükle).

### 2.3 Paylaşma

`+` bas → kamera/galeri → medya seç (çoklu, sıralı) → düzenleyici → (isteğe bağlı
metin/lokasyon/link) → "Hikâyemi paylaş" → composer anında kapanır, arka planda
sıkıştır + yükle → şeritte halka belirir (optimistic), `UploadBanner` ilerler.

---

## 3. Davranış matrisi — istediğin her etkileşim ve uygulama yolu

Performans notu bu tablonun altında toplu anlatıldı; hepsi tek bir
`StoryPlayerView` bileşeninde yaşar.

| # | İstenen davranış | Implementasyon |
|---|---|---|
| 1 | Segment süresi dolunca otomatik diğerine geçme | Segment başına tek bir `Animated.Value` 0→1 (`duration = resim ? IMAGE_MS : duration_ms`), `onEnd` → `advance()` |
| 2 | Bar animasyonu (yağ gibi, kasma olmadan) | **`width` değil `transform: scaleX` animasyon edilir** ve `useNativeDriver: true`. RN'de `width`/`left` animasyonu JS thread'inde çalışır, listey kaydırırken bar titrer; `scaleX` + native driver %100 UI thread'indedir. Ölçek `transformOrigin` yerine sol kenardan olur (`alignSelf: 'flex-start'`). |
| 3 | Tıkla → durdur / devam et | Ekranın orta ~50'lik dikey bandı `onPress` → `togglePlay()`. Duraklatmada tek yapılacak şey `player.pause()` + `Animated.Value.stopAnimation()` (değeri saklı kalır, kaldığı yerden devam eder). |
| 4 | Basılı tut → ileri sar | `onLongPress` → `rate = 4` (video: `player.time = value * 4`; resim: kalan sürenin 4x hızlanması) ve overlay UI (bar/başlık/kaydırma) gizlenir. Bırakınca geri `rate = 1`. |
| 5 | Sol/sağ bölgeye dokun → önceki/sonraki segment | Sağ %60 → `nextSegment()`, sol %40 → `prevSegment()`. `nextUser()`/`prevUser()` bu iki fonksiyonun taşma hâlidir. |
| 6 | Yatay kaydır → story değiştir (parmağı takip) | `PanResponder` (repoda `post/[id].tsx`, `MediaViewerModal.tsx`, `ProfileCardMediaEditor.tsx` kalıbı hazır) + 3 pencereli pencereleme: `[prev | current | next]` aynı anda mounted; `translateX` native driver ile parmağı takip eder. Eşik: deplasman > genişlik/4 veya velocity > 0.35 → geç; değilse spring ile geri. |
| 7 | Aşağı kaydır → kapat | Dikey deplasım `translateY` + paralel `opacity`/`scale` (Instagram'ın küçülerek kapanması). `gestureState.dy > 120` → `router.back()`. |
| 8 | Video yükleme/oynatma | `expo-video` `createVideoPlayer` + `VideoView`, `contentFit="contain"`(dikey) / `cover`. Sessiz, `autoplay`, loop kapalı. |
| 9 | Resim story → 15 sn sonra otomatik geçiş | İstediğin değer `IMAGE_MS = 15000`. Yorum: Instagram 5 sn; 15 sn çoklu resimde kullanıcıyı bekletir. Öneri: `story_settings.image_seconds` admin'den ayarlanabilir, **varsayılan 6**, ama 15 de tek satırla possible. Karar senin. |
| 10 | Video/resim kırpma | **Resim:** `expo-image-manipulator` ile 9:16 (1080×1920) crop + kullanıcı parmağıyla kaydırma (crop rect'ini sürükleyerek seçtirir, sonra `crop` + `resize`). **Video:** `react-native-compressor` keyframe-bazlı kroma desteklemez; bu yüzden videoda kırpma yerine (a) süre sınırı (≤60 sn, segment başı ≤15–30 sn) ve (b) 9:16 frame içinde `cover` + izleyicide pan-zoom. Sunucu tarafı kroma ihtiyaç olursa Workers'da ffmpeg katmanı ayrı bir iş kalemidir (Faz 4). |
| 11 | Metin ekle: tıkla yaz → yazmayı bitir | `Aa` düğmesi → `overlays`'a `{type:'text', text:'', ...}` eklenir ve odak `TextInput`'a gider. Dışarı dokunuş (veya "Bitti") → odak kapanır, metin "taşıma modu"na geçer. Düzenlemek için metne tekrar dokun → aynı `TextInput` yeniden açılır. Birden çok metin bloğu desteklenir (Instagram gibi; segment başına ≤12 blok). |
| 12 | Medya üzerinde istenilen yere taşıma (donma/kasma yok) | Metin/lokasyon/link rozetleri mutlak konumlu `Animated.View`; taşıma `translateX/translateY` ile native driver. Konum **normalize** saklanır (`x: 0..1`, `y: 0..1`) → her ekran boyutunda aynı yerde durur. Çift parmak: ölçek+rotasyon (Faz 2'de `gesture-handler` ile gerçek pinch; Faz 1'de tek parmak taşıma + sabit punto seçenekleri). |
| 13 | Basılı tutunca altta çöp kutusunun otomatik belirmesi | `onLongPress` → tek bir `Animated` değer 0→1: alt şerit `opacity`+`translateY` ile yükselir, sürüklenen öğenin altındaki kutu "hedef" olarak vurgulanır; bırakma noktası kutunun kesişimindeyse overlay silinir, değilse yerinespring ile döner. |
| 14 | Avatar başta artı butonu | §2.1 |
| 15 | Avatarına tıklayınca kendi hikâyem | `story/[id]` rotası `authorId` ile de açılabilir; sahibi kendi hikâyesini izleyebilir (`status` filtresi owner için gevşetilir). |
| 16 | Artıya basınca yeni hikâye yükleme | `router.push('/story/composer')` |
| 17 | İzleyen sayısı (görsel sayaç) | `story_views` üzerinde `count(*)`; sayaç değeri tek RPC'de toplu gelir, ayrı istek açılmaz. |
| 18 | "Kim, ne zaman izledi" listesi | `story_viewers(story_id, cursor)` → `[{user, username, avatar, viewed_at}]`, en yeni üstte. Samimiyet seviyesi kuralı: yalnızca **kendi** hikâyende görebilirsin (Instagram ile aynı). |
| 19 | Yanıt verenlerin gösterilmesi | Yanıt = `story_replies` satırı **ve** mevcut DM altyapısına yazılan bir mesaj (bkz. §7.2). Liste sekmesi: İzleyenler / Yanıtlar. |
| 20 | Beğeni | `story_likes` + `feed_likes` kalıbı (unique story_id+user_id, `like_count`, `liked_by_me`). Beğeni, `notifications`'a `kind='story_like'` düşer. |
| 21 | Yanıtlama | Sohbete düşen, "X'in hikâyesine yanıt" başlıklı bir DM. Karşı tarafta bildirim + conversation açılır. |
| 22 | Link paylaşımı | `overlays.push({type:'link', url, x, y})` → izleyicide "Daha fazla →" düğmesi → `expo-web-browser`. Güvenlik: şema `https:` zorunlu, kendi domain'lerimiz yasak değil, URL'nin raporlanmış domain listesine düşmemesi; Faz 2'de domain allowlist/itibar kontrolü. |
| 23 | Konum ekleme + istediği yere taşıma | `expo-location` (izin akışı mevcut) → `features/maps` altındaki ters-geocoding yolu → `{type:'location', label, lat, lng}`; rozet diğer overlay'lerle aynı sürüklenebilir sistem. |
| 24 | Story silme | Sahibi: izleme ekranında `⋯` → "Hikâyeyi sil" → `story_delete(id)` → `expires_at = now()`, `status='deleted'`. R2 nesneleri temizlik kuyruğuna (mevcut `deleted-users.ts` deseni). |
| 25 | Resim/video sıkıştırılmış ve hızlı yayınlanma | §6 |

---

## 4. Veri modeli

Öneri migration adı: `20270230000000_stories_schema.sql` (registry'de en son
migration'dan sonra gelmeli; `commit;` + `notify pgrst, 'reload schema';` ile kapanır).

```sql
-- 4.1 Türler
create type public.story_media_kind as enum ('photo','video');
create type public.story_status as enum ('visible','under_review','removed','deleted');

-- 4.2 Hikâye (segment küpü = bir paylaşım)
create table public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  caption text check (caption is null or char_length(caption) <= 2200),
  status public.story_status not null default 'visible',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  location_label text check (location_label is null or char_length(location_label) <= 96),
  location_lat double precision check (location_lat is null or abs(location_lat) <= 90),
  location_lng double precision check (location_lng is null or abs(location_lng) <= 180),
  report_count integer not null default 0,
  removed_at timestamptz,
  removal_reason text,
  review_safe boolean not null default true
);

-- Şerit sorgusunun kalbi: aktif + yazar bazlı en yeni
create index stories_active_idx on public.stories (expires_at desc, user_id)
  where status = 'visible';
create index stories_user_idx on public.stories (user_id, expires_at desc, created_at desc);

-- 4.3 Medya (feed_media kopyası + overlays)
create table public.story_media (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories (id) on delete cascade,
  position smallint not null default 0 check (position >= 0 and position < 32),
  kind public.story_media_kind not null,
  url text not null check (url ~ '^https?://'),
  thumb_url text check (thumb_url is null or thumb_url ~ '^https?://'),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  duration_ms integer check (duration_ms is null or duration_ms > 0),
  size_bytes bigint check (size_bytes is null or size_bytes > 0),
  overlays jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (story_id, position)
);
alter table public.story_media enable row level security;
revoke all on table public.story_media from public, anon, authenticated;
```

`overlays` iç yapısı (istemci ile sunucu arasındaki tek yeni sözleşme budur):

```json
[{ "t": "text", "x": 0.42, "y": 0.31, "w": 0.8, "s": 19, "c": "#FFFFFF",
   "bg": "#00000088", "align": "center", "rot": 0, "scale": 1, "text": "merhaba" },
 { "t": "link", "x": 0.5, "y": 0.82, "url": "https://sigochat.com/x", "label": "Devamı" },
 { "t": "location", "x": 0.18, "y": 0.09, "label": "İstanbul", "lat": 41.01, "lng": 28.97 }]
```

Sunucu tarafı zorunlu doğrulama: `jsonb_typeof(overlays)='array'`,
`jsonb_array_length(overlays) <= 16`, her öğede `t in ('text','link','location')`,
`x/y` aralık `0..1`, metin uzunluğu ≤ 500, link şeması `https`. (Not: uzun
`{n}` bound'lu regex'ler Supabase CHECK'lerinde sessizce bozulabiliyor; bu yüzden
derin JSON kurallarını CHECK yerine `story_validate_overlays()` PL/pgSQL
yardımcısında yapıyoruz.)

Diğer tablolar:

```sql
create table public.story_views (          -- "kim ne zaman izledi"
  story_id uuid not null references public.stories (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now(),   -- ilk izleme; tekrar izlemeler güncellenmez
  primary key (story_id, viewer_id)
);
create index story_views_recent_idx on public.story_views (viewer_id, viewed_at desc);

create table public.story_likes (
  story_id uuid not null references public.stories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

create table public.story_replies (        -- DM'e de düşer, burada köprü tutulur
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  message_id uuid,
  body text not null check (char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  unique (story_id, user_id)               -- Instagram gibi: kişi başı 1 yanıt balonu
);

create table public.story_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default true,
  max_segments smallint not null default 20 check (max_segments between 1 and 32),
  image_ms integer not null default 6000 check (image_ms between 1000 and 60000),
  max_video_seconds integer not null default 60,
  max_image_bytes bigint not null default 8388608,
  max_video_bytes bigint not null default 41943040,
  daily_limit smallint not null default 20,
  link_allowed boolean not null default true,
  location_allowed boolean not null default true,
  updated_at timestamptz not null default now()
);
```

`updated_at` trigger'ı `set_updated_at()` mevcut fonksiyonunu kullanır
(`feed_posts_set_updated_at` kalıbı).

### 4.1 Erişim sözleşmesi (RPC)

Hiçbir tablo doğrudan okunamaz. İstemci yalnızca şunları çağırır:

| RPC | Karşılığı |
|---|---|
| `story_tray()` | Şerit: aktif yazarlar, halka sıralaması, `viewed_by_me`, `unread_count`, önizleme thumb, toplam süre. Tek istek, tek seferde. |
| `story_create(p_media jsonb, p_caption text, p_country_code text, p_location jsonb)` | `feed_create_post`'un birebir kopyası: `story_media_owned()` kontrolü, `story_settings` limitleri, `feed_text_flag()` caption ön filtresi → `under_review`, `assert_*` kota, dönüş `{id, status, expires_at}` |
| `story_list_for_user(p_user_id uuid)` | Bir yazarın aktif segmentleri (izleme kuyruğu) |
| `story_json(p_story_id uuid)` | Tek segment payload'ı + `viewed_by_me`, `like_count`, `liked_by_me`, `is_owner` |
| `story_record_views(p_ids uuid[])` | **Toplu** izleme yazımı (§6.4) |
| `story_like(p_story_id uuid, p_on boolean)` | Beğeni/ekle-çıkar |
| `story_reply(p_story_id uuid, p_body text)` | §7.2 |
| `story_viewers(p_story_id uuid, p_cursor timestamptz, p_limit int)` | İzleyenler listesi (yalnızca sahibi) |
| `story_delete(p_story_id uuid)` | Sahibi sil |
| `story_report(p_story_id uuid, p_reason text)` | Mevcut `feed_report` kalıbı |
| `admin_list_stories` / `admin_story_detail` / `admin_remove_story` | `admin_require('story.view')` |

Engellilik: `story_*` payload'ları `not public.feed_blocked(author, viewer)`
içerir; `feed_post_json`'daki 20270102090000 korunumu aynen taşınır.

---

## 5. Realtime kararı

`feed_posts`'ta `postgres_changes` çalışmıyor çünkü RLS'te SELECT politikası yok ve
bu politikayı açmak tüm görünürlük kurallarını baypas eder. Hikâyede de aynı
durum geçerli; bu yüzden:

- **Tabloyu publication'a eklemiyoruz.**
- Şerit tazeligi: mevcut `refreshFlag` kalıbı (`features/stories/refreshFlag.ts`) +
  `useFocusEffect` + `DiscoverFeedPane`'deki 45 sn'lik focus-kapsamlı poll
  mantığının 30 sn'lik versiyonu.
- "Arkadaşın yeni hikâye ekledi" anlık bildirimi gerekirse: `story_create`
  tetikleyicisi, arkadaşların `notifications` satırını yazar (zaten push hattı
  çalışıyor) — şerit push gelince `markStoriesDirty()` ile sessizce tazelenir.
  Yeni bir kanal türü icat etmiyoruz.

---

## 6. Performans: "yağ gibi" ve "anında açılsın" reçetesi

### 6.1 Sıkıştırma (mevcut `features/media/compress.ts` preset'li, yeni preset eklenir)

`compress.ts` zaten preset tabanlı (`ImageCompressTuning`, `VideoCompressTuning`) ve
native modül yoksa orijinal dosyaya düşüyor. `compressVideo`/`compressImage`
çağrılarına üçüncü bir preset seti verilir — story'de hedef "küçük + hızlı", feed'de
hedef "net":

- Görsel: uzun kenar **1080×1920**, JPEG kalitesi **0.72**, tek pass; 500 KB altı
  ise re-encode yok (mevcut `FAST_IMAGE_SEND_BYTES` mantığı).
- Video: **720p (1280×720 veya 720×1280), ~1.2 Mbps**, çıktı bütçesi **8 MB**,
  frameRate 30. Mevcut `MAX_VIDEO_OUTPUT_BYTES` deseniyle uzun kliplerde bit hızı
  otomatik düşer.
- iOS'ta picker `videoExportPreset` **H.264 1280×720** + `Compatible`
  representation modu zorunlu (HEVC Main 10 yüklemeleri `expo-video`'da
  `readyToPlay`'e gelmiyor — feed'de yaşadığımız aynı tuzak). Bu kural
  `story/composer`'da da aynen uygulanır.

### 6.2 İlk kare (instant paint)

1. `story_media.thumb_url` **640px/0.62 JPEG** (`features/media/thumbs.ts`
   `createImageThumb`/`createVideoThumb` zaten bunu üretiyor) → izleyicide
   tam ekran poster olarak çizilir. Video yüklenmeden ekran dolu görünür.
2. `expo-image` ile `cachePolicy="memory-disk"`, `transition={180}`,
   `placeholder={{ thumbUrl }}`, `memoryDP` sınırı ve listelerde `recyclingKey`.
   Feed'de kullanılan `Image` konfigürasyonunun aynısı.
3. Şerit RPC'si thumbnail'ları döndürür → izleyici açılırken **ilk segment için hiç
   network yok**; `url` arka planda iniyor.

### 6.3 Preload (geçişte boş kare olmaması)

`expo-video` SDK 58'de dışa açılan bir `videoCache.create()/prefetch()` API'si **yok**
(sadece `setVideoCacheSizeAsync` / `getCurrentVideoCacheSize` / `clearVideoCacheAsync`
var). Bu yüzden prefetch stratejisi şöyle:

- İzleyicide yatayda **3 yuva mounted** tutulur: `prev | current | next`. Yuvalar
  ekran dışında ama render'da; `next` yuvadaki `VideoView` sessiz + hazırda bekler,
  resimde ise `expo-image` çoktan indirmiş olur.
- Uygulama açılışında `story_tray()` cevabındaki ilk 3 yazarın thumbnail'ları
  `expo-image` memory cache'ine alınır (placeholder'lar ısıtılır).
- `setVideoCacheSizeAsync(150 MB)` başlangıçta bir kez çağrılır; ikinci izlemede
  video diskten gelir.

### 6.4 İzleme yazılarında write-amplification

`story_views` tek başına en çok yazılan tablo olur. Kural:

- Segment izlenir izlenmez yazma **yok**. Kuyrukta biriktir; akış kapanınca veya
  10 segmentte bir `story_record_views(ids)` ile tek RPC'yle toplu yaz.
- Repoda disk I/O için `conversations`/`message_attachments` publication'dan
  çıkarılmıştı; aynı disiplin burada baştan korunur.

### 6.5 Gesture/animasyon stack'i (en kritik karar)

Repoda şu an **`react-native-reanimated` ve `react-native-gesture-handler` kurulu
değil**; her şey RN çekirdek `Animated` + `PanResponder` ile yapılıyor
(`post/[id].tsx`, `FullscreenImageModal.tsx`, `MediaViewerModal.tsx`,
`ProfileCardMediaEditor.tsx`).

İki yol var:

**A) Mevcut stack ile (önerilen Faz 1).** `PanResponder` + `Animated`
(`useNativeDriver: true`, yalnızca `transform`/`opacity`) ile bar, tap, pan,
drag-dismiss ve overlay taşıma 60fps çalışır. Şart: hiçbir animasyonda `width`,
`left/top`, `fontSize`, `shadow*` animate **edilmez**; `scaleX`, `translateX/Y`,
`opacity`, `scale` dışına çıkılmaz. Yeni native modül = build gerekmez, feature
mevcut binary'de de çalışır.

**B) Reanimated 3 + Gesture Handler.** Multi-touch pinch-rotate, parmak takibi,
`AnimatedFns` ve WebView/reanimated uyumu daha temiz olur ama **yeni dev client +
EAS build zorunlu** ve `babel.config.js`'e plugin eklenir; ayrıca reanimated,
`expo-router` ve mevcut `react-native-screens` sürümleriyle uyum testi ister.

Önerim: **Faz 1 A ile çık, Faz 2'de bir sonraki planlı build'e B'yi sıkıştır.**
Böylece story için ekstra build harcanmaz, iki parmaklı zoom/rotasyon bir sonraki
sürümde gelir.

---

## 7. Composer ve etkileşim alt sistemi

### 7.1 Dosya yapısı

```
app/src/features/stories/
  api.ts            RPC sarmalayıcıları + toStoryError() normalizasyonu
  types.ts          Story, StoryMedia, StoryOverlay, StoryTrayEntry
  store.ts          §7.3 cache-first mağaza
  tray.ts           şerit sıralama/halka durumu saf fonksiyonları
  uploadQueue.ts    feed kopyası; phase'ler aynı
  refreshFlag.ts    markStoriesDirty/consumeStoriesDirty
  overlays.ts       validate/clamp/serialize
  duration.ts       her segmentin süresi ve otomatik geçiş hesabı
  components/
    StoryTray.tsx        şerit + avatar halkaları
    StoryRing.tsx        kalın/ince/gradient durumları
    StoryPlayerView.tsx  gesture makinesi (§3)
    StoryProgressBar.tsx scaleX animasyonlu barlar
    StoryOverlayLayer.tsx metin/link/lokasyon çizimi
    StoryComposerSheet.tsx kırp + araç çubuğu
    StoryTextEditor.tsx  TextInput + punto/reng/arka plan
    StoryViewerList.tsx  İzleyenler / Yanıtlar sekmeleri
app/src/app/story/
  [id].tsx           tam ekran izleyici (fade 150ms, `post/[id]` ile aynı geçiş)
  composer.tsx       seçim + düzenleyici
  viewers/[id].tsx   izleyenler ekranı
```

Root `app/src/app/_layout.tsx`'e `Stack.Screen name="story"` iki kayıt ve provider
gerekiyorsa `StoriesProvider` eklenir (mevcut `UploadBanner`,
`NotificationsProvider`, `PushBridge` yuvalarının yanına).

### 7.2 Yanıt = DM (en doğru tercih)

`story_reply` tek başına bir bildirim üretmekle kalmaz, **mevcut mesaj
altyapısına** bir mesaj yazar: conversation varsa onu kullanır, yoksa açar; mesaja
`meta = {story_id, story_author_id}` eklenir ve bubble'da "X'in hikâyesine yanıt"
başlığı + thumbnail gösterilir. Kazanımlar:

- Karşı taraf zaten bildirim alıyor (`messages` kind'i ve push çalışıyor).
- Hikâye → sohbet dönüşümü Sigo'nun para kazanma damarı: DM'ler coin/call
  ekonomisinin merkezinde. Şeritten gelen yanıt akışı, mesajlaşma hacmini besler.
- `story_replies` yalnızca "yanıt verenler" ekranının aggregate'ı olur, ikinci bir
  inbox yaratmayız.

Not: `20261231100000_notifications.sql` içindeki `kind` CHECK listesi
(`like, comment, friend_request, friend_accept, message, missed_call, task,
finance, system`) genişletilmeli: `alter table ... drop constraint
notifications_kind_check; add constraint ... check (kind in (... 'story_like',
'story_reply', 'new_story'))` + `push_preferences`'a `stories boolean` kolonu +
`notifications_enabled()` helper'ının whiteliste güncellenmesi.

### 7.3 Cache-first kuralına uyum

Repodaki değişmez kural: ekran module-level cache'ten hydrate olur, sonra sessiz
arka plan refresh; mutation ekranı bıraktığı ekranı blocking reload etmez, dirty
flag basar. Hikâyede: `store.ts` içinde 60 sn tazelik penceresi, tek-in-flight
guard, request-id guard (bayat cevabın yeni state'i ezmesini engeller). **Dikkat:**
cache hydrate'i effect içinde state setter ya da render sırasında ref ataması olarak
yazılamaz — `react-hooks` lint kuralları ikisini de redediyor.

Ayrıca feed'de yaşadığımız tuzağı baştan kapatıyoruz: composer `router.back()`
yapınca upload hâlâ sürüyor. Bu yüzden şerit, `useUploadJobs()`'a abone olup
`phase==='done'` olan story id'lerini görünce zorla tazeleme (nonce) yapmalı ve
`AppState 'active'` geçişinde dirty/stale kontrolü etmeli.

---

## 8. Yükleme hattı ve Storage (tek gerçek blocker)

Worker (`cloudflare/src/index.ts`) client yüklemelerini yalnızca üç önekle
sınırlıyor: `avatars/<uid>`, `chat/<uid>`, `private/<uid>`; diğer `x-folder`
değerleri 403. İlginç detay: `feed_media_owned()` regex'i de
`/media/avatars/<uid>/` önekine bakıyor — yani feed medyası fiilen `avatars/`
öneline yazılıyor.

İki seçenek:

**(a) Bedava yol:** Hikâyeler `avatars/<uid>/` öneline yazılır → Worker'a hiç dokunulmaz,
`feed_media_owned()` yeniden kullanılabilir. **Kaybı:** R2 lifecycle kuralı önek
bazlı çalıştığı için "hikâye nesnelerini 3 günde sil" diyemeyiz; silme yalnızca
uygulama cron'uyla (DB'yi tarayıp DELETE) olur. Avatarla aynı önek, ileride
toz-temizlik ve depolama raporlamasını kirletir.

**(b) Doğru yol (önerim):** `stories/<uid>/` öneki eklenir. Değişecek 4 yer,
hepsi tek PR:
1. `cloudflare/src/index.ts` — folder allowlist + `isOwnKey()` (multipart rota
   yetkisi; büyük hikâye videoları multipart'tan gidecek, 20 MB üzeri
   `DIRECT_UPLOAD_MAX`).
2. `cloudflare/src/deleted-users.ts` → `liveR2Prefixes()`'e `stories/${userId}/`
   (hesap silmede hikâyeler de arşive taşınmalı).
3. Yeni migration: `story_media_owned(url, uid)` — `avatars` regex'inin
   `stories` versiyonu.
4. R2 lifecycle rule: `stories/` öneki 3 gün sonra sil (24 saat + tampon). Bu,
   cron kaçırsa bile maliyeti sınırlar.

Worker deploy'u zaten rutin bir işlem; bu yüzden (b)'yi öneriyorum.

**Sunucu tarafı süre aşımı temizliği:** `wrangler.toml`'da cron `*/5 * * * *`
çalışıyor. İki iş eklenir: (i) `expires_at < now() - interval '3 days'` satırları
için R2 DELETE kuyruğu, (ii) şerit sorgularının pahalı kalmaması için
`status='deleted'` işaretlemesi. 5 dakikalık dilim yeterli; ek süre gerekmez.

---

## 9. Moderasyon, güvenlilik ve admin

- **Otomatik filtre:** `feed_text_flag()` caption'a uygulanır → şüpheli ise
  `under_review`, `review_safe=false` (feed'deki `20270109100000_feed_report_moderation.sql`
  ve `20270218220000_review_safe_feed.sql` kalıpları).
- **İçerik onayı:** `trust.content_consent_required` feature-control anahtarı ve
  `useContentConsent()` kapısı composer'a da bağlanır (feed/new.tsx aynı şeyi yapıyor).
- **Ekran görüntüsü:** `admin_screenshot_attempts` altyapısı hikâyede de çalışır
  (`expo-screen-capture` kurulu) — "birisi ekranını görüntüledi" uyarısı Faz 3.
- **Rapor:** reason listesi mevcut `feed_report` ile aynı; `entity_type='story'`
  (kolon 40 karakter limiti içinde).
- **In-app admin:** `app/src/app/admin/<story-module>/` + admin navigasyon kaydı.
  ⚠️ `app/AGENTS.md` "yeni admin modülü = klasör + `ADMIN_MODULES` listesine
  kayıt" diyor ama kaynakta `ADMIN_MODULES` tanımı yok (yalnızca doküman satırında
  geçiyor) — uygulamada kayıt noktası farklı isimli; Faz 3'e girerken önce bunu
  doğrulayacağız.
- **Web admin:** `admin/src/App.tsx`'e `path="stories"` +
  `Guard any={['story.view']}`, `admin/src/pages/stories/…`; admin RPC'leri
  `admin_require('story.view')` ile servis tarafında da kilitlenir. Yeni izin
  anahtarı için permission whitelist'i güncellenir.
- **Görünürlük:** Faz 1 = herkese açık (feed ile aynı kural: karşı cins/gizli
  hesap/blok politikaları RPC içinde). "Sadece arkadaşlar" seçeneği
  `stories.visibility ('public','friends')` + `story_recipient()` yardımcıyla
  Faz 2'de eklenir.

---

## 10. Para/coin tarafı (Faz 2 önerileri)

- **Şeride "öne çıkarma" (boost):** hikâyesini coin karşılığı şeritte öne alan
  ürün; `coin ledger` üzerinden mevcut `gift_transactions` kalıbıyla yazılır.
- **Gizli/ücretli hikâye:** `private_photos`'taki `p_price_coins` (10–1.000.000)
  deseni birebir uyuyor — hikâyeyi coin ile açma.
- **VIP:** hikâye süresi 48 saat, sıradan kullanıcı 24 saat; veya "kim izledi"
  tam liste VIP, kısmi liste normal. `vip_membership` altyapısı hazır.
- Faz 1'de hikâye paylaşmak/beğenmek/yanıtlamak **ücretsiz**; amaç engagement
  hacmi + DM akışı yaratmak. Monetizasyonu ikinci aşamada eklemek daha sağlıklı.

---

## 11. Yerelleştirme

17 dil (`en, tr, es, fil, ko, zh, ar, pt, hi, ja, fr, de, ru, id, th, ms, fa`),
`ar` ve `fa` RTL. Tahmini ~90 anahtar (`storyTray.*`, `storyComposer.*`,
`storyPlayer.*`, `storyError.*`). Akış:

1. `en.ts` + `tr.ts` elle yazılır (diğer anahtarlar `TranslationKey` tipine
   girdiği için önce bunlar zorunlu — `uploadQueue.ts` bunu `errorKey` ile kanıtlıyor).
2. `node scripts/translate-locales.cjs` 15 dili doldurur.
3. `node scripts/verify-localization.cjs` ve `test-localization.cjs` kapıları.
4. RTL: şerit `direction` ve swipe yönleri (RTL'de "sonraki" sola kaydırır —
   `StoryPlayerView`'ta `rtl` faktörü tek yerden uygulanır; §2 bar yerleşimi de
   aynadan etkilenir).

---

## 12. Karar bekleyen noktalar

| # | Soru | Benim önerim |
|---|---|---|
| 1 | Resim segmenti süresi | Admin'den ayarlanabilir, varsayılan **6 sn** (sen 15 dedin; tek satır, ikisi de mümkün) |
| 2 | Toplam süre | **24 saat**, sabit; VIP'e 48 saat Faz 2 |
| 3 | Yanıt nereye | **DM'e düşsün** (sohbet hacmi = gelir) |
| 4 | Görünürlük | Faz 1 herkese açık, Faz 2 "sadece arkadaşlar" |
| 5 | Storage öneki | **`stories/<uid>/` + Worker deploy** (R2 lifecycle için şart) |
| 6 | Gesture stack | **Faz 1 mevcut `Animated`/`PanResponder`**, Faz 2 build'e reanimated |
| 7 | Videoda kırpma | Faz 1 süre limiti + `cover`; ffmpeg kroma Faz 4 |
| 8 | Web/agency parity | `sigo-web` ve ajans paneli Faz 1 dışında |

---

## 13. Fazlar

| Faz | İçerik | Tahmini |
|---|---|---|
| **0** | Worker: `stories/` öneği + `isOwnKey` + lifecycle + deploy · migration: tablolar, `story_settings`, `story_media_owned` | 1 gün |
| **1 — Sunucu** | `story_create/tray/list/json/like/delete/viewers/record_views`, izin ve RLS kilitleri, blok/gizli-hesap korunumu, offline Postgres doğruma harness'ı | 2–3 gün |
| **2 — Şerit + izleyici** | `StoryTray`, `StoryRing`, `StoryPlayerView` (bar, tap-pause, long-press-skip, pan, dismiss), `expo-image`/`thumb` anında boya, 3-yuva preload | 3–4 gün |
| **3 — Composer** | picker + story preset'leri + H.264 iOS kuralı, resim 9:16 crop, overlay editörü (metin/taşıma/çöp), lokasyon, link, kuyruk + `UploadBanner` | 3–4 gün |
| **4 — Etkileşim** | `story_reply` → DM köprüsü, bildirim `kind` genişletme + `push_preferences.stories`, izleyenler/yanıtlar ekranları | 2 gün |
| **5 — Moderasyon/admin** | in-app + web admin, rapor, `review_safe`, silme akışı, cron temizliği | 2 gün |
| **6 — Lokal + kalem** | 17 dil çeviri, `verify-localization`, typecheck, emülatörde cihaz testleri | 1–2 gün |
| **7 — (opsiyonel)** | Reanimated+Gesture ile pinch-rotate, "sadece arkadaşlar", boost/gizli hikâye monetizasyonu, hikâyeyi feed'e kaydetme, highlight/arşiv | — |

Ciddi toplam (Faz 0–6): ~14–18 net iş günü.

---

## 14. Doğrulama planı

- **Migration:** repodaki offline Postgres doğruma harness'ı + migration registry
  sırası kontrolü; `feed_*` RPC imzalarına dokunmadığımızı `pg_dump` diff'iyle kanıtlama.
- **Tip/kapı:** `npm run typecheck` (mevcut yerel locale hataları baseline'da;
  yeni hata eklememeli), `eslint` (react-hooks kuralları: cache hydrate effect
  içinde setter olamaz).
- **Cihaz:** Android emülatörde mevcut harness — 30+ segmentlik uzun şerit,
  60 sn video, ağa `throttle` uygulamalı geçiş, 4G/3G'de ilk kare süresi,
  bar animasyonunda dropped-frame sayımı (Systrace/Flipper), bellek sınırı.
- **Kabul ölçütleri:** şerit → ilk kare **< 300 ms** (cache'li), yeni hikâyede
  **< 1.2 s**; segment geçişinde boş kare **yok**; 60 sn video akışında
  **< %5** dropped frame; upload sırasında composer kapanışı **< 100 ms**.
- **Yayın güvenliği:** `feature_controls`'a `stories.enabled` anahtarı → aç/kapat
  build'siz kill-switch. Mağaza incelemesi için review-safe varsayılanı
  `enabled=false`, sunucudan açılır.

---

## 15. Bu planda olmayanlar

- Hikâye "highlight"/kalıcı arşiv (Feed paylaşımı zaten var; karar Faz 7).
- Sunucu tarafı video transcoding/ffmpeg kroması.
- Web (`sigo-web`) ve ajans paneli hikâye izleyicisi.
- AI moderasyon hattına hikâye görsellerinin sokulması (mevcut akış feed
  görsellerine bakıyor; ayrıca iş).
