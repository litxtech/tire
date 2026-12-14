# Sigo — Ülke Bazlı iOS Kurulum Reklamları (PH · CO · EG · MA)

Güncelleme: 14 Aralık 2026 · Uygulama: Sigo (`com.sigo.litxtech`) · App Store ID `6845802520`
Reklam hesapları: litxtech 1 `1518064475935949` · Litxtech LLC 2 `2948658485526794` · Litxtech LLC 3 `968532159051695`

## 1. Yapı

Her hesapta **tek kampanya** (CBO, toplam **5.500 TL**) ve dört ayrı reklam seti; her reklam setinde o ülkeye özel tek reklam.

| Reklam seti | Ülke | Dil | Kreatif seti |
|---|---|---|---|
| `PH — Filipinler` | Filipinler | İngilizce | `assets/countries/ph/` |
| `CO — Kolombiya` | Kolombiya | İspanyolca | `assets/countries/co/` |
| `EG — Mısır` | Mısır | Arapça | `assets/countries/eg/` |
| `MA — Fas` | Fas | Fransızca (+ Arapça varyant hazır) | `assets/countries/ma/`, `ma-ar/` |

Hedefleme her sette: ülke sınırlı, minimum yaş 18, Advantage+ hedef kitle açık, yerleşimler Advantage+ otomatik, Facebook Sayfası `sigochat.com`, Instagram `sigochatapp`.
Kampanya adı: **Sigo iOS — Ülke Lansmanı (PH·CO·EG·MA)**.
Mevcut `Sigo iOS — Kurulum TR + Latin` taslağı ayrıca duruyor (aynı hesapta 5.500 TL). İkisi birden yayınlanırsa hesap bütçesi 11.000 TL olur; biri seçilmeli veya silinmeli.

## 2. Görseller

Üretim betiği: `build-meta-ads-countries.mjs` (sharp + SVG, gerçek uygulama ekranları, 18+ ibaresi).

| Ülke | 1:1 | 4:5 | 9:16 | Yükleme kopyası (JPEG) |
|---|---|---|---|---|
| PH | `ph/sigo-ph-1080x1080.png` | `ph/sigo-ph-1080x1350.png` | `ph/sigo-ph-1080x1920.png` | `assets/countries/upload/ph/` |
| CO | `co/sigo-co-1080x1080.png` | `co/sigo-co-1080x1350.png` | `co/sigo-co-1080x1920.png` | `upload/co/` |
| EG | `eg/sigo-eg-1080x1080.png` | `eg/sigo-eg-1080x1350.png` | `eg/sigo-eg-1080x1920.png` | `upload/eg/` |
| MA (FR) | `ma/sigo-ma-1080x1080.png` | `ma/sigo-ma-1080x1350.png` | `ma/sigo-ma-1080x1920.png` | `upload/ma/` |
| MA (AR) | `ma-ar/sigo-ma-ar-1080x1080.png` | `ma-ar/sigo-ma-ar-1080x1350.png` | `ma-ar/sigo-ma-ar-1080x1920.png` | `upload/ma-ar/` |

Başlıklar: PH "Meet new people / chat live", CO "Conoce gente nueva / habla en vivo", EG "قابل أشخاصاً جدداً / دردشة مباشرة" (sağdan hizalı), MA "Rencontrez du monde / discutez en direct". CTA tümünde Apple App Store.

## 3. Reklam metinleri

**PH — İngilizce**
- Birincil metin: `Meet new people and start a conversation anytime. Discover profiles, send a message, and video call when you both want to. Sigo is for adults 18+.`
- Başlık (40): `Sigo — Meet New People`
- Açıklama (30): `Chat, call, connect`

**CO — İspanyolca**
- Birincil metin: `Conoce gente nueva y empieza una conversación cuando quieras. Descubre perfiles, envía mensajes y haz videollamadas cuando ambos quieran. Sigo es solo para mayores de 18 años.`
- Başlık (40): `Sigo — Conoce gente nueva`
- Açıklama (30): `Chatea, llama, conecta`

**EG — Arapça**
- Birincil metin: `قابل أشخاصاً جدداً وابدأ محادثة في أي وقت. اكتشف الملفات الشخصية، أرسل رسالة، وأجرِ مكالمة فيديو عندما تريدان ذلك. Sigo مخصص للبالغين 18 عاماً فأكثر.`
- Başlık (40): `Sigo — قابل أشخاصاً جدداً`
- Açıklama (30): `دردشة ومكالمات فيديو`

**MA — Fransızca**
- Birincil metin: `Rencontrez de nouvelles personnes et lancez une conversation à tout moment. Découvrez des profils, envoyez un message et passez un appel vidéo quand vous le souhaitez. Sigo est réservé aux adultes de 18 ans et plus.`
- Başlık (40): `Sigo — Rencontrez du monde`
- Açıklama (30): `Discutez, appelez, connectez`

Flört/dating ifadesi kullanılmadı; "sosyal/iletişim" konumlandırması korunuyor.

## 4. Durum ve engeller (14 Aralık 2026)

- Görseller ve metinler hazır; test yüklemesi için JPEG kopyaları üretildi.
- Hesap 2'de `Sigo iOS — Ülke Lansmanı (PH·CO·EG·MA)` taslağı açıldı: 5.500 TL toplam bütçe, `PH — Filipinler` reklam seti (Apple App Store + Sigo, Filipinler, 18+, sayfa sigochat.com), reklam taslağı; medya adımı bekliyor.
- **Medya yükleme:** Ads Manager dosya seçici kullanıcı tıklaması istiyor; İşletme Medya Kütüphanesi ise SMS 2FA istiyor (`+****61`). Kod girilmeden görsel yüklenemiyor.
- **Instagram:** Hesap 2/3'te `sigochatapp` seçilince `#1815199 Reklam Hesabının Instagram Hesabına Erişimi Yok` hatası çıkıyor. Business Settings → Reklam hesapları → Instagram hesapları üzerinden `sigochatapp`, `2948658485526794` ve `968532159051695` hesaplarına atanmalı.
- Hesap 2 kimlik doğrulama bandı ve hesap 2/3 faturalandırma doğrulaması hâlâ açık.

**Sıradaki adım:** 2FA kodu girildiğinde görseller İşletme Medya Kütüphanesi'ne yüklenip dört reklam seti + reklamlar üç hesapta da tamamlanacak; yayın/harcama onayı kullanıcıda.
