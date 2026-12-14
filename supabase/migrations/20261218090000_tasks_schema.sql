begin;

-- FAZ 12: günlük/haftalık/özel görevler ve promosyon coin ödülleri.
-- Ödüller yalnızca bonus bakiyeye yazılır; satın alınan bakiye değişmez.

alter type public.coin_entry_type add value if not exists 'task_reward';

do $$ begin
  create type public.task_type as enum ('daily', 'weekly', 'special');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_condition as enum (
    'login_day',
    'login_days',
    'login_streak',
    'profile_complete',
    'email_verified',
    'first_call',
    'profile_views',
    'invite_verified'
  );
exception when duplicate_object then null; end $$;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{3,40}$'),
  task_type public.task_type not null,
  condition_type public.task_condition not null,
  title jsonb not null check (
    jsonb_typeof(title) = 'object'
    and title ? 'en'
    and char_length(btrim(coalesce(title ->> 'en', ''))) between 1 and 120
  ),
  description jsonb not null default '{}'::jsonb check (jsonb_typeof(description) = 'object'),
  target_count integer not null default 1 check (target_count between 1 and 100),
  reward_coins integer not null check (reward_coins between 1 and 100000),
  auto_claim boolean not null default false,
  active boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  country_codes text[],
  signup_after timestamptz,
  signup_before timestamptz,
  segment text not null default 'all' check (
    segment in ('all', 'new_users', 'has_call', 'no_purchase')
  ),
  max_claims_total integer check (max_claims_total is null or max_claims_total > 0),
  daily_budget_coins integer check (daily_budget_coins is null or daily_budget_coins > 0),
  sort_order smallint not null default 100 check (sort_order between 1 and 1000),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_period_order check (ends_at is null or ends_at > starts_at),
  constraint tasks_signup_order check (
    signup_after is null or signup_before is null or signup_before > signup_after
  )
);

create index tasks_active_type_idx
  on public.tasks (task_type, sort_order) where active and archived_at is null;

create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

-- Günlük oturum aktivitesi: giriş görevi ve seri buradan hesaplanır.
create table public.user_activity_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, day)
);

create index user_activity_days_day_idx on public.user_activity_days (day);

-- Profil keşfi: aynı profilin aynı gün tekrar açılması tek sayılır.
create table public.profile_views (
  viewer_id uuid not null references auth.users (id) on delete cascade,
  viewed_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (viewer_id, viewed_id, day),
  constraint profile_views_not_self check (viewer_id <> viewed_id)
);

create index profile_views_viewed_idx on public.profile_views (viewed_id, day);

-- Aynı cihazdan açılan hesapların davet ödülünü kötüye kullanmasını engeller.
create table public.user_devices (
  user_id uuid not null references auth.users (id) on delete cascade,
  device_hash text not null check (device_hash ~ '^[a-f0-9]{64}$'),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, device_hash)
);

create index user_devices_hash_idx on public.user_devices (device_hash);

create table public.invite_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{6,12}$'),
  created_at timestamptz not null default now()
);

create table public.invites (
  invitee_id uuid primary key references auth.users (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  flagged boolean not null default false,
  flag_reason text check (flag_reason is null or char_length(flag_reason) <= 120),
  constraint invites_not_self check (invitee_id <> inviter_id)
);

create index invites_inviter_created_idx on public.invites (inviter_id, created_at desc);
create index invites_verified_idx on public.invites (verified_at) where verified_at is not null;

-- Ödül kaydı: kullanıcı + görev + dönem başına tek.
create table public.task_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  task_id uuid not null references public.tasks (id) on delete restrict,
  period_start date not null,
  period_end date not null,
  coins integer not null check (coins > 0),
  flagged boolean not null default false,
  risk_flags jsonb not null default '{}'::jsonb,
  ledger_id uuid unique references public.coin_ledger (id) on delete restrict,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  constraint task_rewards_period_order check (period_end >= period_start),
  constraint task_rewards_user_task_period unique (user_id, task_id, period_start)
);

create index task_rewards_user_created_idx
  on public.task_rewards (user_id, created_at desc);
create index task_rewards_task_created_idx
  on public.task_rewards (task_id, created_at desc);
create index task_rewards_flagged_idx
  on public.task_rewards (created_at desc) where flagged;

-- coin_ledger görev ödülüne bağlanır; mevcut kayıtlar etkilenmez.
alter table public.coin_ledger
  add column task_reward_id uuid references public.task_rewards (id) on delete restrict;

alter table public.coin_ledger drop constraint coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or entry_type = 'admin_adjustment'
);

create index coin_ledger_task_reward_idx
  on public.coin_ledger (task_reward_id) where task_reward_id is not null;

create table public.task_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (
    kind in (
      'daily_tasks', 'task_completed', 'reward_credited',
      'weekly_expiring', 'campaign_started'
    )
  ),
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text not null unique,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index task_notifications_user_idx
  on public.task_notifications (user_id, created_at desc);

-- Örnek görev tanımları. Yönetici panelinden düzenlenebilir.
insert into public.tasks
  (code, task_type, condition_type, title, description, target_count, reward_coins,
   auto_claim, starts_at, sort_order)
