begin;

-- ---------------------------------------------------------------------------
-- Kayıt cihazı takibi + "sorunlu hesaplar" vaka merkezi (2026-12-27)
--
-- Bağlam: docs/signup-farm-2026-12-27.md — Ludhiana merkezli kayıt çiftliği,
-- kurulum bazlı cihaz hash'ini (AsyncStorage UUID) her kayıtta sıfırladığı için
-- `device_auto_ban_on_link` (3 aynı hash → otomatik ban) tuzağını hiç tetiklemiyor.
--
-- Bu migration:
--   1. Yeniden kurulumda değişmeyen cihaz kimliği için `user_device_stable`
--      tablosu + `report_signup_device` RPC'si. İstemci `expo-device` deviceId'sini
--      (Android: ANDROID_ID, iOS: identifierForVendor) SHA-256 ile hash'ler;
--      emulator bayrağı ve donanım bilgileri de kaydedilir.
--   2. Kayıt anındaki IP + coğrafya `user_acquisition`'a yazılır (bugüne kadar
--      hiçbir yerde tutulmuyordu; eş-IP analizi yapılamıyordu).
--   3. `disposable_email_domains` + `email_domain_is_disposable()` yardımcısı.
--   4. Kayıt kümelerini yakalayan `signup_risk_cases` / `signup_risk_accounts` ve
--      yönetici zili + push bildirimi (`notify_admins_queue_event`).
--      BAN UYGULAMAZ — yalnızca bildirir, kararı yönetici verir.
--   5. Admin RPC'leri: `admin_list_problem_accounts`, `admin_list_signup_risk_cases`,
--      `admin_dismiss_signup_risk_case`, `admin_review_signup_account`,
--      `admin_scan_signup_farms` (geriye dönük tarama).
--   6. Var olmayan `agency_code` artık `agency_code`'a yazılmaz; ham değer
--      `agency_code_reported`'da durur (3EAA70AF vakası).
--
-- Mevcut otomatik ban hattına (device_auto_ban_*) dokunulmaz.
-- report_signup_device install hash'ini user_devices'e YAZMAZ; bu, sessizce
-- hane içi 3 hesabın banlanması anlamına gelirdi.
-- ---------------------------------------------------------------------------

-- ===========================================================================
-- 1. Kayıt anı IP / coğrafya / ajans kodu kolonları
-- ===========================================================================
alter table public.user_acquisition
  add column if not exists signup_ip inet,
  add column if not exists signup_ip_source text,
  add column if not exists signup_country text,
  add column if not exists signup_region text,
  add column if not exists signup_city text,
  add column if not exists agency_code_reported text;

comment on column public.user_acquisition.signup_ip is
  'Kayit/ilk temas anindaki istemci IP adresi (request.headers).';
comment on column public.user_acquisition.agency_code_reported is
  'Istemcinin gönderdigi ajans kodu; gecersizse agency_code bos kalir, ham deger burada durur.';

create index if not exists user_acquisition_signup_country_idx
  on public.user_acquisition (signup_country, created_at desc);

-- ===========================================================================
-- 2. Kalıcı (donanım bazlı) cihaz kimliği
-- ===========================================================================
create table if not exists public.user_device_stable (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  stable_hash text not null check (stable_hash ~ '^[a-f0-9]{16,64}$'),
  install_hash text check (install_hash is null or install_hash ~ '^[a-f0-9]{16,64}$'),
  platform text,
  os_name text,
  os_version text,
  device_model text,
  device_brand text,
  device_manufacturer text,
  is_emulator boolean,
  app_version text,
  capture_channel text not null default 'app',
  signup_ip inet,
  signup_country text,
  signup_city text,
  email_domain text,
  has_avatar boolean not null default false,
  birth_date_reported boolean not null default false,
  cluster_key text,
  hardware_key text,
  signals jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, stable_hash)
);

create index if not exists user_device_stable_hash_idx
  on public.user_device_stable (stable_hash, last_seen_at desc);
create index if not exists user_device_stable_cluster_idx
  on public.user_device_stable (cluster_key, last_seen_at desc);
create index if not exists user_device_stable_hardware_idx
  on public.user_device_stable (hardware_key, first_seen_at desc);
create index if not exists user_device_stable_user_idx
  on public.user_device_stable (user_id, last_seen_at desc);

alter table public.user_device_stable enable row level security;
revoke all on table public.user_device_stable from public, anon, authenticated;

