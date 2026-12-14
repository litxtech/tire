-- Task & Earn ("Görev Yap, Coin Kazan") şeması.
--
-- Mevcut tasks/task_rewards/invite/coin altyapısı korunur; yeni sistem bu
-- tabloları genişletir ve yalnızca mevcut coin cüzdanına bonus coin yazar.
-- Fiyat, paket, satın alma ve dönüşüm alanlarına dokunulmaz.

begin;

-- ---------------------------------------------------------------------------
-- 1) Kampanya ve görev tanımı genişletmeleri
-- ---------------------------------------------------------------------------

create table public.task_campaigns (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_-]{3,60}$'),
  name jsonb not null check (
    jsonb_typeof(name) = 'object'
    and name ? 'en'
    and char_length(btrim(coalesce(name ->> 'en', ''))) between 1 and 120
  ),
  description jsonb not null default '{}'::jsonb check (jsonb_typeof(description) = 'object'),
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'ended')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  audience jsonb not null default '{}'::jsonb check (jsonb_typeof(audience) = 'object'),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint task_campaigns_period_order check (ends_at is null or ends_at > starts_at)
);

create index task_campaigns_status_idx on public.task_campaigns (status, starts_at desc);

create trigger task_campaigns_set_updated_at
before update on public.task_campaigns
for each row execute function public.set_updated_at();

alter table public.tasks
  add column earn_category text check (
    earn_category is null
    or earn_category in ('instagram', 'referral', 'feedback', 'bug', 'onboarding')
  ),
  add column earn_mode text not null default 'auto' check (earn_mode in ('auto', 'evidence')),
  add column earn_action text not null default 'submit' check (
    earn_action in ('open', 'claim', 'submit', 'info', 'invite')
  ),
  add column earn_audience text not null default 'all' check (
    earn_audience in ('all', 'inviter', 'invitee')
  ),
  add column icon text check (icon is null or char_length(icon) between 2 and 60),
  add column image_url text check (image_url is null or image_url ~ '^https://'),
  add column instructions jsonb not null default '{}'::jsonb check (
    jsonb_typeof(instructions) = 'object'
  ),
  add column requires_evidence boolean not null default false,
  add column evidence_kinds text[] not null default '{image}' check (
    evidence_kinds <@ array['image', 'video', 'document']::text[]
    and cardinality(evidence_kinds) between 1 and 3
  ),
  add column review_required boolean not null default true,
  add column language_codes text[] check (
    language_codes is null or cardinality(language_codes) between 1 and 17
  ),
  add column cta_label jsonb not null default '{}'::jsonb check (jsonb_typeof(cta_label) = 'object'),
  add column cta_route text check (
    cta_route is null or (char_length(cta_route) between 2 and 200 and cta_route ~ '^/[A-Za-z0-9/_?=&.%-]*$')
  ),
  add column share_text jsonb not null default '{}'::jsonb check (jsonb_typeof(share_text) = 'object'),
  add column share_url text check (share_url is null or share_url ~ '^https://'),
  add column campaign_id uuid references public.task_campaigns (id) on delete set null;

alter table public.tasks
  add constraint tasks_earn_definition_check check (
    earn_category is null
    or earn_mode in ('auto', 'evidence')
  );

create index tasks_earn_category_idx
  on public.tasks (earn_category, sort_order)
  where earn_category is not null and archived_at is null;

