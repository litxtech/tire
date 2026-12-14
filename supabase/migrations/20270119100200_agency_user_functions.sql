-- SIGO GLOBAL AGENCY SYSTEM — kullanıcı, ajans, temsilci ve üretici RPC'leri.
-- Tüm okuma/yazma işlemleri buradan yapılır; tablolara doğrudan erişim yoktur.

begin;

-- ---------------------------------------------------------------------------
-- 1) Ortak JSON üreticileri
-- ---------------------------------------------------------------------------

create or replace function public.agency_public_plan(p_plan public.commission_plans)
returns jsonb
language sql
immutable
as $$
  select case when p_plan.id is null then null else jsonb_build_object(
    'id', p_plan.id,
    'name', p_plan.name,
    'plan_type', p_plan.plan_type,
    'country_code', p_plan.country_code,
    'currency_code', p_plan.currency_code,
    'calculation_method', p_plan.calculation_method,
    'commission_rate_bps', p_plan.commission_rate_bps,
    'fixed_amount_minor', p_plan.fixed_amount_minor,
    'minimum_threshold_minor', p_plan.minimum_threshold_minor,
    'maximum_amount_minor', p_plan.maximum_amount_minor,
    'revenue_basis', p_plan.revenue_basis,
    'qualification_events', to_jsonb(p_plan.qualification_events),
    'tiers', p_plan.tiers,
    'status', p_plan.status,
    'version', p_plan.version,
    'effective_from', p_plan.effective_from,
    'effective_until', p_plan.effective_until
  ) end;
$$;

revoke all on function public.agency_public_plan(public.commission_plans) from public;

create or replace function public.agency_application_json(p_app public.agency_applications)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'id', p_app.id,
    'agency_id', p_app.agency_id,
    'requested_agency_name', p_app.requested_agency_name,
    'legal_name', p_app.legal_name,
    'country_code', p_app.country_code,
    'operating_countries', to_jsonb(p_app.operating_countries),
    'business_type', p_app.business_type,
    'website_url', p_app.website_url,
    'social_links', p_app.social_links,
    'contact_details', p_app.contact_details,
    'business_documents', p_app.business_documents,
    'application_status', p_app.application_status,
    'terms_version', p_app.terms_version,
    'terms_accepted_at', p_app.terms_accepted_at,
    'review_note', p_app.review_note,
    'submitted_at', p_app.submitted_at,
    'reviewed_at', p_app.reviewed_at,
    'created_at', p_app.created_at
  );
$$;

revoke all on function public.agency_application_json(public.agency_applications) from public;

-- ---------------------------------------------------------------------------
-- 2) Oturum ve rol bağlamı (mobil navigasyon)
-- ---------------------------------------------------------------------------

create or replace function public.agency_me()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_app public.agency_applications;
  v_attribution public.agency_referral_attributions;
  v_memberships jsonb;
  v_creators jsonb;
  v_reps jsonb;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_app
  from public.agency_applications
  where applicant_user_id = v_uid
  order by created_at desc
  limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'member_id', am.id,
    'agency_id', a.id,
    'agency_name', a.name,
    'agency_slug', a.slug,
    'agency_status', a.status,
    'verification_status', a.verification_status,
    'role', am.agency_role,
    'member_status', am.status,
    'joined_at', am.joined_at
  ) order by am.created_at desc), '[]'::jsonb)
  into v_memberships
  from public.agency_members am
  join public.agencies a on a.id = am.agency_id
  where am.user_id = v_uid and am.status <> 'removed';

  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', cm.id,
    'agency_id', a.id,
    'agency_name', a.name,
    'creator_status', cm.creator_status,
    'contract_status', cm.contract_status,
    'exclusive', cm.exclusive,
    'commission_plan', public.agency_public_plan(cp),
    'start_date', cm.start_date,
    'end_date', cm.end_date,
    'created_at', cm.created_at
  ) order by cm.created_at desc), '[]'::jsonb)
  into v_creators
  from public.agency_creator_memberships cm
  join public.agencies a on a.id = cm.agency_id
  left join public.commission_plans cp on cp.id = cm.commission_plan_id
  where cm.creator_user_id = v_uid
    and cm.creator_status not in ('rejected');

  select coalesce(jsonb_agg(jsonb_build_object(
    'agency_id', r.agency_id,
    'agency_name', a.name,
    'representative_id', r.id,
    'representative_code', r.representative_code,
    'status', r.status
  ) order by r.created_at desc), '[]'::jsonb)
  into v_reps
  from public.agency_representatives r
  join public.agencies a on a.id = r.agency_id
  where r.user_id = v_uid and r.status <> 'removed';

  select * into v_attribution
  from public.agency_referral_attributions
  where referred_user_id = v_uid and attribution_status = 'active';

  select count(*)::integer into v_unread
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and coalesce((n.data ->> 'agency')::boolean, false);

  return jsonb_build_object(
    'user_id', v_uid,
    'is_platform_admin', public.agency_is_platform_admin(v_uid),
    'application', case when v_app.id is null then null else public.agency_application_json(v_app) end,
    'memberships', v_memberships,
    'creator_memberships', v_creators,
    'representative_roles', v_reps,
    'attribution', case when v_attribution.id is null then null else jsonb_build_object(
      'agency_id', v_attribution.agency_id,
      'agency_name', (select name from public.agencies where id = v_attribution.agency_id),
      'attributed_at', v_attribution.attributed_at,
      'expires_at', v_attribution.attribution_expires_at
    ) end,
    'unread_notifications', v_unread
  );
end;
$$;

revoke all on function public.agency_me() from public;
grant execute on function public.agency_me() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Başvuru akışı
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

create or replace function public.agency_withdraw_application(p_application_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_app public.agency_applications;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_app from public.agency_applications
  where id = p_application_id and applicant_user_id = v_uid;
  if not found then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;
  if v_app.application_status not in ('draft', 'submitted', 'under_review') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  update public.agency_applications
  set application_status = 'withdrawn', updated_at = now()
  where id = v_app.id
  returning * into v_app;

  perform public.agency_audit(
    null, 'application_withdrawn', 'agency_applications', v_app.id::text,
    null, public.agency_application_json(v_app), null, v_uid
  );

  return public.agency_application_json(v_app);
end;
$$;

revoke all on function public.agency_withdraw_application(uuid) from public;
grant execute on function public.agency_withdraw_application(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Ajans paneli ve ekip yönetimi
-- ---------------------------------------------------------------------------

create or replace function public.agency_dashboard(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_agency public.agencies;
  v_plan public.commission_plans;
  v_referrals integer;
  v_registered integer;
  v_qualified integer;
  v_active_users integer;
  v_reps integer;
  v_creators integer;
  v_pending_invites integer;
  v_creator_revenue bigint;
  v_monthly jsonb;
  v_countries jsonb;
  v_wallets jsonb;
  v_ledger_totals jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  select * into v_agency from public.agencies where id = p_agency_id;
  select * into v_plan from public.commission_plans where id = v_agency.commission_plan_id;

  select count(*), count(*) filter (where e.event_type = 'registered'),
         count(*) filter (where e.status = 'qualified')
  into v_referrals, v_registered, v_qualified
  from public.agency_referral_events e
  where e.agency_id = p_agency_id
    and e.event_type <> 'manual';

  select count(*) into v_active_users
  from public.agency_referral_attributions ar
  join public.profiles_private pp on pp.user_id = ar.referred_user_id
  where ar.agency_id = p_agency_id
    and ar.attribution_status = 'active'
    and pp.status = 'active';

  select count(*) into v_reps
  from public.agency_representatives where agency_id = p_agency_id and status = 'active';

  select count(*) into v_creators
  from public.agency_creator_memberships
  where agency_id = p_agency_id and creator_status = 'active';

  select count(*) into v_pending_invites
  from public.agency_creator_memberships
  where agency_id = p_agency_id and creator_status = 'invited';

  select coalesce(sum(commission_amount_minor) filter (where currency_code = 'USD'), 0)
  into v_creator_revenue
  from public.agency_commission_ledger
  where agency_id = p_agency_id and commission_type = 'creator_revenue';

  select coalesce(jsonb_agg(jsonb_build_object(
    'month', to_char(m.month, 'YYYY-MM'),
    'referrals', coalesce(r.cnt, 0),
    'qualified', coalesce(q.cnt, 0)
  ) order by m.month), '[]'::jsonb)
  into v_monthly
  from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m(month)
  left join (
    select date_trunc('month', attributed_at) as month, count(*) as cnt
    from public.agency_referral_attributions
    where agency_id = p_agency_id and attributed_at >= date_trunc('month', now()) - interval '5 months'
    group by 1
  ) r on r.month = m.month
  left join (
    select date_trunc('month', qualified_at) as month, count(*) as cnt
    from public.agency_referral_events
    where agency_id = p_agency_id and status = 'qualified' and qualified_at is not null
    group by 1
  ) q on q.month = m.month;

  select coalesce(jsonb_agg(jsonb_build_object(
    'country_code', c.country_code,
    'referrals', c.referrals,
    'qualified', c.qualified
  ) order by c.referrals desc), '[]'::jsonb)
  into v_countries
  from (
    select coalesce(p.country_code, 'XX') as country_code,
           count(*) as referrals,
           count(*) filter (where exists (
             select 1 from public.agency_referral_events e
             where e.attribution_id = ar.id and e.status = 'qualified'
           )) as qualified
    from public.agency_referral_attributions ar
    join public.profiles p on p.id = ar.referred_user_id
    where ar.agency_id = p_agency_id
    group by 1
    order by 2 desc
    limit 12
  ) c;

  select coalesce(jsonb_agg(jsonb_build_object(
    'currency_code', l.currency_code,
    'pending_minor', coalesce(l.pending, 0),
    'available_minor', coalesce(l.available, 0),
    'on_hold_minor', coalesce(l.on_hold, 0),
    'paid_minor', coalesce(l.paid, 0)
  )), '[]'::jsonb)
  into v_ledger_totals
  from (
    select currency_code,
      sum(commission_amount_minor) filter (where ledger_status in ('pending','approved')) as pending,
      sum(commission_amount_minor) filter (where ledger_status = 'available') as available,
      sum(commission_amount_minor) filter (where ledger_status = 'on_hold') as on_hold,
      0::bigint as paid
    from public.agency_commission_ledger
    where agency_id = p_agency_id
    group by currency_code
  ) l;

  v_wallets := public.agency_wallet_refresh_all(p_agency_id);

  return jsonb_build_object(
    'agency', jsonb_build_object(
      'id', v_agency.id,
      'name', v_agency.name,
      'slug', v_agency.slug,
      'legal_name', v_agency.legal_name,
      'country_code', v_agency.country_code,
      'operating_countries', to_jsonb(v_agency.operating_countries),
      'status', v_agency.status,
      'verification_status', v_agency.verification_status,
      'agency_level', v_agency.agency_level,
      'logo_url', v_agency.logo_url,
      'description', v_agency.description,
      'website_url', v_agency.website_url,
      'contact_email', v_agency.contact_email,
      'contact_phone', v_agency.contact_phone,
      'created_at', v_agency.created_at,
      'approved_at', v_agency.approved_at,
      'commission_plan', public.agency_public_plan(v_plan)
    ),
    'role', v_member.agency_role,
    'stats', jsonb_build_object(
      'referrals', v_referrals,
      'registered', v_registered,
      'qualified', v_qualified,
      'active_users', v_active_users,
      'active_representatives', v_reps,
      'active_creators', v_creators,
      'pending_creator_invites', v_pending_invites,
      'creator_commission_base_usd_minor', v_creator_revenue,
      'conversion_rate_bps', case when v_referrals > 0
        then round(v_qualified::numeric * 10000 / v_referrals)::integer else 0 end
    ),
    'wallets', v_wallets,
    'ledger_totals', v_ledger_totals,
    'monthly', v_monthly,
    'countries', v_countries
  );
end;
$$;

revoke all on function public.agency_dashboard(uuid) from public;
grant execute on function public.agency_dashboard(uuid) to authenticated;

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
    ), 0)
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

create or replace function public.agency_generate_rep_code()
returns text
language plpgsql
volatile
as $$
declare
  v_code text;
begin
  loop
    v_code := 'AG' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.agency_representatives where representative_code = v_code);
  end loop;
  return v_code;
