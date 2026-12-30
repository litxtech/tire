-- Hoş geldin araması: yeni kaybolan hesapların ilk görüşmesinde ilk 2 dakikanın
-- bedelini platform üstlenir, aranan kişi normal kazancını + cevaplama
-- hediyesi olarak 50 cent alır.
--
-- Model (ikili "coin hediye et" değil, "dakika kapama"):
--   * calls.welcome_minutes  → aramanın kaç dakikasının platform tarafından
--     kapatıldığı, arama kurulurken dondurulan anlık görüntü.
--   * call_charges.welcome_coins → o dakikalar için hesaplanan ama arayanın
--     cüzdanından DÜŞÜLMEYEN coin toplamı. charged_coins anlamsal olarak
--     "arayanın gerçekten ödediği" olmaya devam eder, bu yüzden hoş geldin
--     dakikalarında büyümaz.
--   * Kazanç/komisyon satırları normal dakikayla birebir aynı işler: aranan
--     kişi fiyatın normal net payını kazanır. 50 cent ise ayrı bir
--     earnings_ledger 'welcome_bonus' satırıdır (komisyon 0), bu sayede
--     dakikalık kazanç mutabakatı bozulmaz ve mevcut 72 saatlik bekleme /
--     haftalık ödeme hattı hediyeyi de otomatik serbest bırakır.
--   * Hediye, ilk HOŞ GELDİN dakikası gerçekten ücretlendirildiğinde yazılır.
--     Ücretlendirme yalnızca Worker LiveKit odasında iki gerçek katılımcıyı
--     doğrularsa işler; yani "aç-kapat" yaparak hediye toplanamaz.
--
-- Suistimal kilidi tek bir cihaz parmak izine dayanmaz (user_device_stable
-- yaygın olarak aynı model telefonlarda çakışıyor ve kapsamı çok düşük):
--   1) hesap başına tek hak,
--   2) KURULUM kimliği başına tek hak: user_devices.device_hash (uygulama
--      içinde AsyncStorage'da tutulan kalıcı rastgele imza — aynı uygulamada
--      açılan ikinci hesap aynı hash'i gönderir) ve user_device_stable.install_hash.
--      Bu anahtarlar rassalolduğu için yanlış pozitife yol açmaz.
--   3) donanım/küme imzaları (stable_hash, hardware_key) yalnızca GÜNLÜK
--      sayılır: aynı model + şehir kümesinde günde en fazla 4 hak. Çakışan
--      imzalar gerçek kişileri kalıcı olarak dışarıda bırakmasın diye.
--   4) kayit risk skoru, emülatör ve tek kullanımlık posta işaretleri,
--   5) arayan ile arananın aynı cihazı paylaşması halinde hak ve hediye yok,
--   6) günlük hediye bütçesi ve yönetim paneli kapatisi.
begin;

-- ---------------------------------------------------------------------------
-- 1) Kolonlar
-- ---------------------------------------------------------------------------
alter table public.calls
  add column if not exists welcome_minutes smallint not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'calls_welcome_minutes_check'
  ) then
    alter table public.calls
      add constraint calls_welcome_minutes_check check (welcome_minutes between 0 and 10);
  end if;
end $$;

comment on column public.calls.welcome_minutes is
  'Bu aramada platform tarafından kapatılan dakika sayısı (0 = hoş geldin hakkı kullanılmadı).';

alter table public.call_charges
  add column if not exists welcome_coins integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'call_charges_welcome_coins_check'
  ) then
    alter table public.call_charges
      add constraint call_charges_welcome_coins_check check (welcome_coins >= 0);
  end if;
end $$;

comment on column public.call_charges.welcome_coins is
  'Arayanın cüzdanından düşülmeyen, platform tarafından karşılanan dakika bedeli toplamı.';

-- ---------------------------------------------------------------------------
-- 2) Ayar satırı (tek satır, yönetimden düzenlenebilir)
--    PARA BİRİMİ: bu tablodaki *_minor sütunları ABD senti'dir (100 = 1 $),
--    earnings_ledger / earnings_wallets ile aynı gelenek. 1 coin = 1 cent.
-- ---------------------------------------------------------------------------
create table if not exists public.welcome_call_settings (
  id                    boolean primary key default true check (id),
  enabled               boolean   not null default true,
  free_minutes          smallint  not null default 2 check (free_minutes between 0 and 10),
  bonus_minor           bigint    not null default 50 check (bonus_minor between 0 and 100000),
  max_account_age_hours integer   not null default 72 check (max_account_age_hours > 0),
  max_install_grants    smallint  not null default 1 check (max_install_grants >= 1),
  max_cluster_per_day   smallint  not null default 4 check (max_cluster_per_day >= 1),
  max_risk_score        smallint  not null default 55 check (max_risk_score between 0 and 100),
  daily_budget_minor    bigint    not null default 0 check (daily_budget_minor between 0 and 100000000),
  updated_at            timestamptz not null default now(),
  updated_by            uuid
);
comment on table public.welcome_call_settings is
  'Hoş geldin araması ayarları: ücretsiz dakika, cevaplama hediyesi (USD senti), tazelik penceresi ve cihaz/limit kilitleri.';
comment on column public.welcome_call_settings.bonus_minor is
  'Aranan kişiye cevap için verilen hediye, USD senti. 50 = 0,50 $ = 50 coin. Micros değil!';
comment on column public.welcome_call_settings.daily_budget_minor is
  'Günlük hediye bütçesi, USD senti. 0 = sınırsız.';

insert into public.welcome_call_settings (id) values (true)
on conflict (id) do nothing;

-- Eski sürümde bonus_minor micros sanılarak 500000 yazılmıştı; düzelt.
update public.welcome_call_settings
   set bonus_minor = 50
 where id = true and bonus_minor > 100000;

-- Eski kurulumlarda varsayılan/üst sınır farklıydı; güvenliği eşitle.
do $$
begin
  if exists (
    select 1 from pg_constraint
     where conrelid = 'public.welcome_call_settings'::regclass
       and conname = 'welcome_call_settings_bonus_minor_check'
       and pg_get_constraintdef(oid) <> 'CHECK (((bonus_minor >= 0) AND (bonus_minor <= 100000)))'
  ) then
    alter table public.welcome_call_settings
      drop constraint welcome_call_settings_bonus_minor_check;
    alter table public.welcome_call_settings
      add constraint welcome_call_settings_bonus_minor_check check (bonus_minor between 0 and 100000);
  end if;
  if exists (
    select 1 from pg_constraint
     where conrelid = 'public.welcome_call_settings'::regclass
       and conname = 'welcome_call_settings_daily_budget_minor_check'
       and pg_get_constraintdef(oid) <> 'CHECK (((daily_budget_minor >= 0) AND (daily_budget_minor <= 100000000)))'
  ) then
    alter table public.welcome_call_settings
      drop constraint welcome_call_settings_daily_budget_minor_check;
    alter table public.welcome_call_settings
      add constraint welcome_call_settings_daily_budget_minor_check check (daily_budget_minor between 0 and 100000000);
  end if;
end
$$;

alter table public.welcome_call_settings alter column bonus_minor set default 50;

-- ---------------------------------------------------------------------------
-- 2b) Hediyenin Dolar karşılığı (arayüz/push metinleri için tek kaynak)
-- ---------------------------------------------------------------------------
create or replace function public.welcome_call_bonus_usd()
returns numeric
language sql
stable
set search_path = public, pg_temp
as $fn$
  select round(coalesce((select s.bonus_minor from public.welcome_call_settings s where s.id = true), 0) / 100.0, 2)
$fn$;

comment on function public.welcome_call_bonus_usd() is
  'welcome_call_settings.bonus_minor (USD senti) değerini Dolar olarak döndürür.';

create or replace function public.welcome_call_bonus_text()
returns text
language sql
stable
set search_path = public, pg_temp
as $fn$
  select to_char(public.welcome_call_bonus_usd(), 'FM999999990.00')
$fn$;

comment on function public.welcome_call_bonus_text() is
  'Hediye tutarının arayüz/push metni biçimi: 50 cent -> "0.50".';

