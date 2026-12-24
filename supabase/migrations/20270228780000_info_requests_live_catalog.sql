-- =============================================================================
-- Bilgi talepleri v2 — bölüm 1: CANLI ALAN KATALOĞU
-- =============================================================================
--
-- 20270228561000_admin_info_requests.sql alan listelerini koda gömmüştü; yeni
-- bir alan istemek yeni sürüm yayınlamak demekti. Bu göç kataloğu iki kata ayırır:
--
--   * public.info_request_builtin_catalog()  → koddaki sabit liste (yedek taban)
--   * public.info_request_field_defs         → yöneticinin canlı eklediği/düzenlediği
--     alanlar, public.info_request_field_groups → canlı bölüm (sekme) etiketleri
--
-- info_request_field_catalog() artık ikisini birleştirir: aynı anahtalı satır
-- Built-in'i ezer (etiket, zorunluluk, tür), enabled=false satırı built-in'i
-- listeden düşürür, yeni anahtar sıranın sonuna eklenir. Yönetici panelde yeni
-- alan veya yeni bölüm açtığında kullanıcı formu o alanı anında görür; sürüm
-- yayınlamak gerekmez.
--
-- Yeni alan türleri (istemci doğru bileşeni buradan çizer):
--   text      → tek satır
--   multiline → adres gibi rahat yazılan çok satırlı editör
--   date      → YYYY-MM-DD
--   country   → ISO 3166 iki harf; CountryPicker ile seçilir, countries tablosu doğrular
--   bank      → ülke bazlı banka çekmecesi; listede yoksa "Diğer" + serbest yazım
--   select    → options dizisinden tek seçim
--   image     → info-request-docs kovasına yüklenen belge/görsel (dizi değeri)

begin;

-- ---------------------------------------------------------------------------
-- 1) Yetki
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description) values
  ('users.info_requests.fields', 'Bilgi talebi alan ve bölüm kataloğunu canlı yönetme (yeni alan ekleme, düzenleme, kapatma)')
on conflict (permission) do update set description = excluded.description;

insert into public.admin_role_permissions (role, permission) values
  ('admin', 'users.info_requests.fields'),
  ('finance', 'users.info_requests.fields')
on conflict (role, permission) do nothing;

-- Destek rolü kişisel veri kataloğunu değiştiremez.
delete from public.admin_role_permissions
where role = 'support' and permission = 'users.info_requests.fields';

-- ---------------------------------------------------------------------------
-- 2) Sabit taban kataloğu (eski göçteki listeye ek yeni türler ve anahtarlar)
-- ---------------------------------------------------------------------------

