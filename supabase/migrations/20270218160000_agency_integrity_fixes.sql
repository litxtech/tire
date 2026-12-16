-- Ajans butunluk duzeltmeleri (denetim bulgulari 1-5).
-- 1) Ic ajans fonksiyonlarinin (ozellikle agency_refresh_creator_performance)
--    anon/authenticated EXECUTE izinleri kapatilir.
-- 2) Varsayilan komisyon plani mekanizmasi eklenir; plan atanmamis ajanslar
--    varsayilan plana duser ve yeni ajanslara otomatik atanir.
-- 3) Iade/ters ibrazda uretici ve ilk satin alma komisyonlari otomatik ve
--    oransal olarak ters kayda alinir; cuzdan hesaplamasi ters kayitlara duyarli.
-- 4) agency_apply_code ekip uyelerinin (manager/finance/viewer vb.) kendi
--    ajansinin koduyla atif yapmasini engeller.
-- 5) Payout profil para birimi ajansin cuzdan/komisyon para birimiyle uyumlu
--    olmaya zorlanir (payout_currency_mismatch).

begin;

-- ---------------------------------------------------------------------------
-- 1) Komisyon plani: varsayilan plan sutunu ve tekil varsayilan indeksi
-- ---------------------------------------------------------------------------
alter table public.commission_plans
  add column if not exists is_default boolean not null default false;

create unique index if not exists commission_plans_default_type_uidx
  on public.commission_plans (plan_type)
  where is_default;

create or replace function public.agency_public_plan(p_plan public.commission_plans)
returns jsonb
language sql
immutable
as $$
  select case when p_plan.id is null then null else jsonb_build_object(
    'id', p_plan.id,
    'name', p_plan.name,
    'plan_type', p_plan.plan_type,
    'country_code', p_plan.country_code,
    'currency_code', p_plan.currency_code,
    'calculation_method', p_plan.calculation_method,
    'commission_rate_bps', p_plan.commission_rate_bps,
    'fixed_amount_minor', p_plan.fixed_amount_minor,
    'minimum_threshold_minor', p_plan.minimum_threshold_minor,
    'maximum_amount_minor', p_plan.maximum_amount_minor,
    'revenue_basis', p_plan.revenue_basis,
    'qualification_events', to_jsonb(p_plan.qualification_events),
    'tiers', p_plan.tiers,
    'status', p_plan.status,
    'version', p_plan.version,
    'is_default', p_plan.is_default,
    'effective_from', p_plan.effective_from,
    'effective_until', p_plan.effective_until
  ) end;
$$;

-- Varsayilan plan tohumlamasi: her tur icin global, gecerli, onayli/aktif plan
-- varsa o plan varsayilan secilir; yoksa makul varsayilanlarla olusturulur.
do $$
declare
  v_type public.commission_plan_type;
  v_plan_id uuid;
  v_currency char(3);
  v_name text;
begin
  select coalesce(default_currency, 'USD') into v_currency
  from public.agency_settings where id = 1;
  if v_currency is null then
    v_currency := 'USD';
  end if;

  foreach v_type in array array['acquisition', 'creator_revenue']::public.commission_plan_type[]
  loop
    if not exists (
      select 1 from public.commission_plans
      where plan_type = v_type and is_default
    ) then
      select cp.id into v_plan_id
      from public.commission_plans cp
      where cp.plan_type = v_type
        and cp.status in ('approved', 'active')
        and cp.country_code is null
        and cp.effective_from <= now()
        and (cp.effective_until is null or cp.effective_until > now())
      order by cp.effective_from desc, cp.created_at desc
      limit 1;

      if v_plan_id is not null then
        update public.commission_plans set is_default = true where id = v_plan_id;
      else
        v_name := case v_type
          when 'acquisition' then 'Default acquisition commission'
          else 'Default creator revenue commission'
        end;

        insert into public.commission_plans (
          name, plan_type, country_code, currency_code, calculation_method,
          commission_rate_bps, fixed_amount_minor, minimum_threshold_minor,
          maximum_amount_minor, revenue_basis, qualification_events, tiers,
          effective_from, effective_until, status, approved_at, is_default
        ) values (
          v_name, v_type, null, v_currency, 'percentage',
          2000, null, 0, null,
          'net_after_platform', array['first_purchase']::text[], null,
          now(), null, 'active', now(), true
        );
      end if;
      v_plan_id := null;
    end if;
  end loop;
end;
$$;

-- Mevcut plan atanmamis ajanslari varsayilan edinim planina bagla.
alter table public.agencies disable trigger agencies_guard;
update public.agencies a
set commission_plan_id = (
      select cp.id from public.commission_plans cp
      where cp.plan_type = 'acquisition' and cp.is_default
        and cp.status in ('approved', 'active')
      order by cp.effective_from desc
      limit 1
    )
where a.commission_plan_id is null
  and exists (
    select 1 from public.commission_plans cp
    where cp.plan_type = 'acquisition' and cp.is_default
      and cp.status in ('approved', 'active')
  );
alter table public.agencies enable trigger agencies_guard;

-- Yeni olusturulan ajanslara (ornegin basvuru onayinda) varsayilan edinim
-- planini otomatik ata.
create or replace function public.agency_assign_default_plan()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_plan uuid;
begin
  if new.commission_plan_id is not null then
    return new;
  end if;

  select cp.id into v_plan
  from public.commission_plans cp
  where cp.plan_type = 'acquisition'
    and cp.is_default
    and cp.status in ('approved', 'active')
    and cp.effective_from <= now()
    and (cp.effective_until is null or cp.effective_until > now())
  order by cp.effective_from desc
  limit 1;

  if v_plan is not null then
    update public.agencies
    set commission_plan_id = v_plan
    where id = new.id and commission_plan_id is null;
  end if;
  return new;
end;
$$;

drop trigger if exists agencies_default_plan_assign on public.agencies;
create trigger agencies_default_plan_assign
  after insert on public.agencies
  for each row execute function public.agency_assign_default_plan();