create table public.task_localizations (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  language text not null check (language in (
    'tr', 'en', 'es', 'ar', 'fil', 'fr', 'de', 'pt', 'ru',
    'hi', 'id', 'th', 'ja', 'ko', 'zh'
  )),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  short_description text check (short_description is null or char_length(short_description) <= 240),
  description text check (description is null or char_length(description) <= 4000),
  instructions text check (instructions is null or char_length(instructions) <= 8000),
  cta_label text check (cta_label is null or char_length(cta_label) <= 60),
  share_text text check (share_text is null or char_length(share_text) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (task_id, language)
);

create index task_localizations_task_idx on public.task_localizations (task_id);

create trigger task_localizations_set_updated_at
before update on public.task_localizations
for each row execute function public.set_updated_at();

create table public.task_reward_rules (
  task_id uuid primary key references public.tasks (id) on delete cascade,
  daily_submission_limit integer not null default 1 check (daily_submission_limit between 1 and 50),
  monthly_submission_limit integer not null default 3 check (monthly_submission_limit between 1 and 500),
  lifetime_submission_limit integer not null default 10 check (lifetime_submission_limit between 1 and 5000),
  daily_reward_coins_limit integer not null default 0 check (daily_reward_coins_limit >= 0),
  monthly_reward_coins_limit integer not null default 0 check (monthly_reward_coins_limit >= 0),
  lifetime_reward_coins_limit integer not null default 0 check (lifetime_reward_coins_limit >= 0),
  hold_hours integer not null default 0 check (hold_hours between 0 and 168),
  max_per_hour integer not null default 5 check (max_per_hour between 1 and 50),
  min_text_length integer not null default 0 check (min_text_length between 0 and 5000),
  max_text_length integer not null default 4000 check (max_text_length between 100 and 20000),
  max_evidence_count integer not null default 3 check (max_evidence_count between 0 and 10),
  auto_approve boolean not null default false,
  allow_appeal boolean not null default true,
  appeal_window_days integer not null default 14 check (appeal_window_days between 0 and 60),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint task_reward_rules_limit_order check (
    (monthly_submission_limit = 0 or monthly_submission_limit >= 0)
    and (lifetime_submission_limit = 0 or lifetime_submission_limit >= monthly_submission_limit)
    and max_text_length >= min_text_length
  )
);

create trigger task_reward_rules_set_updated_at
before update on public.task_reward_rules
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2) Başvurular, kanıtlar, inceleme ve ödül defteri
-- ---------------------------------------------------------------------------

create table public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  task_id uuid not null references public.tasks (id) on delete restrict,
  attempt_no integer not null default 1 check (attempt_no between 1 and 100),
  status text not null default 'pending' check (status in (
    'pending', 'in_review', 'evidence_needed', 'approved', 'rejected',
    'appealed', 'rewarded', 'expired', 'cancelled'
  )),
  title text check (title is null or char_length(title) <= 200),
  body text check (body is null or char_length(body) <= 12000),
  form jsonb not null default '{}'::jsonb check (jsonb_typeof(form) = 'object'),
  platform text check (platform is null or char_length(platform) <= 20),
  app_version text check (app_version is null or char_length(app_version) <= 40),
  locale text check (locale is null or char_length(locale) <= 12),
  device_hash text check (device_hash is null or device_hash ~ '^[a-f0-9]{64}$'),
  share_platform text check (share_platform is null or char_length(share_platform) <= 30),
  submitted_at timestamptz not null default now(),
  review_eligible_at timestamptz not null default now(),
  expires_at timestamptz,
  first_reviewed_at timestamptz,
  decided_at timestamptz,
  decision_reason text check (decision_reason is null or char_length(decision_reason) <= 1000),
  coins_awarded integer not null default 0 check (coins_awarded >= 0),
  review_round integer not null default 0 check (review_round >= 0),
  risk_score smallint not null default 0 check (risk_score between 0 and 100),
  risk_flags jsonb not null default '{}'::jsonb check (jsonb_typeof(risk_flags) = 'object'),
  suspicious boolean not null default false,
  duplicate_of uuid references public.task_submissions (id) on delete set null,
  appeal_deadline timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, task_id, attempt_no)
);

create index task_submissions_user_idx
  on public.task_submissions (user_id, submitted_at desc);
create index task_submissions_task_status_idx
  on public.task_submissions (task_id, status, submitted_at desc);
create index task_submissions_review_queue_idx
  on public.task_submissions (submitted_at)
  where status in ('pending', 'in_review', 'evidence_needed');
create index task_submissions_appeal_idx
  on public.task_submissions (appeal_deadline)
  where status = 'rejected' and appeal_deadline is not null;

create trigger task_submissions_set_updated_at
before update on public.task_submissions
for each row execute function public.set_updated_at();

create table public.task_submission_evidence (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.task_submissions (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  kind text not null check (kind in ('image', 'video', 'document', 'link')),
  storage_path text unique check (
    storage_path is null or (
      char_length(storage_path) between 5 and 320
      and storage_path ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+$'
    )
  ),
  source_url text check (source_url is null or source_url ~ '^https://'),
  mime_type text check (mime_type is null or char_length(mime_type) <= 80),
  size_bytes bigint check (size_bytes is null or (size_bytes > 0 and size_bytes <= 26214400)),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds between 0 and 600),
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  constraint task_evidence_target_check check (storage_path is not null or source_url is not null),
  unique (submission_id, content_hash)
);

