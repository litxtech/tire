-- =============================================================================
-- 20270229640000_agency_group_chats.sql
--
-- Ajans grup sohbetleri (Faz 6a çekirdeği)
-- docs/ajans-kimlik-yeniden-yapilanma-plani-2026-12-25.md §11
--
-- Ne getiriyor
--   * conversations "oda" olur: kind/title/owner/agency_id/settings/limit/arşiv
--   * conversation_participants role/ban/left/notif_mode/mute_until taşır
--   * messages mentions/forwarded_from/pinned_at/read_count + search_vector
--   * yeni tablolar: conversation_pins, message_mentions, group_join_requests,
--     group_audit (hepsi RLS açık, istemciye kapalı; yalnız definer RPC'ler yazar)
--   * tek politika kaynağı: messaging_room_of() -> can_send/overflow/slow_mode
--   * send_message/list_conversations/get_messages/mark_messages_read/
--     delete_message/push fan-out oda dalına kavuşur (DM gövdeleri korunur)
--   * yönetim RPC'leri: group_create/info/members/add/remove/unban/leave/set_role/
--     mute/set_notif_mode/rename/update_settings/archive/pin/unpin/pins/
--     first_unread/read_list/invite_reset/join_by_code/request_join/
--     join_requests/decide_join/report_message/rooms + admin_group_messages
--   * otomatik kurulum: ajans doğduığı an @sigo liderliğinde kendi odası açılır,
--     ajans kimliği + sahibi platform odasına ("Sigo Ajanslar") katılır;
--     agency_members / agency_creator_memberships değişimi kadroyu aynalar
--
-- Güvenlik notları
--   * DM davranışı bayt bayt korundu: list_conversations'ın eski gövdesi
--     kind='direct' ile sarıldı, push tetikleyicisinin DM döngüsü aynen duruyor.
--   * messaging_peer_of artık yalnız direct konuşmalarda karşı kişi verir;
--     odalarda null döner, böylece "rastgele üye" karşı taraf olamaz.
--   * 'system' mesajları send_message ile YAZILAMAZ (kind whitelist'de yok);
--     sahte sistem mesajı üretilemez.
--   * Yeni tablolar/roller: RLS açık + revoke; yalnız service_role ve security
--     definer fonksiyonlar erişir.
--   * Bu dosyada begin/commit YOKTUR (göç tek transaction'da çalışır).
--
-- Canlı ölçüm (2026-12-26, ref jcgrzizdcnelaitenczl)
--   conversations=1380 (hepsi direct), conversation_participants=2710,
--   messages=4521, agencies=6 (5'i kimlikli), agency_members=7,
--   agency_creator_memberships=1, resmi @sigo=5160c0de-0000-4000-8000-000000000001.
--   messages_kind_check zaten 'system' içeriyor; unread_badge_total,
--   messaging_message_json, search_messages, send_media_message ve makbuz
--   fan-out'u odalarla uyumlu olduğu için yeniden yazılmadı.
-- =============================================================================

-- =============================================================================
-- 20270229640000_agency_group_chats.sql
--
-- AJANS GRUP ODALARI (Faz 6a çekirdeği)
--
-- İstenen (kullanıcı, 2026-12-26): ajanslar için otomatik grup odaları; platformun
-- (@sigo resmî hesabı) lider olduğu bir "Sigo Ajanslar" odası + her ajansın kendi
-- odası. Lider istediğini susturur/siler/atar, istediği kullanıcıyı odaya alır.
--
-- Bu göç ADDITIVE'dir: hiçbir nesne silmez, hiçbir mevcut fonksiyonun DM sözleşmesini
-- değiştirmez, `conversations.pair_key` UNIQUE kısıtına dokunmaz. Odalar pair_key
-- yazmaz; Postgres unique index'te NULL'lar çarpışma sayılmadığı için §11.2/2'deki
-- partial unique dönüşümüne gerek kalmadı (yerine deklaratif CHECK eklendi), böylece
-- pair_key üreten DM fonksiyonları hiç yeniden tanımlanmıyor.
--
-- Plan: docs/ajans-kimlik-yeniden-yapilanma-plani-2026-12-25.md §11 (karar 12-15).
--
-- CANLI DOĞRULAMASI (2026-12-26, salt-okunur, Management API):
--   conversations = 8 kolon (id, pair_key, created_by, last_message_*, created_at,
--     updated_at), kısıtlar: conversations_pair_key_key UNIQUE (pair_key), pkey,
--     created_by fkey, preview<=140 check. 1380 satır.
--   conversation_participants = 9 kolon (pk conversation_id+user_id), 2710 satır.
--   messages = 12 kolon, kind beyaz listesi ZATEN 'system' içeriyor, 4521 satır.
--   group tabloları (conversation_pins/message_mentions/group_join_requests/
--     group_audit) canlıda YOK. agencies.manager_group_creation + group_limit
--     kolonları 20270228870000'dan beri var; `agencies.settings` jsonb YOK.
--   official_accounts: ('sigo', 5160c0de-0000-4000-8000-000000000001, 'Sigo').
--   agencies 6 (5'i agency_user_id taşır), agency_creator_memberships 1 (0 active).
--
-- Efektif fonksiyon tanımları canlıdan alındı (depoda 5 kez redefine edilmiş
-- messaging_message_json gibi dosya sürükleşmesi olduğu için canlı esas alındı).
--
-- NOT: Bu dosya transaction kontrolü (begin/commit) İÇERMEZ. Canlı uygulayıcı
--      (.tmp/apply-migration.mjs) dosyanın tamamını tek transaction'a sarar ve
--      sonunda `select pg_notify('pgrst','reload schema')` gönderir.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) conversations: oda kimliği
-- -----------------------------------------------------------------------------
alter table public.conversations
  add column if not exists kind text not null default 'direct',
  add column if not exists title text,
  add column if not exists avatar_url text,
  add column if not exists owner_user_id uuid references auth.users (id) on delete set null,
  add column if not exists agency_id uuid references public.agencies (id) on delete set null,
  add column if not exists settings jsonb not null default '{}'::jsonb,
  add column if not exists invite_code text,
  add column if not exists created_by_admin boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists is_primary boolean not null default false,
  add column if not exists is_platform boolean not null default false,
  add column if not exists member_limit integer not null default 200;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.conversations'::regclass
      and conname = 'conversations_kind_check'
  ) then
    alter table public.conversations
      add constraint conversations_kind_check
      check (kind in ('direct', 'group', 'agency'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.conversations'::regclass
      and conname = 'conversations_title_check'
  ) then
    -- Uzunluk kontrolü: regex yerine char_length (repo'daki 255-bound tuzağından kaçın).
    alter table public.conversations
      add constraint conversations_title_check
      check (title is null or (char_length(title) between 1 and 80));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.conversations'::regclass
      and conname = 'conversations_member_limit_check'
  ) then
    alter table public.conversations
      add constraint conversations_member_limit_check
      check (member_limit between 1 and 5000);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.conversations'::regclass
      and conname = 'conversations_room_shape_check'
  ) then
    -- Oda satırı başlık taşımak zorunda; DM satırı pair_key taşımak zorunda.
    alter table public.conversations
      add constraint conversations_room_shape_check
      check (
        kind = 'direct'
        or (title is not null and char_length(title) between 1 and 80)
      );
  end if;
end $$;

comment on column public.conversations.kind is
  'direct = 1:1 sohbet (eski davranış), group = serbest/portal odası, agency = ajans odası.';
comment on column public.conversations.is_primary is
  'Ajansın resmî (tek) ana odası. Otomatik katılım yalnız bu odaya işler (§11.6.1).';
comment on column public.conversations.is_platform is
  'Platformun resmî @sigo odası: tüm ajanslar otomatik burada, lider platform.';
comment on column public.conversations.settings is
  'Oda ayarları: can_send(all|members|admins), slow_mode_seconds, allow_media, allow_member_list, announcement_only.';

-- DM tekilliği: `conversations_pair_key_key` UNIQUE KISITI OLDUĞU GİBİ KALIR.
-- Plan §11.2/2 partial unique öneriyordu; canlı ölçüm gereksiz kılıyor: Postgres
-- unique index NULL değerleri çarpışma saymaz, odalar ise pair_key YAZMAZ. Böylece
-- pair_key üreten üç fonksiyonu (start_direct_conversation:275, friendship_auto_greet
-- 20270112110000:204, official_deliver 20270124100100:105) yeniden tanımlamak ve
-- `on conflict (pair_key) where kind = 'direct'` yazmak gerekmiyor — o yollarda
-- davranış riski sıfır. Degenerasyonu önlemek için kural deklaratif CHECK ile veriliyor.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.conversations'::regclass
      and conname = 'conversations_room_pair_key_check'
  ) then
    alter table public.conversations
      add constraint conversations_room_pair_key_check
      check (kind = 'direct' or pair_key is null);
  end if;
end $$;

-- Her ajansın tek resmî açık odası olur (arşivlenen oda slotu boşaltır).
create unique index if not exists conversations_agency_primary_uidx
  on public.conversations (agency_id)
  where is_primary and archived_at is null;

-- Tek platform odası: partial index yalnız true satırlarını kapsar → tekil.
create unique index if not exists conversations_platform_uidx
  on public.conversations (is_platform)
  where is_platform and archived_at is null;

create index if not exists conversations_agency_idx
  on public.conversations (agency_id, kind)
  where agency_id is not null;
create index if not exists conversations_room_idx
  on public.conversations (kind, last_message_at desc nulls last)
  where kind <> 'direct';
create index if not exists conversations_owner_idx
  on public.conversations (owner_user_id)
  where owner_user_id is not null;
create index if not exists conversations_invite_code_idx
  on public.conversations (invite_code)
  where invite_code is not null;

-- -----------------------------------------------------------------------------
-- 2) conversation_participants: oda içi rol ve susturma
-- -----------------------------------------------------------------------------
alter table public.conversation_participants
  add column if not exists role text not null default 'member',
  add column if not exists banned_at timestamptz,
  add column if not exists left_at timestamptz,
  add column if not exists notif_mode text not null default 'all',
  add column if not exists mute_until timestamptz,
  add column if not exists last_seen_message_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.conversation_participants'::regclass
      and conname = 'conversation_participants_role_check'
  ) then
    alter table public.conversation_participants
      add constraint conversation_participants_role_check
      check (role in ('owner', 'admin', 'member', 'guest'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.conversation_participants'::regclass
      and conname = 'conversation_participants_notif_mode_check'
  ) then
    alter table public.conversation_participants
      add constraint conversation_participants_notif_mode_check
      check (notif_mode in ('all', 'mentions', 'mute'));
  end if;
end $$;

comment on column public.conversation_participants.role is
  'Oda içi yetki: owner > admin > member > guest (guest = salt okunur). DM satırlarında member kalır.';
comment on column public.conversation_participants.notif_mode is
  'all = her mesaj, mentions = yalnız @bahsetme/yanıt/@tüm ekip, mute = hiç. Otomatik katılımda mentions (§11.6.1).';
comment on column public.conversation_participants.mute_until is
  'Geçici susturma (kalıcı `muted` kolonuna dokunulmaz). Yönetici bir üyeyi de susturur: group_mute(conv, p_user_id, p_until) bu kolonu hedef kişinin satırına yazar; kendisi için p_user_id null.';
comment on column public.conversation_participants.left_at is
  'Üye odadan ayrıldı. Ayrılan kişi otomatik geri EKLENMEZ; katılım artık davet/kod ile.';
comment on column public.conversation_participants.banned_at is
  'Yönetici tarafından çıkarılma; yeniden katılım engelli.';

create index if not exists conversation_participants_room_idx
  on public.conversation_participants (conversation_id, role)
  where left_at is null and banned_at is null;

-- -----------------------------------------------------------------------------
-- 3) messages: bahsetme, sabitleme, moderasyon, arama indeksi
-- -----------------------------------------------------------------------------
alter table public.messages
  add column if not exists mentions jsonb,
  add column if not exists forwarded_from uuid references public.messages (id) on delete set null,
  add column if not exists pinned_at timestamptz,
  add column if not exists deleted_by_moderator boolean not null default false,
  add column if not exists read_count integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.messages'::regclass
      and conname = 'messages_mentions_shape_check'
  ) then
    alter table public.messages
      add constraint messages_mentions_shape_check
      check (
        mentions is null
        or jsonb_typeof(mentions) = 'object'
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.messages'::regclass
      and conname = 'messages_read_count_check'
  ) then
    alter table public.messages
      add constraint messages_read_count_check
      check (read_count >= 0);
  end if;
end $$;

comment on column public.messages.mentions is
  'Oda bahsetmeleri: {"all": bool, "users": ["<uuid>", ...]}. DM satırlarında null kalır.';
comment on column public.messages.read_count is
  'Odalarda "kim gördü" sayacı; mark_messages_read ile korunur (500 kişilik odada dizi yerine sayaç).';

-- Tam metin arama indeksi (Faz 6a grup mesaj araması için; basit dil, stemming yok).
alter table public.messages
  add column if not exists search_vector tsvector
  generated always as (to_tsvector('simple', coalesce(body, ''))) stored;

create index if not exists messages_search_gin
  on public.messages using gin (search_vector);
create index if not exists messages_pinned_idx
  on public.messages (conversation_id, pinned_at desc)
  where pinned_at is not null;

-- -----------------------------------------------------------------------------
-- 4) Yeni tablolar — istemciye KAPALI (RLS açık, politika yok), yalnız RPC erişir
-- -----------------------------------------------------------------------------
create table if not exists public.conversation_pins (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  pinned_by uuid references auth.users (id) on delete set null,
  pinned_at timestamptz not null default now(),
  primary key (conversation_id, message_id)
);
comment on table public.conversation_pins is
  'Oda sabitlenmiş mesajları (çoklu pin). Yalnız group_* RPCleri yazar/okur.';

create table if not exists public.message_mentions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'user',
  mentioned_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
comment on table public.message_mentions is
  'Bahsedilen kişi listesi; notif_mode=mentions filtresi ve "sana bahsedildi" sayacı buradan okunur.';

