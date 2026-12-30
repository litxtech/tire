-- =============================================================================
-- 20270230400000_publisher_program_applications.sql
--
-- Talep: "ayarlar > dil/bölge alanına 'Yayıncı olmak istiyorum' butonu ekle.
-- O sayfada şartlar yazsın (günde 8 saat gelen çağrılara cevap, kullanıcılara
-- saygı gibi temiz notlar), bize 5 adet resmini göndersin, kripto ödeme
-- bilgilerini (ülke, cüzdan, cüzdan ağı, e-posta) yazsın."
--
-- BU GÖÇ YALNIZCA BAŞVURU TARAFIDIR (eklemeli): tablo, kova, kullanıcı RPC'leri.
-- Yönetici ekranı, ödeme ve makbuz onayı 20270230410000 içinde.
--
-- NEREYE OTURUYOR
--   * "Yayıncı" (publisher) = Sigo'nun kendi sözleşmeli çağrı operatörü. Ajans
--     tarafındaki agency_applications / agency_documents akışının birebir
--     muadili, ama kişisel başvuru: ajans kimliği, komisyon planı veya ekip
--     zorunluluğu yok. Kazanç zaten mevcut creators rayı (earnings_ledger /
--     earnings_wallets) üzerinden aktığı için yeni bir cüzdan İCAT EDİLMEDİ;
--     ödeme kısmı withdrawal_requests üzerinden gider.
--   * Kripto adresi: mevcut 20270228860000 rayının is_valid_crypto_address /
--     crypto_address_mask yardımcıları ve aynı asset/ağ listesi kullanılır.
--   * Fotoğraflar: KVKK gereği herkese açık R2'ye değil, özel kovaya
--     (publisher-photos) ve yalnız RPC ile kayıt edilir — agency-documents
--     kalıbı.
--
-- GİZLİLİK: başvuru, fotoğraf ve adres tablolarında RLS açık, hiçbir policy ve
-- GRANT yok; okuma yalnız security definer RPC'lerle olur. Adres kolonu,
-- payout_methods'taki gibi app.erasure='on' iken REDACTED olur.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Durum enum'u
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.publisher_application_status as enum (
    'draft', 'submitted', 'under_review', 'approved', 'rejected', 'withdrawn'
  );
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 2) Program ayarları (tek satır, yönetici kontrolü 20270230410000'de)
-- ---------------------------------------------------------------------------
create table if not exists public.publisher_settings (
  id integer primary key default 1 check (id = 1),
  applications_open boolean not null default true,
  required_photos smallint not null default 5 check (required_photos between 1 and 8),
  default_condition_version text not null default '2026-12',
  updated_at timestamptz not null default now()
);

insert into public.publisher_settings (id) values (1) on conflict (id) do nothing;

alter table public.publisher_settings enable row level security;
revoke all on public.publisher_settings from public, anon, authenticated;
grant select on public.publisher_settings to service_role;

-- ---------------------------------------------------------------------------
-- 3) Şart listesi: sunucuda yaşar, mağaza derlemesi olmadan değiştirilebilir
--    (görev ödülü ve düzen yayınlarındaki "içerik sunucudan gelsin" ilkesi).
-- ---------------------------------------------------------------------------
create table if not exists public.publisher_conditions (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{2,47}$'),
  version text not null default '2026-12',
  body_tr text not null check (char_length(body_tr) between 8 and 400),
  body_en text not null check (char_length(body_en) between 8 and 400),
  ordinal smallint not null check (ordinal between 1 and 20),
  required boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists publisher_conditions_order_idx
  on public.publisher_conditions (version, ordinal);

alter table public.publisher_conditions enable row level security;
revoke all on public.publisher_conditions from public, anon, authenticated;
grant select on public.publisher_conditions to service_role;

insert into public.publisher_conditions (code, version, ordinal, required, body_tr, body_en)
values
  ('availability', '2026-12', 1, true,
   'Günde en az 8 saat boyunca gelen çağrılara cevap verirsin. Planlı olmadığın saatler önceden bellidir.',
   'You answer incoming calls for at least 8 hours a day. Hours you will not cover are agreed in advance.'),
  ('respect', '2026-12', 2, true,
   'Kullanıcılara karşı nazik ve saygılı davranırsın. Hakaret, taciz, ayrımcılık ve baskı kabul edilmez.',
   'You treat every user with respect. Insults, harassment, discrimination and pressure are not tolerated.'),
  ('own_photos', '2026-12', 3, true,
   'Gönderdiğin 5 fotoğrafın tamamı sana ait ve günceldir; başka birinin fotoğrafı kullanılmaz.',
   'All five photos you submit are your own and current; nobody else''s photos are used.'),
  ('accurate_payout', '2026-12', 4, true,
   'Ödeme bilgilerini (ülke, cüzdan adresi, cüzdan ağı, e-posta) doğru verirsin; adres değişirse hemen bildirirsin.',
   'You provide accurate payout details (country, wallet address, network, e-mail) and report any address change immediately.'),
  ('no_off_platform', '2026-12', 5, true,
   'Kullanıcıları platform dışına yönlendirmez, ödeme talep etmez veya dolandırıcılık amaçlı hesap bağlantısı kurmazsın.',
   'You never steer users off the platform, ask for payments outside Sigo, or connect fraud-related accounts.'),
  ('schedule_notice', '2026-12', 6, false,
   'Uzun süre müsait olmayacağını önceden bildirirsin; habersiz kapanma yayıncılık hakkını etkileyebilir.',
   'You give advance notice of extended absence; going silent without notice can affect your publisher status.')
on conflict (code) do update
set body_tr = excluded.body_tr,
    body_en = excluded.body_en,
    ordinal = excluded.ordinal,
    required = excluded.required;

-- ---------------------------------------------------------------------------
-- 4) Başvuru
-- ---------------------------------------------------------------------------
create table if not exists public.publisher_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.publisher_application_status not null default 'draft',
  -- Taslak aşamasında alanlar boş kalabilir (önce fotoğraf yüklemek serbest);
  -- gönderim anındaki bütünlük aşağıdaki tablo kısıtıyla zorunlu tutulur.
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  contact_email text check (
    contact_email is null
    or (char_length(contact_email) between 6 and 160
        and contact_email ~ '^[^@\s]+@[^@\s.]+\.[^@\s]{2,}$')
  ),
  payout_asset text check (payout_asset is null or payout_asset in ('usdt', 'usdc')),
  payout_network text check (payout_network is null or payout_network in ('tron', 'ethereum', 'polygon')),
  payout_address text check (
    -- 'REDACTED': hesap silme tetikleyicisinin yazdığı sabittir (payout_methods
    -- sözleşmesiyle aynı), bu yüzden uzunluk kuralının dışındadır.
    payout_address is null or payout_address = 'REDACTED'
    or char_length(payout_address) between 16 and 120
  ),
  payout_address_masked text,
  about text check (about is null or char_length(btrim(about)) <= 500),
  condition_version text not null default '2026-12',
  accepted_conditions text[] not null default '{}'::text[],
  terms_accepted_at timestamptz,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint publisher_applications_submit_complete check (
    status = 'draft'
    or (
      country_code is not null
      and contact_email is not null
      and payout_asset is not null
      and payout_network is not null
      and payout_address is not null
      and terms_accepted_at is not null
      and submitted_at is not null
    )
  )
);

