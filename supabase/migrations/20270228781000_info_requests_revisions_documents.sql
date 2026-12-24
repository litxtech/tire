-- =============================================================================
-- Bilgi talepleri v2 — bölüm 2: REVİZYON, BELGE/GÖRSEL ALANI, KENDİ BİLGİLERİM
-- =============================================================================
--
-- Bu göç dört şeyi açar:
--
--   1) REVİZYON. Yönetici eksik/yanlış bilgide talebi REDDETmeden yeniden
--      açabilir (admin_reopen_info_request). Talep satırı 'pending' döner,
--      kullanıcı formu önceki beyanının DEĞERLERİYLE açık gelir, eksik alanları
--      yazar, gönderir. Eski beyan silinmez: user_info_submissions artık talep
--      başına revizyonlu bir defterdir (request_id + revision benzersiz) ve
--      değiştirilemez tetiği aynen korunur.
--
--   2) RESİM/GÖRSEL ALANI. field_type='image' alanları kullanıcıdan belge
--      görseli ister. Dosyalar özel info-request-docs kovasına
--      <uid>/info-requests/<talep>/<rastgele>.<ext> yoluna yüklenir; sunucu
--      nesneyi info_request_documents kaydına bağlar, beyan yalnız bu kayıtlı
--      yolları kabul eder. Yönetici users.info_requests.manage ile imzalı URL
--      üretir (KYC belgelerindeki gibi, herkese açık URL yok).
--
--   3) ÜLKE/BANKA/SEÇİM/ÇOK SATIR doğrulaması submit_info_request_response ve
--      kayıt tarafındaki tip kuralları: country → countries tablosunda ISO iki
--      harf, bank → serbest metin (istemci ülke bazlı çekmeceyi çizer), select →
--      options içinden değer, multiline → satırlar korunur.
--
--   4) KENDİ BİLGİLERİM. Kullanıcının gönderdiği düz değerler user_info_defaults
--      defterine işlenir; yeni bir talep açıldığında form o değerlerle dolu
--      gelir (kullanıcı kendi adresini bir kez yazar, sonra isterken hazır
--      bulunur). Ayarlar/ekran üzerinden defteri düzenleyebilir.

begin;

-- ---------------------------------------------------------------------------
-- 1) Sütunlar ve revizyon defteri
-- ---------------------------------------------------------------------------

alter table public.admin_info_requests
  add column if not exists revision integer not null default 1,
  add column if not exists submission_count integer not null default 0,
  add column if not exists last_reopened_at timestamptz,
  add column if not exists reopened_by uuid references auth.users (id) on delete set null;

do $$ begin
  alter table public.admin_info_requests
    add constraint admin_info_requests_revision_range check (revision between 1 and 1000);
exception when duplicate_object or duplicate_table then null; end $$;

alter table public.user_info_submissions
  add column if not exists revision integer not null default 1;

do $$ begin
  alter table public.user_info_submissions
    add constraint user_info_submissions_revision_range check (revision between 1 and 1000);
exception when duplicate_object or duplicate_table then null; end $$;

-- Tek beyan zorunluluğu kalkıyor: aynı talep birden fazla revizyon alabilir.
-- Eski satırlar revision=1 olarak kaldığı için veri kaybı yoktur.
do $$ begin
  alter table public.user_info_submissions
    drop constraint user_info_submissions_request_id_key;
exception when undefined_object or undefined_table then null; end $$;

do $$ begin
  alter table public.user_info_submissions
    add constraint user_info_submissions_request_revision_key
    unique (request_id, revision);
exception when duplicate_object or duplicate_table then null; end $$;

create index if not exists user_info_submissions_request_idx
  on public.user_info_submissions (request_id, revision desc);

-- ---------------------------------------------------------------------------
-- 2) Belge / görsel kayıtları ve kova
-- ---------------------------------------------------------------------------