create unique index task_submission_evidence_hash_key
  on public.task_submission_evidence (content_hash);
create index task_submission_evidence_submission_idx
  on public.task_submission_evidence (submission_id);
create index task_submission_evidence_user_idx
  on public.task_submission_evidence (user_id, created_at desc);

create table public.task_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.task_submissions (id) on delete restrict,
  reviewer_id uuid references auth.users (id) on delete set null,
  action text not null check (action in (
    'approve', 'reject', 'request_evidence', 'hold', 'reopen', 'override_reward', 'appeal_upheld'
  )),
  previous_status text check (previous_status is null or char_length(previous_status) <= 30),
  new_status text not null check (char_length(new_status) <= 30),
  reason text check (reason is null or char_length(reason) <= 1000),
  internal_note text check (internal_note is null or char_length(internal_note) <= 2000),
  coins_delta integer not null default 0,
  created_at timestamptz not null default now()
);

create index task_reviews_submission_idx on public.task_reviews (submission_id, created_at desc);
create index task_reviews_reviewer_idx on public.task_reviews (reviewer_id, created_at desc);

create table public.task_reward_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  task_id uuid not null references public.tasks (id) on delete restrict,
  submission_id uuid references public.task_submissions (id) on delete restrict,
  campaign_id uuid references public.task_campaigns (id) on delete set null,
  role text not null default 'user' check (role in ('user', 'inviter', 'invitee')),
  counterpart_user_id uuid references auth.users (id) on delete set null,
  coins integer not null check (coins between 1 and 100000),
  coin_kind text not null default 'bonus' check (coin_kind = 'bonus'),
  status text not null default 'pending' check (status in (
    'pending', 'credited', 'held', 'failed', 'reversed'
  )),
  claim_key text not null unique check (char_length(claim_key) between 8 and 200),
  coin_ledger_id uuid unique references public.coin_ledger (id) on delete restrict,
  risk_flags jsonb not null default '{}'::jsonb check (jsonb_typeof(risk_flags) = 'object'),
  hold_until timestamptz,
  credited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index task_reward_ledger_user_idx
  on public.task_reward_ledger (user_id, created_at desc);
create index task_reward_ledger_task_idx
  on public.task_reward_ledger (task_id, created_at desc);
create index task_reward_ledger_held_idx
  on public.task_reward_ledger (created_at desc)
  where status in ('pending', 'held');

create trigger task_reward_ledger_set_updated_at
before update on public.task_reward_ledger
for each row execute function public.set_updated_at();

alter table public.task_submissions
  add column reward_ledger_id uuid references public.task_reward_ledger (id) on delete set null;

create index task_submissions_reward_ledger_idx
  on public.task_submissions (reward_ledger_id)
  where reward_ledger_id is not null;

-- Görev ödülü coin defterinde ayrı bir referansla izlenir.
alter table public.coin_ledger
  add column task_earn_reward_id uuid references public.task_reward_ledger (id) on delete restrict;

create index coin_ledger_task_earn_reward_idx
  on public.coin_ledger (task_earn_reward_id)
  where task_earn_reward_id is not null;

alter table public.coin_ledger drop constraint coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or task_earn_reward_id is not null
  or frame_id is not null
  or gift_transaction_id is not null
  or referral_reward_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
  or entry_type = 'star_reward'
  or entry_type = 'identity_reward'
  or entry_type = 'welcome_bonus'
);

-- ---------------------------------------------------------------------------
-- 3) Sayaçlar, ilerleme, risk, itiraz ve davet eşleştirmesi
-- ---------------------------------------------------------------------------

create table public.task_daily_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  task_id uuid not null references public.tasks (id) on delete cascade,
  submissions integer not null default 0 check (submissions >= 0),
  rewards_coins integer not null default 0 check (rewards_coins >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, day, task_id)
);

create index task_daily_limits_task_day_idx on public.task_daily_limits (task_id, day);

create table public.task_user_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  status text not null default 'not_started' check (status in (
    'not_started', 'in_progress', 'evidence_needed', 'under_review',
    'approved', 'rejected', 'expired', 'rewarded'
  )),
  submissions_count integer not null default 0 check (submissions_count >= 0),
  rewarded_count integer not null default 0 check (rewarded_count >= 0),
  total_coins integer not null default 0 check (total_coins >= 0),
  last_submission_id uuid references public.task_submissions (id) on delete set null,
  last_submitted_at timestamptz,
  last_rewarded_at timestamptz,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, task_id)
);

