-- 20270308000000_agency_web_application_flow.sql
--
-- TALEP
--   Ajans programı web başvurusu (sigochat.com /tr/basvuru/agency/) ajans kuracak
--   kişiden artık şunları istiyor: ad, soyad, istediği ajans/görünen ad, ülke,
--   WhatsApp, Telegram, boydan + selfie fotoğraflar (2-3) ve üç kısa soru
--   (18+ sohbet: evet/hayır/kısmen, günde kaç saat: 4/8/12, daha önce ajans veya
--   Sigo benzeri uygulamada görüntülü sohbet kullanımı). E-posta opsiyonel.
--   Başvuru onaylandığında ajans kaydı + başvuru sahibinin hesabı (ad soyad, ülke,
--   Sigo Ajans unvanı) açılıyor ve başvuru her iki admin yüzeyinde
--   (mobil /admin/agencies → Web Başvuruları, web admin /agencies) fotoğraflarıyla
--   birlikte incelenip onaylan/red edilebiliyor.
--
-- TASARIM
--   * Yalnızca eklemelidir: mevcut satırlar, referans üretimi, olay/e-posta
--     tabloları ve program enum'u aynen korunur. email/phone NOT NULL'dan düşer,
--     yerine "en az bir iletişim kanalı" kısıtı gelir.
--   * Fotoğraflar documents jsonb içinde {path,name,mime_type,size_bytes,kind}
--     olarak durur (kind: selfie | full_body | other). Kovaya yazma hâlâ yalnız
--     Worker üzerinden, service_role ile olur.
--   * Onay → hesap açma tek RPC'de olamaz: auth.users satırı GoTrue admin API'si
--     ile (şifre dahil) oluşturulmalı. Bu yüzden ikiye bölündü:
--       admin_partner_agency_provision_prepare → yetki + önerilen kullanıcı adı /
--         giriş e-postası (service_role, çağıran yönetici id'si parametre olarak
--         geçer; auth.uid() servis çağrısında null olduğu için kullanılmaz).
--       admin_partner_agency_provision_commit → kullanıcı id'si geldikten sonra
--         ajans, owner üyeliği, anlaşma+v1, profil adı/soyadı/ülkesi, başvuru
--         bağı, olay ve denetim tek işlemde kurulur.
--     Edge Function `partner-agency-provision` bu ikisini çağırır ve şifreyi bir
--     kez yöneticiye döner; e-posta varsa gönderir, yoksa yönetici şifreyi
--     WhatsApp/Telegram üzerinden iletir.
--   * Ajans programı için düz "approve" artık kasıtlı olarak reddedilir
--     (agency_approve_requires_provision): hesap açılmadan "approved" durumu,
--     onaylanmış ama erişimi olmayan ajans anlamına gelir.
--
-- Tanımlar 20270228480000 (submit) ve 20270228510000 (admin fonksiyonları)
-- sürümlerinden türetildi; imzalar ve dönen alan adları korunup yalnız alan
-- eklendi, böylece mevcut web/mobil admin ekranları kırılmaz.

begin;

-- ---------------------------------------------------------------------------
-- 1) Başvuru alanları
-- ---------------------------------------------------------------------------
alter table public.partner_applications
  add column if not exists first_name text check (first_name is null or char_length(btrim(first_name)) <= 60),
  add column if not exists last_name text check (last_name is null or char_length(btrim(last_name)) <= 60),
  add column if not exists agency_title text check (agency_title is null or char_length(btrim(agency_title)) between 2 and 120),
  add column if not exists whatsapp text check (whatsapp is null or char_length(whatsapp) <= 40),
  add column if not exists telegram text check (telegram is null or char_length(telegram) <= 80),
  add column if not exists qa_adult_chat text check (qa_adult_chat is null or qa_adult_chat in ('yes', 'no', 'partial')),
  add column if not exists qa_hours_per_day smallint check (qa_hours_per_day is null or qa_hours_per_day in (4, 8, 12)),
  add column if not exists qa_previous_video_chat boolean,
  add column if not exists owner_user_id uuid references auth.users (id) on delete set null,
  add column if not exists credentials_issued_at timestamptz;

