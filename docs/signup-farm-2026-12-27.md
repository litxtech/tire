# SigoChat — Son 1 Saat Kayıt Analizi / Hindistan Spam Tespiti (2026-12-27)

Kaynak: canlı `jcgrzizdcnelaitenczl` veritabanı, **salt-okunur** SQL (Supabase Management API).
Hiçbir satır güncellenmedi / hiçbir hesap yasaklanmadı. Saatler **UTC**; Türkiye saati = UTC+3.
Ölçüm anı: `now() = 2026-12-27 14:59 UTC` (TR 17:59).

---

## 1. Son 1 saat: 24 kayıt, %54'ü sahte küme

| metrik | değer |
|---|---|
| Son 60 dk kayıt | **24** |
| Aynı gün saat ortalaması (24h) | 6,7  |
| Son 24h en yüksek saat | 14:00 UTC → **24** |
| Geçici (disposable) domain kaynağı | **11** |
| Gerçek webmail (gmail/icloud) | 10 |
| Apple private relay | 2 |
| `profiles.country_code = 'IN'` | **13** |

Saatlik dağılım düzensiz değil: **dakikada 1**, 22 ayrı dakikaya yayılmış → tek seferlik burst
değil, **zamanlayıcıyla çalışan script**.

## 2. Günlük trend: Hindistan dün yokken bugün patladı

| gün | toplam kayıt | IN | disposable domain |
|---|---|---|---|
| 2026-12-21 | 102 | 3 | 0 |
| 2026-12-22 | 118 | 6 | 0 |
| 2026-12-23 | 130 | 4 | 0 |
| 2026-12-24 | 122 | 4 | 0 |
| 2026-12-25 | 162 | 6 | 0 |
| 2026-12-26 | 193 | 12 | 1 |
| **2026-12-27** | **160** | **37** | **32** |

IN 14 günlük taban 0–12/gün; bugün **37**. Disposable domain dalgası **bugün başladı**
(acebote.com ilk kayıt 08:21, öncesinde 14 gün hiç yok).

