-- Hikâye rezervasyonu ("seans ayır"): yazar, hikâyesine bir kapora bedeli
-- koyar; izleyici o bedeli ödeyip bir saat ayırtır, belirlenen anda sistem
-- yazarı çaldırır ve görüşme kurulursa kapora yazara geçer.
--
-- Tasarım ilkeleri:
--  * Ülke farkı sorunu mutlak anla çözülür: `starts_at` her zaman UTC
--    `timestamptz`'dir. Saat dilimi yalnızca *görüntüleme* verisidir
--    (`author_tz`, IANA adı) ve etiketler Postgres'in tzdata'sında
--    (`at time zone`) üretilir; istemcide ICU/Hermes'e bağımlılık yoktur.
--  * Göreli seçim (15 dk / 1 sa / 3 sa sonra) anı sunucuda hesaplanır
--    (`now() + interval`), böylece iki tarafın da "şimdi"si aynı referanstan
--    çıkar. Takvim seçimi de istemcide UTC ana dönüştürülüp gönderilir.
--  * Para, mevcut sözleşmelere birebir uyar: `coin_ledger` yalnızca eklenen
--    satırlarla büyür, iade ters yönde *yeni* satırdır, kapora hiçbir
--    cüzdanda bekletilmez (escrow = rezervasyon satırı + iki ledger satırı).
--  * `earnings_ledger.call_charge_id` NOT NULL olduğu için kapora USD kazanç
--    hattına giremez; yazara `bonus_coins` olarak geçer (özel fotoğraf
--    satışıyla aynı desen). Görüşmenin dakika başı ücretlendirmesi kendi
--    kazancını kendi üretir; çakışmaz.
--  * "Kapora ilk dakikalara sayılır": görüşme yanıtlandığı anda
--    `call_charges` satırı N prepaid dakika kadar ileride tohumlanır.
--    `charge_call_minute` zaten "bu dakika ödenmiş" dalına girip hiçbir şey
--    yazmaz — ücretlendirme motoruna tek satır dokunulmaz.
--  * Hikâyenin kendisi 24 saatte ölüyor, ödemesi yapılmış rezervasyon ölemez:
--    `story_id ON DELETE SET NULL`. Rezervasyon, hikâyeden bağımsız yaşar.
--  * Tablolar hiçbir istemciye açık değildir; okuma-yazma yalnızca SECURITY
--    DEFINER RPC'ler.

begin;

-- ---------------------------------------------------------------------------
-- 1) Tür
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'story_reservation_status') then
    create type public.story_reservation_status as enum (
      'scheduled', -- rezerve edildi, kapora escrow'da
      'dialing',   -- sistem yazarı çaldırıyor
      'connected', -- yazar yanıtladı, kapora yazara kilitlendi
      'earned',    -- görüşme gerçekleşti, kapora yazara geçti
      'refunded',  -- yazar gelmedi / iptal / süre aşımı: kapora iade
      'cancelled', -- taraftan biri iptal etti (para akışı refunded ile anlatılır)
      'expired'    -- hiçbir şey olmadı, kapora iade edildi
    );
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2) Ayarlar ve hikâye sütunları
-- ---------------------------------------------------------------------------

alter table public.story_settings
  add column if not exists reservation_allowed boolean not null default true,
  add column if not exists reservation_min_coins smallint not null default 20
    check (reservation_min_coins between 20 and 1000),
  add column if not exists reservation_max_coins smallint not null default 1000
    check (reservation_max_coins between 20 and 5000),
  add column if not exists reservation_max_hours integer not null default 24
    check (reservation_max_hours between 1 and 72),
  add column if not exists reservation_offsets jsonb not null default '[15,60,180]'::jsonb
    check (jsonb_typeof(reservation_offsets) = 'array'),
  add column if not exists reservation_reminder_minutes smallint not null default 5
    check (reservation_reminder_minutes between 1 and 60);

-- Yazarın cihaz saati: "o tarafta kaç oluyor" satırının kaynağı. Yalnızca
-- görüntü amaçlı; mutlak an `starts_at`'te durur.
alter table public.stories
  add column if not exists reservation_price_coins smallint
    check (reservation_price_coins is null or reservation_price_coins between 20 and 5000),
  add column if not exists reservation_tz text
    check (reservation_tz is null or char_length(reservation_tz) <= 64);

-- ---------------------------------------------------------------------------
-- 3) Rezervasyon tablosu
-- ---------------------------------------------------------------------------

