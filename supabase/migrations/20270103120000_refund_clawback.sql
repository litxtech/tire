-- Coin paketi iadesinde kazanç geri alma (claw-back) defteri.
--
-- Sorun: kullanıcının satın aldığı paket bitmişse `refund_payment` iadeyi
-- reddediyordu (`insufficient_coin_balance`). Paket coinleri çağrılarla
-- harcandığı için karşı kullanıcının kazancına dönüşmüştür. Ödeme geri
-- istendiğinde, o paketin coinlerinden doğan kazançların da geri alınması
-- gerekir; aksi hâlde platform hem kullanıcıya parayı iade etmiş hem de
-- harcanmış coinlerin karşılığını ödemiş olur.
--
-- Model (kararlaştırılan dört tercih):
--   1. Atıf: coin lot defteri, FIFO. Coin girişleri (satın alma/bonus/admin)
--      kind başına bir arz hattı, coin çıkışları bir talep hattı oluşturur.
--      Arz ve talep aralıklarının kesişimi, hangi paket coininin hangi çağrı
--      faturasında harcandığını tam olarak verir. Mevcut harcama fonksiyonları
--      değiştirilmez; geçmiş kayıtlar da aynı hesapla yeniden üretilir.
--   2. Derinlik: kazananın bekleyen ve çekilebilir bakiyesinden düşülür,
--      yetmeyen kısım `earnings_wallets.receivable_minor` borcuna yazılır.
--      Borç, olgunlaşan kazançlar çekilebilir bakiyeye geçerken otomatik
--      mahsup edilir; borç dururken yeni withdrawals isteği yapılamaz.
--   3. Tetikleyici: yalnızca admin iade akışı (`admin_refund_coin_payment`).
--   4. Bildirim: etkilenen her kazanan in-app + push alır; push metni alıcının
--      profil diline göre sunucuda üretilir (tr/en, gerisi İngilizce).
--
-- Ekonomi: alıcı ücretin tamamını geri alır, kazanan yalnızca kendi net payını
-- iade eder, komisyon kesintisini platform üstlenir. Bu yüzden `earnings_ledger`
-- ve `commission_ledger` satırları değiştirilmez (değiştirilemezlik tetikleri
-- aynı kalır); tüm ters kayıt yeni ve eklenemez-olan tablolarda tutulur.

-- ---------------------------------------------------------------------------
-- 1) Kolon: kazananın iade borcu
-- ---------------------------------------------------------------------------

alter table public.earnings_wallets
  add column if not exists receivable_minor bigint not null default 0
    constraint earnings_wallets_receivable_nonnegative check (receivable_minor >= 0);

create index if not exists earnings_wallets_receivable_idx
  on public.earnings_wallets (user_id)
  where receivable_minor > 0;

-- Bildirim türü beyaz listesi genişletilir: iade ve kazanç geri alma.
do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
  from pg_constraint
  where conrelid = 'public.finance_notifications'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%earning_created%';

  if v_constraint is not null then
    execute format(
      'alter table public.finance_notifications drop constraint %I',
      v_constraint
    );
  end if;

  alter table public.finance_notifications
    add constraint finance_notifications_kind_check
    check (kind in (
      'earning_created', 'earnings_available',
      'withdrawal_requested', 'withdrawal_review', 'withdrawal_approved',
      'withdrawal_processing', 'withdrawal_completed', 'withdrawal_failed',
      'withdrawal_rejected', 'withdrawal_cancelled',
      'kyc_pending', 'kyc_verified', 'kyc_rejected', 'kyc_resubmission',
      'refund_clawback', 'coin_payment_refunded', 'coin_purchase'
    ));
exception
  when duplicate_object then null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2) Lot atıfları: bir paketin coinleri hangi çağrılarda harcandı
-- ---------------------------------------------------------------------------

