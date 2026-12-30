-- ---------------------------------------------------------------------------
-- SIGO Canlı Yayın — şema (1/2)
--
-- Tek gerçek yayın odası LiveKit'tir; veritabanı yalnızca kimin yayında
-- olduğunu, izleyici sayısını, hediye akışını ve PK eşleşmelerini tutar.
-- Yayıncı `start_live` ile odayı açar, izleyici aynı odaya abone olarak girer.
--
-- Hediye kaydı yeni bir tablo ÜRETMEZ: çağrı ve gönderi hediyelerinin mali
-- tablosu `gift_transactions` genişletilir. Böylece hediye kataloğu, idempotent
-- coin düşümü, pırıltılı duyurular ve hediye sıralaması canlı yayında da
-- aynı kurallarla çalışır.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- Yayın odaları
-- ---------------------------------------------------------------------------

create table if not exists public.live_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users (id) on delete cascade,
  room_name text not null unique
    constraint live_rooms_room_name_format check (room_name ~ '^sigo_live_[0-9a-f]{32}$'),
  title text not null
    constraint live_rooms_title_length check (char_length(btrim(title)) between 1 and 60),
  status text not null default 'live'
    constraint live_rooms_status_check check (status in ('live', 'ended')),
  end_reason text
    constraint live_rooms_end_reason_check
    check (end_reason is null or end_reason in ('host_ended', 'moderator_ended', 'connection_lost')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  -- Anlık izleyici sayısı; join/heartbeat/leave RPC'lerinde yeniden hesaplanır.
  viewer_count integer not null default 0
    constraint live_rooms_viewer_count_check check (viewer_count >= 0),
  peak_viewers integer not null default 0
    constraint live_rooms_peak_viewers_check check (peak_viewers >= 0),
  -- Yayın boyunca düşülen toplam coin (platform geliri).
  gift_coins bigint not null default 0
    constraint live_rooms_gift_coins_check check (gift_coins >= 0),
  gift_count integer not null default 0
    constraint live_rooms_gift_count_check check (gift_count >= 0),
  -- Yayıncının şu anki PK eşi. Bilinçli olarak foreign key DEĞİL:
  -- live_pk_battles zaten live_rooms'e bağlı; ters yön silme sırasını
  -- (hesap erimesi) döngüye sokardı.
  pk_battle_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint live_rooms_end_consistency check (
    (status = 'live' and ended_at is null and end_reason is null)
    or (status = 'ended' and ended_at is not null and end_reason is not null)
  )
);

create index if not exists live_rooms_status_started_idx
  on public.live_rooms (status, started_at desc);
create index if not exists live_rooms_host_started_idx
  on public.live_rooms (host_id, started_at desc);
-- Bir yayıncının aynı anda tek yayını olabilir.
create unique index if not exists live_rooms_host_open_idx
  on public.live_rooms (host_id) where status = 'live';

drop trigger if exists live_rooms_set_updated_at on public.live_rooms;
create trigger live_rooms_set_updated_at
before update on public.live_rooms
for each row execute function public.set_updated_at();

alter table public.live_rooms enable row level security;
revoke all on public.live_rooms from public, anon, authenticated;
-- Yayın kartları herkese açıktır (TikTok gibi); kapanmış yayın yalnızca
-- sahibinin kaydüdür. Tüm yazmalar security definer RPC'ler through olur.
grant select on public.live_rooms to authenticated;