create table if not exists public.group_join_requests (
  id uuid not null primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  requester_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending',
  note text,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.group_join_requests is
  'Davet kodu/oda bağlantısı üzerinden katılma isteği (yönetici onayı gereken odalar için).';

create table if not exists public.group_audit (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_user_id uuid references auth.users (id) on delete set null,
  message_id uuid references public.messages (id) on delete set null,
  reason text,
  details jsonb,
  at timestamptz not null default now()
);
comment on table public.group_audit is
  'Oda moderasyon defteri: susturma, atma, ban, rol, silme, kapama, kapasite aşımı.';

-- action beyaz listesi (ilerde yeni eylem eklemek için check genişletilir).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.group_audit'::regclass
      and conname = 'group_audit_action_check'
  ) then
    alter table public.group_audit
      add constraint group_audit_action_check
      check (action in (
        'create', 'rename', 'settings', 'add_members', 'remove_member', 'ban', 'unban',
        'set_role', 'mute', 'unmute', 'leave', 'pin', 'unpin', 'delete_message',
        'restore_message', 'report', 'archive', 'unarchive', 'transfer', 'invite_reset',
        'join_request', 'overflow', 'sync_join', 'sync_leave', 'admin_read'
      ));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.group_join_requests'::regclass
      and conname = 'group_join_requests_status_check'
  ) then
    alter table public.group_join_requests
      add constraint group_join_requests_status_check
      check (status in ('pending', 'approved', 'rejected', 'cancelled'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.message_mentions'::regclass
      and conname = 'message_mentions_kind_check'
  ) then
    alter table public.message_mentions
      add constraint message_mentions_kind_check
      check (kind in ('user', 'all'));
  end if;
end $$;

create index if not exists group_audit_conv_idx
  on public.group_audit (conversation_id, at desc);
create index if not exists message_mentions_user_idx
  on public.message_mentions (user_id, mentioned_at desc);
create index if not exists group_join_requests_conv_idx
  on public.group_join_requests (conversation_id, status, created_at desc);
create unique index if not exists group_join_requests_pending_uidx
  on public.group_join_requests (conversation_id, requester_id)
  where status = 'pending';

-- Bir bekleme satırı iki kez onaylanmasın.
alter table public.conversation_participants
  add column if not exists joined_via text;

-- RLS + ACL: hiçbir istemci erişimi yok (yalnız security definer RPCler).
do $$
declare
  t text;
begin
  foreach t in array array['conversation_pins', 'message_mentions', 'group_join_requests', 'group_audit']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 5) Oda yardımcıları (istemciye kapalı; yalnız security definer RPCler çağırır)
--
--    messaging_role_rank      : rol hiyerarşisi
--    messaging_room_of        : oda satırı + benim katılımcı durumum + politika
--                               çıkarımları (can_send, overflow, archived ...)
--    messaging_room_assert    : aynı veri + hata kapısı (token'lar sabit)
--    messaging_counterparts   : §11.2/1 — "karşı kişi" tekilliğinin array karşılığı
--
--    create or replace mevcut fonksiyonların GRANT/RLS/ACL kayıtlarına dokunmaz;
--    bu bölümde eski fonksiyonlar için bilinçli olarak grant/revoke yazılmıyor.
-- -----------------------------------------------------------------------------
create or replace function public.messaging_role_rank(p_role text)
returns integer
language sql
immutable
set search_path to 'public', 'pg_temp'
as $$
  select case p_role
    when 'owner' then 4
    when 'admin' then 3
    when 'member' then 2
    when 'guest' then 1
    else 0
  end;
$$;

-- Oda + çağıranın durumu. DM konuşması için null döner (odalara özel helper).
create or replace function public.messaging_room_of(
  p_conversation_id uuid,
  p_user_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select case when c.id is null or c.kind = 'direct' then null else jsonb_build_object(
    'conversation_id', c.id,
    'kind', c.kind,
    'title', c.title,
    'avatar_url', c.avatar_url,
    'owner_user_id', c.owner_user_id,
    'agency_id', c.agency_id,
    'is_primary', coalesce(c.is_primary, false),
    'is_platform', coalesce(c.is_platform, false),
    'archived', c.archived_at is not null,
    'archived_at', c.archived_at,
    'settings', coalesce(c.settings, '{}'::jsonb),
    'created_at', c.created_at,
    'role', cp.role,
    'banned', cp.banned_at is not null,
    'left', cp.left_at is not null,
    'notif_mode', coalesce(cp.notif_mode, 'all'),
    'mute_until', cp.mute_until,
    'muted', coalesce(cp.muted, false),
    'last_seen_message_id', cp.last_seen_message_id,
    'member_count', coalesce(cnt.n, 0),
    'member_limit', greatest(coalesce(c.member_limit, 200), 1),
    'overflow', coalesce(cnt.n, 0) >= greatest(coalesce(c.member_limit, 200), 1),
    'slow_mode_seconds', greatest(0, coalesce((c.settings ->> 'slow_mode_seconds')::int, 0)),
    'can_send', case
      when cp.user_id is null then false
      when c.archived_at is not null then false
      when cp.banned_at is not null or cp.left_at is not null then false
      when coalesce((c.settings ->> 'announcement_only')::boolean, false)
        then public.messaging_role_rank(cp.role) >= 3
      when public.messaging_role_rank(cp.role) >= 3 then true
      when cp.role = 'member'
        then coalesce(nullif(c.settings ->> 'can_send', ''), 'all') in ('all', 'members')
      else coalesce(nullif(c.settings ->> 'can_send', ''), 'all') = 'all'
    end,
    -- Davet kodu yalnız yöneticiye sızar.
    'invite_code', case when public.messaging_role_rank(cp.role) >= 3 then c.invite_code end,
    'my_rank', public.messaging_role_rank(cp.role)
  ) end
  from (select 1) one
  left join lateral (
    select c0.id, c0.kind, c0.title, c0.avatar_url, c0.owner_user_id, c0.agency_id,
           c0.is_primary, c0.is_platform, c0.archived_at, c0.settings, c0.created_at,
           c0.member_limit, c0.invite_code
    from public.conversations c0
    where c0.id = p_conversation_id
  ) c on true
  left join public.conversation_participants cp
    on cp.conversation_id = c.id and cp.user_id = p_user_id
  left join lateral (
    select count(*)::int as n
    from public.conversation_participants m
    where m.conversation_id = c.id
      and m.left_at is null
      and m.banned_at is null
  ) cnt on true
  where c.id is not null;
$$;

-- Yönetim işlemleri için kapı: dönen jsonb messaging_room_of ile aynı sözleşmede.
create or replace function public.messaging_room_assert(
  p_conversation_id uuid,
  p_user_id uuid,
  p_min_role text default 'member'
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_room jsonb;
begin
  if p_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select public.messaging_room_of(p_conversation_id, p_user_id) into v_room;
  if v_room is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;
  if (v_room ->> 'banned') = 'true' then
    raise exception 'room_banned' using errcode = '42501';
  end if;
  if (v_room ->> 'left') = 'true' or v_room ->> 'role' is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if p_min_role <> 'any'
     and public.messaging_role_rank(v_room ->> 'role') < public.messaging_role_rank(p_min_role) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return v_room;
end;
$$;

-- §11.2/1: çok kişilik sohbette "karşı taraflar" kümesi (DM'de tek elemanlı döner).
create or replace function public.messaging_counterparts(
  p_conversation_id uuid,
  p_user_id uuid
)
returns uuid[]
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select coalesce(array_agg(cp.user_id), '{}'::uuid[])
  from public.conversation_participants cp
  join public.conversations c on c.id = cp.conversation_id
  where cp.conversation_id = p_conversation_id
    and cp.user_id is distinct from p_user_id
    and c.kind = 'direct';
$$;

-- DM sohbelerinde tek bir karşı kişi vardır; odalarda "karşi kişi" tanımsız olduğundan
-- null döner. Bu, messaging_peer_of'u kullanan tüm yolları (send_message,
-- send_chat_gift, get_messages, account_is_hidden kapıları) odalarda güvenli kılar:
-- hiçbir yardım "rastgele bir üye"yi karşı taraf sanmaz.
create or replace function public.messaging_peer_of(p_conversation_id uuid, p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select cp.user_id
  from public.conversation_participants cp
  join public.conversations c on c.id = cp.conversation_id
  where cp.conversation_id = p_conversation_id
    and cp.user_id <> p_user_id
    and c.kind = 'direct'
  limit 1;
$$;

-- Denetim defterine tek satır.
create or replace function public.messaging_room_audit(
  p_conversation_id uuid,
  p_actor_id uuid,
  p_action text,
  p_target_user_id uuid default null,
  p_message_id uuid default null,
  p_reason text default null,
  p_details jsonb default null
)
returns void
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$
  insert into public.group_audit
    (conversation_id, actor_id, action, target_user_id, message_id, reason, details)
  values
    (p_conversation_id, p_actor_id, p_action, p_target_user_id, p_message_id,
     nullif(btrim(coalesce(p_reason, '')), ''), p_details);
$$;

-- -----------------------------------------------------------------------------
-- 6) send_message: grup dalı (üyelik + rol + ban + arşiv + yavaş mod + @mention)
--
--    DM gövdesi canlıdan birebir korundu: whitelist, kota, rate limit (20/10sn),
--    konum doğrulaması, reply kontrolü, client_id idempotency, makbuz ve özet
--    güncellemesi aynı sırayla çalışır. Odalarda rate limit 10/10sn (§11.7).
--    'system' mesajları bu kapıdan YAZILAMAZ (yalnızca group_* RPCleri kendi
--    insert'leriyle üretir) → kullanıcı sahte sistem mesajı üretemez.
-- -----------------------------------------------------------------------------
create or replace function public.send_message(
  p_conversation_id uuid,
  p_client_id uuid,
  p_body text default null,
  p_kind text default 'text',
  p_reply_to uuid default null,
  p_attachment jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_peer uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_id uuid;
  v_recent integer;
  v_attachment_kind text;
  v_attachment_url text;
  v_metadata jsonb;
  v_latitude double precision;
  v_longitude double precision;
  v_conv_kind text;
  v_room jsonb;
  v_slow integer := 0;
  v_last_mine timestamptz;
  v_limit integer := 20;
  v_everyone boolean := false;
  v_users uuid[] := '{}'::uuid[];
  v_reply_author uuid;
  v_mentions jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select c.kind into v_conv_kind
  from public.conversations c
  where c.id = p_conversation_id;
  if v_conv_kind is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  if v_conv_kind = 'direct' then
    v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
    if v_peer is null then
      raise exception 'invalid_conversation' using errcode = '22023';
    end if;
    if public.account_is_hidden(v_peer) then
      raise exception 'peer_unavailable' using errcode = '22023';
    end if;
    perform public.messaging_assert_not_blocked(v_uid, v_peer);
  else
    v_room := public.messaging_room_of(p_conversation_id, v_uid);
    if v_room is null or (v_room ->> 'archived') = 'true' then
      raise exception 'room_closed' using errcode = '42501';
    end if;
    if (v_room ->> 'banned') = 'true' then
      raise exception 'room_banned' using errcode = '42501';
    end if;
    if (v_room ->> 'left') = 'true' then
      raise exception 'not_a_member' using errcode = '42501';
    end if;
    if (v_room ->> 'can_send') is distinct from 'true' then
      raise exception 'room_read_only' using errcode = '42501';
    end if;
    v_slow := coalesce((v_room ->> 'slow_mode_seconds')::int, 0);
    v_limit := 10;
  end if;

  if p_client_id is null then
    raise exception 'client_id_required' using errcode = '22023';
  end if;
  if p_kind not in ('text', 'image', 'video', 'audio', 'file', 'location') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) < 1) then
    raise exception 'empty_message' using errcode = '22023';
  end if;
  if p_kind <> 'text' and v_conv_kind <> 'direct'
     and coalesce((v_room -> 'settings' ->> 'allow_media'), 'true') = 'false' then
    raise exception 'room_media_disabled' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_uid
      and client_id = p_client_id
  ) then
    perform public.assert_message_quota(v_uid);
  end if;

  if p_kind = 'location' then
    if p_attachment is null
       or jsonb_typeof(p_attachment) <> 'object'
       or p_attachment ->> 'kind' is distinct from 'location' then
      raise exception 'location_required' using errcode = '22023';
    end if;
    begin
      v_latitude := (p_attachment ->> 'latitude')::double precision;
      v_longitude := (p_attachment ->> 'longitude')::double precision;
    exception when others then
      raise exception 'invalid_location' using errcode = '22023';
    end;
    if v_latitude is null or v_longitude is null
       or v_latitude < -90 or v_latitude > 90
       or v_longitude < -180 or v_longitude > 180 then
      raise exception 'invalid_location' using errcode = '22023';
    end if;
    v_metadata := jsonb_build_object(
      'latitude', v_latitude,
      'longitude', v_longitude,
      'label', nullif(btrim(coalesce(p_attachment ->> 'label', '')), '')
    );
  end if;

  select count(*) into v_recent
  from public.messages
  where sender_id = v_uid
    and conversation_id = p_conversation_id
    and created_at > now() - interval '10 seconds';
  if v_recent >= v_limit then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  if v_slow > 0 then
    select max(m.created_at) into v_last_mine
    from public.messages m
    where m.conversation_id = p_conversation_id
      and m.sender_id = v_uid;
    if v_last_mine is not null
       and v_last_mine > now() - make_interval(secs => v_slow) then
      raise exception 'slow_mode' using errcode = '54000';
    end if;
  end if;

  if p_reply_to is not null and not exists (
    select 1 from public.messages
    where id = p_reply_to and conversation_id = p_conversation_id
  ) then
    raise exception 'invalid_reply' using errcode = '22023';
  end if;

  -- Oda bahsetmeleri: @kullanıcı_adı (üye olanlar) + @tüm ekip (yalnız owner/admin).
  if v_conv_kind <> 'direct' and v_body is not null then
    if lower(v_body) ~ '@(everyone|herkes|tüm ekip|tüm_ekip)' then
      if public.messaging_role_rank(v_room ->> 'role') < 3 then
        raise exception 'mention_all_denied' using errcode = '42501';
      end if;
      v_everyone := true;
    end if;

    select coalesce(array_agg(m.user_id), '{}'::uuid[]) into v_users
    from public.profiles pr
    join public.conversation_participants m
      on m.user_id = pr.id and m.conversation_id = p_conversation_id
    where pr.username is not null
      and char_length(pr.username) >= 3
      and m.user_id <> v_uid
      and m.left_at is null
      and m.banned_at is null
      and position('@' || pr.username in v_body) > 0;

    if p_reply_to is not null then
      select m.sender_id into v_reply_author
      from public.messages m
      where m.id = p_reply_to;
      if v_reply_author is not null and v_reply_author <> v_uid then
        v_users := array_append(v_users, v_reply_author);
      end if;
    end if;

    if v_everyone or coalesce(array_length(v_users, 1), 0) > 0 then
      v_mentions := jsonb_build_object(
        'all', v_everyone,
        'users', coalesce((select jsonb_agg(distinct u)
                           from unnest(v_users) as u), '[]'::jsonb)
      );
    end if;
  end if;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, reply_to_id, mentions
  )
  values (p_conversation_id, v_uid, p_client_id, v_body, p_kind, p_reply_to, v_mentions)
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id
    from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_uid
      and client_id = p_client_id;
  end if;

  if p_attachment is not null and jsonb_typeof(p_attachment) = 'object' then
    v_attachment_kind := p_attachment ->> 'kind';
    v_attachment_url := p_attachment ->> 'url';
    if v_attachment_kind in ('image', 'video', 'audio', 'file', 'location')
       and v_attachment_url like 'https://%' then
      insert into public.message_attachments (
        message_id, kind, url, storage_key, file_name,
        content_type, size_bytes, duration_ms, width, height, metadata
      )
      values (
        v_id,
        v_attachment_kind,
        v_attachment_url,
        nullif(p_attachment ->> 'storage_key', ''),
        nullif(p_attachment ->> 'file_name', ''),
        nullif(p_attachment ->> 'content_type', ''),
        nullif(p_attachment ->> 'size_bytes', '')::bigint,
        nullif(p_attachment ->> 'duration_ms', '')::integer,
        nullif(p_attachment ->> 'width', '')::integer,
        nullif(p_attachment ->> 'height', '')::integer,
        v_metadata
      )
      on conflict do nothing;
    end if;
  end if;

  -- Bahsedilen kişiler (rows) — @tüm ekip satır üretmez, fan-out mentions jsonb okur.
  if v_mentions is not null and jsonb_typeof(v_mentions -> 'users') = 'array' then
    insert into public.message_mentions (message_id, user_id, kind)
    select v_id, mu::uuid, 'user'
    from jsonb_array_elements_text(v_mentions -> 'users') as mm(mu)
    on conflict (message_id, user_id) do nothing;
  end if;

  insert into public.message_receipts (message_id, user_id)
  select v_id, user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where message_id = v_id and user_id = v_uid;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_id),
      last_message_preview = left(
        coalesce(v_body, nullif(p_attachment ->> 'label', ''), '[' || p_kind || ']'),
        140
      ),
      last_message_kind = p_kind
  where id = p_conversation_id;

  return public.messaging_message_json(v_id);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 7) list_conversations: oda kartı (kind + room), DM kartı AYNEN eski sözleşmede