-- Kişi başına tek açık başvuru; ret/geri çekme sonrası yeniden başvurulabilir.
create unique index if not exists publisher_applications_open_uidx
  on public.publisher_applications (user_id)
  where status in ('draft', 'submitted', 'under_review');

create index if not exists publisher_applications_status_idx
  on public.publisher_applications (status, submitted_at desc nulls last);

drop trigger if exists publisher_applications_set_updated_at on public.publisher_applications;
create trigger publisher_applications_set_updated_at
before update on public.publisher_applications
for each row execute function public.set_updated_at();

alter table public.publisher_applications enable row level security;
revoke all on public.publisher_applications from public, anon, authenticated;
grant select, insert, update, delete on public.publisher_applications to service_role;

comment on table public.publisher_applications is
  'Sigo yayıncılığı kişisel başvuruları: şart onayı, 5 fotoğraf ve kripto ödeme bilgileri. Yalnız RPC üzerinden okunur.';

-- ---------------------------------------------------------------------------
-- 5) Hesap silme: adres kolonu payout_methods sözleşmesiyle aynı REDACTED
--    kuralına tabi (mevcut erasure fonksiyonuna dokunulmaz, tetikleyici eklenir).
-- ---------------------------------------------------------------------------
create or replace function public.publisher_applications_erase_crypto()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(current_setting('app.erasure', true), '') <> 'on' then
    return new;
  end if;
  if new.payout_address is not null then
    new.payout_address := 'REDACTED';
  end if;
  new.payout_address_masked := null;
  new.contact_email := 'deleted-' || new.id::text || '@erased.invalid';
  return new;