create table if not exists public.info_request_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  request_id uuid not null references public.admin_info_requests (id) on delete cascade,
  field_key text not null
    constraint info_request_documents_field_fmt check (field_key ~ '^[a-z][a-z0-9_]{1,47}$'),
  storage_path text not null unique
    constraint info_request_documents_path_fmt
    check (storage_path ~ '^[0-9a-fA-F-]{36}/info-requests/[A-Za-z0-9._/-]{1,240}$'),
  mime_type text not null
    constraint info_request_documents_mime check (
      mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
    ),
  size_bytes bigint not null
    constraint info_request_documents_size check (size_bytes > 0 and size_bytes <= 10485760),
  -- Beyanla birlikte gelen dosya hangi revizyonda kullanıldı (null = henüz gönderilmedi).
  revision integer
    constraint info_request_documents_revision_range check (revision is null or revision between 1 and 1000),
  registered_at timestamptz not null default now()
);

create index if not exists info_request_documents_request_idx
  on public.info_request_documents (request_id, field_key, registered_at);
create index if not exists info_request_documents_user_idx
  on public.info_request_documents (user_id, registered_at desc);

alter table public.info_request_documents enable row level security;
revoke all on public.info_request_documents from public, anon, authenticated;
grant select on public.info_request_documents to authenticated;

drop policy if exists info_request_documents_owner_select on public.info_request_documents;
create policy info_request_documents_owner_select
  on public.info_request_documents for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.admin_has_permission('users.info_requests.manage')
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'info-request-docs',
  'info-request-docs',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists info_request_docs_upload_own on storage.objects;
create policy info_request_docs_upload_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'info-request-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] = 'info-requests'
  );

drop policy if exists info_request_docs_read_own_or_manage on storage.objects;
create policy info_request_docs_read_own_or_manage
  on storage.objects for select to authenticated
  using (
    bucket_id = 'info-request-docs'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.admin_has_permission('users.info_requests.manage')
    )
  );

drop policy if exists info_request_docs_delete_own on storage.objects;
create policy info_request_docs_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'info-request-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- 3) Kullanıcının kendi bilgi defteri
-- ---------------------------------------------------------------------------