--
--    §11.2/3: eski gövde ikinci katılımcıya join atıp "kişi başına bir kart"
--    üretiyordu; odalar o yolla çoğalır. Çözüm: DM kolu `c.kind = 'direct'` ile
--    sınırlandı (davranış birebir korunur), odalar ayrı kolda TEK satır olur ve
--    `room` nesnesi messaging_room_of ile aynı sözleşmeyi taşır.
-- -----------------------------------------------------------------------------
create or replace function public.list_conversations(p_conversation_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with me as (
    select (select auth.uid()) as uid
  ),
  dm as (
    select
      jsonb_build_object(
        'id', c.id,
        'kind', 'direct',
        'room', null,
        'peer', jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'first_name', p.first_name,
          'last_name', p.last_name,
          'avatar_url', p.avatar_url,
          'country_code', p.country_code,
          'language', pv.language
        ),
        'online', (up.last_seen_at is not null
          and up.last_seen_at > now() - interval '90 seconds'),
        'last_seen_at', case
          when coalesce(pv.show_last_seen, true) then up.last_seen_at
          else null
        end,
        'unread_count', (
          select count(*)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
            and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
            and not exists (
              select 1 from public.message_deletions md
              where md.message_id = m.id and md.user_id = me.uid
            )
        ),
        'pinned', cp.pinned,
        'archived', cp.archived,
        'muted', cp.muted,
        'last_read_at', cp.last_read_at,
        'last_message_at', c.last_message_at,
        'last_message_preview', c.last_message_preview,
        'last_message_kind', c.last_message_kind
      ) as item,
      c.last_message_at
    from public.conversation_participants cp
    cross join me
    join public.conversations c
      on c.id = cp.conversation_id and c.kind = 'direct'
    join public.conversation_participants other
      on other.conversation_id = c.id and other.user_id <> me.uid
    join public.profiles p on p.id = other.user_id
    left join public.profiles_private pv on pv.user_id = other.user_id
    left join public.user_presence up on up.user_id = other.user_id
    where cp.user_id = me.uid
      and (p_conversation_id is null or c.id = p_conversation_id)
      -- Yasaklı / silinmiş karşı tarafla sohbet hiçbir yerde görünmez.
      and not public.account_is_hidden(other.user_id)
      -- Silinen sohbet, karşı taraf yeni bir mesaj gönderene kadar gizli kalır.
      and (
        p_conversation_id is not null
        or cp.deleted_at is null
        or (c.last_message_at is not null and c.last_message_at > cp.deleted_at)
      )
  ),
  room as (
    select
      jsonb_build_object(
        'id', c.id,
        'kind', c.kind,
        'peer', null,
        'room', coalesce(
          public.messaging_room_of(c.id, me.uid),
          jsonb_build_object('conversation_id', c.id, 'title', c.title)
        ) || jsonb_build_object(
          'agency_name', a.name,
          'agency_slug', a.slug,
          'agency_username', ai.username,
          'agency_logo_url', a.logo_url,
          'agency_cover_url', a.cover_url,
          'platform_room', coalesce(c.is_platform, false)
        ),
        'online', false,
        'last_seen_at', null,
        'unread_count', (
          select count(*)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
            and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
            and not exists (
              select 1 from public.message_deletions md
              where md.message_id = m.id and md.user_id = me.uid
            )
        ),
        'first_unread_at', (
          select min(m.created_at)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
        ),
        'pinned', cp.pinned,
        'archived', cp.archived or c.archived_at is not null,
        'muted', cp.muted or (cp.mute_until is not null and cp.mute_until > now()),
        'notif_mode', cp.notif_mode,
        'mute_until', cp.mute_until,
        'last_read_at', cp.last_read_at,
        'last_message_at', c.last_message_at,
        'last_message_preview', c.last_message_preview,
        'last_message_kind', c.last_message_kind,
        'last_message_sender', (
          select coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
                          pr.username, 'Sigo')
          from public.messages m
          left join public.profiles pr on pr.id = m.sender_id
          where m.conversation_id = c.id
          order by m.created_at desc
          limit 1
        )
      ) as item,
      c.last_message_at
    from public.conversation_participants cp
    cross join me
    join public.conversations c
      on c.id = cp.conversation_id and c.kind <> 'direct'
    left join public.agencies a on a.id = c.agency_id
    left join public.profiles ai on ai.id = a.agency_user_id
    where cp.user_id = me.uid
      and cp.left_at is null
      and cp.banned_at is null
      and (p_conversation_id is null or c.id = p_conversation_id)
      and (
        p_conversation_id is not null
        or cp.deleted_at is null
        or (c.last_message_at is not null and c.last_message_at > cp.deleted_at)
      )
  )
  select coalesce(jsonb_agg(item order by last_message_at desc nulls last), '[]'::jsonb)
  from (
    select item, last_message_at from dm
    union all
    select item, last_message_at from room
  ) threads;
$function$;

-- -----------------------------------------------------------------------------
-- 8) get_messages: odalarda "karşı taraf gizli" kapısı uygulanmaz (§11.2/4)
-- -----------------------------------------------------------------------------
create or replace function public.get_messages(
  p_conversation_id uuid,
  p_before timestamp with time zone default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 50));
  v_hidden_from timestamptz;
  v_peer uuid;
  v_conv_kind text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select c.kind into v_conv_kind
  from public.conversations c
  where c.id = p_conversation_id;
  if v_conv_kind is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  -- Yalnız DM'de karşı taraftır; odalarda messaging_peer_of null döner ama eski
  -- davranışı korumak için kapıyı doğrudan kind ile koşulluyoruz.
  if v_conv_kind = 'direct' then
    v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
    if v_peer is not null and public.account_is_hidden(v_peer) then
      raise exception 'conversation_not_found' using errcode = 'P0002';
    end if;
  end if;

  select coalesce(deleted_at, 'epoch'::timestamptz) into v_hidden_from
  from public.conversation_participants
  where conversation_id = p_conversation_id and user_id = v_uid;

  return (
    with picked as (
      select m.id, m.created_at
      from public.messages m
      where m.conversation_id = p_conversation_id
        and m.created_at > coalesce(v_hidden_from, 'epoch'::timestamptz)
        and (p_before is null or m.created_at < p_before)
        and not public.account_is_hidden(m.sender_id)
        and not exists (
          select 1 from public.message_deletions md
          where md.message_id = m.id and md.user_id = v_uid
        )
      order by m.created_at desc
      limit v_limit + 1
    ),
    trimmed as (
      select id, created_at from picked order by created_at desc limit v_limit
    )
    select jsonb_build_object(
      'messages', coalesce((
        select jsonb_agg(public.messaging_message_json(id) order by created_at desc)
        from trimmed
      ), '[]'::jsonb),
      'has_more', (select count(*) > v_limit from picked)
    )
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 9) mark_messages_read: odalarda "nerede kalmıştım" ayracı + görüldü sayacı
-- -----------------------------------------------------------------------------
create or replace function public.mark_messages_read(
  p_conversation_id uuid,
  p_up_to timestamp with time zone default now()
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_show_receipts boolean := true;
  v_is_room boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  select coalesce(show_read_receipts, true) into v_show_receipts
  from public.profiles_private where user_id = v_uid;

  select c.kind <> 'direct' into v_is_room
  from public.conversations c
  where c.id = p_conversation_id;

  update public.conversation_participants
  set last_read_at = greatest(coalesce(last_read_at, 'epoch'::timestamptz), p_up_to),
      last_delivered_at = greatest(coalesce(last_delivered_at, 'epoch'::timestamptz), p_up_to)
  where conversation_id = p_conversation_id and user_id = v_uid;

  if v_show_receipts then
    update public.message_receipts rc
    set delivered_at = coalesce(rc.delivered_at, now()),
        read_at = coalesce(rc.read_at, now())
    where rc.user_id = v_uid
      and rc.read_at is null
      and rc.message_id in (
        select m.id from public.messages m
        where m.conversation_id = p_conversation_id
          and m.sender_id <> v_uid
          and m.created_at <= p_up_to
      );
  end if;

  if coalesce(v_is_room, false) then
    -- "Nerede kalmıştım": son okunan mesajın kimliği (istemci ayraç için kullanır).
    update public.conversation_participants cp
    set last_seen_message_id = (
      select m.id
      from public.messages m
      where m.conversation_id = p_conversation_id
        and m.created_at <= p_up_to
      order by m.created_at desc
      limit 1
    )
    where cp.conversation_id = p_conversation_id and cp.user_id = v_uid;

    -- Odada okuyan kişi sayısını üsten yuvarlak tut: katılımcı sayısı kadar olabilir.
    update public.messages m
    set read_count = (
      select count(*)::int
      from public.message_receipts rc
      where rc.message_id = m.id and rc.read_at is not null
    )
    where m.conversation_id = p_conversation_id
      and m.created_at <= p_up_to
      and m.sender_id <> v_uid
      and m.read_count < (
        select count(*)::int
        from public.message_receipts rc
        where rc.message_id = m.id and rc.read_at is not null
      );
  end if;

  update public.notifications
  set read_at = coalesce(read_at, now())
  where user_id = v_uid
    and kind = 'message'
    and entity_id = p_conversation_id
    and read_at is null;

  return jsonb_build_object('ok', true);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 10) delete_message: oda yöneticisi (owner/admin) başkasının mesajını silebilir
--     §11.7: moderatör silmesi `deleted_by_moderator` + denetim kaydı + haber.
-- -----------------------------------------------------------------------------
create or replace function public.delete_message(p_message_id uuid, p_for_all boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_room jsonb;
  v_is_room boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_row from public.messages where id = p_message_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);

  select c.kind <> 'direct' into v_is_room
  from public.conversations c
  where c.id = v_row.conversation_id;

  if not p_for_all then
    insert into public.message_deletions (message_id, user_id)
    values (p_message_id, v_uid)
    on conflict do nothing;
    return jsonb_build_object('ok', true, 'for_all', false);
  end if;

  if v_row.sender_id <> v_uid then
    -- Kendi mesajı değilse yalnız odada yönetici (owner/admin) silebilir; DM'de yasak.
    if coalesce(v_is_room, false) then
      v_room := public.messaging_room_of(v_row.conversation_id, v_uid);
      if v_room is null or public.messaging_role_rank(v_room ->> 'role') < 3 then
        raise exception 'forbidden' using errcode = '42501';
      end if;
    else
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  update public.messages
  set deleted_at = now(),
      deleted_for_all = true,
      deleted_by_moderator = deleted_by_moderator or (v_row.sender_id <> v_uid)
  where id = p_message_id;

  update public.conversations
  set last_message_preview = null
  where id = v_row.conversation_id
    and last_message_at = v_row.created_at;

  if coalesce(v_is_room, false) and v_row.sender_id <> v_uid then
    perform public.messaging_room_audit(
      v_row.conversation_id, v_uid, 'delete_message', v_row.sender_id, p_message_id, null,
      jsonb_build_object('preview', left(coalesce(v_row.body, ''), 80))
    );
    if v_row.sender_id is not null then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_row.sender_id,
        'system',
        'room_msg_deleted:' || p_message_id::text,
        jsonb_build_object(
          'title', coalesce(v_room ->> 'title', 'Sigo'),
          'body', case
            when (select pp.language = 'tr' from public.profiles_private pp where pp.user_id = v_row.sender_id)
              then 'Mesajın bir oda yöneticisi tarafından silindi.'
            else 'Your message was removed by a room moderator.'
          end,
          'data', jsonb_build_object(
            'deep_link', '/chat/' || v_row.conversation_id::text,
            'type', 'room_message_removed',
            'conversation_id', v_row.conversation_id::text,
            'message_id', p_message_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'for_all', true);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 11) Push fan-out: odalar için bahsetme/susturma filtresi + zaman kovalı tekilleştirme
--
--     §11.6/7: DM'de `message:<mesaj>:<kişi>` her mesaj için ayrı push üretir; 500
--     kişilik odada bu mesaj başına kişi başına push demektir. Odalarda anahtar
--     `group:<oda>:<kişi>:<60sn>` olur ve aynı dakikadaki mesajlar TEK satırda
--     birleşir (en yeni içerik kazanır, DM davranışı değişmez).
--    notif_mode: 'mute' hiç, 'mentions' yalnız @bahsetme/@tüm ekip/yanıt, 'all' hepsi.
-- -----------------------------------------------------------------------------
create or replace function public.notifications_on_message()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_rec record;
  v_preview text := left(coalesce(new.body, ''), 140);
  v_username text;
  v_lang text;
  v_title text;
  v_body text;
  v_kind text := 'direct';