-- ---------------------------------------------------------------------------
-- 3) Hak kaydı (hesap başına tek satır)
-- ---------------------------------------------------------------------------
create table if not exists public.welcome_call_grants (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  status          text not null default 'reserved'
                    check (status in ('available', 'reserved', 'consumed')),
  minutes         smallint not null check (minutes between 0 and 10),
  call_id         uuid references public.calls (id) on delete set null,
  install_key     text,
  device_keys     text[] not null default '{}',
  bonus_minor     bigint not null default 0 check (bonus_minor between 0 and 100000),
  bonus_ledger_id uuid,
  snapshot        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  used_at         timestamptz,
  updated_at      timestamptz not null default now()
);
comment on table public.welcome_call_grants is
  'Hoş geldin araması hakkı: durum, hakkın bağlandığı arama, cihaz anahtarları ve aranan kişiye yazılan hediye kaydı.';
comment on column public.welcome_call_grants.bonus_minor is
  'Aranan kişiye yazılacak hediye, USD senti (50 = 0,50 $).';

-- Eski kurulumlarda alt sınır kontrolü vardı; üst sınır güvenliği için eşitle.
do $$
begin
  -- once mevcut hatali degerleri (micros sanilanan 500000) duzelt, sonra kilidi koy.
  update public.welcome_call_grants
     set bonus_minor = 50
   where bonus_minor > 100000;

  update public.welcome_call_grants
     set snapshot = jsonb_set(snapshot, '{bonus_minor}', to_jsonb(bonus_minor))
   where snapshot ? 'bonus_minor'
     and coalesce(snapshot ->> 'bonus_minor', '0') ~ '^[0-9]+$'
     and (snapshot ->> 'bonus_minor')::bigint > 100000;

  if exists (
    select 1 from pg_constraint
     where conrelid = 'public.welcome_call_grants'::regclass
       and conname = 'welcome_call_grants_bonus_minor_check'
       and pg_get_constraintdef(oid) <> 'CHECK (((bonus_minor >= 0) AND (bonus_minor <= 100000)))'
  ) then
    alter table public.welcome_call_grants
      drop constraint welcome_call_grants_bonus_minor_check;
    alter table public.welcome_call_grants
      add constraint welcome_call_grants_bonus_minor_check check (bonus_minor between 0 and 100000);
  end if;
end
$$;

create index if not exists welcome_call_grants_call_idx
  on public.welcome_call_grants (call_id);
create index if not exists welcome_call_grants_install_idx
  on public.welcome_call_grants (install_key) where install_key is not null;
create index if not exists welcome_call_grants_keys_idx
  on public.welcome_call_grants using gin (device_keys);
create index if not exists welcome_call_grants_used_idx
  on public.welcome_call_grants (used_at) where used_at is not null;

-- ---------------------------------------------------------------------------
-- 4) RLS + yetkiler: tablolar yalnızca sunucu (service_role) tarafından görülür
-- ---------------------------------------------------------------------------
alter table public.welcome_call_settings enable row level security;
alter table public.welcome_call_grants enable row level security;

revoke all on table public.welcome_call_settings from anon, authenticated;
revoke all on table public.welcome_call_grants from anon, authenticated;
grant select, insert, update, delete on table public.welcome_call_settings to service_role;
grant select, insert, update, delete on table public.welcome_call_grants to service_role;

-- ---------------------------------------------------------------------------
-- 5) Cihaz anahtarları
--    i: kullanıcı uygulamada kalıcı tutulan kurulum imzası (user_devices)
--    s: kayıt cihaz raporundaki kurulum imzası (user_device_stable)
--    h: donanımdan türetilen kalıcı imza (aynı modelde çakışabilir)
--    w: model + işletim sistemi + ülke + şehir küme imzası (çakışabilir)
-- ---------------------------------------------------------------------------
create or replace function public.welcome_call_device_keys(p_user_id uuid)
returns text[]
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select coalesce(
    array_agg(distinct k order by k) filter (where k is not null and k <> ''),
    '{}'::text[]
  )
  from (
    select 'i:' || lower(btrim(d.device_hash)) as k
      from public.user_devices d
     where d.user_id = p_user_id
       and coalesce(btrim(d.device_hash), '') <> ''
    union all
    select 's:' || lower(btrim(st.install_hash))
      from public.user_device_stable st
     where st.user_id = p_user_id
       and coalesce(btrim(st.install_hash), '') <> ''
    union all
    select 'h:' || lower(btrim(st.stable_hash))
      from public.user_device_stable st
     where st.user_id = p_user_id
       and coalesce(btrim(st.stable_hash), '') <> ''
    union all
    select 'w:' || lower(btrim(st.hardware_key))
      from public.user_device_stable st
     where st.user_id = p_user_id
       and coalesce(btrim(st.hardware_key), '') <> ''
  ) keys;
$$;

-- ---------------------------------------------------------------------------
-- 6) Uygunluk durumu: hem istemciye gösterim hem arama kurarken kapıdır.
--    Yanıtında reddetme sebepleri de taşınır (admin incelemesi için).
-- ---------------------------------------------------------------------------
create or replace function public.welcome_call_state(p_user_id uuid, p_callee_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
declare
  v_cfg public.welcome_call_settings;
  v_grant public.welcome_call_grants;
  v_created timestamptz;
  v_email text;
  v_keys text[];
  v_install_keys text[];
  v_cluster_keys text[];
  v_callee_keys text[];
  v_other_keys text[];
  v_risk jsonb;
  v_install_used integer := 0;
  v_cluster_today integer := 0;
  v_bonus_today bigint := 0;
  v_score integer := 0;
  v_reasons text[] := '{}';
begin
  select * into v_cfg from public.welcome_call_settings where id = true;
  if v_cfg is null then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0, 'bonus_minor', 0,
      'reasons', array['ayar-tanimli']::text[]
    );
  end if;

  if not v_cfg.enabled or v_cfg.free_minutes <= 0
     or not public.feature_enabled('calls.welcome_minutes') then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0, 'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['kapali']::text[]
    );
  end if;

  if p_user_id is null then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0, 'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['hesap-yok']::text[]
    );
  end if;

  select * into v_grant from public.welcome_call_grants where user_id = p_user_id;

  select u.created_at, u.email
    into v_created, v_email
    from auth.users u
   where u.id = p_user_id;

  if v_created is null then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0, 'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['hesap-yok']::text[]
    );
  end if;

  -- Hak tek seferliktir: kullanılan hesap için başka arama hakkı doğmaz.
  if v_grant.user_id is not null and v_grant.status = 'consumed' then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0,
      'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['hak-kullanildi']::text[],
      'grant_status', v_grant.status,
      'used_at', v_grant.used_at,
      'call_id', v_grant.call_id
    );
  end if;

  v_keys := public.welcome_call_device_keys(p_user_id);
  v_install_keys := coalesce(array(
    select k from unnest(v_keys) k where left(k, 2) in ('i:', 's:')
  ), '{}'::text[]);
  v_cluster_keys := coalesce(array(
    select k from unnest(v_keys) k where left(k, 2) in ('h:', 'w:')
  ), '{}'::text[]);

  -- a) tazeli̇k penceresi
  if v_created < now() - make_interval(hours => v_cfg.max_account_age_hours) then
    v_reasons := v_reasons || array['yas-penceresi'];
  end if;

  -- b) ajans kimliği ve ajans alt hesapları hoş geldin hakkı kullanamaz
  if public.account_is_agency_identity(p_user_id) then
    v_reasons := v_reasons || array['ajans-hesabi'];
  end if;

  -- c) yasakli/gizli hesaplar
  if not exists (
    select 1 from public.profiles_private pp
     where pp.user_id = p_user_id and pp.status = 'active'
  ) then
    v_reasons := v_reasons || array['hesap-aktif-degil'];
  end if;

  -- d) aynı kurulumda başka hesap hak kullandı mi
  if cardinality(v_install_keys) > 0 then
    select count(distinct g.user_id)::int into v_install_used
      from public.welcome_call_grants g
     where g.user_id <> p_user_id
       and g.device_keys && v_install_keys;
    if v_install_used >= v_cfg.max_install_grants then
      v_reasons := v_reasons || array['ayni-kurulum'];
    end if;
  end if;

  -- e) çakışabilen donanim izleri gunluk sinirilir
  if cardinality(v_cluster_keys) > 0 then
    select count(distinct g.user_id)::int into v_cluster_today
      from public.welcome_call_grants g
     where g.user_id <> p_user_id
       and g.device_keys && v_cluster_keys
       and g.created_at >= date_trunc('day', now());
    if v_cluster_today >= v_cfg.max_cluster_per_day then
      v_reasons := v_reasons || array['cihaz-kumesi'];
    end if;
  end if;

  -- f) emulatör
  if exists (
    select 1 from public.user_device_stable st
     where st.user_id = p_user_id and coalesce(st.is_emulator, false)
  ) then
    v_reasons := v_reasons || array['emulator'];
  end if;

  -- g) kayit risk skoru (tek kullanimlik posta, metadata, oturum yokluğu vb.)
  v_risk := public.signup_account_risk_score(p_user_id);
  v_score := coalesce(nullif(v_risk ->> 'score', '')::integer, 0);
  if v_score > v_cfg.max_risk_score then
    v_reasons := v_reasons || array['kayit-riski'];
  end if;

  -- h) kendi kendine kazanci engelle: ayni cihazdaki iki hesap arasinda
  --    hos geldin aramasi ve 50 cent hediyesi islemez.
  if p_callee_id is not null and p_callee_id <> p_user_id then
    v_callee_keys := public.welcome_call_device_keys(p_callee_id);
    v_other_keys := coalesce(array(
      select k from unnest(v_keys) k
       where k in (select unnest(coalesce(v_callee_keys, '{}'::text[])))
    ), '{}'::text[]);
    if cardinality(v_other_keys) > 0 then
      v_reasons := v_reasons || array['aranan-ayni-cihaz'];
    end if;
  end if;

  -- i) gunluk platform butcesi (0 = sinirsiz)
  if v_cfg.daily_budget_minor > 0 then
    select coalesce(sum(bonus_minor), 0) into v_bonus_today
      from public.welcome_call_grants
     where status = 'consumed'
       and used_at >= date_trunc('day', now());
    if v_bonus_today + v_cfg.bonus_minor > v_cfg.daily_budget_minor then
      v_reasons := v_reasons || array['gunluk-butce'];
    end if;
  end if;

  return jsonb_build_object(
    'eligible', cardinality(v_reasons) = 0,
    'minutes', case when cardinality(v_reasons) = 0 then v_cfg.free_minutes else 0 end,
    'bonus_minor', v_cfg.bonus_minor,
    'reasons', v_reasons,
    'grant_status', coalesce(v_grant.status, 'yok'),
    'risk_score', v_score,
    'risk_reasons', coalesce(v_risk -> 'reasons', '[]'::jsonb),
    'email_domain', public.email_domain_of(v_email),
    'device_keys', v_keys,
    'install_key', (select k from unnest(v_install_keys) k limit 1),
    'account_created_at', v_created,
    'account_age_hours', floor(extract(epoch from (now() - v_created)) / 3600)::integer,
    'expires_at', v_created + make_interval(hours => v_cfg.max_account_age_hours),
    'install_used', v_install_used,
    'cluster_today', v_cluster_today,
    'bonus_today', v_bonus_today,
    'grant_call_id', v_grant.call_id
  );
