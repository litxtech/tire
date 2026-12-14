-- SIGO INVITE: davet kampanyası, tıklama takibi, aşamalar, ödüller, risk ve denetim.
--
-- Mevcut görev davet altyapısı (invite_codes + invites) yeniden kurulmaz;
-- kampanya katmanı bu tabloların üzerine eklenir. Eski davetler campaign_id
-- null kalır ve geriye dönük 750 coin kazanmaz. Ödül dağıtımı yalnızca
-- security definer sunucu fonksiyonlarındadır; istemci tablolara yazamaz.
--
-- Enum değeri bu migration'da commit edilir; fonksiyonlar ayrı migration'da
-- bu değeri kullanır (PostgreSQL aynı transaction'da yeni enum değerini
-- güvenli biçimde kullandırmaz).

begin;

-- ---------------------------------------------------------------------------
-- 1) Defter türü ve kampanya
-- ---------------------------------------------------------------------------

alter type public.coin_entry_type add value if not exists 'referral_reward';

create table public.referral_campaigns (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9\-]{3,40}$'),
  name text not null check (char_length(name) between 2 and 80),
  status text not null default 'draft'
    check (status in ('draft', 'active', 'paused', 'ended')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  expiration_days smallint not null default 30
    check (expiration_days between 1 and 365),
  registration_reward_coins integer not null default 50
    check (registration_reward_coins between 0 and 100000),
  first_call_reward_coins integer not null default 100
    check (first_call_reward_coins between 0 and 100000),
  spending_reward_coins integer not null default 350
    check (spending_reward_coins between 0 and 100000),
  final_bonus_coins integer not null default 250
    check (final_bonus_coins between 0 and 100000),
  min_call_seconds integer not null default 180
    check (min_call_seconds between 30 and 3600),
  min_spend_coins integer not null default 500
    check (min_spend_coins between 0 and 10000000),
  max_referral_age_days smallint not null default 7
    check (max_referral_age_days between 1 and 90),
  eligible_countries text[],
  eligible_account_types text[] not null default array['user']::text[],
  leaderboard_enabled boolean not null default true,
  leaderboard_prize_coins integer not null default 0
    check (leaderboard_prize_coins between 0 and 100000),
  risk_review_threshold smallint not null default 40
    check (risk_review_threshold between 1 and 100),
  risk_hold_threshold smallint not null default 70
    check (risk_hold_threshold between 1 and 100),
  share_base_url text not null default 'https://litxtech.com/sigo/invite/'
    check (share_base_url ~ '^https://[^[:space:]]+/$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint referral_campaigns_dates check (ends_at is null or ends_at > starts_at),
  constraint referral_campaigns_thresholds check (risk_hold_threshold >= risk_review_threshold),
  constraint referral_campaigns_countries check (
    eligible_countries is null
    or cardinality(eligible_countries) between 1 and 250
  )
);

-- Aynı anda tek aktif kampanya; tıklama ve davetler aktif kampanyaya yazılır.
create unique index referral_campaigns_one_active_uidx
  on public.referral_campaigns ((status))
  where status = 'active';

create trigger referral_campaigns_set_updated_at
before update on public.referral_campaigns
for each row execute function public.set_updated_at();

insert into public.referral_campaigns (code, name, status)
values ('sigo-invite', 'SIGO INVITE', 'active')
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- 2) Aşama tanımları (istemciye sunulan, yönetici tarafından düzenlenebilir)
-- ---------------------------------------------------------------------------

create table public.referral_steps (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.referral_campaigns (id) on delete cascade,
  kind text not null check (kind in ('registration', 'first_call', 'spending', 'final')),
  position smallint not null check (position between 1 and 4),
  title jsonb not null default '{}'::jsonb
    check (jsonb_typeof(title) = 'object'),
  description jsonb not null default '{}'::jsonb
    check (jsonb_typeof(description) = 'object'),
  reward_coins integer not null default 0 check (reward_coins >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, kind),
  unique (campaign_id, position)
);

create trigger referral_steps_set_updated_at
before update on public.referral_steps
for each row execute function public.set_updated_at();

insert into public.referral_steps (
  campaign_id, kind, position, title, description, reward_coins
)
select
  c.id,
  s.kind,
  s.position,
  s.title,
  s.description,
  case s.kind
    when 'registration' then c.registration_reward_coins
    when 'first_call' then c.first_call_reward_coins
    when 'spending' then c.spending_reward_coins
    else c.final_bonus_coins
  end
