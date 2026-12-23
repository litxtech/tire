-- =============================================================================
-- Ajans doğrulama + ödeme profili tamamlama akışı (analiz raporu 4. madde)
--
-- Mevcut durum: başvuru (agency_apply), ödeme profili ekleme
-- (agency_save_payout_profile) ve yönetici tarafındaki doğrulama
-- (admin_update_agency / admin_verify_payout_profile) zaten var. Eksik olan:
--   * belgelerin gerçek olarak yüklenip ajansa bağlanması,
--   * ajansın kendi doğrulama durumunu/eksiklerini görmesi,
--   * "incelemeye gönder" adımı,
--   * reddedilen/yanlış girilen ödeme profilinin kaldırılması.
--
-- Bu migration yalnızca EKLEMELİDİR: yeni tablo, yeni kova/policies, yeni RPC'ler.
-- Mevcut 24 ajans tablosuna, komisyon motoruna, RLS politikalarına, cüzdan ve
-- ödeme akışına dokunmaz; hiçbir finansal kayıt üretmez.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Ajans belgeleri (KVKK/GDPR: yalnızca RPC üzerinden, herkese açık değil)
-- ---------------------------------------------------------------------------
create table if not exists public.agency_documents (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid references public.agencies (id) on delete cascade,
  application_id uuid references public.agency_applications (id) on delete cascade,
  uploaded_by uuid references auth.users (id) on delete set null,
  kind text not null check (
    kind in ('business_registration', 'tax_document', 'id_document',
             'proof_of_address', 'website_screenshot', 'contract', 'other')
  ),
  storage_path text not null unique check (char_length(storage_path) between 6 and 300),
  original_name text check (original_name is null or char_length(original_name) <= 200),
  mime_type text not null check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
  ),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  document_status text not null default 'submitted' check (
    document_status in ('submitted', 'accepted', 'rejected', 'removed')
  ),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  constraint agency_documents_target check (agency_id is not null or application_id is not null)
);

comment on table public.agency_documents is
  'Ajans doğrulama belgeleri. Dosyalar agency-documents kovasında, kayıt burada tutulur; tablo yalnızca RPC üzerinden okunur.';

create index if not exists agency_documents_agency_idx
  on public.agency_documents (agency_id, created_at desc) where agency_id is not null;
create index if not exists agency_documents_application_idx
  on public.agency_documents (application_id, created_at desc) where application_id is not null;
create index if not exists agency_documents_uploader_idx
  on public.agency_documents (uploaded_by, created_at desc);

alter table public.agency_documents enable row level security;

revoke all on public.agency_documents from public, anon, authenticated;
grant select on public.agency_documents to service_role;

-- Başvuru aşamasında yüklenen belgeler onay sonrası ajansa devrolur; böylece
-- ajans paneli ve yönetici inceleme ekranı aynı kaydı görür.
create or replace function public.agency_documents_attach_on_approval()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.agency_id is not null and old.agency_id is null then
    update public.agency_documents
    set agency_id = new.agency_id
    where application_id = new.id and agency_id is null;
  end if;
  return new;
end;
$$;

revoke all on function public.agency_documents_attach_on_approval() from public;

drop trigger if exists agency_documents_attach_on_approval on public.agency_applications;
create trigger agency_documents_attach_on_approval
  after update of agency_id on public.agency_applications
  for each row execute function public.agency_documents_attach_on_approval();

-- ---------------------------------------------------------------------------
-- 2) Özel kova + depolama politikaları
--    Kullanıcı yalnızca kendi <uid>/ klasörüne yazar. Okuma: sahip veya platform
--    yöneticisi. Silme: kendi nesnesi, ancak sunucuda kaydı yoksa (yetim temizliği).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'agency-documents',
  'agency-documents',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Bir yol defterde yaşıyor mu? Silme politikası bu yüzden bir helper'a bakar.
create or replace function public.agency_path_registered(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.agency_documents d
    where d.storage_path = p_path and d.document_status <> 'removed'
  );
$$;

revoke all on function public.agency_path_registered(text) from public;
grant execute on function public.agency_path_registered(text) to authenticated;

-- Depolama politikası bu helper üzerinden yönetici okumasına izin verir.
-- (agency_is_platform_admin istemci rollerine kapalı; doğrudan kullanılamaz.)
create or replace function public.agency_document_is_reviewer()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.agency_is_platform_admin((select auth.uid())), false);
$$;