-- ===========================================================================
-- 3. Geçici (disposable) e-posta alan adları
-- ===========================================================================
create table if not exists public.disposable_email_domains (
  domain text primary key,
  note text,
  source text not null default 'manual',
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.disposable_email_domains enable row level security;
revoke all on table public.disposable_email_domains from public, anon, authenticated;

insert into public.disposable_email_domains (domain, note, source) values
  -- 2026-12-27 Ludhiana kayıt çiftliğinde ölçülen alan adları
  ('acebote.com', '2026-12-27 kayit ciftligi', 'observed'),
  ('beykoo.com', '2026-12-27 kayit ciftligi', 'observed'),
  ('getslabel.com', '2026-12-27 kayit ciftligi', 'observed'),
  ('indoroot.com', '2026-12-27 kayit ciftligi', 'observed'),
  ('obcma.com', '2026-12-27 kayit ciftligi', 'observed'),
  -- bilinen geçici posta servisleri
  ('mailinator.com', 'acik tempmail', 'catalog'),
  ('tempmail.com', 'acik tempmail', 'catalog'),
  ('temp-mail.org', 'acik tempmail', 'catalog'),
  ('10minutemail.com', 'acik tempmail', 'catalog'),
  ('20minutemail.com', 'acik tempmail', 'catalog'),
  ('guerrillamail.com', 'acik tempmail', 'catalog'),
  ('guerrillamail.info', 'acik tempmail', 'catalog'),
  ('grr.la', 'acik tempmail', 'catalog'),
  ('yopmail.com', 'acik tempmail', 'catalog'),
  ('trashmail.com', 'acik tempmail', 'catalog'),
  ('trashmail.net', 'acik tempmail', 'catalog'),
  ('trashmail.de', 'acik tempmail', 'catalog'),
  ('sharklasers.com', 'acik tempmail', 'catalog'),
  ('getnada.com', 'acik tempmail', 'catalog'),
  ('nadaone.com', 'acik tempmail', 'catalog'),
  ('mail.tm', 'acik tempmail', 'catalog'),
  ('tempr.email', 'acik tempmail', 'catalog'),
  ('discard.email', 'acik tempmail', 'catalog'),
  ('discardmail.com', 'acik tempmail', 'catalog'),
  ('maildrop.cc', 'acik tempmail', 'catalog'),
  ('mohmal.com', 'acik tempmail', 'catalog'),
  ('emailondeck.com', 'acik tempmail', 'catalog'),
  ('moakt.com', 'acik tempmail', 'catalog'),
  ('dispostable.com', 'acik tempmail', 'catalog'),
  ('fakeinbox.com', 'acik tempmail', 'catalog'),
  ('mailnesia.com', 'acik tempmail', 'catalog'),
  ('spamgourmet.com', 'acik tempmail', 'catalog'),
  ('mvrht.com', 'acik tempmail', 'catalog'),
  ('mailfence.com', 'acik tempmail', 'catalog'),
  ('email-temp.com', 'acik tempmail', 'catalog'),
  ('tempail.com', 'acik tempmail', 'catalog'),
  ('tempmailo.com', 'acik tempmail', 'catalog'),
  ('tempemail.net', 'acik tempmail', 'catalog'),
  ('throwawaymail.com', 'acik tempmail', 'catalog'),
  ('spam4.me', 'acik tempmail', 'catalog'),
  ('byom.de', 'acik tempmail', 'catalog'),
  ('luxusmail.org', 'acik tempmail', 'catalog'),
  ('luxusmail.uk', 'acik tempmail', 'catalog'),
  ('tmail.ws', 'acik tempmail', 'catalog'),
  ('tmails.net', 'acik tempmail', 'catalog'),
  ('harakirimail.com', 'acik tempmail', 'catalog'),
  ('inboxbear.com', 'acik tempmail', 'catalog'),
  ('mailrinx.com', 'acik tempmail', 'catalog'),
  ('mailexo.com', 'acik tempmail', 'catalog'),
  ('suteke.com', 'kisa omurlu alan adi ailesi', 'catalog'),
  ('zaxmall.com', 'kisa omurlu alan adi ailesi', 'catalog'),
  ('mirely.com', 'kisa omurlu alan adi ailesi', 'catalog'),
  ('gdcmail.com', 'kisa omurlu alan adi ailesi', 'catalog'),
  ('qontop.com', 'kisa omurlu alan adi ailesi', 'catalog')
on conflict (domain) do nothing;

create or replace function public.email_domain_of(p_email text)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select lower(nullif(btrim(split_part(coalesce(p_email, ''), '@', 2)), ''));
$$;

create or replace function public.email_domain_is_disposable(p_email text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.disposable_email_domains d
    where d.enabled
      and (
        public.email_domain_of(p_email) = d.domain
        or public.email_domain_of(p_email) like '%.' || d.domain
      )
  );
$$;

revoke all on function public.email_domain_of(text) from public;
grant execute on function public.email_domain_of(text) to service_role, authenticated;
revoke all on function public.email_domain_is_disposable(text) from public;
grant execute on function public.email_domain_is_disposable(text) to service_role, authenticated;

-- ===========================================================================
-- 4. İstek IP yardımcıları
-- ===========================================================================
create or replace function public.request_client_ip()
returns inet
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_h jsonb;
  v_ip text;
begin
  v_h := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  v_ip := nullif(btrim(split_part(coalesce(v_h ->> 'x-forwarded-for', ''), ',', 1)), '');
  if v_ip is null then
    v_ip := nullif(btrim(coalesce(v_h ->> 'cf-connecting-ip', '')), '');
  end if;
  if v_ip is null then
    v_ip := nullif(btrim(split_part(coalesce(v_h ->> 'x-original-forwarded-for', ''), ',', 1)), '');
  end if;
  if v_ip is null then
    v_ip := nullif(btrim(coalesce(v_h ->> 'x-real-ip', '')), '');
  end if;
  if v_ip is null then
    return null;
  end if;
  begin
    return trim(v_ip)::inet;
  exception when others then
    return null;
  end;
end;
$$;

create or replace function public.request_client_ip_source()
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_h jsonb;
begin
  v_h := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  if nullif(btrim(split_part(coalesce(v_h ->> 'x-forwarded-for', ''), ',', 1)), '') is not null then
    return 'x-forwarded-for';
  end if;
  if nullif(btrim(coalesce(v_h ->> 'cf-connecting-ip', '')), '') is not null then
    return 'cf-connecting-ip';
  end if;
  if nullif(btrim(coalesce(v_h ->> 'x-real-ip', '')), '') is not null then
    return 'x-real-ip';
  end if;
  return 'none';
end;
$$;

revoke all on function public.request_client_ip() from public;
grant execute on function public.request_client_ip() to service_role, authenticated;
revoke all on function public.request_client_ip_source() from public;
grant execute on function public.request_client_ip_source() to service_role, authenticated;

-- ===========================================================================
-- 5. Ajans kodu doğrulama
-- ===========================================================================
create or replace function public.agency_code_is_valid(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.agency_referral_codes c
    where c.code = upper(btrim(coalesce(p_code, '')))
      and coalesce(c.status, 'active') = 'active'
  );
$$;

revoke all on function public.agency_code_is_valid(text) from public;
grant execute on function public.agency_code_is_valid(text) to service_role, authenticated;

-- ===========================================================================
-- 6. Sorunlu hesap vakaları
-- ===========================================================================
create table if not exists public.signup_risk_cases (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'stable_device_multi_account',
    'hardware_cluster',
    'disposable_wave',
    'emulator_signup',
    'signup_farm'
  )),
  cluster_key text not null,
  device_model text,
  os_version text,
  country text,
  city text,
  email_domains text[] not null default '{}',
  stable_hash text,
  account_count integer not null default 0,
  flagged_count integer not null default 0,
  score integer not null default 0,
  reasons text[] not null default '{}',
  window_start timestamptz,
  window_end timestamptz,
  status text not null default 'open' check (status in ('open', 'reviewing', 'dismissed', 'banned')),
  sample_usernames text[] not null default '{}',
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  notified_at timestamptz,
  dismissed_at timestamptz,
  dismissed_by uuid,
  dismiss_reason text
);

create unique index if not exists signup_risk_cases_open_uidx
  on public.signup_risk_cases (kind, cluster_key)
  where status <> 'dismissed';

create index if not exists signup_risk_cases_status_idx
  on public.signup_risk_cases (status, last_seen_at desc);

create table if not exists public.signup_risk_accounts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.signup_risk_cases (id) on delete cascade,
  user_id uuid not null,
  username text,
  email text,
  email_domain text,
  score integer not null default 0,
  reasons text[] not null default '{}',
  device_model text,
  stable_hash text,
  signup_ip inet,
  country text,
  city text,
  status text not null default 'flagged' check (status in ('flagged', 'watching', 'cleared', 'banned')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  acted_at timestamptz,
  acted_by uuid,
  unique (case_id, user_id)
);

create index if not exists signup_risk_accounts_case_idx
  on public.signup_risk_accounts (case_id, score desc);
create index if not exists signup_risk_accounts_user_idx
  on public.signup_risk_accounts (user_id, created_at desc);

alter table public.signup_risk_cases enable row level security;
alter table public.signup_risk_accounts enable row level security;
revoke all on table public.signup_risk_cases from public, anon, authenticated;
revoke all on table public.signup_risk_accounts from public, anon, authenticated;

comment on table public.signup_risk_cases is
  'Yoneticiciye bildirilen sorunlu kayit kumeleri; otomatik ban icermez.';