create or replace function public.info_request_builtin_catalog()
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
        'label_tr', 'Belge Türü', 'label_en', 'Document type', 'max_length', 40,
        'field_type', 'select', 'options',
        jsonb_build_array('TC Kimlik Kartı', 'Pasaport', 'Sürücü Belgesi', 'Oturma İzni', 'Diğer')),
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
        'label_tr', 'Adres', 'label_en', 'Address', 'field_type', 'multiline', 'max_length', 400,
        'hint_tr', 'Sokak, mahalle ve daireyi alt alta yazabilirsin.',
        'hint_en', 'You may write street, neighbourhood and flat on separate lines.'),
      jsonb_build_object('key', 'district', 'group', 'contact', 'required', false,
        'label_tr', 'İlçe / Mahalle', 'label_en', 'District / neighbourhood', 'max_length', 120),
      jsonb_build_object('key', 'city', 'group', 'contact', 'required', false,
        'label_tr', 'Şehir', 'label_en', 'City', 'max_length', 80),
      jsonb_build_object('key', 'postal_code', 'group', 'contact', 'required', false,
        'label_tr', 'Posta Kodu', 'label_en', 'Postal code', 'max_length', 12,
        'pattern', '^[A-Za-z0-9 .-]{3,12}$'),
      jsonb_build_object('key', 'country', 'group', 'contact', 'required', false,
        'label_tr', 'Ülke', 'label_en', 'Country', 'field_type', 'country', 'max_length', 2),
      jsonb_build_object('key', 'phone', 'group', 'contact', 'required', false,
        'label_tr', 'Telefon', 'label_en', 'Phone', 'max_length', 32,
        'pattern', '^[0-9+ -]{7,32}$'),
      jsonb_build_object('key', 'email', 'group', 'contact', 'required', false,
        'label_tr', 'E-posta', 'label_en', 'Email', 'max_length', 160,
        'pattern', '^[^@ ]+@[^@ ]+\.[A-Za-z]{2,}$'),
      jsonb_build_object('key', 'whatsapp_number', 'group', 'contact', 'required', false,
        'label_tr', 'WhatsApp Numarası', 'label_en', 'WhatsApp number', 'max_length', 32,
        'pattern', '^\+?[0-9 ()-]{7,32}$',
        'hint_tr', 'Ülke kodu ile yaz (örn. +90 5xx xxx xx xx).',
        'hint_en', 'Include the country code (e.g. +90 5xx xxx xx xx).'),
      jsonb_build_object('key', 'telegram_username', 'group', 'contact', 'required', false,
        'label_tr', 'Telegram Kullanıcı Adı', 'label_en', 'Telegram username', 'max_length', 32,
        'pattern', '^@?[A-Za-z][A-Za-z0-9_]{4,31}$',
        'hint_tr', '@ işareti olmadan da olur (örn. sigo).',
        'hint_en', 'With or without @ (e.g. sigo).'),
      jsonb_build_object('key', 'id_document_photo', 'group', 'documents', 'required', false,
        'label_tr', 'Kimlik Belgesi Fotoğrafı', 'label_en', 'ID document photo',
        'field_type', 'image', 'max_length', 6,
        'hint_tr', 'Ön ve arka yüzü ayrı ayrı ekleyebilirsin.',
        'hint_en', 'Add the front and the back side separately.'),
      jsonb_build_object('key', 'selfie_photo', 'group', 'documents', 'required', false,
        'label_tr', 'Kendi Fotoğrafın', 'label_en', 'Selfie photo',
        'field_type', 'image', 'max_length', 3),
      jsonb_build_object('key', 'address_proof_photo', 'group', 'documents', 'required', false,
        'label_tr', 'Adres Belgesi', 'label_en', 'Address proof',
        'field_type', 'image', 'max_length', 3,
        'hint_tr', 'Fatura, ikametgâh gibi adresini gösteren bir belge.',
        'hint_en', 'A document that shows your address, such as a utility bill.')
    ),
    'bank', jsonb_build_array(
      jsonb_build_object('key', 'account_holder', 'group', 'account', 'required', true,
        'label_tr', 'Hesap Sahibi', 'label_en', 'Account holder', 'max_length', 120),
      jsonb_build_object('key', 'bank_country', 'group', 'account', 'required', true,
        'label_tr', 'Banka Ülkesi', 'label_en', 'Bank country',
        'field_type', 'country', 'max_length', 2,
        'hint_tr', 'Ülkeyi seçince banka listesi o ülkeye göre açılır.',
        'hint_en', 'Once you pick the country, the bank list follows it.'),
      jsonb_build_object('key', 'bank_name', 'group', 'account', 'required', true,
        'label_tr', 'Banka Adı', 'label_en', 'Bank name',
        'field_type', 'bank', 'max_length', 120,
        'hint_tr', 'Listede yoksa "Diğer banka"yı seç ve adını yaz.',
        'hint_en', 'If your bank is missing choose "Other" and type its name.'),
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
      jsonb_build_object('key', 'bank_address', 'group', 'account', 'required', false,
        'label_tr', 'Banka Adresi', 'label_en', 'Bank address',
        'field_type', 'multiline', 'max_length', 300),
      jsonb_build_object('key', 'currency', 'group', 'account', 'required', false,
        'label_tr', 'Hesap Para Birimi', 'label_en', 'Account currency', 'max_length', 3,
        'pattern', '^[A-Z]{3}$', 'uppercase', true),
      jsonb_build_object('key', 'account_type', 'group', 'account', 'required', false,
        'label_tr', 'Hesap Türü', 'label_en', 'Account type', 'max_length', 40,
        'field_type', 'select', 'options',
        jsonb_build_array('Bireysel', 'Kurumsal', 'Sabit Mevduat', 'Katılım', 'Diğer')),
      jsonb_build_object('key', 'payment_proof_photo', 'group', 'documents', 'required', false,
        'label_tr', 'Hesap / IBAN Belgesi', 'label_en', 'Account / IBAN proof',
        'field_type', 'image', 'max_length', 4,
        'hint_tr', 'IBAN''ını gösteren banka ekran görüntüsü veya dekont.',
        'hint_en', 'A bank screenshot or statement that shows your IBAN.'),
      jsonb_build_object('key', 'tax_id', 'group', 'tax', 'required', false,
        'label_tr', 'Vergi / Kimlik No', 'label_en', 'Tax / ID number', 'max_length', 32),
      jsonb_build_object('key', 'tax_office', 'group', 'tax', 'required', false,
        'label_tr', 'Vergi Dairesi', 'label_en', 'Tax office', 'max_length', 120),
      jsonb_build_object('key', 'national_id', 'group', 'tax', 'required', false,
        'label_tr', 'Kimlik / Ülke Numarası', 'label_en', 'National ID', 'max_length', 32),
      jsonb_build_object('key', 'address', 'group', 'contact', 'required', false,
        'label_tr', 'Adres', 'label_en', 'Address', 'field_type', 'multiline', 'max_length', 400),
      jsonb_build_object('key', 'city', 'group', 'contact', 'required', false,
        'label_tr', 'Şehir', 'label_en', 'City', 'max_length', 80),
      jsonb_build_object('key', 'country', 'group', 'contact', 'required', false,
        'label_tr', 'Ülke', 'label_en', 'Country', 'field_type', 'country', 'max_length', 2),
      jsonb_build_object('key', 'phone', 'group', 'contact', 'required', false,
        'label_tr', 'Telefon', 'label_en', 'Phone', 'max_length', 32,
        'pattern', '^[0-9+ -]{7,32}$'),
      jsonb_build_object('key', 'email', 'group', 'contact', 'required', false,
        'label_tr', 'E-posta', 'label_en', 'Email', 'max_length', 160,
        'pattern', '^[^@ ]+@[^@ ]+\.[A-Za-z]{2,}$'),
      jsonb_build_object('key', 'whatsapp_number', 'group', 'contact', 'required', false,
        'label_tr', 'WhatsApp Numarası', 'label_en', 'WhatsApp number', 'max_length', 32,
        'pattern', '^\+?[0-9 ()-]{7,32}$'),
      jsonb_build_object('key', 'telegram_username', 'group', 'contact', 'required', false,
        'label_tr', 'Telegram Kullanıcı Adı', 'label_en', 'Telegram username', 'max_length', 32,
        'pattern', '^@?[A-Za-z][A-Za-z0-9_]{4,31}$')
    )
  );
