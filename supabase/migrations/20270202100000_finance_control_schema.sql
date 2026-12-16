-- SIGOCHAT Financial Control Center — schema layer
-- Reuses existing finance/coin/call/agency tables without changing coin economy or commission rates.

-- ---------------------------------------------------------------------------
-- 1) Permissions
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description) values
  ('finance.center.view', 'Finansal Kontrol Merkezi görüntüleme'),
  ('finance.center.export', 'Finansal rapor dışa aktarma, PDF oluşturma ve arşiv indirme'),
  ('finance.center.manage', 'Finansal Kontrol Merkezi maliyet şemaları, uyarı eşikleri ve günlük kapanış yönetimi')
on conflict (permission) do update set description = excluded.description;

insert into public.admin_role_permissions (role, permission) values
  ('admin', 'finance.center.view'),
  ('admin', 'finance.center.export'),
  ('finance', 'finance.center.view'),
  ('finance', 'finance.center.export'),
  ('finance', 'finance.center.manage')
on conflict (role, permission) do nothing;

-- Support agents must not see sensitive finance data by default.
delete from public.admin_role_permissions
where role = 'support' and permission = 'finance.view';

delete from public.admin_member_permissions mp
using public.admin_members am
where mp.user_id = am.user_id and am.role = 'support' and mp.permission = 'finance.view';

-- ---------------------------------------------------------------------------
-- 2) Payment platform channel (ios/android/web) — additive only
-- ---------------------------------------------------------------------------
alter table public.payments add column if not exists platform text;

alter table public.payments drop constraint if exists payments_platform_check;
alter table public.payments
  add constraint payments_platform_check
  check (platform is null or platform in ('ios', 'android', 'web'));

create or replace function public.finance_platform_from_provider(p_provider text)
returns text language sql immutable as $$
  select case
    when lower(coalesce(p_provider, '')) in ('apple_app_store', 'apple', 'ios', 'app_store', 'app_store_iap', 'apple_iap', 'apple_iap_2') then 'ios'
    when lower(coalesce(p_provider, '')) in ('google_play', 'google', 'android', 'play', 'play_store', 'google_play_billing') then 'android'
    when lower(coalesce(p_provider, '')) in ('web', 'stripe', 'paypal', 'iyzico', 'web_checkout', 'checkout') then 'web'
    else null
  end;
$$;

update public.payments
set platform = public.finance_platform_from_provider(provider)
where platform is null
  and public.finance_platform_from_provider(provider) is not null;

create or replace function public.finance_payments_set_platform()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.platform is null then
    new.platform := public.finance_platform_from_provider(new.provider);
  end if;
  return new;
end;
$$;

drop trigger if exists payments_set_platform on public.payments;
create trigger payments_set_platform
  before insert or update of provider on public.payments
  for each row execute function public.finance_payments_set_platform();

-- ---------------------------------------------------------------------------
-- 3) Payment fee schedules / actual fee entries
-- ---------------------------------------------------------------------------
create table if not exists public.payment_fee_schedules (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  platform text not null check (platform in ('ios', 'android', 'web')),
  fee_bps integer not null check (fee_bps between 0 and 10000),
  fixed_fee_minor integer not null default 0 check (fixed_fee_minor >= 0),
  currency text not null default 'USD',
  active boolean not null default true,
  note text,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, platform, currency)
);

create table if not exists public.payment_fee_entries (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  provider text,
  platform text,
  fee_minor bigint not null check (fee_minor >= 0),
  fee_bps integer,
  fixed_fee_minor bigint,
  currency text not null default 'USD',
  source text not null default 'actual' check (source in ('actual', 'manual')),
  note text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists payment_fee_entries_payment_uidx on public.payment_fee_entries(payment_id);
create index if not exists payment_fee_entries_created_idx on public.payment_fee_entries(created_at desc);

drop trigger if exists payment_fee_entries_immutable on public.payment_fee_entries;
create trigger payment_fee_entries_immutable
  before update or delete on public.payment_fee_entries
  for each row execute function public.prevent_financial_mutation();

-- ---------------------------------------------------------------------------
-- 4) Finance interaction / analytics settings
-- ---------------------------------------------------------------------------
alter table public.finance_settings
  add column if not exists reporting_timezone text not null default 'Europe/Istanbul';

create table if not exists public.finance_alert_settings (
  id smallint primary key default 1 check (id = 1),
  large_payment_minor bigint not null default 10000,
  failed_payment_count_threshold integer not null default 3,
  failed_payment_window_minutes integer not null default 60,
  revenue_drop_pct integer not null default 50,
  refund_spike_minor bigint not null default 5000,
  refund_spike_count integer not null default 3,
  large_coin_delta integer not null default 5000,
  velocity_count integer not null default 8,
  velocity_window_minutes integer not null default 10,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.finance_alert_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 5) Live finance event stream (immutable)