end $$;

-- ---------------------------------------------------------------------------
-- 7) Rezervasyon: arama kurulurken hak bağlanır, arama satiri olusunca eklenir.
-- ---------------------------------------------------------------------------
create or replace function public.welcome_call_reserve(
  p_caller_id uuid,
  p_callee_id uuid,
  p_price smallint default 0
)
returns smallint
language plpgsql
volatile
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
declare
  v_cfg public.welcome_call_settings;
  v_state jsonb;
  v_minutes smallint := 0;
begin
  if p_caller_id is null or coalesce(p_price, 0) <= 0 then
    return 0;
  end if;

  select * into v_cfg from public.welcome_call_settings where id = true;
  if v_cfg is null or not v_cfg.enabled or v_cfg.free_minutes <= 0 then
    return 0;
  end if;
  if not public.feature_enabled('calls.welcome_minutes') then
    return 0;
  end if;

  -- Onceki aramada hak tuketlenmediyse (arama yanitlanmadi/cagrı düstü) geri al.
  update public.welcome_call_grants g
     set status = 'available', call_id = null, updated_at = now()
   where g.user_id = p_caller_id
     and g.status = 'reserved'
     and (
       g.call_id is null
       or not exists (
         select 1 from public.calls c
          where c.id = g.call_id and c.status in ('ringing', 'accepted')
       )
     );

  v_state := public.welcome_call_state(p_caller_id, p_callee_id);
  if not coalesce((v_state ->> 'eligible')::boolean, false) then
    return 0;
  end if;

  v_minutes := coalesce((v_state ->> 'minutes')::smallint, 0);
  if v_minutes <= 0 then
    return 0;
  end if;

  insert into public.welcome_call_grants as g (
    user_id, status, minutes, call_id, install_key, device_keys, bonus_minor, snapshot, updated_at
  )
  values (
    p_caller_id,
    'reserved',
    v_minutes,
    null,
    nullif(v_state ->> 'install_key', ''),
    coalesce((
      select array_agg(k) from jsonb_array_elements_text(coalesce(v_state -> 'device_keys', '[]'::jsonb)) k
    ), '{}'::text[]),
    v_cfg.bonus_minor,
    v_state - 'device_keys',
    now()
  )
  on conflict (user_id) do update
    set status = 'reserved',
        minutes = excluded.minutes,
        call_id = null,
        install_key = coalesce(excluded.install_key, g.install_key),
        device_keys = case
          when cardinality(excluded.device_keys) > 0 then excluded.device_keys
          else g.device_keys
        end,
        bonus_minor = excluded.bonus_minor,
        snapshot = excluded.snapshot,
        updated_at = now()
    where g.status = 'available'
  returning g.minutes into v_minutes;

  return coalesce(v_minutes, 0);
end $$;

-- Arama satiri olustuktan sonra hak o aramaya baglanir (push metni ve
-- kazanc hediyesi bu bag uzerindan dogrulanir).
create or replace function public.welcome_call_attach(p_call_id uuid, p_caller_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  update public.welcome_call_grants
     set call_id = p_call_id, updated_at = now()
   where user_id = p_caller_id
     and status = 'reserved'
     and call_id is null;
end $$;

-- Ilk hos geldin dakikasi ucretlendirildiginde hak tuketilmis sayilir.
create or replace function public.welcome_call_consume(p_call_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  update public.welcome_call_grants
     set status = 'consumed',
         used_at = coalesce(used_at, now()),
         updated_at = now()
   where call_id = p_call_id
     and status = 'reserved';
end $$;

-- Hic ucretlenmeyen arama haki tuketmez: yanitlanmadi, iptal edildi, sure doldu.
create or replace function public.welcome_call_on_call_end()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if new.billing_started_at is null and new.status not in ('ringing', 'accepted') then
    update public.welcome_call_grants
       set status = 'available', call_id = null, updated_at = now()
     where call_id = new.id
       and status = 'reserved';
  end if;
  return new;
end $$;

drop trigger if exists welcome_call_on_call_end on public.calls;
create trigger welcome_call_on_call_end
  after update of status on public.calls
  for each row execute function public.welcome_call_on_call_end();

-- ---------------------------------------------------------------------------
-- 8) Kazanc turu: hediye, duzeltme ile karismasin diye kendi degerini yazar
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_type t join pg_enum e on e.enumtypid = t.oid
     where t.typname = 'earnings_entry_type' and e.enumlabel = 'welcome_bonus'
  ) then
    alter type public.earnings_entry_type add value 'welcome_bonus';
  end if;
end
$$;

-- 'welcome_bonus': yeni uyenin hos geldin aramasini yanitlayan kisiye yazilan
-- sabit hediyedir; komisyon yazilmaz ve yalnizca ilk ucretlendirilen hos geldin
-- dakikasinca bir kez uretilir.

