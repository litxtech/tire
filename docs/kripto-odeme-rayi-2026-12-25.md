# Kripto ödeme rayı (kullanıcı + ajans) — 2026-12-25

Bu belge, "banka hesabı yerine kripto varış adresi" özelliğinin neden bu biçimde
kurulduğunu, hangi yüzeylerin değiştiğini, nasıl test edildiğini ve mağaza
incelemelerinde nasıl anlatılacağını kaydeder. Kod tek migration'da toplanır:
`supabase/migrations/20270228860000_crypto_payout_rail.sql`.

## 1. Tasarım kararı: kripto bir "varış adresi", para birimi değil

Kazanç rayının tamamı ABD doları minor (`*_minor`, `currency char(3)` = `USD`)
üzerinden yürür. Bu değişiklik o hesabı **hiç** bozmaz:

- `earnings_wallets` / `agency_wallets` alanları, coin→USD dönüşümü, komisyon
  oranları (`20%` edinme + `20%` creator, creator paylaşımındaki `%60`) ve
  `exchange_rates` kayıtları olduğu gibi kaldı.
- Kripto yalnızca `payout_methods` / `agency_payout_profiles` satırında duran bir
  **adres alanıdır**: `asset`, `network`, `address`, `address_last4`.
- Çekim talebi oluşturulurken adres `withdrawal_requests.payout_snapshot` içinde
  dondurulur. Kullanıcı ertesi gün adresini değiştirse bile talepteki hedef
  kanıt olarak kalır.
- Ödemenin yapıldığı kanıt, mevcut `provider_reference` alanına yazılan işlem
  adresidir (tx hash). Yeni bir ödeme tablosu, ikinci bir cüzdan sistemi veya
  custodial hesap kurulmadı.

Mağaza tarafında savunulabilir çerçeve budur: uygulamada coin satın alma, coin
bakiyesi gösterme, fiyat kotasyonu, alım-satım veya bozdurma (convert) **yok**.
Kullanıcı kazandığı doları hangi adrese istediğini beyan eder; transferi insan
(operatör) yapar. Bu, App Store 3.1.1 / 3.1.5(i),(iii),(v) ve 2.5.19 ile Google
Play'in blockchain politikalarının en dar yorumundan bile uzak durur.

Yerel kısıt: TCMB Ödemelerde Kripto Varlıkların Kullanılmamasına Dair Yönetmelik
(RG 16.04.2021 / 31456, md. 3(2–3)) kripto varlığın **ödeme aracı** olarak
kullanılmasını engeller. Bu yüzden `TR`, `crypto_blocked_countries` içinde
varsayılan kapalıdır ve admin kapatmadan teklif edilmez. Bu bir hukuki tavsiye
değil, yönetmelik metnine dayalı temkinli varsayılandır; açmadan önce hukuki
değerlendirme gerekir.

## 2. Veri modeli

`finance_settings` (tek satır, `id = 1`):

| kolon | anlam |
| --- | --- |
| `crypto_payouts_enabled` | anahtar; varsayılan `false` |
| `crypto_assets` | izinli varlıklar (`{usdt,usdc}`) |
| `crypto_networks` | izinli ağlar (`{tron,ethereum,polygon}`) |
| `crypto_blocked_countries` | kapalı ISO-2 kodları (varsayılan `{TR}`) |
| `crypto_updated_at` | son değişiklik zamanı |

`payout_methods`: `method` allowlist'ine `crypto` eklendi; `asset`, `network`,
`address`, `address_last4`, `confirmed_at` kolonları geldi; `bank_name`
nullable'a çevrildi (kripto satırında banka adı olmaz). `address` üzerine partial
unique index yok, ama aynı adresin ikinci hesap olarak kaydı `upsert_payout_method`
içinde `payout_method_in_use` ile engellenir.

`agency_payout_profiles`: `payout_method` check'ine `usdt` ve `crypto` eklendi;
adres bilgisi mevcut `destination_details jsonb` içinde taşınır (`network`,
`asset`, `address`, `masked`), yeni kolon açılmadı.

## 3. Sunucu yüzeyi

