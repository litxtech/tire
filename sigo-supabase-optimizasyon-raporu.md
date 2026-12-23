# SİGO — Supabase Altyapı Optimizasyon Raporu

**Proje:** `jcgrzizdcnelaitenczl` (eu-west-2) · PostgreSQL 17.12 · Supabase **Pro** · Compute **Small (2 GB RAM, shared)** · disk limiti 8 GB
**Rapor tarihi:** 23 Aralık 2026
**Yöntem:** Yalnızca salt-okunur ölçüm. Supabase Management API (`/database/query`, `/config/*`, `/database/backups`, `/functions`) üzerinden katalog + `pg_stat_*` okumaları, kod tabanının (`app/`, `admin/`, `sigo-web/`, `cloudflare/`, `supabase/migrations/`) statik analizi ve `EXPLAIN (ANALYZE, BUFFERS)` plan çıkarımı.
**Hiçbir tablo, indeks, fonksiyon, GUC, ayar veya dosya değiştirilmemiştir.** Rapor içindeki SQL'ler referans amaçlıdır, çalıştırılmamıştır.

---

## 0. Net sonuç

**Şu an veritabanı darboğazda değil; 2 GB RAM da darboğaz değil.** Ölçülen pencerede veritabanı toplam **217.6 saniye** CPU/execution süresi harcamış, bu 122 dakikalık sürenin yalnızca **%2.97'si** (tek çekirdek bazında). Veri kümesinin tamamı (70 MB) bellekte, cache hit **%99.964**, sıcak dosya **0**, deadlock **0**, bağlantı kullanımı **17/90**.

**Asıl risk RAM değil, sorgu morfolojisi.** Ölçülen DB süresinin **%44.6'sı tek bir işten** geliyor: Realtime'ın her satır değişiminde her abone için RLS değerlendirmesi yapması. Kalanının büyük kısmı **Discover** listesinden geliyor (`discover_users` + `discover_users_page`), çünkü bu sorgu sayfa başına tüm keşfedilebilir profilleri tarayıp satır başına 3–4 PL/pgSQL fonksiyon çağırıyor — ölçülen **istek başına 4.653 buffer page (~36 MB) ve ~10 ms**. Bu maliyet kullanıcı sayısıyla **doğrusal**, sayfa boyutuyla değil. Bugün 407 keşfedilebilir profille 10 ms olan istek, 20.000 profilde aynı planla ~0.5 saniyeye gider.

**Öncelik sırası:** (1) üç adet anon'a açık `SECURITY DEFINER` fonksiyonu gerçek bir gizlilik/veri enjeksiyonu açığı (bodies'i doğrulandı), (2) `effective_cache_size` değerinin `shared_buffers`'ın altında kalmış olması (192 MB < 512 MB — yanlış hesapsız bir kalıntı), (3) Realtime aboneliklerinin filtreksiz kurulması, (4) Discover'in O(N) yapısı, (5) FK'lerin **135/348'inde** ilk kolon indeksi yok.

**4 GB'a (Medium, $60/ay) geçmek için bugünkü kanıt yok** — %250 zamlı bir geçiş için ölçülen hiçbir kaynağınız doyuma ulaşmadı. Aşağıda (§11.3) geçişi haklı çıkaracak somut, metrik tabanlı eşikleri yazdım; ölçülen her metrik kendi eşiğinin çok altında.

---

## 1. Ölçüm geçerliliği — bunu okumadan sayıları kullanmayın