-- ---------------------------------------------------------------------------
-- 9) Mevcut fonksiyonlara hos geldin destegi
-- ---------------------------------------------------------------------------

-- 9a) charge_call_minute: kapsanan dakikada arayanin cuzdanindan coin duser;
--     aranan kisinin kazanci ve komisyonu normal dakika ile birebir aynidir.
create or replace function public.charge_call_minute(p_call_id uuid, p_minute_no integer)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_call public.calls;
  v_charge public.call_charges;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_grant public.welcome_call_grants;
  v_price bigint;
  v_rate smallint;
  v_fx bigint;
  v_billed_minutes integer;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_commission_coins bigint;
  v_net_coins bigint;
  v_gross_minor bigint;
  v_commission_minor bigint;
  v_net_minor bigint;
  v_bonus_coins bigint := 0;
  v_bonus_text text;
  v_bonus_id uuid;
  v_welcome boolean := false;
  v_earnings_status public.earnings_status := 'not_applicable';
  v_commission_status public.commission_status := 'pending_configuration';
begin
  if p_minute_no is null or p_minute_no < 1 then
    raise exception 'invalid_minute_number' using errcode = '22023';
  end if;

  -- Görüşme satırı kilitlenir: arayan (10 sn) ve aranan (30 sn) heartbeat'leri
  -- aynı dakikaya aynı anda dokunamaz.
  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;

  -- Ücretlendirmesi hiç başlamamış (yanıtlanmamış) görüşme için coin düşmez.
  if v_call.billing_started_at is null then
    return false;
  end if;

  v_price := v_call.price_per_minute::bigint;

  -- Hoş geldin dakikası: bedeli platform karşılar, arayan ödemez.
  v_welcome := coalesce(v_call.welcome_minutes, 0) > 0
               and p_minute_no <= v_call.welcome_minutes;

  select * into v_charge
  from public.call_charges
  where call_id = p_call_id;

  v_billed_minutes := coalesce(floor(v_charge.billed_seconds / 60)::integer, 0);

  if v_billed_minutes >= p_minute_no then
    return true;                        -- bu dakika zaten ödenmiş
  end if;

  if p_minute_no > v_billed_minutes + 1 then
    return false;                       -- sıralı ilerlenir, dakika atlanmaz
  end if;

  perform public.ensure_finance_accounts(v_call.caller_id);

  select * into v_wallet
  from public.coin_wallets
  where user_id = v_call.caller_id
  for update;

  -- Peşin model: dakika ödenemiyorsa görüşme sınırda durur, borç yazılmaz.
  -- Platformun kapattigi dakika bu kapidan muaftir.
  if not v_welcome
     and coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0) < v_price then
    return false;
  end if;

  select * into v_settings
  from public.finance_settings
  where id = 1;

  if v_welcome then
    v_bonus_used := 0;
    v_purchased_used := 0;
  elsif coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(coalesce(v_wallet.bonus_coins, 0), 0), v_price), 0);
    v_purchased_used := v_price - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(coalesce(v_wallet.purchased_coins, 0), 0), v_price), 0);
    v_bonus_used := v_price - v_purchased_used;
  end if;

  -- Komisyon oranı ve coin/USD kuru İlk dakikada belirlenip call_charges
  -- satırına dondurulur; sonraki dakikalar aynı değerlerle büyür. Böylece
  -- ayarlar görüşme ortasında değişse bile kazanç satırı tutarlı kalır ve
  -- net + komisyon = gross kontrolü bozulmaz.
  if v_charge.id is null then
    v_rate := public.commission_rate_at(coalesce(v_call.answered_at, v_call.created_at));
    v_fx := v_settings.usd_per_coin_micros;
  else
    v_rate := v_charge.commission_rate_bps;
    v_fx := v_charge.usd_per_coin_micros;
  end if;

  if v_rate is null or v_fx is null then
    v_earnings_status := 'pending_configuration';
    v_commission_status := 'pending_configuration';
  else
    v_commission_coins := ((v_price * v_rate) + 5000) / 10000;
    v_net_coins := v_price - v_commission_coins;
    v_gross_minor := ((v_price * v_fx) + 5000) / 10000;
    v_commission_minor := ((v_gross_minor * v_rate) + 5000) / 10000;
    v_net_minor := v_gross_minor - v_commission_minor;
    v_earnings_status := 'pending';
    v_commission_status := 'accrued';
  end if;

  -- Aşağıdaki üç özet satır güncellemesi için sadece-artan izin yakılır.
  perform set_config('app.call_billing_tick', 'on', true);

  if v_charge.id is null then
    insert into public.call_charges (
      call_id, caller_id, callee_id, price_per_minute, billed_seconds,
      computed_coins, charged_coins, shortfall_coins,
      bonus_coins_spent, purchased_coins_spent, welcome_coins,
      commission_rate_bps, usd_per_coin_micros, earnings_status
    )
    values (
      v_call.id, v_call.caller_id, v_call.callee_id, v_call.price_per_minute,
      p_minute_no * 60,
      case when v_welcome then 0 else v_price::integer end,
      case when v_welcome then 0 else v_price::integer end,
      0,
      v_bonus_used::integer, v_purchased_used::integer,
      case when v_welcome then v_price::integer else 0 end,
      v_rate, v_fx, v_earnings_status
    )
    on conflict (call_id) do nothing
    returning * into v_charge;

    if v_charge.id is null then
      select * into v_charge from public.call_charges where call_id = p_call_id;
    end if;
  else
    update public.call_charges
    set
      billed_seconds = p_minute_no * 60,
      computed_coins = computed_coins + (case when v_welcome then 0 else v_price::integer end),
      charged_coins = charged_coins + (case when v_welcome then 0 else v_price::integer end),
      bonus_coins_spent = bonus_coins_spent + v_bonus_used::integer,
      purchased_coins_spent = purchased_coins_spent + v_purchased_used::integer,
      welcome_coins = welcome_coins + (case when v_welcome then v_price::integer else 0 end),
      earnings_status = case
        when earnings_status = 'not_applicable' then v_earnings_status
        else earnings_status
      end
    where id = v_charge.id
    returning * into v_charge;
  end if;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_charge.id,
      'call:' || v_charge.id::text || ':min:' || p_minute_no::text || ':bonus'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_charge.id,
      'call:' || v_charge.id::text || ':min:' || p_minute_no::text || ':purchased'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  -- Platformun kapattigi dakikada arayanin cuzdani hareket gormez.
  if not v_welcome then
    update public.coin_wallets
    set
      purchased_coins = purchased_coins - v_purchased_used,
      bonus_coins = bonus_coins - v_bonus_used,
      spent_coins = spent_coins + v_price,
      updated_at = now()
    where user_id = v_call.caller_id;
  end if;

  -- Kazanç: ilk dakika satırı INSERT (bildirimi tetikler), sonrakiler büyüme.
  insert into public.earnings_ledger (
    user_id, call_charge_id, entry_type, gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor, status
  )
  values (
    v_call.callee_id, v_charge.id, 'call_earning', v_price::integer,
    v_commission_coins::integer, v_net_coins::integer,
    v_rate, v_fx,
    v_gross_minor, v_commission_minor, v_net_minor, v_earnings_status
  )
  on conflict (call_charge_id) do nothing;

  if not found then
    -- Para hesabı yapılabilen görüşmelerde kazanç dakika dakika büyür; oran ya
    -- kur tanımsızsa yalnızca brüt coin büyür, para sütunları NULL kalır
    -- (net + komisyon = gross kontrolü bozulmaz).
    update public.earnings_ledger
    set
      gross_coins = gross_coins + v_price::integer,
      commission_coins = case
        when v_commission_coins is null then commission_coins
        else coalesce(commission_coins, 0) + v_commission_coins::integer
      end,
      net_coins = case
        when v_net_coins is null then net_coins
        else coalesce(net_coins, 0) + v_net_coins::integer
      end,
      gross_minor = case
        when v_gross_minor is null then gross_minor
        else coalesce(gross_minor, 0) + v_gross_minor
      end,
      commission_minor = case
        when v_commission_minor is null then commission_minor
        else coalesce(commission_minor, 0) + v_commission_minor
      end,
      net_minor = case
        when v_net_minor is null then net_minor
        else coalesce(net_minor, 0) + v_net_minor
      end
    where call_charge_id = v_charge.id;
  end if;

  insert into public.commission_ledger (
    call_charge_id, callee_id, gross_coins, commission_coins,
    commission_rate_bps, gross_minor, commission_minor, status
  )
  values (
    v_charge.id, v_call.callee_id, v_price::integer, v_commission_coins::integer,
    v_rate, v_gross_minor, v_commission_minor, v_commission_status
  )
  on conflict (call_charge_id) do nothing;

  if not found then
    update public.commission_ledger
    set
      gross_coins = gross_coins + v_price::integer,
      commission_coins = case
        when v_commission_coins is null then commission_coins
        else coalesce(commission_coins, 0) + v_commission_coins::integer
      end,
      gross_minor = case
        when v_gross_minor is null then gross_minor
        else coalesce(gross_minor, 0) + v_gross_minor
      end,
      commission_minor = case
        when v_commission_minor is null then commission_minor
        else coalesce(commission_minor, 0) + v_commission_minor
      end
    where call_charge_id = v_charge.id;
  end if;

  if v_earnings_status = 'pending' then
    perform public.ensure_finance_accounts(v_call.callee_id);

    update public.earnings_wallets
    set
      pending_minor = pending_minor + coalesce(v_net_minor, 0),
      updated_at = now()
    where user_id = v_call.callee_id;
  end if;

  -- Hos geldin dakikasi gercekten ucretlendirildi: hak tuketildi ve aranan
  -- kisiye cevaplama hediyesi tek seferlik ayarli satir olarak yazildi.
  -- Kalp atisi yalnizca Worker LiveKit odasindaki iki gercek katilimciyi
  -- dogruladiginda buraya ulasir; "ac-kapat" ile hediye toplanamaz.
  if v_welcome then
    select * into v_grant
      from public.welcome_call_grants
     where call_id = v_call.id
       and status = 'reserved'
     for update;

    if found then
      update public.welcome_call_grants
         set status = 'consumed',
             used_at = coalesce(used_at, now()),
             updated_at = now()
       where user_id = v_call.caller_id;

      if coalesce(v_grant.bonus_minor, 0) > 0
         and v_grant.bonus_ledger_id is null
         and v_fx is not null and v_fx > 0 then
        v_bonus_coins := ((v_grant.bonus_minor * 10000) + (v_fx / 2)) / v_fx;
        perform public.ensure_finance_accounts(v_call.callee_id);

        insert into public.earnings_ledger (
          user_id, entry_type, gross_coins, commission_coins, net_coins,
          commission_rate_bps, usd_per_coin_micros,
          gross_minor, commission_minor, net_minor, status
        )
        values (
          v_call.callee_id, 'welcome_bonus', v_bonus_coins::integer, 0, v_bonus_coins::integer,
          v_rate, v_fx,
          v_grant.bonus_minor, 0, v_grant.bonus_minor, 'pending'
        )
        returning id into v_bonus_id;

        update public.welcome_call_grants
           set bonus_ledger_id = v_bonus_id
         where user_id = v_call.caller_id;

        update public.earnings_wallets
        set
          pending_minor = pending_minor + v_grant.bonus_minor,
          updated_at = now()
        where user_id = v_call.callee_id;

        v_bonus_text := public.welcome_call_bonus_text();
        perform public.publisher_notify(
          v_call.callee_id,
          'welcome_call_bonus',
          'Yeni üyeyi yanıtladın: ' || replace(v_bonus_text, '.', ',') || ' $ hediye kazancında',
          'Hoş geldin aramasına cevap verdiğin için ' || replace(v_bonus_text, '.', ',')
            || ' $ hediye eklendi. Görüşme kazancınla birlikte ödeme döneminde hesabına geçer.',
          jsonb_build_object(
            'deep_link', '/wallet?tab=history',
            'call_id', v_call.id::text,
            'minor', v_grant.bonus_minor
          ),
          'welcome-call-bonus:' || v_call.id::text,
          'You answered a new member: $' || v_bonus_text || ' gift added',
          'You answered a welcome call, so a $' || v_bonus_text
            || ' gift was added to your earnings.'
        );
      end if;
    end if;
  end if;

  update public.calls
  set
    charged_coins = v_charge.charged_coins::integer,
    billed_seconds = greatest(billed_seconds, v_charge.billed_seconds),
    call_charge_id = v_charge.id
  where id = v_call.id;

  perform set_config('app.call_billing_tick', 'off', true);

  return true;