drop policy if exists live_rooms_select_visible on public.live_rooms;
create policy live_rooms_select_visible
  on public.live_rooms for select to authenticated
  using (status = 'live' or host_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- İzleyici oturumları (sayım ve yeniden bağlanma tekilleştirmesi)
-- ---------------------------------------------------------------------------

create table if not exists public.live_viewers (
  live_room_id uuid not null references public.live_rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (live_room_id, user_id)
);

create index if not exists live_viewers_room_seen_idx
  on public.live_viewers (live_room_id, last_seen_at desc);
create index if not exists live_viewers_user_idx
  on public.live_viewers (user_id, last_seen_at desc);

alter table public.live_viewers enable row level security;
revoke all on public.live_viewers from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Canlı hediye olayları (Realtime fan-out gövdesi)
--
-- Yüzlerce izleyiciye tek tek "bu hediyeyi sunucudan doğrula" isteği
-- yüklemek yerine olay gövdesi sunucu yazımında burada saklanır. İzleyici
-- yalnızca veritabanından gelen paketi oynatır; istemci üretimi veri
-- hiçbir zaman kanıt sayılmaz.
-- ---------------------------------------------------------------------------

create table if not exists public.live_gift_events (
  id uuid primary key default gen_random_uuid(),
  live_room_id uuid not null references public.live_rooms (id) on delete cascade,
  transaction_id uuid not null unique
    references public.gift_transactions (id) on delete restrict,
  sender_id uuid not null references auth.users (id) on delete restrict,
  server_sequence bigint not null check (server_sequence >= 1),
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create unique index if not exists live_gift_events_room_sequence_idx
  on public.live_gift_events (live_room_id, server_sequence);
create index if not exists live_gift_events_room_created_idx
  on public.live_gift_events (live_room_id, created_at desc);

drop trigger if exists live_gift_events_immutable on public.live_gift_events;
create trigger live_gift_events_immutable
before update or delete on public.live_gift_events
for each row execute function public.prevent_financial_mutation();

alter table public.live_gift_events enable row level security;
revoke all on public.live_gift_events from public, anon, authenticated;
grant select on public.live_gift_events to authenticated;

drop policy if exists live_gift_events_select_watchable on public.live_gift_events;
create policy live_gift_events_select_watchable
  on public.live_gift_events for select to authenticated
  using (
    exists (
      select 1 from public.live_rooms lr
      where lr.id = live_gift_events.live_room_id
        and (lr.status = 'live' or lr.host_id = (select auth.uid()))
    )
  );

-- ---------------------------------------------------------------------------
-- PK (yayınlar arası yarış) — davet ve eşleşme tek tabloda
-- ---------------------------------------------------------------------------

create table if not exists public.live_pk_battles (
  id uuid primary key default gen_random_uuid(),
  room_a uuid not null references public.live_rooms (id) on delete cascade,
  room_b uuid not null references public.live_rooms (id) on delete cascade,
  host_a uuid not null references auth.users (id) on delete cascade,
  host_b uuid not null references auth.users (id) on delete cascade,
  initiated_by uuid not null references auth.users (id) on delete cascade,
  status text not null default 'invited'
    constraint live_pk_status_check
    check (status in ('invited', 'active', 'declined', 'expired', 'cancelled', 'ended')),
  score_a bigint not null default 0 check (score_a >= 0),
  score_b bigint not null default 0 check (score_b >= 0),
  winner_host_id uuid references auth.users (id) on delete set null,
  end_reason text
    constraint live_pk_end_reason_check
    check (end_reason is null or end_reason in ('completed','declined','expired','cancelled','room_closed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  decided_at timestamptz,
  started_at timestamptz,
  ends_at timestamptz,
  ended_at timestamptz,
  constraint live_pk_hosts_distinct check (host_a <> host_b),
  constraint live_pk_rooms_distinct check (room_a <> room_b),
  constraint live_pk_scores_source check (
    status <> 'active' or (started_at is not null and ends_at is not null)
  )
);

create index if not exists live_pk_battles_host_idx
  on public.live_pk_battles (host_a, created_at desc);
create index if not exists live_pk_battles_invited_idx
  on public.live_pk_battles (host_b, created_at desc) where status = 'invited';
create unique index if not exists live_pk_battles_room_a_open_idx
  on public.live_pk_battles (room_a) where status in ('invited', 'active');
create unique index if not exists live_pk_battles_room_b_open_idx
  on public.live_pk_battles (room_b) where status in ('invited', 'active');

alter table public.live_pk_battles enable row level security;
revoke all on public.live_pk_battles from public, anon, authenticated;
grant select on public.live_pk_battles to authenticated;

-- Yayıncı kendi davetini ve eşleşmesini anında görür; izleyici ise içinde
-- olduğu yayının eşleşmesini görebilir.
drop policy if exists live_pk_battles_select_participants on public.live_pk_battles;
create policy live_pk_battles_select_participants
  on public.live_pk_battles for select to authenticated
  using (
    host_a = (select auth.uid())
    or host_b = (select auth.uid())
    or exists (
      select 1 from public.live_viewers lv
      where lv.user_id = (select auth.uid())
        and (lv.live_room_id = room_a or lv.live_room_id = room_b)
    )
  );

-- ---------------------------------------------------------------------------
-- Canlı yayın hediyesi = mevcut mali tablonun üçüncü hedefi
-- ---------------------------------------------------------------------------

alter table public.gift_transactions add column if not exists live_room_id uuid
  references public.live_rooms (id) on delete restrict;

-- Mevcut hedef kısıtı çağrı/gönderi/sohibe kadardı ve <= 1 idi: profil
-- hediyesi üçünün de NULL olmasıyla tanımlanır. Yayın dördüncü hedeftir.
alter table public.gift_transactions
  drop constraint if exists gift_transactions_target_check;

alter table public.gift_transactions
  add constraint gift_transactions_target_check
  check (
    (call_id is not null)::int
    + (post_id is not null)::int
    + (conversation_id is not null)::int
    + (live_room_id is not null)::int <= 1
  );

create unique index if not exists gift_transactions_live_sequence_idx
  on public.gift_transactions (live_room_id, server_sequence)
  where live_room_id is not null;

create index if not exists gift_transactions_live_created_idx
  on public.gift_transactions (live_room_id, created_at desc)
  where live_room_id is not null;

-- Profil hediyesi sıralaması "(recipient_id, server_sequence) where call_id
-- is null and post_id is null" üzerine konmuştu; bu yığın sohbet ve yayın
-- satırlarını da kapsıyordu. Yayın kendi oda sayacını kullandığı için
-- çakışma çıkarmasın: yığın yalnızca gerçek profil hediyelerine indirgenir.
drop index if exists public.gift_transactions_profile_sequence_idx;
create unique index if not exists gift_transactions_profile_sequence_idx
  on public.gift_transactions (recipient_id, server_sequence)
  where call_id is null
    and post_id is null
    and conversation_id is null
    and live_room_id is null;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

do $$
declare
  v_name text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;
  for v_name in
    select unnest(array['live_rooms', 'live_gift_events', 'live_pk_battles'])
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_name);
    end if;
  end loop;
end $$;

select pg_notify('pgrst', 'reload schema');

commit;