values
  ('daily_login', 'daily', 'login_day',
   '{"en":"Daily login","tr":"Günlük giriş"}',
   '{"en":"Open Sigo today.","tr":"Bugün Sigo''ya giriş yap."}',
   1, 10, true, now(), 10),
  ('daily_profile', 'daily', 'profile_complete',
   '{"en":"Complete your profile","tr":"Profilini tamamla"}',
   '{"en":"Add your name, bio and profile photo.","tr":"Ad, biyografi ve profil fotoğrafını ekle."}',
   1, 25, false, now(), 20),
  ('daily_email', 'daily', 'email_verified',
   '{"en":"Verify your email","tr":"E-postanı doğrula"}',
   '{"en":"Confirm your email address.","tr":"E-posta adresini doğrula."}',
   1, 15, false, now(), 30),
  ('daily_first_call', 'daily', 'first_call',
   '{"en":"First video call","tr":"İlk görüntülü görüşme"}',
   '{"en":"Complete your first video call.","tr":"İlk görüntülü görüşmeni tamamla."}',
   1, 20, false, now(), 40),
  ('daily_discover', 'daily', 'profile_views',
   '{"en":"Discover 3 profiles","tr":"3 profil keşfet"}',
   '{"en":"Open three different profiles.","tr":"Üç farklı profili aç."}',
   3, 10, false, now(), 50),
  ('daily_invite', 'daily', 'invite_verified',
   '{"en":"Invite a friend","tr":"Bir arkadaşını davet et"}',
   '{"en":"A new verified user joins with your code.","tr":"Yeni ve doğrulanmış bir kullanıcı kodunla katılsın."}',
   1, 50, false, now(), 60),
  ('daily_streak', 'daily', 'login_streak',
   '{"en":"3-day login streak","tr":"3 günlük giriş serisi"}',
   '{"en":"Open Sigo three days in a row.","tr":"Üç gün üst üste Sigo''ya gir."}',
   3, 30, false, now(), 70),
  ('weekly_logins', 'weekly', 'login_days',
   '{"en":"Log in 5 days","tr":"5 gün giriş yap"}',
   '{"en":"Open Sigo on five different days this week.","tr":"Bu hafta beş farklı gün Sigo''ya gir."}',
   5, 100, false, now(), 110),
  ('weekly_profiles', 'weekly', 'profile_views',
   '{"en":"Discover 5 profiles","tr":"5 profil keşfet"}',
   '{"en":"Open five different profiles this week.","tr":"Bu hafta beş farklı profili aç."}',
   5, 80, false, now(), 120),
  ('weekly_first_call', 'weekly', 'first_call',
   '{"en":"First video call","tr":"İlk görüntülü görüşme"}',
   '{"en":"Complete your first video call this week.","tr":"Bu hafta ilk görüntülü görüşmeni tamamla."}',
   1, 60, false, now(), 130),
  ('weekly_profile', 'weekly', 'profile_complete',
   '{"en":"Complete your profile","tr":"Profilini tamamla"}',
   '{"en":"Add your name, bio and profile photo.","tr":"Ad, biyografi ve profil fotoğrafını ekle."}',
   1, 60, false, now(), 140),
  ('weekly_invite', 'weekly', 'invite_verified',
   '{"en":"Invite a friend","tr":"Bir arkadaşını davet et"}',
   '{"en":"A new verified user joins with your code.","tr":"Yeni ve doğrulanmış bir kullanıcı kodunla katılsın."}',
   1, 150, false, now(), 150)
on conflict (code) do nothing;

-- RLS: yazma yalnızca güvenli RPC'lerde; istemci kendi kayıtlarını okur.
alter table public.tasks enable row level security;
alter table public.user_activity_days enable row level security;
alter table public.profile_views enable row level security;
alter table public.user_devices enable row level security;
alter table public.invite_codes enable row level security;
alter table public.invites enable row level security;
alter table public.task_rewards enable row level security;
alter table public.task_notifications enable row level security;

revoke all on public.tasks from anon, authenticated;
revoke all on public.user_activity_days from anon, authenticated;
revoke all on public.profile_views from anon, authenticated;
revoke all on public.user_devices from anon, authenticated;
revoke all on public.invite_codes from anon, authenticated;
revoke all on public.invites from anon, authenticated;
revoke all on public.task_rewards from anon, authenticated;
revoke all on public.task_notifications from anon, authenticated;

grant select (
  id, code, task_type, condition_type, title, description,
  target_count, reward_coins, auto_claim, starts_at, ends_at,
  sort_order
) on public.tasks to authenticated;
grant select on public.user_activity_days to authenticated;
grant select on public.task_rewards to authenticated;
grant select on public.task_notifications to authenticated;

create policy tasks_select_active
  on public.tasks for select to authenticated
  using (
    active
    and archived_at is null
    and starts_at <= now()
    and (ends_at is null or ends_at > now())
  );

create policy user_activity_days_select_own
  on public.user_activity_days for select to authenticated
  using (user_id = (select auth.uid()));

create policy task_rewards_select_own
  on public.task_rewards for select to authenticated
  using (user_id = (select auth.uid()));

create policy task_notifications_select_own
  on public.task_notifications for select to authenticated
  using (user_id = (select auth.uid()));

commit;