create index task_user_progress_task_idx on public.task_user_progress (task_id, updated_at desc);

create trigger task_user_progress_set_updated_at
before update on public.task_user_progress
for each row execute function public.set_updated_at();

create table public.task_fraud_flags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete set null,
  submission_id uuid references public.task_submissions (id) on delete set null,
  flag_type text not null check (flag_type in (
    'duplicate_evidence', 'reused_text', 'high_velocity', 'self_referral',
    'shared_device', 'repeated_rejection', 'link_mismatch', 'manual_suspicion'
  )),
  severity smallint not null default 50 check (severity between 0 and 100),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  status text not null default 'open' check (status in ('open', 'confirmed', 'dismissed')),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index task_fraud_flags_user_idx on public.task_fraud_flags (user_id, created_at desc);
create index task_fraud_flags_open_idx
  on public.task_fraud_flags (severity desc, created_at desc)
  where status = 'open';

create trigger task_fraud_flags_set_updated_at
before update on public.task_fraud_flags
for each row execute function public.set_updated_at();

create table public.task_appeals (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.task_submissions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending', 'upheld', 'rejected')),
  resolution text check (resolution is null or char_length(resolution) <= 2000),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (submission_id)
);

create index task_appeals_status_idx on public.task_appeals (status, created_at);
create index task_appeals_user_idx on public.task_appeals (user_id, created_at desc);

create trigger task_appeals_set_updated_at
before update on public.task_appeals
for each row execute function public.set_updated_at();

create table public.task_referral_attributions (
  id uuid primary key default gen_random_uuid(),
  invitee_id uuid not null unique references auth.users (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  invite_id uuid unique references public.invites (invitee_id) on delete cascade,
  campaign_id uuid references public.task_campaigns (id) on delete set null,
  referral_code text check (referral_code is null or char_length(referral_code) <= 20),
  attribution_source text check (attribution_source is null or char_length(attribution_source) <= 30),
  status text not null default 'registered' check (status in (
    'clicked', 'registered', 'verified', 'active', 'rewarded', 'rejected', 'expired'
  )),
  invitee_verified_at timestamptz,
  inviter_rewarded_at timestamptz,
  invitee_rewarded_at timestamptz,
  inviter_reward_coins integer not null default 0 check (inviter_reward_coins >= 0),
  invitee_reward_coins integer not null default 0 check (invitee_reward_coins >= 0),
  risk_score smallint not null default 0 check (risk_score between 0 and 100),
  risk_flags jsonb not null default '{}'::jsonb check (jsonb_typeof(risk_flags) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint task_referral_no_self check (invitee_id <> inviter_id)
);

create index task_referral_attributions_inviter_idx
  on public.task_referral_attributions (inviter_id, created_at desc);
create index task_referral_attributions_status_idx
  on public.task_referral_attributions (status, created_at desc);

create trigger task_referral_attributions_set_updated_at
before update on public.task_referral_attributions
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4) Bildirim türleri
-- ---------------------------------------------------------------------------

alter table public.task_notifications
  drop constraint if exists task_notifications_kind_check;
alter table public.task_notifications
  add constraint task_notifications_kind_check check (
    kind in (
      'daily_tasks', 'task_completed', 'reward_credited',
      'weekly_expiring', 'campaign_started',
      'task_available', 'submission_received', 'evidence_required',
      'submission_approved', 'submission_rejected', 'reward_held',
      'appeal_resolved', 'invite_completed'
    )
  );

-- ---------------------------------------------------------------------------
-- 5) Erişim politikaları
-- ---------------------------------------------------------------------------

alter table public.task_campaigns enable row level security;
alter table public.task_localizations enable row level security;
alter table public.task_reward_rules enable row level security;
alter table public.task_submissions enable row level security;
alter table public.task_submission_evidence enable row level security;
alter table public.task_reviews enable row level security;
alter table public.task_reward_ledger enable row level security;
alter table public.task_daily_limits enable row level security;
alter table public.task_user_progress enable row level security;
alter table public.task_fraud_flags enable row level security;
alter table public.task_appeals enable row level security;
alter table public.task_referral_attributions enable row level security;