-- Plan cozumleme: uygun olmayan aday atlanir (sonraki adaya dusulur), hicbir
-- atama yoksa veya gecersizse o tur icin varsayilan plana dusulur.
create or replace function public.agency_resolve_plan(
  p_agency_id uuid,
  p_representative_id uuid,
  p_membership_id uuid,
  p_plan_type public.commission_plan_type,
  p_country text default null
)
returns public.commission_plans
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_plan public.commission_plans;
begin
  if not exists (
    select 1 from public.agencies a
    where a.id = p_agency_id and a.status = 'active'
  ) then
    return v_plan;
  end if;

  if p_membership_id is not null then
    select cp.* into v_plan
    from public.agency_creator_memberships m
    join public.commission_plans cp on cp.id = m.commission_plan_id
    where m.id = p_membership_id
      and cp.plan_type = p_plan_type
      and cp.status in ('approved', 'active')
      and cp.effective_from <= now()
      and (cp.effective_until is null or cp.effective_until > now())
      and (cp.country_code is null or p_country is null or upper(p_country) = cp.country_code)
    limit 1;
    if v_plan.id is not null then
      return v_plan;
    end if;
    v_plan := null;
  end if;

  if p_representative_id is not null then
    select cp.* into v_plan
    from public.agency_representatives r
    join public.commission_plans cp on cp.id = r.commission_plan_id
    where r.id = p_representative_id
      and cp.plan_type = p_plan_type
      and cp.status in ('approved', 'active')
      and cp.effective_from <= now()
      and (cp.effective_until is null or cp.effective_until > now())
      and (cp.country_code is null or p_country is null or upper(p_country) = cp.country_code)
    limit 1;
    if v_plan.id is not null then
      return v_plan;
    end if;
    v_plan := null;
  end if;

  select cp.* into v_plan
  from public.agencies a
  join public.commission_plans cp on cp.id = a.commission_plan_id
  where a.id = p_agency_id
    and cp.plan_type = p_plan_type
    and cp.status in ('approved', 'active')
    and cp.effective_from <= now()
    and (cp.effective_until is null or cp.effective_until > now())
    and (cp.country_code is null or p_country is null or upper(p_country) = cp.country_code)
  limit 1;
  if v_plan.id is not null then
    return v_plan;
  end if;
  v_plan := null;

  select cp.* into v_plan
  from public.commission_plans cp
  where cp.is_default
    and cp.plan_type = p_plan_type
    and cp.status in ('approved', 'active')
    and cp.effective_from <= now()
    and (cp.effective_until is null or cp.effective_until > now())
    and (cp.country_code is null or p_country is null or upper(p_country) = cp.country_code)
  order by cp.effective_from desc
  limit 1;

  return v_plan;
end;
$$;