end
$function$;

-- 9b) bill_call_minutes degismez (charge_call_minute hos geldini biliyor).

-- 9c) record_call_billing_heartbeat: kapsanan dakika varken "sonraki dakika
--    odenemiyor" yanilgisi ile cagriyi kapatmasin.
create or replace function public.record_call_billing_heartbeat(p_call_id uuid)
 returns table(call_id uuid, started_at timestamp with time zone, last_verified_at timestamp with time zone, elapsed_seconds integer, billed_minutes integer, charged_coins bigint, price_per_minute smallint, balance_total bigint, paid_until_seconds integer, next_minute_payable boolean)
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_call public.calls;
  v_charge public.call_charges;
  v_wallet public.coin_wallets;
  v_balance bigint;
  v_stop_deadline integer;
  v_welcome_left integer := 0;
begin
  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.status <> 'accepted' or v_call.answered_at is null then
    raise exception 'invalid_call_state';
  end if;

  update public.calls c
  set
    billing_started_at = coalesce(c.billing_started_at, now()),
    billing_last_verified_at = now(),
    billing_status = 'active'
  where c.id = p_call_id
  returning * into v_call;

  elapsed_seconds := greatest(
    0,
    floor(extract(epoch from (now() - v_call.billing_started_at)))::integer
  );

  -- İçinde bulunulan dakikanın bedeli peşindir: 0–59 sn → 1, 60–119 sn → 2.
  billed_minutes := public.bill_call_minutes(
    p_call_id,
    floor(elapsed_seconds / 60)::integer + 1
  );

  select * into v_charge
  from public.call_charges cc
  where cc.call_id = p_call_id;
  perform public.ensure_finance_accounts(v_call.caller_id);
  select * into v_wallet from public.coin_wallets where user_id = v_call.caller_id;
  v_balance := coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0);

  call_id := v_call.id;
  started_at := v_call.billing_started_at;
  last_verified_at := v_call.billing_last_verified_at;
  price_per_minute := v_call.price_per_minute;
  charged_coins := coalesce(v_charge.charged_coins, 0)::bigint;
  balance_total := v_balance;
  paid_until_seconds := greatest(0, billed_minutes * 60 - elapsed_seconds);

  -- Platformun kapattigi kalan hos geldin dakikalari bakiyeden bagimsizdir.
  v_welcome_left := greatest(0, coalesce(v_call.welcome_minutes, 0) - billed_minutes);
  next_minute_payable := v_welcome_left > 0 or v_balance >= v_call.price_per_minute::bigint;

  -- Sunucu garantisi: ödemesi yapılmış süre doldu ve sıradaki dakika
  -- karşılanamıyor. 15 saniyelik pay, istemcideki geri sayımın (kalan süre +
  -- 4 sn) her zaman önce davranması içindir; kullanıcı coin yüklediyse bu
  -- satıra gelinmez, çünkü next_minute_payable yeniden true olur.
  if not next_minute_payable then
    v_stop_deadline := billed_minutes * 60 + 15;
    if elapsed_seconds > v_stop_deadline then
      paid_until_seconds := 0;
      perform public.finalize_accepted_call(p_call_id, 'insufficient_balance');
    end if;
  end if;

  return next;
end
$function$;

-- ---------------------------------------------------------------------------
-- 10) Istemci okumasi: hos geldin bandi ve arama onesi bilgi satiri.
-- ---------------------------------------------------------------------------
create or replace function public.get_welcome_call_status()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_state jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_state := public.welcome_call_state(v_uid, null);

  return v_state || jsonb_build_object(
    'used', coalesce((v_state ->> 'grant_status') = 'consumed', false),
    'free_minutes', coalesce((
      select free_minutes from public.welcome_call_settings where id = true
    ), 0),
    'bonus_usd', public.welcome_call_bonus_text()
  );