-- ===========================================================================
-- 7. Tek hesap risk skoru
-- ===========================================================================
create or replace function public.signup_account_risk_score(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
  v_meta jsonb;
  v_status text;
  v_created timestamptz;
  v_has_avatar boolean := false;
  v_country text;
  v_city text;
  v_model text;
  v_os text;
  v_emulator boolean := false;
  v_stable_accounts integer := 0;
  v_sessions integer := 0;
  v_score integer := 0;
  v_reasons text[] := '{}';
begin
  select u.email,
         coalesce(u.raw_user_meta_data, '{}'::jsonb),
         pp.status,
         u.created_at
    into v_email, v_meta, v_status, v_created
    from auth.users u
    left join public.profiles_private pp on pp.user_id = u.id
   where u.id = p_user_id;

  if not found then
    return jsonb_build_object('score', 0, 'reasons', '{}', 'unknown_user', true);
  end if;

  select exists (
    select 1 from public.profiles pr
     where pr.id = p_user_id and coalesce(btrim(pr.avatar_url), '') <> ''
  ) into v_has_avatar;

  select vs.country, vs.city, vs.device_model, vs.os_version
    into v_country, v_city, v_model, v_os
    from public.visitor_sessions vs
   where vs.user_id = p_user_id
   order by vs.last_seen_at desc
   limit 1;

  select coalesce(max(n.cnt), 0), bool_or(coalesce(s.is_emulator, false))
    into v_stable_accounts, v_emulator
    from public.user_device_stable s
    left join lateral (
      select count(distinct s2.user_id) cnt
        from public.user_device_stable s2
       where s2.stable_hash = s.stable_hash
    ) n on true
   where s.user_id = p_user_id;

  if v_emulator is null then v_emulator := false; end if;

  if public.email_domain_is_disposable(v_email) then
    v_score := v_score + 30;
    v_reasons := array_append(v_reasons, 'gecici-posta');
  end if;

  if coalesce(v_meta ? 'birth_date', false) then
    v_score := v_score + 20;
    v_reasons := array_append(v_reasons, 'dogum-gunu-metadata');
  end if;

  if not v_has_avatar and (v_created is null or v_created < now() - interval '24 hours') then
    v_score := v_score + 8;
    v_reasons := array_append(v_reasons, 'avatar-yok');
  end if;

  if v_emulator then
    v_score := v_score + 35;
    v_reasons := array_append(v_reasons, 'emulator');
  end if;

  if v_stable_accounts >= 2 then
    v_score := v_score + 40;
    v_reasons := array_append(v_reasons, 'ayni-cihaz-cok-hesap');
  end if;

  if exists (
    select 1
    from public.user_acquisition ua
    where ua.user_id = p_user_id
      and coalesce(btrim(ua.agency_code_reported), '') <> ''
      and coalesce(btrim(ua.agency_code), '') = ''
  ) then
    v_score := v_score + 15;
    v_reasons := array_append(v_reasons, 'gecersiz-ajans-kodu');
  end if;

  select count(*)::int into v_sessions
    from public.visitor_sessions vs
   where vs.user_id = p_user_id;

  if coalesce(v_sessions, 0) = 0 then
    v_score := v_score + 15;
    v_reasons := array_append(v_reasons, 'oturum-kaydi-yok');
  end if;

  return jsonb_build_object(
    'score', least(v_score, 100),
    'reasons', v_reasons,
    'email_domain', public.email_domain_of(v_email),
    'country', v_country,
    'city', v_city,
    'device_model', v_model,
    'os_version', v_os,
    'is_emulator', v_emulator,
    'stable_device_accounts', v_stable_accounts,
    'has_avatar', v_has_avatar,
    'account_status', v_status,
    'session_count', coalesce(v_sessions, 0)
  );
end;
$$;

revoke all on function public.signup_account_risk_score(uuid) from public;
grant execute on function public.signup_account_risk_score(uuid) to service_role;

-- ===========================================================================
-- 8. Vaka derleme: küme tespiti + yönetici bildirimi
-- ===========================================================================
create or replace function public.signup_risk_upsert_case(
  p_kind text,
  p_cluster_key text,
  p_device_model text,
  p_os_version text,
  p_country text,
  p_city text,
  p_stable_hash text,
  p_email_domains text[],
  p_user_ids uuid[],
  p_score integer,
  p_reasons text[]
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_case uuid;
  v_prev_notify timestamptz;
  v_prev_score integer := 0;
  v_incoming integer := coalesce(array_length(p_user_ids, 1), 0);
  v_count integer := 0;
  v_first timestamptz;
  v_last timestamptz;
  v_names text[];
  v_body_tr text;
  v_body_en text;
  v_sample uuid;
begin
  if p_cluster_key is null or v_incoming = 0 then
    return null;
  end if;

  -- Yönetici, resmî hesap ve şirket içi test hesapları vakalara girmez
  -- (otomatik ban hattındaki koruma burada da geçerli).
  p_user_ids := (
    select array_agg(distinct x.id)
      from unnest(p_user_ids) x(id)
      left join auth.users au on au.id = x.id
     where x.id is not null
       and not exists (select 1 from public.admin_members am where am.user_id = x.id)
       and not exists (select 1 from public.official_accounts oa where oa.user_id = x.id)
       and lower(coalesce(split_part(coalesce(au.email, ''), '@', 2), '')) <> 'litxtech.com'
  );
  v_incoming := coalesce(array_length(p_user_ids, 1), 0);
  if v_incoming = 0 then
    return null;
  end if;

  select min(u.created_at), max(u.created_at)
    into v_first, v_last
    from auth.users u
   where u.id = any (p_user_ids);

  select array_agg(distinct coalesce(p.username, left(u.id::text, 8)))
    into v_names
    from unnest(p_user_ids) x(id)
    join auth.users u on u.id = x.id
    left join public.profiles p on p.id = u.id;

  select c.id, c.notified_at, c.score
    into v_case, v_prev_notify, v_prev_score
    from public.signup_risk_cases c
   where c.kind = p_kind and c.cluster_key = p_cluster_key and c.status <> 'dismissed'
   order by c.created_at desc
   limit 1;

  if v_case is null then
    insert into public.signup_risk_cases as c (
      kind, cluster_key, device_model, os_version, country, city, stable_hash,
      email_domains, score, reasons, window_start, window_end,
      first_seen_at, last_seen_at
    )
    values (
      p_kind,
      left(p_cluster_key, 120),
      left(nullif(btrim(coalesce(p_device_model, '')), ''), 80),
      left(nullif(btrim(coalesce(p_os_version, '')), ''), 40),
      upper(left(nullif(btrim(coalesce(p_country, '')), ''), 4)),
      left(nullif(btrim(coalesce(p_city, '')), ''), 80),
      left(nullif(p_stable_hash, ''), 64),
      coalesce(p_email_domains, '{}'),
      greatest(0, least(coalesce(p_score, 0), 100)),
      coalesce(p_reasons, '{}'),
      v_first, v_last,
      v_first, v_last
    )
    returning c.id into v_case;
  else
    update public.signup_risk_cases as c
       set score = greatest(c.score, greatest(0, least(coalesce(p_score, 0), 100))),
           reasons = (
             select coalesce(array_agg(distinct r), '{}')
               from unnest(c.reasons || coalesce(p_reasons, '{}')) x(r)
              where coalesce(r, '') <> ''
           ),
           email_domains = (
             select coalesce(array_agg(distinct r), '{}')
               from unnest(c.email_domains || coalesce(p_email_domains, '{}')) x(r)
              where coalesce(r, '') <> ''
           ),
           sample_usernames = coalesce(v_names, c.sample_usernames),
           window_start = least(c.window_start, v_first),
           window_end = greatest(c.window_end, v_last),
           device_model = coalesce(c.device_model, left(nullif(btrim(coalesce(p_device_model, '')), ''), 80)),
           city = coalesce(c.city, left(nullif(btrim(coalesce(p_city, '')), ''), 80)),
           country = coalesce(c.country, upper(left(nullif(btrim(coalesce(p_country, '')), ''), 4))),
           stable_hash = coalesce(c.stable_hash, left(nullif(p_stable_hash, ''), 64)),
           last_seen_at = now(),
           updated_at = now(),
           status = case when c.status = 'banned' then c.status else 'open' end
     where c.id = v_case;
  end if;

  insert into public.signup_risk_accounts as a (
    case_id, user_id, username, email, email_domain, score, reasons,
    device_model, stable_hash, signup_ip, country, city
  )
  select v_case,
         x.id,
         p.username,
         u.email,
         public.email_domain_of(u.email),
         greatest(0, least(coalesce(p_score, 0), 100)),
         coalesce(p_reasons, '{}'),
         left(nullif(btrim(coalesce(p_device_model, '')), ''), 80),
         left(nullif(p_stable_hash, ''), 64),
         ua.signup_ip,
         coalesce(ua.signup_country, upper(left(nullif(btrim(coalesce(p_country, '')), ''), 4))),
         coalesce(ua.signup_city, nullif(btrim(coalesce(p_city, '')), ''))
    from unnest(p_user_ids) x(id)
    join auth.users u on u.id = x.id
    left join public.profiles p on p.id = u.id
    left join public.user_acquisition ua on ua.user_id = u.id
  on conflict (case_id, user_id) do update
    set score = greatest(a.score, excluded.score),
        reasons = (
          select coalesce(array_agg(distinct r), '{}')
            from unnest(a.reasons || excluded.reasons) y(r)
           where coalesce(r, '') <> ''
        ),
        username = excluded.username,
        email = excluded.email,
        email_domain = excluded.email_domain,
        device_model = coalesce(excluded.device_model, a.device_model),
        stable_hash = coalesce(a.stable_hash, excluded.stable_hash),
        signup_ip = coalesce(a.signup_ip, excluded.signup_ip),
        country = coalesce(a.country, excluded.country),
        city = coalesce(a.city, excluded.city),
        updated_at = now();

  update public.signup_risk_cases as c
     set account_count = (
           select count(distinct a.user_id)::int
             from public.signup_risk_accounts a
            where a.case_id = v_case and a.status <> 'cleared'
         ),
         flagged_count = (
           select count(distinct a.user_id)::int
             from public.signup_risk_accounts a
            where a.case_id = v_case and a.status in ('flagged', 'watching')
         ),
         sample_usernames = coalesce(v_names, c.sample_usernames)
   where c.id = v_case
   returning c.account_count into v_count;

  -- Bildirim gürültüsü: yalnız 3+ hesapta ve aynı vaka için en az 6 saatte bir.
  if v_count >= 3 and coalesce(v_prev_score, 0) < greatest(v_count * 10, coalesce(p_score, 0))
     and (v_prev_notify is null or v_prev_notify < now() - interval '6 hours') then
    select a.user_id into v_sample
      from public.signup_risk_accounts a
     where a.case_id = v_case
     order by a.score desc, a.created_at desc
     limit 1;

    v_body_tr := v_count || ' hesap aynı kayıt kümesinde şüpheli görünüyor'
      || (case when coalesce(p_city, '') <> '' then ' · ' || p_city else '' end)
      || (case when coalesce(p_device_model, '') <> '' then ' · ' || p_device_model else '' end)
      || '. İncelemek için Sorunlu Hesaplar ekranını aç.';
    v_body_en := v_count || ' accounts look suspicious in one signup cluster'
      || (case when coalesce(p_city, '') <> '' then ' · ' || p_city else '' end)
      || (case when coalesce(p_device_model, '') <> '' then ' · ' || p_device_model else '' end)
      || '. Open Problem Accounts to review.';

    begin
      perform public.notify_admins_queue_event(
        'signup_problem_accounts',
        'users.view',
        'Sorunlu hesaplar: kayıt kümesi',
        'Problem accounts: signup cluster',
        v_body_tr,
        v_body_en,
        '/admin/problem-accounts?case=' || v_case::text,
        'signup_risk_case',
        v_case,
        v_sample,
        jsonb_build_object(
          'case_id', v_case,
          'kind', p_kind,
          'account_count', v_count,
          'usernames', to_jsonb(coalesce(v_names, '{}')),
          'city', coalesce(p_city, ''),
          'device_model', coalesce(p_device_model, '')
        )
      );
      update public.signup_risk_cases set notified_at = now() where id = v_case;
    exception when others then
      raise warning 'signup_risk_upsert_case notify failed: %', sqlerrm;
    end;
  end if;

  return v_case;
end;
$$;

revoke all on function public.signup_risk_upsert_case(text, text, text, text, text, text, text, text[], uuid[], integer, text[]) from public;
grant execute on function public.signup_risk_upsert_case(text, text, text, text, text, text, text, text[], uuid[], integer, text[]) to service_role;

-- ===========================================================================
-- 9. İstemci kaydı: kayıt cihazı bildirimi
-- ===========================================================================
create or replace function public.report_signup_device(
  p_stable_hash text,
  p_install_hash text default null,
  p_platform text default null,
  p_os_name text default null,
  p_os_version text default null,
  p_device_model text default null,
  p_device_brand text default null,
  p_device_manufacturer text default null,
  p_is_emulator boolean default null,
  p_app_version text default null,
  p_capture_channel text default 'app',
  p_signals jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_stable text := lower(btrim(coalesce(p_stable_hash, '')));
  v_install text := lower(btrim(coalesce(p_install_hash, '')));
  v_email text;
  v_birth boolean := false;
  v_avatar boolean := false;
  v_ip inet;
  v_ip_src text;
  v_country text;
  v_city text;
  v_model text;
  v_os text;
  v_emulator boolean;
  v_channel text;
  v_domain text;
  v_hardware text;
  v_stable_accounts integer := 0;
  v_peers uuid[];
  v_case uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_stable !~ '^[a-f0-9]{16,64}$' then
    raise exception 'invalid_device' using errcode = '22023';
  end if;
  if v_install !~ '^[a-f0-9]{16,64}$' then
    v_install := null;
  end if;

  v_channel := lower(left(nullif(btrim(coalesce(p_capture_channel, 'app')), ''), 20));
  if v_channel not in ('app', 'web') then
    v_channel := 'app';
  end if;

  select u.email,
         coalesce(u.raw_user_meta_data ? 'birth_date', false)
    into v_email, v_birth
    from auth.users u
   where u.id = v_uid;

  v_emulator := coalesce(
    p_is_emulator,
    case when coalesce(p_signals, '{}'::jsonb) ? 'is_emulator'
         then lower(coalesce(p_signals ->> 'is_emulator', '')) in ('true', '1', 'yes')
         else null end
  );

  select exists (
    select 1 from public.profiles pr
     where pr.id = v_uid and coalesce(btrim(pr.avatar_url), '') <> ''
  ) into v_avatar;

  v_ip := public.request_client_ip();
  v_ip_src := public.request_client_ip_source();

  v_country := upper(left(nullif(btrim(coalesce(p_signals ->> 'country', '')), ''), 4));
  v_city := nullif(btrim(coalesce(p_signals ->> 'city', '')), '');
  if v_country is null or v_city is null then
    select vs.country, vs.city
      into v_country, v_city
      from public.visitor_sessions vs
     where vs.user_id = v_uid
     order by vs.last_seen_at desc
     limit 1;
  end if;

  v_model := left(nullif(btrim(coalesce(p_device_model, '')), ''), 80);
  v_os := left(nullif(btrim(coalesce(p_os_version, '')), ''), 40);
  v_hardware := md5(concat_ws('|', coalesce(v_model, ''), coalesce(v_os, ''), coalesce(v_country, ''), coalesce(v_city, '')));

  insert into public.user_device_stable as s (
    user_id, stable_hash, install_hash, platform, os_name, os_version,
    device_model, device_brand, device_manufacturer, is_emulator, app_version,
    capture_channel, signup_ip, signup_country, signup_city, email_domain,
    has_avatar, birth_date_reported, cluster_key, hardware_key, signals
  )
  values (
    v_uid, v_stable, v_install,
    lower(left(nullif(btrim(coalesce(p_platform, '')), ''), 20)),
    left(nullif(btrim(coalesce(p_os_name, '')), ''), 40),
    v_os, v_model,
    left(nullif(btrim(coalesce(p_device_brand, '')), ''), 60),
    left(nullif(btrim(coalesce(p_device_manufacturer, '')), ''), 60),
    v_emulator,
    left(nullif(btrim(coalesce(p_app_version, '')), ''), 20),
    v_channel, v_ip, v_country, v_city,
    public.email_domain_of(v_email),
    v_avatar, v_birth,
    'stable:' || v_stable, v_hardware,
    coalesce(nullif(p_signals, 'null'::jsonb), '{}'::jsonb)
  )
  on conflict (user_id, stable_hash) do update
    set install_hash = coalesce(excluded.install_hash, s.install_hash),
        platform = coalesce(s.platform, excluded.platform),
        os_name = coalesce(excluded.os_name, s.os_name),
        os_version = coalesce(excluded.os_version, s.os_version),
        device_model = coalesce(excluded.device_model, s.device_model),
        device_brand = coalesce(excluded.device_brand, s.device_brand),
        device_manufacturer = coalesce(excluded.device_manufacturer, s.device_manufacturer),
        is_emulator = coalesce(excluded.is_emulator, s.is_emulator),
        app_version = coalesce(excluded.app_version, s.app_version),
        signup_ip = coalesce(s.signup_ip, excluded.signup_ip),
        signup_country = coalesce(s.signup_country, excluded.signup_country),
        signup_city = coalesce(s.signup_city, excluded.signup_city),
        email_domain = coalesce(s.email_domain, excluded.email_domain),
        has_avatar = excluded.has_avatar,
        birth_date_reported = excluded.birth_date_reported,
        hardware_key = excluded.hardware_key,
        signals = coalesce(s.signals, '{}'::jsonb) || coalesce(excluded.signals, '{}'::jsonb),
        last_seen_at = now();

  -- Kayıt satırına IP/coğrafya işlenir (yalnızca henüz boşsa; ilk temas korunur).
  update public.user_acquisition as ua
     set signup_ip = coalesce(ua.signup_ip, v_ip),
         signup_ip_source = coalesce(ua.signup_ip_source, v_ip_src),
         signup_country = coalesce(ua.signup_country, v_country),
         signup_city = coalesce(ua.signup_city, v_city),
         updated_at = now()
   where ua.user_id = v_uid
     and (ua.signup_ip is null or ua.signup_country is null or ua.signup_city is null);

  -- A) Aynı kalıcı cihazda birden fazla hesap.
  select count(distinct s2.user_id)::int,
         array_agg(distinct s2.user_id)
    into v_stable_accounts, v_peers
    from public.user_device_stable s2
   where s2.stable_hash = v_stable;

  if coalesce(v_stable_accounts, 0) >= 2 then
    begin
      v_case := public.signup_risk_upsert_case(
        'stable_device_multi_account',
        'stable:' || v_stable,
        v_model, v_os, v_country, v_city, v_stable,
        array[public.email_domain_of(v_email)],
        v_peers,
        least(45 + 15 * (v_stable_accounts - 2), 100),
        array['ayni-kalici-cihaz', 'kalici-cihaz-hesap:' || v_stable_accounts::text]
      );
    exception when others then
      raise warning 'report_signup_device stable case failed: %', sqlerrm;
    end;
  end if;

  -- B) Emulatörde kayıt.
  if coalesce(v_emulator, false) then
    begin
      v_case := public.signup_risk_upsert_case(
        'emulator_signup',
        'emu:' || coalesce(v_country, '?') || ':' || coalesce(v_model, '?'),
        v_model, v_os, v_country, v_city, v_stable,
        array[public.email_domain_of(v_email)],
        v_peers,
        70,
        array['emulator', 'kayit-cihazi']
      );
    exception when others then
      raise warning 'report_signup_device emulator case failed: %', sqlerrm;
    end;
  end if;

  -- C) Donanım kümesi: aynı model+OS+şehir, son 60 dakikada 3+ kalıcı cihaz kaydı.
  if coalesce(v_model, '') <> '' and coalesce(v_city, '') <> '' then
    select array_agg(distinct s4.user_id)
      into v_peers
      from public.user_device_stable s4
     where s4.hardware_key = v_hardware
       and s4.first_seen_at > now() - interval '60 minutes';

    if coalesce(array_length(v_peers, 1), 0) >= 3 then
      begin
        v_case := public.signup_risk_upsert_case(
          'hardware_cluster',
          'hw:' || v_hardware,
          v_model, v_os, v_country, v_city, null,
          coalesce((select array_agg(distinct public.email_domain_of(u2.email))
                     from unnest(v_peers) x(id)
                     join auth.users u2 on u2.id = x.id), '{}'),
          v_peers,
          65,
          array['donanim-kumesi', '60-dk-3-kayit']
        );
      exception when others then
        raise warning 'report_signup_device hardware case failed: %', sqlerrm;
      end;
    end if;
  end if;

  -- D) Geçici domain dalgası.
  v_domain := public.email_domain_of(v_email);
  if v_domain is not null and public.email_domain_is_disposable(v_email) then
    select array_agg(distinct s5.user_id)
      into v_peers
      from public.user_device_stable s5
     where s5.email_domain = v_domain
       and s5.first_seen_at > now() - interval '60 minutes';

    if coalesce(array_length(v_peers, 1), 0) >= 2 then
      begin
        perform public.signup_risk_upsert_case(
          'disposable_wave',
          'dom:' || v_domain,
          v_model, v_os, v_country, v_city, v_stable,
          array[v_domain],
          v_peers,
          75,
          array['gecici-posta-dalgasi']
        );
      exception when others then
        raise warning 'report_signup_device wave case failed: %', sqlerrm;
      end;
    end if;
  end if;

  return jsonb_build_object(
    'recorded', true,
    'stable_accounts', coalesce(v_stable_accounts, 1),
    'signup_ip', v_ip,
    'ip_source', v_ip_src,
    'country', v_country,
    'city', v_city,
    'case_id', v_case
  );