-- ---------------------------------------------------------------------------
create table if not exists public.finance_events (
  id bigint generated always as identity primary key,
  event_type text not null,
  severity text not null default 'info' check (severity in ('info', 'success', 'warning', 'critical')),
  user_id uuid,
  counterparty_user_id uuid,
  agency_id uuid,
  ref_type text,
  ref_id text,
  amount_minor bigint,
  currency text,
  coin_delta bigint,
  commission_minor bigint,
  agency_commission_minor bigint,
  status text,
  title text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists finance_events_created_idx on public.finance_events(created_at desc, id desc);
create index if not exists finance_events_type_created_idx on public.finance_events(event_type, created_at desc);
create index if not exists finance_events_user_created_idx on public.finance_events(user_id, created_at desc);

drop trigger if exists finance_events_immutable on public.finance_events;
create trigger finance_events_immutable
  before update or delete on public.finance_events
  for each row execute function public.prevent_financial_mutation();

alter table public.finance_events enable row level security;
drop policy if exists finance_events_admin_select on public.finance_events;
create policy finance_events_admin_select on public.finance_events
  for select to authenticated
  using (public.admin_has_permission('finance.center.view'));

revoke all on public.finance_events from public, anon, authenticated;
grant select on public.finance_events to authenticated;
revoke all on public.payment_fee_schedules from public, anon, authenticated;
revoke all on public.payment_fee_entries from public, anon, authenticated;
revoke all on public.finance_alert_settings from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'finance_events'
     ) then
    alter publication supabase_realtime add table public.finance_events;
  end if;
end $$;