revoke all on public.task_campaigns from anon, authenticated;
revoke all on public.task_localizations from anon, authenticated;
revoke all on public.task_reward_rules from anon, authenticated;
revoke all on public.task_submissions from anon, authenticated;
revoke all on public.task_submission_evidence from anon, authenticated;
revoke all on public.task_reviews from anon, authenticated;
revoke all on public.task_reward_ledger from anon, authenticated;
revoke all on public.task_daily_limits from anon, authenticated;
revoke all on public.task_user_progress from anon, authenticated;
revoke all on public.task_fraud_flags from anon, authenticated;
revoke all on public.task_appeals from anon, authenticated;
revoke all on public.task_referral_attributions from anon, authenticated;

grant select on public.task_campaigns to authenticated;
grant select on public.task_localizations to authenticated;
grant select on public.task_reward_rules to authenticated;
grant select on public.task_submissions to authenticated;
grant select on public.task_submission_evidence to authenticated;
grant select on public.task_reviews to authenticated;
grant select on public.task_reward_ledger to authenticated;
grant select on public.task_daily_limits to authenticated;
grant select on public.task_user_progress to authenticated;
grant select on public.task_appeals to authenticated;
grant select on public.task_referral_attributions to authenticated;

create policy task_campaigns_read_active
  on public.task_campaigns for select to authenticated
  using (status in ('active', 'paused') or public.admin_has_permission('tasks.view'));

create policy task_localizations_read
  on public.task_localizations for select to authenticated
  using (true);

create policy task_reward_rules_read
  on public.task_reward_rules for select to authenticated
  using (true);

create policy task_submissions_read_own
  on public.task_submissions for select to authenticated
  using (user_id = (select auth.uid()));

create policy task_submission_evidence_read_own
  on public.task_submission_evidence for select to authenticated
  using (user_id = (select auth.uid()));

create policy task_reviews_read_own
  on public.task_reviews for select to authenticated
  using (
    exists (
      select 1 from public.task_submissions s
      where s.id = task_reviews.submission_id
        and s.user_id = (select auth.uid())
    )
  );

create policy task_reward_ledger_read_own
  on public.task_reward_ledger for select to authenticated
  using (user_id = (select auth.uid()));

create policy task_daily_limits_read_own
  on public.task_daily_limits for select to authenticated
  using (user_id = (select auth.uid()));

create policy task_user_progress_read_own
  on public.task_user_progress for select to authenticated
  using (user_id = (select auth.uid()));

create policy task_appeals_read_own
  on public.task_appeals for select to authenticated
  using (user_id = (select auth.uid()));

create policy task_referral_attributions_read_own
  on public.task_referral_attributions for select to authenticated
  using (invitee_id = (select auth.uid()) or inviter_id = (select auth.uid()));

-- Kanıt kovası: yalnızca kullanıcının kendi klasörüne yükleme, sahibi veya
-- tasks.view yetkili yönetici okuyabilir. Herkese açık URL yoktur.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'task-evidence',
  'task-evidence',
  false,
  26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists task_evidence_upload_own on storage.objects;
create policy task_evidence_upload_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'task-evidence'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
  );

drop policy if exists task_evidence_read_own_or_reviewer on storage.objects;
create policy task_evidence_read_own_or_reviewer
  on storage.objects for select to authenticated
  using (
    bucket_id = 'task-evidence'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.admin_has_permission('tasks.view')
    )
  );

drop policy if exists task_evidence_delete_own on storage.objects;
create policy task_evidence_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'task-evidence'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- 6) Başlangıç kataloğu
-- ---------------------------------------------------------------------------

insert into public.task_campaigns (code, name, description, status, starts_at, config)
values (
  'task-earn-launch',
  '{"en": "Task & Earn", "tr": "Görev Yap, Coin Kazan"}',
  '{"en": "Launch campaign for in-app earning tasks.", "tr": "Uygulama içi kazanç görevlerinin başlangıç kampanyası."}',
  'active',
  now(),
  '{"reward_kind": "bonus_coin"}'
)
on conflict (code) do nothing;