begin
  if new.kind = 'system' or new.deleted_at is not null then
    return new;
  end if;

  select c.kind into v_kind
  from public.conversations c
  where c.id = new.conversation_id;

  if v_kind is distinct from 'direct' and v_kind is not null then
    perform public.notifications_room_fanout(new.id);
    return new;
  end if;

  select pr.username into v_username
  from public.profiles pr
  where pr.id = new.sender_id;

  for v_rec in
    select cp.user_id, cp.muted
    from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id
      and cp.user_id <> new.sender_id
  loop
    if coalesce(v_rec.muted, false) then
      continue;
    end if;
    if public.feed_blocked(v_rec.user_id, new.sender_id) then
      continue;
    end if;
    if not public.notifications_enabled(v_rec.user_id, 'message') then
      continue;
    end if;

    -- Kayıtlı ve etkin cihazı olmayan kullanıcı için kuyruk şişirilmez.
    if not exists (
      select 1 from public.push_devices d
      where d.user_id = v_rec.user_id and not d.disabled
    ) then
      continue;
    end if;

    select pp.language into v_lang
    from public.profiles_private pp
    where pp.user_id = v_rec.user_id;

    v_title := case
      when v_username is not null and v_username <> '' then '@' || v_username
      when v_lang = 'tr' then 'Yeni mesaj'
      else 'New message'
    end;

    v_body := case
      when char_length(v_preview) > 0 then v_preview
      when new.kind = 'image' then
        case when v_lang = 'tr' then 'Sana bir fotoğraf gönderdi.' else 'Sent you a photo.' end
      when new.kind = 'video' then
        case when v_lang = 'tr' then 'Sana bir video gönderdi.' else 'Sent you a video.' end
      when new.kind = 'audio' then
        case when v_lang = 'tr' then 'Sana bir ses kaydı gönderdi.' else 'Sent you a voice message.' end
      when new.kind = 'file' then
        case when v_lang = 'tr' then 'Sana bir dosya gönderdi.' else 'Sent you a file.' end
      when new.kind = 'gift' then
        case when v_lang = 'tr' then 'Sana bir hediye gönderdi.' else 'Sent you a gift.' end
      else
        case when v_lang = 'tr' then 'Sana bir mesaj gönderdi.' else 'Sent you a message.' end
    end;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_rec.user_id,
      'message',
      'message:' || new.id::text || ':' || v_rec.user_id::text,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/chat/' || new.conversation_id::text,
          'type', 'message',
          'conversation_id', new.conversation_id::text,
          'message_id', new.id::text,
          'sender_id', new.sender_id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end loop;

  return new;
end;
$function$;

-- Oda fan-out'u: ana tetikleyiciden ayrıldı (okunabilirlik + DM yoluna dokunmamak için).
-- Tetikleyici fonksiyonları normal çağrı ile çalışmadığından bu sıradan bir fonksiyondur.
create or replace function public.notifications_room_fanout(p_message_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_message public.messages;
  v_room_title text;
  v_rec record;
  v_preview text;
  v_lang text;
  v_tr boolean;
  v_sender text;
  v_title text;
  v_body text;
  v_bucket integer;
  v_everyone boolean := false;
  v_sent integer := 0;
begin
  select m.* into v_message from public.messages m where m.id = p_message_id;
  if not found or v_message.kind = 'system' or v_message.deleted_at is not null then
    return 0;
  end if;

  select c.title into v_room_title
  from public.conversations c
  where c.id = v_message.conversation_id;

  select coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
                  pr.username, 'Sigo')
  into v_sender
  from public.profiles pr
  where pr.id = v_message.sender_id;

  v_preview := left(coalesce(v_message.body, ''), 140);
  v_everyone := coalesce((v_message.mentions ->> 'all')::boolean, false);
  v_bucket := floor(extract(epoch from now()) / 60)::int;

  for v_rec in
    select cp.user_id,
           cp.muted,
           cp.notif_mode,
           cp.mute_until,
           -- Bahsedme mesaj satırından okunur: message_mentions kaydı mesaj
           -- insert'inden SONRA yazıldığı için AFTER tetikleyicisi o an henüz görmez.
           (
             exists (
               select 1 from jsonb_array_elements_text(
                 case when jsonb_typeof(v_message.mentions -> 'users') = 'array'
                      then v_message.mentions -> 'users'
                      else '[]'::jsonb end
               ) as mu(uid)
               where mu.uid = cp.user_id::text
             )
             or exists (
               select 1 from public.message_mentions mm
               where mm.message_id = v_message.id and mm.user_id = cp.user_id
             )
           ) as mentioned,
           (v_message.reply_to_id is not null and exists (
              select 1 from public.messages r
              where r.id = v_message.reply_to_id and r.sender_id = cp.user_id
           )) as replied
    from public.conversation_participants cp
    where cp.conversation_id = v_message.conversation_id
      and cp.user_id <> v_message.sender_id
      and cp.left_at is null
      and cp.banned_at is null
  loop
    if coalesce(v_rec.muted, false) then
      continue;
    end if;
    if v_rec.mute_until is not null and v_rec.mute_until > now() then
      continue;
    end if;
    if v_rec.notif_mode = 'mute' then
      continue;
    end if;
    if v_rec.notif_mode = 'mentions' and not (v_rec.mentioned or v_rec.replied or v_everyone) then
      continue;
    end if;
    -- §11.7: DM bloğu oda mesajını engellemez, ama spam push üretmez.
    if public.feed_blocked(v_rec.user_id, v_message.sender_id) then
      continue;
    end if;
    if not public.notifications_enabled(v_rec.user_id, 'message') then
      continue;
    end if;
    if not exists (
      select 1 from public.push_devices d
      where d.user_id = v_rec.user_id and not d.disabled
    ) then
      continue;
    end if;

    select pp.language into v_lang
    from public.profiles_private pp
    where pp.user_id = v_rec.user_id;
    v_tr := (v_lang = 'tr');

    if v_rec.notif_mode = 'mentions' and v_rec.mentioned and not v_everyone then
      v_title := (v_sender || ' · ' || coalesce(v_room_title, 'Sigo')) ||
                 case when v_tr then ' — senden bahsetti' else ' mentioned you' end;
    else
      v_title := v_sender || ' · ' || coalesce(v_room_title, 'Sigo');
    end if;

    v_body := case
      when char_length(v_preview) > 0 then v_preview
      when v_message.kind = 'image' then case when v_tr then '[Fotoğraf]' else '[Photo]' end
      when v_message.kind = 'video' then case when v_tr then '[Video]' else '[Video]' end
      when v_message.kind = 'audio' then case when v_tr then '[Ses kaydı]' else '[Voice message]' end
      when v_message.kind = 'file' then case when v_tr then '[Dosya]' else '[File]' end
      when v_message.kind = 'gift' then case when v_tr then '[Hediye]' else '[Gift]' end
      when v_message.kind = 'location' then case when v_tr then '[Konum]' else '[Location]' end
      else case when v_tr then 'Yeni mesaj' else 'New message' end
    end;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_rec.user_id,
      'message',
      'group:' || v_message.conversation_id::text || ':' || v_rec.user_id::text || ':' || v_bucket::text,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/chat/' || v_message.conversation_id::text,
          'type', 'message',
          'room', true,
          'conversation_id', v_message.conversation_id::text,
          'message_id', v_message.id::text,
          'sender_id', v_message.sender_id::text
        )
      )
    )
    on conflict (dedupe_key) do update
      set payload = excluded.payload,
          created_at = now()
      where push_queue.status = 'queued';

    if found then
      v_sent := v_sent + 1;
    end if;
  end loop;

  return v_sent;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 12) Oda çekirdeği: katılımcı ekleme, sistem mesajı, yetki çözümleme
-- -----------------------------------------------------------------------------

-- Katılımcı ekleme/terfi çekirdeği. Idempotent; kapasite aşımında satır açmaz.
-- Dönüş: added | promoted | existing | revived | banned | left | overflow | skipped
create or replace function public.messaging_room_add(
  p_conversation_id uuid,
  p_user_id uuid,
  p_role text default 'member',
  p_notif_mode text default 'all',
  p_joined_via text default 'manual'
)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_row public.conversation_participants;
  v_is_room boolean;
  v_room jsonb;
  v_role text := case when p_role in ('owner', 'admin', 'member', 'guest') then p_role else 'member' end;
begin
  if p_conversation_id is null or p_user_id is null then
    return 'skipped';
  end if;

  select c.kind <> 'direct' into v_is_room
  from public.conversations c
  where c.id = p_conversation_id;
  if v_is_room is null then
    return 'missing_room';
  end if;
  if not v_is_room then
    return 'skipped';
  end if;

  select * into v_row
  from public.conversation_participants
  where conversation_id = p_conversation_id and user_id = p_user_id;

  if found then
    if v_row.banned_at is not null then
      return 'banned';
    end if;

    if v_row.left_at is not null then
      -- Ayrılan kişi otomatik geri dönmez (§11.6.1); yönetici çağrısı canlandırır.
      if p_joined_via = 'sync' then
        return 'left';
      end if;
      update public.conversation_participants
      set left_at = null,
          role = v_role,
          notif_mode = coalesce(nullif(p_notif_mode, ''), notif_mode),
          joined_via = p_joined_via
      where conversation_id = p_conversation_id and user_id = p_user_id;
      return 'revived';
    end if;

    if public.messaging_role_rank(v_role) > public.messaging_role_rank(v_row.role) then
      update public.conversation_participants
      set role = v_role
      where conversation_id = p_conversation_id and user_id = p_user_id;
      return 'promoted';
    end if;

    return 'existing';
  end if;

  v_room := public.messaging_room_of(p_conversation_id, p_user_id);
  if (v_room ->> 'overflow') = 'true' then
    perform public.messaging_room_audit(
      p_conversation_id, null, 'overflow', p_user_id, null, null,
      jsonb_build_object('member_limit', v_room ->> 'member_limit', 'via', p_joined_via)
    );
    return 'overflow';
  end if;

  insert into public.conversation_participants
    (conversation_id, user_id, role, notif_mode, joined_via)
  values
    (p_conversation_id, p_user_id, v_role,
     case when p_notif_mode in ('all', 'mentions', 'mute') then p_notif_mode else 'all' end,
     p_joined_via)
  on conflict (conversation_id, user_id) do nothing;

  if not found then
    return 'existing';
  end if;
  return 'added';
end;
$function$;

-- Oda içi sistem mesajı (istemci ortalanmış gri satır olarak basar; push üretmez,
-- notifications_on_message kind='system' için erken çıkar).
create or replace function public.messaging_room_system(
  p_conversation_id uuid,
  p_author_id uuid,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_id uuid;
  v_text text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if v_text is null then
    return null;
  end if;

  insert into public.messages (conversation_id, sender_id, client_id, body, kind)
  values (p_conversation_id, p_author_id, gen_random_uuid(), left(v_text, 400), 'system')
  returning id into v_id;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_id),
      last_message_preview = left(v_text, 140),
      last_message_kind = 'system'
  where id = p_conversation_id;

  return v_id;
end;
$function$;

-- Çağıranın yönetebildiği ajansı çözer; null = yetki yok.
--   p_need = 'manage' → owner/admin veya platform yöneticisi
--   p_need = 'create' → owner/admin, izinli manager veya platform yöneticisi
create or replace function public.agency_room_actor_agency(
  p_user_id uuid,
  p_agency_id uuid default null,
  p_need text default 'manage'
)
returns uuid
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_id uuid;
begin
  if p_user_id is null then
    return null;
  end if;

  -- 1) Platform yöneticisi: her ajans için oda kurar/senkronize eder.
  if public.admin_has_permission(p_user_id, 'agencies.manage') then
    if p_agency_id is not null and exists (select 1 from public.agencies a where a.id = p_agency_id) then
      return p_agency_id;
    end if;
    if p_agency_id is null then
      return null;
    end if;
  end if;

  -- 2) Ajansın kimlik hesabı (agencies.agency_user_id) veya kurucu kişisi.
  --    Canlıda her ajansın agency_members owner satırı da vardır; kolon yedek
  --    güvenli yoldur (kadro satırı silinse oda yönetimi kilitlenmez).
  select a.id into v_id
  from public.agencies a
  where (a.agency_user_id = p_user_id or a.owner_user_id = p_user_id)
    and (p_agency_id is null or a.id = p_agency_id)
  order by (a.status = 'active') desc, a.created_at asc
  limit 1;
  if v_id is not null then
    return v_id;
  end if;

  -- 3) Kişi hesap: agency_members üzerinden.
  select am.agency_id into v_id
  from public.agency_members am
  join public.agencies a on a.id = am.agency_id
  where am.user_id = p_user_id
    and am.status = 'active'
    and (p_agency_id is null or am.agency_id = p_agency_id)
    and a.status = 'active'
    and (
      am.agency_role in ('owner', 'admin')
      or (p_need = 'create' and am.agency_role = 'manager' and coalesce(a.manager_group_creation, false))
    )
  order by (am.agency_role::text = 'owner') desc, am.joined_at asc
  limit 1;

  return v_id;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 13) Ajansın resmî (ana) odası: yoksa kurar
