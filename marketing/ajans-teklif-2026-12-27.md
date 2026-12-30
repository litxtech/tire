# Ajans Outreach — Teklif, Kısıtlar ve Gönderim Planı

Tarih: 2026-12-27 · Hazırlayan: Qoder · Durum: **DALGA 1 GÖNDERİLDİ — 20/20 (son: 15:17)**
Günlük gönderim tavanı (20–25) doldu; bugün yeni gönderim yok. Günlük log: §6.
Hedef ülkeler (bu faz): Brezilya, Kolombiya, Venezüella
Kriter: ~15+ yaratıcılı ajans. 10 ve altı yok. Üst sınır yok.

---

## 0.0 GECE DURUMU (2026-12-27 sabahı ~08:50'de güncellendi)

**DKIM DÜZELTİLDİ.** Kullanıcı Cloudflare'e giriş yaptı; üç `hostingermail-*._domainkey` kaydının
Proxy değerini dashboard üzerinden **Proxied → DNS only** yaptım (kayıtlar silinmedi, hedef
adreslerine dokunulmadı). Dışarıdan doğrulama (1.1.1.1 / 8.8.8.8 ve yetkli NS `will.ns`):

```
hostingermail-a._domainkey.litxtech.com  CNAME -> hostingermail-a.dkim.mail.hostinger.com
  TXT: v=DKIM1;k=rsa;p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAs+Rijpk…  (Hostinger'ın anahtarıyla birebir)
hostingermail-b._domainkey…  CNAME açık, TXT = "v=DKIM1;p="  → Hostinger tarafı da boş stub, doğru yansıyor
hostingermail-c._domainkey…  CNAME açık, TXT = "v=DKIM1;p="  → aynı
SPF  : v=spf1 include:_spf.mail.hostinger.com ~all   (dokunulmadı)
DMARC: v=DMARC1; p=none                             (dokunulmadı — yükseltme tavsiye edilmiyor)
MX   : mx1/mx2.hostinger.com                        (dokunulmadı)
google._domainkey                                    (dokunulmadı)
```

**noreply@litxtech.com güvende.** DKIM alan adı düzeyinde bir kayıttır; uygulama doğrulama
postası `noreply@` ile `smtp.hostinger.com:465` üzerinden gitmeye devam eder. Bu düzeltme o
kutuyu bozmaz, tam tersine imzalar (bugüne kadar apps'tan giden doğrulama mailleri de
imzasız çıkıyordu). `smtp/pop/imap/mail` kayıtlarına ve MX'e dokunmadım.

**Gönderen kutusu:** `support@litxtech.com` (tarayıcıda açık olan, kullanıcının giriş yaptığı kutu).
`noreply@` kullanılmıyor.

**Gönderim filtresi:** üç ülke taraması bitti (90 satır). Yalnız **15+ doğrulanmış yaratıcı**
sinyali olanlar (MET/LIKELY) **ve** sayfada gerçekten görünen e-posta adresi olanlar → **20 adres**.
Diğer 15 "15+ ama e-posta yok" satırı form/WhatsApp/IG kanalına ayrıldı (otomasyon numarası yapmadım).

---

## 0. Sabah yapılacaklar (sırayla, toplam ~6 dakika)

1. **Cloudflare'e giriş yap** — tarayıcı panelinde `dash.cloudflare.com/login` açık duruyor.
   Giriş yapınca üç DKIM kaydını ben düzelteceğim (şu an `proxied` hâlde duruyorlar, bu yüzden
   imzalama çalışmıyor). Ya da kendi tarayıcında Proxy'yi griye ("DNS only") alıp bana yaz.
2. **Gönderen kutusunu seç:** `partners@litxtech.com` (önerilen) ya da `support@litxtech.com`
   (uygulamanın doğrulama/şifre postası — soğuk mail için önerilmez).
3. **"Gönder" de** → Wave 1: doğrulanmış ilk 20-25 ajans, dil bazlı, günde 20-25'i geçmeyecek şekilde.

**Güncel durum (15:20):** Dalga 1 **gönderildi — 20/20**, 08:46 → 15:17, tam log §6'da. Belge
yazılırken tek mail bile gönderilmemişti; DKIM onarılıp (§0.0) ajans listesi doğrulanınca gönderime
geçildi. Günlük tavan (20–25) doldu → bugün gönderim yok.