end;
$$;

revoke all on function public.report_signup_device(text, text, text, text, text, text, text, text, boolean, text, text, jsonb) from public;
grant execute on function public.report_signup_device(text, text, text, text, text, text, text, text, boolean, text, text, jsonb) to authenticated;

-- ===========================================================================
-- 10. Ajans kodu doğrulama: istemci RPC + auth metadata tetikleyicisi
-- ===========================================================================
create or replace function public.record_user_acquisition(
  p_landing_path text default null,
  p_referrer text default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_utm_content text default null,
  p_utm_term text default null,
  p_agency_code text default null,
  p_invite_code text default null,
  p_install_referrer text default null,
  p_platform text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_host text := left(nullif(btrim(coalesce(p_referrer, '')), ''), 500);
  v_cls jsonb;
  v_code text := upper(left(nullif(btrim(coalesce(p_agency_code, '')), ''), 24));
  v_valid text;
  v_ip inet := public.request_client_ip();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  v_cls := public.acquisition_classify(
    v_host,
    nullif(btrim(coalesce(p_utm_source, '')), ''),
    nullif(btrim(coalesce(p_utm_medium, '')), '')
  );

  if v_code is not null and public.agency_code_is_valid(v_code) then
    v_valid := v_code;
  end if;

  insert into public.user_acquisition as a (
    user_id, landing_path, referrer, referrer_host,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    agency_code, agency_code_reported, invite_code, install_referrer, platform,
    channel, sub_channel, captured_via, signup_ip, signup_ip_source,
    created_at, updated_at
  )
  values (
    v_uid,
    left(nullif(btrim(coalesce(p_landing_path, '')), ''), 200),
    v_host,
    left(v_cls->>'referrer_host', 120),
    left(nullif(btrim(coalesce(p_utm_source, '')), ''), 60),
    left(nullif(btrim(coalesce(p_utm_medium, '')), ''), 60),
    left(nullif(btrim(coalesce(p_utm_campaign, '')), ''), 120),
    left(nullif(btrim(coalesce(p_utm_content, '')), ''), 120),
    left(nullif(btrim(coalesce(p_utm_term, '')), ''), 120),
    v_valid,
    v_code,
    upper(left(nullif(btrim(coalesce(p_invite_code, '')), ''), 24)),
    left(nullif(btrim(coalesce(p_install_referrer, '')), ''), 1000),
    lower(left(nullif(btrim(coalesce(p_platform, '')), ''), 20)),
    coalesce(v_cls->>'channel', 'unknown'),
    nullif(v_cls->>'sub_channel', ''),
    'client_rpc',
    v_ip,
    public.request_client_ip_source(),
    now(),
    now()
  )
  on conflict (user_id) do update
    set landing_path     = coalesce(a.landing_path, excluded.landing_path),
        referrer         = coalesce(a.referrer, excluded.referrer),
        referrer_host    = coalesce(a.referrer_host, excluded.referrer_host),
        utm_source       = coalesce(a.utm_source, excluded.utm_source),
        utm_medium       = coalesce(a.utm_medium, excluded.utm_medium),
        utm_campaign     = coalesce(a.utm_campaign, excluded.utm_campaign),
        utm_content      = coalesce(a.utm_content, excluded.utm_content),
        utm_term         = coalesce(a.utm_term, excluded.utm_term),
        agency_code      = coalesce(a.agency_code, excluded.agency_code),
        agency_code_reported = coalesce(excluded.agency_code_reported, a.agency_code_reported),
        invite_code      = coalesce(a.invite_code, excluded.invite_code),
        install_referrer = coalesce(excluded.install_referrer, a.install_referrer),
        platform         = coalesce(a.platform, excluded.platform),
        channel          = case when a.channel in ('unknown', 'direct')
                                then excluded.channel else a.channel end,
        sub_channel      = case when a.channel in ('unknown', 'direct')
                                then excluded.sub_channel else a.sub_channel end,
        captured_via     = a.captured_via || '+' || excluded.captured_via,
        signup_ip        = coalesce(a.signup_ip, excluded.signup_ip),
        signup_ip_source = coalesce(a.signup_ip_source, excluded.signup_ip_source),
        updated_at       = now();

  return jsonb_build_object(
    'user_id', v_uid,
    'channel', (select channel from public.user_acquisition where user_id = v_uid),
    'agency_code_valid', v_valid is not null
  );
end;
$$;

create or replace function public.capture_acquisition_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_host text;
  v_cls  jsonb;
  v_code text := upper(left(nullif(btrim(coalesce(v_meta->>'agency_code', '')), ''), 24));
  v_valid text;
begin
  if public.account_is_agency_identity(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  if public.account_is_agency_personal_subaccount(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  v_host := nullif(btrim(coalesce(v_meta->>'referrer', '')), '');
  v_cls  := public.acquisition_classify(
    v_host,
    nullif(btrim(coalesce(v_meta->>'utm_source', '')), ''),
    nullif(btrim(coalesce(v_meta->>'utm_medium', '')), '')
  );

  if v_code is not null and public.agency_code_is_valid(v_code) then
    v_valid := v_code;
  end if;

  insert into public.user_acquisition as a (
    user_id, landing_path, referrer, referrer_host,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    agency_code, agency_code_reported, invite_code, install_referrer, platform,
    signup_provider, channel, sub_channel, captured_via, created_at, updated_at
  )
  values (
    new.id,
    left(nullif(btrim(coalesce(v_meta->>'landing_path', '')), ''), 200),
    left(v_host, 500),
    left(v_cls->>'referrer_host', 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_source', '')), ''), 60),
    left(nullif(btrim(coalesce(v_meta->>'utm_medium', '')), ''), 60),
    left(nullif(btrim(coalesce(v_meta->>'utm_campaign', '')), ''), 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_content', '')), ''), 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_term', '')), ''), 120),
    v_valid,
    v_code,
    upper(left(nullif(btrim(coalesce(v_meta->>'invite_code', '')), ''), 24)),
    left(nullif(btrim(coalesce(v_meta->>'install_referrer', '')), ''), 1000),
    lower(left(nullif(btrim(coalesce(v_meta->>'platform', '')), ''), 20)),
    nullif(btrim(coalesce(new.raw_app_meta_data->>'provider', '')), ''),
    coalesce(v_cls->>'channel', 'unknown'),
    nullif(v_cls->>'sub_channel', ''),
    'auth_metadata',
    now(),
    now()
  )
  on conflict (user_id) do update
    set agency_code = coalesce(a.agency_code, excluded.agency_code),
        agency_code_reported = coalesce(excluded.agency_code_reported, a.agency_code_reported),
        updated_at = now();

  return new;
end;
$$;

-- ===========================================================================
-- 11. Yönetici RPC'leri
-- ===========================================================================
create or replace function public.admin_list_problem_accounts(
  p_scope text default 'open',
  p_search text default null,
  p_min_score integer default 0,
  p_limit integer default 60,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_rows jsonb;
  v_total integer;
  v_q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.admin_require('users.view');

  with acc as (
    select a.user_id, a.score, a.reasons, a.case_id, a.updated_at, a.created_at,
           a.email, a.email_domain, a.device_model, a.stable_hash,
           a.signup_ip::text as signup_ip, a.country, a.city, a.status
      from public.signup_risk_accounts a
      join public.signup_risk_cases c on c.id = a.case_id
     where (
             p_scope is null
             or p_scope = 'all'
             or (p_scope = 'open' and c.status in ('open', 'reviewing'))
             or c.status = p_scope
           )
       and a.status <> 'cleared'
       and a.score >= coalesce(p_min_score, 0)
       and (
         v_q = ''
         or position(v_q in coalesce(a.username, '')) > 0
         or position(v_q in coalesce(a.email, '')) > 0
         or position(v_q in coalesce(a.city, '')) > 0
         or position(v_q in coalesce(a.device_model, '')) > 0
       )
  ),
  grp as (
    select user_id,
           max(score) as score,
           max(updated_at) as updated_at,
           min(created_at) as created_at,
           array_agg(distinct case_id) as case_ids,
           max(email) as email,
           max(email_domain) as email_domain,
           max(device_model) as device_model,
           max(stable_hash) as stable_hash,
           max(signup_ip) as signup_ip,
           max(country) as country,
           max(city) as city,
           max(status) as status
      from acc
     group by user_id
  ),
  rsn as (
    select user_id, array_agg(distinct r) as reasons
      from (
        select g.user_id, unnest(g.reasons) as r from grp g
      ) y
     where coalesce(r, '') <> ''
     group by user_id
  )
  select count(*)::int, jsonb_agg(j order by score desc, updated_at desc)
    into v_total, v_rows
    from (
      select jsonb_build_object(
               'user_id', g.user_id,
               'username', p.username,
               'display_name', coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username, left(g.user_id::text, 8)),
               'avatar_url', nullif(btrim(coalesce(p.avatar_url, '')), ''),
               'email', g.email,
               'email_domain', g.email_domain,
               'country', coalesce(g.country, upper(left(nullif(p.country_code, ''), 2))),
               'city', g.city,
               'device_model', g.device_model,
               'stable_hash', g.stable_hash,
               'signup_ip', g.signup_ip,
               'score', g.score,
               'reasons', coalesce(r.reasons, '{}'),
               'status', g.status,
               'account_status', pp.status,
               'banned_until', u.banned_until,
               'registered_at', u.created_at,
               'coins', coalesce(cw.total_coins, 0),
               'case_ids', (select jsonb_agg(x) from unnest(g.case_ids) x)
             ) as j,
             g.score,
             g.updated_at
        from grp g
        left join rsn r on r.user_id = g.user_id
        left join public.profiles p on p.id = g.user_id
        left join public.profiles_private pp on pp.user_id = g.user_id
        left join auth.users u on u.id = g.user_id
        left join public.coin_wallets cw on cw.user_id = g.user_id
       order by g.score desc, g.updated_at desc
       limit greatest(1, least(coalesce(p_limit, 60), 200))
      offset greatest(0, coalesce(p_offset, 0))
    ) z;

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'rows', coalesce(v_rows, '[]'::jsonb),
    'summary', jsonb_build_object(
      'open_cases', (select count(*)::int from public.signup_risk_cases where status in ('open', 'reviewing')),
      'flagged_accounts', (select count(distinct a.user_id)::int
                             from public.signup_risk_accounts a
                             join public.signup_risk_cases c on c.id = a.case_id
                            where c.status in ('open', 'reviewing') and a.status <> 'cleared'),
      'high_risk', (select count(distinct a.user_id)::int
                      from public.signup_risk_accounts a
                      join public.signup_risk_cases c on c.id = a.case_id
                     where c.status in ('open', 'reviewing') and a.status <> 'cleared' and a.score >= 60)
    )
  );