create table if not exists public.coin_lot_allocations (
  id uuid primary key default gen_random_uuid(),
  lot_payment_id uuid not null references public.payments (id) on delete restrict,
  caller_id uuid not null references auth.users (id) on delete restrict,
  coin_kind public.coin_kind not null,
  spend_ledger_id uuid not null references public.coin_ledger (id) on delete restrict,
  call_charge_id uuid references public.call_charges (id) on delete restrict,
  coins bigint not null check (coins > 0),
  created_at timestamptz not null default now(),
  constraint coin_lot_allocations_unique unique (lot_payment_id, coin_kind, spend_ledger_id)
);

create index if not exists coin_lot_allocations_lot_idx
  on public.coin_lot_allocations (lot_payment_id, coin_kind);
create index if not exists coin_lot_allocations_charge_idx
  on public.coin_lot_allocations (call_charge_id);

alter table public.coin_lot_allocations enable row level security;
revoke all on public.coin_lot_allocations from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Kazanç geri alma kayıtları
-- ---------------------------------------------------------------------------

create table if not exists public.earnings_clawbacks (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  refund_id uuid references public.payment_refunds (id) on delete restrict,
  caller_id uuid not null references auth.users (id) on delete restrict,
  earner_id uuid not null references auth.users (id) on delete restrict,
  call_charge_id uuid not null references public.call_charges (id) on delete restrict,
  earnings_ledger_id uuid not null references public.earnings_ledger (id) on delete restrict,
  coins_clawed bigint not null check (coins_clawed >= 0),
  minor_clawed bigint not null check (minor_clawed >= 0),
  applied_pending bigint not null default 0 check (applied_pending >= 0),
  applied_available bigint not null default 0 check (applied_available >= 0),
  applied_receivable bigint not null default 0 check (applied_receivable >= 0),
  commission_absorbed_minor bigint not null default 0 check (commission_absorbed_minor >= 0),
  created_at timestamptz not null default now(),
  constraint earnings_clawbacks_unique unique (payment_id, earnings_ledger_id),
  constraint earnings_clawbacks_split_sum check (
    applied_pending + applied_available + applied_receivable = minor_clawed
  )
);

create index if not exists earnings_clawbacks_earner_idx
  on public.earnings_clawbacks (earner_id, created_at desc);
create index if not exists earnings_clawbacks_payment_idx
  on public.earnings_clawbacks (payment_id);
create index if not exists earnings_clawbacks_ledger_idx
  on public.earnings_clawbacks (earnings_ledger_id);

alter table public.earnings_clawbacks enable row level security;
revoke all on public.earnings_clawbacks from anon, authenticated;
grant select on public.earnings_clawbacks to authenticated;

create policy earnings_clawbacks_select_own_or_admin
  on public.earnings_clawbacks for select to authenticated
  using (earner_id = (select auth.uid()) or public.is_admin());

create trigger earnings_clawbacks_immutable
before update or delete on public.earnings_clawbacks
for each row execute function public.prevent_financial_mutation();

create trigger coin_lot_allocations_immutable
before update or delete on public.coin_lot_allocations
for each row execute function public.prevent_financial_mutation();

-- ---------------------------------------------------------------------------
-- 4) FIFO lot hesabı
-- ---------------------------------------------------------------------------