from public.referral_campaigns c
cross join (values
  (
    'registration'::text,
    1::smallint,
    jsonb_build_object(
      'tr', 'Kayıt ve Profil',
      'en', 'Registration & Profile'
    ),
    jsonb_build_object(
      'tr', 'Telefon veya e-posta doğrulaması, profil ve yaş kontrolü tamamlanır.',
      'en', 'Phone or email verification, profile and age checks are completed.'
    )
  ),
  (
    'first_call'::text,
    2::smallint,
    jsonb_build_object(
      'tr', 'İlk Görüntülü Görüşme',
      'en', 'First Video Call'
    ),
    jsonb_build_object(
      'tr', 'En az 3 dakika süren, sunucuda doğrulanmış ilk görüntülü görüşme.',
      'en', 'First server-verified video call lasting at least 3 minutes.'
    )
  ),
  (
    'spending'::text,
    3::smallint,
    jsonb_build_object(
      'tr', 'İlk Coin Harcaması',
      'en', 'First Coin Spend'
    ),
    jsonb_build_object(
      'tr', 'Satın alınmış en az 500 coinin uygun bir hizmette harcanması.',
      'en', 'Spending at least 500 purchased coins on an eligible service.'
    )
  ),
  (
    'final'::text,
    4::smallint,
    jsonb_build_object(
      'tr', 'Final Ödülü',
      'en', 'Final Bonus'
    ),
    jsonb_build_object(
      'tr', 'İlk üç aşama ve güvenlik kontrolleri tamamlanınca verilir.',
      'en', 'Awarded after the first three stages and security checks are complete.'
    )
  )
) as s(kind, position, title, description)
where c.code = 'sigo-invite'
on conflict (campaign_id, kind) do update
set
  position = excluded.position,
  title = excluded.title,
  description = excluded.description,
  reward_coins = excluded.reward_coins;

-- ---------------------------------------------------------------------------
-- 3) Davet linki tıklamaları (tanıtım / atıf jetonu)
-- ---------------------------------------------------------------------------

create table public.referral_clicks (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  inviter_user_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid references public.referral_campaigns (id) on delete set null,
  visitor_id text check (visitor_id is null or char_length(visitor_id) <= 128),
  platform text check (platform is null or char_length(platform) <= 20),
  user_agent text check (user_agent is null or char_length(user_agent) <= 400),
  ip_hash text check (ip_hash is null or char_length(ip_hash) <= 128),
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  status text not null default 'open'
    check (status in ('open', 'resolved', 'attributed', 'expired')),
  attributed_user_id uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  attributed_at timestamptz,
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now(),
  constraint referral_clicks_attributed_after_resolved
    check (attributed_at is null or resolved_at is not null)
);

create index referral_clicks_code_created_idx
  on public.referral_clicks (code, created_at desc);
create index referral_clicks_inviter_created_idx
  on public.referral_clicks (inviter_user_id, created_at desc);
create index referral_clicks_open_idx
  on public.referral_clicks (created_at desc)
  where status in ('open', 'resolved');
create index referral_clicks_visitor_idx
  on public.referral_clicks (visitor_id, created_at desc)
  where visitor_id is not null;

-- ---------------------------------------------------------------------------
-- 4) Mevcut davet tablolarını kampanya alanlarıyla genişlet
-- ---------------------------------------------------------------------------

alter table public.invite_codes
  add column campaign_id uuid references public.referral_campaigns (id) on delete set null,
  add column active boolean not null default true;

update public.invite_codes
set campaign_id = (select id from public.referral_campaigns where code = 'sigo-invite')
where campaign_id is null;

alter table public.invites
  add column campaign_id uuid references public.referral_campaigns (id) on delete set null,
  add column status text not null default 'REGISTRATION_PENDING',
  add column attribution_source text not null default 'legacy'
    check (attribution_source in ('link', 'deeplink', 'code', 'manual', 'store', 'legacy')),
  add column attributed_at timestamptz,
  add column registered_at timestamptz not null default now(),
  add column expires_at timestamptz,
  add column completed_at timestamptz,
  add column click_id uuid references public.referral_clicks (id) on delete set null,
  add column risk_score smallint not null default 0 check (risk_score between 0 and 100),
  add column risk_flags jsonb not null default '{}'::jsonb
    check (jsonb_typeof(risk_flags) = 'object'),
  add column review_status text not null default 'none'
    check (review_status in ('none', 'pending', 'hold', 'approved', 'rejected')),
  add column review_reason text check (review_reason is null or char_length(review_reason) <= 500),
  add column reviewed_by uuid references auth.users (id) on delete set null,
  add column reviewed_at timestamptz,
  add column reward_hold boolean not null default false,
  add column total_reward_coins integer not null default 0 check (total_reward_coins >= 0),
  add column final_rewarded_at timestamptz,
  add column expired_at timestamptz,
  add column expiring_notified_at timestamptz,
  add column expired_notified_at timestamptz,
  add column last_refreshed_at timestamptz,
  add column updated_at timestamptz not null default now();