revoke all on function public.agency_document_is_reviewer() from public;
grant execute on function public.agency_document_is_reviewer() to authenticated;

drop policy if exists agency_documents_upload_own on storage.objects;
create policy agency_documents_upload_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'agency-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists agency_documents_read_own_or_admin on storage.objects;
create policy agency_documents_read_own_or_admin
  on storage.objects for select to authenticated
  using (
    bucket_id = 'agency-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.agency_document_is_reviewer()
    )
  );

drop policy if exists agency_documents_delete_own on storage.objects;
create policy agency_documents_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'agency-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.agency_path_registered(name)
  );

-- ---------------------------------------------------------------------------
-- 3) Zorunlu belge listesi: başvuru türüne göre; başvuru yoksa zorunla tutmaz
-- ---------------------------------------------------------------------------
create or replace function public.agency_required_doc_kinds(p_agency_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_type text;
begin
  select a.business_type into v_type
  from public.agency_applications a
  where a.agency_id = p_agency_id
  order by a.submitted_at desc nulls last, a.created_at desc
  limit 1;

  return case v_type
    when 'individual' then array['id_document']
    when 'business'   then array['business_registration', 'tax_document']
    when 'network'    then array['business_registration', 'tax_document']
    when 'media'      then array['business_registration', 'website_screenshot']
    else '{}'::text[]
  end;
end;
$$;

revoke all on function public.agency_required_doc_kinds(uuid) from public;
grant execute on function public.agency_required_doc_kinds(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Belge kaydı: dosya kovada upload edildikten sonra RPC ile bağlanır
-- ---------------------------------------------------------------------------
create or replace function public.agency_register_document(
  p_kind text,
  p_storage_path text,
  p_mime_type text,
  p_size_bytes bigint,
  p_agency_id uuid default null,
  p_application_id uuid default null,
  p_original_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_path text := btrim(coalesce(p_storage_path, ''));
  v_mime text := lower(btrim(coalesce(p_mime_type, '')));
  v_name text := nullif(left(btrim(coalesce(p_original_name, '')), 200), '');
  v_agency public.agencies;
  v_app public.agency_applications;
  v_row public.agency_documents;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_kind not in ('business_registration', 'tax_document', 'id_document',
                    'proof_of_address', 'website_screenshot', 'contract', 'other') then
    raise exception 'invalid_document_kind' using errcode = '22023';
  end if;
  if v_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'invalid_mime_type' using errcode = '22023';
  end if;
  if p_size_bytes is null or p_size_bytes <= 0 or p_size_bytes > 10485760 then
    raise exception 'invalid_file_size' using errcode = '22023';
  end if;
  -- Yükleyen ancak kendi klasörüne kayıt açabilir (depolama politikasıyla birebir).
  if v_path !~ ('^' || v_uid::text || '/[A-Za-z0-9 ._/-]+$') or char_length(v_path) > 300 then
    raise exception 'invalid_document_path' using errcode = '22023';
  end if;

  v_admin := public.agency_is_platform_admin(v_uid);

  if p_agency_id is not null then
    select * into v_agency from public.agencies where id = p_agency_id;
    if not found then
      raise exception 'agency_not_found' using errcode = 'P0002';
    end if;
    if not v_admin then
      begin
        perform public.agency_require_member(p_agency_id, array['owner', 'admin']);
      exception when others then
        raise exception 'forbidden' using errcode = '42501';
      end;
    end if;
  elsif p_application_id is not null then
    select * into v_app from public.agency_applications where id = p_application_id;
    if not found then
      raise exception 'application_not_found' using errcode = 'P0002';
    end if;
    if not v_admin then
      if v_app.applicant_user_id <> v_uid then
        raise exception 'forbidden' using errcode = '42501';
      end if;
      if v_app.application_status not in ('draft', 'submitted', 'under_review', 'approved') then
        raise exception 'application_closed' using errcode = '22023';
      end if;
    end if;
  else
    raise exception 'document_target_required' using errcode = '22023';
  end if;

  -- Yetki doğrulandıktan sonra dosyanın kovada gerçekten var olduğu kontrol edilir.
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'agency-documents' and o.name = v_path
  ) then
    raise exception 'document_not_uploaded' using errcode = 'P0002';
  end if;

  if p_agency_id is not null then
    select count(*) into v_count
    from public.agency_documents d
    where d.agency_id = p_agency_id and d.document_status <> 'removed';
    if v_count >= 30 then
      raise exception 'document_limit_reached' using errcode = '22023';
    end if;
  end if;

  if exists (
    select 1 from public.agency_documents d
    where d.storage_path = v_path and d.document_status <> 'removed'
  ) then
    raise exception 'document_already_registered' using errcode = '23505';
  end if;

  insert into public.agency_documents (
    agency_id, application_id, uploaded_by, kind, storage_path, original_name,
    mime_type, size_bytes, document_status
  )
  values (
    p_agency_id,
    case when p_agency_id is null then p_application_id end,
    v_uid, v_kind, v_path, v_name, v_mime, p_size_bytes, 'submitted'
  )
  returning * into v_row;

  -- Başvuru belgesiyse mevcut jsonb özetine de işlenir (yönetici ekranı oradan okuyor).
  if v_row.application_id is not null then
    update public.agency_applications a
    set business_documents = jsonb_set(
          coalesce(a.business_documents, '{}'::jsonb),
          '{documents}',
          coalesce(a.business_documents -> 'documents', '[]'::jsonb)
            || jsonb_build_array(jsonb_build_object(
                 'kind', v_row.kind, 'path', v_row.storage_path,
                 'mime_type', v_row.mime_type, 'size_bytes', v_row.size_bytes,
                 'document_id', v_row.id)),
          true
        ),
        updated_at = now()
    where a.id = v_row.application_id;
  end if;

  perform public.agency_audit(
    p_agency_id, 'document_uploaded', 'agency_documents', v_row.id::text,
    null, jsonb_build_object('kind', v_row.kind, 'mime_type', v_row.mime_type,
      'size_bytes', v_row.size_bytes, 'application_id', v_row.application_id),
    null, v_uid
  );

  if p_agency_id is not null then
    perform public.agency_notify_admins(
      p_agency_id, 'agency_document_uploaded',
      'New agency document',
      'An agency uploaded a verification document.',
      jsonb_build_object('agency_id', p_agency_id, 'document_id', v_row.id, 'kind', v_row.kind)
    );
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.agency_register_document(
  text, text, text, bigint, uuid, uuid, text
) from public;
grant execute on function public.agency_register_document(
  text, text, text, bigint, uuid, uuid, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Belge geri alma: kullanıcı kendi yüklediğini, inceleme sonuçlanmadan silebilir
-- ---------------------------------------------------------------------------
create or replace function public.agency_delete_document(p_document_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_row public.agency_documents;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_row from public.agency_documents where id = p_document_id;
  if not found then
    raise exception 'document_not_found' using errcode = 'P0002';
  end if;
  if v_row.document_status = 'removed' then
    return jsonb_build_object('id', v_row.id, 'document_status', v_row.document_status);
  end if;

  v_admin := public.agency_is_platform_admin(v_uid);
  if not v_admin then
    if v_row.uploaded_by is distinct from v_uid then
      if v_row.agency_id is null then
        raise exception 'forbidden' using errcode = '42501';
      end if;
      begin
        perform public.agency_require_member(v_row.agency_id, array['owner', 'admin']);
      exception when others then
        raise exception 'forbidden' using errcode = '42501';
      end;
    end if;
    if v_row.document_status <> 'submitted' then
      raise exception 'document_locked' using errcode = '22023';
    end if;
  end if;

  update public.agency_documents
  set document_status = 'removed', reviewed_at = now(), reviewed_by = v_uid
  where id = p_document_id
  returning * into v_row;

  perform public.agency_audit(
    v_row.agency_id, 'document_removed', 'agency_documents', v_row.id::text,
    jsonb_build_object('kind', v_row.kind, 'path', v_row.storage_path), null, null, v_uid
  );

  return jsonb_build_object('id', v_row.id, 'storage_path', v_row.storage_path,
    'document_status', v_row.document_status);
end;
$$;

revoke all on function public.agency_delete_document(uuid) from public;
grant execute on function public.agency_delete_document(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Doğrulama özeti: panel + yönetici aynı kaynaktan okur
-- ---------------------------------------------------------------------------
create or replace function public.agency_verification_overview(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_agency public.agencies;
  v_required text[];
  v_present text[];
  v_missing text[];
  v_documents jsonb;
  v_profiles jsonb;
  v_verified_profiles integer;
  v_agreement_ok boolean;
  v_contact_ok boolean;
  v_already_submitted boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  v_admin := public.agency_is_platform_admin(v_uid);
  if not v_admin then
    begin
      perform public.agency_require_member(
        p_agency_id, array['owner', 'admin', 'finance', 'manager', 'viewer']
      );
    exception when others then
      raise exception 'forbidden' using errcode = '42501';
    end;
  end if;

  v_required := coalesce(public.agency_required_doc_kinds(p_agency_id), '{}'::text[]);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'kind', d.kind, 'storage_path', d.storage_path,
    'original_name', d.original_name, 'mime_type', d.mime_type,
    'size_bytes', d.size_bytes, 'document_status', d.document_status,
    'review_note', d.review_note, 'created_at', d.created_at
  ) order by d.created_at desc), '[]'::jsonb)
  into v_documents
  from public.agency_documents d
  where d.agency_id = p_agency_id and d.document_status <> 'removed';

  select coalesce(array_agg(distinct d.kind), '{}'::text[])
  into v_present
  from public.agency_documents d
  where d.agency_id = p_agency_id and d.document_status not in ('removed', 'rejected');

  select coalesce(array_agg(r.k order by r.ord), '{}'::text[])
  into v_missing
  from unnest(coalesce(v_required, '{}'::text[])) with ordinality as r(k, ord)
  where r.k <> all (coalesce(v_present, '{}'::text[]));

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pp.id, 'payout_method', pp.payout_method, 'currency_code', pp.currency_code,
    'country_code', pp.country_code, 'account_holder_name', pp.account_holder_name,
    'provider_reference_masked', case when pp.provider_reference is null then null
      else left(pp.provider_reference, 4) || '••••' || right(pp.provider_reference, 2) end,
    'verification_status', pp.verification_status, 'active', pp.active,
    'is_default', pp.id = v_agency.payout_profile_id,
    'review_note', (
      select al.reason from public.agency_audit_log al
      where al.entity = 'agency_payout_profiles' and al.entity_id = pp.id::text
        and al.action like 'payout_profile_%'
      order by al.created_at desc limit 1
    ),
    'created_at', pp.created_at
  ) order by pp.created_at desc), '[]'::jsonb)
  into v_profiles
  from public.agency_payout_profiles pp
  where pp.agency_id = p_agency_id;

  select count(*) into v_verified_profiles
  from public.agency_payout_profiles pp
  where pp.agency_id = p_agency_id and pp.active
    and pp.verification_status = 'verified';

  select exists (
    select 1 from public.agreement_acceptances aa
    where aa.agency_id = p_agency_id and aa.agreement_kind = 'agency'
      and aa.user_id = v_agency.owner_user_id
  ) into v_agreement_ok;

  v_contact_ok := coalesce(char_length(btrim(v_agency.legal_name)), 0) >= 2
    and char_length(btrim(v_agency.contact_email)) > 3;

  select exists (
    select 1 from public.agency_audit_log al
    where al.agency_id = p_agency_id and al.action = 'verification_submitted'
  ) into v_already_submitted;

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_status', v_agency.status,
    'verification_status', v_agency.verification_status,
    'required_kinds', to_jsonb(v_required),
    'present_kinds', to_jsonb(coalesce(v_present, '{}'::text[])),
    'missing_kinds', to_jsonb(v_missing),
    'documents', v_documents,
    'document_count', jsonb_array_length(v_documents),
    'payout_profiles', v_profiles,
    'payout_ready', v_verified_profiles > 0,
    'agreement_accepted', v_agreement_ok,
    'contact_ready', v_contact_ok,
    'can_submit', v_agency.owner_user_id = v_uid
      and v_agency.verification_status in ('unverified', 'pending', 'rejected')
      and not coalesce(v_already_submitted, false)
      and cardinality(v_missing) = 0
      and jsonb_array_length(v_documents) > 0,
    'checklist', jsonb_build_array(
      jsonb_build_object('key', 'documents', 'done', jsonb_array_length(v_documents) > 0
        and cardinality(v_missing) = 0),
      jsonb_build_object('key', 'payout_profile', 'done', v_verified_profiles > 0),
      jsonb_build_object('key', 'agreement', 'done', v_agreement_ok),
      jsonb_build_object('key', 'contact', 'done', v_contact_ok)
    )
  );
