-- =============================================================================
-- Yöneticiden kullanıcıya bilgi talebi: kimlik + banka
-- =============================================================================
--
-- Yönetici kullanıcı detayından "Kimlik bilgisi iste" veya "Banka bilgisi iste"
-- der, istediği alanları tek tek seçer (SWIFT/BIC, IBAN, hesap sahibi, kimlik
-- numarası, adres …). Kullanıcıya uygulama içi bildirim + push gider; dokununca
-- yalnızca seçilen alanların bulunduğu dinamik forma iner, doldurup gönderir.
--
-- Tasarım kararları:
--   * Eski payout_methods KULLANILMAZ. Ödeme kanalı (kendi IBAN'ı) ile
--     yöneticinin sonradan istediği bilgi ayrı şeylerdir; ikincisi talep
--     kaydına yazılır ve para akışına karışmaz.
--   * user_info_submissions eklenemez-değiştirilemez-kirilamaz bir kayıttır
--     (prevent_financial_mutation tetiği). Böylece "kullanıcı neyi, ne zaman
--     beyan etti" kanıtı korunur; yönetici reddetse bile kayıt silinmez.
--   * Kimlik TALEBİ, belge yüklemeyi yeniden icat etmez: belge istenmişse
--     bildirim mevcut /earnings/kyc akışına götürür ve yönetici kartında KYC
--     durumu görünür.
--   * Ham değerler yalnızca users.info_requests.manage izni olan yöneticinin
--     tekil okuma fonksiyonuyla döner; .view sahibi listeyi maskeli görür.
--     Tekil görüntüleme denetim kaydına yazılır.
--   * Bildirim metni, alıcının diline göre tr/en üretilir (bildirim merkezi
--     data.title / data.body metnini aynen çizeri). Uygulama içi form ekranı
--     17 dilde i18n anahtarlarıyla çevrilir.

begin;

-- ---------------------------------------------------------------------------
-- 1) Yetkiler
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description) values
  ('users.info_requests.view', 'Kimlik/banka bilgisi taleplerini maskeli liste olarak görüntüleme'),
  ('users.info_requests.manage', 'Talep gönderme/iptal/inceleme + beyan edilen ham kimlik/banka bilgisini okuma')
on conflict (permission) do update set description = excluded.description;

insert into public.admin_role_permissions (role, permission) values
  ('admin', 'users.info_requests.view'),
  ('admin', 'users.info_requests.manage'),
  ('finance', 'users.info_requests.view'),
  ('finance', 'users.info_requests.manage'),
  ('moderator', 'users.info_requests.view')
on conflict (role, permission) do nothing;

-- Destek temsilcileri kimlik/banka ham verisini göremez.
delete from public.admin_role_permissions
where role = 'support' and permission in ('users.info_requests.view', 'users.info_requests.manage');

-- ---------------------------------------------------------------------------
-- 2) Alan kataloğu
-- ---------------------------------------------------------------------------
-- Alan anahtarları sabittir; talep satırı seçilen anahtarları, yanıt satırı da
-- o anahtarların değerlerini saklar. Kural/uzunluk/maskeleme burada tanımlıdır,
-- böylece istemci (web + mobil) aynı kataloğu kullanır ve sunucu doğrulaması
-- istemci doğrulamasıyla çelişmez.