-- Admin: bir plani turunun varsayilani yapar.
create or replace function public.admin_set_default_commission_plan(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plan public.commission_plans;
begin
  perform public.admin_require('agencies.plans.manage');

  select * into v_plan from public.commission_plans where id = p_id for update;
  if not found then
    raise exception 'invalid_commission_plan' using errcode = '22023';
  end if;
  if v_plan.status not in ('approved', 'active') then
    raise exception 'invalid_commission_plan' using errcode = '22023';
  end if;
  if v_plan.effective_until is not null and v_plan.effective_until <= now() then
    raise exception 'invalid_commission_plan' using errcode = '22023';
  end if;

  update public.commission_plans
  set is_default = false
  where plan_type = v_plan.plan_type and is_default and id <> v_plan.id;

  update public.commission_plans
  set is_default = true
  where id = v_plan.id
  returning * into v_plan;

  perform public.agency_audit(
    null, 'commission_plan_default_set', 'commission_plans', v_plan.id::text,
    null,
    jsonb_build_object('plan_type', v_plan.plan_type, 'name', v_plan.name),
    null, v_uid
  );
  perform public.admin_log(
    'commission_plan_default_set', 'commission_plans', v_plan.id::text,
    null,
    jsonb_build_object('plan_type', v_plan.plan_type, 'name', v_plan.name),
    null
  );

  return public.agency_public_plan(v_plan);
end;
$$;

revoke all on function public.admin_set_default_commission_plan(uuid) from public, anon;
grant execute on function public.admin_set_default_commission_plan(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Ters kayit altyapisi ve cuzdan hesaplamasi
-- ---------------------------------------------------------------------------

-- Askidaki ajanslarda bile otomatik iade ters kaydi yazilabilsin diye
-- adjustment + reversal_of_id kayitlari guard'dan muaf tutulur.
create or replace function public.agency_guard_commission_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.source_type = 'adjustment' and new.reversal_of_id is not null then
    return new;
  end if;
  if public.agency_is_platform_admin((select auth.uid())) then
    return new;
  end if;
  if exists (
    select 1 from public.agencies a
    where a.id = new.agency_id and a.status = 'active'
  ) then
    return new;
  end if;
  return null;
end;
$$;

-- Ters kayitlara duyarli cuzdan: kismi ters kayitlar orijinalin durum
-- kovasina net etki eder; orijinal tamamen ters ise ters kaydi da sayilmaz.
create or replace function public.agency_wallet_refresh(p_agency_id uuid, p_currency text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_currency char(3) := upper(btrim(coalesce(p_currency, 'USD')));
  v_pending bigint;
  v_available_ledger bigint;
  v_hold_ledger bigint;
  v_active_payouts bigint;
  v_paid_payouts bigint;
  v_available bigint;
  v_on_hold bigint;
  v_row public.agency_wallets;
begin
  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency';
  end if;

  select
    coalesce(sum(case when t.bucket_status in ('pending', 'approved') then t.amount else 0 end), 0),
    coalesce(sum(case when t.bucket_status = 'available' then t.amount else 0 end), 0),
    coalesce(sum(case when t.bucket_status = 'on_hold' then t.amount else 0 end), 0)
  into v_pending, v_available_ledger, v_hold_ledger
  from (
    select
      case
        when l.reversal_of_id is not null
          then coalesce(o.ledger_status::text, l.ledger_status::text)
        else l.ledger_status::text
      end as bucket_status,
      case
        when l.ledger_status = 'reversed' then 0
        when l.reversal_of_id is not null
             and coalesce(o.ledger_status::text, 'reversed') in ('reversed', 'rejected') then 0
        else l.commission_amount_minor
      end as amount
    from public.agency_commission_ledger l
    left join public.agency_commission_ledger o on o.id = l.reversal_of_id
    where l.agency_id = p_agency_id
      and l.currency_code = v_currency
  ) t;

  select
    coalesce(sum(amount_minor) filter (
      where payout_status in ('requested', 'under_review', 'approved', 'processing')), 0),
    coalesce(sum(amount_minor) filter (where payout_status = 'paid'), 0)
  into v_active_payouts, v_paid_payouts
  from public.agency_payouts
  where agency_id = p_agency_id and currency_code = v_currency;

  v_available := v_available_ledger - v_active_payouts - v_paid_payouts;
  v_on_hold := v_hold_ledger + v_active_payouts;

  insert into public.agency_wallets (
    agency_id, currency_code, available_balance_minor,
    pending_balance_minor, on_hold_balance_minor, lifetime_paid_minor
  )
  values (
    p_agency_id, v_currency, v_available, v_pending, v_on_hold, v_paid_payouts
  )
  on conflict (agency_id, currency_code) do update
  set available_balance_minor = excluded.available_balance_minor,
      pending_balance_minor = excluded.pending_balance_minor,
      on_hold_balance_minor = excluded.on_hold_balance_minor,
      lifetime_paid_minor = excluded.lifetime_paid_minor,
      updated_at = now()
  returning * into v_row;

  return jsonb_build_object(
    'agency_id', v_row.agency_id,
    'currency_code', v_row.currency_code,
    'available_balance_minor', v_row.available_balance_minor,
    'pending_balance_minor', v_row.pending_balance_minor,
    'on_hold_balance_minor', v_row.on_hold_balance_minor,
    'lifetime_paid_minor', v_row.lifetime_paid_minor,
    'updated_at', v_row.updated_at
  );
end;
$$;

-- Ortak ters kayit yazici: negatif adjustment satiri olusturur, gerekirse
-- orijinali 'reversed' isaretler ve cuzdani yeniler.
create or replace function public.agency_reverse_ledger_entry(
  p_original_id uuid,
  p_amount bigint,
  p_idempotency_key text,
  p_note text,
  p_actor uuid,
  p_mark_reversed boolean
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.agency_commission_ledger;
  v_amount bigint;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_reversal_id uuid;
begin
  if v_key = '' then
    raise exception 'invalid_reversal_key' using errcode = '22023';
  end if;

  select * into v_row
  from public.agency_commission_ledger
  where id = p_original_id
  for update;
  if not found then
    return null;
  end if;
  if v_row.ledger_status in ('rejected', 'reversed') then
    return null;
  end if;

  v_amount := least(greatest(coalesce(p_amount, 0), 0), v_row.commission_amount_minor);
  if v_amount <= 0 then
    return null;
  end if;

  insert into public.agency_commission_ledger (
    agency_id, representative_id, creator_user_id, membership_id,
    commission_plan_id, commission_type, source_type, source_transaction_id,
    source_currency, gross_amount_minor, eligible_base_minor,
    commission_rate_bps, commission_amount_minor, currency_code,
    exchange_rate_id, ledger_status, reference_period, idempotency_key,
    note, reversal_of_id, approved_by, approved_at, settled_at
  ) values (
    v_row.agency_id, v_row.representative_id, v_row.creator_user_id, v_row.membership_id,
    v_row.commission_plan_id, v_row.commission_type, 'adjustment', v_row.id::text,
    v_row.source_currency, 0, 0,
    v_row.commission_rate_bps, -v_amount, v_row.currency_code,
    v_row.exchange_rate_id, v_row.ledger_status, v_row.reference_period, v_key,
    left(coalesce(p_note, 'Commission reversal'), 400), v_row.id,
    p_actor, now(),
    case when v_row.ledger_status = 'available' then now() else null end
  )
  on conflict (idempotency_key) do nothing
  returning id into v_reversal_id;

  if v_reversal_id is null then
    select id into v_reversal_id
    from public.agency_commission_ledger
    where idempotency_key = v_key;
  end if;

  if p_mark_reversed then
    update public.agency_commission_ledger
    set ledger_status = 'reversed',
        note = left(
          coalesce(nullif(note, '') || ' | ', '') || 'Reversed: ' || coalesce(left(p_note, 200), 'auto'),
          600
        )
    where id = v_row.id and ledger_status <> 'reversed';

    select * into v_row from public.agency_commission_ledger where id = v_row.id;
  end if;

  if v_reversal_id is not null then
    perform public.agency_wallet_tx(
      v_row.agency_id,
      'commission_reversed',
      -v_amount,
      v_row.currency_code::text,
      'agency_commission_ledger',
      v_row.id,
      'wallet-reversal:' || v_key,
      left(coalesce(p_note, 'Commission reversal'), 240)
    );
    perform public.agency_wallet_refresh(v_row.agency_id, v_row.currency_code::text);
  end if;

  return v_reversal_id;
end;
$$;

-- Uretici kazanci iadesi (earnings_clawbacks) sonrasi creator_revenue
-- komisyonunu kumulatif olarak oransal ters kayda alir.
create or replace function public.agency_auto_reverse_creator_commission(
  p_earnings_ledger_id uuid,
  p_reason text default 'refund_clawback'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_earning public.earnings_ledger;
  v_original public.agency_commission_ledger;
  v_total_clawed bigint := 0;
  v_applied_clawed bigint := 0;
  v_target bigint := 0;
  v_already bigint := 0;
  v_delta bigint := 0;
  v_key text;
  v_mark boolean := false;
  v_reversal_id uuid;
  v_owner uuid;
  v_agency_name text;
begin
  select * into v_earning from public.earnings_ledger where id = p_earnings_ledger_id;
  if not found or v_earning.net_minor is null or v_earning.net_minor <= 0 then
    return null;
  end if;

  select * into v_original
  from public.agency_commission_ledger
  where source_type = 'creator_release'
    and source_transaction_id = p_earnings_ledger_id::text
    and reversal_of_id is null
    and commission_amount_minor > 0
  order by created_at
  limit 1
  for update;
  if not found then
    return null;
  end if;
  if v_original.ledger_status in ('rejected', 'reversed') then
    return null;
  end if;

  select coalesce(sum(minor_clawed), 0) into v_total_clawed
  from public.earnings_clawbacks
  where earnings_ledger_id = p_earnings_ledger_id;
  if v_total_clawed <= 0 then
    return null;
  end if;

  v_applied_clawed := least(v_total_clawed, v_earning.net_minor);
  v_target := least(
    v_original.commission_amount_minor,
    round(
      v_original.commission_amount_minor::numeric
      * v_applied_clawed::numeric
      / v_earning.net_minor::numeric
    )::bigint
  );

  select coalesce(-sum(commission_amount_minor), 0) into v_already
  from public.agency_commission_ledger
  where reversal_of_id = v_original.id and commission_amount_minor < 0;

  v_delta := v_target - v_already;
  if v_delta <= 0 then
    return null;
  end if;

  v_key := 'agency-auto-reversal:creator:' || v_original.id::text || ':' || v_target::text;
  v_mark := (v_already + v_delta) >= v_original.commission_amount_minor;

  v_reversal_id := public.agency_reverse_ledger_entry(
    v_original.id,
    v_delta,
    v_key,
    left(
      'Auto-reversal (' || coalesce(p_reason, 'refund_clawback') || '): clawback '
      || v_applied_clawed::text || '/' || v_earning.net_minor::text,
      590
    ),
    null,
    v_mark
  );
  if v_reversal_id is null then
    return null;
  end if;

  select owner_user_id, name into v_owner, v_agency_name
  from public.agencies where id = v_original.agency_id;
  if v_owner is not null then
    perform public.agency_notify(
      v_owner,
      v_original.agency_id,
      'commission_reversed',
      'Commission reversed',
      'A creator commission was automatically reversed after a refund clawback.',
      jsonb_build_object(
        'ledger_id', v_original.id,
        'reversal_id', v_reversal_id,
        'amount_minor', -v_delta,
        'currency', v_original.currency_code,
        'reason', p_reason,
        'agency_name', v_agency_name
      ),
      'agency-auto-reversal-notify:' || v_key
    );
  end if;

  perform public.agency_audit(
    v_original.agency_id,
    'commission_auto_reversed',
    'agency_commission_ledger',
    v_original.id::text,
    jsonb_build_object('status', v_original.ledger_status),
    jsonb_build_object(
      'reversal_id', v_reversal_id,
      'reversed_minor', v_delta,
      'target_minor', v_target,
      'clawed_minor', v_total_clawed,
      'net_minor', v_earning.net_minor,
      'kind', 'creator_revenue'
    ),
    p_reason,
    null
  );

  return v_reversal_id;
end;
$$;

-- Ilk satin alma (referral_event) komisyonu icin iade oranina gore ters kayit.
create or replace function public.agency_auto_reverse_referral_event_commission(
  p_event_id uuid,
  p_reason text default 'payment_refunded'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.agency_referral_events;
  v_original public.agency_commission_ledger;
  v_payment public.payments;
  v_refunded bigint := 0;
  v_ratio numeric := 1;
  v_target bigint;
  v_already bigint := 0;
  v_delta bigint;
  v_key text;
  v_mark boolean := false;
  v_reversal_id uuid;
  v_owner uuid;
  v_agency_name text;
begin
  select * into v_event from public.agency_referral_events where id = p_event_id;
  if not found then
    return null;
  end if;

  select * into v_payment
  from public.payments
  where id::text = coalesce(v_event.source_transaction_id, '');

  if found and v_payment.amount_minor > 0 then
    select coalesce(sum(amount_minor), 0) into v_refunded
    from public.payment_refunds
    where payment_id = v_payment.id;

    if v_refunded > 0 then
      v_ratio := least(1::numeric, v_refunded::numeric / v_payment.amount_minor::numeric);
    elsif v_payment.status = 'refunded' then
      v_ratio := 1;
    else
      v_ratio := 0;
    end if;
  end if;

  if v_ratio <= 0 then
    return null;
  end if;

  select * into v_original
  from public.agency_commission_ledger
  where source_type = 'referral_event'
    and source_transaction_id = p_event_id::text
    and reversal_of_id is null
    and commission_amount_minor > 0
  order by created_at
  limit 1
  for update;
  if not found or v_original.ledger_status in ('rejected', 'reversed') then
    return null;
  end if;

  v_target := least(
    v_original.commission_amount_minor,
    round(v_original.commission_amount_minor::numeric * v_ratio)::bigint
  );
  if v_target <= 0 then
    return null;
  end if;

  select coalesce(-sum(commission_amount_minor), 0) into v_already
  from public.agency_commission_ledger
  where reversal_of_id = v_original.id and commission_amount_minor < 0;

  v_delta := v_target - v_already;
  if v_delta <= 0 then
    return null;
  end if;

  v_key := 'agency-auto-reversal:acq:' || v_original.id::text || ':' || v_target::text;
  v_mark := (v_already + v_delta) >= v_original.commission_amount_minor;

  v_reversal_id := public.agency_reverse_ledger_entry(
    v_original.id,
    v_delta,
    v_key,
    left(
      'Auto-reversal (' || coalesce(p_reason, 'payment_refunded')
      || '): refund ' || round(v_ratio * 100)::text || '%',
      590
    ),
    null,
    v_mark
  );
  if v_reversal_id is null then
    return null;
  end if;

  if v_mark then
    update public.agency_referral_events
    set status = 'reversed'
    where id = v_event.id and status = 'qualified';
  end if;

  select owner_user_id, name into v_owner, v_agency_name
  from public.agencies where id = v_original.agency_id;
  if v_owner is not null then
    perform public.agency_notify(
      v_owner,
      v_original.agency_id,
      'commission_reversed',
      'Commission reversed',
      'A first purchase commission was automatically reversed after a payment refund.',
      jsonb_build_object(
        'ledger_id', v_original.id,
        'reversal_id', v_reversal_id,
        'amount_minor', -v_delta,
        'currency', v_original.currency_code,
        'reason', p_reason,
        'refund_ratio', v_ratio,
        'agency_name', v_agency_name
      ),
      'agency-auto-reversal-notify:' || v_key
    );
  end if;

  perform public.agency_audit(
    v_original.agency_id,
    'commission_auto_reversed',
    'agency_commission_ledger',
    v_original.id::text,
    jsonb_build_object('status', v_original.ledger_status),
    jsonb_build_object(
      'reversal_id', v_reversal_id,
      'reversed_minor', v_delta,
      'target_minor', v_target,
      'refund_ratio', v_ratio,
      'kind', 'acquisition'
    ),
    p_reason,
    null
  );

  return v_reversal_id;
end;
$$;

create or replace function public.agency_auto_reverse_acquisition_for_payment(
  p_payment_id uuid,
  p_reason text default 'payment_refunded'
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
  v_count integer := 0;
begin
  for v_event_id in
    select e.id
    from public.agency_referral_events e
    where e.source_transaction_id = p_payment_id::text
      and e.event_type = 'first_purchase'
  loop
    if public.agency_auto_reverse_referral_event_commission(v_event_id, p_reason) is not null then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

create or replace function public.agency_on_earnings_clawback()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    perform public.agency_auto_reverse_creator_commission(new.earnings_ledger_id, 'refund_clawback');
  exception when others then
    perform public.agency_audit(
      null, 'commission_auto_reversal_error', 'earnings_clawbacks', new.id::text,
      null, jsonb_build_object('error', sqlerrm, 'earnings_ledger_id', new.earnings_ledger_id),
      'clawback_trigger', null
    );
  end;
  return new;
end;
$$;

drop trigger if exists agency_earnings_clawbacks_reversal on public.earnings_clawbacks;
create trigger agency_earnings_clawbacks_reversal
  after insert on public.earnings_clawbacks
  for each row execute function public.agency_on_earnings_clawback();

create or replace function public.agency_on_payment_refund()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment_id uuid;
begin
  if tg_table_name = 'payment_refunds' then
    v_payment_id := new.payment_id;
  elsif tg_table_name = 'payments' then
    v_payment_id := new.id;
  else
    return new;
  end if;

  begin
    perform public.agency_auto_reverse_acquisition_for_payment(v_payment_id, 'payment_refunded');
  exception when others then
    perform public.agency_audit(
      null, 'commission_auto_reversal_error', 'payments', v_payment_id::text,
      null, jsonb_build_object('error', sqlerrm),
      'payment_refund_trigger', null
    );
  end;
  return new;
end;
$$;

drop trigger if exists agency_payment_refunds_reversal on public.payment_refunds;
create trigger agency_payment_refunds_reversal
  after insert on public.payment_refunds
  for each row execute function public.agency_on_payment_refund();

drop trigger if exists agency_payments_refund_reversal on public.payments;
create trigger agency_payments_refund_reversal
  after update of status on public.payments
  for each row
  when (new.status = 'refunded' and old.status is distinct from 'refunded')
  execute function public.agency_on_payment_refund();

-- Uretici komisyonu olusturma: iade trigger'i oncesinde birikmis clawback
-- varsa olusturma sonrasi otomatik ters kaydi da uygula.
create or replace function public.agency_create_creator_commission(p_earnings_ledger_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_earning public.earnings_ledger;
  v_member public.agency_creator_memberships;
  v_plan public.commission_plans;
  v_fx jsonb;
  v_base bigint;
  v_source_base bigint;
  v_amount bigint;
  v_ledger_id uuid;
  v_agency_name text;
begin
  select * into v_earning
  from public.earnings_ledger
  where id = p_earnings_ledger_id;
  if not found then
    return null;
  end if;

  select * into v_member
  from public.agency_creator_memberships cm
  where cm.creator_user_id = v_earning.user_id
    and cm.creator_status in ('active', 'paused', 'terminated')
    and v_earning.created_at::date >= cm.start_date
    and (cm.end_date is null or v_earning.created_at::date <= cm.end_date)
  order by cm.accepted_at desc nulls last, cm.created_at desc
  limit 1;

  if not found then
    return null;
  end if;

  v_plan := public.agency_resolve_plan(
    v_member.agency_id, null, v_member.id, 'creator_revenue', null
  );
  if v_plan.id is null then
    perform public.agency_audit(
      v_member.agency_id, 'commission_plan_missing', 'agency_commission_ledger',
      p_earnings_ledger_id::text, null,
      jsonb_build_object('kind', 'creator_revenue', 'membership_id', v_member.id),
      'No valid creator_revenue commission plan resolved', null
    );
    return null;
  end if;

  v_source_base := public.agency_revenue_base(
    v_plan.revenue_basis, v_earning.gross_minor, v_earning.net_minor
  );
  if v_source_base <= 0 then
    return null;
  end if;

  v_fx := public.agency_fx_lookup(v_earning.currency::text, v_plan.currency_code::text);
  if v_fx is null then
    return null;
  end if;

  v_base := public.agency_convert_minor(v_source_base, (v_fx ->> 'rate_micros')::bigint);
  v_amount := public.agency_plan_compute(v_plan, v_base);

  if v_amount <= 0 then
    return null;
  end if;

  insert into public.agency_commission_ledger (
    agency_id, creator_user_id, membership_id, commission_plan_id, commission_type,
    source_type, source_transaction_id, source_currency,
    gross_amount_minor, eligible_base_minor, commission_rate_bps,
    commission_amount_minor, currency_code, exchange_rate_id,
    ledger_status, reference_period, idempotency_key
  )
  values (
    v_member.agency_id, v_earning.user_id, v_member.id, v_plan.id, 'creator_revenue',
    'creator_release', v_earning.id::text, v_earning.currency,
    v_source_base, v_base, v_plan.commission_rate_bps,
    v_amount, v_plan.currency_code, (v_fx ->> 'exchange_rate_id')::uuid,
    'pending', to_char(v_earning.created_at, 'YYYY-MM'),
    'agency-creator:' || v_earning.id::text
  )
  on conflict (idempotency_key) do nothing
  returning id into v_ledger_id;

  if v_ledger_id is null then
    select id into v_ledger_id
    from public.agency_commission_ledger
    where idempotency_key = 'agency-creator:' || v_earning.id::text;
  end if;

  select name into v_agency_name from public.agencies where id = v_member.agency_id;

  perform public.agency_wallet_tx(
    v_member.agency_id, 'commission_pending', v_amount, v_plan.currency_code,
    'agency_commission_ledger', v_ledger_id,
    'wallet-pending-creator:' || v_earning.id::text, 'Creator revenue share'
  );

  perform public.agency_notify(
    (select owner_user_id from public.agencies where id = v_member.agency_id),
    v_member.agency_id, 'commission_pending',
    'Creator revenue share pending',
    'A creator you manage generated new eligible revenue. The commission awaits finance approval.',
    jsonb_build_object(
      'amount_minor', v_amount,
      'currency', v_plan.currency_code,
      'creator_user_id', v_earning.user_id,
      'agency_name', v_agency_name
    ),
    'agency-creator-notify:' || v_earning.id::text
  );

  begin
    perform public.agency_auto_reverse_creator_commission(v_earning.id, 'pre_release_clawback');
  exception when others then
    perform public.agency_audit(
      v_member.agency_id, 'commission_auto_reversal_error', 'agency_commission_ledger',
      v_ledger_id::text, null, jsonb_build_object('error', sqlerrm),
      'pre_release_clawback', null
    );
  end;

  return v_ledger_id;
end;
$$;

-- Admin manuel ters kayit: kalan (henuz ters kayda alinmamis) tutar uzerinden
-- ortak ters kayit yazicisini kullanir (kismi otomatik ters kayitlarla uyumlu).
create or replace function public.admin_set_ledger_status(p_id uuid, p_action text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.agency_commission_ledger;
  v_before text;
  v_new_status public.agency_ledger_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reversal_id uuid;
  v_reversed_so_far bigint := 0;
  v_remaining bigint := 0;
begin
  perform public.admin_require('agencies.finance');
  select * into v_row from public.agency_commission_ledger where id = p_id for update;
  if not found then
    raise exception 'ledger_entry_not_found' using errcode = 'P0002';
  end if;
  v_before := v_row.ledger_status::text;

  if p_action = 'approve' then
    v_new_status := 'approved';
  elsif p_action = 'release' then
    v_new_status := 'available';
  elsif p_action = 'hold' then
    v_new_status := 'on_hold';
  elsif p_action = 'reject' then
    v_new_status := 'rejected';
  elsif p_action = 'reverse' then
    if v_reason is null then
      raise exception 'reason_required' using errcode = '22023';
    end if;
    if v_row.ledger_status in ('rejected', 'reversed') then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;

    select coalesce(-sum(commission_amount_minor), 0) into v_reversed_so_far
    from public.agency_commission_ledger
    where reversal_of_id = v_row.id and commission_amount_minor < 0;
    v_remaining := v_row.commission_amount_minor - v_reversed_so_far;
    if v_remaining <= 0 then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;

    v_reversal_id := public.agency_reverse_ledger_entry(
      v_row.id, v_remaining,
      'agency-reversal:' || v_row.id::text,
      'Reversal: ' || v_reason,
      v_uid, true
    );
    if v_reversal_id is null then
      raise exception 'invalid_state_transition' using errcode = '22023';
    end if;

    select * into v_row from public.agency_commission_ledger where id = v_row.id;

    perform public.agency_wallet_refresh(v_row.agency_id, v_row.currency_code::text);

    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_row.agency_id),
      v_row.agency_id, 'commission_reversed',
      'Commission reversed',
      'A commission entry was reversed by the finance team.',
      jsonb_build_object(
        'ledger_id', v_row.id,
        'reversal_id', v_reversal_id,
        'amount_minor', -v_remaining,
        'currency', v_row.currency_code,
        'reason', v_reason
      )
    );
    perform public.agency_audit(
      v_row.agency_id, 'commission_reversed', 'agency_commission_ledger', v_row.id::text,
      jsonb_build_object('status', v_before),
      jsonb_build_object('status', 'reversed', 'reversal_id', v_reversal_id,
        'amount_minor', -v_remaining),
      v_reason, v_uid
    );
    perform public.admin_log('commission_reversed', 'agency_commission_ledger', v_row.id::text,
      jsonb_build_object('status', v_before), jsonb_build_object('reversal_id', v_reversal_id), v_reason);

    return jsonb_build_object(
      'id', v_row.id, 'ledger_status', v_row.ledger_status, 'reversal_id', v_reversal_id
    );
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  if v_new_status = v_row.ledger_status then
    return jsonb_build_object('id', v_row.id, 'ledger_status', v_row.ledger_status);
  end if;
  if v_row.ledger_status = 'reversed' then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  update public.agency_commission_ledger
  set ledger_status = v_new_status,
      approved_by = case when v_new_status = 'approved' then v_uid else approved_by end,
      approved_at = case when v_new_status = 'approved' then now() else approved_at end,
      settled_at = case when v_new_status = 'available' then now() else settled_at end
  where id = v_row.id
  returning * into v_row;

  perform public.agency_wallet_refresh(v_row.agency_id, v_row.currency_code::text);

  if v_new_status = 'available' then
    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_row.agency_id),
      v_row.agency_id, 'commission_available',
      'Commission available',
      'A commission entry is now available in your agency wallet.',
      jsonb_build_object('ledger_id', v_row.id, 'amount_minor', v_row.commission_amount_minor,
        'currency', v_row.currency_code)
    );
  elsif v_new_status = 'on_hold' then
    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_row.agency_id),
      v_row.agency_id, 'commission_on_hold',
      'Commission on hold',
      'A commission entry was placed on hold for review.',
      jsonb_build_object('ledger_id', v_row.id, 'reason', v_reason)
    );
  end if;

  perform public.agency_audit(
    v_row.agency_id, 'commission_status_' || v_new_status::text, 'agency_commission_ledger',
    v_row.id::text, jsonb_build_object('status', v_before),
    jsonb_build_object('status', v_new_status), v_reason, v_uid
  );
  perform public.admin_log('commission_status_' || v_new_status::text, 'agency_commission_ledger',
    v_row.id::text, jsonb_build_object('status', v_before), jsonb_build_object('status', v_new_status), v_reason);

  return jsonb_build_object('id', v_row.id, 'ledger_status', v_row.ledger_status);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Kendi kendine referans: ekip uyeleri de engellenir
-- ---------------------------------------------------------------------------
create or replace function public.agency_apply_code(p_code text, p_source text default 'code')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_source text := lower(btrim(coalesce(p_source, 'code')));
  v_ref public.agency_referral_codes;
  v_agency public.agencies;
  v_existing public.agency_referral_attributions;
  v_settings public.agency_settings;
  v_country char(2);
  v_attr public.agency_referral_attributions;
  v_is_last_touch boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_code !~ '^[A-Z0-9]{6,16}$' then
    raise exception 'invalid_referral_code' using errcode = '22023';
  end if;
  if v_source not in ('link', 'deeplink', 'code', 'manual', 'store', 'campaign') then
    v_source := 'code';
  end if;

  select * into v_ref
  from public.agency_referral_codes rc
  where rc.code = v_code and rc.status = 'active'
    and rc.valid_from <= now()
    and (rc.valid_until is null or rc.valid_until > now());
  if not found then
    raise exception 'invalid_referral_code' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_ref.agency_id;
  if v_agency.status <> 'active' then
    raise exception 'agency_not_active' using errcode = '22023';
  end if;

  -- Ajans sahibi, temsilciler, uretici uyeleri ve tum ekip uyeleri
  -- (owner/admin/manager/finance/viewer/representative) kendi ajansinin
  -- koduyla atif yapamaz. Cikarilmis ekip uyeleri engellenmez.
  if v_agency.owner_user_id = v_uid
     or exists (select 1 from public.agency_representatives r
                where r.agency_id = v_agency.id and r.user_id = v_uid)
     or exists (select 1 from public.agency_creator_memberships cm
                where cm.agency_id = v_agency.id and cm.creator_user_id = v_uid)
     or exists (select 1 from public.agency_members am
                where am.agency_id = v_agency.id and am.user_id = v_uid
                  and am.status <> 'removed') then
    raise exception 'self_referral_not_allowed' using errcode = '22023';
  end if;

  select country_code into v_country from public.profiles where id = v_uid;

  if v_ref.country_code is not null and v_country is not null
     and v_ref.country_code <> v_country then
    raise exception 'referral_country_mismatch' using errcode = '22023';
  end if;

  select * into v_settings from public.agency_settings where id = 1;

  select * into v_existing
  from public.agency_referral_attributions
  where referred_user_id = v_uid and attribution_status = 'active';

  if found then
    if v_settings.attribution_model <> 'last_touch'
       or v_existing.agency_id = v_ref.agency_id then
      return jsonb_build_object(
        'already_attributed', true,
        'agency_id', v_existing.agency_id,
        'agency_name', (select name from public.agencies where id = v_existing.agency_id),
        'attribution_id', v_existing.id
      );
    end if;
  end if;

  v_is_last_touch := found and v_settings.attribution_model = 'last_touch';

  if v_is_last_touch then
    update public.agency_referral_attributions
    set attribution_status = 'replaced'
    where id = v_existing.id;
  end if;

  insert into public.agency_referral_attributions (
    referred_user_id, agency_id, representative_id, referral_code_id,
    acquisition_source, attribution_method, attribution_status,
    attribution_expires_at, risk_score
  )
  values (
    v_uid, v_ref.agency_id, v_ref.representative_id, v_ref.id,
    v_source,
    case when v_is_last_touch then 'last_touch' else 'first_touch' end,
    'active', now() + make_interval(days => coalesce(v_settings.attribution_window_days, 30)),
    0
  )
  returning * into v_attr;

  if v_is_last_touch then
    update public.agency_referral_attributions
    set replaced_by_id = v_attr.id,
        correction_reason = 'last_touch_attribution'
    where id = v_existing.id;
  end if;

  perform public.agency_audit(
    v_ref.agency_id, 'referral_attributed', 'agency_referral_attributions', v_attr.id::text,
    case when v_is_last_touch then jsonb_build_object('replaced_id', v_existing.id) else null end,
    jsonb_build_object('code', v_code, 'source', v_source), null, v_uid
  );

  perform public.agency_record_referral_event(v_uid, 'registered', v_attr.id::text, 0, 'USD');

  return jsonb_build_object(
    'already_attributed', false,
    'agency_id', v_ref.agency_id,
    'agency_name', v_agency.name,
    'attribution_id', v_attr.id
  );
exception
  when unique_violation then
    return jsonb_build_object('already_attributed', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) Payout para birimi uyumu
-- ---------------------------------------------------------------------------
create or replace function public.agency_payout_currency_supported(
  p_agency_id uuid,
  p_currency text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_currency text := upper(btrim(coalesce(p_currency, '')));
  v_default text;
begin
  if v_currency !~ '^[A-Z]{3}$' then
    return false;
  end if;

  if exists (
    select 1 from public.agency_commission_ledger l
    where l.agency_id = p_agency_id
  ) then
    return exists (
      select 1 from public.agency_commission_ledger l
      where l.agency_id = p_agency_id
        and l.currency_code::text = v_currency
    );
  end if;

  select upper(coalesce(default_currency, 'USD')) into v_default
  from public.agency_settings where id = 1;
  return v_currency = coalesce(v_default, 'USD');
end;
$$;

create or replace function public.agency_save_payout_profile(p_agency_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_method text := lower(btrim(coalesce(p_data ->> 'payout_method', '')));
  v_country text := upper(btrim(coalesce(p_data ->> 'country_code', '')));
  v_holder text := btrim(coalesce(p_data ->> 'account_holder_name', ''));
  v_bank text := nullif(btrim(coalesce(p_data ->> 'bank_name', '')), '');
  v_ref text := nullif(btrim(coalesce(p_data ->> 'provider_reference', '')), '');
  v_currency text := upper(btrim(coalesce(p_data ->> 'currency_code', 'USD')));
  v_details jsonb := coalesce(p_data -> 'destination_details', '{}'::jsonb);
  v_row public.agency_payout_profiles;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'finance']);

  if v_method not in ('bank_transfer', 'iban', 'local_transfer', 'mobile_money',
      'paypal', 'wise', 'payoneer', 'usdc', 'manual') then
    raise exception 'invalid_payout_method' using errcode = '22023';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country_code' using errcode = '22023';
  end if;
  if char_length(v_holder) < 2 or char_length(v_holder) > 120 then
    raise exception 'invalid_account_holder' using errcode = '22023';
  end if;
  if jsonb_typeof(v_details) <> 'object' then
    raise exception 'invalid_payout_profile' using errcode = '22023';
  end if;
  if v_ref is null then
    raise exception 'provider_reference_required' using errcode = '22023';
  end if;
  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'invalid_currency_code' using errcode = '22023';
  end if;
  if not public.agency_payout_currency_supported(p_agency_id, v_currency) then
    raise exception 'payout_currency_mismatch' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.agency_payout_profiles pp
    where pp.agency_id = p_agency_id and pp.active
      and lower(pp.provider_reference) = lower(v_ref)
  ) then
    raise exception 'payout_profile_exists' using errcode = '23505';
  end if;

  insert into public.agency_payout_profiles (
    agency_id, country_code, payout_method, account_holder_name, bank_name,
    provider_reference, destination_details, currency_code, verification_status
  )
  values (
    p_agency_id, v_country::char(2), v_method, v_holder, v_bank,
    v_ref, v_details, v_currency::char(3), 'pending'
  )
  returning * into v_row;

  perform public.agency_audit(
    p_agency_id, 'payout_profile_created', 'agency_payout_profiles', v_row.id::text,
    null, jsonb_build_object('payout_method', v_method, 'country_code', v_country,
      'currency_code', v_currency), null, v_uid
  );

  perform public.agency_notify_admins(
    p_agency_id, 'payout_profile_review',
    'Payout profile awaiting verification',
    'An agency added a payout destination that needs compliance verification.',
    jsonb_build_object('payout_profile_id', v_row.id, 'agency_id', p_agency_id)
  );

  return jsonb_build_object(
    'id', v_row.id, 'verification_status', v_row.verification_status,
    'payout_method', v_row.payout_method, 'currency_code', v_row.currency_code
  );
end;
$$;

create or replace function public.agency_request_payout(
  p_agency_id uuid,
  p_profile_id uuid,
  p_amount_minor bigint,
  p_client_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_agency public.agencies;
  v_profile public.agency_payout_profiles;
  v_settings public.agency_settings;
  v_wallet public.agency_wallets;
  v_payout public.agency_payouts;
  v_existing_payout_id uuid;
  v_existing_payout_status public.agency_payout_status;
  v_min_usd bigint;
  v_amount_usd bigint;
  v_fx jsonb;
  v_ref text := btrim(coalesce(p_client_reference, ''));
  v_default_currency text;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'finance']);

  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if char_length(v_ref) < 8 or char_length(v_ref) > 120 then
    raise exception 'invalid_client_reference' using errcode = '22023';
  end if;

  select id, payout_status into v_existing_payout_id, v_existing_payout_status
  from public.agency_payouts
  where agency_id = p_agency_id and client_reference = v_ref;
  if found then
    return jsonb_build_object(
      'duplicate', true, 'id', v_existing_payout_id, 'payout_status', v_existing_payout_status
    );
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if v_agency.status <> 'active' then
    raise exception 'agency_not_active' using errcode = '22023';
  end if;
  if v_agency.verification_status <> 'verified' then
    raise exception 'agency_verification_required' using errcode = '22023';
  end if;

  select * into v_profile from public.agency_payout_profiles
  where id = p_profile_id and agency_id = p_agency_id and active;
  if not found then
    raise exception 'payout_profile_not_found' using errcode = 'P0002';
  end if;
  if v_profile.verification_status <> 'verified' then
    raise exception 'payout_profile_not_verified' using errcode = '22023';
  end if;

  if not public.agency_payout_currency_supported(p_agency_id, v_profile.currency_code::text) then
    raise exception 'payout_currency_mismatch' using errcode = '22023';
  end if;

  select * into v_settings from public.agency_settings where id = 1;
  v_default_currency := upper(coalesce(v_settings.default_currency::text, 'USD'));

  -- Minimum, varsayilan para biriminde tanimlidir; ayni para biriminde
  -- donusum gerekmez, farkli para biriminde varsayilan para birimine cevrilir.
  if upper(v_profile.currency_code::text) = v_default_currency then
    v_amount_usd := p_amount_minor;
  else
    v_fx := public.agency_fx_lookup(v_profile.currency_code::text, v_default_currency);
    if v_fx is null then
      raise exception 'exchange_rate_required' using errcode = '22023';
    end if;
    v_amount_usd := public.agency_convert_minor(
      p_amount_minor, (v_fx ->> 'rate_micros')::bigint
    );
  end if;
  v_min_usd := coalesce(v_settings.min_payout_minor, 0);
  if coalesce(v_amount_usd, 0) < v_min_usd then
    raise exception 'below_minimum_payout' using errcode = '22023';
  end if;

  perform public.agency_wallet_refresh(p_agency_id, v_profile.currency_code::text);
  select * into v_wallet from public.agency_wallets
  where agency_id = p_agency_id and currency_code = v_profile.currency_code
  for update;

  if v_wallet.id is null or v_wallet.available_balance_minor < p_amount_minor then
    raise exception 'insufficient_available_balance' using errcode = '22023';
  end if;

  begin
    insert into public.agency_payouts (
      agency_id, amount_minor, currency_code, payout_method, payout_provider,
      destination_profile_id, payout_status, requested_by, client_reference,
      idempotency_key
    )
    values (
      p_agency_id, p_amount_minor, v_profile.currency_code, v_profile.payout_method,
      v_settings.payout_provider, v_profile.id, 'requested', v_uid, v_ref,
      'agency-payout:' || p_agency_id::text || ':' || v_ref
    )
    returning * into v_payout;
  exception when unique_violation then
    return jsonb_build_object('duplicate', true);
  end;

  insert into public.agency_payout_events (payout_id, agency_id, status, actor_id)
  values (v_payout.id, p_agency_id, 'requested', v_uid);

  perform public.agency_wallet_tx(
    p_agency_id, 'payout_reserved', -p_amount_minor, v_profile.currency_code,
    'agency_payouts', v_payout.id,
    'wallet-payout-reserve:' || v_payout.id::text, 'Payout requested'
  );

  perform public.agency_wallet_refresh(p_agency_id, v_profile.currency_code::text);

  perform public.agency_notify(
    v_agency.owner_user_id, p_agency_id, 'payout_requested',
    'Payout requested',
    'A payout request was submitted and is awaiting finance review.',
    jsonb_build_object(
      'payout_id', v_payout.id,
      'amount_minor', p_amount_minor,
      'currency', v_profile.currency_code
    ),
    'agency-payout-notify:' || v_payout.id::text
  );

  perform public.agency_notify_admins(
    p_agency_id, 'payout_requested',
    'Agency payout request',
    'An agency requested a payout. Finance approval is required.',
    jsonb_build_object('payout_id', v_payout.id, 'amount_minor', p_amount_minor,
      'currency', v_profile.currency_code)
  );

  perform public.agency_audit(
    p_agency_id, 'payout_requested', 'agency_payouts', v_payout.id::text,
    null, jsonb_build_object('amount_minor', p_amount_minor, 'currency', v_profile.currency_code),
    null, v_uid
  );

  return jsonb_build_object(
    'id', v_payout.id,
    'payout_status', v_payout.payout_status,
    'amount_minor', v_payout.amount_minor,
    'currency_code', v_payout.currency_code,
    'requested_at', v_payout.requested_at
  );
end;
$$;

-- Kullaniciya acik RPC izinleri korunur.
revoke all on function public.agency_apply_code(text, text) from public, anon, authenticated;
grant execute on function public.agency_apply_code(text, text) to authenticated;
revoke all on function public.agency_save_payout_profile(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.agency_save_payout_profile(uuid, jsonb) to authenticated;
revoke all on function public.agency_request_payout(uuid, uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.agency_request_payout(uuid, uuid, bigint, text) to authenticated;
revoke all on function public.admin_set_ledger_status(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_set_ledger_status(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Ic (yardimci / trigger / admin) ajans fonksiyonlarinin ACL sertlestirmesi
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  internal_names text[] := array[
    'agency_refresh_creator_performance',
    'agency_fx_lookup',
    'agency_convert_minor',
    'agency_plan_compute',
    'agency_resolve_plan',
    'agency_public_plan',
    'agency_application_json',
    'agency_generate_referral_code',
    'agency_generate_rep_code',
    'agency_agreement_body',
    'agency_commission_plan_guard',
    'agency_ledger_guard',
    'agency_guard_commission_insert',
    'agency_guard_agency_id',
    'agency_guard_agency_row',
    'agency_guard_creator_membership',
    'agency_assert_writable',
    'agency_require_member',
    'agency_is_platform_admin',
    'agency_find_member',
    'agency_user_id_by_username',
    'agency_current_country',
    'agency_slugify',
    'agency_revenue_base',
    'agency_record_referral_event',
    'agency_create_creator_commission',
    'agency_wallet_tx',
    'agency_wallet_refresh',
    'agency_wallet_refresh_all',
    'agency_release_matured_commissions',
    'agency_audit',
    'agency_notify',
    'agency_notify_admins',
    'agency_assign_default_plan',
    'agency_reverse_ledger_entry',
    'agency_auto_reverse_creator_commission',
    'agency_auto_reverse_referral_event_commission',
    'agency_auto_reverse_acquisition_for_payment',
    'agency_on_earnings_clawback',
    'agency_on_payment_refund',
    'agency_on_payment_paid',
    'agency_on_vip_subscription',
    'agency_on_earnings_release',
    'agency_payout_currency_supported',
    'agency_referral_notify'
  ];
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any(internal_names)
  loop
    execute format(
      'revoke all on function %s from public, anon, authenticated',
      r.sig
    );
    execute format(
      'grant execute on function %s to service_role',
      r.sig
    );
  end loop;
end;
$$;

-- Bundan sonra olusturulacak public fonksiyonlar icin guvenli varsayilanlar.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

commit;
