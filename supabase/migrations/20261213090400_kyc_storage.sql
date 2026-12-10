begin;

-- FAZ 8: KYC belgeleri özel Supabase Storage kovasında tutulur.
-- İstemci yalnızca kendi klasörüne yükler; görüntüleme sahibi veya kyc.view
-- izinli yönetici ile sınırlıdır. Herkese açık URL üretilmez.

create table public.kyc_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  kind text not null check (kind in ('id_front', 'id_back', 'selfie', 'address_proof', 'other')),
  storage_path text not null unique check (
    char_length(storage_path) between 3 and 300
    and storage_path ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]+$'
  ),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  uploaded_by uuid references auth.users (id) on delete set null,
  uploaded_at timestamptz not null default now()
);

create index kyc_documents_user_idx on public.kyc_documents (user_id, uploaded_at desc);

alter table public.kyc_documents enable row level security;
revoke all on public.kyc_documents from anon, authenticated;
grant select on public.kyc_documents to authenticated;

create policy kyc_documents_select_own_or_reviewer
  on public.kyc_documents for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.admin_has_permission('kyc.view')
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kyc-documents',
  'kyc-documents',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists kyc_documents_upload_own on storage.objects;
create policy kyc_documents_upload_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'kyc-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists kyc_documents_read_own_or_reviewer on storage.objects;
create policy kyc_documents_read_own_or_reviewer
  on storage.objects for select to authenticated
  using (
    bucket_id = 'kyc-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.admin_has_permission('kyc.view')
    )
  );

-- Yükleme sonrası kaydı oluşturur; nesne gerçekten kovada olmalıdır.
create or replace function public.register_kyc_document(
  p_kind text,
  p_storage_path text,
  p_mime_type text,
  p_size_bytes bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_kind text := btrim(coalesce(p_kind, ''));
  v_path text := btrim(coalesce(p_storage_path, ''));
  v_mime text := btrim(coalesce(p_mime_type, ''));
  v_row public.kyc_documents;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_kind not in ('id_front', 'id_back', 'selfie', 'address_proof', 'other') then
    raise exception 'invalid_document_kind';
  end if;
  if v_path not like v_uid::text || '/%' then
    raise exception 'invalid_document_path';
  end if;
  if v_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'invalid_mime_type';
  end if;
  if p_size_bytes is null or p_size_bytes <= 0 or p_size_bytes > 10485760 then
    raise exception 'invalid_file_size';
  end if;

  if not exists (
    select 1 from storage.objects
    where bucket_id = 'kyc-documents' and name = v_path
  ) then
    raise exception 'document_not_uploaded';
  end if;

  insert into public.kyc_documents (user_id, kind, storage_path, mime_type, size_bytes, uploaded_by)
  values (v_uid, v_kind, v_path, v_mime, p_size_bytes, v_uid)
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.register_kyc_document(text, text, text, bigint) from public;
grant execute on function public.register_kyc_document(text, text, text, bigint) to authenticated;

commit;