create or replace function public.info_request_field_catalog()
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'identity', jsonb_build_array(
      jsonb_build_object('key', 'full_name', 'group', 'identity', 'required', true,
        'label_tr', 'Ad Soyad', 'label_en', 'Full name', 'max_length', 120),
      jsonb_build_object('key', 'national_id', 'group', 'identity', 'required', true,
        'label_tr', 'Kimlik / Ülke Numarası', 'label_en', 'National ID',
        'max_length', 32, 'pattern', '^[0-9A-Za-z .-]{5,32}$'),
      jsonb_build_object('key', 'id_series', 'group', 'identity', 'required', false,
        'label_tr', 'Kimlik Seri No', 'label_en', 'ID series number', 'max_length', 20),
      jsonb_build_object('key', 'id_number', 'group', 'identity', 'required', false,
        'label_tr', 'Kimlik Cilt/Sıra No', 'label_en', 'ID book/serial number', 'max_length', 30),
      jsonb_build_object('key', 'id_type', 'group', 'identity', 'required', false,
        'label_tr', 'Belge Türü', 'label_en', 'Document type', 'max_length', 40),
      jsonb_build_object('key', 'id_authority', 'group', 'identity', 'required', false,
        'label_tr', 'Veren Makam', 'label_en', 'Issuing authority', 'max_length', 120),
      jsonb_build_object('key', 'id_issue_date', 'group', 'identity', 'required', false,
        'label_tr', 'Veriliş Tarihi', 'label_en', 'Issue date', 'field_type', 'date'),
      jsonb_build_object('key', 'id_expiry_date', 'group', 'identity', 'required', false,
        'label_tr', 'Bitiş Tarihi', 'label_en', 'Expiry date', 'field_type', 'date'),
      jsonb_build_object('key', 'birth_date', 'group', 'identity', 'required', false,
        'label_tr', 'Doğum Tarihi', 'label_en', 'Date of birth', 'field_type', 'date'),
      jsonb_build_object('key', 'birth_place', 'group', 'identity', 'required', false,
        'label_tr', 'Doğum Yeri', 'label_en', 'Place of birth', 'max_length', 120),
      jsonb_build_object('key', 'father_name', 'group', 'identity', 'required', false,
        'label_tr', 'Baba Adı', 'label_en', 'Father''s name', 'max_length', 80),
      jsonb_build_object('key', 'mother_name', 'group', 'identity', 'required', false,
        'label_tr', 'Anne Adı', 'label_en', 'Mother''s name', 'max_length', 80),
      jsonb_build_object('key', 'gender', 'group', 'identity', 'required', false,
        'label_tr', 'Cinsiyet', 'label_en', 'Gender', 'max_length', 20),
      jsonb_build_object('key', 'address', 'group', 'contact', 'required', false,
        'label_tr', 'Adres', 'label_en', 'Address', 'max_length', 300),
      jsonb_build_object('key', 'city', 'group', 'contact', 'required', false,
        'label_tr', 'Şehir', 'label_en', 'City', 'max_length', 80),
      jsonb_build_object('key', 'country', 'group', 'contact', 'required', false,
        'label_tr', 'Ülke', 'label_en', 'Country', 'max_length', 80),
      jsonb_build_object('key', 'phone', 'group', 'contact', 'required', false,
        'label_tr', 'Telefon', 'label_en', 'Phone', 'max_length', 32,
        'pattern', '^[0-9+ -]{7,32}$')
    ),
    'bank', jsonb_build_array(
      jsonb_build_object('key', 'account_holder', 'group', 'account', 'required', true,
        'label_tr', 'Hesap Sahibi', 'label_en', 'Account holder', 'max_length', 120),
      jsonb_build_object('key', 'bank_name', 'group', 'account', 'required', true,
        'label_tr', 'Banka Adı', 'label_en', 'Bank name', 'max_length', 120),
      jsonb_build_object('key', 'iban', 'group', 'account', 'required', true,
        'label_tr', 'IBAN', 'label_en', 'IBAN', 'max_length', 34,
        'pattern', '^[A-Z]{2}[0-9A-Z]{10,32}$', 'uppercase', true),
      jsonb_build_object('key', 'account_number', 'group', 'account', 'required', false,
        'label_tr', 'Hesap Numarası', 'label_en', 'Account number', 'max_length', 40),
      jsonb_build_object('key', 'swift_bic', 'group', 'account', 'required', false,
        'label_tr', 'SWIFT / BIC', 'label_en', 'SWIFT / BIC', 'max_length', 11,
        'pattern', '^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$', 'uppercase', true),
      jsonb_build_object('key', 'bank_branch', 'group', 'account', 'required', false,
        'label_tr', 'Şube Adı', 'label_en', 'Branch name', 'max_length', 120),
      jsonb_build_object('key', 'branch_code', 'group', 'account', 'required', false,
        'label_tr', 'Şube Kodu', 'label_en', 'Branch code', 'max_length', 20),
      jsonb_build_object('key', 'bank_country', 'group', 'account', 'required', false,
        'label_tr', 'Banka Ülkesi', 'label_en', 'Bank country', 'max_length', 2,
        'pattern', '^[A-Z]{2}$', 'uppercase', true),
      jsonb_build_object('key', 'bank_address', 'group', 'account', 'required', false,
        'label_tr', 'Banka Adresi', 'label_en', 'Bank address', 'max_length', 300),
      jsonb_build_object('key', 'currency', 'group', 'account', 'required', false,
        'label_tr', 'Hesap Para Birimi', 'label_en', 'Account currency', 'max_length', 3,
        'pattern', '^[A-Z]{3}$', 'uppercase', true),
      jsonb_build_object('key', 'account_type', 'group', 'account', 'required', false,
        'label_tr', 'Hesap Türü', 'label_en', 'Account type', 'max_length', 40),
      jsonb_build_object('key', 'tax_id', 'group', 'tax', 'required', false,
        'label_tr', 'Vergi / Kimlik No', 'label_en', 'Tax / ID number', 'max_length', 32),
      jsonb_build_object('key', 'tax_office', 'group', 'tax', 'required', false,
        'label_tr', 'Vergi Dairesi', 'label_en', 'Tax office', 'max_length', 120),
      jsonb_build_object('key', 'national_id', 'group', 'tax', 'required', false,
        'label_tr', 'Kimlik / Ülke Numarası', 'label_en', 'National ID', 'max_length', 32),
      jsonb_build_object('key', 'address', 'group', 'contact', 'required', false,
        'label_tr', 'Adres', 'label_en', 'Address', 'max_length', 300),
      jsonb_build_object('key', 'phone', 'group', 'contact', 'required', false,
        'label_tr', 'Telefon', 'label_en', 'Phone', 'max_length', 32,
        'pattern', '^[0-9+ -]{7,32}$')
    )
  );
$$;

revoke all on function public.info_request_field_catalog() from public, anon;
grant execute on function public.info_request_field_catalog() to authenticated;

