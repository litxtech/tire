# Kadınlara toplu mesaj (blast) — 2026-12-28

İstenen: kadın kullanıcılar Mesajlar bölümünde, hesapları gizli olsa bile, tüm
erkeklere tek dokunuşla mesaj gönderebilsin. "Tümüne gönder"e basılınca ya
önceden kaydettiği mesaj ya da o an yazdığı mesaj gider.

Onaylanan ürün kararları: gönderen = **tüm kadın hesaplar** (ek yetki/görev
şartı yok), kitle = **son 30 günde aktif erkekler**, sıklık = **3 günde bir**.

## 1. Kurallar

| Konu | Kural |
| --- | --- |
| Gönderen | `profiles.gender` in (`female`, `trans_woman`), hesabı `active`, onboarding tamam, gizli hesap engeli yok |
| Kitle | Son 30 günde `user_presence.last_seen_at` olan erkekler; `discoverable = false` **filtrelenmez** |
| Hariç | Karşılıklı engelleme, kapalı/gizli hesap, kendi hesabı |
| Sıklık | Tamamlanan kampanyadan 3 gün sonra yenisi; iptal edilen soğuma hakkını tüketmez |
| Eşzamanlılık | Aynı anda tek açık kampanya (kısmi benzersiz indeks) |
| Boyut | Kampanya başına en fazla 1000 alıcı, mesaj en fazla 500 karakter |
| İçerik | `http/https` bağlantısı reddedilir |
| Şablon | En fazla 5 kayıtlı mesaj; ayrıca kullanıcının oto mesajı tek dokunuşla yüklenir |
| Kapatma | Özellik `messages.bulk_send` anahtarıyla anında kapatılabilir |

"Gizli hesap" bu üründe yalnızca keşif/arama sonuçlarını etkiler; özel mesaj
zaten engellemez. Bu yüzden istekteki "aktif gizli hesap olsa da" koşulu, kitle
sorgusunda `discoverable` filtresi bulunmamasıyla kendiliğinden sağlanır ve
testte doğrulanır.

## 2. Mimari

```
Mesajlar sekmesi ──(messages.bulk_send + user_blast_access)──> "Toplu mesaj" hapı
        └─ /messages/broadcast  (app/src/app/messages/broadcast.tsx)
              ├─ user_blast_state      → uygunluk, kitle, şablonlar, açık kampanya
              ├─ user_blast_create     → kampanya + alıcı anlık görüntüsü + ilk parti
              ├─ user_blast_run        → uygulama açıkken parti parti ilerlet
              ├─ user_blast_cancel     → durdur (soğuma hakkını yakmaz)
              └─ pg_cron: user_blast_jobs (dakikada 1, ≤3 kampanya × 120 kişi)
                     └─ kullanıcı rolünde send_message + start_direct_conversation
```

Teslimat yeni bir ham `INSERT` yolu yazmaz; normal özel mesajın geçtiği
`start_direct_conversation` + `send_message` RPC'lerini kullanır. Böylece
engelleme kontrolü, günlük mesaj kotası, teslim makbuzu, sohbet güncellemesi ve
`notifications_on_message` ile push kuyruğu aynı tek kaynaktan gelir.

