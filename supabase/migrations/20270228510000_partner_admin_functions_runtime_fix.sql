-- ============================================================================
-- Partner application admin + dispatch functions: runtime correctness
-- ============================================================================
-- 20270219000000_partner_applications.sql was never executed end to end, so six
-- of its functions fail at run time:
--
-- 1. admin_partner_applications / admin_partner_application_detail /
--    partner_email_claim_batch put `order by created_at` *after* the aggregate
--    (jsonb_agg / array_agg) instead of inside it. With a bare aggregate select
--    that is 42803 "column ... must appear in the GROUP BY clause".
-- 2. admin_partner_document_url called the set-returning function
--    jsonb_array_elements() in both the target list and the WHERE clause of the
--    same statement, which Postgres rejects.
-- 3. partner_email_claim_batch / partner_email_mark_sent / partner_email_mark_failed
--    guarded on `current_setting('role') = 'service_role'`. Inside a SECURITY
--    DEFINER function that setting is 'none'/'default' for every caller, so all
--    three always raised 'Unauthorized'. The ACL (service_role only) already is
--    the real boundary; the guard is rewritten to read the PostgREST JWT claim
--    and to keep working for background sessions (pg_cron) that carry no claim.
--
-- Signatures, permission gates, returned JSON shape and grants stay identical, so
-- the web and mobile admin panels need no change. Nothing financial is touched.

-- ---------------------------------------------------------------------------
-- 1) List applications (filters + pagination + newest first)
-- ---------------------------------------------------------------------------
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

  -- ORDER BY + LIMIT/OFFSET must happen in the page subquery; the aggregate then
  -- preserves that order.
  select jsonb_agg(row_to_json(p)::jsonb order by p.created_at desc) into v_items
  from (
    select id, reference, program, status, full_name, email, country_code, city,
           company_name, created_at, reviewed_at
    from public.partner_applications
    where (p_status is null or status::text = p_status)
      and (p_program is null or program::text = p_program)
      and (p_search is null or full_name ilike '%' || p_search || '%' or email ilike '%' || p_search || '%' or reference ilike '%' || p_search || '%' or company_name ilike '%' || p_search || '%')
    order by created_at desc
    limit p_limit offset p_offset
  ) p;

  return jsonb_build_object('items', coalesce(v_items, '[]'::jsonb), 'total', v_total);
end;
$$;

revoke all on function public.admin_partner_applications(text, text, text, int, int) from public;
grant execute on function public.admin_partner_applications(text, text, text, int, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Application detail (profile + timeline + email history)
-- ---------------------------------------------------------------------------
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

  select jsonb_agg(row_to_json(e)::jsonb order by e.created_at desc) into v_events
  from (
    select id, event_type, actor_email, note, metadata, created_at
    from public.partner_application_events
    where application_id = p_id
  ) e;

  select jsonb_agg(row_to_json(m)::jsonb order by m.created_at desc) into v_emails
  from (
    select id, kind, recipient, subject, status, error, attempts, created_at, sent_at
    from public.partner_application_emails
    where application_id = p_id
  ) m;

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

-- ---------------------------------------------------------------------------
-- 3) Document lookup for the signed-URL proxy route
-- ---------------------------------------------------------------------------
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

  -- The document must belong to this application. Unnesting happens in FROM,
  -- never in WHERE.
  select d into v_doc
  from jsonb_array_elements(coalesce(v_app.documents, '[]'::jsonb)) as d
  where d->>'path' = p_path
  limit 1;

  if v_doc is null then
    raise exception 'Document not found in application';
  end if;

  -- Return path; Worker will generate signed URL
  return jsonb_build_object('path', p_path, 'name', v_doc->>'name', 'mime_type', v_doc->>'mime_type');
end;
$$;

revoke all on function public.admin_partner_document_url(uuid, text) from public;
grant execute on function public.admin_partner_document_url(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Claim a dispatch batch (service_role only)
-- ---------------------------------------------------------------------------
create or replace function public.partner_email_claim_batch(p_limit int default 10)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_ids uuid[];
  v_emails jsonb;
begin
  -- PostgREST publishes the request role in request.jwt.claims. Background
  -- sessions (pg_cron) carry no claim and are already restricted to the owner.
  v_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'service_role');
  if v_role <> 'service_role' then
    raise exception 'Unauthorized';
  end if;

  -- Skip rows another worker already claimed, and keep page ordering explicit.
  select array_agg(s.id) into v_ids
  from (
    select id
    from public.partner_application_emails
    where status in ('queued', 'failed')
      and attempts < 5
    order by created_at
    limit p_limit
    for update skip locked
  ) s;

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
  ) order by created_at) into v_emails
  from public.partner_application_emails
  where id = any(v_ids);

  return jsonb_build_object('emails', coalesce(v_emails, '[]'::jsonb));
end;
$$;

revoke all on function public.partner_email_claim_batch(int) from public;
grant execute on function public.partner_email_claim_batch(int) to service_role;

-- ---------------------------------------------------------------------------
-- 5 + 6) Dispatch result writers (service_role only)
-- ---------------------------------------------------------------------------
create or replace function public.partner_email_mark_sent(p_id uuid, p_provider_message_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  v_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'service_role');
  if v_role <> 'service_role' then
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

create or replace function public.partner_email_mark_failed(p_id uuid, p_error text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  v_role := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'service_role');
  if v_role <> 'service_role' then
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

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228510000', 'partner_admin_functions_runtime_fix')
on conflict (version) do nothing;
