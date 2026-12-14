-- SIGO GLOBAL AGENCY SYSTEM — yönetişim, duyuru ve otomatik kazanç paketi.
--
-- Bu migration:
--   1. Başvuru alımını açıp kapatmayı ve komisyon bekleme süresini ekler.
--   2. Askıya alınmış/bitmiş ajanslarda yazma işlemlerini tetikleyici düzeyinde
--      engeller (okuma ekranları çalışmaya devam eder).
--   3. Komisyon bildirimlerine başlık/gövde/tutar taşır.
--   4. Süresi dolan komisyonları otomatik olarak kullanılabilir bakiyeye geçirir.
--   5. Admin panelinden tüm ajanslara duyuru göndermeyi sağlar.
--   6. Üretici kartlarına etkin plan ve hediye/aktivite metrikleri ekler.

begin;

-- ---------------------------------------------------------------------------
-- 1) Global ayarlar
-- ---------------------------------------------------------------------------

alter table public.agency_settings
  add column if not exists applications_open boolean not null default true,
  add column if not exists commission_hold_days smallint not null default 14;

alter table public.agency_settings
  drop constraint if exists agency_settings_hold_days_check;
alter table public.agency_settings
  add constraint agency_settings_hold_days_check
  check (commission_hold_days between 0 and 180);

-- ---------------------------------------------------------------------------
-- 2) Bildirim verisine başlık/gövde ekle
-- ---------------------------------------------------------------------------

create or replace function public.agency_notify(
  p_user_id uuid,
  p_agency_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb,
  p_dedupe text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_data jsonb;
begin
  if p_user_id is null then
    return;
  end if;

  v_data := coalesce(p_data, '{}'::jsonb) || jsonb_build_object(
    'agency', true,
    'agency_kind', p_kind,
    'agency_id', p_agency_id,
    'title', left(coalesce(p_title, ''), 160),
    'body', left(coalesce(p_body, ''), 600)
  );

  insert into public.notifications (user_id, kind, data)
  values (p_user_id, 'system', v_data);

  begin
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'agency',
      coalesce(p_dedupe, 'agency:' || gen_random_uuid()::text),
      jsonb_build_object(
        'title', p_title,
        'body', p_body,
        'data', jsonb_build_object(
          'kind', p_kind,
          'agency_id', p_agency_id,
          'url', 'sigo://agency'
        )
      )
    );
  exception when unique_violation then
    null;
  end;
end;
$$;

revoke all on function public.agency_notify(uuid, uuid, text, text, text, jsonb, text) from public;

-- ---------------------------------------------------------------------------
-- 3) Başvuru alımı kapalıyken yeni başvuru/submit engeli
-- ---------------------------------------------------------------------------