end;
$$;

revoke all on function public.publisher_applications_erase_crypto() from public;

drop trigger if exists publisher_applications_erase_crypto on public.publisher_applications;
create trigger publisher_applications_erase_crypto
before update on public.publisher_applications
for each row execute function public.publisher_applications_erase_crypto();

-- ---------------------------------------------------------------------------
-- 6) Fotoğraflar
-- ---------------------------------------------------------------------------
create table if not exists public.publisher_photos (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.publisher_applications (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) between 6 and 300),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  ordinal smallint not null check (ordinal between 1 and 8),
  review_status text not null default 'submitted' check (
    review_status in ('submitted', 'accepted', 'rejected')
  ),
  review_note text check (review_note is null or char_length(review_note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null
);

create index if not exists publisher_photos_application_idx
  on public.publisher_photos (application_id, ordinal);
create index if not exists publisher_photos_user_idx
  on public.publisher_photos (user_id, created_at desc);

alter table public.publisher_photos enable row level security;
revoke all on public.publisher_photos from public, anon, authenticated;
grant select, insert, update, delete on public.publisher_photos to service_role;

-- ---------------------------------------------------------------------------
-- 7) Özel kova + depolama politikaları (agency-documents kalıbı)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'publisher-photos',
  'publisher-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Yol bir başvuruya bağlıysa kullanıcı nesneyi kendisi silemez (yetim temizliği).
create or replace function public.publisher_path_registered(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.publisher_photos ph where ph.storage_path = p_path
  );
$$;

revoke all on function public.publisher_path_registered(text) from public;
grant execute on function public.publisher_path_registered(text) to authenticated;

create or replace function public.publisher_photo_is_reviewer()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  -- Kovadaki fotoğrafları yalnız yönetici paneli ve platform yöneticisi görür;
  -- kyc-documents kalıbı: yayıncıyı inceleme yetkisi olan imzalı bağlantı açabilir.
  select coalesce(
    public.admin_has_permission('publishers.view')
    or public.agency_is_platform_admin((select auth.uid())),
    false
  );
$$;

revoke all on function public.publisher_photo_is_reviewer() from public;
grant execute on function public.publisher_photo_is_reviewer() to authenticated;

drop policy if exists publisher_photos_upload_own on storage.objects;
create policy publisher_photos_upload_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'publisher-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] = 'publishers'
  );

drop policy if exists publisher_photos_read_own_or_admin on storage.objects;
create policy publisher_photos_read_own_or_admin
  on storage.objects for select to authenticated
  using (
    bucket_id = 'publisher-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.publisher_photo_is_reviewer()
    )
  );

drop policy if exists publisher_photos_delete_own on storage.objects;
create policy publisher_photos_delete_own
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'publisher-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.publisher_path_registered(name)
  );