--
--     Tetikleyici, davet kabul yolları, yönetici paneli ve backfill AYNI fonksiyonu
--     çağırır → hiçbir bağlama yolu odayı kaçırmaz (§11.6.1).
-- -----------------------------------------------------------------------------
create or replace function public.agency_room_ensure(p_agency_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_agency public.agencies;
  v_official uuid := public.official_account_user('sigo');
  v_conv uuid;
  v_existing uuid;
  v_lang boolean := true;
begin
  if p_agency_id is null then
    raise exception 'agency_required' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select c.id into v_existing
  from public.conversations c
  where c.agency_id = p_agency_id and c.is_primary and c.archived_at is null
  limit 1;

  if v_existing is not null then
    return jsonb_build_object(
      'conversation_id', v_existing,
      'agency_id', p_agency_id,
      'created', false,
      'room', public.messaging_room_of(v_existing, (select auth.uid()))
    );
  end if;

  v_lang := coalesce(v_agency.primary_language, 'tr') = 'tr';

  insert into public.conversations (
    kind, title, avatar_url, owner_user_id, agency_id, settings,
    is_primary, is_platform, member_limit, created_by_admin, created_by
  )
  values (
    'agency',
    left(coalesce(nullif(btrim(v_agency.name), ''), 'Ajans'), 80) ||
      case when v_lang then ' Odası' else ' Room' end,
    case when v_agency.logo_url like 'https://%' then v_agency.logo_url else null end,
    v_official,
    v_agency.id,
    jsonb_build_object(
      'can_send', 'members',
      'slow_mode_seconds', 0,
      'allow_media', true,
      'allow_member_list', true,
      'announcement_only', false
    ),
    true,
    false,
    -- ÜYE tavanı sabittir (§11.3: ajans odası 500). agencies.group_limit ODA
    -- sayısını sınırlar (group_create kullanır), üye sayısını değil.
    500,
    true,
    v_official
  )
  returning id into v_conv;

  -- Lider platform; ajans kimliği + owner/admin rolleri yönetici.
  perform public.messaging_room_add(v_conv, v_official, 'owner', 'all', 'platform');
  perform public.messaging_room_add(v_conv, v_agency.agency_user_id, 'admin', 'all', 'identity');
  perform public.messaging_room_add(v_conv, v_agency.owner_user_id, 'admin', 'all', 'identity');

  -- Ekip (agency_members): eşleme tek kaynakta — public.agency_room_role_for.
  insert into public.conversation_participants (conversation_id, user_id, role, notif_mode, joined_via)
  select v_conv, am.user_id,
         public.agency_room_role_for(am.agency_role::text),
         'mentions',
         'agency_member'
  from public.agency_members am
  where am.agency_id = v_agency.id
    and am.status = 'active'
    and am.user_id is not null
  on conflict (conversation_id, user_id) do nothing;

  -- Yaratıcılar (creator): varsayılan `mentions` (§11.6.1 onayı).
  insert into public.conversation_participants (conversation_id, user_id, role, notif_mode, joined_via)
  select v_conv, acm.creator_user_id, 'member', 'mentions', 'sync'
  from public.agency_creator_memberships acm
  where acm.agency_id = v_agency.id
    and acm.creator_status = 'active'
    and acm.creator_user_id is not null
  on conflict (conversation_id, user_id) do nothing;

  perform public.messaging_room_audit(v_conv, v_official, 'create', null, null, null,
    jsonb_build_object('agency_id', v_agency.id, 'primary', true));

  perform public.messaging_room_system(
    v_conv, v_official,
    case when v_lang then
      'Bu oda platform tarafından otomatik oluşturuldu. Lider Sigo; ajans yöneticileri üye '
      || 'ekleyebilir, çıkarabilir ve susturabilir. İstediğin an sessize alabilir veya ayrılabilirsin.'
    else
      'This room was created automatically by the platform. Sigo is the leader; agency admins can '
      || 'add, remove and mute members. You can mute or leave at any time.'
    end
  );

  -- Her yeni ajans platform odasında da yerini alır.
  perform public.agency_room_platform_enroll(v_agency.id);

  return jsonb_build_object(
    'conversation_id', v_conv,
    'agency_id', v_agency.id,
    'created', true,
    'room', public.messaging_room_of(v_conv, (select auth.uid()))
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 14) Platform odası + ajansın otomatik kaydı
-- -----------------------------------------------------------------------------
create or replace function public.group_platform_room_ensure()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_conv uuid;
  v_official uuid := public.official_account_user('sigo');
begin
  select c.id into v_conv
  from public.conversations c
  where c.is_platform and c.archived_at is null
  limit 1;

  if v_conv is null then
    insert into public.conversations (
      kind, title, owner_user_id, settings, is_primary, is_platform,
      member_limit, created_by_admin, created_by
    )
    values (
      'group',
      'Sigo Ajanslar',
      v_official,
      jsonb_build_object(
        'can_send', 'admins',
        'slow_mode_seconds', 0,
        'allow_media', true,
        'allow_member_list', true,
        'announcement_only', false
      ),
      false,
      true,
      2000,
      true,
      v_official
    )
    returning id into v_conv;

    perform public.messaging_room_add(v_conv, v_official, 'owner', 'all', 'platform');
    perform public.messaging_room_audit(v_conv, v_official, 'create', null, null, null,
      jsonb_build_object('platform', true));
    perform public.messaging_room_system(v_conv, v_official,
      'Platform odası: ajanslar ve Sigo ekibi burada. Duyuruları yalnız yöneticiler yazar.');
  end if;

  return jsonb_build_object(
    'conversation_id', v_conv,
    'room', public.messaging_room_of(v_conv, (select auth.uid()))
  );
end;
$function$;

-- Ajans kimliği + sahibi platform odasına (salt okunur üye: can_send=admins).
create or replace function public.agency_room_platform_enroll(p_agency_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_platform uuid;
  v_agency public.agencies;
begin
  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    return 'no_agency';
  end if;

  v_platform := (public.group_platform_room_ensure() ->> 'conversation_id')::uuid;
  perform public.messaging_room_add(v_platform, v_agency.agency_user_id, 'member', 'mentions', 'agency_auto');
  perform public.messaging_room_add(v_platform, v_agency.owner_user_id, 'member', 'mentions', 'agency_auto');
  return 'ok';
end;
$function$;

-- -----------------------------------------------------------------------------
-- 15) Otomatik katılım tek noktası (§11.6.1)
-- -----------------------------------------------------------------------------
-- p_role: ajans rol eşlemesiyle gelir (agency_room_role_for); atlanırsa 'member'.
-- Ayrılan/banlanan kişi bu kapıdan geri ALINMAZ (messaging_room_add bunu bildirir).
create or replace function public.agency_room_sync(
  p_agency_id uuid,
  p_user_id uuid,
  p_join boolean default true,
  p_role text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_conv uuid;
  v_state text;
  v_role text := coalesce(nullif(btrim(coalesce(p_role, '')), ''), 'member');
begin
  if p_agency_id is null or p_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'missing_input');
  end if;

  select c.id into v_conv
  from public.conversations c
  where c.agency_id = p_agency_id and c.is_primary and c.archived_at is null
  limit 1;

  if v_conv is null then
    if not coalesce(p_join, true) then
      return jsonb_build_object('ok', false, 'reason', 'no_room');
    end if;
    v_conv := (public.agency_room_ensure(p_agency_id) ->> 'conversation_id')::uuid;
  end if;

  if coalesce(p_join, true) then
    v_state := public.messaging_room_add(v_conv, p_user_id, v_role, 'mentions', 'sync');
    if v_state in ('added', 'revived') then
      perform public.messaging_room_audit(v_conv, null, 'sync_join', p_user_id, null, null,
        jsonb_build_object('role', v_role));
    end if;
  else
    update public.conversation_participants
    set left_at = coalesce(left_at, now())
    where conversation_id = v_conv
      and user_id = p_user_id
      and public.messaging_role_rank(role) <= 2
      and left_at is null;
    v_state := case when found then 'removed' else 'noop' end;
    if v_state = 'removed' then
      perform public.messaging_room_audit(v_conv, null, 'sync_leave', p_user_id, null, null, null);
    end if;
  end if;

  return jsonb_build_object('ok', true, 'conversation_id', v_conv, 'state', v_state);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 16) group_create — serbest grup / ajans grubu (tek kapı)
--
--     Limitler (§11.4.1): açık oda sayısınca + günde 10; ajans başına toplam
--     agencies.group_limit (varsayılan 50, yönetici artırır).
-- -----------------------------------------------------------------------------
create or replace function public.group_create(
  p_title text,
  p_avatar_url text default null,
  p_agency_id uuid default null,
  p_member_ids uuid[] default '{}'::uuid[],
  p_admin_ids uuid[] default '{}'::uuid[],
  p_kind text default 'group',
  p_is_primary boolean default false,
  p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_agency uuid;
  v_official uuid := public.official_account_user('sigo');
  v_conv uuid;
  v_kind text := case when p_kind in ('group', 'agency') then p_kind else 'group' end;
  v_added jsonb := '[]'::jsonb;
  v_members jsonb := '[]'::jsonb;
  v_primary boolean := false;
  v_open integer;
  v_limit integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_title is null or char_length(v_title) > 80 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if v_kind = 'agency' then
    if p_agency_id is null then
      raise exception 'agency_required' using errcode = '22023';
    end if;
  elsif not public.admin_has_permission(v_uid, 'agencies.manage') then
    -- Serbest (ajanssız) oda yalnız platform yöneticisi için; bireysel üye kuramaz.
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if v_kind = 'agency' then
    -- Ajans odası: çağıran o ajansın yöneticisi (veya platform) olmalı.
    v_agency := public.agency_room_actor_agency(v_uid, p_agency_id, 'create');
    if v_agency is null then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  else
    -- Serbest oda: ajans bağlamı yok; yetki yukarıdaki agencies.manage kapısında.
    v_agency := null;
  end if;

  if v_kind = 'agency' then
    -- Kota, ajansın KENDİ açtığı odaları sayar. Platformun otomatik kurduğu
    -- resmî oda (is_primary) hak olarak gelir ve kotadan düşmez.
    select count(*)::int into v_open
    from public.conversations c
    where c.agency_id = v_agency and c.archived_at is null and not c.is_primary;

    select greatest(coalesce(a.group_limit, 50), 1) into v_limit
    from public.agencies a where a.id = v_agency;

    if v_open >= v_limit then
      raise exception 'group_limit_reached' using errcode = '42501';
    end if;
    if (
      select count(*)::int from public.conversations c
      where c.agency_id = v_agency and not c.is_primary
        and c.created_at > now() - interval '24 hours'
    ) >= 10 then
      raise exception 'group_daily_limit' using errcode = '42501';
    end if;

    -- Ana oda yalnız boşsa verilir (partial unique tek resmî odaya izin verir).
    v_primary := coalesce(p_is_primary, false) and not exists (
      select 1 from public.conversations c
      where c.agency_id = v_agency and c.is_primary and c.archived_at is null
    );
  end if;

  insert into public.conversations (
    kind, title, avatar_url, owner_user_id, agency_id, settings,
    is_primary, is_platform, member_limit, created_by_admin, created_by
  )
  values (
    v_kind,
    left(v_title, 80),
    case when p_avatar_url like 'https://%' then left(btrim(p_avatar_url), 512) else null end,
    v_official,
    case when v_kind = 'agency' then v_agency else null end,
    jsonb_build_object(
      'can_send', 'all',
      'slow_mode_seconds', 0,
      'allow_media', true,
      'allow_member_list', true,
      'announcement_only', false
    ),
    v_primary,
    false,
    case when v_kind = 'agency' then 500 else 200 end,
    public.admin_has_permission(v_uid, 'agencies.manage'),
    v_uid
  )
  returning id into v_conv;

  -- Lider platform; çağıran yönetici; ajans türünde ajans kimliği yönetici.
  perform public.messaging_room_add(v_conv, v_official, 'owner', 'all', 'platform');
  perform public.messaging_room_add(v_conv, v_uid, 'admin', 'all', 'creator');
  if v_kind = 'agency' then
    perform public.messaging_room_add(
      v_conv,
      (select a.agency_user_id from public.agencies a where a.id = v_agency),
      'admin', 'all', 'identity'
    );
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('user_id', u, 'state', s)), '[]'::jsonb) into v_added
  from (
    select u, public.messaging_room_add(v_conv, u, 'admin', 'mentions', 'manual') as s
    from unnest(coalesce(p_admin_ids, '{}'::uuid[])) as u
    where u is not null and u <> v_official and u <> v_uid
  ) a_rows;

  select coalesce(jsonb_agg(jsonb_build_object('user_id', u, 'state', s)), '[]'::jsonb) into v_members
  from (
    select u, public.messaging_room_add(v_conv, u, 'member', 'mentions', 'manual') as s
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as u
    where u is not null and u <> v_official and u <> v_uid
  ) m_rows;

  perform public.messaging_room_audit(v_conv, v_uid, 'create', null, null, null,
    jsonb_build_object('title', left(v_title, 80), 'kind', v_kind, 'agency_id', v_agency));

  if nullif(btrim(coalesce(p_message, '')), '') is not null then
    perform public.messaging_room_system(v_conv, v_official, p_message);
  end if;

  return jsonb_build_object(
    'conversation_id', v_conv,
    'room', public.messaging_room_of(v_conv, v_uid)
      || jsonb_build_object('invite_code', (select c.invite_code from public.conversations c where c.id = v_conv)),
    'admins', v_added,
    'members', v_members
  );
end;
$function$;

-- Ajans paneli tek dokunuş: ana odayı kur/getir; p_is_primary false ile ek grup aç.
create or replace function public.agency_group_create(
  p_agency_id uuid,
  p_title text default null,
  p_is_primary boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_agency uuid;
  v_name text;
begin
  v_agency := public.agency_room_actor_agency(v_uid, p_agency_id, 'create');
  if v_agency is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if coalesce(p_is_primary, true) then
    return public.agency_room_ensure(v_agency);
  end if;

  select coalesce(nullif(btrim(a.name), ''), 'Ajans') into v_name
  from public.agencies a where a.id = v_agency;

  return public.group_create(
    p_title := coalesce(nullif(btrim(coalesce(p_title, '')), ''), v_name || ' Grubu'),
    p_agency_id := v_agency,
    p_kind := 'agency',
    p_is_primary := false
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 17) Oda bilgi + üye listesi
-- -----------------------------------------------------------------------------
create or replace function public.group_info(p_conversation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Odalar açık dizin değildir: politikayı yalnız üyeler görür (§11.4).
  -- messaging_room_of katılımcı olmayan için de politika üretir (davet akışı
  -- odayı görür), bu yüzden ayrıca `role` denetlenir.
  v_room := public.messaging_room_of(p_conversation_id, v_uid);
  if v_room is null or (v_room ->> 'role') is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'room', v_room,
    'agency', (
      select jsonb_build_object(
        'id', a.id,
        'name', a.name,
        'slug', a.slug,
        'logo_url', a.logo_url,
        'cover_url', a.cover_url,
        'username', ai.username,
        'status', a.status::text,
        'verification_status', a.verification_status::text
      )
      from public.agencies a
      left join public.profiles ai on ai.id = a.agency_user_id
      where a.id = (select c.agency_id from public.conversations c where c.id = p_conversation_id)
    ),
    'owner', (
      select jsonb_build_object('id', pr.id, 'username', pr.username,
                               'first_name', pr.first_name, 'last_name', pr.last_name,
                               'avatar_url', pr.avatar_url)
      from public.conversations c
      left join public.profiles pr on pr.id = c.owner_user_id
      where c.id = p_conversation_id
    ),
    'pins', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'message_id', cp.message_id,
               'pinned_at', cp.pinned_at,
               'pinned_by', cp.pinned_by
             ) order by cp.pinned_at desc), '[]'::jsonb)
      from public.conversation_pins cp
      join public.messages m on m.id = cp.message_id and m.deleted_at is null
      where cp.conversation_id = p_conversation_id
    ),
    'admins', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'user_id', cp.user_id, 'role', cp.role, 'username', pr.username,
               'first_name', pr.first_name, 'last_name', pr.last_name, 'avatar_url', pr.avatar_url
             ) order by (cp.role = 'owner') desc, cp.joined_at), '[]'::jsonb)
      from public.conversation_participants cp
      left join public.profiles pr on pr.id = cp.user_id
      where cp.conversation_id = p_conversation_id
        and cp.role in ('owner', 'admin')
        and cp.left_at is null and cp.banned_at is null
    ),
    'my_unread', (
      select count(*)::int
      from public.messages m
      where m.conversation_id = p_conversation_id
        and m.sender_id <> v_uid
        and m.deleted_at is null
        and m.created_at > coalesce((select cp.last_read_at from public.conversation_participants cp
                                     where cp.conversation_id = p_conversation_id
                                       and cp.user_id = v_uid), 'epoch'::timestamptz)
    ),
    -- Katılma isteği sayacı yöneticiye aittir; üyeye sızdırılmaz.
    'join_requests', case
      when public.messaging_role_rank(v_room ->> 'role') >= 3 then (
        select count(*)::int
        from public.group_join_requests r
        where r.conversation_id = p_conversation_id and r.status = 'pending'
      )
      else null
    end
  );
