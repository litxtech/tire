-- Sigo'nun çalıştığı bankalar (yöneticinin canlı yönettiği öneri listesi),
-- bilgi talebi kataloğuna "Sigo Kodu" alanı ve yöneticinin talep açmadan
-- kullanıcının beyanlarını/defterini gördüğü okuma fonksiyonu.
--
-- Üç ihtiyaç:
--   1) Kullanıcı banka hesabını Sigo'nun önerdiği bankada, Sigo koduyla açsın:
--      kartta banka adı, logosu, web sitesi, doğrudan kayıt bağlantısı, kampanya
--      kodu, kullanıcının kendi davet kodu ve not durur. Yönetici sürüm
--      beklemeden ekler/düzenler/kapatır.
--   2) "Sigo Kodu" bilgi talebi alanı: bankada verilen kod beyanda saklanır.
--   3) Sorumlu temsilci, yeni talep açmadan kullanıcının mevcut beyanlarını ve
--      kendi bilgi defterini okuyabilir (maske/ham ayrımı mevcut yetkilerle).
--
-- Kısıt notu: PostgreSQL CHECK içindeki regex tekrar üst sınırı 255'i aşınca
-- sessizce bozuluyor; bu yüzden URL kalıpları uzunluk kontrolüyle ayrıldı.

begin;

-- ---------------------------------------------------------------------------
-- 1) Yetki: öneri banka listesi yönetim ayarlarıyla birlikte yürür.
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description) values
  ('settings.manage', 'Platform ayarlarını ve önerilen banka listesini yönetme')
on conflict (permission) do nothing;

-- ---------------------------------------------------------------------------
-- 2) Öneri bankalar
-- ---------------------------------------------------------------------------