-- ---------------------------------------------------------------------------
-- 8) Şartlar + kendi durumum: başvuru ekranının tek çağrısı
-- ---------------------------------------------------------------------------
create or replace function public.publisher_application_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_app public.publisher_applications;
  v_settings public.publisher_settings;
  v_conditions jsonb;
  v_photos jsonb;
  v_wallet jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_settings from public.publisher_settings where id = 1;

  select coalesce(jsonb_agg(jsonb_build_object(
           'code', c.code,
           'text_tr', c.body_tr,
           'text_en', c.body_en,
           'required', c.required
         ) order by c.ordinal), '[]'::jsonb)
    into v_conditions
    from public.publisher_conditions c
   where c.version = coalesce(v_settings.default_condition_version, '2026-12');

  select * into v_app
    from public.publisher_applications
   where user_id = v_uid
   order by (status = 'approved') desc, created_at desc
   limit 1;

  if v_app.id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', ph.id,
             'path', ph.storage_path,
             'mime_type', ph.mime_type,
             'size_bytes', ph.size_bytes,
             'ordinal', ph.ordinal,
             'review_status', ph.review_status,
             'review_note', ph.review_note
           ) order by ph.ordinal), '[]'::jsonb)
      into v_photos
      from public.publisher_photos ph
     where ph.application_id = v_app.id;

    select jsonb_build_object(
      'available_minor', coalesce(ew.available_minor, 0),
      'pending_minor', coalesce(ew.pending_minor, 0),
      'receivable_minor', coalesce(ew.receivable_minor, 0),
      'withdrawn_minor', coalesce(ew.withdrawn_minor, 0)
    ) into v_wallet
      from (select 1) s
      left join public.earnings_wallets ew on ew.user_id = v_uid;
  else
    v_photos := '[]'::jsonb;
    select jsonb_build_object(
      'available_minor', 0, 'pending_minor', 0,
      'receivable_minor', 0, 'withdrawn_minor', 0
    ) into v_wallet;
  end if;

  return jsonb_build_object(
    'applications_open', coalesce(v_settings.applications_open, true),
    'required_photos', coalesce(v_settings.required_photos, 5),
    'condition_version', coalesce(v_settings.default_condition_version, '2026-12'),
    'conditions', v_conditions,
    'payout_options', coalesce((
      select jsonb_build_object(
        'assets', coalesce(fs.crypto_assets, array['usdt', 'usdc']::text[]),
        'networks', coalesce(fs.crypto_networks, array['tron', 'ethereum', 'polygon']::text[])
      ) from public.finance_settings fs where fs.id = 1
    ), jsonb_build_object(
      'assets', array['usdt', 'usdc']::text[],
      'networks', array['tron', 'ethereum', 'polygon']::text[]
    )),
    'application', case when v_app.id is null then null::jsonb else jsonb_build_object(
      'id', v_app.id,
      'status', v_app.status::text,
      'country_code', v_app.country_code,
      'contact_email', v_app.contact_email,
      'payout_asset', v_app.payout_asset,
      'payout_network', v_app.payout_network,
      'payout_address_masked', v_app.payout_address_masked,
      'about', v_app.about,
      'condition_version', v_app.condition_version,
      'accepted_conditions', to_jsonb(v_app.accepted_conditions),
      'submitted_at', v_app.submitted_at,
      'reviewed_at', v_app.reviewed_at,
      'decision_note', v_app.decision_note,
      'photo_count', (
        select count(*)::int from public.publisher_photos ph
         where ph.application_id = v_app.id
      )
    ) end,
    'photos', v_photos,
    'wallet', v_wallet
  );
end;
$$;

revoke all on function public.publisher_application_state() from public;
grant execute on function public.publisher_application_state() to authenticated;

-- ---------------------------------------------------------------------------
-- 9) Fotoğraf bağlama: önce kovaya yükle, sonra RPC ile kayıtla
-- ---------------------------------------------------------------------------
create or replace function public.publisher_register_photo(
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
  v_path text := btrim(coalesce(p_storage_path, ''));
  v_mime text := lower(btrim(coalesce(p_mime_type, '')));
  v_app public.publisher_applications;
  v_settings public.publisher_settings;
  v_photo public.publisher_photos;
  v_count integer;
  v_next integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_mime not in ('image/jpeg', 'image/png', 'image/webp') then
    raise exception 'invalid_mime_type' using errcode = '22023';
  end if;
  if p_size_bytes is null or p_size_bytes <= 0 or p_size_bytes > 10485760 then
    raise exception 'invalid_file_size' using errcode = '22023';
  end if;
  -- Kullanıcı yalnız kendi klasörüne yükler: <uid>/publishers/<dosya>
  if v_path !~ ('^' || v_uid::text || '/publishers/[A-Za-z0-9 ._/-]{1,220}$') then
    raise exception 'invalid_photo_path' using errcode = '22023';
  end if;

  select * into v_settings from public.publisher_settings where id = 1;

  select * into v_app
    from public.publisher_applications
   where user_id = v_uid
   order by (status = 'approved') desc, created_at desc
   limit 1;

  -- Onaylı bir yayıncı yeni fotoğraf yükleyemez (vitrin fotoğrafı değildir).
  if v_app.id is not null and v_app.status = 'approved' then
    raise exception 'application_approved_locked' using errcode = '42501';
  end if;
  -- Fotoğraf başvuru formundan önce de yüklenebilsin: taslak yoksa açılır.
  if v_app.id is null or v_app.status <> 'draft' then
    insert into public.publisher_applications (user_id, status)
    values (v_uid, 'draft')
    returning * into v_app;
  end if;

  if exists (
    select 1 from public.publisher_photos ph
     where ph.storage_path = v_path
  ) then
    raise exception 'photo_already_registered' using errcode = '23505';
  end if;

  -- Sıra numarası yalnız görsel sıradır (benzersizlik yok): silinen fotoğrafın
  -- yerini doldurmak için sayı kullanılır, eşik de gerçek sayıya bakar.
  -- Önce kotaya bakılır ki sınır aşımı kovadaki nesneye bakmadan reddedilsin.
  select count(*)::int into v_count
    from public.publisher_photos ph
   where ph.application_id = v_app.id;
  if v_count >= coalesce(v_settings.required_photos, 5) then
    raise exception 'photo_limit_reached' using errcode = '22023';
  end if;
  v_next := v_count + 1;

  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'publisher-photos' and o.name = v_path
  ) then
    raise exception 'photo_not_found' using errcode = 'P0002';
  end if;

  insert into public.publisher_photos (application_id, user_id, storage_path,
                                       mime_type, size_bytes, ordinal)
  values (v_app.id, v_uid, v_path, v_mime, p_size_bytes, v_next::smallint)
  returning * into v_photo;

  return jsonb_build_object(
    'id', v_photo.id,
    'ordinal', v_photo.ordinal,
    'path', v_photo.storage_path,
    'application_id', v_photo.application_id,
    'photo_count', v_count + 1,
    'required_photos', coalesce(v_settings.required_photos, 5)
  );
