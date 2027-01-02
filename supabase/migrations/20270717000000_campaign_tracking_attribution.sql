-- Kampanya tıklamaları ve kampanya üzerinden yapılan coin satın alımları.
-- 1) Tıklamalar zaten `visitor_events` tablosunda `campaign_tapped` olayı olarak
--    tutuluyor; admin bu olayları kullanıcı/oturum bilgisiyle listeleyebilsin diye
--    `admin_campaign_*` RPC'leri eklenir.
-- 2) Satın alma kaydına `campaign_code` eklenir; uygulama kampanya penceresine
--    dokununca kodu 45 dakika saklar ve mağaza/kart doğrulama isteğine ekler.
--    Worker bu kodu `payments_attach_campaign` RPC'siyle ödeme kaydına bağlar.
-- Geçmiş kayıtlarda campaign_code boştur; bu migration geriye dönük atıf üretmez.
-- Canlıya uygulamak kullanıcı onayı gerektirir.

begin;

alter table public.payments
  add column if not exists campaign_code text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'payments_campaign_code_check'
      and conrelid = 'public.payments'::regclass
  ) then
    alter table public.payments
      add constraint payments_campaign_code_check
      check (campaign_code is null or campaign_code ~ '^[a-z0-9][a-z0-9_-]{2,63}$');
  end if;
end $$;

create index if not exists payments_campaign_idx
  on public.payments (campaign_code, created_at desc)
  where campaign_code is not null;

comment on column public.payments.campaign_code is
  'Kullanıcının coin kampanyası penceresine dokunmasından sonra başlattığı satın alımın kampanya kodu. Worker payments_attach_campaign ile yazar; eski kayıtlarda boştur.';