| Kısıt | Durum | Etkisi |
|---|---|---|
| `pg_stat_statements` reset | 2026-12-22 **20:54:03 UTC**, örneklem **122.1 dk** | Tüm "toplam süre / çağrı sayısı" değerleri ~2 saatlik pencereye ait. **Bir indeksin 0 tarama göstermesi "kullanılmıyor" demek değildir.** |
| Instance restart | Örnekleme anında uptime **1.07 saat** (reset'ten sonra yeniden başlamış) | `pg_stat_wal`, `pg_stat_database` sayaçları daha kısa pencereyi kapsıyor. |
| `pg_stat_statements.track` | `top` (superuser context) | Nested/alt sorgular ayrı satır olarak görünmüyor; Discover'in gerçek maliyeti tablodakinden **daha yüksek**. |
| `log_min_duration_statement` | `-1` (kapalı), context **superuser** | Yavaş sorgu logu tutulmuyor. `current_user = postgres` ama **`rolsuper = false`** → bu GUC **değiştirilemez**. |
| `track_io_timing` | `off`, context **superuser** | Blok okuma süreleri ölçülmüyor; I/O analizini `Buffers:` üzerinden yaptım. |
| Plan doğrulaması | `EXPLAIN (ANALYZE, BUFFERS)` Discover iç sorgusu üzerinde çalıştırıldı | Yalnızca `SELECT`; sonuç küçüktü (66 satır),副作用 yok. |
| Kod statik analizi | 830 fonksiyon adı ↔ istemci/kaynak kod string eşleşmesi | Dinamik `.rpc(fn)` çağrıları (6 adet) nedeniyle "hiç geçmeyen" listesi **temkinli** yorumlanmalı. |

**Sonuç:** Bu rapor "ne olduğu"nu kesin, "ne kadar olduğu"nu **yaklaşık ve geçici** ölçer. Kesin oranlar için en az 7–14 günlük kesintisiz ölçüm gerekir (aşağıda P3'te nasıl yapılacağı var).

---

## 2. Ölçülen anlık tablo

**Küme / ölçek**

| Metrik | Değer |
|---|---|
| Veritabanı boyutu | **70 MB** (data dir 85 MB / 8 GB = %1.06) |
| WAL dizini | 128 MB · replikasyon slotunun tuttuğu WAL: **3.8 kB** |
| WAL üretim hızı | 16.9 MB / 1.07 h ≈ **4.4 kB/s** |
| Public tablo | **186** (RLS açık: **186/186**) |
| Public fonksiyon | **831** — 783 `SECURITY DEFINER` (783'ünde de `search_path` sabit ✅) |
| Non-unique user indeks | **352** / 13 MB — 247'si pencerede 0 tarama (6.2 MB) *(geçici, bkz. §1)* |
| RLS policy | **80** policy / 74 tablo; yalnızca 2 policy `anon` rolüne SELECT veriyor |
| `auth.users` | **500** (anon: **0** · banned: 13 · doğrulanmamış: 21 · son 24 s giriş: **127** · son 7 g: **451** · son 7 g kayıt: **461**) |
| `auth.sessions` / `refresh_tokens` | 476 / 715 (kullanıcı başına 1.43 token) |
| Supabase Storage | `storage.objects` = **0 satır** — medya Supabase'te değil (Cloudflare R2) |
| Realtime publication | `supabase_realtime` = 13 tablo (+ `supabase_realtime_messages_publication` → `realtime.messages`, platform Replay, mükerrer CDC değil) |
| Aktif backend | **17 / 90** (`max_connections`); tamamına yakını platform: realtime 8, PostgREST 2, storage 1, exporter 1, pg_net 1, pg_cron 1 |
| Cache hit | **%99.964** (8,611 read / 24,305,874 hit) |
| Temp file / deadlock | **0 / 0** |
| İşlem | 28,306 commit / 1,834 rollback → **%6.1 rollback oranı** |
| Toplam sorgu | 47,229 statement = **6.45 sorgu/s** · 41.1 M tuple döndü |
| Edge Functions | 3 (`send-user-email` v12, `send-partner-email` v14, `email-unsubscribe` v6) — **üçü de `verify_jwt = false`** |
| pg_cron | 11 aktif job · 7 günde 6,024 başarılı / **118 failed (%1.9)** |
| Vault | 2 secret (kullanılıyor ✅) |
| Backups | Günlük fiziksel yedekler COMPLETED (son: 2026-12-22 21:55) · **PITR kapalı** |

**En büyük / en çok yazılan tablolar (122 dk pencere)**

| Tablo | ≈ satır | Toplam boyut | İndeks sayısı | Pencere içi yazma (ins/upd/del) |
|---|---|---|---|---|
| `visitor_events` | 47,159 | **15 MB** | 4 | 644 / 62 / 0 |
| `realtime.subscription` | 12 | 296 kB | — | **1,198 / 28 / 1,202** |
| `cron.job_run_details` | 5,839 | 2.3 MB | — | 33 / 132 / **1,292** |
| `push_queue` | 1,568 | 2.1 MB | 7 | 91 / 182 / 113 |
| `notifications` | 2,859 | 1.7 MB | 7 | 81 / 63 / 0 |
| `visitor_sessions` | 2,862 | 1.7 MB | 5 | 65 / 313 / 0 |
| `user_presence` | 469 | 152 kB | 2 | 10 / **444** / 0 |
| `message_receipts` | 2,531 | 592 kB | 2 | 56 / 70 / 0 |
| `messages` | 1,328 | 888 kB | 4 | 28 / 0 / 0 |
| `coin_ledger` | 305 | 520 kB | **14** | 7 / 0 / 0 |
| `gift_transactions` | 32 | 224 kB | **12** | 0 |
| `feed_posts` | 31 | 216 kB | **11** | 0 |
| `task_submissions` | 0 | 120 kB | 7 | 0 |
| `withdrawal_requests` | 0 | 112 kB | 6 | 0 |

**Gözlem:** Tablolar küçücük, indeksler şişkin. `coin_ledger` 305 satır için 14 indeks, `feed_posts` 31 satır için 11 indeks taşıyor. Bugünkü maliyeti yok, ama her yazmada 11–14 indeks anahtarı güncelleniyor — veri büyüdükçe yazma amplifikasyonu olarak geri döner.

**PostgreSQL parametreleri (ölçülen gerçek değerler)**

| GUC | Değer | Context | Yorum |
|---|---|---|---|
| `shared_buffers` | **512 MB** | postmaster | 2 GB'ın %25'i — platform standardı, dokunulamaz |
| `effective_cache_size` | **192 MB** | user | ⚠️ `shared_buffers`'tan **küçük** — planlayıcı "önbellekte ne var"ı yanlış biliyor |
| `work_mem` | 5 MB | user | Yeterli (temp file = 0), şimdilik dokunmayın |
| `maintenance_work_mem` | 128 MB | user | İyi |
| `random_page_cost` | 1.1 | user | İyi (SSD'ye uygun) |
| `effective_io_concurrency` | 200 | user | Shared NVMe için yüksek sayılmaz, sorun değil |
| `jit` | off | user | Küçük sorgular için doğru |
| `statement_timeout` | **120 s** | user | ⚠️ Paylaşımlı 2 GB için çok yüksek |
| `idle_in_transaction_session_timeout` | 60 s | user | İyi |
| `idle_session_timeout` | 0 (kapalı) | user | Boştaki bağlantı slotu limiti yok |
| `autovacuum` / `naptime` / `max_workers` | on / 60 s / 3 | sighup / postmaster | Global varsayılan; **hiçbir tabloda custom reloptions yok** |
| `log_min_duration_statement` | -1 | **superuser** | Değiştirilemez (rolsuper=false) |
| `log_lock_waits` | on | superuser | Zaten açık ✅ |
| `wal_compression` | zstd | superuser | Zaten açık ✅ |
| `log_statement` | ddl | superuser | DDL denetimi var ✅ |
| `cron.max_running_jobs` / `use_background_workers` | 32 / **off** | **postmaster** | Cron işleri **istemci bağlantısı** tüketiyor; değiştirilemez |
| `max_slot_wal_keep_size` | 2 GB | postmaster | Slot taşması koruması var |

---

## 3. Soru 1 — Veritabanını en çok kullanan tablolar, RPC'ler ve sorgular

Ölçülen toplam 217.6 sn DB süresinin **%60'ı** aşağıdaki 10 sorgu şablonundan geliyor (`pg_stat_statements`, 122 dk):

| # | Sorgu / RPC | Çağrı | Toplam | Ort. | Std | Dönen satır | Süre payı |
|---|---|---|---|---|---|---|---|
| 1 | **Realtime WAL decode + RLS değerlendirme** (`SELECT wal->>$5 as type …`) | 10,851 | **97.0 s** | 8.94 ms | **141.8** | 11,016 | **%44.6** |
| 2 | `discover_users(...)` (offset'lu varyant) | 134 | 6.48 s | 48.37 ms | 85.1 | 134 | %3.0 |
| 3 | `discover_users_page(...)` (cursor'lı liste) | 204 | 6.31 s | 30.92 ms | 98.0 | 204 | %2.9 |
| 4 | `publication-candidates` (Realtime'ın tablo keşfi) | 885 | 4.59 s | 5.19 ms | 24.8 | 885 | %2.1 |
| 5 | `get_my_vip_status()` | 179 | 3.56 s | 19.89 ms | 89.2 | 179 | %1.6 |
| 6 | `unread_badge_total()` | 232 | 3.32 s | 14.32 ms | 54.9 | 232 | %1.5 |
| 7 | `discover_users(...)` (2. plan varyantı) | 66 | 2.89 s | 43.73 ms | 77.1 | 66 | %1.3 |
| 8 | `get_messages_page(...)` | 102 | 2.79 s | 27.33 ms | **156.4** | 102 | %1.3 |
| 9 | `INSERT INTO auth.users` (signup zinciri) | 9 | 2.59 s | **287.6 ms** | 109.6 | 9 | %1.2 |
| 10 | `finance_cron_daily_closure()` | 2 | 1.21 s | **602.3 ms** | 74.8 | 2 | %0.6 |

Devamı: `set_config(search_path/role)` paketi **8,055 çağrı / 1.22 s** (GoTrue + PostgREST istek öni, zararsız) · `touch_presence` 220 / 1.12 s · `visitor_events` INSERT 388 / 1.05 s · `get_avatar_frame_store` 72 / 1.63 s · `admin` panel sorguları (72–113 çağrı, 1.3–1.6 s).

**Tablo bazında erişim yoğunluğu** (`pg_stat_*`, aynı pencere)

- İndeks taraması liderleri: `user_presence_pkey` **100,640** · `profiles_pkey` 10,229 · `conversation_participants_pkey` 7,155 · `messages_conversation_created_idx` 6,284 · `calls_callee_active_idx` **5,793** · `notifications_user_unread_idx` 984.
- Sıralı tarama (seq scan) üretenler: `visitor_events` 0, `user_presence` 8, `visitor_sessions` 11, `calls` 10, `coin_ledger` 126, `vip_products`/`vip_entitlements`/`vip_prices` 0 — yani **seq scan'ler küçük tablolarda ve zararsız**. Asıl `vip_subscriptions` seq-scan dalgası, indeks eksikliğinden değil, **satır başına `vip_active_for()` çağırılmasından** (9 fonksiyon içinde) kaynaklanıyor; tablo 2 satır olduğu için şu an bedava.
- `calls_room_name_key` (56 kB), `calls_caller_active_idx`, `profiles_discoverable_idx`, `profiles_country_code_idx`, `profiles_gender_idx` → pencere boyunca **0 tarama**.

**Kod ↔ veritabanı eşleşmesi:** 831 tanımlı fonksiyonun istemci tarafından çağrılan adı **176**. Yani REST yüzeyinin çok azı kullanılıyor; anon'a açık 324 fonksiyonun **84'ü kod tabanında hiç geçmiyor** (tetikleyici/iç yardımcılar: `set_updated_at`, `rls_auto_enable`, `is_admin`, `prevent_financial_mutation`, `sync_admin_member_from_profile`, `vip_grace_until`, `audit_*`, `handle_earning_notification` …).

---

## 4. Soru 2 — Yavaş veya gereksiz kaynak tüketen sorgular

### 4.1 Realtime RLS/decode — ölçülen en büyük tek kalem (%44.6)
`SELECT wal->>$5 as type, …` şablonu 10,851 kez çalışmış, ort. 8.94 ms ama **std 141.8 ms** → arada çok pahalı değerlendirmeler var. Yayınlanan tablolarda ölçülen ~485 satır değişikliğe karşılık 10,851 çalıştırma = **satır başına ~22 değerlendirme**. Çağrılan RLS ifadeleri (`messages_select_participant`, `account_is_hidden`, `i_am_blocked_by`, `conversation_has_hidden_participant`) `SECURITY DEFINER` fonksiyonlar olduğu için her değerlendirme ek sorgu açıyor. Bu, **abone sayısı × yazma sayısı** ile çarpan bir maliyet.

### 4.2 Discover — EXPLAIN ile doğrulanmış O(N) plan
`discover_users_page` gövdesini gerçek bir viewer UUID ile `EXPLAIN (ANALYZE, BUFFERS)` çalıştırdım:

```
Limit  (actual time=9.474..9.699 rows=20 loops=1)   Buffers: shared hit=4653
  Sort Method: top-N heapsort  Memory: 33kB
    Nested Loop Anti Join  (actual time=1.293..6.496 rows=391 loops=1)
      Seq Scan on profiles p  (actual time=0.022..0.273 rows=407 loops=1)   Filter ile 93 satır elendi
      Hash Anti Join → Seq Scan on admin_members (3 satır)
      Index Scan user_presence_pkey      loops=404
      Index Scan profiles_private_pkey   loops=392
      Index Scan age_verifications_pkey  loops=392
      Index Scan feed_media_pkey         loops=392
      Index Scan feed_posts_pkey         loops=392
      Bitmap Heap Scan on blocks b       loops=391
Planning Time: 11.071 ms
Execution Time: 10.208 ms
```

**Okunan şey:** 407 keşfedilebilir profil için **392 nested-loop turu**, her turda 5 indeks erişimi + **satır başına ~5 PL/pgSQL çağrısı** (`vip_active_for` ×2, `vip_entitled`, `discovery_gender` ×2) → **istek başına 4,653 sayfa erişimi (~36 MB) ve ~10 ms**. `limit 20` sonuca etki etmiyor, çünkü tüm adaylar skorlanıp **sort** ediliyor. Ayrıca `gender` filtresi CTE'nin **dışında**: 392 satır skorlanıyor, sonra ~196'ı atılıyor.

**Kapasite anlamı (doğrusal dışa vurum, etiketli varsayım):** plan morfolojisi değişmediği sürece maliyet = toplam keşfedilebilir profil sayısı. 5,000 profilde ~120 ms, 20,000 profilde ~480 ms ve istek başına ~235,000 sayfa erişimi. 10 istek/s bu değerde bir çekirdeği aşar. **Bu, projenin bir numaralı ölçek riskidir.**

### 4.3 `INSERT INTO auth.users` — ortalama 288 ms
Signup başına ölçülen 288 ms, 9 kayıtla. Nedeni: GoTrue iç yazımı + `handle_new_user` tetikleyicisinin `profiles`/`profiles_private`/onboarding/outbox zinciri. Kampanya döneminden gelen 461 yeni kullanıcı için sorun değil, ama ani akışta (ör. 50 eşzamanlı signup) bu zincir kuyruk oluşturur.

### 4.4 Gereksiz (ölçüme göre silinebilir) sorgular

| Sorgu | Ölçülen | Gereksiz olma nedeni |
|---|---|---|
| `get_my_vip_status()` — 179 çağrı / 3.56 s | 19.9 ms | VIP durumu oturumda nadiren değişiyor; her ekran açılışında sorgulanıyor. İstemci önbelleği + Realtime invalidation ile **~%90'ı kaldırılabilir**. |
| `unread_badge_total()` — 232 çağrı / 3.32 s | 14.3 ms | Rozet zaten Realtime INSERT ile artırılıyor; **UPDATE/DELETE'te sunucudan tam sayı çekiliyor** (`scheduleRefresh`) → okundu işaretlemek ekstra 2 sorgu üretiyor. Optimum: yerel azaltma + periyodik (ör. 60 s) düzeltme. |
| `get_messages_page()` — 102 çağrı / 2.79 s, std 156 | 27.3 ms | Sohbet ekranında **hem Realtime aboneliği hem 30 sn'lik poll** var (`useChat.ts:544`). Poll, Realtime'ı yedeklemek için duruyor; arka plan/öngörülen durum ayrımı yapılmadığından açık sohbete her 30 sn'de bir tam sayfa istemi atıyor. |
| `user_email_dispatch_scheduled()` — pg_cron her 2 dk | 7 günde 2,486 koşum | Her koşumda `user_email_outbox` COUNT + `email_unsubscribes` NOT EXISTS; iş çoğu turda **0 due** dönüyor, sonra yine de Edge Function'a `pg_net` ile HTTP çıkış-giriş yapılıyor. Ölçülen: `net.http_request_queue` 103 ins/103 del, dead %97.2. |
| `publication-candidates` — 885 çağrı | 5.19 ms | Her yeni Realtime aboneliğinde 13 tablonun katalog taraması. Çağrı sayısı `realtime.subscription` churn'üyle (1,198) doğru orantılı → abonelik yenilenmesini azaltınca kendiliğinden düşer. |
| `visitor_events` — INSERT 388 + UPDATE 62 + SELECT 139 | 2.7 ms | Web analitiği; makul. **Ama bu tablo için hiçbir retention/iş yok** → 47,159 satır / 15 MB ve tek başına en büyük tablo. |

### 4.5 Kuyruk/işlem sağlığı
Örnekleme anında **3+ saniyelik aktif sorgu ve `idle in transaction` backend yoktu**. %6.1 rollback oranı, `on conflict`/benzersizlik ihlali ve `raise 'forbidden'` akışlarından geliyor (hata ile biten işlem); fonksiyonel sorun değil ama ölçülmeye değer.

---

## 5. Soru 3 — Eksik indeksler ve eklenmesi gerekenler

### 5.1 Doğrulanmış bulgu: FK'lerin 135/348'inde ilk kolon indeksi yok
Katalogdan (`pg_constraint.contype='f'`, `int2vector` 0-tabanlı dizge doğru işlenerek) hesaplandı: **348 foreign key'in 135'i**, Referans edilen kayıt silinirken/güncellenirken **tablo tam taraması** gerektiriyor. Bugün tablolar küçük, sorun görünmüyor; **asıl maliyet hesap silme (KVKK/GDPR erasure) ve `CASCADE` yollarında** çıkar.

Sıcak/para tablolarında doğrulananlar (51 kayıt içinde en kritik olanlar):

| Tablo. Kolon | ON DELETE | ≈ satır | Neden önemli |
|---|---|---|---|
| `notifications.actor_id` | SET NULL | 2,859 | Kullanıcı silinince tüm `notifications` taranır; en yüksek hacimli bildirim tablosu |
| `messages.reply_to_id` | SET NULL | 1,328 | Mesaj silme/sohbet temizlemede tam tarama |
| `message_reactions.user_id` | **CASCADE** | — | Silmede reaksiyon taraması; CASCADE + indeks yok = kilit süresi uzar |
| `gift_broadcasts.sender_id` / `recipient_id` | **CASCADE** ×2 | 0 | Yayınlanınca hacmi büyük olacak tablo; iki CASCADE FK |
| `calls.call_charge_id` | RESTRICT | 423 | Ücretli çağrı kaydı; RESTRICT kontrolü her silmede tarar |
| `star_rewards.post_id`, `star_weekly_results.post_id`, `star_reward_transactions.user_id` | **CASCADE** ×3 | 0 | SIGO STAR Contest açılınca büyeyecek tablo |
| `task_appeals.task_id` | **CASCADE** | 0 | Task-earn akışı |
| `conversations.created_by`, `invites.reviewed_by`, `invites.click_id` | SET NULL | 629 / — | Admin moderasyon işlemleri |
| `payments.package_id`, `withdrawal_events.user_id`/`actor_id`, `withdrawal_requests.payout_method_id` | RESTRICT | 51 / 0 | Ödeme bütünlüğü kontrolleri |
| `agency_commission_ledger.approved_by`/`exchange_rate_id`/`reversal_of_id`/`membership_id` | SET NULL ×4 | 0 | Kazanç defteri |
| `visitor_daily_firsts.first_session_id` | SET NULL | 50 | Analitik tablo, silme zinciri |
| `support_ticket_messages.author_id`, `support_channels.updated_by`, `reports.handled_by`, `commission_*.created_by`, `task_*.resolved_by` | SET NULL | 0 | Admin kuyrukları |

**Eklenmesi önerilen DDL (ÇALIŞTIRILMADI — onay bekliyor):**

```sql
-- Öncelik A: sıcak + CASCADE/RESTRICT FK'ler (hepsi CONCURRENTLY, tablo kilitlemez)
create index concurrently if not exists notifications_actor_id_idx        on public.notifications (actor_id);
create index concurrently if not exists messages_reply_to_idx             on public.messages (reply_to_id);
create index concurrently if not exists message_reactions_user_id_idx     on public.message_reactions (user_id);
create index concurrently if not exists gift_broadcasts_sender_id_idx     on public.gift_broadcasts (sender_id);
create index concurrently if not exists gift_broadcasts_recipient_id_idx  on public.gift_broadcasts (recipient_id);
create index concurrently if not exists calls_call_charge_id_idx          on public.calls (call_charge_id);
create index concurrently if not exists conversations_created_by_idx      on public.conversations (created_by);
create index concurrently if not exists visitor_daily_firsts_session_idx  on public.visitor_daily_firsts (first_session_id);

-- Öncelik B: hesap silme / moderasyon yolları
create index concurrently if not exists star_rewards_post_id_idx          on public.star_rewards (post_id);
create index concurrently if not exists star_weekly_results_post_id_idx   on public.star_weekly_results (post_id);
create index concurrently if not exists task_appeals_task_id_idx          on public.task_appeals (task_id);
create index concurrently if not exists withdrawals_events_user_idx       on public.withdrawal_events (user_id);
create index concurrently if not exists payments_package_id_idx           on public.payments (package_id);
create index concurrently if not exists reports_handled_by_idx            on public.reports (handled_by);
create index concurrently if not exists support_ticket_messages_author_idx on public.support_ticket_messages (author_id);
```

**Fayda:** Silme/RESTRICT yollarını O(N) → O(log N); erasure işlemlerinin kilit süresini kısaltır.
**Risk:** Düşük. `CREATE INDEX CONCURRENTLY` transaction içinde çalışamaz (migration'da `-- supabase: disable transaction` gerekir); başarısız olursa "INVALID" indeks bırakır, yeniden kurulması gerekir. Her yeni indeks her INSERT'i biraz yavaşlatır (bugünkü hacimde ölçülemez düzeyde).

### 5.2 Arama (search) için indeks gerçekten eksik ve türü yanlış
`discover_users*` içindeki arama dalı:

```sql
p.username_lower like '%' || q || '%'  or  lower(coalesce(p.first_name,'')) like '%…%'  …
```

Önde `%` olduğu için **btree kullanılamaz**; `profiles` tam taranır. Kurulumlu uzantılarda **`pg_trgm` yok** (kullanılabilir: 1.6). Ayrıca `profiles_username_lower_pattern_idx` yalnızca **önek** aramayı (`abc%`) indeksler.

```sql
-- ÇALIŞTIRILMADI
create extension if not exists pg_trgm;
create index concurrently if not exists profiles_username_trgm_idx
  on public.profiles using gin (username_lower gin_trgm_ops);
create index concurrently if not exists profiles_fullname_trgm_idx
  on public.profiles using gin ((coalesce(first_name,'') || ' ' || coalesce(last_name,'')) gin_trgm_ops);
create index concurrently if not exists profiles_bio_trgm_idx
  on public.profiles using gin (coalesce(bio,'') gin_trgm_ops);
```

**Fayda:** Aramalı Discover'da tam taramayı kaldırır; sonuç doğruluğu aynı kalır.
**Risk:** GIN + trigram, `profiles` üzerindeki her UPDATE'i pahalılaştırır (profiller çok güncelleniyor: 135 UPDATE/122 dk `auth.users` zinciri + profil düzenlemeler). Boyut artar. Düşük eşikli (`gin_fuzzy_search_limit`) ayarlanmazsa kısa sorgular (2–3 harf) gereksiz çok satır döndürür. **Öneri: önce `first/last/username` için birleştirilmiş tek GIN yeterli; `bio`yu ölçmeden eklemeyin.**

### 5.3 Eksik olan indeks değil, mimari — Discover için asıl çözüm
Yukarıdaki FK/trgm indeksleri Discover listesinin O(N) maliyetini **çözmez**, çünkü sorun `ORDER BY sort_score`'ın satır başına fonksiyon hesabına bağlı olması. Kalıcı çözüm, skor girdilerini **kalıcı kolonlara** indirmek:

```sql
-- TASARIM (ÇALIŞTIRILMADI) — keşif sıralamasını indekslenebilir hâle getirir
alter table public.profiles add column if not exists discover_online boolean;
alter table public.profiles add column if not exists discover_last_seen_at timestamptz;
alter table public.profiles add column if not exists discover_is_vip boolean;
alter table public.profiles add column if not exists discover_has_avatar boolean;
alter table public.profiles add column if not exists discover_score double precision;
-- user_presence / vip_subscriptions tetikleyicileriyle + 5 dk'lık cron ile yenilenir
create index concurrently if not exists profiles_discover_rank_idx
  on public.profiles (discover_has_avatar desc nulls last, discover_online desc,
                      discover_score asc, created_at desc, id)
  where discoverable;
```

**Fayda:** İstek maliyetini O(toplam profil) → O(sayfa) civarına çeker; ölçülen 4,653 sayfa/istek birkaç düzineye düşer. Projenin en yüksek getirisi.
**Risk:** Orta-yüksek. Skor artık "anlık" değil (canlılık 2 dakikalık pencere, VIP süresi dolunca gecikmeli yansır) → `vip_settings.visibility_boost_percent` değişince toplu yenileme gerekir; yazma yolu kalabalıklaşır (`user_presence` her 60 sn'de bir yazıyor → o tetikleyici zaten var, ama profil tablosuna dokunmak `profiles_pkey` üzerinden okuyan 10,229 taramayı etkilemez, indeks boyutu büyür). Kod tarafında `discover_users*` fonksiyonlarının yeniden yazılması ve eski istemcilerle uyum (cursor `sort_version`) gerekir. **Kademeli yapılmalı: önce gender filtresini CTE içine almak (bedava yarı kazanç), sonra kalıcı kolonlar.**

### 5.4 İndeks dışı ama aynı aileden: eksik otomatik bakım
`pg_class.reloptions` sorgusu gösterdi ki **hiçbir public tabloda custom autovacuum/storage parametresi yok** (yalnızca 3 view'da `security_invoker=false`). Ölü satır oranları:

| Tablo | Ölü satır | Dead % | Son autovacuum |
|---|---|---|---|
| `visitor_sessions` | — | **%83.1** | hiç (pencerede) |
| `realtime.subscription` | — | **%79.7** | 12-22 22:45 |
| `notifications` | — | **%45.0** | **hiç** |
| `cron.job_run_details` | 1,335 | %17.9 | 12-22 22:45 |
| `net.http_request_queue` | — | **%97.2** | platform |
| `messages`, `coin_ledger`, `conversation_participants`, `finance_events` | düşük | — | **hiç çalışmamış** |

```sql
-- ÇALIŞTIRILMADI — churn yüksek tablolar için hedefli autovacuum
alter table public.visitor_sessions     set (autovacuum_analyze_scale_factor = 0.02, autovacuum_vacuum_scale_factor = 0.05);
alter table public.notifications        set (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.02);
alter table public.user_presence        set (autovacuum_vacuum_scale_factor = 0.05);
alter table public.push_queue           set (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.02);
alter table public.finance_events       set (autovacuum_analyze_scale_factor = 0.02);
```

**Fayda:** Planlayıcı istatistikleri taze kalır (`last_autoanalyze` boş tablolar var), seq scan/yanlış join tahmini riski azalır, şişme büyümeyi yavaşlatır.
**Risk:** Düşük; autovacuum işçisi 3 ile sınırlı olduğundan aşırı agresif ayar I/O yer. Yalnızca churn tablolarına uygulanmalı.

### 5.5 Veri saklama (retention) indeksten daha acil
`visitor_events` 15 MB ile en büyük tablo ve **hiçbir temizleme işi yok**. Ölçülen üretim hızı: 644 satır/122 dk ≈ **7,600 satır/gün ≈ 2.5 MB/gün**. Bu hızda 8 GB'lık Pro diski tek başına bu tablo doldurur. `pg_partman` 5.3.1 kurulu-değil ama **kullanılabilir**; veya basit bir pg_cron `DELETE … created_at < now() - interval '180 days'` yeterli. (Aynı şey `cron.job_run_details` için artık geçerli — purge düzeltildi.)

---

## 6. Soru 4 — Gereksiz ve mükerrer indeksler

### 6.1 Tanım düzeyinde kanıtlanmış mükerrerler (8 adet — güvenli düşürme listesi)
`pg_get_indexdef` çıktıları tek tek karşılaştırıldı; **kolon listesi + partial predicate** birlikte değerlendirildi:

| Düşürülecek | Yerini bırakan | Kanıt | Boyut | Pencere taraması |
|---|---|---|---|---|
| `feed_media_post_idx` | `feed_media_post_id_position_key` (UNIQUE, aynı kolonlar) | tanımlar birebir aynı | 16 kB | 1,443 ⚠️ |
| `payment_routes_method_idx` | `payment_routes_method_priority_key` (UNIQUE) | birebir aynı | 16 kB | 0 |
| `legal_policy_translations_policy_idx` | `legal_policy_translations_pkey` (policy_id, locale) | birebir aynı | 16 kB | 37 ⚠️ |
| `finance_daily_closures_date_idx` | `finance_daily_closures_pkey` (summary_date) | aynı tek kolon | 16 kB | 3 ⚠️ |
| `feed_posts_public_active_idx` | `feed_posts_created_idx` | predicate **kapsanıyor**: `status='visible' AND archived_at IS NULL` ⊂ `status='visible'` | 16 kB | 0 |
| `feed_posts_review_safe_idx` | `feed_posts_created_idx` | `status='visible' AND archived_at IS NULL AND review_safe` ⊂ `status='visible'` | 16 kB | 0 |
| `withdrawal_requests_user_requested_idx` | `withdrawal_requests_user_idx` | partial ⊂ tam indeks, aynı kolonlar | 16 kB | 0 |
| `withdrawal_requests_status_requested_idx` | `withdrawal_requests_status_idx` | partial ⊂ tam indeks | 16 kB | 0 |

⚠️ = aynı şemaya sahip **diğer** indeks tarama alıp bu 0 almış. Bu, planlayıcının eşit maliyetli iki indeks arasında **keyfi** seçim yaptığını gösterir; tek başına "kullanılmıyor" kanıtı sayılmaz. Düşürme öncesi `EXPLAIN` ile hangi indeksin seçildiği doğrulanmalı.

```sql
-- ÇALIŞTIRILMADI — doğrulandıktan sonra tek tek
drop index concurrently if not exists public.payment_routes_method_idx;
drop index concurrently if not exists public.legal_policy_translations_policy_idx;
drop index concurrently if not exists public.finance_daily_closures_date_idx;
drop index concurrently if not exists public.feed_media_post_idx;
drop index concurrently if not exists public.feed_posts_public_active_idx;
drop index concurrently if not exists public.feed_posts_review_safe_idx;
drop index concurrently if not exists public.withdrawal_requests_user_requested_idx;
drop index concurrently if not exists public.withdrawal_requests_status_requested_idx;
```

**Fayda:** ~128 kB yer (bugün önemsiz) ama asıl kazanç **yazma amplifikasyonu**: `feed_posts` 11 indeksle 31 satır, her INSERT'te 8 gereksiz anahtar güncellemesi elenebilir.
**Risk:** Düşük-orta. `DROP INDEX CONCURRENTLY` tabloyu kilitlemez ama uzun süren işlemleri bekler. **UNIQUE kısıtlarını asla düşürmeyin** (biri `notifications` çift UNIQUE'li — aşağıda).

### 6.2 Mükerrer **görünen ama olmayan**lar (otomatik dedektörün yanıldığı yer — silmeyin)
Kolon listesi aynı, **partial predicate farklı** olduğu için davranışsal olarak gerekli:

- `push_queue_due_idx` (`WHERE status='queued'`) ≠ `push_queue_sending_idx` (`WHERE status='sending'`)
- `push_queue_queued_created_idx` ≠ `push_queue_terminal_created_idx`
- `user_email_outbox_welcome_user_idx` (`kind='welcome'`) ≠ `user_email_outbox_account_deleted_user_idx` — **ikisi de UNIQUE**, farklı iş akışları
- `notifications_like_uidx` / `notifications_message_uidx` / `notifications_task_dedupe_uidx` — üçü de `(user_id, entity_id, actor_id)` ama `kind` predicate'i farklı; **bildirim tekilleştirme mantığına bağlı**, silmek duplicate bildirim üretir
- `profiles_username_lower_key` (UNIQUE, eşitlik) vs `profiles_username_lower_pattern_idx` (`text_pattern_ops`, `LIKE abc%`) — farklı opclass; ikincisi olmadan önek arama seq scan'e döner
- `calls_room_name_key` 0 tarama — **UNIQUE bütünlük kısıtı**, LiveKit odası çakışmasını engelliyor; dokunmayın

### 6.3 Sıfır taramalı 247 indeks (6.2 MB) — henüz karar vermeyin
`pg_stat_user_indexes` (yalnızca non-unique, public): **247 / 352 indeks** pencere boyunca hiç taranmamış, toplam 6.2 MB. §1'deki pencere kısıtı ve §6.1'deki "eşit maliyet" anomalisi nedeniyle bunların büyük kısmı **gerçekten kullanılıyor olabilir** (ör. `admin_*` rapor sorguları, KYC, agency ekranları — hepsi bu 122 dakikada açılmamış olabilir).

**Öneri:** Bu listeyi karar listesi değil, **izleme listesi** olarak tutun: `pg_stat_user_indexes` sayaçlarını sıfırlamadan 14 gün bekleyin (`SELECT pg_stat_reset()` yapmayın — bütün ölçüm geçmişini siler), sonra yalnızca hâlâ 0 olanları ve tahmini-gereksiz olanları düşün.

### 6.4 Yazma amplifikasyonu envanteri (ölçülen, düşündürücü)
`coin_ledger` 305 satıra **14 indeks**, `gift_transactions` 32 satıra **12**, `feed_posts` 31 satıra **11**, `user_email_outbox` 529 satıra **10**, `payments` 51 satıra **9**, `agency_commission_ledger` 0 satıra **9**. Coin defteri ve kazanç defteri append-only olduğu için bu indeksler zamanla anlam kazanır; **ama henüz veri yokken bile her satır 9–14 yazma demektir.** Yeni tablo tasarımında "önce sorgu, sonra indeks" kuralını uygulamak gerekir.

---

## 7. Soru 5 — Connection pooling ve bağlantı yönetimi

### 7.1 Ölçülen yapılandırma

| Katman | Ayar |
|---|---|
| Havuzcu (Supavisor/pgbouncer) | **transaction mode**, port **6543**, `aws-0-eu-west-2.pooler.supabase.com` |
| `query_wait_timeout` | **80 s** |
| `server_idle_timeout` / `server_lifetime` | 600 s / 3600 s |
| `reserve_pool_size` | 1 |
| `default_pool_size` / `max_client_conn` | `null` → Small planı varsayılanı (15 sunucu / 400 istemci) |
| `max_connections` | 90 (platform) |
| Aktif backend | **17** → %19 kullanım; `idle in transaction` yok; `idle_session_timeout` kapalı |

**İstemci tarafı (kod tabanından doğrulandı):** `app/.env`, `admin/.env`, `sigo-web/client/.env.local`, `cloudflare/wrangler.toml`, `sigo-web/wrangler.sigo.toml`, `admin/wrangler.admin.toml` — **tümü** `https://jcgrzizdcnelaitenczl.supabase.co` (REST/Kong). Hiçbir bileşen 5432 veya 6543'e doğrudan TCP ile bağlanmıyor.

### 7.2 Bu doğru mu? — Evet, ve nedeni önemli
Supabase-js + PostgREST zinciri **RLS'i çalıştıran tek doğru yoldur**; anon/service key ayrımı uygulama içinde yapılıyor. Pooler'a (6543) geçmek bu mimaride **gerekmez** ve transaction-mode tuzağı taşır: `SET`/`set_config` kalıcılığı, prepared statement'lar, `LISTEN/NOTIFY`, advisory lock ve `auth.uid()`-bağımlı oturum ayarları yanlış davranabilir. Kodda `set_config('request.jwt.claims', …)` gibi el ile oturum kurulumu yok (ölçülen 8,055 `set_config` satırı PostgREST/GoTrue'nin kendi isteği öncesi kurulumu — transaction-mode ile uyumlu).

### 7.3 Yapılması gerekenler

| # | Öneri | Fayda | Risk |
|---|---|---|---|
| 1 | **Roll `postgres` ve `anon`/`authenticated` için connection limit tanımla** (`alter role postgres connection limit 10`) | Bugün sınır yok: bir shell/script 90 slotun tamamını tüketirse PostgREST ve Realtime bağlanamaz (kesinti). Limit, "kendi kendine DoS"u engeller. | Düşük; Dashboard SQL editörü bazında 10 yeter. Yanlışlıkla app rollerine düşük limit verirseniz **hizmet kesilir** — app rollerine dokunmayın. |
| 2 | **`idle_session_timeout = 300000` (5 dk), sadece `postgres` rolüne** | Terk edilen yönetim bağlantıları slotu tutmasın. | Düşük. `authenticator`'a uygulamayın: PostgREST havuzu sürekli bağlantı tutar, boş sayıp kapatır ve her istekte yeniden bağlanır. |
| 3 | **`statement_timeout` 120 s → 30 s** (app rolleri: `authenticated`/`anon`), `discover_users*` gibi bilinen uzun sorgular için fonksiyon bazında istisna | 2 GB paylaşımlı CPU'da 120 sn'lik bir sorgu diğer tüm kullanıcıları bekletir. Kötü bir migration/rapor sorgusunun etkisini sınırlar. | Orta: `finance_cron_daily_closure` ölçülen 602 ms, ama **büyüdüğünde** 30 sn'ye takılabilir → cron/service rollerinde timeout'u ayrı tutun (ör. 120 s). |
| 4 | **Gelecekteki doğrudan SQL entegrasyonları (Worker raporları, dış ETL) için 6543 transaction-mode kullanın, 5432 değil** | Small planda 90 direkt slot yerine 400 istemci / 15 sunucu havuzu; slot tükenmesi riski ortadan kalkar. | Transaction-mode kısıtları (§7.2); ayrıca **service-role ile doğrudan SQL = RLS baypas** → yalnızca sunucu tarafında ve yalnızca `service_role`'la. |
| 5 | **Havuzcu kullanılmıyor ama açık duruyor — bilinçli bırakın** | Dashboard "Connection pooling" sayfası kapalıysa Supavisor metrics'i de gelmez; açık kalması ölçüm için bedava. | Yok. |

**Ölçülen uyarı eşiği:** 400 istemci limitine yaklaşmak veya `query_wait_timeout` (80 s) beklemeleri. Şu an istemci tarafında havuzcu kullanılmadığı için bu sayaçlar anlamsız; asıl izlenmesi gereken **backend sayısı (17/90)** ve PostgREST'in connection errors logları.

---

## 8. Soru 6 — Realtime, Auth, Storage ve Edge Functions kullanımı

### 8.1 Realtime — sistemin en pahalı bileşeni, iki ayrı maliyet merkezi

**(a) Filtreksiz abonelikler (kodda doğrulandı).** `app/src` içindeki 25 `postgres_changes` bağlama noktasından yalnızca **ikisi** (`CallContext.tsx:740,745` — `calls` için `caller_id=eq.{uid}` / `callee_id=eq.{uid}`) sunucu tarafı filtre taşıyor. Geri kalanları RLS'e ve istemci kontrolüne güveniyor:

| Yer | Tablo | Filtre |
|---|---|---|
| `features/notifications/NotificationsProvider.tsx:91-132` | `notifications` (INSERT/UPDATE/DELETE) + `messages` (`*`) + `conversation_participants` (UPDATE) | ❌ yok — 5 handler tek kanalda |
| `app/notifications.tsx:252,261` | `notifications` (INSERT/UPDATE) | ❌ yok |
| `features/support/unread.ts:69` | `notifications` (`*`) | ❌ yok |
| `features/messages/useConversations.ts:187` | `messages` (`*`) | ❌ yok |
| `features/messages/useChat.ts:240-280` | sohbet kanalı (6 handler) | ❌ yok |
| `features/gifts/broadcasts.ts:79` | `gift_broadcasts` | ❌ yok |
| `features/friends/api.ts:90` | `friendships` (`*`) | ❌ yok |
| `features/featureControls/index.tsx:105` | `feature_controls` (`*`) | ❌ yok |
| `features/support/SupportChannelsProvider.tsx:112` | `support_channels` (`*`) | ❌ yok |
| `app/admin/earnings.tsx:178,188`, `features/admin/financeCenter/LiveTab.tsx:108` | `earnings_wallets`, `finance_events` | ❌ yok |

Filtresiz abonelik = her satır değişiminde **RLS ifadesinin o abonelik için ayrıca değerlendirilmesi**. 10.851 decode çalıştırması bu yüzden. Ölçülen: her oturum açma/kanal yeniden kurulumu `realtime.subscription`'a satır ekleyip siliyor → **1,198 ek / 1,202 sil**, hâlâ yalnızca **12 aktif satır**. Yani gerçek bir "abone birikmesi" değil, **yeniden bağlanma kasırgası** (churn). Bu, doğrudan `publication-candidates` çağrılarını (885) ve slot yeniden kurulumlarını tetikliyor.

**Öneriler:**

1. `notifications` aboneliklerine `filter: user_id=eq.{uid}` ekleyin (3 ayrı yerde tekilleştirin; aynı tabloya 4 bağımsız abonelik gereksiz). **Fayda:** RLS değerlendirmesi satır×abone çarpanını düşürür; ölçülen %44.6'lık kalemin en büyük parçası. **Risk:** Düşük — `user_id` kolonu equality filtreyle uyumlu; tek dikkat: `filter` + RLS birlikte çalışır, filtre yanlışsa bildirim düşer (test edin).
2. `messages` aboneliğini `NotificationsProvider`'dan **kaldırın**: orada tek işi `scheduleRefresh()` çağırmak, o işi zaten `notifications` INSERT yapıyor. **Fayda:** Kullanıcı başına bir masaüstü-tamamı aboneliği silinir. **Risk:** Düşük; mesaj-ama-bildirimi-olmayan akış (sessiz sohbet) rozeti geç güncellenir → `unread` sayacı zaten 60 sn'de bir düzeltilmeli (bkz. §4.4).
3. Kanal sayısını azaltın: her ekran `supabase.channel(...)` kuruyor; `useChat` hub yaklaşımı (hatıra: Supabase realtime-js kanal yeniden kullanımı çökmesi) uygulandı ama **kanal yeniden kurulumları sürüyor**. `realtime.subscription` INSERT/DELETE hızı, oturum başına 1 kalıcı kanal + olay yönlendirme ile düşürülebilir. **Fayda:** hem DB süresi hem `publication-candidates` (4.6 s) düşer. **Risk:** Orta — yanlış implementasyon mesaj kaybına yol açabilir; mevcut çökme hatırası nedeniyle dikkatli test gerekir.

**Pro kotası (resmî):** Realtime Pro'da **500 eşzamanlı tepe bağlantı** ve **5M mesaj/ay** (+$2.50/M). Ölçülen 12 abonelik satırı ile kota kullanım oranı %2.4 (canlı bağlantı). Kotayı ilk dolduracak olan **bağlantı sayısı**, mesaj hacmi değil.

**(b) WAL decode zinciri.** `realtime.messages` 0 satır ve `supabase_realtime_messages_publication` bu tabloya bakıyor → platform Replay mekanizması, mükerrer CDC yolu **değil** (endişe gereksiz).

### 8.2 Auth — iyi durumda, üç somut ayar eksik

Ölçülen: `jwt_exp = 3600 s`, `refresh_token_rotation_enabled = true` ✅, `password_hibp_enabled = true` ✅ (sızdırılmış şifre koruması **zaten açık**), MFA TOTP açık, telefon faktör kapalı, `mailer_autoconfirm = false`, `disable_signup = false`, rate limit'ler varsayılan (email 30/saat, token refresh 150/saat).

| Sorun | Kanıt | Öneri | Fayda / Risk |
|---|---|---|---|
| **Anonim oturum açma açık, kullanım sıfır** | `external_anonymous_users_enabled = true`, `auth.users` anon sayısı **0** | Kapatın | Saldırı yüzeyi ve kota riski kalkar / Risk: ileride "misafir" özelliği planlanırsa geri açılır |
| **Redirect allow-list'inde 3 localhost** | `uri_allow_list` içinde `http://localhost:8082/**`, `:3000/**`, `:5173/**` | Production config'inden çıkarın (dev yalnızca `.env` üzerinden) | OAuth code interception yüzeyi kapanır / Risk: yerel geliştirmede login testi kırılır → dev projede/branch'te tutun |
| **Signup zinciri 288 ms** | `INSERT INTO auth.users` ölçümü | `handle_new_user` içindeki ardışık INSERT'leri (profiles, profiles_private, onboarding, outbox) tek transaction'da birleştirin / gerekirse referral işini sonraya erteleyin | Ani akışlarda kuyruk azalır / Risk: tetikleyici zincirini değiştirmek onboarding regresyonu yaratır — migration + test gerekir |

Refresh token/sessions hacmi (715/476, 500 kullanıcı) sağlıklı; temizlik işi gerekmiyor.

### 8.3 Storage — fiilen kullanılmıyor

`storage.objects` = **0 satır**. Uygulama görselleri/video'ları **Cloudflare R2** üzerinde (uygulamanın kendi gizlilik metninde de yazıyor: "görseller Cloudflare R2 üzerinde"). Kodda tek Supabase Storage kullanımı var: `app/src/features/taskEarn/upload.ts` → `task-evidence` bucket (25 MB limit, 1600 px kısaltma, XHR ile direkt POST). Tablo `task_submissions` 0 satır → **henüz hiç yüklenmemiş**.

**Sonuç:** Storage ne darboğaz ne de maliyet. Pro'nun 100 GB depolama hakkı ve **Image Transformations** (şu an kapalı: `features.imageTransformation.enabled = false`) **atıl duruyor**. Media R2'de kaldığı sürece Image Transformations Supabase tarafında bir işe yaramaz; görsel dönüştürme yükü Cloudflare tarafında çözülmalı. `fileSizeLimit = 52,428,800` (50 MB) — task-evidence için 25 MB'lık istemci sınırı bunu doğru kısıyor.

### 8.4 Edge Functions — 3 fonksiyon, hepsi `verify_jwt = false`

`send-user-email` (v12), `send-partner-email` (v14), `email-unsubscribe` (v6). Kodu inceledim (20270228280000… v12 gövdesi):

- `send-user-email` kendi yetkilendirmesini yapıyor: ya kullanıcı JWT'si **ya** dispatch secret. Sahte bearer token alan yol `supabaseAnonKey` ile istemci kuruyor ve `admin_claim_user_email_batch` RPC'si **içeride admin kontrolü yaptığı için** reddediliyor → **pratikte sömürülebilir değil** ✅.
- Secret'lı yol ise `supabaseServiceKey` ile çalışıyor; `secret === USER_DISPATCH_SECRET` karşılaştırması **timing-safe değil**, ayrıca rate limit/origin kısıtı yok ve CORS `Access-Control-Allow-Origin: *`.
- Çağrı zinciri: pg_cron (2 dk) → `user_email_dispatch_scheduled()` → `vault.decrypted_secrets`'tan token → `net.http_post` → Kong → Function → PostgREST (service role). Yani **DB'den HTTP çıkıp tekrar DB'ye giriyor**; ölçülen `net.http_request_queue` 103 ins/103 del, dead %97.2.

**Öneriler:** (1) `timingSafeEqual` kullanın; (2) secret'sız "herhangi bearer" dalını kaldırın (yalnızca JWT **doğrulanan** istekler veya secret); (3) dispatch'i periyodik polling yerine **INSERT tetikleyicisiyle** yapın (mevcut push `wake` deseniyle aynı) — günde ~720 boş koşumu ve pg_net trafiğini kaldırır. **Fayda:** Edge Function çağrı kotası (Pro: 2M/ay) ve DB HTTP/RLS yükü düşer. **Risk:** Tetikleyici tabanlı tetikleme, Function soğukken gecikme/kayıt riski taşır → mevcut `MAX_ROUNDS=5` retry deseni korunmalı ve düşük hızlı bir yedek cron (ör. saatte 1) kalmalı. (Kullanıcının bilinen tercihi de budur: gereksiz HTTP polling yerine DB-içi zamanlama.)

---

## 9. Soru 7 — SECURITY DEFINER ve RLS güvenliği

### 9.1 Sağlam olan kısımlar (tespit edildi, değiştirmeyin)
- **186/186 public tabloda RLS açık.** RLS kapalı tablo yok.
- **783 `SECURITY DEFINER` fonksiyonun 783'ü** `SET search_path` taşıyor — klasik `pg_catalog` kaçağı yok.
- 122 `admin_*` fonksiyonu anon'a **açık**, ama **119'u** gövdede `admin_require(...)` / `admin_has_permission(...)` çağırıyor; geri kalan 3'ü (`admin_current_role`, `admin_has_permission`, `admin_me`) `auth.uid()` üzerinden `admin_members` sorguluyor → anon için NULL/false döner. **Yönetim yüzeyinde yetki yükseltme bulgusu yok.**
- Yalnızca 2 policy `anon`'a SELECT veriyor: `feature_controls_read` ve `support_channels_read`, ikisi de `USING (true)`. İçerikleri kamusal (feature bayrakları, tek satırlık destek kanalı/URL'i). Tasarım gereği; not: `support_channels.updated_by` uuid'su anon'a görünüyor — önemsiz ama temizlik edilebilir.
- `cron.use_background_workers = off` nedeniyle cron işleri `postgres` rolüyle koşuyor — para tablolarında zaten `prevent_financial_mutation` guard'ı var (bilinen tasarım).

### 9.2 Bulunan ve sömürülebilir 3 açık (gövde kodu doğrulandı)

Anon'a açık **177** `SECURITY DEFINER` (non-admin) fonksiyonun taraması: **14'ü yazma yapıyor ve hiç `auth.uid()` referansı taşımıyor**; 21'i hassas tabloları auth'sız okuyor. Kanıtlı üçü:

**1) `get_profile_stats(p_user_id uuid)` — anon çağırabilir, hiçbir kontrol yok**
```sql
select jsonb_build_object(
  'views', (select count(*) from public.profile_views where viewed_id = p_user_id),
  'calls', (select count(*) from public.calls where (caller_id=p_user_id or callee_id=p_user_id) and status='ended'),
);
```
→ Giriş yapmamış herhangi biri, **herhangi bir kullanıcı UUID'si için** profil görüntülenme ve bitmiş çağrı sayısını öğrenebilir. UUID tahmini gerekmez: Discover/keşif listesi UUID'leri zaten veriyor. **Gizlilik sızıntısı + kullanıcı keşif/ Enumeration.**

**2) `user_total_purchased_coins(p_user_id uuid)` — anon çağırabilir, kontrol yok**
```sql
select coalesce(sum(l.delta),0) from public.coin_ledger l
where l.user_id=p_user_id and l.coin_kind='purchased' and l.status='completed'
  and l.entry_type in ('purchase','refund');
```
→ Anonim biri herhangi bir kullanıcının **ne kadar coin satın aldığını** (fiili harcama büyüklüğü) okuyabilir. **Finansal veri sızıntısı** — Play/App Store veri güvenliği beyanıyla da çelişir.

**3) `task_notify(p_uid uuid, p_kind text, p_dedupe_key text, p_payload jsonb)` — anon çağırabilir, INSERT yapıyor**
```sql
insert into public.task_notifications (user_id, kind, payload, dedupe_key)
values (p_uid, p_kind, coalesce(p_payload,'{}'), p_dedupe_key)
on conflict (dedupe_key) do nothing;
```
→ Anonim biri **herhangi bir kullanıcının bildirim kutusuna** `SECURITY DEFINER` ayrıcalığıyla (RLS baypas) **istediği payload'ı** yazabilir. Uygulama `task_notifications_center` tetikleyicisiyle bunu bildirim/merkeze yayıyorsa **oltalama/spam enjeksiyonu** mümkün. **En kritik bulgu bu.**

```sql
-- ÇALIŞTIRILMADI — P0 güvenlik düzeltmesi
revoke execute on function public.get_profile_stats(uuid)               from anon, public;
revoke execute on function public.user_total_purchased_coins(uuid)      from anon, public;
revoke execute on function public.task_notify(uuid, text, text, jsonb)  from anon, public;
grant  execute on function public.get_profile_stats(uuid)               to authenticated;

-- Toplu temizlik: kod tabanında hiç geçmeyen, anon'a açık 84 fonksiyon
-- (tetikleyici/iç yardımcılar) — liste: §3 sonu. Örnek desen:
-- revoke execute on function <ad>(<arg tipleri>) from anon;
```

**Fayda:** Doğrulanmış iki veri sızıntısı ve bir yazma enjeksiyonu kapanır; REST yüzeyi 324 anon fonksiyondan ~240'a iner. Uygulama davranışı **değişmez**: `get_profile_stats` yalnızca `app/src/features/profile/api.ts:215` (oturumlu kullanıcı) tarafından çağrılıyor; `task_notify` ve `user_total_purchased_coins` istemciden hiç çağrılmıyor, **içeriden** 6 fonksiyon (`claim_task_reward`, `get_my_tasks`, `get_profile_level`, `sync_avatar_level_rewards`, `admin_user_level` …) kullanıyor — bunlar `SECURITY DEFINER` olduğu için sahip (`postgres`) haklarıyla çağrılmaya devam eder, `revoke` bu zinciri **kırmez**.
**Risk:** Düşük ama **sıfır değil**: (a) `public` rolüne verilmiş bir grant varsa bazı Supabase iç servisleri etkilenebilir — bu yüzden revoke'u `authenticated`'a geri grant takip etmeli; (b) web panelinde oturumsuz (login'siz) profil görüntüleme varsa `get_profile_stats` orada sessizce hata verir → **uygulamadan önce `sigo-web` ve `admin` için grep + staging doğrulaması gerekir**; (c) 84'lük toplu listede yanlışlıkla gerçekten public gereken bir fonksiyon (ör. `get_public_legal_policies`, `email_unsubscribe_with_token`) bulunabilir → bunlar listede hariç tutulmalı.

### 9.3 Geri kalan grant hijyeni
`set_finance_settings`, `set_payout_settings` anon'a açık ama `is_admin()` ile korunuyor; `handle_new_user`, `sync_admin_member_from_profile`, `feed_cleanup_user`, `friendships_after_block`, `task_localizations_sync_task` gibi **tetikleyici fonksiyonları** anon/authenticated'a EXECUTE taşıyor. Bunları çağırmak `new`/`old` olmadığı için hata verir, dolayısıyla canlı bir sömürü yok — ama **REST şeması üzerinden saldırı yüzeyi** ve dökümanı kirli. Hepsi `revoke … from anon, authenticated` adayı.

---

## 10. Soru 8 — Canlı görüşme, mesajlaşma, presence, coin, ödeme ve kazanç yoğun kullanım darboğazı

Kodda doğrulanan **istemci döngüleri** (her biri DB'ye yansıyor):

| İş | Kod | Ölçülen aralık | Birim DB maliyeti (ölçülen) |
|---|---|---|---|
| Çağrı ücretlendirme kalbi | `features/calls/useCallBilling.ts:9,13` | **arayayan 10 s / aranan 30 s** | her tick bir RPC; `FOR UPDATE` işlemi |
| Cüzdan tazeleme | `features/calls/CallStage.tsx:337` | 15 s | `get_avatar_frame_store`/wallet RPC — ölçülen 22.7 ms/çağrı |
| Presence | `features/presence/PresenceHeartbeat.tsx:7` | **60 s** | `touch_presence` 5.1 ms, pencerede 220 çağrı / 454 satır yazma |
| Sohbet polling | `features/messages/useChat.ts:544` | **30 s** (+ Realtime var!) | `get_messages_page` 27.3 ms, std 156 ms |
| Mesaj kuyruk denemesi | `useChat.ts:561` | 15 s | koşula bağlı |
| Admin canlı çağrılar | `app/admin/live-calls.tsx:59` | **5 s** | 1 saat açık kalan panel = 720 sorgu |
| Admin kazanç fallback | `app/admin/earnings.tsx:84` | 30 s | + Realtime |
| Aktivite senkron | `features/activity/tracker.ts:11,12` | min 4 s / force 12 s (toplu) | `p_user_ids` RPC 270 çağrı / 6.13 ms |

**Sektörel değerlendirme:**

- **Görüntülü görüşme:** Medya akışı **LiveKit** üzerinden (Supabase'den geçmiyor) — DB'ye düşen yük yalnızca çağrı kaydı + ücretlendirme. Ölçülen `calls_callee_active_idx` **5,793 tarama** ve `get_recent_call_participants` (204 çağrı, 30.9 ms ort, **std 98 ms**) — std'ün yüksekliği `FOR UPDATE` kilitleşmesine işaret ediyor. Yoğunluk matematiği: aynı **kullanıcı satırı/cüzdanı** üzerinde 10 sn'lik tick'ler çakışır. **50 eşzamanlı çağrı ≈ 8 heartbeat + 4 wallet = ~600 RPC/dk ≈ 10 işlem/s**, hepsi aynı cüzdan satırlarında kilit bekleyebilir. Bu, ölçek açısından gerçek bir darboğaz adayı; çözümü donanım değil **tasarım**: heartbeat'i 10 s'den 20–30 s'ye çekmek, `FOR UPDATE` yerine koşullu güncelleme + `SKIP LOCKED` kuyruk, ve dakikalık toplu ücretlendirme (mevcut "call billing is live, settlement pending" tasarımıyla uyumlu).
- **Mesajlaşma:** En büyük **RLS maliyeti** burada (§8.1). Ayrıca `messages` 4 indeks, `message_receipts` yalnız 2 — okundu bilgisi yazma yolu ucuz. Asıl düzeltme: `messages` aboneliğini filtreli/hub'lu hale getirmek ve 30 sn poll'u kapatmak.
- **Canlı kullanıcı takibi (presence/discover):** 60 sn heartbeat'in ölçülen maliyeti düşük (5.1 ms), ama 2 dakikalık "online" penceresi **discover'ın `is_online` hesabını presence tablosuna bağlıyor**; 5,000 online kullanıcıda `user_presence` 83 MB'a değil, **okuma tarafında** 100k+ indeks taramasına yol açar (bugün 122 dk'da 100,640). Kalıcı kolon çözümü (§5.3) bunu da çözer.
- **Coin cüzdanı:** 14 indeks + append-only defter → yazma amplifikasyonu. Coin ledger'ın "spend'i purchase'a bağlamayan" bilinen yapısı, ileride `coin_ledger` raporlarını tam taramaya zorlayacak; **(user_id, created_at desc)** ve **(entry_type, created_at)** gibi iki bileşik indeks büyümeden eklenmeli — ama önce gerçek sorgu şekli netleşmeli.
- **Ödeme:** `payments` 51 satır/9 indeks, `payment_events` 0 satır. Ödeme sağlayıcı entegrasyonu Edge Function tarafında; DB yükü düşük. Dikkat: `finance_daily_closure` ölçülen **602 ms/koşum** ve saatlik cron — veri büyüdükçe `finance_daily_closures` + `creator_performance_daily` yeniden hesapları lineer artar; 20270218300000'deki tekilleştirme düzeltmesi doğru yönde atılmış.
- **Kazanç (agency/commission):** `agency_commission_ledger` 0 satır/9 indeks, `commission release` 10 dk'da bir cron. Bugün yük yok; ancak komisyon dağıtımı "matured" taraması yaptığı için tablo büyüdüğünde `WHERE status=… AND matures_at<=now()` için **partial indeks** gerekecek (şu an kanıt yok, çünkü 0 satır — veri gelince ölçün).

**Genel hükm:** Hiçbir modül bugün darboğazda değil; ama **çağrı ücretlendirme kilitleşmesi** ve **Realtime RLS çarpanı** yoğun kullanımda ilk çatlatacak iki nokta. İkisinin çözümü de RAM artırımı değil, kod/şema değişikliği.

---

## 11. Soru 9 — 2 GB RAM ile hangi kapasiteye kadar? 4 GB ne zaman?

### 11.1 Ölçülen tampon (bugünkü gerçek durum)
- **CPU:** ölçülen DB meşguliyeti 217.6 s / 7,326 s = **%2.97** (tek çekirdek eşdeğeri). Small = paylaşımlı CPU; Supabase'in verdiği baseline **22 MB/s ve 1,000 IOPS**, burst 261 MB/s / 11,800 IOPS.
- **Bellek:** DB'nin tamamı 70 MB → 512 MB `shared_buffers`'a sığan bir veri kümesi; cache hit %99.964, okuma 8,661 blok (pencere boyunca ~1 disk erişimi/saniye). **RAM bugün bağlayıcı değil.**
- **Disk:** 85 MB / 8 GB = %1.06.
- **Bağlantı:** 17 / 90.
- **WAL:** 4.4 kB/s.

### 11.2 Hangi kapasiteye kadar sağlıklı çalışırsınız — **ölçülen birim maliyetlerle**
(Tahmin değil, ölçülen birim maliyetlerin aritmetiği; varsayımlar açıkça etiketlendi.)

| İş | Ölçülen birim maliyet | Varsayım | 100 eşzamanlı birimin maliyeti |
|---|---|---|---|
| Discover isteği | 4,653 sayfa + **10 ms** (407 profil) | plan morfolojisi sabit, profil sayısı sabit | 5 istek/s → **50 ms CPU/s** = tek çekirdeğin %5'i. Sürdürülebilir. |
| Discover, profil sayısı 5,000 | ~120 ms/istek (doğrusal) | aynı plan | 5 istek/s → **600 ms CPU/s** = **%60 çekirdek**. Paylaşımlı CPU'da bu, kuyruk demek. |
| Discover, profil sayısı 20,000 | ~480 ms/istek | aynı plan | 5 istek/s → **2.4 çekirdek**. Small bunu **karşılayamaz**. |
| Presence heartbeat | 5.1 ms / 60 s / kullanıcı | 5,000 online kullanıcı | 83 sorgu/s ≈ 430 ms CPU/s → %43 çekirdek |
| Çağrı heartbeat (10 s/30 s) | 1 RPC / tick | 200 eşzamanlı çağrı | ~40 işlem/s + kilit bekleme → **ölçülmemiş risk bölgesi** |
| Realtime RLS | satır olayı başına ~22 değerlendirme | 12 abone → 500 abone | abone sayısı ile **doğrusal** artar; %44.6'lık kalem 40×'ına çıkar |

**Net cevap:** Bugünkü kod ve bugünkü sorgu planlarıyla, **keşfedilebilir profil sayısı ~2,000–3,000'e ulaşmadan önce** Discover'in O(N) yapısı çözülmezse CPU doyuma girer. Bu eşik RAM'den bağımsızdır — **4 GB'a çıksanız da sorgu 4,653 sayfa okumaya devam eder.** Yani "kapasite" sorunuzun cevabı donanımda değil: **2 GB RAM, sorgu mimarisi düzeltildikten sonra bile uzun süre yeter; düzeltilmezse 4 GB sizi ancak ~2× öteleler (%250 maliyet artışına karşılık).**

Kullanıcı sayısı tahmini yapmıyorum (istemediğiniz gibi): elimdeki tek doğrulanmış büyüme verisi, Aralık 2026 kampanyasında ilk hafta web trafiğinin ~9× artması ve son 7 günde 461 yeni kayıt/127 günlük giriş. Bunu DB birim maliyetleriyle çarpmak sizin kararınız; rapor, **hangi metriği izleyeceğinizi** veriyor.

### 11.3 4 GB'a (Medium: 4 GB / 120 direkt / 600 havuz / 39 MB/s / 2,000 IOPS / 100 GB / $60) geçiş tetikleyicileri

Aşağıdakilerden **biri** sürekli hale gelirse geçin. Hepsi Supabase Dashboard > Database > Metrics (veya §11.4'teki Metrics endpoint) ile ölçülebilir:

1. **CPU utilisation:** 15 dakikalık ortalamada **> %60** (bugün ölçülen eşdeğer ~%3)
2. **Cache hit:** **< %99** (bugün %99.964) — yani bellek yetmiyor, diske iniyor
3. **Temp files:** sıfırdan farklı ve artan (bugün **0**) — `work_mem` yetersizliği
4. **Disk:** **> 4 GB** (bugün 85 MB) — Pro 8 GB limiti + büyüme hızı; `visitor_events` retention eklenmezse tek başına bu tablo ~2.5 MB/gün üretiyor
5. **WAL hızı:** sürekli **> 5 MB/s** (bugün 4.4 kB/s — 3,000 kat altında)
6. **Pooler bekleme:** `query_wait_timeout` (80 s) tetiklenmeleri / havuzda "waiting clients" (bugün hiç pooler kullanılmıyor)
7. **Realtime:** eşzamanlı canlı bağlantı **> 400** (Pro kotası 500) — bu bir **compute** sorunu değil, **kota/mimari** sorunu; önce Realtime kota yükseltimi ve abonelik filtreleri (§8.1) gerekir
8. **p95 sorgu süresi:** `discover_users_page` **> 150 ms** (bugün ort. 31 ms, std 98)

**Önemli maliyet gerçeği:** Small→Medium fiyatı **$15 → $60 (+%300)**, RAM **2→4 GB (+%100)**, CPU **paylaşımlı→paylaşımlı (2× IOPS/throughput)**. Yani para 4× gider, kaynak 2× artar. Önce bedava olanları yapın: GUC düzeltmesi (§12.1), Discover mimarisi (§5.3), Realtime filtreleri (§8.1), FK indeksleri (§5.1).

### 11.4 Bu eşiği gerçekten ölçebiliyor musunuz? — hayır, bir kısmını
Supabase **Pro** planında `pg_stat_database`/Dashboard grafikleri var, ama **Advanced Telemetry (Grafana) Team/Enterprise'e kapalı**. CPU ve IOPS'un gerçek zamanlı takibi için Pro'da kullanılabilecek yol: **Metrics endpoint** (Prometheus `/metrics`) — Pro'da mevcuttur ve **şu an sizin projenizde kullanılmıyor** (aşağıda).

---

## 12. Soru 10 — Pro'da etkinleştirilecek / henüz kullanılmayan faydalı özellikler

Önce **kullanılabilir olan GUC ayarları** (hiçbiri uygulanmadı):

### 12.1 Ücretsiz ve yüksek getirili: planlayıcı parametreleri
```sql
-- ÇALIŞTIRILMADI. Supabase Dashboard > Settings > Database > Parameters
-- üzerinden yapmak en doğrusudur (postgresql.conf override, yeniden başlatma yok).
alter database postgres set effective_cache_size = '1400MB';   -- bugün 192 MB, shared_buffers 512 MB
alter database postgres set statement_timeout     = '30s';      -- bugün 120 s
alter database postgres set idle_session_timeout  = '5min';     -- bugün 0
-- work_mem: temp file = 0 olduğu için ŞİMDİLİK GEREKSİZ (5 MB bırakın)
```

**Fayda:** Şu anki değer (`effective_cache_size` 192 MB < `shared_buffers` 512 MB) planlayıcıya "önbellekte neredeyse hiç veri yok, tam tarama ucuz" yalanı söylüyor; kendi paylaştığı tamponu bile hesaba katmıyor. 1.4 GB'lık gerçekçi değer **indeks taramalarını tercih eder** ve Discover/rapor planlarının iyileşmesini tetikleyebilir. Anlık etkili, uygulanması kolay bir ayardır.
**Risk:** Düşük. Aşırı büyük verilirse planlar indeks yanlısı olur; 2 GB'lık bir instance'ta 1.4 GB güvenli üst sınır. `shared_buffers`'ı asla değiştirmeyin (postmaster context + platform yönetimi).

### 12.2 Pro'da açık olan ama **kullanmadığınız** özellikler

| Özellik | Pro hakkı | Sizin durumunuz | Yapılmalı mı? |
|---|---|---|---|
| **Daily backups** | 7 gün | ✅ **Çalışıyor** (son: 2026-12-22 21:55, COMPLETED) | — |
| **PITR** | $100 / 7 gün | ❌ **Kapalı** (`pitr_enabled: false`) | **Şimdilik hayır.** 70 MB'lık bir DB için 7 günlük günlük yedek + kritik anlar için `pg_dump` mantıklı; $100/ay, tüm altyapı faturanızın (25+15) 2.5 katı. Veri kritik eşiğe (ör. >1 GB ve gerçek ödeme hacmi) geçince açın. |
| **Database Branching** | $0.01344 / branch-saat | ❌ **0 branch** | **Evet, başlanmalı.** 217 migration'lık bir şemada migration'ı canlıda test etmek yerine branch üzerinde doğrulayabilirsiniz (aylık ~$10/30 gün tek branch). Bu, "change nothing" disiplinini otomatikleştirir. |
| **Metrics endpoint (Prometheus)** | dahil | ❌ kullanılmıyor | **Evet.** §11.3'teki tetikleyicileri ölçmenin Pro'daki tek gerçekçi yolu. |
| **Log Drains** | $60 / drain | ❌ | Hayır — 7 günlük Dashboard logları + `pg_stat_statements` yeter. |
| **Image Transformations** | dahil, **kapalı** | ❌ (`enabled:false`) | Şimdilik hayır: medya R2'de, `storage.objects = 0`. Storage'a geçerseniz açın. |
| **Leaked-password protection** | dahil | ✅ **Zaten açık** (`password_hibp_enabled = true`) | — (rapordaki "kullanılmıyor" listesinde yanlış çıkabilirdi, doğrulandı) |
| **Single-session-per-user** | dahil | ❌ | **Değerlendirin:** çoklu oturum, coin/ödeme suiistimalinde (bot çiftleri) risk. Kötü tarafı: aynı anda telefon + web kullanan gerçek kullanıcıları atar. 500 kullanıcı / 476 session oranı şimdilik tek-cihaz gösteriyor. |
| **Custom session timeouts** | dahil | `jwt_exp=3600` (varsayılan) | Değiştirmeyin; 1 saat + refresh rotation doğru. |
| **Remove Supabase e-mail branding** | dahil | kontrol edilmedi | Gönderilen toplu maillerde marka tutarlılığı için faydalı (SMTP zaten Hostinger). |
| **Dedicated PgBouncer** | dahil | ❌ paylaşımlı kullanılıyor | Hayır — app REST kullanıyor, pooler'ı hiç sıkmıyor. |
| **Network restrictions** | dahil | ❌ **0.0.0.0/0 (tam açık)** | **Kısmen evet:** DB'ye doğrudan TCP'yi yalnızca bilinen IP'lere (Cloudflare Worker egress, ofis) kapatmak saldırı yüzeyini ciddi azaltır. **Ama riski yüksek:** mobil uygulama REST'i Kong üzerinden kullandığı için etkilenmez; yanlış liste **kendinizi kilitlemenize** neden olur. Uygulamadan önce Worker'ın gerçek egress CIDR'lerini doğrulayın. |
| **Read Replica** | ücretli ek instance | ❌ | Hayır — yazma ağırlıklı ve 70 MB'lık bir kümede replica'nın sağlayacağı kazanç sıfır. |
| **Vanity URLs / Smart CDN** | dahil | kontrol edilmedi | Storage kullanılmadığı için etkisiz. |
| **Vault** | dahil | ✅ kullanılıyor (2 secret) | — |
| **pg_cron / pg_net / hypopg / index_advisor** | kurulu | ✅ | `hypopg` ve `index_advisor` **hiç kullanılmamış** — §5 ve §6'daki "bu indeks gerçekten işe yarıyor mu / düşürmek güvenli mi" sorularını **canlı şemaya dokunmadan** yanıtlamak için ideal. Aşağıda komut. |
| **Kullanılabilir ama kurulu değil** | — | `pg_trgm` (arama için gerekli, §5.2), `btree_gin`, `btree_gist`, **`pg_partman`** (visitor_events retention), `plpgsql_check` (831 fonksiyonun statik hatası), `pgmq` (push/email kuyruğu) | `pg_trgm` **evet**; `plpgsql_check` **evet** (yalnızca geliştirme); `pg_partman` belki; `pgmq` gerek yok (push_queue var). |

### 12.3 Bedava ve güvenli: `hypopg` ile "indeksi önceden ölçme"
Mevcut 886 indeksin hangilerinin gerçekten işe yaradığını ve §5.1'deki eksiklerin kazancını **hiçbir şeyi değiştirmeden** ölçebilirsiniz:

```sql
-- ÇALIŞTIRILMADI (salt-okunur; hipotetik indeks sadece planda görünür, disk yazmaz)
select hypopg_create_index('create index on public.notifications (actor_id)');
explain (analyze, buffers) select 1 from public.notifications n
  join public.profiles p on p.id = n.actor_id where n.actor_id = '<örnek-uuid>';
select hypopg_drop_index(indexrelid) from hypopg_get_owned_dummy_indexes();
```

**Fayda:** "Bu indeksi eklesek gerçekten plan değişiyor mu?" sorusunu canlıda production'a dokunmadan cevaplar; §6'daki düşürme kararları için de aynı yöntem geçerli. **Risk:** Hipotetik indeksler maliyet tahminini taklit eder, gerçek seçicilik ölçmez — küçük/yanlış istatistikli tablolarda yanıltabilir.

---

## 13. Öncelik sıralı uygulanabilir yol haritası

| Öncelik | İş | Beklenen fayda (ölçüme bağlı) | Risk / maliyet | Ne kadar |
|---|---|---|---|---|
| **P0-1** | 3 anon-açık SECDEF fonksiyonun grant'ını kapat (§9.2) | Doğrulanmış 2 gizlilik sızıntısı + 1 enjeksiyon yolu kapanır | Düşük; `sigo-web`/`admin` grep + staging kontrolü şart | 15 dk |
| **P0-2** | Anon'a açık, kodda hiç geçmeyen 84 fonksiyon için toplu `revoke` (§9.3) | REST yüzeyi %26 daralır, saldırı yüzeyi küçülür | Orta-düşük; `get_public_legal_policies`, `email_unsubscribe_with_token` gibi gerçek-public olanlar hariç tutulmalı | 1–2 sa |
| **P0-3** | Auth: anonim signup kapat + `uri_allow_list`'ten localhost'ları çıkar (§8.2) | Kullanılmayan giriş yüzeyi kapanır | Çok düşük | 10 dk |
| **P1-1** | `effective_cache_size` 192 MB → 1.4 GB, `statement_timeout` 120 s → 30 s, `idle_session_timeout` 5 dk (§12.1) | Planlayıcı gerçek önbellek boyutunu görür; tek bir runaway sorgunun etki alanı 4× küçülür | Düşük; app rollerine değil database/role bazında uygulayın | 15 dk |
| **P1-2** | Realtime aboneliklerine `filter` + tekilleştirme (§8.1) | Ölçülen DB süresinin %44.6'sını oluşturan kalemin çarpanı düşer | Orta: yanlış filtre bildirim/mesaj kaybı üretir → önce staging, sonra tek ekran | 0.5–1 g |
| **P1-3** | Aday `notifications` `filter: user_id=eq.{uid}` + `messages` aboneliğini kaldır | 1,198/saat subscription churn ve 885 publication-candidates düşer | Düşük | 1 sa |
| **P2-1** | Discover: (a) gender filtresini CTE içine taşı, (b) kalıcı `discover_*` kolonları + partial indeks (§5.3) | İstek maliyeti O(N) → O(sayfa); 4,653 sayfa → ~2 düzine; uzun vadede **donanım yükseltmesini gereksiz kılar** | **Yüksek**: skor tazelik kaybı, cron/tetikleyici karmaşıklığı, `sort_version` uyumu | 2–4 g |
| **P2-2** | `pg_trgm` + GIN arama indeksleri (§5.2) | Aramalı Discover tam taramadan kurtulur | Orta: `profiles` yazmaları ağırlaşır | 30 dk |
| **P2-3** | FK ilk-kolon indeksleri (51 sıcak aday) (§5.1) | Silme/RESTRICT yolları O(N)→O(log N); erasure hızlanır | Düşük; CONCURRENTLY + `disable transaction` | 1–2 sa |
| **P2-4** | `visitor_events` retention + `realtime.subscription` churn azaltma (§5.5, §8.1) | En büyük tablonun büyümesi durur; disk 8 GB limiti uzun süre dokunulmaz | Düşük (silme geri alınamaz → önce DWH/export) | 1–2 sa |
| **P2-5** | `user_email_dispatch_scheduled` polling → INSERT tetikli wake (§8.4) | Günde ~720 boş koşum + pg_net HTTP trafiği kalkar | Orta: Function soğukken gecikme; yedek saatlik cron bırakın | 2–3 sa |
| **P2-6** | Çağrı ücretlendirmesi: heartbeat aralığı + `FOR UPDATE` deseni (§10) | Kilit bekleme std'ünü (98 ms) düşürür; eşzamanlı çağrı tavanı yükselir | **Yüksek** (para akışı): `Sigo call billing is live` durumu nedeniyle mutabakat testi şart | 1–2 g |
| **P3-1** | Mükerrer 8 indeksi `hypopg` ile doğrula ve düşür (§6.1) | Yazma amplifikasyonu azalır; şema temizliği | Düşük-orta; ⚠️ işaretli 4'ünde EXPLAIN doğrulaması şart | 1–2 sa |
| **P3-2** | 0 taramalı 247 indeks için 14 günlük kesintisiz gözlem (§6.3) | Yanlış indisle silinmesini önler | Yok | pasif |
| **P3-3** | Hot tablolara custom autovacuum (§5.4) | Ölü satır %45–83 olan tablolarda plan/boyut iyileşmesi | Düşük | 20 dk |
| **P3-4** | Metrics endpoint aç + Advanced Telemetry yerine Prometheus panosu (§11.4) | §11.3'teki 8 tetikleyici ölçülebilir hale gelir | Düşük | 1–2 sa |
| **P3-5** | Database Branching'i migration doğrulama akışına al (§12.2) | Migration'lar canlıda test edilmez | Çok düşük (aylık ~$10/branch) | 1 sa |
| **P3-6** | Edge Function: `timingSafeEqual` + "her bearer" dalını kaldır + CORS origin daralt (§8.4) | Zaten RPC ile kapalı olan yolu katmanlı savun ile kapatırsın | Düşük; dispatch akışını test edin | 1 sa |
| **Yapmayın** | PITR ($100/ay), Log Drains ($60/ay), Read Replica, Compute→Medium | Ölçülen hiçbir metrik eşiğinde değil | Gereksiz maliyet | — |

---

## 14. İyi durumda olan şeyler (değiştirmeyin)

- RLS **186/186** tabloda açık; 80 policy, sadece 2 kamusal SELECT — deny-by-default mimarisi doğru kurulmuş.
- 783 `SECURITY DEFINER` fonksiyonun **tamamı** `search_path` sabitliyor; `admin_*` fonksiyonların **119/122'si** içeriden yetki doğruluyor.
- `wal_compression=zstd`, `log_statement=ddl`, `log_lock_waits=on`, `jit=off`, `random_page_cost=1.1`, `maintenance_work_mem=128 MB`, `idle_in_transaction_session_timeout=60 s` — hepsi doğru.
- Cache hit %99.964, temp file 0, deadlock 0, uzun süren/idle-in-tx sorgu yok.
- Replikasyon slotu 3.8 kB WAL tutuyor — Realtime slot'un sızıntı yapmıyor; `max_slot_wal_keep_size=2 GB` emniyet supabı açık.
- Tüm istemciler REST + JWT ile RLS zincirinde; hiçbir yerde service-key'in istemciye sızdığı bir bağlantı yok.
- Vault kullanılıyor; Edge Function secret'ları kodda değil.
- `job_run_details_purge` pg_cron işinin bozuk SQL'i bu oturumda tespit edilip **canlıda düzeltildi** (`20270228330000_fix_cron_run_details_purge.sql`, job 18 komutu artık `interval '3 days'`); dosya henüz commit edilmedi.
- `supabase_realtime_messages_publication` mükerrer CDC **değil**, platform Replay'in kendi yayını.

---

## 15. Ek: doğrulanmamış / ölçülemeyen şeyler (dürüst sınır)

1. **Gerçek CPU/IOPS/utilisation** — Supabase SQL arayüzünden ölçülemiyor (cgroup erişimi yok, Advanced Telemetry Pro'da yok). "%2.97 meşguliyet" = **sorgu sürelerinin toplamı / geçen süre**, bir çekirdek tam yüklü kabulüyle. Gerçek CPU, paralelizm ve bekleme nedeniyle bundan yüksektir; yine de iki mertime yakın boşluk var.
2. **122 dakikalık pencere** kampanya/boş saat karışımı; `admin_*` ve KYC/agency ekranları hiç açılmamış olabilir → o indekslerin 0 görünmesi anlamsız.
3. **Gerçek eşzamanlı kullanıcı/çağrı sayısı** ölçülmedi (yalnızca 12 aktif abonelik satırı, 17 backend). LiveKit/Worker tarafındaki eşzamanlılık veritabanında görünmüyor.
4. **Bellek içi/OS cache davranışı** (`effective_cache_size` 192 MB iken planın neden hâlâ doğru olduğu) — veri seti 70 MB olduğu için planlayıcı hatası bugün etkisiz; **asıl etkisi veri büyüdüğünde** görülecek.
5. **Edge Function invocation/timeout metrikleri** — Management API listesi `memoryLimit`/`timeout` döndürmedi; soğuk başlama süreleri ölçülmedi.

---

### Raporu üreten ölçümlerin kaynağı
Tüm sayılar `https://api.supabase.com/v1/projects/jcgrzizdcnelaitenczl/database/query` (salt-okunur SELECT/EXPLAIN) ve `GET /v1/projects/…/{config/auth,config/storage,config/database/pooler,config/database/pgbouncer,database/backups,functions,branches,health}` üzerinden alındı; kod kanıtları `app/src`, `admin/src`, `sigo-web/`, `cloudflare/`, `supabase/migrations/` dosyalarından (satır numaraları ilgili bölümlerde). Yerel geçici betikler: `.tmp/sb-audit/{raw,show,runq,secaudit,body}.mjs` — hiçbirini commit etmedim.