end;
$$;

create or replace function public.admin_list_signup_risk_cases(
  p_status text default 'open',
  p_search text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_rows jsonb;
  v_total integer;
  v_q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.admin_require('users.view');

  select count(*)::int, jsonb_agg(j order by created_at desc)
    into v_total, v_rows
    from (
      select jsonb_build_object(
               'id', c.id,
               'kind', c.kind,
               'account_count', (select count(distinct a.user_id)::int
                                   from public.signup_risk_accounts a
                                  where a.case_id = c.id and a.status <> 'cleared'),
               'flagged_count', (select count(distinct a.user_id)::int
                                   from public.signup_risk_accounts a
                                  where a.case_id = c.id and a.status in ('flagged', 'watching')),
               'score', c.score,
               'reasons', c.reasons,
               'email_domains', c.email_domains,
               'device_model', c.device_model,
               'os_version', c.os_version,
               'country', c.country,
               'city', c.city,
               'window_start', c.window_start,
               'window_end', c.window_end,
               'status', c.status,
               'notified_at', c.notified_at,
               'created_at', c.created_at,
               'accounts', (
                 select coalesce(jsonb_agg(r), '[]'::jsonb)
                   from (
                     select jsonb_build_object(
                              'user_id', a.user_id,
                              'username', p.username,
                              'display_name', coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username, left(a.user_id::text, 8)),
                              'avatar_url', nullif(btrim(coalesce(p.avatar_url, '')), ''),
                              'email', a.email,
                              'score', a.score,
                              'reasons', a.reasons,
                              'status', a.status,
                              'account_status', pp.status,
                              'created_at', a.created_at
                            ) as r
                       from public.signup_risk_accounts a
                       left join public.profiles p on p.id = a.user_id
                       left join public.profiles_private pp on pp.user_id = a.user_id
                      where a.case_id = c.id
                      order by a.score desc, a.created_at desc
                      limit 40
                   ) x
               )
             ) as j,
             c.created_at
        from public.signup_risk_cases c
       where (p_status is null or p_status = 'all' or c.status = p_status)
         and (
           v_q = ''
           or position(v_q in coalesce(lower(c.city), '')) > 0
           or position(v_q in coalesce(lower(c.device_model), '')) > 0
           or position(v_q in coalesce(lower(array_to_string(c.email_domains, ',')), '')) > 0
           or c.id::text = v_q
         )
       order by c.created_at desc
       limit greatest(1, least(coalesce(p_limit, 30), 100))
      offset greatest(0, coalesce(p_offset, 0))
    ) z;

  return jsonb_build_object('total', coalesce(v_total, 0), 'rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

create or replace function public.admin_dismiss_signup_risk_case(
  p_case_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_found integer;
begin
  perform public.admin_require('users.manage');
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  update public.signup_risk_cases
     set status = 'dismissed',
         dismissed_at = now(),
         dismissed_by = (select auth.uid()),
         dismiss_reason = left(btrim(p_reason), 500),
         updated_at = now()
   where id = p_case_id;

  get diagnostics v_found = row_count;
  if v_found = 0 then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  update public.signup_risk_accounts
     set status = 'cleared',
         acted_at = now(),
         acted_by = (select auth.uid()),
         note = left(btrim(p_reason), 500),
         updated_at = now()
   where case_id = p_case_id and status <> 'banned';

  perform public.admin_log(
    'signup_risk_case_dismissed',
    'signup_risk_cases',
    p_case_id::text,
    null,
    jsonb_build_object('reason', left(btrim(p_reason), 500)),
    p_reason
  );

  return jsonb_build_object('dismissed', true, 'case_id', p_case_id);
end;
$$;

create or replace function public.admin_review_signup_account(
  p_user_id uuid,
  p_action text,
  p_note text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_status text;
  v_note text := left(nullif(btrim(coalesce(p_note, '')), ''), 500);
begin
  perform public.admin_require('users.view');
  if v_action not in ('clear', 'watch') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  if v_action = 'clear' then
    perform public.admin_require('users.manage');
  end if;

  v_status := case v_action when 'clear' then 'cleared' else 'watching' end;

  update public.signup_risk_accounts
     set status = v_status,
         note = v_note,
         acted_at = now(),
         acted_by = (select auth.uid()),
         updated_at = now()
   where user_id = p_user_id;

  perform public.admin_log(
    'signup_risk_account_' || v_action,
    'signup_risk_accounts',
    p_user_id::text,
    null,
    jsonb_build_object('user_id', p_user_id, 'note', v_note),
    coalesce(v_note, v_action)
  );

  return jsonb_build_object('user_id', p_user_id, 'status', v_status);
end;
$$;

-- ===========================================================================
-- 12. Geriye dönük tarama: özellik öncesi açılmış hesaplar
-- ===========================================================================
-- Yetki kontrolü olmadan çekirdek tarama: hem admin RPC'si hem de doğrudan
-- (service_role / yönetim API'si) çalıştırabilsin diye ayrıldı.
create or replace function public.signup_farm_scan(
  p_days integer default 3,
  p_apply boolean default true
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_rec record;
  v_case uuid;
  v_days integer := greatest(1, least(coalesce(p_days, 3), 30));
  v_total integer := 0;
begin
  -- A) Geçici e-posta alan adı kümeleri.
  for v_rec in
    select public.email_domain_of(u.email) as domain,
           array_agg(u.id) as ids,
           count(*)::int as n
      from auth.users u
     where u.created_at > now() - make_interval(days => v_days)
       and public.email_domain_is_disposable(u.email)
     group by 1
    having count(*) >= 2
    order by count(*) desc
  loop
    continue when p_apply is not true;
    begin
      v_case := public.signup_risk_upsert_case(
        'disposable_wave',
        'dom:' || v_rec.domain,
        null, null, null, null, null,
        array[v_rec.domain],
        v_rec.ids,
        least(50 + 5 * v_rec.n, 100),
        array['gecici-posta', 'toplu-kayit:' || v_rec.n::text]
      );
      v_total := v_total + v_rec.n;
    exception when others then
      raise warning 'scan disposable_wave failed for %: %', v_rec.domain, sqlerrm;
    end;
  end loop;

  -- B) Donanım + şehir kümesi (oturumu olan hesaplar).
  for v_rec in
    select vs.device_model,
           vs.os_version,
           vs.country,
           vs.city,
           count(distinct vs.user_id)::int as n,
           array_agg(distinct vs.user_id) as ids
      from public.visitor_sessions vs
      join auth.users u on u.id = vs.user_id
     where vs.user_id is not null
       and u.created_at > now() - make_interval(days => v_days)
       and coalesce(vs.device_model, '') <> ''
       and coalesce(vs.city, '') <> ''
     group by 1, 2, 3, 4
    having count(distinct vs.user_id) >= 3
    order by count(distinct vs.user_id) desc
  loop
    continue when p_apply is not true;
    begin
      v_case := public.signup_risk_upsert_case(
        'hardware_cluster',
        'hw:' || md5(concat_ws('|', coalesce(v_rec.device_model, ''), coalesce(v_rec.os_version, ''), coalesce(v_rec.country, ''), coalesce(v_rec.city, ''))),
        v_rec.device_model, v_rec.os_version, v_rec.country, v_rec.city, null,
        coalesce((select array_agg(distinct public.email_domain_of(u2.email))
                   from unnest(v_rec.ids) x(id)
                   join auth.users u2 on u2.id = x.id), '{}'),
        v_rec.ids,
        least(40 + 10 * v_rec.n, 100),
        array['donanim-kumesi', 'ayni-sehir:' || coalesce(v_rec.city, '?'), 'hesap-sayisi:' || v_rec.n::text]
      );
      v_total := v_total + v_rec.n;
    exception when others then
      raise warning 'scan hardware_cluster failed for %: %', v_rec.city, sqlerrm;
    end;
  end loop;

  -- C) Cihaz hash'ini sık sıfırlayan hesaplar.
  for v_rec in
    select d.user_id, count(distinct d.device_hash)::int as n
      from public.user_devices d
     group by d.user_id
    having count(distinct d.device_hash) >= 6
  loop
    continue when p_apply is not true;
    begin
      v_case := public.signup_risk_upsert_case(
        'stable_device_multi_account',
        'multi-install:' || v_rec.user_id::text,
        null, null, null, null, null,
        coalesce((select array[public.email_domain_of(u2.email)] from auth.users u2 where u2.id = v_rec.user_id), '{}'),
        array[v_rec.user_id],
        least(35 + 10 * v_rec.n, 100),
        array['cihaz-hash-sifirlama', 'install-hash:' || v_rec.n::text]
      );
      v_total := v_total + 1;
    exception when others then
      raise warning 'scan multi-install failed for %: %', v_rec.user_id, sqlerrm;
    end;
  end loop;

  -- D) Emulatörde açılmış hesaplar.
  for v_rec in
    select vs.user_id
      from public.visitor_sessions vs
      join auth.users u on u.id = vs.user_id
     where u.created_at > now() - make_interval(days => v_days)
       and vs.user_id is not null
       and (
         lower(coalesce(vs.device_model, '')) like '%sdk gphone%'
         or lower(coalesce(vs.device_model, '')) like '%emulator%'
         or lower(coalesce(vs.device_model, '')) like '%vbox%'
         or lower(coalesce(vs.device_model, '')) like '%genymotion%'
       )
     group by vs.user_id
  loop
    continue when p_apply is not true;
    begin
      perform public.signup_risk_upsert_case(
        'emulator_signup',
        'emu:user:' || v_rec.user_id::text,
        null, null, null, null, null,
        coalesce((select array[public.email_domain_of(u2.email)] from auth.users u2 where u2.id = v_rec.user_id), '{}'),
        array[v_rec.user_id],
        80,
        array['emulator']
      );
      v_total := v_total + 1;
    exception when others then
      raise warning 'scan emulator failed for %: %', v_rec.user_id, sqlerrm;
    end;
  end loop;

  return jsonb_build_object(
    'apply', p_apply,
    'flagged_accounts', v_total,
    'open_cases', (select count(*)::int from public.signup_risk_cases where status in ('open', 'reviewing'))
  );
end;
$$;

-- ===========================================================================
-- 13. Çalıştırma izinleri
-- ===========================================================================
-- İnceleme notu: admin RPC'si, yetki kontrolünden sonra çekirdeği çağırır.
create or replace function public.admin_scan_signup_farms(
  p_days integer default 3,
  p_apply boolean default true
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, auth, pg_temp
as $$
begin
  perform public.admin_require('users.view');
  return public.signup_farm_scan(p_days, p_apply);
end;
$$;

revoke all on function public.signup_farm_scan(integer, boolean) from public, anon, authenticated;
grant execute on function public.signup_farm_scan(integer, boolean) to service_role;
grant execute on function public.admin_list_problem_accounts(text, text, integer, integer, integer) to authenticated;
grant execute on function public.admin_list_signup_risk_cases(text, text, integer, integer) to authenticated;
grant execute on function public.admin_dismiss_signup_risk_case(uuid, text) to authenticated;
grant execute on function public.admin_review_signup_account(uuid, text, text) to authenticated;
grant execute on function public.admin_scan_signup_farms(integer, boolean) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230970000', 'signup_device_watch')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
