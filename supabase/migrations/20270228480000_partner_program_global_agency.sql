-- ============================================================================
-- SigoChat Global Agency & Partner Ecosystem — web başvuru programları genişletme
-- (2026-12-23, ek-yönlü / additive; mevcut satırlar, oranlar ve para tabloları değişmez)
--
-- Neden:
--   * Web'deki Global Partner sayfaları 4 kategoriye başvuru alıyor:
--     Host/Creator, Agency, Country Manager, Investor/Strategic Partner.
--   * submit_partner_application() bugün yalnız 4 programı kabul ediyor.
--   * Bu migration iki programı EKLER; hiçbir mevcut satır güncellenmez,
--     hiçbir para/commission tablosuna dokunulmaz.
--
-- Canlı ölçüm (2026-12-23 akşam, .tmp/partner-state.sql):
--   * enum partner_application_program = {agency, acquisition_agency, creator_agency, creator}
--   * partner_applications toplam = 2 (ikisi de 'creator' / 'submitted')
--   * Postgres 17.12  -> ALTER TYPE ... ADD VALUE transaction içinde serbest,
--     ancak yeni değer AYNI transaction içinde kullanılamaz. Bu dosya yeni
--     değerleri hiç kullanmaz (sadece tip + fonksiyon tanımı), bu yüzden
--     apply-migration runner'ın begin/commit sarmalayıcısıyla güvenlidir.
--
-- CANLI TANIM FARKI (drift) — pg_get_functiondef ile doğrulandı:
--   * Canlı submit_partner_application INSERT'te v_program'ı
--     v_program::public.partner_application_program olarak KÜÇÜKLÜYOR;
--     repodaki 20270219000000 dosyasında bu cast YOK (küçük harf enum
--     ataması 42804 verir). Offline PGlite harness bu hatayı yakaladı, bu
--     dosya cast'ı koruyarak yazıldı.
--   * Canlı "alındı" e-postası repodan daha kısa; bu dosya tercih edilen dile
--     göre (en/tr/es) üretiyor.
--   * Canlı ACL: submit + generate_reference yalnız service_role; değişmez.
-- ============================================================================

-- 1) İki yeni program değeri (mevcut 4 değerin sırası/kimliği korunur).
alter type public.partner_application_program add value if not exists 'country_manager';
alter type public.partner_application_program add value if not exists 'investor';

-- 2) Referans öneki: Country Manager -> CM, Investor -> IN.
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
    when 'country_manager' then 'CM'
    when 'investor' then 'IN'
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

-- 3) Başvuru kaydı: program doğrulaması artık enum kataloğundan okunur, böylece
--    ileride eklenecek programlar için fonksiyon yeniden yazılmaz.
--    Geri kalan davranış birebir aynıdır (e-posta regex, iki onay zorunlu,
--    IP başına 10 dk'da 5 başvuru, aynı kolon INSERT'i, audit event).
--    Tek iyileştirme: "alındı" e-postası başvuru sahibinin tercih ettiği dilde
--    (en/tr/es) üretilir; diğer dillerde İngilizce'ye düşer.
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
  v_lang text;
  v_consent_terms boolean;
  v_consent_privacy boolean;
  v_subject text;
  v_body text;
begin
  v_program := p_payload->>'program';
  v_email := p_payload->>'email';
  v_lang := lower(coalesce(p_payload->>'preferred_language', 'en'));
  v_consent_terms := coalesce((p_payload->>'consent_terms')::boolean, false);
  v_consent_privacy := coalesce((p_payload->>'consent_privacy')::boolean, false);

  -- Validate: program, partner_application_program enum etiketlerinden biri olmalı.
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
    v_program::public.partner_application_program,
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

  -- Queue received email (applicant's language when we have a translation)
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

  return jsonb_build_object('id', v_id, 'reference', v_ref, 'status', 'submitted');
end;
$$;

revoke all on function public.submit_partner_application(jsonb, jsonb, jsonb) from public;
grant execute on function public.submit_partner_application(jsonb, jsonb, jsonb) to service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228480000', 'partner_program_global_agency')
on conflict (version) do nothing;
