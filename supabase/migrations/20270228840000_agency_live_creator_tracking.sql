-- =============================================================================
-- Aşama 6 — Gerçek zamanlı yayıncı (creator) takibi: oturumlar, günlük toplamlar,
-- hedefler, olay defteri, canlı akış (Realtime) ve ajans izleme paneli verisi.
--
-- TASARIM İLKELERİ
--   * Tamamen EKLEMELİDİR (additive): mevcut 24+ ajans tablosuna, komisyon
--     motoruna, oranlara (%20/%20, creator %60), cüzdan/ödeme akışına, RLS'e
--     ve tetikleyicilere DOKUNULMAZ. Hiçbir finansal kayıt üretilmez.
--   * "Yayın" bu platformda bire bir görüşmedir (video/audio call). Sigo'da
--     grup yayını tablosu yoktur; güvenilir sunucu sinyali `calls` satırındaki
--     LiveKit doğrulamalı fatura alanlarıdır (billing_started_at /
--     billing_last_verified_at / ended_at). İstemcinin gönderdiği hiçbir zaman
--     değerine güvenilmez; yalnızca sunucu alanları kullanılır.
--   * Olaylar idempotenttir (idempotency_key UNIQUE). Aynı olay tekrar
--     geldiğinde çift oturum/toplam/süre oluşmaz.
--   * Bağlantı kopmasında açık oturumlar sonsuza kadar sürmez:
--     `agency_live_expire_stale()` son doğrulanan kalp atışını (`last_heartbeat_at`)
--     aşan süreyi yazmaz ve oturumu kapatır; ayrıca 4 saatlik sert üst sınır
--     vardır (calls.calls_duration üst sınırı ile aynı ruh: sınırsız süre yok).
--   * Sunucu tarafı otorite: süre/sayaç yalnızca buradaki SECURITY DEFINER
--     fonksiyonlarla yazılır. Tablolar istemciye kapalıdır (RLS + revoke);
--     tek istisna `agency_live_feed` (Realtime aboneliği için dar SELECT
--     politikası: yalnızca aktif ajans üyeleri kendi ajansının satırlarını görür).
--   * Hedefler (günlük/haftalık/aylık) hiyerarşik çözülür:
--     creator > agency > country > global > agency_settings varsayılanı.
--     Varsayılanlar: 2 saat/gün, 12 saat/hafta, 50 saat/ay (yönetici değiştirebilir).
--   * Kazançlar YALNIZCA doğrulanmış defterlerden okunur:
--     earnings_ledger (yayıncı net/brüt) + agency_commission_ledger
--     (creator_revenue komisyonu). Coin hareketleri nakit kazanç gibi GÖSTERİLMEZ;
--     hediye kazançları bu defterlerde doğrulanmış satır olarak yoktur, uydurulmaz.
--
-- Yeni nesneler
--   Tablolar : agency_live_sessions, agency_live_daily, agency_live_goals,
--              agency_live_events, agency_live_feed
--   Sütunlar : agency_settings.live_daily|weekly|monthly_target_seconds
--   Fonksiyonlar (servis): agency_live_ingest_event, agency_live_heartbeat,
--              agency_live_expire_stale, agency_live_evaluate_missed_goals
--   Fonksiyonlar (istemci RPC): agency_live_monitor, agency_creator_earnings_breakdown
--   Fonksiyonlar (admin RPC): admin_live_goals, admin_upsert_live_goal,
--              admin_set_live_goal_defaults
--   Tetikleyiciler: calls (after insert/update), earnings_ledger (after insert),
--              earnings_releases (after insert)
--   Zamanlayıcı: agency_live_expire_stale (*/5), agency_live_evaluate_missed_goals (00:10 UTC)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Ayarlar: varsayılan yayın hedefleri (yönetici değiştirebilir)
-- ---------------------------------------------------------------------------
alter table public.agency_settings
  add column if not exists live_daily_target_seconds integer not null default 7200;
alter table public.agency_settings
  add column if not exists live_weekly_target_seconds integer not null default 43200;
alter table public.agency_settings
  add column if not exists live_monthly_target_seconds integer not null default 180000;

alter table public.agency_settings drop constraint if exists agency_settings_live_daily_target_check;
alter table public.agency_settings
  add constraint agency_settings_live_daily_target_check
  check (live_daily_target_seconds between 60 and 2592000);
alter table public.agency_settings drop constraint if exists agency_settings_live_weekly_target_check;
alter table public.agency_settings
  add constraint agency_settings_live_weekly_target_check
  check (live_weekly_target_seconds between 60 and 2592000);
alter table public.agency_settings drop constraint if exists agency_settings_live_monthly_target_check;
alter table public.agency_settings
  add constraint agency_settings_live_monthly_target_check
  check (live_monthly_target_seconds between 60 and 2592000);

-- ---------------------------------------------------------------------------
-- 2) Yayın oturumları (bir yayıncının aynı anda en fazla bir açık oturumu)
-- ---------------------------------------------------------------------------
create table if not exists public.agency_live_sessions (
  id uuid primary key default gen_random_uuid(),
  creator_user_id uuid not null references auth.users (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete cascade,
  source_type text not null default 'call' check (source_type in ('call', 'live', 'manual')),
  source_id text not null check (char_length(source_id) between 1 and 160),
  status text not null default 'live' check (status in ('live', 'paused', 'ended')),
  started_at timestamptz not null,
  segment_started_at timestamptz,
  accumulated_seconds integer not null default 0 check (accumulated_seconds >= 0),
  paused_at timestamptz,
  ended_at timestamptz,
  end_reason text check (end_reason is null or char_length(end_reason) <= 60),
  last_heartbeat_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (creator_user_id, source_type, source_id),
  constraint agency_live_sessions_ended_check check (status <> 'ended' or ended_at is not null),
  constraint agency_live_sessions_ended_after_start check (ended_at is null or ended_at >= started_at)
);

create unique index if not exists agency_live_sessions_one_open_uidx
  on public.agency_live_sessions (creator_user_id)
  where status in ('live', 'paused');
create index if not exists agency_live_sessions_agency_idx
  on public.agency_live_sessions (agency_id, status, started_at desc);
create index if not exists agency_live_sessions_creator_idx
  on public.agency_live_sessions (creator_user_id, started_at desc);
create index if not exists agency_live_sessions_source_idx
  on public.agency_live_sessions (source_type, source_id);

-- ---------------------------------------------------------------------------
-- 3) Günlük toplamlar (UTC günü; çapraz gece bölme accrue fonksiyonunda)
-- ---------------------------------------------------------------------------
create table if not exists public.agency_live_daily (
  creator_user_id uuid not null references auth.users (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete cascade,
  day date not null,
  live_seconds integer not null default 0 check (live_seconds >= 0),
  session_count integer not null default 0 check (session_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (creator_user_id, agency_id, day)
);

create index if not exists agency_live_daily_agency_day_idx
  on public.agency_live_daily (agency_id, day desc);

-- ---------------------------------------------------------------------------
-- 4) Hedefler (creator > agency > country > global; dönem: daily/weekly/monthly)
-- ---------------------------------------------------------------------------
create table if not exists public.agency_live_goals (
  id uuid primary key default gen_random_uuid(),
  creator_user_id uuid references auth.users (id) on delete cascade,
  agency_id uuid references public.agencies (id) on delete cascade,
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  period text not null check (period in ('daily', 'weekly', 'monthly')),
  target_seconds integer not null check (target_seconds between 60 and 2592000),
  active boolean not null default true,
  effective_from date not null default current_date,
  effective_until date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agency_live_goals_scope_check check (
    (creator_user_id is not null)::int + (agency_id is not null)::int + (country_code is not null)::int <= 1
  ),
  constraint agency_live_goals_window_check check (effective_until is null or effective_until >= effective_from)
);

create unique index if not exists agency_live_goals_creator_uidx
  on public.agency_live_goals (creator_user_id, period)
  where active and creator_user_id is not null;
create unique index if not exists agency_live_goals_agency_uidx
  on public.agency_live_goals (agency_id, period)
  where active and agency_id is not null;
create unique index if not exists agency_live_goals_country_uidx
  on public.agency_live_goals (country_code, period)
  where active and country_code is not null;
create unique index if not exists agency_live_goals_global_uidx
  on public.agency_live_goals (period)
  where active and creator_user_id is null and agency_id is null and country_code is null;

-- ---------------------------------------------------------------------------
-- 5) Olay defteri (append-only, idempotent)
-- ---------------------------------------------------------------------------
create table if not exists public.agency_live_events (
  id uuid primary key default gen_random_uuid(),
  creator_user_id uuid not null references auth.users (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete cascade,
  event_type text not null check (event_type in (
    'creator_live_started', 'creator_live_paused', 'creator_live_resumed', 'creator_live_ended',
    'video_call_started', 'video_call_ended', 'gift_sent',
    'creator_earning_created', 'creator_earning_settled',
    'creator_goal_completed', 'creator_goal_missed',
    'user_registered', 'user_first_purchase', 'agency_attribution_created'
  )),
  source_type text,
  source_id text,
  occurred_at timestamptz not null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists agency_live_events_creator_idx
  on public.agency_live_events (creator_user_id, occurred_at desc);
create index if not exists agency_live_events_agency_idx
  on public.agency_live_events (agency_id, occurred_at desc);
create index if not exists agency_live_events_type_idx
  on public.agency_live_events (agency_id, event_type, occurred_at desc);

-- Olay satırı değiştirilemez (DELETE yalnızca kullanıcı/ajans silinmesindeki
-- cascade ile olur; istemci rolleri zaten hiçbir yetkiye sahip değildir).
create or replace function public.agency_live_events_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'immutable_event_log' using errcode = '55000';
end;
$$;

drop trigger if exists agency_live_events_no_update on public.agency_live_events;
create trigger agency_live_events_no_update
before update on public.agency_live_events
for each row execute function public.agency_live_events_immutable();

-- ---------------------------------------------------------------------------
-- 6) Realtime akış tablosu (dar; yalnızca aktif ajans üyeleri kendi ajansını görür)
-- ---------------------------------------------------------------------------
create table if not exists public.agency_live_feed (
  id bigint generated always as identity primary key,
  agency_id uuid not null references public.agencies (id) on delete cascade,
  creator_user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null check (event_type in (
    'creator_live_started', 'creator_live_paused', 'creator_live_resumed',
    'creator_live_ended', 'creator_goal_completed', 'creator_goal_missed'
  )),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists agency_live_feed_agency_idx
  on public.agency_live_feed (agency_id, id desc);
create index if not exists agency_live_feed_created_idx
  on public.agency_live_feed (created_at);

alter table public.agency_live_feed enable row level security;

create or replace function public.agency_live_feed_can_read(p_agency_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.agency_members m
    where m.agency_id = p_agency_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.agency_role::text in ('owner', 'admin', 'manager', 'finance', 'viewer')
  );
$$;

revoke all on function public.agency_live_feed_can_read(uuid) from public;
revoke all on function public.agency_live_feed_can_read(uuid) from anon;
grant execute on function public.agency_live_feed_can_read(uuid) to authenticated;

drop policy if exists agency_live_feed_select_member on public.agency_live_feed;
create policy agency_live_feed_select_member
  on public.agency_live_feed
  for select
  to authenticated
  using (public.agency_live_feed_can_read(agency_id));

-- ---------------------------------------------------------------------------
-- 7) Tablo yetkileri (RLS + RPC-only; yalnızca feed SELECT alır)
-- ---------------------------------------------------------------------------
alter table public.agency_live_sessions enable row level security;
alter table public.agency_live_daily enable row level security;
alter table public.agency_live_goals enable row level security;
alter table public.agency_live_events enable row level security;

revoke all on public.agency_live_sessions from public, anon, authenticated;
revoke all on public.agency_live_daily from public, anon, authenticated;
revoke all on public.agency_live_goals from public, anon, authenticated;
revoke all on public.agency_live_events from public, anon, authenticated;
revoke all on public.agency_live_feed from public, anon, authenticated;

grant select on public.agency_live_feed to authenticated;

grant select, insert, update, delete on public.agency_live_sessions to service_role;
grant select, insert, update, delete on public.agency_live_daily to service_role;
grant select, insert, update, delete on public.agency_live_goals to service_role;
grant select, insert, update on public.agency_live_events to service_role;
grant select, insert, delete on public.agency_live_feed to service_role;

-- Realtime yayını (tablo zaten yayındaysa tekrar eklenmez).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'agency_live_feed'
     ) then
    alter publication supabase_realtime add table public.agency_live_feed;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 8) Yardımcı fonksiyonlar (iç kullanım; service_role)