create table if not exists public.user_info_defaults (
  user_id uuid primary key references auth.users (id) on delete cascade,
  saved_values jsonb not null default '{}'::jsonb
    constraint user_info_defaults_object check (jsonb_typeof(saved_values) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.user_info_defaults enable row level security;
revoke all on public.user_info_defaults from public, anon, authenticated;

drop policy if exists user_info_defaults_owner on public.user_info_defaults;
create policy user_info_defaults_owner
  on public.user_info_defaults for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.my_info_defaults()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_values jsonb;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select d.saved_values into v_values from public.user_info_defaults d where d.user_id = v_uid;
  return coalesce(v_values, '{}'::jsonb);
end;
$$;

revoke all on function public.my_info_defaults() from public, anon;
grant execute on function public.my_info_defaults() to authenticated;

-- Yalnız metin değerler saklanır; görsel dizileri talep kaydında durur.
create or replace function public.save_info_defaults(p_values jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_clean jsonb := '{}'::jsonb;
  kv record;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_values) <> 'object' then
    raise exception 'invalid_values';
  end if;

  for kv in select * from jsonb_each_text(p_values) loop
    if kv.key is null or char_length(kv.key) > 48 then
      continue;
    end if;
    -- Boş gönderilen anahtar silinmez, boş dizeye çekilir: istemci "temizledim"
    -- diyebilsin, ama eski beyan kayıtları dokunulmaz kalır.
    if kv.value is null or btrim(kv.value) = '' then
      v_clean := v_clean || jsonb_build_object(lower(kv.key), '');
      continue;
    end if;
    if char_length(kv.value) > 400 then
      continue;
    end if;
    v_clean := v_clean || jsonb_build_object(
      lower(kv.key), btrim(regexp_replace(kv.value, ' {2,}', ' ', 'g'))
    );
  end loop;

  if length(v_clean::text) > 12000 then
    raise exception 'too_many_values';
  end if;

  insert into public.user_info_defaults (user_id, saved_values, updated_at)
  values (v_uid, v_clean, now())
  on conflict (user_id) do update
     set saved_values = user_info_defaults.saved_values || excluded.saved_values,
         updated_at = now();

  return jsonb_build_object(
    'saved', (select count(*)::int from jsonb_object_keys(v_clean)),
    'values', coalesce((
      select d.saved_values from public.user_info_defaults d where d.user_id = v_uid
    ), '{}'::jsonb)
  );
end;
$$;

revoke all on function public.save_info_defaults(jsonb) from public, anon;
grant execute on function public.save_info_defaults(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Maskeleme: düz değerler maskeli, görsel dizileri olduğu gibi
-- ---------------------------------------------------------------------------

create or replace function public.admin_mask_info_payload(p_fields jsonb, p_payload jsonb)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_object_agg(
      k.key,
      case
        when p_payload -> k.key is null then null
        when jsonb_typeof(p_payload -> k.key) = 'array' then p_payload -> k.key
        else to_jsonb(public.admin_mask_info_value(k.key, p_payload ->> k.key))
      end
    ),
    '{}'::jsonb
  )
  from jsonb_array_elements_text(coalesce(p_fields, '[]'::jsonb)) k(key);
$$;

revoke all on function public.admin_mask_info_payload(jsonb, jsonb) from public, anon;
grant execute on function public.admin_mask_info_payload(jsonb, jsonb) to authenticated;

-- Arayüz satırı artık revizyon bilgisini de taşıyor.
create or replace function public.admin_info_request_public_row(p public.admin_info_requests)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'kind', p.kind::text,
    'status', p.status::text,
    'requested_fields', p.requested_fields,
    'field_catalog', p.field_catalog,
    'message', p.message,
    'require_documents', p.require_documents,
    'requested_by', p.requested_by,
    'due_at', p.due_at,
    'overdue', coalesce(p.due_at < now(), false) and p.status = 'pending',
    'revision', p.revision,
    'submission_count', p.submission_count,
    'created_at', p.created_at,
    'updated_at', p.updated_at,
    'submitted_at', p.submitted_at,
    'last_reopened_at', p.last_reopened_at,
    'reviewed_at', p.reviewed_at,
    'reviewed_by', p.reviewed_by,
    'review_note', p.review_note,
    'cancelled_at', p.cancelled_at,
    'cancel_reason', p.cancel_reason
  );
$$;

revoke all on function public.admin_info_request_public_row(public.admin_info_requests)
  from public, anon;
grant execute on function public.admin_info_request_public_row(public.admin_info_requests)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Kullanıcı: taleplerim (revizyon + belge + kendi bilgileri)
-- ---------------------------------------------------------------------------

create or replace function public.my_info_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'kind', r.kind::text,
        'status', r.status::text,
        'message', r.message,
        'require_documents', r.require_documents,
        'due_at', r.due_at,
        'overdue', coalesce(r.due_at < now(), false) and r.status = 'pending',
        'revision', r.revision,
        'submission_count', r.submission_count,
        'created_at', r.created_at,
        'updated_at', r.updated_at,
        'submitted_at', r.submitted_at,
        'last_reopened_at', r.last_reopened_at,
        'review_note', r.review_note,
        'fields', r.field_catalog,
        -- Son beyan: düzenlemeler üstüne yazıldığı için revizyon sırası önemli.
        'submission', (
          select jsonb_build_object(
            'id', s.id,
            'revision', s.revision,
            'submitted_at', s.submitted_at,
            'values', s.payload
          )
          from public.user_info_submissions s
          where s.request_id = r.id
          order by s.revision desc
          limit 1
        ),
        -- Talebe yüklenmiş, henüz beyana bağlanmamış görseller formda görünür.
        'documents', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', d.id,
            'field_key', d.field_key,
            'storage_path', d.storage_path,
            'mime_type', d.mime_type,
            'size_bytes', d.size_bytes,
            'revision', d.revision,
            'registered_at', d.registered_at
          ) order by d.registered_at)
          from public.info_request_documents d
          where d.request_id = r.id
        ), '[]'::jsonb),
        'kyc', coalesce((
          select jsonb_build_object('status', kv.status::text)
          from public.kyc_verifications kv
          where kv.user_id = r.user_id
        ), jsonb_build_object('status', null)),
        'groups', public.info_request_group_labels(),
        'defaults', coalesce((
          select d2.saved_values from public.user_info_defaults d2 where d2.user_id = v_uid
        ), '{}'::jsonb)
      )
      order by (r.status = 'pending') desc, r.created_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.admin_info_requests r
  where r.user_id = v_uid;

  return coalesce(v_rows, '[]'::jsonb);
end;
$$;

revoke all on function public.my_info_requests() from public, anon;
grant execute on function public.my_info_requests() to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Kullanıcı: beyan gönderimi (revizyonlu, yeni alan türleriyle)
-- ---------------------------------------------------------------------------

