-- Yöneticilere yazılan ajans bildirimleri (başvuru, ödeme, doğrulama vb.)
-- tıklanınca yönetim panelinin ilgili bölümünü açsın diye `source: admin_alert`
-- ve `deep_link` ile işaretlenir; aynı bağlantı push gövdesine de taşınır.
-- Ajans ekibine giden bildirimlerin verisi ve akışı değişmez.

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
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_data jsonb;
  v_push_data jsonb;
begin
  if p_user_id is null then
    return;
  end if;
  if not public.notifications_enabled(p_user_id, 'agency') then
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

  v_push_data := jsonb_build_object(
    'kind', p_kind,
    'agency_id', p_agency_id,
    'url', 'sigo://agency'
  );
  if nullif(v_data ->> 'deep_link', '') is not null then
    v_push_data := v_push_data || jsonb_build_object('deep_link', v_data ->> 'deep_link');
  end if;

  begin
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'agency',
      coalesce(p_dedupe, 'agency:' || gen_random_uuid()::text),
      jsonb_build_object(
        'title', p_title,
        'body', p_body,
        'data', v_push_data
      )
    );
  exception when unique_violation then
    null;
  end;
end;
$function$;

create or replace function public.agency_notify_admins(
  p_agency_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_admin uuid;
  v_data jsonb := coalesce(p_data, '{}'::jsonb);
  v_link text;
  v_agency_id text;
begin
  v_agency_id := nullif(coalesce(v_data ->> 'agency_id', p_agency_id::text), '');

  v_link := case p_kind
    when 'application_submitted' then
      '/admin/agencies?tab=applications'
        || case when nullif(v_data ->> 'application_id', '') is not null
             then '&applicationId=' || (v_data ->> 'application_id') else '' end
    when 'payout_requested' then
      '/admin/agencies?tab=payouts'
        || case when nullif(v_data ->> 'payout_id', '') is not null
             then '&payoutId=' || (v_data ->> 'payout_id') else '' end
    when 'payout_profile_review' then
      '/admin/agencies?tab=profiles'
        || case when nullif(v_data ->> 'payout_profile_id', '') is not null
             then '&profileId=' || (v_data ->> 'payout_profile_id') else '' end
    when 'agency_document_uploaded' then '/admin/agencies?tab=agencies'
    when 'agency_verification_review' then '/admin/agencies?tab=agencies'
    when 'agency_verification_completed' then '/admin/agencies?tab=agencies'
    when 'agency_contact_request' then '/admin/agencies?tab=overview'
    else null
  end;

  if v_link is not null
     and p_kind in (
       'agency_document_uploaded',
       'agency_verification_review',
       'agency_verification_completed'
     )
     and v_agency_id is not null then
    v_link := v_link || '&agencyId=' || v_agency_id;
  end if;

  if v_link is not null then
    v_data := v_data || jsonb_build_object(
      'source', 'admin_alert',
      'event', p_kind,
      'deep_link', v_link
    );
  end if;

  for v_admin in
    select am.user_id
    from public.admin_members am
    where am.active
      and (
        am.role = 'super_admin'
        or exists (
          select 1 from public.admin_role_permissions rp
          where rp.role = am.role and rp.permission = 'agencies.view'
        )
        or exists (
          select 1 from public.admin_member_permissions mp
          where mp.user_id = am.user_id and mp.permission = 'agencies.view'
        )
      )
  loop
    perform public.agency_notify(
      v_admin, p_agency_id, p_kind, p_title, p_body, v_data,
      'agency-admin:' || p_kind || ':' || gen_random_uuid()::text
    );
  end loop;
end;
$function$;
