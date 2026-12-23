-- Partner (web) application system: public forms for agency/creator programs
-- without requiring an authenticated Sigo account.

-- ============================================================================
-- Tables
-- ============================================================================

create type public.partner_application_program as enum (
  'agency',
  'acquisition_agency',
  'creator_agency',
  'creator'
);

create type public.partner_application_status as enum (
  'submitted',
  'under_review',
  'info_requested',
  'approved',
  'rejected',
  'withdrawn'
);

create type public.partner_application_business_type as enum (
  'individual',
  'company',
  'network',
  'media',
  'other'
);

create type public.partner_application_payout_method as enum (
  'iban',
  'local_transfer',
  'other'
);

create table public.partner_applications (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  program partner_application_program not null,
  agency_model text check (agency_model in ('acquisition','creator_management','both')),
  status partner_application_status not null default 'submitted',

  -- Contact
  full_name text not null,
  email text not null,
  phone text not null,
  preferred_language text not null check (preferred_language in ('en','tr','es','ar','fil','pt','fr','de','ru','hi','id','th','ja','ko','zh','ms','fa')),

  -- Location
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  city text not null,
  address_line text,

  -- Business
  company_name text,
  legal_name text,
  business_type partner_application_business_type,
  registration_number text,
  tax_id text,
  website_url text check (website_url is null or website_url ~ '^https?://'),
  social_links jsonb not null default '{}',
  experience text,
  creator_count integer check (creator_count is null or creator_count >= 0),
  audience_size text,
  operating_countries text[] not null default '{}',

  -- Payout
  payout_method partner_application_payout_method,
  payout_country char(2) check (payout_country is null or payout_country ~ '^[A-Z]{2}$'),
  bank_name text,

  -- Message
  motivation text,

  -- Documents (metadata; files in storage bucket partner-application-documents)
  documents jsonb not null default '[]',

  -- Consent
  consent_terms boolean not null default false,
  terms_version text not null default '2026-12',
  terms_accepted_at timestamptz,
  consent_privacy boolean not null default false,
  privacy_accepted_at timestamptz,
  consent_marketing boolean not null default false,

  -- Source
  source_page text,
  utm jsonb not null default '{}',
  ip_hash text,
  user_agent text,
  cf_country text,
  cf_city text,

  -- Admin
  reviewed_by uuid references auth.users on delete set null,
  reviewed_at timestamptz,
  review_note text,
  assigned_to uuid references auth.users on delete set null,
  converted_user_id uuid references auth.users on delete set null,
  agency_id uuid references public.agencies on delete set null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_partner_applications_status on public.partner_applications (status);
create index idx_partner_applications_program on public.partner_applications (program);
create index idx_partner_applications_email on public.partner_applications (email);
create index idx_partner_applications_country on public.partner_applications (country_code);
create index idx_partner_applications_created on public.partner_applications (created_at desc);

-- ============================================================================
-- Email outbox
-- ============================================================================

create type public.partner_email_kind as enum (
  'received',
  'under_review',
  'info_requested',
  'approved',
  'rejected',
  'custom'
);

create type public.partner_email_status as enum (
  'queued',
  'sending',
  'sent',
  'failed'
);

create table public.partner_application_emails (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.partner_applications on delete cascade,
  kind partner_email_kind not null,
  recipient text not null,
  subject text not null,
  body_text text not null,
  body_html text,
  status partner_email_status not null default 'queued',
  provider_message_id text,
  error text,
  attempts smallint not null default 0,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  updated_at timestamptz not null default now()
);

create index idx_partner_emails_status on public.partner_application_emails (status);
create index idx_partner_emails_application on public.partner_application_emails (application_id);

-- ============================================================================
-- Audit events
-- ============================================================================

create table public.partner_application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.partner_applications on delete cascade,
  event_type text not null,
  actor_user_id uuid references auth.users on delete set null,
  actor_email text,
  note text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index idx_partner_events_application on public.partner_application_events (application_id);
create index idx_partner_events_created on public.partner_application_events (created_at desc);

-- Storage bucket created separately via Management API (requires owner privileges)
-- See: create_partner_storage.mjs

-- ============================================================================
-- Functions
-- ============================================================================

-- Generate unique reference: SIGO-{PROGRAM_PREFIX}-{6_RANDOM}
create or replace function public.partner_application_generate_reference(p_program text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_ref text;
  v_exists boolean;
  v_attempts int := 0;
begin
  v_prefix := case p_program
    when 'agency' then 'AG'
    when 'acquisition_agency' then 'AA'
    when 'creator_agency' then 'CA'
    when 'creator' then 'CR'
    else 'XX'
  end;

  loop
    v_ref := 'SIGO-' || v_prefix || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    select exists(select 1 from public.partner_applications where reference = v_ref) into v_exists;
    exit when not v_exists or v_attempts > 10;
    v_attempts := v_attempts + 1;
  end loop;

  if v_exists then
    raise exception 'Could not generate unique reference after 10 attempts';
  end if;

  return v_ref;
end;
$$;

revoke all on function public.partner_application_generate_reference(text) from public;
grant execute on function public.partner_application_generate_reference(text) to service_role;

-- Submit application (called by Worker with service_role)
create or replace function public.submit_partner_application(
  p_payload jsonb,
  p_documents jsonb,
  p_meta jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_ref text;
  v_program text;
  v_email text;
  v_consent_terms boolean;
  v_consent_privacy boolean;
begin
  v_program := p_payload->>'program';
  v_email := p_payload->>'email';
  v_consent_terms := coalesce((p_payload->>'consent_terms')::boolean, false);
  v_consent_privacy := coalesce((p_payload->>'consent_privacy')::boolean, false);

  -- Validate
  if v_program is null or v_program not in ('agency','acquisition_agency','creator_agency','creator') then
    raise exception 'Invalid program';
  end if;

  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Invalid email';
  end if;

  if not v_consent_terms or not v_consent_privacy then
    raise exception 'Terms and privacy consent required';
  end if;

  -- Rate limit: max 5 submissions per IP hash in last 10 minutes
  if p_meta->>'ip_hash' is not null then
    if (select count(*) from public.partner_applications
        where ip_hash = p_meta->>'ip_hash'
        and created_at > now() - interval '10 minutes') >= 5 then
      raise exception 'Rate limit exceeded';
    end if;
  end if;

  -- Generate reference
  v_ref := public.partner_application_generate_reference(v_program);

  -- Insert
  insert into public.partner_applications (
    reference,
    program,
    agency_model,
    full_name,
    email,
    phone,
    preferred_language,
    country_code,
    city,
    address_line,
    company_name,
    legal_name,
    business_type,
    registration_number,
    tax_id,
    website_url,
    social_links,
    experience,
    creator_count,
    audience_size,
    operating_countries,
    payout_method,
    payout_country,
    bank_name,
    motivation,
    documents,
    consent_terms,
    terms_version,
    terms_accepted_at,
    consent_privacy,
    privacy_accepted_at,
    consent_marketing,
    source_page,
    utm,
    ip_hash,
    user_agent,
    cf_country,
    cf_city
  ) values (
    v_ref,
    v_program,
    p_payload->>'agency_model',
    p_payload->>'full_name',
    v_email,
    p_payload->>'phone',
    coalesce(p_payload->>'preferred_language', 'en'),
    upper(p_payload->>'country_code'),
    p_payload->>'city',
    p_payload->>'address_line',
    p_payload->>'company_name',
    p_payload->>'legal_name',
    (p_payload->>'business_type')::public.partner_application_business_type,
    p_payload->>'registration_number',
    p_payload->>'tax_id',
    p_payload->>'website_url',
    coalesce((p_payload->'social_links')::jsonb, '{}'),
    p_payload->>'experience',
    (p_payload->>'creator_count')::int,
    p_payload->>'audience_size',
    coalesce(array(select jsonb_array_elements_text(p_payload->'operating_countries')), '{}'),
    (p_payload->>'payout_method')::public.partner_application_payout_method,
    nullif(upper(p_payload->>'payout_country'), ''),
    p_payload->>'bank_name',
    p_payload->>'motivation',
    coalesce(p_documents, '[]'::jsonb),
    v_consent_terms,
    '2026-12',
    now(),
    v_consent_privacy,
    now(),
    coalesce((p_payload->>'consent_marketing')::boolean, false),
    p_meta->>'source_page',
    coalesce((p_meta->'utm')::jsonb, '{}'),
    p_meta->>'ip_hash',
    p_meta->>'user_agent',
    p_meta->>'cf_country',
    p_meta->>'cf_city'
  ) returning id into v_id;

  -- Audit event
  insert into public.partner_application_events (application_id, event_type, metadata)
  values (v_id, 'submitted', jsonb_build_object('reference', v_ref, 'program', v_program));

  -- Queue received email
  insert into public.partner_application_emails (application_id, kind, recipient, subject, body_text)
  values (
    v_id,
    'received',
    v_email,
    'Sigo partner application received — ' || v_ref,
    'Thank you for applying to the Sigo ' || replace(v_program, '_', ' ') || ' program. Your reference is ' || v_ref || '. We will review your application and contact you within 2-3 business days.'
  );

  return jsonb_build_object('id', v_id, 'reference', v_ref, 'status', 'submitted');
end;
$$;

revoke all on function public.submit_partner_application(jsonb, jsonb, jsonb) from public;
grant execute on function public.submit_partner_application(jsonb, jsonb, jsonb) to service_role;

-- Admin: list applications
create or replace function public.admin_partner_applications(
  p_status text default null,
  p_program text default null,
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb;
  v_total int;
begin
  if not public.admin_has_permission(auth.uid(), 'agencies.view') then
    raise exception 'Permission denied';
  end if;

  select count(*) into v_total
  from public.partner_applications
  where (p_status is null or status::text = p_status)
    and (p_program is null or program::text = p_program)
    and (p_search is null or full_name ilike '%' || p_search || '%' or email ilike '%' || p_search || '%' or reference ilike '%' || p_search || '%' or company_name ilike '%' || p_search || '%');

  select jsonb_agg(jsonb_build_object(
    'id', id,
    'reference', reference,
    'program', program,
    'status', status,
    'full_name', full_name,
    'email', email,
    'country_code', country_code,
    'city', city,
    'company_name', company_name,
    'created_at', created_at,
    'reviewed_at', reviewed_at
  )) into v_items
  from public.partner_applications
  where (p_status is null or status::text = p_status)
    and (p_program is null or program::text = p_program)
    and (p_search is null or full_name ilike '%' || p_search || '%' or email ilike '%' || p_search || '%' or reference ilike '%' || p_search || '%' or company_name ilike '%' || p_search || '%')
  order by created_at desc
  limit p_limit offset p_offset;

  return jsonb_build_object('items', coalesce(v_items, '[]'::jsonb), 'total', v_total);
end;
$$;

revoke all on function public.admin_partner_applications(text, text, text, int, int) from public;
grant execute on function public.admin_partner_applications(text, text, text, int, int) to authenticated;

-- Admin: application detail
create or replace function public.admin_partner_application_detail(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app record;
  v_events jsonb;
  v_emails jsonb;
begin
  if not public.admin_has_permission(auth.uid(), 'agencies.view') then
    raise exception 'Permission denied';
  end if;

  select * into v_app from public.partner_applications where id = p_id;
  if not found then
    raise exception 'Application not found';
  end if;

  select jsonb_agg(jsonb_build_object(
    'id', id,
    'event_type', event_type,
    'actor_email', actor_email,
    'note', note,
    'metadata', metadata,
    'created_at', created_at
  )) into v_events
  from public.partner_application_events
  where application_id = p_id
  order by created_at desc;

  select jsonb_agg(jsonb_build_object(
    'id', id,
    'kind', kind,
    'recipient', recipient,
    'subject', subject,
    'status', status,
    'error', error,
    'attempts', attempts,
    'created_at', created_at,
    'sent_at', sent_at
  )) into v_emails
  from public.partner_application_emails
  where application_id = p_id
  order by created_at desc;

  return jsonb_build_object(
    'id', v_app.id,
    'reference', v_app.reference,
    'program', v_app.program,
    'agency_model', v_app.agency_model,
    'status', v_app.status,
    'full_name', v_app.full_name,
    'email', v_app.email,
    'phone', v_app.phone,
    'preferred_language', v_app.preferred_language,
    'country_code', v_app.country_code,
    'city', v_app.city,
    'address_line', v_app.address_line,
    'company_name', v_app.company_name,
    'legal_name', v_app.legal_name,
    'business_type', v_app.business_type,
    'registration_number', v_app.registration_number,
    'tax_id', v_app.tax_id,
    'website_url', v_app.website_url,
    'social_links', v_app.social_links,
    'experience', v_app.experience,
    'creator_count', v_app.creator_count,
    'audience_size', v_app.audience_size,
    'operating_countries', v_app.operating_countries,
    'payout_method', v_app.payout_method,
    'payout_country', v_app.payout_country,
    'bank_name', v_app.bank_name,
    'motivation', v_app.motivation,
    'documents', v_app.documents,
    'consent_terms', v_app.consent_terms,
    'terms_version', v_app.terms_version,
    'terms_accepted_at', v_app.terms_accepted_at,
    'consent_privacy', v_app.consent_privacy,
    'privacy_accepted_at', v_app.privacy_accepted_at,
    'consent_marketing', v_app.consent_marketing,
    'source_page', v_app.source_page,
    'utm', v_app.utm,
    'ip_hash', v_app.ip_hash,
    'user_agent', v_app.user_agent,
    'cf_country', v_app.cf_country,
    'cf_city', v_app.cf_city,
    'reviewed_by', v_app.reviewed_by,
    'reviewed_at', v_app.reviewed_at,
    'review_note', v_app.review_note,
    'assigned_to', v_app.assigned_to,
    'converted_user_id', v_app.converted_user_id,
    'agency_id', v_app.agency_id,
    'created_at', v_app.created_at,
    'updated_at', v_app.updated_at,
    'events', coalesce(v_events, '[]'::jsonb),
    'emails', coalesce(v_emails, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_partner_application_detail(uuid) from public;
grant execute on function public.admin_partner_application_detail(uuid) to authenticated;

-- Admin: action (approve/reject/request_info/etc.)
create or replace function public.admin_partner_application_action(
  p_id uuid,
  p_action text,
  p_note text default null,
  p_email_subject text default null,
  p_email_body text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app record;
  v_new_status public.partner_application_status;
  v_email_kind public.partner_email_kind;
begin
  if not public.admin_has_permission(auth.uid(), 'agencies.view') then
    raise exception 'Permission denied: agencies.view required';
  end if;

  if p_action in ('approve','reject','request_info') and not public.admin_has_permission(auth.uid(), 'agencies.applications.review') then
    raise exception 'Permission denied: agencies.applications.review required';
  end if;

  select * into v_app from public.partner_applications where id = p_id;
  if not found then
    raise exception 'Application not found';
  end if;

  v_new_status := case p_action
    when 'start_review' then 'under_review'
    when 'request_info' then 'info_requested'
    when 'approve' then 'approved'
    when 'reject' then 'rejected'
    when 'reopen' then 'under_review'
    else null
  end;

  if v_new_status is null then
    raise exception 'Invalid action';
  end if;

  update public.partner_applications
  set status = v_new_status,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = coalesce(p_note, review_note),
      updated_at = now()
  where id = p_id;

  -- Audit
  insert into public.partner_application_events (application_id, event_type, actor_user_id, actor_email, note)
  values (p_id, p_action, auth.uid(), (select email from auth.users where id = auth.uid()), p_note);

  -- Queue email if subject/body provided
  if p_email_subject is not null and p_email_body is not null then
    v_email_kind := case p_action
      when 'request_info' then 'info_requested'
      when 'approve' then 'approved'
      when 'reject' then 'rejected'
      else 'custom'
    end;

    insert into public.partner_application_emails (application_id, kind, recipient, subject, body_text, created_by)
    values (p_id, v_email_kind, v_app.email, p_email_subject, p_email_body, auth.uid());
  end if;

  return jsonb_build_object('id', p_id, 'status', v_new_status);
end;
$$;

revoke all on function public.admin_partner_application_action(uuid, text, text, text, text) from public;
grant execute on function public.admin_partner_application_action(uuid, text, text, text, text) to authenticated;

-- Admin: queue custom email
create or replace function public.admin_queue_partner_email(
  p_application_id uuid,
  p_kind text,
  p_subject text,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_id uuid;
begin
  if not public.admin_has_permission(auth.uid(), 'agencies.view') then
    raise exception 'Permission denied';
  end if;

  select email into v_email from public.partner_applications where id = p_application_id;
  if not found then
    raise exception 'Application not found';
  end if;

  insert into public.partner_application_emails (application_id, kind, recipient, subject, body_text, created_by)
  values (p_application_id, p_kind::public.partner_email_kind, v_email, p_subject, p_body, auth.uid())
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'status', 'queued');
end;
$$;

revoke all on function public.admin_queue_partner_email(uuid, text, text, text) from public;
grant execute on function public.admin_queue_partner_email(uuid, text, text, text) to authenticated;

-- Admin: document signed URL (Worker proxies)
create or replace function public.admin_partner_document_url(p_application_id uuid, p_path text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app record;
  v_doc jsonb;
begin
  if not public.admin_has_permission(auth.uid(), 'agencies.view') then
    raise exception 'Permission denied';
  end if;

  select * into v_app from public.partner_applications where id = p_application_id;
  if not found then
    raise exception 'Application not found';
  end if;

  -- Verify document belongs to application
  select jsonb_array_elements(v_app.documents) into v_doc
  where (jsonb_array_elements(v_app.documents))->>'path' = p_path;

  if v_doc is null then
    raise exception 'Document not found in application';
  end if;

  -- Return path; Worker will generate signed URL
  return jsonb_build_object('path', p_path, 'name', v_doc->>'name', 'mime_type', v_doc->>'mime_type');
end;
$$;

revoke all on function public.admin_partner_document_url(uuid, text) from public;
grant execute on function public.admin_partner_document_url(uuid, text) to authenticated;

-- Email dispatch: claim batch for Edge Function
create or replace function public.partner_email_claim_batch(p_limit int default 10)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
  v_emails jsonb;
begin
  -- Only service_role (Edge Function)
  if current_setting('role')::text != 'service_role' then
    raise exception 'Unauthorized';
  end if;

  select array_agg(id) into v_ids
  from public.partner_application_emails
  where status in ('queued','failed')
    and attempts < 5
  order by created_at
  limit p_limit;

  if v_ids is null or array_length(v_ids, 1) is null then
    return jsonb_build_object('emails', '[]'::jsonb);
  end if;

  update public.partner_application_emails
  set status = 'sending',
      attempts = attempts + 1,
      updated_at = now()
  where id = any(v_ids);

  select jsonb_agg(jsonb_build_object(
    'id', id,
    'application_id', application_id,
    'kind', kind,
    'recipient', recipient,
    'subject', subject,
    'body_text', body_text,
    'body_html', body_html
  )) into v_emails
  from public.partner_application_emails
  where id = any(v_ids);

  return jsonb_build_object('emails', coalesce(v_emails, '[]'::jsonb));
end;
$$;

revoke all on function public.partner_email_claim_batch(int) from public;
grant execute on function public.partner_email_claim_batch(int) to service_role;

-- Email dispatch: mark sent
create or replace function public.partner_email_mark_sent(p_id uuid, p_provider_message_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('role')::text != 'service_role' then
    raise exception 'Unauthorized';
  end if;

  update public.partner_application_emails
  set status = 'sent',
      provider_message_id = p_provider_message_id,
      sent_at = now(),
      updated_at = now()
  where id = p_id;
end;
$$;

revoke all on function public.partner_email_mark_sent(uuid, text) from public;
grant execute on function public.partner_email_mark_sent(uuid, text) to service_role;

-- Email dispatch: mark failed
create or replace function public.partner_email_mark_failed(p_id uuid, p_error text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('role')::text != 'service_role' then
    raise exception 'Unauthorized';
  end if;

  update public.partner_application_emails
  set status = 'failed',
      error = p_error,
      updated_at = now()
  where id = p_id;
end;
$$;

revoke all on function public.partner_email_mark_failed(uuid, text) from public;
grant execute on function public.partner_email_mark_failed(uuid, text) to service_role;

-- Email dispatch handled by Worker + Edge Function (no DB trigger needed)
