# OAuth avatar aynası — 2026-12-25

Büyüme analizindeki (bkz. `buyume-analizi-2026-12-25.md` §5-a) ilk iş kalemi yapıldı:
sağlayıcının verdiği profil fotoğrafı kendi depomuza kopyalanıp `profiles.avatar_url`
dolduruluyor. Kod: `cloudflare/src/avatar-mirror.ts`.

## Ölçülen gerçek (planı düzeltti)

Plan "avatar doluluk %6 → %55" diyordu. Veri daha düşük bir tavan gösteriyor:

| Ölçüm | Değer |
| --- | --- |
| Hesap (auth.users) | 875 profil |
| Metadata'sında fotoğraf URL'i olan | 467 (tamamı Google) |
| Apple relay / icloud hesapları | 298 → **fotoğraf yok** |
| Google fotoğraflarının gerçek fotoğraf olması | ~%20–33 (60 örnek: 20'si 40 KB+, gerisi Google'un harf/siluet placeholder'ı 2–12 KB) |
| Aynalanan yeni avatar | **83** (58 → 141 profil, %16) |
| Keşfe açık + avatarlı | 122 |
| Kadın + avatarlı | 31 / 89 |

Placeholder'lar bilerek kopyalanmadı: `app/src/components/ui/Avatar.tsx` avatar
boşken zaten LinearGradient'lı baş harf kutusu çiziyor; gri Google kutusu onu
iyileştirmiyor, sadece R2 dolduruyor. Eşik: 512px'de 20 KB altı → atlanıyor.

## Mekanizma

- **Neden Worker içinde:** Cloudflare REST API üzerinden toplu R2 yazımı
  (`PUT /accounts/…/r2/buckets/…/objects/…`) 401 ve 429 ile kesiliyor — 424
  denemenin 4'ü geçti. Worker ise R2 binding'i ile yazıyor, sınır yok.
- **Anahtar düzeni** uygulama ile birebir aynı: `avatars/<uid>/<yyyymmdd>-<8hex>-avatar.<ext>`,
  `avatar_url = https://tire.litxtech.com/media/<key>`. Böylece hesap silme akışı
  (`deleted-users.ts`, `avatars/<uid>/` ön eki) ve uygulamanın "avatarı kaldır"
  akışı (`deleteAvatarObject(avatar_key)`) nesneyi kendi buluyor.
- **Güvenlik duvarı:** yalnızca `avatar_url` NULL/boş olan satırlara yazar
  (`or=(avatar_url.is.null,avatar_url.eq.)` PATCH filtresi), mevcut avatarı ezmez.
- **Opt-out:** kullanıcının `user_metadata.avatar_mirror_optout = true` değeri
  aday listesinden çıkarır.
- **Atlama kaydı:** placeholder bulunan kullanıcılar
  `tire-media/_system/avatar-mirror-skip.json` defterine yazılır, 14 gün sonra
  yeniden denenir. `_system/` ön eki herkese açık `/media` yolundan servis
  edilmez (doğrulandı: 404).
- **Parti boyutu:** Supabase ücretsiz planında Worker isteği başına 50 alt istek
  var; bir kullanıcı 3 indirme + 1 PATCH harcıyor. Bu yüzden `limit` 12 ile
  sınırlı (50 ile denendi → "Too many subrequests", 35/50 kayıp).

## Koşum

- Geçmiş hesaplar: `POST https://tire.litxtech.com/internal/avatar-mirror`
  header `x-maintenance-token: <MAINTENANCE_TOKEN>`, body `{"limit":10}`.
  Döngü 40+ koşuda kuyruğu 424 → 0 indirdi.
- Yeni kayıtlar: Worker cron'unda saat başı `:15` dakikada 8 kişilik parti
  (`src/index.ts` scheduled). Uygulama güncellemesi gerektirmez — eski buildler
  de otomatik dolar.
- Token: `wrangler secret put MAINTENANCE_TOKEN` (değer `.tmp/maintenance-token.txt`,
  gitignore'da). Yanlış/eksik token → 401 (doğrulandı).

## Doğrulama

- Uç nokta yanıtı: `{"ok":true,"users":467,"candidates":0,…}` — kuyruk boş.
- Servis: `GET /media/avatars/…-avatar.png` → `200`, `image/png`,
  `cache-control: public, max-age=31536000, immutable`.
- Görsel kontrol: rastgele örnek indirildi, gerçek fotoğraf (placeholder değil).
- Yetim nesne: 8 adet (PATCH'i alt istek limitine takılanlar) silindi;
  bugün üretilen 100 `-avatar` nesnesinin 100'ü DB'de referanslı, 0 yetim.
- Geri alma: `node .tmp/avatar-revert.mjs` deseni (nesneyi sil + alanı NULL'a çek).

## Kalan

- Kalan boşluk artık teknik değil, davranışsal: kullanıcı fotoğraf yüklemiyor.
  Bunu ancak kayıt sonrası ilk adım (fotoğraf önerisi) ve kadın arzı kampanyası
  kapatır — analizdeki (b) ve (c) adımları.
- Cron'un `:15` koşumu henüz gözlemlenmedi (kuyruk boş olduğu için işi yok);
  ilk yeni kayıt dalgasında `wrangler tail` ile bakılabilir.