-- ---------------------------------------------------------------------------
create or replace function public.agency_live_utc_day(p_ts timestamptz)
returns date
language sql
immutable
as $$
  select (p_ts at time zone 'UTC')::date;
$$;

create or replace function public.agency_live_overlap_seconds(
  p_start timestamptz,
  p_end timestamptz,
  p_from date,
  p_to date
)
returns integer
language sql
immutable
as $$
  select case
    when p_start is null or p_end is null or p_end <= p_start
         or p_from is null or p_to is null or p_to < p_from then 0
    else greatest(0, floor(extract(epoch from (
      least(p_end, ((p_to + 1)::timestamp at time zone 'UTC'))
      - greatest(p_start, (p_from::timestamp at time zone 'UTC'))
    )))::integer)
  end;
$$;

create or replace function public.agency_live_active_agency(p_creator uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select cm.agency_id
  from public.agency_creator_memberships cm
  join public.agencies a on a.id = cm.agency_id
  where cm.creator_user_id = p_creator
    and cm.creator_status = 'active'
    and a.status = 'active'
  order by cm.accepted_at desc nulls last, cm.created_at desc
  limit 1;
$$;

create or replace function public.agency_live_creator_country(p_creator uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select upper(nullif(btrim(coalesce(p.country_code, '')), ''))
  from public.profiles p
  where p.id = p_creator;
$$;

-- Hedef çözümü: creator > agency > country > global > agency_settings varsayılanı.
create or replace function public.agency_live_target_seconds(
  p_creator uuid,
  p_agency uuid,
  p_country text,
  p_period text,
  p_day date default null
)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := coalesce(p_day, public.agency_live_utc_day(now()));
  v_period text := lower(btrim(coalesce(p_period, 'daily')));
  v_country char(2) := nullif(upper(btrim(coalesce(p_country, ''))), '')::char(2);
  v_target integer;
begin
  select g.target_seconds into v_target
  from public.agency_live_goals g
  where g.period = v_period
    and g.active
    and g.effective_from <= v_day
    and (g.effective_until is null or g.effective_until >= v_day)
    and (
      (g.creator_user_id is not null and g.creator_user_id = p_creator)
      or (g.creator_user_id is null and g.agency_id is not null and g.agency_id = p_agency)
      or (g.creator_user_id is null and g.agency_id is null and g.country_code is not null and g.country_code = v_country)
      or (g.creator_user_id is null and g.agency_id is null and g.country_code is null)
    )
  order by case
    when g.creator_user_id is not null then 1
    when g.agency_id is not null then 2
    when g.country_code is not null then 3
    else 4
  end
  limit 1;

  if v_target is not null then
    return v_target;
  end if;

  select case v_period
    when 'daily' then s.live_daily_target_seconds
    when 'weekly' then s.live_weekly_target_seconds
    when 'monthly' then s.live_monthly_target_seconds
    else s.live_daily_target_seconds
  end
  into v_target
  from public.agency_settings s
  where s.id = 1;

  return coalesce(v_target, case v_period when 'weekly' then 43200 when 'monthly' then 180000 else 7200 end);
end;
$$;

-- Olay defterine ekleme + (gerekiyorsa) Realtime akışına yayma. true = yeni kayıt.
create or replace function public.agency_live_record_event(
  p_agency uuid,
  p_creator uuid,
  p_event text,
  p_source_type text,
  p_source_id text,
  p_occurred timestamptz,
  p_meta jsonb,
  p_idempotency_key text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  insert into public.agency_live_events (
    creator_user_id, agency_id, event_type, source_type, source_id,
    occurred_at, metadata, idempotency_key
  )
  values (
    p_creator, p_agency, p_event, p_source_type, p_source_id,
    p_occurred, coalesce(p_meta, '{}'::jsonb), p_idempotency_key
  )
  on conflict (idempotency_key) do nothing;

  get diagnostics v_rows = row_count;

  if v_rows > 0 and p_event in (
    'creator_live_started', 'creator_live_paused', 'creator_live_resumed',
    'creator_live_ended', 'creator_goal_completed', 'creator_goal_missed'
  ) then
    insert into public.agency_live_feed (agency_id, creator_user_id, event_type, occurred_at)
    values (p_agency, p_creator, p_event, least(coalesce(p_occurred, now()), now()));
  end if;

  return v_rows > 0;
end;
$$;

-- [p_from, p_to) aralığını UTC günlerine böler; günlük tabloya saniye ekler.
create or replace function public.agency_live_accrue_daily(
  p_creator uuid,
  p_agency uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cursor timestamptz;
  v_to timestamptz;
  v_day date;
  v_next timestamptz;
  v_secs integer;
  v_total integer := 0;
begin
  if p_creator is null or p_agency is null or p_from is null or p_to is null or p_to <= p_from then
    return 0;
  end if;

  v_to := p_to;
  -- Tek segment 24 saati aşamaz (saat/geri doldurma anormalliğine karşı koruma).
  if v_to - p_from > interval '24 hours' then
    v_to := p_from + interval '24 hours';
  end if;

  v_cursor := p_from;
  while v_cursor < v_to loop
    v_day := public.agency_live_utc_day(v_cursor);
    v_next := least(v_to, ((v_day + 1)::timestamp at time zone 'UTC'));
    v_secs := floor(extract(epoch from (v_next - v_cursor)))::integer;
    if v_secs > 0 then
      insert into public.agency_live_daily (creator_user_id, agency_id, day, live_seconds, session_count, updated_at)
      values (p_creator, p_agency, v_day, v_secs, 0, now())
      on conflict (creator_user_id, agency_id, day) do update
        set live_seconds = public.agency_live_daily.live_seconds + excluded.live_seconds,
            updated_at = now();
      v_total := v_total + v_secs;
    end if;
    v_cursor := v_next;
  end loop;

  return v_total;
end;
$$;

-- Günlük hedef tamamlandı mı? Tamamlandıysa tek seferlik olay + bildirim üretir.
create or replace function public.agency_live_check_goal_day(
  p_creator uuid,
  p_agency uuid,
  p_day date
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target integer;
  v_total integer;
  v_username text;
  v_owner uuid;
  v_key text;
  v_meta jsonb;
begin
  if p_creator is null or p_agency is null or p_day is null then
    return false;
  end if;

  v_target := public.agency_live_target_seconds(
    p_creator, p_agency, public.agency_live_creator_country(p_creator), 'daily', p_day
  );
  if v_target is null or v_target <= 0 then
    return false;
  end if;

  select coalesce(d.live_seconds, 0) into v_total
  from public.agency_live_daily d
  where d.creator_user_id = p_creator and d.agency_id = p_agency and d.day = p_day;
  v_total := coalesce(v_total, 0);

  if v_total < v_target then
    return false;
  end if;

  v_key := 'goal:creator_goal_completed:' || p_creator::text || ':' || p_day::text;
  if exists (select 1 from public.agency_live_events where idempotency_key = v_key) then
    return false;
  end if;

  v_meta := jsonb_build_object(
    'day', p_day,
    'target_seconds', v_target,
    'live_seconds', v_total
  );

  if not public.agency_live_record_event(
    p_agency, p_creator, 'creator_goal_completed', 'live_goal',
    p_creator::text || ':' || p_day::text, now(), v_meta, v_key
  ) then
    return false;
  end if;

  select p.username into v_username from public.profiles p where p.id = p_creator;

  for v_owner in
    select m.user_id
    from public.agency_members m
    where m.agency_id = p_agency and m.agency_role = 'owner' and m.status = 'active'
  loop
    perform public.agency_notify(
      v_owner, p_agency, 'creator_goal_completed',
      'Creator daily live goal completed',
      coalesce('@' || v_username, 'Creator') || ' completed the daily live goal ('
        || round(v_total / 60.0)::text || ' / ' || round(v_target / 60.0)::text || ' min).',
      v_meta || jsonb_build_object('creator_user_id', p_creator),
      'agency-goal:' || p_creator::text || ':' || p_day::text
    );
  end loop;

  perform public.agency_notify(
    p_creator, p_agency, 'creator_goal_completed',
    'Daily live goal completed',
    'You completed your daily live goal (' || round(v_total / 60.0)::text || ' / '
      || round(v_target / 60.0)::text || ' min).',
    v_meta || jsonb_build_object('creator_user_id', p_creator),
    'agency-goal-creator:' || p_creator::text || ':' || p_day::text
  );

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9) Olay alma: idempotent durum makinesi (service_role)
-- ---------------------------------------------------------------------------
create or replace function public.agency_live_ingest_event(
  p_creator_user_id uuid,
  p_event_type text,
  p_source_type text default null,
  p_source_id text default null,
  p_occurred_at timestamptz default null,
  p_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event text := lower(btrim(coalesce(p_event_type, '')));
  v_allowed text[] := array[
    'creator_live_started', 'creator_live_paused', 'creator_live_resumed', 'creator_live_ended',
    'video_call_started', 'video_call_ended', 'gift_sent',
    'creator_earning_created', 'creator_earning_settled',
    'creator_goal_completed', 'creator_goal_missed',
    'user_registered', 'user_first_purchase', 'agency_attribution_created'
  ];
  v_agency uuid;
  v_at timestamptz;
  v_stype text;
  v_sid text;
  v_key text;
  v_open public.agency_live_sessions;
  v_sess public.agency_live_sessions;
  v_delta integer := 0;
  v_meta jsonb := coalesce(p_meta, '{}'::jsonb);
begin
  if p_creator_user_id is null then
    raise exception 'creator_required';
  end if;
  if not (v_event = any (v_allowed)) then
    raise exception 'invalid_event_type';
  end if;

  -- İstemci/sağlayıcı damgası ileri tarihli olamaz; asla şimdiden ileri sayılmaz.
  v_at := least(coalesce(p_occurred_at, now()), now());

  v_agency := public.agency_live_active_agency(p_creator_user_id);
  if v_agency is null then
    return jsonb_build_object('recorded', false, 'reason', 'no_active_agency', 'event_type', v_event);
  end if;

  -- Aynı yayıncı için olaylar sıraya girer (çift oturum / yarış koruması).
  perform pg_advisory_xact_lock(hashtextextended(p_creator_user_id::text, 0));

  v_stype := coalesce(nullif(btrim(coalesce(p_source_type, '')), ''), 'manual');
  v_sid := nullif(btrim(coalesce(p_source_id, '')), '');

  -- --- creator_live_started: açık oturum yoksa yeni oturum açar -----------
  if v_event = 'creator_live_started' then
    v_sid := coalesce(v_sid, 'manual-' || gen_random_uuid()::text);
    v_key := v_stype || ':' || v_sid || ':' || v_event;

    select * into v_open
    from public.agency_live_sessions s
    where s.creator_user_id = p_creator_user_id and s.status in ('live', 'paused')
    limit 1;
    if found then
      return jsonb_build_object(
        'recorded', false, 'duplicate', false, 'reason', 'already_live',
        'event_type', v_event, 'session_id', v_open.id
      );
    end if;

    if exists (
      select 1 from public.agency_live_sessions s
      where s.creator_user_id = p_creator_user_id and s.source_type = v_stype and s.source_id = v_sid
    ) then
      return jsonb_build_object('recorded', false, 'duplicate', true, 'reason', 'duplicate_session', 'event_type', v_event);
    end if;

    insert into public.agency_live_sessions (
      creator_user_id, agency_id, source_type, source_id, status,
      started_at, segment_started_at, last_heartbeat_at
    )
    values (
      p_creator_user_id, v_agency, v_stype, v_sid, 'live',
      v_at, v_at, v_at
    )
    returning * into v_sess;

    perform public.agency_live_record_event(
      v_agency, p_creator_user_id, v_event, v_stype, v_sid, v_at, v_meta, v_key
    );

    return jsonb_build_object(
      'recorded', true, 'duplicate', false, 'event_type', v_event,
      'session_id', v_sess.id, 'occurred_at', v_at
    );
  end if;

  -- --- Diğer olaylar --------------------------------------------------------
  if v_event in ('creator_live_paused', 'creator_live_resumed', 'creator_live_ended') then
    v_key := v_stype || ':' || coalesce(v_sid, gen_random_uuid()::text) || ':' || v_event;

    if exists (select 1 from public.agency_live_events e where e.idempotency_key = v_key) then
      return jsonb_build_object('recorded', false, 'duplicate', true, 'event_type', v_event);
    end if;

    select * into v_open
    from public.agency_live_sessions s
    where s.creator_user_id = p_creator_user_id
      and s.status in ('live', 'paused')
      and (v_sid is null or (s.source_type = v_stype and s.source_id = v_sid))
    order by s.started_at desc
    limit 1;

    if not found then
      return jsonb_build_object('recorded', false, 'duplicate', false, 'reason', 'no_open_session', 'event_type', v_event);
    end if;

    if v_event = 'creator_live_paused' then
      if v_open.status = 'live' and v_open.segment_started_at is not null then
        v_delta := greatest(0, floor(extract(epoch from (v_at - v_open.segment_started_at)))::integer);
        if v_delta > 0 then
          perform public.agency_live_accrue_daily(p_creator_user_id, v_agency, v_open.segment_started_at, v_at);
        end if;
        update public.agency_live_sessions
           set accumulated_seconds = accumulated_seconds + v_delta,
               status = 'paused',
               paused_at = v_at,
               segment_started_at = null,
               last_heartbeat_at = greatest(last_heartbeat_at, v_at),
               updated_at = now()
         where id = v_open.id;
      else
        update public.agency_live_sessions
           set last_heartbeat_at = greatest(last_heartbeat_at, v_at),
               updated_at = now()
         where id = v_open.id;
      end if;

    elsif v_event = 'creator_live_resumed' then
      update public.agency_live_sessions
         set status = 'live',
             segment_started_at = case when status = 'paused' or segment_started_at is null then v_at else segment_started_at end,
             paused_at = case when status = 'paused' then null else paused_at end,
             last_heartbeat_at = greatest(last_heartbeat_at, v_at),
             updated_at = now()
       where id = v_open.id;

    elsif v_event = 'creator_live_ended' then
      if v_open.status = 'live' and v_open.segment_started_at is not null then
        v_delta := greatest(0, floor(extract(epoch from (v_at - v_open.segment_started_at)))::integer);
        if v_delta > 0 then
          perform public.agency_live_accrue_daily(p_creator_user_id, v_agency, v_open.segment_started_at, v_at);
        end if;
      end if;

      update public.agency_live_sessions
         set accumulated_seconds = accumulated_seconds + v_delta,
             status = 'ended',
             ended_at = greatest(v_at, started_at),
             end_reason = left(coalesce(nullif(btrim(coalesce(v_meta ->> 'reason', '')), ''), 'ended'), 60),
             segment_started_at = null,
             paused_at = coalesce(paused_at, case when v_open.status = 'paused' then greatest(v_at, started_at) else null end),
             last_heartbeat_at = greatest(last_heartbeat_at, v_at),
             updated_at = now()
       where id = v_open.id;

      insert into public.agency_live_daily (creator_user_id, agency_id, day, live_seconds, session_count, updated_at)
      values (p_creator_user_id, v_agency, public.agency_live_utc_day(v_open.started_at), 0, 1, now())
      on conflict (creator_user_id, agency_id, day) do update
        set session_count = public.agency_live_daily.session_count + 1,
            updated_at = now();

      perform public.agency_live_check_goal_day(p_creator_user_id, v_agency, public.agency_live_utc_day(v_open.started_at));
      perform public.agency_live_check_goal_day(p_creator_user_id, v_agency, public.agency_live_utc_day(greatest(v_at, v_open.started_at)));
    end if;

    perform public.agency_live_record_event(
      v_agency, p_creator_user_id, v_event, v_stype, v_sid, v_at, v_meta, v_key
    );

    return jsonb_build_object(
      'recorded', true, 'duplicate', false, 'event_type', v_event,
      'session_id', v_open.id, 'occurred_at', v_at
    );
  end if;

  -- --- Oturum durumunu değiştirmeyen olaylar (kazanç, çağrı, hediye, atıf) ---
  v_key := v_stype || ':' || coalesce(v_sid, gen_random_uuid()::text) || ':' || v_event;
  if exists (select 1 from public.agency_live_events e where e.idempotency_key = v_key) then
    return jsonb_build_object('recorded', false, 'duplicate', true, 'event_type', v_event);
  end if;

  perform public.agency_live_record_event(
    v_agency, p_creator_user_id, v_event, v_stype, v_sid, v_at, v_meta, v_key
  );

  return jsonb_build_object('recorded', true, 'duplicate', false, 'event_type', v_event, 'occurred_at', v_at);
end;
$$;

-- Kalp atışı: açık oturumun son doğrulanan anını ilerletir (süre yazmaz).
create or replace function public.agency_live_heartbeat(
  p_creator_user_id uuid,
  p_source_id text default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer := 0;
begin
  if p_creator_user_id is null then
    return 0;
  end if;

  update public.agency_live_sessions
     set last_heartbeat_at = greatest(last_heartbeat_at, now()),
         updated_at = now()
   where creator_user_id = p_creator_user_id
     and status in ('live', 'paused')
     and (p_source_id is null or source_id = p_source_id);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Bayat/bağlantısı kopmuş oturumları kapatır; son doğrulanan kalp atışından
-- sonrasını YAZMAZ. 4 saatlik sert üst sınırı uygular. Feed temizliği de burada.
create or replace function public.agency_live_expire_stale(
  p_stale_seconds integer default 300,
  p_max_seconds integer default 14400
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_stale integer := greatest(30, least(coalesce(p_stale_seconds, 300), 86400));
  v_max integer := greatest(600, least(coalesce(p_max_seconds, 14400), 86400));
  v_now timestamptz := now();
  v_s public.agency_live_sessions;
  v_cap_end timestamptz;
  v_end timestamptz;
  v_delta integer;
  v_remaining integer;
  v_reason text;
  v_expired integer := 0;
begin
  for v_s in
    select s.*
    from public.agency_live_sessions s
    where s.status in ('live', 'paused')
      and (
        s.last_heartbeat_at < v_now - make_interval(secs => v_stale)
        or s.started_at + make_interval(secs => v_max) <= v_now
      )
    order by s.started_at
    for update skip locked
  loop
    v_cap_end := v_s.started_at + make_interval(secs => v_max);
    v_delta := 0;
    v_end := least(v_now, greatest(v_s.started_at, coalesce(v_s.last_heartbeat_at, v_s.started_at)), v_cap_end);

    if v_s.status = 'live' and v_s.segment_started_at is not null then
      v_end := least(v_now, greatest(v_s.segment_started_at, coalesce(v_s.last_heartbeat_at, v_s.segment_started_at)), v_cap_end);
      v_remaining := greatest(0, v_max - v_s.accumulated_seconds);
      v_delta := least(
        greatest(0, floor(extract(epoch from (v_end - v_s.segment_started_at)))::integer),
        v_remaining
      );
      if v_delta > 0 then
        perform public.agency_live_accrue_daily(
          v_s.creator_user_id, v_s.agency_id,
          v_s.segment_started_at, v_s.segment_started_at + make_interval(secs => v_delta)
        );
        v_end := v_s.segment_started_at + make_interval(secs => v_delta);
      end if;
    elsif v_s.status = 'paused' then
      v_end := least(v_now, greatest(v_s.started_at, coalesce(v_s.paused_at, v_s.last_heartbeat_at, v_s.started_at)));
    end if;

    v_reason := case when v_cap_end <= v_now then 'max_duration' else 'heartbeat_timeout' end;
    v_end := greatest(v_end, v_s.started_at);

    update public.agency_live_sessions
       set status = 'ended',
           ended_at = v_end,
           end_reason = v_reason,
           accumulated_seconds = accumulated_seconds + v_delta,
           segment_started_at = null,
           paused_at = coalesce(paused_at, case when v_s.status = 'paused' then v_end else null end),
           updated_at = now()
     where id = v_s.id;

    insert into public.agency_live_daily (creator_user_id, agency_id, day, live_seconds, session_count, updated_at)
    values (v_s.creator_user_id, v_s.agency_id, public.agency_live_utc_day(v_s.started_at), 0, 1, now())
    on conflict (creator_user_id, agency_id, day) do update
      set session_count = public.agency_live_daily.session_count + 1,
          updated_at = now();

    perform public.agency_live_check_goal_day(v_s.creator_user_id, v_s.agency_id, public.agency_live_utc_day(v_s.started_at));

    insert into public.agency_live_feed (agency_id, creator_user_id, event_type, occurred_at)
    values (v_s.agency_id, v_s.creator_user_id, 'creator_live_ended', v_end);

    v_expired := v_expired + 1;
  end loop;

  delete from public.agency_live_feed where created_at < v_now - interval '14 days';

  return jsonb_build_object('expired', v_expired, 'server_time', v_now);
end;
$$;

-- Dünün (veya verilen günün) kaçırılan günlük hedeflerini tek seferlik işler.
create or replace function public.agency_live_evaluate_missed_goals(
  p_day date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := coalesce(p_day, public.agency_live_utc_day(now()) - 1);
  v_cm record;
  v_target integer;
  v_total integer;
  v_key text;
  v_meta jsonb;
  v_evaluated integer := 0;
  v_missed integer := 0;
  v_owner uuid;
begin
  for v_cm in
    select cm.creator_user_id, cm.agency_id, p.username, p.country_code
    from public.agency_creator_memberships cm
    join public.agencies a on a.id = cm.agency_id and a.status = 'active'
    join public.profiles p on p.id = cm.creator_user_id
    where cm.creator_status in ('active', 'paused')
      and cm.start_date <= v_day
      and (cm.end_date is null or cm.end_date >= v_day)
  loop
    v_evaluated := v_evaluated + 1;
    v_target := public.agency_live_target_seconds(
      v_cm.creator_user_id, v_cm.agency_id, v_cm.country_code::text, 'daily', v_day
    );
    select coalesce(d.live_seconds, 0) into v_total
    from public.agency_live_daily d
    where d.creator_user_id = v_cm.creator_user_id
      and d.agency_id = v_cm.agency_id
      and d.day = v_day;
    v_total := coalesce(v_total, 0);

    if v_target is null or v_target <= 0 or v_total >= v_target then
      continue;
    end if;

    v_key := 'goal:creator_goal_missed:' || v_cm.creator_user_id::text || ':' || v_day::text;
    if exists (select 1 from public.agency_live_events e where e.idempotency_key = v_key) then
      continue;
    end if;

    v_meta := jsonb_build_object('day', v_day, 'target_seconds', v_target, 'live_seconds', v_total);
    if not public.agency_live_record_event(
      v_cm.agency_id, v_cm.creator_user_id, 'creator_goal_missed', 'live_goal',
      v_cm.creator_user_id::text || ':' || v_day::text, now(), v_meta, v_key
    ) then
      continue;
    end if;

    v_missed := v_missed + 1;

    for v_owner in
      select m.user_id
      from public.agency_members m
      where m.agency_id = v_cm.agency_id and m.agency_role = 'owner' and m.status = 'active'
    loop
      perform public.agency_notify(
        v_owner, v_cm.agency_id, 'creator_goal_missed',
        'Creator daily live goal missed',
        coalesce('@' || v_cm.username, 'Creator') || ' did not reach the daily live goal ('
          || round(v_total / 60.0)::text || ' / ' || round(v_target / 60.0)::text || ' min).',
        v_meta || jsonb_build_object('creator_user_id', v_cm.creator_user_id),
        'agency-goal-miss:' || v_cm.creator_user_id::text || ':' || v_day::text
      );
    end loop;

    perform public.agency_notify(
      v_cm.creator_user_id, v_cm.agency_id, 'creator_goal_missed',
      'Daily live goal missed',
      'You did not reach the daily live goal ('
        || round(v_total / 60.0)::text || ' / ' || round(v_target / 60.0)::text || ' min).',
      v_meta || jsonb_build_object('creator_user_id', v_cm.creator_user_id),
      'agency-goal-miss-creator:' || v_cm.creator_user_id::text || ':' || v_day::text
    );
  end loop;

  return jsonb_build_object('day', v_day, 'evaluated', v_evaluated, 'missed', v_missed);
end;
$$;

-- İç fonksiyon yetkileri: yalnızca service_role.
revoke all on function public.agency_live_utc_day(timestamptz) from public;
revoke all on function public.agency_live_overlap_seconds(timestamptz, timestamptz, date, date) from public;
revoke all on function public.agency_live_active_agency(uuid) from public;
revoke all on function public.agency_live_creator_country(uuid) from public;
revoke all on function public.agency_live_target_seconds(uuid, uuid, text, text, date) from public;
revoke all on function public.agency_live_record_event(uuid, uuid, text, text, text, timestamptz, jsonb, text) from public;
revoke all on function public.agency_live_accrue_daily(uuid, uuid, timestamptz, timestamptz) from public;
revoke all on function public.agency_live_check_goal_day(uuid, uuid, date) from public;
revoke all on function public.agency_live_ingest_event(uuid, text, text, text, timestamptz, jsonb) from public;
revoke all on function public.agency_live_heartbeat(uuid, text) from public;
revoke all on function public.agency_live_expire_stale(integer, integer) from public;
revoke all on function public.agency_live_evaluate_missed_goals(date) from public;
revoke all on function public.agency_live_events_immutable() from public;

revoke all on function public.agency_live_utc_day(timestamptz) from anon, authenticated;
revoke all on function public.agency_live_overlap_seconds(timestamptz, timestamptz, date, date) from anon, authenticated;
revoke all on function public.agency_live_active_agency(uuid) from anon, authenticated;
revoke all on function public.agency_live_creator_country(uuid) from anon, authenticated;
revoke all on function public.agency_live_target_seconds(uuid, uuid, text, text, date) from anon, authenticated;
revoke all on function public.agency_live_record_event(uuid, uuid, text, text, text, timestamptz, jsonb, text) from anon, authenticated;
revoke all on function public.agency_live_accrue_daily(uuid, uuid, timestamptz, timestamptz) from anon, authenticated;
revoke all on function public.agency_live_check_goal_day(uuid, uuid, date) from anon, authenticated;
revoke all on function public.agency_live_ingest_event(uuid, text, text, text, timestamptz, jsonb) from anon, authenticated;
revoke all on function public.agency_live_heartbeat(uuid, text) from anon, authenticated;
revoke all on function public.agency_live_expire_stale(integer, integer) from anon, authenticated;
revoke all on function public.agency_live_evaluate_missed_goals(date) from anon, authenticated;
revoke all on function public.agency_live_events_immutable() from anon, authenticated;

grant execute on function public.agency_live_utc_day(timestamptz) to service_role;
grant execute on function public.agency_live_overlap_seconds(timestamptz, timestamptz, date, date) to service_role;
grant execute on function public.agency_live_active_agency(uuid) to service_role;
grant execute on function public.agency_live_creator_country(uuid) to service_role;
grant execute on function public.agency_live_target_seconds(uuid, uuid, text, text, date) to service_role;
grant execute on function public.agency_live_record_event(uuid, uuid, text, text, text, timestamptz, jsonb, text) to service_role;
grant execute on function public.agency_live_accrue_daily(uuid, uuid, timestamptz, timestamptz) to service_role;
grant execute on function public.agency_live_check_goal_day(uuid, uuid, date) to service_role;
grant execute on function public.agency_live_ingest_event(uuid, text, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.agency_live_heartbeat(uuid, text) to service_role;
grant execute on function public.agency_live_expire_stale(integer, integer) to service_role;
grant execute on function public.agency_live_evaluate_missed_goals(date) to service_role;

-- ---------------------------------------------------------------------------
-- 10) Güvenilir sunucu tetikleyicileri
-- ---------------------------------------------------------------------------

-- 10a) calls: LiveKit doğrulamalı fatura alanlarından oturum aç/kapat.
--      İstemcinin bildirdiği olay yoktur; yalnızca sunucunun yazdığı
--      billing_started_at / billing_last_verified_at / status / ended_at kullanılır.
create or replace function public.agency_live_on_call_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sid text := new.id::text;
  v_end timestamptz;
begin
  begin
    -- Başlangıç: oturum henüz açılmamış ve fatura doğrulanmış.
    if new.billing_started_at is not null and new.status = 'accepted' then
      if not exists (
        select 1 from public.agency_live_sessions s
        where s.creator_user_id = new.callee_id
          and s.source_type = 'call'
          and s.source_id = v_sid
      ) then
        perform public.agency_live_ingest_event(
          new.callee_id, 'creator_live_started', 'call', v_sid,
          new.billing_started_at,
          jsonb_build_object('call_id', new.id, 'trigger', 'calls')
        );
      end if;

      -- Kalp atışı senkronu (olay yazmaz).
      if new.billing_last_verified_at is not null then
        update public.agency_live_sessions
           set last_heartbeat_at = greatest(last_heartbeat_at, new.billing_last_verified_at),
               updated_at = now()
         where creator_user_id = new.callee_id
           and source_type = 'call'
           and source_id = v_sid
           and status in ('live', 'paused');
      end if;
    end if;

    -- Bitiş: çağrı 'accepted' durumundan çıktıysa oturumu kapat.
    if new.billing_started_at is not null and new.status <> 'accepted' then
      if exists (
        select 1 from public.agency_live_sessions s
        where s.creator_user_id = new.callee_id
          and s.source_type = 'call'
          and s.source_id = v_sid
          and s.status in ('live', 'paused')
      ) then
        v_end := coalesce(new.ended_at, now());
        -- Faturalanan üst sınır: son kalp atışı + 30 sn (güncel
        -- finalize_accepted_call ile birebir aynı doğrulama payı).
        v_end := least(
          v_end,
          coalesce(new.billing_last_verified_at, new.billing_started_at) + interval '30 seconds'
        );
        v_end := greatest(v_end, new.billing_started_at);
        perform public.agency_live_ingest_event(
          new.callee_id, 'creator_live_ended', 'call', v_sid, v_end,
          jsonb_build_object(
            'call_id', new.id,
            'reason', coalesce(new.end_reason::text, 'ended'),
            'trigger', 'calls'
          )
        );
      end if;
    end if;
  exception when others then
    -- İzleme hatası çağrı/fatura akışını ASLA engellemez.
    raise warning 'agency_live_on_call_change: %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists agency_live_calls_sync on public.calls;
create trigger agency_live_calls_sync
after insert or update of status, billing_started_at, billing_last_verified_at, ended_at
on public.calls
for each row execute function public.agency_live_on_call_change();

-- 10b) earnings_ledger: yayıncı kazancı oluştu olayı (aktif ajansı varsa).
create or replace function public.agency_live_on_earning()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    perform public.agency_live_ingest_event(
      new.user_id, 'creator_earning_created', 'earnings_ledger', new.id::text,
      new.created_at,
      jsonb_build_object(
        'gross_minor', new.gross_minor,
        'commission_minor', new.commission_minor,
        'net_minor', new.net_minor,
        'status', new.status::text,
        'entry_type', new.entry_type::text
      )
    );
  exception when others then
    raise warning 'agency_live_on_earning: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists agency_live_earnings_sync on public.earnings_ledger;
create trigger agency_live_earnings_sync
after insert on public.earnings_ledger
for each row execute function public.agency_live_on_earning();

-- 10c) earnings_releases: kazanç yerleşti (settled) olayı.
create or replace function public.agency_live_on_earning_release()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    perform public.agency_live_ingest_event(
      new.user_id, 'creator_earning_settled', 'earnings_release', new.earnings_ledger_id::text,
      new.released_at,
      jsonb_build_object('amount_minor', new.amount_minor)
    );
  exception when others then
    raise warning 'agency_live_on_earning_release: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists agency_live_earnings_release_sync on public.earnings_releases;
create trigger agency_live_earnings_release_sync
after insert on public.earnings_releases
for each row execute function public.agency_live_on_earning_release();

revoke all on function public.agency_live_on_call_change() from public;
revoke all on function public.agency_live_on_earning() from public;
revoke all on function public.agency_live_on_earning_release() from public;
revoke all on function public.agency_live_on_call_change() from anon, authenticated;
revoke all on function public.agency_live_on_earning() from anon, authenticated;
revoke all on function public.agency_live_on_earning_release() from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 11) Ajans paneli RPC'si: canlı yayıncı izleme (authenticated, üyelik kapılı)
-- ---------------------------------------------------------------------------
create or replace function public.agency_live_monitor(
  p_agency_id uuid,
  p_from date default null,
  p_to date default null,
  p_status text default null,
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_today date := public.agency_live_utc_day(now());
  v_from date := coalesce(p_from, public.agency_live_utc_day(now()));
  v_to date := coalesce(p_to, coalesce(p_from, public.agency_live_utc_day(now())));
  v_limit integer := case when p_limit is null or p_limit < 1 then 50 when p_limit > 200 then 200 else p_limit end;
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_week_start date := v_today - (extract(isodow from v_today)::integer - 1);
  v_month_start date := date_trunc('month', v_today::timestamp)::date;
  v_status text := upper(btrim(coalesce(p_status, '')));
  v_search text := lower(btrim(coalesce(p_search, '')));
  v_agency_status public.agency_status;
  v_result jsonb;
begin
  perform public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']);

  if v_to < v_from then
    raise exception 'invalid_range';
  end if;
  if (v_to - v_from) > 366 then
    raise exception 'range_too_large';
  end if;

  select a.status into v_agency_status from public.agencies a where a.id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  with base as (
    select
      cm.creator_user_id,
      cm.creator_status,
      p.username,
      coalesce(
        nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
        p.username
      ) as display_name,
      p.avatar_url,
      p.country_code,
      s.status as session_status,
      s.started_at as session_started_at,
      s.segment_started_at,
      coalesce(s.accumulated_seconds, 0) as accumulated_seconds,
      s.last_heartbeat_at as session_last_heartbeat_at,
      case
        when s.status = 'live' and s.segment_started_at is not null then least(
          v_now,
          greatest(
            s.segment_started_at,
            coalesce(s.last_heartbeat_at, s.segment_started_at) + interval '30 seconds'
          ),
          s.started_at + make_interval(secs => 14400)
        )
        else null
      end as effective_end,
      up.last_seen_at
    from public.agency_creator_memberships cm
    join public.profiles p on p.id = cm.creator_user_id
    left join public.agency_live_sessions s
      on s.creator_user_id = cm.creator_user_id
     and s.agency_id = p_agency_id
     and s.status in ('live', 'paused')
    left join public.user_presence up on up.user_id = cm.creator_user_id
    where cm.agency_id = p_agency_id
      and cm.creator_status in ('invited', 'pending_acceptance', 'active', 'paused')
  ),
  measured as (
    select
      b.*,
      case
        when b.session_status = 'live' and b.segment_started_at is not null then
          least(
            greatest(0, floor(extract(epoch from (b.effective_end - b.segment_started_at)))::integer),
            greatest(0, 14400 - b.accumulated_seconds)
          )
        else 0
      end as ongoing_seconds,
      coalesce((
        select d.live_seconds from public.agency_live_daily d
        where d.creator_user_id = b.creator_user_id and d.agency_id = p_agency_id and d.day = v_today
      ), 0) as d_today,
      coalesce((
        select sum(d.live_seconds)::integer from public.agency_live_daily d
        where d.creator_user_id = b.creator_user_id and d.agency_id = p_agency_id
          and d.day between v_from and v_to
      ), 0) as d_range,
      coalesce((
        select sum(d.live_seconds)::integer from public.agency_live_daily d
        where d.creator_user_id = b.creator_user_id and d.agency_id = p_agency_id
          and d.day between v_week_start and v_today
      ), 0) as d_week,
      coalesce((
        select sum(d.live_seconds)::integer from public.agency_live_daily d
        where d.creator_user_id = b.creator_user_id and d.agency_id = p_agency_id
          and d.day between v_month_start and v_today
      ), 0) as d_month,
      (
        select max(s2.ended_at) from public.agency_live_sessions s2
        where s2.creator_user_id = b.creator_user_id and s2.agency_id = p_agency_id and s2.status = 'ended'
      ) as last_live_at,
      exists (
        select 1 from public.agency_live_sessions s3
        where s3.creator_user_id = b.creator_user_id and s3.agency_id = p_agency_id
      ) as has_history,
      coalesce((
        select sum(coalesce(el.net_minor, 0))::bigint from public.earnings_ledger el
        where el.user_id = b.creator_user_id
          and el.created_at >= (v_today::timestamp at time zone 'UTC')
          and el.created_at < ((v_today + 1)::timestamp at time zone 'UTC')
          and el.status in ('pending', 'available', 'paid')
      ), 0) as today_net_minor,
      coalesce((
        select sum(coalesce(el.gross_minor, 0))::bigint from public.earnings_ledger el
        where el.user_id = b.creator_user_id
          and el.created_at >= (v_today::timestamp at time zone 'UTC')
          and el.created_at < ((v_today + 1)::timestamp at time zone 'UTC')
          and el.status in ('pending', 'available', 'paid')
      ), 0) as today_gross_minor,
      coalesce((
        select sum(coalesce(el.net_minor, 0))::bigint from public.earnings_ledger el
        where el.user_id = b.creator_user_id
          and el.created_at >= (v_month_start::timestamp at time zone 'UTC')
          and el.created_at < ((v_today + 1)::timestamp at time zone 'UTC')
          and el.status in ('pending', 'available', 'paid')
      ), 0) as month_net_minor,
      coalesce((
        select sum(l.commission_amount_minor)::bigint from public.agency_commission_ledger l
        where l.agency_id = p_agency_id
          and l.creator_user_id = b.creator_user_id
          and l.commission_type::text = 'creator_revenue'
          and l.ledger_status::text <> 'rejected'
          and l.created_at >= (v_today::timestamp at time zone 'UTC')
          and l.created_at < ((v_today + 1)::timestamp at time zone 'UTC')
      ), 0) as today_commission_minor,
      coalesce((
        select sum(l.commission_amount_minor)::bigint from public.agency_commission_ledger l
        where l.agency_id = p_agency_id
          and l.creator_user_id = b.creator_user_id
          and l.commission_type::text = 'creator_revenue'
          and l.ledger_status::text <> 'rejected'
          and l.created_at >= (v_month_start::timestamp at time zone 'UTC')
          and l.created_at < ((v_today + 1)::timestamp at time zone 'UTC')
      ), 0) as month_commission_minor,
      public.agency_live_target_seconds(b.creator_user_id, p_agency_id, b.country_code::text, 'daily', v_today) as daily_target,
      public.agency_live_target_seconds(b.creator_user_id, p_agency_id, b.country_code::text, 'weekly', v_today) as weekly_target,
      public.agency_live_target_seconds(b.creator_user_id, p_agency_id, b.country_code::text, 'monthly', v_today) as monthly_target
    from base b
  ),
  scored as (
    select
      m.creator_user_id,
      m.creator_status,
      m.username,
      m.display_name,
      m.avatar_url,
      m.country_code,
      m.session_status,
      m.session_started_at,
      m.session_last_heartbeat_at,
      m.last_seen_at,
      m.last_live_at,
      m.has_history,
      m.daily_target,
      m.weekly_target,
      m.monthly_target,
      m.today_net_minor,
      m.today_gross_minor,
      m.month_net_minor,
      m.today_commission_minor,
      m.month_commission_minor,
      (m.accumulated_seconds + m.ongoing_seconds) as live_seconds_now,
      (m.d_today + case when m.session_status = 'live' then least(
        public.agency_live_overlap_seconds(m.segment_started_at, m.effective_end, v_today, v_today), m.ongoing_seconds
      ) else 0 end) as today_seconds,
      (m.d_range + case when m.session_status = 'live' then least(
        public.agency_live_overlap_seconds(m.segment_started_at, m.effective_end, v_from, v_to), m.ongoing_seconds
      ) else 0 end) as range_seconds,
      (m.d_week + case when m.session_status = 'live' then least(
        public.agency_live_overlap_seconds(m.segment_started_at, m.effective_end, v_week_start, v_today), m.ongoing_seconds
      ) else 0 end) as week_seconds,
      (m.d_month + case when m.session_status = 'live' then least(
        public.agency_live_overlap_seconds(m.segment_started_at, m.effective_end, v_month_start, v_today), m.ongoing_seconds
      ) else 0 end) as month_seconds
    from measured m
  ),
  statused as (
    select
      s.*,
      case
        when v_agency_status <> 'active' or s.creator_status = 'paused' then 'SUSPENDED'
        when s.session_status = 'live' then 'LIVE'
        when s.session_status = 'paused' then 'PAUSED'
        when s.creator_status in ('invited', 'pending_acceptance') then 'NOT_STARTED'
        when s.daily_target > 0 and s.today_seconds >= s.daily_target then 'COMPLETED'
        when s.today_seconds > 0 then 'INCOMPLETE'
        when coalesce(s.last_seen_at, 'epoch'::timestamptz) > v_now - interval '2 minutes' then 'ONLINE'
        when s.has_history then 'OFFLINE'
        else 'NOT_STARTED'
      end as display_status,
      case
        when s.session_status = 'live' then 'LIVE'
        when s.session_status = 'paused' then 'PAUSED'
        when coalesce(s.last_seen_at, 'epoch'::timestamptz) > v_now - interval '2 minutes' then 'ONLINE'
        else 'OFFLINE'
      end as live_status,
      case
        when s.daily_target > 0 and s.today_seconds >= s.daily_target then 'COMPLETED'
        when s.today_seconds > 0 then 'IN_PROGRESS'
        else 'NOT_STARTED'
      end as goal_status,
      greatest(s.daily_target - s.today_seconds, 0) as today_remaining_seconds,
      greatest(s.today_seconds - s.daily_target, 0) as today_extra_seconds,
      case when s.daily_target > 0
        then least(10000, round(s.today_seconds * 10000.0 / s.daily_target)::integer)
        else 0
      end as today_completion_bps,
      case when s.monthly_target > 0
        then least(10000, round(s.month_seconds * 10000.0 / s.monthly_target)::integer)
        else 0
      end as month_completion_bps
    from scored s
  )
  select jsonb_build_object(
    'server_time', v_now,
    'from', v_from,
    'to', v_to,
    'currency', 'USD',
    'summary', coalesce((
      select jsonb_build_object(
        'total_creators', count(*),
        'active_creators', count(*) filter (where creator_status = 'active'),
        'pending_creators', count(*) filter (where creator_status in ('invited', 'pending_acceptance')),
        'live_now', count(*) filter (where display_status = 'LIVE'),
        'paused_now', count(*) filter (where display_status = 'PAUSED'),
        'online_now', count(*) filter (where live_status = 'ONLINE'),
        'completed_today', count(*) filter (where display_status = 'COMPLETED'),
        'incomplete_today', count(*) filter (where display_status = 'INCOMPLETE'),
        'not_started_today', count(*) filter (where display_status in ('NOT_STARTED', 'ONLINE', 'OFFLINE')),
        'suspended_now', count(*) filter (where display_status = 'SUSPENDED'),
        'today_seconds_total', coalesce(sum(today_seconds), 0)::bigint,
        'range_seconds_total', coalesce(sum(range_seconds), 0)::bigint,
        'month_seconds_total', coalesce(sum(month_seconds), 0)::bigint,
        'today_net_minor', coalesce(sum(today_net_minor), 0)::bigint,
        'today_gross_minor', coalesce(sum(today_gross_minor), 0)::bigint,
        'month_net_minor', coalesce(sum(month_net_minor), 0)::bigint,
        'today_agency_commission_minor', coalesce(sum(today_commission_minor), 0)::bigint,
        'month_agency_commission_minor', coalesce(sum(month_commission_minor), 0)::bigint
      )
      from statused
    ), '{}'::jsonb),
    'filtered_total', (
      select count(*) from statused s
      where (v_status = '' or s.display_status = v_status)
        and (v_search = ''
          or lower(s.username) like '%' || v_search || '%'
          or lower(s.display_name) like '%' || v_search || '%')
    ),
    'creators', coalesce((
      select jsonb_agg(x.row_json order by x.sort_rank, x.username_lower)
      from (
        select
          case s.display_status
            when 'LIVE' then 0
            when 'PAUSED' then 1
            when 'ONLINE' then 2
            when 'INCOMPLETE' then 3
            when 'COMPLETED' then 4
            when 'OFFLINE' then 5
            when 'NOT_STARTED' then 6
            else 7
          end as sort_rank,
          lower(s.username) as username_lower,
          jsonb_build_object(
            'creator_user_id', s.creator_user_id,
            'username', s.username,
            'display_name', s.display_name,
            'avatar_url', s.avatar_url,
            'country_code', s.country_code,
            'membership_status', s.creator_status,
            'status', s.display_status,
            'live_status', s.live_status,
            'goal_status', s.goal_status,
            'session_status', s.session_status,
            'is_live', s.session_status = 'live',
            'live_started_at', s.session_started_at,
            'live_seconds_now', s.live_seconds_now,
            'today_seconds', s.today_seconds,
            'range_seconds', s.range_seconds,
            'weekly_seconds', s.week_seconds,
            'monthly_seconds', s.month_seconds,
            'daily_target_seconds', s.daily_target,
            'weekly_target_seconds', s.weekly_target,
            'monthly_target_seconds', s.monthly_target,
            'today_remaining_seconds', s.today_remaining_seconds,
            'today_extra_seconds', s.today_extra_seconds,
            'today_completion_bps', s.today_completion_bps,
            'month_completion_bps', s.month_completion_bps,
            'today_net_minor', s.today_net_minor,
            'today_gross_minor', s.today_gross_minor,
            'month_net_minor', s.month_net_minor,
            'today_commission_minor', s.today_commission_minor,
            'month_commission_minor', s.month_commission_minor,
            'currency', 'USD',
            'last_seen_at', s.last_seen_at,
            'last_live_at', s.last_live_at,
            'last_activity_at', nullif(greatest(
              coalesce(s.last_seen_at, 'epoch'::timestamptz),
              coalesce(s.last_live_at, 'epoch'::timestamptz),
              coalesce(s.session_last_heartbeat_at, 'epoch'::timestamptz)
            ), 'epoch'::timestamptz)
          ) as row_json
        from statused s
        where (v_status = '' or s.display_status = v_status)
          and (v_search = ''
            or lower(s.username) like '%' || v_search || '%'
            or lower(s.display_name) like '%' || v_search || '%')
        order by sort_rank, username_lower
        limit v_limit offset v_offset
      ) x
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.agency_live_monitor(uuid, date, date, text, text, integer, integer) from public;
revoke all on function public.agency_live_monitor(uuid, date, date, text, text, integer, integer) from anon;
grant execute on function public.agency_live_monitor(uuid, date, date, text, text, integer, integer) to authenticated;
grant execute on function public.agency_live_monitor(uuid, date, date, text, text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 12) Yayıncı kazanç kırılımı (yalnızca doğrulanmış defter kayıtları)
-- ---------------------------------------------------------------------------
create or replace function public.agency_creator_earnings_breakdown(
  p_agency_id uuid,
  p_creator_user_id uuid,
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := public.agency_live_utc_day(now());
  v_to date := coalesce(p_to, public.agency_live_utc_day(now()));
  v_from date := coalesce(p_from, v_to - 29);
  v_result jsonb;
begin
  perform public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']);

  if v_to < v_from then
    raise exception 'invalid_range';
  end if;
  if (v_to - v_from) > 366 then
    raise exception 'range_too_large';
  end if;

  if not exists (
    select 1 from public.agency_creator_memberships cm
    where cm.agency_id = p_agency_id and cm.creator_user_id = p_creator_user_id
  ) then
    raise exception 'creator_not_found' using errcode = 'P0002';
  end if;

  with base as (
    select el.*
    from public.earnings_ledger el
    where el.user_id = p_creator_user_id
      and el.created_at >= (v_from::timestamp at time zone 'UTC')
      and el.created_at < ((v_to + 1)::timestamp at time zone 'UTC')
  ),
  agg as (
    select
      el.entry_type::text as entry_type,
      count(*)::integer as entries,
      coalesce(sum(el.gross_minor), 0)::bigint as gross_minor,
      coalesce(sum(el.commission_minor), 0)::bigint as platform_commission_minor,
      coalesce(sum(el.net_minor), 0)::bigint as net_minor,
      coalesce(sum(case when el.status = 'pending' then el.net_minor else 0 end), 0)::bigint as pending_minor,
      coalesce(sum(case when el.status = 'available' then el.net_minor else 0 end), 0)::bigint as available_minor,
      coalesce(sum(case when el.status = 'paid' then el.net_minor else 0 end), 0)::bigint as paid_minor,
      coalesce(sum(case when el.status = 'reversed' then el.net_minor else 0 end), 0)::bigint as reversed_minor
    from base el
    group by el.entry_type
  )
  select jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'currency', 'USD',
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object(
        'entry_type', a.entry_type,
        'entries', a.entries,
        'gross_minor', a.gross_minor,
        'platform_commission_minor', a.platform_commission_minor,
        'net_minor', a.net_minor,
        'pending_minor', a.pending_minor,
        'available_minor', a.available_minor,
        'paid_minor', a.paid_minor,
        'reversed_minor', a.reversed_minor
      ) order by a.entry_type)
      from agg a
    ), '[]'::jsonb),
    'totals', coalesce((
      select jsonb_build_object(
        'entries', coalesce(sum(a.entries), 0),
        'gross_minor', coalesce(sum(a.gross_minor), 0),
        'platform_commission_minor', coalesce(sum(a.platform_commission_minor), 0),
        'net_minor', coalesce(sum(a.net_minor), 0),
        'pending_minor', coalesce(sum(a.pending_minor), 0),
        'available_minor', coalesce(sum(a.available_minor), 0),
        'paid_minor', coalesce(sum(a.paid_minor), 0),
        'reversed_minor', coalesce(sum(a.reversed_minor), 0)
      ) from agg a
    ), '{}'::jsonb),
    'unpriced_entries', (
      select count(*)::integer from base el where el.net_minor is null
    ),
    'agency_commission_minor', coalesce((
      select sum(l.commission_amount_minor)::bigint
      from public.agency_commission_ledger l
      where l.agency_id = p_agency_id
        and l.creator_user_id = p_creator_user_id
        and l.commission_type::text = 'creator_revenue'
        and l.ledger_status::text <> 'rejected'
        and l.created_at >= (v_from::timestamp at time zone 'UTC')
        and l.created_at < ((v_to + 1)::timestamp at time zone 'UTC')
    ), 0),
    'note', 'verified_ledger_only'
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.agency_creator_earnings_breakdown(uuid, uuid, date, date) from public;
revoke all on function public.agency_creator_earnings_breakdown(uuid, uuid, date, date) from anon;
grant execute on function public.agency_creator_earnings_breakdown(uuid, uuid, date, date) to authenticated;
grant execute on function public.agency_creator_earnings_breakdown(uuid, uuid, date, date) to service_role;

-- ---------------------------------------------------------------------------
-- 13) Yönetici RPC'leri (hedef yönetimi)
-- ---------------------------------------------------------------------------
create or replace function public.admin_live_goals(
  p_agency_id uuid default null,
  p_creator_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.admin_require('agencies.view');

  select jsonb_build_object(
    'defaults', (
      select jsonb_build_object(
        'daily', s.live_daily_target_seconds,
        'weekly', s.live_weekly_target_seconds,
        'monthly', s.live_monthly_target_seconds
      )
      from public.agency_settings s where s.id = 1
    ),
    'goals', coalesce((
      select jsonb_agg(to_jsonb(g) order by g.period, g.created_at)
      from public.agency_live_goals g
      where (p_agency_id is null and p_creator_user_id is null)
         or g.agency_id = p_agency_id
         or g.creator_user_id = p_creator_user_id
         or (g.agency_id is null and g.creator_user_id is null)
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_live_goals(uuid, uuid) from public;
revoke all on function public.admin_live_goals(uuid, uuid) from anon;
grant execute on function public.admin_live_goals(uuid, uuid) to authenticated;
grant execute on function public.admin_live_goals(uuid, uuid) to service_role;

create or replace function public.admin_upsert_live_goal(
  p_scope text,
  p_period text default 'daily',
  p_target_seconds integer default null,
  p_agency_id uuid default null,
  p_creator_user_id uuid default null,
  p_country_code text default null,
  p_effective_from date default null,
  p_effective_until date default null,
  p_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_scope text := lower(btrim(coalesce(p_scope, '')));
  v_period text := lower(btrim(coalesce(p_period, 'daily')));
  v_country char(2);
  v_from date := coalesce(p_effective_from, public.agency_live_utc_day(now()));
  v_uid uuid := (select auth.uid());
  v_existing public.agency_live_goals;
  v_row public.agency_live_goals;
  v_found boolean := false;
begin
  perform public.admin_require('agencies.manage');

  if v_scope not in ('global', 'country', 'agency', 'creator') then
    raise exception 'invalid_scope';
  end if;
  if v_period not in ('daily', 'weekly', 'monthly') then
    raise exception 'invalid_period';
  end if;
  if p_effective_until is not null and p_effective_until < v_from then
    raise exception 'invalid_window';
  end if;

  if v_scope = 'creator' then
    if p_creator_user_id is null then
      raise exception 'creator_required';
    end if;
    if not exists (select 1 from public.profiles pr where pr.id = p_creator_user_id) then
      raise exception 'creator_not_found';
    end if;
  elsif v_scope = 'agency' then
    if p_agency_id is null then
      raise exception 'agency_required';
    end if;
    if not exists (select 1 from public.agencies a where a.id = p_agency_id) then
      raise exception 'agency_not_found';
    end if;
  elsif v_scope = 'country' then
    v_country := upper(btrim(coalesce(p_country_code, '')))::char(2);
    if v_country !~ '^[A-Z]{2}$' then
      raise exception 'invalid_country_code';
    end if;
  end if;

  select g.* into v_existing
  from public.agency_live_goals g
  where g.period = v_period
    and g.active
    and (
      (v_scope = 'global' and g.creator_user_id is null and g.agency_id is null and g.country_code is null)
      or (v_scope = 'country' and g.creator_user_id is null and g.agency_id is null and g.country_code = v_country)
      or (v_scope = 'agency' and g.creator_user_id is null and g.agency_id = p_agency_id)
      or (v_scope = 'creator' and g.creator_user_id = p_creator_user_id)
    )
  limit 1;
  v_found := found;

  if not coalesce(p_active, true) then
    if not v_found then
      return jsonb_build_object('active', false, 'changed', false);
    end if;
    update public.agency_live_goals
       set active = false, updated_at = now()
     where id = v_existing.id;
    perform public.agency_audit(
      v_existing.agency_id, 'live_goal_deactivated', 'agency_live_goals',
      v_existing.id::text, to_jsonb(v_existing), null, null, v_uid
    );
    return jsonb_build_object('active', false, 'changed', true, 'id', v_existing.id);
  end if;

  if p_target_seconds is null or p_target_seconds < 60 or p_target_seconds > 2592000 then
    raise exception 'invalid_target_seconds';
  end if;

  if v_found then
    update public.agency_live_goals
       set target_seconds = p_target_seconds,
           effective_from = v_from,
           effective_until = p_effective_until,
           updated_at = now()
     where id = v_existing.id
     returning * into v_row;
    perform public.agency_audit(
      v_row.agency_id, 'live_goal_updated', 'agency_live_goals',
      v_row.id::text, to_jsonb(v_existing), to_jsonb(v_row), null, v_uid
    );
  else
    insert into public.agency_live_goals (
      creator_user_id, agency_id, country_code, period, target_seconds,
      active, effective_from, effective_until, created_by
    )
    values (
      case when v_scope = 'creator' then p_creator_user_id end,
      case when v_scope = 'agency' then p_agency_id end,
      case when v_scope = 'country' then v_country end,
      v_period, p_target_seconds, true, v_from, p_effective_until, v_uid
    )
    returning * into v_row;
    perform public.agency_audit(
      v_row.agency_id, 'live_goal_created', 'agency_live_goals',
      v_row.id::text, null, to_jsonb(v_row), null, v_uid
    );
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_upsert_live_goal(text, text, integer, uuid, uuid, text, date, date, boolean) from public;
revoke all on function public.admin_upsert_live_goal(text, text, integer, uuid, uuid, text, date, date, boolean) from anon;
grant execute on function public.admin_upsert_live_goal(text, text, integer, uuid, uuid, text, date, date, boolean) to authenticated;
grant execute on function public.admin_upsert_live_goal(text, text, integer, uuid, uuid, text, date, date, boolean) to service_role;

create or replace function public.admin_set_live_goal_defaults(
  p_daily_seconds integer default null,
  p_weekly_seconds integer default null,
  p_monthly_seconds integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before public.agency_settings;
  v_after public.agency_settings;
begin
  perform public.admin_require('agencies.manage');

  if (p_daily_seconds is not null and (p_daily_seconds < 60 or p_daily_seconds > 2592000))
     or (p_weekly_seconds is not null and (p_weekly_seconds < 60 or p_weekly_seconds > 2592000))
     or (p_monthly_seconds is not null and (p_monthly_seconds < 60 or p_monthly_seconds > 2592000)) then
    raise exception 'invalid_target_seconds';
  end if;

  select * into v_before from public.agency_settings where id = 1;

  update public.agency_settings
     set live_daily_target_seconds = coalesce(p_daily_seconds, live_daily_target_seconds),
         live_weekly_target_seconds = coalesce(p_weekly_seconds, live_weekly_target_seconds),
         live_monthly_target_seconds = coalesce(p_monthly_seconds, live_monthly_target_seconds)
   where id = 1
   returning * into v_after;

  perform public.agency_audit(
    null, 'live_goal_defaults_updated', 'agency_settings', '1',
    jsonb_build_object(
      'daily', v_before.live_daily_target_seconds,
      'weekly', v_before.live_weekly_target_seconds,
      'monthly', v_before.live_monthly_target_seconds
    ),
    jsonb_build_object(
      'daily', v_after.live_daily_target_seconds,
      'weekly', v_after.live_weekly_target_seconds,
      'monthly', v_after.live_monthly_target_seconds
    ),
    null, (select auth.uid())
  );

  return jsonb_build_object(
    'daily', v_after.live_daily_target_seconds,
    'weekly', v_after.live_weekly_target_seconds,
    'monthly', v_after.live_monthly_target_seconds
  );
end;
$$;

revoke all on function public.admin_set_live_goal_defaults(integer, integer, integer) from public;
revoke all on function public.admin_set_live_goal_defaults(integer, integer, integer) from anon;
grant execute on function public.admin_set_live_goal_defaults(integer, integer, integer) to authenticated;
grant execute on function public.admin_set_live_goal_defaults(integer, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 14) Zamanlayıcılar (pg_cron; PGlite/stub ortamında cron şeması vardır)
-- ---------------------------------------------------------------------------
select cron.unschedule(jobid) from cron.job where jobname in ('agency_live_expire_stale', 'agency_live_missed_goals');

select cron.schedule('agency_live_expire_stale', '*/5 * * * *',
  $cmd$select public.agency_live_expire_stale()$cmd$);

select cron.schedule('agency_live_missed_goals', '10 0 * * *',
  $cmd$select public.agency_live_evaluate_missed_goals()$cmd$);

-- ---------------------------------------------------------------------------
-- 15) Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228840000', 'agency_live_creator_tracking')
on conflict (version) do update set name = excluded.name;
