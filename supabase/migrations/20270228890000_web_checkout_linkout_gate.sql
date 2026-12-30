-- "Web mağazasında daha ucuz" bağlantısı (external content link-out) için
-- sunucu tarafı ülke/cihaz kapısı.
--
-- Neden kapı zorunlu:
--   Google Play'in External Content Links programı yalnızca ABD için ve
--   bağlantı yalnızca ABD kullanıcılarına gösterilebiliyor; Apple'ın StoreKit
--   external purchase entitlement bölgesi AB ülkeleri + Brezilya + Japonya.
--   Türkiye, Filipinler, Pakistan, Mısır, Hindistan gibi ana kitlede uygulama
--   içinden mağaza dışı ödemeye yönlendirmek iki mağazada da steering ihlali.
--   Bu yüzden görünürlük varsayılan olarak KAPALI ve izin listesi tabanlı.
--
-- Neden izin listesi (blok listesi değil):
--   Yasal set küçük ve sabit bir beyan listesi; "herkes görsün, şunlar hariç"
--   modeli her yeni ülkede ihlal riski üretir. Yeni ülke ancak program
--   onayıyla listeye eklenir.
--
-- Desen 20270228860000_crypto_payout_rail.sql ile birebir aynı: finance_settings
-- RLS'siz/grant'sız olduğu için okuyucu SECURITY DEFINER; her değişiklik
-- gerekçeyle finance_audit_log + admin_audit_log satırına yazılır.
--
-- Bu dosya transaction kontrolü içermez ve kendi göç kaydını yazar.

-- ---------------------------------------------------------------------------
-- 1) Ayar kolonları
-- ---------------------------------------------------------------------------
alter table public.finance_settings
  add column if not exists web_linkout_enabled boolean not null default false,
  add column if not exists web_linkout_countries text[] not null default '{}'::text[],
  add column if not exists web_linkout_platforms text[] not null default '{}'::text[],
  add column if not exists web_linkout_url text not null
    default 'https://sigochat.com/app/coins',
  add column if not exists web_linkout_updated_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'finance_settings_web_linkout_countries'
      and conrelid = 'public.finance_settings'::regclass
  ) then
    alter table public.finance_settings
      add constraint finance_settings_web_linkout_countries check (
        web_linkout_countries is not null
        and coalesce(array_length(web_linkout_countries, 1), 0) <= 250
        and array_to_string(web_linkout_countries, ',') ~ '^([A-Z]{2}(,[A-Z]{2})*)?$'
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'finance_settings_web_linkout_platforms'
      and conrelid = 'public.finance_settings'::regclass
  ) then
    alter table public.finance_settings
      add constraint finance_settings_web_linkout_platforms check (
        web_linkout_platforms is not null
        and coalesce(array_length(web_linkout_platforms, 1), 0) <= 2
        and web_linkout_platforms <@ array['ios', 'android']::text[]
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'finance_settings_web_linkout_url'
      and conrelid = 'public.finance_settings'::regclass
  ) then
    -- Yönetici yanlışlıkla javascript:/data: veya http:// yazamasın; istemci de
    -- yalnızca https kabul eder.
    alter table public.finance_settings
      add constraint finance_settings_web_linkout_url check (
        web_linkout_url ~ '^https://[A-Za-z0-9._~-]+(:[0-9]{1,5})?(/|\?|$)'
        and char_length(web_linkout_url) <= 300
      );
  end if;
end;
$$;

comment on column public.finance_settings.web_linkout_enabled is
  'Uygulama içinde "web mağazasında daha ucuz" bağlantısı gösterilsin mi? Varsayılan false: program onayı olmadan göstermek Play/Apple steering ihlali.';
comment on column public.finance_settings.web_linkout_countries is
  'Bağlantının gösterileceği ISO-3166 alpha-2 İZİN listesi (blok listesi değil). Bugün için yasal hedef: US (Play ECL), AB + BR + JP (Apple entitlement).';
comment on column public.finance_settings.web_linkout_platforms is
  'Bağlantının gösterileceği cihaz aileleri: ios / android. Boş liste = hiçbir derlemede gösterme.';