end;
$function$;

-- Üye listesi: q ile arama (ad/username), yönetici ayrılan/banlanmış satırları da görür.
create or replace function public.group_members(
  p_conversation_id uuid,
  p_q text default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_rank integer;
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 300));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'member');
  v_rank := public.messaging_role_rank(v_room ->> 'role');

  return (
    select jsonb_build_object(
      'conversation_id', p_conversation_id,
      'my_role', v_room ->> 'role',
      'total', (
        select count(*)::int from public.conversation_participants cp
        where cp.conversation_id = p_conversation_id
          and cp.left_at is null and cp.banned_at is null
      ),
      'members', coalesce((
        select jsonb_agg(jsonb_build_object(
          'user_id', cp.user_id,
          'role', cp.role,
          'notif_mode', cp.notif_mode,
          'mute_until', cp.mute_until,
          'muted', cp.muted,
          'joined_at', cp.joined_at,
          'left_at', cp.left_at,
          'banned_at', cp.banned_at,
          'is_me', cp.user_id = v_uid,
          'username', pr.username,
          'first_name', pr.first_name,
          'last_name', pr.last_name,
          'avatar_url', pr.avatar_url,
          'country_code', pr.country_code,
          'identity_verified', coalesce(pr.identity_verified, false),
          'online', (up.last_seen_at is not null
                     and up.last_seen_at > now() - interval '90 seconds'
                     and coalesce(pv.show_last_seen, true)),
          'last_seen_at', case when coalesce(pv.show_last_seen, true) then up.last_seen_at end
        ) order by (public.messaging_role_rank(cp.role)) desc, cp.joined_at asc)
        from public.conversation_participants cp
        left join public.profiles pr on pr.id = cp.user_id
        left join public.profiles_private pv on pv.user_id = cp.user_id
        left join public.user_presence up on up.user_id = cp.user_id
        where cp.conversation_id = p_conversation_id
          and (
            coalesce((v_room -> 'settings' ->> 'allow_member_list'), 'true') <> 'false'
            or cp.user_id = v_uid
            or v_rank >= 3
          )
          and (cp.left_at is null or v_rank >= 3)
          and (cp.banned_at is null or v_rank >= 3)
          and (
            v_q is null
            or coalesce(pr.username, '') ilike '%' || v_q || '%'
            or btrim(concat_ws(' ', pr.first_name, pr.last_name)) ilike '%' || v_q || '%'
          )
        limit v_limit offset v_offset
      ), '[]'::jsonb)
    )
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 18) Üye yönetimi: ekle / çıkar(ban) / ban kaldır / ayrıl / rol / devir
--
--     §11.7: ajans odasına ajans ekibi/yaratıcıları dışındaki kişi YALNIZ platform
--     (oda owner'ı veya agencies.manage yetkisi) tarafından eklenir.
-- -----------------------------------------------------------------------------
create or replace function public.group_add_members(
  p_conversation_id uuid,
  p_user_ids uuid[],
  p_role text default 'member'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_agency uuid;
  v_free boolean;
  v_target uuid;
  v_state text;
  v_out jsonb := '[]'::jsonb;
  v_role text := case when p_role in ('admin', 'member', 'guest') then p_role else 'member' end;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if (v_room ->> 'archived') = 'true' then
    raise exception 'room_closed' using errcode = '42501';
  end if;

  v_agency := (v_room ->> 'agency_id')::uuid;
  v_free := v_agency is null
    or public.messaging_role_rank(v_room ->> 'role') >= 4
    or public.admin_has_permission(v_uid, 'agencies.manage');

  foreach v_target in array coalesce(p_user_ids, '{}'::uuid[])
  loop
    if v_target is null then
      continue;
    end if;
    if exists (
      select 1 from public.profiles_private pp
      where pp.user_id = v_target and pp.status <> 'active'
    ) then
      v_out := v_out || jsonb_build_object('user_id', v_target, 'state', 'unavailable');
      continue;
    end if;

    if not v_free and not exists (
      select 1 from public.agency_members am
      where am.agency_id = v_agency and am.user_id = v_target and am.status = 'active'
      union all
      select 1 from public.agency_creator_memberships acm
      where acm.agency_id = v_agency and acm.creator_user_id = v_target
        and acm.creator_status = 'active'
    ) then
      v_out := v_out || jsonb_build_object('user_id', v_target, 'state', 'not_affiliated');
      continue;
    end if;

    v_state := public.messaging_room_add(p_conversation_id, v_target, v_role, 'mentions', 'manual');
    v_out := v_out || jsonb_build_object('user_id', v_target, 'state', v_state);

    if v_state in ('added', 'revived') then
      perform public.messaging_room_system(
        p_conversation_id, v_uid,
        coalesce(
          (select nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '') || ' '
           from public.profiles pr where pr.id = v_target),
          (select '@' || pr.username || ' ' from public.profiles pr where pr.id = v_target),
          ''
        ) || case
          when (select coalesce(pp.language = 'tr', true) from public.profiles_private pp where pp.user_id = v_target)
            then 'odaya katıldı.'
          else 'joined the room.'
        end
      );
    end if;
  end loop;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'add_members', null, null, null,
    jsonb_build_object('user_ids', to_jsonb(coalesce(p_user_ids, '{}'::uuid[])), 'role', v_role));

  return jsonb_build_object('ok', true, 'conversation_id', p_conversation_id, 'result', v_out);
end;
$function$;

