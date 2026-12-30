# Ajans Kimlik Yeniden Yapılanması — Plan (2026-12-25)

Kapsam: ajansların **kendi hesabıyla** girdiği, mevcut ajansları da kapsayan, bireysel hesap ↔
ajans hesabı geçişi olan, ajans profili kullanıcı profili gibi görünen ve ajansların paylaşım
yapabildiği yeni yapı. Bu dosya yalnızca plandır; kod/migration henüz yazılmadı.

Onaylanan kararlar (2026-12-25):

1. Ajansın kendi hesabı var (ayrı e-posta + şifre, `auth.users` satırı), sahibi kişisel
   hesabından tek dokunuşla ajans hesabına geçer ve geri dönebilir.
2. Ajans profili, kullanıcı profiliyle aynı bileşen/akışta görünür + ayrı "Ajanslar" dizini.
3. Kayıtlı ajanslar için otomatik hesap üretimi + sahibine aktivasyon daveti.
4. Benim rolüm: plan → onay → uygulama.

Onaylanan kararlar — tur 2 (2026-12-25, ikinci mesaj):

5. **Her iki giriş yolu da olacak:** ajans kendi e-posta + şifresiyle giriş yapabilir
   (cihaz değişimi, web portal) **ve** sahibi kişisel hesabının profilinden ajans hesabına
   geçebilir.
6. **Geçiş 6 haneli e-posta doğrulamasıyla** yapılır (şifre istenmez); mevcut
   `/verify-email` + `OtpCodeField` ekranı yeniden kullanılır. Doğrulama hedefi: §4.
7. **Ajans mesaj atabilir** (DM açık) — karar 4'deki "hayır" önerim geri alındı; kapsam ve
   spam kontrolleri §6.2.
8. **Otomatik e-posta:** mevcut ajansların hesapları sistem tarafından üretilir (§7).
9. **Normal gönderi:** ajans postları herkese açık beslemede, rozetli olarak görünür (§6.3).
10. **YENİ — Yönetici, ajanslar için grup sohbeti kurabilir**; grup Telegram/WhatsApp
    seviyesinde modern özelliklere sahip olacak, iletişim temiz ve rahat olacak (§11).

Onaylanan kararlar — tur 3 (2026-12-25, üçüncü mesaj):

11. Yaratıcılar ajans odasına **otomatik eklenir** (§11.6.1).
12. **Sessize alma dahil her özellik çalışır olacak** — yarım/pasif özellik bırakılmayacak;
    6a/6b/6c tamamı kapsamda (§11.5).

Onaylanan kararlar — tur 4 (2026-12-25, dördüncü mesaj):

13. **Ajans istediği zaman grup kurabilir** — yönetici onayı/beklemeden; sadece ana oda değil,
    kendi alt gruplarını da (kampanya, ekip, bölge) (§11.4.1).
14. **Otomatik katılım yalnız ANA ODADA**: ajansın bünyesindeki herkes (ekip + yaratıcılar)
    resmî "Ajans Odası"na otomatik girer; ajansın sonradan kurduğu gruplara ekleme/davet
    ile girilir (§11.6.1).
15. **Ajans DM'i sahibin kişisel hesabına da bildirim gönderir** — ajans oturumu kapalıyken
    mesajlar kaçmasın; kişisel hesapta "Ajans" etiketli bildirim + tek dokunuşla ajans
    bağlamına geçiş (§11.11).


---

## 0. Çakışma uyarısı (okumadan onaylama)

Diğer agent'ın yürüttüğü iş aynı dosyalara dokunuyor:

- `supabase/migrations/20270228850000_agency_portal.sql` başlığında açıkça **"ikinci kimlik
  kurulmaz, portal aynı `auth.users` hesabını kullanır"** yazıyor ve bu migration **henüz canlıya
  uygulanmamış**. Bu plan ise ikinci kimliği kuruyor. İkisi birbiriyle çelişmiyor (portal girişi
  çalışmaya devam eder, ajans girişi *ek* bir yol olur), ama aynı `agencies` tablosuna, aynı
  `app/src/features/agency/api.ts` dosyasına ve aynı i18n anahtarlarına yazıyoruz.
- Kirli alanlar: `app/src/app/agency/{login,contact,live}.tsx` (untracked),
  `agency/` (untracked web portal), `app/src/features/agency/{api,types,labels,format}.tsx`
  (modified), `docs/agency-system.md` (modified), 17 locale dosyası,
  `admin/src/generated/locales.json`, `cloudflare/src/index.ts`.

- **İyi haber:** mesajlaşma tarafı (`supabase/migrations/2026121*_messaging*`,
  `app/src/features/messages/*`, `app/src/app/chat/*`) kirli değil; grup sohbeti işi diğer
  agent'ın ajans portalı değişiklikleriyle çakışmıyor.
- **Göç sürüklenmesi:** depoda 278 migration, canlı kayıtta 268; `20270228830000`,
  `20270228840000`, `20270228850000`, `20270228860000` henüz canlıda değil
  (`docs/gap-audit-2026-12-25.md` §1). Yeni ajans/grup göçleri bu serinin üstüne
  numaralanır ve sürüklenme kapatılmadan uygulanmaz.