create or replace function public.payments_attach_campaign(
  p_payment_id uuid,
  p_campaign_code text,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_code text;
  v_payment public.payments;
begin
  if p_payment_id is null or p_user_id is null then
    raise exception 'invalid_payment';
  end if;
  v_code := lower(trim(coalesce(p_campaign_code, '')));
  if v_code !~ '^[a-z0-9][a-z0-9_-]{2,63}$' then
    raise exception 'invalid_campaign_code';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'payment_not_found';
  end if;
  if v_payment.user_id <> p_user_id then
    raise exception 'payment_not_owned';
  end if;
  if v_payment.campaign_code is not null then
    if v_payment.campaign_code = v_code then
      return jsonb_build_object(
        'payment_id', v_payment.id,
        'campaign_code', v_payment.campaign_code,
        'attached', true
      );
    end if;
    raise exception 'campaign_mismatch';
  end if;
  if v_payment.status not in ('pending', 'requires_action', 'paid') then
    raise exception 'invalid_payment_state';
  end if;

  update public.payments
  set campaign_code = v_code
  where id = p_payment_id
  returning * into v_payment;

  return jsonb_build_object(
    'payment_id', v_payment.id,
    'campaign_code', v_payment.campaign_code,
    'attached', true
  );
end;
$$;

comment on function public.payments_attach_campaign(uuid, text, uuid) is
  'Ödeme kaydına kampanya kodunu ilk kez bağlar; aynı kodla tekrar çağrı idempotenttir. Yalnızca service_role çağırabilir.';

revoke all on function public.payments_attach_campaign(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.payments_attach_campaign(uuid, text, uuid) to service_role;

create or replace function public.admin_campaign_overview(
  p_campaign text default null,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_campaign text := nullif(lower(trim(coalesce(p_campaign, ''))), '');
  v_campaigns jsonb;
  v_totals jsonb;
begin
  perform public.admin_require('campaigns.view');

  with base_clicks as (
    select
      coalesce(nullif(e.metadata->>'bannerCode', ''), 'bilinmeyen') as campaign_code,
      e.created_at,
      coalesce(e.user_id::text, s.user_id::text, s.visitor_key, e.session_id::text) as clicker_key
    from public.visitor_events e
    left join public.visitor_sessions s on s.id = e.session_id
    where e.name = 'campaign_tapped'
      and e.type = 'action'
      and (p_from is null or e.created_at >= p_from)
      and (p_to is null or e.created_at <= p_to)
  ),
  click_summary as (
    select
      campaign_code,
      count(*) as clicks,
      count(distinct clicker_key) as unique_clickers,
      max(created_at) as last_click_at
    from base_clicks
    group by campaign_code
  ),
  base_buyers as (
    select
      p.campaign_code,
      p.amount_minor,
      p.currency,
      (p.base_coins + p.bonus_coins) as coins,
      coalesce(p.paid_at, p.created_at) as sort_at
    from public.payments p
    where p.campaign_code is not null
      and p.status = 'paid'
      and p.environment = 'live'
      and (p_from is null or coalesce(p.paid_at, p.created_at) >= p_from)
      and (p_to is null or coalesce(p.paid_at, p.created_at) <= p_to)
  ),
  buyer_summary as (
    select
      campaign_code,
      count(*) as buyers,
      coalesce(sum(amount_minor), 0) as revenue_minor,
      coalesce(sum(coins), 0) as coins,
      max(sort_at) as last_purchase_at
    from base_buyers
    group by campaign_code
  ),
  all_campaigns as (
    select campaign_code from click_summary
    union
    select campaign_code from buyer_summary
  ),
  per_campaign as (
    select
      a.campaign_code,
      coalesce(cs.clicks, 0) as clicks,
      coalesce(cs.unique_clickers, 0) as unique_clickers,
      coalesce(bs.buyers, 0) as buyers,
      coalesce(bs.revenue_minor, 0) as revenue_minor,
      coalesce(bs.coins, 0) as coins,
      cs.last_click_at,
      bs.last_purchase_at
    from all_campaigns a
    left join click_summary cs on cs.campaign_code = a.campaign_code
    left join buyer_summary bs on bs.campaign_code = a.campaign_code
  )
  select
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'code', pc.campaign_code,
            'clicks', pc.clicks,
            'unique_clickers', pc.unique_clickers,
            'buyers', pc.buyers,
            'revenue_minor', pc.revenue_minor,
            'coins', pc.coins,
            'last_click_at', pc.last_click_at,
            'last_purchase_at', pc.last_purchase_at
          )
          order by (pc.clicks + pc.buyers) desc, pc.campaign_code
        )
        from per_campaign pc
      ),
      '[]'::jsonb
    ),
    jsonb_build_object(
      'clicks', (select count(*) from base_clicks where v_campaign is null or campaign_code = v_campaign),
      'unique_clickers', (select count(distinct clicker_key) from base_clicks where v_campaign is null or campaign_code = v_campaign),
      'buyers', (select count(*) from base_buyers where v_campaign is null or campaign_code = v_campaign),
      'revenue_minor', (select coalesce(sum(amount_minor), 0) from base_buyers where v_campaign is null or campaign_code = v_campaign),
      'coins', (select coalesce(sum(coins), 0) from base_buyers where v_campaign is null or campaign_code = v_campaign),
      'currency', (
        select case when count(distinct currency) = 1 then min(currency) else null end
        from base_buyers
        where v_campaign is null or campaign_code = v_campaign
      )
    )
  into v_campaigns, v_totals;

  return jsonb_build_object('totals', v_totals, 'campaigns', v_campaigns);
end;
$$;

comment on function public.admin_campaign_overview(text, timestamptz, timestamptz) is
  'Kampanya tıklama ve kampanyadan canlı ödenmiş satın alma özeti. campaigns.view yetkisi ister.';

