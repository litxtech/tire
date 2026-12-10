begin;

-- FAZ 8: yönetim paneli kimliği, izin modeli, denetim izi ve operasyon tabloları.
-- Mevcut FAZ 1-7 tabloları korunur; yalnızca ekleme yapılır.

alter type public.account_status add value if not exists 'closed';
alter type public.report_status add value if not exists 'closed';
alter type public.report_reason add value if not exists 'spam';

do $$ begin
  create type public.admin_role as enum ('super_admin', 'admin', 'finance', 'moderator', 'support');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.support_ticket_category as enum (
    'account', 'payment', 'withdrawal', 'kyc', 'technical', 'abuse', 'other'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.support_ticket_status as enum (
    'open', 'in_progress', 'waiting_user', 'resolved', 'closed'
  );
exception when duplicate_object then null; end $$;

create table public.admin_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.admin_role not null,
  active boolean not null default true,
  mfa_required boolean not null default true,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger admin_members_set_updated_at
before update on public.admin_members
for each row execute function public.set_updated_at();

create table public.admin_permissions_catalog (
  permission text primary key check (permission ~ '^[a-z_]+(\.[a-z_]+)+$'),
  description text not null
);

insert into public.admin_permissions_catalog (permission, description)
values
  ('dashboard.view', 'Ana dashboard ve istatistikler'),
  ('users.view', 'Kullanıcı listesi ve detayı'),
  ('users.email.view', 'Kullanıcı e-posta adreslerini görme'),
  ('users.manage', 'Hesap durumu ve kısıtlama işlemleri'),
  ('calls.view', 'Görüşme metaverileri'),
  ('coin_packages.view', 'Coin paketlerini görme'),
  ('coin_packages.manage', 'Coin paketlerini düzenleme'),
  ('finance.view', 'Finansal işlem ve rapor görünümü'),
  ('finance.settings', 'Çekim/ödeme parametreleri'),
  ('finance.adjust', 'Denetlenebilir coin düzeltmesi'),
  ('earnings.view', 'Kazanç kayıtları'),
  ('withdrawals.view', 'Para çekme talepleri'),
  ('withdrawals.manage', 'Para çekme talebi kararları'),
  ('kyc.view', 'KYC başvuru ve belgeleri'),
  ('kyc.review', 'KYC kararı'),
  ('reports.view', 'Şikayet listesi'),
  ('reports.manage', 'Şikayet inceleme kararı'),
  ('support.view', 'Destek talepleri'),
  ('support.manage', 'Destek talebi yanıtı ve ataması'),
  ('localization.view', 'Ülke ve dil listeleri'),
  ('localization.manage', 'Ülke ve dil düzenleme'),
  ('settings.view', 'Sistem ayarlarını görme'),
  ('settings.manage', 'Sistem ayarlarını değiştirme'),
  ('commission.manage', 'Komisyon oranı yönetimi'),
  ('admins.manage', 'Yönetici hesapları ve izinleri'),
  ('audit.view', 'Yönetici işlem geçmişi')
on conflict (permission) do nothing;

create table public.admin_role_permissions (
  role public.admin_role not null,
  permission text not null references public.admin_permissions_catalog (permission) on delete cascade,
  primary key (role, permission)
);

insert into public.admin_role_permissions (role, permission)
select 'super_admin'::public.admin_role, permission from public.admin_permissions_catalog;

insert into public.admin_role_permissions (role, permission)
values
  ('admin', 'dashboard.view'),
  ('admin', 'users.view'),
  ('admin', 'users.email.view'),
  ('admin', 'users.manage'),
  ('admin', 'calls.view'),
  ('admin', 'coin_packages.view'),
  ('admin', 'coin_packages.manage'),
  ('admin', 'finance.view'),
  ('admin', 'earnings.view'),
  ('admin', 'withdrawals.view'),
  ('admin', 'kyc.view'),
  ('admin', 'reports.view'),
  ('admin', 'reports.manage'),
  ('admin', 'support.view'),
  ('admin', 'support.manage'),
  ('admin', 'localization.view'),
  ('admin', 'localization.manage'),
  ('admin', 'settings.view'),
  ('admin', 'audit.view'),
  ('finance', 'dashboard.view'),
  ('finance', 'users.view'),
  ('finance', 'users.email.view'),
  ('finance', 'calls.view'),
  ('finance', 'coin_packages.view'),
  ('finance', 'coin_packages.manage'),
  ('finance', 'finance.view'),
  ('finance', 'finance.adjust'),
  ('finance', 'earnings.view'),
  ('finance', 'withdrawals.view'),
  ('finance', 'withdrawals.manage'),
  ('finance', 'kyc.view'),
  ('finance', 'kyc.review'),
  ('moderator', 'dashboard.view'),
  ('moderator', 'users.view'),
  ('moderator', 'users.manage'),
  ('moderator', 'calls.view'),
  ('moderator', 'reports.view'),
  ('moderator', 'reports.manage'),
  ('support', 'dashboard.view'),
  ('support', 'users.view'),
  ('support', 'users.email.view'),
  ('support', 'calls.view'),
  ('support', 'finance.view'),
  ('support', 'support.view'),
  ('support', 'support.manage')
on conflict do nothing;

create table public.admin_member_permissions (
  user_id uuid not null references public.admin_members (user_id) on delete cascade,
  permission text not null references public.admin_permissions_catalog (permission) on delete cascade,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, permission)
);