$$;

revoke all on function public.info_request_builtin_catalog() from public, anon;
grant execute on function public.info_request_builtin_catalog() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Canlı katalog tabloları
-- ---------------------------------------------------------------------------

create table if not exists public.info_request_field_groups (
  group_key text primary key
    constraint info_request_group_key_fmt check (group_key ~ '^[a-z][a-z0-9_]{1,31}$'),
  label_tr text not null
    constraint info_request_group_label_tr_len check (char_length(label_tr) between 1 and 60),
  label_en text not null
    constraint info_request_group_label_en_len check (char_length(label_en) between 1 and 60),
  sort_order integer not null default 100,
  enabled boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.info_request_field_defs (
  id uuid primary key default gen_random_uuid(),
  kind public.info_request_kind not null,
  field_key text not null
    constraint info_request_field_key_fmt check (field_key ~ '^[a-z][a-z0-9_]{1,47}$'),
  group_key text not null default 'custom'
    constraint info_request_field_group_fmt check (group_key ~ '^[a-z][a-z0-9_]{1,31}$'),
  label_tr text not null
    constraint info_request_field_label_tr_len check (char_length(label_tr) between 1 and 90),
  label_en text not null
    constraint info_request_field_label_en_len check (char_length(label_en) between 1 and 90),
  field_type text not null default 'text'
    constraint info_request_field_defs_type check (
      field_type in ('text', 'multiline', 'date', 'country', 'bank', 'select', 'image')
    ),
  required boolean not null default false,
  max_length integer constraint info_request_field_defs_max_len
    check (max_length is null or max_length between 1 and 2000),
  pattern text constraint info_request_field_defs_pattern_len check (pattern is null or char_length(pattern) <= 200),
  uppercase boolean not null default false,
  options jsonb not null default '[]'::jsonb
    constraint info_request_field_defs_options_array check (jsonb_typeof(options) = 'array'),
  hint_tr text constraint info_request_field_defs_hint_tr_len check (hint_tr is null or char_length(hint_tr) <= 240),
  hint_en text constraint info_request_field_defs_hint_en_len check (hint_en is null or char_length(hint_en) <= 240),
  sort_order integer not null default 100,
  enabled boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint info_request_field_defs_unique unique (kind, field_key)
);

create index if not exists info_request_field_defs_kind_idx
  on public.info_request_field_defs (kind, enabled, sort_order);

alter table public.info_request_field_groups enable row level security;
alter table public.info_request_field_defs enable row level security;

revoke all on public.info_request_field_groups from public, anon, authenticated;
revoke all on public.info_request_field_defs from public, anon, authenticated;

-- Katalog okuma fonksiyonları security definer olduğu için authenticated'in
-- doğrudan tablo erişimi yoktur; istemci yalnız RPC'leri çağırır.
drop policy if exists info_request_catalog_read on public.info_request_field_defs;
create policy info_request_catalog_read
  on public.info_request_field_defs for select to authenticated
  using (public.admin_has_permission('users.info_requests.view'));

drop policy if exists info_request_group_read on public.info_request_field_groups;
create policy info_request_group_read
  on public.info_request_field_groups for select to authenticated
  using (public.admin_has_permission('users.info_requests.view'));

-- ---------------------------------------------------------------------------
-- 4) Birleşik katalog
-- ---------------------------------------------------------------------------

