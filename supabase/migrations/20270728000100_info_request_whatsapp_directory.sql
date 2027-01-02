-- =============================================================================
-- WhatsApp numarası talebi + yönetici iletişim rehberi (kripto + WhatsApp)
-- =============================================================================
--
-- 1) Bilgi talebi türlerine 'whatsapp' eklenir. Talep yalnızca yerleşik
--    whatsapp_number alanını ister; kullanıcı ülke koduyla numarasını girer.
-- 2) Sunucu numarayı normalize eder (+ / 00 öneki, 8-15 hane), deftere
--    (user_info_defaults) yazmaz ve gönderimde yöneticilere bildirim üretir.
-- 3) Yönetici iletişim rehberi RPC'si (admin_info_contact_directory) yalnızca
--    users.info_requests.manage yetkisiyle, kullanıcı başına tür başına en son
--    gönderilen WhatsApp numarası ve kripto adresini ham olarak döner; her
--    çağrı denetim kaydına yazılır. Böylece panelde rehber kartlarından tek
--    dokunuşla WhatsApp açılır veya değer kopyalanır.
-- 4) Gönderim bildirimlerinde kripto ve WhatsApp için derin bağlantı doğrudan
--    rehber sekmesine gider: /admin/info-requests?tab=directory&request=<id>.
--
-- Not: ALTER TYPE ... ADD VALUE aynı işlem içinde kullanılmadığından yeni tür
-- fonksiyon içlerinde metin karşılaştırmasıyla ele alınır; cast yalnızca
-- çalışma anında yapılır.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Tür + yardımcılar
-- ---------------------------------------------------------------------------
alter type public.info_request_kind add value if not exists 'whatsapp';

create or replace function public.normalize_whatsapp_number(p_raw text)
returns text
language plpgsql
immutable
set search_path = public, pg_temp
as $function$
declare
  v text := btrim(coalesce(p_raw, ''));
  v_digits text;
begin
  if v = '' then
    return null;
  end if;
  -- Yalnızca telefon yazımında kullanılan karakterler kabul edilir.
  if v ~ '[^0-9+() .\-]' then
    return null;
  end if;
  v := regexp_replace(v, '[^0-9+]', '', 'g');
  if left(v, 2) = '00' then
    v := '+' || substr(v, 3);
  end if;
  if left(v, 1) = '+' then
    if substr(v, 2) ~ '\+' then
      return null;
    end if;
    v_digits := substr(v, 2);
  else
    if v ~ '\+' then
      return null;
    end if;
    v_digits := v;
  end if;
  if v_digits !~ '^[0-9]{8,15}$' then
    return null;
  end if;
  return case when left(v, 1) = '+' then '+' || v_digits else v_digits end;
end;
$function$;