update public.invites
set
  status = case
    when flagged then 'SUSPICIOUS'
    when verified_at is not null then 'REGISTERED'
    else 'REGISTRATION_PENDING'
  end,
  attribution_source = 'legacy',
  registered_at = created_at,
  expires_at = created_at + interval '30 days',
  review_status = case when flagged then 'hold' else 'none' end,
  reward_hold = flagged,
  updated_at = now()
where campaign_id is null;

alter table public.invites
  alter column expires_at set not null,
  add constraint invites_status_check check (status in (
    'LINK_OPENED',
    'REGISTRATION_PENDING',
    'REGISTERED',
    'CONTACT_VERIFIED',
    'PROFILE_COMPLETED',
    'FIRST_CALL_PENDING',
    'FIRST_CALL_COMPLETED',
    'SPENDING_PENDING',
    'SPENDING_COMPLETED',
    'FINAL_REVIEW',
    'COMPLETED',
    'REWARD_DISTRIBUTED',
    'EXPIRED',
    'REJECTED',
    'SUSPICIOUS'
  )),
  add constraint invites_expiry_after_registration
    check (expires_at >= registered_at);

create index invites_campaign_status_idx
  on public.invites (campaign_id, status, created_at desc);
create index invites_inviter_status_idx
  on public.invites (inviter_id, status, created_at desc);
create index invites_pending_expiry_idx
  on public.invites (expires_at)
  where status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED');
create index invites_completed_idx
  on public.invites (completed_at desc)
  where status in ('COMPLETED', 'REWARD_DISTRIBUTED');
create index invites_review_idx
  on public.invites (review_status, created_at desc)
  where review_status in ('pending', 'hold');

create trigger invites_set_updated_at
before update on public.invites
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5) Aşama kayıtları, ödüller, risk ve denetim
-- ---------------------------------------------------------------------------

create table public.referral_milestones (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid references public.invites (invitee_id) on delete set null,
  campaign_id uuid references public.referral_campaigns (id) on delete set null,
  kind text not null check (kind in ('registration', 'first_call', 'spending', 'final')),
  status text not null default 'completed'
    check (status in ('pending', 'completed', 'awarded', 'held', 'rejected')),
  completed_at timestamptz not null default now(),
  awarded_at timestamptz,
  evidence jsonb not null default '{}'::jsonb
    check (jsonb_typeof(evidence) = 'object'),
  created_at timestamptz not null default now()
);

create unique index referral_milestones_invite_kind_uidx
  on public.referral_milestones (invite_id, kind)
  where invite_id is not null;
create index referral_milestones_campaign_kind_idx
  on public.referral_milestones (campaign_id, kind, completed_at desc);

create table public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid references public.invites (invitee_id) on delete set null,
  campaign_id uuid references public.referral_campaigns (id) on delete set null,
  inviter_user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('registration', 'first_call', 'spending', 'final')),
  coins integer not null check (coins > 0),
  status text not null default 'pending'
    check (status in ('pending', 'credited', 'held', 'failed', 'reversed', 'rejected')),
  ledger_id uuid,
  idempotency_key text not null unique,
  attempts smallint not null default 0 check (attempts >= 0),
  last_error text,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  credited_at timestamptz
);

create unique index referral_rewards_invite_kind_uidx
  on public.referral_rewards (invite_id, kind)
  where invite_id is not null;
create index referral_rewards_inviter_status_idx
  on public.referral_rewards (inviter_user_id, status, created_at desc);
create index referral_rewards_status_idx
  on public.referral_rewards (status, created_at desc);

alter table public.coin_ledger
  add column referral_reward_id uuid references public.referral_rewards (id) on delete restrict;

alter table public.referral_rewards
  add constraint referral_rewards_ledger_fk
  foreign key (ledger_id) references public.coin_ledger (id) on delete set null;

create index coin_ledger_referral_reward_idx
  on public.coin_ledger (referral_reward_id)
  where referral_reward_id is not null;

alter table public.coin_ledger drop constraint coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or frame_id is not null
  or gift_transaction_id is not null
  or referral_reward_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
  or entry_type = 'star_reward'
  or entry_type = 'identity_reward'
);

