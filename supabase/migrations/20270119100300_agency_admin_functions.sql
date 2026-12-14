-- SIGO GLOBAL AGENCY SYSTEM — platform yönetim RPC'leri.
-- Tüm fonksiyonlar admin_require ile sunucu tarafı yetki kontrolü yapar.

begin;

-- ---------------------------------------------------------------------------
-- 1) İzin kataloğu ve rol eşlemeleri
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values
  ('agencies.view', 'Ajans listesi, başvurular ve panel görünümü'),
  ('agencies.manage', 'Ajans oluşturma, durum ve doğrulama yönetimi'),
  ('agencies.applications.review', 'Ajans başvurularını inceleme ve karara bağlama'),
  ('agencies.plans.manage', 'Komisyon planlarını oluşturma ve onaylama'),
  ('agencies.finance', 'Ajans komisyon defteri ve cüzdan işlemleri'),
  ('agencies.payouts.manage', 'Ajans ödeme taleplerini işleme alma'),
  ('agencies.fraud', 'Ajans sahtecilik sinyallerini inceleme'),
  ('agencies.audit.view', 'Ajans denetim kayıtları'),
  ('agencies.settings', 'Global ajans ayarları')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
select 'super_admin'::public.admin_role, permission
from public.admin_permissions_catalog
where permission like 'agencies.%'
on conflict do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('admin', 'agencies.view'),
  ('admin', 'agencies.manage'),
  ('admin', 'agencies.applications.review'),
  ('admin', 'agencies.plans.manage'),
  ('admin', 'agencies.fraud'),
  ('admin', 'agencies.audit.view'),
  ('finance', 'agencies.view'),
  ('finance', 'agencies.finance'),
  ('finance', 'agencies.payouts.manage'),
  ('finance', 'agencies.audit.view'),
  ('support', 'agencies.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2) Ortak yardımcılar
-- ---------------------------------------------------------------------------

create or replace function public.agency_agreement_body()
returns text
language sql
immutable
as $$
  select $body$# Sigo Agency Partner Agreement

This agreement governs your participation in the SigoChat Global Agency Program.

1. **Scope.** The agency may refer users and manage invited creators only through Sigo-approved tools. The agency must not access private messages, call content, or sensitive user data.
2. **Compliance.** The agency will follow applicable marketing, tax, consumer-protection and data-protection laws in every operating country, and will not use misleading, incentivised-fraud or spam promotion.
3. **Commissions.** Eligible conversions are determined server-side under the commission plan in force at the time of the qualifying event. Rates, currencies and qualification rules are shown in the agency dashboard. Historical commissions are never recalculated retroactively.
4. **Creator relationships.** Creator participation requires the creator's explicit acceptance. Exclusive arrangements must be disclosed and may not overlap another exclusive agency. Creator revenue remains visible to the creator.
5. **Payouts.** Payouts are made only to verified destinations after finance review. Minimum amounts, supported countries and currencies apply. Sigo never asks for card numbers or banking passwords.
6. **Fraud and reversals.** Self-referral, duplicate accounts, incentivised fake activity and other abuse are prohibited. Confirmed fraud may lead to suspension and reversal entries in the commission ledger.
7. **Termination.** Either party may end the relationship with notice. Accrued eligible commissions remain payable, subject to verification and holds, while future accrual stops.
8. **Records.** Server-side audit logs are authoritative. Sigo may update this agreement; continued participation after notice constitutes acceptance of the new version.

Version: 2026-12. SigoChat by Litxtech.$body$;
$$;

revoke all on function public.agency_agreement_body() from public;

create or replace function public.admin_agency_application_detail(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_app public.agency_applications;
  v_profile public.profiles;
begin
  perform public.admin_require('agencies.view');
  select * into v_app from public.agency_applications where id = p_id;
  if not found then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;
  select * into v_profile from public.profiles where id = v_app.applicant_user_id;

  return public.agency_application_json(v_app) || jsonb_build_object(
    -- Liste uç noktasıyla aynı alan adları; istemciler tek sözleşme kullanır.
    'agency_name', v_app.requested_agency_name,
    'status', v_app.application_status,
    'applicant_user_id', v_app.applicant_user_id,
    'applicant_username', v_profile.username,
    'applicant', jsonb_build_object(
      'user_id', v_app.applicant_user_id,
      'username', v_profile.username,
      'display_name', nullif(trim(concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
      'country_code', v_profile.country_code,
      'avatar_url', v_profile.avatar_url,
      'created_at', v_profile.created_at
    ),
    'agency_id', v_app.agency_id,
    'reviewed_by', v_app.reviewed_by,
    'review_note', v_app.review_note
  );
end;
$$;

revoke all on function public.admin_agency_application_detail(uuid) from public;
grant execute on function public.admin_agency_application_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Genel bakış
-- ---------------------------------------------------------------------------

create or replace function public.admin_agency_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_pending integer;
  v_agencies integer;
  v_active integer;
  v_creators integer;
  v_payouts integer;
  v_payout_amount jsonb;
  v_commissions jsonb;
  v_fraud integer;
  v_recent jsonb;
  v_top jsonb;
begin
  perform public.admin_require('agencies.view');

  select count(*) into v_pending from public.agency_applications
  where application_status in ('submitted', 'under_review');

  select count(*), count(*) filter (where status = 'active')
  into v_agencies, v_active
  from public.agencies;

  select count(*) into v_creators
  from public.agency_creator_memberships where creator_status = 'active';

  select count(*) into v_payouts
  from public.agency_payouts where payout_status in ('requested', 'under_review', 'approved', 'processing');

  select coalesce(jsonb_agg(jsonb_build_object(
    'currency_code', p.currency_code, 'count', p.cnt, 'total_minor', p.total
  )), '[]'::jsonb)
  into v_payout_amount
  from (
    select currency_code, count(*) as cnt, sum(amount_minor) as total
    from public.agency_payouts
    where payout_status in ('requested', 'under_review', 'approved', 'processing')
    group by currency_code
  ) p;

  select coalesce(jsonb_agg(jsonb_build_object(
    'currency_code', l.currency_code,
    'pending_minor', l.pending,
    'available_minor', l.available,
    'on_hold_minor', l.on_hold,
    'lifetime_minor', l.total
  )), '[]'::jsonb)
  into v_commissions
  from (
    select currency_code,
      coalesce(sum(commission_amount_minor) filter (where ledger_status in ('pending','approved')), 0) as pending,
      coalesce(sum(commission_amount_minor) filter (where ledger_status = 'available'), 0) as available,
      coalesce(sum(commission_amount_minor) filter (where ledger_status = 'on_hold'), 0) as on_hold,
      coalesce(sum(commission_amount_minor) filter (where ledger_status <> 'rejected'), 0) as total
    from public.agency_commission_ledger
    group by currency_code
  ) l;

  select count(*) into v_fraud
  from public.agency_referral_attributions
  where fraud_status in ('review', 'confirmed');

  select coalesce(jsonb_agg(jsonb_build_object(
    'application_id', a.id,
    'agency_name', a.requested_agency_name,
    'country_code', a.country_code,
    'status', a.application_status,
    'submitted_at', a.submitted_at
  ) order by a.submitted_at desc nulls last), '[]'::jsonb)
  into v_recent
  from (
    select * from public.agency_applications
    where application_status in ('submitted', 'under_review')
    order by submitted_at desc nulls last limit 5
  ) a;

  select coalesce(jsonb_agg(jsonb_build_object(
    'agency_id', t.agency_id,
    'agency_name', t.name,
    'commission_minor', t.total,
    'currency_code', t.currency_code
  ) order by t.total desc), '[]'::jsonb)
  into v_top
  from (
    select l.agency_id, a.name, sum(l.commission_amount_minor) as total, l.currency_code
    from public.agency_commission_ledger l
    join public.agencies a on a.id = l.agency_id
    where l.created_at >= now() - interval '30 days' and l.ledger_status <> 'rejected'
    group by l.agency_id, a.name, l.currency_code
    order by total desc
    limit 6
  ) t;

  return jsonb_build_object(
    'stats', jsonb_build_object(
      'pending_applications', v_pending,
      'agencies', v_agencies,
      'active_agencies', v_active,
      'active_creators', v_creators,
      'pending_payouts', v_payouts,
      'fraud_reviews', v_fraud
    ),
    'pending_payout_amounts', v_payout_amount,
    'commissions', v_commissions,
    'recent_applications', v_recent,
    'top_agencies_30d', v_top
  );
end;
$$;

revoke all on function public.admin_agency_overview() from public;
grant execute on function public.admin_agency_overview() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Başvurular
-- ---------------------------------------------------------------------------

create or replace function public.admin_agency_applications(
  p_status text default 'open',
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_filter text := lower(coalesce(p_status, 'open'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.view');

  select count(*) into v_total
  from public.agency_applications a
  where (v_filter = 'all' or a.application_status::text = v_filter
    or (v_filter = 'open' and a.application_status in ('submitted', 'under_review')));

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id,
    'agency_name', x.requested_agency_name,
    'country_code', x.country_code,
    'business_type', x.business_type,
    'status', x.application_status,
    'applicant_username', x.username,
    'applicant_user_id', x.applicant_user_id,
    'submitted_at', x.submitted_at,
    'created_at', x.created_at
  ) order by x.submitted_at desc nulls last, x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select a.*, p.username
    from public.agency_applications a
    join public.profiles p on p.id = a.applicant_user_id
    where (v_filter = 'all' or a.application_status::text = v_filter
      or (v_filter = 'open' and a.application_status in ('submitted', 'under_review')))
    order by a.submitted_at desc nulls last, a.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_agency_applications(text, integer, integer) from public;
grant execute on function public.admin_agency_applications(text, integer, integer) to authenticated;

create or replace function public.admin_review_application(
  p_application_id uuid,
  p_action text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_app public.agency_applications;
  v_agency public.agencies;
  v_slug text;
  v_agreement public.agency_agreements;
  v_version_id uuid;
  v_body text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_app from public.agency_applications where id = p_application_id for update;
  if not found then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;

  if p_action in ('approve', 'reject') then
    perform public.admin_require('agencies.applications.review');
  elsif p_action = 'request_info' then
    perform public.admin_require('agencies.view');
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  if v_app.application_status not in ('submitted', 'under_review') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  if p_action = 'request_info' then
    update public.agency_applications
    set application_status = 'under_review', review_note = v_note,
        reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
    where id = v_app.id
    returning * into v_app;

    perform public.agency_notify(
      v_app.applicant_user_id, null, 'application_info_requested',
      'Agency application update',
      'Your agency application needs more information. Please review the note and update your application.',
      jsonb_build_object('application_id', v_app.id, 'note', v_note)
    );
    perform public.admin_log('agency_application_info', 'agency_applications', v_app.id::text, null,
      jsonb_build_object('status', v_app.application_status), v_note);
    return public.agency_application_json(v_app);
  end if;

  if p_action = 'reject' then
    update public.agency_applications
    set application_status = 'rejected', review_note = v_note,
        reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
    where id = v_app.id
    returning * into v_app;

    perform public.agency_notify(
      v_app.applicant_user_id, null, 'application_rejected',
      'Agency application rejected',
      coalesce('Your agency application was not approved. ' || v_note, 'Your agency application was not approved.'),
      jsonb_build_object('application_id', v_app.id)
    );
    perform public.admin_log('agency_application_rejected', 'agency_applications', v_app.id::text,
      null, jsonb_build_object('status', v_app.application_status), v_note);
    return public.agency_application_json(v_app);
  end if;

  -- approve
  v_slug := public.agency_slugify(v_app.requested_agency_name);
  while exists (select 1 from public.agencies where slug = v_slug) loop
    v_slug := left(v_slug, 40) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  end loop;

  insert into public.agencies (
    name, slug, legal_name, owner_user_id, country_code, operating_countries,
    status, verification_status, description, website_url, contact_email,
    contact_phone, approved_at
  )
  values (
    v_app.requested_agency_name, v_slug, v_app.legal_name, v_app.applicant_user_id,
    v_app.country_code, v_app.operating_countries, 'active', 'pending',
    null, v_app.website_url,
    nullif(btrim(coalesce(v_app.contact_details ->> 'email', '')), ''),
    nullif(btrim(coalesce(v_app.contact_details ->> 'phone', '')), ''),
    now()
  )
  returning * into v_agency;

  insert into public.agency_members (agency_id, user_id, agency_role, status, joined_at)
  values (v_agency.id, v_app.applicant_user_id, 'owner', 'active', now())
  on conflict (agency_id, user_id) do update
  set agency_role = 'owner', status = 'active', joined_at = coalesce(agency_members.joined_at, now());

  insert into public.agency_agreements (agency_id, title)
  values (v_agency.id, 'Sigo Agency Partner Agreement')
  on conflict (agency_id) do nothing
  returning * into v_agreement;

  if v_agreement.id is null then
    select * into v_agreement from public.agency_agreements where agency_id = v_agency.id;
  end if;

  if v_agreement.current_version_id is null then
    v_body := public.agency_agreement_body();
    insert into public.agency_agreement_versions (
      agreement_id, version, body_md, terms_hash, created_by
    )
    values (
      v_agreement.id, 1, v_body, md5(v_body), v_uid
    )
    returning id into v_version_id;

    update public.agency_agreements
    set current_version_id = v_version_id
    where id = v_agreement.id;
  end if;

  update public.agency_applications
  set application_status = 'approved', agency_id = v_agency.id,
      review_note = v_note, reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
  where id = v_app.id
  returning * into v_app;

  perform public.agency_notify(
    v_app.applicant_user_id, v_agency.id, 'application_approved',
    'Agency application approved',
    'Your agency application was approved. Complete verification and your agency dashboard is now available.',
    jsonb_build_object('application_id', v_app.id, 'agency_id', v_agency.id, 'slug', v_agency.slug),
    'agency-approved:' || v_agency.id::text
  );
  perform public.agency_audit(
    v_agency.id, 'agency_approved', 'agencies', v_agency.id::text, null,
    jsonb_build_object('application_id', v_app.id, 'name', v_agency.name), v_note, v_uid
  );
  perform public.admin_log('agency_approved', 'agencies', v_agency.id::text, null,
    jsonb_build_object('application_id', v_app.id, 'slug', v_agency.slug), v_note);

  return public.agency_application_json(v_app) || jsonb_build_object('agency_id', v_agency.id);
end;
$$;

revoke all on function public.admin_review_application(uuid, text, text) from public;
grant execute on function public.admin_review_application(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Ajanslar
-- ---------------------------------------------------------------------------

create or replace function public.admin_agencies(
  p_status text default 'all',
  p_search text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_filter text := lower(coalesce(p_status, 'all'));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.view');

  select count(*) into v_total
  from public.agencies a
  where (v_filter = 'all' or a.status::text = v_filter)
    and (v_search is null or a.name ilike '%' || v_search || '%'
      or a.slug ilike '%' || v_search || '%' or a.legal_name ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id, 'name', x.name, 'slug', x.slug, 'country_code', x.country_code,
    'status', x.status, 'verification_status', x.verification_status,
    'agency_level', x.agency_level, 'owner_username', x.owner_username,
    'created_at', x.created_at, 'approved_at', x.approved_at,
    'members', x.members, 'creators', x.creators, 'referrals', x.referrals,
    'commission_minor', x.commission_minor, 'currency_code', x.currency_code
  ) order by x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select a.*, p.username as owner_username,
      (select count(*) from public.agency_members m where m.agency_id = a.id and m.status = 'active') as members,
      (select count(*) from public.agency_creator_memberships c where c.agency_id = a.id and c.creator_status = 'active') as creators,
      (select count(*) from public.agency_referral_attributions r where r.agency_id = a.id) as referrals,
      (select sum(l.commission_amount_minor) from public.agency_commission_ledger l
        where l.agency_id = a.id and l.ledger_status <> 'rejected') as commission_minor,
      (select l.currency_code from public.agency_commission_ledger l
        where l.agency_id = a.id order by l.created_at desc limit 1) as currency_code
    from public.agencies a
    join public.profiles p on p.id = a.owner_user_id
    where (v_filter = 'all' or a.status::text = v_filter)
      and (v_search is null or a.name ilike '%' || v_search || '%'
        or a.slug ilike '%' || v_search || '%' or a.legal_name ilike '%' || v_search || '%')
    order by a.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_agencies(text, text, integer, integer) from public;
grant execute on function public.admin_agencies(text, text, integer, integer) to authenticated;

create or replace function public.admin_agency_detail(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_agency public.agencies;
  v_plan public.commission_plans;
  v_app public.agency_applications;
  v_members jsonb;
  v_wallets jsonb;
  v_ledger jsonb;
  v_payouts jsonb;
begin
  perform public.admin_require('agencies.view');
  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  select * into v_plan from public.commission_plans where id = v_agency.commission_plan_id;
  select * into v_app from public.agency_applications where agency_id = v_agency.id
  order by created_at desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'member_id', m.id, 'user_id', m.user_id, 'username', p.username,
    'role', m.agency_role, 'status', m.status, 'joined_at', m.joined_at
  ) order by m.created_at), '[]'::jsonb)
  into v_members
  from public.agency_members m
  join public.profiles p on p.id = m.user_id
  where m.agency_id = p_agency_id and m.status <> 'removed';

  v_wallets := public.agency_wallet_refresh_all(p_agency_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'commission_type', l.commission_type, 'ledger_status', l.ledger_status,
    'commission_amount_minor', l.commission_amount_minor, 'currency_code', l.currency_code,
    'source_type', l.source_type, 'created_at', l.created_at
  ) order by l.created_at desc), '[]'::jsonb)
  into v_ledger
  from (
    select * from public.agency_commission_ledger where agency_id = p_agency_id
    order by created_at desc limit 20
  ) l;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'amount_minor', p.amount_minor, 'currency_code', p.currency_code,
    'payout_status', p.payout_status, 'requested_at', p.requested_at
  ) order by p.requested_at desc), '[]'::jsonb)
  into v_payouts
  from (
    select * from public.agency_payouts where agency_id = p_agency_id
    order by requested_at desc limit 10
  ) p;

  return jsonb_build_object(
    'agency', jsonb_build_object(
      'id', v_agency.id, 'name', v_agency.name, 'slug', v_agency.slug,
      'legal_name', v_agency.legal_name, 'owner_user_id', v_agency.owner_user_id,
      'country_code', v_agency.country_code,
      'operating_countries', to_jsonb(v_agency.operating_countries),
      'status', v_agency.status, 'verification_status', v_agency.verification_status,
      'agency_level', v_agency.agency_level, 'description', v_agency.description,
      'website_url', v_agency.website_url, 'contact_email', v_agency.contact_email,
      'contact_phone', v_agency.contact_phone, 'logo_url', v_agency.logo_url,
      'created_at', v_agency.created_at, 'approved_at', v_agency.approved_at,
      'commission_plan_id', v_agency.commission_plan_id,
      'commission_plan', public.agency_public_plan(v_plan)
    ),
    'application', case when v_app.id is null then null else public.agency_application_json(v_app) end,
    'members', v_members,
    'wallets', v_wallets,
    'recent_ledger', v_ledger,
    'recent_payouts', v_payouts
  );
end;
$$;

revoke all on function public.admin_agency_detail(uuid) from public;
grant execute on function public.admin_agency_detail(uuid) to authenticated;

create or replace function public.admin_update_agency(p_agency_id uuid, p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_agency public.agencies;
  v_before jsonb;
  v_plan_id uuid;
  v_status text;
  v_verification text;
  v_level integer;
  v_reason text := nullif(btrim(coalesce(p_patch ->> 'reason', '')), '');
begin
  perform public.admin_require('agencies.manage');
  select * into v_agency from public.agencies where id = p_agency_id for update;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  v_before := jsonb_build_object(
    'status', v_agency.status, 'verification_status', v_agency.verification_status,
    'agency_level', v_agency.agency_level, 'commission_plan_id', v_agency.commission_plan_id
  );

  v_status := case when p_patch ? 'status' then lower(btrim(p_patch ->> 'status')) else null end;
  v_verification := case when p_patch ? 'verification_status'
    then lower(btrim(p_patch ->> 'verification_status')) else null end;
  v_level := case when p_patch ? 'agency_level' then (p_patch ->> 'agency_level')::integer else null end;
  v_plan_id := case when p_patch ? 'commission_plan_id'
    then nullif(p_patch ->> 'commission_plan_id', '')::uuid else null end;

  if v_status is not null and v_status not in ('pending', 'under_review', 'active', 'rejected', 'suspended', 'terminated') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_verification is not null and v_verification not in ('unverified', 'pending', 'verified', 'rejected', 'expired') then
    raise exception 'invalid_verification_status' using errcode = '22023';
  end if;
  if v_level is not null and (v_level < 1 or v_level > 10) then
    raise exception 'invalid_agency_level' using errcode = '22023';
  end if;
  if v_plan_id is not null and not exists (
    select 1 from public.commission_plans
    where id = v_plan_id and plan_type in ('acquisition', 'representative')
      and status in ('approved', 'active')
  ) then
    raise exception 'invalid_commission_plan' using errcode = '22023';
  end if;
  if v_status = 'suspended' and v_reason is null then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  update public.agencies
  set status = coalesce(v_status::public.agency_status, status),
      verification_status = coalesce(v_verification::public.agency_verification_status, verification_status),
      agency_level = coalesce(v_level, agency_level),
      commission_plan_id = case when p_patch ? 'commission_plan_id' then v_plan_id else commission_plan_id end,
      updated_at = now()
  where id = p_agency_id
  returning * into v_agency;

  if v_status is not null and v_status <> (v_before ->> 'status') then
    perform public.agency_notify(
      v_agency.owner_user_id, v_agency.id, 'agency_status_changed',
      'Agency status updated',
      'Your agency status is now ' || v_agency.status || '.',
      jsonb_build_object('status', v_agency.status, 'reason', v_reason)
    );
  end if;
  if v_verification is not null and v_verification <> (v_before ->> 'verification_status') then
    perform public.agency_notify(
      v_agency.owner_user_id, v_agency.id, 'agency_verification_changed',
      'Agency verification update',
      'Your agency verification status is now ' || v_agency.verification_status || '.',
      jsonb_build_object('verification_status', v_agency.verification_status)
    );
  end if;

  perform public.agency_audit(
    p_agency_id, 'agency_updated', 'agencies', p_agency_id::text,
    v_before,
    jsonb_build_object(
      'status', v_agency.status, 'verification_status', v_agency.verification_status,
      'agency_level', v_agency.agency_level, 'commission_plan_id', v_agency.commission_plan_id
    ),
    v_reason, v_uid
  );
  perform public.admin_log('agency_updated', 'agencies', p_agency_id::text, v_before,
    jsonb_build_object('status', v_agency.status, 'verification_status', v_agency.verification_status,
      'agency_level', v_agency.agency_level, 'commission_plan_id', v_agency.commission_plan_id), v_reason);

  return jsonb_build_object(
    'id', v_agency.id, 'status', v_agency.status,
    'verification_status', v_agency.verification_status,
    'agency_level', v_agency.agency_level,
    'commission_plan_id', v_agency.commission_plan_id
  );
end;
$$;

revoke all on function public.admin_update_agency(uuid, jsonb) from public;
grant execute on function public.admin_update_agency(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Komisyon planları
-- ---------------------------------------------------------------------------

create or replace function public.admin_commission_plans(
  p_type text default null,
  p_status text default null,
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
  v_type text := nullif(lower(btrim(coalesce(p_type, ''))), '');
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.view');

  select count(*) into v_total
  from public.commission_plans cp
  where (v_type is null or cp.plan_type::text = v_type)
    and (v_status is null or cp.status::text = v_status);

  select coalesce(jsonb_agg(public.agency_public_plan(cp) || jsonb_build_object(
    'created_at', cp.created_at, 'approved_at', cp.approved_at,
    'agencies_using', (select count(*) from public.agencies a where a.commission_plan_id = cp.id)
  ) order by cp.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.commission_plans cp
    where (v_type is null or cp.plan_type::text = v_type)
      and (v_status is null or cp.status::text = v_status)
    order by cp.created_at desc
    limit v_limit offset v_offset
  ) cp;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_commission_plans(text, text, integer, integer) from public;
grant execute on function public.admin_commission_plans(text, text, integer, integer) to authenticated;

create or replace function public.admin_save_commission_plan(p_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plan public.commission_plans;
  v_type text := lower(btrim(coalesce(p_data ->> 'plan_type', '')));
  v_method text := lower(btrim(coalesce(p_data ->> 'calculation_method', 'percentage')));
  v_basis text := lower(btrim(coalesce(p_data ->> 'revenue_basis', 'net_after_platform')));
  v_currency text := upper(btrim(coalesce(p_data ->> 'currency_code', 'USD')));
  v_country text := nullif(upper(btrim(coalesce(p_data ->> 'country_code', ''))), '');
  v_events text[];
  v_name text := btrim(coalesce(p_data ->> 'name', ''));
  v_rate integer := nullif(p_data ->> 'commission_rate_bps', '')::integer;
  v_fixed bigint := nullif(p_data ->> 'fixed_amount_minor', '')::bigint;
  v_min bigint := coalesce(nullif(p_data ->> 'minimum_threshold_minor', '')::bigint, 0);
  v_max bigint := nullif(p_data ->> 'maximum_amount_minor', '')::bigint;
  v_tiers jsonb := nullif(p_data ->> 'tiers', '')::jsonb;
  v_from timestamptz := coalesce(nullif(p_data ->> 'effective_from', '')::timestamptz, now());
  v_until timestamptz := nullif(p_data ->> 'effective_until', '')::timestamptz;
begin
  perform public.admin_require('agencies.plans.manage');

  if v_type not in ('acquisition', 'creator_revenue', 'representative', 'performance_bonus', 'campaign') then
    raise exception 'invalid_plan_type' using errcode = '22023';
  end if;
  if v_method not in ('percentage', 'fixed_amount', 'tiered', 'hybrid') then
    raise exception 'invalid_calculation_method' using errcode = '22023';
  end if;
  if v_basis not in ('gross', 'net_after_refunds', 'net_after_processing', 'net_after_platform') then
    raise exception 'invalid_revenue_basis' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'invalid_plan_name' using errcode = '22023';
  end if;
  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency_code' using errcode = '22023';
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;
  if v_until is not null and v_until <= v_from then
    raise exception 'invalid_effective_window' using errcode = '22023';
  end if;

  select coalesce(array_agg(value), array['first_purchase']::text[])
  into v_events
  from jsonb_array_elements_text(coalesce(p_data -> 'qualification_events',
    '["first_purchase"]'::jsonb)) value
  where char_length(value) between 1 and 40;

  if v_method in ('percentage', 'hybrid') and (v_rate is null or v_rate < 0 or v_rate > 10000) then
    raise exception 'invalid_commission_rate' using errcode = '22023';
  end if;
  if v_method in ('fixed_amount', 'hybrid') and (v_fixed is null or v_fixed < 0) then
    raise exception 'invalid_fixed_amount' using errcode = '22023';
  end if;
  if v_method = 'tiered' and (v_tiers is null or jsonb_typeof(v_tiers) <> 'array') then
    raise exception 'invalid_tiers' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.commission_plans (
      name, plan_type, country_code, currency_code, calculation_method,
      commission_rate_bps, fixed_amount_minor, minimum_threshold_minor,
      maximum_amount_minor, revenue_basis, qualification_events, tiers,
      effective_from, effective_until, status, created_by
    )
    values (
      v_name, v_type::public.commission_plan_type, v_country::char(2), v_currency::char(3),
      v_method::public.commission_calc_method,
      case when v_method in ('percentage','hybrid') then v_rate else null end,
      case when v_method in ('fixed_amount','hybrid') then v_fixed else null end,
      v_min, v_max, v_basis::public.agency_revenue_basis, v_events, v_tiers,
      v_from, v_until, 'draft', v_uid
    )
    returning * into v_plan;
  else
    select * into v_plan from public.commission_plans where id = p_id for update;
    if not found then
      raise exception 'plan_not_found' using errcode = 'P0002';
    end if;
    if v_plan.status <> 'draft' then
      raise exception 'only_draft_plans_editable' using errcode = '22023';
    end if;

    update public.commission_plans
    set name = v_name,
        plan_type = v_type::public.commission_plan_type,
        country_code = v_country::char(2),
        currency_code = v_currency::char(3),
        calculation_method = v_method::public.commission_calc_method,
        commission_rate_bps = case when v_method in ('percentage','hybrid') then v_rate else null end,
        fixed_amount_minor = case when v_method in ('fixed_amount','hybrid') then v_fixed else null end,
        minimum_threshold_minor = v_min,
        maximum_amount_minor = v_max,
        revenue_basis = v_basis::public.agency_revenue_basis,
        qualification_events = v_events,
        tiers = v_tiers,
        effective_from = v_from,
        effective_until = v_until,
        updated_at = now()
    where id = p_id
    returning * into v_plan;
  end if;

  perform public.agency_audit(
    null, 'commission_plan_saved', 'commission_plans', v_plan.id::text, null,
    jsonb_build_object('name', v_plan.name, 'type', v_plan.plan_type, 'status', v_plan.status), null, v_uid
  );
  perform public.admin_log('commission_plan_saved', 'commission_plans', v_plan.id::text, null,
    public.agency_public_plan(v_plan), null);

  return public.agency_public_plan(v_plan) || jsonb_build_object('created_at', v_plan.created_at);
end;
$$;

revoke all on function public.admin_save_commission_plan(uuid, jsonb) from public;
grant execute on function public.admin_save_commission_plan(uuid, jsonb) to authenticated;

create or replace function public.admin_set_plan_status(p_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plan public.commission_plans;
  v_before text;
begin
  perform public.admin_require('agencies.plans.manage');
  select * into v_plan from public.commission_plans where id = p_id for update;
  if not found then
    raise exception 'plan_not_found' using errcode = 'P0002';
  end if;
  v_before := v_plan.status::text;

  if p_action = 'approve' then
    if v_plan.status <> 'draft' then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;
    update public.commission_plans
    set status = 'approved', approved_by = v_uid, approved_at = now(), updated_at = now()
    where id = p_id returning * into v_plan;
  elsif p_action = 'activate' then
    if v_plan.status not in ('approved', 'active') then
      raise exception 'plan_requires_approval' using errcode = '22023';
    end if;
    update public.commission_plans
    set status = 'active', updated_at = now()
    where id = p_id returning * into v_plan;
  elsif p_action = 'archive' then
    update public.commission_plans
    set status = 'archived', updated_at = now()
    where id = p_id returning * into v_plan;
  elsif p_action = 'revert' then
    if v_plan.status not in ('approved', 'active') then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;
    update public.commission_plans
    set status = 'draft', approved_by = null, approved_at = null, updated_at = now()
    where id = p_id returning * into v_plan;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  perform public.admin_log('commission_plan_status', 'commission_plans', p_id::text,
    jsonb_build_object('status', v_before), jsonb_build_object('status', v_plan.status), null);

  return public.agency_public_plan(v_plan);
end;
$$;

revoke all on function public.admin_set_plan_status(uuid, text) from public;
grant execute on function public.admin_set_plan_status(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Komisyon defteri
-- ---------------------------------------------------------------------------

create or replace function public.admin_agency_ledger(
  p_agency_id uuid default null,
  p_status text default null,
  p_type text default null,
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
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_type text := nullif(lower(btrim(coalesce(p_type, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.finance');

  select count(*) into v_total
  from public.agency_commission_ledger l
  where (p_agency_id is null or l.agency_id = p_agency_id)
    and (v_status is null or l.ledger_status::text = v_status)
    and (v_type is null or l.commission_type::text = v_type);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id, 'agency_id', x.agency_id, 'agency_name', x.agency_name,
    'commission_type', x.commission_type, 'source_type', x.source_type,
    'source_transaction_id', x.source_transaction_id,
    'gross_amount_minor', x.gross_amount_minor, 'eligible_base_minor', x.eligible_base_minor,
    'commission_rate_bps', x.commission_rate_bps,
    'commission_amount_minor', x.commission_amount_minor,
    'currency_code', x.currency_code, 'ledger_status', x.ledger_status,
    'creator_username', x.creator_username, 'representative_username', x.representative_username,
    'plan_name', x.plan_name, 'reversal_of_id', x.reversal_of_id,
    'created_at', x.created_at, 'settled_at', x.settled_at
  ) order by x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select l.*, a.name as agency_name, cp.name as plan_name,
      p.username as creator_username, rp.username as representative_username
    from public.agency_commission_ledger l
    join public.agencies a on a.id = l.agency_id
    left join public.commission_plans cp on cp.id = l.commission_plan_id
    left join public.profiles p on p.id = l.creator_user_id
    left join public.agency_representatives r on r.id = l.representative_id
    left join public.profiles rp on rp.id = r.user_id
    where (p_agency_id is null or l.agency_id = p_agency_id)
      and (v_status is null or l.ledger_status::text = v_status)
      and (v_type is null or l.commission_type::text = v_type)
    order by l.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_agency_ledger(uuid, text, text, integer, integer) from public;
grant execute on function public.admin_agency_ledger(uuid, text, text, integer, integer) to authenticated;

create or replace function public.admin_set_ledger_status(p_id uuid, p_action text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.agency_commission_ledger;
  v_before text;
  v_new_status public.agency_ledger_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reversal_id uuid;
begin
  perform public.admin_require('agencies.finance');
  select * into v_row from public.agency_commission_ledger where id = p_id for update;
  if not found then
    raise exception 'ledger_entry_not_found' using errcode = 'P0002';
  end if;
  v_before := v_row.ledger_status::text;

  if p_action = 'approve' then
    v_new_status := 'approved';
  elsif p_action = 'release' then
    v_new_status := 'available';
  elsif p_action = 'hold' then
    v_new_status := 'on_hold';
  elsif p_action = 'reject' then
    v_new_status := 'rejected';
  elsif p_action = 'reverse' then
    if v_reason is null then
      raise exception 'reason_required' using errcode = '22023';
    end if;
    if v_row.ledger_status in ('rejected', 'reversed') then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;

    insert into public.agency_commission_ledger (
      agency_id, representative_id, creator_user_id, membership_id, commission_plan_id,
      commission_type, source_type, source_transaction_id, source_currency,
      gross_amount_minor, eligible_base_minor, commission_rate_bps,
      commission_amount_minor, currency_code, exchange_rate_id, ledger_status,
      reference_period, idempotency_key, note, reversal_of_id, approved_by, approved_at, settled_at
    )
    values (
      v_row.agency_id, v_row.representative_id, v_row.creator_user_id, v_row.membership_id,
      v_row.commission_plan_id, v_row.commission_type, 'adjustment', v_row.id::text,
      v_row.source_currency, 0, 0, v_row.commission_rate_bps,
      -v_row.commission_amount_minor, v_row.currency_code, v_row.exchange_rate_id,
      case when v_row.ledger_status = 'available' then 'available' else 'approved' end,
      v_row.reference_period, 'agency-reversal:' || v_row.id::text,
      'Reversal: ' || v_reason,
      v_row.id, v_uid, now(),
      case when v_row.ledger_status = 'available' then now() else null end
    )
    returning id into v_reversal_id;

    update public.agency_commission_ledger
    set ledger_status = 'reversed', note = left(coalesce(note || ' | ', '') || 'Reversed: ' || v_reason, 600)
    where id = v_row.id
    returning * into v_row;

    perform public.agency_wallet_refresh(v_row.agency_id, v_row.currency_code::text);

    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_row.agency_id),
      v_row.agency_id, 'commission_reversed',
      'Commission reversed',
      'A commission entry was reversed by the finance team.',
      jsonb_build_object('ledger_id', v_row.id, 'reversal_id', v_reversal_id, 'reason', v_reason)
    );
    perform public.agency_audit(
      v_row.agency_id, 'commission_reversed', 'agency_commission_ledger', v_row.id::text,
      jsonb_build_object('status', v_before),
      jsonb_build_object('status', 'reversed', 'reversal_id', v_reversal_id), v_reason, v_uid
    );
    perform public.admin_log('commission_reversed', 'agency_commission_ledger', v_row.id::text,
      jsonb_build_object('status', v_before), jsonb_build_object('reversal_id', v_reversal_id), v_reason);

    return jsonb_build_object(
      'id', v_row.id, 'ledger_status', v_row.ledger_status, 'reversal_id', v_reversal_id
    );
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  if v_new_status = v_row.ledger_status then
    return jsonb_build_object('id', v_row.id, 'ledger_status', v_row.ledger_status);
  end if;
  if v_row.ledger_status = 'reversed' then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  update public.agency_commission_ledger
  set ledger_status = v_new_status,
      approved_by = case when v_new_status = 'approved' then v_uid else approved_by end,
      approved_at = case when v_new_status = 'approved' then now() else approved_at end,
      settled_at = case when v_new_status = 'available' then now() else settled_at end
  where id = v_row.id
  returning * into v_row;

  perform public.agency_wallet_refresh(v_row.agency_id, v_row.currency_code::text);

  if v_new_status = 'available' then
    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_row.agency_id),
      v_row.agency_id, 'commission_available',
      'Commission available',
      'A commission entry is now available in your agency wallet.',
      jsonb_build_object('ledger_id', v_row.id, 'amount_minor', v_row.commission_amount_minor,
        'currency', v_row.currency_code)
    );
  elsif v_new_status = 'on_hold' then
    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_row.agency_id),
      v_row.agency_id, 'commission_on_hold',
      'Commission on hold',
      'A commission entry was placed on hold for review.',
      jsonb_build_object('ledger_id', v_row.id, 'reason', v_reason)
    );
  end if;

  perform public.agency_audit(
    v_row.agency_id, 'commission_status_' || v_new_status::text, 'agency_commission_ledger',
    v_row.id::text, jsonb_build_object('status', v_before),
    jsonb_build_object('status', v_new_status), v_reason, v_uid
  );
  perform public.admin_log('commission_status_' || v_new_status::text, 'agency_commission_ledger',
    v_row.id::text, jsonb_build_object('status', v_before), jsonb_build_object('status', v_new_status), v_reason);

  return jsonb_build_object('id', v_row.id, 'ledger_status', v_row.ledger_status);
end;
$$;

revoke all on function public.admin_set_ledger_status(uuid, text, text) from public;
grant execute on function public.admin_set_ledger_status(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Ödeme profilleri ve talepleri
-- ---------------------------------------------------------------------------

create or replace function public.admin_agency_payout_profiles(
  p_status text default 'pending',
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
  v_filter text := lower(coalesce(p_status, 'pending'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.payouts.manage');

  select count(*) into v_total
  from public.agency_payout_profiles pp
  where (v_filter = 'all' or pp.verification_status::text = v_filter) and pp.active;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pp.id, 'agency_id', pp.agency_id, 'agency_name', a.name,
    'country_code', pp.country_code, 'payout_method', pp.payout_method,
    'account_holder_name', pp.account_holder_name, 'bank_name', pp.bank_name,
    'provider_reference', pp.provider_reference,
    'currency_code', pp.currency_code,
    'verification_status', pp.verification_status,
    'created_at', pp.created_at
  ) order by pp.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.agency_payout_profiles pp
    where (v_filter = 'all' or pp.verification_status::text = v_filter) and pp.active
    order by pp.created_at desc
    limit v_limit offset v_offset
  ) pp
  join public.agencies a on a.id = pp.agency_id;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_agency_payout_profiles(text, integer, integer) from public;
grant execute on function public.admin_agency_payout_profiles(text, integer, integer) to authenticated;

create or replace function public.admin_verify_payout_profile(p_id uuid, p_status text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.agency_payout_profiles;
  v_agency public.agencies;
begin
  perform public.admin_require('agencies.payouts.manage');
  if p_status not in ('verified', 'rejected', 'expired') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into v_profile from public.agency_payout_profiles where id = p_id for update;
  if not found then
    raise exception 'payout_profile_not_found' using errcode = 'P0002';
  end if;
  select * into v_agency from public.agencies where id = v_profile.agency_id;

  update public.agency_payout_profiles
  set verification_status = p_status::public.agency_payout_profile_status,
      active = case when p_status = 'expired' then false else active end,
      updated_at = now()
  where id = p_id
  returning * into v_profile;

  perform public.agency_notify(
    v_agency.owner_user_id, v_agency.id, 'payout_profile_' || p_status,
    'Payout destination update',
    'A payout destination was ' || p_status || '.',
    jsonb_build_object('payout_profile_id', v_profile.id, 'status', p_status, 'reason', p_reason)
  );
  perform public.agency_audit(
    v_agency.id, 'payout_profile_' || p_status, 'agency_payout_profiles', v_profile.id::text,
    null, jsonb_build_object('status', p_status), p_reason, v_uid
  );
  perform public.admin_log('payout_profile_' || p_status, 'agency_payout_profiles', p_id::text,
    null, jsonb_build_object('status', p_status), p_reason);

  return jsonb_build_object('id', v_profile.id, 'verification_status', v_profile.verification_status);
end;
$$;

revoke all on function public.admin_verify_payout_profile(uuid, text, text) from public;
grant execute on function public.admin_verify_payout_profile(uuid, text, text) to authenticated;

create or replace function public.admin_agency_payouts(
  p_status text default 'open',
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
  v_filter text := lower(coalesce(p_status, 'open'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.payouts.manage');

  select count(*) into v_total
  from public.agency_payouts p
  where (v_filter = 'all' or p.payout_status::text = v_filter
    or (v_filter = 'open' and p.payout_status in ('requested', 'under_review', 'approved', 'processing')));

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'agency_id', p.agency_id, 'agency_name', a.name,
    'amount_minor', p.amount_minor, 'currency_code', p.currency_code,
    'payout_method', p.payout_method, 'payout_status', p.payout_status,
    'requested_at', p.requested_at, 'approved_at', p.approved_at,
    'processed_at', p.processed_at, 'payout_reference', p.payout_reference,
    'country_code', pp.country_code, 'account_holder_name', pp.account_holder_name
  ) order by p.requested_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.agency_payouts p
    where (v_filter = 'all' or p.payout_status::text = v_filter
      or (v_filter = 'open' and p.payout_status in ('requested', 'under_review', 'approved', 'processing')))
    order by p.requested_at desc
    limit v_limit offset v_offset
  ) p
  join public.agencies a on a.id = p.agency_id
  join public.agency_payout_profiles pp on pp.id = p.destination_profile_id;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_agency_payouts(text, integer, integer) from public;
grant execute on function public.admin_agency_payouts(text, integer, integer) to authenticated;

create or replace function public.admin_agency_payout_action(
  p_payout_id uuid,
  p_action text,
  p_reason text default null,
  p_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_payout public.agency_payouts;
  v_agency public.agencies;
  v_before public.agency_payout_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reference text := nullif(btrim(coalesce(p_reference, '')), '');
  v_new public.agency_payout_status;
begin
  perform public.admin_require('agencies.payouts.manage');
  select * into v_payout from public.agency_payouts where id = p_payout_id for update;
  if not found then
    raise exception 'payout_not_found' using errcode = 'P0002';
  end if;
  select * into v_agency from public.agencies where id = v_payout.agency_id;
  v_before := v_payout.payout_status;

  if p_action = 'review' then
    v_new := 'under_review';
  elsif p_action = 'approve' then
    perform public.admin_require('agencies.finance');
    v_new := 'approved';
  elsif p_action = 'processing' then
    v_new := 'processing';
  elsif p_action = 'paid' then
    perform public.admin_require('agencies.finance');
    if v_reference is null then
      raise exception 'provider_reference_required' using errcode = '22023';
    end if;
    v_new := 'paid';
  elsif p_action = 'reject' then
    v_new := 'rejected';
  elsif p_action = 'fail' then
    v_new := 'failed';
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  if v_before = 'paid' then
    raise exception 'payout_already_paid' using errcode = '22023';
  end if;
  if v_before in ('rejected', 'cancelled', 'failed') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  update public.agency_payouts
  set payout_status = v_new,
      payout_reference = coalesce(v_reference, payout_reference),
      approved_by = case when v_new = 'approved' then v_uid else approved_by end,
      approved_at = case when v_new = 'approved' then now() else approved_at end,
      processed_by = case when v_new in ('paid', 'rejected', 'failed', 'processing') then v_uid else processed_by end,
      processed_at = case when v_new in ('paid', 'rejected', 'failed', 'processing') then now() else processed_at end,
      failure_reason = case when v_new in ('rejected', 'failed') then v_reason else failure_reason end,
      updated_at = now()
  where id = v_payout.id
  returning * into v_payout;

  insert into public.agency_payout_events (payout_id, agency_id, status, actor_id, provider_reference, reason)
  values (v_payout.id, v_payout.agency_id, v_new, v_uid, v_reference, v_reason);

  if v_new in ('rejected', 'failed', 'cancelled') then
    perform public.agency_wallet_tx(
      v_payout.agency_id, 'payout_released', v_payout.amount_minor, v_payout.currency_code,
      'agency_payouts', v_payout.id,
      'wallet-payout-release:' || v_payout.id::text || ':' || v_new::text,
      'Payout ' || v_new::text
    );
  end if;

  perform public.agency_wallet_refresh(v_payout.agency_id, v_payout.currency_code::text);

  perform public.agency_notify(
    v_agency.owner_user_id, v_payout.agency_id, 'payout_' || v_new::text,
    'Payout status updated',
    'Your payout request is now ' || v_new::text || '.',
    jsonb_build_object(
      'payout_id', v_payout.id, 'status', v_new,
      'amount_minor', v_payout.amount_minor, 'currency', v_payout.currency_code,
      'reason', v_reason
    ),
    'agency-payout-status:' || v_payout.id::text || ':' || v_new::text
  );

  perform public.agency_audit(
    v_payout.agency_id, 'payout_' || v_new::text, 'agency_payouts', v_payout.id::text,
    jsonb_build_object('status', v_before), jsonb_build_object('status', v_new),
    coalesce(v_reason, v_reference), v_uid
  );
  perform public.admin_log('payout_' || v_new::text, 'agency_payouts', v_payout.id::text,
    jsonb_build_object('status', v_before), jsonb_build_object('status', v_new), v_reason);

  return jsonb_build_object(
    'id', v_payout.id, 'payout_status', v_payout.payout_status,
    'payout_reference', v_payout.payout_reference
  );
end;
$$;

revoke all on function public.admin_agency_payout_action(uuid, text, text, text) from public;
grant execute on function public.admin_agency_payout_action(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) Sahtecilik sinyalleri
-- ---------------------------------------------------------------------------

create or replace function public.admin_agency_fraud(p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_rows jsonb;
begin
  perform public.admin_require('agencies.fraud');

  select coalesce(jsonb_agg(jsonb_build_object(
    'attribution_id', x.id, 'agency_id', x.agency_id, 'agency_name', x.agency_name,
    'referred_user_id', x.referred_user_id, 'username', x.username,
    'country_code', x.country_code, 'fraud_status', x.fraud_status,
    'risk_score', x.risk_score, 'attributed_at', x.attributed_at,
    'event_count', x.event_count, 'qualified', x.qualified,
    'commission_minor', x.commission_minor, 'currency_code', x.currency_code
  ) order by x.risk_score desc, x.attributed_at desc), '[]'::jsonb)
  into v_rows
  from (
    select ar.*, a.name as agency_name, p.username, p.country_code,
      (select count(*) from public.agency_referral_events e where e.attribution_id = ar.id) as event_count,
      exists (select 1 from public.agency_referral_events e
        where e.attribution_id = ar.id and e.status = 'qualified') as qualified,
      (select sum(l.commission_amount_minor) from public.agency_commission_ledger l
        where l.source_type = 'referral_event'
          and l.source_transaction_id in (
            select e.id::text from public.agency_referral_events e where e.attribution_id = ar.id
          )) as commission_minor,
      (select l.currency_code from public.agency_commission_ledger l
        where l.source_type = 'referral_event'
          and l.source_transaction_id in (
            select e.id::text from public.agency_referral_events e where e.attribution_id = ar.id
          ) limit 1) as currency_code
    from public.agency_referral_attributions ar
    join public.agencies a on a.id = ar.agency_id
    join public.profiles p on p.id = ar.referred_user_id
    where ar.fraud_status in ('review', 'confirmed') or ar.risk_score >= 50
    order by ar.risk_score desc, ar.attributed_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('rows', v_rows);
end;
$$;

revoke all on function public.admin_agency_fraud(integer, integer) from public;
grant execute on function public.admin_agency_fraud(integer, integer) to authenticated;

create or replace function public.admin_flag_attribution(
  p_attribution_id uuid,
  p_fraud_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_attr public.agency_referral_attributions;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('agencies.fraud');
  if p_fraud_status not in ('clear', 'review', 'confirmed', 'dismissed') then
    raise exception 'invalid_fraud_status' using errcode = '22023';
  end if;
  select * into v_attr from public.agency_referral_attributions where id = p_attribution_id for update;
  if not found then
    raise exception 'attribution_not_found' using errcode = 'P0002';
  end if;

  update public.agency_referral_attributions
  set fraud_status = p_fraud_status::public.agency_fraud_status,
      risk_score = case when p_fraud_status in ('review', 'confirmed') then greatest(risk_score, 50) else 0 end,
      attribution_status = case when p_fraud_status = 'confirmed' then 'rejected'::public.agency_attribution_status
        else attribution_status end,
      correction_reason = coalesce(v_reason, correction_reason),
      reviewed_by = v_uid,
      reviewed_at = now(),
      updated_at = now()
  where id = v_attr.id
  returning * into v_attr;

  if p_fraud_status = 'confirmed' then
    update public.agency_commission_ledger
    set ledger_status = 'on_hold'
    where agency_id = v_attr.agency_id
      and source_type = 'referral_event'
      and source_transaction_id in (
        select e.id::text from public.agency_referral_events e where e.attribution_id = v_attr.id
      )
      and ledger_status in ('pending', 'approved', 'available');

    perform public.agency_wallet_refresh_all(v_attr.agency_id);
    perform public.agency_notify(
      v_attr.referred_user_id, v_attr.agency_id, 'referral_review',
      'Referral review',
      'A referral attribution linked to your account is under review.',
      jsonb_build_object('attribution_id', v_attr.id)
    );
  end if;

  perform public.agency_audit(
    v_attr.agency_id, 'attribution_' || p_fraud_status, 'agency_referral_attributions',
    v_attr.id::text, null, jsonb_build_object('fraud_status', p_fraud_status), v_reason, v_uid
  );
  perform public.admin_log('attribution_' || p_fraud_status, 'agency_referral_attributions',
    v_attr.id::text, null, jsonb_build_object('fraud_status', p_fraud_status), v_reason);

  return jsonb_build_object('id', v_attr.id, 'fraud_status', v_attr.fraud_status,
    'attribution_status', v_attr.attribution_status);
end;
$$;

revoke all on function public.admin_flag_attribution(uuid, text, text) from public;
grant execute on function public.admin_flag_attribution(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 10) Global ayarlar, kur ve raporlar
-- ---------------------------------------------------------------------------

create or replace function public.admin_agency_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.agency_settings;
begin
  perform public.admin_require('agencies.settings');
  select * into v_settings from public.agency_settings where id = 1;
  return to_jsonb(v_settings);
end;
$$;

revoke all on function public.admin_agency_settings() from public;
grant execute on function public.admin_agency_settings() to authenticated;

create or replace function public.admin_update_agency_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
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
      updated_at = now()
  where id = 1
  returning * into v_after;

  if v_after.min_payout_minor <= 0 then
    raise exception 'invalid_min_payout' using errcode = '22023';
  end if;
  if v_after.attribution_window_days < 1 or v_after.attribution_window_days > 365 then
    raise exception 'invalid_attribution_window' using errcode = '22023';
  end if;

  perform public.admin_log('agency_settings_updated', 'agency_settings', '1',
    to_jsonb(v_before), to_jsonb(v_after), null);

  return to_jsonb(v_after);
end;
$$;

revoke all on function public.admin_update_agency_settings(jsonb) from public;
grant execute on function public.admin_update_agency_settings(jsonb) to authenticated;

create or replace function public.admin_set_exchange_rate(
  p_base text,
  p_quote text,
  p_rate_micros bigint,
  p_source text default 'admin_manual'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.exchange_rates;
begin
  perform public.admin_require('agencies.finance');
  v_row := public.upsert_exchange_rate(p_base, p_quote, p_rate_micros, p_source);
  perform public.admin_log('agency_exchange_rate_set', 'exchange_rates', v_row.id::text,
    null, jsonb_build_object('base', v_row.base, 'quote', v_row.quote,
      'rate_micros', v_row.rate_micros, 'source', v_row.source), null);
  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_set_exchange_rate(text, text, bigint, text) from public;
grant execute on function public.admin_set_exchange_rate(text, text, bigint, text) to authenticated;

create or replace function public.admin_agency_report(
  p_from date default (current_date - 30),
  p_to date default current_date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_daily jsonb;
  v_countries jsonb;
  v_top jsonb;
  v_payouts jsonb;
  v_currencies jsonb;
begin
  perform public.admin_require('agencies.finance');

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', d.day, 'referrals', d.referrals, 'qualified', d.qualified,
    'commission_minor', d.commission_minor, 'currency_code', 'USD'
  ) order by d.day), '[]'::jsonb)
  into v_daily
  from (
    select gs::date as day,
      (select count(*) from public.agency_referral_attributions ar
        where ar.attributed_at::date = gs::date) as referrals,
      (select count(*) from public.agency_referral_events e
        where e.status = 'qualified' and e.qualified_at::date = gs::date) as qualified,
      (select coalesce(sum(l.commission_amount_minor), 0) from public.agency_commission_ledger l
        where l.currency_code = 'USD' and l.ledger_status <> 'rejected'
          and l.created_at::date = gs::date) as commission_minor
    from generate_series(p_from, p_to, interval '1 day') gs
  ) d;

  select coalesce(jsonb_agg(jsonb_build_object(
    'country_code', c.country_code, 'agencies', c.agencies, 'referrals', c.referrals,
    'qualified', c.qualified
  ) order by c.referrals desc), '[]'::jsonb)
  into v_countries
  from (
    select a.country_code, count(distinct a.id) as agencies,
      count(ar.id) as referrals,
      count(ar.id) filter (where exists (
        select 1 from public.agency_referral_events e
        where e.attribution_id = ar.id and e.status = 'qualified'
      )) as qualified
    from public.agencies a
    left join public.agency_referral_attributions ar on ar.agency_id = a.id
    group by a.country_code order by count(ar.id) desc
  ) c;

  select coalesce(jsonb_agg(jsonb_build_object(
    'agency_id', t.agency_id, 'agency_name', t.name,
    'commission_minor', t.total, 'currency_code', t.currency_code
  ) order by t.total desc), '[]'::jsonb)
  into v_top
  from (
    select l.agency_id, a.name, sum(l.commission_amount_minor) as total, l.currency_code
    from public.agency_commission_ledger l
    join public.agencies a on a.id = l.agency_id
    where l.created_at::date between p_from and p_to and l.ledger_status <> 'rejected'
    group by l.agency_id, a.name, l.currency_code
    order by total desc limit 10
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object(
    'currency_code', p.currency_code, 'count', p.cnt, 'total_minor', p.total,
    'paid_count', p.paid_cnt, 'paid_minor', p.paid_total
  )), '[]'::jsonb)
  into v_payouts
  from (
    select currency_code, count(*) as cnt, sum(amount_minor) as total,
      count(*) filter (where payout_status = 'paid') as paid_cnt,
      sum(amount_minor) filter (where payout_status = 'paid') as paid_total
    from public.agency_payouts
    where requested_at::date between p_from and p_to
    group by currency_code
  ) p;

  select coalesce(jsonb_agg(jsonb_build_object(
    'currency_code', l.currency_code,
    'pending_minor', l.pending, 'available_minor', l.available,
    'on_hold_minor', l.on_hold, 'paid_minor', l.paid
  )), '[]'::jsonb)
  into v_currencies
  from (
    select currency_code,
      sum(commission_amount_minor) filter (where ledger_status in ('pending','approved')) as pending,
      sum(commission_amount_minor) filter (where ledger_status = 'available') as available,
      sum(commission_amount_minor) filter (where ledger_status = 'on_hold') as on_hold,
      0::bigint as paid
    from public.agency_commission_ledger
    group by currency_code
  ) l;

  return jsonb_build_object(
    'from', p_from, 'to', p_to,
    'daily', v_daily, 'countries', v_countries, 'top_agencies', v_top,
    'payouts', v_payouts, 'currencies', v_currencies
  );
end;
$$;

revoke all on function public.admin_agency_report(date, date) from public;
grant execute on function public.admin_agency_report(date, date) to authenticated;

create or replace function public.admin_agency_audit(
  p_agency_id uuid default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.audit.view');

  select count(*) into v_total
  from public.agency_audit_log l
  where p_agency_id is null or l.agency_id = p_agency_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'agency_id', l.agency_id, 'action', l.action,
    'entity', l.entity, 'entity_id', l.entity_id,
    'before', l.before_data, 'after', l.after_data,
    'reason', l.reason, 'actor_id', l.actor_id, 'created_at', l.created_at
  ) order by l.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.agency_audit_log l
    where p_agency_id is null or l.agency_id = p_agency_id
    order by created_at desc
    limit v_limit offset v_offset
  ) l;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_agency_audit(uuid, integer, integer) from public;
grant execute on function public.admin_agency_audit(uuid, integer, integer) to authenticated;

commit;