-- E-posta/telefon artık zorunlu değil; başvuru sahibi WhatsApp ya da Telegram
-- bırakabiliyor. Telefon alanı eski satırlar için dolu kalır.
alter table public.partner_applications alter column email drop not null;
alter table public.partner_applications alter column phone drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'partner_applications_contact_channel'
      and conrelid = 'public.partner_applications'::regclass
  ) then
    alter table public.partner_applications
      add constraint partner_applications_contact_channel
      check (
        email is not null
        or whatsapp is not null
        or telegram is not null
        or phone is not null
      ) not valid;
  end if;
end;
$$;

create index if not exists partner_applications_owner_idx
  on public.partner_applications (owner_user_id)
  where owner_user_id is not null;

create index if not exists partner_applications_agency_idx
  on public.partner_applications (agency_id)
  where agency_id is not null;

-- ---------------------------------------------------------------------------
-- 2) Belge/fotoğraf kümesi denetimi
--    kind: selfie | full_body | other — ajans başvurusunda selfie ve boydan şart.
-- ---------------------------------------------------------------------------
create or replace function public.partner_application_photos_ok(
  p_documents jsonb,
  p_required_kinds text[] default array[]::text[]
)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select case
    when p_documents is null or jsonb_typeof(p_documents) <> 'array' then false
    when jsonb_array_length(p_documents) > 4 then false
    -- Her öğe kovada gerçek bir nesneyi göstermeli ve izinli türde olmalı.
    when exists (
      select 1
      from jsonb_array_elements(p_documents) as d
      where coalesce(d->>'path', '') = ''
         or coalesce(d->>'mime_type', '') not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
         -- Selfie ve boydan fotoğraf gerçekten görüntü olmalı; pdf kabul edilmez.
         or (coalesce(d->>'kind', '') in ('selfie', 'full_body')
             and coalesce(d->>'mime_type', '') not in ('image/jpeg', 'image/png', 'image/webp'))
    ) then false
    when cardinality(coalesce(p_required_kinds, array[]::text[])) > 0 and not (
      select bool_and(found_it)
      from unnest(p_required_kinds) as required_kind
      cross join lateral (
        select exists (
          select 1
          from jsonb_array_elements(p_documents) as d
          where d->>'kind' = required_kind
        ) as found_it
      ) hits
    ) then false
    else true
  end;
$$;

revoke all on function public.partner_application_photos_ok(jsonb, text[]) from public, anon;
grant execute on function public.partner_application_photos_ok(jsonb, text[]) to service_role;