-- Seçilen anahtarların o tür için geçerli olup olmadığını, sıra ve kurallarıyla
-- birlikte döner: {valid, unknown[], resolved[]}.
create or replace function public.info_request_validate_fields(
  p_kind text,
  p_fields jsonb
)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  with cat as (
    select e.ord, e.value as field
    from jsonb_array_elements(
      public.info_request_field_catalog() -> coalesce(nullif(lower(btrim(p_kind)), ''), 'identity')
    ) with ordinality as e(value, ord)
  ),
  asked as (
    select x.ord, lower(btrim(x.value)) as key
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_fields) = 'array' then p_fields else '[]'::jsonb end
    ) with ordinality as x(value, ord)
  ),
  resolved as (
    -- Aynı anahtar iki kez istenirse tek kez, ilk sırada çözülür.
    select min(a.ord) as ord, c.field
    from asked a
    join cat c on c.field ->> 'key' = a.key
    group by c.field
  )
  select jsonb_build_object(
    'valid', (select count(*) from asked where coalesce(key, '') = '') = 0
      and (select count(*) from asked a
           where not exists (select 1 from cat c where c.field ->> 'key' = a.key)) = 0,
    'unknown', coalesce((
      select jsonb_agg(a.key order by a.ord) from asked a
      where coalesce(a.key, '') <> ''
        and not exists (select 1 from cat c where c.field ->> 'key' = a.key)
    ), '[]'::jsonb),
    'resolved', coalesce((
      select jsonb_agg(field order by ord) from resolved
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.info_request_validate_fields(text, jsonb) from public, anon;
grant execute on function public.info_request_validate_fields(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Tablolar
-- ---------------------------------------------------------------------------

do $$ begin
  create type public.info_request_kind as enum ('identity', 'bank');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.info_request_status as enum (
    'pending', 'submitted', 'accepted', 'rejected', 'cancelled'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.admin_info_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind public.info_request_kind not null,
  status public.info_request_status not null default 'pending',
  -- Seçilen alan anahtarlarının sıralı listesi + o anki katalog kopyası.
  requested_fields jsonb not null
    constraint admin_info_requests_fields_array check (jsonb_typeof(requested_fields) = 'array'),
  field_catalog jsonb not null default '[]'::jsonb
    constraint admin_info_requests_catalog_array check (jsonb_typeof(field_catalog) = 'array'),
  message text constraint admin_info_requests_message_len
    check (message is null or char_length(message) <= 600),
  -- Kimlik talebi belge yüklemesini de istiyorsa /earnings/kyc'ye yönlendirir.
  require_documents boolean not null default false,
  requested_by uuid references auth.users (id) on delete set null,
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  review_note text constraint admin_info_requests_note_len
    check (review_note is null or char_length(review_note) <= 600),
  cancelled_at timestamptz,
  cancel_reason text constraint admin_info_requests_cancel_reason_len
    check (cancel_reason is null or char_length(cancel_reason) <= 300)
);

create index if not exists admin_info_requests_user_idx
  on public.admin_info_requests (user_id, created_at desc);
create index if not exists admin_info_requests_status_idx
  on public.admin_info_requests (status, kind, created_at desc);

create table if not exists public.user_info_submissions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.admin_info_requests (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  payload jsonb not null
    constraint user_info_submissions_payload_object check (jsonb_typeof(payload) = 'object'),
  -- Gönderim anındaki dil ve cihaz ip gibi bağlam değil; yalnız beyan edilen
  -- alanların katalog kopyası (ileride alan silinse de etiket okunabilir).
  field_catalog jsonb not null default '[]'::jsonb
    constraint user_info_submissions_catalog_array check (jsonb_typeof(field_catalog) = 'array'),
  document_kinds jsonb not null default '[]'::jsonb
    constraint user_info_submissions_documents_array check (jsonb_typeof(document_kinds) = 'array'),
  submitted_at timestamptz not null default now()
);

create index if not exists user_info_submissions_user_idx
  on public.user_info_submissions (user_id, submitted_at desc);

alter table public.admin_info_requests enable row level security;
alter table public.user_info_submissions enable row level security;

revoke all on public.admin_info_requests from public, anon, authenticated;
revoke all on public.user_info_submissions from public, anon, authenticated;
grant select on public.admin_info_requests to authenticated;
grant select on public.user_info_submissions to authenticated;

drop policy if exists admin_info_requests_owner_select on public.admin_info_requests;
create policy admin_info_requests_owner_select
  on public.admin_info_requests for select to authenticated
  using (user_id = auth.uid());

drop policy if exists user_info_submissions_owner_select on public.user_info_submissions;
create policy user_info_submissions_owner_select
  on public.user_info_submissions for select to authenticated
  using (user_id = auth.uid());

create or replace function public.admin_info_requests_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists admin_info_requests_set_updated_at on public.admin_info_requests;
create trigger admin_info_requests_set_updated_at
before update on public.admin_info_requests
for each row execute function public.admin_info_requests_set_updated_at();

-- Beyan kaydı değiştirilemez/silinemez (silme yalnız hesap imhasında).
drop trigger if exists user_info_submissions_immutable on public.user_info_submissions;
create trigger user_info_submissions_immutable
before update or delete on public.user_info_submissions
for each row execute function public.prevent_financial_mutation();

-- ---------------------------------------------------------------------------
-- 4) Bildirim yardımcıları
-- ---------------------------------------------------------------------------

create or replace function public.info_request_notify_user(
  p_request public.admin_info_requests,
  p_event text,
  p_title_tr text,
  p_title_en text,
  p_body_tr text,
  p_body_en text,
  p_extra jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text;
  v_title text;
  v_body text;
  v_link text;
  v_dedupe text;
begin
  select pp.language into v_lang from public.profiles_private pp where pp.user_id = p_request.user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if v_lang = 'tr' then
    v_title := p_title_tr;
    v_body := p_body_tr;
  else
    v_title := p_title_en;
    v_body := p_body_en;
  end if;

  v_link := case
    when p_request.kind = 'identity' and p_request.require_documents then '/earnings/kyc'
    else '/info-requests'
  end;
  v_dedupe := 'info_request:' || p_event || ':' || p_request.id::text;

  insert into public.notifications (user_id, kind, entity_type, entity_id, data)
  values (
    p_request.user_id,
    'system',
    'info_request',
    p_request.id,
    jsonb_build_object(
      'source', 'info_request',
      'event', p_event,
      'kind', p_request.kind::text,
      'request_id', p_request.id::text,
      'title', v_title,
      'body', v_body,
      'deep_link', v_link,
      'dedupe_key', v_dedupe
    ) || coalesce(p_extra, '{}'::jsonb)
  );

  if exists (
    select 1 from public.push_devices d
     where d.user_id = p_request.user_id and not d.disabled
  ) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_request.user_id,
      'system',
      v_dedupe,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', v_link,
          'type', 'info_request',
          'event', p_event,
          'request_id', p_request.id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$$;

revoke all on function public.info_request_notify_user(
  public.admin_info_requests, text, text, text, text, text, jsonb
) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Yönetici: talep oluşturma
-- ---------------------------------------------------------------------------

create or replace function public.admin_create_info_request(
  p_user_id uuid,
  p_kind text,
  p_fields jsonb,
  p_message text default null,
  p_due_days integer default null,
  p_require_documents boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_kind public.info_request_kind;
  v_check jsonb;
  v_fields jsonb;
  v_request public.admin_info_requests;
  v_username text;
begin
  perform public.admin_require('users.info_requests.manage');

  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  v_kind := case lower(btrim(coalesce(p_kind, '')))
    when 'identity' then 'identity'::public.info_request_kind
    when 'bank' then 'bank'::public.info_request_kind
    else null
  end;
  if v_kind is null then
    raise exception 'invalid_request_kind';
  end if;
  if v_kind = 'bank' then
    p_require_documents := false;
  end if;

  v_check := public.info_request_validate_fields(v_kind::text, p_fields);
  if not (v_check ->> 'valid')::boolean then
    raise exception 'invalid_request_fields'
      using detail = (v_check -> 'unknown')::text;
  end if;

  -- Yalnız katalogda var olan, istenen sıradaki anahtarlar saklanır.
  v_fields := coalesce((
    select jsonb_agg(f ->> 'key') from jsonb_array_elements(v_check -> 'resolved') f
  ), '[]'::jsonb);
  if jsonb_array_length(v_fields) = 0 then
    raise exception 'no_fields_selected';
  end if;
  if jsonb_array_length(v_fields) > 24 then
    raise exception 'too_many_fields';
  end if;

  -- Aynı kullanıcıya aynı türden açık ikinci talep açılamaz.
  if exists (
    select 1 from public.admin_info_requests r
    where r.user_id = p_user_id and r.kind = v_kind and r.status = 'pending'
  ) then
    raise exception 'request_already_pending';
  end if;

  insert into public.admin_info_requests (
    user_id, kind, requested_fields, field_catalog, message,
    require_documents, requested_by, due_at
  )
  values (
    p_user_id, v_kind, v_fields, v_check -> 'resolved',
    nullif(btrim(coalesce(p_message, '')), ''),
    coalesce(p_require_documents, false), v_uid,
    case when p_due_days is not null and p_due_days between 1 and 365
         then now() + make_interval(days => p_due_days) else null end
  )
  returning * into v_request;

  select pr.username into v_username from public.profiles pr where pr.id = p_user_id;

  if v_kind = 'bank' then
    perform public.info_request_notify_user(
      v_request, 'created',
      'Banka bilgisi talebi',
      'Bank details requested',
      '@' || coalesce(v_username, 'Sigo') || ' hesabı için banka bilgisi isteniyor. '
        || 'Dokun, alanları doldur ve gönder.',
      'Bank details are requested for @' || coalesce(v_username, 'your account') || '. '
        || 'Tap to review the fields and submit them.'
    );
  elsif coalesce(p_require_documents, false) then
    perform public.info_request_notify_user(
      v_request, 'created',
      'Kimlik doğrulaması gerekiyor',
      'Identity verification needed',
      'Bilgilerini ve kimlik belgelerini tamamlaman isteniyor. Dokun ve devam et.',
      'You are asked to complete your identity details and documents. Tap to continue.',
      jsonb_build_object('documents_required', true)
    );
  else
    perform public.info_request_notify_user(
      v_request, 'created',
      'Kimlik bilgisi talebi',
      'Identity information requested',
      '@' || coalesce(v_username, 'Sigo') || ' için kimlik bilgisi girmen isteniyor. '
        || 'Dokun, alanları doldur ve gönder.',
      'Identity information is requested from your account. '
        || 'Tap to review the fields and submit them.'
    );
  end if;

  perform public.admin_log(
    'info_request_created',
    'admin_info_requests',
    v_request.id::text,
    null,
    jsonb_build_object(
      'target_user_id', p_user_id,
      'kind', v_request.kind::text,
      'fields', v_request.requested_fields,
      'require_documents', v_request.require_documents,
      'due_at', v_request.due_at
    ),
    v_request.message
  );

  return public.admin_info_request_public_row(v_request);
end;
$$;

revoke all on function public.admin_create_info_request(uuid, text, jsonb, text, integer, boolean)
  from public, anon;
grant execute on function public.admin_create_info_request(uuid, text, jsonb, text, integer, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Yönetici: okuma / inceleme / iptal
-- ---------------------------------------------------------------------------

-- Arayüze açılan satır: ham IBAN / kimlik numarası listelerde maskelenir.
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
    'created_at', p.created_at,
    'updated_at', p.updated_at,
    'submitted_at', p.submitted_at,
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

create or replace function public.admin_mask_info_value(p_key text, p_value text)
returns text
language sql
immutable
as $$
  select case
    when p_value is null or p_value = '' then p_value
    when p_key in ('iban') and char_length(p_value) > 8
      then left(p_value, 4) || ' •••• ' || right(p_value, 4)
    when p_key in ('national_id', 'id_number', 'id_series', 'account_number', 'tax_id')
      and char_length(p_value) > 4
      then '••••' || right(p_value, 4)
    else p_value
  end;
$$;

revoke all on function public.admin_mask_info_value(text, text) from public, anon;
grant execute on function public.admin_mask_info_value(text, text) to authenticated;

create or replace function public.admin_list_info_requests(
  p_user_id uuid default null,
  p_kind text default null,
  p_status text default null,
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_kind text := nullif(lower(btrim(coalesce(p_kind, ''))), '');
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_rows jsonb;
  v_total bigint;
begin
  perform public.admin_require('users.info_requests.view');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'username', x.username,
        'display_name', x.display_name,
        'avatar_url', x.avatar_url,
        'country_code', x.country_code,
        'requested_by_username', x.requested_by_username,
        'submission', x.submission
      ) || x.request_row
      order by x.created_at desc, x.id
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      r.id,
      r.created_at,
      public.admin_info_request_public_row(r) as request_row,
      pr.username,
      coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.username) as display_name,
      pr.avatar_url,
      pr.country_code,
      ab.username as requested_by_username,
      (
        select jsonb_build_object(
          'id', s.id,
          'submitted_at', s.submitted_at,
          'values', (
            select coalesce(jsonb_object_agg(k.key, public.admin_mask_info_value(k.key, s.payload ->> k.key)), '{}'::jsonb)
            from jsonb_array_elements_text(r.requested_fields) k(key)
          )
        )
        from public.user_info_submissions s
        where s.request_id = r.id
      ) as submission
    from public.admin_info_requests r
    join public.profiles pr on pr.id = r.user_id
    left join public.profiles ab on ab.id = r.requested_by
    where (p_user_id is null or r.user_id = p_user_id)
      and (v_kind is null or r.kind::text = v_kind)
      and (v_status is null or r.status::text = v_status)
      and (v_search is null or pr.username ilike '%' || v_search || '%')
    order by r.created_at desc, r.id
    limit v_limit
    offset v_offset
  ) x;

  select count(*) into v_total
  from public.admin_info_requests r
  join public.profiles pr on pr.id = r.user_id
  where (p_user_id is null or r.user_id = p_user_id)
    and (v_kind is null or r.kind::text = v_kind)
    and (v_status is null or r.status::text = v_status)
    and (v_search is null or pr.username ilike '%' || v_search || '%');

  return jsonb_build_object(
    'rows', coalesce(v_rows, '[]'::jsonb),
    'total_count', coalesce(v_total, 0),
    'limit', v_limit,
    'offset', v_offset,
    'pending_count', (
      select count(*) from public.admin_info_requests r2 where r2.status = 'pending'
    )
  );
end;
$$;

revoke all on function public.admin_list_info_requests(uuid, text, text, text, integer, integer)
  from public, anon;
grant execute on function public.admin_list_info_requests(uuid, text, text, text, integer, integer)
  to authenticated;

-- Tekil kayıt: ham değerler yalnız burada (manage izni) ve denetim kaydına yazılır.
create or replace function public.admin_get_info_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.admin_info_requests;
  v_out jsonb;
begin
  perform public.admin_require('users.info_requests.manage');

  select * into v_request from public.admin_info_requests where id = p_request_id;
  if not found then
    raise exception 'request_not_found';
  end if;

  perform public.admin_log(
    'info_request_viewed', 'admin_info_requests', v_request.id::text, null,
    jsonb_build_object('target_user_id', v_request.user_id, 'kind', v_request.kind::text),
    null
  );

  select jsonb_build_object(
    'request', public.admin_info_request_public_row(v_request),
    'user', (
      select jsonb_build_object(
        'user_id', pr.id,
        'username', pr.username,
        'display_name', coalesce(
          nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.username
        ),
        'avatar_url', pr.avatar_url,
        'country_code', pr.country_code
      )
      from public.profiles pr
      where pr.id = v_request.user_id
    ),
    'kyc', coalesce((
      select jsonb_build_object(
        'status', kv.status::text,
        'submitted_at', kv.submitted_at,
        'reviewed_at', kv.reviewed_at,
        'documents', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'kind', kd.kind::text, 'mime_type', kd.mime_type, 'uploaded_at', kd.uploaded_at
          ) order by kd.uploaded_at), '[]'::jsonb)
          from public.kyc_documents kd where kd.user_id = v_request.user_id
        )
      )
      from public.kyc_verifications kv
      where kv.user_id = v_request.user_id
    ), jsonb_build_object(
      'status', null, 'submitted_at', null, 'reviewed_at', null, 'documents', '[]'::jsonb
    )),
    'submission', (
      select jsonb_build_object(
        'id', s.id,
        'submitted_at', s.submitted_at,
        'values', s.payload,
        'catalog', s.field_catalog,
        'document_kinds', s.document_kinds
      )
      from public.user_info_submissions s
      where s.request_id = v_request.id
    ),
    'admin_note_history', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'created_at', f.created_at,
        'actor_username', ab.username,
        'action', f.action,
        'note', f.reason
      ) order by f.created_at), '[]'::jsonb)
      from public.admin_audit_log f
      left join public.profiles ab on ab.id = f.actor_id
      where f.entity = 'admin_info_requests' and f.entity_id = v_request.id::text
    )
  )
  into v_out;

  return v_out;