end;
$$;

revoke all on function public.agency_verification_overview(uuid) from public;
grant execute on function public.agency_verification_overview(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) İncelemeye gönderme: yalnızca ajans sahibi, eksiksiz ve yalnız ilk/sekonder
-- ---------------------------------------------------------------------------
create or replace function public.agency_submit_verification(
  p_agency_id uuid,
  p_declaration jsonb default '{}'::jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_agency public.agencies;
  v_missing text[];
  v_docs integer;
  v_declaration jsonb := case when jsonb_typeof(coalesce(p_declaration, '{}'::jsonb)) = 'object'
                              then p_declaration else '{}'::jsonb end;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 600), '');
  v_keys text[] := array['registration_number', 'tax_id', 'entity_type',
                          'representative_name', 'address'];
  v_app public.agency_applications;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id for update;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if v_agency.owner_user_id <> v_uid then
    raise exception 'owner_only' using errcode = '42501';
  end if;
  -- Yönetici onayı ajansı 'pending' doğurur; bu yüzden kapı durum + önceki başvuru
  -- kaydına göre çalışır: doğrulanmış/sona ermiş ajans yeniden gönderemez.
  if v_agency.verification_status = 'verified' then
    raise exception 'verification_already_approved' using errcode = '22023';
  end if;
  if v_agency.verification_status = 'expired' then
    raise exception 'verification_expired' using errcode = '22023';
  end if;
  if v_agency.verification_status = 'pending' and exists (
    select 1 from public.agency_audit_log al
    where al.agency_id = p_agency_id and al.action = 'verification_submitted'
  ) then
    raise exception 'verification_already_submitted' using errcode = '22023';
  end if;

  select count(*) into v_docs
  from public.agency_documents d
  where d.agency_id = p_agency_id and d.document_status <> 'removed';
  if v_docs = 0 then
    raise exception 'missing_documents' using errcode = '22023';
  end if;

  select array_agg(k) into v_missing
  from unnest(public.agency_required_doc_kinds(p_agency_id)) k
  where not exists (
    select 1 from public.agency_documents d
    where d.agency_id = p_agency_id and d.kind = k
      and d.document_status in ('submitted', 'accepted')
  );

  if coalesce(cardinality(v_missing), 0) > 0 then
    raise exception 'missing_documents' using errcode = '22023';
  end if;

  -- Bilanço beyanı yalnızca kısa metin alanlarını kabul eder.
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  into v_declaration
  from jsonb_each_text(v_declaration)
  where key = any (v_keys) and char_length(btrim(value)) between 1 and 200;

  update public.agencies
  set verification_status = 'pending', updated_at = now()
  where id = p_agency_id
  returning * into v_agency;

  select * into v_app
  from public.agency_applications a
  where a.agency_id = p_agency_id
  order by a.submitted_at desc nulls last, a.created_at desc
  limit 1;

  if v_app.id is not null then
    update public.agency_applications a
    set business_documents = jsonb_set(
          coalesce(a.business_documents, '{}'::jsonb),
          '{verification}',
          jsonb_build_object(
            'status', 'pending',
            'declared_at', now(),
            'declaration', v_declaration,
            'note', v_note
          ),
          true
        ),
        updated_at = now()
    where a.id = v_app.id;
  end if;

  perform public.agency_audit(
    p_agency_id, 'verification_submitted', 'agencies', p_agency_id::text,
    jsonb_build_object('verification_status', 'unverified'),
    jsonb_build_object('verification_status', 'pending', 'documents', v_docs,
      'declaration', v_declaration),
    v_note, v_uid
  );

  perform public.agency_notify(
    v_uid, p_agency_id, 'verification_submitted',
    'Verification submitted',
    'Your agency verification was submitted for review. We will notify you when it is approved.',
    jsonb_build_object('agency_id', p_agency_id, 'documents', v_docs)
  );

  perform public.agency_notify_admins(
    p_agency_id, 'agency_verification_review',
    'Agency verification awaiting review',
    'An agency submitted verification documents and is waiting for compliance review.',
    jsonb_build_object('agency_id', p_agency_id, 'documents', v_docs)
  );

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'verification_status', v_agency.verification_status,
    'documents', v_docs
  );