end;
$$;

revoke all on function public.agency_generate_rep_code() from public;

create or replace function public.agency_invite_member(
  p_agency_id uuid,
  p_username text,
  p_role text default 'viewer'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_actor public.agency_members;
  v_target uuid;
  v_agency public.agencies;
  v_existing public.agency_members;
  v_member public.agency_members;
  v_role public.agency_member_role;
begin
  v_actor := public.agency_require_member(p_agency_id, array['owner', 'admin']);
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_role not in ('admin', 'manager', 'representative', 'finance', 'viewer') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  v_role := p_role::public.agency_member_role;

  v_target := public.agency_user_id_by_username(p_username);
  if v_target is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if v_target = v_uid then
    raise exception 'cannot_invite_self' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;

  select * into v_existing from public.agency_members
  where agency_id = p_agency_id and user_id = v_target;

  if found and v_existing.status in ('invited', 'active') then
    raise exception 'member_exists' using errcode = '23505';
  end if;

  if found then
    update public.agency_members
    set agency_role = v_role, status = 'invited', invited_by = v_uid,
        joined_at = null, updated_at = now()
    where id = v_existing.id
    returning * into v_member;
  else
    insert into public.agency_members (agency_id, user_id, agency_role, status, invited_by)
    values (p_agency_id, v_target, v_role, 'invited', v_uid)
    returning * into v_member;
  end if;

  if v_role = 'representative' then
    insert into public.agency_representatives (
      agency_id, user_id, representative_code, status, acquisition_channel
    )
    values (
      p_agency_id, v_target, public.agency_generate_rep_code(), 'invited', 'agency_invite'
    )
    on conflict (agency_id, user_id) do update
    set status = 'invited', updated_at = now();
  end if;

  perform public.agency_notify(
    v_target, p_agency_id, 'team_invitation',
    'Agency team invitation',
    'You were invited to join ' || v_agency.name || ' on Sigo.',
    jsonb_build_object('member_id', v_member.id, 'agency_name', v_agency.name, 'role', v_role),
    'agency-member-invite:' || v_member.id::text
  );

  perform public.agency_audit(
    p_agency_id, 'member_invited', 'agency_members', v_member.id::text,
    null, jsonb_build_object('user_id', v_target, 'role', v_role), null, v_uid
  );

  return jsonb_build_object(
    'member_id', v_member.id, 'user_id', v_target, 'role', v_member.agency_role,
    'status', v_member.status
  );
end;
$$;

revoke all on function public.agency_invite_member(uuid, text, text) from public;
grant execute on function public.agency_invite_member(uuid, text, text) to authenticated;

create or replace function public.agency_respond_member(p_member_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_agency public.agencies;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_member
  from public.agency_members
  where id = p_member_id and user_id = v_uid;
  if not found then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;
  if v_member.status <> 'invited' then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_member.agency_id;

  if coalesce(p_accept, false) then
    update public.agency_members
    set status = 'active', joined_at = now(), updated_at = now()
    where id = v_member.id
    returning * into v_member;

    if v_member.agency_role = 'representative' then
      update public.agency_representatives
      set status = 'active', updated_at = now()
      where agency_id = v_member.agency_id and user_id = v_uid;
    end if;

    perform public.agency_notify(
      v_agency.owner_user_id, v_member.agency_id, 'team_invitation_accepted',
      'Team invitation accepted',
      'A team member accepted your invitation to ' || v_agency.name || '.',
      jsonb_build_object('user_id', v_uid, 'role', v_member.agency_role)
    );
  else
    update public.agency_members
    set status = 'removed', updated_at = now()
    where id = v_member.id
    returning * into v_member;

    update public.agency_representatives
    set status = 'removed', updated_at = now()
    where agency_id = v_member.agency_id and user_id = v_uid;
  end if;

  perform public.agency_audit(
    v_member.agency_id,
    case when p_accept then 'member_invitation_accepted' else 'member_invitation_declined' end,
    'agency_members', v_member.id::text, null, null, null, v_uid
  );

  return jsonb_build_object('member_id', v_member.id, 'status', v_member.status);
end;
$$;

revoke all on function public.agency_respond_member(uuid, boolean) from public;
grant execute on function public.agency_respond_member(uuid, boolean) to authenticated;

create or replace function public.agency_update_member(
  p_member_id uuid,
  p_action text,
  p_role text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_actor public.agency_members;
  v_new_role public.agency_member_role;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_member from public.agency_members where id = p_member_id;
  if not found then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;

  v_actor := public.agency_require_member(v_member.agency_id, array['owner', 'admin']);
  if v_member.agency_role = 'owner' then
    raise exception 'cannot_modify_owner' using errcode = '22023';
  end if;
  if v_member.user_id = v_uid then
    raise exception 'cannot_modify_self' using errcode = '22023';
  end if;

  if p_action = 'suspend' then
    update public.agency_members set status = 'suspended', updated_at = now()
    where id = v_member.id returning * into v_member;
    update public.agency_representatives set status = 'suspended', updated_at = now()
    where agency_id = v_member.agency_id and user_id = v_member.user_id;
  elsif p_action = 'reactivate' then
    update public.agency_members set status = 'active',
      joined_at = coalesce(joined_at, now()), updated_at = now()
    where id = v_member.id returning * into v_member;
    update public.agency_representatives set status = 'active', updated_at = now()
    where agency_id = v_member.agency_id and user_id = v_member.user_id;
  elsif p_action = 'remove' then
    update public.agency_members set status = 'removed', updated_at = now()
    where id = v_member.id returning * into v_member;
    update public.agency_representatives set status = 'removed', updated_at = now()
    where agency_id = v_member.agency_id and user_id = v_member.user_id;
  elsif p_action = 'change_role' then
    if p_role is null or p_role not in ('admin', 'manager', 'representative', 'finance', 'viewer') then
      raise exception 'invalid_role' using errcode = '22023';
    end if;
    v_new_role := p_role::public.agency_member_role;
    update public.agency_members set agency_role = v_new_role, updated_at = now()
    where id = v_member.id returning * into v_member;

    if v_new_role = 'representative' then
      insert into public.agency_representatives (
        agency_id, user_id, representative_code, status, acquisition_channel
      )
      values (
        v_member.agency_id, v_member.user_id, public.agency_generate_rep_code(),
        case when v_member.status = 'active' then 'active' else 'invited' end,
        'role_change'
      )
      on conflict (agency_id, user_id) do update
      set status = case when v_member.status = 'active' then 'active' else 'invited' end,
          updated_at = now();
    end if;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  perform public.agency_notify(
    v_member.user_id, v_member.agency_id, 'team_membership_updated',
    'Agency membership updated',
    'Your role or status in the agency team was updated.',
    jsonb_build_object('role', v_member.agency_role, 'status', v_member.status)
  );

  perform public.agency_audit(
    v_member.agency_id, 'member_' || p_action, 'agency_members', v_member.id::text,
    null, jsonb_build_object('role', v_member.agency_role, 'status', v_member.status), null, v_uid
  );

  return jsonb_build_object(
    'member_id', v_member.id, 'role', v_member.agency_role, 'status', v_member.status
  );
end;
$$;

revoke all on function public.agency_update_member(uuid, text, text) from public;
grant execute on function public.agency_update_member(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Referral kodları, kampanyalar, atıflar
-- ---------------------------------------------------------------------------

create or replace function public.agency_apply_code(p_code text, p_source text default 'code')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_source text := lower(btrim(coalesce(p_source, 'code')));
  v_ref public.agency_referral_codes;
  v_agency public.agencies;
  v_existing public.agency_referral_attributions;
  v_settings public.agency_settings;
  v_country char(2);
  v_attr public.agency_referral_attributions;
  v_is_last_touch boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_code !~ '^[A-Z0-9]{6,16}$' then
    raise exception 'invalid_referral_code' using errcode = '22023';
  end if;
  if v_source not in ('link', 'deeplink', 'code', 'manual', 'store', 'campaign') then
    v_source := 'code';
  end if;

  select * into v_ref
  from public.agency_referral_codes rc
  where rc.code = v_code and rc.status = 'active'
    and rc.valid_from <= now()
    and (rc.valid_until is null or rc.valid_until > now());
  if not found then
    raise exception 'invalid_referral_code' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_ref.agency_id;
  if v_agency.status <> 'active' then
    raise exception 'agency_not_active' using errcode = '22023';
  end if;

  if v_agency.owner_user_id = v_uid
     or exists (select 1 from public.agency_representatives r
                where r.agency_id = v_agency.id and r.user_id = v_uid)
     or exists (select 1 from public.agency_creator_memberships cm
                where cm.agency_id = v_agency.id and cm.creator_user_id = v_uid) then
    raise exception 'self_referral_not_allowed' using errcode = '22023';
  end if;

  select country_code into v_country from public.profiles where id = v_uid;

  if v_ref.country_code is not null and v_country is not null
     and v_ref.country_code <> v_country then
    raise exception 'referral_country_mismatch' using errcode = '22023';
  end if;

  select * into v_settings from public.agency_settings where id = 1;

  select * into v_existing
  from public.agency_referral_attributions
  where referred_user_id = v_uid and attribution_status = 'active';

  if found then
    if v_settings.attribution_model <> 'last_touch'
       or v_existing.agency_id = v_ref.agency_id then
      return jsonb_build_object(
        'already_attributed', true,
        'agency_id', v_existing.agency_id,
        'agency_name', (select name from public.agencies where id = v_existing.agency_id),
        'attribution_id', v_existing.id
      );
    end if;
  end if;

  v_is_last_touch := found and v_settings.attribution_model = 'last_touch';

  if v_is_last_touch then
    update public.agency_referral_attributions
    set attribution_status = 'replaced'
    where id = v_existing.id;
  end if;

  insert into public.agency_referral_attributions (
    referred_user_id, agency_id, representative_id, referral_code_id,
    acquisition_source, attribution_method, attribution_status,
    attribution_expires_at, risk_score
  )
  values (
    v_uid, v_ref.agency_id, v_ref.representative_id, v_ref.id,
    v_source,
    case when v_is_last_touch then 'last_touch' else 'first_touch' end,
    'active', now() + make_interval(days => coalesce(v_settings.attribution_window_days, 30)),
    0
  )
  returning * into v_attr;

  if v_is_last_touch then
    update public.agency_referral_attributions
    set replaced_by_id = v_attr.id,
        correction_reason = 'last_touch_attribution'
    where id = v_existing.id;
  end if;

  perform public.agency_audit(
    v_ref.agency_id, 'referral_attributed', 'agency_referral_attributions', v_attr.id::text,
    case when v_is_last_touch then jsonb_build_object('replaced_id', v_existing.id) else null end,
    jsonb_build_object('code', v_code, 'source', v_source), null, v_uid
  );

  perform public.agency_record_referral_event(v_uid, 'registered', v_attr.id::text, 0, 'USD');

  return jsonb_build_object(
    'already_attributed', false,
    'agency_id', v_ref.agency_id,
    'agency_name', v_agency.name,
    'attribution_id', v_attr.id
  );
exception
  when unique_violation then
    return jsonb_build_object('already_attributed', true);
end;
$$;

revoke all on function public.agency_apply_code(text, text) from public;
grant execute on function public.agency_apply_code(text, text) to authenticated;

create or replace function public.agency_campaigns(p_agency_id uuid)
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
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer', 'representative']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'code', c.code,
    'name', c.name,
    'status', c.status,
    'country_code', c.country_code,
    'language_code', c.language_code,
    'starts_at', c.starts_at,
    'ends_at', c.ends_at,
    'created_at', c.created_at,
    'codes', (select count(*) from public.agency_referral_codes rc where rc.campaign_id = c.id),
    'attributions', (
      select count(*) from public.agency_referral_attributions ar
      where ar.referral_code_id in (select id from public.agency_referral_codes where campaign_id = c.id)
    )
  ) order by c.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_campaigns c
  where c.agency_id = p_agency_id;

  return v_rows;
end;
$$;

revoke all on function public.agency_campaigns(uuid) from public;
grant execute on function public.agency_campaigns(uuid) to authenticated;

create or replace function public.agency_create_campaign(p_agency_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_code text := lower(btrim(coalesce(p_data ->> 'code', '')));
  v_name text := btrim(coalesce(p_data ->> 'name', ''));
  v_country text := nullif(upper(btrim(coalesce(p_data ->> 'country_code', ''))), '');
  v_row public.agency_campaigns;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'invalid_campaign_name' using errcode = '22023';
  end if;
  if v_code !~ '^[a-z0-9][a-z0-9-]{2,39}$' then
    v_code := public.agency_slugify(v_name) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;

  begin
    insert into public.agency_campaigns (
      agency_id, code, name, status, country_code, language_code,
      starts_at, ends_at, created_by
    )
    values (
      p_agency_id, v_code, v_name,
      case when coalesce((p_data ->> 'activate')::boolean, false) then 'active' else 'draft' end,
      v_country::char(2),
      nullif(btrim(coalesce(p_data ->> 'language_code', '')), ''),
      now(),
      nullif(btrim(coalesce(p_data ->> 'ends_at', '')), '')::timestamptz,
      v_uid
    )
    returning * into v_row;
  exception when unique_violation then
    raise exception 'campaign_code_exists' using errcode = '23505';
  end;

  perform public.agency_audit(
    p_agency_id, 'campaign_created', 'agency_campaigns', v_row.id::text,
    null, jsonb_build_object('code', v_row.code, 'name', v_row.name), null, v_uid
  );

  return jsonb_build_object(
    'id', v_row.id, 'code', v_row.code, 'name', v_row.name, 'status', v_row.status
  );
end;
$$;

revoke all on function public.agency_create_campaign(uuid, jsonb) from public;
grant execute on function public.agency_create_campaign(uuid, jsonb) to authenticated;

create or replace function public.agency_update_campaign(p_campaign_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.agency_campaigns;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_row from public.agency_campaigns where id = p_campaign_id;
  if not found then
    raise exception 'campaign_not_found' using errcode = 'P0002';
  end if;
  perform public.agency_require_member(v_row.agency_id, array['owner', 'admin', 'manager']);
  if p_status not in ('draft', 'active', 'paused', 'ended') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  update public.agency_campaigns
  set status = p_status, updated_at = now()
  where id = v_row.id
  returning * into v_row;

  perform public.agency_audit(
    v_row.agency_id, 'campaign_status_changed', 'agency_campaigns', v_row.id::text,
    null, jsonb_build_object('status', v_row.status), null, v_uid
  );

  return jsonb_build_object('id', v_row.id, 'status', v_row.status);
end;
$$;

revoke all on function public.agency_update_campaign(uuid, text) from public;
grant execute on function public.agency_update_campaign(uuid, text) to authenticated;

create or replace function public.agency_generate_referral_code(p_agency_id uuid)
returns text
language plpgsql
volatile
as $$
declare
  v_code text;
begin
  loop
    v_code := 'AG' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.agency_referral_codes where code = v_code);
  end loop;
  return v_code;
end;
$$;

revoke all on function public.agency_generate_referral_code(uuid) from public;

create or replace function public.agency_codes(p_agency_id uuid)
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
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer', 'representative']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', rc.id,
    'code', rc.code,
    'status', rc.status,
    'country_code', rc.country_code,
    'language_code', rc.language_code,
    'valid_from', rc.valid_from,
    'valid_until', rc.valid_until,
    'created_at', rc.created_at,
    'campaign_id', rc.campaign_id,
    'campaign_name', c.name,
    'representative_id', rc.representative_id,
    'representative_username', p.username,
    'attributions', coalesce((
      select count(*) from public.agency_referral_attributions ar
      where ar.referral_code_id = rc.id
    ), 0)
  ) order by rc.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_referral_codes rc
  left join public.agency_campaigns c on c.id = rc.campaign_id
  left join public.agency_representatives r on r.id = rc.representative_id
  left join public.profiles p on p.id = r.user_id
  where rc.agency_id = p_agency_id
    and (v_member.agency_role <> 'representative'
         or rc.representative_id in (
           select id from public.agency_representatives
           where agency_id = p_agency_id and user_id = (select auth.uid())
         ));

  return v_rows;
end;
$$;

revoke all on function public.agency_codes(uuid) from public;
grant execute on function public.agency_codes(uuid) to authenticated;

create or replace function public.agency_create_code(p_agency_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_rep public.agency_representatives;
  v_campaign public.agency_campaigns;
  v_rep_id uuid := nullif(p_data ->> 'representative_id', '')::uuid;
  v_campaign_id uuid := nullif(p_data ->> 'campaign_id', '')::uuid;
  v_country text := nullif(upper(btrim(coalesce(p_data ->> 'country_code', ''))), '');
  v_days integer := coalesce(nullif(p_data ->> 'valid_days', '')::integer, 0);
  v_code text := upper(btrim(coalesce(p_data ->> 'code', '')));
  v_row public.agency_referral_codes;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);

  if v_rep_id is not null then
    select * into v_rep from public.agency_representatives
    where id = v_rep_id and agency_id = p_agency_id;
    if not found then
      raise exception 'representative_not_found' using errcode = 'P0002';
    end if;
  end if;

  if v_campaign_id is not null then
    select * into v_campaign from public.agency_campaigns
    where id = v_campaign_id and agency_id = p_agency_id;
    if not found then
      raise exception 'campaign_not_found' using errcode = 'P0002';
    end if;
  end if;

  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;
  if v_days < 0 or v_days > 365 then
    raise exception 'invalid_valid_days' using errcode = '22023';
  end if;

  if v_code = '' then
    v_code := public.agency_generate_referral_code(p_agency_id);
  elsif v_code !~ '^[A-Z0-9]{6,16}$' then
    raise exception 'invalid_referral_code' using errcode = '22023';
  end if;

  if (select count(*) from public.agency_referral_codes where agency_id = p_agency_id) >= 500 then
    raise exception 'referral_code_limit' using errcode = '22023';
  end if;

  begin
    insert into public.agency_referral_codes (
      code, agency_id, representative_id, campaign_id, country_code,
      language_code, status, valid_from, valid_until, created_by
    )
    values (
      v_code, p_agency_id, v_rep_id, v_campaign_id, v_country::char(2),
      nullif(btrim(coalesce(p_data ->> 'language_code', '')), ''),
      'active', now(),
      case when v_days > 0 then now() + make_interval(days => v_days) else null end,
      v_uid
    )
    returning * into v_row;
  exception when unique_violation then
    raise exception 'referral_code_exists' using errcode = '23505';
  end;

  perform public.agency_audit(
    p_agency_id, 'referral_code_created', 'agency_referral_codes', v_row.id::text,
    null, jsonb_build_object('code', v_row.code, 'representative_id', v_rep_id), null, v_uid
  );

  return jsonb_build_object(
    'id', v_row.id,
    'code', v_row.code,
    'status', v_row.status,
    'valid_until', v_row.valid_until
  );
end;
$$;

revoke all on function public.agency_create_code(uuid, jsonb) from public;
grant execute on function public.agency_create_code(uuid, jsonb) to authenticated;

create or replace function public.agency_update_code(p_code_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.agency_referral_codes;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_row from public.agency_referral_codes where id = p_code_id;
  if not found then
    raise exception 'referral_code_not_found' using errcode = 'P0002';
  end if;
  perform public.agency_require_member(v_row.agency_id, array['owner', 'admin', 'manager']);
  if p_status not in ('active', 'paused', 'expired') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  update public.agency_referral_codes
  set status = p_status
  where id = v_row.id
  returning * into v_row;

  perform public.agency_audit(
    v_row.agency_id, 'referral_code_status_changed', 'agency_referral_codes', v_row.id::text,
    null, jsonb_build_object('status', v_row.status), null, v_uid
  );

  return jsonb_build_object('id', v_row.id, 'status', v_row.status);
end;
$$;

revoke all on function public.agency_update_code(uuid, text) from public;
grant execute on function public.agency_update_code(uuid, text) to authenticated;

create or replace function public.agency_attributions(
  p_agency_id uuid,
  p_filter text default 'all',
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
  v_member public.agency_members;
  v_total integer;
  v_rows jsonb;
  v_filter text := lower(coalesce(p_filter, 'all'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  select count(*) into v_total
  from public.agency_referral_attributions ar
  where ar.agency_id = p_agency_id
    and (v_filter = 'all'
      or (v_filter = 'qualified' and exists (
        select 1 from public.agency_referral_events e
        where e.attribution_id = ar.id and e.status = 'qualified'))
      or (v_filter = 'pending' and not exists (
        select 1 from public.agency_referral_events e
        where e.attribution_id = ar.id and e.status = 'qualified'))
      or (v_filter = 'review' and ar.fraud_status = 'review'));

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id,
    'user_id', x.referred_user_id,
    'username', x.username,
    'country_code', x.country_code,
    'attributed_at', x.attributed_at,
    'expires_at', x.attribution_expires_at,
    'acquisition_source', x.acquisition_source,
    'status', x.attribution_status,
    'fraud_status', x.fraud_status,
    'risk_score', x.risk_score,
    'representative_username', x.representative_username,
    'code', x.code,
    'registered_at', x.registered_at,
    'qualified_at', x.qualified_at,
    'commission_minor', x.commission_minor,
    'currency_code', x.currency_code
  ) order by x.attributed_at desc), '[]'::jsonb)
  into v_rows
  from (
    select ar.*, p.username, p.country_code,
      rp.username as representative_username,
      rc.code,
      (select min(e.created_at) from public.agency_referral_events e
        where e.attribution_id = ar.id and e.event_type = 'registered') as registered_at,
      (select min(e.qualified_at) from public.agency_referral_events e
        where e.attribution_id = ar.id and e.status = 'qualified') as qualified_at,
      (select sum(l.commission_amount_minor) from public.agency_commission_ledger l
        where l.source_type = 'referral_event'
          and l.source_transaction_id in (
            select e.id::text from public.agency_referral_events e where e.attribution_id = ar.id
          )) as commission_minor,
      (select l.currency_code from public.agency_commission_ledger l
        where l.source_type = 'referral_event'
          and l.source_transaction_id in (
            select e.id::text from public.agency_referral_events e where e.attribution_id = ar.id
          )
        limit 1) as currency_code
    from public.agency_referral_attributions ar
    join public.profiles p on p.id = ar.referred_user_id
    left join public.agency_representatives r on r.id = ar.representative_id
    left join public.profiles rp on rp.id = r.user_id
    left join public.agency_referral_codes rc on rc.id = ar.referral_code_id
    where ar.agency_id = p_agency_id
      and (v_filter = 'all'
        or (v_filter = 'qualified' and exists (
          select 1 from public.agency_referral_events e
          where e.attribution_id = ar.id and e.status = 'qualified'))
        or (v_filter = 'pending' and not exists (
          select 1 from public.agency_referral_events e
          where e.attribution_id = ar.id and e.status = 'qualified'))
        or (v_filter = 'review' and ar.fraud_status = 'review'))
    order by ar.attributed_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object(
    'rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset
  );
end;
$$;

revoke all on function public.agency_attributions(uuid, text, integer, integer) from public;
grant execute on function public.agency_attributions(uuid, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Kazanç, cüzdan, ödeme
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

  return jsonb_build_object(
    'role', v_member.agency_role,
    'wallets', v_wallets,
    'transactions', v_tx,
    'min_payout_minor', (select min_payout_minor from public.agency_settings where id = 1)
  );
end;
$$;

revoke all on function public.agency_wallet(uuid) from public;
grant execute on function public.agency_wallet(uuid) to authenticated;

create or replace function public.agency_ledger(
  p_agency_id uuid,
  p_status text default 'all',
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
  v_member public.agency_members;
  v_filter text := lower(coalesce(p_status, 'all'));
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'finance', 'viewer']
  );

  select count(*) into v_total
  from public.agency_commission_ledger l
  where l.agency_id = p_agency_id
    and (v_filter = 'all' or l.ledger_status::text = v_filter);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id,
    'commission_type', x.commission_type,
    'source_type', x.source_type,
    'source_transaction_id', x.source_transaction_id,
    'gross_amount_minor', x.gross_amount_minor,
    'eligible_base_minor', x.eligible_base_minor,
    'commission_rate_bps', x.commission_rate_bps,
    'commission_amount_minor', x.commission_amount_minor,
    'currency_code', x.currency_code,
    'ledger_status', x.ledger_status,
    'reference_period', x.reference_period,
    'plan_name', x.plan_name,
    'creator_username', x.creator_username,
    'representative_username', x.representative_username,
    'created_at', x.created_at,
    'settled_at', x.settled_at
  ) order by x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select l.*, cp.name as plan_name, p.username as creator_username,
      rp.username as representative_username
    from public.agency_commission_ledger l
    left join public.commission_plans cp on cp.id = l.commission_plan_id
    left join public.profiles p on p.id = l.creator_user_id
    left join public.agency_representatives r on r.id = l.representative_id
    left join public.profiles rp on rp.id = r.user_id
    where l.agency_id = p_agency_id
      and (v_filter = 'all' or l.ledger_status::text = v_filter)
    order by l.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object(
    'rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset
  );
end;
$$;

revoke all on function public.agency_ledger(uuid, text, integer, integer) from public;
grant execute on function public.agency_ledger(uuid, text, integer, integer) to authenticated;

create or replace function public.agency_payout_profiles(p_agency_id uuid)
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
    p_agency_id, array['owner', 'admin', 'finance', 'viewer']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pp.id,
    'country_code', pp.country_code,
    'payout_method', pp.payout_method,
    'account_holder_name', pp.account_holder_name,
    'bank_name', pp.bank_name,
    'provider_reference_masked', case when pp.provider_reference is null then null
      else left(pp.provider_reference, 4) || '••••' || right(pp.provider_reference, 2) end,
    'currency_code', pp.currency_code,
    'verification_status', pp.verification_status,
    'active', pp.active,
    'created_at', pp.created_at
  ) order by pp.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_payout_profiles pp
  where pp.agency_id = p_agency_id and pp.active;

  return v_rows;
end;
$$;

revoke all on function public.agency_payout_profiles(uuid) from public;
grant execute on function public.agency_payout_profiles(uuid) to authenticated;

create or replace function public.agency_save_payout_profile(p_agency_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_method text := lower(btrim(coalesce(p_data ->> 'payout_method', '')));
  v_country text := upper(btrim(coalesce(p_data ->> 'country_code', '')));
  v_holder text := btrim(coalesce(p_data ->> 'account_holder_name', ''));
  v_bank text := nullif(btrim(coalesce(p_data ->> 'bank_name', '')), '');
  v_ref text := nullif(btrim(coalesce(p_data ->> 'provider_reference', '')), '');
  v_currency text := upper(btrim(coalesce(p_data ->> 'currency_code', 'USD')));
  v_details jsonb := coalesce(p_data -> 'destination_details', '{}'::jsonb);
  v_row public.agency_payout_profiles;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'finance']);

  if v_method not in ('bank_transfer', 'iban', 'local_transfer', 'mobile_money',
      'paypal', 'wise', 'payoneer', 'usdc', 'manual') then
    raise exception 'invalid_payout_method' using errcode = '22023';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;
  if char_length(v_holder) < 2 or char_length(v_holder) > 120 then
    raise exception 'invalid_account_holder' using errcode = '22023';
  end if;
  if jsonb_typeof(v_details) <> 'object' then
    raise exception 'invalid_payout_profile' using errcode = '22023';
  end if;
  if v_ref is null then
    raise exception 'provider_reference_required' using errcode = '22023';
  end if;
  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency_code' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.agency_payout_profiles pp
    where pp.agency_id = p_agency_id and pp.active
      and lower(pp.provider_reference) = lower(v_ref)
  ) then
    raise exception 'payout_profile_exists' using errcode = '23505';
  end if;

  insert into public.agency_payout_profiles (
    agency_id, country_code, payout_method, account_holder_name, bank_name,
    provider_reference, destination_details, currency_code, verification_status
  )
  values (
    p_agency_id, v_country::char(2), v_method, v_holder, v_bank,
    v_ref, v_details, v_currency::char(3), 'pending'
  )
  returning * into v_row;

  perform public.agency_audit(
    p_agency_id, 'payout_profile_created', 'agency_payout_profiles', v_row.id::text,
    null, jsonb_build_object('payout_method', v_method, 'country_code', v_country), null, v_uid
  );

  perform public.agency_notify_admins(
    p_agency_id, 'payout_profile_review',
    'Payout profile awaiting verification',
    'An agency added a payout destination that needs compliance verification.',
    jsonb_build_object('payout_profile_id', v_row.id, 'agency_id', p_agency_id)
  );

  return jsonb_build_object(
    'id', v_row.id, 'verification_status', v_row.verification_status,
    'payout_method', v_row.payout_method, 'currency_code', v_row.currency_code
  );
end;
$$;

revoke all on function public.agency_save_payout_profile(uuid, jsonb) from public;
grant execute on function public.agency_save_payout_profile(uuid, jsonb) to authenticated;

create or replace function public.agency_request_payout(
  p_agency_id uuid,
  p_profile_id uuid,
  p_amount_minor bigint,
  p_client_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_agency public.agencies;
  v_profile public.agency_payout_profiles;
  v_settings public.agency_settings;
  v_wallet public.agency_wallets;
  v_payout public.agency_payouts;
  v_existing_payout_id uuid;
  v_existing_payout_status public.agency_payout_status;
  v_min_usd bigint;
  v_amount_usd bigint;
  v_fx jsonb;
  v_ref text := btrim(coalesce(p_client_reference, ''));
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'finance']);

  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if char_length(v_ref) < 8 or char_length(v_ref) > 120 then
    raise exception 'invalid_client_reference' using errcode = '22023';
  end if;

  select id, payout_status into v_existing_payout_id, v_existing_payout_status
  from public.agency_payouts
  where agency_id = p_agency_id and client_reference = v_ref;
  if found then
    return jsonb_build_object(
      'duplicate', true, 'id', v_existing_payout_id, 'payout_status', v_existing_payout_status
    );
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if v_agency.status <> 'active' then
    raise exception 'agency_not_active' using errcode = '22023';
  end if;
  if v_agency.verification_status <> 'verified' then
    raise exception 'agency_verification_required' using errcode = '22023';
  end if;

  select * into v_profile from public.agency_payout_profiles
  where id = p_profile_id and agency_id = p_agency_id and active;
  if not found then
    raise exception 'payout_profile_not_found' using errcode = 'P0002';
  end if;
  if v_profile.verification_status <> 'verified' then
    raise exception 'payout_profile_not_verified' using errcode = '22023';
  end if;

  select * into v_settings from public.agency_settings where id = 1;

  -- Minimum, varsayılan para biriminde tanımlıdır; ödeme para birimine çevrilir.
  v_fx := public.agency_fx_lookup('USD', v_profile.currency_code::text);
  if v_fx is null then
    raise exception 'exchange_rate_required' using errcode = '22023';
  end if;
  v_min_usd := v_settings.min_payout_minor;
  v_amount_usd := public.agency_convert_minor(
    p_amount_minor, (public.agency_fx_lookup(v_profile.currency_code::text, 'USD') ->> 'rate_micros')::bigint
  );
  if coalesce(v_amount_usd, 0) < v_min_usd then
    raise exception 'below_minimum_payout' using errcode = '22023';
  end if;

  perform public.agency_wallet_refresh(p_agency_id, v_profile.currency_code::text);
  select * into v_wallet from public.agency_wallets
  where agency_id = p_agency_id and currency_code = v_profile.currency_code
  for update;

  if v_wallet.id is null or v_wallet.available_balance_minor < p_amount_minor then
    raise exception 'insufficient_available_balance' using errcode = '22023';
  end if;

  begin
    insert into public.agency_payouts (
      agency_id, amount_minor, currency_code, payout_method, payout_provider,
      destination_profile_id, payout_status, requested_by, client_reference,
      idempotency_key
    )
    values (
      p_agency_id, p_amount_minor, v_profile.currency_code, v_profile.payout_method,
      v_settings.payout_provider, v_profile.id, 'requested', v_uid, v_ref,
      'agency-payout:' || p_agency_id::text || ':' || v_ref
    )
    returning * into v_payout;
  exception when unique_violation then
    return jsonb_build_object('duplicate', true);
  end;

  insert into public.agency_payout_events (payout_id, agency_id, status, actor_id)
  values (v_payout.id, p_agency_id, 'requested', v_uid);

  perform public.agency_wallet_tx(
    p_agency_id, 'payout_reserved', -p_amount_minor, v_profile.currency_code,
    'agency_payouts', v_payout.id,
    'wallet-payout-reserve:' || v_payout.id::text, 'Payout requested'
  );

  perform public.agency_wallet_refresh(p_agency_id, v_profile.currency_code::text);

  perform public.agency_notify(
    v_agency.owner_user_id, p_agency_id, 'payout_requested',
    'Payout requested',
    'A payout request was submitted and is awaiting finance review.',
    jsonb_build_object(
      'payout_id', v_payout.id,
      'amount_minor', p_amount_minor,
      'currency', v_profile.currency_code
    ),
    'agency-payout-notify:' || v_payout.id::text
  );

  perform public.agency_notify_admins(
    p_agency_id, 'payout_requested',
    'Agency payout request',
    'An agency requested a payout. Finance approval is required.',
    jsonb_build_object('payout_id', v_payout.id, 'amount_minor', p_amount_minor,
      'currency', v_profile.currency_code)
  );

  perform public.agency_audit(
    p_agency_id, 'payout_requested', 'agency_payouts', v_payout.id::text,
    null, jsonb_build_object('amount_minor', p_amount_minor, 'currency', v_profile.currency_code),
    null, v_uid
  );

  return jsonb_build_object(
    'id', v_payout.id,
    'payout_status', v_payout.payout_status,
    'amount_minor', v_payout.amount_minor,
    'currency_code', v_payout.currency_code,
    'requested_at', v_payout.requested_at
  );