Bugün kayıt olan 24 hesabın domain dağılımı: gmail 80, privaterelay.appleid 31,
**acebote.com 13**, **getslabel.com 8**, **beykoo.com 7**, icloud 7, deleted.invalid 7,
**indoroot.com 3**, obcma.com 1. → 5 geçici domain = **33 hesap** (günlük kayıtların ~%20'si).

## 3. Kümenin profili — tek operatör, üç burst

| burst | saat (UTC) | adet | kanal | telemetri |
|---|---|---|---|---|
| 1 | 08:06 – 09:23 | 14 | web/uygulama | **hiç session/device yok** |
| 2 | 12:03 – 12:57 | 8 | web | hiç session yok |
| 3 | 14:07 – 14:57 | 11 | android app + web | 6'sında Ludhiana cihaz izi |

33 hesabın **tamamında** `raw_user_meta_data.birth_date` var (gerçek kullanıcılarda 220'de 12).
Yani kayıt akışı (ad-soyad → DOB → cinsiyet → ülke) **otomatize edilmiş**.
E-posta doğrulaması 32/33 geçti → kullandıkları geçici posta servislerinin **gerçek gelen
kutusu var**, "doğrulama e-postası" tek başına filtre değil.
Avatar: 0/33. Kullanıcı adları `hfggff`, `dsadsa`, `ggg`, `dddg` gibi gelişigüzel.
Cinsiyet: 32 male, 1 boş.

## 4. Konumlar (istenen cevap)

`visitor_sessions` üzerinden ölçülen:

- **IN / Ludhiana — 8 hesap** (14:30 → 14:57): `xiyit63726@acebote.com`,
  `yiyoxe6072@acebote.com`, `xesahaw446@acebote.com`, `sohina9608@beykoo.com`,
  `xedefas724@beykoo.com`, `vidiha8893@acebote.com` + 2 gerçek Gmail:
  `leherjap1@gmail.com`, `singhjapjot881@gmail.com`.
  Bugün şehir bazında **1. sıra** (Ludhiana 8; Lagos 3, Karachi 3).
- Geri kalan 25 disposable hesabın **hiç session'ı yok** → uygulama hiç açılmamış ya da
  telemetry'siz (doğrudan API/web) kayıt. Konumları veritabanında yok.
- Aynı saatlerde organik dışı trafik: NG/Asaba + Warri (2), PH/Manila (1), TZ/Dar es Salaam (1),
  EG/Alexandria (1), BR/Barão de Cocais (1), CU (1) — bunlar gerçek görünüyor (gmail + cihaz çeşitliliği).

## 5. "Aynı cihaz mı?" — evet ama izini siliyorlar

| cihaz modeli | hesap | OS | uygulama |
|---|---|---|---|
| **CPH2767** | **8** | Android 17 | 1.3.1 |
| 2409BRN2CA | 2 | Android 16 | 1.3.1 |
| SM-A075F / SM-A205G / V2205 / TECNO CLA5 | 1'er | — | 1.3.1 |

`CPH2767` modeli **tüm veritabanı tarihinde** yalnız bu 8 hesapta görünüyor; aralıkları 3–7 dk.

Cihaz hash'leri (`user_devices.device_hash`):

```
leherjap1@gmail.com        80128133464a2f6d   14:30
singhjapjot881@gmail.com   80128133464a2f6d   14:42   ← aynı cihaz, 2. hesap
xiyit63726@acebote.com     f48439cd287ae18d   14:37   ← farklı hash
xesahaw446@acebote.com     039d41ba8d9685af   14:47   ← farklı hash
sohina9608@beykoo.com      2797d676244f6b81   14:51   ← farklı hash
vidiha8893@acebote.com     890443b3dcbf6125   14:57   ← farklı hash
```

Sonuç: **aynı fiziksel cihaz/emitatör ailesi, her kayıtta sıfırlanan cihaz parmak izi.**
Eşik "aynı hash'e 3. hesap → otomatik ban" olduğu için (2026-12-27'de devreye aldığımız
`device_auto_ban_on_link`) tuzak çalışmıyor: hash'ler hiç tekrar kullanılmıyor
("farm device hashes reused?" sorgusu = 0 satır) ve 2 hash'li Gmail çifti eşiği geçmiyor.

## 6. Para tarafı — şimdilik küçük ama akış kurulu

| ölçüm | değer |
|---|---|
| Farm hesaplara geçen `payments` | **0** (para girişi yok) |
| `welcome_bonus` hakedişi | **33 kayıt / 1.980 coin** (= US$ 19,80) |
| `call_spend` | 31 kayıt / −1.175 coin |
| `task_reward` | 5 kayıt / +250 coin |
| Hostlara yazılan kazanç (farm aramalarından) | 25 satır / 639 net coin = **US$ 6,39** |
| Arama yapan farm hesabı | 24/33 |

En çok kazanan hedef hostlar: `mrs.gravador061425@gmail.com` (PH, $2,13),
`giftclementjohnny@gmail.com` (NG, $1,32 — hesabı **bugün 01:13'te** açılmış),
`preciousjohnny68@gmail.com` (NG, $1,20 — hesabı **bugün 08:23'te** açılmış).
Yani bedava coin → aynı gün açılmış host hesaplarına arama → host kazancı deseni var;
şu an çekilebilir tutar komik ($6,39), ama `min_withdrawal = $20` eşiğine kilitli.
İki hedef hesap çoktan silinmiş (`deleted+…`) — silinen hesabın kazancı ayrı bir kontrol konusu.

## 7. Geçersiz `agency_code` kabul ediliyor

4 hesabın signup metadata'sında **aynı** `agency_code = 3EAA70AF` var
(xiyit63726, yiyoxe6072, sohina9608, xedefas724). Bu kod:

- `agency_referral_codes` tablosunda **yok** (7 kayıt var, formatları `34CH8VV`, `AG4A9CAC4E`, `94829953`),
- `agency_campaigns` / `campaign_banners` / `app_announcements` içinde de bulunamadı.

Sonuç: kayıt akışı **var olmayan bir ajans kodunu kabul edip `user_acquisition.agency_code`'a
yazıyor**. Birisi ajans atıflı kayıt üretmeyi deniyor (ajans ilk-alım komisyonu %20'yi hedefleyen
bir senaryo). Kodun kimin olduğu DB'den çıkmıyor — muhtemelen dışarıdan (link/QR) enjekte edilmiş.

## 8. Veritabanında olmayanlar (bilmek önemli)

- **IP yok.** `auth.audit_log_entries.ip_address` son 2 gün 2.163 satırın **yalnız 2'sinde** dolu.
  Bu yüzden "aynı IP'den mi?" sorusu **bu veritabanıyla cevaplanamaz** — eş-IP kanıtı için
  Supabase Auth log'ları (Log Drains) veya Cloudflare/WAF logları gerekir.
- `user_device_integrity` bu hesaplarda **boş** → Play Integrity attestation'u üretimde
  uygulanmamış (gap-audit §1.1'deki `20270228830000` hâlâ eksik). Cihaz güvenliği filtresi yok.
- Kayıt sırasında DOB/ülke/cinsiyet metadata'dan geliyor ve doğrulanmıyor; `profiles.date_of_birth`
  diye kolon yok, dolayısıyla yaş kontrolü yalnız meta veride.

## 9. Öneriler (onayını bekleıyorum, hiçbirini uygulamadım)

1. **Domain bazlı süzme:** `acebote.com`, `beykoo.com`, `getslabel.com`, `indoroot.com`, `obcma.com`
   ve genel disposable-liste (verifyle / mail.tm / tempmail aileleri) için kayıt uyarısı;
   bunlara özel `welcome_bonus` **geciktirilsin** (ör. ilk ödeme veya 24 s + 1 session şartıyla).
   Bugünkü 1.980 coin'in geri alınması ledger'da düzeltme gerektirir (not: finansal tablolarda
   mutabakat bozmamak için append-only düzeltme).
2. **Eşikleri yeniden tanımla:** aynı `(device_model, os_version, city)` + 60 dk penceresinde
   ≥3 kayıt → cihaz grubu değil **coğrafya-cihaz kümesi** olarak işaretlenmeli; mevcut
   `device_auto_ban_on_link` hash-tekrar-kullanımı varsaydığı için bu deseni yakalamıyor.
3. **Signup'ta IP sakla:** `user_client_info` veya `user_acquisition`'a `signup_ip` + geo kolonu;
   eş-IP analizi kalıcı olarak mümkün olur (bugün yapılamıyor).
4. **agency_code doğrula:** olmayan kod reddedilsin ya da `unknown` yazılsın.
5. **Play Integrity migration'ını üretime al** (`20270228830000`) — emitatör/orchestrated cihaz
   tespiti için gereken tek gerçek sinyal bu.
6. **Bu 33 hesabın akıbeti:** silmek/banlamak **senin onayınla** olur; istersen önce 48 s daha
   izleyip (payment yapıp yapmadıklarına bakarak) toplu `banned_until` + admin bildirim
   senaryosunu hazırlarım.

## 10. Kısa cevap

Evet, **Hindistan tarafı spam** — tek bir operatör, Ludhiana merkezli, cihaz modeli sabit
(CPH2767), cihaz hash'ini her kayıtta sıfırlıyor, geçici ama **okunabilen** e-posta servisleri
kullanıyor, DOB'u script'liyor ve şu ana kadar 33 hesap üretti. Son 1 saatlik 24 kaydın
11'i bu kümeden; 13'ü IN. Aynı **hesap** değil, aynı **cihaz ailesi**; aynı **IP** veritabanında
tutulmadığı için doğrulanamıyor.