end $$;

-- 9d) create_call: bakiye kapiyasi hos geldin dakikalarinda asilir ve hak bu
--     aramaya bağlanır (dakikalar calls.welcome_minutes ile dondurulur).
create or replace function public.create_call(p_callee_id uuid)
 returns calls
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_price smallint;
  v_call public.calls;
  v_state jsonb;
  v_welcome smallint := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_callee_id is null then
    raise exception 'invalid_call';
  end if;
  if p_callee_id = v_uid then
    raise exception 'self_call';
  end if;

  if v_uid::text < p_callee_id::text then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
  else
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
  end if;

  update public.calls
  set status = 'timeout', ended_at = now(), end_reason = 'timeout'
  where status = 'ringing'
    and created_at < now() - interval '45 seconds'
    and (
      caller_id in (v_uid, p_callee_id)
      or callee_id in (v_uid, p_callee_id)
    );

  if not exists (
    select 1
    from public.profiles_private pp
    left join public.age_verifications av on av.user_id = pp.user_id
    where pp.user_id = v_uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) then
    raise exception 'caller_unavailable';
  end if;

  -- Arayan kendi yayınındayken görüşme başlatamaz (kamera/ses çakışması).
  if public.user_is_live_host(v_uid) then
    raise exception 'caller_on_live';
  end if;

  select p.price_per_minute
  into v_price
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.age_verifications av on av.user_id = p.id
  where p.id = p_callee_id
    and pp.status = 'active'
    and pp.birth_date <= (current_date - interval '18 years')::date
    and p.discoverable
    and coalesce(av.status::text, 'declared') not in ('failed', 'restricted');

  if v_price is null then
    raise exception 'callee_unavailable';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_callee_id)
       or (b.blocker_id = p_callee_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  -- Aranan kişi canlı yayındaysa çağrı çalmaz; yayını bölünmez ve
  -- kendisine yanlış "cevapsız arama" bildirimi gitmez.
  if public.user_is_live_host(p_callee_id) then
    raise exception 'callee_on_live';
  end if;

  -- Arayanın önceki cevapsız giden araması hâlâ çalıyorsa kapatılır; böylece
  -- cevapsız aramadan hemen sonra tekrar aramak caller_busy'ye takılmaz.
  update public.calls
  set status = 'cancelled', ended_at = now(), end_reason = 'caller_cancelled'
  where caller_id = v_uid
    and status = 'ringing';

  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = v_uid or callee_id = v_uid)
  ) then
    raise exception 'caller_busy';
  end if;

  -- Hoş geldin araması: yeni hesap ilk görüşmesinde dakikanın bedelini
  -- odemezse de arayabilir; buradaki kontrol yalnizca okuma yapar, hak
  -- arama satiri kurulurken ayrilir.
  v_state := public.welcome_call_state(v_uid, p_callee_id);
  if coalesce((v_state ->> 'eligible')::boolean, false) then
    v_welcome := coalesce((v_state ->> 'minutes')::smallint, 0);
  end if;

  if v_welcome = 0 and public.wallet_available_coins(v_uid) < v_price then
    raise exception 'insufficient_balance';
  end if;

  -- Hız sınırı: aynı kişi 5 dakikada en fazla 6 kez aranabilir; toplamda
  -- 10 dakikada en fazla 20 arama denemesi yapılabilir.
  if (
    select count(*)
    from public.calls
    where caller_id = v_uid
      and callee_id = p_callee_id
      and created_at > now() - interval '5 minutes'
  ) >= 6 then
    raise exception 'rate_limited';
  end if;

  if (
    select count(*)
    from public.calls
    where caller_id = v_uid
      and created_at > now() - interval '10 minutes'
  ) >= 20 then
    raise exception 'rate_limited';
  end if;

  -- Aranan başka bir görüşmedeyse çağrı kurulmaz; arayan "meşgul" görür,
  -- aranan ise "X seni aradı" bildirimi alır. Satır rejected olarak açılır ki
  -- bildirim ve çağrı geçmişi tek işlemde tutarlı olsun.
  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = p_callee_id or callee_id = p_callee_id)
  ) then
    insert into public.calls (
      room_name, caller_id, callee_id, price_per_minute,
      status, ended_at, end_reason
    )
    values (
      'six7_' || replace(gen_random_uuid()::text, '-', ''),
      v_uid,
      p_callee_id,
      v_price,
      'rejected',
      now(),
      'unavailable'
    )
    returning * into v_call;

    return v_call;
  end if;

  -- Hak ancak arama gercekten kuruluyken ayrilir; boylece megul/red
  -- denenmeleri hos geldin dakikalarini tuketmez.
  if v_welcome > 0 then
    v_welcome := public.welcome_call_reserve(v_uid, p_callee_id, v_price);
    -- Rezervasyon bu anda reddedilirse (yaris durumunda baska arama hakki
    -- tuketmis olabilir) bakiye kapiyasi yeniden uygulanir.
    if v_welcome = 0 and public.wallet_available_coins(v_uid) < v_price then
      raise exception 'insufficient_balance';
    end if;
  end if;

  insert into public.calls (
    room_name, caller_id, callee_id, price_per_minute, welcome_minutes
  )
  values (
    'six7_' || replace(gen_random_uuid()::text, '-', ''),
    v_uid,
    p_callee_id,
    v_price,
    v_welcome
  )
  returning * into v_call;

  if v_welcome > 0 then
    perform public.welcome_call_attach(v_call.id, v_uid);
  end if;

  return v_call;
end
$function$;

-- 9e) respond_call: hos geldin aramasi, arayanin bakiyesi sifir olsa bile
--     kabul edilebilir.
create or replace function public.respond_call(p_call_id uuid, p_accept boolean)
 returns calls
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_call
  from public.calls
  where id = p_call_id;

  if not found then
    raise exception 'invalid_call';
  end if;

  if v_uid::text < v_call.caller_id::text then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_call.caller_id::text, 7));
  else
    perform pg_advisory_xact_lock(hashtextextended(v_call.caller_id::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
  end if;

  select * into v_call from public.calls where id = p_call_id for update;

  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.callee_id <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_call.status <> 'ringing' then
    raise exception 'invalid_call_state';
  end if;

  if not coalesce(p_accept, false) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'callee_rejected'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_call.caller_id and b.blocked_id = v_call.callee_id)
       or (b.blocker_id = v_call.callee_id and b.blocked_id = v_call.caller_id)
  ) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'blocked'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  -- Taraflardan biri (arayan ya da kabul eden) canlı yayındaysa görüşme
  -- kabul edilmez: iki LiveKit odası aynı kamerayı/sesi paylaşamaz. Eski
  -- istemci de standart reddedildi yanıtını alır, siyah ekran/bağlantı
  -- kopması yaşanmaz.
  if public.user_is_live_host(v_call.caller_id)
     or public.user_is_live_host(v_call.callee_id) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'unavailable'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if exists (
    select 1
    from public.calls
    where status = 'accepted'
      and id <> v_call.id
      and (
        caller_id in (v_call.caller_id, v_call.callee_id)
        or callee_id in (v_call.caller_id, v_call.callee_id)
      )
  ) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'unavailable'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if (
    select count(*)
    from public.profiles_private pp
    left join public.age_verifications av on av.user_id = pp.user_id
    where pp.user_id in (v_call.caller_id, v_call.callee_id)
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) < 2 then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'unavailable'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  -- Platformun kapattigi dakikalar arayanin bakiyesinden bagimsizdir.
  if coalesce(v_call.welcome_minutes, 0) = 0
     and public.wallet_available_coins(v_call.caller_id) < v_call.price_per_minute then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'insufficient_balance'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  update public.calls
  set
    status = 'accepted',
    answered_at = now(),
    billing_status = 'not_started',
    billing_started_at = null,
    billing_last_verified_at = null
  where id = p_call_id
  returning * into v_call;

  return v_call;
end
$function$;