create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_role public.admin_role,
  action text not null check (char_length(action) between 1 and 80),
  entity text not null check (char_length(entity) between 1 and 60),
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  reason text check (reason is null or char_length(reason) <= 500),
  ip inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index admin_audit_log_actor_idx on public.admin_audit_log (actor_id, created_at desc);
create index admin_audit_log_entity_idx on public.admin_audit_log (entity, entity_id, created_at desc);

create or replace function public.prevent_admin_audit_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'immutable_audit_record';
end;
$$;

create trigger admin_audit_log_immutable
before update or delete on public.admin_audit_log
for each row execute function public.prevent_admin_audit_mutation();

create table public.platform_settings (
  id smallint primary key default 1 check (id = 1),
  default_language text not null default 'en' check (
    default_language in (
      'en', 'tr', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
      'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa'
    )
  ),
  min_call_price smallint not null default 20 check (min_call_price between 20 and 70),
  max_call_price smallint not null default 70 check (max_call_price between 20 and 70),
  support_email text check (support_email is null or support_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  maintenance_mode boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint platform_settings_price_order check (min_call_price <= max_call_price)
);

insert into public.platform_settings (id) values (1) on conflict (id) do nothing;

create trigger platform_settings_set_updated_at
before update on public.platform_settings
for each row execute function public.set_updated_at();

create table public.commission_rate_history (
  id uuid primary key default gen_random_uuid(),
  rate_bps smallint not null check (rate_bps between 0 and 10000),
  effective_from timestamptz not null,
  reason text check (reason is null or char_length(reason) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index commission_rate_history_effective_idx
  on public.commission_rate_history (effective_from desc);

insert into public.commission_rate_history (rate_bps, effective_from, reason, created_by)
select fs.commission_rate_bps, fs.updated_at, 'FAZ 5/6 mevcut ayarından devralındı', null
from public.finance_settings fs
where fs.id = 1 and fs.commission_rate_bps is not null;

-- Şikayet inceleme alanları (mevcut kayıtlar korunur)
alter table public.reports
  add column if not exists admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  add column if not exists resolution text check (resolution is null or char_length(resolution) <= 500),
  add column if not exists handled_by uuid references auth.users (id) on delete set null,
  add column if not exists resolved_at timestamptz;

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  category public.support_ticket_category not null,
  subject text not null check (char_length(subject) between 3 and 120),
  status public.support_ticket_status not null default 'open',
  assigned_to uuid references auth.users (id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create index support_tickets_user_created_idx on public.support_tickets (user_id, created_at desc);
create index support_tickets_status_created_idx on public.support_tickets (status, created_at desc);
create index support_tickets_assigned_idx on public.support_tickets (assigned_to, updated_at desc);

create trigger support_tickets_set_updated_at
before update on public.support_tickets
for each row execute function public.set_updated_at();

create table public.support_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  author_role text not null check (author_role in ('user', 'admin')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index support_ticket_messages_ticket_idx
  on public.support_ticket_messages (ticket_id, created_at);

-- Yeni kullanıcı admin UUID'si ise admin_members kaydı da oluşur.
create or replace function public.sync_admin_member_from_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.role in ('admin', 'superadmin') then
    insert into public.admin_members (user_id, role)
    values (new.user_id, 'super_admin')
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_admin_member_from_profile() from public;

drop trigger if exists profiles_private_admin_sync on public.profiles_private;
create trigger profiles_private_admin_sync
after insert or update of role on public.profiles_private
for each row execute function public.sync_admin_member_from_profile();

-- Mevcut admin/superadmin hesapları Super Admin olarak devralınır.
insert into public.admin_members (user_id, role, active, mfa_required)
select user_id, 'super_admin', true, true
from public.profiles_private
where role in ('admin', 'superadmin')
on conflict (user_id) do nothing;

create or replace function public.admin_has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_members am
    join public.profiles_private pp on pp.user_id = am.user_id
    where am.user_id = (select auth.uid())
      and am.active
      and pp.status = 'active'
      and (
        not am.mfa_required
        or coalesce(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
          'aal1'
        ) = 'aal2'
      )
      and (
        am.role = 'super_admin'
        or exists (
          select 1 from public.admin_role_permissions rp
          where rp.role = am.role and rp.permission = p_permission
        )
        or exists (
          select 1 from public.admin_member_permissions mp
          where mp.user_id = am.user_id and mp.permission = p_permission
        )
      )
  );
$$;

revoke all on function public.admin_has_permission(text) from public;
grant execute on function public.admin_has_permission(text) to authenticated;

create or replace function public.admin_require(p_permission text)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.admin_has_permission(p_permission) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.admin_require(text) from public;

-- Denetim kaydı yalnızca sunucu fonksiyonlarından yazılır.
create or replace function public.admin_log(
  p_action text,
  p_entity text,
  p_entity_id text,
  p_before jsonb default null,
  p_after jsonb default null,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role public.admin_role;
  v_headers jsonb;
  v_ip text;
  v_agent text;
begin
  select role into v_role
  from public.admin_members
  where user_id = (select auth.uid());

  begin
    v_headers := coalesce(
      nullif(current_setting('request.headers', true), '')::jsonb,
      '{}'::jsonb
    );
  exception when others then
    v_headers := '{}'::jsonb;
  end;

  v_ip := nullif(btrim(split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)), '');
  v_agent := left(coalesce(v_headers ->> 'user-agent', ''), 400);

  insert into public.admin_audit_log (
    actor_id, actor_role, action, entity, entity_id,
    before_data, after_data, reason, ip, user_agent
  )
  values (
    (select auth.uid()), v_role, p_action, p_entity, p_entity_id,
    p_before, p_after, nullif(btrim(coalesce(p_reason, '')), ''),
    case when v_ip ~ '^[0-9a-fA-F:\.]+$' then v_ip::inet else null end,
    nullif(v_agent, '')
  );
end;
$$;

revoke all on function public.admin_log(text, text, text, jsonb, jsonb, text) from public;

create or replace function public.admin_me()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.admin_members;
  v_profile public.profiles;
  v_private public.profiles_private;
  v_permissions text[];
  v_email text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_member from public.admin_members where user_id = v_uid;
  if not found or not v_member.active then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  select * into v_private from public.profiles_private where user_id = v_uid;

  if v_private.status <> 'active' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  begin
    select email into v_email from auth.users where id = v_uid;
  exception when others then
    v_email := null;
  end;

  select coalesce(array_agg(distinct permission order by permission), '{}'::text[])
  into v_permissions
  from (
    select rp.permission
    from public.admin_role_permissions rp
    where rp.role = v_member.role
    union
    select mp.permission
    from public.admin_member_permissions mp
    where mp.user_id = v_uid
  ) p;

  if v_member.role = 'super_admin' then
    select coalesce(array_agg(permission order by permission), '{}'::text[])
    into v_permissions
    from public.admin_permissions_catalog;
  end if;

  return jsonb_build_object(
    'user_id', v_uid,
    'role', v_member.role,
    'active', v_member.active,
    'mfa_required', v_member.mfa_required,
    'display_name', v_member.display_name,
    'username', v_profile.username,
    'avatar_url', v_profile.avatar_url,
    'email', v_email,
    'status', v_private.status,
    'permissions', to_jsonb(v_permissions)
  );
end;
$$;

revoke all on function public.admin_me() from public;
grant execute on function public.admin_me() to authenticated;

-- Eski is_admin yalnızca super_admin/admin erişimini korur; finans/moderatör/destek
-- kendi izin kontrolleriyle çalışır.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles_private pp
    join public.admin_members am on am.user_id = pp.user_id
    where pp.user_id = (select auth.uid())
      and pp.status = 'active'
      and am.active
      and am.role in ('super_admin', 'admin')
      and (
        not am.mfa_required
        or coalesce(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
          'aal1'
        ) = 'aal2'
      )
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Kullanıcı fiyatı, admin tarafından belirlenen sınırların dışına çıkamaz.
create or replace function public.enforce_profile_price_limits()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_min smallint;
  v_max smallint;
begin
  if tg_op = 'UPDATE' and new.price_per_minute = old.price_per_minute then
    return new;
  end if;
  select min_call_price, max_call_price into v_min, v_max
  from public.platform_settings where id = 1;
  if new.price_per_minute < coalesce(v_min, 20) or new.price_per_minute > coalesce(v_max, 70) then
    raise exception 'price_out_of_range' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_profile_price_limits() from public;

drop trigger if exists profiles_price_limits on public.profiles;
create trigger profiles_price_limits
before insert or update of price_per_minute on public.profiles
for each row execute function public.enforce_profile_price_limits();

-- Belirli bir andaki komisyon oranı; geçmiş çağrıların snapshot'ları değişmez.
create or replace function public.commission_rate_at(p_at timestamptz)
returns smallint
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rate smallint;
begin
  select rate_bps into v_rate
  from public.commission_rate_history
  where effective_from <= coalesce(p_at, now())
  order by effective_from desc
  limit 1;

  if v_rate is null then
    select commission_rate_bps into v_rate
    from public.finance_settings where id = 1;
  end if;

  return v_rate;
end;
$$;

revoke all on function public.commission_rate_at(timestamptz) from public;

-- RLS: yönetici tabloları istemciye kapalı, yalnızca güvenli fonksiyonlarla erişilir.
alter table public.admin_members enable row level security;
alter table public.admin_permissions_catalog enable row level security;
alter table public.admin_role_permissions enable row level security;
alter table public.admin_member_permissions enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.platform_settings enable row level security;
alter table public.commission_rate_history enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;

revoke all on public.admin_members from anon, authenticated;
revoke all on public.admin_permissions_catalog from anon, authenticated;
revoke all on public.admin_role_permissions from anon, authenticated;
revoke all on public.admin_member_permissions from anon, authenticated;
revoke all on public.admin_audit_log from anon, authenticated;
revoke all on public.platform_settings from anon, authenticated;
revoke all on public.commission_rate_history from anon, authenticated;
revoke all on public.support_tickets from anon, authenticated;
revoke all on public.support_ticket_messages from anon, authenticated;

grant select (user_id, role, active, mfa_required, display_name, created_at)
  on public.admin_members to authenticated;
grant select on public.admin_permissions_catalog to authenticated;
grant select on public.admin_role_permissions to authenticated;
grant select (user_id, permission, granted_at) on public.admin_member_permissions to authenticated;
grant select on public.admin_audit_log to authenticated;
grant select on public.platform_settings to authenticated;
grant select on public.commission_rate_history to authenticated;
grant select on public.support_tickets to authenticated;
grant select on public.support_ticket_messages to authenticated;

create policy admin_members_select_own
  on public.admin_members for select to authenticated
  using (user_id = (select auth.uid()));

create policy admin_permissions_catalog_select
  on public.admin_permissions_catalog for select to authenticated
  using (true);

create policy admin_role_permissions_select
  on public.admin_role_permissions for select to authenticated
  using (true);

create policy admin_member_permissions_select_own
  on public.admin_member_permissions for select to authenticated
  using (user_id = (select auth.uid()));

create policy admin_audit_log_select_permission
  on public.admin_audit_log for select to authenticated
  using (public.admin_has_permission('audit.view'));

create policy platform_settings_select_permission
  on public.platform_settings for select to authenticated
  using (public.admin_has_permission('settings.view'));

create policy commission_rate_history_select_permission
  on public.commission_rate_history for select to authenticated
  using (
    public.admin_has_permission('finance.view')
    or public.admin_has_permission('commission.manage')
  );

create policy support_tickets_select_own_or_support
  on public.support_tickets for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.admin_has_permission('support.view')
  );

create policy support_ticket_messages_select_own_or_support
  on public.support_ticket_messages for select to authenticated
  using (
    exists (
      select 1 from public.support_tickets t
      where t.id = ticket_id and t.user_id = (select auth.uid())
    )
    or public.admin_has_permission('support.view')
  );

commit;
