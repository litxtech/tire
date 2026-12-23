-- =============================================================================
-- Ajans edinme komisyonunda matrah düzeltmesi (brüt → planlanan net)
--
-- Sorun: komisyon planı revenue_basis = 'net_after_platform' diyor, ama
-- agency_record_referral_event matrahı ham sipariş tutarından (brüt) hesaplıyor.
-- Sonuç: ajanslara planlanandan fazla komisyon birikiyordu. creator_revenue hattı
-- zaten agency_revenue_base() kullanıyor; bu migration aynı helper'ı acquisition
-- hattına da uygular. Oranlara (2000 bps) dokunulmaz, yalnızca taban düzelir.
--
-- Yalnızca eklemeli nesneler: yeni tablo + iki helper fonksiyon + bir fonksiyon
-- yeniden tanımı (imzası birebir aynı, canlı tanımından kopyalanmıştır).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Sağlayıcı bazlı net pay (10000 = brüt). Mağaza/işleme kesintisi burada
--    tutulur; sipariş satırında net sütunu olmadığı için tek doğruluk kaynağıdır.
-- ---------------------------------------------------------------------------
create table if not exists public.agency_provider_net_rates (
  provider text primary key
    check (char_length(btrim(provider)) between 1 and 40),
  net_share_bps integer not null
    check (net_share_bps between 0 and 10000),
  note text check (note is null or char_length(note) <= 200),
  updated_at timestamptz not null default now()
);

comment on table public.agency_provider_net_rates is
  'Ajans komisyonu matrahı: sağlayıcı başına platform/işleme kesintisi sonrası kalan pay (bps). revenue_basis = gross dışı planlarda kullanılır.';

create index if not exists agency_provider_net_rates_updated_idx
  on public.agency_provider_net_rates (updated_at desc);

alter table public.agency_provider_net_rates enable row level security;

revoke all on public.agency_provider_net_rates from public, anon, authenticated;
grant select on public.agency_provider_net_rates to service_role;

-- Bilinen sağlayıcılar. Değerler muhasebe onayı bekleyen varsayılanlardır;
-- tablo düzenlenebilir, plan oranlarıyla ilgisi yoktur.
insert into public.agency_provider_net_rates (provider, net_share_bps, note) values
  ('apple_app_store', 8500, 'Apple App Store komisyonu (Small Business Program %15)'),
  ('google_play',     8500, 'Google Play komisyonu (ilk 1M USD için %15)'),
  ('utopay',          9650, 'UTOPAY / web tahsilat işleme ücreti ~%3,5'),
  ('stripe',          9710, 'Stripe işleme ücreti ~%2,9'),
  ('web_checkout',    9650, 'Web kasadan tahsilat'),
  ('qa_test',        10000, 'Sentetik QA sağlayıcısı; kesinti uygulanmaz')
on conflict (provider) do nothing;

-- ---------------------------------------------------------------------------
-- 2) Helper: sağlayıcının net payı ve olay bazında net matrah
-- ---------------------------------------------------------------------------
create or replace function public.agency_net_share_bps(p_provider text)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select n.net_share_bps
     from public.agency_provider_net_rates n
     where n.provider = lower(btrim(coalesce(p_provider, '')))),
    10000
  );
$$;

revoke all on function public.agency_net_share_bps(text) from public, anon, authenticated;

-- Olayın kaynak kaydından sağlayıcı/platformu çözer ve net tabanı üretir.
-- Kayıt bulunamazsa brüt döner (eski davranış; sessizce küçültme yapılmaz).
create or replace function public.agency_event_net(
  p_event text,
  p_source_id text,
  p_gross bigint
)
returns bigint
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_gross bigint := greatest(0, coalesce(p_gross, 0));
  v_provider text;
  v_share integer;
begin
  if v_gross <= 0 then
    return 0;
  end if;

  if p_event = 'first_purchase' then
    begin
      select p.provider into v_provider
      from public.payments p
      where p.id = nullif(btrim(coalesce(p_source_id, '')), '')::uuid;
    exception when others then
      v_provider := null;
    end;
  elsif p_event = 'first_subscription' then
    begin
      select case lower(coalesce(v.platform, ''))
        when 'ios' then 'apple_app_store'
        when 'android' then 'google_play'
        else 'web_checkout'
      end into v_provider
      from public.vip_subscriptions v
      where v.id = nullif(btrim(coalesce(p_source_id, '')), '')::uuid;
    exception when others then
      v_provider := null;
    end;
  end if;

  if v_provider is null then
    return v_gross;
  end if;

  v_share := public.agency_net_share_bps(v_provider);
  return greatest(0, (v_gross * v_share) / 10000);
end;
$$;

revoke all on function public.agency_event_net(text, text, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) agency_record_referral_event — imza ve davranış korunur, matrah düzelir.
--    (canlı tanımın birebir kopyası; tek değişiklik v_base hesabı ve note)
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
  v_gross bigint;
  v_net bigint;
  v_amount bigint;
  v_country text;
  v_agency_name text;
  v_note text;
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

  -- Matrah: planın revenue_basis'i. 'gross' brütü, diğerleri sağlayıcı netini
  -- kullanır. gross_amount_minor her zaman brütü, eligible_base_minor gerçek
  -- tabanı taşır; böylece muhasebe brüt/net farkını defterden okuyabilir.
  v_gross := greatest(0, coalesce(p_base_minor, 0));
  v_net := public.agency_event_net(p_event::text, p_source_id, v_gross);
  v_base := public.agency_convert_minor(
    public.agency_revenue_base(v_plan.revenue_basis, v_gross, v_net),
    (v_fx ->> 'rate_micros')::bigint
  );
  v_note := 'basis=' || v_plan.revenue_basis::text
    || '; gross=' || v_gross::text
    || '; net=' || v_net::text;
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
      ledger_status, reference_period, idempotency_key, note
    )
    values (
      v_attr.agency_id, v_attr.representative_id, v_plan.id, 'acquisition',
      'referral_event', v_event_id::text, v_currency,
      v_gross, v_base, v_plan.commission_rate_bps,
      v_amount, v_plan.currency_code, (v_fx ->> 'exchange_rate_id')::uuid,
      'pending', to_char(now(), 'YYYY-MM'),
      'agency-acq:' || v_event_id::text, v_note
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

revoke all on function public.agency_record_referral_event(
  uuid, public.agency_referral_event_type, text, bigint, text
) from public, anon, authenticated;

-- İç kullanım: tetikleyiciler ve security definer ajans fonksiyonları çağırır.
grant execute on function public.agency_net_share_bps(text) to service_role;
grant execute on function public.agency_event_net(text, text, bigint) to service_role;
grant execute on function public.agency_record_referral_event(
  uuid, public.agency_referral_event_type, text, bigint, text
) to service_role;

-- Göç kaydı: canlı ve yerel zincir aynı sırayı korusun.
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228440000', 'agency_net_basis')
on conflict (version) do update set name = excluded.name;
