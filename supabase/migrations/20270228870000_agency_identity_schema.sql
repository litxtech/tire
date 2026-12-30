-- 20270228870000_agency_identity_schema.sql
-- Ajans kimliği — yığın 1/2: şema.
--
-- Ek-yönlü (additive) göç. Mevcut ajans tablolarına, komisyon planlarına/oranlarına,
-- coin defterlerine, cüzdan bakiyelerine ve RLS politikalarına dokunmaz. Yeni sütunlar
-- `agencies` tablosuna eklenir, tek yeni tablo `agency_context_switches` (geçiş denetimi).
--
-- Bu dosya YALNIZCA şema kurar; `account_role` enum'ına eklenen yeni değer BU transaction
-- içinde kullanılmaz (Postgres bunu yasaklar). enum kullanan her şey sonraki dosyadadır:
-- `20270228870001_agency_identity_functions.sql`.

-- ---------------------------------------------------------------------------
-- 1) account_role genişletmesi (tek başına transaction)
-- ---------------------------------------------------------------------------
begin;
alter type public.account_role add value if not exists 'agency';
commit;

-- ---------------------------------------------------------------------------
-- 2) agencies: kimlik bağı ve görünürlük/tercih alanları
-- ---------------------------------------------------------------------------
alter table public.agencies add column if not exists agency_user_id uuid;
alter table public.agencies add column if not exists identity_status text not null default 'none'
  check (identity_status in ('none', 'provisioned', 'pending_activation', 'active', 'failed'));
alter table public.agencies add column if not exists identity_created_at timestamptz;
alter table public.agencies add column if not exists identity_activated_at timestamptz;

-- Profillerce görünen alanlar (ajans profili kullanıcı profili gibi render edilir).
alter table public.agencies add column if not exists public_bio text
  check (public_bio is null or char_length(public_bio) <= 300);
alter table public.agencies add column if not exists cover_url text
  check (cover_url is null or cover_url ~ '^https://');
alter table public.agencies add column if not exists posting_enabled boolean not null default true;

-- Bildirim ve grup tercihleri (plan §11.4.1, §11.11).
alter table public.agencies add column if not exists notify_owners boolean not null default true;
alter table public.agencies add column if not exists notify_admins boolean not null default false;
alter table public.agencies add column if not exists manager_group_creation boolean not null default false;
alter table public.agencies add column if not exists group_limit integer not null default 50
  check (group_limit between 1 and 500);

-- FK: ajans kimliği silinemez (RESTRICT) — hesap eritme akışı önce bağı çözer.
do $$ begin
  alter table public.agencies
    add constraint agencies_agency_user_id_fkey
    foreign key (agency_user_id) references auth.users (id) on delete restrict;
exception when duplicate_object then null; end $$;

-- Eşsizlik: bir auth hesabı en fazla bir ajansa bağlı olabilir.
create unique index if not exists agencies_agency_user_id_uidx
  on public.agencies (agency_user_id) where agency_user_id is not null;

create index if not exists agencies_identity_status_idx
  on public.agencies (identity_status, created_at desc);

comment on column public.agencies.agency_user_id is
  'Ajansın kendi auth.users kimliği. profiles/profiles_private satırı bu id üzerinden akar.';
comment on column public.agencies.identity_status is
  'none=henüz kimlik yok, provisioned=auth satırı açık, pending_activation=şifre/aktivasyon bekliyor, active=girişe hazır, failed=provizyon hatası.';

-- ---------------------------------------------------------------------------
-- 3) Profil ↔ ajans geçiş denetimi
-- ---------------------------------------------------------------------------
-- 6 haneli e-posta kodunun kaydı. Kodun kendisi saklanmaz; yalnızca tuzlu md5 özeti
-- ve deneme sayacı tutulur. Satır istemciye kapalıdır (RLS açık, politika yok).
create table if not exists public.agency_context_switches (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  from_user_id uuid not null references auth.users (id) on delete cascade,
  to_user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null check (char_length(code_hash) between 16 and 64),
  target_email text not null check (char_length(target_email) <= 320),
  status text not null default 'pending'
    check (status in ('pending', 'consumed', 'expired', 'revoked', 'failed')),
  attempts integer not null default 0 check (attempts between 0 and 20),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  ip text check (ip is null or char_length(ip) <= 64),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  reason text check (reason is null or char_length(reason) <= 300)
);

create index if not exists agency_context_switches_from_idx
  on public.agency_context_switches (from_user_id, issued_at desc);
create index if not exists agency_context_switches_agency_idx
  on public.agency_context_switches (agency_id, issued_at desc);
create index if not exists agency_context_switches_pending_idx
  on public.agency_context_switches (expires_at) where status = 'pending';

alter table public.agency_context_switches enable row level security;
revoke all on public.agency_context_switches from public, anon, authenticated;
grant select, insert, update, delete on public.agency_context_switches to service_role;

comment on table public.agency_context_switches is
  'Kişisel hesap → ajans kimliği geçiş denetimi: kim, hangi ajansa, hangi adrese giden 6 haneli kodla geçti.';

-- ---------------------------------------------------------------------------
-- 4) Ajans kimliği olay günlüğü (provizasyon + aktivasyon)
-- ---------------------------------------------------------------------------
-- agency_audit_log ajans-satırına bağlıdır (agency_id not null); provizyon öncesi
-- başarısızlıkları da tutabilmek için ayrı, ucuz bir kuyruk kullanılır.
create table if not exists public.agency_identity_events (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid references public.agencies (id) on delete set null,
  agency_user_id uuid references auth.users (id) on delete set null,
  event text not null check (event in (
    'provisioned', 'activation_sent', 'activated', 'password_reset_sent',
    'provision_failed', 'identity_rebound', 'identity_unbound'
  )),
  detail text check (detail is null or char_length(detail) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists agency_identity_events_agency_idx
  on public.agency_identity_events (agency_id, created_at desc);

alter table public.agency_identity_events enable row level security;
revoke all on public.agency_identity_events from public, anon, authenticated;
grant select, insert on public.agency_identity_events to service_role;

-- ---------------------------------------------------------------------------
-- 5) Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228870000', 'agency_identity_schema')
on conflict (version) do update set name = excluded.name;