create or replace function public.agency_apply(p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_app public.agency_applications;
  v_open boolean := true;
  v_name text := btrim(coalesce(p_data ->> 'requested_agency_name', ''));
  v_legal text := nullif(btrim(coalesce(p_data ->> 'legal_name', '')), '');
  v_country text := upper(btrim(coalesce(p_data ->> 'country_code', '')));
  v_business text := lower(btrim(coalesce(p_data ->> 'business_type', 'individual')));
  v_website text := nullif(btrim(coalesce(p_data ->> 'website_url', '')), '');
  v_social jsonb := coalesce(p_data -> 'social_links', '{}'::jsonb);
  v_contact jsonb := coalesce(p_data -> 'contact_details', '{}'::jsonb);
  v_docs jsonb := coalesce(p_data -> 'business_documents', '{}'::jsonb);
  v_terms boolean := coalesce((p_data ->> 'terms_accepted')::boolean, false);
  v_submit boolean := coalesce((p_data ->> 'submit')::boolean, false);
  v_countries text[];
  v_status public.account_status;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(applications_open, true) into v_open
  from public.agency_settings where id = 1;

  select status into v_status from public.profiles_private where user_id = v_uid;
  if v_status is distinct from 'active' then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'invalid_agency_name' using errcode = '22023';
  end if;
  if v_country !~ '^[A-Z]{2}$'
     or not exists (select 1 from public.countries c where c.code = v_country and c.active) then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;
  if v_business not in ('individual', 'business', 'network', 'media') then
    v_business := 'individual';
  end if;
  if jsonb_typeof(v_social) <> 'object' or jsonb_typeof(v_contact) <> 'object'
     or jsonb_typeof(v_docs) <> 'object' then
    raise exception 'invalid_application_payload' using errcode = '22023';
  end if;
  if v_submit and not v_terms then
    raise exception 'terms_required' using errcode = '22023';
  end if;

  select coalesce(array_agg(upper(value)), '{}'::text[])
  into v_countries
  from jsonb_array_elements_text(coalesce(p_data -> 'operating_countries', '[]'::jsonb)) value
  where upper(value) ~ '^[A-Z]{2}$';

  if cardinality(v_countries) = 0 then
    v_countries := array[v_country];
  end if;
  if cardinality(v_countries) > 250 then
    raise exception 'invalid_operating_countries' using errcode = '22023';
  end if;

  select * into v_app
  from public.agency_applications
  where applicant_user_id = v_uid
    and application_status in ('draft', 'submitted', 'under_review')
  order by created_at desc
  limit 1;

  if found and v_app.application_status <> 'draft' then
    raise exception 'application_already_submitted' using errcode = '22023';
  end if;

  -- Kapalıyken mevcut taslak güncellenebilir; yeni kayıt ve gönderim kapalıdır.
  if not coalesce(v_open, true) and (not found or v_submit) then
    raise exception 'applications_closed' using errcode = '22023';
  end if;

  if found then
    update public.agency_applications
    set requested_agency_name = v_name,
        legal_name = v_legal,
        country_code = v_country::char(2),
        operating_countries = v_countries,
        business_type = v_business,
        website_url = v_website,
        social_links = v_social,
        contact_details = v_contact,
        business_documents = v_docs,
        terms_version = '2026-12',
        terms_accepted_at = case when v_terms then coalesce(terms_accepted_at, now()) else terms_accepted_at end,
        application_status = case when v_submit then 'submitted'::public.agency_application_status else 'draft'::public.agency_application_status end,
        submitted_at = case when v_submit then now() else submitted_at end,
        updated_at = now()
    where id = v_app.id
    returning * into v_app;
  else
    insert into public.agency_applications (
      applicant_user_id, requested_agency_name, legal_name, country_code,
      operating_countries, business_type, website_url, social_links,
      contact_details, business_documents, application_status,
      terms_version, terms_accepted_at, submitted_at
    )
    values (
      v_uid, v_name, v_legal, v_country::char(2),
      v_countries, v_business, v_website, v_social,
      v_contact, v_docs,
      case when v_submit then 'submitted'::public.agency_application_status else 'draft'::public.agency_application_status end,
      '2026-12', case when v_terms then now() else null end,
      case when v_submit then now() else null end
    )
    returning * into v_app;
  end if;

  perform public.agency_audit(
    null, case when v_submit then 'application_submitted' else 'application_draft_saved' end,
    'agency_applications', v_app.id::text, null, public.agency_application_json(v_app), null, v_uid
  );

  if v_submit then
    perform public.agency_notify_admins(
      null, 'application_submitted',
      'New agency application',
      v_name || ' submitted an agency application for review.',
      jsonb_build_object('application_id', v_app.id, 'country_code', v_country)
    );
  end if;

  return public.agency_application_json(v_app);
end;
$$;

revoke all on function public.agency_apply(jsonb) from public;
grant execute on function public.agency_apply(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Admin global ayarları: yeni alanlar
-- ---------------------------------------------------------------------------

create or replace function public.admin_update_agency_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before public.agency_settings;
  v_after public.agency_settings;
  v_countries text[];
  v_model text;
  v_provider text;
begin
  perform public.admin_require('agencies.settings');
  select * into v_before from public.agency_settings where id = 1 for update;

  v_model := case when p_patch ? 'attribution_model'
    then lower(btrim(p_patch ->> 'attribution_model')) else v_before.attribution_model end;
  v_provider := case when p_patch ? 'payout_provider'
    then nullif(btrim(p_patch ->> 'payout_provider'), '') else v_before.payout_provider end;

  if v_model not in ('first_touch', 'last_touch') then
    raise exception 'invalid_attribution_model' using errcode = '22023';
  end if;

  if p_patch ? 'verification_required_countries' then
    select coalesce(array_agg(upper(value)), '{}'::text[])
    into v_countries
    from jsonb_array_elements_text(coalesce(p_patch -> 'verification_required_countries', '[]'::jsonb)) value
    where upper(value) ~ '^[A-Z]{2}$';
  end if;

  update public.agency_settings
  set default_currency = coalesce(nullif(upper(btrim(p_patch ->> 'default_currency')), ''),
        default_currency),
      min_payout_minor = coalesce(nullif(p_patch ->> 'min_payout_minor', '')::bigint, min_payout_minor),
      attribution_model = v_model,
      attribution_window_days = coalesce(nullif(p_patch ->> 'attribution_window_days', '')::smallint,
        attribution_window_days),
      exclusivity_default = coalesce((p_patch ->> 'exclusivity_default')::boolean, exclusivity_default),
      payout_provider = v_provider,
      verification_required_countries = coalesce(v_countries, verification_required_countries),
      applications_open = coalesce((p_patch ->> 'applications_open')::boolean, applications_open),
      commission_hold_days = coalesce(nullif(p_patch ->> 'commission_hold_days', '')::smallint,
        commission_hold_days),
      updated_at = now()
  where id = 1
  returning * into v_after;

  if v_after.min_payout_minor <= 0 then
    raise exception 'invalid_min_payout' using errcode = '22023';
  end if;
  if v_after.attribution_window_days < 1 or v_after.attribution_window_days > 365 then
    raise exception 'invalid_attribution_window' using errcode = '22023';
  end if;
  if v_after.commission_hold_days < 0 or v_after.commission_hold_days > 180 then
    raise exception 'invalid_hold_days' using errcode = '22023';
  end if;

  perform public.admin_log('agency_settings_updated', 'agency_settings', '1',
    to_jsonb(v_before), to_jsonb(v_after), null);

  return to_jsonb(v_after);
end;
$$;

revoke all on function public.admin_update_agency_settings(jsonb) from public;
grant execute on function public.admin_update_agency_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Askıya alma / sonlandırma yaptırımı
-- ---------------------------------------------------------------------------

create or replace function public.agency_assert_writable(p_agency_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status public.agency_status;
begin
  if p_agency_id is null then
    return;
  end if;
  if public.agency_is_platform_admin((select auth.uid())) then
    return;
  end if;

  select status into v_status from public.agencies where id = p_agency_id;
  if v_status is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'active' then
    raise exception 'agency_not_active' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.agency_assert_writable(uuid) from public;

create or replace function public.agency_guard_agency_id()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.agency_assert_writable(NEW.agency_id);
  return NEW;
end;
$$;

revoke all on function public.agency_guard_agency_id() from public;

create or replace function public.agency_guard_agency_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.agency_assert_writable(NEW.id);
  return NEW;
end;
$$;

revoke all on function public.agency_guard_agency_row() from public;

-- Üreticinin kendi ayrılma hakkı askıya alınsa bile korunur.
create or replace function public.agency_guard_creator_membership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if TG_OP = 'UPDATE'
     and NEW.creator_status = 'terminated'
     and OLD.creator_status in ('active', 'paused')
     and (select auth.uid()) = NEW.creator_user_id then
    return NEW;
  end if;
  perform public.agency_assert_writable(NEW.agency_id);
  return NEW;
end;
$$;

revoke all on function public.agency_guard_creator_membership() from public;

-- Askıya alınmış ajansa yeni komisyon yazılmaz; ödeme tetikleyicileri bozulmaz.
create or replace function public.agency_guard_commission_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.agency_is_platform_admin((select auth.uid())) then
    return NEW;
  end if;
  if exists (
    select 1 from public.agencies a
    where a.id = NEW.agency_id and a.status = 'active'
  ) then
    return NEW;
  end if;
  return null;
end;
$$;

revoke all on function public.agency_guard_commission_insert() from public;

drop trigger if exists agency_members_guard on public.agency_members;
create trigger agency_members_guard
before insert or update on public.agency_members
for each row execute function public.agency_guard_agency_id();

drop trigger if exists agency_representatives_guard on public.agency_representatives;
create trigger agency_representatives_guard
before insert or update on public.agency_representatives
for each row execute function public.agency_guard_agency_id();

drop trigger if exists agency_creator_memberships_guard on public.agency_creator_memberships;
create trigger agency_creator_memberships_guard
before insert or update on public.agency_creator_memberships
for each row execute function public.agency_guard_creator_membership();

drop trigger if exists agency_referral_codes_guard on public.agency_referral_codes;
create trigger agency_referral_codes_guard
before insert or update on public.agency_referral_codes
for each row execute function public.agency_guard_agency_id();

drop trigger if exists agency_campaigns_guard on public.agency_campaigns;
create trigger agency_campaigns_guard
before insert or update on public.agency_campaigns
for each row execute function public.agency_guard_agency_id();

drop trigger if exists agency_payout_profiles_guard on public.agency_payout_profiles;
create trigger agency_payout_profiles_guard
before insert or update on public.agency_payout_profiles
for each row execute function public.agency_guard_agency_id();

drop trigger if exists agency_payouts_guard on public.agency_payouts;
create trigger agency_payouts_guard
before insert on public.agency_payouts
for each row execute function public.agency_guard_agency_id();

drop trigger if exists agency_referral_attributions_guard on public.agency_referral_attributions;
create trigger agency_referral_attributions_guard
before insert or update on public.agency_referral_attributions
for each row execute function public.agency_guard_agency_id();

drop trigger if exists agencies_guard on public.agencies;
create trigger agencies_guard
before update on public.agencies
for each row execute function public.agency_guard_agency_row();

drop trigger if exists agency_commission_ledger_guard on public.agency_commission_ledger;
create trigger agency_commission_ledger_guard
before insert on public.agency_commission_ledger
for each row execute function public.agency_guard_commission_insert();

-- ---------------------------------------------------------------------------
-- 6) Bekleme süresi dolan komisyonları otomatik serbest bırak
-- ---------------------------------------------------------------------------

create or replace function public.agency_release_matured_commissions(p_limit integer default 200)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := 14;
  v_row public.agency_commission_ledger;
  v_owner uuid;
  v_count integer := 0;
begin
  select greatest(0, least(coalesce(commission_hold_days, 14), 180))
  into v_days
  from public.agency_settings where id = 1;

  v_days := coalesce(v_days, 14);

  for v_row in
    select l.*
    from public.agency_commission_ledger l
    join public.agencies a on a.id = l.agency_id
    where l.ledger_status in ('pending', 'approved')
      and a.status = 'active'
      and a.verification_status = 'verified'
      and l.created_at <= now() - make_interval(days => v_days)
    order by l.created_at
    limit greatest(1, least(coalesce(p_limit, 200), 1000))
    for update of l skip locked
  loop
    update public.agency_commission_ledger
    set ledger_status = 'available',
        settled_at = now(),
        note = left(coalesce(note || ' | ', '') || 'Auto-released after hold period', 600)
    where id = v_row.id;

    perform public.agency_wallet_refresh(v_row.agency_id, v_row.currency_code::text);

    select owner_user_id into v_owner from public.agencies where id = v_row.agency_id;

    perform public.agency_notify(
      v_owner, v_row.agency_id, 'commission_available',
      'Commission available',
      'A commission entry is now available in your agency wallet.',
      jsonb_build_object(
        'ledger_id', v_row.id,
        'amount_minor', v_row.commission_amount_minor,
        'currency', v_row.currency_code,
        'auto', true
      ),
      'agency-auto-release:' || v_row.id::text
    );

    perform public.agency_audit(
      v_row.agency_id, 'commission_auto_released', 'agency_commission_ledger', v_row.id::text,
      jsonb_build_object('status', v_row.ledger_status),
      jsonb_build_object('status', 'available'), 'hold_period_elapsed', null
    );

    v_count := v_count + 1;
  end loop;

  return jsonb_build_object('released', v_count, 'hold_days', v_days);
end;
$$;

revoke all on function public.agency_release_matured_commissions(integer) from public;
grant execute on function public.agency_release_matured_commissions(integer) to service_role;

-- Performans tablosunu worker çalıştırabilsin.
grant execute on function public.agency_refresh_creator_performance(integer, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 7) Admin panelinden ajans duyurusu
-- ---------------------------------------------------------------------------

create or replace function public.admin_agency_broadcast(
  p_title text,
  p_body text,
  p_agency_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_row record;
  v_recipients integer := 0;
  v_agencies integer := 0;
  v_dedupe text;
begin
  perform public.admin_require('agencies.manage');

  if char_length(v_title) < 2 or char_length(v_title) > 120 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if char_length(v_body) < 2 or char_length(v_body) > 2000 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if p_agency_ids is not null and cardinality(p_agency_ids) = 0 then
    return jsonb_build_object('sent', 0, 'agencies', 0);
  end if;

  v_dedupe := md5(v_title || '|' || v_body);

  for v_row in
    select distinct on (am.user_id, am.agency_id)
      am.user_id, am.agency_id, a.name as agency_name
    from public.agency_members am
    join public.agencies a on a.id = am.agency_id
    where am.status = 'active'
      and a.status <> 'terminated'
      and (p_agency_ids is null or am.agency_id = any(p_agency_ids))
    order by am.user_id, am.agency_id
  loop
    perform public.agency_notify(
      v_row.user_id, v_row.agency_id, 'agency_announcement',
      v_title, v_body,
      jsonb_build_object('agency_name', v_row.agency_name, 'announcement', true),
      'agency-broadcast:' || v_dedupe || ':' || v_row.agency_id::text || ':' || v_row.user_id::text
    );
    v_recipients := v_recipients + 1;
  end loop;

  select count(distinct am.agency_id) into v_agencies
  from public.agency_members am
  join public.agencies a on a.id = am.agency_id
  where am.status = 'active'
    and a.status <> 'terminated'
    and (p_agency_ids is null or am.agency_id = any(p_agency_ids));

  perform public.admin_log(
    'agency_broadcast', 'agency_announcement', v_dedupe,
    null, jsonb_build_object('title', v_title, 'recipients', v_recipients, 'agencies', v_agencies), null
  );

  return jsonb_build_object('sent', v_recipients, 'agencies', v_agencies);
end;
$$;

revoke all on function public.admin_agency_broadcast(text, text, uuid[]) from public;
grant execute on function public.admin_agency_broadcast(text, text, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Ekip listesi: son aktiflik ve komisyon para birimi
-- ---------------------------------------------------------------------------

create or replace function public.agency_team(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'member_id', am.id,
    'user_id', am.user_id,
    'username', p.username,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'role', am.agency_role,
    'status', am.status,
    'joined_at', am.joined_at,
    'created_at', am.created_at,
    'last_active_at', (select up.last_seen_at from public.user_presence up where up.user_id = am.user_id),
    'representative_id', r.id,
    'representative_code', r.representative_code,
    'representative_status', r.status,
    'attributions', coalesce((
      select count(*) from public.agency_referral_attributions ar
      where ar.representative_id = r.id
    ), 0),
    'qualified', coalesce((
      select count(*) from public.agency_referral_events e
      where e.representative_id = r.id and e.status = 'qualified'
    ), 0),
    'commission_total', coalesce((
      select sum(l.commission_amount_minor) from public.agency_commission_ledger l
      where l.representative_id = r.id and l.ledger_status <> 'rejected'
    ), 0),
    'commission_currency', (
      select l.currency_code from public.agency_commission_ledger l
      where l.representative_id = r.id and l.ledger_status <> 'rejected'
      order by l.created_at desc limit 1
    )
  ) order by
    case am.agency_role when 'owner' then 0 when 'admin' then 1 when 'manager' then 2
      when 'finance' then 3 when 'representative' then 4 else 5 end,
    am.created_at), '[]'::jsonb)
  into v_rows
  from public.agency_members am
  join public.profiles p on p.id = am.user_id
  left join public.agency_representatives r
    on r.agency_id = am.agency_id and r.user_id = am.user_id
  where am.agency_id = p_agency_id and am.status <> 'removed';

  return v_rows;
end;
$$;

revoke all on function public.agency_team(uuid) from public;
grant execute on function public.agency_team(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) Üretici listesi: etkin plan + hediye/aktivite metrikleri
-- ---------------------------------------------------------------------------

create or replace function public.agency_creator_memberships_list(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', cm.id,
    'creator_user_id', cm.creator_user_id,
    'username', p.username,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'creator_status', cm.creator_status,
    'contract_status', cm.contract_status,
    'exclusive', cm.exclusive,
    'commission_plan', public.agency_public_plan(cp),
    'effective_plan', public.agency_public_plan(
      public.agency_resolve_plan(cm.agency_id, null, cm.id, 'creator_revenue', null)
    ),
    'start_date', cm.start_date,
    'end_date', cm.end_date,
    'accepted_at', cm.accepted_at,
    'created_at', cm.created_at,
    'revenue_30d_usd_minor', coalesce((
      select sum(el.net_minor) from public.earnings_ledger el
      where el.user_id = cm.creator_user_id
        and el.created_at >= now() - interval '30 days'
        and el.created_at::date >= cm.start_date
        and (cm.end_date is null or el.created_at::date <= cm.end_date)
        and el.status in ('pending', 'available', 'paid')
    ), 0),
    'agency_commission_30d_minor', coalesce((
      select sum(l.commission_amount_minor) from public.agency_commission_ledger l
      where l.creator_user_id = cm.creator_user_id
        and l.agency_id = cm.agency_id
        and l.created_at >= now() - interval '30 days'
        and l.ledger_status <> 'rejected'
    ), 0),
    'commission_currency', (select l.currency_code from public.agency_commission_ledger l
      where l.creator_user_id = cm.creator_user_id and l.agency_id = cm.agency_id
      order by l.created_at desc limit 1),
    'gifts_30d_count', coalesce((
      select count(*) from public.gift_transactions g
      where g.recipient_id = cm.creator_user_id
        and g.status = 'sent'
        and g.created_at >= now() - interval '30 days'
        and g.created_at::date >= cm.start_date
        and (cm.end_date is null or g.created_at::date <= cm.end_date)
    ), 0),
    'gifts_30d_coins', coalesce((
      select sum(g.total_coins) from public.gift_transactions g
      where g.recipient_id = cm.creator_user_id
        and g.status = 'sent'
        and g.created_at >= now() - interval '30 days'
        and g.created_at::date >= cm.start_date
        and (cm.end_date is null or g.created_at::date <= cm.end_date)
    ), 0),
    'calls_30d', coalesce((
      select count(*) from public.calls c
      where c.callee_id = cm.creator_user_id
        and c.status = 'ended'
        and c.created_at >= now() - interval '30 days'
        and c.created_at::date >= cm.start_date
        and (cm.end_date is null or c.created_at::date <= cm.end_date)
    ), 0),
    'minutes_30d', coalesce((
      select sum(c.duration_seconds) / 60 from public.calls c
      where c.callee_id = cm.creator_user_id
        and c.status = 'ended'
        and c.created_at >= now() - interval '30 days'
        and c.created_at::date >= cm.start_date
        and (cm.end_date is null or c.created_at::date <= cm.end_date)
    ), 0),
    'last_active_at', (select up.last_seen_at from public.user_presence up where up.user_id = cm.creator_user_id)
  ) order by cm.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_creator_memberships cm
  join public.profiles p on p.id = cm.creator_user_id
  left join public.commission_plans cp on cp.id = cm.commission_plan_id
  where cm.agency_id = p_agency_id;

  return v_rows;
end;
$$;

revoke all on function public.agency_creator_memberships_list(uuid) from public;
grant execute on function public.agency_creator_memberships_list(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 11) Üretici komisyon planları: davet sırasında seçim için liste
-- ---------------------------------------------------------------------------

create or replace function public.agency_creator_plans(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);

  select coalesce(jsonb_agg(public.agency_public_plan(cp) order by cp.name), '[]'::jsonb)
  into v_rows
  from public.commission_plans cp
  where cp.plan_type = 'creator_revenue'
    and cp.status in ('approved', 'active')
    and cp.effective_from <= now()
    and (cp.effective_until is null or cp.effective_until > now());

  return v_rows;
end;
$$;

revoke all on function public.agency_creator_plans(uuid) from public;
grant execute on function public.agency_creator_plans(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 12) Cüzdan: minimum ödeme tutarının para birimini de döndür
-- ---------------------------------------------------------------------------

create or replace function public.agency_wallet(p_agency_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_wallets jsonb;
  v_tx jsonb;
  v_settings public.agency_settings;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'finance', 'viewer']
  );

  v_wallets := public.agency_wallet_refresh_all(p_agency_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id,
    'transaction_type', t.transaction_type,
    'amount_minor', t.amount_minor,
    'currency_code', t.currency_code,
    'reference_type', t.reference_type,
    'reference_id', t.reference_id,
    'note', t.note,
    'created_at', t.created_at
  ) order by t.created_at desc), '[]'::jsonb)
  into v_tx
  from (
    select * from public.agency_wallet_transactions
    where agency_id = p_agency_id
    order by created_at desc
    limit 60
  ) t;

  select * into v_settings from public.agency_settings where id = 1;

  return jsonb_build_object(
    'role', v_member.agency_role,
    'wallets', v_wallets,
    'transactions', v_tx,
    'min_payout_minor', coalesce(v_settings.min_payout_minor, 2000),
    'min_payout_currency', coalesce(v_settings.default_currency, 'USD')
  );
end;
$$;

revoke all on function public.agency_wallet(uuid) from public;
grant execute on function public.agency_wallet(uuid) to authenticated;

commit;