create table if not exists public.story_reservations (
  id uuid primary key default gen_random_uuid(),
  story_id uuid references public.stories (id) on delete set null,
  author_id uuid not null references public.profiles (id) on delete restrict,
  reserver_id uuid not null references public.profiles (id) on delete restrict,
  starts_at timestamptz not null,
  author_tz text check (author_tz is null or char_length(author_tz) <= 64),
  status public.story_reservation_status not null default 'scheduled',
  -- Donmuş rakamlar: sonradan fiyat değişse bile bu satır eskiyi anlatır.
  price_coins integer not null check (price_coins between 20 and 5000),
  call_price_per_minute smallint not null check (call_price_per_minute between 20 and 70),
  prepaid_minutes smallint not null default 0 check (prepaid_minutes between 0 and 30),
  -- Escrow'un cüzdan kırılımı; iade tam yatırıldığı gibi döner.
  deposit_bonus integer not null default 0 check (deposit_bonus >= 0),
  deposit_purchased integer not null default 0 check (deposit_purchased >= 0),
  constraint story_reservations_deposit_sum
    check (deposit_bonus + deposit_purchased = price_coins),
  constraint story_reservations_no_self check (author_id <> reserver_id),
  call_id uuid references public.calls (id) on delete set null,
  reminded_at timestamptz,
  dial_attempts smallint not null default 0 check (dial_attempts between 0 and 20),
  dialed_at timestamptz,
  connected_at timestamptz,
  settled_at timestamptz,
  outcome text check (outcome is null or char_length(outcome) <= 60),
  cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 60),
  idempotency_key text not null unique check (char_length(idempotency_key) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Bir izleyici, bir yazarla aynı anda yalnızca bir açık seans tutabilir.
create unique index if not exists story_reservations_open_uidx
  on public.story_reservations (author_id, reserver_id)
  where status in ('scheduled', 'dialing', 'connected');

-- Yazar aynı anda iki seansa girmesin: aynı dakikaya iki rezervasyon engellenir
-- (fonksiyon ayrıca ±10 dk penceresini kilit altında tarar).
create unique index if not exists story_reservations_slot_uidx
  on public.story_reservations (author_id, starts_at)
  where status in ('scheduled', 'dialing');

create index if not exists story_reservations_author_idx
  on public.story_reservations (author_id, starts_at desc);
create index if not exists story_reservations_reserver_idx
  on public.story_reservations (reserver_id, starts_at desc);
create index if not exists story_reservations_due_idx
  on public.story_reservations (starts_at)
  where status in ('scheduled', 'dialing', 'connected');
create index if not exists story_reservations_story_idx
  on public.story_reservations (story_id)
  where story_id is not null;

drop trigger if exists story_reservations_set_updated_at on public.story_reservations;

create trigger story_reservations_set_updated_at
before update on public.story_reservations
for each row execute function public.set_updated_at();

-- Ledger satırları rezervasyona bağlanır; para izi hiçbir zaman silinmez.
alter table public.coin_ledger
  add column if not exists reservation_id uuid
    references public.story_reservations (id) on delete restrict;

create index if not exists coin_ledger_reservation_idx
  on public.coin_ledger (reservation_id)
  where reservation_id is not null;

alter table public.coin_ledger
  drop constraint if exists coin_ledger_relation;
alter table public.coin_ledger
  add constraint coin_ledger_relation check (
    payment_id is not null
    or call_charge_id is not null
    or task_reward_id is not null
    or task_earn_reward_id is not null
    or frame_id is not null
    or gift_transaction_id is not null
    or referral_reward_id is not null
    or private_photo_id is not null
    or call_voice_unlock_id is not null
    or reservation_id is not null
    -- `in (liste)` her öğeyi sol tarafın türüne çevirir; açık cast gerekmez.
    or entry_type in (
      'admin_adjustment', 'frame_purchase', 'star_reward',
      'identity_reward', 'welcome_bonus', 'avatar_bonus'
    )
  );

-- ---------------------------------------------------------------------------
-- 4) Erişim: tablo kapalı
-- ---------------------------------------------------------------------------

alter table public.story_reservations enable row level security;
revoke all on table public.story_reservations from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Saat dilimi yardımcıları
-- ---------------------------------------------------------------------------

-- IANA adı yalnızca pg_timezone_names'te varsa kabul edilir; geçersiz metin
-- rezervasyonu reddetmek yerine NULL'a düşer (tarih akışı saat etiketine
-- bağımlı değildir).
create or replace function public.story_timezone_name(p_tz text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_tz is null or char_length(btrim(p_tz)) = 0 then null
    when exists (select 1 from pg_timezone_names tn where tn.name = btrim(p_tz)) then btrim(p_tz)
    else null
  end;
$$;

revoke all on function public.story_timezone_name(text) from public, anon;
grant execute on function public.story_timezone_name(text) to authenticated, service_role;

-- Bir anın, verilen saat dilimindeki görünümü. `day_offset` izleyicinin kendi
-- saatine göre "bugün / yarın" yazabilmek için sunulur; istemci kendi tarafını
-- yerel saat dilimiyle zaten biliyor.
create or replace function public.story_reservation_clock(
  p_starts_at timestamptz,
  p_tz text
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_starts_at is null then null
    else jsonb_build_object(
      'clock', to_char(v_local, 'HH24:MI'),
      'date', to_char(v_local, 'YYYY-MM-DD'),
      'month_day', to_char(v_local, 'DD.MM.'),
      'weekday', (array['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])[extract(dow from v_local)::integer + 1],
      'offset_minutes', round(extract(epoch from (v_local - p_starts_at at time zone 'UTC')) / 60)::integer
    )
  end
  from (
    select p_starts_at at time zone public.story_timezone_name(p_tz) as v_local
  ) s
$$;

revoke all on function public.story_reservation_clock(timestamptz, text) from public, anon;
grant execute on function public.story_reservation_clock(timestamptz, text) to authenticated, service_role;

commit;
