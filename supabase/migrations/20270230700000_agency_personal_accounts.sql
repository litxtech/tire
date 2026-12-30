-- ---------------------------------------------------------------------------
-- 20270230700000_agency_personal_accounts.sql
--
-- Ajans paneli hesabına bağlı bireysel (kişi) hesap:
--   * Ajans kimliği ajans panelinde kalır; isterse yanına bağlı, tamamen
--     normal bir kişisel hesap açar (isim, doğum tarihi, cinsiyet, fotoğraf,
--     şifre). Kişisel hesabın auth e-postası gerçek bir posta kutusuna
--     gitmeyen `personal+<hex>@agency.sigochat.com` adresidir; girişte ajans
--     e-postası + bireysel şifre kullanılır.
--   * Bağlantı `agency_personal_accounts` tablosundadır. Kişi tarafında
--     ajans bilgisi görünmez; ajans rozeti/etiketi yalnızca ajans yüzeyinde
--     ve admin kullanıcı listesinde görünür.
--   * Alt hesap oluşturulurken kişi kayıt yan etkileri (hoş geldin bonusu,
--     hoş geldin e-postası, resmi karşılama mesajı, admin yeni kayıt uyarısı,
--     acquisition) hem tetikleyici kapısıyla hem de commit içi temizlikle
--     engellenir.
--   * Geri dönüş: `agency_switch_targets()` bağlı ajansı `linked_personal`
--     işaretiyle döner; istemci kod istemeden Edge üzerinden oturum açar.
-- ---------------------------------------------------------------------------