insert into public.tasks (
  code, task_type, condition_type, title, description, target_count, reward_coins,
  active, sort_order, earn_category, earn_mode, earn_action, icon, instructions,
  requires_evidence, evidence_kinds, review_required, cta_label, cta_route,
  share_text, share_url, campaign_id
)
values
  (
    'earn_instagram_story', 'special', 'manual_review',
    '{"en": "Share a Sigo story", "tr": "Sigo hikâyesi paylaş"}',
    '{"en": "Keep the official Sigo promo in your Instagram story for 24 hours and earn 100 coins after review.", "tr": "Resmî Sigo tanıtımını Instagram hikâyende 24 saat canlı tut, inceleme sonrası 100 coin kazan."}',
    1, 100, true, 10, 'instagram', 'evidence', 'submit', 'logo-instagram',
    '{
      "en": ["Save the official Sigo promo card from this screen.", "Share it to your Instagram story with the campaign text and your Sigo invite link.", "Keep the story live for at least 24 hours.", "Return to Sigo and upload a screenshot that shows the story, its publish time and its views.", "Submit for review. Coins are credited only after the 24-hour requirement is confirmed."],
      "tr": ["Bu ekrandaki resmî Sigo tanıtım kartını kaydet.", "Kampanya metni ve Sigo davet bağlantınla Instagram hikâyende paylaş.", "Hikâyeyi en az 24 saat canlı tut.", "Sigo''ya dön ve hikâyeyi, yayın saatini ve görüntülenmeleri gösteren bir ekran görüntüsü yükle.", "İncelemeye gönder. Coin yalnızca 24 saat koşulu doğrulandıktan sonra yüklenir."]
    }'::jsonb,
    true, '{image}', true,
    '{"en": "Start", "tr": "Başla"}', null,
    '{"en": "I am on Sigo! Join me with my invite link and we both earn coins.", "tr": "Sigo''dayım! Davet bağlantımla katıl, ikimiz de coin kazanalım."}',
    'https://sigochat.com',
    (select id from public.task_campaigns where code = 'task-earn-launch')
  ),
  (
    'earn_invite_friend', 'special', 'invite_verified',
    '{"en": "Invite a friend", "tr": "Arkadaşını davet et"}',
    '{"en": "Invite a friend who verifies their account and completes their profile. You earn 150 coins after the invite is confirmed.", "tr": "Hesabını doğrulayan ve profilini tamamlayan bir arkadaşını davet et. Davet onaylandığında 150 coin kazan."}',
    1, 150, true, 20, 'referral', 'auto', 'invite', 'people-outline',
    '{"en": ["Open your invite screen and share your personal link.", "Your friend must register with the link, verify their contact and complete their profile.", "Rewards are never paid for registration alone and self-invites are blocked."], "tr": ["Davet ekranını aç ve kişisel bağlantını paylaş.", "Arkadaşın bağlantıyla kaydolmalı, iletişim bilgisini doğrulamalı ve profilini tamamlamalıdır.", "Yalnızca kayıt için ödül verilmez; kendi kendine davet engellenir."]}'::jsonb,
    false, '{image}', false,
    '{"en": "Invite", "tr": "Davet et"}', '/invite',
    '{"en": "Join me on Sigo. Register with my invite link and earn your welcome coins.", "tr": "Sigo''ya katıl. Davet bağlantımla kaydol ve hoş geldin coinlerini kazan."}',
    'https://sigochat.com',
    (select id from public.task_campaigns where code = 'task-earn-launch')
  ),
  (
    'earn_invite_welcome', 'special', 'invite_verified',
    '{"en": "Invitee welcome reward", "tr": "Davet edilen hoş geldin ödülü"}',
    '{"en": "New users who register with a valid invite, verify their account and complete their profile receive 50 welcome coins.", "tr": "Geçerli bir davetle kaydolan, hesabını doğrulayan ve profilini tamamlayan yeni kullanıcılar 50 hoş geldin coini alır."}',
    1, 50, true, 30, 'referral', 'auto', 'info', 'gift-outline',
    '{"en": ["Register with a friend''s invite link.", "Verify your contact and complete your profile.", "Your welcome coins are credited once, after the invite is confirmed."], "tr": ["Bir arkadaşının davet bağlantısıyla kaydol.", "İletişim bilgini doğrula ve profilini tamamla.", "Hoş geldin coinlerin, davet onaylandıktan sonra bir kez yüklenir."]}'::jsonb,
    false, '{image}', false,
    '{"en": "Details", "tr": "Detaylar"}', null,
    '{}'::jsonb, null,
    (select id from public.task_campaigns where code = 'task-earn-launch')
  ),
  (
    'earn_feedback', 'special', 'manual_review',
    '{"en": "In-app feedback", "tr": "Uygulama içi geri bildirim"}',
    '{"en": "Tell us what you love, what to improve and what to build next. Meaningful feedback earns 30 coins.", "tr": "Neyi sevdiğini, neyi geliştirmemiz gerektiğini ve sırada ne olmasını istediğini anlat. Anlamlı geri bildirim 30 coin kazandırır."}',
    1, 30, true, 40, 'feedback', 'evidence', 'submit', 'chatbubble-ellipses-outline',
    '{"en": ["Answer the short feedback form with real opinions.", "Empty, copied or spam answers are rejected.", "This is not a store review; App Store and Google Play reviews are never rewarded."], "tr": ["Kısa geri bildirim formunu gerçek görüşlerinle doldur.", "Boş, kopyalanmış veya spam yanıtlar reddedilir.", "Bu bir mağaza değerlendirmesi değildir; App Store ve Google Play yorumları asla ödüllendirilmez."]}'::jsonb,
    false, '{image}', true,
    '{"en": "Give feedback", "tr": "Geri bildirim ver"}', null,
    '{}'::jsonb, null,
    (select id from public.task_campaigns where code = 'task-earn-launch')
  ),
  (
    'earn_bug_report', 'special', 'manual_review',
    '{"en": "Report a bug", "tr": "Hata bildir"}',
    '{"en": "Report a reproducible bug with a screenshot. Verified reports earn 50 coins.", "tr": "Ekran görüntüsüyle yeniden üretilebilir bir hata bildir. Doğrulanan bildirimler 50 coin kazandırır."}',
    1, 50, true, 50, 'bug', 'evidence', 'submit', 'bug-outline',
    '{"en": ["Describe what happened, what you expected and the exact screen.", "Attach a screenshot; a short screen recording is optional.", "Duplicate or already known bugs are not rewarded again."], "tr": ["Ne olduğunu, ne beklediğini ve tam ekranı açıkla.", "Ekran görüntüsü ekle; kısa bir ekran kaydı isteğe bağlıdır.", "Tekrar eden veya bilinen hatalar yeniden ödüllendirilmez."]}'::jsonb,
    true, '{image,video}', true,
    '{"en": "Report bug", "tr": "Hata bildir"}', null,
    '{}'::jsonb, null,
    (select id from public.task_campaigns where code = 'task-earn-launch')
  ),
  (
    'earn_bug_critical', 'special', 'manual_review',
    '{"en": "Critical bug find", "tr": "Kritik hata bul"}',
    '{"en": "Report a security, payment or data-loss bug. Confirmed critical findings are rewarded up to 150 coins.", "tr": "Güvenlik, ödeme veya veri kaybı hatası bildir. Doğrulanan kritik bulgular 150 coine kadar ödüllendirilir."}',
    1, 150, true, 60, 'bug', 'evidence', 'submit', 'warning-outline',
    '{"en": ["Explain the impact and exact reproduction steps.", "Attach evidence that does not expose other users'' private data.", "Severity is confirmed by the review team; AI alone never makes the final decision."], "tr": ["Etkiyi ve tam yeniden üretim adımlarını açıkla.", "Diğer kullanıcıların özel verilerini ifşa etmeyen kanıt ekle.", "Önem derecesini inceleme ekibi doğrular; yapay zekâ tek başına nihai karar vermez."]}'::jsonb,
    true, '{image,video}', true,
    '{"en": "Report critical bug", "tr": "Kritik hata bildir"}', null,
    '{}'::jsonb, null,
    (select id from public.task_campaigns where code = 'task-earn-launch')
  ),
  (
    'earn_profile_complete', 'special', 'profile_complete',
    '{"en": "Complete your profile", "tr": "Profilini tamamla"}',
    '{"en": "Add your photo, bio and interests. Complete profiles earn 25 coins once.", "tr": "Fotoğrafını, biyografini ve ilgi alanlarını ekle. Tamamlanan profiller bir kez 25 coin kazandırır."}',
    1, 25, true, 70, 'onboarding', 'auto', 'claim', 'person-circle-outline',
    '{"en": ["Open profile editing and fill every required field.", "Return to Task & Earn and claim your one-time reward.", "Editing the same fields again does not pay twice."], "tr": ["Profil düzenlemeyi aç ve tüm gerekli alanları doldur.", "Görev & Kazan ekranına dön ve tek seferlik ödülünü al.", "Aynı alanları tekrar düzenlemek ikinci kez ödeme yapmaz."]}'::jsonb,
    false, '{image}', false,
    '{"en": "Complete profile", "tr": "Profili tamamla"}', '/profile/edit',
    '{}'::jsonb, null,
    (select id from public.task_campaigns where code = 'task-earn-launch')
  ),
  (
    'earn_first_post', 'special', 'first_post',
    '{"en": "Share your first post", "tr": "İlk gönderini paylaş"}',
    '{"en": "Publish your first real feed post. Your first approved post earns 20 coins.", "tr": "İlk gerçek akış gönderini yayınla. Onaylanan ilk gönderin 20 coin kazandırır."}',
    1, 20, true, 80, 'onboarding', 'auto', 'claim', 'images-outline',
    '{"en": ["Create a real post from the feed.", "Return to Task & Earn and claim the one-time reward.", "Deleted or empty posts do not qualify."], "tr": ["Akıştan gerçek bir gönderi oluştur.", "Görev & Kazan ekranına dön ve tek seferlik ödülü al.", "Silinen veya boş gönderiler geçerli değildir."]}'::jsonb,
    false, '{image}', false,
    '{"en": "Create post", "tr": "Gönderi oluştur"}', '/feed/new',
    '{}'::jsonb, null,
    (select id from public.task_campaigns where code = 'task-earn-launch')
  )
