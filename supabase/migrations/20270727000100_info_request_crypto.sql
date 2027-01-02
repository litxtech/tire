-- -----------------------------------------------------------------------------
-- Kripto ödeme adresi talebi (info_request_kind = 'crypto')
--
-- Admin panelinden seçilen kripto (USDT/USDC) ve ağ (TRON/ETH/Polygon) için
-- kullanıcıdan yalnızca "ödeme adresi" istenir. Talep tek tek ya da kitle
-- halinde (tümü / kadınlar / erkekler) açılabilir. Kullanıcı ekranına kart
-- düşer; bildirime tekrar dokunduğunda /info-requests?request=<id> ile ilgili
-- talep formu kendiliğinden açılır.
--
-- Canlı tanımlar (Management API) esas alınarak yeniden oluşturulur; mevcut
-- identity/bank davranışı birebir korunur.
--
-- Ürün kararları:
--   * crypto talebinde tek alan vardır: crypto_address (zorunlu).
--   * Adres biçimi sunucuda is_valid_crypto_address ile doğrulanır (ağ/adres
--     uyuşmazlığı, boş/yakılmış adresler reddedilir).
--   * Ödeme adresi kullanıcının "kendi bilgilerim" defterine kaydedilmez.
--   * Adres listede/detayda crypto_address_mask (ilk6…son6) ile maskelenir.
--   * Kitle: tüm uygun hesaplar / discovery_gender = female (female+trans_woman)
--     / discovery_gender = male (male+trans_man); veya seçilen kullanıcılar.
--   * Aynı kullanıcıya aynı türden bekleyen ikinci talep açılmaz (atlanır).
-- -----------------------------------------------------------------------------

begin;

-- 1) Tür + kolonlar -----------------------------------------------------------

alter type public.info_request_kind add value if not exists 'crypto';

alter table public.admin_info_requests
  add column if not exists crypto_asset text,
  add column if not exists crypto_network text;

alter table public.admin_info_requests
  drop constraint if exists admin_info_requests_crypto_asset_check;
alter table public.admin_info_requests
  add constraint admin_info_requests_crypto_asset_check
  check (crypto_asset is null or crypto_asset in ('usdt', 'usdc'));

alter table public.admin_info_requests
  drop constraint if exists admin_info_requests_crypto_network_check;
alter table public.admin_info_requests
  add constraint admin_info_requests_crypto_network_check
  check (crypto_network is null or crypto_network in ('tron', 'ethereum', 'polygon'));

alter table public.admin_info_requests
  drop constraint if exists admin_info_requests_crypto_shape_check;
alter table public.admin_info_requests
  add constraint admin_info_requests_crypto_shape_check
  check (
    (kind::text = 'crypto' and crypto_asset is not null and crypto_network is not null)
    or (kind::text <> 'crypto' and crypto_asset is null and crypto_network is null)
  );

-- 2) Katalog: crypto türü + crypto_address alanı ------------------------------

create or replace function public.info_request_builtin_catalog()
returns jsonb
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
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
    ),
    'crypto', jsonb_build_array(
      jsonb_build_object('key', 'crypto_address', 'group', 'crypto', 'required', true,
        'label_tr', 'Ödeme adresi', 'label_en', 'Payout address', 'max_length', 120,
        'hint_tr', 'Yöneticinin istediği ağa ait adresi yapıştır.',
        'hint_en', 'Paste your address on the network the team asked for.')
    )
  );
$function$;