create table if not exists public.agency_personal_accounts (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  agency_user_id uuid not null unique references auth.users(id) on delete cascade,
  personal_user_id uuid not null unique references auth.users(id) on delete cascade,
  login_email text not null,
  personal_email text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agency_personal_accounts_login_email_idx
  on public.agency_personal_accounts (lower(btrim(login_email)));
create index if not exists agency_personal_accounts_agency_idx
  on public.agency_personal_accounts (agency_id);

alter table public.agency_personal_accounts enable row level security;
revoke all on table public.agency_personal_accounts from public, anon, authenticated;
grant select, insert, update, delete on table public.agency_personal_accounts to service_role;

-- ---------------------------------------------------------------------------
-- Yardımcılar
-- ---------------------------------------------------------------------------

-- Ajans paneli hesabının yanında açılan sentetik kişisel alt hesap mı?
create or replace function public.account_is_agency_personal_subaccount(
  p_user_id uuid,
  p_meta jsonb default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_user_id is not null and (
    coalesce(p_meta ->> 'created_via', '') = 'agency_personal'
    or exists (
      select 1 from auth.users u
      where u.id = p_user_id
        and coalesce(u.raw_user_meta_data ->> 'created_via', '') = 'agency_personal'
    )
    or exists (
      select 1 from public.agency_personal_accounts apa
      where apa.personal_user_id = p_user_id
    )
  );
$$;

revoke all on function public.account_is_agency_personal_subaccount(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.account_is_agency_personal_subaccount(uuid, jsonb) to service_role;

-- Ajans kimliği kullanıcısının ajansı: önce kimlik bağı, sonra aktif owner/admin
-- üyeliği, sonra portal hesabı üzerinden onaylanmış başvuru.
create or replace function public.agency_personal_agency_for(p_user_id uuid)
returns public.agencies
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_agency public.agencies;
begin
  if p_user_id is null then
    return null;
  end if;

  select a.* into v_agency
  from public.agencies a
  where a.agency_user_id = p_user_id
  order by (a.status = 'active') desc, a.identity_activated_at desc nulls last, a.created_at
  limit 1;
  if found then
    return v_agency;
  end if;

  select a.* into v_agency
  from public.agency_members m
  join public.agencies a on a.id = m.agency_id
  where m.user_id = p_user_id
    and m.status = 'active'
    and m.agency_role in ('owner', 'admin')
  order by m.joined_at nulls last, a.created_at
  limit 1;
  if found then
    return v_agency;
  end if;

  select a.* into v_agency
  from public.agency_applications ap
  join public.agencies a on a.id = ap.agency_id
  where ap.portal_user_id = p_user_id
  order by ap.updated_at desc
  limit 1;
  if found then
    return v_agency;
  end if;

  return null;
end;
$$;

revoke all on function public.agency_personal_agency_for(uuid) from public, anon, authenticated;
grant execute on function public.agency_personal_agency_for(uuid) to service_role;

-- Ajansın "ajans maili": gerçek posta kutusuna giden giriş adresi. Sentetik
-- iç adresler (`@accounts.sigochat.com`, `@agency.sigochat.com`) atlanır.
create or replace function public.agency_personal_default_login_email(
  p_agency public.agencies,
  p_agency_user_id uuid
)
returns text
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_auth text;
  v_portal text;
  v_contact text;
  v_email text;
begin
  select lower(btrim(coalesce(u.email, ''))) into v_auth
  from auth.users u
  where u.id = p_agency_user_id;

  select lower(btrim(coalesce(ap.portal_email, ap.contact_details ->> 'email', ''))) into v_portal
  from public.agency_applications ap
  where ap.agency_id = p_agency.id
  order by (ap.portal_user_id = p_agency_user_id) desc nulls last, ap.updated_at desc
  limit 1;

  v_contact := lower(btrim(coalesce(p_agency.contact_email, '')));

  select lower(btrim(candidate)) into v_email
  from unnest(array[v_auth, v_portal, v_contact]) as t(candidate)
  where nullif(btrim(coalesce(candidate, '')), '') is not null
    and lower(btrim(candidate)) not like '%@accounts.sigochat.com'
    and lower(btrim(candidate)) not like '%@agency.sigochat.com'
  limit 1;

  if v_email is null or char_length(v_email) > 254
     or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return null;
  end if;
  return v_email;
end;
$$;

revoke all on function public.agency_personal_default_login_email(public.agencies, uuid) from public, anon, authenticated;
grant execute on function public.agency_personal_default_login_email(public.agencies, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Kişi kayıt yan etkileri: ajans kimliği ve ajans bireysel alt hesabı hariç
-- (canlı tanımların birebir kopyası + alt hesap kapısı)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.credit_welcome_bonus(p_user_id uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_amount constant bigint := 60;
  v_wallet public.coin_wallets;
  v_key text := 'welcome_bonus:' || p_user_id::text;
begin
  if p_user_id is null then
    return 0;
  end if;

  -- Kişi olmayan hesap (ajans kimliği) hoş geldin bonusu almaz. Kalıcı kapı: doğrudan
  -- çağrılarda (admin RPC dahil) de geçerli. Miktar/defter mantığına dokunulmaz.
  if public.account_is_agency_identity(p_user_id,
       (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)) then
    return 0;
  end if;
  if public.account_is_agency_personal_subaccount(p_user_id,
       (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)) then
    return 0;
  end if;

  if not exists (
    select 1
    from public.feature_controls
    where feature_key = 'rewards.welcome_bonus'
      and enabled = true
  ) then
    return 0;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  select * into v_wallet
  from public.coin_wallets
  where user_id = p_user_id
  for update;

  if not found then
    return 0;
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, idempotency_key
  )
  values (
    p_user_id, 'welcome_bonus', 'bonus', v_amount,
    v_wallet.bonus_coins, v_wallet.bonus_coins + v_amount,
    'completed', v_key
  )
  on conflict (idempotency_key) do nothing;

  if found then
    update public.coin_wallets
    set bonus_coins = bonus_coins + v_amount,
        updated_at = now()
    where user_id = p_user_id;
    return v_amount;
  end if;

  return 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user_welcome_bonus()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  -- Ajans kimliği ve ajans bireysel alt hesabı kayıt akışı kişisel bonus üretmez.
  if public.account_is_agency_identity(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  if public.account_is_agency_personal_subaccount(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  perform public.credit_welcome_bonus(new.id);
  return new;
exception when others then
  -- Hediye kaydı kayıt akışını engellemez.
  raise warning 'welcome bonus failed for %: %', new.id, sqlerrm;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.capture_acquisition_from_auth()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_host text;
  v_cls  jsonb;
begin
  -- Ajans kimliği ve ajans bireysel alt hesabı kayıt/attribution hunisine kişi olarak girmez.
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

  insert into public.user_acquisition as a (
    user_id, landing_path, referrer, referrer_host,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    agency_code, invite_code, install_referrer, platform, signup_provider,
    channel, sub_channel, captured_via, created_at, updated_at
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
    upper(left(nullif(btrim(coalesce(v_meta->>'agency_code', '')), ''), 24)),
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
  on conflict (user_id) do nothing;

  return new;
end;
$function$;

create or replace function public.notify_admin_new_account()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.account_is_agency_personal_subaccount(new.id, null) then
    return new;
  end if;
  perform public.notify_admins_account_event('registered', new.id);
  return new;
exception when others then
  -- Bildirim hatası kayıt işlemini geri almaz.
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.tg_auth_user_welcome_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_name text;
  v_subject text := 'Welcome to Sigo — we''re so happy to have you!';
  v_body text := $body$Welcome to Sigo — we're so happy to have you with us!

Sigo is where real conversations, new connections and fun moments come together. We're glad you joined our community.

Here are a few things you can do right away:
- Discover people: meet new people from around the world and find conversations that match your vibe.
- Private messages with translation: keep the conversation going, even across languages.
- Video and voice calls: turn a good chat into a face-to-face moment with consent-first video and voice calls.
- Share moments: post photos and updates so people can get to know the real you.

Make your profile stand out:
- Add a clear profile photo. Profiles with a photo appear higher in Discover, and your first profile photo earns bonus coins.
- Complete identity verification. Verified profiles get a verification badge and a one-time 100 coin bonus, and verification helps keep Sigo safe for everyone.
- Be respectful and use the report and block tools if anything feels off.

Open the Sigo app: https://sigochat.com/open/

Welcome to the Sigo family,
Sigo Management

Sigo is for adults 18+.$body$;
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  if new.deleted_at is not null then
    return new;
  end if;
  if public.account_is_agency_identity(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  if public.account_is_agency_personal_subaccount(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return new;
  end if;
  if exists (
    select 1 from public.email_unsubscribes s where s.email = v_email
  ) then
    return new;
  end if;

  v_name := nullif(btrim(concat_ws(' ',
    coalesce(new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'given_name'),
    new.raw_user_meta_data ->> 'last_name'
  )), '');
  if v_name is null then
    v_name := nullif(btrim(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    )), '');
  end if;

  begin
    insert into public.user_email_outbox (
      user_id, recipient_email, recipient_name,
      subject, body_text, body_html, kind
    )
    values (
      new.id, v_email, v_name,
      v_subject, v_body, null, 'welcome'
    )
    on conflict do nothing;
  exception
    when others then
      raise warning 'welcome email queue failed for %: %', new.id, sqlerrm;
  end;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.official_welcome_on_onboarding()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if coalesce(new.onboarding_completed, false) then
    if public.account_is_agency_identity(
         new.user_id,
         (select u.raw_user_meta_data from auth.users u where u.id = new.user_id)
       ) then
      return new;
    end if;
    if public.account_is_agency_personal_subaccount(
         new.user_id,
         (select u.raw_user_meta_data from auth.users u where u.id = new.user_id)
       ) then
      return new;
    end if;
    begin
      perform public.send_official_welcome(new.user_id);
    exception when others then
      raise warning 'official welcome failed for %: %', new.user_id, sqlerrm;
    end;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.send_official_welcome(p_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_official uuid := public.official_account_user('sigo');
  v_lang text;
  v_status public.account_status;
  v_first_name text;
  v_title text;
  v_body text;
  v_delivered record;
begin
  if p_user_id is null or v_official is null or p_user_id = v_official then
    return null;
  end if;
  if public.account_is_agency_identity(p_user_id,
       (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)) then
    return null;
  end if;
  if public.account_is_agency_personal_subaccount(p_user_id,
       (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)) then
    return null;
  end if;

  select p.first_name, pp.language, pp.status
    into v_first_name, v_lang, v_status
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = p_user_id;

  if not found or v_status <> 'active' then
    return null;
  end if;

  select t.title, t.body
    into v_title, v_body
    from public.official_welcome_templates t
   where t.locale = coalesce(v_lang, 'en');

  if v_body is null then
    select t.title, t.body
      into v_title, v_body
      from public.official_welcome_templates t
     where t.locale = 'en';
  end if;

  if v_body is null then
    select t.title, t.body
      into v_title, v_body
      from public.official_welcome_templates t
     where t.locale = 'tr';
  end if;

  if v_body is null then
    return null;
  end if;

  -- Şablonlar `{name}` yer tutucusu kullanabilir; ad yoksa boş bırakılır.
  v_body := replace(v_body, '{name}', coalesce(v_first_name, ''));
  v_title := replace(v_title, '{name}', coalesce(v_first_name, ''));

  select *
    into v_delivered
    from public.official_deliver(
      p_user_id, 'welcome', v_body, 'welcome', null
    );

  if v_delivered.delivered_message_id is null then
    return null;
  end if;

  -- Bildirim merkezi satırı: sohbeti doğrudan açar ve hazır metni taşır.
  -- Kullanıcı sistem duyurularını kapattıysa yalnızca sohbet mesajı kalır.
  if public.notifications_enabled(p_user_id, 'system') then
    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      p_user_id,
      'system',
      'official_welcome',
      v_official,
      jsonb_build_object(
        'source', 'official_welcome',
        'title', v_title,
        'body', left(v_body, 180),
        'deep_link', '/chat/' || v_delivered.delivered_conversation_id::text,
        'conversation_id', v_delivered.delivered_conversation_id::text,
        'message_id', v_delivered.delivered_message_id::text
      )
    );
  end if;

  return v_delivered.delivered_message_id;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Bağlı bireysel hesap RPC'leri (yalnızca service_role)
-- ---------------------------------------------------------------------------

create or replace function public.agency_personal_status(p_caller_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_caller auth.users;
  v_link public.agency_personal_accounts;
  v_agency public.agencies;
  v_personal public.profiles;
  v_role text := 'personal';
  v_email text;
  v_is_agency boolean := false;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_caller_user_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_caller from auth.users where id = p_caller_user_id and deleted_at is null;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  v_is_agency := public.account_is_agency_identity(p_caller_user_id, v_caller.raw_user_meta_data);
  if v_is_agency then
    v_role := 'agency';
  end if;

  select * into v_link
  from public.agency_personal_accounts l
  where l.agency_user_id = p_caller_user_id or l.personal_user_id = p_caller_user_id
  order by (l.agency_user_id = p_caller_user_id) desc
  limit 1;

  if found then
    select * into v_agency from public.agencies a where a.id = v_link.agency_id;
    select * into v_personal from public.profiles p where p.id = v_link.personal_user_id;
    return jsonb_build_object(
      'linked', true,
      'viewer_role', case when v_link.agency_user_id = p_caller_user_id then 'agency' else 'personal' end,
      'can_create', false,
      'login_email', v_link.login_email,
      'personal', jsonb_build_object(
        'user_id', v_link.personal_user_id,
        'username', v_personal.username,
        'first_name', v_personal.first_name,
        'last_name', v_personal.last_name,
        'full_name', nullif(btrim(concat_ws(' ', v_personal.first_name, v_personal.last_name)), ''),
        'avatar_url', v_personal.avatar_url
      ),
      'agency', case when v_agency.id is null then null else jsonb_build_object(
        'id', v_agency.id,
        'name', v_agency.name,
        'slug', v_agency.slug,
        'logo_url', v_agency.logo_url,
        'country_code', v_agency.country_code,
        'agency_user_id', v_link.agency_user_id
      ) end
    );
  end if;

  if v_is_agency then
    v_agency := public.agency_personal_agency_for(p_caller_user_id);
    if v_agency.id is not null then
      v_email := public.agency_personal_default_login_email(v_agency, p_caller_user_id);
      return jsonb_build_object(
        'linked', false,
        'viewer_role', 'agency',
        'can_create', (v_email is not null),
        'login_email', v_email,
        'personal', null,
        'agency', jsonb_build_object(
          'id', v_agency.id,
          'name', v_agency.name,
          'slug', v_agency.slug,
          'logo_url', v_agency.logo_url,
          'country_code', v_agency.country_code,
          'agency_user_id', p_caller_user_id
        )
      );
    end if;
  end if;

  return jsonb_build_object(
    'linked', false,
    'viewer_role', v_role,
    'can_create', false,
    'login_email', null,
    'personal', null,
    'agency', null
  );
end;
$function$;

create or replace function public.agency_personal_prepare(p_agency_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_caller auth.users;
  v_agency public.agencies;
  v_link public.agency_personal_accounts;
  v_email text;
  v_lang text := 'en';
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_agency_user_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_caller from auth.users where id = p_agency_user_id and deleted_at is null;
  if not found then
    raise exception 'agency_identity_required' using errcode = '42501';
  end if;
  if not public.account_is_agency_identity(p_agency_user_id, v_caller.raw_user_meta_data) then
    raise exception 'agency_identity_required' using errcode = '42501';
  end if;

  v_agency := public.agency_personal_agency_for(p_agency_user_id);
  if v_agency.id is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select * into v_link
  from public.agency_personal_accounts l
  where l.agency_user_id = p_agency_user_id
  limit 1;
  if found then
    return public.agency_personal_status(p_agency_user_id) || jsonb_build_object('mode', 'existing');
  end if;

  v_email := public.agency_personal_default_login_email(v_agency, p_agency_user_id);
  if v_email is null then
    raise exception 'agency_email_required' using errcode = '22023';
  end if;

  select case when lower(coalesce(nullif(pp.language, ''), 'en')) like 'tr%' then 'tr' else 'en' end
    into v_lang
  from public.profiles_private pp
  where pp.user_id = p_agency_user_id;
  v_lang := coalesce(v_lang,
    case when upper(coalesce(v_agency.country_code, '')) = 'TR' then 'tr' else 'en' end);

  return jsonb_build_object(
    'mode', 'create',
    'linked', false,
    'viewer_role', 'agency',
    'can_create', true,
    'login_email', v_email,
    'language', v_lang,
    'personal', null,
    'agency', jsonb_build_object(
      'id', v_agency.id,
      'name', v_agency.name,
      'slug', v_agency.slug,
      'logo_url', v_agency.logo_url,
      'country_code', v_agency.country_code,
      'agency_user_id', p_agency_user_id
    )
  );
end;
$function$;

create or replace function public.agency_personal_commit(
  p_agency_user_id uuid,
  p_personal_user_id uuid,
  p_personal_email text,
  p_first_name text,
  p_last_name text,
  p_avatar_url text default null,
  p_avatar_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_caller auth.users;
  v_personal auth.users;
  v_agency public.agencies;
  v_existing public.agency_personal_accounts;
  v_profile public.profiles;
  v_private public.profiles_private;
  v_login_email text;
  v_personal_email text := lower(btrim(coalesce(p_personal_email, '')));
  v_first text := nullif(btrim(coalesce(p_first_name, '')), '');
  v_last text := nullif(btrim(coalesce(p_last_name, '')), '');
  v_avatar_url text := nullif(btrim(coalesce(p_avatar_url, '')), '');
  v_avatar_key text := nullif(btrim(coalesce(p_avatar_key, '')), '');
  v_link public.agency_personal_accounts;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_agency_user_id is null or p_personal_user_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_agency_user_id = p_personal_user_id then
    raise exception 'invalid_personal_user' using errcode = '22023';
  end if;

  select * into v_caller from auth.users where id = p_agency_user_id and deleted_at is null;
  if not found then
    raise exception 'agency_identity_required' using errcode = '42501';
  end if;
  if not public.account_is_agency_identity(p_agency_user_id, v_caller.raw_user_meta_data) then
    raise exception 'agency_identity_required' using errcode = '42501';
  end if;

  v_agency := public.agency_personal_agency_for(p_agency_user_id);
  if v_agency.id is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select * into v_existing
  from public.agency_personal_accounts l
  where l.agency_user_id = p_agency_user_id
  for update;
  if found then
    raise exception 'personal_account_exists' using errcode = '23505';
  end if;

  select * into v_personal from auth.users where id = p_personal_user_id and deleted_at is null;
  if not found then
    raise exception 'invalid_personal_user' using errcode = '22023';
  end if;
  if v_personal_email = ''
     or lower(btrim(coalesce(v_personal.email, ''))) <> v_personal_email
     or v_personal_email !~ '^personal\+[a-z0-9]{16,32}@agency\.sigochat\.com$' then
    raise exception 'invalid_personal_user' using errcode = '22023';
  end if;
  if public.account_is_agency_identity(p_personal_user_id, v_personal.raw_user_meta_data) then
    raise exception 'invalid_personal_user' using errcode = '22023';
  end if;
  if exists (select 1 from public.agency_personal_accounts l where l.personal_user_id = p_personal_user_id) then
    raise exception 'personal_account_exists' using errcode = '23505';
  end if;

  v_login_email := public.agency_personal_default_login_email(v_agency, p_agency_user_id);
  if v_login_email is null then
    raise exception 'agency_email_required' using errcode = '22023';
  end if;

  if v_first is null then
    raise exception 'invalid_first_name' using errcode = '22023';
  end if;
  if char_length(v_first) > 60 then
    v_first := left(v_first, 60);
  end if;
  if v_last is not null and char_length(v_last) > 60 then
    v_last := left(v_last, 60);
  end if;

  if v_avatar_url is not null then
    if char_length(v_avatar_url) > 1000 or v_avatar_url !~* '^https?://' then
      raise exception 'invalid_avatar' using errcode = '22023';
    end if;
    if v_avatar_key is not null and char_length(v_avatar_key) > 300 then
      raise exception 'invalid_avatar' using errcode = '22023';
    end if;
  else
    v_avatar_key := null;
  end if;

  select * into v_profile from public.profiles where id = p_personal_user_id for update;
  if not found then
    raise exception 'invalid_personal_user' using errcode = '22023';
  end if;
  select * into v_private from public.profiles_private where user_id = p_personal_user_id for update;
  if not found then
    raise exception 'invalid_personal_user' using errcode = '22023';
  end if;

  update public.profiles
  set first_name = v_first,
      last_name = v_last,
      avatar_url = case when v_avatar_url is not null then v_avatar_url else avatar_url end,
      avatar_key = case when v_avatar_url is not null then v_avatar_key else avatar_key end,
      discoverable = true,
      updated_at = now()
  where id = p_personal_user_id;

  update public.profiles_private
  set role = 'user'::public.account_role,
      status = 'active'::public.account_status,
      onboarding_completed = true,
      updated_at = now()
  where user_id = p_personal_user_id;

  -- Alt hesap için oluşmuş olabilecek kişisel karşılama artıklarını temizle.
  delete from public.user_email_outbox o
  where o.user_id = p_personal_user_id
    and o.kind = 'welcome';

  delete from public.notifications n
  where n.kind = 'system'
    and n.data ->> 'source' = 'admin_alert'
    and n.data ->> 'event' = 'registered'
    and n.data ->> 'user_id' = p_personal_user_id::text;

  delete from public.push_queue q
  where q.dedupe_key like 'admin_alert:registered:' || p_personal_user_id::text || ':%';

  delete from public.notifications n
  where n.user_id = p_personal_user_id
    and n.kind = 'system'
    and n.data ->> 'source' = 'official_welcome';

  insert into public.agency_personal_accounts (
    agency_id, agency_user_id, personal_user_id, login_email, personal_email
  )
  values (
    v_agency.id, p_agency_user_id, p_personal_user_id, v_login_email, v_personal_email
  )
  returning * into v_link;

  perform public.agency_audit(
    v_agency.id, 'agency_personal_account_created', 'agency_personal_accounts', v_link.id::text,
    null,
    jsonb_build_object(
      'personal_user_id', p_personal_user_id,
      'username', v_profile.username,
      'login_email', v_login_email
    ),
    null, p_agency_user_id
  );

  return public.agency_personal_status(p_agency_user_id)
    || jsonb_build_object('mode', 'created', 'link_id', v_link.id, 'linked', true, 'viewer_role', 'agency');
end;
$function$;

create or replace function public.agency_personal_login_lookup(p_login_email text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_email text := lower(btrim(coalesce(p_login_email, '')));
  v_rows jsonb;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_email = '' then
    return jsonb_build_object('rows', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'link_id', l.id,
    'agency_id', l.agency_id,
    'agency_name', a.name,
    'agency_slug', a.slug,
    'agency_user_id', l.agency_user_id,
    'personal_user_id', l.personal_user_id,
    'login_email', l.login_email,
    'personal_email', l.personal_email,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'full_name', nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
    'avatar_url', p.avatar_url
  ) order by l.created_at), '[]'::jsonb)
  into v_rows
  from public.agency_personal_accounts l
  join public.agencies a on a.id = l.agency_id
  left join public.profiles p on p.id = l.personal_user_id
  where lower(btrim(l.login_email)) = v_email;

  return jsonb_build_object('rows', v_rows);
end;
$function$;

revoke all on function public.agency_personal_status(uuid) from public, anon, authenticated;
grant execute on function public.agency_personal_status(uuid) to service_role;
revoke all on function public.agency_personal_prepare(uuid) from public, anon, authenticated;
grant execute on function public.agency_personal_prepare(uuid) to service_role;
revoke all on function public.agency_personal_commit(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.agency_personal_commit(uuid, uuid, text, text, text, text, text) to service_role;
revoke all on function public.agency_personal_login_lookup(text) from public, anon, authenticated;
grant execute on function public.agency_personal_login_lookup(text) to service_role;

-- ---------------------------------------------------------------------------
-- agency_switch_targets: bağlı bireysel hesap için ajans hedefi eklenir
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_switch_targets()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  with linked as (
    select l.agency_id, l.agency_user_id as linked_agency_user_id
    from public.agency_personal_accounts l
    where l.personal_user_id = v_uid
  ),
  member_rows as (
    select
      a.id as agency_id,
      a.name as agency_name,
      a.slug,
      a.logo_url,
      a.identity_status,
      coalesce(linked.linked_agency_user_id, a.agency_user_id) as agency_user_id,
      a.identity_activated_at as activated_at,
      m.agency_role::text as member_role,
      (linked.linked_agency_user_id is not null
        or (a.agency_user_id is not null and a.identity_status in ('provisioned', 'pending_activation', 'active'))
      ) as can_switch,
      (linked.linked_agency_user_id is not null) as linked_personal
    from public.agency_members m
    join public.agencies a on a.id = m.agency_id
    left join linked on linked.agency_id = a.id
    where m.user_id = v_uid
      and m.status = 'active'
      and m.agency_role in ('owner', 'admin')
  ),
  linked_only_rows as (
    select
      a.id as agency_id,
      a.name as agency_name,
      a.slug,
      a.logo_url,
      a.identity_status,
      linked.linked_agency_user_id as agency_user_id,
      a.identity_activated_at as activated_at,
      null::text as member_role,
      true as can_switch,
      true as linked_personal
    from linked
    join public.agencies a on a.id = linked.agency_id
    where not exists (
      select 1 from public.agency_members m
      where m.user_id = v_uid
        and m.status = 'active'
        and m.agency_role in ('owner', 'admin')
        and m.agency_id = a.id
    )
  ),
  all_rows as (
    select * from member_rows
    union all
    select * from linked_only_rows
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'agency_id', t.agency_id,
    'agency_name', t.agency_name,
    'slug', t.slug,
    'logo_url', t.logo_url,
    'identity_status', t.identity_status,
    'agency_user_id', t.agency_user_id,
    'username', pr.username,
    'member_role', t.member_role,
    'can_switch', t.can_switch,
    'activated_at', t.activated_at,
    'linked_personal', t.linked_personal
  ) order by (t.activated_at is null), t.agency_name), '[]'::jsonb)
  into v_rows
  from all_rows t
  left join public.profiles pr on pr.id = t.agency_user_id;

  return jsonb_build_object('rows', v_rows, 'total', jsonb_array_length(v_rows));
end;
$function$;

-- ---------------------------------------------------------------------------
-- admin_list_users: ajans bağlantısı (ajans hesabı / bağlı bireysel hesap)
-- satırla birlikte döner; arama ajans adı ve ajans giriş e-postasını kapsar.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_users(p_search text DEFAULT NULL::text, p_country text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_age_status text DEFAULT NULL::text, p_email_verified boolean DEFAULT NULL::boolean, p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_country text := nullif(upper(btrim(coalesce(p_country, ''))), '');
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_total bigint;
  v_rows jsonb;
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  perform public.admin_require('users.view');

  select count(*)
  into v_total
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  join auth.users u on u.id = p.id
  left join public.age_verifications av on av.user_id = p.id
  left join public.agency_personal_accounts apa on apa.personal_user_id = p.id
  left join public.agencies apa_ag on apa_ag.id = apa.agency_id
  left join lateral (
    select a.id, a.name
    from public.agencies a
    where a.agency_user_id = p.id
    order by (a.status = 'active') desc, a.created_at
    limit 1
  ) ag_own on true
  left join lateral (
    select a.id, a.name
    from public.agency_members am
    join public.agencies a on a.id = am.agency_id
    where am.user_id = p.id
      and am.status = 'active'
    order by (am.agency_role in ('owner', 'admin')) desc, am.joined_at nulls last, a.created_at
    limit 1
  ) ag_mem on true
  where (v_search is null
         or p.username ilike '%' || v_search || '%'
         or p.id::text ilike '%' || v_search || '%'
         or (v_email_ok and (u.email ilike '%' || v_search || '%'
              or apa.login_email ilike '%' || v_search || '%'))
         or coalesce(apa_ag.name, ag_own.name, ag_mem.name) ilike '%' || v_search || '%')
    and (v_country is null or p.country_code = v_country)
    and (nullif(p_status, '') is null or pp.status = p_status::public.account_status)
    and (nullif(p_age_status, '') is null or av.status = p_age_status::public.age_verification_status)
    and (p_email_verified is null
         or (p_email_verified and u.email_confirmed_at is not null)
         or (not p_email_verified and u.email_confirmed_at is null))
    and (p_from is null or p.created_at >= p_from)
    and (p_to is null or p.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      p.id,
      p.username,
      case when v_email_ok then coalesce(apa.login_email, u.email) else null end as email,
      p.country_code,
      p.avatar_url,
      p.created_at,
      pp.status,
      pp.language,
      u.email_confirmed_at,
      av.status as age_status,
      kv.status as kyc_status,
      coalesce(up.last_seen_at >= now() - interval '5 minutes', false) as online,
      up.last_seen_at,
      am.role as admin_role,
      case
        when apa.id is not null then 'agency_personal'
        when ag_own.id is not null or ag_mem.id is not null then 'agency'
        else null
      end as account_affiliation,
      coalesce(apa.agency_id, ag_own.id, ag_mem.id) as agency_id,
      coalesce(apa_ag.name, ag_own.name, ag_mem.name) as agency_name,
      case when v_email_ok then apa.login_email else null end as agency_login_email
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join auth.users u on u.id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.kyc_verifications kv on kv.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.admin_members am on am.user_id = p.id
    left join public.agency_personal_accounts apa on apa.personal_user_id = p.id
    left join public.agencies apa_ag on apa_ag.id = apa.agency_id
    left join lateral (
      select a.id, a.name
      from public.agencies a
      where a.agency_user_id = p.id
      order by (a.status = 'active') desc, a.created_at
      limit 1
    ) ag_own on true
    left join lateral (
      select a.id, a.name
      from public.agency_members am
      join public.agencies a on a.id = am.agency_id
      where am.user_id = p.id
        and am.status = 'active'
      order by (am.agency_role in ('owner', 'admin')) desc, am.joined_at nulls last, a.created_at
      limit 1
    ) ag_mem on true
    where (v_search is null
           or p.username ilike '%' || v_search || '%'
           or p.id::text ilike '%' || v_search || '%'
           or (v_email_ok and (u.email ilike '%' || v_search || '%'
                or apa.login_email ilike '%' || v_search || '%'))
           or coalesce(apa_ag.name, ag_own.name, ag_mem.name) ilike '%' || v_search || '%')
      and (v_country is null or p.country_code = v_country)
      and (nullif(p_status, '') is null or pp.status = p_status::public.account_status)
      and (nullif(p_age_status, '') is null or av.status = p_age_status::public.age_verification_status)
      and (p_email_verified is null
           or (p_email_verified and u.email_confirmed_at is not null)
           or (not p_email_verified and u.email_confirmed_at is null))
      and (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at <= p_to)
    order by p.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$function$;