create or replace function public.submit_info_request_response(
  p_request_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_request public.admin_info_requests;
  v_clean jsonb := '{}'::jsonb;
  v_prefill jsonb := '{}'::jsonb;
  v_field record;
  v_key text;
  v_val text;
  v_type text;
  v_arr jsonb;
  v_arr_count integer;
  v_bad_keys text[] := '{}';
  v_missing text;
  v_extra text;
  v_catalog jsonb;
  v_revision integer;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_request from public.admin_info_requests where id = p_request_id;
  if not found or v_request.user_id <> v_uid then
    raise exception 'request_not_found';
  end if;
  -- pending: ilk gönderim veya yöneticinin yeniden açtığı hâli.
  if v_request.status <> 'pending' then
    raise exception 'invalid_request_status';
  end if;
  if v_request.due_at is not null and v_request.due_at < now() then
    raise exception 'request_expired';
  end if;

  if jsonb_typeof(p_answers) <> 'object' then
    raise exception 'invalid_answers';
  end if;

  select nullif(array_to_string(array_agg(k.key), ','), '') into v_extra
  from jsonb_object_keys(p_answers) k(key)
  where not exists (
    select 1 from jsonb_array_elements_text(v_request.requested_fields) f
    where f = k.key
  );
  if v_extra is not null then
    raise exception 'unexpected_fields: %', v_extra;
  end if;

  for v_field in select value from jsonb_array_elements(v_request.field_catalog) loop
    v_key := v_field.value ->> 'key';
    v_type := coalesce(nullif(v_field.value ->> 'field_type', ''), 'text');
    if v_key is null or not (p_answers ? v_key) then
      continue;
    end if;

    -- ---- görsel alanı: yalnız bu talebe kayıtlı yollar kabul edilir --------
    if v_type = 'image' then
      v_arr := p_answers -> v_key;
      if jsonb_typeof(v_arr) <> 'array' then
        v_bad_keys := array_append(v_bad_keys, v_key);
        continue;
      end if;

      select coalesce(jsonb_agg(p.path), '[]'::jsonb), count(*)
        into v_arr, v_arr_count
      from (
        select distinct e.path from jsonb_array_elements_text(p_answers -> v_key) e(path)
      ) p
      where p.path ~ ('^' || v_uid::text || '/info-requests/')
        and exists (
          select 1 from public.info_request_documents d
          where d.user_id = v_uid
            and d.request_id = v_request.id
            and lower(d.field_key) = lower(v_key)
            and d.storage_path = p.path
        );

      if v_arr_count = 0 then
        continue;
      end if;
      if v_arr_count > coalesce((v_field.value ->> 'max_length')::int, 6) then
        v_bad_keys := array_append(v_bad_keys, v_key);
        continue;
      end if;
      v_clean := v_clean || jsonb_build_object(v_key, v_arr);
      continue;
    end if;

    -- ---- metin tabanlı alanlar -------------------------------------------
    if coalesce((v_field.value ->> 'uppercase')::boolean, false) then
      v_val := upper(regexp_replace(coalesce(p_answers ->> v_key, ''), '\s+', '', 'g'));
    elsif v_type = 'date' then
      v_val := left(btrim(coalesce(p_answers ->> v_key, '')), 10);
      begin
        perform to_date(v_val, 'YYYY-MM-DD');
      exception when others then
        v_bad_keys := array_append(v_bad_keys, v_key);
        continue;
      end;
    elsif v_type = 'multiline' then
      v_val := btrim(regexp_replace(
        regexp_replace(replace(coalesce(p_answers ->> v_key, ''), chr(13), ''), ' *\n *', chr(10), 'g'),
        chr(10) || '{3,}', chr(10) || chr(10), 'g'
      ));
    else
      v_val := btrim(regexp_replace(coalesce(p_answers ->> v_key, ''), ' {2,}', ' ', 'g'));
    end if;

    if v_val = '' then
      continue;
    end if;

    -- ülke: ISO iki harf olmalı ve countries tablosunda bulunmalı
    if v_type = 'country' then
      v_val := upper(replace(v_val, ' ', ''));
      if char_length(v_val) <> 2 or not exists (
        select 1 from public.countries c where c.code = v_val
      ) then
        v_bad_keys := array_append(v_bad_keys, v_key);
        continue;
      end if;
    end if;

    -- seçenek: katalogdaki şıklardan biri olmalı
    if v_type = 'select' then
      if not exists (
        select 1 from jsonb_array_elements_text(coalesce(v_field.value -> 'options', '[]'::jsonb)) o
        where lower(o) = lower(v_val)
      ) then
        v_bad_keys := array_append(v_bad_keys, v_key);
        continue;
      end if;
      v_val := (
        select o from jsonb_array_elements_text(coalesce(v_field.value -> 'options', '[]'::jsonb)) o
        where lower(o) = lower(v_val) limit 1
      );
    end if;

    if char_length(v_val) > coalesce((v_field.value ->> 'max_length')::int,
                                      case when v_type = 'multiline' then 400 else 300 end) then
      v_bad_keys := array_append(v_bad_keys, v_key);
      continue;
    end if;
    if v_field.value ? 'pattern' and v_val !~ (v_field.value ->> 'pattern') then
      v_bad_keys := array_append(v_bad_keys, v_key);
      continue;
    end if;

    v_clean := v_clean || jsonb_build_object(v_key, v_val);
  end loop;

  if coalesce(array_length(v_bad_keys, 1), 0) > 0 then
    raise exception 'invalid_field_values: %', array_to_string(v_bad_keys, ',');
  end if;

  select nullif(array_to_string(array_agg(m.k), ','), '') into v_missing
  from (
    select f.value ->> 'key' as k
    from jsonb_array_elements(v_request.field_catalog) f
    where coalesce((f.value ->> 'required')::boolean, false)
      and not (v_clean ? (f.value ->> 'key'))
  ) m;
  if v_missing is not null then
    raise exception 'missing_fields: %', v_missing;
  end if;

  if not (select exists (select 1 from jsonb_object_keys(v_clean))) then
    raise exception 'no_field_values';
  end if;

  v_catalog := (
    select coalesce(jsonb_agg(f.value order by f.ord), '[]'::jsonb)
    from jsonb_array_elements(v_request.field_catalog) with ordinality f(value, ord)
    where v_clean ? (f.value ->> 'key')
  );

  select coalesce(max(s.revision), 0) + 1 into v_revision
  from public.user_info_submissions s
  where s.request_id = v_request.id;

  insert into public.user_info_submissions (
    request_id, user_id, revision, payload, field_catalog, document_kinds
  )
  values (
    v_request.id, v_uid, v_revision, v_clean, v_catalog,
    case
      when v_request.kind = 'identity' and v_request.require_documents then
        coalesce((
          select jsonb_agg(distinct d.kind::text order by d.kind::text)
          from public.kyc_documents d
          where d.user_id = v_uid
        ), '[]'::jsonb)
      else '[]'::jsonb
    end
  );

  -- Görseller hangi revizyonda beyan edildi; kayıt silinmez, iz kalır.
  update public.info_request_documents d
     set revision = v_revision
   where d.request_id = v_request.id
     and d.revision is null
     and case when jsonb_typeof(v_clean -> d.field_key) = 'array'
              then exists (
                select 1 from jsonb_array_elements_text(v_clean -> d.field_key) p(path)
                where p.path = d.storage_path
              )
              else false end;

  update public.admin_info_requests
     set status = 'submitted',
         submitted_at = now(),
         revision = v_revision,
         submission_count = submission_count + 1
   where id = v_request.id
   returning * into v_request;

  -- Kullanıcının kendi bilgileri deftere işlenir: sonraki talep dolu gelir.
  select coalesce(jsonb_object_agg(kv.key, kv.value), '{}'::jsonb)
    into v_prefill
  from jsonb_each_text(v_clean) kv
  where jsonb_typeof(v_clean -> kv.key) = 'string'
    and kv.key <> 'national_id'
    and kv.key <> 'iban';

  if (select count(*) from jsonb_object_keys(v_prefill)) > 0 then
    insert into public.user_info_defaults (user_id, saved_values, updated_at)
    values (v_uid, v_prefill, now())
    on conflict (user_id) do update
       set saved_values = user_info_defaults.saved_values || excluded.saved_values,
           updated_at = now();
  end if;

  perform public.notify_admins_queue_event(
    case when v_request.kind = 'bank' then 'info_request_bank_submitted'
         else 'info_request_identity_submitted' end,
    'users.info_requests.view',
    case when v_request.kind = 'bank' then 'Banka bilgisi geldi' else 'Kimlik bilgisi geldi' end,
    case when v_request.kind = 'bank' then 'Bank details submitted' else 'Identity details submitted' end,
    '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'Kullanıcı')
      || ' · ' || jsonb_array_length(v_request.requested_fields)::text || ' alan gönderdi'
      || case when v_revision > 1 then ' (revizyon ' || v_revision::text || ')' else '' end || '.',
    '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'user')
      || ' · submitted ' || jsonb_array_length(v_request.requested_fields)::text
      || case when v_revision > 1 then ' fields (revision ' || v_revision::text || ')' else ' fields.' end,
    '/admin/users/' || v_uid::text,
    'info_request',
    v_request.id,
    v_uid,
    jsonb_build_object('kind', v_request.kind::text, 'revision', v_revision)
  );

  return jsonb_build_object(
    'id', v_request.id,
    'status', v_request.status::text,
    'submitted_at', v_request.submitted_at,
    'revision', v_revision,
    'submitted_count', (select count(*)::int from jsonb_object_keys(v_clean))
  );
end;
$$;

revoke all on function public.submit_info_request_response(uuid, jsonb) from public, anon;
grant execute on function public.submit_info_request_response(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Belge yükleme kaydı
-- ---------------------------------------------------------------------------

create or replace function public.register_info_request_document(
  p_request_id uuid,
  p_field_key text,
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
  v_uid uuid := auth.uid();
  v_request public.admin_info_requests;
  v_key text := lower(btrim(coalesce(p_field_key, '')));
  v_path text := btrim(coalesce(p_storage_path, ''));
  v_mime text := btrim(coalesce(p_mime_type, ''));
  v_field jsonb;
  v_row public.info_request_documents;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_request from public.admin_info_requests where id = p_request_id;
  if not found or v_request.user_id <> v_uid then
    raise exception 'request_not_found';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'invalid_request_status';
  end if;
  if v_request.due_at is not null and v_request.due_at < now() then
    raise exception 'request_expired';
  end if;

  select f.value into v_field
  from jsonb_array_elements(v_request.field_catalog) f(value)
  where lower(f.value ->> 'key') = v_key
  limit 1;
  if v_field is null then
    raise exception 'field_not_requested';
  end if;
  if coalesce(nullif(v_field ->> 'field_type', ''), 'text') <> 'image' then
    raise exception 'field_not_an_image';
  end if;

  if v_path !~ ('^' || v_uid::text || '/info-requests/') then
    raise exception 'invalid_document_path';
  end if;
  if v_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'invalid_mime_type';
  end if;
  if p_size_bytes is null or p_size_bytes <= 0 or p_size_bytes > 10485760 then
    raise exception 'invalid_file_size';
  end if;
  if (
    select count(*) from public.info_request_documents d
    where d.request_id = v_request.id and lower(d.field_key) = v_key
  ) >= coalesce((v_field ->> 'max_length')::int, 6) then
    raise exception 'too_many_documents';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'info-request-docs' and o.name = v_path
  ) then
    raise exception 'document_not_uploaded';
  end if;

  insert into public.info_request_documents (
    user_id, request_id, field_key, storage_path, mime_type, size_bytes
  )
  values (v_uid, v_request.id, v_key, v_path, v_mime, p_size_bytes)
  returning * into v_row;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.register_info_request_document(uuid, text, text, text, bigint)
  from public, anon;
grant execute on function public.register_info_request_document(uuid, text, text, text, bigint)
  to authenticated;

create or replace function public.delete_info_request_document(p_document_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.info_request_documents;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  delete from public.info_request_documents
   where id = p_document_id and user_id = v_uid and revision is null
  returning * into v_row;

  if not found then
    if exists (select 1 from public.info_request_documents d where d.id = p_document_id) then
      raise exception 'document_already_declared';
    end if;
    raise exception 'document_not_found';
  end if;

  return jsonb_build_object('id', v_row.id, 'storage_path', v_row.storage_path, 'deleted', 1);
end;
$$;

revoke all on function public.delete_info_request_document(uuid) from public, anon;
grant execute on function public.delete_info_request_document(uuid) to authenticated;

commit;