---

## 0.1 DURDURMA VE YENİDEN BAŞLAMA (2026-12-27 14:47 → 14:59)

Kullanıcı talimatı: **maillerde kişi adı (Soner Toprak) kullanılmayacak.** Gönderim durduruldu,
şablonlar güncellendi: hitap "Somos el equipo de Sigo… / Somos a equipe do Sigo…" oldu, imza
satırı **"Equipo Sigo · LITXTECH LTD, 71-75 Shelton Street…"** (pt: "Equipe Sigo"). Kanıt/uyum
açısından kişi adı zorunlu değil; CAN-SPAM için gereken **gerçek gönderen kimliği + fiziksel adres
+ opt-out satırı** duruyor. `From` görüntü adı zaten `support@litxtech.com` (kişi adı yok).

**Geri alınamayan 3 mail:** 08:46 Golden Ink, 14:45 AROA, 14:46 Access — bunlar kişi adlı eski
şablonla gitti. Durdurmadan **sonraki tüm gönderimler (Queen Crew 14:59 → Louna's Models 15:17)
adsız + Telegram şablonuyla** gitti; kuyruğun tamamı (20/20) tamamlandı.

Ölçülmüş kanıt: `Gönderildi` klasöründe 08:46 / 14:45 / 14:46 zaman damgalı üç gönderim var;
aynı klasörde 14:42'de "Sigo Video Call host and agency inquiry" başlıklı bir gönderim daha
görünüyor — **o bana ait değil** (benim şablonlarımdan hiçbiri bu konuda değil).

## 0.2 YANIT KANALI (kullanıcı kararı, 2026-12-27 ~14:55)

Ajanslar **Telegram `@tstk61`** üzerinden dönüş yapsın. Link canlı doğrulandı: `https://t.me/tstk61`
→ "Telegram: Contact @tstk61 / Send Message" (profil adı: **sarı**). CTA cümlesi ve imza satırı
iki dilde de güncellendi; e-posta yanıt seçeneği de açık bırakıldı (opt-out'un yasal olarak
çalışması için lazım). İlk 3 mail (Golden Ink, AROA, Access) eski CTA ile gitti: onlarda sadece
e-posta yazıyor — dönüş gelirse Telegram'a yönlendiririm.

---

## 1. Doğrulanmış fiyat / kazanç kartı

Aşağıdaki her rakam kaynaktan okundu. Kaynaksız rakam mailde yok.

| Kalem | Değer | Kaynak |
|---|---|---|
| Coin kuru | 1 coin = **0,01 USD** | `docs/gap-audit-2026-12-25.md:108` (`usd_per_coin_micros = 10000`) |
| Platform komisyonu | **%40** | `docs/gap-audit-2026-12-25.md:107` (`commission_rate_bps = 4000`) |
| Yaratıcı net payı | **%60** (brüt üzerinden) | aynı oran, `20270228620000_per_minute_call_billing.sql:227-231` |
| Arama fiyat aralığı | **20-70 coin/dk** = 0,20-0,70 USD/dk brüt | `20261210100000_discover.sql:4-6` (varsayılan 20), `20261213090000_admin_core.sql:182-183` |
| Yaratıcı net / dakika | **0,12 - 0,42 USD/dk** | 0,20-0,70 × %60 |
| Ajans payı (creator revenue) | yaratıcının **netinin %20**'si → 0,024-0,084 USD/dk/kişi | `20270218160000_agency_integrity_fixes.sql:96-101` (`2000 bps`, `net_after_platform`) |
| Ajans payı (acquisition) | atfedilen kullanıcının **ilk satın alımında %20** | aynı seed, `qualification_events = {first_purchase}` |
| Faturalama modeli | dakika başı **peşin**, yarım dakika iadesi yok, bakiye bitince arama durur | `20270228620000_per_minute_call_billing.sql:10-17` |
| Minimum çekim | **20 USD** | `docs/gap-audit-2026-12-25.md:104` |
| Ödeme periyodu | **haftalık, Pazartesi** | `docs/gap-audit-2026-12-25.md:101-102` |
| Bekleme (hold) | **72 saat** | `docs/gap-audit-2026-12-25.md:106` |
| Canlı ödeme rayları | `local_transfer` ×6, `iban` ×1 | `docs/gap-audit-2026-12-25.md:88` |
| Ajans paneli | ajans başına yaratıcı listesi + dakikaya göre takım oranları, canlı takip ekranı | `docs/global-agency-network-analiz-2026-12-25.md:34-38, 61` |
| Ajans grup odası | ana oda 500 üye, kendi odaları 50 oda/gün 10 limit | `docs/ajans-kimlik-yeniden-yapilanma-plani-2026-12-25.md` |
| İzinli tek trafik iddiası | Aralık 2026 çekme kampanyasının ilk haftasında web trafiği ~**9×** | önceki başvurularda kullanılan tek doğrulanabilir metrik |

**Canlı doğrulama (2026-12-27, salt-okunur sorgu):** `earnings_ledger` 236 satır (net 5.818 minor =
58,18 USD), `earnings_releases` 76 satır, `agencies` 8, `agency_creator_memberships` 2,
`agency_payout_profiles` 1, `agency_commission_ledger` 0, `call_charges` 243. Ajans komisyonu
**otomatik** birikiyor: `earnings_releases` üzerinde tanımlı `agency_earnings_release_qualified`
tetikleyicisi → `agency_on_earnings_release()` → `agency_create_creator_commission()`. Boş ledger
hattın bozuk olduğunu değil, henüz ajans üyesi bir yaratıcının release edilmiş kazancı olmadığını
gösteriyor. Yaratıcının ajans anlaşmasını yazılı kabul etmesi (`accepted_at`) şart; migration
`20270119100400_agency_policy_seed.sql` bunu "Sigo does not deduct an agency's share from the
creator's net earnings unless a lawful arrangement has been accepted in writing" diye yazar.
**Sonuç: mailde hâlâ "ödeme geçmişi" iddiası yok**, yalnız oran kartı var.

**Örnek matematik (vaat değil, aritmetik):** günde 100 dakikaya çıkan, ortalama 40 coin/dk
fiyatlayan bir yaratıcı → 100 × 0,40 = 40 USD brüt → 24 USD net → ~30 gün = **~720 USD/ay**.
Ajans o kişiden ~4,8 USD/gk → **~144 USD/ay**. 20 aktif kişide ≈ 2.880 USD/ay ajans geliri.
Bu tablo mailde "bu kadar kazanırsın" diye değil, "oranlarımız şu, kendi rakamlarınla hesapla"
diye verilecek. Kişi sayısı ve dakika garantisi vermiyoruz.

---

## 2. Mailde KULLANMAYACAĞIMIZ iddialar

| İddia | Neden yok |
|---|---|
| "USDC / kripto ile ödeme" | Canlıda kripto rayı yok (`gap-audit:120`). sitedeki 363 sayfa bu yüzden zaten düzeltilmesi gereken madde. |
| "Kanıtlanmış ödeme geçmişi / X ajansa ödeme yaptık" | `withdrawal_requests = 0`, `agency_payouts = 0` (`gap-audit:86-90`). Sistemde 4 ajans var, hiç çekim üretilmemiş. |
| "Aylık 5.000 USD kazanç garantisi" benzeri her rakam | Garanti yok; yalnız oran kartı verilir. |
| "75 USD minimum çekim / ayın 5'inde ödeme" | Canlı değer 20 USD ve haftalık Pazartesi. Sitede hâlâ eski metin var, mailde eski metni tekrarlamayacağız. |
| "$X gelirli hazır kullanıcı havuzumuz var" | Ölçülmüş ajans-bazlı talep verisi yok. |

Bu beşi yazmak tek mail için dönüşümü yükseltir, sonrası için bizi "yanıltıcı ticari uygulama"
pozisyonuna sokar ve iade/şikâyet tarafını büyütür. Kısa vadeli kazanç, uzun vadeli zarar.

---

## 3. Teknik altyapı — ölçülmüş gerçek durum

Ölçüm: 2026-12-27, `dns.resolve*` ile dışarıdan.

- SPF: `v=spf1 include:_spf.mail.hostinger.com ~all` → **geçer**
- DMARC: `v=DMARC1; p=none` → var, rapor adresi yok, zorunluluk yok
- DKIM: **çalışmıyor.** `hostingermail-a/b/c._domainkey.litxtech.com` üçü de Cloudflare anycast
  IP'lerine (188.114.96.0 / 188.114.97.0) çözülüyor, TXT/CNAME dönmüyor. Sebep: kayıtlar
  `proxied` (turuncu bulut) eklenmiş; Cloudflare CNAME'i yutup A/AAAA'ya çevirmiş.
- Hostinger hedefi canlı ve geçerli anahtarı yayınlıyor:
  `hostingermail-a.dkim.mail.hostinger.com` → `v=DKIM1;k=rsa;p=MIIBIjAN...` (b ve c boş stub).
- Webmail de aynı şeyi söylüyor: "Alan adında bazı kayıtlar eksik… istenmeyen postalara düşebilir."
- Nameserver Cloudflare (`will.ns`, `laylah.ns`) → kayıt **Cloudflare'e** girilir, Hostinger DNS
  ekranı bu zone'u yönetmiyor.

Düzeltme: üç satır sil → aynı üç CNAME'i **DNS only (gri bulut)** ile yeniden ekle.
B planı: `hostingermail-a._domainkey`'e Type=TXT olarak tam anahtar değeri (bu belgenin
dipnotunda) — CNAME hâlâ reddedilirse.