revoke all on function public.normalize_whatsapp_number(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Yerleşik katalog + alan kataloğu + bölüm etiketleri
-- ---------------------------------------------------------------------------

-- Eski gövdeyi koruyup whatsapp türünü ekleyen ince sarmalayıcı.
alter function public.info_request_builtin_catalog() rename to info_request_builtin_catalog_pre_whatsapp;

create or replace function public.info_request_builtin_catalog()
returns jsonb
language sql
immutable
set search_path = 'public', 'pg_temp'
as $function$
  select public.info_request_builtin_catalog_pre_whatsapp() || jsonb_build_object(
    'whatsapp', jsonb_build_array(
      jsonb_build_object(
        'key', 'whatsapp_number',
        'group', 'whatsapp',
        'required', true,
        'label_tr', 'WhatsApp numarası',
        'label_en', 'WhatsApp number',
        'max_length', 24,
        'hint_tr', 'Ülke koduyla birlikte yaz (ör. +90 5xx xxx xx xx).',
        'hint_en', 'Include the country code (e.g. +90 5xx xxx xx xx).'
      )
    )
  );
$function$;

alter function public.info_request_group_labels() rename to info_request_group_labels_pre_whatsapp;

create or replace function public.info_request_group_labels()
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  select case
    when g ? 'whatsapp' then g
    else g || jsonb_build_object(
      'whatsapp',
      jsonb_build_object('tr', 'WhatsApp numarası', 'en', 'WhatsApp number', 'sort', 36)
    )
  end
  from (select public.info_request_group_labels_pre_whatsapp() as g) x;
$function$;

create or replace function public.info_request_field_catalog()
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  with kinds(kind) as (
    values ('identity'::text), ('bank'), ('crypto'), ('whatsapp')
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
    select b.kind, b.ord, coalesce(l.field, b.field) as field
    from base b
    left join live l on l.kind = b.kind and l.field_key = b.field_key and l.enabled
    where not exists (
      select 1 from live x
      where x.kind = b.kind and x.field_key = b.field_key and not x.enabled
    )
    union all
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

revoke all on function public.info_request_field_catalog() from public, anon;
grant execute on function public.info_request_field_catalog() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Alan yönetimi: admin_list_info_fields + upsert/toggle/delete
-- ---------------------------------------------------------------------------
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

  with builtin_keys(kind, field_key) as (
    select k.kind, lower(e.value ->> 'key')
    from (values ('identity'::text), ('bank'), ('crypto'), ('whatsapp')) k(kind)
    cross join lateral jsonb_array_elements(
      public.info_request_builtin_catalog() -> k.kind
    ) e(value)
  ),
  catalog_rows(kind, ord, field, id, updated_at, enabled) as (
    select k.kind, f.ord, f.value, d.id, d.updated_at, true
    from (values ('identity'::text), ('bank'), ('crypto'), ('whatsapp')) k(kind)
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
    when 'whatsapp' then 'whatsapp'::public.info_request_kind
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

  -- Yerleşik grupların etiketleri koddaki varsayılandan gelir; canlı tabloya
  -- ham anahtar adıyla satır yazıp ("crypto" / "whatsapp") etiketi bozmayalım.
  insert into public.info_request_field_groups (group_key, label_tr, label_en, created_by)
  select v_group, v_group, v_group, v_uid
  where v_group not in ('identity', 'contact', 'account', 'crypto', 'tax', 'documents', 'custom', 'whatsapp')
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
    when 'whatsapp' then 'whatsapp'::public.info_request_kind
    else null
  end;
  if v_kind is null or v_key = '' then
    raise exception 'invalid_request_kind';
  end if;

  update public.info_request_field_defs
     set enabled = coalesce(p_enabled, false), updated_at = now()
   where kind = v_kind and lower(field_key) = v_key
   returning * into v_row;

  if not found then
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
    when 'whatsapp' then 'whatsapp'::public.info_request_kind
    else null
  end;
  if v_kind is null or v_key = '' then
    raise exception 'invalid_request_kind';
  end if;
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

-- ---------------------------------------------------------------------------
-- 4) Maskeleme: whatsapp_number -> ilk5…son2 + bildirim madde metni
-- ---------------------------------------------------------------------------
create or replace function public.admin_mask_info_value(p_key text, p_value text)
returns text
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select case
    when p_value is null or p_value = '' then p_value
    when p_key = 'whatsapp_number' and char_length(p_value) > 6
      then left(p_value, 5) || ' ••• ' || right(p_value, 2)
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
  elsif p_request.kind::text = 'whatsapp' then
    perform public.info_request_notify_user(
      p_request, 'created',
      'WhatsApp numarası talebi',
      'WhatsApp number requested',
      '@' || coalesce(p_username, 'Sigo') || ' için WhatsApp numarası isteniyor. '
        || 'Dokun ve ülke koduyla numaranı gir.',
      'A WhatsApp number is requested for @' || coalesce(p_username, 'your account')
        || '. Tap to enter your number with the country code.'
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

-- ---------------------------------------------------------------------------
-- 5) Beyan gönderimi: whatsapp_number normalizasyonu + rehber derin bağlantısı
-- ---------------------------------------------------------------------------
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
  v_is_whatsapp boolean;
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
  v_is_whatsapp := v_request.kind::text = 'whatsapp';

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
    if v_is_whatsapp and lower(v_key) = 'whatsapp_number' then
      v_val := btrim(coalesce(p_answers ->> v_key, ''));
      if v_val <> '' then
        v_val := public.normalize_whatsapp_number(v_val);
        if v_val is null then
          v_bad_keys := array_append(v_bad_keys, v_key);
          continue;
        end if;
      end if;
    elsif v_is_crypto and lower(v_key) = 'crypto_address' then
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
    if v_field.value ? 'pattern' and not (v_is_whatsapp and lower(v_key) = 'whatsapp_number')
       and v_val !~ (v_field.value ->> 'pattern') then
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
  -- Kripto adresi, WhatsApp numarası ve hassas alanlar deftere kaydedilmez.
  select coalesce(jsonb_object_agg(kv.key, kv.value), '{}'::jsonb)
    into v_prefill
  from jsonb_each_text(v_clean) kv
  where jsonb_typeof(v_clean -> kv.key) = 'string'
    and kv.key not in ('national_id', 'iban', 'crypto_address', 'whatsapp_number');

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
         when v_request.kind::text = 'whatsapp' then 'info_request_whatsapp_submitted'
         else 'info_request_identity_submitted' end,
    case when v_request.kind::text in ('crypto', 'whatsapp')
         then 'users.info_requests.manage'
         else 'users.info_requests.view' end,
    case when v_request.kind::text = 'bank' then 'Banka bilgisi geldi'
         when v_request.kind::text = 'crypto' then 'Ödeme adresi geldi'
         when v_request.kind::text = 'whatsapp' then 'WhatsApp numarası geldi'
         else 'Kimlik bilgisi geldi' end,
    case when v_request.kind::text = 'bank' then 'Bank details submitted'
         when v_request.kind::text = 'crypto' then 'Payout address submitted'
         when v_request.kind::text = 'whatsapp' then 'WhatsApp number submitted'
         else 'Identity details submitted' end,
    case when v_request.kind::text = 'whatsapp' then
           '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'Kullanıcı')
             || ' · WhatsApp numarası gönderdi'
         else
           '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'Kullanıcı')
             || ' · ' || jsonb_array_length(v_request.requested_fields)::text || ' alan gönderdi'
             || case when v_request.kind::text = 'crypto' and v_request.crypto_asset is not null
                     then ' (' || upper(v_request.crypto_asset) || ')' else '' end
         end
      || case when v_revision > 1 then ' (revizyon ' || v_revision::text || ')' else '' end || '.',
    case when v_request.kind::text = 'whatsapp' then
           '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'user')
             || ' · submitted WhatsApp number'
         else
           '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_uid), 'user')
             || ' · submitted ' || jsonb_array_length(v_request.requested_fields)::text
             || case when v_request.kind::text = 'crypto' and v_request.crypto_asset is not null
                     then ' (' || upper(v_request.crypto_asset) || ')' else '' end
             || ' fields'
         end
      || case when v_revision > 1 then ' (revision ' || v_revision::text || ')' else '' end || '.',
    case when v_request.kind::text in ('crypto', 'whatsapp')
         then '/admin/info-requests?tab=directory&request=' || v_request.id::text
         else '/admin/users/' || v_uid::text end,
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

-- ---------------------------------------------------------------------------
-- 6) Tekil talep oluşturma: whatsapp türü (yalnız whatsapp_number)
-- ---------------------------------------------------------------------------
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
    when 'whatsapp' then 'whatsapp'::public.info_request_kind
    else null
  end;
  if v_kind is null then
    raise exception 'invalid_request_kind';
  end if;

  if v_message is not null and char_length(v_message) > 600 then
    raise exception 'message_too_long';
  end if;

  if v_kind::text = 'crypto' then
    if v_asset is null or v_asset not in ('usdt', 'usdc') then
      raise exception 'invalid_crypto_asset';
    end if;
    if v_network is null or v_network not in ('tron', 'ethereum', 'polygon') then
      raise exception 'invalid_crypto_network';
    end if;
    -- Kripto talebinde tek alan vardır: ödeme adresi.
    p_fields := jsonb_build_array('crypto_address');
    p_require_documents := false;
  elsif v_kind::text = 'whatsapp' then
    v_asset := null;
    v_network := null;
    -- WhatsApp talebinde tek alan vardır: WhatsApp numarası.
    p_fields := jsonb_build_array('whatsapp_number');
    p_require_documents := false;
  else
    v_asset := null;
    v_network := null;
    if v_kind::text = 'bank' then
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

-- ---------------------------------------------------------------------------
-- 7) Hedef arama: pending kontrolü artık tür parametresine bağlı
-- ---------------------------------------------------------------------------
drop function if exists public.admin_info_request_target_search(text, integer);