on conflict (code) do nothing;

-- Eski otomatik görevlerden yeni katalogla çakışanlar kapatılır; geçmiş
-- ödül kayıtları korunur.
update public.tasks
set active = false
where code in ('daily_profile', 'weekly_profile', 'daily_invite', 'weekly_invite')
  and active;

insert into public.task_reward_rules (
  task_id, daily_submission_limit, monthly_submission_limit, lifetime_submission_limit,
  daily_reward_coins_limit, monthly_reward_coins_limit, lifetime_reward_coins_limit,
  hold_hours, max_per_hour, min_text_length, max_text_length, max_evidence_count,
  auto_approve, allow_appeal, appeal_window_days
)
select
  t.id, v.daily_limit, v.monthly_limit, v.lifetime_limit,
  v.daily_coins, v.monthly_coins, v.lifetime_coins,
  v.hold_hours, v.max_per_hour, v.min_text, 4000, v.max_evidence,
  v.auto_approve, true, 14
from (
  values
    ('earn_instagram_story', 1, 4, 24, 100, 400, 2400, 24, 2, 0, 4, false),
    ('earn_invite_friend', 5, 20, 100, 750, 3000, 15000, 0, 10, 0, 0, true),
    ('earn_invite_welcome', 1, 1, 1, 50, 50, 50, 0, 1, 0, 0, true),
    ('earn_feedback', 1, 1, 12, 30, 30, 360, 0, 1, 40, 2, false),
    ('earn_bug_report', 2, 10, 50, 100, 500, 2500, 0, 3, 60, 3, false),
    ('earn_bug_critical', 1, 4, 20, 150, 600, 3000, 0, 2, 80, 3, false),
    ('earn_profile_complete', 1, 1, 1, 25, 25, 25, 0, 1, 0, 0, true),
    ('earn_first_post', 1, 1, 1, 20, 20, 20, 0, 1, 0, 0, true)
) as v(code, daily_limit, monthly_limit, lifetime_limit, daily_coins, monthly_coins,
       lifetime_coins, hold_hours, max_per_hour, min_text, max_evidence, auto_approve)