Önlem: benim yazacağım her şey **additive** olacak (yalnızca yeni migration dosyaları, yeni
RPC'ler, yeni ekranlar), `agency_portal.sql` ve `docs/agency-system.md` dosyalarını
düzeltmeyeceğim; ortak dosyalarda (api.ts, labels.ts, locale'ler) tek yönlü ekleme yapacağım ve
uygulamaya başlamadan önce diğer agent'ın işinin commit'lenmesini isteyeceğim.

---

## 1. Hedef mimari

Bugün: `agencies.owner_user_id → auth.users` (ajansın kendisi hesap değil), her şey
`auth.uid()` + `agency_members.user_id` üzerinden çözümleniyor. `feed_posts.user_id` sıkı
FK olarak yalnızca `auth.users`'a bağlı; `author_type` yok.

Hedef:

- `agencies.agency_user_id uuid` (nullable, unique, FK `auth.users`) — ajansın kendi kimliği.
- `agencies.owner_user_id` anlamsal olarak "kurucu/sahip kişi" olarak kalır, silinmez.
- Ajans hesabı = normal bir `auth.users` satırı + `profiles` satırı + `profiles_private`
  satırı, ama rolü ayrı: `account_role` enum'una **`'agency'`** değeri eklenir.
  Bu sayede `feed_posts`, yorum/beğeni, avatar/`get_profile_card_media`, `official_accounts`
  (20270124100000) gibi mevcut mekanizmalar **şema değişikliği olmadan** çalışır — resmi
  hesaplar da zaten "eşlenmiş normal profil" mantığıyla kurulmuştu.
- Ajans hesabı **kişi değildir**: nearby/leaderboard/eşleşme/kişi önerileri/çağrı tarafı
  sayımlarından merkezi bir predicate ile dışlanır (bkz. §5). **Keşfet akışı ve kullanıcı adı
  araması hariç** (karar değişikliği 2026-12-25, §5 sonundaki not).

`profiles_private.birth_date NOT NULL` olduğu için ajans hesabında sentinel değer kullanılır
(`1900-01-01`) ve `role = 'agency'` olan satırlar yaş/18+ mantığının dışındadır. Yeni bir
`profiles.is_agency boolean generated` alanı yerine tek kaynak olarak `profiles_private.role`
okunur; istemciye giden her payload'da `account_kind` alanı bulunur.

---

## 2. Migration planı (sıra önemli, hepsi additive)

Önerilen dosya adları (mevcut `2027022885xxxxxx` serisinin üstüne):

1. `20270228870000_agency_identity_schema.sql`
   - `alter type public.account_role add value if not exists 'agency';`
     **Not:** `ALTER TYPE ... ADD VALUE` transaction içinde çalışır ama aynı transaction'da yeni
     değer *kullanılamaz*. Bu yüzden bu migration yalnızca tipi genişletir; değerin kullanıldığı
     her şey bir sonraki dosyaya yazılır.
   - `agencies.agency_user_id uuid references auth.users(id) on delete restrict` + unique index.
   - `agency_context_switches` (audit): `id, agency_id, from_user_id, to_user_id, issued_at,
     expires_at, used_at, ip, reason`.
   - `agencies.public_bio`, `agencies.cover_url`, `agencies.posting_enabled boolean default true`.
2. `20270228870001_agency_identity_functions.sql`
   - `public.account_is_person(uuid)` (stable, security definer) — `profiles_private.role`
     null/'agency' dışı + `status <> 'suspended'`.
   - `agency_identity_create(p_agency_id, p_email, p_username, p_display_name)` (service_role):
     auth.users + profiles + profiles_private(role='agency') + `agencies.agency_user_id` bağı;
     `handle_new_user` trigger'ının metadata beklentileri (username/birth_date/country_code/
     language) sentinel değerlerle karşılanır; idempotent (mevcut kimlik varsa duplicate döner).
   - `agency_identity_issue_switch(p_agency_id)` (service_role): aktif üyelik + owner/admin
     kontrolü, 90 saniyelik tek kullanımlık kayıt üretir.
   - `agency_identity_revoke_switch`, `agency_identity_reset_password_link` (admin).
   - `agency_directory(p_search, p_country, p_limit, p_offset)` + `agency_profile(p_username)`.
3. `20270228870002_person_account_exclusions.sql`
   - §5'teki kişi-akışlarının `create or replace` sürümleri, kapı predicate'i ile.
   - **Canlı uygulama sırasında düzeltilen karar:** kapı `account_is_person(uuid)` **değil**,
     `account_is_agency_identity(uuid, jsonb)` helper'ıdır. Sebep: `agency_identity_create`
     `auth.users` satırını INSERT ettiği anda `agencies.agency_user_id` daha bağlanmamıştır, bu
     yüzden kimlik-bağlı `account_is_person` "kişi" der ve kayıt tetikleyicileri ajans kimliğine
     de çalışır. Helper üç sinyale birden bakar: `raw_user_meta_data->>'account_kind' = 'agency'`
     (kayıt anındaki işaret), `agencies.agency_user_id` bağı, `profiles_private.role = 'agency'`.
   - Kapı gövde içine konur, tetikleyici `WHEN` koşuluna **konmaz**: `WHEN` çağıran rol
     (`supabase_auth_admin`) ile değerlendirilir ve helper'a EXECUTE yetkisi yoktur; yanlış
     kurulursa tüm kayıtları kırar. Helper service_role-only'dir.
   - Dosyadaki 5 fonksiyon: `credit_welcome_bonus`, `handle_new_user_welcome_bonus`,
     `tg_auth_user_welcome_email`, `capture_acquisition_from_auth`,
     `referral_on_auth_user_update`. Gövdeler canlı `pg_get_functiondef` çıktısından birebir
     kopyalanıp yalnızca kapı eklenmiştir; miktar/oran/bakiye mantığı değişmez.

### 2.1 Canlı uygulama günlüğü (2026-12-25)

Disiplin her üç göçte de aynıydı: offline PGlite harness → DDL gösterimi → onay → canlı
uygulama (`Management API`, `supabase db push` kullanılmadan) → `schema_migrations` kaydı →
canlı doğrulama sorgusu. Harness son durumu: **95 passed / 0 failed**.

| Göç | Offline | Canlı | Canlı doğrulama |
| --- | --- | --- | --- |
| `20270228870000_agency_identity_schema` | ✅ | ✅ uygulandı | 11 kolon + 2 tablo, RLS açık, client'a 0 policy |
| `20270228870001_agency_identity_functions` | ✅ | ✅ uygulandı | 11 fonksiyon, ACL beklendiği gibi; `authenticated` yalnız 4 okuma RPC'si |
| `20270228870002_person_account_exclusions` | ✅ | ✅ uygulandı | helper + 5 kapı `prosrc` içinde, hepsi SECURITY DEFINER |

Canlı provizyon kanıtı (slug `toprak`, transaction **rollback** ile, sıfır artık bırakıldı):

- `agency_identity_create` → `{"created": true, "username": "toprak",
  "email": "agency-toprak@accounts.sigochat.com", "identity_status": "provisioned"}`.
- Aynı transaction içinde sayılan artık satırlar: `coin_ledger` 0, `coin_wallets` 1 satır ve
  **0/0/0/0**, `user_email_outbox` 0, `user_acquisition` 0, `invites` 0 — yani bonus,
  kişisel hoş geldin e-postası, attribution ve davet kodu ajans kimliğine üretilmedi.
- `account_is_agency_identity(kimlik) = true`, `account_is_person(kimlik) = false`,
  `profiles_private.role = 'agency'`, `profiles.discoverable = false`.
- Kişi tarafında regresyon yok: örnek bir kişi kullanıcıda `account_is_agency_identity = false`
  ve `credit_welcome_bonus` idempotent biçimde `0` döndürüyor (bonus zaten yendiği için).
- Rollback sonrası: `auth.users` içinde `@accounts.sigochat.com` kullanıcısı 0, bağlı kimlik 0,
  `agency_identity_events` 0. Provizyon kasıtlı olarak geri alındı; gerçek provisioning
  portal/admin akışı üzerinden tek RPC çağrısı kadar uzakta ve ayrı onay ister.

Blokajın kök nedeni (kayda geçsin): `feature_controls.rewards.welcome_bonus` canlıda
2026-12-23 18:41'de tekrar açılmıştı; `agency_identity_create` içindeki savunma kapısı
`welcome_bonus_enabled_for_agency_identity` bu yüzden provizyonu reddediyordu. Göç 3 bu savunmayı
gereksiz kılacak kalıcı dışlamayı getirir; savunma kapısı ikinci bir emniyet kemeri olarak durur.
4. `20270228870003_agency_feed_posts.sql`
   - Ajans hesabının `feed_*` RPC'lerini kullanabilmesi için yazar kontrolü: ajans hesabı yalnızca
     **kendi ajans hesabıyla** post atar; ajans postları `status='under_review'` başlar
     (moderasyon yükümlülüğü), `review_safe` işareti admin onayıyla.
5. `20270228870004_agency_identity_backfill.sql`
   - `agency_identity_backfill(dry_run boolean default true, p_limit integer default 200,
     p_since_days integer default 0)` — service_role only. Her `active/verified` ajans için:
     e-posta seçimi, username türetme, `agency_identity_create` çağrısı, kurucuya davet
     (Supabase invite akışı), `agency_audit_log` kaydı. **Dry-run** varsayılan; hiçbir para
     hücresine dokunmaz, komisyon oranlarını değiştirmez.
6. `20270228870005_agency_group_chats.sql` — grup şeması + RPC'leri (§11.3, §11.4).
7. `20270228870006_agency_notification_mirror.sql` — ajans DM/grup bildirimlerinin sahibin
   **kişisel hesabına** yansıması ve bunun için push cihaz modelinin çok-kimliğe açılması
   (§11.11). **Onaylandı (2026-12-25): Seçenek A** — `push_devices.token` unique kısıtı
   `unique (token, user_id)` olacak şekilde gevşetilir. Additive olmayan tek göç budur;
   DDL ayrıca gösterilip canlıya uygulama onayı ikinci kez alınacak (§11.11).

Uygulama disiplinimiz değişmez: offline PGlite harness'ta doğrula → DDL'i sana göster → onayla →
canlıya uygula → `supabase_migrations.schema_migrations` kaydı → canlı doğrulama sorgusu.

---

## 3. Giriş akışı ("Ajans ile gir") — şifreli giriş + profil geçişi birlikte

Kişi girişi ile ajans girişi **aynı motoru** kullanır; ikisi de `auth.users` üzerinde durur.
Fark, hangi hesabın konuştuğu:

- **Ajansın kendi kimliğiyle giriş (şifre):** `app/src/app/agency/login.tsx` (diğer agent'ın
  untracked dosyası) bugün `signInWithEmail(e-posta, şifre)` yapıp `/agency` paneline
  atıyor ve doğrulanmamış e-postayı `/verify-email`'e (6 haneli OTP) yönlendiriyor. Bu
  davranış **olduğu gibi kalır**; yeni modelde girilen e-posta artık **ajansın kendi**
  e-postasıdır (`agencies.agency_user_id`), sahibin kişisel e-postası değil. Ekrana yalnızca
  (a) "Kişisel hesabınla devam et" bağlantısı ve (b) ilk girişte şifre belirleme zorunluluğu
  eklenir.
- **Profil içinden geçiş (şifresiz, OTP'li):** §4.
- Web sitesi: `sigo-web` login sayfasına "Ajans olarak giriş" bağlantısı; `agency/` portalı
  (Vite) hem ajans hesabıyla hem sahibin kişisel hesabıyla açılabilir — her iki yol da
  çalışır kalmalı (portal RPC'leri üyelik üzerinden çözümlüyor, ajans kendi hesabıyla da
  üye tablosunda yer alacak).
- Ajans hesapları için doğum tarihi / 3–20 kullanıcı adı formları gösterilmez; şifre
  sıfırlama, e-posta OTP ve kilitleme davranışı kişisel hesapla aynıdır.
- Yetkisiz ajans girişi (davet kabul edilmemiş) `pending` durumunda kalır ve panele değil
  "aktivasyon gerekiyor" ekranına gider.

---

## 4. Hesap ↔ ajans geçişi (teknik) — 6 haneli e-posta doğrulaması

Kişisel hesaptan ajans hesabına geçiş, **ajansın şifresini girmeden**, 6 haneli e-posta
koduyla onaylanarak yapılır. Akış:

1. Profil > "Ajanslarım" > "Ajans moduna geç" → uygulama kişisel JWT ile Worker'a
   `POST /agency/session/request { agency_id }` atar.
2. Worker (service_role) `agency_identity_issue_switch` çağırır: aktif üyelik + owner/admin
   rolü doğrulanır, 90 saniyelik tek kullanımlık kayıt üretilir ve **6 haneli kod** seçilen
   hedef adrese gönderilir (mevcut e-posta şablonu/kanalı yeniden kullanılır; Supabase'in
   kendi OTP üretimi değil, bizim `agency_context_switches` kaydı üzerinden ürettiğimiz kod —
   böylece hedef adresi biz seçebiliyoruz).
3. Kullanıcı `OtpCodeField` ile kodu girer → `POST /agency/session/verify { agency_id, code }`.
4. Worker kodu doğrular, ardından Supabase Admin `POST /auth/v1/admin/generate_link
   {type:"magiclink", email}` → `hashed_token` (e-posta gönderilmez) ve
   `POST /auth/v1/verify {type:"magiclink", token_hash}` ile ajans oturumunu (access/refresh)
   alıp yalnızca istemciye döner. Bu adım, ajansın şifresini bilmeden oturum açmamızı sağlar.
5. İstemci iki oturumu **SecureStore**'da ayrı tutar (`personal`, `agency`); aktif bağlam
   hangisiyse Supabase istekleri o oturumla gider. Geçişte UI'da "Ajans modu" şeridi +
   profil/kamera sekmesinde ajans görünümü.
6. Geri dönüş: "Kişisel hesaba dön" → ajans oturumu atılır (`agency_identity_revoke_switch`
   ile switch kaydı kapatılır). Kişisel oturum hiç bozulmaz; uygulamadan tamamen çıkış iki
   oturumu da siler.

**Kodun gideceği adres (onaylandı 2026-12-25):** otomatik üretilen
`agency-<slug>@accounts.sigochat.com` tarzı adresler gerçek bir posta kutusu olmadığı için
kod oraya gönderilemez. Uygulanacak üç katmanlı kural:

- a) Ajansın doğrulanmış `contact_email`'i varsa → kod oraya gider (gerçek kutu).
- b) Yoksa → kod, **geçişi isteyen sahibin kişisel hesabının doğrulanmış e-postasına** gider
  (kişi zaten o kutuya erişebildiğini oturumla kanıtlamış olur; akış çalışır).
- c) Davet kabul edilip ajans parolası belirlendikten sonra, sahibi ajans ayarlarından
  "geçiş e-postası"nı kendisi seçer ve doğrular.

Riskler ve kontroller:

- Kod: 6 hane, 90 sn, tek kullanımlık, adres + hedef ajans + başvuran kullanıcıya bağlı;
  5 hatalı denemede satır kilitlenir, ayrıca aynı kişi+ajans için 15 dakikada en fazla 5 kod
  (§4.1); her issuance ve her başarı `agency_context_switches` + `agency_audit_log` satırı yazar.
  Kişisel oturumda "aktif ajans bağlamı" rozeti kalır.
- E-posta teslimatı çalışmazsa (SPF/DKIM/alan adı) B planı: geçişte ajans parolası istenir;
  parola zaten aktivasyon davetinde belirlendiği için kullanıcıyı kırmaz.
- Canary doğrulaması: `generate_link` + `verify` akışı Supabase sürümümüzde test ajanısıyla
  canlı doğrulanacak; çalışmazsa yine B planına düşeriz.
- Push bildirim fan-out'u ajans hesaplarına gitmez (rol filtresi); grup/DM bildirimleri
  ajans bağlamında ayrıca etiketlenir (§11.6).

### 4.1 Geçiş RPC'lerinin hata sözleşmesi (migration 2 ile netleşti)

`agency_identity_issue_switch` ve `agency_identity_consume_switch` iki farklı hata kanalı kullanır;
Worker ve panel bu ayrımı bilmek zorundadır:

- **Yetki/durum hataları → `RAISE`** (işlem geri alınır, yazılacak bir şey yoktur):
  `switch_requires_identity`, `switch_from_person_only`, `agency_not_found`,
  `identity_not_provisioned`, `switch_already_agency`, `not_agency_member`, `switch_role_denied`,
  `switch_rate_limited`, `switch_target_unavailable`, `switch_not_found`.
- **Sayaç/durum yazan hatalar → `{"error": "<token>"} jsonb` dönüşü (HTTP 200):**
  `switch_code_invalid`, `switch_attempts_exceeded`, `switch_expired`, `switch_already_used`,
  `switch_not_pending`. Sebep: `RAISE` aynı transaction'ı geri aldığı için, hemen önce yazılan
  `attempts + 1` / `status = 'expired' | 'failed'` güncellemesi kaybolur ve 90 saniyelik kod
  sınırsız denemeye açık kalırdı. Offline harness bu hatayı gerçekten üretti (D12/D16/D18),
  sözleşme buna göre düzeltildi.