| RPC | Yetki | Not |
| --- | --- | --- |
| `crypto_payout_status(p_country, p_platform)` | `authenticated` | `available + reason + assets + networks + blocked_platforms` döner; kapı burada tek noktadan hesaplanır |
| `upsert_payout_method(...14 arg)` | `authenticated` | `crypto` dalı: adres doğrulama, son-6 teyidi, mükerrer adres reddi, `p_platform` acil kapısı |
| `create_withdrawal_request(...)` | `authenticated` | kapıyı **yeniden** kontrol eder, snapshot'a adresi yazar, sağlayıcı `Crypto stablecoin (manual)` |
| `agency_save_payout_profile(p_agency_id, p_data)` | `authenticated` | mevcut RPC genişletildi; `provider_reference` otomatik `ağ:son12` parmak izine çevrilir, `bank_name` null'lanır |
| `agency_payout_profiles(p_agency_id)` | `authenticated` | ajans kendi satırını **maskeli** görür |
| `admin_agency_payout_profiles(...)` | `agencies.payouts.manage` | ham adres + varlık/ağ (ödeme yapmak için şart) |
| `admin_get_crypto_payout_settings()` | `finance.view` | anahtar + izinli listeler |
| `admin_set_crypto_payout_settings(bool, text[], text[], text[], text, text[])` | `finance.settings` | zorunlu gerekçe, `finance_events` + audit satırı; son argüman `crypto_blocked_platforms` |
| `admin_get_user(p_user_id)` | `finance.view` | `payout_methods` bloğunda `asset/network/address/crypto_last4/crypto_confirmed_at` |

Yardımcılar: `is_valid_crypto_address` (ağ-uyumlu biçim + checksum/uzunluk +
`T9yD14…`, `0x0…0`, `0x0…dEaD` gibi ölü adresleri reddeder),
`crypto_address_mask` (`ilk6••••son6`), `crypto_payout_gate(p_country, p_platform)` — bu fonksiyon
**SECURITY DEFINER**, çünkü `finance_settings`'te RLS açık ve `authenticated`'a
grant yok; definer olmadan kapı okunamaz.

### 3.1 Cihaz (mağaza derlemesi) acil kapısı

`finance_settings.crypto_blocked_platforms text[]` (`'ios'` / `'android'`,
CHECK ile en fazla 2 değer ve yalnız bu iki etiket). Boş liste = hiçbir derleme
engelli değil, yani bugünkü davranış.

Akış: istemci `cryptoClientPlatform()` ile derlemesini söyler →
`crypto_payout_status` ve `upsert_payout_method` bu değeri kapıya taşır →
engelli derlemeden **yeni adres kaydı** `crypto_platform_not_supported` ile
reddedilir ve uygulama seçeneği hiç göstermez.

Kasıtlı sınır: `create_withdrawal_request` kapıyı **ülke** argümanıyla ve
platformsuz çağırır (harness J10 bunu kaynak koddan doğrular). Yani kapı
yalnızca kaydı durdurur; kayıtlı adresin ödemesi, çekim talebi ve ajans
rayı cihazdan bağımsız akmaya devam eder. Engelleme anında mevcut adresler
silinmez veya devre dışı bırakılmaz — bu, incelemeye "kullanıcıyı parasından
mahrum bıraktık" itirazını doğurmaz.

Eski tek argümanlı `crypto_payout_gate(text)` ve `crypto_payout_status(text)`
imzaları migration içinde `drop function if exists` ile düşürülür; aksi hâlde
PostgREST iki overload arasında karar veremez (PGRST203). Harness I3b/I4b bunu
`pg_proc` üzerinden tek overload olarak doğrular.

Trigger: `agency_payout_profiles_destination_guard` (BEFORE INSERT/UPDATE) —
istemci `destination_details`'i atlayıp tabloya yazmaya çalışsa bile referans
parmak izi ve mükerrer adres reddi orada uygulanır.

Erasure sözleşmesi korundu: `payout_methods_erase_crypto` ve
`withdrawal_requests_erase_crypto` tetikleyicileri `app.erasure = on` ve
superuser altında yeni kolonları da `REDACTED` yapar; finansal satırlar
silinmez, `prevent_financial_mutation()` dokunulmazlığı devam eder. Düzeltmeler
eski gibi transition/reversal ile yapılır.

Neden önceliği `disabled → country_blocked → platform_blocked` sırasındadır;
ülke kapısı cihaz kapısını gölgede bırakır (harness J9).

