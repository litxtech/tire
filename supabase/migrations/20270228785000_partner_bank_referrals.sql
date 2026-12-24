-- Öneri bankalara kampanya görseli ve davet mesajı katmanı.
--
-- Yönetici bir banka için artık şunları tutar:
--   cover_url        → kartın üstündeki kapak görseli (banner)
--   referral_tr/en   → "bu davet bağlantısıyla üye ol" mesajı; kullanıcı tek
--                      dokunuşla kopyalayıp bankanın kayıt akışında kullanır
--   referral_visible → mesajı dilediği an gizler/açar; satırı silmesine gerek yok
--
-- Davet mesajı zorunlu alan değildir: boşsa kartta hiç görünür. Kampanya kodu
-- (campaign_code) ayrı durur; mesajda kod/link serbest metin olarak yazılır.
--
-- Kısıt notu: PostgreSQL CHECK içindeki regex tekrar üst sınırı 255'i aşınca
-- sessizce bozuluyor; bu yüzden URL kalıpları uzunluk kontrolüyle ayrıldı.

begin;

-- ---------------------------------------------------------------------------
-- 1) Kolonlar
-- ---------------------------------------------------------------------------

alter table public.partner_banks
  add column if not exists cover_url text,
  add column if not exists referral_tr text,
  add column if not exists referral_en text,
  add column if not exists referral_visible boolean not null default true;

do $mig$
begin
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.partner_banks'::regclass
      and conname = 'partner_banks_cover_format'
  ) then
    alter table public.partner_banks
      add constraint partner_banks_cover_format check (
        cover_url is null or (char_length(cover_url) <= 500 and cover_url ~* '^https://')
      );
  end if;

  if not exists (
    select 1 from pg_constraint where conrelid = 'public.partner_banks'::regclass
      and conname = 'partner_banks_referral_tr_length'
  ) then
    alter table public.partner_banks
      add constraint partner_banks_referral_tr_length check (
        referral_tr is null or char_length(referral_tr) <= 900
      );
  end if;

  if not exists (
    select 1 from pg_constraint where conrelid = 'public.partner_banks'::regclass
      and conname = 'partner_banks_referral_en_length'
  ) then
    alter table public.partner_banks
      add constraint partner_banks_referral_en_length check (
        referral_en is null or char_length(referral_en) <= 900
      );
  end if;
end
$mig$;

-- ---------------------------------------------------------------------------
-- 2) Kullanıcı beslemesi: kapak + görünen davet mesajı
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
        'cover_url', b.cover_url,
        'website_url', b.website_url,
        'signup_url', coalesce(nullif(b.signup_url, ''), b.website_url),
        'campaign_code', b.campaign_code,
        'note_tr', nullif(btrim(coalesce(b.note_tr, '')), ''),
        'note_en', nullif(btrim(coalesce(b.note_en, '')), ''),
        'referral_tr', case when b.referral_visible
          then nullif(btrim(coalesce(b.referral_tr, '')), '') end,
        'referral_en', case when b.referral_visible
          then nullif(btrim(coalesce(b.referral_en, '')), '') end,
        'referral_visible', b.referral_visible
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
-- 3) Yönetici listesi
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
        'cover_url', b.cover_url,
        'website_url', b.website_url,
        'signup_url', b.signup_url,
        'campaign_code', b.campaign_code,
        'note_tr', b.note_tr,
        'note_en', b.note_en,
        'referral_tr', b.referral_tr,
        'referral_en', b.referral_en,
        'referral_visible', b.referral_visible,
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
    'active_count', (select count(*)::int from public.partner_banks where active),
    'referral_count', (
      select count(*)::int from public.partner_banks
       where active and referral_visible
         and coalesce(nullif(btrim(referral_tr), ''), nullif(btrim(referral_en), '')) is not null
    )
  );
end;
$$;

revoke all on function public.admin_list_partner_banks() from public, anon;
grant execute on function public.admin_list_partner_banks() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Yönetici kaydı (yeni imza: kapak + davet mesajı + görünürlük)
-- ---------------------------------------------------------------------------