create or replace function public.info_request_field_def_json(d public.info_request_field_defs)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'key', lower(d.field_key),
    'group', lower(d.group_key),
    'required', d.required,
    'label_tr', d.label_tr,
    'label_en', d.label_en,
    'field_type', case when nullif(btrim(coalesce(d.field_type, '')), '') = 'text'
                       then null else d.field_type end,
    'max_length', d.max_length,
    'pattern', nullif(coalesce(d.pattern, ''), ''),
    'uppercase', case when d.uppercase then true else null end,
    'options', case
      when d.field_type = 'select' and jsonb_array_length(nullif(d.options, '[]'::jsonb)) > 0
        then d.options else null end,
    'hint_tr', nullif(coalesce(d.hint_tr, ''), ''),
    'hint_en', nullif(coalesce(d.hint_en, ''), ''),
    'live', true
  ));
$$;

revoke all on function public.info_request_field_def_json(public.info_request_field_defs)
  from public, anon;
grant execute on function public.info_request_field_def_json(public.info_request_field_defs)
  to authenticated;

-- Built-in liste + canlı satırlar. Canlı satır aynı anahtarı ezermiş gibi
-- görünür: override → yerinde değişir, disable → kaybolur, yeni → sona eklenir.
create or replace function public.info_request_field_catalog()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with kinds(kind) as (
    values ('identity'::text), ('bank')
  ),
  live as (
    select d.kind::text as kind,
           lower(d.field_key) as field_key,
           d.sort_order,
           d.enabled,
           public.info_request_field_def_json(d) as field
    from public.info_request_field_defs d
  ),
  base as (
    select k.kind, e.ord, e.value as field, lower(e.value ->> 'key') as field_key
    from kinds k
    cross join lateral jsonb_array_elements(
      public.info_request_builtin_catalog() -> k.kind
    ) with ordinality as e(value, ord)
  ),
  merged as (
    -- built-in satırları: kapalıysa düşer, açıksa canlı satır ezer
    select b.kind, b.ord, coalesce(l.field, b.field) as field
    from base b
    left join live l on l.kind = b.kind and l.field_key = b.field_key and l.enabled
    where not exists (
      select 1 from live x
      where x.kind = b.kind and x.field_key = b.field_key and not x.enabled
    )
    union all
    -- yalnız canlı olan yeni alanlar
    select l.kind, 1000 + l.sort_order, l.field
    from live l
    where l.enabled
      and not exists (select 1 from base b where b.kind = l.kind and b.field_key = l.field_key)
  )
  select jsonb_object_agg(
    k.kind,
    coalesce((
      select jsonb_agg(m.field order by m.ord, (m.field ->> 'key'))
      from merged m where m.kind = k.kind
    ), '[]'::jsonb)
  )
  from kinds k;
$$;

revoke all on function public.info_request_field_catalog() from public, anon;
grant execute on function public.info_request_field_catalog() to authenticated;

