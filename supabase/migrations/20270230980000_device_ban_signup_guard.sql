-- ===========================================================================
-- 20270230980000_device_ban_signup_guard.sql
--
-- Amaç: cihaz banı konan kayıt farmının (2026-12-27: Bengaluru web scripti +
-- Ludhiana Android çiftliği) izlerini yeni kayıtlarda engellemek.
--
-- Mevcut `device_auto_ban_on_link` tetikleyicisi yalnızca uygulama içinden
-- `register_device` ile yazılan `user_devices.device_hash` üzerinden çalışır.
-- Web'den (tarayıcıdan) açılan hesaplar hiç cihaz kaydı yazmadığı ve farm her
-- kayıtta yeni install hash ürettiği için tetiklenmedi. Bu migration kayıt
-- anında (auth.users INSERT) çalışan ikinci bir savunma hattı ekler:
--
--   `signup_guard_on_auth_user` (BEFORE INSERT ON auth.users)
--     → `signup_block_reason(email, meta, created_at)`
--     → eşleşen `signup_block_rules` satırı varsa kayıt exception ile reddedilir.
--
-- Kural türleri:
--   email_domain    : geçici e-posta alan adı (platform bağımsız)
--   birth_boundary  : doğum tarihi = kayıt günü − N yıl (kayıt scriptlerinin
--                     otomatik ürettiği "tam 18 yaş" doğum tarihi)
--   birth_date      : sabit doğum tarihi (platform filtresiyle)
--   signup_ip       : kayıt isteğinin IP'si (yalnız auth tetikleyicisinde
--                     `request.headers` görünürse etkilidir; görünmezse kural
--                     zararsız biçimde eşleşmez)
--   user_agent      : istek UA'sında alt metin (dikkatli kullanılmalı)
--
-- Ayrıca `signup_guard_log` tablosu yalnızca İZİN VERİLEN kayıtlardan örnek
-- yazar (alan adı, platform, doğum tarihi, IP/kaynak, başlık var mı) ve 14 gün
-- sonra temizlenir. Amaç: GoTrue'nun auth tetikleyicisinde `request.headers`
-- GUC'sini sağlayıp sağlamadığını doğrulamak. Engellenen kayıtlar işlem
-- geri alındığı için DB'ye loglanamaz (GoTrue loglarında görünür).
--
-- `litxtech.com` (kurucu/test) adresleri her zaman muaf tutulur.
-- ===========================================================================
begin;

-- ---------------------------------------------------------------------------
-- 1. Engel kuralları
-- ---------------------------------------------------------------------------
create table if not exists public.signup_block_rules (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('email_domain', 'signup_ip', 'user_agent', 'birth_boundary', 'birth_date')),
  value text not null check (length(btrim(value)) between 1 and 120),
  platform text null check (platform is null or platform in ('web', 'ios', 'android')),
  reason text not null,
  case_id uuid references public.device_auto_ban_cases(id) on delete set null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid,
  expires_at timestamptz
);

create unique index if not exists signup_block_rules_key
  on public.signup_block_rules (kind, value, coalesce(platform, ''));

alter table public.signup_block_rules enable row level security;
revoke all on public.signup_block_rules from public, anon, authenticated;
grant all on public.signup_block_rules to service_role;

comment on table public.signup_block_rules is
  'Kayıt anında engellenecek cihaz izleri (e-posta alan adı, doğum sınırı, IP, UA). Yalnız sunucu tarafı okur.';

-- ---------------------------------------------------------------------------
-- 2. İzin verilen kayıt gözlem kaydı (headers GUC doğrulaması)
-- ---------------------------------------------------------------------------
create table if not exists public.signup_guard_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email_domain text,
  platform text,
  birth_date text,
  ip inet,
  ip_source text,
  user_agent text,
  has_headers boolean not null default false
);

create index if not exists signup_guard_log_created_idx on public.signup_guard_log (created_at desc);

alter table public.signup_guard_log enable row level security;
revoke all on public.signup_guard_log from public, anon, authenticated;
grant select on public.signup_guard_log to service_role;

comment on table public.signup_guard_log is
  'Kayıt guard''ının izin verdiği kayıtlardan aldığı örnekler (request.headers görünür mü?). 14 gün tutulur.';