-- Çıkarırken p_ban true ise yeniden katılım kapalıdır (mesajlar silinmez).
create or replace function public.group_remove_member(
  p_conversation_id uuid,
  p_user_id uuid,
  p_ban boolean default false,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_target jsonb;
  v_rank integer;
  v_target_rank integer;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if p_user_id is null then
    raise exception 'user_required' using errcode = '22023';
  end if;
  if p_user_id = v_uid then
    return public.group_leave(p_conversation_id);
  end if;

  v_rank := public.messaging_role_rank(v_room ->> 'role');
  select public.messaging_role_rank(cp.role) into v_target_rank
  from public.conversation_participants cp
  where cp.conversation_id = p_conversation_id and cp.user_id = p_user_id;

  if v_target_rank is null then
    return jsonb_build_object('ok', true, 'state', 'not_member');
  end if;
  -- Lider (platform) herkesi atar; ajans yöneticisi owner'ı atamaz ve kendinden
  -- yetkiliyi çıkaramaz; resmî @sigo hesabı odadan atılamaz.
  if v_rank < 4 and (v_target_rank >= v_rank or p_user_id = public.official_account_user('sigo')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.conversation_participants
  set left_at = case when coalesce(p_ban, false) then left_at else coalesce(left_at, now()) end,
      banned_at = case when coalesce(p_ban, false) then now() else banned_at end
  where conversation_id = p_conversation_id and user_id = p_user_id;

  v_target := jsonb_build_object('username',
    (select pr.username from public.profiles pr where pr.id = p_user_id));

  perform public.messaging_room_audit(p_conversation_id, v_uid,
    case when coalesce(p_ban, false) then 'ban' else 'remove_member' end,
    p_user_id, null, p_reason, v_target);

  perform public.messaging_room_system(
    p_conversation_id, v_uid,
    coalesce(v_target ->> 'username', 'Bir üye') ||
      case when coalesce(p_ban, false) then ' odadan uzaklaştırıldı.' else ' odadan çıkarıldı.' end
  );

  return jsonb_build_object('ok', true, 'state',
    case when coalesce(p_ban, false) then 'banned' else 'removed' end);
end;
$function$;

create or replace function public.group_unban(p_conversation_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  update public.conversation_participants
  set banned_at = null, left_at = null
  where conversation_id = p_conversation_id and user_id = p_user_id;
  perform public.messaging_room_audit(p_conversation_id, v_uid, 'unban', p_user_id, null, null, null);
  return jsonb_build_object('ok', found);
end;
$function$;

-- Odadan ayrılma. Owner ayrılırsa oda ajans kimliğine, yoksa en eski yöneticiye devredilir.
create or replace function public.group_leave(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_was_owner boolean;
  v_next uuid;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'any');
  if (v_room ->> 'banned') = 'true' then
    raise exception 'room_banned' using errcode = '42501';
  end if;

  v_was_owner := (v_room ->> 'role') = 'owner';

  update public.conversation_participants
  set left_at = coalesce(left_at, now()),
      role = case when v_was_owner then 'member' else role end
  where conversation_id = p_conversation_id and user_id = v_uid;

  if v_was_owner then
    select cp.user_id into v_next
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id <> v_uid
      and cp.left_at is null and cp.banned_at is null
      and cp.user_id = (select a.agency_user_id from public.agencies a
                        where a.id = (v_room ->> 'agency_id')::uuid)
    limit 1;
    if v_next is null then
      select cp.user_id into v_next
      from public.conversation_participants cp
      where cp.conversation_id = p_conversation_id
        and cp.user_id <> v_uid
        and cp.role = 'admin' and cp.left_at is null and cp.banned_at is null
      order by cp.joined_at asc
      limit 1;
    end if;
    if v_next is not null then
      update public.conversation_participants
      set role = 'owner', left_at = null
      where conversation_id = p_conversation_id and user_id = v_next;
      update public.conversations
      set owner_user_id = v_next
      where id = p_conversation_id;
      perform public.messaging_room_audit(p_conversation_id, v_uid, 'transfer', v_next, null, null,
        jsonb_build_object('reason', 'owner_left'));
    end if;
  end if;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'leave', v_uid, null, null, null);
  return jsonb_build_object('ok', true, 'transferred_to', v_next);
end;
$function$;

create or replace function public.group_set_role(
  p_conversation_id uuid,
  p_user_id uuid,
  p_role text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_rank integer;
  v_role text;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if p_role not in ('owner', 'admin', 'member', 'guest') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if p_role = 'owner' then
    -- Devir yalnız lidere aittir.
    if public.messaging_role_rank(v_room ->> 'role') < 4 then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    update public.conversation_participants
    set role = 'admin'
    where conversation_id = p_conversation_id and user_id = v_uid and role = 'owner';
    update public.conversations set owner_user_id = p_user_id where id = p_conversation_id;
  end if;

  v_rank := public.messaging_role_rank(v_room ->> 'role');
  if v_rank < 4 and p_user_id <> v_uid
     and exists (
       select 1 from public.conversation_participants cp
       where cp.conversation_id = p_conversation_id and cp.user_id = p_user_id
         and cp.user_id = public.official_account_user('sigo')
     ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.conversation_participants
  set role = p_role, left_at = null
  where conversation_id = p_conversation_id and user_id = p_user_id;
  v_role := case when found then p_role else null end;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'set_role', p_user_id, null, null,
    jsonb_build_object('role', p_role));

  if v_role is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return jsonb_build_object('ok', true, 'role', v_role);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 19) Susturma, bildirim modu, ad/ayar, arşiv
-- -----------------------------------------------------------------------------
-- Kendi susturması: p_user_id null. Yönetici başkasını susturur (group_audit'e düşer).
create or replace function public.group_mute(
  p_conversation_id uuid,
  p_user_id uuid default null,
  p_until timestamptz default null,
  p_forever boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_target uuid;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'member');
  v_target := coalesce(p_user_id, v_uid);

  if v_target <> v_uid then
    if public.messaging_role_rank(v_room ->> 'role') < 3 then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if public.messaging_role_rank(v_room ->> 'role') <= public.messaging_role_rank(
      (select cp.role from public.conversation_participants cp
       where cp.conversation_id = p_conversation_id and cp.user_id = v_target)
    ) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    perform public.messaging_room_audit(p_conversation_id, v_uid, 'mute', v_target, null, null,
      jsonb_build_object('until', p_until, 'forever', coalesce(p_forever, false)));
  else
    perform public.messaging_room_audit(p_conversation_id, v_uid,
      case when p_until is null and not coalesce(p_forever, false) then 'unmute' else 'mute' end,
      v_uid, null, null, jsonb_build_object('until', p_until, 'forever', coalesce(p_forever, false)));
  end if;

  update public.conversation_participants
  set mute_until = case
        when coalesce(p_forever, false) then 'infinity'::timestamptz
        else p_until
      end,
      muted = case
        when v_target = v_uid and p_until is null and not coalesce(p_forever, false) then false
        when v_target = v_uid then true
        else muted
      end
  where conversation_id = p_conversation_id and user_id = v_target;

  return jsonb_build_object('ok', found, 'mute_until',
    (select cp.mute_until from public.conversation_participants cp
     where cp.conversation_id = p_conversation_id and cp.user_id = v_target));
end;
$function$;

-- all | mentions | mute (§11.6/2). Odaya kendi tercihi; DM'de anlamsız.
create or replace function public.group_set_notif_mode(
  p_conversation_id uuid,
  p_mode text default 'mentions'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.messaging_room_assert(p_conversation_id, v_uid, 'member');
  if p_mode not in ('all', 'mentions', 'mute') then
    raise exception 'invalid_mode' using errcode = '22023';
  end if;

  update public.conversation_participants
  set notif_mode = p_mode,
      -- 'mute' tercih eden kalıcı olarak susturulmuş sayılır; 'all' seçince temizle.
      muted = (p_mode = 'mute'),
      mute_until = case when p_mode = 'all' then null else mute_until end
  where conversation_id = p_conversation_id and user_id = v_uid;

  return jsonb_build_object('ok', true, 'notif_mode', p_mode);
end;
$function$;

create or replace function public.group_rename(
  p_conversation_id uuid,
  p_title text,
  p_avatar_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if v_title is null or char_length(v_title) > 80 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;

  update public.conversations
  set title = left(v_title, 80),
      -- Ajans adı değişince oda aynalanıyordu; elle verilen adı koru.
      settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{title_locked}', 'true'),
      avatar_url = case
        when p_avatar_url is null then avatar_url
        when p_avatar_url = '' then null
        when p_avatar_url like 'https://%' then left(btrim(p_avatar_url), 512)
        else avatar_url
      end
  where id = p_conversation_id;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'rename', null, null, null,
    jsonb_build_object('title', left(v_title, 80)));
  return jsonb_build_object('ok', true, 'room', public.messaging_room_of(p_conversation_id, v_uid));
end;
$function$;

-- Kabul edilen anahtarlar: can_send, slow_mode_seconds, allow_media,
-- allow_member_list, announcement_only, member_limit (yalnız lider yükseltir).
create or replace function public.group_update_settings(
  p_conversation_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_is_leader boolean;
  v_next jsonb;
  v_can_send text;
  v_slow integer;
  v_limit integer;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if jsonb_typeof(p_patch) is distinct from 'object' then
    raise exception 'invalid_patch' using errcode = '22023';
  end if;
  v_is_leader := public.messaging_role_rank(v_room ->> 'role') >= 4;

  v_can_send := nullif(btrim(coalesce(p_patch ->> 'can_send', '')), '');
  if v_can_send is not null and v_can_send not in ('all', 'members', 'admins') then
    raise exception 'invalid_can_send' using errcode = '22023';
  end if;

  v_slow := nullif(coalesce(p_patch ->> 'slow_mode_seconds', ''), '')::int;
  if v_slow is not null and (v_slow < 0 or v_slow > 3600) then
    raise exception 'invalid_slow_mode' using errcode = '22023';
  end if;

  v_limit := nullif(coalesce(p_patch ->> 'member_limit', ''), '')::int;
  if v_limit is not null then
    if not v_is_leader then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if v_limit < 1 or v_limit > 5000 then
      raise exception 'invalid_member_limit' using errcode = '22023';
    end if;
  end if;

  update public.conversations c
  set settings = coalesce(c.settings, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
        'can_send', v_can_send,
        'slow_mode_seconds', v_slow,
        'allow_media', case when p_patch ? 'allow_media'
                            then coalesce((p_patch ->> 'allow_media')::boolean, true) end,
        'allow_member_list', case when p_patch ? 'allow_member_list'
                            then coalesce((p_patch ->> 'allow_member_list')::boolean, true) end,
        'announcement_only', case when p_patch ? 'announcement_only'
                            then coalesce((p_patch ->> 'announcement_only')::boolean, false) end
      ))
  where c.id = p_conversation_id;

  if v_limit is not null then
    update public.conversations set member_limit = v_limit where id = p_conversation_id;
  end if;

  select coalesce(settings, '{}'::jsonb) into v_next
  from public.conversations where id = p_conversation_id;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'settings', null, null, null, v_next);
  return jsonb_build_object('ok', true, 'settings', v_next,
    'room', public.messaging_room_of(p_conversation_id, v_uid));
end;
$function$;

-- Oda kapatma/arşiv: mesajlar korunur, yazma kapanır (§11.7).
create or replace function public.group_archive(
  p_conversation_id uuid,
  p_archive boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if coalesce(p_archive, true) and (v_room ->> 'is_platform') = 'true' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.conversations
  set archived_at = case when coalesce(p_archive, true) then now() else null end
  where id = p_conversation_id;

  perform public.messaging_room_audit(p_conversation_id, v_uid,
    case when coalesce(p_archive, true) then 'archive' else 'unarchive' end,
    null, null, null, null);
  return jsonb_build_object('ok', true,
    'archived', (select c.archived_at is not null from public.conversations c where c.id = p_conversation_id));
end;
$function$;

-- -----------------------------------------------------------------------------
-- 20) Sabitleme (çoklu pin + şerit), ilk okunmamış, "kim gördü"
-- -----------------------------------------------------------------------------
create or replace function public.group_pin(p_conversation_id uuid, p_message_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if not exists (
    select 1 from public.messages m
    where m.id = p_message_id and m.conversation_id = p_conversation_id
      and m.deleted_at is null
  ) then
    raise exception 'not_found' using errcode = '02000';
  end if;

  insert into public.conversation_pins (conversation_id, message_id, pinned_by)
  values (p_conversation_id, p_message_id, v_uid)
  on conflict (conversation_id, message_id) do update set pinned_at = now(), pinned_by = excluded.pinned_by;

  update public.messages set pinned_at = now() where id = p_message_id;
  perform public.messaging_room_audit(p_conversation_id, v_uid, 'pin', null, p_message_id, null, null);
  return jsonb_build_object('ok', true, 'pinned', true);
end;
$function$;

create or replace function public.group_unpin(p_conversation_id uuid, p_message_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  delete from public.conversation_pins
  where conversation_id = p_conversation_id and message_id = p_message_id;
  update public.messages set pinned_at = null
  where id = p_message_id
    and not exists (
      select 1 from public.conversation_pins cp where cp.message_id = p_message_id
    );
  perform public.messaging_room_audit(p_conversation_id, v_uid, 'unpin', null, p_message_id, null, null);
  return jsonb_build_object('ok', true, 'pinned', false);
end;
$function$;

-- Pin şeridi: mesaj gövdeleriyle birlikte (istek başına tek çağrı).
create or replace function public.group_pins(p_conversation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select case
    when public.messaging_room_of(p_conversation_id, (select auth.uid())) is null then '[]'::jsonb
    else coalesce((
      select jsonb_agg(jsonb_build_object(
               'pinned_at', cp.pinned_at,
               'pinned_by', cp.pinned_by,
               'message', public.messaging_message_json(cp.message_id)
             ) order by cp.pinned_at desc)
      from public.conversation_pins cp
      join public.messages m on m.id = cp.message_id
      where cp.conversation_id = p_conversation_id
        and m.deleted_at is null
        and not exists (
          select 1 from public.message_deletions md
          where md.message_id = m.id and md.user_id = (select auth.uid())
        )
    ), '[]'::jsonb)
  end;
$function$;

-- "İlk okunmamış" ayracı (§11.6 rahatlık kuralı).
create or replace function public.group_first_unread(p_conversation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'conversation_id', p_conversation_id,
    'message_id', m.id,
    'created_at', m.created_at,
    'sender_id', m.sender_id,
    'unread_count', (
      select count(*)::int
      from public.messages u
      where u.conversation_id = p_conversation_id
        and u.sender_id <> (select auth.uid())
        and u.deleted_at is null
        and u.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
    )
  )
  from public.conversation_participants cp
  join lateral (
    select x.id, x.created_at, x.sender_id
    from public.messages x
    where x.conversation_id = cp.conversation_id
      and x.sender_id <> cp.user_id
      and x.deleted_at is null
      and x.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
      and not exists (
        select 1 from public.message_deletions md
        where md.message_id = x.id and md.user_id = cp.user_id
      )
    order by x.created_at asc
    limit 1
  ) m on true
  where cp.conversation_id = p_conversation_id and cp.user_id = (select auth.uid());
$function$;

-- "Kim gördü": sınırlı örnek + toplam sayaç (500 kişilik odada dizi taşınmaz).
create or replace function public.group_read_list(
  p_conversation_id uuid,
  p_message_id uuid,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  perform public.messaging_room_assert(p_conversation_id, v_uid, 'member');
  if not exists (
    select 1 from public.messages m
    where m.id = p_message_id and m.conversation_id = p_conversation_id and m.sender_id = v_uid
  ) then
    -- Yalnız gönderen tam listeyi görür; diğerleri sayıyı görür (gizlilik tercihi).
    return jsonb_build_object(
      'ok', true,
      'restricted', true,
      'read_count', (
        select count(*)::int from public.message_receipts rc
        where rc.message_id = p_message_id and rc.read_at is not null
      )
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'read_count', (
      select count(*)::int from public.message_receipts rc
      where rc.message_id = p_message_id and rc.read_at is not null
    ),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', rc.user_id,
               'read_at', rc.read_at,
               'username', pr.username,
               'first_name', pr.first_name,
               'last_name', pr.last_name,
               'avatar_url', pr.avatar_url
             ) order by rc.read_at asc)
      from public.message_receipts rc
      left join public.profiles pr on pr.id = rc.user_id
      where rc.message_id = p_message_id
        and rc.read_at is not null
        and rc.user_id <> v_uid
      limit v_limit
    ), '[]'::jsonb)
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 21) Davet kodu / link ile katılma (§11.6.1: ayrılan kişi yalnız davetle döner)
-- -----------------------------------------------------------------------------
create or replace function public.group_invite_reset(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
begin
  perform public.messaging_room_assert(p_conversation_id, v_uid, 'admin');

  -- 12 karakterlik url-safe kod. pgcrypto search_path dışında; md5 yeterli.
  loop
    v_code := substr(md5(random()::text || clock_timestamp()::text || p_conversation_id::text), 1, 12);
    exit when not exists (
      select 1 from public.conversations c where c.invite_code = v_code
    );
  end loop;

  update public.conversations set invite_code = v_code where id = p_conversation_id;
  perform public.messaging_room_audit(p_conversation_id, v_uid, 'invite_reset', null, null, null,
    jsonb_build_object('code', v_code));
  return jsonb_build_object('ok', true, 'invite_code', v_code,
    'share_url', 'sigochat://chat/' || p_conversation_id::text || '?code=' || v_code);
end;
$function$;

create or replace function public.group_join_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_room jsonb;
  v_state text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select c.id into v_conv
  from public.conversations c
  where c.invite_code = btrim(coalesce(p_code, ''))
    and c.kind <> 'direct'
    and c.archived_at is null
  limit 1;
  if v_conv is null then
    raise exception 'invalid_code' using errcode = '22023';
  end if;

  -- Odalar açık dizin değildir: yalnız davet kodu/ekleme ile girilir (§11.7).
  v_room := public.messaging_room_of(v_conv, v_uid);
  if (v_room ->> 'banned') = 'true' then
    raise exception 'room_banned' using errcode = '42501';
  end if;

  v_state := public.messaging_room_add(v_conv, v_uid, 'member', 'mentions', 'code');
  if v_state = 'overflow' then
    raise exception 'room_full' using errcode = '42501';
  end if;

  perform public.messaging_room_audit(v_conv, v_uid, 'join_request', v_uid, null, 'code',
    jsonb_build_object('state', v_state));
  perform public.messaging_room_system(v_conv, v_uid,
    coalesce(
      (select nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '')
       from public.profiles pr where pr.id = v_uid),
      (select pr.username from public.profiles pr where pr.id = v_uid),
      'Bir kullanıcı'
    ) || ' davet bağlantısıyla odaya katıldı.');

  return jsonb_build_object('ok', true, 'conversation_id', v_conv, 'state', v_state,
    'room', public.messaging_room_of(v_conv, v_uid));
end;
$function$;

-- Yönetici onayı gereken odalar için istek akışı (announcement_only / admins odaları).
create or replace function public.group_request_join(p_conversation_id uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_room jsonb;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select c.id into v_conv
  from public.conversations c
  where c.id = p_conversation_id and c.kind <> 'direct' and c.archived_at is null;
  if v_conv is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  v_room := public.messaging_room_of(p_conversation_id, v_uid);
  if v_room is not null and (v_room ->> 'banned') = 'true' then
    raise exception 'room_banned' using errcode = '42501';
  end if;

  insert into public.group_join_requests (conversation_id, requester_id, note)
  values (p_conversation_id, v_uid, left(nullif(btrim(coalesce(p_note, '')), ''), 400))
  on conflict (conversation_id, requester_id) where status = 'pending'
  do update set note = excluded.note, updated_at = now()
  returning id into v_id;

  -- Yöneticilere push (tekilleştirilmiş: oda + isteği yapan).
  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  select cp.user_id,
         'system',
         'room_join_request:' || p_conversation_id::text || ':' || v_uid::text,
         jsonb_build_object(
           'title', (select c.title from public.conversations c where c.id = p_conversation_id),
           'body', 'Odaya katılma isteği var',
           'data', jsonb_build_object(
             'deep_link', '/chat/' || p_conversation_id::text,
             'type', 'room_join_request',
             'conversation_id', p_conversation_id::text,
             'requester_id', v_uid::text
           )
         )
  from public.conversation_participants cp
  where cp.conversation_id = p_conversation_id
    and cp.role in ('owner', 'admin')
    and cp.left_at is null and cp.banned_at is null
    and cp.user_id <> v_uid
    and exists (
      select 1 from public.push_devices d where d.user_id = cp.user_id and not d.disabled
    )
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object('ok', true, 'request_id', v_id);
end;
$function$;

create or replace function public.group_join_requests(p_conversation_id uuid, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id,
             'created_at', r.created_at,
             'note', r.note,
             'requester', jsonb_build_object(
               'id', pr.id, 'username', pr.username,
               'first_name', pr.first_name, 'last_name', pr.last_name, 'avatar_url', pr.avatar_url
             )
           ) order by r.created_at desc)
    from public.group_join_requests r
    left join public.profiles pr on pr.id = r.requester_id
    where r.conversation_id = p_conversation_id
      and r.status = 'pending'
    limit greatest(1, least(coalesce(p_limit, 50), 200))
  ), '[]'::jsonb);
end;
$function$;

create or replace function public.group_decide_join(
  p_request_id uuid,
  p_approve boolean
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_req public.group_join_requests;
  v_state text;
begin
  select * into v_req from public.group_join_requests where id = p_request_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_room_assert(v_req.conversation_id, v_uid, 'admin');

  update public.group_join_requests
  set status = case when coalesce(p_approve, false) then 'approved' else 'rejected' end,
      decided_by = v_uid,
      decided_at = now(),
      updated_at = now()
  where id = p_request_id and status = 'pending';

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'already_decided');
  end if;

  if coalesce(p_approve, false) then
    v_state := public.messaging_room_add(v_req.conversation_id, v_req.requester_id, 'member', 'mentions', 'request');
  else
    v_state := 'rejected';
  end if;

  perform public.messaging_room_audit(v_req.conversation_id, v_uid, 'join_request',
    v_req.requester_id, null, v_state, jsonb_build_object('request_id', p_request_id));

  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  values (
    v_req.requester_id,
    'system',
    'room_join_decision:' || p_request_id::text,
    jsonb_build_object(
      'title', (select c.title from public.conversations c where c.id = v_req.conversation_id),
      'body', case when coalesce(p_approve, false) then 'Katılma isteğin onaylandı.'
                   else 'Katılma isteğin reddedildi.' end,
      'data', jsonb_build_object(
        'deep_link', '/chat/' || v_req.conversation_id::text,
        'type', 'room_join_decision',
        'conversation_id', v_req.conversation_id::text,
        'approved', coalesce(p_approve, false)
      )
    )
  )
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object('ok', true, 'state', v_state);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 22) Moderasyon: mesaj raporlama + yönetici okuması (denetim kayıtlı)
--
--     reports.content_type canlıda yalnız feed_post/feed_comment/private_photo
--     kabul ediyordu; oda mesajı raporu güvenlik kuyruğunda aynı akışı izlesin
--     diye liste genişletiliyor (mevcut satırlar etkilenmez).
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.reports'::regclass and conname = 'reports_content_type_check'
      and pg_get_constraintdef(oid) not like '%room_message%'
  ) then
    alter table public.reports drop constraint reports_content_type_check;
    alter table public.reports add constraint reports_content_type_check
      check (content_type is null or content_type in
             ('feed_post', 'feed_comment', 'private_photo', 'room_message', 'room_member'));
  end if;