join public.tasks t on t.code = v.code
on conflict (task_id) do nothing;

insert into public.task_localizations (
  task_id, language, title, short_description, description, instructions, cta_label, share_text
)
select
  t.id,
  'en',
  t.title ->> 'en',
  t.description ->> 'en',
  t.description ->> 'en',
  (
    select string_agg(value, E'\n' order by ordinality)
    from jsonb_array_elements_text(t.instructions -> 'en') with ordinality as x(value, ordinality)
  ),
  nullif(t.cta_label ->> 'en', ''),
  nullif(t.share_text ->> 'en', '')
from public.tasks t
where t.earn_category is not null
on conflict (task_id, language) do nothing;

insert into public.task_localizations (
  task_id, language, title, short_description, description, instructions, cta_label, share_text
)
select
  t.id,
  'tr',
  t.title ->> 'tr',
  t.description ->> 'tr',
  t.description ->> 'tr',
  (
    select string_agg(value, E'\n' order by ordinality)
    from jsonb_array_elements_text(t.instructions -> 'tr') with ordinality as x(value, ordinality)
  ),
  nullif(t.cta_label ->> 'tr', ''),
  nullif(t.share_text ->> 'tr', '')
from public.tasks t
where t.earn_category is not null
on conflict (task_id, language) do nothing;

commit;