-- ---------------------------------------------------------------------------
-- 3) submit_partner_application — yeni alanlar + opsiyonel e-posta
--    (20270228480000_partner_program_global_agency.sql:82 body'sünden türedi.)
-- ---------------------------------------------------------------------------
create or replace function public.submit_partner_application(
  p_payload jsonb,
  p_documents jsonb,
  p_meta jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_ref text;
  v_program text;
  v_email text;
  v_whatsapp text;
  v_telegram text;
  v_phone text;
  v_first text;
  v_last text;
  v_full text;
  v_lang text;
  v_consent_terms boolean;
  v_consent_privacy boolean;
  v_subject text;
  v_body text;
begin
  v_program := p_payload->>'program';
  v_lang := lower(coalesce(p_payload->>'preferred_language', 'en'));
  v_consent_terms := coalesce((p_payload->>'consent_terms')::boolean, false);
  v_consent_privacy := coalesce((p_payload->>'consent_privacy')::boolean, false);

  -- Program, partner_application_program enum etiketlerinden biri olmalı.
  if v_program is null or not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    join pg_enum e on e.enumtypid = t.oid
    where n.nspname = 'public'
      and t.typname = 'partner_application_program'
      and e.enumlabel = v_program
  ) then
    raise exception 'Invalid program';
  end if;

  -- İletişim kanalları: e-posta opsiyonel, ama en az biri olmalı.
  v_email := nullif(lower(btrim(coalesce(p_payload->>'email', ''))), '');
  v_whatsapp := nullif(btrim(coalesce(p_payload->>'whatsapp', '')), '');
  v_telegram := nullif(btrim(coalesce(p_payload->>'telegram', '')), '');
  v_phone := nullif(btrim(coalesce(p_payload->>'phone', '')), '');

  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Invalid email';
  end if;
  if v_email is null and v_whatsapp is null and v_telegram is null and v_phone is null then
    raise exception 'Contact channel required';
  end if;

  if not v_consent_terms or not v_consent_privacy then
    raise exception 'Terms and privacy consent required';
  end if;

  -- Ad/soyad: ajans formu ayrı input ister; full_name her zaman dolu tutulur.
  v_first := nullif(btrim(coalesce(p_payload->>'first_name', '')), '');
  v_last := nullif(btrim(coalesce(p_payload->>'last_name', '')), '');
  v_full := nullif(btrim(coalesce(p_payload->>'full_name', '')), '');
  if v_full is null then
    v_full := nullif(btrim(concat_ws(' ', v_first, v_last)), '');
  end if;
  if v_full is null and v_first is null and v_last is null then
    raise exception 'Name required';
  end if;

  -- Ajans başvurusu: kısa sorular ve boydan + selfie fotoğraflar zorunlu.
  if v_program = 'agency' then
    if coalesce(p_payload->>'qa_adult_chat', '') not in ('yes', 'no', 'partial') then
      raise exception 'Adult chat answer required';
    end if;
    if coalesce(p_payload->>'qa_hours_per_day', '') not in ('4', '8', '12') then
      raise exception 'Daily hours answer required';
    end if;
    if not public.partner_application_photos_ok(
      coalesce(p_documents, '[]'::jsonb),
      array['selfie', 'full_body']
    ) then
      raise exception 'Selfie and full body photos required';
    end if;
  elsif not public.partner_application_photos_ok(coalesce(p_documents, '[]'::jsonb)) then
    raise exception 'Invalid documents';
  end if;

  -- Rate limit: aynı ip_hash ile 10 dakikada en fazla 5 başvuru.
  if p_meta->>'ip_hash' is not null then
    if (select count(*) from public.partner_applications
        where ip_hash = p_meta->>'ip_hash'
        and created_at > now() - interval '10 minutes') >= 5 then
      raise exception 'Rate limit exceeded';
    end if;
  end if;

  v_ref := public.partner_application_generate_reference(v_program);

  insert into public.partner_applications (
    reference,
    program,
    agency_model,
    full_name,
    first_name,
    last_name,
    agency_title,
    email,
    phone,
    whatsapp,
    telegram,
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
    qa_adult_chat,
    qa_hours_per_day,
    qa_previous_video_chat,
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
    v_program::public.partner_application_program,
    p_payload->>'agency_model',
    v_full,
    v_first,
    v_last,
    nullif(btrim(coalesce(p_payload->>'agency_title', '')), ''),
    v_email,
    coalesce(v_phone, v_whatsapp),
    v_whatsapp,
    v_telegram,
    case when v_lang = 'tr' then 'tr'
         when v_lang = 'es' then 'es'
         else 'en' end,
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
    nullif(upper(coalesce(p_payload->>'payout_country', '')), ''),
    p_payload->>'bank_name',
    p_payload->>'motivation',
    p_payload->>'qa_adult_chat',
    nullif(coalesce(p_payload->>'qa_hours_per_day', ''), '')::smallint,
    (p_payload->>'qa_previous_video_chat')::boolean,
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

  insert into public.partner_application_events (application_id, event_type, metadata)
  values (v_id, 'submitted', jsonb_build_object(
    'reference', v_ref,
    'program', v_program,
    'channel', case when v_email is not null then 'email'
                    when v_whatsapp is not null then 'whatsapp'
                    when v_telegram is not null then 'telegram'
                    else 'phone' end
  ));

  -- Alındı e-postası yalnızca adres varsa kuyruğa girer (yoksa başvuru numarası
  -- ekran üzerinden WhatsApp/Telegram'a kopyalanabiliyor).
  if v_email is not null then
    if v_lang = 'tr' then
      v_subject := 'Sigo başvurunuz alındı — ' || v_ref;
      v_body := 'Sigo ' || replace(v_program, '_', ' ') || ' programına başvurunuz için teşekkürler. Başvuru numaranız: ' || v_ref
        || '. Başvurunuzu inceliyoruz ve 2-3 iş günü içinde sizinle iletişime geçeceğiz. Bu e-postayı siz talep ettiğiniz için alıyorsunuz; başvuru numarınızı saklayın.';
    elsif v_lang = 'es' then
      v_subject := 'Solicitud recibida — ' || v_ref;
      v_body := 'Gracias por postularte al programa Sigo ' || replace(v_program, '_', ' ') || '. Tu número de referencia es ' || v_ref
        || '. Revisaremos tu solicitud y te contactaremos en 2-3 días hábiles.';
    else
      v_subject := 'Sigo partner application received — ' || v_ref;
      v_body := 'Thank you for applying to the Sigo ' || replace(v_program, '_', ' ') || ' program. Your reference is ' || v_ref || '. We will review your application and contact you within 2-3 business days.';
    end if;

    insert into public.partner_application_emails (application_id, kind, recipient, subject, body_text)
    values (v_id, 'received', v_email, v_subject, v_body);
  end if;

  return jsonb_build_object('id', v_id, 'reference', v_ref, 'status', 'submitted');
end;
$$;

revoke all on function public.submit_partner_application(jsonb, jsonb, jsonb) from public;
grant execute on function public.submit_partner_application(jsonb, jsonb, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Admin: liste (yeni alanlar + WhatsApp/Telegram araması)
--    (20270228510000_partner_admin_functions_runtime_fix.sql:27 body'sünden türedi.)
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
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
  v_total int;
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not public.admin_has_permission(auth.uid(), 'agencies.view') then
    raise exception 'Permission denied';
  end if;

  select count(*) into v_total
  from public.partner_applications
  where (p_status is null or status::text = p_status)
    and (p_program is null or program::text = p_program)
    and (v_q is null
      or full_name ilike '%' || v_q || '%'
      or coalesce(first_name, '') || ' ' || coalesce(last_name, '') ilike '%' || v_q || '%'
      or coalesce(email, '') ilike '%' || v_q || '%'
      or coalesce(whatsapp, '') ilike '%' || v_q || '%'
      or coalesce(telegram, '') ilike '%' || v_q || '%'
      or reference ilike '%' || v_q || '%'
      or coalesce(company_name, '') ilike '%' || v_q || '%');

  -- ORDER BY + LIMIT/OFFSET alt sorguda kalmalı; toplama o sırayı korur.
  select jsonb_agg(row_to_json(p)::jsonb order by p.created_at desc) into v_items
  from (
    select id, reference, program, status, full_name, first_name, last_name, agency_title,
           email, phone, whatsapp, telegram, country_code, city, company_name,
           qa_adult_chat, qa_hours_per_day, qa_previous_video_chat,
           agency_id, owner_user_id, credentials_issued_at,
           jsonb_array_length(coalesce(documents, '[]'::jsonb)) as document_count,
           created_at, reviewed_at
    from public.partner_applications
    where (p_status is null or status::text = p_status)
      and (p_program is null or program::text = p_program)
      and (v_q is null
        or full_name ilike '%' || v_q || '%'
        or coalesce(first_name, '') || ' ' || coalesce(last_name, '') ilike '%' || v_q || '%'
        or coalesce(email, '') ilike '%' || v_q || '%'
        or coalesce(whatsapp, '') ilike '%' || v_q || '%'
        or coalesce(telegram, '') ilike '%' || v_q || '%'
        or reference ilike '%' || v_q || '%'
        or coalesce(company_name, '') ilike '%' || v_q || '%')
    order by created_at desc
    limit p_limit offset p_offset
  ) p;

  return jsonb_build_object('items', coalesce(v_items, '[]'::jsonb), 'total', v_total);
end;
$$;

revoke all on function public.admin_partner_applications(text, text, text, int, int) from public;
grant execute on function public.admin_partner_applications(text, text, text, int, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Admin: detay (yeni alanlar + açılan hesap/ajans özeti)
--    (20270228510000_partner_admin_functions_runtime_fix.sql:77 body'sünden türedi.)
-- ---------------------------------------------------------------------------
create or replace function public.admin_partner_application_detail(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_app record;
  v_events jsonb;
  v_emails jsonb;
  v_owner jsonb;
  v_agency jsonb;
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

  -- Onaylandıysa açılan hesabın görünen bilgileri (tek bakışta doğrulama).
  select jsonb_build_object(
    'user_id', p.id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'country_code', p.country_code,
    'email', u.email
  ) into v_owner
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.id = v_app.owner_user_id;

  select jsonb_build_object(
    'id', a.id,
    'name', a.name,
    'slug', a.slug,
    'status', a.status,
    'verification_status', a.verification_status,
    'country_code', a.country_code,
    'agency_user_id', a.agency_user_id
  ) into v_agency
  from public.agencies a
  where a.id = v_app.agency_id;

  return jsonb_build_object(
    'id', v_app.id,
    'reference', v_app.reference,
    'program', v_app.program,
    'agency_model', v_app.agency_model,
    'status', v_app.status,
    'full_name', v_app.full_name,
    'first_name', v_app.first_name,
    'last_name', v_app.last_name,
    'agency_title', v_app.agency_title,
    'email', v_app.email,
    'phone', v_app.phone,
    'whatsapp', v_app.whatsapp,
    'telegram', v_app.telegram,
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
    'qa_adult_chat', v_app.qa_adult_chat,
    'qa_hours_per_day', v_app.qa_hours_per_day,
    'qa_previous_video_chat', v_app.qa_previous_video_chat
  ) || jsonb_build_object(
    -- jsonb_build_object 100 argümanı geçemez; ikinci bloğa bölündü.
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
    'owner_user_id', v_app.owner_user_id,
    'agency_id', v_app.agency_id,
    'credentials_issued_at', v_app.credentials_issued_at,
    'created_at', v_app.created_at,
    'updated_at', v_app.updated_at,
    'owner', v_owner,
    'agency', v_agency,
    'events', coalesce(v_events, '[]'::jsonb),
    'emails', coalesce(v_emails, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_partner_application_detail(uuid) from public;
grant execute on function public.admin_partner_application_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Admin: düz aksiyon — ajans onayı provizyona yönlendirir, red gerekçe ister
--    (20270219000000_partner_applications.sql:531 body'sünden türedi.)
-- ---------------------------------------------------------------------------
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
set search_path = public, pg_temp
as $$
declare
  v_app record;
  v_new_status public.partner_application_status;
  v_email_kind public.partner_email_kind;
begin
  if not public.admin_has_permission(auth.uid(), 'agencies.view') then
    raise exception 'Permission denied: agencies.view required';
  end if;

  if p_action in ('approve', 'reject', 'request_info')
     and not public.admin_has_permission(auth.uid(), 'agencies.applications.review') then
    raise exception 'Permission denied: agencies.applications.review required';
  end if;

  select * into v_app from public.partner_applications where id = p_id for update;
  if not found then
    raise exception 'Application not found';
  end if;

  -- Ajans başvurusu onayı, hesap açılmadan tamamlanmış sayılmaz.
  if p_action = 'approve' and v_app.program = 'agency' and v_app.agency_id is null then
    raise exception 'agency_approve_requires_provision';
  end if;

  if p_action = 'reject' and char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Rejection requires a short reason';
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

  insert into public.partner_application_events (application_id, event_type, actor_user_id, actor_email, note)
  values (p_id, p_action, auth.uid(), (select email from auth.users where id = auth.uid()), p_note);

  if p_email_subject is not null and p_email_body is not null and v_app.email is not null then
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

-- ---------------------------------------------------------------------------
-- 7) Admin: onay → ajans + hesap provizyonu (prepare)
--    Yalnız service_role (Edge Function). Çağıran yönetici id'si parametredir;
--    auth.uid() servis çağrısında null olduğundan kullanılamaz.
-- ---------------------------------------------------------------------------
-- Üçüncü argüman eklenince imza değişir; eski iki argümanlı hâli bırakılmamalı.
drop function if exists public.admin_partner_agency_provision_prepare(uuid, uuid);

create or replace function public.admin_partner_agency_provision_prepare(
  p_id uuid,
  p_caller_user_id uuid,
  p_use_synthetic_email boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_app record;
  v_agency public.agencies;
  v_owner public.profiles;
  v_base text;
  v_username text;
  v_email text;
  v_try int := 0;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_caller_user_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.admin_has_permission(p_caller_user_id, 'agencies.applications.review') then
    raise exception 'Permission denied: agencies.applications.review required';
  end if;

  select * into v_app from public.partner_applications where id = p_id;
  if not found then
    raise exception 'Application not found';
  end if;
  if v_app.program <> 'agency' then
    raise exception 'not_an_agency_application' using errcode = '22023';
  end if;

  -- Zaten provizyon yapılmışsa aynı bilgileri döndür, ikinci hesap açma.
  if v_app.agency_id is not null then
    select * into v_agency from public.agencies where id = v_app.agency_id;
    select * into v_owner from public.profiles where id = v_app.owner_user_id;
    return jsonb_build_object(
      'mode', 'provisioned',
      'application_id', v_app.id,
      'agency_id', v_agency.id,
      'agency_name', v_agency.name,
      'slug', v_agency.slug,
      'username', v_owner.username,
      'login_email', (select u.email from auth.users u where u.id = v_app.owner_user_id),
      'agency_user_id', v_agency.agency_user_id
    );
  end if;

  if v_app.status = 'rejected' then
    raise exception 'rejected_application' using errcode = '22023';
  end if;

  -- Kullanıcı adı: ad_soyad_ajansadından türetilir, çakışırsa referans eklenir.
  v_base := lower(btrim(concat_ws('_', nullif(v_app.first_name, ''), nullif(v_app.last_name, ''))));
  v_base := regexp_replace(v_base, '[^a-z0-9]+', '_', 'g');
  v_base := btrim(v_base, '_');
  if char_length(v_base) < 3 then
    v_base := 'ajans';
  end if;
  v_username := lower(substr(v_base, 1, 14) || substr(replace(v_app.reference, '-', ''), 1, 5));
  while exists (select 1 from public.profiles p where p.username_lower = v_username) and v_try < 20 loop
    v_try := v_try + 1;
    v_username := lower(substr(v_base, 1, 12)) || substr(replace(gen_random_uuid()::text, '-', ''), 1, 7);
  end loop;
  if char_length(v_username) > 20 then
    v_username := substr(v_username, 1, 20);
  end if;

  -- E-posta varsa giriş adresi odur; yoksa yönetilebilir sentetik adres üretilir
  -- ve şifre WhatsApp/Telegram üzerinden iletilir. Sentetik adres referanstan
  -- türetilir: ad soyad Türkçe karakter içerdiği için kullanıcı adı değil.
  v_email := lower(btrim(coalesce(v_app.email, '')));
  if v_email <> '' and p_use_synthetic_email then
    -- Yönetici çakışmayı gördü ve ajans için ayrı bir hesap istiyor.
    v_email := '';
  end if;
  if v_email = '' then
    v_email := 'owner-' || lower(replace(v_app.reference, '-', '')) || '@accounts.sigochat.com';
  end if;
  if exists (select 1 from auth.users u where lower(btrim(coalesce(u.email, ''))) = v_email) then
    raise exception 'contact_email_in_use' using errcode = '23505';
  end if;

  return jsonb_build_object(
    'mode', 'create',
    'application_id', v_app.id,
    'reference', v_app.reference,
    'first_name', v_app.first_name,
    'last_name', v_app.last_name,
    'full_name', v_app.full_name,
    'suggested_username', v_username,
    'login_email', v_email,
    'synthetic_email', (v_email <> lower(btrim(coalesce(v_app.email, '')))),
    'email_conflict', (
      v_app.email is not null
      and exists (select 1 from auth.users u where lower(btrim(coalesce(u.email, ''))) = lower(btrim(v_app.email)))
    ),
    'country_code', v_app.country_code,
    'language', case when v_app.preferred_language in ('tr', 'es') then v_app.preferred_language else 'en' end,
    'agency_name', coalesce(
      nullif(btrim(coalesce(v_app.agency_title, '')), ''),
      nullif(btrim(coalesce(v_app.full_name, '')), ''),
      nullif(btrim(coalesce(v_app.company_name, '')), ''),
      'Sigo Agency'
    ),
    'display_name', coalesce(
      nullif(btrim(concat_ws(' ', v_app.first_name, v_app.last_name)), ''),
      nullif(btrim(coalesce(v_app.full_name, '')), ''),
      'Sigo Agency'
    )
  );
end;
$$;

revoke all on function public.admin_partner_agency_provision_prepare(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_partner_agency_provision_prepare(uuid, uuid, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- 8) Admin: onay → ajans + hesap provizyonu (commit)
--    auth.users satırı Edge Function'da oluşturulduktan sonra tüm bağlar tek
--    işlemde kurulur: ajans, owner üyelik, anlaşma+v1, profil kimliği,
--    başvuru bağı, olay + denetim.
-- ---------------------------------------------------------------------------
create or replace function public.admin_partner_agency_provision_commit(
  p_application_id uuid,
  p_caller_user_id uuid,
  p_owner_user_id uuid,
  p_username text,
  p_agency_name text default null,
  p_login_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_app record;
  v_agency public.agencies;
  v_agreement public.agency_agreements;
  v_version_id uuid;
  v_body text;
  v_slug text;
  v_login_email text;
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_agency_name text;
begin
  if coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_caller_user_id is null or p_owner_user_id is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.admin_has_permission(p_caller_user_id, 'agencies.applications.review') then
    raise exception 'Permission denied: agencies.applications.review required';
  end if;

  select * into v_app from public.partner_applications where id = p_application_id for update;
  if not found then
    raise exception 'Application not found';
  end if;
  if v_app.program <> 'agency' then
    raise exception 'not_an_agency_application' using errcode = '22023';
  end if;

  -- İdempotent: başvuru zaten bir ajansa bağlıysa onu döndür.
  if v_app.agency_id is not null then
    select * into v_agency from public.agencies where id = v_app.agency_id;
    return jsonb_build_object(
      'application_id', v_app.id,
      'agency_id', v_agency.id,
      'slug', v_agency.slug,
      'agency_name', v_agency.name,
      'owner_user_id', v_app.owner_user_id,
      'created', false
    );
  end if;

  if v_username !~ '^[a-z0-9_]+$' or char_length(v_username) < 3 or char_length(v_username) > 20 then
    raise exception 'invalid_username' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles p where p.username_lower = v_username and p.id <> p_owner_user_id) then
    raise exception 'username_taken' using errcode = '23505';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_owner_user_id) then
    raise exception 'owner_user_not_found' using errcode = 'P0002';
  end if;

  v_agency_name := left(
    coalesce(
      nullif(btrim(coalesce(p_agency_name, '')), ''),
      nullif(btrim(coalesce(v_app.agency_title, '')), ''),
      nullif(btrim(coalesce(v_app.full_name, '')), ''),
      'Sigo Agency'
    ),
    120
  );
  if char_length(btrim(v_agency_name)) < 2 then
    v_agency_name := 'Sigo Agency';
  end if;

  v_slug := public.agency_slugify(v_agency_name);
  while exists (select 1 from public.agencies where slug = v_slug) loop
    v_slug := left(v_slug, 40) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  end loop;

  -- agencies.contact_email NOT NULL + e-posta biçimi ister, website_url yalnız
  -- https:// kabul eder, description 1200 karakterle sınırlıdır. E-postasız
  -- başvurularda yönetilebilir sentetik adres yazılır.
  v_login_email := lower(btrim(coalesce(nullif(p_login_email, ''), nullif(v_app.email, ''), '')));
  if v_login_email = '' then
    -- prepare ile aynı sentetik biçim: referanstan türetilir, ascii kalır.
    v_login_email := 'owner-' || lower(replace(v_app.reference, '-', '')) || '@accounts.sigochat.com';
  end if;

  insert into public.agencies (
    name, slug, legal_name, owner_user_id, country_code, operating_countries,
    status, verification_status, description, website_url, contact_email,
    contact_phone, approved_at
  )
  values (
    v_agency_name, v_slug, v_app.legal_name, p_owner_user_id, v_app.country_code,
    case when v_app.country_code is null then '{}'::text[] else array[v_app.country_code] end,
    'active', 'pending',
    left(nullif(btrim(coalesce(v_app.motivation, '')), ''), 1200),
    case when v_app.website_url ~ '^https://' then v_app.website_url else null end,
    v_login_email,
    left(coalesce(v_app.whatsapp, v_app.phone, ''), 40),
    now()
  )
  returning * into v_agency;

  insert into public.agency_members (agency_id, user_id, agency_role, status, joined_at)
  values (v_agency.id, p_owner_user_id, 'owner', 'active', now())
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
    values (v_agreement.id, 1, v_body, md5(v_body), p_caller_user_id)
    returning id into v_version_id;

    update public.agency_agreements
    set current_version_id = v_version_id
    where id = v_agreement.id;
  end if;

  -- Ajans sahibinin profili başvuruda verilen kimlikle eşitlenir; "Sigo Ajans"
  -- unvanı, sahip olduğu aktif ajans üzerinden profil etiketi olarak çizilir
  -- (agency_public_profile → is_owner_profile, 20270230960000).
  update public.profiles
  set first_name = coalesce(nullif(btrim(coalesce(v_app.first_name, '')), ''), first_name),
      last_name = coalesce(nullif(btrim(coalesce(v_app.last_name, '')), ''), last_name),
      country_code = coalesce(v_app.country_code, country_code),
      updated_at = now()
  where id = p_owner_user_id;

  update public.partner_applications
  set status = 'approved',
      agency_id = v_agency.id,
      converted_user_id = p_owner_user_id,
      owner_user_id = p_owner_user_id,
      credentials_issued_at = now(),
      reviewed_by = p_caller_user_id,
      reviewed_at = now(),
      updated_at = now()
  where id = v_app.id;

  insert into public.partner_application_events
    (application_id, event_type, actor_user_id, actor_email, note, metadata)
  values (
    v_app.id, 'agency_provisioned', p_caller_user_id,
    (select email from auth.users where id = p_caller_user_id),
    null,
    jsonb_build_object(
      'agency_id', v_agency.id,
      'slug', v_agency.slug,
      'owner_user_id', p_owner_user_id,
      'username', v_username,
      'login_email', v_login_email
    )
  );

  perform public.agency_audit(
    v_agency.id, 'agency_approved_from_web', 'partner_applications', v_app.id::text, null,
    jsonb_build_object('name', v_agency.name, 'slug', v_agency.slug, 'owner_user_id', p_owner_user_id),
    null, p_caller_user_id
  );
  perform public.admin_log(
    'partner_agency_provisioned', 'agencies', v_agency.id::text, null,
    jsonb_build_object('application_id', v_app.id, 'slug', v_agency.slug, 'username', v_username),
    null
  );

  return jsonb_build_object(
    'application_id', v_app.id,
    'agency_id', v_agency.id,
    'agency_name', v_agency.name,
    'slug', v_agency.slug,
    'owner_user_id', p_owner_user_id,
    'username', v_username,
    'login_email', v_login_email,
    'created', true
  );
end;
$$;

revoke all on function public.admin_partner_agency_provision_commit(uuid, uuid, uuid, text, text, text) from public, anon;
grant execute on function public.admin_partner_agency_provision_commit(uuid, uuid, uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 9) Fotoğraflar: yönetici önizlemesi
--    Kovaya yazma hâlâ yalnız service_role (Worker). Okuma artık agencies.view
--    yetkili yöneticiyle sınırlı; istemci createSignedUrl ile kısa bağlantı üretir.
-- ---------------------------------------------------------------------------
drop policy if exists partner_documents_admin_read on storage.objects;
create policy partner_documents_admin_read
  on storage.objects for select to authenticated
  using (
    bucket_id = 'partner-application-documents'
    and public.admin_has_permission('agencies.view')
  );

drop policy if exists partner_documents_bucket_admin_read on storage.buckets;
create policy partner_documents_bucket_admin_read
  on storage.buckets for select to authenticated
  using (
    id = 'partner-application-documents'
    and public.admin_has_permission('agencies.view')
  );

commit;