-- Event emitter (never breaks financial writes)
create or replace function public.finance_emit_event(
  p_event_type text,
  p_severity text default 'info',
  p_user_id uuid default null,
  p_counterparty uuid default null,
  p_ref_type text default null,
  p_ref_id text default null,
  p_amount_minor bigint default null,
  p_currency text default null,
  p_coin_delta bigint default null,
  p_commission_minor bigint default null,
  p_agency_commission_minor bigint default null,
  p_status text default null,
  p_title text default null,
  p_payload jsonb default '{}'::jsonb,
  p_agency_id uuid default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.finance_events (
    event_type, severity, user_id, counterparty_user_id, agency_id, ref_type, ref_id,
    amount_minor, currency, coin_delta, commission_minor, agency_commission_minor,
    status, title, payload
  ) values (
    p_event_type, coalesce(p_severity, 'info'), p_user_id, p_counterparty, p_agency_id, p_ref_type, p_ref_id,
    p_amount_minor, p_currency, p_coin_delta, p_commission_minor, p_agency_commission_minor,
    p_status, p_title, coalesce(p_payload, '{}'::jsonb)
  );
exception when others then
  raise warning 'finance_emit_event failed (%): %', p_event_type, sqlerrm;
end;
$$;
revoke all on function public.finance_emit_event(text,text,uuid,uuid,text,text,bigint,text,bigint,bigint,bigint,text,text,jsonb,uuid) from public, anon, authenticated;

-- --- payments
create or replace function public.finance_events_on_payment()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_payload jsonb;
begin
  v_payload := jsonb_build_object(
    'provider', new.provider, 'platform', new.platform, 'package_id', new.package_id,
    'base_coins', new.base_coins, 'bonus_coins', new.bonus_coins, 'total_coins', new.total_coins,
    'provider_payment_id', new.provider_payment_id, 'failure_code', new.failure_code
  );
  if tg_op = 'INSERT' then
    perform public.finance_emit_event(
      'payment_created', 'info', new.user_id, null, 'payments', new.id::text,
      new.amount_minor, new.currency, null, null, null, new.status::text,
      'Ödeme kaydı oluşturuldu', v_payload
    );
    if new.status::text = 'paid' then
      perform public.finance_emit_event(
        'payment_paid', 'success', new.user_id, null, 'payments', new.id::text,
        new.amount_minor, new.currency, null, null, null, new.status::text,
        'Ödeme başarıyla alındı', v_payload
      );
    end if;
  elsif old.status is distinct from new.status then
    if new.status::text = 'paid' then
      perform public.finance_emit_event(
        'payment_paid', 'success', new.user_id, null, 'payments', new.id::text,
        new.amount_minor, new.currency, null, null, null, new.status::text,
        'Ödeme başarıyla alındı', v_payload
      );
    elsif new.status::text in ('failed', 'cancelled') then
      perform public.finance_emit_event(
        'payment_failed', 'warning', new.user_id, null, 'payments', new.id::text,
        new.amount_minor, new.currency, null, null, null, new.status::text,
        'Ödeme başarısız: ' || new.status::text, v_payload
      );
    elsif new.status::text = 'refunded' then
      perform public.finance_emit_event(
        'payment_refunded', 'warning', new.user_id, null, 'payments', new.id::text,
        new.amount_minor, new.currency, null, null, null, new.status::text,
        'Ödeme iade edildi', v_payload
      );
    else
      perform public.finance_emit_event(
        'payment_updated', 'info', new.user_id, null, 'payments', new.id::text,
        new.amount_minor, new.currency, null, null, null, new.status::text,
        'Ödeme durumu güncellendi', v_payload
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists finance_events_payments on public.payments;
create trigger finance_events_payments
  after insert or update on public.payments
  for each row execute function public.finance_events_on_payment();

-- --- payment refunds
create or replace function public.finance_events_on_refund()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid;
  v_currency text;
begin
  select user_id, currency into v_user, v_currency from public.payments where id = new.payment_id;
  perform public.finance_emit_event(
    'refund_recorded', 'warning', v_user, null, 'payment_refunds', new.id::text,
    new.amount_minor, coalesce(v_currency, 'USD'), null, null, null, 'refunded',
    'Ödeme iadesi kaydedildi',
    jsonb_build_object('payment_id', new.payment_id, 'provider', new.provider, 'provider_refund_id', new.provider_refund_id)
  );
  return new;
end;
$$;

drop trigger if exists finance_events_payment_refunds on public.payment_refunds;
create trigger finance_events_payment_refunds
  after insert on public.payment_refunds
  for each row execute function public.finance_events_on_refund();

-- --- payment fee entries
create or replace function public.finance_events_on_fee()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user uuid;
begin
  select user_id into v_user from public.payments where id = new.payment_id;
  perform public.finance_emit_event(
    'payment_fee_recorded', 'info', v_user, null, 'payment_fee_entries', new.id::text,
    null, new.currency, null, null, null, 'recorded', 'Ödeme sağlayıcı kesintisi kaydedildi',
    jsonb_build_object('payment_id', new.payment_id, 'fee_minor', new.fee_minor, 'source', new.source)
  );
  return new;
end;
$$;

drop trigger if exists finance_events_payment_fees on public.payment_fee_entries;
create trigger finance_events_payment_fees
  after insert on public.payment_fee_entries
  for each row execute function public.finance_events_on_fee();

-- --- coin ledger
create or replace function public.finance_events_on_coin()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_evt text;
  v_sev text := 'info';
  v_title text;
  v_call_id uuid;
  v_payload jsonb;
begin
  case new.entry_type::text
    when 'purchase' then v_evt := 'coin_purchase'; v_sev := 'success'; v_title := 'Coin yüklendi (satın alma)';
    when 'bonus' then v_evt := 'coin_bonus'; v_title := 'Bonus coin tanımlandı';
    when 'call_spend' then v_evt := 'coin_spend_call'; v_title := 'Görüşme coin harcaması';
    when 'gift_spend' then v_evt := 'coin_spend_gift'; v_title := 'Hediye coin harcaması';
    when 'frame_purchase' then v_evt := 'coin_spend_frame'; v_title := 'Çerçeve coin harcaması';
    when 'private_photo_purchase' then v_evt := 'coin_spend_private_photo'; v_title := 'Özel fotoğraf coin harcaması';
    when 'private_photo_sale' then v_evt := 'coin_earned_private_photo'; v_sev := 'success'; v_title := 'Özel fotoğraf satış kazancı';
    when 'refund' then v_evt := 'coin_refund'; v_sev := 'warning'; v_title := 'Coin iadesi';
    when 'admin_adjustment' then v_evt := 'coin_admin_adjustment'; v_sev := 'warning'; v_title := 'Yönetici coin düzeltmesi';
    when 'task_reward' then v_evt := 'coin_task_reward'; v_title := 'Görev ödülü coin';
    when 'referral_reward' then v_evt := 'coin_referral_reward'; v_title := 'Davet ödülü coin';
    when 'welcome_bonus' then v_evt := 'coin_welcome_bonus'; v_title := 'Hoş geldin bonusu';
    when 'identity_reward' then v_evt := 'coin_identity_reward'; v_title := 'Kimlik doğrulama ödülü';
    when 'star_reward' then v_evt := 'coin_star_reward'; v_title := 'Yıldız ödülü coin';
    else v_evt := 'coin_' || new.entry_type::text; v_title := 'Coin hareketi';
  end case;

  if new.call_charge_id is not null then
    select call_id into v_call_id from public.call_charges where id = new.call_charge_id;
  end if;

  v_payload := jsonb_build_object(
    'entry_type', new.entry_type, 'coin_kind', new.coin_kind, 'delta', new.delta,
    'balance_after', new.balance_after, 'payment_id', new.payment_id,
    'call_charge_id', new.call_charge_id, 'call_id', v_call_id,
    'gift_transaction_id', new.gift_transaction_id, 'private_photo_id', new.private_photo_id,
    'task_reward_id', new.task_reward_id, 'referral_reward_id', new.referral_reward_id
  );

  perform public.finance_emit_event(
    v_evt, v_sev, new.user_id, null, 'coin_ledger', new.id::text,
    null, null, new.delta, null, null, new.status::text, v_title, v_payload
  );
  return new;
end;
$$;

drop trigger if exists finance_events_coin_ledger on public.coin_ledger;
create trigger finance_events_coin_ledger
  after insert on public.coin_ledger
  for each row execute function public.finance_events_on_coin();

-- --- calls
create or replace function public.finance_events_on_call()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_payload jsonb;
begin
  v_payload := jsonb_build_object(
    'call_id', new.id, 'room_name', new.room_name, 'caller_id', new.caller_id, 'callee_id', new.callee_id,
    'price_per_minute', new.price_per_minute, 'duration_seconds', new.duration_seconds,
    'billed_seconds', new.billed_seconds, 'charged_coins', new.charged_coins,
    'end_reason', new.end_reason, 'billing_status', new.billing_status
  );
  if tg_op = 'INSERT' then
    perform public.finance_emit_event(
      'call_started', 'info', new.caller_id, new.callee_id, 'calls', new.id::text,
      null, null, null, null, null, new.status::text, 'Görüşme başlatıldı', v_payload
    );
  else
    if new.answered_at is not null and old.answered_at is null then
      perform public.finance_emit_event(
        'call_answered', 'info', new.caller_id, new.callee_id, 'calls', new.id::text,
        null, null, null, null, null, new.status::text, 'Görüşme yanıtlandı', v_payload
      );
    end if;
    if new.ended_at is not null and old.ended_at is null then
      perform public.finance_emit_event(
        'call_ended', 'info', new.caller_id, new.callee_id, 'calls', new.id::text,
        null, null, null, null, null, new.status::text,
        'Görüşme sonlandı (' || coalesce(new.end_reason::text, new.status::text, '-') || ')', v_payload
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists finance_events_calls on public.calls;
create trigger finance_events_calls
  after insert or update on public.calls
  for each row execute function public.finance_events_on_call();

-- --- call charges
create or replace function public.finance_events_on_call_charge()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.finance_emit_event(
    'call_settled', case when new.shortfall_coins > 0 then 'warning' else 'success' end,
    new.caller_id, new.callee_id, 'call_charges', new.id::text,
    null, null, -new.charged_coins, null, null, new.earnings_status::text,
    'Görüşme ücretlendirmesi tamamlandı',
    jsonb_build_object(
      'call_id', new.call_id, 'billed_seconds', new.billed_seconds, 'computed_coins', new.computed_coins,
      'charged_coins', new.charged_coins, 'shortfall_coins', new.shortfall_coins,
      'bonus_coins_spent', new.bonus_coins_spent, 'purchased_coins_spent', new.purchased_coins_spent,
      'price_per_minute', new.price_per_minute, 'commission_rate_bps', new.commission_rate_bps,
      'usd_per_coin_micros', new.usd_per_coin_micros
    )
  );
  return new;
end;
$$;

drop trigger if exists finance_events_call_charges on public.call_charges;
create trigger finance_events_call_charges
  after insert on public.call_charges
  for each row execute function public.finance_events_on_call_charge();

-- --- commission ledger
create or replace function public.finance_events_on_commission()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_call uuid;
begin
  select call_id into v_call from public.call_charges where id = new.call_charge_id;
  perform public.finance_emit_event(
    'platform_commission', 'success', new.callee_id, null, 'commission_ledger', new.id::text,
    new.commission_minor, new.currency, null, new.commission_minor, null, new.status::text,
    'Platform görüşme komisyonu',
    jsonb_build_object('call_charge_id', new.call_charge_id, 'call_id', v_call, 'gross_minor', new.gross_minor,
      'commission_coins', new.commission_coins, 'gross_coins', new.gross_coins, 'commission_rate_bps', new.commission_rate_bps)
  );
  return new;
end;
$$;

drop trigger if exists finance_events_commission_ledger on public.commission_ledger;
create trigger finance_events_commission_ledger
  after insert on public.commission_ledger
  for each row execute function public.finance_events_on_commission();

-- --- earnings ledger
create or replace function public.finance_events_on_earning()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_call uuid;
begin
  select call_id into v_call from public.call_charges where id = new.call_charge_id;
  perform public.finance_emit_event(
    'creator_earning', 'info', new.user_id, null, 'earnings_ledger', new.id::text,
    new.net_minor, new.currency, null, new.commission_minor, null, new.status::text,
    'İçerik üretici kazancı tahakkuku',
    jsonb_build_object('call_charge_id', new.call_charge_id, 'call_id', v_call, 'gross_minor', new.gross_minor,
      'net_coins', new.net_coins, 'gross_coins', new.gross_coins, 'currency', new.currency)
  );
  return new;
end;
$$;

drop trigger if exists finance_events_earnings_ledger on public.earnings_ledger;
create trigger finance_events_earnings_ledger
  after insert on public.earnings_ledger
  for each row execute function public.finance_events_on_earning();

-- --- gifts
create or replace function public.finance_events_on_gift()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.finance_emit_event(
    'gift_sent', 'info', new.sender_id, new.recipient_id, 'gift_transactions', new.id::text,
    null, null, -new.total_coins, null, null, new.status, 'Hediye gönderildi',
    jsonb_build_object('gift_id', new.gift_id, 'quantity', new.quantity, 'unit_price', new.unit_price,
      'total_coins', new.total_coins, 'rarity', new.rarity, 'call_id', new.call_id, 'post_id', new.post_id,
      'bonus_coins_spent', new.bonus_coins_spent, 'purchased_coins_spent', new.purchased_coins_spent)
  );
  return new;
end;
$$;

drop trigger if exists finance_events_gift_transactions on public.gift_transactions;
create trigger finance_events_gift_transactions
  after insert on public.gift_transactions
  for each row execute function public.finance_events_on_gift();

-- --- private photo purchases
create or replace function public.finance_events_on_private_photo()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.finance_emit_event(
    'private_photo_purchase', 'info', new.buyer_id, new.seller_id, 'private_photo_purchases', new.id::text,
    null, null, -new.price_coins, null, null, 'completed', 'Özel fotoğraf satın alındı',
    jsonb_build_object('photo_id', new.photo_id, 'price_coins', new.price_coins, 'seller_coins', new.seller_coins,
      'commission_coins', new.commission_coins, 'buyer_id', new.buyer_id, 'seller_id', new.seller_id)
  );
  return new;
end;
$$;

drop trigger if exists finance_events_private_photo on public.private_photo_purchases;
create trigger finance_events_private_photo
  after insert on public.private_photo_purchases
  for each row execute function public.finance_events_on_private_photo();

-- --- agency commission ledger
create or replace function public.finance_events_on_agency_commission()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.finance_emit_event(
    'agency_commission', 'info', new.creator_user_id, new.representative_id, 'agency_commission_ledger', new.id::text,
    new.commission_amount_minor, new.currency_code::text, null, null, new.commission_amount_minor,
    new.ledger_status::text, 'Ajans komisyonu',
    jsonb_build_object('agency_id', new.agency_id, 'commission_type', new.commission_type,
      'source_type', new.source_type, 'source_transaction_id', new.source_transaction_id,
      'commission_rate_bps', new.commission_rate_bps, 'gross_amount_minor', new.gross_amount_minor),
    new.agency_id
  );
  return new;
end;
$$;

drop trigger if exists finance_events_agency_commission on public.agency_commission_ledger;
create trigger finance_events_agency_commission
  after insert on public.agency_commission_ledger
  for each row execute function public.finance_events_on_agency_commission();

-- --- withdrawals
create or replace function public.finance_events_on_withdrawal()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    perform public.finance_emit_event(
      'withdrawal_requested', 'warning', new.user_id, null, 'withdrawal_requests', new.id::text,
      new.amount_minor, new.currency, null, null, null, new.status::text, 'Para çekme talebi oluşturuldu',
      jsonb_build_object('provider', new.provider, 'payout_method_id', new.payout_method_id)
    );
  elsif old.status is distinct from new.status then
    perform public.finance_emit_event(
      case
        when new.status::text = 'completed' then 'withdrawal_completed'
        when new.status::text in ('rejected', 'failed', 'cancelled') then 'withdrawal_failed'
        else 'withdrawal_updated'
      end,
      case
        when new.status::text = 'completed' then 'success'
        when new.status::text in ('rejected', 'failed', 'cancelled') then 'warning'
        else 'info'
      end,
      new.user_id, null, 'withdrawal_requests', new.id::text,
      new.amount_minor, new.currency, null, null, null, new.status::text,
      'Para çekme durumu: ' || new.status::text,
      jsonb_build_object('provider', new.provider, 'failure_reason', new.failure_reason)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists finance_events_withdrawals on public.withdrawal_requests;
create trigger finance_events_withdrawals
  after insert or update on public.withdrawal_requests
  for each row execute function public.finance_events_on_withdrawal();

-- --- agency payouts
create or replace function public.finance_events_on_agency_payout()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    perform public.finance_emit_event(
      'agency_payout_requested', 'warning', new.requested_by, null, 'agency_payouts', new.id::text,
      new.amount_minor, new.currency_code::text, null, null, null, new.payout_status::text,
      'Ajans ödeme talebi', jsonb_build_object('agency_id', new.agency_id, 'payout_provider', new.payout_provider),
      new.agency_id
    );
  elsif old.payout_status is distinct from new.payout_status then
    perform public.finance_emit_event(
      case
        when new.payout_status::text = 'paid' then 'agency_payout_paid'
        when new.payout_status::text in ('rejected', 'failed', 'cancelled') then 'agency_payout_failed'
        else 'agency_payout_updated'
      end,
      case
        when new.payout_status::text = 'paid' then 'success'
        when new.payout_status::text in ('rejected', 'failed', 'cancelled') then 'warning'
        else 'info'
      end,
      new.requested_by, null, 'agency_payouts', new.id::text,
      new.amount_minor, new.currency_code::text, null, null, null, new.payout_status::text,
      'Ajans ödeme durumu: ' || new.payout_status::text,
      jsonb_build_object('agency_id', new.agency_id, 'failure_reason', new.failure_reason),
      new.agency_id
    );
  end if;
  return new;
end;
$$;

drop trigger if exists finance_events_agency_payouts on public.agency_payouts;
create trigger finance_events_agency_payouts
  after insert or update on public.agency_payouts
  for each row execute function public.finance_events_on_agency_payout();

-- --- VIP subscriptions
create or replace function public.finance_events_on_vip_subscription()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or old.status is distinct from new.status then
    perform public.finance_emit_event(
      'subscription_event', 'success', new.user_id, null, 'vip_subscriptions', new.id::text,
      new.price_minor, new.currency, null, null, null, new.status,
      'VIP abonelik: ' || coalesce(new.status, '-'),
      jsonb_build_object('product_id', new.product_id, 'platform', new.platform, 'environment', new.environment,
        'store_transaction_id', new.store_transaction_id, 'expires_at', new.expires_at)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists finance_events_vip_subscriptions on public.vip_subscriptions;
create trigger finance_events_vip_subscriptions
  after insert or update on public.vip_subscriptions
  for each row execute function public.finance_events_on_vip_subscription();

-- ---------------------------------------------------------------------------
-- 6) Daily financial closures (immutable)
-- ---------------------------------------------------------------------------
create table if not exists public.finance_daily_closures (
  summary_date date primary key,
  timezone text not null,
  currency text not null default 'USD',
  gross_payments_minor bigint not null default 0,
  refunds_minor bigint not null default 0,
  fees_known_minor bigint not null default 0,
  fees_estimated_minor bigint not null default 0,
  fees_missing_count integer not null default 0,
  net_payment_revenue_minor bigint,
  call_commission_minor bigint not null default 0,
  call_gross_minor bigint not null default 0,
  creator_earnings_minor bigint not null default 0,
  agency_commission_minor bigint not null default 0,
  other_coin_revenue_minor bigint not null default 0,
  platform_coin_revenue_minor bigint not null default 0,
  platform_net_earnings_minor bigint,
  coins_purchased bigint not null default 0,
  coins_bonus bigint not null default 0,
  coins_spent bigint not null default 0,
  payment_count integer not null default 0,
  refund_count integer not null default 0,
  call_count integer not null default 0,
  active_paying_users integer not null default 0,
  tx_count integer not null default 0,
  breakdown jsonb not null default '{}'::jsonb,
  closed_at timestamptz not null default now(),
  closed_by uuid
);
create index if not exists finance_daily_closures_date_idx on public.finance_daily_closures(summary_date desc);

drop trigger if exists finance_daily_closures_immutable on public.finance_daily_closures;
create trigger finance_daily_closures_immutable
  before update or delete on public.finance_daily_closures
  for each row execute function public.prevent_financial_mutation();

alter table public.finance_daily_closures enable row level security;
revoke all on public.finance_daily_closures from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7) Report archive (immutable, only via security-definer RPCs)
-- ---------------------------------------------------------------------------
create table if not exists public.finance_reports (
  id uuid primary key default gen_random_uuid(),
  report_kind text not null check (report_kind in (
    'overview', 'daily', 'monthly', 'yearly', 'user', 'calls', 'user_pair_calls',
    'coin_purchases', 'coin_spending', 'agency_commissions', 'refunds_payments',
    'platform_net', 'income_analysis', 'ledger', 'custom'
  )),
  title text not null,
  format text not null check (format in ('pdf', 'csv', 'xlsx')),
  from_date date,
  to_date date,
  timezone text not null default 'Europe/Istanbul',
  parameters jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  filename text not null,
  content bytea not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 15728640),
  sha256 text not null,
  created_by uuid not null,
  created_by_role text,
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists finance_reports_created_idx on public.finance_reports(created_at desc);
create index if not exists finance_reports_kind_idx on public.finance_reports(report_kind, created_at desc);

drop trigger if exists finance_reports_immutable on public.finance_reports;
create trigger finance_reports_immutable
  before update or delete on public.finance_reports
  for each row execute function public.prevent_financial_mutation();

alter table public.finance_reports enable row level security;
revoke all on public.finance_reports from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8) Extra indexes for reporting queries
-- ---------------------------------------------------------------------------
create index if not exists coin_ledger_created_idx on public.coin_ledger(created_at desc);
create index if not exists coin_ledger_entry_created_idx on public.coin_ledger(entry_type, created_at desc);
create index if not exists coin_ledger_call_charge_idx on public.coin_ledger(call_charge_id) where call_charge_id is not null;
create index if not exists payments_created_idx on public.payments(created_at desc);
create index if not exists payments_platform_created_idx on public.payments(platform, created_at desc);
create index if not exists payment_refunds_created_idx on public.payment_refunds(created_at desc);
create index if not exists payment_refunds_payment_idx on public.payment_refunds(payment_id);
create index if not exists call_charges_created_idx on public.call_charges(created_at desc);
create index if not exists commission_ledger_created_idx on public.commission_ledger(created_at desc);
create index if not exists commission_ledger_callee_created_idx on public.commission_ledger(callee_id, created_at desc);
create index if not exists calls_created_desc_idx on public.calls(created_at desc);
create index if not exists gift_transactions_created_idx on public.gift_transactions(created_at desc);
create index if not exists private_photo_purchases_created_idx on public.private_photo_purchases(created_at desc);
create index if not exists private_photo_purchases_buyer_idx on public.private_photo_purchases(buyer_id, created_at desc);
create index if not exists withdrawal_requests_status_idx on public.withdrawal_requests(status, requested_at desc);
create index if not exists withdrawal_requests_user_idx on public.withdrawal_requests(user_id, requested_at desc);
create index if not exists agency_commission_ledger_agency_idx on public.agency_commission_ledger(agency_id, created_at desc);
create index if not exists agency_commission_ledger_created_idx on public.agency_commission_ledger(created_at desc);
create index if not exists agency_commission_ledger_creator_idx on public.agency_commission_ledger(creator_user_id, created_at desc);
create index if not exists finance_audit_log_created_idx on public.finance_audit_log(created_at desc);

-- ---------------------------------------------------------------------------
-- 9) Central financial ledger view (internal only; accessed via RPCs)
-- ---------------------------------------------------------------------------
create or replace view public.finance_ledger_entries as
with base as (
  -- Payments (cash in)
  select
    'payment:' || p.id::text as entry_id,
    'payment'::text as entry_group,
    coalesce(p.paid_at, p.created_at) as occurred_at,
    p.id as entry_row_id,
    p.user_id,
    p.status::text as status,
    ('payment_' || p.status::text) as txn_type,
    p.provider as source,
    (case when p.status::text = 'paid' then p.amount_minor else 0 end)::bigint as amount_minor,
    (case when p.status::text = 'paid' then p.amount_minor else p.amount_minor end)::bigint as face_amount_minor,
    p.currency::text as currency,
    null::bigint as coin_amount,
    0::bigint as commission_minor,
    0::bigint as refund_minor,
    0::bigint as fee_minor,
    null::uuid as related_call_id,
    p.id as related_payment_id,
    p.platform as platform,
    p.provider as provider,
    p.package_id::text as reference_type,
    coalesce(p.provider_payment_id, p.id::text) as reference_id,
    'Ödeme: ' || p.status::text as description,
    jsonb_build_object('base_coins', p.base_coins, 'bonus_coins', p.bonus_coins, 'total_coins', p.total_coins,
      'failure_code', p.failure_code, 'idempotency_key', p.idempotency_key) as payload,
    null::uuid as agency_id
  from public.payments p

  union all
  -- Refunds (cash out)
  select
    'refund:' || r.id::text, 'refund', r.created_at, r.id, p.user_id, 'refunded',
    'payment_refund', r.provider, -r.amount_minor, -r.amount_minor, p.currency::text, null::bigint,
    0::bigint, r.amount_minor, 0::bigint, null::uuid, r.payment_id, p.platform, r.provider,
    'payment_refunds', coalesce(r.provider_refund_id, r.id::text), 'Ödeme iadesi',
    jsonb_build_object('payment_id', r.payment_id, 'provider_refund_id', r.provider_refund_id), null::uuid
  from public.payment_refunds r
  join public.payments p on p.id = r.payment_id

  union all
  -- Coin ledger movements
  select
    'coin:' || cl.id::text, 'coin', cl.created_at, cl.id, cl.user_id, cl.status::text,
    'coin_' || cl.entry_type::text, 'coin_ledger', null::bigint, null::bigint, null::text, cl.delta,
    0::bigint, 0::bigint, 0::bigint,
    cc.call_id, cl.payment_id, null::text, null::text,
    'coin_ledger', cl.idempotency_key,
    'Coin: ' || cl.entry_type::text || ' (' || cl.coin_kind::text || ')',
    jsonb_build_object('entry_type', cl.entry_type, 'coin_kind', cl.coin_kind, 'delta', cl.delta,
      'balance_before', cl.balance_before, 'balance_after', cl.balance_after,
      'call_charge_id', cl.call_charge_id, 'gift_transaction_id', cl.gift_transaction_id,
      'private_photo_id', cl.private_photo_id, 'task_reward_id', cl.task_reward_id,
      'referral_reward_id', cl.referral_reward_id, 'frame_id', cl.frame_id), null::uuid
  from public.coin_ledger cl
  left join public.call_charges cc on cc.id = cl.call_charge_id

  union all
  -- Call charges (coin consumption with creator split)
  select
    'call_charge:' || cc.id::text, 'call_charge', cc.created_at, cc.id, cc.caller_id,
    cc.earnings_status::text, 'call_charge', 'call_charges', null::bigint, null::bigint,
    coalesce(el.currency, 'USD'), -cc.charged_coins,
    coalesce(cl.commission_minor, 0), 0::bigint, 0::bigint, c.id, null::uuid, null::text, null::text,
    cc.id::text, cc.call_id::text, 'Görüşme ücreti',
    jsonb_build_object('call_id', cc.call_id, 'callee_id', cc.callee_id, 'billed_seconds', cc.billed_seconds,
      'computed_coins', cc.computed_coins, 'charged_coins', cc.charged_coins, 'shortfall_coins', cc.shortfall_coins,
      'price_per_minute', cc.price_per_minute, 'earnings_status', cc.earnings_status,
      'gross_minor', el.gross_minor, 'creator_net_minor', el.net_minor, 'creator_net_coins', el.net_coins,
      'commission_coins', cl.commission_coins, 'commission_status', cl.status), null::uuid
  from public.call_charges cc
  left join public.calls c on c.id = cc.call_id
  left join public.earnings_ledger el on el.call_charge_id = cc.id
  left join public.commission_ledger cl on cl.call_charge_id = cc.id

  union all
  -- Platform commission realized
  select
    'commission:' || cm.id::text, 'commission', cm.created_at, cm.id, cm.callee_id,
    cm.status::text, 'platform_commission', 'commission_ledger', cm.commission_minor, cm.commission_minor,
    cm.currency::text, null::bigint, cm.commission_minor, 0::bigint, 0::bigint, c.id, null::uuid,
    null::text, null::text, cm.id::text, cm.call_charge_id::text, 'Platform görüşme komisyonu',
    jsonb_build_object('gross_minor', cm.gross_minor, 'commission_coins', cm.commission_coins,
      'gross_coins', cm.gross_coins, 'commission_rate_bps', cm.commission_rate_bps), null::uuid
  from public.commission_ledger cm
  left join public.call_charges cc on cc.id = cm.call_charge_id
  left join public.calls c on c.id = cc.call_id

  union all
  -- Creator earnings accrual (platform liability)
  select
    'earning:' || e.id::text, 'earning', e.created_at, e.id, e.user_id, e.status::text,
    'creator_earning', 'earnings_ledger', -e.net_minor, -e.net_minor, e.currency::text, null::bigint,
    e.commission_minor, 0::bigint, 0::bigint, c.id, null::uuid, null::text, null::text,
    e.id::text, e.call_charge_id::text, 'İçerik üretici kazancı',
    jsonb_build_object('gross_minor', e.gross_minor, 'net_coins', e.net_coins, 'gross_coins', e.gross_coins,
      'commission_rate_bps', e.commission_rate_bps), null::uuid
  from public.earnings_ledger e
  left join public.call_charges cc on cc.id = e.call_charge_id
  left join public.calls c on c.id = cc.call_id

  union all
  -- Withdrawals
  select
    'withdrawal:' || w.id::text, 'withdrawal', w.requested_at, w.id, w.user_id, w.status::text,
    'withdrawal', coalesce(w.provider, 'payout'), (-w.amount_minor)::bigint, (-w.amount_minor)::bigint,
    w.currency::text, null::bigint, 0::bigint, 0::bigint, 0::bigint, null::uuid, null::uuid,
    null::text, w.provider, 'withdrawal_requests', coalesce(w.provider_reference, w.id::text), 'Para çekme talebi',
    jsonb_build_object('failure_reason', w.failure_reason, 'payout_method_id', w.payout_method_id,
      'resolved_at', w.resolved_at), null::uuid
  from public.withdrawal_requests w

  union all
  -- Agency commissions
  select
    'agency_commission:' || a.id::text, 'agency_commission', a.created_at, a.id, a.creator_user_id,
    a.ledger_status::text, 'agency_commission', 'agency_commission_ledger', (-a.commission_amount_minor)::bigint,
    (-a.commission_amount_minor)::bigint, a.currency_code::text, null::bigint, 0::bigint, 0::bigint, 0::bigint,
    null::uuid, null::uuid, null::text, null::text, 'agency_commission_ledger', coalesce(a.source_transaction_id, a.id::text),
    'Ajans komisyonu (' || a.commission_type::text || ')',
    jsonb_build_object('agency_id', a.agency_id, 'commission_type', a.commission_type,
      'source_type', a.source_type, 'gross_amount_minor', a.gross_amount_minor,
      'commission_rate_bps', a.commission_rate_bps, 'representative_id', a.representative_id,
      'ledger_status', a.ledger_status), a.agency_id
  from public.agency_commission_ledger a

  union all
  -- Agency payouts
  select
    'agency_payout:' || ap.id::text, 'agency_payout', ap.requested_at, ap.id, ap.requested_by,
    ap.payout_status::text, 'agency_payout', coalesce(ap.payout_provider, 'agency_payout'),
    (-ap.amount_minor)::bigint, (-ap.amount_minor)::bigint, ap.currency_code::text, null::bigint,
    0::bigint, 0::bigint, 0::bigint, null::uuid, null::uuid, null::text, ap.payout_provider,
    'agency_payouts', coalesce(ap.payout_reference, ap.id::text), 'Ajans ödeme talebi',
    jsonb_build_object('agency_id', ap.agency_id, 'failure_reason', ap.failure_reason,
      'payout_status', ap.payout_status), ap.agency_id
  from public.agency_payouts ap

  union all
  -- Gift transactions
  select
    'gift:' || g.id::text, 'gift', g.created_at, g.id, g.sender_id, g.status,
    'gift_spend', 'gift_transactions', null::bigint, null::bigint, null::text, (-g.total_coins)::bigint,
    0::bigint, 0::bigint, 0::bigint, g.call_id, null::uuid, null::text, null::text,
    'gift_transactions', g.idempotency_key, 'Hediye: ' || g.total_coins::text || ' coin',
    jsonb_build_object('recipient_id', g.recipient_id, 'gift_id', g.gift_id, 'quantity', g.quantity,
      'unit_price', g.unit_price, 'post_id', g.post_id, 'rarity', g.rarity,
      'bonus_coins_spent', g.bonus_coins_spent, 'purchased_coins_spent', g.purchased_coins_spent), null::uuid
  from public.gift_transactions g

  union all
  -- Private photo purchases
  select
    'private_photo:' || pp.id::text, 'private_photo', pp.created_at, pp.id, pp.buyer_id, 'completed',
    'private_photo_purchase', 'private_photo_purchases', null::bigint, null::bigint, null::text,
    (-pp.price_coins)::bigint, 0::bigint, 0::bigint, 0::bigint, null::uuid, null::uuid, null::text, null::text,
    'private_photo_purchases', pp.idempotency_key, 'Özel fotoğraf satın alımı',
    jsonb_build_object('seller_id', pp.seller_id, 'photo_id', pp.photo_id, 'price_coins', pp.price_coins,
      'seller_coins', pp.seller_coins, 'commission_coins', pp.commission_coins), null::uuid
  from public.private_photo_purchases pp

  union all
  -- VIP subscriptions
  select
    'subscription:' || vs.id::text, 'subscription', coalesce(vs.started_at, vs.created_at), vs.id, vs.user_id,
    vs.status, 'subscription', coalesce(vs.platform, 'store'), vs.price_minor::bigint, vs.price_minor::bigint,
    vs.currency, null::bigint, 0::bigint, 0::bigint, 0::bigint, null::uuid, null::uuid, vs.platform, 'store',
    'vip_subscriptions', coalesce(vs.store_transaction_id, vs.original_transaction_id, vs.id::text), 'VIP abonelik',
    jsonb_build_object('product_id', vs.product_id, 'environment', vs.environment,
      'expires_at', vs.expires_at, 'auto_renew', vs.auto_renew), null::uuid
  from public.vip_subscriptions vs
)
select
  b.entry_id, b.entry_group, b.occurred_at, b.entry_row_id, b.user_id,
  pr.username as user_name, pr.country_code as country_code, pr.public_id as user_public_id,
  b.status, b.txn_type, b.source, b.amount_minor, b.face_amount_minor, b.currency,
  b.coin_amount, b.commission_minor, b.refund_minor, b.fee_minor,
  b.related_call_id, b.related_payment_id, b.platform, b.provider,
  b.reference_type, b.reference_id, b.description, b.payload, b.agency_id,
  ag.name as agency_name
from base b
left join public.profiles pr on pr.id = b.user_id
left join public.agencies ag on ag.id = b.agency_id;

revoke all on public.finance_ledger_entries from public, anon, authenticated;

-- Realtime: ensure event notification identity covers finance_events
alter table public.finance_events replica identity default;
