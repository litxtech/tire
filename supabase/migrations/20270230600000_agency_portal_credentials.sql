-- 20270230600000_agency_portal_credentials.sql
-- Ajans başvurusunda verilen e-posta için ajans portalı giriş hesabı:
--   * başvuruya portal kullanıcı / e-posta / davet zamanı damgaları eklenir,
--   * başvuru gönderilirken iletişim e-postası zorunlu + biçim + çakışma denetimi yapılır,
--   * ajans paneli girişi ve onay akışı portal kullanıcısını da tanır,
--   * portal hesabı için geçici şifre e-postası kuyruğa "agency_portal_credentials" türüyle yazılır
--     (abonelikten çıkma listesinden bağımsız işlemsel e-posta),
--   * yeni portal hesabı kişi hesabı yan etkilerinden (hoş geldin e-postası, admin kayıt uyarısı,
--     resmî karşılama) arındırılır.
-- Yalnızca eklemelidir; canlı tanımlar pg_get_functiondef çıktılarından kopyalanmıştır.

alter table public.agency_applications
  add column if not exists portal_user_id uuid references auth.users(id) on delete set null,
  add column if not exists portal_email text,
  add column if not exists portal_invited_at timestamptz,
  add column if not exists portal_password_set_at timestamptz;

create index if not exists agency_applications_portal_user_idx
  on public.agency_applications (portal_user_id)
  where portal_user_id is not null;

-- E-posta kuyruğu türü: ajans portalı giriş bilgileri (işlemsel).
alter table public.user_email_outbox drop constraint if exists user_email_outbox_kind_check;
alter table public.user_email_outbox add constraint user_email_outbox_kind_check
  check (kind = any (array[
    'admin'::text,
    'welcome'::text,
    'account_deleted'::text,
    'missed_call'::text,
    'agency_switch_code'::text,
    'agency_portal_credentials'::text
  ]));

-- ---------------------------------------------------------------------------
-- agency_application_json: portal alanlarını ekle
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_application_json(p_app agency_applications)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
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
    'created_at', p_app.created_at,
    'portal_email', p_app.portal_email,
    'portal_invited_at', p_app.portal_invited_at
  );
$function$;