-- Tohumlama: yalnızca ilk kurulumda, operatörün verdiği değerler korunur.
update public.finance_settings
set web_linkout_countries = array['US'],
    web_linkout_platforms = array['android']
where id = 1
  and web_linkout_countries = '{}'::text[]
  and web_linkout_platforms = '{}'::text[];

-- ---------------------------------------------------------------------------
-- 2) Kapı
-- ---------------------------------------------------------------------------
create or replace function public.web_linkout_gate(
  p_country text default null,
  p_platform text default null
)
returns table (enabled boolean, reason text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    fs.web_linkout_enabled
      and v_plat <> ''
      and v_ctry <> ''
      and v_plat = any (fs.web_linkout_platforms)
      and v_ctry = any (fs.web_linkout_countries) as enabled,
    case
      when not fs.web_linkout_enabled then 'disabled'
      when v_plat = '' then 'platform_not_allowed'
      when v_ctry = '' then 'country_unknown'
      when not (v_plat = any (fs.web_linkout_platforms)) then 'platform_not_allowed'
      when not (v_ctry = any (fs.web_linkout_countries)) then 'country_not_allowed'
      else null
    end as reason
  from public.finance_settings fs
  cross join lateral (
    select case
      when lower(btrim(coalesce(p_platform, ''))) in ('ios', 'iphone', 'ipad') then 'ios'
      when lower(btrim(coalesce(p_platform, ''))) = 'android' then 'android'
      else ''
    end as v_plat
  ) plat
  cross join lateral (
    select upper(btrim(coalesce(p_country, ''))) as v_ctry
  ) ctry
  where fs.id = 1;
$$;

comment on function public.web_linkout_gate(text, text) is
  'Web mağazası bağlantısı kapısı: izin listesi tabanlı, ülke veya cihaz listesi dışındaysa gösterme.';

revoke all on function public.web_linkout_gate(text, text) from public;
grant execute on function public.web_linkout_gate(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) İstemci yüzeyi: web_linkout_status
-- ---------------------------------------------------------------------------
create or replace function public.web_linkout_status(
  p_country text default null,
  p_platform text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_country text := upper(btrim(coalesce(p_country, '')));
  v_gate record;
  v_settings public.finance_settings;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  -- Kripto kapısıyla aynı davranış: ülke verilmezse profilden düş.
  if v_country = '' then
    select coalesce(nullif(upper(btrim(p.country_code)), ''), '')
      into v_country
    from public.profiles p
    where p.id = v_uid;
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  select enabled, reason into v_gate
  from public.web_linkout_gate(v_country, p_platform);

  return jsonb_build_object(
    'show', coalesce(v_gate.enabled, false),
    'reason', v_gate.reason,
    'url', case when coalesce(v_gate.enabled, false) then v_settings.web_linkout_url else null end,
    'country', nullif(v_country, ''),
    'allowed_countries', coalesce(v_settings.web_linkout_countries, '{}'::text[]),
    'allowed_platforms', coalesce(v_settings.web_linkout_platforms, '{}'::text[]),
    'updated_at', v_settings.web_linkout_updated_at
  );
end;
$$;

revoke all on function public.web_linkout_status(text, text) from public;
grant execute on function public.web_linkout_status(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Admin: oku / yaz
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_web_linkout_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v public.finance_settings;
begin
  perform public.admin_require('finance.view');
  select * into v from public.finance_settings where id = 1;
  return jsonb_build_object(
    'enabled', v.web_linkout_enabled,
    'countries', coalesce(v.web_linkout_countries, '{}'::text[]),
    'platforms', coalesce(v.web_linkout_platforms, '{}'::text[]),
    'url', v.web_linkout_url,
    'updated_at', v.web_linkout_updated_at,
    'allowed_platform_options', array['ios', 'android'],
    'program_notes', jsonb_build_object(
      'android', 'Google Play External Content Links: yalnızca ABD, kayıt + onay + %10-20 servis ücreti + işlem bildirimi.',
      'ios', 'Apple StoreKit external purchase entitlement: AB ülkeleri + BR + JP; entitlement başvurusu gerekir.'
    )
  );
end;
$$;

revoke all on function public.admin_get_web_linkout_settings() from public;
grant execute on function public.admin_get_web_linkout_settings() to authenticated;

create or replace function public.admin_set_web_linkout_settings(
  p_enabled boolean,
  p_countries text[] default null,
  p_platforms text[] default null,
  p_url text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before public.finance_settings;
  v_after public.finance_settings;
  v_countries text[];
  v_platforms text[];
  v_url text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('finance.settings');
  if v_reason is null then
    raise exception 'reason_required';
  end if;
  if p_enabled is null then
    raise exception 'invalid_flag';
  end if;

  select * into v_before from public.finance_settings where id = 1 for update;

  -- null = dokunma; '{}' = listeyi boşalt (yani hiçbir yerde gösterme).
  v_countries := case
    when p_countries is null then v_before.web_linkout_countries
    else array(select distinct upper(btrim(x)) from unnest(p_countries) x where btrim(x) <> '')
  end;
  v_platforms := case
    when p_platforms is null then v_before.web_linkout_platforms
    else array(select distinct lower(btrim(x)) from unnest(p_platforms) x where btrim(x) <> '')
  end;
  v_url := coalesce(nullif(btrim(coalesce(p_url, '')), ''), v_before.web_linkout_url);

  if exists (
    select 1 from unnest(coalesce(v_countries, '{}'::text[])) c where c !~ '^[A-Z]{2}$'
  ) then
    raise exception 'invalid_country_code';
  end if;
  if coalesce(array_length(v_countries, 1), 0) > 250 then
    raise exception 'too_many_countries';
  end if;
  if exists (
    select 1 from unnest(coalesce(v_platforms, '{}'::text[])) p where p not in ('ios', 'android')
  ) then
    raise exception 'invalid_platform';
  end if;
  if v_url !~ '^https://[A-Za-z0-9._~-]+(:[0-9]{1,5})?(/|\?|$)' or char_length(v_url) > 300 then
    raise exception 'invalid_linkout_url';
  end if;
  -- Anahtar açıksa en az bir ülke ve bir cihaz listelenmiş olmalı; aksi hâlde
  -- "açık" kelimesi anlamsızdır ve operatör yanlışlıkla tüm mağazayı açar.
  if p_enabled
     and (coalesce(array_length(v_countries, 1), 0) = 0
          or coalesce(array_length(v_platforms, 1), 0) = 0) then
    raise exception 'linkout_needs_country_and_platform';
  end if;

  update public.finance_settings
  set web_linkout_enabled = p_enabled,
      web_linkout_countries = coalesce(v_countries, '{}'::text[]),
      web_linkout_platforms = coalesce(v_platforms, '{}'::text[]),
      web_linkout_url = v_url,
      web_linkout_updated_at = now()
  where id = 1
  returning * into v_after;

  insert into public.finance_audit_log (actor_id, action, entity, details)
  values (
    v_uid, 'web_linkout_settings', 'finance_settings',
    jsonb_build_object(
      'reason', v_reason,
      'before', jsonb_build_object(
        'enabled', v_before.web_linkout_enabled,
        'countries', v_before.web_linkout_countries,
        'platforms', v_before.web_linkout_platforms,
        'url', v_before.web_linkout_url
      ),
      'after', jsonb_build_object(
        'enabled', v_after.web_linkout_enabled,
        'countries', v_after.web_linkout_countries,
        'platforms', v_after.web_linkout_platforms,
        'url', v_after.web_linkout_url
      )
    )
  );

  perform public.admin_log(
    'web_linkout_settings', 'finance_settings', '1',
    jsonb_build_object('enabled', v_before.web_linkout_enabled),
    jsonb_build_object('enabled', v_after.web_linkout_enabled),
    v_reason
  );

  return jsonb_build_object(
    'enabled', v_after.web_linkout_enabled,
    'countries', v_after.web_linkout_countries,
    'platforms', v_after.web_linkout_platforms,
    'url', v_after.web_linkout_url,
    'updated_at', v_after.web_linkout_updated_at
  );
end;
$$;

revoke all on function public.admin_set_web_linkout_settings(
  boolean, text[], text[], text, text
) from public;
grant execute on function public.admin_set_web_linkout_settings(
  boolean, text[], text[], text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228890000', 'web_checkout_linkout_gate')
on conflict (version) do update set name = excluded.name;