create or replace function public.info_request_field_catalog()
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  with kinds(kind) as (
    values ('identity'::text), ('bank'), ('crypto')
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
$function$;

create or replace function public.info_request_group_labels()
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  with defaults(group_key, label_tr, label_en, sort_order) as (
    values
      ('identity', 'Kimlik', 'Identity', 10),
      ('contact', 'İletişim ve Adres', 'Contact and address', 20),
      ('account', 'Banka Hesabı', 'Bank account', 30),
      ('crypto', 'Ödeme adresi', 'Payout address', 35),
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
$function$;

create or replace function public.admin_list_info_fields(p_kind text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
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
    from (values ('identity'::text), ('bank'), ('crypto')) k(kind)
    cross join lateral jsonb_array_elements(
      public.info_request_builtin_catalog() -> k.kind
    ) e(value)
  ),
  catalog_rows(kind, ord, field, id, updated_at, enabled) as (
    select k.kind, f.ord, f.value, d.id, d.updated_at, true
    from (values ('identity'::text), ('bank'), ('crypto')) k(kind)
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
$function$;

create or replace function public.admin_upsert_info_field(
  p_kind text, p_key text, p_label_tr text, p_label_en text,
  p_group_key text default null, p_field_type text default 'text',
  p_required boolean default false, p_max_length integer default null,
  p_pattern text default null, p_uppercase boolean default false,
  p_options jsonb default '[]'::jsonb, p_hint_tr text default null,
  p_hint_en text default null, p_sort_order integer default null,
  p_enabled boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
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
    when 'crypto' then 'crypto'::public.info_request_kind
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
$function$;

create or replace function public.admin_set_info_field_enabled(
  p_kind text, p_key text, p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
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
    when 'crypto' then 'crypto'::public.info_request_kind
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
$function$;

create or replace function public.admin_delete_info_field(p_kind text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_kind public.info_request_kind;
  v_key text := lower(btrim(coalesce(p_key, '')));
  v_deleted integer := 0;
begin
  perform public.admin_require('users.info_requests.fields');

  v_kind := case lower(btrim(coalesce(p_kind, '')))
    when 'identity' then 'identity'::public.info_request_kind
    when 'bank' then 'bank'::public.info_request_kind
    when 'crypto' then 'crypto'::public.info_request_kind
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
$function$;

-- 3) Maskeleme: crypto_address -> ilk6…son6 ----------------------------------

create or replace function public.admin_mask_info_value(p_key text, p_value text)
returns text
language sql
immutable
as $function$
  select case
    when p_value is null or p_value = '' then p_value
    when p_key in ('iban') and char_length(p_value) > 8
      then left(p_value, 4) || ' •••• ' || right(p_value, 4)
    when p_key = 'crypto_address'
      then public.crypto_address_mask(p_value)
    when p_key in ('national_id', 'id_number', 'id_series', 'account_number', 'tax_id')
      and char_length(p_value) > 4
      then '••••' || right(p_value, 4)
    else p_value
  end;
$function$;

-- 4) Satır dışa aktarımları ---------------------------------------------------

create or replace function public.admin_info_request_public_row(p public.admin_info_requests)
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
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
    'crypto_asset', p.crypto_asset,
    'crypto_network', p.crypto_network,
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
$function$;

create or replace function public.my_info_requests()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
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
        'crypto_asset', r.crypto_asset,
        'crypto_network', r.crypto_network,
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
$function$;

-- 5) Kullanıcı bildirimi: derin bağlantı doğrudan ilgili talebi açar ---------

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
set search_path to 'public', 'pg_temp'
as $function$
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

  -- Bildirime dokununca /info-requests ekranı ilgili talebin formunu açar.
  -- (identity + belge isteyen talepler KYC ekranına gider.)
  v_link := case
    when p_request.kind::text = 'identity' and p_request.require_documents and not exists (
      select 1 from jsonb_array_elements(coalesce(p_request.field_catalog, '[]'::jsonb)) f
      where coalesce(nullif(f.value ->> 'field_type', ''), 'text') = 'image'
    ) then '/earnings/kyc'
    else '/info-requests?request=' || p_request.id::text
  end;
  v_dedupe := 'info_request:' || p_event || ':' || p_request.id::text
    || ':' || coalesce(p_request.revision, 1)::text;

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
      'revision', coalesce(p_request.revision, 1),
      'title', v_title,
      'body', v_body,
      'deep_link', v_link,
      'dedupe_key', v_dedupe
    ) || coalesce(p_extra, '{}'::jsonb)
  );

  if public.notifications_enabled(p_request.user_id, 'system') and exists (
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
          'request_id', p_request.id::text,
          'revision', coalesce(p_request.revision, 1)
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$function$;

-- Tekil ve toplu oluşturmanın ortak "talep açıldı" bildirimi.
create or replace function public.info_request_notify_created(
  p_request public.admin_info_requests,
  p_username text
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_network_label text;
begin
  if p_request.kind::text = 'crypto' then
    v_network_label := case p_request.crypto_network
      when 'tron' then 'TRON (TRC-20)'
      when 'ethereum' then 'Ethereum (ERC-20)'
      when 'polygon' then 'Polygon'
      else coalesce(p_request.crypto_network, '')
    end;
    perform public.info_request_notify_user(
      p_request, 'created',
      'Ödeme adresi talebi',
      'Payout address requested',
      '@' || coalesce(p_username, 'Sigo') || ' için ' || upper(coalesce(p_request.crypto_asset, ''))
        || ' (' || v_network_label || ') ödeme adresi isteniyor. Dokun ve adresi gir.',
      'A ' || upper(coalesce(p_request.crypto_asset, '')) || ' (' || v_network_label
        || ') payout address is requested for @' || coalesce(p_username, 'your account')
        || '. Tap to enter the address.'
    );
  elsif p_request.kind::text = 'bank' then
    perform public.info_request_notify_user(
      p_request, 'created',
      'Banka bilgisi talebi',
      'Bank details requested',
      '@' || coalesce(p_username, 'Sigo') || ' hesabı için banka bilgisi isteniyor. '
        || 'Dokun, alanları doldur ve gönder.',
      'Bank details are requested for @' || coalesce(p_username, 'your account') || '. '
        || 'Tap to review the fields and submit them.'
    );
  elsif coalesce(p_request.require_documents, false) then
    perform public.info_request_notify_user(
      p_request, 'created',
      'Kimlik doğrulaması gerekiyor',
      'Identity verification needed',
      'Bilgilerini ve kimlik belgelerini tamamlaman isteniyor. Dokun ve devam et.',
      'You are asked to complete your identity details and documents. Tap to continue.',
      jsonb_build_object('documents_required', true)
    );
  else
    perform public.info_request_notify_user(
      p_request, 'created',
      'Kimlik bilgisi talebi',
      'Identity information requested',
      '@' || coalesce(p_username, 'Sigo') || ' için kimlik bilgisi girmen isteniyor. '
        || 'Dokun, alanları doldur ve gönder.',
      'Identity information is requested from your account. '
        || 'Tap to review the fields and submit them.'
    );
  end if;
end;
$function$;

-- 6) Beyan gönderimi: crypto_address doğrulaması + deftere yazılmaz ----------

create or replace function public.submit_info_request_response(p_request_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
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
  v_is_crypto boolean;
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

  v_is_crypto := v_request.kind::text = 'crypto';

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
    if v_is_crypto and lower(v_key) = 'crypto_address' then
      -- Adres tek parça olmalı: araya giren boşluk/satır sonu temizlenir.
      v_val := regexp_replace(coalesce(p_answers ->> v_key, ''), '\s+', '', 'g');
    elsif coalesce((v_field.value ->> 'uppercase')::boolean, false) then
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

    -- kripto ödeme adresi: talep edilen varlık + ağ ile birebir uyuşmalı
    if v_is_crypto and lower(v_key) = 'crypto_address'
       and not public.is_valid_crypto_address(v_request.crypto_asset, v_request.crypto_network, v_val) then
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
  -- Kripto ödeme adresi ve hassas alanlar deftere kaydedilmez.
  select coalesce(jsonb_object_agg(kv.key, kv.value), '{}'::jsonb)
    into v_prefill
  from jsonb_each_text(v_clean) kv
  where jsonb_typeof(v_clean -> kv.key) = 'string'
    and kv.key not in ('national_id', 'iban', 'crypto_address');

  if (select count(*) from jsonb_object_keys(v_prefill)) > 0 then
    insert into public.user_info_defaults (user_id, saved_values, updated_at)
    values (v_uid, v_prefill, now())
    on conflict (user_id) do update
       set saved_values = user_info_defaults.saved_values || excluded.saved_values,
           updated_at = now();
  end if;

  perform public.notify_admins_queue_event(
    case when v_request.kind::text = 'bank' then 'info_request_bank_submitted'
         when v_request.kind::text = 'crypto' then 'info_request_crypto_submitted'
         else 'info_request_identity_submitted' end,
    'users.info_requests.view',
    case when v_request.kind::text = 'bank' then 'Banka bilgisi geldi'
         when v_request.kind::text = 'crypto' then 'Ödeme adresi geldi'
         else 'Kimlik bilgisi geldi' end,
    case when v_request.kind::text = 'bank' then 'Bank details submitted'
         when v_request.kind::text = 'crypto' then 'Payout address submitted'
         else 'Identity details submitted' end,
    '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'Kullanıcı')
      || ' · ' || jsonb_array_length(v_request.requested_fields)::text || ' alan gönderdi'
      || case when v_request.kind::text = 'crypto' and v_request.crypto_asset is not null
              then ' (' || upper(v_request.crypto_asset) || ')' else '' end
      || case when v_revision > 1 then ' (revizyon ' || v_revision::text || ')' else '' end || '.',
    '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'user')
      || ' · submitted ' || jsonb_array_length(v_request.requested_fields)::text
      || case when v_request.kind::text = 'crypto' and v_request.crypto_asset is not null
              then ' (' || upper(v_request.crypto_asset) || ')' else '' end
      || case when v_revision > 1 then ' fields (revision ' || v_revision::text || ')' else ' fields.' end,
    '/admin/users/' || v_uid::text,
    'info_request',
    v_request.id,
    v_uid,
    jsonb_build_object('kind', v_request.kind::text, 'revision', v_revision,
                       'crypto_asset', v_request.crypto_asset,
                       'crypto_network', v_request.crypto_network)
  );

  return jsonb_build_object(
    'id', v_request.id,
    'status', v_request.status::text,
    'submitted_at', v_request.submitted_at,
    'revision', v_revision,
    'submitted_count', (select count(*)::int from jsonb_object_keys(v_clean))
  );
end;
$function$;

-- 7) Tekil talep oluşturma: crypto varlık/ağ parametreleri -------------------

drop function if exists public.admin_create_info_request(
  uuid, text, jsonb, text, integer, boolean
);

create or replace function public.admin_create_info_request(
  p_user_id uuid,
  p_kind text,
  p_fields jsonb,
  p_message text default null,
  p_due_days integer default null,
  p_require_documents boolean default false,
  p_crypto_asset text default null,
  p_crypto_network text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_kind public.info_request_kind;
  v_check jsonb;
  v_fields jsonb;
  v_catalog jsonb;
  v_asset text := nullif(lower(btrim(coalesce(p_crypto_asset, ''))), '');
  v_network text := nullif(lower(btrim(coalesce(p_crypto_network, ''))), '');
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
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
    when 'crypto' then 'crypto'::public.info_request_kind
    else null
  end;
  if v_kind is null then
    raise exception 'invalid_request_kind';
  end if;

  if v_message is not null and char_length(v_message) > 600 then
    raise exception 'message_too_long';
  end if;

  if v_kind = 'crypto' then
    if v_asset is null or v_asset not in ('usdt', 'usdc') then
      raise exception 'invalid_crypto_asset';
    end if;
    if v_network is null or v_network not in ('tron', 'ethereum', 'polygon') then
      raise exception 'invalid_crypto_network';
    end if;
    -- Kripto talebinde tek alan vardır: ödeme adresi.
    p_fields := jsonb_build_array('crypto_address');
    p_require_documents := false;
  else
    v_asset := null;
    v_network := null;
    if v_kind = 'bank' then
      p_require_documents := false;
    end if;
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
  v_catalog := v_check -> 'resolved';

  -- Aynı kullanıcıya aynı türden açık ikinci talep açılamaz.
  if exists (
    select 1 from public.admin_info_requests r
    where r.user_id = p_user_id and r.kind = v_kind and r.status = 'pending'
  ) then
    raise exception 'request_already_pending';
  end if;

  insert into public.admin_info_requests (
    user_id, kind, requested_fields, field_catalog, message,
    require_documents, requested_by, due_at, crypto_asset, crypto_network
  )
  values (
    p_user_id, v_kind, v_fields, v_catalog, v_message,
    coalesce(p_require_documents, false), v_uid,
    case when p_due_days is not null and p_due_days between 1 and 365
         then now() + make_interval(days => p_due_days) else null end,
    v_asset, v_network
  )
  returning * into v_request;

  select pr.username into v_username from public.profiles pr where pr.id = p_user_id;
  perform public.info_request_notify_created(v_request, v_username);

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
      'due_at', v_request.due_at,
      'crypto_asset', v_request.crypto_asset,
      'crypto_network', v_request.crypto_network
    ),
    v_request.message
  );

  return public.admin_info_request_public_row(v_request);
end;
$function$;

revoke all on function public.admin_create_info_request(
  uuid, text, jsonb, text, integer, boolean, text, text
) from public, anon;
grant execute on function public.admin_create_info_request(
  uuid, text, jsonb, text, integer, boolean, text, text
) to authenticated;

-- 8) Hedef kitle: sayaç + kullanıcı arama -------------------------------------