Kilit davranışı: 5. hatalı denemede satır `status='failed'`, `reason='profile_switch:attempts_exceeded'`
olur ve sonraki çağrılar `switch_attempts_exceeded` döner; issuance tarafında ayrı bir limit vardır —
aynı kişi + ajans için 15 dakikada en fazla 5 kod (`switch_rate_limited`).

### 4.2 Profil geçiş düğmesi — inşa durumu (2026-12-25)

Bu § artık kod: karar "**ilk geçişte 6 haneli kod, sonrasında tek dokunuş**" uygulandı.

**Worker** (`cloudflare/src/agency-session.ts`, `index.ts` içinde üç additive rota):

| Uç | Ne yapar | Hata |
| --- | --- | --- |
| `POST /agency/session/request` | `agency_identity_issue_switch` + `user_email_outbox` satırı (`kind='agency_switch_code'`) + `send-user-email` senkron flush | raise token'ları HTTP durumuna çevrilir (403/409/429/400) |
| `POST /agency/session/verify` | `agency_identity_consume_switch` → `admin/generate_link` → `auth/v1/verify` → oturum | `{"error":token}` dönüşleri 400/429; oturum açılamazsa `switch_session_unavailable` 503 |
| `POST /agency/session/revoke` | bekleyen kodu iptal eder (panel kapatılırken) | — |

Hedef adres ve ajans adı, RPC yalnız maskelenmiş döndüğü için `agency_context_switches` /
`agencies` üzerinden service_role ile okunur. Kişisel oturum JWT'si Worker'da `authenticate()`
ile doğrulanır; kod asla istemciye dönmez. Rota hızları: istek 15 dk'da 10, doğrulama 15 dk'da 20
(üstyazım; asıl limit veritabanında).

**Uygulama** (`app/src/features/identitySwitch/`, ajans özelliği dosyalarına dokunmadan):

- `AgencySwitchButton.tsx` — profil ekranında `AgencyShortcut` altında kesikli kart; yalnızca
  `agency_switch_targets()` boş değilse render olur (yani bu hesabın geçebileceği hazır kimlik yoksa
  düğme hiç görünmez). Cihazda taze oturum varsa "Tek dokunuş" rozeti çıkar.
- `AgencySwitchSheet.tsx` — tek hedefte doğrudan kod adımını açar, çok hedefte önce ajans seçilir;
  `OtpCodeField`, geri sayım, "Yeni kod", hata metinleri. Panel kapatılırken kullanılmayan kod
  `revoke` ile iptal edilir.
- `useAgencySwitch.ts` — hedef listesi (`useFocusEffect` ile odaklandıkça tazelenir), tek dokunuş,
  kod adımı ve oturum uygulama (`supabase.auth.setSession`; AuthContext SIGNED_IN olayı profil,
  cüzdan ve kayıtlı hesapları zaten yeniler).
- `switchBackStore.ts` — geçişte cihazda "hangi kişisel hesaptan geldim" kaydı tutulur;
  ajans modundan şifresiz dönüş bu kaydı okur. (Plandaki SecureStore çift oturumu yerine, mevcut
  `savedAccounts` altyapısı kullanıldı: iki oturum zaten ayrı satır olarak saklanıyor, geçiş
  `setSession` ile.)
- `api.ts`, `labels.ts` — uç sözleşmesi ve sunucu token → çeviri anahtarı eşlemesi.