revoke all on function public.admin_campaign_overview(text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_campaign_overview(text, timestamptz, timestamptz) to authenticated, service_role;

create or replace function public.admin_campaign_clicks(
  p_campaign text default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_campaign text := nullif(lower(trim(coalesce(p_campaign, ''))), '');
  v_search text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('campaigns.view');

  with filtered as (
    select
      e.id as event_id,
      e.created_at,
      coalesce(e.user_id, s.user_id) as user_id,
      pr.username,
      pr.first_name,
      pr.last_name,
      pr.country_code,
      coalesce(e.source, s.source) as source,
      coalesce(nullif(e.metadata->>'bannerCode', ''), 'bilinmeyen') as banner_code,
      e.metadata->>'template' as template,
      e.metadata->>'targetKey' as target_key,
      e.metadata->>'slot' as slot,
      s.platform,
      s.os_name,
      s.os_version,
      s.device_model,
      s.app_version,
      s.country,
      s.city,
      s.visitor_key,
      e.session_id
    from public.visitor_events e
    left join public.visitor_sessions s on s.id = e.session_id
    left join public.profiles pr on pr.id = coalesce(e.user_id, s.user_id)
    where e.name = 'campaign_tapped'
      and e.type = 'action'
      and (p_from is null or e.created_at >= p_from)
      and (p_to is null or e.created_at <= p_to)
      and (v_campaign is null or lower(coalesce(e.metadata->>'bannerCode', '')) = v_campaign)
      and (
        v_search is null
        or position(
          v_search in lower(concat_ws(
            ' ',
            pr.username, pr.first_name, pr.last_name,
            e.metadata->>'bannerCode', e.metadata->>'template', e.metadata->>'targetKey', e.metadata->>'slot',
            s.platform, s.os_name, s.os_version, s.device_model, s.app_version, s.country, s.city,
            e.user_id::text, s.user_id::text, s.visitor_key, e.id::text
          ))
        ) > 0
      )
  )
  select count(*) into v_total from filtered;

  with filtered as (
    select
      e.id as event_id,
      e.created_at,
      coalesce(e.user_id, s.user_id) as user_id,
      pr.username,
      pr.first_name,
      pr.last_name,
      pr.country_code,
      coalesce(e.source, s.source) as source,
      coalesce(nullif(e.metadata->>'bannerCode', ''), 'bilinmeyen') as banner_code,
      e.metadata->>'template' as template,
      e.metadata->>'targetKey' as target_key,
      e.metadata->>'slot' as slot,
      s.platform,
      s.os_name,
      s.os_version,
      s.device_model,
      s.app_version,
      s.country,
      s.city,
      s.visitor_key,
      e.session_id
    from public.visitor_events e
    left join public.visitor_sessions s on s.id = e.session_id
    left join public.profiles pr on pr.id = coalesce(e.user_id, s.user_id)
    where e.name = 'campaign_tapped'
      and e.type = 'action'
      and (p_from is null or e.created_at >= p_from)
      and (p_to is null or e.created_at <= p_to)
      and (v_campaign is null or lower(coalesce(e.metadata->>'bannerCode', '')) = v_campaign)
      and (
        v_search is null
        or position(
          v_search in lower(concat_ws(
            ' ',
            pr.username, pr.first_name, pr.last_name,
            e.metadata->>'bannerCode', e.metadata->>'template', e.metadata->>'targetKey', e.metadata->>'slot',
            s.platform, s.os_name, s.os_version, s.device_model, s.app_version, s.country, s.city,
            e.user_id::text, s.user_id::text, s.visitor_key, e.id::text
          ))
        ) > 0
      )
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'event_id', f.event_id,
        'created_at', f.created_at,
        'user_id', f.user_id,
        'username', f.username,
        'first_name', f.first_name,
        'last_name', f.last_name,
        'country_code', f.country_code,
        'source', f.source,
        'banner_code', f.banner_code,
        'template', f.template,
        'target_key', f.target_key,
        'slot', f.slot,
        'platform', f.platform,
        'os_name', f.os_name,
        'os_version', f.os_version,
        'device_model', f.device_model,
        'app_version', f.app_version,
        'country', f.country,
        'city', f.city,
        'visitor_key', f.visitor_key,
        'session_id', f.session_id
      )
      order by f.created_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select *
    from filtered
    order by created_at desc, event_id desc
    limit v_limit offset v_offset
  ) f;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

comment on function public.admin_campaign_clicks(text, text, timestamptz, timestamptz, integer, integer) is
  'Kampanya tıklamalarını (visitor_events campaign_tapped) kullanıcı ve cihaz bilgisiyle listeler. campaigns.view yetkisi ister.';

revoke all on function public.admin_campaign_clicks(text, text, timestamptz, timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_campaign_clicks(text, text, timestamptz, timestamptz, integer, integer) to authenticated, service_role;

create or replace function public.admin_campaign_buyers(
  p_campaign text default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_campaign text := nullif(lower(trim(coalesce(p_campaign, ''))), '');
  v_search text := nullif(lower(trim(coalesce(p_search, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_amount bigint;
  v_coins bigint;
  v_currency text;
  v_rows jsonb;
begin
  perform public.admin_require('campaigns.view');

  with filtered as (
    select
      p.amount_minor,
      p.currency,
      (p.base_coins + p.bonus_coins) as total_coins
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    left join public.coin_packages pk on pk.id = p.package_id
    where p.campaign_code is not null
      and p.status = 'paid'
      and p.environment = 'live'
      and (p_from is null or coalesce(p.paid_at, p.created_at) >= p_from)
      and (p_to is null or coalesce(p.paid_at, p.created_at) <= p_to)
      and (v_campaign is null or p.campaign_code = v_campaign)
      and (
        v_search is null
        or position(
          v_search in lower(concat_ws(
            ' ',
            pr.username, pr.first_name, pr.last_name, pr.country_code,
            p.campaign_code, pk.code, pk.name, p.provider, p.platform,
            p.app_version, p.payment_method, p.provider_payment_id,
            p.id::text, p.user_id::text
          ))
        ) > 0
      )
  )
  select
    count(*),
    coalesce(sum(amount_minor), 0),
    coalesce(sum(total_coins), 0),
    case when count(distinct currency) = 1 then min(currency) else null end
  into v_total, v_amount, v_coins, v_currency
  from filtered;

  with filtered as (
    select
      p.id as payment_id,
      p.user_id,
      pr.username,
      pr.first_name,
      pr.last_name,
      pr.country_code,
      pk.id as package_id,
      coalesce(pk.code, '') as package_code,
      pk.name as package_name,
      p.base_coins,
      p.bonus_coins,
      (p.base_coins + p.bonus_coins) as total_coins,
      p.amount_minor,
      p.currency,
      p.provider,
      p.platform,
      p.environment,
      p.app_version,
      p.payment_method,
      p.provider_payment_id,
      p.campaign_code,
      p.paid_at,
      p.created_at,
      coalesce(p.paid_at, p.created_at) as sort_at
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    left join public.coin_packages pk on pk.id = p.package_id
    where p.campaign_code is not null
      and p.status = 'paid'
      and p.environment = 'live'
      and (p_from is null or coalesce(p.paid_at, p.created_at) >= p_from)
      and (p_to is null or coalesce(p.paid_at, p.created_at) <= p_to)
      and (v_campaign is null or p.campaign_code = v_campaign)
      and (
        v_search is null
        or position(
          v_search in lower(concat_ws(
            ' ',
            pr.username, pr.first_name, pr.last_name, pr.country_code,
            p.campaign_code, pk.code, pk.name, p.provider, p.platform,
            p.app_version, p.payment_method, p.provider_payment_id,
            p.id::text, p.user_id::text
          ))
        ) > 0
      )
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'payment_id', f.payment_id,
        'user_id', f.user_id,
        'username', f.username,
        'first_name', f.first_name,
        'last_name', f.last_name,
        'country_code', f.country_code,
        'package_id', f.package_id,
        'package_code', f.package_code,
        'package_name', f.package_name,
        'base_coins', f.base_coins,
        'bonus_coins', f.bonus_coins,
        'total_coins', f.total_coins,
        'amount_minor', f.amount_minor,
        'currency', f.currency,
        'provider', f.provider,
        'platform', f.platform,
        'environment', f.environment,
        'app_version', f.app_version,
        'payment_method', f.payment_method,
        'provider_payment_id', f.provider_payment_id,
        'campaign_code', f.campaign_code,
        'paid_at', f.paid_at,
        'created_at', f.created_at
      )
      order by f.sort_at desc, f.payment_id desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select *
    from filtered
    order by sort_at desc, payment_id desc
    limit v_limit offset v_offset
  ) f;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows,
    'summary', jsonb_build_object(
      'count', v_total,
      'amount_minor', v_amount,
      'coins', v_coins,
      'currency', v_currency
    )
  );
end;
$$;

comment on function public.admin_campaign_buyers(text, text, timestamptz, timestamptz, integer, integer) is
  'Kampanya kodu bağlı canlı ortamda ödenmiş coin satın alımlarını listeler. campaigns.view yetkisi ister.';

revoke all on function public.admin_campaign_buyers(text, text, timestamptz, timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_campaign_buyers(text, text, timestamptz, timestamptz, integer, integer) to authenticated, service_role;

commit;