-- ---------------------------------------------------------------------------
-- agency_apply: gönderimde iletişim e-postası doğrulaması ve çakışma denetimi
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_apply(p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  v_email text := lower(btrim(coalesce(v_contact ->> 'email', '')));
  v_owner uuid;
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

  if v_app.id is not null and v_app.application_status <> 'draft' then
    raise exception 'application_already_submitted' using errcode = '22023';
  end if;

  -- Portal giriş bilgileri gönderildikten sonra e-posta değiştirilemez.
  if v_app.id is not null and v_app.portal_invited_at is not null
     and lower(btrim(coalesce(v_app.portal_email, ''))) <> v_email then
    raise exception 'contact_email_locked' using errcode = '22023';
  end if;

  if v_submit then
    if v_email = '' then
      raise exception 'contact_email_required' using errcode = '22023';
    end if;
    if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      raise exception 'invalid_contact_email' using errcode = '22023';
    end if;

    select u.id into v_owner
    from auth.users u
    where lower(btrim(coalesce(u.email, ''))) = v_email
      and u.deleted_at is null
    order by u.created_at
    limit 1;

    if v_owner is not null and v_owner <> v_uid then
      if not (
        coalesce(v_app.portal_user_id = v_owner, false)
        or exists (select 1 from public.agencies a where a.agency_user_id = v_owner)
        or exists (select 1 from public.agency_members am where am.user_id = v_owner and am.status = 'active')
        or exists (select 1 from public.agency_representatives r where r.user_id = v_owner and r.status = 'active')
      ) then
        raise exception 'contact_email_in_use' using errcode = '22023';
      end if;
    end if;
  end if;

  -- Kapalıyken mevcut taslak güncellenebilir; yeni kayıt ve gönderim kapalıdır.
  if not coalesce(v_open, true) and (v_app.id is null or v_submit) then
    raise exception 'applications_closed' using errcode = '22023';
  end if;

  if v_app.id is not null then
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
$function$;

-- ---------------------------------------------------------------------------
-- agency_me: portal kullanıcısının başvurusunu da bul
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_me()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  where applicant_user_id = v_uid or portal_user_id = v_uid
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
$function$;

-- ---------------------------------------------------------------------------
-- admin_review_application: onayda sahip/üyelik ve bildirimler portal kullanıcısına
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_review_application(p_application_id uuid, p_action text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_app public.agency_applications;
  v_agency public.agencies;
  v_slug text;
  v_agreement public.agency_agreements;
  v_version_id uuid;
  v_body text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_owner uuid;
  v_notify_uid uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_app from public.agency_applications where id = p_application_id for update;
  if not found then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;

  if p_action not in ('approve', 'reject') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  perform public.admin_require('agencies.applications.review');

  if v_app.application_status not in ('submitted', 'under_review') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  v_owner := coalesce(v_app.portal_user_id, v_app.applicant_user_id);

  if p_action = 'reject' then
    update public.agency_applications
    set application_status = 'rejected', review_note = v_note,
        reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
    where id = v_app.id
    returning * into v_app;

    for v_notify_uid in
      select distinct x from unnest(array[v_app.applicant_user_id, coalesce(v_app.portal_user_id, v_app.applicant_user_id)]) as x
    loop
      perform public.agency_notify(
        v_notify_uid, null, 'application_rejected',
        'Agency application rejected',
        coalesce('Your agency application was not approved. ' || v_note, 'Your agency application was not approved.'),
        jsonb_build_object('application_id', v_app.id)
      );
    end loop;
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
    v_app.requested_agency_name, v_slug, v_app.legal_name, v_owner,
    v_app.country_code, v_app.operating_countries, 'active', 'verified',
    null, v_app.website_url,
    nullif(btrim(coalesce(v_app.contact_details ->> 'email', '')), ''),
    nullif(btrim(coalesce(v_app.contact_details ->> 'phone', '')), ''),
    now()
  )
  returning * into v_agency;

  insert into public.agency_members (agency_id, user_id, agency_role, status, joined_at)
  values (v_agency.id, v_owner, 'owner', 'active', now())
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

  for v_notify_uid in
    select distinct x from unnest(array[v_app.applicant_user_id, v_owner]) as x
  loop
    perform public.agency_notify(
      v_notify_uid, v_agency.id, 'application_approved',
      'Agency application approved',
      'Your agency is approved and verified. The badge is already visible; add an active payout account to request withdrawals.',
      jsonb_build_object('application_id', v_app.id, 'agency_id', v_agency.id, 'slug', v_agency.slug),
      'agency-approved:' || v_agency.id::text || ':' || v_notify_uid::text
    );
  end loop;
  perform public.agency_audit(
    v_agency.id, 'agency_approved', 'agencies', v_agency.id::text, null,
    jsonb_build_object('application_id', v_app.id, 'name', v_agency.name), v_note, v_uid
  );
  perform public.admin_log('agency_approved', 'agencies', v_agency.id::text, null,
    jsonb_build_object('application_id', v_app.id, 'slug', v_agency.slug), v_note);

  return public.agency_application_json(v_app) || jsonb_build_object('agency_id', v_agency.id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Portal hesabı hazırlık / bağlama / şifre damgası (yalnızca service_role)
-- ---------------------------------------------------------------------------
create or replace function public.agency_portal_invite_prepare(
  p_application_id uuid,
  p_caller_user_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_app public.agency_applications;
  v_existing auth.users;
  v_email text;
  v_username text;
  v_display_name text;
  v_language text := 'en';
  v_mode text;
  v_agency_linked boolean := false;
  v_mark_identity boolean := false;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_caller_user_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_app from public.agency_applications where id = p_application_id;
  if not found then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;
  if p_caller_user_id <> v_app.applicant_user_id
     and v_app.portal_user_id is distinct from p_caller_user_id then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_app.application_status not in ('submitted', 'under_review') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  v_email := lower(btrim(coalesce(v_app.contact_details ->> 'email', '')));
  if v_email = '' then
    raise exception 'contact_email_required' using errcode = '22023';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_contact_email' using errcode = '22023';
  end if;
  if v_app.portal_user_id is not null and v_app.portal_email is not null
     and lower(btrim(v_app.portal_email)) <> v_email then
    raise exception 'contact_email_locked' using errcode = '22023';
  end if;

  select * into v_existing
  from auth.users u
  where lower(btrim(coalesce(u.email, ''))) = v_email
    and u.deleted_at is null
  order by u.created_at
  limit 1;

  if found then
    v_agency_linked :=
      coalesce(v_app.portal_user_id = v_existing.id, false)
      or exists (select 1 from public.agencies a where a.agency_user_id = v_existing.id)
      or exists (select 1 from public.agency_members am where am.user_id = v_existing.id and am.status = 'active')
      or exists (select 1 from public.agency_representatives r where r.user_id = v_existing.id and r.status = 'active');
    if v_existing.id = p_caller_user_id or v_existing.id = v_app.applicant_user_id then
      v_mode := 'existing_self';
    elsif v_agency_linked then
      v_mode := 'existing_agency';
    else
      raise exception 'contact_email_in_use' using errcode = '22023';
    end if;
  else
    v_mode := 'create';
  end if;

  -- Yeni hesaplar ve hâlihazırda ajans kimliği olan hesaplar ajans profiline geçirilir;
  -- kişisel hesaplar (kendi hesabıyla başvuran veya ekipteki kişiler) korunur.
  if v_mode = 'create' then
    v_mark_identity := true;
  elsif v_mode = 'existing_agency' then
    v_mark_identity :=
      coalesce(v_existing.raw_app_meta_data ->> 'provider', '') = 'agency'
      or coalesce(v_existing.raw_user_meta_data ->> 'account_kind', '') = 'agency'
      or exists (select 1 from public.agencies a where a.agency_user_id = v_existing.id)
      or coalesce((select pp.role::text from public.profiles_private pp where pp.user_id = v_existing.id), 'user') = 'agency';
  end if;

  if v_mode = 'create' then
    loop
      v_username := 'ag_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
      exit when not exists (
        select 1 from public.profiles p
        where p.username_lower = v_username or lower(p.username) = v_username
      );
    end loop;
  end if;

  select nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '')
    into v_display_name
  from public.profiles p
  where p.id = coalesce(v_app.portal_user_id, p_caller_user_id);
  v_display_name := coalesce(v_display_name, v_app.requested_agency_name, split_part(v_email, '@', 1));

  select case when lower(coalesce(nullif(pp.language, ''), 'en')) like 'tr%' then 'tr' else 'en' end
    into v_language
  from public.profiles_private pp
  where pp.user_id = p_caller_user_id;
  v_language := coalesce(v_language, case when upper(v_app.country_code) = 'TR' then 'tr' else 'en' end);

  return jsonb_build_object(
    'mode', v_mode,
    'application_id', v_app.id,
    'portal_email', v_email,
    'existing_user_id', case when v_existing.id is null then null else v_existing.id end,
    'username', v_username,
    'display_name', v_display_name,
    'agency_name', v_app.requested_agency_name,
    'country_code', upper(coalesce(v_app.country_code, '')),
    'language', v_language,
    'mark_agency_identity', v_mark_identity
  );
end;
$function$;

create or replace function public.agency_portal_invite_commit(
  p_application_id uuid,
  p_caller_user_id uuid,
  p_portal_user_id uuid,
  p_portal_email text,
  p_mark_agency_identity boolean default true,
  p_display_name text default null,
  p_country_code text default null,
  p_language text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_app public.agency_applications;
  v_auth auth.users;
  v_email text := lower(btrim(coalesce(p_portal_email, '')));
  v_username text;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_caller_user_id is null or p_portal_user_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_app from public.agency_applications where id = p_application_id for update;
  if not found then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;
  if p_caller_user_id <> v_app.applicant_user_id
     and v_app.portal_user_id is distinct from p_caller_user_id then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_app.application_status not in ('submitted', 'under_review', 'approved') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  select * into v_auth from auth.users where id = p_portal_user_id;
  if not found or lower(btrim(coalesce(v_auth.email, ''))) <> v_email then
    raise exception 'invalid_portal_user' using errcode = '22023';
  end if;

  update public.agency_applications
  set portal_user_id = p_portal_user_id,
      portal_email = v_email,
      portal_invited_at = now(),
      portal_password_set_at = null,
      updated_at = now()
  where id = v_app.id
  returning * into v_app;

  if coalesce(p_mark_agency_identity, true) then
    select coalesce(max(username), '') into v_username from public.profiles where id = p_portal_user_id;
    if coalesce(v_username, '') = '' then
      loop
        v_username := 'ag_' || substr(replace(p_portal_user_id::text, '-', ''), 1, 8);
        exit when not exists (
          select 1 from public.profiles p
          where p.username_lower = v_username or lower(p.username) = v_username
        );
        v_username := 'ag_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
      end loop;
      insert into public.profiles (id, username, first_name, country_code, discoverable)
      values (
        p_portal_user_id, v_username, nullif(btrim(coalesce(p_display_name, '')), ''),
        nullif(upper(coalesce(p_country_code, '')), ''), false
      )
      on conflict (id) do nothing;
    end if;

    update public.profiles
    set discoverable = false,
        updated_at = now()
    where id = p_portal_user_id;

    insert into public.profiles_private (
      user_id, birth_date, language, role, status, onboarding_completed
    )
    values (
      p_portal_user_id, '1990-01-01',
      case when lower(coalesce(p_language, 'en')) = 'tr' then 'tr' else 'en' end,
      'agency'::public.account_role, 'active', true
    )
    on conflict (user_id) do update
    set role = 'agency'::public.account_role,
        status = 'active',
        language = case when lower(coalesce(p_language, '')) = 'tr' then 'tr' else coalesce(nullif(p_language, ''), profiles_private.language) end,
        onboarding_completed = true,
        updated_at = now();

    delete from public.user_email_outbox o
    where o.user_id = p_portal_user_id
      and o.kind = 'welcome'
      and o.status in ('queued', 'failed');

    delete from public.notifications n
    where n.kind = 'system'
      and n.data ->> 'source' = 'admin_alert'
      and n.data ->> 'event' = 'registered'
      and n.data ->> 'user_id' = p_portal_user_id::text;

    delete from public.push_queue q
    where q.dedupe_key like 'admin_alert:registered:' || p_portal_user_id::text || ':%';
  end if;

  perform public.agency_audit(
    v_app.agency_id, 'portal_credentials_issued', 'agency_applications', v_app.id::text,
    null,
    jsonb_build_object('portal_user_id', p_portal_user_id, 'portal_email', v_email),
    null, p_caller_user_id
  );

  return public.agency_application_json(v_app);
end;
$function$;

create or replace function public.agency_portal_mark_password_set(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception 'invalid_portal_user' using errcode = '22023';
  end if;
  update public.agency_applications
  set portal_password_set_at = now(), updated_at = now()
  where portal_user_id = p_user_id;
end;
$function$;

revoke all on function public.agency_portal_invite_prepare(uuid, uuid) from public, anon, authenticated;
grant execute on function public.agency_portal_invite_prepare(uuid, uuid) to service_role;
revoke all on function public.agency_portal_invite_commit(uuid, uuid, uuid, text, boolean, text, text, text) from public, anon, authenticated;
grant execute on function public.agency_portal_invite_commit(uuid, uuid, uuid, text, boolean, text, text, text) to service_role;
revoke all on function public.agency_portal_mark_password_set(uuid) from public, anon, authenticated;
grant execute on function public.agency_portal_mark_password_set(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- E-posta kuyruğu: işlemsel portal giriş e-postası abonelik filtresinden muaf
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_claim_user_email_batch(p_limit integer DEFAULT 10)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 50));
  v_emails jsonb;
begin
  if (select auth.uid()) is not null then
    perform public.admin_require('users.mail.send');
  elsif coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Abonelikten çıkan adresler için bekleyen kuyruk kayıtlarını temizle.
  -- Portal giriş bilgileri işlemsel olduğundan bu temizlikten muaftır.
  delete from public.user_email_outbox o
  using public.email_unsubscribes s
  where o.status = 'queued'
    and o.kind <> 'agency_portal_credentials'
    and s.email = lower(btrim(o.recipient_email));

  with picked as (
    select o.id
    from public.user_email_outbox o
    where o.status in ('queued', 'failed')
      and o.attempts < 3
      and (o.scheduled_at is null or o.scheduled_at <= now())
      and (
        o.kind = 'agency_portal_credentials'
        or not exists (
          select 1 from public.email_unsubscribes s
          where s.email = lower(btrim(o.recipient_email))
        )
      )
    order by o.created_at
    for update skip locked
    limit v_limit
  ),
  updated as (
    update public.user_email_outbox o
    set status = 'sending',
        attempts = o.attempts + 1,
        updated_at = now()
    from picked
    where o.id = picked.id
    returning o.id, o.batch_id, o.recipient_email, o.recipient_name,
              o.subject, o.body_text, o.body_html, o.unsubscribe_token, o.kind
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'batch_id', batch_id,
    'recipient', recipient_email,
    'recipient_name', recipient_name,
    'subject', subject,
    'body_text', body_text,
    'body_html', body_html,
    'unsubscribe_token', unsubscribe_token,
    'kind', kind
  )), '[]'::jsonb)
  into v_emails
  from updated;

  return jsonb_build_object('emails', v_emails);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Zamanlayıcı: abonelikten çıkmış adreslerde bile işlemsel portal şifre
-- e-postasını kuyruktan tetikler.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.user_email_dispatch_scheduled()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_due integer := 0;
  v_token text;
  v_request bigint;
begin
  select count(*)::integer
    into v_due
  from public.user_email_outbox o
  where o.status in ('queued', 'failed')
    and o.attempts < 3
    and (o.scheduled_at is null or o.scheduled_at <= now())
    and (
      o.kind = 'agency_portal_credentials'
      or not exists (
        select 1 from public.email_unsubscribes s
        where s.email = lower(btrim(o.recipient_email))
      )
    );

  if v_due = 0 then
    return jsonb_build_object('due', 0, 'triggered', false);
  end if;

  select s.decrypted_secret
    into v_token
    from vault.decrypted_secrets s
   where s.name = 'user_email_dispatch_token'
   limit 1;

  if v_token is null or char_length(v_token) < 24 then
    raise warning 'user_email_dispatch_scheduled: missing user_email_dispatch_token';
    return jsonb_build_object('due', v_due, 'triggered', false, 'reason', 'missing_token');
  end if;

  begin
    select net.http_post(
      url := 'https://jcgrzizdcnelaitenczl.supabase.co/functions/v1/send-user-email',
      body := '{"action":"flush"}'::jsonb,
      headers := jsonb_build_object(
        'content-type', 'application/json',
        'x-dispatch-secret', v_token
      ),
      timeout_milliseconds := 5000
    ) into v_request;
  exception
    when others then
      raise warning 'user_email_dispatch_scheduled: %', sqlerrm;
      return jsonb_build_object('due', v_due, 'triggered', false, 'reason', 'http_post_failed');
  end;

  return jsonb_build_object('due', v_due, 'triggered', true, 'request_id', v_request);
end;
$function$;

revoke all on function public.user_email_dispatch_scheduled() from public, anon, authenticated;
grant execute on function public.user_email_dispatch_scheduled() to service_role;

-- ---------------------------------------------------------------------------
-- Yeni portal (ajans) hesapları kişisel hoş geldin akışlarından muaf
-- ---------------------------------------------------------------------------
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
    begin
      perform public.send_official_welcome(new.user_id);
    exception when others then
      raise warning 'official welcome failed for %: %', new.user_id, sqlerrm;
    end;
  end if;
  return new;
end;
$function$;