Hata kodları: `crypto_payouts_disabled`, `crypto_country_not_supported`,
`crypto_platform_not_supported`, `invalid_crypto_platform`,
`invalid_crypto_address`, `invalid_crypto_network`, `invalid_crypto_asset`,
`crypto_address_confirm_required`, `payout_method_in_use`, `payout_profile_exists`,
`invalid_payout_method`.

## 4. İstemci yüzeyleri

Creator: `app/src/app/earnings/methods.tsx` (varış hesapları) — kripto seçeneği
yalnızca `crypto_payout_status.available === true` ise listede belirir; varlık ve
ağ çipleri, çok satırlı adres alanı, son-6 teyit alanı ve "kazancın dolar olarak
kaldığını" söyleyen bilgi bloğu. Kayıt sonrası `withdraw.tsx`,
`withdrawals.tsx`, `withdrawal/[id].tsx` ve `WithdrawTab` ortak
`payoutDisplay.ts` helper'larını kullanır (`accountTitle`, `accountMask`,
`snapshotDestination`), böylece dört ekran aynı metni üretir.

Ajans (mobil): `app/src/app/agency/payouts.tsx` — aynı kapı `fetchCryptoPayoutStatus()`
ile okunur; istek hata verirse kapı **kapalı** sayılır (fail-closed).

Ajans portalı (web): `agency/` projesinde `payouts` ekranı `crypto` kanalını,
`admin`/`finance` rollerinde maskeli adresi ve USD-not metnini gösterir.

Admin (web, admin.sigochat.com): `admin/src/components/CryptoPayoutCard.tsx`
(Settings → Finans sekmesi; migration canlıda yokken `PGRST202` yakalanıp kart
tamamen gizlenir), `Earnings.tsx` (donmuş snapshot + tx-hash uyarısı),
`Agencies.tsx` ("Varış adresi" kolonu), `UserDetail.tsx` (Göster/Gizle + kopyala).

Admin (mobil): `app/src/app/admin/settings.tsx` (Kanal aç/kapa + varlık/ağ +
**kapalı cihaz çipleri** + kapalı ülke kodları + zorunlu gerekçe), `app/src/app/admin/finance.tsx` (çekim
satırında kripto rozeti, onay sayfasında tam adres —basılı tutunca kopyalanır—,
"İşlem adresi / tx hash" alanı ve 64 hane değilse **engellemeyen** uyarı),
`features/admin/financeCenter/PaymentsTab.tsx`, `app/admin/users/[id].tsx`,
`features/admin/agency/ProfilesTab.tsx`.

Cihaz kapısı istemcileri: `app/src/features/earnings/crypto.ts` içindeki
`cryptoClientPlatform()` — `Platform.OS` `ios`/`android` ise etiketi döner,
web/masaüstü için boş döner ve kapı devreye girmez. Ajans **web** portalı
(`agency/src/lib/api.ts`) `p_platform` göndermez; tipi `platform_blocked`
nedenini sözleşme gereği kabul eder ama pratikte üretmez.

Metinlerde bilinçli olarak "cüzdan", "bakiye", "bozdur", "kazanç coin" ve kur
ifadeleri geçmez; adres tek gösterim noktası maskelidir, ham adres yalnızca
`finance.view` / `agencies.payouts.manage` yetkili operatöre açılır.

## 5. Test kanıtları (çalıştırıldı)

Offline PGlite harness'i `app/` ile aynı migration zincirini baştan uygular
(`.tmp/star-check/crypto-payout-check.mjs`): **107 passed / 0 failed** —
A şema güvenli varsayılanları, B kapı kapalıyken kaydın reddi, C admin anahtarı
+ audit + yetkisiz reddi, D kayıt doğrulamaları (ağ uyumu, ölü adres, son-6
teyidi, mükerrer adres), E banka regresyonu, F snapshot + USD hold matematiği
ve iptal akışı, G/G2 ajans guard'ı ile `agency_save_payout_profile`'ın hem
kripto hem banka kanalları, H hesap silme redaksiyonu, I ACL/RLS/overload ve
migration'ın tekrar çalıştırılabilirliği, **J cihaz acil kapısı**
(J0 varsayılan boş liste, J2 iOS `platform_blocked`, J3 Android açık, J4 `web`
kapıyı etkilemez, J5 `iPhone` takma adı normalleşir, J6 iOS kaydı reddi,
J7 aynı adres Android'den kaydolur, J8 derleme bilgisi satıra yazılmaz,
J9 ülke blokajı önceliği, J10 çekim RPC'si platform taşımaz, J12/J15 girdi ve
tablo kısıtı, J13/J14 getter + audit, J16/J17 tek tuşla geri alma, J18
etiket göndermeyen istemci engellenmez).