-- Verilen paketin coin kind başına ne kadarının harcandığını, harcama
-- defter kayıtlarına (dolayısıyla çağrı faturalarına) kırılımlı döndürür.
-- Yalnızca tamamlanmış kayıtlar ve iade satırları hariç tutulur: iade satırı
-- kendi paketinin harcanmamış kısmından düştüğü için arz hattını kaydırmaz.
create or replace function public.coin_lot_spend_allocations(p_payment_id uuid)
returns table (
  coin_kind public.coin_kind,
  spend_ledger_id uuid,
  call_charge_id uuid,
  coins bigint
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with buyer as (
    select p.user_id
    from public.payments p
    where p.id = p_payment_id
  ),
  supply as (
    select
      cl.id,
      cl.coin_kind,
      cl.payment_id,
      cl.delta as amount,
      coalesce(sum(cl.delta) over (
        partition by cl.coin_kind order by cl.created_at, cl.id
        rows between unbounded preceding and 1 preceding
      ), 0) as lo,
      sum(cl.delta) over (
        partition by cl.coin_kind order by cl.created_at, cl.id
        rows between unbounded preceding and current row
      ) as hi
    from public.coin_ledger cl, buyer b
    where cl.user_id = b.user_id
      and cl.status = 'completed'
      and cl.delta > 0
      and cl.entry_type <> 'refund'
  ),
  demand as (
    select
      cl.id,
      cl.coin_kind,
      cl.call_charge_id,
      -cl.delta as amount,
      coalesce(sum(-cl.delta) over (
        partition by cl.coin_kind order by cl.created_at, cl.id
        rows between unbounded preceding and 1 preceding
      ), 0) as lo
    from public.coin_ledger cl, buyer b
    where cl.user_id = b.user_id
      and cl.status = 'completed'
      and cl.delta < 0
      and cl.entry_type <> 'refund'
  )
  select
    s.coin_kind,
    d.id as spend_ledger_id,
    d.call_charge_id,
    sum(least(s.hi, d.lo + d.amount) - greatest(s.lo, d.lo))::bigint as coins
  from supply s
  join demand d
    on d.coin_kind = s.coin_kind
   and least(s.hi, d.lo + d.amount) > greatest(s.lo, d.lo)
  where s.payment_id = p_payment_id
  group by s.coin_kind, d.id, d.call_charge_id;
$$;

-- İç yardımcılar istemciye açık değildir; definer yetkisiyle çağrılır.
revoke all on function public.coin_lot_spend_allocations(uuid) from public;
revoke all on function public.coin_lot_spend_allocations(uuid) from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Geri alma planı
-- ---------------------------------------------------------------------------

-- Lot atıflarından, hangi kazananın hangi çağrıdan ne kadar coin ve net TL
-- (minor) borçlu olduğunu üretir. Zaten geri alınmış tutarlar düşülür, değeri
-- henüz hesaplanmamış (net_minor null) kazanç satırları plana girmez.
-- `released` = kazanç satırı vadesini doldurup çekilebilir bakiyeye taşındı.
create or replace function public.refund_clawback_plan(p_payment_id uuid)
returns table (
  earner_id uuid,
  call_charge_id uuid,
  earnings_ledger_id uuid,
  coins_clawable bigint,
  minor_due bigint,
  commission_absorbed bigint,
  released boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with per_charge as (
    select a.call_charge_id, sum(a.coins) as coins
    from public.coin_lot_spend_allocations(p_payment_id) a
    where a.call_charge_id is not null
    group by a.call_charge_id
  )
  select
    cc.callee_id,
    cc.id,
    el.id,
    pc.coins,
    greatest(
      round(el.net_minor::numeric * least(pc.coins, cc.charged_coins)::numeric
            / nullif(cc.charged_coins, 0))
      - coalesce((select sum(ec.minor_clawed)
                  from public.earnings_clawbacks ec
                  where ec.earnings_ledger_id = el.id), 0),
      0)::bigint,
    case
      when cl.commission_minor is not null and cc.charged_coins > 0
      then round(cl.commission_minor::numeric
                 * least(pc.coins, cc.charged_coins)::numeric
                 / nullif(cc.charged_coins, 0))::bigint
      else 0
    end,
    exists (
      select 1 from public.earnings_releases er
      where er.earnings_ledger_id = el.id
    )
  from per_charge pc
  join public.call_charges cc on cc.id = pc.call_charge_id
  join public.earnings_ledger el on el.call_charge_id = cc.id
  left join public.commission_ledger cl on cl.call_charge_id = cc.id
  where el.status in ('pending', 'available', 'paid')
    and el.net_minor is not null
    and el.net_minor > 0
    and cc.charged_coins > 0;
$$;

revoke all on function public.refund_clawback_plan(uuid) from public;
revoke all on function public.refund_clawback_plan(uuid) from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6) İade önizlemesi (salt okunur)
-- ---------------------------------------------------------------------------

create or replace function public.admin_preview_coin_refund(p_payment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_wallet public.coin_wallets;
  v_alloc jsonb;
  v_spent_purchased bigint := 0;
  v_spent_bonus bigint := 0;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  select * into v_payment from public.payments where id = p_payment_id;
  if not found then
    raise exception 'invalid_payment';
  end if;
  if v_payment.status not in ('paid', 'refunded') then
    raise exception 'invalid_payment_state';
  end if;

  select * into v_wallet from public.coin_wallets where user_id = v_payment.user_id;

  select
    coalesce(sum(a.coins) filter (where a.coin_kind = 'purchased'), 0),
    coalesce(sum(a.coins) filter (where a.coin_kind = 'bonus'), 0)
  into v_spent_purchased, v_spent_bonus
  from public.coin_lot_spend_allocations(p_payment_id) a;

  select jsonb_agg(t order by t.coins_spent desc)
  into v_alloc
  from (
    select
      pl.earner_id,
      sum(pl.coins_clawable)::bigint as coins_spent,
      sum(pl.minor_due)::bigint as minor_due,
      sum(pl.commission_absorbed)::bigint as commission_absorbed,
      count(*)::int as charge_count,
      bool_or(pl.released) as any_released
    from public.refund_clawback_plan(p_payment_id) pl
    group by pl.earner_id
  ) t;

  return jsonb_build_object(
    'payment_id', v_payment.id,
    'buyer_id', v_payment.user_id,
    'status', v_payment.status,
    'amount_minor', v_payment.amount_minor,
    'currency', v_payment.currency,
    'base_coins', v_payment.base_coins,
    'bonus_coins', v_payment.bonus_coins,
    'spent_purchased_coins', v_spent_purchased,
    'spent_bonus_coins', v_spent_bonus,
    'recoverable_purchased_coins', greatest(
      least(v_payment.base_coins - v_spent_purchased,
            coalesce(v_wallet.purchased_coins, 0)), 0),
    'recoverable_bonus_coins', greatest(
      least(v_payment.bonus_coins - v_spent_bonus,
            coalesce(v_wallet.bonus_coins, 0)), 0),
    'earners', coalesce(v_alloc, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_preview_coin_refund(uuid) from public;
grant execute on function public.admin_preview_coin_refund(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Admin iade + kazanç geri alma akışı
-- ---------------------------------------------------------------------------

-- Tam iade: alıcının kalan paket coinleri cüzdanından düşülür, paketten
-- harcanmış coinlerin kazanca dönüşen kısmı kazanandan geri alınır, yetmeyen
-- tutar borca yazılır. İşlem sağlayıcı iade kimliğiyle idempotenttir.
create or replace function public.admin_refund_coin_payment(
  p_payment_id uuid,
  p_provider_refund_id text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid := auth.uid();
  v_payment public.payments;
  v_wallet public.coin_wallets;
  v_refund public.payment_refunds;
  v_refund_id uuid;
  v_ref text := btrim(coalesce(p_provider_refund_id, ''));
  v_spent_purchased bigint := 0;
  v_spent_bonus bigint := 0;
  v_take_purchased bigint := 0;
  v_take_bonus bigint := 0;
  v_earner record;
  v_plan record;
  v_pending bigint := 0;
  v_available bigint := 0;
  v_from_pending bigint := 0;
  v_from_available bigint := 0;
  v_from_debt bigint := 0;
  v_draw_pending bigint := 0;
  v_draw_available bigint := 0;
  v_draw_debt bigint := 0;
  v_earner_coins bigint := 0;
  v_earner_minor bigint := 0;
  v_total_coins bigint := 0;
  v_total_minor bigint := 0;
  v_total_debt bigint := 0;
  v_details jsonb := '[]'::jsonb;
  v_lang text := 'tr';
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if char_length(v_ref) < 1 or char_length(v_ref) > 200 then
    raise exception 'invalid_refund';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'invalid_payment';
  end if;

  select * into v_refund
  from public.payment_refunds
  where provider = v_payment.provider and provider_refund_id = v_ref;
  if found then
    return jsonb_build_object(
      'ok', true, 'already_refunded', true,
      'payment_id', v_payment.id, 'refund_id', v_refund.id
    );
  end if;

  if v_payment.status = 'refunded' then
    return jsonb_build_object(
      'ok', true, 'already_refunded', true,
      'payment_id', v_payment.id, 'refund_id', null
    );
  end if;
  if v_payment.status <> 'paid' then
    raise exception 'invalid_payment_state';
  end if;

  perform public.ensure_finance_accounts(v_payment.user_id);
  select * into v_wallet from public.coin_wallets
  where user_id = v_payment.user_id for update;

  insert into public.coin_lot_allocations (
    lot_payment_id, caller_id, coin_kind, spend_ledger_id, call_charge_id, coins
  )
  select p_payment_id, v_payment.user_id, a.coin_kind, a.spend_ledger_id,
         a.call_charge_id, a.coins
  from public.coin_lot_spend_allocations(p_payment_id) a
  on conflict (lot_payment_id, coin_kind, spend_ledger_id) do nothing;

  select
    coalesce(sum(coins) filter (where coin_kind = 'purchased'), 0),
    coalesce(sum(coins) filter (where coin_kind = 'bonus'), 0)
  into v_spent_purchased, v_spent_bonus
  from public.coin_lot_allocations
  where lot_payment_id = p_payment_id;

  v_take_purchased := greatest(
    least(v_payment.base_coins - v_spent_purchased, v_wallet.purchased_coins), 0);
  v_take_bonus := greatest(
    least(v_payment.bonus_coins - v_spent_bonus, v_wallet.bonus_coins), 0);

  if v_take_purchased > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'refund', 'purchased', -v_take_purchased,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_take_purchased,
      'completed', v_payment.id, 'refund:' || v_ref || ':purchase'
    );
  end if;
  if v_take_bonus > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'refund', 'bonus', -v_take_bonus,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_take_bonus,
      'completed', v_payment.id, 'refund:' || v_ref || ':bonus'
    );
  end if;

  update public.coin_wallets
  set purchased_coins = purchased_coins - v_take_purchased,
      bonus_coins = bonus_coins - v_take_bonus,
      updated_at = now()
  where user_id = v_payment.user_id;

  insert into public.payment_refunds (
    payment_id, provider, provider_refund_id, amount_minor
  )
  values (v_payment.id, v_payment.provider, v_ref, v_payment.amount_minor)
  returning id into v_refund_id;

  update public.payments
  set status = 'refunded', refunded_at = now(), updated_at = now()
  where id = v_payment.id;

  for v_earner in
    select distinct pl.earner_id
    from public.refund_clawback_plan(p_payment_id) pl
    where pl.minor_due > 0
    order by pl.earner_id
  loop
    perform public.ensure_finance_accounts(v_earner.earner_id);
    select ew.pending_minor, ew.available_minor
    into v_pending, v_available
    from public.earnings_wallets ew
    where ew.user_id = v_earner.earner_id
    for update;

    v_draw_pending := 0;
    v_draw_available := 0;
    v_draw_debt := 0;
    v_earner_coins := 0;
    v_earner_minor := 0;

    for v_plan in
      select * from public.refund_clawback_plan(p_payment_id) pl
      where pl.earner_id = v_earner.earner_id and pl.minor_due > 0
      order by pl.released, pl.minor_due desc
    loop
      v_from_pending := 0;
      v_from_available := 0;
      v_from_debt := 0;

      if not v_plan.released then
        v_from_pending := least(
          v_plan.minor_due, greatest(v_pending - v_draw_pending, 0));
        if v_plan.minor_due > v_from_pending then
          v_from_available := least(
            v_plan.minor_due - v_from_pending,
            greatest(v_available - v_draw_available, 0));
        end if;
      else
        v_from_available := least(
          v_plan.minor_due, greatest(v_available - v_draw_available, 0));
      end if;

      if v_plan.minor_due > v_from_pending + v_from_available then
        v_from_debt := v_plan.minor_due - v_from_pending - v_from_available;
      end if;

      v_draw_pending := v_draw_pending + v_from_pending;
      v_draw_available := v_draw_available + v_from_available;
      v_draw_debt := v_draw_debt + v_from_debt;
      v_earner_coins := v_earner_coins + v_plan.coins_clawable;
      v_earner_minor := v_earner_minor + v_plan.minor_due;

      insert into public.earnings_clawbacks (
        payment_id, refund_id, caller_id, earner_id, call_charge_id,
        earnings_ledger_id, coins_clawed, minor_clawed,
        applied_pending, applied_available, applied_receivable,
        commission_absorbed_minor
      )
      values (
        v_payment.id, v_refund_id, v_payment.user_id, v_earner.earner_id,
        v_plan.call_charge_id, v_plan.earnings_ledger_id,
        v_plan.coins_clawable, v_plan.minor_due,
        v_from_pending, v_from_available, v_from_debt,
        v_plan.commission_absorbed
      );
    end loop;

    update public.earnings_wallets
    set pending_minor = greatest(pending_minor - v_draw_pending, 0),
        available_minor = greatest(available_minor - v_draw_available, 0),
        receivable_minor = receivable_minor + v_draw_debt,
        updated_at = now()
    where user_id = v_earner.earner_id;

    v_total_coins := v_total_coins + v_earner_coins;
    v_total_minor := v_total_minor + v_earner_minor;
    v_total_debt := v_total_debt + v_draw_debt;

    perform public.notify_finance(
      v_earner.earner_id, 'refund_clawback',
      jsonb_build_object(
        'coins', v_earner_coins,
        'amount_minor', v_earner_minor,
        'currency', v_payment.currency,
        'payment_id', v_payment.id,
        'receivable_minor', v_draw_debt,
        'deep_link', '/earnings'
      )
    );

    select case when lower(coalesce(pp.language, '')) = 'tr' then 'tr' else 'en' end
    into v_lang
    from public.profiles_private pp
    where pp.user_id = v_earner.earner_id;
    v_lang := coalesce(v_lang, 'tr');

    if exists (
      select 1 from public.push_devices d
      where d.user_id = v_earner.earner_id and not d.disabled
    ) and public.notifications_enabled(v_earner.earner_id, 'finance') then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_earner.earner_id,
        'finance',
        'refund-clawback:' || v_payment.id::text || ':' || v_earner.earner_id::text,
        jsonb_build_object(
          'title', case when v_lang = 'tr'
            then 'Kazancın geri alındı'
            else 'Your earnings were reversed' end,
          'body', case when v_lang = 'tr'
            then 'Seni arayan kullanıcı coin paketini iade aldı. O çağrılardan kazandığın '
                 || v_earner_coins::text || ' coin ve '
                 || to_char(v_earner_minor::numeric / 100, 'FM999999990.00')
                 || ' USD hesabından düşüldü.'
            else 'A user who called you refunded their coin package. '
                 || v_earner_coins::text || ' coins and '
                 || to_char(v_earner_minor::numeric / 100, 'FM999999990.00')
                 || ' USD earned from those calls were removed.' end,
          'kind', 'finance',
          'data', jsonb_build_object(
            'deep_link', '/earnings',
            'finance_kind', 'refund_clawback',
            'payment_id', v_payment.id
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;

    v_details := v_details || jsonb_build_object(
      'earner_id', v_earner.earner_id,
      'coins', v_earner_coins,
      'minor', v_earner_minor,
      'pending', v_draw_pending,
      'available', v_draw_available,
      'receivable', v_draw_debt
    );
  end loop;

  perform public.notify_finance(
    v_payment.user_id, 'coin_payment_refunded',
    jsonb_build_object(
      'amount_minor', v_payment.amount_minor,
      'currency', v_payment.currency,
      'coins_removed', v_take_purchased + v_take_bonus,
      'payment_id', v_payment.id,
      'deep_link', '/wallet'
    )
  );

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    v_admin, 'admin_coin_payment_refund', v_payment.user_id, 'payment', v_payment.id,
    jsonb_build_object(
      'provider', v_payment.provider,
      'provider_refund_id', v_ref,
      'reason', nullif(btrim(coalesce(p_reason, '')), ''),
      'amount_minor', v_payment.amount_minor,
      'base_coins', v_payment.base_coins,
      'bonus_coins', v_payment.bonus_coins,
      'spent_purchased_coins', v_spent_purchased,
      'spent_bonus_coins', v_spent_bonus,
      'wallet_deducted', jsonb_build_object(
        'purchased', v_take_purchased, 'bonus', v_take_bonus),
      'clawed_coins', v_total_coins,
      'clawed_minor', v_total_minor,
      'new_receivable_minor', v_total_debt,
      'earners', v_details
    )
  );

  return jsonb_build_object(
    'ok', true,
    'payment_id', v_payment.id,
    'refund_id', v_refund_id,
    'wallet_deducted', jsonb_build_object(
      'purchased', v_take_purchased, 'bonus', v_take_bonus),
    'clawed_coins', v_total_coins,
    'clawed_minor', v_total_minor,
    'receivable_minor', v_total_debt,
    'earners', v_details
  );
end;
$$;

revoke all on function public.admin_refund_coin_payment(uuid, text, text) from public;
grant execute on function public.admin_refund_coin_payment(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Olgunlaşma: geri alınmış payı düşür, borcu mahsup et
-- ---------------------------------------------------------------------------

-- Bekleme süresi dolmuş kazançları çekilebilir bakiyeye taşır.
-- Geri alınmış (earnings_clawbacks) kısım yeniden serbest bırakılmaz; kalan
-- tutar önce `receivable_minor` borcuna mahsup edilir, artan bakiye
-- çekilebilir olur.
create or replace function public.release_matured_earnings_internal(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_hold integer;
  v_total bigint := 0;
  v_offset bigint := 0;
  v_amount bigint;
  v_receivable bigint := 0;
  v_row record;
begin
  select earnings_hold_hours into v_hold from public.finance_settings where id = 1;
  if v_hold is null then
    return 0;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  perform 1 from public.earnings_wallets where user_id = p_user_id for update;

  for v_row in
    select el.id, el.net_minor
    from public.earnings_ledger el
    where el.user_id = p_user_id
      and el.status = 'pending'
      and el.net_minor is not null
      and el.net_minor > 0
      and el.created_at <= now() - make_interval(hours => v_hold)
      and not exists (
        select 1 from public.earnings_releases er
        where er.earnings_ledger_id = el.id
      )
    order by el.created_at
  loop
    -- Bu kazanç satırının geri alınmış payı zaten bekleyen bakiyeden düşüldü;
    -- yalnızca kalan kısım serbest bırakılır.
    select v_row.net_minor - coalesce((
      select sum(ec.minor_clawed)
      from public.earnings_clawbacks ec
      where ec.earnings_ledger_id = v_row.id
    ), 0) into v_amount;

    if v_amount <= 0 then
      continue;
    end if;

    insert into public.earnings_releases (earnings_ledger_id, user_id, amount_minor)
    values (v_row.id, p_user_id, v_amount);
    v_total := v_total + v_amount;
  end loop;

  if v_total = 0 then
    return 0;
  end if;

  select receivable_minor into v_receivable
  from public.earnings_wallets
  where user_id = p_user_id;

  v_offset := least(v_total, coalesce(v_receivable, 0));

  update public.earnings_wallets
  set pending_minor = greatest(pending_minor - v_total, 0),
      available_minor = available_minor + (v_total - v_offset),
      receivable_minor = receivable_minor - v_offset,
      updated_at = now()
  where user_id = p_user_id;

  perform public.notify_finance(
    p_user_id, 'earnings_available',
    jsonb_build_object(
      'amount_minor', v_total - v_offset,
      'released_minor', v_total,
      'offset_minor', v_offset
    )
  );

  return v_total;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9) Borç dururken çekim engeli
-- ---------------------------------------------------------------------------

create or replace function public.block_withdrawal_with_receivable()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.earnings_wallets
    where user_id = new.user_id and receivable_minor > 0
  ) then
    raise exception 'earnings_receivable';
  end if;
  return new;
end;
$$;

revoke all on function public.block_withdrawal_with_receivable() from public;

drop trigger if exists withdrawal_requests_receivable_guard
  on public.withdrawal_requests;
create trigger withdrawal_requests_receivable_guard
before insert on public.withdrawal_requests
for each row execute function public.block_withdrawal_with_receivable();

-- ---------------------------------------------------------------------------
-- 10) Kazananın kendi borç görünümü
-- ---------------------------------------------------------------------------

create or replace function public.my_earnings_receivable()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.earnings_wallets;
  v_events jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_wallet from public.earnings_wallets where user_id = v_uid;
  if not found then
    return jsonb_build_object(
      'receivable_minor', 0, 'currency', 'USD', 'events', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'created_at', e.created_at,
    'coins', e.coins,
    'amount_minor', e.amount_minor,
    'currency', 'USD',
    'caller_id', e.caller_id
  ) order by e.created_at desc), '[]'::jsonb)
  into v_events
  from (
    select
      max(ec.created_at) as created_at,
      sum(ec.coins_clawed) as coins,
      sum(ec.minor_clawed) as amount_minor,
      (array_agg(ec.caller_id))[1] as caller_id
    from public.earnings_clawbacks ec
    where ec.earner_id = v_uid
    group by ec.payment_id
  ) e;

  return jsonb_build_object(
    'receivable_minor', v_wallet.receivable_minor,
    'currency', v_wallet.currency,
    'events', v_events
  );
end;
$$;

revoke all on function public.my_earnings_receivable() from public;
grant execute on function public.my_earnings_receivable() to authenticated;

-- Lot atıfları yalnızca yönetim tarafında okunur; istemci planı görmez.
grant select on public.coin_lot_allocations to authenticated;
create policy coin_lot_allocations_select_admin
  on public.coin_lot_allocations for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 11) Eski iade işlevi tek akışa bağlanır ve kilitlenir
-- ---------------------------------------------------------------------------
-- `refund_payment` ne ödeme sahibini ne yöneticiliği denetliyordu ve
-- authenticated rolüne açıktı: oturumu olan biri başkasının ödemesini iade
-- edip coin bakiyesini düşürebilirdi. İade artık tek yoldan yürür; eski imza
-- yeni akışa devreder ve yalnızca servis rolü ile yöneticilere kapalı kalır.
create or replace function public.refund_payment(
  p_payment_id uuid,
  p_provider_refund_id text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if current_user not in ('postgres', 'service_role') and not public.is_admin() then
    raise exception 'not_admin';
  end if;
  perform public.admin_refund_coin_payment(
    p_payment_id, p_provider_refund_id, 'refund_payment'
  );
  return (select * from public.payments where id = p_payment_id);
end;
$$;

revoke all on function public.refund_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.refund_payment(uuid, text) to service_role;

-- Zamanlanmış iş dışındaki çağırmalar tüm kullanıcıların bakiyesini
-- hareketlendirdiği için istemciye kapalıdır.
revoke all on function public.release_all_matured_earnings() from public, anon, authenticated;
grant execute on function public.release_all_matured_earnings() to service_role;