create table public.referral_risk_events (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid references public.invites (invitee_id) on delete set null,
  user_id uuid references auth.users (id) on delete cascade,
  event_type text not null check (char_length(event_type) between 2 and 60),
  severity smallint not null default 0 check (severity between 0 and 100),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object'),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index referral_risk_events_invite_idx
  on public.referral_risk_events (invite_id, created_at desc);
create index referral_risk_events_user_idx
  on public.referral_risk_events (user_id, created_at desc);

create table public.referral_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) between 2 and 80),
  invite_id uuid,
  target_user_id uuid,
  before_data jsonb,
  after_data jsonb,
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now()
);

create index referral_audit_logs_invite_idx
  on public.referral_audit_logs (invite_id, created_at desc);
create index referral_audit_logs_created_idx
  on public.referral_audit_logs (created_at desc);

create or replace function public.prevent_referral_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'immutable_referral_audit';
end;
$$;

revoke all on function public.prevent_referral_audit_mutation() from public, anon, authenticated;

create trigger referral_audit_logs_immutable
before update or delete on public.referral_audit_logs
for each row execute function public.prevent_referral_audit_mutation();

-- ---------------------------------------------------------------------------
-- 6) İstemciye açık adlar (view). Erişim yalnızca RPC üzerinden.
-- ---------------------------------------------------------------------------

create view public.referral_codes
with (security_invoker = false)
as
select
  ic.user_id,
  ic.code,
  ic.campaign_id,
  ic.active,
  ic.created_at
from public.invite_codes ic;

create view public.referral_transactions
with (security_invoker = false)
as
select
  r.id,
  r.inviter_user_id,
  r.invite_id,
  r.campaign_id,
  r.kind,
  r.coins,
  r.status,
  r.ledger_id,
  r.created_at,
  r.credited_at
from public.referral_rewards r;

create view public.referral_leaderboard
with (security_invoker = false)
as
select
  i.campaign_id,
  i.inviter_id,
  date_trunc('week', coalesce(i.completed_at, i.updated_at) at time zone 'Europe/Istanbul')::date
    as week_start,
  date_trunc('month', coalesce(i.completed_at, i.updated_at) at time zone 'Europe/Istanbul')::date
    as month_start,
  count(distinct i.invitee_id)::integer as completed_referrals,
  coalesce(sum(r.earned_coins), 0)::bigint as earned_coins,
  max(i.completed_at) as last_completed_at
from public.invites i
left join (
  select invite_id, sum(coins)::bigint as earned_coins
  from public.referral_rewards
  where status = 'credited'
  group by invite_id
) r on r.invite_id = i.invitee_id
where i.campaign_id is not null
  and i.status in ('COMPLETED', 'REWARD_DISTRIBUTED')
  and not i.flagged
  and i.review_status <> 'rejected'
group by 1, 2, 3, 4;

-- ---------------------------------------------------------------------------
-- 7) RLS / yetkiler: tablolar yalnızca definer fonksiyonlardan okunur/yazılır.
-- ---------------------------------------------------------------------------

alter table public.referral_campaigns enable row level security;
alter table public.referral_steps enable row level security;
alter table public.referral_clicks enable row level security;
alter table public.referral_milestones enable row level security;
alter table public.referral_rewards enable row level security;
alter table public.referral_risk_events enable row level security;
alter table public.referral_audit_logs enable row level security;

revoke all on public.referral_campaigns from public, anon, authenticated;
revoke all on public.referral_steps from public, anon, authenticated;
revoke all on public.referral_clicks from public, anon, authenticated;
revoke all on public.referral_milestones from public, anon, authenticated;
revoke all on public.referral_rewards from public, anon, authenticated;
revoke all on public.referral_risk_events from public, anon, authenticated;
revoke all on public.referral_audit_logs from public, anon, authenticated;
revoke all on public.referral_codes from public, anon, authenticated;
revoke all on public.referral_transactions from public, anon, authenticated;
revoke all on public.referral_leaderboard from public, anon, authenticated;

-- Görev bildirimlerinde aynı olayın iki kez görünmesini engelleyen anahtar.
-- Yalnızca açıkça dedupe_key taşıyan görev bildirimleri kapsanır.
create unique index if not exists notifications_task_dedupe_uidx
  on public.notifications (user_id, (data ->> 'dedupe_key'))
  where kind = 'task' and data ? 'dedupe_key';

-- ---------------------------------------------------------------------------
-- 8) Yönetici izinleri
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values
  ('invite.view', 'SIGO INVITE kampanya, davet ve ödül görünümü'),
  ('invite.manage', 'SIGO INVITE kampanya ve davet kararları')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'invite.view'),
  ('super_admin', 'invite.manage'),
  ('admin', 'invite.view'),
  ('admin', 'invite.manage'),
  ('finance', 'invite.view'),
  ('moderator', 'invite.view'),
  ('support', 'invite.view')
on conflict (role, permission) do nothing;

commit;