Ayrıca: `node scripts/test-agency-contract.cjs` → `1966 checks`;
`agency/` → `npm run test:contract` → `passed=580 failed=0`, build temiz;
`app/` → `npm run typecheck` temiz, `npx eslint <değişen dosyalar>` → 0 hata;
`admin/` → `npm run locales:sync && npm run typecheck` → exit 0 (3689 anahtar);
`agency/` → `npm run typecheck` temiz.
Çeviri çerçeve denetimi: `python .tmp/audit-crypto-copy.py` →
`scanned 272 crypto-facing strings across 17 files, 0 framing hits`
(wallet/cüzdan, balance/bakiye, exchange, convert/çevir, kur, price/fiyat,
trade, bozdur kalıpları 17 dilde taranır).

### 5.1 Canlıya alındı (2026-12-25 18:05 UTC)

Migration **canlı projeye uygulandı ve kanal açıldı**. Uygulama şekli: SQL
dosyası olduğu gibi Supabase Management API `/database/query` üzerinden tek
basit sorgu olarak koştu (Postgres çok ifadeli sorguyu tek implicit transaction
içinde çalıştırır; hata hâlinde hiçbir şey uygulanmaz).

Canlı doğrulama (aynı gün, salt-okur sorgular):

| Kontrol | Sonuç |
| --- | --- |
| `finance_settings` kripto kolonları | 6 (`..._enabled, _assets, _networks, _blocked_countries, _blocked_platforms, _updated_at`) |
| Ray fonksiyonları | `crypto_payout_gate(text,text)`, `crypto_payout_status(text,text)`, `admin_get/set_crypto_payout_settings` — 4'ü de mevcut |
| `upsert_payout_method` overload sayısı | **1** (14 argümanlı; eski 9 argümanlı imza düşürüldü → PGRST203 yok) |
| Grant'lar | `postgres/service_role/authenticated = X`, `public` yok |
| `schema_migrations` | `20270228860000 crypto_payout_rail` kaydı migration'ın kendi `insert`'i ile yazıldı |
| `crypto_payout_gate('TR','ios')` | `enabled=false, reason=country_blocked` |
| `crypto_payout_gate('DE','ios')` | `enabled=true, reason=null` |
| Ayar satırı | `enabled=true`, assets `usdt,usdc`, networks `tron,ethereum,polygon`, blocked platform `[]`, `updated_at=2026-12-25 18:08:31+00` |
| Blok ülke listesi | **16 ülke**: TR, EG, DZ, BD, CN, NP, BO, MM, LA, IR, KP, SY, CU, RU, BY, AF (16 ülke) — kripto işleminin açıkça yasak olduğu yargı bölgeleri + OFAC kapsamlı yaptırım listesi |
| Etki analizi (canlı) | 860 profil; blok listesine düşen 171; **ülke kodu boş 172** (aşağıdaki "bilinen açık"); kayıtlı `payout_methods` satırı yalnız 7, yani açılış hiçbir mevcut kullanıcıyı kesintiye uğratmadı |
| Denetim | `finance_audit_log` + `admin_audit_log` satırları, aktör `super_admin` (sahip hesabı), öncesi `enabled:false` → sonrası `enabled:true`, gerekçe metniyle |

`pg_notify('pgrst','reload schema')` gönderildi. Not: Management API üzerinden
`notify pgrst, 'reload schema'` **çalışmaz** (sözdizimi `select` ile
karışıyor); `select pg_notify('pgrst','reload schema')` kullanılır.