create or replace function public.admin_info_request_target_search(
  p_search text,
  p_limit integer default 10,
  p_kind text default null
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_q text := regexp_replace(lower(btrim(coalesce(p_search, ''))), '^@+', '');
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 20);
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_result jsonb;
begin
  perform public.admin_require('users.info_requests.manage');

  if v_kind <> '' and v_kind not in ('identity', 'bank', 'crypto', 'whatsapp') then
    raise exception 'invalid_request_kind';
  end if;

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
        where r.user_id = p.id
          and r.status = 'pending'
          and (
            (v_kind <> '' and r.kind::text = v_kind)
            or (v_kind = '' and r.kind::text in ('crypto', 'whatsapp'))
          )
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

-- ---------------------------------------------------------------------------
-- 8) Yönetici iletişim rehberi: ham WhatsApp numarası + kripto adresi
-- ---------------------------------------------------------------------------
create or replace function public.admin_info_contact_directory(
  p_kind text default null,
  p_search text default null,
  p_limit integer default 60,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_search text := left(btrim(coalesce(p_search, '')), 100);
  v_q text := regexp_replace(lower(left(btrim(coalesce(p_search, '')), 100)), '^@+', '');
  v_digits text := regexp_replace(left(btrim(coalesce(p_search, '')), 100), '[^0-9]', '', 'g');
  v_phone_query boolean;
  v_limit integer := least(greatest(coalesce(p_limit, 60), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows jsonb;
  v_total integer;
  v_counts jsonb;
begin
  perform public.admin_require('users.info_requests.manage');

  if v_kind in ('', 'all') then
    v_kind := null;
  end if;
  if v_kind is not null and v_kind not in ('whatsapp', 'crypto') then
    raise exception 'invalid_request_kind';
  end if;

  v_phone_query := v_q <> ''
    and v_q !~ '[^0-9+() .\-]'
    and char_length(v_digits) >= 2;

  with latest_raw as (
    select distinct on (r.user_id, r.kind::text)
      r.id as request_id,
      r.user_id,
      r.kind::text as kind,
      r.crypto_asset,
      r.crypto_network,
      r.revision as request_revision,
      s.revision as revision,
      s.submitted_at,
      r.status::text as status,
      nullif(btrim(coalesce(
        s.payload ->> case when r.kind::text = 'crypto' then 'crypto_address' else 'whatsapp_number' end,
        ''
      )), '') as value
    from public.admin_info_requests r
    join public.user_info_submissions s on s.request_id = r.id
    where r.kind::text in ('crypto', 'whatsapp')
      and r.status::text in ('submitted', 'accepted')
    order by r.user_id, r.kind::text, s.submitted_at desc, s.revision desc, r.created_at desc
  ),
  latest as (
    select * from latest_raw where value is not null
  ),
  matched as (
    select
      l.request_id,
      l.user_id,
      p.username,
      p.first_name,
      p.last_name,
      case
        when btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) <> ''
          then btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))
        else coalesce(p.username, '')
      end as display_name,
      p.avatar_url,
      p.country_code,
      public.discovery_gender(p.gender) as gender_group,
      l.kind,
      case when l.kind = 'crypto' then l.crypto_asset else null end as crypto_asset,
      case when l.kind = 'crypto' then l.crypto_network else null end as crypto_network,
      l.value,
      case when l.kind = 'whatsapp' then regexp_replace(l.value, '[^0-9]', '', 'g') else null end as whatsapp_digits,
      l.revision,
      l.submitted_at,
      l.status
    from latest l
    join public.profiles p on p.id = l.user_id
    where v_q = ''
       or strpos(lower(coalesce(p.username, '')), v_q) > 0
       or strpos(lower(coalesce(p.first_name, '')), v_q) > 0
       or strpos(lower(coalesce(p.last_name, '')), v_q) > 0
       or strpos(lower(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, ''))), v_q) > 0
       or (l.kind = 'crypto' and strpos(lower(l.value), v_q) > 0)
       or (l.kind = 'whatsapp' and v_phone_query and strpos(regexp_replace(l.value, '[^0-9]', '', 'g'), v_digits) > 0)
  ),
  filtered as (
    select m.* from matched m
    where v_kind is null or m.kind = v_kind
  ),
  paged as (
    select f.* from filtered f
    order by f.submitted_at desc, f.user_id, f.kind
    limit v_limit offset v_offset
  ),
  rows_json as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'request_id', pg.request_id,
      'user_id', pg.user_id,
      'username', pg.username,
      'first_name', pg.first_name,
      'last_name', pg.last_name,
      'display_name', pg.display_name,
      'avatar_url', pg.avatar_url,
      'country_code', pg.country_code,
      'gender_group', pg.gender_group,
      'kind', pg.kind,
      'crypto_asset', pg.crypto_asset,
      'crypto_network', pg.crypto_network,
      'value', pg.value,
      'whatsapp_digits', pg.whatsapp_digits,
      'revision', pg.revision,
      'submitted_at', pg.submitted_at,
      'status', pg.status
    ) order by pg.submitted_at desc, pg.user_id, pg.kind), '[]'::jsonb) as rows
    from paged pg
  ),
  filtered_count as (
    select count(*)::int as total from filtered
  ),
  kind_counts as (
    select jsonb_build_object(
      'all', count(*)::int,
      'whatsapp', (count(*) filter (where m.kind = 'whatsapp'))::int,
      'crypto', (count(*) filter (where m.kind = 'crypto'))::int
    ) as counts
    from matched m
  )
  select r.rows, fc.total, kc.counts
    into v_rows, v_total, v_counts
  from rows_json r, filtered_count fc, kind_counts kc;

  perform public.admin_log(
    'info_contact_directory_viewed',
    'admin_info_requests',
    null,
    null,
    jsonb_build_object(
      'kind', v_kind,
      'search', nullif(v_search, ''),
      'limit', v_limit,
      'offset', v_offset,
      'returned', coalesce(jsonb_array_length(v_rows), 0),
      'total', coalesce(v_total, 0)
    ),
    null
  );

  return jsonb_build_object(
    'rows', coalesce(v_rows, '[]'::jsonb),
    'total_count', coalesce(v_total, 0),
    'limit', v_limit,
    'offset', v_offset,
    'counts', coalesce(v_counts, jsonb_build_object('all', 0, 'whatsapp', 0, 'crypto', 0))
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 9) Toplu talep: whatsapp türü de kitle/tek tek gönderilebilir
-- ---------------------------------------------------------------------------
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
    when 'whatsapp' then 'whatsapp'::public.info_request_kind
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
  elsif v_kind_text = 'whatsapp' then
    v_asset := null;
    v_network := null;
    p_fields := jsonb_build_array('whatsapp_number');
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

-- ---------------------------------------------------------------------------
-- 10) Yetkiler + göç kaydı
-- ---------------------------------------------------------------------------
revoke all on function public.info_request_notify_created(public.admin_info_requests, text)
  from public, anon, authenticated;

revoke all on function public.admin_create_info_request(
  uuid, text, jsonb, text, integer, boolean, text, text
) from public, anon;
grant execute on function public.admin_create_info_request(
  uuid, text, jsonb, text, integer, boolean, text, text
) to authenticated;

revoke all on function public.admin_info_request_target_search(text, integer, text)
  from public, anon;
grant execute on function public.admin_info_request_target_search(text, integer, text)
  to authenticated;

revoke all on function public.admin_info_contact_directory(text, text, integer, integer)
  from public, anon;
grant execute on function public.admin_info_contact_directory(text, text, integer, integer)
  to authenticated;

revoke all on function public.admin_create_info_request_bulk(
  text, jsonb, text, integer, boolean, text, text, text, text, uuid[]
) from public, anon;
grant execute on function public.admin_create_info_request_bulk(
  text, jsonb, text, integer, boolean, text, text, text, text, uuid[]
) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270728000100', 'info_request_whatsapp_directory')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