end;
$$;

revoke all on function public.publisher_register_photo(text, text, bigint) from public;
grant execute on function public.publisher_register_photo(text, text, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 10) Fotoğraf kaldırma (yalnız taslak/inceleme öncesi aşamada)
-- ---------------------------------------------------------------------------
create or replace function public.publisher_delete_photo(p_photo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_photo public.publisher_photos;
  v_app public.publisher_applications;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_photo from public.publisher_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found' using errcode = 'P0002';
  end if;
  if v_photo.user_id <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_app from public.publisher_applications where id = v_photo.application_id;
  if v_app.status not in ('draft', 'rejected', 'withdrawn') then
    raise exception 'application_locked' using errcode = '42501';
  end if;

  delete from public.publisher_photos where id = v_photo.id;

  -- Kalan fotoğraflar 1..n olacak şekilde yeniden numaralanır.
  with ranked as (
    select ph.id, row_number() over (order by ph.ordinal) as rn
      from public.publisher_photos ph
     where ph.application_id = v_app.id
  )
  update public.publisher_photos ph
     set ordinal = ranked.rn::smallint
    from ranked
   where ph.id = ranked.id and ph.ordinal <> ranked.rn;

  return jsonb_build_object('removed', v_photo.id, 'remaining', (
    select count(*)::int from public.publisher_photos ph
     where ph.application_id = v_app.id
  ));
end;
$$;

revoke all on function public.publisher_delete_photo(uuid) from public;
grant execute on function public.publisher_delete_photo(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 11) Başvuru kaydı: taslak veya gönderim (agency_apply kalıbı)
-- ---------------------------------------------------------------------------
create or replace function public.publisher_apply(p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_settings public.publisher_settings;
  v_app public.publisher_applications;
  v_status public.account_status;
  v_country text := upper(btrim(coalesce(p_data ->> 'country_code', '')));
  v_email text := lower(btrim(coalesce(p_data ->> 'contact_email', '')));
  v_asset text := lower(btrim(coalesce(p_data ->> 'payout_asset', '')));
  v_network text := lower(btrim(coalesce(p_data ->> 'payout_network', '')));
  v_address text := btrim(coalesce(p_data ->> 'payout_address', ''));
  v_about text := nullif(left(btrim(coalesce(p_data ->> 'about', '')), 500), '');
  v_terms boolean := coalesce((p_data ->> 'terms_accepted')::boolean, false);
  v_submit boolean := coalesce((p_data ->> 'submit')::boolean, false);
  v_accepted text[];
  v_missing integer;
  v_version text;
  v_photos integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid_application_payload' using errcode = '22023';
  end if;

  select * into v_settings from public.publisher_settings where id = 1;

  select status into v_status from public.profiles_private where user_id = v_uid;
  if v_status is distinct from 'active' then
    raise exception 'account_not_active' using errcode = '42501';
  end if;
  if not public.account_is_person(v_uid) then
    raise exception 'account_not_person' using errcode = '42501';
  end if;

  select * into v_app
    from public.publisher_applications
   where user_id = v_uid
     and status in ('draft', 'submitted', 'under_review')
   order by created_at desc
   limit 1;

  if v_app.id is not null and v_app.status <> 'draft' then
    raise exception 'application_already_submitted' using errcode = '22023';
  end if;
  if not coalesce(v_settings.applications_open, true) and (v_app.id is null or v_submit) then
    raise exception 'applications_closed' using errcode = '42501';
  end if;

  if v_country !~ '^[A-Z]{2}$'
     or not exists (select 1 from public.countries c where c.code = v_country and c.active) then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s.]+\.[^@\s]{2,}$' or char_length(v_email) > 160 then
    raise exception 'invalid_contact_email' using errcode = '22023';
  end if;
  if not public.is_valid_crypto_address(v_asset, v_network, v_address) then
    raise exception 'invalid_wallet_address' using errcode = '22023';
  end if;

  v_version := coalesce(v_settings.default_condition_version, '2026-12');
  select coalesce(array_agg(distinct lower(btrim(value))), '{}'::text[])
    into v_accepted
    from jsonb_array_elements_text(coalesce(p_data -> 'accepted_conditions', '[]'::jsonb)) value
   where btrim(value) <> '';

  -- Zorunlu şartların tamamı bu sürümde ve listede olmalı.
  select count(*) into v_missing
    from public.publisher_conditions c
   where c.version = v_version
     and c.required
     and not (c.code = any (v_accepted));

  if v_submit and (v_missing > 0 or not v_terms) then
    raise exception 'conditions_required' using errcode = '22023';
  end if;

  if v_app.id is null then
    insert into public.publisher_applications (
      user_id, status, country_code, contact_email, payout_asset, payout_network,
      payout_address, payout_address_masked, about, condition_version, accepted_conditions
    )
    values (
      v_uid, 'draft', v_country, v_email, v_asset, v_network, v_address,
      public.crypto_address_mask(v_address), coalesce(v_about, ''), v_version, v_accepted
    )
    returning * into v_app;
  else
    update public.publisher_applications
       set country_code = v_country,
           contact_email = v_email,
           payout_asset = v_asset,
           payout_network = v_network,
           payout_address = v_address,
           payout_address_masked = public.crypto_address_mask(v_address),
           about = coalesce(v_about, about),
           condition_version = v_version,
           accepted_conditions = v_accepted
     where id = v_app.id
     returning * into v_app;
  end if;

  if v_submit then
    select count(*) into v_photos
      from public.publisher_photos ph
     where ph.application_id = v_app.id;
    if v_photos < coalesce(v_settings.required_photos, 5) then
      raise exception 'photos_required' using errcode = '22023';
    end if;

    update public.publisher_applications
       set status = 'submitted',
           terms_accepted_at = coalesce(terms_accepted_at, now()),
           submitted_at = now(),
           decision_note = null,
           reviewed_at = null,
           reviewed_by = null
     where id = v_app.id
     returning * into v_app;
  end if;

  return jsonb_build_object(
    'id', v_app.id,
    'status', v_app.status::text,
    'photo_count', (
      select count(*)::int from public.publisher_photos ph
       where ph.application_id = v_app.id
    ),
    'required_photos', coalesce(v_settings.required_photos, 5),
    'missing_conditions', v_missing
  );
end;
$$;

revoke all on function public.publisher_apply(jsonb) from public;
grant execute on function public.publisher_apply(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 12) Başvuruyu geri çekme
-- ---------------------------------------------------------------------------
create or replace function public.publisher_withdraw_application()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_app public.publisher_applications;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_app
    from public.publisher_applications
   where user_id = v_uid and status in ('submitted', 'under_review')
   order by created_at desc
   limit 1;

  if v_app.id is null then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;

  update public.publisher_applications
     set status = 'withdrawn', decision_note = null
   where id = v_app.id
   returning * into v_app;

  return jsonb_build_object('id', v_app.id, 'status', v_app.status::text);
end;
$$;

revoke all on function public.publisher_withdraw_application() from public;
grant execute on function public.publisher_withdraw_application() to authenticated;

-- -----------------------------------------------------------------------------
-- Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230400000', 'publisher_program_applications')
on conflict (version) do update set name = excluded.name;