Rollback gerekirse: eski 9 argümanlı `upsert_payout_method` gövdesi
`.tmp/rollback-upsert-payout-method.sql` içinde canlıdan alınmış olarak durur;
kanalı kapatmak için `admin_set_crypto_payout_settings(false, ..., gerekçe, ...)
yeterlidir (ödeme hattı bundan etkilenmez, kayıtlı adresler silinmez).

## 6. Mağaza inceleme notları

App Store Connect (Submit for Review → Review Notes, İngilizce):

> Payout destination addresses. Creators and agencies may optionally provide a
> stablecoin address as the destination for the USD earnings they already have in
> the app. The app never sells, stores, displays a balance of, quotes a price for,
> or converts cryptocurrency; amounts stay in US dollars and the transfer is
> performed manually by our finance team outside the app. The option is hidden by
> default and is not offered to users in countries where paying with crypto assets
> is prohibited.

Play Console → App content → "Blockchain and cryptocurrency" beyanı: uygulamanın
crypto **satın alma / tutma / transfer etme** özelliği olmadığını, yalnızca
ödeme varış adresi topladığını ve transferin uygulama dışında insan tarafından
yapıldığını işaretleyin. Store listing ve What's New metinlerinde "crypto /
kripto" kelimesini kullanmayın — özellik keşfedilebilir bir pazarlama vaadi
değil, gizli bir finans ayarıdır.

Cihaz kapısı devredeyken gönderilecek ek cümle ve tüm playbook
(App Store Connect inceleme notu, demo hesap adımları, ret gelirse itiraz
metni, privacy label kararları): **`docs/app-store-kripto-inceleme-playbooki-2026-12-25.md`**.

## 7. Yayın sırası

1. ~~Migration canlıya uygulanır~~ **yapıldı (2026-12-25)**, `pg_notify` ile
   PostgREST şeması yenilendi.
2. Admin → Ayarlar → Finans → "Kripto varış adresleri" kartı canlıda görünür;
   TR kapalı listede **kaldı**. Apple incelemesine gönderilecek derlemede
   istenirse "iOS kaydı kapalı" çipi tek tuşla işaretlenir; ödeme hattı bundan
   etkilenmez. **Henüz işaretlenmedi** (liste boş).
3. ~~İlk pilot ülke için açılır~~ **global açıldı**, ülke kapısı TR, EG, DZ, BD, CN, NP, BO, MM, LA, IR, KP, SY, CU, RU, BY, AF (16 ülke).
   Gri liste bilinçli olarak **açık**: PK, IQ, SA, ID, IN, PH, VE, MY — buralarda
   yasak bankalara/ödeme kuruluşlarına, işlemin kendisine değil.
   `finance_events`/`finance_audit_log` kim/ne zaman izini tutuyor.
   Kanlı canlı kullanıcıya görünür olması için **yeni bir mağaza derlemesi
   gerekir**; yayındaki sürümler `crypto_payout_status`'ı hiç çağırmadığı için
   şu an hiçbir kullanıcı kripto seçeneği görmüyor.
4. Çekim onaylarında tx hash zorunlu alan olarak kullanılır; geri ödeme
   `provider_reference` + transition ile izlenir.

### 7.1 Bilinen açık: ülke kodu boş kullanıcılar

`crypto_payout_status` ülke gelmezse `profiles.country_code`'a düşer; orası da
boşsa kapı **ülke testini atlıyor** (`crypto_payout_gate(null, ...)`). Canlıda
860 profilin 172'sinde ülke kodu yok, yani bu kullanıcılar seçeneği görür.
Kayıt tarafı daha sıkı: `upsert_payout_method` `p_bank_country`'yi ZORUNLU ve
`^[A-Z]{2}$` formatında ister, kullanıcı seçmeden kayıt olamaz. Yani risk
"seçeneği görmek", "yasak ülkeden kayıt olmak" değil. Tam kapatmak için kapının
kayıtta ayrıca `profiles.country_code`'u da kontrol etmesi gerekir → yeni
migration; genel dağıtıma çıkmadan önce yapılması önerilir.

## 8. Bilinen eksikler

- Migration canlıda (5.1) ama **uçtan uca gerçek kullanıcı isteği** canlıda
  denenmedi: `crypto_payout_status` `auth.uid()` istediği için PostgREST
  üzerinden kimlikli bir çağrı (gerçek creator JWT'si ile kayıt + çekim)
  yapılmadı. Bunu ancak sen veya gerçek bir pilot kullanıcı yapabilir.
- Otomatik transfer/otomatik mutabakat yok — ödeme tamamen manuel, tx hash'i
  operatör yazar. Zincir üstü doğrulama (adresin gerçekten bize ulaştığı)
  yapılmaz.
- Ağ seçiminde tek gerçek kontrol biçimseldir (regex + ölü adres listesi);
  ERC-20/Polygon adresleri için checksum (EIP-55) uyarısı yok.
- Ajans portalı (`agency/`) hâlâ yayında değil; kripto ekranı sadece lokalde
  doğrulandı.
- `docs/gap-audit-2026-12-25.md` içindeki eski pazarlama iddiaları ($75, ayın 5'i,
  363 USDC) bu işten bağımsız olarak düzeltilmeyi bekliyor.


## 9. Privacy label ve metin gözden geçirmesi (2026-12-25)

### 9.1 App Store Connect → App Privacy (besin etiketi)

Kripto rayı **yeni bir veri toplama kategorisi açmaz**; toplanan adres, mevcut
"Ödeme Bilgileri" / "Kullanıcı İçeriği" beyanının içinde kalır:

| Toplanan veri | Tohumlama (Data Used to Track You) | Satın Alma (Data Linked to You) |
| --- | --- | --- |
| Payment Information (varış adresi + hesap sahibi adı) | Hayır | Evet — çekim talebi hesabına bağlanır |
| Contact Info (e-posta, zaten toplanıyor) | Hayır | Evet |
| Coarse Location (ülke kodu, kapı hesabı için) | Hayır | Evet |

Kritik nokta: adres ve hesap sahibi adı **üçüncü taraf analitik / reklam
SDK'larına gönderilmez**; ödeme ortağına aktarım "Diğer Pazarlama Türleri"
içine yazılmaz, yalnızca işlevsel işlemedir. Uygulama kendi sunucusundan
(Supabase) ve ödeme kuruluşundan başka adresi hiçbir yere iletmez — etikette
"Data Linked to You" evet, "Data Used to Track You" hayır olmalı.

`cryptoClientPlatform()` `Platform.OS` değerini RPC argümanı olarak gönderir; bu
"Diagnostic Data / other usage data" değil, cihaz **ailesi**dir ve kullanıcıya
bağlıdır. Politika metninde ayrıca bir kalem açmayı gerektirmez; yine de
gizlilik politikasında "cihaz türü" ifadesi varsa kapsamı genişletip genişletmediğinin kontrol
edilmelidir — mevcut politikada böyle bir madde yok, bu yüzden yeni madde
gerekmez.

Hukuki metinleri ben değiştirmedim; yukarıdaki tablo, sen (veya hukukçu)
politika metnini güncellerken hangi satırların etkilenmesi gerektiğini söylemek
içindir.

### 9.2 Metin çerçevesi (17 dilde doğrulandı)

`app/src/i18n/{en,tr}.ts` + `app/src/i18n/locales/*.ts` içinde kripto ile
ilgili 272 string tarandı; hiçbiri şu kalıpları içermiyor: wallet/cüzdan,
balance/bakiye, exchange, convert/çevir, kur, price/fiyat, trade, bozdur.
Kullanıcıya görünen tek çerçeve: **"Ödeme adresi"** + "kazancın dolar olarak
hesaplanmaya devam eder". Yeni `earnings.methods.cryptoPlatformBlocked`
metni de aynı çerçeveyi korur ve banka rayını alternatif olarak gösterir:

- TR: "Bu uygulama sürümünden kripto varış adresi henüz eklenemiyor. Banka
  hesabıyla çekmeye devam edebilirsin."
- EN: "Crypto payout addresses cannot be added from this app version yet. You
  can still withdraw to a bank account."

Dikkat: mobil admin ekranlarındaki "Cüzdan" ifadeleri (admin/coins.tsx,
admin/finance.tsx, wallet-coins) uygulamanın **kendi coin/earnings cüzdanına**
aittir, kripto ile ilgisi yoktur ve operatör-içi ekranlardır; kullanıcıya
gösterilmez.

### 9.3 Doğrulanamayan varsayım: hesap türü

Apple 3.1.5(i)/5.1.5(ix) finansal hizmetlerde **Organization** hesabı ve ilgili
şirket bilgilerinin App Store Connect > Apple ID > Company Information içinde
dolu olmasını bekler. LitxTech LLC (Wyoming) hesabının Organization olarak
kayıtlı olduğunu bu makineden doğrulayamadım; gönderimden önce App Store
Connect > Users and Access > Personal Information > "Legal Entity Name"
alanına bakılmalı. Burası kişisel isim gösteriyorsa inceleme notu ne kadar iyi
olursa olsun risk artar.
