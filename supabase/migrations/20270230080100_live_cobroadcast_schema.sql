-- ---------------------------------------------------------------------------
-- SIGO Canlı Yayın — ortak yayın şeması (2/3)
--
-- Yayıncı, izlediği bir yayıncıya dönüştürmek üzere odadaki bir izleyiciyi
-- davet eder. Davet kabul edilince aynı LiveKit odasında iki kişi kamera
-- basar: TikTok'un "iki pencere"si. Bu göç yalnızca veri şeklini kurar;
-- RPC yüzeyi 20270230080200_live_cobroadcast_functions.sql içindedir.
--
-- Kazanç tarafı: ödül artık tek başına platform geliri değil, ekrandaki
-- yayıncıların cüzdanına da yazılır. Kazanç defteri `earnings_ledger`
-- bugüne dek yalnızca çağrı faturasına (call_charge_id) bağlıydı; yayının
-- ikinci bir kaynağı olması için bu bağlantı gevşetilir.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1) Ortak yayın oturumu
--
-- PK'den farkı: PK iki AYNI odanın yarışmasıdır, ortak yayın ise TEK odada
-- iki yayıncı. Bu yüzden oda kimliği tek tutulur, taraf sayıları bölüşümü
-- ekranda göstermek için taşınır (hesap gerçeği earnings_ledger'dadır).
-- ---------------------------------------------------------------------------

create table if not exists public.live_cobroadcasts (
  id uuid primary key default gen_random_uuid(),
  live_room_id uuid not null references public.live_rooms (id) on delete cascade,
  host_id uuid not null references auth.users (id) on delete cascade,
  guest_id uuid not null references auth.users (id) on delete cascade,
  initiated_by uuid not null references auth.users (id) on delete cascade,
  status text not null default 'invited'
    constraint live_cobroadcast_status_check
    check (status in ('invited', 'active', 'declined', 'expired', 'cancelled', 'ended')),
  end_reason text
    constraint live_cobroadcast_end_reason_check
    check (
      end_reason is null
      or end_reason in (
        'declined', 'expired', 'cancelled', 'host_ended', 'guest_left', 'room_closed'
      )
    ),
  -- Bölüşülen ödül toplamları; yalnızca panel etiketi için. Para gerçeği
  -- earnings_ledger satırlarıdır, burası onlardan beslenir.
  coins_host bigint not null default 0 check (coins_host >= 0),
  coins_guest bigint not null default 0 check (coins_guest >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  decided_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  constraint live_cobroadcast_participants_distinct check (host_id <> guest_id),
  -- Durum ile damgalar tutarlı kalsın: askıda davet sonsuza kadar açık
  -- görünemez, bitmiş kayıt yeniden aktif olamaz.
  constraint live_cobroadcast_status_shape check (
    (status = 'invited' and expires_at is not null and started_at is null and ended_at is null)
    or (status = 'active' and started_at is not null and expires_at is null and ended_at is null)
    or (
      status in ('declined', 'expired', 'cancelled', 'ended')
      and decided_at is not null
      and end_reason is not null
    )
  )
);

create index if not exists live_cobroadcasts_room_created_idx
  on public.live_cobroadcasts (live_room_id, created_at desc);
create index if not exists live_cobroadcasts_guest_idx
  on public.live_cobroadcasts (guest_id, created_at desc);
-- Bir oda aynı anda yalnızca bir ortak yayın taşıyabilir (davet ya da aktif).
create unique index if not exists live_cobroadcasts_room_open_idx
  on public.live_cobroadcasts (live_room_id) where status in ('invited', 'active');
-- Bir kullanıcı aynı anda tek yayında ekran yüzü olabilir.
create unique index if not exists live_cobroadcasts_guest_open_idx
  on public.live_cobroadcasts (guest_id) where status in ('invited', 'active');

alter table public.live_cobroadcasts enable row level security;
revoke all on public.live_cobroadcasts from public, anon, authenticated;
grant select on public.live_cobroadcasts to authenticated;

-- Taraflar ve odadaki izleyiciler görür; başkası öğrenmez.
drop policy if exists live_cobroadcasts_select_participants on public.live_cobroadcasts;
create policy live_cobroadcasts_select_participants
  on public.live_cobroadcasts for select to authenticated
  using (
    host_id = (select auth.uid())
    or guest_id = (select auth.uid())
    or exists (
      select 1 from public.live_viewers lv
      where lv.user_id = (select auth.uid())
        and lv.live_room_id = live_cobroadcasts.live_room_id
    )
  );

-- ---------------------------------------------------------------------------
-- 2) Odanın şu anki ortak yayını (pk_battle_id ile aynı gerekçe: ters
--    foreign key hesap silme sırasını döngüye sokardı)
-- ---------------------------------------------------------------------------

alter table public.live_rooms
  add column if not exists cobroadcast_id uuid;

-- ---------------------------------------------------------------------------
-- 3) Kazanç defterine ikinci kaynak: canlı yayın ödülü
--
-- Bölüşen ödül tek transaction (gift_transactions) ama iki kazanç satırıdır;
-- bu yüzden call_charge_id artık zorunlu değil. Çağrı başına tek satır
-- sözü ise `earnings_ledger_call_charge_id_key` eşsizliği ile verilir:
-- PostgreSQL eşsizlikte NULL'ları ayrı saydığı (NULLS DISTINCT) için sütun
-- null'lanabilir hâle gelse de aynı çağrının iki satırı yan yana duramaz ve
-- `charge_call_minute` içindeki `on conflict (call_charge_id)` tabanlı
-- üst yazma sözleşmesi bozulmaz. Bu yüzden eşsizlik kısıtı KALDIRILMAZ.
-- ---------------------------------------------------------------------------

alter table public.earnings_ledger
  add column if not exists live_gift_transaction_id uuid
    references public.gift_transactions (id) on delete restrict;

alter table public.earnings_ledger
  alter column call_charge_id drop not null;

-- Aynı ödülün aynı kazanç sahibi için iki kez yazılamaması: yayın bölüşüm
-- satırlarının tek başına emniyet kemeri. (live_gift_transaction_id, user_id)
-- çağrı satırlarında en az bir NULL taşıdığı için onları etkilemez.
alter table public.earnings_ledger
  drop constraint if exists earnings_ledger_live_gift_uniq;
alter table public.earnings_ledger
  add constraint earnings_ledger_live_gift_uniq
  unique (live_gift_transaction_id, user_id);

-- Bir kazanç satırı ya bir çağrı faturasına ya bir yayın ödülüne dayanır;
-- 'adjustment'/'reversal' kalemleri yönetici tarafında kaynak taşımaz.
alter table public.earnings_ledger
  drop constraint if exists earnings_ledger_source_check;
alter table public.earnings_ledger
  add constraint earnings_ledger_source_check
  check (
    entry_type::text <> 'call_earning' or call_charge_id is not null
  );

-- ---------------------------------------------------------------------------
-- 4) Realtime: davet kartı ve iki-pencereye geçiş anında görünmeli
-- ---------------------------------------------------------------------------

do $$
declare
  v_name text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;
  for v_name in select unnest(array['live_cobroadcasts'])
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_name);
    end if;
  end loop;
end $$;

select pg_notify('pgrst', 'reload schema');

commit;