create table if not exists public.partner_banks (
  id uuid primary key default gen_random_uuid(),
  name text not null constraint partner_banks_name_length check (char_length(name) between 2 and 80),
  country_code text constraint partner_banks_country_format check (
    country_code is null or country_code ~ '^[A-Z]{2}$'
  ),
  logo_url text constraint partner_banks_logo_format check (
    logo_url is null or (char_length(logo_url) <= 500 and logo_url ~* '^https://')
  ),
  website_url text not null constraint partner_banks_website_format check (
    char_length(website_url) between 8 and 500 and website_url ~* '^https://'
  ),
  signup_url text constraint partner_banks_signup_format check (
    signup_url is null or (char_length(signup_url) between 8 and 500 and signup_url ~* '^https://')
  ),
  campaign_code text constraint partner_banks_campaign_format check (
    campaign_code is null or campaign_code ~ '^[A-Z0-9_-]{3,24}$'
  ),
  note_tr text constraint partner_banks_note_tr_length check (note_tr is null or char_length(note_tr) <= 240),
  note_en text constraint partner_banks_note_en_length check (note_en is null or char_length(note_en) <= 240),
  sort_order smallint not null default 100 check (sort_order between 0 and 9999),
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Aynı banka iki kez açılmasın; ülke boşsa "tüm ülkeler" tek satır sayılır.
create unique index if not exists partner_banks_name_country_key
  on public.partner_banks (lower(btrim(name)), coalesce(country_code, ''));

create index if not exists partner_banks_active_order_idx
  on public.partner_banks (active, sort_order, name);

drop trigger if exists partner_banks_set_updated_at on public.partner_banks;
create trigger partner_banks_set_updated_at
before update on public.partner_banks
for each row execute function public.set_updated_at();

alter table public.partner_banks enable row level security;
revoke all on public.partner_banks from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Kullanıcı okuması: yalnız aktif satırlar + davet kodu
-- ---------------------------------------------------------------------------

create or replace function public.sigo_partner_banks(p_country text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_country text := upper(btrim(coalesce(p_country, '')));
  v_rows jsonb;
  v_my_code text;
begin
  if v_uid is not null then
    select code into v_my_code from public.invite_codes where user_id = v_uid;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'name', b.name,
        'country_code', b.country_code,
        'logo_url', b.logo_url,
        'website_url', b.website_url,
        'signup_url', coalesce(nullif(b.signup_url, ''), b.website_url),
        'campaign_code', b.campaign_code,
        'note_tr', nullif(btrim(coalesce(b.note_tr, '')), ''),
        'note_en', nullif(btrim(coalesce(b.note_en, '')), '')
      )
      order by b.sort_order, b.name
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.partner_banks b
  where b.active
    and (
      v_country = ''
      or b.country_code is null
      or b.country_code = v_country
    );

  return jsonb_build_object(
    'banks', v_rows,
    'my_code', v_my_code,
    'country', nullif(v_country, '')
  );
end;
$$;

revoke all on function public.sigo_partner_banks(text) from public, anon;
grant execute on function public.sigo_partner_banks(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Yönetici yüzeyi
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_partner_banks()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require('settings.manage');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'name', b.name,
        'country_code', b.country_code,
        'logo_url', b.logo_url,
        'website_url', b.website_url,
        'signup_url', b.signup_url,
        'campaign_code', b.campaign_code,
        'note_tr', b.note_tr,
        'note_en', b.note_en,
        'sort_order', b.sort_order,
        'active', b.active,
        'created_by_username', cb.username,
        'created_at', b.created_at,
        'updated_at', b.updated_at
      )
      order by b.sort_order, b.name
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.partner_banks b
  left join public.profiles cb on cb.id = b.created_by;

  return jsonb_build_object(
    'rows', v_rows,
    'total_count', jsonb_array_length(v_rows),
    'active_count', (select count(*)::int from public.partner_banks where active)
  );
end;
$$;

revoke all on function public.admin_list_partner_banks() from public, anon;
grant execute on function public.admin_list_partner_banks() to authenticated;

create or replace function public.admin_upsert_partner_bank(
  p_name text,
  p_website_url text,
  p_id uuid default null,
  p_country_code text default null,
  p_logo_url text default null,
  p_signup_url text default null,
  p_campaign_code text default null,
  p_note_tr text default null,
  p_note_en text default null,
  p_sort_order smallint default null,
  p_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.partner_banks;
  v_before public.partner_banks;
  -- Banka adları özel addır (TEB, QNB Finansbank); başlık düzeni uygulanmaz.
  v_name text := btrim(coalesce(p_name, ''));
  v_country text := upper(btrim(coalesce(nullif(p_country_code, ''), '')));
  v_website text := lower(btrim(coalesce(p_website_url, '')));
  v_signup text := lower(btrim(coalesce(nullif(p_signup_url, ''), '')));
  v_logo text := lower(btrim(coalesce(nullif(p_logo_url, ''), '')));
  v_code text := upper(btrim(coalesce(nullif(p_campaign_code, ''), '')));
begin
  perform public.admin_require('settings.manage');

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'invalid_bank_name';
  end if;
  if v_country <> '' and v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code';
  end if;
  if v_website !~* '^https://' or char_length(v_website) > 500 then
    raise exception 'invalid_website_url';
  end if;
  if v_signup <> '' and (v_signup !~* '^https://' or char_length(v_signup) > 500) then
    raise exception 'invalid_signup_url';
  end if;
  if v_logo <> '' and (v_logo !~* '^https://' or char_length(v_logo) > 500) then
    raise exception 'invalid_logo_url';
  end if;
  if v_code <> '' and v_code !~ '^[A-Z0-9_-]{3,24}$' then
    raise exception 'invalid_campaign_code';
  end if;
  if char_length(coalesce(p_note_tr, '')) > 240 or char_length(coalesce(p_note_en, '')) > 240 then
    raise exception 'note_too_long';
  end if;

  if p_id is not null then
    select * into v_before from public.partner_banks where id = p_id;
    if not found then
      raise exception 'partner_bank_not_found';
    end if;
  end if;

  insert into public.partner_banks (
    id, name, country_code, logo_url, website_url, signup_url, campaign_code,
    note_tr, note_en, sort_order, active, created_by
  )
  values (
    coalesce(p_id, gen_random_uuid()),
    v_name,
    nullif(v_country, ''),
    nullif(v_logo, ''),
    v_website,
    nullif(v_signup, ''),
    nullif(v_code, ''),
    nullif(btrim(coalesce(p_note_tr, '')), ''),
    nullif(btrim(coalesce(p_note_en, '')), ''),
    coalesce(p_sort_order, 100),
    coalesce(p_active, true),
    v_uid
  )
  on conflict (id) do update
    set name = excluded.name,
        country_code = excluded.country_code,
        logo_url = excluded.logo_url,
        website_url = excluded.website_url,
        signup_url = excluded.signup_url,
        campaign_code = excluded.campaign_code,
        note_tr = excluded.note_tr,
        note_en = excluded.note_en,
        sort_order = excluded.sort_order,
        active = excluded.active,
        updated_at = now()
  returning * into v_row;

  perform public.admin_log(
    'partner_bank_updated', 'partner_banks', v_row.id::text,
    case when v_before.id is null then null
         else jsonb_build_object(
           'name', v_before.name, 'country_code', v_before.country_code,
           'website_url', v_before.website_url, 'signup_url', v_before.signup_url,
           'campaign_code', v_before.campaign_code, 'active', v_before.active
         ) end,
    jsonb_build_object(
      'name', v_row.name, 'country_code', v_row.country_code,
      'website_url', v_row.website_url, 'signup_url', v_row.signup_url,
      'campaign_code', v_row.campaign_code, 'active', v_row.active,
      'sort_order', v_row.sort_order
    ),
    null
  );

  return jsonb_build_object('id', v_row.id, 'name', v_row.name, 'status', 'saved');
end;
$$;

revoke all on function public.admin_upsert_partner_bank(
  text, text, uuid, text, text, text, text, text, text, smallint, boolean
) from public, anon;
grant execute on function public.admin_upsert_partner_bank(
  text, text, uuid, text, text, text, text, text, text, smallint, boolean
) to authenticated;

-- Satır silmek yerine kapatmak yeterlidir; silme kayıt nedeni ister.
create or replace function public.admin_set_partner_bank_active(
  p_id uuid,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.partner_banks;
begin
  perform public.admin_require('settings.manage');

  update public.partner_banks
     set active = coalesce(p_active, false),
         updated_at = now()
   where id = p_id
  returning * into v_row;

  if not found then
    raise exception 'partner_bank_not_found';
  end if;

  perform public.admin_log(
    'partner_bank_updated', 'partner_banks', v_row.id::text, null,
    jsonb_build_object('name', v_row.name, 'active', v_row.active), null
  );

  return jsonb_build_object('id', v_row.id, 'active', v_row.active, 'status', 'saved');
end;
$$;

revoke all on function public.admin_set_partner_bank_active(uuid, boolean) from public, anon;
grant execute on function public.admin_set_partner_bank_active(uuid, boolean) to authenticated;

create or replace function public.admin_delete_partner_bank(
  p_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.partner_banks;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform public.admin_require('settings.manage');

  if char_length(v_reason) < 4 then
    raise exception 'reason_too_short';
  end if;

  delete from public.partner_banks where id = p_id returning * into v_row;
  if not found then
    raise exception 'partner_bank_not_found';
  end if;

  perform public.admin_log(
    'partner_bank_deleted', 'partner_banks', v_row.id::text,
    jsonb_build_object('name', v_row.name, 'country_code', v_row.country_code),
    null,
    left(v_reason, 300)
  );

  return jsonb_build_object('id', v_row.id, 'name', v_row.name, 'status', 'deleted');
end;
$$;

revoke all on function public.admin_delete_partner_bank(uuid, text) from public, anon;
grant execute on function public.admin_delete_partner_bank(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Canlı katalog: "Sigo Kodu" alanı (banka talebi).
--    Yönetici sonradan kapatabilir/düzenleyebilir; mevcut bir satır ezilmez.
-- ---------------------------------------------------------------------------

insert into public.info_request_field_defs (
  kind, field_key, group_key, label_tr, label_en, field_type, required,
  max_length, uppercase, options, hint_tr, hint_en, sort_order, enabled, created_by
)
select
  'bank'::public.info_request_kind,
  'sigo_code',
  'account',
  'Sigo Kodu',
  'Sigo code',
  'text',
  false,
  24,
  true,
  '[]'::jsonb,
  'Bankada hesap açarken Sigo kodunu belirt; buraya da aynen yaz. Kodu öneri kartından kopyalayabilirsin.',
  'Mention the Sigo code when opening the account and write it here exactly as given.',
  15,
  true,
  null
where not exists (
  select 1 from public.info_request_field_defs
   where kind = 'bank'::public.info_request_kind and field_key = 'sigo_code'
);

-- ---------------------------------------------------------------------------
-- 6) Sorumlu temsilci: talep açmadan beyan + bilgi defteri okuma
-- ---------------------------------------------------------------------------

create or replace function public.admin_user_info_declarations(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_raw boolean;
  v_profile jsonb;
  v_defaults jsonb;
  v_requests jsonb;
begin
  perform public.admin_require('users.info_requests.view');

  if p_user_id is null then
    raise exception 'invalid_user';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  v_raw := public.admin_has_permission('users.info_requests.manage');

  select jsonb_build_object(
    'id', pr.id,
    'username', pr.username,
    'display_name', coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.username),
    'avatar_url', pr.avatar_url,
    'country_code', pr.country_code,
    'kyc_status', (
      select kv.status from public.kyc_verifications kv
       where kv.user_id = pr.id order by kv.created_at desc limit 1
    )
  )
  into v_profile
  from public.profiles pr
  where pr.id = p_user_id;

  select coalesce(d.saved_values, '{}'::jsonb) into v_defaults
    from public.user_info_defaults d where d.user_id = p_user_id;

  -- Her talep için en yeni revizyon; ham değer yalnız manage yetkisinde.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'request_id', r.id,
        'kind', r.kind::text,
        'status', r.status::text,
        'revision', s.revision,
        'submitted_at', s.submitted_at,
        'values', case
          when v_raw then s.payload
          else public.admin_mask_info_payload(r.requested_fields, s.payload)
        end,
        'raw', v_raw
      )
      order by r.created_at desc, r.id
    ),
    '[]'::jsonb
  )
  into v_requests
  from public.admin_info_requests r
  join lateral (
    select s.id, s.revision, s.submitted_at, s.payload
      from public.user_info_submissions s
     where s.request_id = r.id
     order by s.revision desc
     limit 1
  ) s on true
  where r.user_id = p_user_id
    and s.id is not null;

  return jsonb_build_object(
    'user', v_profile,
    'defaults', coalesce(v_defaults, '{}'::jsonb),
    'declarations', v_requests,
    'masked', not v_raw,
    'can_manage', v_raw
  );
end;
$$;

revoke all on function public.admin_user_info_declarations(uuid) from public, anon;
grant execute on function public.admin_user_info_declarations(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