end;
$$;

revoke all on function public.agency_submit_verification(uuid, jsonb, text) from public;
grant execute on function public.agency_submit_verification(uuid, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Ödeme profilini kaldırma (yanlış IBAN / reddedilen profil düzeltmesi)
--    Silme yok: active = false. Ödemesi olan profil korunduğu için kapatılamaz.
-- ---------------------------------------------------------------------------
create or replace function public.agency_remove_payout_profile(p_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_profile public.agency_payout_profiles;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_profile from public.agency_payout_profiles where id = p_profile_id for update;
  if not found then
    raise exception 'payout_profile_not_found' using errcode = 'P0002';
  end if;

  v_admin := public.agency_is_platform_admin(v_uid);
  if not v_admin then
    begin
      perform public.agency_require_member(v_profile.agency_id, array['owner', 'finance']);
    exception when others then
      raise exception 'forbidden' using errcode = '42501';
    end;
  end if;

  if exists (
    select 1 from public.agency_payouts ap
    where ap.destination_profile_id = p_profile_id
      and ap.payout_status not in ('cancelled', 'failed', 'rejected')
  ) then
    raise exception 'payout_profile_in_use' using errcode = '22023';
  end if;

  update public.agency_payout_profiles
  set active = false, updated_at = now()
  where id = p_profile_id
  returning * into v_profile;

  update public.agencies
  set payout_profile_id = null, updated_at = now()
  where id = v_profile.agency_id and payout_profile_id = p_profile_id;

  perform public.agency_audit(
    v_profile.agency_id, 'payout_profile_removed', 'agency_payout_profiles', v_profile.id::text,
    jsonb_build_object('active', true), jsonb_build_object('active', false), null, v_uid
  );

  return jsonb_build_object('id', v_profile.id, 'active', v_profile.active);
end;
$$;

revoke all on function public.agency_remove_payout_profile(uuid) from public;
grant execute on function public.agency_remove_payout_profile(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) Yönetici: belgeyi kabul/ret (ajans doğrulama kararıyla birlikte kullanılır)
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_agency_document(
  p_document_id uuid,
  p_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.agency_documents;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  perform public.admin_require('agencies.manage');
  if p_status not in ('accepted', 'rejected') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_status = 'rejected' and v_note is null then
    raise exception 'rejection_reason_required' using errcode = '22023';
  end if;

  select * into v_row from public.agency_documents where id = p_document_id for update;
  if not found then
    raise exception 'document_not_found' using errcode = 'P0002';
  end if;
  if v_row.agency_id is null then
    raise exception 'document_not_attached' using errcode = '22023';
  end if;

  update public.agency_documents
  set document_status = p_status, review_note = v_note, reviewed_at = now(), reviewed_by = v_uid
  where id = p_document_id
  returning * into v_row;

  perform public.agency_audit(
    v_row.agency_id, 'document_' || p_status, 'agency_documents', v_row.id::text,
    jsonb_build_object('kind', v_row.kind, 'status', 'submitted'),
    jsonb_build_object('kind', v_row.kind, 'status', p_status), v_note, v_uid
  );

  if v_row.uploaded_by is not null then
    perform public.agency_notify(
      v_row.uploaded_by, v_row.agency_id,
      case when p_status = 'accepted' then 'document_accepted' else 'document_rejected' end,
      case when p_status = 'accepted' then 'Document accepted' else 'Document rejected' end,
      case when p_status = 'accepted'
        then 'One of your agency verification documents was accepted.'
        else 'One of your agency verification documents was rejected. ' || coalesce(v_note, '') end,
      jsonb_build_object('document_id', v_row.id, 'kind', v_row.kind)
    );
  end if;

  return jsonb_build_object('id', v_row.id, 'kind', v_row.kind,
    'document_status', v_row.document_status, 'review_note', v_row.review_note);
end;
$$;

revoke all on function public.admin_review_agency_document(uuid, text, text) from public;
grant execute on function public.admin_review_agency_document(uuid, text, text) to authenticated;

-- Service role de aynı kapılardan geçer (Worker/otomasyon çağrıları için).
grant execute on function public.agency_path_registered(text) to service_role;
grant execute on function public.agency_required_doc_kinds(uuid) to service_role;
grant execute on function public.agency_register_document(
  text, text, text, bigint, uuid, uuid, text
) to service_role;
grant execute on function public.agency_delete_document(uuid) to service_role;
grant execute on function public.agency_verification_overview(uuid) to service_role;
grant execute on function public.agency_submit_verification(uuid, jsonb, text) to service_role;
grant execute on function public.agency_remove_payout_profile(uuid) to service_role;
grant execute on function public.admin_review_agency_document(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 10) Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228450000', 'agency_verification_flow')
on conflict (version) do update set name = excluded.name;