-- 9f) get_call_billing: kalan sure hos geldin dakikalarini da sayarinca
--     arayan "2:00 bedava" gorur. Cikti kolonlari genisledigi icin onceden
--    drop edilir.
drop function if exists public.get_call_billing(uuid);
create or replace function public.get_call_billing(p_call_id uuid)
 returns table(call_id uuid, billing_status call_billing_status, billing_started_at timestamp with time zone, elapsed_seconds integer, is_caller boolean, price_per_minute smallint, balance_total bigint, balance_purchased bigint, balance_bonus bigint, estimated_charge bigint, remaining_seconds bigint, low_balance boolean, billed_minutes integer, next_minute_payable boolean, insufficient boolean, welcome_minutes integer, welcome_remaining_seconds bigint, welcome_active boolean)
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
  v_charge public.call_charges;
  v_is_caller boolean;
  v_balance bigint;
  v_purchased bigint;
  v_bonus bigint;
  v_elapsed integer;
  v_minutes integer := 0;
  v_price bigint;
  v_welcome integer := 0;
  v_welcome_left integer := 0;
  v_welcome_seconds bigint := 0;
  v_covered_minutes integer := 0;
  v_affordable bigint := 0;
  v_remaining bigint;
  v_payable boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_call from public.calls where id = p_call_id;
  if not found or (v_call.caller_id <> v_uid and v_call.callee_id <> v_uid) then
    raise exception 'forbidden';
  end if;

  select * into v_charge
  from public.call_charges cc
  where cc.call_id = p_call_id;

  v_is_caller := v_call.caller_id = v_uid;
  v_price := v_call.price_per_minute::bigint;
  v_minutes := coalesce(floor(v_charge.billed_seconds / 60)::integer, 0);
  v_welcome := greatest(0, coalesce(v_call.welcome_minutes, 0));
  v_elapsed := greatest(
    0,
    floor(extract(epoch from (now() - coalesce(v_call.billing_started_at, now()))))::integer
  );

  if v_is_caller then
    select cw.total_coins, cw.purchased_coins, cw.bonus_coins
    into v_balance, v_purchased, v_bonus
    from public.coin_wallets cw
    where cw.user_id = v_uid;

    v_balance := coalesce(v_balance, 0);
    v_welcome_left := greatest(0, v_welcome - v_minutes);
    v_payable := v_welcome_left > 0 or v_balance >= v_price;
    v_affordable := case when v_price > 0 then floor(v_balance / v_price) else 0 end;

    -- Ödenen dakikanın bitişi + bakiyenin karşılayacağı dakikalar; platformun
    -- kapattigi dakikalar ücretiz olarak bu sureye eklenir.
    v_covered_minutes := greatest(v_minutes, v_welcome);
    v_remaining := greatest(0, (v_covered_minutes + v_affordable) * 60 - v_elapsed);
    v_welcome_seconds := case
      when v_welcome = 0 then 0
      else greatest(0, (v_welcome * 60 - v_elapsed)::bigint)
    end;
  else
    v_payable := true;
    v_remaining := null;
  end if;

  return query
  select
    v_call.id,
    v_call.billing_status,
    v_call.billing_started_at,
    v_elapsed,
    v_is_caller,
    v_call.price_per_minute,
    case when v_is_caller then v_balance else null::bigint end,
    v_purchased,
    v_bonus,
    coalesce(v_charge.charged_coins, 0)::bigint,
    v_remaining,
    case
      when not v_is_caller then false
      when not v_payable then true
      else coalesce(v_remaining <= 30, false)
    end,
    v_minutes,
    v_payable,
    case when v_is_caller then not v_payable else false end,
    v_welcome,
    case when v_is_caller then v_welcome_seconds else null::bigint end,
    v_is_caller and v_welcome > 0 and v_minutes < v_welcome;
end
$function$;

-- 9g) get_call_affordance: hos geldin hakki varsa "arayabilir" gorunsun.
create or replace function public.get_call_affordance(p_peer_id uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_viewer text;
  v_peer text;
  v_price smallint;
  v_balance bigint;
  v_welcome boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_peer_id is null or p_peer_id = v_uid then
    return jsonb_build_object('applicable', false);
  end if;

  select
    coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender)),
    pr.price_per_minute
  into v_viewer, v_price
  from public.profiles pr
  where pr.id = v_uid;
  if v_viewer is distinct from 'female' or v_price is null or v_price <= 0 then
    return jsonb_build_object('applicable', false);
  end if;

  select coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender))
  into v_peer
  from public.profiles pr
  where pr.id = p_peer_id;
  if v_peer is distinct from 'male' then
    return jsonb_build_object('applicable', false);
  end if;

  -- coin_wallets satırı yoksa ensure_finance_accounts çağrılmaz (yan etkisiz okuma).
  select coalesce(cw.purchased_coins, 0) + coalesce(cw.bonus_coins, 0)
  into v_balance
  from public.coin_wallets cw
  where cw.user_id = p_peer_id;

  -- Ayni cihazdaki iki hesap arasinda hos geldin aramasi islemez.
  v_welcome := coalesce(
    ((public.welcome_call_state(p_peer_id, v_uid)) ->> 'eligible')::boolean,
    false
  );

  return jsonb_build_object(
    'applicable', true,
    'can_afford', coalesce(v_balance, 0) >= v_price::bigint or v_welcome,
    'price_per_minute', v_price,
    'welcome_call', v_welcome
  );
end
$function$;

-- 9h) calls_enqueue_push: aranan kisi kilittede de "yeni uyenin hos geldin
--     aramasi" oldugunu ve cevaplayinca hediye alacagini gorur.
create or replace function public.calls_enqueue_push()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_language text;
  v_username text;
  v_avatar text;
  v_welcome boolean := coalesce(new.welcome_minutes, 0) > 0;
  v_minutes integer := greatest(coalesce(new.welcome_minutes, 0), 0);
begin
  if new.status <> 'ringing' then
    return new;
  end if;

  if public.feed_blocked(new.callee_id, new.caller_id) then
    return new;
  end if;

  -- Aranan, arama bildirimlerini kapatmış ya da kayıtlı cihazı yoksa kuyruğa girmez.
  if not coalesce((select calls from public.push_preferences where user_id = new.callee_id), true) then
    return new;
  end if;
  if not exists (
    select 1 from public.push_devices
    where user_id = new.callee_id and not disabled
  ) then
    return new;
  end if;

  select ppl.language
  into v_language
  from public.profiles_private ppl
  where ppl.user_id = new.callee_id;

  select pr.username, pr.avatar_url
  into v_username, v_avatar
  from public.profiles pr
  where pr.id = new.caller_id;

  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  values (
    new.callee_id,
    'incoming_call',
    'call:' || new.id::text,
    jsonb_build_object(
      'title',
        case
          when not v_welcome then
            case when v_language = 'tr' then 'Gelen görüntülü arama' else 'Incoming video call' end
          when v_language = 'tr' then 'Yeni üye hoş geldin araması'
          else 'New member welcome call'
        end,
      'body',
        case
          when not v_welcome then
            case
              when v_language = 'tr' then '@' || coalesce(v_username, 'Sigo') || ' seni arıyor — görüşmek için dokun'
              else '@' || coalesce(v_username, 'Sigo') || ' is calling you — tap to connect'
            end
          when v_language = 'tr'
            then '@' || coalesce(v_username, 'Sigo') || ' yeni üye: ilk ' || v_minutes::text
                 || ' dakika bizden. Cevaplarsan +' || public.welcome_call_bonus_text() || ' $ hediye.'
          else '@' || coalesce(v_username, 'Sigo') || ' is a new member — the first ' || v_minutes::text
               || ' minutes are on us. Answer for a $' || public.welcome_call_bonus_text() || ' gift.'
        end,
      'data', jsonb_build_object(
        'deep_link', '/call/' || new.id::text,
        'type', 'incoming_call',
        'collapse_key', 'call:' || new.id::text,
        'call_id', new.id::text,
        'caller_id', new.caller_id::text,
        'caller_name', coalesce(v_username, ''),
        'caller_avatar', coalesce(v_avatar, ''),
        'welcome_call', v_welcome,
        'welcome_minutes', v_minutes
      )
    )
  )
  on conflict (dedupe_key) do nothing;

  return new;