end
$$;

create or replace function public.group_report_message(
  p_message_id uuid,
  p_reason text,
  p_details text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_msg public.messages;
  v_report uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_msg from public.messages where id = p_message_id;
  if not found or v_msg.conversation_id is null then
    raise exception 'not_found' using errcode = '02000';
  end if;
  if v_msg.kind = 'system' or v_msg.sender_id is null then
    raise exception 'invalid_target' using errcode = '22023';
  end if;
  -- reports.reports_not_self: kendi mesajını raporlamak mümkün değil.
  if v_msg.sender_id = v_uid then
    raise exception 'cannot_report_self' using errcode = '22023';
  end if;
  perform public.messaging_room_assert(v_msg.conversation_id, v_uid, 'member');
  if p_reason not in ('harassment', 'spam', 'fake_account', 'inappropriate_behavior',
                      'sexual_content', 'threats', 'fraud', 'other', 'child_safety',
                      'minor_suspicion', 'non_consensual') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;

  insert into public.reports
    (reporter_id, reported_user_id, reason, details, content_type, content_id, priority)
  values (
    v_uid, v_msg.sender_id, p_reason::report_reason,
    left(nullif(btrim(coalesce(p_details, '')), ''), 1000),
    'room_message', p_message_id,
    case when p_reason in ('child_safety', 'minor_suspicion', 'non_consensual',
                           'sexual_content', 'threats') then 'high' else 'normal' end
  )
  returning id into v_report;

  perform public.messaging_room_audit(v_msg.conversation_id, v_uid, 'report', v_msg.sender_id,
    p_message_id, p_reason, jsonb_build_object('report_id', v_report));

  return jsonb_build_object('ok', true, 'report_id', v_report);
end;
$function$;

-- Yönetici oda geçmişi okur (audit düşer). Yalnız agencies.manage yetkisi.
create or replace function public.admin_group_messages(
  p_conversation_id uuid,
  p_before timestamp with time zone default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.admin_has_permission(v_uid, 'agencies.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'admin_read', null, null,
    null, jsonb_build_object('limit', v_limit));

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'created_at', m.created_at,
             'sender_id', m.sender_id,
             'sender', (select jsonb_build_object('username', pr.username, 'first_name', pr.first_name)
                        from public.profiles pr where pr.id = m.sender_id),
             'kind', m.kind,
             'body', m.body,
             'deleted_at', m.deleted_at,
             'deleted_by_moderator', m.deleted_by_moderator
           ) order by m.created_at desc)
    from public.messages m
    where m.conversation_id = p_conversation_id
      and (p_before is null or m.created_at < p_before)
    limit v_limit
  ), '[]'::jsonb);
end;
$function$;

-- Ajansın odaları: ana oda + ek gruplar (portal/uygulama "Ajans Odası" kartı için).
create or replace function public.group_rooms(p_agency_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce((
    select jsonb_agg(jsonb_build_object(
             'conversation_id', c.id,
             'kind', c.kind,
             'title', c.title,
             'avatar_url', c.avatar_url,
             'is_primary', c.is_primary,
             'archived', c.archived_at is not null,
             'created_at', c.created_at,
             'last_message_at', c.last_message_at,
             'member_count', (
               select count(*)::int from public.conversation_participants cp
               where cp.conversation_id = c.id and cp.left_at is null and cp.banned_at is null
             ),
             'member_limit', c.member_limit,
             'my_role', cp.role,
             'unread_count', (
               select count(*)::int from public.messages m
               where m.conversation_id = c.id
                 and m.sender_id <> (select auth.uid())
                 and m.deleted_at is null
                 and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
             )
           ) order by c.is_primary desc, c.last_message_at desc nulls last)
    from public.conversations c
    join public.conversation_participants cp
      on cp.conversation_id = c.id and cp.user_id = (select auth.uid())
    where c.agency_id = p_agency_id
      and c.kind <> 'direct'
      and cp.left_at is null
  ), '[]'::jsonb)
  where p_agency_id is not null
    and public.agency_room_actor_agency((select auth.uid()), p_agency_id, 'manage') is not null;
$function$;

-- -----------------------------------------------------------------------------
-- 23) Ajans rolü → oda rolü eşlemesi (tek kaynak)
--
--     owner/admin → oda yöneticisi; manager/representative/finance → üye;
--     viewer → konuğun kendisi (salt okunur). Ajans odasının lideri @sigo'dur
--     (platform), ajans sahibi admin olarak tam yetkilidir.
-- -----------------------------------------------------------------------------
create or replace function public.agency_room_role_for(p_agency_role text)
returns text
language sql
stable
set search_path to 'public', 'pg_temp'
as $$
  select case p_agency_role
    when 'owner' then 'admin'
    when 'admin' then 'admin'
    when 'manager' then 'member'
    when 'representative' then 'member'
    when 'finance' then 'member'
    when 'viewer' then 'guest'
    else 'member'
  end;
$$;

-- -----------------------------------------------------------------------------
-- 24) Otomatik kurulum tetikleyicileri
--
--     Talep: "her yeni ajans grupta olacak ... her ajansın kendi odası olacak".
--     Bu yüzden oda kurulumu KULLANICI AKIŞINA BAĞLI DEĞİL: ajans satırı doğduğu
--     an platform odası + ajans odası hazırdır. Hata olursa ajans kaydı ASLA
--     geri alınmaz (oda, agency_room_ensure RPC'siyle yeniden denenir); hata
--     notice olarak düşer.
-- -----------------------------------------------------------------------------
create or replace function public.agency_room_after_agency_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  begin
    perform public.agency_room_ensure(new.id);
    perform public.agency_room_platform_enroll(new.id);
  exception when others then
    raise notice 'agency_room_backfill_failed:%:%', new.id, sqlerrm;
  end;
  return new;
end;
$function$;

-- Ajans adı/logo/kimlik değişince oda aynalanır; kimlik sonradan oluştuğu için
-- ensure burada yeniden çağrılır (idempotent).
create or replace function public.agency_room_after_agency_update()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_avatar text;
begin
  if new.agency_user_id is not distinct from old.agency_user_id
     and new.name is not distinct from old.name
     and new.logo_url is not distinct from old.logo_url
     and new.cover_url is not distinct from old.cover_url then
    return new;
  end if;

  begin
    if new.agency_user_id is not distinct from old.agency_user_id then
      perform public.agency_room_ensure(new.id);
      perform public.agency_room_platform_enroll(new.id);
    end if;

    v_avatar := coalesce(new.logo_url, new.cover_url);
    update public.conversations c
    set title = case when char_length(btrim(coalesce(new.name, ''))) > 0
                     then left(btrim(new.name), 80) else c.title end,
        avatar_url = coalesce(v_avatar, c.avatar_url)
    where c.agency_id = new.id
      and c.is_primary
      and c.archived_at is null
      and coalesce(nullif(c.settings ->> 'title_locked', ''), 'false') <> 'true';
  exception when others then
    raise notice 'agency_room_sync_failed:%:%', new.id, sqlerrm;
  end;
  return new;
end;
$function$;

-- agency_members → ajans odası kadrosu (tek doğrultu: ajans verisi hükümdar).
create or replace function public.agency_room_after_member_change()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if tg_op = 'DELETE' then
    begin
      perform public.agency_room_sync(old.agency_id, old.user_id, false);
    exception when others then
      raise notice 'agency_room_leave_sync_failed:%', sqlerrm;
    end;
    return old;
  end if;

  if tg_op = 'INSERT'
     or new.status is distinct from old.status
     or new.agency_role is distinct from old.agency_role then
    begin
      if new.status = 'active' then
        perform public.agency_room_sync(
          new.agency_id, new.user_id, true,
          public.agency_room_role_for(new.agency_role::text)
        );
      else
        perform public.agency_room_sync(new.agency_id, new.user_id, false);
      end if;
    exception when others then
      raise notice 'agency_room_member_sync_failed:%', sqlerrm;
    end;
  end if;

  return new;
end;
$function$;

-- Aktif içerik üreticisi ajans odasında görünür; ilişki bitince ayrılır.
create or replace function public.agency_room_after_creator_change()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if tg_op = 'DELETE' then
    begin
      perform public.agency_room_sync(old.agency_id, old.creator_user_id, false);
    exception when others then
      raise notice 'agency_room_creator_sync_failed:%', sqlerrm;
    end;
    return old;
  end if;

  if tg_op = 'INSERT' or new.creator_status is distinct from old.creator_status then
    begin
      if new.creator_status = 'active' then
        perform public.agency_room_sync(new.agency_id, new.creator_user_id, true, 'member');
      else
        perform public.agency_room_sync(new.agency_id, new.creator_user_id, false);
      end if;
    exception when others then
      raise notice 'agency_room_creator_sync_failed:%', sqlerrm;
    end;
  end if;

  return new;
end;
$function$;

drop trigger if exists agency_room_after_agency_insert on public.agencies;
create trigger agency_room_after_agency_insert
after insert on public.agencies
for each row execute function public.agency_room_after_agency_insert();

drop trigger if exists agency_room_after_agency_update on public.agencies;
create trigger agency_room_after_agency_update
after update of agency_user_id, name, logo_url, cover_url on public.agencies
for each row execute function public.agency_room_after_agency_update();

drop trigger if exists agency_room_after_member_change on public.agency_members;
create trigger agency_room_after_member_change
after insert or update or delete on public.agency_members
for each row execute function public.agency_room_after_member_change();

drop trigger if exists agency_room_after_creator_change on public.agency_creator_memberships;
create trigger agency_room_after_creator_change
after insert or update or delete on public.agency_creator_memberships
for each row execute function public.agency_room_after_creator_change();

-- -----------------------------------------------------------------------------
-- 25) Mevcut veriyi doldur: platform odası + 6 ajansın kendi odası.
--     Canlı ölçüm (2026-12-26): agencies=6 (5'i kimlikli), agency_members=7,
--     agency_creator_memberships=1.
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  if public.official_account_user('sigo') is null then
    raise notice 'agency_group_backfill_skipped: @sigo hesabı yok';
    return;
  end if;

  begin
    perform public.group_platform_room_ensure();
  exception when others then
    raise notice 'platform_room_failed:%', sqlerrm;
  end;

  for r in
    select a.id
    from public.agencies a
    where a.status::text not in ('terminated', 'rejected')
    order by a.created_at
  loop
    begin
      perform public.agency_room_ensure(r.id);
      perform public.agency_room_platform_enroll(r.id);
    exception when others then
      raise notice 'agency_room_failed:%:%', r.id, sqlerrm;
    end;
  end loop;
end
$$;

-- -----------------------------------------------------------------------------
-- 26) Yetki kabuğu: istemci çağırabilsin, yardımcılar kapalı kalsın.
--     Imzalar pg_proc'ten okunur (elle yazılan argüma listesi kayması riski yok).
-- -----------------------------------------------------------------------------
do $$
declare
  v_internal text[] := array[
    'messaging_role_rank', 'messaging_room_of', 'messaging_room_assert',
    'messaging_counterparts', 'messaging_room_audit', 'messaging_room_add',
    'messaging_room_system', 'agency_room_actor_agency', 'agency_room_role_for',
    'agency_room_platform_enroll', 'notifications_room_fanout',
    'agency_room_after_agency_insert', 'agency_room_after_agency_update',
    'agency_room_after_member_change', 'agency_room_after_creator_change',
    -- Kurulum/senkron çağrıları sistem işleridir: tetikleyiciler ve service_role
    -- yapar; istemci rastgele ajans odası kuramaz veya kadroyu zorlayamaz.
    'agency_room_ensure', 'agency_room_sync'
  ];
  v_public_rpc text[] := array[
    'group_create', 'agency_group_create',
    'group_info', 'group_members', 'group_add_members', 'group_remove_member',
    'group_unban', 'group_leave', 'group_set_role', 'group_mute', 'group_set_notif_mode',
    'group_rename', 'group_update_settings', 'group_archive',
    'group_pin', 'group_unpin', 'group_pins', 'group_first_unread', 'group_read_list',
    'group_invite_reset', 'group_join_by_code', 'group_request_join', 'group_join_requests',
    'group_decide_join', 'group_report_message', 'group_rooms', 'admin_group_messages'
  ];
  r record;
begin
  for r in
    select p.oid::regprocedure::text as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = any (v_internal)
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;

  for r in
    select p.oid::regprocedure::text as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = any (v_public_rpc)
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;

  -- Yeni tabloları istemciye asla açma; yalnız service_role (RLS zaten kapalı erişim).
  for r in
    select c.relname as tbl
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('conversation_pins', 'message_mentions', 'group_join_requests', 'group_audit')
  loop
    execute format('revoke all on table public.%I from public, anon, authenticated', r.tbl);
    execute format('grant all on table public.%I to service_role', r.tbl);
  end loop;
end
$$;

-- -----------------------------------------------------------------------------
-- 27) Yönetim yeteneği + özellik anahtarı
-- -----------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values ('agencies.groups.manage',
        'Ajans odalarını yönet: oda aç/kapat, üye ekle-çıkar-banla, sustur, arşivle')
on conflict (permission) do update set description = excluded.description;

-- 'agencies.manage' yetkisi olan roller otomatik devralır.
insert into public.admin_role_permissions (role, permission)
select arp.role, 'agencies.groups.manage'
from public.admin_role_permissions arp
where arp.permission = 'agencies.manage'
on conflict (role, permission) do nothing;

-- İstemci yüzeyini aç/kapa kapısı (odalarsa sunucuda her zaman kurulur).
insert into public.feature_controls (feature_key, enabled, updated_by)
values ('chat.groups', true, null)
on conflict (feature_key) do nothing;

-- -----------------------------------------------------------------------------
-- 28) Göç kaydı (canlı supabase_migrations.schema_migrations ile eşleşme için)
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270229640000', 'agency_group_chats')
on conflict (version) do update set name = excluded.name;