end;
$$;

revoke all on function public.agency_request_payout(uuid, uuid, bigint, text) from public;
grant execute on function public.agency_request_payout(uuid, uuid, bigint, text) to authenticated;

create or replace function public.agency_payouts(
  p_agency_id uuid,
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
  v_member public.agency_members;
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'finance', 'viewer']
  );

  select count(*) into v_total from public.agency_payouts where agency_id = p_agency_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'amount_minor', p.amount_minor,
    'currency_code', p.currency_code,
    'payout_method', p.payout_method,
    'payout_status', p.payout_status,
    'payout_reference', p.payout_reference,
    'requested_at', p.requested_at,
    'approved_at', p.approved_at,
    'processed_at', p.processed_at,
    'failure_reason', p.failure_reason,
    'provider_reference_masked', case when pp.provider_reference is null then null
      else left(pp.provider_reference, 4) || '••••' end
  ) order by p.requested_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.agency_payouts
    where agency_id = p_agency_id
    order by requested_at desc
    limit v_limit offset v_offset
  ) p
  left join public.agency_payout_profiles pp on pp.id = p.destination_profile_id;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.agency_payouts(uuid, integer, integer) from public;
grant execute on function public.agency_payouts(uuid, integer, integer) to authenticated;

create or replace function public.agency_cancel_payout(p_payout_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_payout public.agency_payouts;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_payout from public.agency_payouts where id = p_payout_id;
  if not found then
    raise exception 'payout_not_found' using errcode = 'P0002';
  end if;
  perform public.agency_require_member(v_payout.agency_id, array['owner', 'admin', 'finance']);
  if v_payout.payout_status not in ('requested', 'under_review') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  update public.agency_payouts
  set payout_status = 'cancelled', processed_by = v_uid, processed_at = now(),
      updated_at = now()
  where id = v_payout.id
  returning * into v_payout;

  insert into public.agency_payout_events (payout_id, agency_id, status, actor_id, reason)
  values (v_payout.id, v_payout.agency_id, 'cancelled', v_uid, 'cancelled_by_agency');

  perform public.agency_wallet_tx(
    v_payout.agency_id, 'payout_released', v_payout.amount_minor, v_payout.currency_code,
    'agency_payouts', v_payout.id,
    'wallet-payout-cancel:' || v_payout.id::text, 'Payout cancelled'
  );
  perform public.agency_wallet_refresh(v_payout.agency_id, v_payout.currency_code::text);

  perform public.agency_audit(
    v_payout.agency_id, 'payout_cancelled', 'agency_payouts', v_payout.id::text, null, null, null, v_uid
  );

  return jsonb_build_object('id', v_payout.id, 'payout_status', v_payout.payout_status);
end;
$$;

revoke all on function public.agency_cancel_payout(uuid) from public;
grant execute on function public.agency_cancel_payout(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Ajans ayarları, sözleşmeler, bildirimler
-- ---------------------------------------------------------------------------

create or replace function public.agency_settings_for(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_agency public.agencies;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'viewer']);
  select * into v_agency from public.agencies where id = p_agency_id;

  return jsonb_build_object(
    'agency', jsonb_build_object(
      'id', v_agency.id,
      'name', v_agency.name,
      'slug', v_agency.slug,
      'legal_name', v_agency.legal_name,
      'country_code', v_agency.country_code,
      'operating_countries', to_jsonb(v_agency.operating_countries),
      'primary_language', v_agency.primary_language,
      'supported_languages', to_jsonb(v_agency.supported_languages),
      'logo_url', v_agency.logo_url,
      'description', v_agency.description,
      'website_url', v_agency.website_url,
      'contact_email', v_agency.contact_email,
      'contact_phone', v_agency.contact_phone,
      'status', v_agency.status,
      'verification_status', v_agency.verification_status,
      'created_at', v_agency.created_at
    ),
    'role', v_member.agency_role
  );
end;
$$;

revoke all on function public.agency_settings_for(uuid) from public;
grant execute on function public.agency_settings_for(uuid) to authenticated;

create or replace function public.agency_update_settings(p_agency_id uuid, p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_agency public.agencies;
  v_countries text[];
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin']);
  select * into v_agency from public.agencies where id = p_agency_id;

  if p_patch ? 'operating_countries' then
    select coalesce(array_agg(upper(value)), '{}'::text[])
    into v_countries
    from jsonb_array_elements_text(coalesce(p_patch -> 'operating_countries', '[]'::jsonb)) value
    where upper(value) ~ '^[A-Z]{2}$';
    if cardinality(v_countries) = 0 then
      raise exception 'invalid_operating_countries' using errcode = '22023';
    end if;
  end if;

  update public.agencies
  set name = coalesce(nullif(btrim(p_patch ->> 'name'), ''), name),
      legal_name = case when p_patch ? 'legal_name'
        then nullif(btrim(p_patch ->> 'legal_name'), '') else legal_name end,
      description = case when p_patch ? 'description'
        then nullif(btrim(p_patch ->> 'description'), '') else description end,
      website_url = case when p_patch ? 'website_url'
        then nullif(btrim(p_patch ->> 'website_url'), '') else website_url end,
      contact_email = coalesce(nullif(btrim(p_patch ->> 'contact_email'), ''), contact_email),
      contact_phone = case when p_patch ? 'contact_phone'
        then nullif(btrim(p_patch ->> 'contact_phone'), '') else contact_phone end,
      logo_url = case when p_patch ? 'logo_url'
        then nullif(btrim(p_patch ->> 'logo_url'), '') else logo_url end,
      operating_countries = coalesce(v_countries, operating_countries),
      primary_language = coalesce(nullif(btrim(p_patch ->> 'primary_language'), ''), primary_language),
      updated_at = now()
  where id = p_agency_id
  returning * into v_agency;

  perform public.agency_audit(
    p_agency_id, 'agency_settings_updated', 'agencies', p_agency_id::text,
    null, jsonb_build_object('name', v_agency.name), null, v_uid
  );

  return public.agency_settings_for(p_agency_id);
end;
$$;

revoke all on function public.agency_update_settings(uuid, jsonb) from public;
grant execute on function public.agency_update_settings(uuid, jsonb) to authenticated;

create or replace function public.agency_agreements_for(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_agency_agreement public.agency_agreements;
  v_agency_version public.agency_agreement_versions;
  v_creator_agreement public.creator_agreements;
  v_creator_version public.creator_agreement_versions;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer', 'representative']
  );

  select * into v_agency_agreement from public.agency_agreements where agency_id = p_agency_id;
  select * into v_agency_version from public.agency_agreement_versions
  where id = v_agency_agreement.current_version_id;

  select * into v_creator_agreement from public.creator_agreements
  where agency_id = p_agency_id or agency_id is null
  order by agency_id nulls last
  limit 1;
  select * into v_creator_version from public.creator_agreement_versions
  where id = v_creator_agreement.current_version_id;

  return jsonb_build_object(
    'agency_agreement', case when v_agency_version.id is null then null else jsonb_build_object(
      'version_id', v_agency_version.id,
      'version', v_agency_version.version,
      'title', v_agency_agreement.title,
      'body_md', v_agency_version.body_md,
      'terms_hash', v_agency_version.terms_hash,
      'effective_from', v_agency_version.effective_from,
      'accepted', exists (
        select 1 from public.agreement_acceptances aa
        where aa.agreement_kind = 'agency'
          and aa.agency_version_id = v_agency_version.id
          and aa.user_id = v_uid
      )
    ) end,
    'creator_agreement', case when v_creator_version.id is null then null else jsonb_build_object(
      'version_id', v_creator_version.id,
      'version', v_creator_version.version,
      'title', v_creator_agreement.title,
      'body_md', v_creator_version.body_md,
      'terms_hash', v_creator_version.terms_hash,
      'effective_from', v_creator_version.effective_from
    ) end
  );
end;
$$;

revoke all on function public.agency_agreements_for(uuid) from public;
grant execute on function public.agency_agreements_for(uuid) to authenticated;

create or replace function public.agency_accept_agreement(p_agency_id uuid, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_version_id uuid;
  v_hash text;
  v_headers jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_kind = 'agency' then
    perform public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']);
    select v.id, v.terms_hash into v_version_id, v_hash
    from public.agency_agreements a
    join public.agency_agreement_versions v on v.id = a.current_version_id
    where a.agency_id = p_agency_id;
  elsif p_kind = 'creator' then
    select v.id, v.terms_hash into v_version_id, v_hash
    from public.creator_agreements a
    join public.creator_agreement_versions v on v.id = a.current_version_id
    where a.agency_id = p_agency_id or a.agency_id is null
    order by (a.agency_id is not null) desc
    limit 1;
    if not exists (
      select 1 from public.agency_creator_memberships
      where agency_id = p_agency_id and creator_user_id = v_uid
    ) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  else
    raise exception 'invalid_agreement_kind' using errcode = '22023';
  end if;

  if v_version_id is null then
    raise exception 'agreement_not_found' using errcode = 'P0002';
  end if;

  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_headers := '{}'::jsonb;
  end;

  if p_kind = 'agency' then
    insert into public.agreement_acceptances (
      agreement_kind, agency_id, agency_version_id, user_id, terms_hash, ip, user_agent
    )
    values (
      p_kind, p_agency_id, v_version_id, v_uid, v_hash,
      nullif(btrim(split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
      left(coalesce(v_headers ->> 'user-agent', ''), 400)
    )
    on conflict do nothing;
  else
    insert into public.agreement_acceptances (
      agreement_kind, agency_id, creator_version_id, user_id, terms_hash, ip, user_agent
    )
    values (
      p_kind, p_agency_id, v_version_id, v_uid, v_hash,
      nullif(btrim(split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
      left(coalesce(v_headers ->> 'user-agent', ''), 400)
    )
    on conflict do nothing;
  end if;

  perform public.agency_audit(
    p_agency_id, 'agreement_accepted', 'agreement_acceptances', v_version_id::text,
    null, jsonb_build_object('kind', p_kind), null, v_uid
  );

  return jsonb_build_object('accepted', true, 'version_id', v_version_id);
end;
$$;

revoke all on function public.agency_accept_agreement(uuid, text) from public;
grant execute on function public.agency_accept_agreement(uuid, text) to authenticated;

create or replace function public.agency_notifications(
  p_agency_id uuid,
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
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select count(*) into v_total
  from public.notifications n
  where n.user_id = v_uid
    and coalesce((n.data ->> 'agency')::boolean, false)
    and (p_agency_id is null or (n.data ->> 'agency_id')::uuid = p_agency_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'kind', n.data ->> 'agency_kind',
    'agency_id', n.data ->> 'agency_id',
    'data', n.data,
    'read_at', n.read_at,
    'created_at', n.created_at
  ) order by n.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.notifications n
    where n.user_id = v_uid
      and coalesce((n.data ->> 'agency')::boolean, false)
      and (p_agency_id is null or (n.data ->> 'agency_id')::uuid = p_agency_id)
    order by n.created_at desc
    limit v_limit offset v_offset
  ) n;

  return jsonb_build_object('rows', v_rows, 'total', v_total);
end;
$$;

revoke all on function public.agency_notifications(uuid, integer, integer) from public;
grant execute on function public.agency_notifications(uuid, integer, integer) to authenticated;

create or replace function public.agency_notifications_read(p_agency_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update public.notifications n
  set read_at = now()
  where n.user_id = v_uid
    and n.read_at is null
    and coalesce((n.data ->> 'agency')::boolean, false)
    and (p_agency_id is null or (n.data ->> 'agency_id')::uuid = p_agency_id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.agency_notifications_read(uuid) from public;
grant execute on function public.agency_notifications_read(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) İçerik üretici akışı
-- ---------------------------------------------------------------------------

create or replace function public.agency_creator_invite(p_agency_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_target uuid;
  v_agency public.agencies;
  v_membership public.agency_creator_memberships;
  v_plan public.commission_plans;
  v_plan_id uuid := nullif(p_data ->> 'commission_plan_id', '')::uuid;
  v_exclusive boolean := coalesce((p_data ->> 'exclusive')::boolean,
    (select exclusivity_default from public.agency_settings where id = 1));
  v_existing public.agency_creator_memberships;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);
  select * into v_agency from public.agencies where id = p_agency_id;

  v_target := public.agency_user_id_by_username(p_data ->> 'username');
  if v_target is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if v_target = v_uid then
    raise exception 'cannot_invite_self' using errcode = '22023';
  end if;

  if v_plan_id is not null then
    select * into v_plan from public.commission_plans
    where id = v_plan_id
      and plan_type = 'creator_revenue'
      and status in ('approved', 'active');
    if not found then
      raise exception 'invalid_commission_plan' using errcode = '22023';
    end if;
  end if;

  if v_exclusive and exists (
    select 1 from public.agency_creator_memberships cm
    where cm.creator_user_id = v_target
      and cm.creator_status = 'active'
      and cm.exclusive
      and cm.agency_id <> p_agency_id
  ) then
    raise exception 'creator_has_exclusive_agency' using errcode = '22023';
  end if;

  select * into v_existing from public.agency_creator_memberships
  where agency_id = p_agency_id and creator_user_id = v_target;

  if found and v_existing.creator_status in ('invited', 'pending_acceptance', 'active') then
    raise exception 'creator_membership_exists' using errcode = '23505';
  end if;

  if found then
    update public.agency_creator_memberships
    set creator_status = 'invited', contract_status = 'pending',
        commission_plan_id = v_plan_id, exclusive = v_exclusive,
        start_date = current_date, end_date = null, accepted_at = null,
        terminated_at = null, assigned_by = v_uid, updated_at = now()
    where id = v_existing.id
    returning * into v_membership;
  else
    insert into public.agency_creator_memberships (
      agency_id, creator_user_id, creator_status, contract_status,
      commission_plan_id, exclusive, start_date, assigned_by
    )
    values (
      p_agency_id, v_target, 'invited', 'pending', v_plan_id, v_exclusive,
      current_date, v_uid
    )
    returning * into v_membership;
  end if;

  perform public.agency_notify(
    v_target, p_agency_id, 'creator_invitation',
    'Creator agency invitation',
    v_agency.name || ' invited you to join their creator network on Sigo.',
    jsonb_build_object(
      'membership_id', v_membership.id,
      'agency_name', v_agency.name,
      'exclusive', v_exclusive
    ),
    'agency-creator-invite:' || v_membership.id::text
  );

  perform public.agency_audit(
    p_agency_id, 'creator_invited', 'agency_creator_memberships', v_membership.id::text,
    null, jsonb_build_object('creator_user_id', v_target, 'exclusive', v_exclusive), null, v_uid
  );

  return jsonb_build_object(
    'membership_id', v_membership.id,
    'creator_status', v_membership.creator_status,
    'contract_status', v_membership.contract_status
  );
end;
$$;

revoke all on function public.agency_creator_invite(uuid, jsonb) from public;
grant execute on function public.agency_creator_invite(uuid, jsonb) to authenticated;

create or replace function public.agency_creator_respond(p_membership_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership public.agency_creator_memberships;
  v_agency public.agencies;
  v_version_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_membership
  from public.agency_creator_memberships
  where id = p_membership_id and creator_user_id = v_uid;
  if not found then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;
  if v_membership.creator_status not in ('invited', 'pending_acceptance') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_membership.agency_id;

  if coalesce(p_accept, false) then
    if v_membership.exclusive and exists (
      select 1 from public.agency_creator_memberships cm
      where cm.creator_user_id = v_uid and cm.id <> v_membership.id
        and cm.creator_status = 'active' and cm.exclusive
    ) then
      raise exception 'creator_has_exclusive_agency' using errcode = '22023';
    end if;

    update public.agency_creator_memberships
    set creator_status = 'active', contract_status = 'active',
        accepted_at = now(), start_date = current_date, end_date = null,
        updated_at = now()
    where id = v_membership.id
    returning * into v_membership;

    select v.id into v_version_id
    from public.creator_agreements a
    join public.creator_agreement_versions v on v.id = a.current_version_id
    where a.agency_id = v_membership.agency_id or a.agency_id is null
    order by (a.agency_id is not null) desc
    limit 1;

    if v_version_id is not null then
      insert into public.agreement_acceptances (
        agreement_kind, agency_id, creator_version_id, user_id, terms_hash
      )
      select 'creator', v_membership.agency_id, v_version_id, v_uid, v.terms_hash
      from public.creator_agreement_versions v
      where v.id = v_version_id
      on conflict do nothing;
    end if;

    perform public.agency_notify(
      v_agency.owner_user_id, v_membership.agency_id, 'creator_invitation_accepted',
      'Creator invitation accepted',
      'A creator accepted your invitation to join ' || v_agency.name || '.',
      jsonb_build_object('membership_id', v_membership.id, 'creator_user_id', v_uid)
    );
  else
    update public.agency_creator_memberships
    set creator_status = 'rejected', contract_status = 'ended',
        terminated_at = now(), updated_at = now()
    where id = v_membership.id
    returning * into v_membership;

    perform public.agency_notify(
      v_agency.owner_user_id, v_membership.agency_id, 'creator_invitation_rejected',
      'Creator invitation declined',
      'A creator declined your agency invitation.',
      jsonb_build_object('membership_id', v_membership.id)
    );
  end if;

  perform public.agency_audit(
    v_membership.agency_id,
    case when p_accept then 'creator_invitation_accepted' else 'creator_invitation_rejected' end,
    'agency_creator_memberships', v_membership.id::text, null, null, null, v_uid
  );

  return jsonb_build_object(
    'membership_id', v_membership.id,
    'creator_status', v_membership.creator_status
  );
end;
$$;

revoke all on function public.agency_creator_respond(uuid, boolean) from public;
grant execute on function public.agency_creator_respond(uuid, boolean) to authenticated;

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
      order by l.created_at desc limit 1)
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

create or replace function public.agency_creator_update(p_membership_id uuid, p_action text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership public.agency_creator_memberships;
  v_agency public.agencies;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_membership from public.agency_creator_memberships where id = p_membership_id;
  if not found then
    raise exception 'creator_membership_not_found' using errcode = 'P0002';
  end if;

  perform public.agency_require_member(v_membership.agency_id, array['owner', 'admin', 'manager']);
  select * into v_agency from public.agencies where id = v_membership.agency_id;

  if p_action = 'pause' then
    update public.agency_creator_memberships
    set creator_status = 'paused', updated_at = now()
    where id = v_membership.id returning * into v_membership;
  elsif p_action = 'resume' then
    if v_membership.exclusive and exists (
      select 1 from public.agency_creator_memberships cm
      where cm.creator_user_id = v_membership.creator_user_id
        and cm.id <> v_membership.id
        and cm.creator_status = 'active' and cm.exclusive
    ) then
      raise exception 'creator_has_exclusive_agency' using errcode = '22023';
    end if;
    update public.agency_creator_memberships
    set creator_status = 'active', contract_status = 'active', updated_at = now()
    where id = v_membership.id returning * into v_membership;
  elsif p_action = 'terminate' then
    update public.agency_creator_memberships
    set creator_status = 'terminated', contract_status = 'ended',
        end_date = current_date, terminated_at = now(), updated_at = now()
    where id = v_membership.id returning * into v_membership;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  perform public.agency_notify(
    v_membership.creator_user_id, v_membership.agency_id, 'creator_membership_updated',
    'Agency creator status updated',
    'Your agency relationship with ' || v_agency.name || ' was updated.',
    jsonb_build_object('status', v_membership.creator_status, 'reason', p_reason)
  );

  perform public.agency_audit(
    v_membership.agency_id, 'creator_' || p_action, 'agency_creator_memberships', v_membership.id::text,
    null, jsonb_build_object('status', v_membership.creator_status, 'reason', p_reason), p_reason, v_uid
  );

  return jsonb_build_object('membership_id', v_membership.id, 'creator_status', v_membership.creator_status);
end;
$$;

revoke all on function public.agency_creator_update(uuid, text, text) from public;
grant execute on function public.agency_creator_update(uuid, text, text) to authenticated;

create or replace function public.agency_creator_leave(p_membership_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership public.agency_creator_memberships;
  v_agency public.agencies;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_membership
  from public.agency_creator_memberships
  where id = p_membership_id and creator_user_id = v_uid;
  if not found then
    raise exception 'creator_membership_not_found' using errcode = 'P0002';
  end if;
  if v_membership.creator_status not in ('active', 'paused') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_membership.agency_id;

  update public.agency_creator_memberships
  set creator_status = 'terminated', contract_status = 'ended',
      end_date = current_date, terminated_at = now(), updated_at = now()
  where id = v_membership.id
  returning * into v_membership;

  perform public.agency_notify(
    v_agency.owner_user_id, v_membership.agency_id, 'creator_left_agency',
    'Creator left the agency',
    'A creator ended their agency relationship. Existing commissions are preserved.',
    jsonb_build_object('membership_id', v_membership.id)
  );

  perform public.agency_audit(
    v_membership.agency_id, 'creator_left', 'agency_creator_memberships', v_membership.id::text,
    null, null, 'creator_requested', v_uid
  );

  return jsonb_build_object('membership_id', v_membership.id, 'creator_status', v_membership.creator_status);
end;
$$;

revoke all on function public.agency_creator_leave(uuid) from public;
grant execute on function public.agency_creator_leave(uuid) to authenticated;

create or replace function public.agency_creator_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership public.agency_creator_memberships;
  v_agency public.agencies;
  v_plan public.commission_plans;
  v_wallet public.earnings_wallets;
  v_gross bigint := 0;
  v_net bigint := 0;
  v_agency_share jsonb := '[]'::jsonb;
  v_daily jsonb;
  v_invitations jsonb;
  v_memberships jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_membership
  from public.agency_creator_memberships cm
  where cm.creator_user_id = v_uid and cm.creator_status in ('active', 'paused')
  order by cm.accepted_at desc nulls last
  limit 1;

  if v_membership.id is not null then
    select * into v_agency from public.agencies where id = v_membership.agency_id;
    v_plan := public.agency_resolve_plan(
      v_membership.agency_id, null, v_membership.id, 'creator_revenue', null
    );

    select
      coalesce(sum(el.gross_minor) filter (where el.status in ('pending','available','paid')), 0),
      coalesce(sum(el.net_minor) filter (where el.status in ('pending','available','paid')), 0)
    into v_gross, v_net
    from public.earnings_ledger el
    where el.user_id = v_uid
      and el.created_at::date >= v_membership.start_date
      and (v_membership.end_date is null or el.created_at::date <= v_membership.end_date);

    select coalesce(jsonb_agg(jsonb_build_object(
      'currency_code', l.currency_code,
      'total_minor', l.total,
      'pending_minor', l.pending,
      'available_minor', l.available
    )), '[]'::jsonb)
    into v_agency_share
    from (
      select currency_code, sum(commission_amount_minor) as total,
        sum(commission_amount_minor) filter (where ledger_status in ('pending','approved')) as pending,
        sum(commission_amount_minor) filter (where ledger_status = 'available') as available
      from public.agency_commission_ledger
      where creator_user_id = v_uid
        and membership_id = v_membership.id
        and ledger_status <> 'rejected'
      group by currency_code
    ) l;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', d.report_date,
    'net_minor', d.net,
    'gross_minor', d.gross
  ) order by d.report_date), '[]'::jsonb)
  into v_daily
  from (
    select el.created_at::date as report_date,
      sum(el.net_minor) as net, sum(el.gross_minor) as gross
    from public.earnings_ledger el
    where el.user_id = v_uid
      and el.created_at >= now() - interval '30 days'
      and el.status in ('pending','available','paid')
    group by 1
    order by 1
  ) d;

  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', cm.id,
    'agency_id', cm.agency_id,
    'agency_name', a.name,
    'creator_status', cm.creator_status,
    'contract_status', cm.contract_status,
    'exclusive', cm.exclusive,
    'created_at', cm.created_at
  ) order by cm.created_at desc), '[]'::jsonb)
  into v_invitations
  from public.agency_creator_memberships cm
  join public.agencies a on a.id = cm.agency_id
  where cm.creator_user_id = v_uid and cm.creator_status in ('invited', 'pending_acceptance');

  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', cm.id,
    'agency_id', cm.agency_id,
    'agency_name', a.name,
    'creator_status', cm.creator_status,
    'contract_status', cm.contract_status,
    'exclusive', cm.exclusive,
    'start_date', cm.start_date,
    'end_date', cm.end_date
  ) order by cm.created_at desc), '[]'::jsonb)
  into v_memberships
  from public.agency_creator_memberships cm
  join public.agencies a on a.id = cm.agency_id
  where cm.creator_user_id = v_uid and cm.creator_status not in ('invited', 'pending_acceptance', 'rejected');

  select * into v_wallet from public.earnings_wallets where user_id = v_uid;

  return jsonb_build_object(
    'membership', case when v_membership.id is null then null else jsonb_build_object(
      'membership_id', v_membership.id,
      'agency_id', v_membership.agency_id,
      'agency_name', v_agency.name,
      'creator_status', v_membership.creator_status,
      'contract_status', v_membership.contract_status,
      'exclusive', v_membership.exclusive,
      'start_date', v_membership.start_date,
      'end_date', v_membership.end_date,
      'commission_plan', public.agency_public_plan(v_plan)
    ) end,
    'revenue', jsonb_build_object(
      'gross_minor', v_gross,
      'net_minor', v_net,
      'currency', 'USD'
    ),
    'agency_share', v_agency_share,
    'wallet', jsonb_build_object(
      'pending_minor', coalesce(v_wallet.pending_minor, 0),
      'available_minor', coalesce(v_wallet.available_minor, 0),
      'withdrawn_minor', coalesce(v_wallet.withdrawn_minor, 0),
      'in_transaction_minor', coalesce(v_wallet.in_transaction_minor, 0),
      'currency', 'USD'
    ),
    'daily', v_daily,
    'invitations', v_invitations,
    'memberships', v_memberships
  );
end;
$$;

revoke all on function public.agency_creator_dashboard() from public;
grant execute on function public.agency_creator_dashboard() to authenticated;

create or replace function public.agency_creator_earnings(p_limit integer default 30, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select count(*) into v_total from public.earnings_ledger where user_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id,
    'entry_type', x.entry_type,
    'gross_coins', x.gross_coins,
    'net_coins', x.net_coins,
    'gross_minor', x.gross_minor,
    'net_minor', x.net_minor,
    'currency', x.currency,
    'status', x.status,
    'created_at', x.created_at,
    'agency_commission_minor', x.agency_commission_minor,
    'agency_commission_currency', x.agency_commission_currency,
    'agency_name', x.agency_name
  ) order by x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select el.*,
      (select l.commission_amount_minor from public.agency_commission_ledger l
        where l.source_type = 'creator_release' and l.source_transaction_id = el.id::text
        limit 1) as agency_commission_minor,
      (select l.currency_code from public.agency_commission_ledger l
        where l.source_type = 'creator_release' and l.source_transaction_id = el.id::text
        limit 1) as agency_commission_currency,
      (select a.name from public.agency_commission_ledger l
        join public.agencies a on a.id = l.agency_id
        where l.source_type = 'creator_release' and l.source_transaction_id = el.id::text
        limit 1) as agency_name
    from public.earnings_ledger el
    where el.user_id = v_uid
    order by el.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.agency_creator_earnings(integer, integer) from public;
grant execute on function public.agency_creator_earnings(integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) Raporlar (ajansın kendi verisi)
-- ---------------------------------------------------------------------------

create or replace function public.agency_report(
  p_agency_id uuid,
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
  v_member public.agency_members;
  v_daily jsonb;
  v_countries jsonb;
  v_codes jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', d.day,
    'referrals', coalesce(d.referrals, 0),
    'qualified', coalesce(d.qualified, 0),
    'commission_minor', coalesce(d.commission_minor, 0),
    'currency_code', 'USD'
  ) order by d.day), '[]'::jsonb)
  into v_daily
  from (
    select gs::date as day,
      (select count(*) from public.agency_referral_attributions ar
        where ar.agency_id = p_agency_id and ar.attributed_at::date = gs::date) as referrals,
      (select count(*) from public.agency_referral_events e
        where e.agency_id = p_agency_id and e.status = 'qualified'
          and e.qualified_at::date = gs::date) as qualified,
      (select sum(l.commission_amount_minor) from public.agency_commission_ledger l
        where l.agency_id = p_agency_id and l.currency_code = 'USD'
          and l.created_at::date = gs::date) as commission_minor
    from generate_series(p_from, p_to, interval '1 day') gs
  ) d;

  select coalesce(jsonb_agg(jsonb_build_object(
    'country_code', c.country_code,
    'referrals', c.referrals,
    'qualified', c.qualified
  ) order by c.referrals desc), '[]'::jsonb)
  into v_countries
  from (
    select coalesce(p.country_code, 'XX') as country_code,
      count(*) as referrals,
      count(*) filter (where exists (
        select 1 from public.agency_referral_events e
        where e.attribution_id = ar.id and e.status = 'qualified'
      )) as qualified
    from public.agency_referral_attributions ar
    join public.profiles p on p.id = ar.referred_user_id
    where ar.agency_id = p_agency_id
    group by 1 order by 2 desc
  ) c;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', rc.code,
    'campaign_name', c.name,
    'attributions', (select count(*) from public.agency_referral_attributions ar
      where ar.referral_code_id = rc.id)
  ) order by rc.created_at desc), '[]'::jsonb)
  into v_codes
  from public.agency_referral_codes rc
  left join public.agency_campaigns c on c.id = rc.campaign_id
  where rc.agency_id = p_agency_id;

  return jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'daily', v_daily,
    'countries', v_countries,
    'codes', v_codes
  );
end;
$$;

revoke all on function public.agency_report(uuid, date, date) from public;
grant execute on function public.agency_report(uuid, date, date) to authenticated;

commit;