end
$function$;

-- ---------------------------------------------------------------------------
-- 11) Yonetim paneli: ozet, hak listesi ve ayar guncelleme
-- ---------------------------------------------------------------------------
create or replace function public.admin_welcome_call_summary()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  out jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'updated_by' from public.welcome_call_settings s where s.id = true),
    'feature_enabled', public.feature_enabled('calls.welcome_minutes'),
    'grants_total', (select count(*) from public.welcome_call_grants),
    'grants_reserved', (select count(*) from public.welcome_call_grants where status = 'reserved'),
    'grants_available', (select count(*) from public.welcome_call_grants where status = 'available'),
    'grants_consumed', (select count(*) from public.welcome_call_grants where status = 'consumed'),
    'bonus_minor_total', (select coalesce(sum(bonus_minor), 0) from public.welcome_call_grants where status = 'consumed'),
    'bonus_minor_today', (select coalesce(sum(bonus_minor), 0) from public.welcome_call_grants
                           where status = 'consumed' and used_at >= date_trunc('day', now())),
    'platform_coins_total', (select coalesce(sum(welcome_coins), 0) from public.call_charges),
    'covered_calls_7d', (select count(*) from public.calls
                          where coalesce(welcome_minutes, 0) > 0
                            and created_at > now() - interval '7 days'),
    'answered_welcome_calls_7d', (select count(*) from public.calls
                                   where coalesce(welcome_minutes, 0) > 0
                                     and answered_at is not null
                                     and created_at > now() - interval '7 days')
  ) into out;

  return out;
end
$function$;

create or replace function public.admin_list_welcome_grants(p_limit integer default 100)
 returns table(
  user_id uuid,
  username text,
  email text,
  status text,
  minutes smallint,
  bonus_minor bigint,
  install_key text,
  device_count integer,
  risk_score integer,
  reasons jsonb,
  call_id uuid,
  call_status text,
  answered_at timestamptz,
  charged_coins integer,
  welcome_coins integer,
  granted_at timestamptz,
  used_at timestamptz
 )
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'auth', 'pg_temp'
as $function$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select g.user_id,
         pr.username,
         -- auth.users.email varchar(255); fonksiyon imzasi text ister, aksi halde
         -- "structure of query does not match function result type" hatasi verir.
         u.email::text,
         g.status,
         g.minutes,
         g.bonus_minor,
         g.install_key,
         cardinality(g.device_keys)::integer,
         coalesce(nullif(g.snapshot ->> 'risk_score', '')::integer, 0),
         coalesce(g.snapshot -> 'reasons', '[]'::jsonb),
         g.call_id,
         c.status::text,
         c.answered_at,
         c.charged_coins,
         coalesce(cc.welcome_coins, 0),
         g.created_at,
         g.used_at
    from public.welcome_call_grants g
    left join public.profiles pr on pr.id = g.user_id
    left join auth.users u on u.id = g.user_id
    left join public.calls c on c.id = g.call_id
    left join public.call_charges cc on cc.call_id = g.call_id
   order by g.updated_at desc
   limit greatest(least(coalesce(p_limit, 100), 500), 1);
end
$function$;

create or replace function public.admin_update_welcome_call_settings(
  p_enabled boolean default null,
  p_free_minutes integer default null,
  p_bonus_minor bigint default null,
  p_max_account_age_hours integer default null,
  p_max_install_grants integer default null,
  p_max_cluster_per_day integer default null,
  p_max_risk_score integer default null,
  p_daily_budget_minor bigint default null,
  p_reason text default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_before jsonb;
  v_after jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select to_jsonb(s) - 'updated_by'
    into v_before
    from public.welcome_call_settings s
   where s.id = true;

  -- Para birimi karisikligini engelle: degerler ABD senti (50 = 0,50 $).
  if p_bonus_minor is not null and p_bonus_minor not between 0 and 100000 then
    raise exception 'bonus_minor_usd_cents_0_100000';
  end if;
  if p_daily_budget_minor is not null and p_daily_budget_minor not between 0 and 100000000 then
    raise exception 'daily_budget_minor_usd_cents_0_100000000';
  end if;

  update public.welcome_call_settings s
     set enabled = coalesce(p_enabled, s.enabled),
         free_minutes = coalesce(nullif(p_free_minutes, -1)::smallint, s.free_minutes),
         bonus_minor = coalesce(p_bonus_minor, s.bonus_minor),
         max_account_age_hours = coalesce(p_max_account_age_hours, s.max_account_age_hours),
         max_install_grants = coalesce(nullif(p_max_install_grants, -1)::smallint, s.max_install_grants),
         max_cluster_per_day = coalesce(nullif(p_max_cluster_per_day, -1)::smallint, s.max_cluster_per_day),
         max_risk_score = coalesce(nullif(p_max_risk_score, -1)::smallint, s.max_risk_score),
         daily_budget_minor = coalesce(p_daily_budget_minor, s.daily_budget_minor),
         updated_at = now(),
         updated_by = v_uid
   where s.id = true
   returning to_jsonb(s) - 'updated_by' into v_after;

  -- Her ayar degisikligi denetim kaydina yazilir (onceki/sonraki degerler).
  perform public.finance_admin_audit(
    'welcome_call_settings_update',
    'welcome_call_settings',
    'true',
    v_before,
    v_after,
    nullif(btrim(coalesce(p_reason, '')), '')
  );

  return v_after;
end
$function$;

-- ---------------------------------------------------------------------------
-- 12) Yetkiler
-- ---------------------------------------------------------------------------
revoke execute on function public.welcome_call_device_keys(uuid) from public, anon, authenticated;
revoke execute on function public.welcome_call_state(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.welcome_call_reserve(uuid, uuid, smallint) from public, anon, authenticated;
revoke execute on function public.welcome_call_attach(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.welcome_call_consume(uuid) from public, anon, authenticated;
revoke execute on function public.welcome_call_on_call_end() from public, anon, authenticated;
revoke execute on function public.welcome_call_bonus_usd() from public, anon;
revoke execute on function public.welcome_call_bonus_text() from public, anon;
grant execute on function public.welcome_call_bonus_usd() to authenticated, service_role;
grant execute on function public.welcome_call_bonus_text() to authenticated, service_role;
grant execute on function public.welcome_call_device_keys(uuid) to service_role;
grant execute on function public.welcome_call_state(uuid, uuid) to service_role;
grant execute on function public.welcome_call_reserve(uuid, uuid, smallint) to service_role;
grant execute on function public.welcome_call_attach(uuid, uuid) to service_role;
grant execute on function public.welcome_call_consume(uuid) to service_role;

grant execute on function public.get_welcome_call_status() to authenticated, service_role;
revoke execute on function public.get_welcome_call_status() from anon;

-- get_call_billing drop+create edildigi icin yetkiler yeniden verilir.
grant execute on function public.get_call_billing(uuid) to authenticated, service_role;
revoke execute on function public.get_call_billing(uuid) from anon;

grant execute on function public.admin_welcome_call_summary() to authenticated, service_role;
grant execute on function public.admin_list_welcome_grants(integer) to authenticated, service_role;
revoke execute on function public.admin_update_welcome_call_settings(
  boolean, integer, bigint, integer, integer, integer, integer, bigint, text
) from public, anon, authenticated;
grant execute on function public.admin_update_welcome_call_settings(
  boolean, integer, bigint, integer, integer, integer, integer, bigint, text
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 13) Bayrak kaydi (varsayilan acik) + gecenin isaretlenmesi
-- ---------------------------------------------------------------------------
insert into public.feature_controls (feature_key, enabled, updated_by)
values ('calls.welcome_minutes', true, '75e65104-52d6-45b5-800e-fbf30162a190'::uuid)
on conflict (feature_key) do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270501000000', 'welcome_call_allowance')
on conflict (version) do update set name = excluded.name;

-- 20270430000000 (push_native_fullscreen_flag) canliya uygulanmisti ama
-- gecmise yazilmamisti; buraya ekleniyor.
insert into supabase_migrations.schema_migrations (version, name)
values ('20270430000000', 'push_native_fullscreen_flag')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';
commit;



