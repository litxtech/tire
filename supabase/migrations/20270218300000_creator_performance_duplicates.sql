-- creator_performance_daily: ajans fonksiyonunun dakikalık cron çağrıları
-- agency_id NULL satırlarında UNIQUE kısıtı NULL'ları farklı saydığı için her
-- turda aynı 12 satırı kopyalıyordu (43.270 satır / 12 benzersiz grup).
-- 1) Kopyaları temizle (her grup için en güncel created_at satırını koru).
-- 2) unique index'i NULLS NOT DISTINCT yaparak tekilliği gerçekten sağla.
-- 3) Fonksiyonda değeri değişmeyen satırlarda UPDATE/WAL üretimini durdur.

begin;

with ranked as (
  select
    id,
    row_number() over (
      partition by creator_user_id, agency_id, report_date, currency
      order by created_at desc, id desc
    ) as rn
  from public.creator_performance_daily
)
delete from public.creator_performance_daily c
using ranked r
where c.id = r.id
  and r.rn > 1;

alter table public.creator_performance_daily
  drop constraint creator_performance_daily_creator_user_id_agency_id_report__key;

create unique index creator_performance_daily_creator_user_id_agency_id_report__key
  on public.creator_performance_daily (creator_user_id, agency_id, report_date, currency)
  nulls not distinct;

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
      engagement_metrics = excluded.engagement_metrics
  where public.creator_performance_daily.eligible_revenue_minor is distinct from excluded.eligible_revenue_minor
     or public.creator_performance_daily.active_days is distinct from excluded.active_days
     or public.creator_performance_daily.engagement_metrics is distinct from excluded.engagement_metrics;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

commit;