drop function if exists public.admin_upsert_partner_bank(
  text, text, uuid, text, text, text, text, text, text, smallint, boolean
);

create or replace function public.admin_upsert_partner_bank(
  p_name text,
  p_website_url text,
  p_id uuid default null,
  p_country_code text default null,
  p_logo_url text default null,
  p_cover_url text default null,
  p_signup_url text default null,
  p_campaign_code text default null,
  p_note_tr text default null,
  p_note_en text default null,
  p_referral_tr text default null,
  p_referral_en text default null,
  p_referral_visible boolean default true,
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
  v_cover text := lower(btrim(coalesce(nullif(p_cover_url, ''), '')));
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
  if v_cover <> '' and (v_cover !~* '^https://' or char_length(v_cover) > 500) then
    raise exception 'invalid_cover_url';
  end if;
  if v_code <> '' and v_code !~ '^[A-Z0-9_-]{3,24}$' then
    raise exception 'invalid_campaign_code';
  end if;
  if char_length(coalesce(p_note_tr, '')) > 240 or char_length(coalesce(p_note_en, '')) > 240 then
    raise exception 'note_too_long';
  end if;
  if char_length(coalesce(p_referral_tr, '')) > 900 or char_length(coalesce(p_referral_en, '')) > 900 then
    raise exception 'referral_too_long';
  end if;

  if p_id is not null then
    select * into v_before from public.partner_banks where id = p_id;
    if not found then
      raise exception 'partner_bank_not_found';
    end if;
  end if;

  insert into public.partner_banks (
    id, name, country_code, logo_url, cover_url, website_url, signup_url, campaign_code,
    note_tr, note_en, referral_tr, referral_en, referral_visible, sort_order, active, created_by
  )
  values (
    coalesce(p_id, gen_random_uuid()),
    v_name,
    nullif(v_country, ''),
    nullif(v_logo, ''),
    nullif(v_cover, ''),
    v_website,
    nullif(v_signup, ''),
    nullif(v_code, ''),
    nullif(btrim(coalesce(p_note_tr, '')), ''),
    nullif(btrim(coalesce(p_note_en, '')), ''),
    nullif(btrim(coalesce(p_referral_tr, '')), ''),
    nullif(btrim(coalesce(p_referral_en, '')), ''),
    coalesce(p_referral_visible, true),
    coalesce(p_sort_order, 100),
    coalesce(p_active, true),
    v_uid
  )
  on conflict (id) do update
    set name = excluded.name,
        country_code = excluded.country_code,
        logo_url = excluded.logo_url,
        cover_url = excluded.cover_url,
        website_url = excluded.website_url,
        signup_url = excluded.signup_url,
        campaign_code = excluded.campaign_code,
        note_tr = excluded.note_tr,
        note_en = excluded.note_en,
        referral_tr = excluded.referral_tr,
        referral_en = excluded.referral_en,
        referral_visible = excluded.referral_visible,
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
           'campaign_code', v_before.campaign_code, 'cover_url', v_before.cover_url,
           'referral_visible', v_before.referral_visible, 'active', v_before.active
         ) end,
    jsonb_build_object(
      'name', v_row.name, 'country_code', v_row.country_code,
      'website_url', v_row.website_url, 'signup_url', v_row.signup_url,
      'campaign_code', v_row.campaign_code, 'cover_url', v_row.cover_url,
      'referral_visible', v_row.referral_visible,
      'referral_length', greatest(
        char_length(coalesce(v_row.referral_tr, '')),
        char_length(coalesce(v_row.referral_en, ''))
      ),
      'sort_order', v_row.sort_order, 'active', v_row.active
    ),
    null
  );

  return jsonb_build_object('id', v_row.id, 'name', v_row.name, 'status', 'saved');
end;
$$;

revoke all on function public.admin_upsert_partner_bank(
  text, text, uuid, text, text, text, text, text, text, text, text, text, boolean, smallint, boolean
) from public, anon;
grant execute on function public.admin_upsert_partner_bank(
  text, text, uuid, text, text, text, text, text, text, text, text, text, boolean, smallint, boolean
) to authenticated;

notify pgrst, 'reload schema';

commit;