-- Bölüm (sekme) etiketleri: varsayılanlar + canlı eklenenler.
create or replace function public.info_request_group_labels()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with defaults(group_key, label_tr, label_en, sort_order) as (
    values
      ('identity', 'Kimlik', 'Identity', 10),
      ('contact', 'İletişim ve Adres', 'Contact and address', 20),
      ('account', 'Banka Hesabı', 'Bank account', 30),
      ('tax', 'Vergi', 'Tax', 40),
      ('documents', 'Belgeler ve Görseller', 'Documents and photos', 50),
      ('custom', 'Diğer Bilgiler', 'Other information', 90)
  ),
  live as (
    select lower(g.group_key) as group_key, g.label_tr, g.label_en, g.sort_order, g.enabled
    from public.info_request_field_groups g
  ),
  merged as (
    select d.group_key, d.sort_order,
           case when l.enabled then l.label_tr else d.label_tr end as label_tr,
           case when l.enabled then l.label_en else d.label_en end as label_en
    from defaults d
    left join live l on l.group_key = d.group_key
    where not exists (select 1 from live x where x.group_key = d.group_key and not x.enabled)
    union all
    select l.group_key, l.sort_order, l.label_tr, l.label_en
    from live l
    where l.enabled
      and not exists (select 1 from defaults d where d.group_key = l.group_key)
  )
  select coalesce(
    jsonb_object_agg(
      m.group_key,
      jsonb_build_object('tr', m.label_tr, 'en', m.label_en, 'sort', m.sort_order)
    ),
    '{}'::jsonb
  )
  from merged m;
$$;

revoke all on function public.info_request_group_labels() from public, anon;
grant execute on function public.info_request_group_labels() to authenticated;

-- Seçim/ülke/tür kurallarını tek yerde doğrular: {ok, reason}.
create or replace function public.info_request_field_rules(
  p_field jsonb
)
returns jsonb
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_type text := coalesce(nullif(btrim(p_field ->> 'field_type'), ''), 'text');
  v_key text := lower(btrim(coalesce(p_field ->> 'key', '')));
  v_options jsonb := coalesce(p_field -> 'options', '[]'::jsonb);
  v_count integer := 0;
begin
  if v_key !~ '^[a-z][a-z0-9_]{1,47}$' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_field_key');
  end if;
  if v_type not in ('text', 'multiline', 'date', 'country', 'bank', 'select', 'image') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_field_type');
  end if;
  if p_field ? 'pattern' and coalesce(nullif(p_field ->> 'pattern', ''), '') <> '' then
    begin
      perform ('' ~ (p_field ->> 'pattern'));
    exception when others then
      return jsonb_build_object('ok', false, 'reason', 'invalid_pattern');
    end;
  end if;
  if v_type = 'select' then
    select count(*) into v_count from jsonb_array_elements_text(v_options) o;
    if v_count = 0 or v_count > 40 then
      return jsonb_build_object('ok', false, 'reason', 'select_needs_options');
    end if;
  end if;
  if v_type = 'image'
     and coalesce((p_field ->> 'max_length')::int, 1) > 6 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_images');
  end if;
  return jsonb_build_object('ok', true, 'reason', null);
end;
$$;

revoke all on function public.info_request_field_rules(jsonb) from public, anon;
grant execute on function public.info_request_field_rules(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Yönetici: canlı katalog yönetimi
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_info_fields(
  p_kind text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_kind text := nullif(lower(btrim(coalesce(p_kind, ''))), '');
  v_rows jsonb;
begin
  perform public.admin_require('users.info_requests.view');

  -- Satırlar birleşik kataloğun kendisinden okunur: yönetici panelinde görünen
  -- liste, kullanıcının formunda çizilecek listeyle birebir aynı olsun.
  -- Kapalı canlı satırlar katalogda görünmez, ona rağmen listelenir ki yönetici
  -- kapattığı built-in alanı tekrar açabilsin.
  with builtin_keys(kind, field_key) as (
    select k.kind, lower(e.value ->> 'key')
    from (values ('identity'::text), ('bank')) k(kind)
    cross join lateral jsonb_array_elements(
      public.info_request_builtin_catalog() -> k.kind
    ) e(value)
  ),
  catalog_rows(kind, ord, field, id, updated_at, enabled) as (
    select k.kind, f.ord, f.value, d.id, d.updated_at, true
    from (values ('identity'::text), ('bank')) k(kind)
    cross join lateral jsonb_array_elements(
      public.info_request_field_catalog() -> k.kind
    ) with ordinality as f(value, ord)
    left join public.info_request_field_defs d
      on d.kind::text = k.kind and lower(d.field_key) = lower(f.value ->> 'key')
    where (v_kind is null or k.kind = v_kind)

    union all

    select d.kind::text, 5000 + d.sort_order,
           public.info_request_field_def_json(d), d.id, d.updated_at, false
    from public.info_request_field_defs d
    where not d.enabled
      and (v_kind is null or d.kind::text = v_kind)
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'kind', r.kind,
        'key', r.field ->> 'key',
        'group', coalesce(nullif(r.field ->> 'group', ''), 'custom'),
        'label_tr', r.field ->> 'label_tr',
        'label_en', r.field ->> 'label_en',
        'field_type', coalesce(nullif(r.field ->> 'field_type', ''), 'text'),
        'required', coalesce((r.field ->> 'required')::boolean, false),
        'max_length', nullif(r.field ->> 'max_length', '')::int,
        'pattern', nullif(r.field ->> 'pattern', ''),
        'uppercase', coalesce((r.field ->> 'uppercase')::boolean, false),
        'options', coalesce(r.field -> 'options', '[]'::jsonb),
        'hint_tr', nullif(r.field ->> 'hint_tr', ''),
        'hint_en', nullif(r.field ->> 'hint_en', ''),
        'sort_order', r.ord,
        'enabled', r.enabled,
        'origin', case when r.id is null then 'builtin' else 'live' end,
        'overrides_builtin', exists (
          select 1 from builtin_keys b
          where b.kind = r.kind and b.field_key = lower(r.field ->> 'key')
        ),
        'id', r.id,
        'updated_at', r.updated_at,
        'field', r.field
      ) order by r.kind, r.ord, (r.field ->> 'key')
    ),
    '[]'::jsonb
  )
  into v_rows
  from catalog_rows r;

  return jsonb_build_object(
    'rows', coalesce(v_rows, '[]'::jsonb),
    'groups', public.info_request_group_labels(),
    'builtin', public.info_request_builtin_catalog(),
    'can_manage', public.admin_has_permission('users.info_requests.fields')
  );