end;
$$;

revoke all on function public.admin_get_info_request(uuid) from public, anon;
grant execute on function public.admin_get_info_request(uuid) to authenticated;

create or replace function public.admin_review_info_request(
  p_request_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_request public.admin_info_requests;
  v_decision public.info_request_status;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform public.admin_require('users.info_requests.manage');

  select * into v_request from public.admin_info_requests where id = p_request_id;
  if not found then
    raise exception 'request_not_found';
  end if;
  if v_request.status <> 'submitted' then
    raise exception 'invalid_request_status';
  end if;
  if v_note is not null and char_length(v_note) < 3 then
    raise exception 'reason_required';
  end if;

  v_decision := case lower(btrim(coalesce(p_decision, '')))
    when 'accepted' then 'accepted'::public.info_request_status
    when 'rejected' then 'rejected'::public.info_request_status
    else null
  end;
  if v_decision is null then
    raise exception 'invalid_decision';
  end if;

  update public.admin_info_requests
     set status = v_decision,
         reviewed_at = now(),
         reviewed_by = v_uid,
         review_note = v_note
   where id = p_request_id
     and status = 'submitted'
   returning * into v_request;

  if v_request is null then
    raise exception 'invalid_request_status';
  end if;

  if v_request.status = 'accepted' then
    perform public.info_request_notify_user(
      v_request, 'accepted',
      'Gönderdiğin bilgiler onaylandı',
      'Your information was approved',
      'Yönetici paylaştığın bilgileri onayladı. Teşekkürler!',
      'The admin approved the information you submitted. Thank you!'
    );
  else
    perform public.info_request_notify_user(
      v_request, 'rejected',
      'Bilgilerin kabul edilmedi',
      'Your information was not accepted',
      'Paylaştığın bilgiler kabul edilmedi'
        || coalesce(' · ' || v_note, '') || '. Yönetici senden yeni bir talep gönderecek.',
      'The information you sent was not accepted'
        || coalesce(': ' || v_note, '') || '. The admin will send you a new request.',
      jsonb_build_object('note', v_note)
    );
  end if;

  perform public.admin_log(
    'info_request_reviewed', 'admin_info_requests', v_request.id::text, null,
    jsonb_build_object(
      'target_user_id', v_request.user_id,
      'status', v_request.status::text,
      'note', v_note
    ),
    v_note
  );

  return public.admin_info_request_public_row(v_request);
end;
$$;

revoke all on function public.admin_review_info_request(uuid, text, text) from public, anon;
grant execute on function public.admin_review_info_request(uuid, text, text) to authenticated;

create or replace function public.admin_cancel_info_request(
  p_request_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.admin_info_requests;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('users.info_requests.manage');

  select * into v_request from public.admin_info_requests where id = p_request_id;
  if not found then
    raise exception 'request_not_found';
  end if;
  if v_request.status not in ('pending', 'submitted') then
    raise exception 'invalid_request_status';
  end if;

  update public.admin_info_requests
     set status = 'cancelled', cancelled_at = now(), cancel_reason = v_reason
   where id = p_request_id
   returning * into v_request;

  perform public.info_request_notify_user(
    v_request, 'cancelled',
    'Bilgi talebi iptal edildi',
    'Information request cancelled',
    'Senden istenen bilgiler iptal edildi; bir şey yapmana gerek yok.',
    'The information requested from you was cancelled; no action is needed.',
    jsonb_build_object('reason', v_reason)
  );

  perform public.admin_log(
    'info_request_cancelled', 'admin_info_requests', v_request.id::text, null,
    jsonb_build_object('target_user_id', v_request.user_id, 'reason', v_reason),
    v_reason
  );

  return public.admin_info_request_public_row(v_request);
end;
$$;

revoke all on function public.admin_cancel_info_request(uuid, text) from public, anon;
grant execute on function public.admin_cancel_info_request(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Kullanıcı tarafı
-- ---------------------------------------------------------------------------

-- Yöneticiye gösterilmeyen, formu çizdirmek için kendi taleplerim.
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
        'created_at', r.created_at,
        'submitted_at', r.submitted_at,
        'review_note', r.review_note,
        'fields', r.field_catalog,
        'submission', (
          select jsonb_build_object(
            'submitted_at', s.submitted_at,
            'values', s.payload
          )
          from public.user_info_submissions s
          where s.request_id = r.id
        ),
        'kyc', coalesce((
          select jsonb_build_object('status', kv.status::text)
          from public.kyc_verifications kv
          where kv.user_id = r.user_id
        ), jsonb_build_object('status', null))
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
  v_clean jsonb;
  v_field record;
  v_key text;
  v_val text;
  v_bad_keys text[] := '{}';
  v_missing text;
  v_extra text;
  v_catalog jsonb;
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

  if jsonb_typeof(p_answers) <> 'object' then
    raise exception 'invalid_answers';
  end if;

  -- İstenmeyen anahtar reddedilir: istemci fazladan alan gönderemez.
  select nullif(array_to_string(array_agg(k.key), ','), '') into v_extra
  from jsonb_object_keys(p_answers) k(key)
  where not exists (
    select 1 from jsonb_array_elements_text(v_request.requested_fields) f
    where f = k.key
  );
  if v_extra is not null then
    raise exception 'unexpected_fields: %', v_extra;
  end if;

  -- Önce normalizasyon (küçük harf IBAN/SWIFT kabul edilsin), sonra denetim.
  v_clean := '{}'::jsonb;
  for v_field in select value from jsonb_array_elements(v_request.field_catalog) loop
    v_key := v_field.value ->> 'key';
    if v_key is null or not (p_answers ? v_key) then
      continue;
    end if;
    if coalesce((v_field.value ->> 'uppercase')::boolean, false) then
      v_val := upper(regexp_replace(coalesce(p_answers ->> v_key, ''), '\s+', '', 'g'));
    elsif coalesce(v_field.value ->> 'field_type', 'text') = 'date' then
      v_val := left(btrim(coalesce(p_answers ->> v_key, '')), 10);
      begin
        perform to_date(v_val, 'YYYY-MM-DD');
      exception when others then
        v_bad_keys := array_append(v_bad_keys, v_key);
        continue;
      end;
    else
      v_val := btrim(regexp_replace(coalesce(p_answers ->> v_key, ''), ' {2,}', ' ', 'g'));
    end if;

    if v_val = '' then
      continue;
    end if;
    if char_length(v_val) > coalesce((v_field.value ->> 'max_length')::int, 300) then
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

  -- Zorunlu alan kontrolü (boş bırakılan değer de eksik sayılır).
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

  insert into public.user_info_submissions (request_id, user_id, payload, field_catalog, document_kinds)
  values (
    v_request.id, v_uid, v_clean, v_catalog,
    case
      -- Belge istenmişse, kullanıcının o ana kadar yüklediği KYC belgesi
      -- türleri beyan kanıtı olarak talebe iliştirilir.
      when v_request.kind = 'identity' and v_request.require_documents then
        coalesce((
          select jsonb_agg(distinct d.kind::text order by d.kind::text)
          from public.kyc_documents d
          where d.user_id = v_uid
        ), '[]'::jsonb)
      else '[]'::jsonb
    end
  );

  update public.admin_info_requests
     set status = 'submitted', submitted_at = now()
   where id = v_request.id
   returning * into v_request;

  perform public.notify_admins_queue_event(
    case when v_request.kind = 'bank' then 'info_request_bank_submitted'
         else 'info_request_identity_submitted' end,
    'users.info_requests.view',
    case when v_request.kind = 'bank' then 'Banka bilgisi geldi' else 'Kimlik bilgisi geldi' end,
    case when v_request.kind = 'bank' then 'Bank details submitted' else 'Identity details submitted' end,
    '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'Kullanıcı')
      || ' · ' || jsonb_array_length(v_request.requested_fields)::text || ' alan gönderdi.',
    '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'user')
      || ' · submitted ' || jsonb_array_length(v_request.requested_fields)::text || ' fields.',
    '/admin/users/' || v_uid::text,
    'info_request',
    v_request.id,
    v_uid,
    jsonb_build_object('kind', v_request.kind::text)
  );

  return jsonb_build_object(
    'id', v_request.id,
    'status', v_request.status::text,
    'submitted_at', v_request.submitted_at,
    'submitted_count', (select count(*)::int from jsonb_object_keys(v_clean))
  );
end;
$$;

revoke all on function public.submit_info_request_response(uuid, jsonb) from public, anon;
grant execute on function public.submit_info_request_response(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Hesap imhasına bağlanma
-- ---------------------------------------------------------------------------
-- erase_personal_data bu göçten önceki en güncel sürümün (20270212100000) aynen
-- kopyasıdır; tek fark kimlik/banka beyan kayıtlarının da silinmesidir. Yeni bir
-- özellik eklendiğinde bu fonksiyonun yeniden yazılması depo geleneğidir.

create or replace function public.erase_personal_data(p_uid uuid, p_actor text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $$
declare
  v_posts integer;
  v_comments integer;
  v_notifications integer;
  v_messages integer;
  v_friends integer;
  v_private_photos integer := 0;
  v_screenshot_attempts integer := 0;
  v_info_requests integer := 0;
  v_info_submissions integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Sayaçlar silmeden önce alınır: özet raporda anlamı olan değerler bunlar.
  select count(*) into v_posts from public.feed_posts where user_id = p_uid;
  select count(*) into v_comments from public.feed_comments where user_id = p_uid;
  select count(*) into v_notifications
    from public.notifications where user_id = p_uid or actor_id = p_uid;
  select count(*) into v_messages from public.messages where sender_id = p_uid;
  select count(*) into v_friends
    from public.friendships
   where (requester_id = p_uid or addressee_id = p_uid)
     and status = 'accepted';
  select count(*) into v_private_photos
    from public.private_photos where seller_id = p_uid;
  select count(*) into v_screenshot_attempts
    from public.screenshot_attempts where user_id = p_uid;
  select count(*) into v_info_submissions
    from public.user_info_submissions where user_id = p_uid;
  select count(*) into v_info_requests
    from public.admin_info_requests where user_id = p_uid;

  -- Nesne önekleri satırlar silinmeden kuyruğa alınmalı.
  perform public.queue_media_purge(p_uid, 'personal');

  -- Mesajlaşma: gövdeler kalır (ürün kararı), kişiye özel yan veriler silinir.
  delete from public.message_receipts where user_id = p_uid;
  delete from public.message_reactions where user_id = p_uid;
  delete from public.message_deletions where user_id = p_uid;
  delete from public.message_translations where user_id = p_uid;
  delete from public.translation_usage where user_id = p_uid;

  -- İçerik: profil satırı silinmediği için profiles_feed_cleanup tetiklenmez;
  -- çocuk -> ebeveyn sırasıyla açıkça temizlenir.
  delete from public.feed_post_views where viewer_id = p_uid;
  delete from public.feed_comments where user_id = p_uid;
  delete from public.feed_likes where user_id = p_uid;
  delete from public.friendships where requester_id = p_uid or addressee_id = p_uid;
  delete from public.feed_posts where user_id = p_uid;

  -- Özel fotoğraflar: satılmamış ilanlar silinir; satılanların aslı, önizlemesi
  -- ve açıklaması temizlenir, durum 'removed' olur. Satın alma kayıtları mali
  -- fazda (erase_financial_records) temizlenir; alıcının koleksiyonunda içerik
  -- "kullanılamıyor" olarak görünür.
  delete from public.private_photos ph
   where ph.seller_id = p_uid
     and ph.status in ('active', 'withdrawn')
     and not exists (
       select 1 from public.private_photo_purchases pu where pu.photo_id = ph.id
     );
  update public.private_photos
     set status = 'removed',
         removed_at = coalesce(removed_at, now()),
         removal_reason = coalesce(removal_reason, 'account_erased'),
         original_key = '',
         preview_url = '',
         caption = null,
         updated_at = now()
   where seller_id = p_uid;

  -- Sosyal ve kişisel kayıtlar
  delete from public.blocks where blocker_id = p_uid or blocked_id = p_uid;
  delete from public.reports where reporter_id = p_uid or reported_user_id = p_uid;
  delete from public.profile_views where viewer_id = p_uid or viewed_id = p_uid;
  delete from public.notifications where user_id = p_uid or actor_id = p_uid;
  delete from public.invites where inviter_id = p_uid or invitee_id = p_uid;
  delete from public.invite_codes where user_id = p_uid;
  delete from public.user_presence where user_id = p_uid;
  delete from public.user_devices where user_id = p_uid;
  delete from public.user_activity_days where user_id = p_uid;
  delete from public.task_notifications where user_id = p_uid;
  delete from public.finance_notifications where user_id = p_uid;
  delete from public.user_avatar_frames where user_id = p_uid;
  delete from public.support_ticket_messages where author_id = p_uid;
  delete from public.support_tickets where user_id = p_uid;
  delete from public.kyc_documents where user_id = p_uid;
  delete from public.kyc_verifications where user_id = p_uid;

  -- Yöneticinin sonradan istediği kimlik/banka beyanları da kişisel veridir.
  -- user_info_submissions değiştirilemez tetiğiyle korunur; tetik silmeye yalnız
  -- imha modunda (app.erasure = on ve postgres/supabase_admin) izin verir, bu
  -- yüzden işlem açıkça o bayrakla sarılır. Böylece "kullanıcı ne beyan etti"
  -- kanıtı hesapla birlikte yok olur, ama talep/hareket geçmişte denetim
  -- kaydında (admin_audit_log) kalmaya devam eder.
  perform set_config('app.erasure', 'on', true);
  delete from public.user_info_submissions where user_id = p_uid;
  delete from public.admin_info_requests where user_id = p_uid;
  perform set_config('app.erasure', 'off', true);
  delete from public.age_verifications where user_id = p_uid;
  delete from public.admin_members where user_id = p_uid;

  -- Ekran görüntüsü denemeleri: kullanıcının kendi satırları silinir; başka
  -- kullanıcıların bu hesabı hedef alan kayıtlarındaki hedef bağı koparılır.
  delete from public.screenshot_attempts where user_id = p_uid;
  update public.screenshot_attempts
     set target_user_id = null,
         target_username = null
   where target_user_id = p_uid;

  -- Push ve haftalık servet üyeliği
  delete from public.push_queue where user_id = p_uid;
  delete from public.push_devices where user_id = p_uid;
  delete from public.push_preferences where user_id = p_uid;
  delete from public.weekly_wealth_membership where user_id = p_uid;

  -- Arşivdeki satır toplamı koruyarak anonimleştirilir (sıralama bozulmaz).
  update public.weekly_wealth_archives a
     set entries = (
       select jsonb_agg(
                case
                  when e.value ->> 'user_id' = p_uid::text then
                    (e.value - 'user_id' - 'avatar_url')
                    || jsonb_build_object('username', 'Silinmiş kullanıcı')
                  else e.value
                end
                order by e.ordinality)
       from jsonb_array_elements(a.entries) with ordinality as e(value, ordinality)
     )
   where exists (
     select 1
       from jsonb_array_elements(a.entries) as x(value)
      where x.value ->> 'user_id' = p_uid::text
   );

  -- Çığıran tarafın call_charge bağları kesilir ki Faz B o kaydı silebilsin;
  -- çağrı satırının kendisi karşı tarafın geçmişi için kalır.
  update public.calls
     set call_charge_id = null
   where (caller_id = p_uid or callee_id = p_uid)
     and call_charge_id is not null;

  update public.calls
     set status = 'cancelled',
         end_reason = coalesce(end_reason, 'unavailable'),
         ended_at = coalesce(ended_at, now())
   where status in ('ringing', 'accepted')
     and (caller_id = p_uid or callee_id = p_uid);

  -- Profil tombstone: kimlik alanları temizlenir, satır karşı tarafın akışını
  -- çökertmemek için var kalır. username_lower GENERATED kolondur, username
  -- değişince kendisi yeniden üretilir (elle yazmak 428C9 verir).
  -- discoverable kapanır ki arama/keşfet tombstone'u hiç geri getirmesin.
  update public.profiles
     set username = 'deleted_' || left(replace(p_uid::text, '-', ''), 10),
         first_name = null,
         last_name = null,
         bio = null,
         gender = null,
         avatar_url = null,
         avatar_key = null,
         country_code = null,
         equipped_frame_id = null,
         discoverable = false,
         updated_at = now()
   where id = p_uid;

  -- Doğum tarihi, rol, konum: tamamen silinir.
  delete from public.profiles_private where user_id = p_uid;

  -- Oturumlar, yenileme tokenları (user_id burada text), ikinci faktorler.
  delete from auth.sessions where user_id = p_uid;
  delete from auth.refresh_tokens where user_id = p_uid::text;
  delete from auth.mfa_factors where user_id = p_uid;
  delete from auth.one_time_tokens where user_id = p_uid;

  update auth.identities
     set provider_id = p_uid::text,
         identity_data = jsonb_build_object('sub', p_uid::text),
         updated_at = now()
   where user_id = p_uid;

  -- E-posta boşaltılır: aynı adres yeniden kullanılabilir, kabuk anonim kalır.
  -- auth.users'ta email_confirm yok; doğrulama alanları *_confirmed_at
  -- şeklinde ve confirmed_at bunlardan türetilen GENERATED kolondur.
  -- deleted_at GoTrue'nun kendi işareti: admin kullanıcı listesi bu satırı
  -- düşürür, yani kabuk panelde de görünmez olur.
  update auth.users
     set email = 'deleted+' || replace(p_uid::text, '-', '') || '@deleted.invalid',
         phone = null,
         encrypted_password = '',
         email_confirmed_at = null,
         phone_confirmed_at = null,
         invited_at = null,
         confirmation_token = '',
         confirmation_sent_at = null,
         recovery_token = '',
         recovery_sent_at = null,
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_sent_at = null,
         email_change_confirm_status = 0,
         phone_change = '',
         phone_change_token = '',
         phone_change_sent_at = null,
         reauthentication_token = '',
         reauthentication_sent_at = null,
         last_sign_in_at = null,
         raw_user_meta_data = '{}'::jsonb,
         raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                             - 'role' - 'provider_role',
         is_sso_user = false,
         deleted_at = now(),
         banned_until = now() + interval '100 years',
         updated_at = now()
   where id = p_uid;

  return jsonb_build_object(
    'feed_posts_deleted', v_posts,
    'feed_comments_deleted', v_comments,
    'notifications_deleted', v_notifications,
    'friends_removed', v_friends,
    'messages_kept', v_messages,
    'private_photos_processed', v_private_photos,
    'screenshot_attempts_deleted', v_screenshot_attempts,
    'info_requests_deleted', v_info_requests,
    'info_submissions_deleted', v_info_submissions,
    'actor', p_actor
  );
end;
$$;

revoke all on function public.erase_personal_data(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_personal_data(uuid, text) to service_role;


commit;