Bunu cron'un da yapabilmesi için `user_blast_drain`, işleyen parti boyunca
`set_config('request.jwt.claims', …)` ile kampanya sahibinin kimliğine geçer
(`auth.uid()` bu claim'i okur). Kampanya sahibi dışı hiçbir kullanıcı kendi
kampanyasını ilerletemez; sahiplik her RPC'de kontrol edilir.

Mola verildiğinde mesaj yinelenmesin diye alıcı başına deterministik bir
istemci kimliği üretilir: `md5(blast_id || ':' || recipient)::uuid` →
`messages.client_id`. Günlük kotaya takılan alıcı `queued` kalır, kota
dolunca aynı satır tekrar denenir ve tek mesaj üretir.

## 3. Dosyalar

- `supabase/migrations/20270314000000_user_message_blast.sql` — üç tablo
  (`user_blasts`, `user_blast_recipients`, `user_blast_templates`), RLS +
  yetki ayarları, 10 RPC, `messages.bulk_send` anahtarı, `user_blast_jobs` cron
  kaydı.
- `app/src/features/bulkMessage/api.ts` — tipli, savunmacı çözümleyiciler ve
  RPC sarmalayıcıları; `user_blast_access` oturum başına önbelleğe alınır.
- `app/src/app/messages/broadcast.tsx` — ilerleme çubuğu, durdur, mesaj
  yaz/kaydet/şablon seç, "Tümüne gönder" onay penceresi.
- `app/src/app/(tabs)/messages.tsx` — "Oto mesaj" hapının yanındaki
  "Toplu mesaj" hapı (sunucu uygunluk cevabı + özellik anahtarı).
- `app/src/features/featureControls/catalog.ts`,
  `admin/src/lib/featureCatalog.ts` — `messages.bulk_send` kaydı.
- `app/src/features/feed/api.ts` — `bulk_send_*` hata ipliklerinin çeviri
  anahtarlarına eşlenmesi.
- `app/src/contexts/AuthContext.tsx` — çıkışta erişim önbelleğinin düşürülmesi.
- `app/src/i18n/en.ts`, `tr.ts` ve 15 locale dosyası — 40 yeni anahtar.

## 4. Ölçü sınırları (neden bu değerler?)

Canlı veride 823 erkek, 153 kadın hesap var. Tek kampanya 1000 kişiyi geçemez;
uygulama açıkken 60'lık, cron dakikada kampanya başına 120'lik parti işler.
Bu, tüm kitaba yayılmayı ~7-8 dakikaya yayar ve push kuyruğuna ani yığın
vurmaz. Ekran, ilerleme olmayan partilerde bekleme süresini 1,2 saniyeden
30 saniyeye katlayarak uzatır; yani kota beklerse RPC yükü kendiliğinden düşer.

## 5. Doğrulama

Göç dosyasının tamamı PGlite üzerinde migration zinciriyle birlikte uygulanıp
`.tmp/star-check/blast-run.mjs` koşusuyla **57 / 57** geçti:

- tablo/indeks/RLS erişim yoklamaları, `messages.bulk_send` ve cron kaydı;
- `authenticated` ve `service_role`'un tablolara ve iç fonksiyonlara
  doğrudan erişiminin reddi;
- erkek, eksik kayıtlı ve uygun kadın hesapların erişim kapısı davranışı;
- kitle listesinin birebir beklenen 5 erkek olduğu (gizli hesap dahil,
  engelleyen ve kapalı hesap hariç);
- şablon ekle/güncelle/sil ve 5 şablon sınırı, boş/bağlantılı/uzun metin
  reddi, erkek `create` reddi;
- günlük kota 2 iken kampanyanın 2 mesajda `paused` olması, kalan 3 alıcının
  `queued` beklemesi, kota açılınca 5'e tamamlanması ve **çift mesaj
  oluşmaması** (`messages` sayımı = 5);
- gizli hesabın mesajı aldığı, iptal sonrası soğuma hakkının yanmadığı,
  3 gün dolmadan ikinci kampanyanın açılmadığı;
- başkasının kampanyasını ileritememe, anlık görüntüden sonra engelleyen
  alıcının `skipped` olması;
- her mesaj için iki tarafın teslim makbuzu ve alıcının push kuyruğu;
- `auth.uid()` yokken (service_role) zamanlayıcının kampanyayı `done` yapması;
- mesajların yalnızca kadın hesap adına yazılmış olması.

Statik kontroller: `npx tsc --noEmit` temiz; `npm run i18n:test` 61/61;
`npm run i18n:verify` yeni anahtarlar açısından temiz (15 dilin her birine 40
çeviri eklendi, kalan 88 eksik anahtar bu işten önce de eksikti). ESLint'te
yalnızca dokunulan dosyalarda önceden var olan `react-hooks/set-state-in-effect`
ihlalleri duruyor, yeni ihlal eklenmedi.

## 6. Canlıya alma durumu

**Veritabanı uygulandı (2026-12-28, onay sonrası).**
`20270314000000_user_message_blast.sql` canlı projeye (PostgreSQL 17.12)
uygulandı ve sonrasinda su durum görüldü:

| Yoklama | Sonuç |
| --- | --- |
| Tablolar | `user_blasts`, `user_blast_recipients`, `user_blast_templates` — üçünde de RLS açık |
| Tablo ACL'i | Yalnızca `postgres=arwdDxtm/postgres`; `authenticated` tabloları doğrudan okuyamıyor |
| Fonksiyonlar | 14 `user_blast_*` fonksiyonu oluştu |
| Yetkiler | `authenticated`: access/state/create/run/cancel/template_* var; drain/jobs/audience yok. `anon`: hiçbiri. `service_role`: jobs var |
| Göç kaydı | `schema_migrations` → `20270314000000 / user_message_blast` |
| Özellik anahtarı | `messages.bulk_send = true` |
| Zamanlayıcı | `cron.job` id 40, `* * * * *`; ilk koşu `succeeded` (0 kampanya, mesaj gitmedi) |
| PostgREST | `user_blast_access` REST'te çözülüyor (anon → 42501), yani şema önbelleği yeniden yüklendi |
| Gerçek hesap dumanı | Uygun bir kadın hesap claim'iyle: `access = true`, `allowed = true`, kitle **836**, `body_max 500`, `template_limit 5`, açık kampanya yok |
| Veri | Üç tabloda da 0 satır — canlıda henüz hiçbir toplu mesaj gönderilmedi |

Canlı ölçeği: son 30 günde aktif **836 erkek**, uygun **156 kadın** hesap.

Uygulama tarafı (hap + ekran) cihaz/OTA derlemeni, yönetici paneli ise web
derlemesini bekliyor; bu yüzden kullanıcılar şu an özelliği göremiyor.


Kapatma düğmesi: `update public.feature_controls set enabled = false where
feature_key = 'messages.bulk_send';` — hap kaybolur, yeni kampanya açılmaz,
açık kampanyalar zamanlayıcı tarafından işlenmeye devam eder (durdurmak için
`user_blast_cancel`).
