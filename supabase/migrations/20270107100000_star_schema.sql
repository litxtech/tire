begin;

-- ---------------------------------------------------------------------------
-- SIGO STAR — şema (1/3)
--
-- Mevcut feed_posts / feed_media / coin_wallets / coin_ledger / admin_* /
-- notifications altyapısı yeniden kullanılır. Yeni içerik sistemi kurulmaz.
-- Tüm STAR tabloları RLS ile kapatılır; erişim yalnızca security-definer
-- RPC'lerden olur. Ödüller yalnızca bonus bakiyeye yazılacaktır.
-- ---------------------------------------------------------------------------

do $$ begin
  create type public.star_rating_status as enum ('valid', 'invalid');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.star_badge_type as enum ('gold', 'silver', 'bronze');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.star_contest_status as enum (
    'draft', 'active', 'paused', 'finalized', 'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.star_reward_type as enum ('coins', 'badge', 'featured');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.star_reward_status as enum ('pending', 'distributed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.star_placement_type as enum (
    'gold', 'silver', 'bronze', 'top_rated', 'editorial'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.star_placement_status as enum ('active', 'expired', 'removed');
exception when duplicate_object then null; end $$;

-- Yeni defter türü. Aynı transaction içinde kullanılmaz; coin_ledger_relation
-- kısıtı bir sonraki migration'da güncellenir.
alter type public.coin_entry_type add value if not exists 'star_reward';

-- ---------------------------------------------------------------------------
-- Ayar ve rozet katalogları
-- ---------------------------------------------------------------------------

create table public.star_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default true,
  bayesian_m integer not null default 20 check (bayesian_m between 1 and 1000),
  default_min_ratings integer not null default 20
    check (default_min_ratings between 1 and 100000),
  top_rated_min_ratings integer not null default 5
    check (top_rated_min_ratings between 1 and 100000),
  default_timezone text not null default 'UTC'
    check (char_length(default_timezone) between 1 and 64),
  platform_average_fallback numeric(4,3) not null default 3.000
    check (platform_average_fallback between 1 and 5),
  min_rater_account_age_hours integer not null default 24
    check (min_rater_account_age_hours between 0 and 8760),
  rating_max_per_minute integer not null default 6
    check (rating_max_per_minute between 1 and 120),
  rating_max_per_hour integer not null default 60
    check (rating_max_per_hour between 1 and 2000),
  cluster_window_minutes integer not null default 10
    check (cluster_window_minutes between 1 and 1440),
  cluster_min_count integer not null default 30
    check (cluster_min_count between 1 and 10000),
  default_featured_days integer not null default 7
    check (default_featured_days between 0 and 90),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into public.star_settings (id) values (1) on conflict (id) do nothing;

create trigger star_settings_set_updated_at
before update on public.star_settings
for each row execute function public.set_updated_at();

alter table public.star_settings enable row level security;
revoke all on table public.star_settings from public, anon, authenticated;

create table public.star_badges (
  id uuid primary key default gen_random_uuid(),
  badge_type public.star_badge_type not null unique,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text check (description is null or char_length(description) <= 300),
  image_url text check (image_url is null or image_url ~ '^https?://'),
  accent_color text not null default '#F5B301'
    check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.star_badges (badge_type, name, description, accent_color)
values
  ('gold',   'Gold STAR',   'Haftanın birincisi',  '#F5B301'),
  ('silver', 'Silver STAR', 'Haftanın ikincisi',   '#B8C2CC'),
  ('bronze', 'Bronze STAR', 'Haftanın üçüncüsü',   '#C27A4A')
on conflict (badge_type) do nothing;

create trigger star_badges_set_updated_at
before update on public.star_badges
for each row execute function public.set_updated_at();

alter table public.star_badges enable row level security;
revoke all on table public.star_badges from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Oylar ve toplu istatistik
-- ---------------------------------------------------------------------------

create table public.star_ratings (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  status public.star_rating_status not null default 'valid',
  invalid_reason text check (invalid_reason is null or char_length(invalid_reason) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint star_ratings_post_user_key unique (post_id, user_id),
  constraint star_ratings_invalid_reason check (
    status = 'valid'
    or (invalid_reason is not null and char_length(btrim(invalid_reason)) >= 3)
  )
);

create index star_ratings_post_valid_idx
  on public.star_ratings (post_id, updated_at)
  where status = 'valid';
create index star_ratings_user_created_idx
  on public.star_ratings (user_id, created_at desc);

create trigger star_ratings_set_updated_at
before update on public.star_ratings
for each row execute function public.set_updated_at();

alter table public.star_ratings enable row level security;
revoke all on table public.star_ratings from public, anon, authenticated;

create table public.star_rating_stats (
  post_id uuid primary key references public.feed_posts (id) on delete cascade,
  rating_count integer not null default 0 check (rating_count >= 0),
  rating_sum integer not null default 0 check (rating_sum >= 0),
  average_rating numeric(4,3)
    check (average_rating is null or average_rating between 1 and 5),
  weighted_score numeric(6,4)
    check (weighted_score is null or weighted_score between 0 and 5),
  updated_at timestamptz not null default now()
);

create index star_rating_stats_rank_idx
  on public.star_rating_stats (weighted_score desc nulls last, rating_count desc, post_id);

alter table public.star_rating_stats enable row level security;
revoke all on table public.star_rating_stats from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Haftalık yarışma
-- ---------------------------------------------------------------------------

create table public.star_weekly_contests (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'UTC'
    check (char_length(timezone) between 1 and 64),
  status public.star_contest_status not null default 'draft',
  minimum_ratings integer not null default 20 check (minimum_ratings between 1 and 100000),
  minimum_account_age_days integer not null default 7
    check (minimum_account_age_days between 0 and 3650),
  minimum_content_age_hours integer not null default 0
    check (minimum_content_age_hours between 0 and 8760),
  winners_count smallint not null default 3 check (winners_count between 1 and 10),
  gold_coins bigint not null default 0 check (gold_coins between 0 and 10000000),
  silver_coins bigint not null default 0 check (silver_coins between 0 and 10000000),
  bronze_coins bigint not null default 0 check (bronze_coins between 0 and 10000000),
  featured_days integer not null default 7 check (featured_days between 0 and 90),
  configuration jsonb not null default '{}'::jsonb
    check (jsonb_typeof(configuration) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  finalized_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint star_weekly_contests_period_order check (ends_at > starts_at)
);

create index star_weekly_contests_status_idx
  on public.star_weekly_contests (status, ends_at);
create unique index star_weekly_contests_one_active_uidx
  on public.star_weekly_contests ((status))
  where status = 'active';

create trigger star_weekly_contests_set_updated_at
before update on public.star_weekly_contests
for each row execute function public.set_updated_at();

alter table public.star_weekly_contests enable row level security;
revoke all on table public.star_weekly_contests from public, anon, authenticated;

create table public.star_weekly_results (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.star_weekly_contests (id) on delete cascade,
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rank_position smallint not null check (rank_position between 1 and 100),
  final_score numeric(6,4) not null check (final_score between 0 and 5),
  rating_count integer not null check (rating_count >= 1),
  rating_sum integer not null check (rating_sum >= 1),
  finalized_at timestamptz not null default now(),
  constraint star_weekly_results_contest_post_key unique (contest_id, post_id),
  constraint star_weekly_results_contest_rank_key unique (contest_id, rank_position)
);

create index star_weekly_results_user_idx
  on public.star_weekly_results (user_id, finalized_at desc);

alter table public.star_weekly_results enable row level security;
revoke all on table public.star_weekly_results from public, anon, authenticated;

create table public.star_rewards (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.star_weekly_contests (id) on delete cascade,
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reward_type public.star_reward_type not null,
  reward_rank smallint not null check (reward_rank between 1 and 100),
  coin_amount bigint not null default 0 check (coin_amount between 0 and 10000000),
  badge_id uuid references public.star_badges (id) on delete set null,
  status public.star_reward_status not null default 'pending',
  idempotency_key text not null unique
    check (char_length(idempotency_key) between 8 and 200),
  created_at timestamptz not null default now(),
  distributed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  constraint star_rewards_contest_post_type_key unique (contest_id, post_id, reward_type)
);

create index star_rewards_pending_idx
  on public.star_rewards (contest_id, status)
  where status = 'pending';
create index star_rewards_user_idx
  on public.star_rewards (user_id, created_at desc);

alter table public.star_rewards enable row level security;
revoke all on table public.star_rewards from public, anon, authenticated;

create table public.star_reward_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reward_id uuid not null unique references public.star_rewards (id) on delete cascade,
  contest_id uuid not null references public.star_weekly_contests (id) on delete cascade,
  reward_type public.star_reward_type not null,
  amount bigint not null check (amount > 0),
  coin_kind public.coin_kind not null default 'bonus' check (coin_kind = 'bonus'),
  ledger_id uuid unique references public.coin_ledger (id) on delete set null,
  created_at timestamptz not null default now()
);

create index star_reward_transactions_contest_idx
  on public.star_reward_transactions (contest_id, created_at desc);

alter table public.star_reward_transactions enable row level security;
revoke all on table public.star_reward_transactions from public, anon, authenticated;

create table public.star_featured_posts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  contest_id uuid references public.star_weekly_contests (id) on delete set null,
  placement_type public.star_placement_type not null,
  status public.star_placement_status not null default 'active',
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint star_featured_posts_period_order check (ends_at > starts_at)
);

create index star_featured_posts_active_idx
  on public.star_featured_posts (status, ends_at)
  where status = 'active';
create index star_featured_posts_post_idx
  on public.star_featured_posts (post_id, created_at desc);
create unique index star_featured_posts_post_type_active_uidx
  on public.star_featured_posts (post_id, placement_type)
  where status = 'active';

alter table public.star_featured_posts enable row level security;
revoke all on table public.star_featured_posts from public, anon, authenticated;

create table public.star_moderation_events (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.feed_posts (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  contest_id uuid references public.star_weekly_contests (id) on delete set null,
  rating_id uuid references public.star_ratings (id) on delete set null,
  event_type text not null check (char_length(event_type) between 3 and 40),
  severity text not null default 'info'
    check (severity in ('info', 'warn', 'critical')),
  reason text check (reason is null or char_length(reason) <= 300),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object'),
  actor_id uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 300),
  created_at timestamptz not null default now()
);

create index star_moderation_events_open_idx
  on public.star_moderation_events (created_at desc)
  where resolved_at is null;
create index star_moderation_events_post_idx
  on public.star_moderation_events (post_id, created_at desc);

alter table public.star_moderation_events enable row level security;
revoke all on table public.star_moderation_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Hesap silme uyumu
--
-- Erasure profili silmez, maskeler; bu yüzden auth.users cascade'i tetiklenmez.
-- Kullanıcıya ait oy, sonuç, ödül ve öne çıkarma kişisel kayıtları burada
-- temizlenir. coin_ledger'a dokunulmaz (finansal değişmezlik).
-- ---------------------------------------------------------------------------

create or replace function public.star_cleanup_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.star_ratings where user_id = old.user_id;
  delete from public.star_weekly_results where user_id = old.user_id;
  delete from public.star_reward_transactions where user_id = old.user_id;
  delete from public.star_rewards where user_id = old.user_id;
  delete from public.star_featured_posts fp
   using public.feed_posts p
   where fp.post_id = p.id and p.user_id = old.user_id;
  delete from public.star_moderation_events where user_id = old.user_id;
  return old;
end;
$$;

revoke all on function public.star_cleanup_user() from public, anon, authenticated;

drop trigger if exists profiles_private_star_cleanup on public.profiles_private;
create trigger profiles_private_star_cleanup
before delete on public.profiles_private
for each row execute function public.star_cleanup_user();

-- ---------------------------------------------------------------------------
-- Yönetim yetkileri
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values
  ('star.view', 'SIGO STAR derecelendirme ve haftalık yarışma görünümü'),
  ('star.manage', 'SIGO STAR yarışma, ödül ve öne çıkarma yönetimi')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'star.view'),
  ('super_admin', 'star.manage'),
  ('admin', 'star.view'),
  ('admin', 'star.manage'),
  ('moderator', 'star.view'),
  ('support', 'star.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- RPC'ler bu tabloları security definer olarak okur/yazar; doğrudan erişim yok.
-- ---------------------------------------------------------------------------

notify pgrst, 'reload schema';

commit;