create or replace function public.admin_info_request_audience_counts()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_result jsonb;
begin
  perform public.admin_require('users.info_requests.manage');

  with eligible as (
    select public.discovery_gender(p.gender) as group_gender
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where pp.status = 'active'
      and pp.onboarding_completed
      and not exists (select 1 from public.sellers s where s.user_id = p.id)
      and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
      and not public.account_is_agency_identity(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and not public.account_is_agency_personal_subaccount(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
  )
  select jsonb_build_object(
    'total', count(*),
    'female', count(*) filter (where e.group_gender = 'female'),
    'male', count(*) filter (where e.group_gender = 'male')
  )
  into v_result
  from eligible e;

  return coalesce(v_result, jsonb_build_object('total', 0, 'female', 0, 'male', 0));
end;
$function$;

create or replace function public.admin_info_request_target_search(
  p_search text,
  p_limit integer default 10
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_q text := regexp_replace(lower(btrim(coalesce(p_search, ''))), '^@+', '');
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 20);
  v_result jsonb;
begin
  perform public.admin_require('users.info_requests.manage');

  if char_length(v_q) < 2 then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', x.user_id,
    'username', x.username,
    'first_name', x.first_name,
    'last_name', x.last_name,
    'avatar_url', x.avatar_url,
    'country_code', x.country_code,
    'gender', x.gender,
    'gender_group', x.gender_group,
    'pending', x.pending
  ) order by x.rank, x.username, x.user_id), '[]'::jsonb)
  into v_result
  from (
    select
      p.id as user_id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code,
      p.gender,
      public.discovery_gender(p.gender) as gender_group,
      exists (
        select 1 from public.admin_info_requests r
        where r.user_id = p.id and r.kind::text = 'crypto' and r.status = 'pending'
      ) as pending,
      case
        when lower(coalesce(p.username, '')) = v_q then 0
        when lower(coalesce(p.username, '')) like v_q || '%' then 1
        when lower(coalesce(p.username, '')) like '%' || v_q || '%' then 2
        when lower(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) like '%' || v_q || '%' then 3
        else 4
      end as rank
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where pp.status = 'active'
      and pp.onboarding_completed
      and not exists (select 1 from public.sellers s where s.user_id = p.id)
      and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
      and not public.account_is_agency_identity(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and not public.account_is_agency_personal_subaccount(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and (
        lower(coalesce(p.username, '')) like '%' || v_q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || v_q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || v_q || '%'
        or lower(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) like '%' || v_q || '%'
      )
    order by rank, coalesce(p.username, ''), p.id
    limit v_limit
  ) x;

  return coalesce(v_result, '[]'::jsonb);
end;
$function$;

-- 9) Toplu talep: tümü / kadınlar / erkekler / seçilen kullanıcılar ----------

create or replace function public.admin_create_info_request_bulk(
  p_kind text,
  p_fields jsonb default null,
  p_message text default null,
  p_due_days integer default null,
  p_require_documents boolean default false,
  p_crypto_asset text default null,
  p_crypto_network text default null,
  p_audience text default 'all',
  p_gender text default 'all',
  p_user_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_kind public.info_request_kind;
  v_kind_text text;
  v_check jsonb;
  v_fields jsonb;
  v_catalog jsonb;
  v_asset text := nullif(lower(btrim(coalesce(p_crypto_asset, ''))), '');
  v_network text := nullif(lower(btrim(coalesce(p_crypto_network, ''))), '');
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
  v_audience text := coalesce(nullif(lower(btrim(coalesce(p_audience, ''))), ''), 'all');
  v_gender text := coalesce(nullif(lower(btrim(coalesce(p_gender, ''))), ''), 'all');
  v_selected uuid[];
  v_requested_count integer := 0;
  v_total integer := 0;
  v_created integer := 0;
  v_skipped_pending integer := 0;
  v_skipped_missing integer := 0;
  v_due_at timestamptz;
  v_rec record;
  v_req public.admin_info_requests;
begin
  perform public.admin_require('users.info_requests.manage');

  v_kind_text := lower(btrim(coalesce(p_kind, '')));
  v_kind := case v_kind_text
    when 'identity' then 'identity'::public.info_request_kind
    when 'bank' then 'bank'::public.info_request_kind
    when 'crypto' then 'crypto'::public.info_request_kind
    else null
  end;
  if v_kind is null then
    raise exception 'invalid_request_kind';
  end if;

  if v_message is not null and char_length(v_message) > 600 then
    raise exception 'message_too_long';
  end if;

  if v_kind_text = 'crypto' then
    if v_asset is null or v_asset not in ('usdt', 'usdc') then
      raise exception 'invalid_crypto_asset';
    end if;
    if v_network is null or v_network not in ('tron', 'ethereum', 'polygon') then
      raise exception 'invalid_crypto_network';
    end if;
    p_fields := jsonb_build_array('crypto_address');
    p_require_documents := false;
  else
    v_asset := null;
    v_network := null;
    if v_kind_text = 'bank' then
      p_require_documents := false;
    end if;
  end if;

  v_check := public.info_request_validate_fields(v_kind_text, p_fields);
  if not (v_check ->> 'valid')::boolean then
    raise exception 'invalid_request_fields'
      using detail = (v_check -> 'unknown')::text;
  end if;
  v_fields := coalesce((
    select jsonb_agg(f ->> 'key') from jsonb_array_elements(v_check -> 'resolved') f
  ), '[]'::jsonb);
  if jsonb_array_length(v_fields) = 0 then
    raise exception 'no_fields_selected';
  end if;
  if jsonb_array_length(v_fields) > 24 then
    raise exception 'too_many_fields';
  end if;
  v_catalog := v_check -> 'resolved';

  if v_audience not in ('all', 'selected') then
    raise exception 'invalid_audience';
  end if;
  if v_gender not in ('all', 'female', 'male') then
    raise exception 'invalid_gender';
  end if;

  v_due_at := case when p_due_days is not null and p_due_days between 1 and 365
                   then now() + make_interval(days => p_due_days) else null end;

  if v_audience = 'selected' then
    select coalesce(array_agg(distinct x), '{}'::uuid[])
      into v_selected
      from unnest(coalesce(p_user_ids, '{}'::uuid[])) as x
     where x is not null;
    v_requested_count := coalesce(cardinality(v_selected), 0);
    if v_requested_count = 0 then
      raise exception 'no_recipients';
    end if;
    if v_requested_count > 5000 then
      raise exception 'too_many_recipients';
    end if;

    select count(*) into v_total
    from public.profiles p
    where p.id = any(v_selected);
    v_skipped_missing := v_requested_count - v_total;
  else
    select count(*) into v_total
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where pp.status = 'active'
      and pp.onboarding_completed
      and not exists (select 1 from public.sellers s where s.user_id = p.id)
      and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
      and not public.account_is_agency_identity(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and not public.account_is_agency_personal_subaccount(
        p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
      )
      and (v_gender = 'all' or public.discovery_gender(p.gender) = v_gender);
  end if;

  if v_total = 0 then
    raise exception 'no_recipients';
  end if;
  if v_total > 5000 then
    raise exception 'too_many_recipients';
  end if;

  for v_rec in
    select p.id as user_id, p.username
    from public.profiles p
    where (
      case when v_audience = 'selected' then
        p.id = any(v_selected)
      else
        exists (
          select 1 from public.profiles_private pp
          where pp.user_id = p.id and pp.status = 'active' and pp.onboarding_completed
        )
        and not exists (select 1 from public.sellers s where s.user_id = p.id)
        and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
        and not public.account_is_agency_identity(
          p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
        )
        and not public.account_is_agency_personal_subaccount(
          p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
        )
        and (v_gender = 'all' or public.discovery_gender(p.gender) = v_gender)
      end
    )
    order by p.id
  loop
    if exists (
      select 1 from public.admin_info_requests r
      where r.user_id = v_rec.user_id and r.kind = v_kind and r.status = 'pending'
    ) then
      v_skipped_pending := v_skipped_pending + 1;
      continue;
    end if;

    insert into public.admin_info_requests (
      user_id, kind, requested_fields, field_catalog, message,
      require_documents, requested_by, due_at, crypto_asset, crypto_network
    )
    values (
      v_rec.user_id, v_kind, v_fields, v_catalog, v_message,
      coalesce(p_require_documents, false), v_uid, v_due_at, v_asset, v_network
    )
    returning * into v_req;

    perform public.info_request_notify_created(v_req, v_rec.username);
    v_created := v_created + 1;
  end loop;

  perform public.admin_log(
    'info_request_bulk_created',
    'admin_info_requests',
    null,
    null,
    jsonb_build_object(
      'kind', v_kind_text,
      'fields', v_fields,
      'crypto_asset', v_asset,
      'crypto_network', v_network,
      'audience', v_audience,
      'gender', v_gender,
      'total', v_total,
      'created', v_created,
      'skipped_pending', v_skipped_pending,
      'skipped_missing', v_skipped_missing
    ),
    v_message
  );

  return jsonb_build_object(
    'ok', true,
    'created', v_created,
    'skipped_pending', v_skipped_pending,
    'skipped_missing', v_skipped_missing,
    'eligible', v_total - v_skipped_pending,
    'total', v_total
  );
end;
$function$;

-- 10) Yetkiler -----------------------------------------------------------------

revoke all on function public.info_request_notify_created(public.admin_info_requests, text)
  from public, anon, authenticated;

revoke all on function public.admin_info_request_audience_counts() from public, anon;
grant execute on function public.admin_info_request_audience_counts() to authenticated;

revoke all on function public.admin_info_request_target_search(text, integer) from public, anon;
grant execute on function public.admin_info_request_target_search(text, integer) to authenticated;

revoke all on function public.admin_create_info_request_bulk(
  text, jsonb, text, integer, boolean, text, text, text, text, uuid[]
) from public, anon;
grant execute on function public.admin_create_info_request_bulk(
  text, jsonb, text, integer, boolean, text, text, text, text, uuid[]
) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270727000100', 'info_request_crypto')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