-- ---------------------------------------------------------------------------
-- 3. Kural eşleştirici (saf fonksiyon; tetikleyici ve testler bunu çağırır)
-- ---------------------------------------------------------------------------
create or replace function public.signup_block_reason(
  p_email text,
  p_meta jsonb,
  p_at timestamptz default now()
)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_domain text := public.email_domain_of(p_email);
  v_meta jsonb := coalesce(p_meta, '{}'::jsonb);
  v_platform text := lower(nullif(btrim(coalesce(v_meta ->> 'platform', '')), ''));
  v_birth_raw text := nullif(btrim(coalesce(v_meta ->> 'birth_date', '')), '');
  v_birth date;
  v_day date := (coalesce(p_at, now()) at time zone 'UTC')::date;
  v_headers jsonb := '{}'::jsonb;
  v_ua text;
  v_ip inet;
  v_rule text;
begin
  -- kurucu/test adresleri muaf
  if v_domain = 'litxtech.com' then
    return null;
  end if;

  begin
    v_birth := v_birth_raw::date;
  exception when others then
    v_birth := null;
  end;

  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_ua := lower(coalesce(v_headers ->> 'user-agent', ''));
  begin
    v_ip := public.request_client_ip();
  exception when others then
    v_ip := null;
  end;

  -- a) e-posta alan adı (platform bağımsız)
  select 'email_domain:' || r.value
    into v_rule
  from public.signup_block_rules r
  where r.enabled
    and (r.expires_at is null or r.expires_at > now())
    and r.kind = 'email_domain'
    and r.value = v_domain
  limit 1;
  if v_rule is not null then
    return v_rule;
  end if;

  if v_birth is not null then
    -- b) doğum tarihi = kayıt günü − N yıl (script "tam 18" doğum günü üretir)
    select 'birth_boundary:' || r.value
      into v_rule
    from public.signup_block_rules r
    where r.enabled
      and (r.expires_at is null or r.expires_at > now())
      and r.kind = 'birth_boundary'
      and (r.platform is null or r.platform = coalesce(v_platform, ''))
      and r.value ~ '^[0-9]{1,2}$'
      and v_birth = (v_day - make_interval(years => r.value::int))::date
    limit 1;
    if v_rule is not null then
      return v_rule;
    end if;

    -- c) sabit doğum tarihi
    select 'birth_date:' || r.value
      into v_rule
    from public.signup_block_rules r
    where r.enabled
      and (r.expires_at is null or r.expires_at > now())
      and r.kind = 'birth_date'
      and (r.platform is null or r.platform = coalesce(v_platform, ''))
      and r.value = v_birth::text
    limit 1;
    if v_rule is not null then
      return v_rule;
    end if;
  end if;

  -- d) kayıt IP'si (yalnız başlıklar görünüyorsa)
  if v_ip is not null then
    select 'signup_ip:' || r.value
      into v_rule
    from public.signup_block_rules r
    where r.enabled
      and (r.expires_at is null or r.expires_at > now())
      and r.kind = 'signup_ip'
      and (r.platform is null or r.platform = coalesce(v_platform, ''))
      and r.value = host(v_ip)
    limit 1;
    if v_rule is not null then
      return v_rule;
    end if;
  end if;

  -- e) user agent alt metni
  if v_ua <> '' then
    select 'user_agent:' || r.value
      into v_rule
    from public.signup_block_rules r
    where r.enabled
      and (r.expires_at is null or r.expires_at > now())
      and r.kind = 'user_agent'
      and (r.platform is null or r.platform = coalesce(v_platform, ''))
      and position(lower(r.value) in v_ua) > 0
    limit 1;
    if v_rule is not null then
      return v_rule;
    end if;
  end if;

  return null;
end;
$$;