end;
$$;

revoke all on function public.admin_list_info_fields(text) from public, anon;
grant execute on function public.admin_list_info_fields(text) to authenticated;

create or replace function public.admin_upsert_info_field(
  p_kind text,
  p_key text,
  p_label_tr text,
  p_label_en text,
  p_group_key text default null,
  p_field_type text default 'text',
  p_required boolean default false,
  p_max_length integer default null,
  p_pattern text default null,
  p_uppercase boolean default false,
  p_options jsonb default '[]'::jsonb,
  p_hint_tr text default null,
  p_hint_en text default null,
  p_sort_order integer default null,
  p_enabled boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_kind public.info_request_kind;
  v_key text := lower(btrim(coalesce(p_key, '')));
  v_group text := lower(btrim(coalesce(nullif(p_group_key, ''), 'custom')));
  v_type text := lower(btrim(coalesce(nullif(p_field_type, ''), 'text')));
  v_label_tr text := btrim(coalesce(p_label_tr, ''));
  v_label_en text := btrim(coalesce(p_label_en, ''));
  v_row public.info_request_field_defs;
  v_check jsonb;
begin
  perform public.admin_require('users.info_requests.fields');

  v_kind := case lower(btrim(coalesce(p_kind, '')))
    when 'identity' then 'identity'::public.info_request_kind
    when 'bank' then 'bank'::public.info_request_kind
    else null
  end;
  if v_kind is null then
    raise exception 'invalid_request_kind';
  end if;
  if v_label_tr = '' or v_label_en = '' then
    raise exception 'labels_required';
  end if;
  if char_length(v_label_tr) > 90 or char_length(v_label_en) > 90 then
    raise exception 'label_too_long';
  end if;
  if v_group !~ '^[a-z][a-z0-9_]{1,31}$' then
    raise exception 'invalid_group_key';
  end if;

  v_check := public.info_request_field_rules(jsonb_build_object(
    'key', v_key, 'field_type', v_type, 'pattern', nullif(coalesce(p_pattern, ''), ''),
    'options', case when jsonb_typeof(p_options) = 'array' then p_options else '[]'::jsonb end,
    'max_length', p_max_length
  ));
  if not (v_check ->> 'ok')::boolean then
    raise exception 'invalid_field_definition: %', (v_check ->> 'reason');
  end if;

  -- Zorunlu alan anahtarı boş bırakılamaz: kullanıcı formu anahtarla çizilir.
  insert into public.info_request_field_defs (
    kind, field_key, group_key, label_tr, label_en, field_type, required,
    max_length, pattern, uppercase, options, hint_tr, hint_en, sort_order,
    enabled, created_by
  )
  values (
    v_kind, v_key, v_group, v_label_tr, v_label_en, v_type,
    coalesce(p_required, false),
    case when v_type = 'image' then coalesce(p_max_length, 3)
         else coalesce(p_max_length, case v_type when 'date' then 10
                                                 when 'country' then 2
                                                 when 'bank' then 120
                                                 when 'multiline' then 400
                                                 else 300 end) end,
    nullif(coalesce(p_pattern, ''), ''), coalesce(p_uppercase, false),
    case when jsonb_typeof(p_options) = 'array' then p_options else '[]'::jsonb end,
    nullif(btrim(coalesce(p_hint_tr, '')), ''), nullif(btrim(coalesce(p_hint_en, '')), ''),
    coalesce(p_sort_order, 100), coalesce(p_enabled, true), v_uid
  )
  on conflict (kind, field_key) do update
     set group_key = excluded.group_key,
         label_tr = excluded.label_tr,
         label_en = excluded.label_en,
         field_type = excluded.field_type,
         required = excluded.required,
         max_length = excluded.max_length,
         pattern = excluded.pattern,
         uppercase = excluded.uppercase,
         options = excluded.options,
         hint_tr = excluded.hint_tr,
         hint_en = excluded.hint_en,
         sort_order = excluded.sort_order,
         enabled = excluded.enabled,
         updated_at = now()
  returning * into v_row;

  -- Canlı bölüm ilk kez kullanılıyorsa etiketini de hazırla; yönetici sonra
  -- görüntüleri düzeltebilir.
  insert into public.info_request_field_groups (group_key, label_tr, label_en, created_by)
  values (v_group, v_group, v_group, v_uid)
  on conflict (group_key) do nothing;

  perform public.admin_log(
    'info_field_updated', 'info_request_field_defs', v_row.id::text, null,
    jsonb_build_object('kind', v_row.kind::text, 'key', v_row.field_key,
                       'field_type', v_row.field_type, 'enabled', v_row.enabled),
    null
  );

  return jsonb_build_object(
    'id', v_row.id, 'kind', v_row.kind::text, 'key', v_row.field_key,
    'group', v_row.group_key, 'field_type', v_row.field_type,
    'enabled', v_row.enabled, 'status', 'saved'
  );
end;
$$;

revoke all on function public.admin_upsert_info_field(
  text, text, text, text, text, text, boolean, integer, text, boolean, jsonb, text, text, integer, boolean
) from public, anon;
grant execute on function public.admin_upsert_info_field(
  text, text, text, text, text, text, boolean, integer, text, boolean, jsonb, text, text, integer, boolean
) to authenticated;

-- Satırı kapatmak built-in alanı listeden düşürür, silmek canlı alışa dokunmaz.
create or replace function public.admin_set_info_field_enabled(
  p_kind text,
  p_key text,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_kind public.info_request_kind;
  v_key text := lower(btrim(coalesce(p_key, '')));
  v_row public.info_request_field_defs;
begin
  perform public.admin_require('users.info_requests.fields');

  v_kind := case lower(btrim(coalesce(p_kind, '')))
    when 'identity' then 'identity'::public.info_request_kind
    when 'bank' then 'bank'::public.info_request_kind
    else null
  end;
  if v_kind is null or v_key = '' then
    raise exception 'invalid_request_kind';
  end if;

  -- Önce mevcut canlı satır çevrilir: yöneticinin eklediği alan da buradan kapanır.
  update public.info_request_field_defs
     set enabled = coalesce(p_enabled, false), updated_at = now()
   where kind = v_kind and lower(field_key) = v_key
   returning * into v_row;

  if not found then
    -- Built-in alan ilk kez kapatılıyor: etiketleri kopyalanıp canlı satır açılır,
    -- böylece kataloğun geri kalanı (sıra, ipucu, şıklar) bozulmadan kalır.
    insert into public.info_request_field_defs (
      kind, field_key, group_key, label_tr, label_en, field_type, max_length,
      pattern, uppercase, options, hint_tr, hint_en, sort_order, enabled, created_by
    )
    select v_kind, v_key,
           coalesce(nullif(lower(b.field ->> 'group'), ''), 'custom'),
           coalesce(nullif(b.field ->> 'label_tr', ''), v_key),
           coalesce(nullif(b.field ->> 'label_en', ''), v_key),
           coalesce(nullif(b.field ->> 'field_type', ''), 'text'),
           nullif(b.field ->> 'max_length', '')::int,
           nullif(b.field ->> 'pattern', ''),
           coalesce((b.field ->> 'uppercase')::boolean, false),
           coalesce(b.field -> 'options', '[]'::jsonb),
           nullif(b.field ->> 'hint_tr', ''), nullif(b.field ->> 'hint_en', ''),
           100, coalesce(p_enabled, false), v_uid
    from (
      select e.value as field
      from jsonb_array_elements(public.info_request_builtin_catalog() -> v_kind::text) e(value)
      where lower(e.value ->> 'key') = v_key
    ) b
    on conflict (kind, field_key) do update
       set enabled = excluded.enabled, updated_at = now();

    select * into v_row from public.info_request_field_defs
     where kind = v_kind and lower(field_key) = v_key;
    if not found then
      raise exception 'field_not_in_catalog';
    end if;
  end if;

  perform public.admin_log(
    'info_field_toggled', 'info_request_field_defs', v_row.id::text, null,
    jsonb_build_object('kind', v_row.kind::text, 'key', v_row.field_key, 'enabled', v_row.enabled),
    null
  );

  return jsonb_build_object('kind', v_row.kind::text, 'key', v_row.field_key,
                            'enabled', v_row.enabled, 'status', 'saved');
end;
$$;

revoke all on function public.admin_set_info_field_enabled(text, text, boolean) from public, anon;
grant execute on function public.admin_set_info_field_enabled(text, text, boolean) to authenticated;

create or replace function public.admin_delete_info_field(p_kind text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_kind public.info_request_kind;
  v_key text := lower(btrim(coalesce(p_key, '')));
  v_deleted integer := 0;
begin
  perform public.admin_require('users.info_requests.fields');

  v_kind := case lower(btrim(coalesce(p_kind, '')))
    when 'identity' then 'identity'::public.info_request_kind
    when 'bank' then 'bank'::public.info_request_kind
    else null
  end;
  if v_kind is null or v_key = '' then
    raise exception 'invalid_request_kind';
  end if;
  -- Talep kayıtları anahtarla bağlı; silinen alanın eski beyanları okunabilir
  -- kalsın diye canlı satırı kapat, kalıcı silmeyi engelle.
  if exists (
    select 1 from public.admin_info_requests r
    where r.kind = v_kind and r.requested_fields ? v_key
  ) then
    raise exception 'field_in_use';
  end if;

  delete from public.info_request_field_defs
   where kind = v_kind and lower(field_key) = v_key;
  get diagnostics v_deleted = row_count;

  perform public.admin_log(
    'info_field_deleted', 'info_request_field_defs', v_key, null,
    jsonb_build_object('kind', v_kind::text, 'key', v_key, 'deleted', v_deleted),
    null
  );

  return jsonb_build_object('kind', v_kind::text, 'key', v_key, 'deleted', v_deleted);
end;
$$;

revoke all on function public.admin_delete_info_field(text, text) from public, anon;
grant execute on function public.admin_delete_info_field(text, text) to authenticated;

create or replace function public.admin_upsert_info_group(
  p_group_key text,
  p_label_tr text,
  p_label_en text,
  p_sort_order integer default null,
  p_enabled boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_key text := lower(btrim(coalesce(p_group_key, '')));
  v_tr text := btrim(coalesce(p_label_tr, ''));
  v_en text := btrim(coalesce(p_label_en, ''));
  v_row public.info_request_field_groups;
begin
  perform public.admin_require('users.info_requests.fields');

  if v_key !~ '^[a-z][a-z0-9_]{1,31}$' then
    raise exception 'invalid_group_key';
  end if;
  if v_tr = '' or v_en = '' then
    raise exception 'labels_required';
  end if;
  if char_length(v_tr) > 60 or char_length(v_en) > 60 then
    raise exception 'label_too_long';
  end if;

  insert into public.info_request_field_groups (
    group_key, label_tr, label_en, sort_order, enabled, created_by
  )
  values (v_key, v_tr, v_en, coalesce(p_sort_order, 100), coalesce(p_enabled, true), v_uid)
  on conflict (group_key) do update
     set label_tr = excluded.label_tr,
         label_en = excluded.label_en,
         sort_order = excluded.sort_order,
         enabled = excluded.enabled,
         updated_at = now()
  returning * into v_row;

  perform public.admin_log(
    'info_group_updated', 'info_request_field_groups', v_row.group_key, null,
    jsonb_build_object('group_key', v_row.group_key, 'enabled', v_row.enabled),
    null
  );

  return jsonb_build_object('group_key', v_row.group_key, 'label_tr', v_row.label_tr,
                            'label_en', v_row.label_en, 'enabled', v_row.enabled,
                            'status', 'saved');
end;
$$;

revoke all on function public.admin_upsert_info_group(text, text, text, integer, boolean)
  from public, anon;
grant execute on function public.admin_upsert_info_group(text, text, text, integer, boolean)
  to authenticated;

commit;
