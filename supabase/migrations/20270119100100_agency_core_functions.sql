-- SIGO GLOBAL AGENCY SYSTEM — çekirdek servisler.
--
-- Komisyon hesapları yalnızca burada yapılır. İstemci hiçbir tutarı veya
-- komisyon oranını hesaplayıp sunucuya "sonuç" olarak göndermez.

begin;

-- ---------------------------------------------------------------------------
-- 1) Yardımcılar: üyelik, yetki, denetim, bildirim
-- ---------------------------------------------------------------------------

create or replace function public.agency_is_platform_admin(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.admin_members am
    where am.user_id = p_user and am.active
  );
$$;

revoke all on function public.agency_is_platform_admin(uuid) from public;
grant execute on function public.agency_is_platform_admin(uuid) to authenticated;

create or replace function public.agency_find_member(p_agency_id uuid, p_user_id uuid)
returns public.agency_members
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select * from public.agency_members
  where agency_id = p_agency_id and user_id = p_user_id
  limit 1;
$$;

revoke all on function public.agency_find_member(uuid, uuid) from public;

create or replace function public.agency_require_member(
  p_agency_id uuid,
  p_roles text[] default null
)
returns public.agency_members
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_member
  from public.agency_members
  where agency_id = p_agency_id and user_id = v_uid;
  if not found or v_member.status <> 'active' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_roles is not null and not (v_member.agency_role::text = any (p_roles)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return v_member;
end;
$$;

revoke all on function public.agency_require_member(uuid, text[]) from public;

create or replace function public.agency_current_country(p_user uuid default null)
returns char(2)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.country_code
  from public.profiles p
  where p.id = coalesce(p_user, (select auth.uid()));
$$;

revoke all on function public.agency_current_country(uuid) from public;

create or replace function public.agency_user_id_by_username(p_username text)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id
  from public.profiles p
  where p.username_lower = lower(btrim(coalesce(p_username, '')))
  limit 1;
$$;

revoke all on function public.agency_user_id_by_username(text) from public;

create or replace function public.agency_audit(
  p_agency_id uuid,
  p_action text,
  p_entity text default null,
  p_entity_id text default null,
  p_before jsonb default null,
  p_after jsonb default null,
  p_reason text default null,
  p_actor uuid default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_headers jsonb;
begin
  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_headers := '{}'::jsonb;
  end;

  insert into public.agency_audit_log (
    actor_id, agency_id, action, entity, entity_id,
    before_data, after_data, reason, ip, user_agent
  )
  values (
    coalesce(p_actor, (select auth.uid())),
    p_agency_id,
    left(p_action, 80),
    p_entity,
    p_entity_id,
    p_before,
    p_after,
    nullif(btrim(coalesce(p_reason, '')), ''),
    nullif(btrim(split_part(coalesce(v_headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
    left(coalesce(v_headers ->> 'user-agent', ''), 400)
  );
end;
$$;

revoke all on function public.agency_audit(uuid, text, text, text, jsonb, jsonb, text, uuid) from public;

create or replace function public.agency_notify(
  p_user_id uuid,
  p_agency_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb,
  p_dedupe text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_data jsonb;
begin
  if p_user_id is null then
    return;
  end if;

  v_data := coalesce(p_data, '{}'::jsonb) || jsonb_build_object(
    'agency', true,
    'agency_kind', p_kind,
    'agency_id', p_agency_id
  );

  insert into public.notifications (user_id, kind, data)
  values (p_user_id, 'system', v_data);

  begin
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'agency',
      coalesce(p_dedupe, 'agency:' || gen_random_uuid()::text),
      jsonb_build_object(
        'title', p_title,
        'body', p_body,
        'data', jsonb_build_object(
          'kind', p_kind,
          'agency_id', p_agency_id,
          'url', 'sigo://agency'
        )
      )
    );
  exception when unique_violation then
    null;
  end;
end;
$$;

revoke all on function public.agency_notify(uuid, uuid, text, text, text, jsonb, text) from public;

create or replace function public.agency_notify_admins(
  p_agency_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid;
begin
  for v_admin in
    select am.user_id
    from public.admin_members am
    where am.active
      and (
        am.role = 'super_admin'
        or exists (
          select 1 from public.admin_role_permissions rp
          where rp.role = am.role and rp.permission = 'agencies.view'
        )
        or exists (
          select 1 from public.admin_member_permissions mp
          where mp.user_id = am.user_id and mp.permission = 'agencies.view'
        )
      )
  loop
    perform public.agency_notify(
      v_admin, p_agency_id, p_kind, p_title, p_body, p_data,
      'agency-admin:' || p_kind || ':' || gen_random_uuid()::text
    );
  end loop;
end;
$$;

revoke all on function public.agency_notify_admins(uuid, text, text, text, jsonb) from public;

create or replace function public.agency_slugify(p_name text)
returns text
language plpgsql
immutable
as $$
declare
  v_slug text;
begin
  v_slug := lower(coalesce(p_name, ''));
  v_slug := translate(v_slug, 'çğıöşüâîû', 'cgiosuaiu');
  v_slug := regexp_replace(v_slug, '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug);
  if char_length(v_slug) < 2 then
    v_slug := 'agency';
  end if;
  return left(v_slug, 48);
end;
$$;

revoke all on function public.agency_slugify(text) from public;

-- ---------------------------------------------------------------------------
-- 2) Para birimi ve komisyon hesaplama motoru
-- ---------------------------------------------------------------------------

-- 1 birim base = (rate_micros / 1e6) quote. Ters çift varsa ters oran kullanılır.
create or replace function public.agency_fx_lookup(p_base text, p_quote text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_base text := upper(btrim(coalesce(p_base, '')));
  v_quote text := upper(btrim(coalesce(p_quote, '')));
  v_rate bigint;
  v_id uuid;
begin
  if v_base !~ '^[A-Z]{3}$' or v_quote !~ '^[A-Z]{3}$' then
    return null;
  end if;
  if v_base = v_quote then
    return jsonb_build_object('rate_micros', 1000000, 'exchange_rate_id', null);
  end if;

  select er.rate_micros, er.id into v_rate, v_id
  from public.exchange_rates er
  where er.base = v_base and er.quote = v_quote
  order by er.fetched_at desc
  limit 1;

  if v_rate is not null then
    return jsonb_build_object('rate_micros', v_rate, 'exchange_rate_id', v_id);
  end if;

  select er.rate_micros, er.id into v_rate, v_id
  from public.exchange_rates er
  where er.base = v_quote and er.quote = v_base
  order by er.fetched_at desc
  limit 1;

  if v_rate is not null and v_rate > 0 then
    return jsonb_build_object(
      'rate_micros', greatest(1, round(1000000000000::numeric / v_rate)::bigint),
      'exchange_rate_id', v_id
    );
  end if;

  return null;
end;
$$;

revoke all on function public.agency_fx_lookup(text, text) from public;
grant execute on function public.agency_fx_lookup(text, text) to authenticated;

create or replace function public.agency_convert_minor(p_amount bigint, p_rate_micros bigint)
returns bigint
language sql
immutable
as $$
  select case
    when p_amount is null or p_rate_micros is null then null
    else round(p_amount::numeric * p_rate_micros / 1000000::numeric)::bigint
  end;
$$;

revoke all on function public.agency_convert_minor(bigint, bigint) from public;

create or replace function public.agency_plan_compute(
  p_plan public.commission_plans,
  p_base_minor bigint
)
returns bigint
language plpgsql
immutable
as $$
declare
  v_amount numeric := 0;
  v_remaining bigint;
  v_prev bigint := 0;
  v_up bigint;
  v_rate integer;
  v_segment bigint;
  v_tier jsonb;
begin
  if p_plan.id is null or p_base_minor is null or p_base_minor <= 0 then
    return 0;
  end if;
  if p_base_minor < coalesce(p_plan.minimum_threshold_minor, 0) then
    return 0;
  end if;

  if p_plan.calculation_method = 'percentage' then
    v_amount := p_base_minor::numeric * coalesce(p_plan.commission_rate_bps, 0)::numeric / 10000::numeric;
  elsif p_plan.calculation_method = 'fixed_amount' then
    v_amount := coalesce(p_plan.fixed_amount_minor, 0)::numeric;
  elsif p_plan.calculation_method = 'hybrid' then
    v_amount := coalesce(p_plan.fixed_amount_minor, 0)::numeric
      + p_base_minor::numeric * coalesce(p_plan.commission_rate_bps, 0)::numeric / 10000::numeric;
  elsif p_plan.calculation_method = 'tiered' then
    v_remaining := p_base_minor;
    for v_tier in
      select value
      from jsonb_array_elements(coalesce(p_plan.tiers, '[]'::jsonb)) value
      order by nullif(value ->> 'up_to_minor', '')::bigint nulls last
    loop
      exit when v_remaining <= 0;
      v_up := nullif(v_tier ->> 'up_to_minor', '')::bigint;
      v_rate := coalesce(nullif(v_tier ->> 'rate_bps', '')::integer, 0);
      if v_up is null then
        v_segment := v_remaining;
      else
        v_segment := least(v_remaining, greatest(v_up - v_prev, 0));
      end if;
      if v_segment > 0 then
        v_amount := v_amount + v_segment::numeric * v_rate::numeric / 10000::numeric;
        v_remaining := v_remaining - v_segment;
      end if;
      if v_up is not null then
        v_prev := v_up;
      end if;
    end loop;
  end if;

  if p_plan.maximum_amount_minor is not null then
    v_amount := least(v_amount, p_plan.maximum_amount_minor::numeric);
  end if;

  return greatest(0, round(v_amount)::bigint);
end;
$$;

revoke all on function public.agency_plan_compute(public.commission_plans, bigint) from public;

-- Ajans/temsilci/üretici için yürürlükteki planı çözer.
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
  v_plan_id uuid;
  v_plan public.commission_plans;
begin
  if p_membership_id is not null then
    select commission_plan_id into v_plan_id
    from public.agency_creator_memberships
    where id = p_membership_id;
  end if;

  if v_plan_id is null and p_representative_id is not null then
    select commission_plan_id into v_plan_id
    from public.agency_representatives
    where id = p_representative_id;
  end if;

  if v_plan_id is null then
    select commission_plan_id into v_plan_id
    from public.agencies
    where id = p_agency_id;
  end if;

  if v_plan_id is null then
    return v_plan;
  end if;

  select * into v_plan
  from public.commission_plans cp
  where cp.id = v_plan_id
    and cp.plan_type = p_plan_type
    and cp.status in ('approved', 'active')
    and cp.effective_from <= now()
    and (cp.effective_until is null or cp.effective_until > now())
    and (
      cp.country_code is null
      or p_country is null
      or upper(p_country) = cp.country_code
    );

  if not found then
    return null;
  end if;

  if not exists (
    select 1 from public.agencies a
    where a.id = p_agency_id and a.status = 'active'
  ) then
    return null;
  end if;

  return v_plan;
end;
$$;

revoke all on function public.agency_resolve_plan(uuid, uuid, uuid, public.commission_plan_type, text) from public;

-- Planın revenue_basis ayarına göre komisyon matrahını hesaplar.
create or replace function public.agency_revenue_base(
  p_basis public.agency_revenue_basis,
  p_gross bigint,
  p_net bigint
)
returns bigint
language sql
immutable
as $$
  select greatest(0, case p_basis
    when 'gross' then coalesce(p_gross, 0)
    else coalesce(p_net, 0)
  end);
$$;

revoke all on function public.agency_revenue_base(public.agency_revenue_basis, bigint, bigint) from public;

-- ---------------------------------------------------------------------------
-- 3) Cüzdan: defterden türetilir, istemci bakiyesi yazılamaz.
-- ---------------------------------------------------------------------------

create or replace function public.agency_wallet_tx(
  p_agency_id uuid,
  p_type text,
  p_amount bigint,
  p_currency text,
  p_reference_type text default null,
  p_reference_id uuid default null,
  p_idempotency_key text default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_amount = 0 then
    return;
  end if;
  begin
    insert into public.agency_wallet_transactions (
      agency_id, transaction_type, amount_minor, currency_code,
      reference_type, reference_id, idempotency_key, note
    )
    values (
      p_agency_id, p_type, p_amount, upper(p_currency),
      p_reference_type, p_reference_id,
      coalesce(p_idempotency_key, 'wallet:' || gen_random_uuid()::text),
      p_note
    );
  exception when unique_violation then
    null;
  end;
end;
$$;

revoke all on function public.agency_wallet_tx(uuid, text, bigint, text, text, uuid, text, text) from public;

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
    coalesce(sum(commission_amount_minor) filter (
      where ledger_status in ('pending', 'approved')), 0),
    coalesce(sum(commission_amount_minor) filter (
      where ledger_status = 'available'), 0),
    coalesce(sum(commission_amount_minor) filter (
      where ledger_status = 'on_hold'), 0)
  into v_pending, v_available_ledger, v_hold_ledger
  from public.agency_commission_ledger
  where agency_id = p_agency_id and currency_code = v_currency;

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

revoke all on function public.agency_wallet_refresh(uuid, text) from public;

create or replace function public.agency_wallet_refresh_all(p_agency_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_currency char(3);
  v_rows jsonb := '[]'::jsonb;
begin
  for v_currency in
    select distinct currency_code from (
      select currency_code from public.agency_commission_ledger where agency_id = p_agency_id
      union
      select currency_code from public.agency_payouts where agency_id = p_agency_id
    ) c
  loop
    v_rows := v_rows || jsonb_build_array(public.agency_wallet_refresh(p_agency_id, v_currency::text));
  end loop;

  if jsonb_array_length(v_rows) = 0 then
    v_rows := jsonb_build_array(public.agency_wallet_refresh(p_agency_id, 'USD'));
  end if;

  return v_rows;
end;
$$;

revoke all on function public.agency_wallet_refresh_all(uuid) from public;

-- ---------------------------------------------------------------------------
-- 4) Dönüşüm olayı ve komisyon tahakkuku
-- ---------------------------------------------------------------------------

create or replace function public.agency_record_referral_event(
  p_user_id uuid,
  p_event public.agency_referral_event_type,
  p_source_id text default null,
  p_base_minor bigint default 0,
  p_source_currency text default 'USD'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attr public.agency_referral_attributions;
  v_event_id uuid;
  v_plan public.commission_plans;
  v_fx jsonb;
  v_base bigint;
  v_amount bigint;
  v_country text;
  v_agency_name text;
  v_key text := 'agency-event:' || p_user_id::text || ':' || p_event::text;
  v_currency char(3) := upper(coalesce(nullif(btrim(p_source_currency), ''), 'USD'));
begin
  if p_user_id is null then
    return null;
  end if;

  select * into v_attr
  from public.agency_referral_attributions
  where referred_user_id = p_user_id and attribution_status = 'active';
  if not found then
    return null;
  end if;

  if v_attr.attribution_expires_at is not null
     and v_attr.attribution_expires_at < now() then
    return null;
  end if;

  insert into public.agency_referral_events (
    attribution_id, referred_user_id, agency_id, representative_id,
    event_type, source_transaction_id, source_currency, eligible_base_minor,
    status, idempotency_key, qualified_at
  )
  values (
    v_attr.id, p_user_id, v_attr.agency_id, v_attr.representative_id,
    p_event, p_source_id, v_currency, greatest(0, coalesce(p_base_minor, 0)),
    case when p_event = 'registered' then 'recorded' else 'qualified' end,
    v_key,
    case when p_event = 'registered' then null else now() end
  )
  on conflict (idempotency_key) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    select id into v_event_id
    from public.agency_referral_events
    where idempotency_key = v_key;
    return v_event_id;
  end if;

  if p_event = 'registered' then
    select name into v_agency_name from public.agencies where id = v_attr.agency_id;
    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_attr.agency_id),
      v_attr.agency_id, 'referral_joined',
      'New referral joined',
      'A new user registered through your agency link on Sigo.',
      jsonb_build_object('referred_user_id', p_user_id, 'agency_name', v_agency_name)
    );
    return v_event_id;
  end if;

  select country_code into v_country from public.profiles where id = p_user_id;

  v_plan := public.agency_resolve_plan(
    v_attr.agency_id, v_attr.representative_id, null,
    'acquisition', v_country
  );

  if v_plan.id is null
     or not (p_event::text = any (v_plan.qualification_events))
     or coalesce(p_base_minor, 0) <= 0 then
    return v_event_id;
  end if;

  v_fx := public.agency_fx_lookup(v_currency::text, v_plan.currency_code::text);
  if v_fx is null then
    return v_event_id;
  end if;

  v_base := public.agency_convert_minor(p_base_minor, (v_fx ->> 'rate_micros')::bigint);
  v_amount := public.agency_plan_compute(v_plan, v_base);

  if v_amount <= 0 then
    return v_event_id;
  end if;

  begin
    insert into public.agency_commission_ledger (
      agency_id, representative_id, commission_plan_id, commission_type,
      source_type, source_transaction_id, source_currency,
      gross_amount_minor, eligible_base_minor, commission_rate_bps,
      commission_amount_minor, currency_code, exchange_rate_id,
      ledger_status, reference_period, idempotency_key
    )
    values (
      v_attr.agency_id, v_attr.representative_id, v_plan.id, 'acquisition',
      'referral_event', v_event_id::text, v_currency,
      p_base_minor, v_base, v_plan.commission_rate_bps,
      v_amount, v_plan.currency_code, (v_fx ->> 'exchange_rate_id')::uuid,
      'pending', to_char(now(), 'YYYY-MM'),
      'agency-acq:' || v_event_id::text
    )
    on conflict (idempotency_key) do nothing;

    perform public.agency_wallet_tx(
      v_attr.agency_id, 'commission_pending', v_amount, v_plan.currency_code,
      'agency_commission_ledger', null,
      'wallet-pending:' || v_event_id::text, 'Referral acquisition commission'
    );

    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_attr.agency_id),
      v_attr.agency_id, 'commission_pending',
      'New commission pending',
      'A referral generated a new acquisition commission awaiting finance approval.',
      jsonb_build_object(
        'amount_minor', v_amount,
        'currency', v_plan.currency_code,
        'event_id', v_event_id
      )
    );
  exception when others then
    perform public.agency_audit(
      v_attr.agency_id, 'commission_accrual_error', 'agency_referral_events', v_event_id::text,
      null, jsonb_build_object('error', sqlerrm), null, null
    );
  end;

  return v_event_id;
end;
$$;

revoke all on function public.agency_record_referral_event(uuid, public.agency_referral_event_type, text, bigint, text) from public;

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

  return v_ledger_id;
end;
$$;

revoke all on function public.agency_create_creator_commission(uuid) from public;

-- ---------------------------------------------------------------------------
-- 5) Otomatik tetikleyiciler
-- ---------------------------------------------------------------------------

create or replace function public.agency_on_payment_paid()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status <> 'paid' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'paid' then
    return new;
  end if;

  if exists (
    select 1 from public.payments p
    where p.user_id = new.user_id
      and p.status = 'paid'
      and p.id <> new.id
  ) then
    return new;
  end if;

  begin
    perform public.agency_record_referral_event(
      new.user_id, 'first_purchase', new.id::text, new.amount_minor, new.currency::text
    );
  exception when others then
    perform public.agency_audit(
      null, 'payment_accrual_error', 'payments', new.id::text,
      null, jsonb_build_object('error', sqlerrm), null, null
    );
  end;

  return new;
end;
$$;

drop trigger if exists agency_payments_qualified on public.payments;
create trigger agency_payments_qualified
after insert or update of status on public.payments
for each row execute function public.agency_on_payment_paid();

create or replace function public.agency_on_vip_subscription()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status not in ('active', 'trialing') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status in ('active', 'trialing') then
    return new;
  end if;

  if exists (
    select 1 from public.vip_subscriptions s
    where s.user_id = new.user_id and s.id <> new.id
      and s.status in ('active', 'trialing', 'grace_period', 'cancelled', 'expired')
  ) then
    return new;
  end if;

  begin
    perform public.agency_record_referral_event(
      new.user_id, 'first_subscription', new.id::text,
      coalesce(new.price_minor, 0)::bigint,
      coalesce(new.currency, 'USD')
    );
  exception when others then
    perform public.agency_audit(
      null, 'vip_accrual_error', 'vip_subscriptions', new.id::text,
      null, jsonb_build_object('error', sqlerrm), null, null
    );
  end;

  return new;
end;
$$;

drop trigger if exists agency_vip_qualified on public.vip_subscriptions;
create trigger agency_vip_qualified
after insert or update of status on public.vip_subscriptions
for each row execute function public.agency_on_vip_subscription();

create or replace function public.agency_on_earnings_release()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    perform public.agency_create_creator_commission(new.earnings_ledger_id);
  exception when others then
    perform public.agency_audit(
      null, 'creator_accrual_error', 'earnings_releases', new.earnings_ledger_id::text,
      null, jsonb_build_object('error', sqlerrm), null, null
    );
  end;
  return new;
end;
$$;

drop trigger if exists agency_earnings_release_qualified on public.earnings_releases;
create trigger agency_earnings_release_qualified
after insert on public.earnings_releases
for each row execute function public.agency_on_earnings_release();

-- ---------------------------------------------------------------------------
-- 6) Creator performans günlük özeti (arka plan işi tarafından çağrılır)
-- ---------------------------------------------------------------------------

create or replace function public.agency_refresh_creator_performance(
  p_days integer default 30,
  p_agency_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_from date := current_date - greatest(1, least(coalesce(p_days, 30), 365));
  v_count integer := 0;
begin
  insert into public.creator_performance_daily (
    creator_user_id, agency_id, report_date, eligible_revenue_minor,
    currency, active_days, engagement_metrics
  )
  select
    el.user_id,
    cm.agency_id,
    el.created_at::date,
    coalesce(sum(el.net_minor), 0),
    el.currency,
    1,
    jsonb_build_object('entries', count(*))
  from public.earnings_ledger el
  left join public.agency_creator_memberships cm
    on cm.creator_user_id = el.user_id
   and el.created_at::date >= cm.start_date
   and (cm.end_date is null or el.created_at::date <= cm.end_date)
   and cm.creator_status in ('active', 'paused', 'terminated')
  where el.created_at::date >= v_from
    and el.status in ('pending', 'available', 'paid')
    and (p_agency_id is null or cm.agency_id = p_agency_id)
  group by el.user_id, cm.agency_id, el.created_at::date, el.currency
  on conflict (creator_user_id, agency_id, report_date, currency) do update
  set eligible_revenue_minor = excluded.eligible_revenue_minor,
      active_days = 1,
      engagement_metrics = excluded.engagement_metrics;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.agency_refresh_creator_performance(integer, uuid) from public;

commit;