Metinler 17 sözlüğün tamamına eklendi (`identitySwitch.*`, §4.3 ile birlikte 34 anahtar);
`verify-localization` 100% kapsama, 114 kontrol (2 başarısız zaten §9'da listelenen mevcut durum),
`test:agency` 1962 kontrol, `tsc --noEmit` ve `eslint` temiz.

**Çalışması için bekleyen iki onay:**

1. `20270228870004_agency_switch_email_channel.sql` canlıya alınmadıkça kod e-postası kuyruğa
   giremez (`user_email_outbox_kind_check` yeni türü tanımıyor) → uç `switch_email_queuing_failed`
   döner. Kod ömrü de bu göçle 90 → 180 sn olur.
2. `generate_link` + `verify` sözleşmesi canlıda henüz kanıtlanmadı (canary, üretim auth yazması
   olduğu için bekletildi). Kanıtlanana kadar `verify` ucu `switch_session_unavailable` döner;
   B planı (ajans parolasıyla giriş) devrede kalır.

Ayrıca gerçek bir ajans kimliği provision edilmeden uçtan uca canlı deneme yapılamaz
(§7 backfill / admin provision onayı ayrı bir iş kalemi).

### 4.3 Ajans tarafı ayrı yüzey — inşa durumu (2026-12-25)

İstek: "ajans tarafı ayrı bir olay olmalı (tasarımı, işlemleri); geçiş için dilerse normal e-posta
ile giriş, dilerse profilden tıklayıp geçiş." İki giriş yolu da zaten mevcut; eksik olan ayrılıktı
— ajans oturumu uygulamayı kişisel sekmelerde (`(tabs)`) açıyor ve orada kalıyordu.

Eklenen (hepsi `identitySwitch` içinde, ajans özelliği dosyalarına dokunmadan):

- `mode.ts` — oturumun hangi dünyaya ait olduğu: `user.user_metadata.account_kind === 'agency'`.
  Bu alanı `agency_identity_create` zaten `raw_user_meta_data`'ya yazıyor (migration 870001), yani
  ek sorgu gerekmez; alan olmayan her oturum kişisel sayılır. Aynı dosyada
  `returnToPersonAccount()`: `switchBackStore` işaretindeki kişisel oturum `restoreSavedAccount`
  ile geri yüklenir; işaret yoksa veya oturum düşmüşse false döner, kullanıcı zorla
  yönlendirilmez.
- `AgencyShellGate.tsx` — kök yığının yanına takılır (`src/app/_layout.tsx` içinde
  `<UploadBanner />` ile aynı seviye, iki additive satır). Ajans oturumu `(tabs)` kabuğunda
  yakalanırsa `router.replace('/agency')` ile ajans paneline alınır; yalnızca sekme kabuğu
  hedeflenir, çağrı ekranı (`/call/[id]`) ve gönderi izleyici kişisel yüzey sayılmaz ve bölünmez.
  `profile.agency` kapalıysa kapı hiç çalışmaz (yöneticiden tek anahtarla söner). `replace`
  kullanıldığı için ajans tarafında kişisel sekmelere dönen bir yığın geri düğmesi kalmaz.
  `AppLaunchGate` ile çelişki yok: o kararını bir kez verir ve kullanıcı hedefte değilse
  yeniden denemez.
- `AgencyModeControl.tsx` — kök kapsül **yalnızca ajans oturumunda** üstte durur ve üç eylem
  sunar: **Ajans paneline git** (ajans dışı bir yüzeydeyse), **Kişisel hesaba dön** (yalnızca
  dönüş oturumu cihazdaysa), **Başka hesapla devam et** (`signOutLocal` → giriş lobisi; kayıtlı
  hesap avatarlarıyla iki hesaba da tek dokunuş dönülür). Kişisel tarafta geçiş girişi kök
  kapsül değil, **yalnızca profil kartıdır** (aşağıda); istek 2026-12-25: "burdan kaldır ajans
  butonunu profile ekle". Kapsül ajans tarafında üstte: ajans ekranlarının alt bölümü
  form/başvuru düğmelerine ayrılmış, `BackHeader`'ın `right` slotu hiçbir ajans ekranında
  kullanılmıyor.
- `AgencySwitchButton.tsx` — kişisel taraftaki tek giriş: profil kartı **bağlantıya** göre
  görünür, hazır kimliğe göre değil: `agency_switch_targets()` satırlarından en az biri varsa
  (owner/admin üyelik) kart durur. Kimlik hazır değilse "Hazırlanıyor" rozeti taşır ve dokunuş
  ajans portalını kişisel oturumla açar; hazırsa dokunuş geçiş panelini (tek dokunuş veya 6
  haneli kod) açar.
- Silinenler: `AgencyModeStrip.tsx` (ajans oturumu profil sekmesinde barındırılmadığı için
  ulaşılamaz hale gelmişti) ve `agencyLinkStore.ts` + `agencySwitch=1` param devri — bunlar
  yalnız kişisel taraftaki kök kapsülün veri/odak ihtacı için vardı; kapsül kalkınca ölü kod
  oldular. `identitySwitch.modeHint` metni yeni anlama göre 17 dilde güncellendi;
  `identitySwitch.personAction` anahtarı sözlüklerde duruyor ama kod tarafında kullanılmıyor.

Kapılar: `tsc --noEmit` temiz, `eslint` (identitySwitch + `_layout.tsx`) temiz,
`verify-localization` 114 kontrol + 17 dilde 100% kapsama (2 başarısız §9'daki mevcut durum),
`test-localization` 61/0, `test:agency` 1962 kontrol.

Bu §'ın dışında kalan: **ajans ekranlarının kendi tasarımı ve işlemleri**
(`app/src/app/agency/*`, `app/src/features/agency/*`) başka bir ajanın sahipliğinde; buraya hiçbir
satır eklenmedi. Ajansa özgü kabuk (kendi sekme/ana ekran düzeni, paleti) o sahiplikte ayrıca
çalışılır; bu § yalnızca hangi oturumun hangi yüzeyde duracağını ve oradan çıkış yolunu çözer.


---

## 5. "Kişi değil" dışlamaları (sızıntı riski burası)

Şu an kişi-facing hiçbir sorguda rol/kind filtresi yok (discover'da admin hesapları da listelenebiliyor).
Ajans hesapları `profiles` tablosuna gireceği için, bunları dışlamak için merkezi predicate eklenmesi
şart. Kapsanacak akışlar (güncel sürümler):

- `discover_users`, `discover_users_page`, `nearby_users`, harita pinleri (maps göç
  sürümleriyle çoğalmış definler)
- Liderlik/ölçüm: `get_wealth_leaderboard`, `wealth_entries_visible`, `star_public_leaderboard`,
  `star_contest_rank_rows`, `get_gift_leaderboard`, `get_referral_leaderboard`, `finance_rankings`,
  `sync_weekly_wealth` giriş üretimi
- Mesaj: kişi önerileri / yeni sohbet arama listeleri ajans hesaplarını "öneri" olarak
  göstermez; `agency_invite_candidates` (ajans hesapları davet edilecek "yaratıcı" olarak
  görünmesin). **Dikkat: DM kendisi dışlanmaz** — karar 7 gereği ajans yazabiliyor; burada
  yalnızca *öneri/keşif* yüzeyleri filtrelenir. Kullanıcı adı/arama ile bulma açık kalır.
- Çağrı: `create_call`/arama hedefi olarak ajans hesabı reddedilir; VIP/fiyat/görüntülü arama UI'ı
  ajans profilinde render edilmez
- Yıldız/yarışma, hediye sıralaması ve `user_acquisition` raporları ajansları "kullanıcı" saymaz
- Admin kullanıcı listesi ve istatistikleri: ajans hesapları varsayılan "kullanıcı" sayımlarından
  çıkar (KPI'lar şişmesin), ayrı "Ajans hesapları" sekmesinde tutulur

Doğrulama (leak test, harness + canlı): sahte bir ajans hesabı oluşturup `discover_users`,
`discover_users_page`, `nearby_users`, tüm leaderboard RPC'leri ve mesaj arama uçlarında arandığını,
hiçbirinde görünmediğini SQL assert ile kanıtlamak. Bu test geçmeden canlıya alınmaz.

**Durum (2026-12-25):** bu bölümün *kayıt yan etkileri* ayağı migration 3 ile canlıda
(`credit_welcome_bonus`, `handle_new_user_welcome_bonus`, `tg_auth_user_welcome_email`,
`capture_acquisition_from_auth`, `referral_on_auth_user_update`). Kalan **okuma yüzeyleri**
(discover/liderlik/öneri/çağrı hedefi/admin sayımları) migration 4+ ile gelir; orada predicate
`account_is_person(uuid)` olabilir çünkü kimlik bağı artık kurulmuş durumda. Kayıt anındaki
fonksiyonlar için zorunlu olan `account_is_agency_identity(uuid, jsonb)` varyantı §2, göç 3
notunda açıklanmıştır.

**Karar değişikliği (2026-12-25, ürün sahibi onayı): Keşfet ve arama açılıyor.** Yukarıdaki
"discover dışlama" planı uygulandı ama hiç canlıya alınmadı; ürün sahibi yeni kararla ajans
hesaplarının Keşfet akışında ve kullanıcı adı aramasında normal hesap gibi görünmesini,
yönetici hesaplarının da görünmesini ve ajans hesaplarının aranabilir (çağrılabilir) olmasını
istedi. Bu yüzden bu bölümün kapsamı daraldı:

- **Görünür (yeni):** `discover_users`, `discover_users_page` (boş akış ve açık arama). Yönetici
  ve süper yönetici hesapları da akışa ve aramaya girer; resmî hesap allowlist'i kalktı.
- **Kişiye özel kalan (dışlama sürüyor):** `nearby_users`, `message_contacts` (kişi önerileri),
  eşleşme, tüm liderlikler, `agency_invite_candidates`, admin kullanıcı sayımları/KPI'ları.
  Ajans bir kişi değildir; `account_is_person(uuid)` hâlâ `false` döner ve bu kapılar oraya
  dayanır.
- **Çağrı:** ajans hesabı aranabilir. Arama yolunda rol/kişi predicate'i yok; kod değişikliği
  gerekmez. Kart üzerinde yaş yazmaması için `get_profile_age` ajans rolünde `null` döner
  (provizyon doğum tarihini 1900-01-01 yazar, aksi halde ~126 yaş görünürdü).
- **Görünürlüğün sahibi kullanıcı:** ajans profili `discoverable = true` doğar ama kendi
  ayarıyla kapatabilir; askıya alma ve engelleme ajansı da akıştan çıkarır.

Uygulama: `supabase/migrations/20270228900000_agency_visible_in_discover.sql` (hazır, offline
PGlite yığınında 39/39 assert geçti; canlıya alınmadı). Para, komisyon oranı, cüzdan ve defter
mantığına dokunmaz.

---

## 6. Ajans profili ve paylaşımlar

- Görünüm: mevcut profil ekranı/bileşenleri yeniden kullanılır; `account_kind='agency'` ise
  isim yerine ajans adı + doğrulanmış rozet (`verification_status='verified'`), logo/kapak,
  açıklama, ülke/çalıştığı ülkeler, ağ genişliği (üyeler, yaratıcı sayısı — `agency_dashboard`
  verisi), "Ajans profili" etiketi gösterilir. Çağrı fiyatı, "Merhaba de", hediye butonları
  gizlenir.
- Dizin: ayrı `Ajanslar` sekmesi (app + web): `agency_directory` arama/ülke filtreli, sayfalı.
- Paylaşımlar (onaylandı): ajans kendi hesabıyla `feed_*` RPC'lerini kullanır ve **normal
  gönderi** atar; postlar herkese açık beslemede "Ajans" rozetiyle görünür, moderasyon
  akışına (`status='under_review`, report gate) girer. Ajans hesabı yalnızca **kendi**
  ajans kimliğiyle post atabilir (switch bağlamı doğrulanır).
- Mesaj (onaylandı): ajans DM atabilir — §6.2.
- Ajans hesabının kapalı bireysel işlevleri: coin harcama/satın alma, görüntülü arama
  (hem başlatamaz hem aranamaz), eşleşme/swipe, "Merhaba de", hediye gönderme, kişisel
  pazarlama bildirimleri. **Açık olanlar:** mesaj/DM ve grup sohbeti bildirimleri (§11.6),
  ajans paneli bildirimleri, yaratıcı daveti/komisyon akışları (mevcut `agency_*` RPC'leri
  üyelik üzerinden çalışıyor; ajans kendi hesabıyla da üye olabilir).

### 6.2 Ajans DM kuralları (spam/uygulama mağazası dengesi)

**Onaylanan kural (2026-12-25):** ajans hesabı DM'i yalnızca (a) kendi `agency_members`
üyelerine ve davet ettiği/bağlı yaratıcılarına, (b) kendisine **önce yazan** kullanıcılara
gönderebilir; soğuk toplu DM kapalı. Gerekçe: 18+ bir uygulamada kurumsal hesabın herkese
soğuk mesaj atabilmesi hem spam hem Play/App Store inceleme riski; ajansın işi zaten
davet + içerik. Ek kontroller: ajans DM'leri kullanıcı tarafında "Ajans" etiketiyle görünür,
kullanıcı tek dokunuşla engelleyebilir (mevcut `blocks` motoru ajans hesaplarında da çalışır),
`send_message` ajans için ayrı oran sınırına tabi (ör. 20/10sn yerine 6/dk yeni tarafa).
Kullanıcı → ajans DM'i her zaman serbesttir.

### 6.3 Feed görünürlüğü

Ajans postları kişi postlarıyla aynı `feed_*` akışından geçer; tek fark yazarın
`account_kind='agency'` olmasıdır (rozet + profil linki `agency_profile`'a gider).
**Onaylandı (2026-12-25): ajans postları herkese açık beslemede görünür** — kişi postlarına
uygulanan ağ/nearby filtresi ajans postuna uygulanmaz (ajans kurumsal hesap). Moderasyon
yüklüğü yine geçerli: ajans postu `status='under_review'` başlar (§2/4), `review_safe`
işareti yönetici onayıyla. Beslemede "Ajans" rozeti ve takip/üyelik çağrısı bulunur.

---

## 7. Mevcut ajansların taşınması (otomatik hesap + davet)

`agency_identity_backfill` adımı, her ajans için:

1. Hedef e-posta: `agencies.contact_email` boşta ve eşsizse o kullanılır; değilse
   **`agency-<slug>@accounts.sigochat.com` (alan adı onaylandı 2026-12-25)** — yalnızca kimlik
   için ayrılmış, gerçek posta kutusu olmayan alan. Bu adreslere hiçbir e-posta gönderilmez;
   6 haneli kod ve şifre daveti §4'un a/b/c hedef kuralıyla gerçek adrese gider. İleride
   ajans kendi adresine gelen postayı okumak isterse separate MX/forwarding kararı ayrıca alınır.
2. Username: `slug` üzerinden sanitize (tire → alt çizgi, 20 karaktere kırp), çakışmada sayısal
   sonek; `profiles.username` kuralına uymuyorsa ajansa özel üretilmiş ad kullanılır.
3. Kimlik oluştur, `agencies.agency_user_id` bağla, kurucuya aktivasyon/şifre belirleme daveti
   gönder (Supabase invite → OTP), davet kabul edilmeden ajans girişi `pending` kalır.
4. Sahibin `agency_members` rolü owner/admin ise geçiş hakkı otomatik tanınır.
5. Para tarafına dokunulmaz: komisyon planları/oranları (20%/20%), ledger, cüzdan bakiyeleri aynı
   kalır; dry-run çıktısında "kaç ajans, hangi e-posta, hangi username" raporu sana gösterilir.

Kapatma/silme sözleşmesi: ajans hesabı silinmez; ajans `terminated/suspended` olur.
`admin_erase_account` FK zinciri `agencies.agency_user_id` üzerinde RESTRICT ile karşılaşır —
ajans kimliği eritmek yerine devre dışı bırakılır (GDPR talebi gelirse ayrı akış yazılır).

**Canlı gözlem (2026-12-25, 4 ajansın rollback provizyon turu):**

- `toprak`, `comfort-zone`, `toprak-e06f` sorunsuz provizyon aldı (`username` = slug'ın
  sanitize hâli, e-posta = `agency-<slug>@accounts.sigochat.com`, `coin_ledger` /
  `user_email_outbox` / `user_acquisition` / `invites` artıkları = 0).
- `honey` migration 2'nin kodunda `23505 identity_email_taken` ile reddedildi:
  `contact_email` (`nicabasilan2@gmail.com`) zaten gerçek bir `auth.users` hesabına ait.
  Bu, **1. maddedeki onaylı kurala aykırı** — kural "eşsiz değilse kimlik alanına düş" diyor,
  kod "hata ver" diyor. Backfill, contact_email'i kişi hesabına bağlı her ajansda aynı
  şekilde tıkanır.
- Düzeltme göç olarak hazır: `20270228870003_agency_identity_email_fallback.sql` (yalnızca
  e-posta *seçimi*; açık `p_email` çakışmasında sözleşme değişmez, hâlâ
  `identity_email_taken`). Offline harness 103/0 — H1 fallback, H2 kişi hesabına dokunmaz,
  H3 fallback kimliğine coin yazmaz, H4 açık e-posta sözleşmesi korunur.
  **Durum: canlıya uygulanmadı, onay bekliyor.**
- **Döngü kuralı (maddedeki backfill yazarken zorunlu):** `agency_identity_create` içinden
  `alter table public.agencies disable/enable trigger agencies_guard` yapıyor. Bu yüzden
  `agencies` üzerinde **açık cursor tutan** bir döngü (`for r in select id from public.agencies`)
  `55006 cannot ALTER TABLE "agencies" because it is being used by active queries in this
  session` ile patlar — canlıda ve harness'ta (H5/H6) reproduce edildi; hata yutulursa
  provizyon **sessizce** hiç yapılmaz. Backfill ID listesini önce materyalleştirmeli:
  `select array_agg(id) into ids ...` sonra `foreach i in array ids loop` (H7 yeşil).

---

## 8. Yönetim (admin) tarafı

- Web admin `/agencies` ve mobil admin Ajans Programı ekranlarına: ajans hesabı durumu
  (aktif/pending/terminated), parola sıfırlama daveti, geçiş kayıtları (audit), "kimlik
  oluştur/daveti yeniden gönder" aksiyonları.
- Kullanıcı listesi (`admin_users` ve admin UI) `account_kind` filtresi kazanır; ajans hesapları
  varsayılan listede gizli, ayrı sekmede.
- Moderasyon: ajans postları inceleme kuyruğuna düşer (`admin_review_queue` mevcut deseni).
- **Ajans Odası (§11):** `/agencies` detayında "Grup sohbeti kur / üyeleri senkronize et /
  arşivle / okuma denetimi" aksiyonları ve `admin_group_create` akışı; mobil admin
  `app/src/app/admin/agencies.tsx` aynı aksiyonları görür (iki yüzey paritesi kuralımız).
  Yönetici bugün resmî hesap kimliğiyle yazıyor (`official_deliver`) — grup yaratma yeni bir
  izin anahtarı ister (`agencies.groups.manage`), `admin_permissions` kataloğuna eklenir.

---

## 9. i18n ve test kapıları

- 17 locale dosyası (`app/src/i18n/{en,tr}.ts` + 15 locale) + `admin/src/generated/locales.json`
  güncellenecek; `npm run i18n:verify` ve `npm run test:agency` (app/scripts/test-agency-contract.cjs)
  geçmeden iş bitmiş sayılmaz. Yeni ekran dosyaları contract testin beklediği listeyle uyumlu olmalı
  (test, `app/src/app/agency/*` dosya setini ve `labels.ts` anahtarlarını doğruluyor; ayrıca
  `AGENCY_POLICY_URL` ↔ `sigo-web/public/legal/agency.html` bağıntısı var).
- Ortak dosyalarda (i18n, labels, api.ts) çakışmayı azaltmak için değişiklikler tek commit'te,
  ekleme-only yapılacak.

---

## 10. Fazlar

| Faz | İş | Teslim | Onay noktası |
|-----|----|--------|--------------|
| 0 | Diğer agent'ın agency portal işinin commit'lenmesi, donan migration listesi | temiz diff | sen |
| 1 | Şema + identity RPC'leri + switch token altyapısı | migration 1–2 + harness | DDL göster → canlı apply |
| 2 | Giriş formu "Ajans ile gir" + hesap↔ajans geçişi (app + web) | ekranlar + Worker endpoint | switch yöntemi (token/parola) |
| 3 | Ajans profili + dizin + feed paylaşımları + leak testleri | migration 3–4 + ekranlar | feed görünürlük kuralı |
| 4 | Backfill (dry-run raporu → canlı) | migration 5 | e-posta/username kararı |
| 5 | Admin yüzeyleri + i18n 17 locale + doküman | panel + docs | — |
| 6a | Ajans/grup sohbeti çekirdeği (§11.2 blockers + §11.3/4) + ajans self-service grup kurma | migration 6 + `group_*`/`agency_group_create` RPC'leri + grup ekranı | grup katılımcı kapsamı |
| 6a.2 | Ana oda otomatik katılımı (§11.6.1) + ajans bildiriminin kişisel hesaba yansıması (§11.11) | migration 7 + push cihaz çok-kimliğinin açılması | **Seçenek A onayı** (`push_devices.token` unique gevşetmesi) |
| 6b | Konfor: tam arama, paylaşılanlar, forward, anket, duyuru modu, sesli kayıt, portal | migration 8–9 + ekranlar | — |
| 6c | Genişleme: grup çağrısı (LiveKit), zamanlanmış mesaj, dışa aktarma | migration 10 + ekran | 6a/6b kapandıktan sonra ayrı onay |

Tahmini: 1–2 bir migration+backend, 2 bir frontend/auth, 3 bir frontend+SQL, 4–5 yarım gün, 6a 1–1.5 gün, 6a.2 yarım gün (push modeli + mirror), 6b 1 gün.
Hepsi sende onay kapısı olmadan canlıya uygulanmaz; oranlara/ledger'a dokunulmaz.

**Faz 1 kapandı (2026-12-25):** migration 1–3 offline harness'ta 95/0, canlıda uygulanıp
doğrulandı (§2.1). Gerçek provisioning kasıtlı olarak rollback ile test edildi; kalıcı kimlik
açılışı portal/admin akışıyla ve ayrı onayla yapılacak. Sıradaki iş Faz 3'ün okuma yüzeyleri
(§5 leak sweep + migration 4 `agency_feed_posts`), ardından Faz 4 backfill dry-run raporu.

---

## 11. Ajans grup sohbetleri

İstenen: yönetici ajanslar için grup sohbeti kurabilsin **ve ajans kendi gruplarını istediği zaman
kurabilsin** (karar 13); grup Telegram/WhatsApp seviyesinde modern, kullanışlı, temiz ve rahat
olsun; ajansın ana odasına bünyesindeki herkes otomatik katılsın (karar 14); ajans DM'i sahibin
kişisel hesabına da bildirim düşsün (karar 15, §11.11).

### 11.1 İyi haber: mesaj altyapısı gruba büyük ölçüde hazır

Doğrulandı (`supabase/migrations/20261216090000_messaging.sql` ve sonraki göçler):

- Katılım modeli N-kişilik: `conversation_participants` (26–36) `last_read_at`,
  `last_delivered_at`, `archived`, `muted`, `pinned` (+ `20270111100000:10` `deleted_at`)
  alanlarını **kişi başına** tutuyor → grup için yeni bir üyelik tablosu gerekmez.
- Mesaj tipi zengin: `kind in ('text','image','video','audio','file','system')` (47–49);
  sonradan `'location'` (`20261217090000_maps.sql:227`) ve `'gift'`
  (`20270228550000_chat_gifts.sql:26`) eklendi. `reply_to_id` (yanıt), `edited_at`
  (düzenleme), `deleted_at` + `deleted_for_all` + `message_deletions` (benden sil),
  `unique (conversation_id, sender_id, client_id)` = idempotent gönderim, 4000 karakter.
- `message_attachments` `metadata` (`maps:239`) ve `position`
  (`20270118100000_chat_media_groups.sql:12`) ile **medya albümü sırası** hazır;
  ayrıca `message_receipts` (delivered/read), `message_reactions` (emoji),
  `message_translations` + `translation_usage`, `message_edit_history`
  (`20261219120000_message_undo_bulk_search.sql:322`).
- **RLS grup-güvenli:** tüm okuma politikaları `exists (select 1 from
  conversation_participants …)` (1003–1068) — 50 kişilik odada da aynı politika çalışır,
  politika yazmaya gerek yok.
- Push fan-out'u zaten **tüm katılımcılara** dönüyor ve `muted` kişileri atlıyor
  (`20270228550000:184–189`); uygulama içi bildirim `(user, conversation, sender)`
  anahtarıyla tekilleştiriliyor (`20261231100000_notifications.sql:59–62`).
- `send_message` makbuzları tüm katılımcılar için satır basıyor (`:552–556`) → "görüldü"
  altyapısı hazır.
- DM tarafında olgun RPC'ler var: `edit_message` / `undo_message_edit` /
  `delete_message(s)` (≤100 id, 24 saat) / `restore_message(s)`
  (`20261219120000:336/378/115/161/217/264`), `toggle_message_reaction` (:752),
  `set_conversation_flags` (:791), `mark_conversation_unread` (:820),
  `mark_messages_read/delivered` (`20261231100000:460`), `search_messages`
  (`20270228130000:1114`), `send_media_message` (≤20 ek, `20270118100000:15`),
  `unread_badge_total`, `put_message_translation` + `consume_translation_quota` (300/gün).
- Typing: `app/src/features/messages/useChat.ts:291–301` Realtime **broadcast** `typing`
  eventi dinliyor ve payload `userId` taşıyor (yayın: `:922`) → çok kişilik "yazıyor…"
  neredeyse bedava; kanal konuları `services/realtimeTopic.ts` ile tekleştiriliyor.

### 11.2 Kırılması gereken DM varsayımları (her biri dosya:satır)

1. `messaging_peer_of` (163–179) `user_id <> me … limit 1` → "karşı kişi" tekil. Kullananlar:
   `send_message` (güncel tanım `20270228130000_ban_delete_notice_and_visibility.sql:1167`),
   `send_chat_gift` (`20270228550000:285`), gizli-hesap kontrolleri (`20270228130000:1073–1076`).
   3+ kişilik sohbette **rastgele biri** döner: ya gönderim kırılır ya gizlilik yanlış
   kişiye uygulanır. Çözüm: `messaging_counterparts(conv, me)` (array) + `kind` dalı.
2. `pair_key` unique (:8) ve konuşma üretimi `on conflict (pair_key)` (:301–305; ayrıca
   `20270112110000_friend_auto_message.sql:204`, `20270124100100_official_welcome.sql:105`).
   Gruplar `pair_key is null` + partial unique ile üretilmezse odalar sessizce birleşir.
3. `list_conversations` "other" katılımcıya join atıp **kişi başına bir kart** basıyor
   (`20270228130000:1030–1032`) → grup, mesajlar listesinde çoğalır. `unread_count` kısmı
   grup-güvenli (`:1005–1017`). Yeni çıktı sözleşmesi: `kind`, `room {id,title,avatar_url,
   member_count,my_role}` ve `peer | null`.
4. `get_messages` ≤50 clamp'li ve karşı taraf gizliyse `conversation_not_found` veriyor
   (`:1067`, `:1075`) → grup sürümünde üyelik/rol bazlı görünürlük gerekir.
5. İstemci `peer`'a sıkı bağlı: `ConversationSummary.peer: ChatPeer` opsiyonel değil
   (`features/messages/types.ts:99`), `parseConversation` (`api.ts:170`), `useChat.ts:955`,
   başlık/arama/blok/rapor/VIP aksiyonları `peer.id` üzerinden
   (`app/chat/[id].tsx:312,327,508,652,1452`), `resolveStatus` tek alıcı varsayar (`api.ts:120`).
6. Realtime aboneliklerinde `message_receipts` / `message_reactions` / `message_translations`
   **filtresiz** dinleniyor (`useChat.ts:272–289`) → 500 kişilik aktif odada olay patlaması;
   gruba geçmeden her aboneliğe `conversation_id` filtresi (veya mesajla birlikte gelen özet)
   şart. Ayrıca makbuz/okunmamış okumaları toplu hale getirilir (`read_count` sayaç kolonu +
   tek `insert … select`), yoksa daha önce yaşadığımız `realtime-js` kanal yeniden-kullanımı
   ve Supabase disk IO bütçesi sorunları burada tekrar eder.
7. Push mesaj başına kişi başına gidiyor (`message:<msg_id>:<user>`,
   `20270102110000_message_push.sql:106–123`); grup için eşikleme/özet yok → §11.6
   (otomatik katılımda varsayılan `mentions` + zaman kovalı `dedupe_key`).
8. Sesli mesaj **kayıtı** yok: `kind='audio'` kabul ediliyor ama mikrofon yalnızca çağrıda
   (`app.json:22,110`) → WhatsApp paritesi için `expo-audio` kaydedici + izin metinleri.
9. Yönetici bugün kendi kimliğiyle yazmıyor; resmî sistem hesabı üzerinden yazıyor
   (`official_deliver` `20270124100100:47–155`, log `official_message_log`, izin
   `official_messages.send`) ve `admin_official_reply` tek peer'ı `joined_at limit 1` ile
   seçiyor (`20270228670000:481–489`). "Admin ajans için grup kurar" yeni bir yetki + yüzey.
10. Katılımcı sayısı sınırı hiçbir yerde yok → otomatik katılım (§11.6.1) nedeniyle açık cap
    şart: ajans odası 500, genel grup 200, yönetici artırabilir; tek ajans odası kuralı (§11.3).

### 11.3 Şema (migration 6: `20270228870005_agency_group_chats.sql`, additive)

- `conversations`: `kind text not null default 'direct' check (kind in ('direct','group','agency'))`,
  `title`, `avatar_url`, `owner_user_id`, `agency_id uuid references agencies(id) on delete set null`,
  `settings jsonb not null default '{}'`, `invite_code text`, `created_by_admin boolean default false`,
  `archived_at timestamptz`. `pair_key`'e partial unique: `where kind = 'direct' and pair_key is not null`.
- `conversation_participants`: `role text not null default 'member' check (role in ('owner','admin','member','guest'))`,
  `banned_at timestamptz`, `left_at timestamptz`,
  `notif_mode text not null default 'all' check (notif_mode in ('all','mentions','mute'))`,
  `mute_until timestamptz` (geçici susturma; kalıcı `muted` kolonuna dokunulmaz),
  `last_seen_message_id uuid` (grupta "nerede kalmıştım" / ilk okunmamış ayracı).
  Not: `notif_mode` otomatik katılımda `mentions` olarak set edilir (§11.6.1).
- Yeni: `conversation_pins (conversation_id, message_id, pinned_by, pinned_at)`,
  `message_mentions (message_id, user_id, mentioned_at)` (@mention → bildirim + unread sayacı),
  `group_join_requests`, `group_audit (conversation_id, actor_id, action, target_user_id, reason, at)`.
- `messages`: `mentions jsonb` (`{"all":true,"users":[...]}`), `forwarded_from uuid`,
  `pinned_at timestamptz`, `deleted_by_moderator boolean default false`,
  `search_vector tsvector` generated (`to_tsvector('simple', coalesce(body,''))`) + GIN index.
  `kind` beyaz listesine **yalnızca gerekiyorsa** `'poll'` eklenir (anket Faz 6b) — mevcut
  `location`/`gift` genişletme deseni (`maps:227`, `chat_gifts:26`) örnek alınır, payload
  `message_attachments.metadata`/yeni `message_polls` tablosuna yazılır.
- `settings jsonb` içeriği: `{"can_send":"all|admins|members"`, `"slow_mode_seconds":n,
  `"allow_media":true, `"allow_member_list":true, `"announcement_only":false}`.
- `message_polls (message_id pk, question, options jsonb, multiple boolean, ends_at)` +
  `message_poll_votes (message_id, user_id, option_idx)` — anket fazında.
- `conversation_reads` yerine mevcut `message_receipts` kullanılır (grup "görüldü" listesi
  bundan gelir; 500 kişilik odada `read_count` sayacı + 50 örnek ile döner).
- Ana oda işareti: `conversations.is_primary boolean default false` + partial unique index
  `on conversations (agency_id) where is_primary and archived_at is null` → **her ajansın tek
  resmî odası** olur, otomatik katılım (§11.6.1) yalnız bu odaya işler. Ajansın diğer
  grupları `is_primary = false` ile sınırsız sayıda kurulabilir (karar 13).
- Yeni tablolar istemciye kapalı (RLS açık, politika yok) → erişim yalnızca RPC ile; sadece
  `conversation_pins`/`message_mentions` realtime gerektiriyorsa yayına eklenir.

### 11.4 RPC sözleşmesi (hepsi SECURITY DEFINER, her çağrıda üyelik+rol sunucuda)

- `group_create(p_title, p_avatar_url, p_agency_id, p_member_ids uuid[], p_admin_ids uuid[], p_kind text)`
  — yönetici-only (`is_admin()` + `agencies.manage`); ajans modunda ajans kendi grubunu da
  açabilir (`agency_group_create`, owner/admin rolü şart).
- `group_info`, `group_members(conv, q, limit, offset)`, `group_add_members`,
  `group_remove_member`, `group_leave`, `group_set_role`, `group_ban`, `group_unban`,
  `group_rename`, `group_update_settings` (slow_mode, kimlerin yazabildiği, duyuru modu),
  `group_invite_reset`, `group_join_by_code`.
- `group_pin(conv, message_id)`, `group_unpin`, `group_pins` — tek "konu" pini (WhatsApp
  grubu davranışı) veya çoklu pin (Telegram) — tur 3'te çoklu pin seçildi.
- `group_mute(conv, p_until timestamptz|null)` (süreli/süresiz susturma),
  `group_set_notif_mode`, `group_rejoin` (davet kodu/owner izniyle),
  `group_first_unread` (ayracın konumu), `group_read_list(conv, message_id, limit)`
  ("kim gördü"), `group_shared_items(conv, p_kind)` (medya/bağlantı/dosya sekmesi).
- `agency_room_sync(p_agency_id, p_user_id, p_join boolean)` — §11.6.1; hem tetikleyici
  hem backfill hem de davet kabul yolları bunu çağırır (idempotent, `on conflict do nothing`).
- `group_mark_read` (mevcut `mark_messages_read` `20261231100000:460` / `p_up_to` deseniyle),
  `group_unread_counts`, `group_search_messages(conv, q, kind, from_user, limit, offset)`,
  `group_report_message`, `admin_group_read` (moderatör okuma, audit'li).
- `group_react` / `group_edit` / `group_delete` mevcut DM karşılıklarıyla aynı imza; tek
  giriş noktası kalması için `send_message` grup dalı ile genişletilir, istemci composer'ı
  bölünmez.

### 11.4.1 Kim grup kurabilir (karar 13)

- **Ajans hesabı:** `agency_group_create` ile istediği zaman grup kurar — yönetici onayı,
  kuyruk veya bekleme yok. Yetki, `agency_members` rolünden sunucuda çözülür:
  `owner`/`admin` tam yetki; `manager` **yalnızca ajans panelinde "grup kurma izni" açıksa**
  (varsayılan kapalı — onaylandı 2026-12-25, `agencies.settings->>'group_creation_for_manager'`);
  `finance`/`viewer` kuramaz.
- **Yönetici:** her ajans için ana odayı kurar/senkronize eder ve dilediği kişileri ekleyebilir
  (`admin_group_create`, yeni izin anahtarı `agencies.groups.manage`).
- **Yaratıcı (bireysel üye):** ana odada yazar; kendi grubunu kuramaz (yalnızca ajans
  kimliğiyle). Ana odada yoksa (henüz `active` değil) davet linki ile katılabilir.
- Suistimal kontrolleri (çalışır durumda, kapalı değil; **limitler onaylandı:** toplam 50
  grup / günde 10 kurulum): ajans başına günlük 10 grup
  yaratımı, grup adı uzunluk/kural kontrolü, kapalı/aşırı yüklenmiş ajans
  (`status <> 'active'`, `verification_status='suspended'`) için yaratım engeli, toplam
  grup cap'i (varsayılan 50, yönetici artırır), her grubun bir sahibi olması ve sahibin
  silinmesi durumunda odanın ajans hesabına devri.

### 11.5 Özellik kapsamı (onaylandı: her özellik çalışacak)

Kural: **yarım özellik yok.** Bir faz kapandığında o fazın listesindeki hiçbir düğme
pasif/`toast`/`coming soon` bırakılmaz; hepsi sunucu tarafından doğrulanmış, test edilmiş
halde çalışır. Bu yüzden kapsam üç fazda sıralandı, kesilen bir madde yok.

Zaten gelenler (grupla bedava): yanıt, düzenle + geri al, benden/herkesten sil + geri
getir, emoji tepkiler, iletildi/görüldü makbuzları, sesli+görüntü+fotoğraf+dosya medya,
medya albümü sırası, konum, hediye mesajı, otomatik çeviri (300/gün kota), sohbete
susturma/arşiv/sabitleme, realtime, yazıyor göstergesi, arama (`search_messages`).

- **Faz 6a — çekirdek (bu işin "bitsin" tanımı):** oda yaratma (yönetici + ajans),
  otomatik katılım ve üye yönetimi (ekle/çıkar/rol/ban), grup başlığı+avatarı, mesajlar
  listesinde tek kart, okunmamış sayacı + "ilk okunmamış" ayracı, görüldü listesi,
  **sessize alma (süreli + süresiz) ve sadece-bahsetme modu**, @mention (+ `@tüm ekip`),
  mesaj sabitleme (çoklu pin + pin şeridi), davet kodu/linki, yavaş mod, yazma izni
  (herkes/yönetici), grup arama (üye + mesaj), moderatör silme + mesaj raporlama,
  odayı arşivleme/kapama, odadan çıkma/yeniden katılma, 17 locale çeviri + RTL.
- **Faz 6b — konfor/parite:** tam metin arama (GIN) + medya/bağlantı/dosya filtreleri,
  "paylaşılanlar" sekmesi, yönlendirme (forward, DM→grup ve grup→grup), anket,
  duyuru modu (yalnız yönetici yazar), sesli mesaj **kaydı** (`expo-audio`, izin
  metinleri, dalga formu + oynatma hızı), bağlantı önizleme, kişi kartına dokununca
  profil/DM, toplu silme (kendi mesajlarım), pano (klip) + sürükle-bırak (web portal),
  ajans portalında (`agency/`) grup okuma/yazma.
- **Faz 6c — genişleme (kapsamda, ayrı faz):** grup içi sesli/görüntü arama (LiveKit çok
  kişili oda + üye başı mute/yükseltme), zamanlanmış/planlanmış mesaj, grup notları veya
  sabit kurallar mesajı, ajans duyuru kanalından toplu bildirim, dışa aktarma (CSV) ve
  rapor. **Uyarı:** LiveKit tarafı native bağımlılık riski taşıyan yer (ör. gömülü
  kopya + turbo module sorunları geçmişimiz var); bu faz tek başına planlanır, 6a/6b'yi
  bekletmez.

### 11.6 Bildirim, sessize alma ve "temiz + rahat" deneyim

Mevcut gerçekler (doğrulandı):

- Bildirim `kind` beyaz listesi **dar**: `('like','comment','friend_request','friend_accept',
  'message','missed_call','task','finance','system')` (`20261231100000_notifications.sql:33–36`).
  Yeni `group_*` türü **eklemeyeceğiz**; grup bildirimleri `kind='message'`,
  `entity_type='conversation'`, `entity_id=conversation_id` deseniyle gider (§11.9'da bu
  kararın testi var).
- Uygulama içi bildirim zaten **konuşma+gönderen başına tekilleşiyor**:
  `group_key = 'message:' || conversation_id` ve
  `on conflict (user_id, entity_id, actor_id) do update set created_at = now()`
  (`20261231100000:430–445`) → grup odasında aynı kişiden 10 mesaj 1 satır olur. Fan-out
  `muted` ve `feed_blocked` katılımcıları atlıyor (`20270228550000:184–189`).
- Push **tekilleşmiyor**: `dedupe_key = 'message:' || message_id || ':' || user_id`
  (`20270102110000_message_push.sql:106–123`) → 50 kişilik aktif odada mesaj başına 50 push.
  Grup için zorunlu değişiklik: oda başına pencere (ör. 60 sn'de bir "Ahmet + 3 kişi yazdı")
  veya `dedupe_key = 'group:<conv>:<user>:<bucket>'`; `push_queue.dedupe_key` unique olduğu
  için bucket'lı anahtar çakışmayı `do nothing` ile çözer.
- Push metinleri DM dilinde: "Sana bir mesaj gönderdi." / "Sent you a voice message."
  (`20270102110000:90–103`) → grup varyantı gerekir ("Ahmet, Ajans Odası'na yazdı"), 17 locale
  + `en/tr` çiftleri.
- Derin bağlantı `/chat/<conversation_id>` (`:116`) → grup ekranı aynı rotayı kullanır,
  bildirim tarafında değişiklik gerekmez.
- `notifications_enabled(uid,'message')` `push_preferences.messages` üzerinden çalışıyor
  (`20261231100000:89–110`, kategoriler `20270228540000`); oda bazlı susturma bundan ayrıdır.

Sessize alma — üçünü de kuruyoruz:

1. **Oda bazlı susturma:** `conversation_participants.muted` zaten var ve fan-out'ta
   okunuyor; grup ekranında "Sessize al / 1 saat / 8 saat / 24 saat / süresiz" için
   `mute_until timestamptz` ekleriz (kalıcı `muted` korunur, geçici susturma ayrı kolon).
2. **Sadece bahsetme modu:** §11.3'teki `notif_mode in ('all','mentions','mute')` — ana
   odaya otomatik katılan herkes için varsayılan **`mentions` (onaylandı 2026-12-25)**;
   `@tüm ekip` veya yanıt varsa push yine gider. `@tüm ekip` mention'ı **yalnızca
   owner/admin** rollerinde kullanılabilir (onaylandı); diğer rollerde sunucu
   `mention_all_denied` döndürür ve istemci "@tüm ekip" seçeneğini göstermez.
3. **Kategorisel tercih:** `push_preferences`'e oda tipine özgü anahtar gerekmez; DM ile
   aynı `messages` kategorisi kalır, kullanıcı istersen tamamen kapatabilir.

Rahatlık kuralları: okunmamış ayracı ("ilk okunmamış"a atla), gün ayraçları, 3+ kişide
gönderen avatarı+adı, "X kişi görüldü" ve görüldü detay listesi, odaya girince kendine
ait okunmamışların otomatik işaretlenmesi, bildirim rozetinin DM + grup toplamı olması
(`unread_badge_total` grup satırlarını da sayacak şekilde genişletilir), odadan çıkma ve
yeniden katılma akışı, sistem mesajları (`kind='system'`: "Ayşe odaya katıldı").

### 11.6.1 Otomatik katılım (onaylandı: yaratıcılar otomatik eklenir)

- Otomatik katılım **yalnız ana odada** (`is_primary = true`, karar 14):
  `agency_creator_memberships` satırı `creator_status='active'` olduğunda yaratıcı ana odaya
  alınır; `terminated_at` dolunca çıkarılır (mesajlar silinmez, ayrılma `group_audit`'te durur).
  Ajansın sonradan kurduğu gruplara otomatik ekleme **yoktur** — ajans isterse tek dokunuşla
  "tüm yaratıcıları ekle" toplu seçeneğini kullanır (`group_add_members` + roster).
- Uygulama noktaları: `agency_invite_accept` / `agency_apply_code` / atıf bağlama
  (`agency_record_referral_event`) ve backfill; **tek yerden** geçen bir
  `agency_room_sync(p_agency_id, p_user_id, p_join boolean)` helper'ı çağrılır, göç
  tablosunda tetikleyici (trigger on `agency_creator_memberships`) de aynı helper'ı çağırır
  → hiçbir bağlama yolu odayı kaçırmaz.
- Ajans sahibi + `agency_members` rolleri (owner/admin/manager/finance) otomatik içeride;
  `viewer` rolü salt-okunur (`settings.can_send=false`).
- Kapasite (**onaylandı:** 500 cap + aşınca alt grup; otomatik "2. oda" açılmaz):
  otomatik katılım oda boyutunu ajansın yaratıcı sayısına bağlar → oda cap'i
  **500** (yönetici artırabilir), cap aşılırsa `group_audit` + yöneticiye uyarı bildirimi,
  yeni üyeler `overflow` bayrağıyla eklenmez ve ajansa "yeni oda aç" önerisi gider.
- Otomatik eklenen üyeye **ilk girişte** ne olduğu: oda kuralları + "istediğin an sessize
  alabilir/ayrılabilirsin" sistemi mesajı; varsayılan `notif_mode='mentions'` (spam değil,
  ama kaçırılmayan duyurular). Ayrılan kişi `left_at` ile bir daha otomatik eklenmez
  (yeniden katılım yalnızca davet/`invite_code` ile).
- Yasal/mağaza notu: otomatik katılım, kullanıcının ajansla zaten kurduğu sözleşme
  ilişkisine dayanır; davet/red akışı `agency_creator_memberships.accepted_at` ile
  kanıtlanabilir durumda kalır.

### 11.7 Moderasyon ve güvenlik

- Medya: mevcut R2 yükleme hattı + MIME/boyut limitleri; grup için ek sınır (ör. 25 MB,
  izinli MIME kümesi) ve ajans gruplarında dosya türü beyaz listesi.
- İçerik: mesaj raporu → `admin_review_queue` deseni; yönetici tek mesajı silebilir
  (`deleted_for_all` + audit), tüm grubu kapatabilir (`archived_at`) ama mesajları silmez.
- Erişim denetimi: normal gruplar yalnızca davet/ekleme/`invite_code` ile açılır; açık
  dizin yok. Ajans odası ise **otomatik** üyeli (yaratıcı + ekip, §11.6.1) ve odanın dışına
  ajans `agency_members` / `agency_creator_memberships` dışındaki kimse eklenemez — sunucu
  her eklemede bunu doğrular. Ayrılan kişi otomatik geri gelmez.
- Blok: engelleyen kişi aynı grupta olsa bile DM bloğu grup mesajını engellemez (grup ayrı
  yüzey), ancak "bu kişiden bahsetme/bana yazmasın" için mention engeli konur.
- Silme/GDPR: hesap eritmede (`admin_erase_account`) mesaj satırları silinmez,
  `deleted_for_all` + anonimleştirme; ajans kimliği RESTRICT ile korunduğu için ajans odası
  kapanır (`archived_at`), denetim kaydı kalır.
- Oranlar: grup mesajı için ayrı rate limit (mevcut 20/10sn yerine 10/10sn + yavaş mod) ve
  DM günlük kotasından ayrı sayım (`assert_message_quota`, `20270227100000:52`) — büyük
  odalarda mention fan-out'u tek transaction'da sınırlanır.
- Rapor/karartma: mesaj raporu `report_type` kümesine eklenir; yönetici silmesi
  `deleted_by_moderator` + `group_audit` + sahibi bildirim; kullanıcı kendi odasını
  kapatan değil, yalnızca terk eden olabilir (owner terk ederse oda devredilir).

### 11.8 Ekranlar

- Uygulama: `app/src/app/chat/[id].tsx` (1579 satır) `kind` dalı ile grup başlığı/üye
  paneli/pin şeridi; `app/src/app/messages/` listesine grup rozeti ve `group_new.tsx`
  (yalnız yönetici/ajans modunda görünür — feature-control anahtarı ile); üye arama
  `features/messages/useContactSearch.ts` genişletmesi.
- Web admin (`admin/`, `/agencies`): "Ajans Odası" kartı → grup kur / üye senkronize et /
  arşivle / okuma denetimi. Mobil admin `app/src/app/admin/agencies.tsx` aynı aksiyonları
  görür (iki yüzey paritesi kuralımız).
- Ajans portalı (`agency/` Vite) (**onaylandı:** önce uygulama, portal 6b): RPC-only olduğu
  için grup ekranı Faz 6a'da **uygulamada**, portalda yalnızca "Ajans Odası" bağlantısı/durumu;
  portalın tam grup ekranı Faz 6b.
- 17 locale + `admin/src/generated/locales.json` + `npm run i18n:verify` kapısı (§9).

### 11.9 Test kapıları

- Offline PGlite harness: `group_create` yetki matrisi (yönetici/owner/admin/üye/olmayan),
  otomatik katılım (`agency_creator_memberships` active → üye, terminated → çıkar, `left_at`
  varsa geri otomatik eklenmez, cap aşımında reddetme + audit), `notif_mode`/`mute_until`
  fan-out etkisi, bucket'lı push `dedupe_key` tekilleştirmesi, mention → `message_mentions`
  + `@tüm ekip` yetkisi, yavaş mod, çoklu pin + pin şeridi, `send_message` grup dalında
  üyelik/rol/ban kontrolleri, okunmamış sayacı ve "ilk okunmamış" ayracı, `search_vector`
  arama indeksi, oda kapama/arşiv ve mesajların korunması.
- Leak/regresyon: DM akışının (peer hesabı, `pair_key` üretimi, `list_conversations` peer
  alanı) grup eklenince bozulmadığını kanıtlayan mevcut testler + yeni assert'ler.
- Kişisel hesap yansıma (mirror) testleri (§11.11): aynı token iki hesapta da kayıtlı kalır ve
  `count(distinct token)` sayaçları şişmez; ajans DM'inde owner'ın kişisel `notifications`
  satırı + tek push oluşur (aynı token'da çift bildirim **yok**); `notify_admins=false` iken
  admin'in kişisel hesabına gövde önizlemesi gitmez; ajans oturumu aktifken kişisel rozet
  artmaz; kişisel `list_conversations` ajans sohbetini göstermez.
- Canlı: tek test ajanısıyla oda kur → 3 kişi (yönetici, ajans hesabı, yaratıcı) mesaj →
  realtime/typing/push/bildirim rozetleri → arşivle. Ardından ajans DM'i → kişisel
  telefonda bildirim → dokun → ajans bağlamına geçiş → sohbet açılır.

---

### 11.10 Ön koşullar ve ölçek

- **Göç sürüklenmesi (Faz 0'la bağlantılı):** depoda 278 migration, canlı
  `supabase_migrations.schema_migrations`'da 268 kayıt; 8'i kayıt dışı (ikisi gerçekten
  uygulanmamış), 3'ü depoda dosyası olmayan canlı sürüm — `docs/gap-audit-2026-12-25.md` §1.
  Uygulanmamış olanlar arasında `20270228830000` (Play Integrity), `20270228840000`
  (ajans canlı takibi), `20270228850000` (ajans portalı) ve `20270228860000` (kripto
  ödeme rayı) var. Grup göçü bu serinin **üstüne** numaralanır ve sürüklenme kapatılmadan
  canlıya uygulanmaz.
- **Ölçek:** ajans odası 500 kişiye kadar (cap §11.2/10). 500 üyeli odada bir mesaj 500
  makbuz satırı + (filtrelenmemişse) 500 realtime olayı üretir → (a) her aboneliğe
  `conversation_id` filtresi, (b) makbuz/okunmamış verisinin sayaç kolonuyla taşınması,
  (c) push için `mentions` varsayılanı + bucket'lı `dedupe_key`, (d) `search_vector` GIN
  indeksiyle arama, (e) `group_read_list` gibi ağır sorguların `limit`'li olması.
- **Disk IO:** daha önce `agency_refresh_creator_performance` kaynaklı tekrar-satır sorunu
  yaşadık; grup tarafında aynı tuzak `on conflict do nothing` + no-op guard ile önlenecek
  (`20270218300000` deseni).
- **Yeni tablo yazma yüzeyi:** pinler/mentionlar/join istekleri/audit istemciye kapalı
  (RLS açık, politika yok); yalnızca RPC ile. Gerçektime gerekli olanlar (pin şeridi)
  yayına `create or replace` göçünde koşullu eklenir.
- **Maliyet:** §10'daki Faz 6 tahmini, çekirdek (6a) için 1–1.5 frontend+SQL günü,
  6b için 1 gün, 6c plan dışı.

### 11.11 Ajans bildirimlerinin kişisel hesaba yansıması (karar 15)

**İstenen:** kullanıcı ajans modunda değilken (kişisel hesabındayken) ajans hesabına yazılan
DM ve ana oda mesajları, sahibin kişisel hesabında da bildirim olarak görünsün; tek
dokunuşla ajans bağlamına geçsin.

**Mevcut engel (dosya:satır, doğrulandı):**

- `push_devices.token text not null unique` — `20261221120000_weekly_wealth.sql:43`.
- `register_push_device`: `on conflict (token) do update set user_id = excluded.user_id, ...`
  — aynı dosya :764–771. Yani aynı telefondaki token **tek bir hesaba** bağlıdır; ajans
  oturumuyla giriş yapmak token'ı kişisel hesaptan çalar ve tam tersi de olur.
  Sonuç: iki kimliğin aynı anda bildirim alması **bugün mimari olarak imkânsız**.
- `unregister_push_device(p_token)` `(user_id, token)` ile siliyor (:780 civarı) — bu kısım
  çok-kimlik modeline zaten uygun.

**Seçenek A (önerilen, davranış değişikliği ister):** kısıtı `unique (token, user_id)` yapmak.

- Migration: `drop constraint push_devices_token_key`, `create unique index push_devices_token_user_uidx on push_devices (token, user_id)`,
  `register_push_device`'in `on conflict (token)` hedefini `on conflict (token, user_id)` yap.
  Mevcut satırlar token-bazında tekil olduğu için veri kaybı/risk yok; eski cihaz kayıtları
  olduğu gibi kalır.
- Etkilenen yerler (grep ile çıkarılan liste, hepsi gözden geçirilecek):
  `20261221130000_weekly_wealth_privacy.sql:71` (silme akışı — kullanıcı bazlı, uyumlu),
  `20270228130000...:794` (unregister — uyumlu),
  `20261221150000_feed_friends.sql:1020,1292` ve `20261223100000_admin_mobile_helpers.sql:206–207`
  (cihaz **sayacılar** — satır saymak yerine `count(distinct token)` olmalı, yoksa aktif
  cihaz sayısı şişer).
- İstemci: ajans oturumu açılınca token **kişisel hesap için silinmeden** ikinci kayıt olarak
  eklenir; ajans oturumundan çıkınca yalnız ajans kaydı düşürülür.

**Seçenek B (yalnız DB kısıtına dokunmadan):** ayrı `agency_notification_recipients` eşleme
tablosu + Worker'ın o kullanıcının kişisel token'larını da okuması. Kısıtı gevşetmez ama
"ajans oturumu açıkken kişisel bildirim düşer" sorununu çözmez; bu yüzden **yalnız geçici
çözüm** olarak değerlendirilir.

**Bildirim akışı (A ile):**

- Alıcı kümesi: ajans hesabı (`agencies.agency_user_id`) + o ajansın `agency_members`
  satırlarında `role in ('owner','admin')` olan kişisel kullanıcılar. Yönetici varsayılanı
  kapalı: `agencies.notify_owners boolean default true`, `notify_admins boolean default false`
  (başka personelin kişisel hesabına ajans içeriğinin sızmaması için).
- `notifications` tablosuna **ayrı satır** yazılır: `user_id = sahibin kişisel id`,
  `kind = 'agency_message'` (kind beyaz listesine eklenecek, `20261231100000_notifications.sql:33–36`),
  `entity_type='conversation'`, `data = {agency_id, conversation_id, last_message_id, agency_name,
  sender_name, context:'agency'}`, `group_key = 'agency:message:' || conversation_id` ile
  coalesce (aynı odada akan mesajlar tek bildirime düşer).
- Önizleme politikası: gövde önizlemesi **yalnız owner'a**; `admin` rollerine "1 yeni ajans
  mesajı" (içeriksiz).
- **Çift bildirim engeli:** push fan-out'ta hedef token, doğrudan alıcıların token kümesinde
  varsa mirsatma push'u atlanır (`not exists` / token bazında tek teslim). Aynı telefonda
  iki oturum açıkken kullanıcı iki bildirim görmez.
- Kişisel hesapta etiket: bildirim kartı ve rozet "Ajans" rozetiyle ayrışır; kişisel DM
  listesi kirlenmez (kişisel `list_conversations` ajans sohbetlerini göstermez — §5
  kişi-akışı filtresi ters yönde de çalışır).
- Dokunuş davranışı: (1) ajans oturumu SecureStore'da varsa doğrudan sohbet açılır;
  (2) yoksa §4 geçiş akışı başlatılır (6 haneli kod ekranı otomatik açılır) ve kod sonrası
  ilgili sohbete düşülür. Uygulama `deep_link = '/agency-chat/' || conversation_id` ile
  bu iki yolu ayırt eder.
- Kuyruk: `push_queue.dedupe_key` = `agency:message:<conv>:<owner>:bucket-<5dk>`; mevcut
  `20270102110000_message_push.sql:106–123` DM metinleri ajans için ayrı yerelleştirilmiş
  başlıklarla (`Ajans: {agency}` / `{sender} sana yazdı`) üretilir.

**Karar (onaylandı 2026-12-25): Seçenek A uygulanacak.** `unique (token, user_id)`
gevşetmesi + `register_push_device` conflict hedefi değişir; cihaz sayaçları
`count(distinct token)`'a çevrilir. Plandaki tek additive-olmayan göç bu olduğu için canlıya
uygulamadan önce DDL ayrıca gösterilip onay alınır ve şu regresyon zinciri koşmadan yayın
yok: kayıt → çift kimlik → kişisel push teslimi → ajans oturumundan çıkışta yalnız ajans
kayıdının düşmesi → hesap eritmede her iki kaydın da silinmesi.

**Alıcı kapsamı (onaylandı):** kişisel hesaba yansıtma **yalnızca agency owner'ına** —
`agencies.notify_owners = true` (varsayılan açık), `notify_admins = false`; gövde
önizlemesi yalnız owner'da. Diğer rollerin kişisel hesabına ajans içeriği gitmez.

---

## 12. Kararlar (tamamı kilitlendi — 2026-12-25)

Tur 1–2:

1. Ajansın **kendi kimliği** var: `agencies.agency_user_id` + `account_role='agency'`; mevcut
   ajanslar otomatik hesap + sahibine aktivasyon daveti (§1, §7).
2. Giriş iki yollu: ajansın kendi e-posta + şifresi **ve** profil içinden geçiş (§3, §4).
3. Geçiş: **6 haneli e-posta kodu**; akış başarısız olursa parola girişi (B planı).
4. E-posta otomatik üretilir (`agency-<slug>@accounts.sigochat.com` — alan adı kararı sende).
5. Ajans profili kullanıcı profili gibi + ayrı "Ajanslar" dizini; ajans normal gönderi atar.
6. Yönetici ajans için grup sohbeti kurar (§11).

Tur 3:

7. Yaratıcılar ajans odasına otomatik eklenir (§11.6.1).
8. Sessize alma dahil her özellik çalışır durumda; yarım/pasif kontrol bırakılmayacak;
   çoklu pin.

Tur 4:

9. Ajans istediği zaman kendi grubunu kurar (self-service, §11.4.1).
10. Otomatik katılım yalnız **ana odada** (`is_primary`); diğer gruplar ekleme/davet ile.
11. Ajans DM'i sahibin kişisel hesabına da bildirim düşürür (§11.11).

Tur 5 (soru-cevap ile kapatıldı, 2026-12-25):

12. **Push cihaz modeli → Seçenek A:** `unique (token, user_id)`; `register_push_device`
    conflict hedefi güncellenir; sayaçlar `count(distinct token)`. Böylece ajans modunda
    kişisel bildirimler de devam eder (§11.11).
13. **Ajans DM kapsamı:** yalnızca kendi `agency_members` üyeleri + bağlı yaratıcıları +
    kendisine önce yazanlar; soğuk toplu DM kapalı (§6.2).
14. **Geçiş kodu hedefi:** üç kademeli a/b/c kuralı — doğrulanmış `contact_email` → owner'ın
    kişisel doğrulanmış e-postası → aktivasyon sonrası ajansın seçtiği adres (§4).
15. **Kişisel hesaba yansıtma:** yalnızca **owner**; `notify_admins=false`, gövde önizlemesi
    sadece owner'da (§11.11).
16. **Feed görünürlüğü:** ajans postları herkese açık beslemede, "Ajans" rozetiyle (§6.3).
17. **Otomatik katılan yaratıcının bildirim varsayılanı:** `mentions` (§11.6).
18. **Ana oda kapasitesi:** 500 cap; aşılınca uyarı + ajansın alt grup kurması, otomatik
    "2. oda" yok (§11.6.1).
19. **`@tüm ekip`:** yalnızca owner/admin (§11.6).
20. **Ajans grup limitleri:** toplam 50 aktif grup, günde 10 kurulum; yönetici artırabilir (§11.4.1).
21. **Faz 6c (grup sesli/görüntülü arama):** 6a + 6b canlı doğrulandıktan sonra ayrı faz ve
    ayrı onay; kapsamdan çıkarılmadı (§10).
22. **Ajans portalı (web):** grup ekranı önce uygulamada (6a), portal 6b'de (§11.8).
23. **Ajans e-posta alanı:** `agency-<slug>@accounts.sigochat.com` (gerçek kutu değil; kod
    §4 kuralıyla gerçek adrese gider) (§7).
24. **`manager` rolü:** grup kurma yetkisi yalnız ajansın açık izniyle, varsayılan kapalı (§11.4.1).

Karar listesi kapandı; §1–§11'de "onay bekliyor" satırı kalmadı. Bekleyen tek dış
bağımlılık — Faz 0: diğer agent'ın ajans portalı işinin commit'lenmesi ve
278/268 göç sürüklenmesinin kapatılması (§0, §11.10). Bu ikisi olmadan hiçbir göç canlıya
uygulanmaz; oranlara (20%/20%) ve ledger/wallet'a dokunulmaz.