revoke all on function public.signup_block_reason(text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.signup_block_reason(text, jsonb, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- 4. auth.users BEFORE INSERT tetikleyicisi
-- ---------------------------------------------------------------------------
create or replace function public.signup_guard_on_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_reason text;
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_headers jsonb := '{}'::jsonb;
  v_ip inet;
  v_ua text;
begin
  v_reason := public.signup_block_reason(new.email, v_meta, coalesce(new.created_at, now()));
  if v_reason is not null then
    raise exception 'signup_blocked_device' using errcode = '42501', detail = v_reason;
  end if;

  -- Gözlem: izin verilen kayıtlarda istek başlıkları görünüyor mu?
  -- (Engelleme değildir; hata olursa kayıt akışı bozulmaz.)
  begin
    begin
      v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
    exception when others then
      v_headers := '{}'::jsonb;
    end;
    v_ua := left(lower(coalesce(v_headers ->> 'user-agent', '')), 240);
    begin
      v_ip := public.request_client_ip();
    exception when others then
      v_ip := null;
    end;
    insert into public.signup_guard_log (
      email_domain, platform, birth_date, ip, ip_source, user_agent, has_headers
    )
    values (
      public.email_domain_of(new.email),
      lower(nullif(btrim(coalesce(v_meta ->> 'platform', '')), '')),
      nullif(v_meta ->> 'birth_date', ''),
      v_ip,
      case when v_ip is null then 'none' else coalesce(nullif(public.request_client_ip_source(), ''), 'unknown') end,
      nullif(v_ua, ''),
      v_headers <> '{}'::jsonb
    );
    delete from public.signup_guard_log where created_at < now() - interval '14 days';
  exception when others then
    null;
  end;

  return new;
end;
$$;

revoke all on function public.signup_guard_on_auth_user() from public, anon, authenticated;
grant execute on function public.signup_guard_on_auth_user() to service_role;

drop trigger if exists signup_guard_on_auth_user on auth.users;
create trigger signup_guard_on_auth_user
  before insert on auth.users
  for each row
  execute function public.signup_guard_on_auth_user();

-- ---------------------------------------------------------------------------
-- 5. Geçici e-posta alan adlarını listeye ekle (eksik olanlar)
-- ---------------------------------------------------------------------------
insert into public.disposable_email_domains (domain, note, source)
values
  ('konceptuel.com', 'Bengaluru web kayıt farmı (2026-12-27)', 'device_ban_2026_12_27'),
  ('miaak.com', 'Bengaluru web kayıt farmı (2026-12-27)', 'device_ban_2026_12_27'),
  ('fpmale.com', 'Bengaluru web kayıt farmı (2026-12-27)', 'device_ban_2026_12_27'),
  ('indownx.com', 'Bengaluru web kayıt farmı (2026-12-27)', 'device_ban_2026_12_27')
on conflict (domain) do nothing;

-- ---------------------------------------------------------------------------
-- 6. Kayıt farmı engel kuralları
-- ---------------------------------------------------------------------------
-- 6a) Farmın kullandığı 9 geçici e-posta alan adı (platform bağımsız)
insert into public.signup_block_rules (kind, value, platform, reason)
values
  ('email_domain', 'acebote.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  ('email_domain', 'beykoo.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  ('email_domain', 'getslabel.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  ('email_domain', 'indoroot.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  ('email_domain', 'obcma.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  ('email_domain', 'konceptuel.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  ('email_domain', 'miaak.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  ('email_domain', 'fpmale.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  ('email_domain', 'indownx.com', null, 'Cihaz banı: Bengaluru web kayıt farmı geçici e-posta alan adı'),
  -- 6b) Web kayıt scripti doğum tarihini "kayıt günü − 18 yıl" üretiyor
  ('birth_boundary', '18', 'web', 'Cihaz banı: web kayıt scripti doğum tarihi = kayıt günü − 18 yıl'),
  -- 6c) Android kayıt çiftliği sabit doğum tarihi
  ('birth_date', '2008-01-01', 'android', 'Cihaz banı: Ludhiana Android kayıt çiftliği sabit doğum tarihi'),
  -- 6d) Farmın kayıt IP'leri (headers görünürse etkili)
  ('signup_ip', '171.48.99.29', 'web', 'Cihaz banı: Bengaluru web kayıt farmı IP adresi'),
  ('signup_ip', '49.37.241.31', 'web', 'Cihaz banı: Bengaluru web kayıt farmı IP adresi')
on conflict do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230980000', 'device_ban_signup_guard')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