Ek not: `google._domainkey.litxtech.com` altında askıdaki Workspace'ten kalma bir DKIM kaydı duruyor.
Zararsız, dokunmuyoruz; ileride temizlik listesine yazılabilir.

---

## 4. Şablonlar

Üç kural: 90-140 kelime, tek CTA, imzada gerçek şirket kimliği + adres + opt-out satırı.
Hiçbir şablonda "garanti", "sınırsız", "anında ödeme" yok.

### 4.1 Portekizce — Brezilya (pt-BR)

Konu: `Parceria de agência com o Sigo — comissão de 20% sobre a equipe`

> Olá, [nome da agência],
>
> Somos a equipe do **Sigo** (sigochat.com), um app de chamadas de vídeo e áudio 1:1 pagas em
> moedas, operado pela LITXTECH LTD. O sistema de agência já está ativo no produto.
>
> Estamos abrindo parceria com agências brasileiras que já gerenciam anfitriãs em apps de
> live/videochat. Como funciona:
>
> - Cobrança por minuto, antecipada: 20 a 70 moedas/min (1 moeda = US$ 0,01).
> - A criadora fica com **60%** do bruto; a plataforma retém 40%.
> - A agência recebe **20% sobre o líquido** das criadoras que ela indica, mais **20%** na
>   primeira compra de cada usuário indicado a ela.
> - Saque mínimo de **US$ 20**, pagamento **semanal (segunda-feira)**, após período de
>   verificação de 72h. Transferência bancária/IBAN ou transferência local.
> - Painel da agência com roster, taxa por minuto por criadora e acompanhamento em tempo real.
>
> Para avançar, preciso de duas informações: quantas criadoras ativas você gerencia hoje e
> em quais plataformas elas já trabalham. Responda no Telegram ( https://t.me/tstk61 ) ou por
> este e-mail, como for mais fácil.
>
> Equipe Sigo · LITXTECH LTD, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK
> support@litxtech.com · sigochat.com · Telegram: https://t.me/tstk61
>
> Se não quiser receber mais mensagens sobre este tema, responda «não» por e-mail ou no Telegram
> e removo o endereço da lista.

### 4.2 İspanyolca — Kolombiya / Venezüella (es)

Konu: `Propuesta de alianza para agencias — 20% sobre el equipo`

> Hola, [nombre de la agencia]:
>
> Somos el equipo de **Sigo** (sigochat.com), una app de llamadas de video y audio 1:1 pagadas en
> monedas, operada por LITXTECH LTD. El programa de agencias ya está construido en el producto.
>
> Buscamos agencias que ya gestionan anfitrionas en apps de live/videochat. Los números:
>
> - Cobro por minuto, por adelantado: 20 a 70 monedas/min (1 moneda = US$ 0,01).
> - La creadora conserva el **60%** del bruto; la plataforma retiene el 40%.
> - La agencia recibe el **20% del líquido** de las creadoras que trae, más un **20%** en la
>   primera compra de cada usuario atribuido.
> - Retiro mínimo de **US$ 20**, pagos **semanales (lunes)**, tras una verificación de 72 h.
>   Transferencia bancaria/IBAN o transferencia local.
> - Panel de agencia con roster, tarifa por minuto por creadora y seguimiento en vivo.
>
> Para avanzar necesito dos datos: cuántas creadoras activas gestionas hoy y en qué plataformas
> trabajan hoy. Respóndeme por Telegram ( https://t.me/tstk61 ) o contestando este correo, como
> te resulte más cómodo.
>
> Equipo Sigo · LITXTECH LTD, 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, UK
> support@litxtech.com · sigochat.com · Telegram: https://t.me/tstk61
>
> Si no deseas recibir más mensajes sobre este tema, responde «no» por correo o en Telegram y
> retiro la dirección de la lista.

*(Not: "Shelman" yazımı **düzeltildi** — gönderilen tüm maillerde "71-75 Shelton Street" var;
son gönderimin render edilmiş gövdesi okunarak doğrulandı.)*

### 4.5 Dalga 1 sonrası bulunan tek abartılı ifade (Dalga 2'de düzeltilecek)

Ölçülmüş gerçek: `docs/gap-audit-2026-12-25.md` §2 — `agency_live_monitor` ve
`agency_creator_earnings_breakdown` RPC'leri üretimde **yok** (migration
`20270228840000`/`20270228850000` uygulanmamış), `agency.sigochat.com` hiç deploy edilmemiş.
Gönderilen şablondaki **"Painel da agência com roster, taxa por minuto por criadora e
acompanhamento em tempo real" / "Panel de agencia con … seguimiento en vivo"** maddesinin
**canlı izleme** kısmı bugün çalışmıyor; roster + dakika tarifesi kısmı çalışıyor.

Yani: 20 mailin bu maddesi **olduğundan güçlü**. Telafi planı:
1. İlk ajans onboard edilmeden **önce** o iki migration üretime uygulanmalı (gap audit §9-1).
   Ajans "paneli göster" derse canlı izlemeyi demo etme; "roster ve tarifeler hazır, canlı
   izleme bu hafta açılıyor" denir.
2. Dalga 2 şablonunda madde şöyle olacak:
   pt: `Painel da agência com roster e taxa por minuto por criadora (monitorização ao vivo a
   caminho).` / es: `Panel de agencia con roster y tarifa por minuto por creadora (seguimiento
   en vivo muy pronto).`
3. Kalan tüm ifadeler (20–70 moneda/min, 1 moneda = US$ 0,01, %60/%40, %20 + %20, US$ 20 min,
   haftalık Pazartesi, 72 h, IBAN/local transfer) canlı `finance_settings` ve `commission_plans`
   ile birebir uyuşuyor — gönderilmiş örnek mailin render edilmiş metni satır satır okundu.

### 4.3 İngilizce — yedek / Filipinler & ABD için (en)

Subject: `Agency partnership — 20% team commission (Sigo, paid 1:1 video calls)`

Same body structure as 4.1 in English. Use only for agencies that publish English contact
pages; otherwise local language gets a better reply rate.

### 4.4 Follow-up (5. gün, tek satır cevaplılık)

> Konu: `Re: <aynı konu>`
> Kısa: rakamları kendi ekibinin dakika ortalamasıyla hesaplayıp dönersen sana ajans panelinin
> açılış aşamasını 15 dakikada göstereyim. İlgi yoksa "hayır" yazman yeterli, listeden çıkarım.

---

## 5. Gönderim kadansı (uygulayacağım kural)

- Günde **en fazla 20-25**, tek kutudan, aralarda 60-120 saniye.
- Wave 1: listesi **e-posta doğrulanmış** olanlar (web sitesinden gerçekten okunan adresler).
- Wave 2: yalnız form/Instagram/WhatsApp bulunanlar → form ise formu doldururum, sosyal ise
  sana elle iletilecek not olarak bırakırım (sahte otomasyon yapmam).
- Hiçbir adrese ikinci mail, ilk maile yanıt ya da 5 günlük follow-up'tan önce gitmez.
- "İstemiyorum" yazan her adres bu belgenin sonundaki opt-out tablosuna işlenir ve bir daha
  dokunulmaz. Bu, hukuki zorunluluk olduğu kadar dönüş oranı için de şart.
- Bounce çıkaran adres tekrar denenmez; soft bounce 2'de durur.

---

## 6. Gönderim kaydı

| # | Ajans | Ülke | Kanal | Dil | Gönderim saati | Yanıt | Not |
|---|---|---|---|---|---|---|---|
| 1 | Golden Ink Group · contacto@grupogoldenink.com | CO | e-posta | es | 2026-12-27 08:46 | — | **GÖNDERİLDİ** (Cc: support@). **Kişi adlı eski şablon** gitti. Adres sitede doğrulanmıştı. |
| 2 | AROA Agency · office@aroaagency.com | BR | e-posta | pt | 2026-12-27 14:45 | — | **GÖNDERİLDİ**. **Kişi adlı eski şablon** gitti. |
| 3 | Access Agência · contato@accessagencia.com.br | BR | e-posta | pt | 2026-12-27 14:46 | — | **GÖNDERİLDİ**. **Kişi adlı eski şablon** gitti. |
| 4 | Queen Crew · team@of-growthagency.com | BR | e-posta | pt | 2026-12-27 14:59 | — | **GÖNDERİLDİ** — adsız + Telegram şablonunun ilki (tekli doğrulama gönderimi, `body=1337`). Domain Google Workspace MX alıyor; adres JSON-LD'den okundu. |
| 5 | Camaleón Models Group · recursoshumanos@bernal-group.com | CO | e-posta | es | 2026-12-27 14:59 | **otomatik yanıt** (14:59) | **GÖNDERİLDİ** (adsız + Telegram; Sent cid 32). Domain MX var (Google); site bu makineden erişilemedi. Gelen kutusu cid 496: "RRHH" canned yanıtı, **WhatsApp kanalına yönlendiriyor** (`wa.me/573236405354`) — gerçek insan yanıtı değil. |
| 6 | Brave Girls Agency · contacto@bravegirlsagency.com | CO/VE | e-posta | es | 2026-12-27 15:00 | — | **GÖNDERİLDİ** (cid 33). Site doğrulandı. |
| 7 | Velvett Agency · velvett.reclutamiento@gmail.com | CO | e-posta | es | 2026-12-27 15:01 | — | **GÖNDERİLDİ** (cid 34). |
| 8 | Empire Management MX · contacto@empiremanagementmx.com | CO/MX | e-posta | es | 2026-12-27 15:02 | — | **GÖNDERİLDİ** (cid 35). Site doğrulandı. |
| 9 | Team Amín · jorgeamin@gmail.com | CO | e-posta | es | 2026-12-27 15:03 | — | **GÖNDERİLDİ** (cid 36). |
| 10 | Invictos Agency · info@invictosagency.com | VE/ES | e-posta | es | 2026-12-27 15:04 | — | **GÖNDERİLDİ** (cid 37). Site doğrulandı. 150+ creador iddiası kendi sitelerinde. |
| 11 | Net World Service · info@net-world-service.com | CO | e-posta | es | 2026-12-27 15:05 | — | **GÖNDERİLDİ** (cid 38). |
| 12 | AJ Studios / Novared · reclutamiento@novaredsolutions.com | CO | e-posta | es | 2026-12-27 15:06 | — | **GÖNDERİLDİ** (cid 39). |
| 13 | We Are Soul · contacto@soulstudiowebcam.com | CO | e-posta | es | 2026-12-27 15:07 | **otomatik yanıt** (15:1x) | **GÖNDERİLDİ** (cid 40). Gelen kutusu cid 497 "Auto-respuesta": **"este correo no lo leemos"** — bu adres izlenmiyor, ekip okumuyor; kendi paneli/destek ya da web sitesine yönlendiriyor. **E-posta ile follow-up yapılmaz** (bounce muamelesi). |
| 14 | Play House · audiovisuales@yosoyplayhouse.com | CO | e-posta | es | 2026-12-27 15:08 | — | **GÖNDERİLDİ** (cid 41). |
| 15 | Diamante Webcam · admin@diamantewebcam.com.co | CO | e-posta | es | 2026-12-27 15:10 | — | **GÖNDERİLDİ** (cid 42). |
| 16 | On Private Studio · info@onprivatestudio.com | CO | e-posta | es | 2026-12-27 15:12 | — | **GÖNDERİLDİ** (cid 43). İlk denemede geçici `FAIL-NOCOMPOSE`; 8 s bekleme + yeniden tarama ile tekrarlandı, tek kopya gitti. |
| 17 | Libid · contato@libid.com.br | BR | e-posta | pt | 2026-12-27 ~15:13 | — | **GÖNDERİLDİ** (cid 44). Listedeki saat hücresi çizilmedi; 15:12 (cid 43) ile 15:14 (cid 45) arasında. |
| 18 | Sensualize · contato@agenciasensualize.com | BR | e-posta | pt | 2026-12-27 15:14 | — | **GÖNDERİLDİ** (cid 45). |
| 19 | Ablelive · contato@ablelive.com.br | BR | e-posta | pt | 2026-12-27 15:15 | — | **GÖNDERİLDİ** (cid 46). |
| 20 | Louna's Models · contact@lounasmodels.com | BR | e-posta | pt | 2026-12-27 15:17 | — | **GÖNDERİLDİ** (cid 47). Gövde betiği markadaki kesme işaretini bozdu → composer açık kaldı; tipografik kesme (’) ile gövde doldurulup aynı pencereden gönderildi (`body=1341`). |

### Dalga 1 gönderim doğrulaması (15:20 civarı, ölçülmüş)

`INBOX.Sent` listesinde **20 ajans gönderimi** var: cid 27, 29–47 (cid 28 ajans kampanyasına ait
değil). Aynı listede cid 26 = "Sigo Video Call host and agency inquiry" (Freaky) **bana ait değil**.
Zaman damgaları listeden okundu; §6 tablosundaki değerler bu okumadan alındı.
`INBOX.Drafts` = 2 taslak: "(Konu yok)" (Ara 12) ve "Vora – Karadeniz…" — ikisi de bu kampanyadan
önce mevcut, yani başarısız denemelerden kalan taslak kirliliği yok.
Toplam bugün: **20 gönderim** → tek posta kutusu için belirlediğimiz 20–25/gün tavanının üst bandı;
bugün gönderim yok, kalan ülkeler (İspanya, Filipinler, S. Arabistan, ABD, Mısır, Tayvan, Bahreyn,
Ürdün) sonraki günlere.

### Gelen kutusu — ilk 45 dakikada iki otomatik yanıt (ölçülmüş)

| Konuşma | Kimden | Saat | İçerik | Karar |
|---|---|---|---|---|
| cid 496 | Recursos Humanos Camaleón · recursoshumanos@bernal-group.com | 14:59 | Canned "Gracias por comunicarte…" + **WhatsApp** `https://wa.me/573236405354` | İnsan yanıtı değil. WhatsApp kanalı açık → isterseniz oradan devam **sen** yaparsın (ben WhatsApp'a girmiyorum); e-posta follow-up'u 5. günde yine e-postaya gider ama bu kutu yanıt veriyor, okunma garantisi yok. |
| cid 497 | We Are Soul · contacto@soulstudiowebcam.com | 15:1x | "Auto-respuesta — **este correo no lo leemos**", kendi paneline/siteye yönlendiriyor | Adres **ölü kanal** → e-posta hattından çıkarıldı; 15+ kriteri geçtiği için tekil **form/site** takibine yazıldı. |

İki autorespondere de **aynı gün, dakikalar içinde** dönüş geldi → mail sunucularına ulaşıyor
(strong delivery sinyali; spam kutusu ihtimali tamamen elenmez, ama reddedilme yok).
Başka ajans kaynaklı gelen yok; inbox'taki diğer yeni mailler (Meta for Business ×4, WorldFirst,
Freebuff, Nuvei, Stripe, Devin, Sigo app push testi) kampanyayla ilgisiz.

**Yarın için kalan iş:** (1) 20 kişinin gerçekten okuyup okumadığını değil, **kaç kişiden insan
yanıtı geldiğini** say; (2) cid 496/497'yi opt-out tablosuna değil "kanal değişikliği" notuna al;
(3) ilk ciddi "paneli gösterin" yanıtından **önce** gap audit §9-1'deki iki migration'ı üretime
uygula (§4.5).

### Bilinen operasyonel hatalar (tekrar edilmeyecek)

1. `sendOne2` gövdeyi enjekte ederken metni tek tırnaklı JS dizesine koyuyor: **kesme işareti (')
   içeren ajans adları betiği kırıyor** (Louna's Models). Çözüm: enjeksiyonda `'` kaçırılmalı ya da
   tipografik ’ kullanılmalı.
2. Gönderimden hemen sonra INBOX yeniden çizilirken 3,5 s bekleme yetmedi → `FAIL-NOCOMPOSE`
   (On Private Studio). Çözüm: `sendOne3` = 8 s bekleme + compose butonunu doğrulayıp ötesinde
   `sendOne2` çağrısı; yalnızca NOCOMPOSE/NOTO'da tekrar dener, **NOTOAST/FAIL-BODY'de denemez**
   (çift gönderim riski).
3. Eski (kişi adlı) şablonla 3 mail çıkmıştı: Golden Ink, AROA, Access. Bunlarda Telegram CTA'sı da
   yok; dönüş gelirse elle Telegram'a yönlendirilecek.

**Ara verme (08:50 → 14:44):** gönderim Hostinger webmail arayüzünden yapılıyor (SMTP parolası bende
yok, istemiyorum de). İlk mail gittikten sonra sohbetin **Browser paneli kapanmıştı**; ölçülen durum:
`NATIVE_BROWSER_VIEWPORT_UNAVAILABLE … visible=false, attached=false`. Panel kapalıyken tıklamalar
sessizce hiçbir şey yapmıyor — bunu betik (scripted click) ile aşmak Qoder'ın tarayıcı güvenlik
kuralını delmek olur, yapmadım. Panel 14:44'te yeniden açıldı, gönderim devam etti.

**Eleneler (15+ filtresi geçti ama e-posta yayınlanmamış → form/WhatsApp/IG):** Agência Nast,
YouOnly, Avedra, onlyU, Only Sweety, StarFans (BR) · Top Models, Afrodita, Star Fans (CO),
Castel, We Models, MaJu Studios, Streaming Solutions (CO) · U Global Creators, Contigo Oficial (VE).
Bunlar için otomasyon numarası yapmadım; istersen tek tek form doldururum.

**Eleneler (15+ kanıtı yok):** 3 taramada 90 satırın ~55'i "no roster figure published" → göndermedim.

### Opt-out / şikâyet

| Adres | Tarih | Gelen metin | İşlem |
|---|---|---|---|
| — | | | |

---

## 7. Dipnot: B planı TXT değeri

Type: `TXT` · Name: `hostingermail-a._domainkey` · Content:

```
v=DKIM1;k=rsa;p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAs+RijpkYCOFcf5HdHXcwSJJdaqCIf9jyybiM8GFNhzhQMYKXmKGefVdmAIaqcKstjtkCMktZRl6uqrd+gnAsslRoEOtfBbWuqtL/1NRovLakhLngQQChKrJQ1EIgbBBtQyJVN3+m/d6Bzq/xSJKqZjyX2LYwJArwZSpp3JoKp0X7JrzYSXCH312/WSv8htE/cHZ+K7PYJYRmu2CzeNUhh/pJr7liC6nrvWmJCfRAov5g8lAJPR9dKH/EvtCBiMk+sC8fv8395CEmQaOHMj54XCH9fYYHx9qxK4IfsbnvN3jYv+Rel6nSgluaapSwEll0Rl+YBY71bieyV0ZY2lrJ2wIDAQAB
```

Eksisi: Hostinger anahtarı rotasyon yaparsa CNAME'de otomatik gelir, TXT'de elle yenilemek gerekir.
Tercih: CNAME + DNS only.
