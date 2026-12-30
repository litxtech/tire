-- 20270526000000_agency_power_member_insights.sql
-- AJANS GUC PUANI + UYE KAZANC ANALIZI + YENI GOREV METRIKLERI
--   * agency_person_metrics: 'calls' (tamamlanan gorusme sayisi) ve
--     'package_sales' (gorusme ici satilan coin paketi, live+paid) eklendi.
--   * agency_tasks metric kisiti + agency_task_create beyaz listesi buyutuldu:
--     'calls', 'package_sales'. Ajans gunluk toplu gorev verebilir
--     (ornek: "Bugun 6 saat yayinda ol", "Bugun 3 coin paketi sat").
--   * agency_power_breakdown(agency): 100 uzerinden Guc Puani kirilimi
--     (yayin 20, paket satisi 15, ekip 10, aktif yaratici 15, gorusme
--     dakikasi 15, coin ciro 15, gorev uyumu 10; hepsi son 30 gun).
--   * agency_rank_source / agency_leaderboard / agency_public_profile /
--     agency_dashboard guc puani alanlari doner; varsayilan (score)
--     siralamasi artik guc puanina gore yapilir.
--   * agency_member_insights(agency, user, days): uye / ajans / platform
--     kazanc dagilimi; bugun, dun, son 7 gun, son 30 gun toplamlari;
--     gunluk seri; aktif gorevler ve son 7 gun gunluk gorev gecmisi.
--     Ajans payi gerceklesen komisyon kaydindan, yoksa uyenin gecerli
--     plan oranindan hesaplanir (tahmini).

begin;

-- ---------------------------------------------------------------------------
-- 1) Kisi metrikleri: gorusme sayisi + paket satisi
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_person_metrics(p_user_id uuid, p_metric text, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_value bigint := 0;
begin
  if p_user_id is null or p_metric is null or p_from is null or p_to is null then
    return 0;
  end if;

  if p_metric = 'minutes' then
    select coalesce(sum(c.duration_seconds) / 60, 0)::bigint into v_value
      from public.calls c
     where c.callee_id = p_user_id and c.status = 'ended'
       and c.created_at >= p_from and c.created_at < p_to;
  elsif p_metric = 'coins_spent' then
    select coalesce(sum(c.charged_coins), 0)::bigint into v_value
      from public.calls c
     where c.callee_id = p_user_id and c.status = 'ended'
       and c.created_at >= p_from and c.created_at < p_to;
  elsif p_metric = 'earnings' then
    select coalesce(sum(e.net_coins), 0)::bigint into v_value
      from public.earnings_ledger e
     where e.user_id = p_user_id and e.status not in ('reversed', 'not_applicable')
       and e.created_at >= p_from and e.created_at < p_to;
  elsif p_metric = 'messages' then
    select count(*)::bigint into v_value
      from public.messages m
     where m.sender_id = p_user_id and m.deleted_at is null
       and m.created_at >= p_from and m.created_at < p_to;
  elsif p_metric = 'active_days' then
    select count(distinct d.day)::bigint into v_value
      from public.user_activity_days d
     where d.user_id = p_user_id
       and d.day >= (p_from at time zone 'UTC')::date
       and d.day <= (p_to at time zone 'UTC')::date;
  elsif p_metric = 'live_minutes' then
    select coalesce(
      sum(extract(epoch from (coalesce(lr.ended_at, now()) - lr.started_at))) / 60, 0
    )::bigint into v_value
      from public.live_rooms lr
     where lr.host_id = p_user_id
       and lr.started_at >= p_from and lr.started_at < p_to;
  elsif p_metric = 'calls' then
    select count(*)::bigint into v_value
      from public.calls c
     where c.callee_id = p_user_id and c.status = 'ended'
       and c.created_at >= p_from and c.created_at < p_to;
  elsif p_metric = 'package_sales' then
    select count(*)::bigint into v_value
      from public.call_package_sales s
     where s.host_id = p_user_id
       and s.status = 'paid'
       and s.environment = 'live'
       and coalesce(s.paid_at, s.created_at) >= p_from
       and coalesce(s.paid_at, s.created_at) < p_to;
  end if;

  return coalesce(v_value, 0);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 2) Gorev metrikleri: calls, package_sales
-- ---------------------------------------------------------------------------
alter table public.agency_tasks drop constraint if exists agency_tasks_metric_check;
alter table public.agency_tasks
  add constraint agency_tasks_metric_check
  check (metric in ('minutes', 'messages', 'coins_spent', 'earnings', 'active_days', 'live_minutes', 'calls', 'package_sales'));

CREATE OR REPLACE FUNCTION public.agency_task_create(p_agency_id uuid, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_title text;
  v_description text;
  v_metric text;
  v_period text;
  v_target bigint;
  v_assignee uuid;
  v_starts timestamptz;
  v_ends timestamptz;
  v_task public.agency_tasks;
  v_target_row record;
begin
  perform public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);

  v_title := btrim(coalesce(p_data ->> 'title', ''));
  v_description := nullif(btrim(coalesce(p_data ->> 'description', '')), '');
  v_metric := coalesce(p_data ->> 'metric', '');
  v_period := coalesce(p_data ->> 'period', 'weekly');

  if char_length(v_title) < 2 or char_length(v_title) > 120 then
    raise exception 'task_title_invalid' using errcode = '22023';
  end if;
  if char_length(coalesce(v_description, '')) > 500 then
    raise exception 'task_description_invalid' using errcode = '22023';
  end if;
  if v_metric not in ('minutes', 'messages', 'coins_spent', 'earnings', 'active_days', 'live_minutes', 'calls', 'package_sales') then
    raise exception 'task_metric_invalid' using errcode = '22023';
  end if;
  if v_period not in ('daily', 'weekly', 'monthly', 'custom') then
    raise exception 'task_period_invalid' using errcode = '22023';
  end if;
  begin
    v_target := (p_data ->> 'target_value')::bigint;
  exception when others then
    raise exception 'task_target_invalid' using errcode = '22023';
  end;
  if v_target is null or v_target < 1 or v_target > 100000000 then
    raise exception 'task_target_invalid' using errcode = '22023';
  end if;

  v_assignee := nullif(btrim(coalesce(p_data ->> 'assignee_user_id', '')), '')::uuid;
  if v_assignee is not null and not (
    exists (select 1 from public.agency_members am where am.agency_id = p_agency_id and am.user_id = v_assignee and am.status = 'active')
    or exists (select 1 from public.agency_creator_memberships cm where cm.agency_id = p_agency_id and cm.creator_user_id = v_assignee and cm.creator_status = 'active')
  ) then
    raise exception 'task_assignee_invalid' using errcode = '22023';
  end if;

  begin
    v_starts := coalesce(nullif(btrim(coalesce(p_data ->> 'starts_at', '')), '')::timestamptz, now());
  exception when others then
    raise exception 'task_window_invalid' using errcode = '22023';
  end;

  if v_period = 'custom' then
    begin
      v_ends := nullif(btrim(coalesce(p_data ->> 'ends_at', '')), '')::timestamptz;
    exception when others then
      raise exception 'task_window_invalid' using errcode = '22023';
    end;
    if v_ends is null or v_ends <= greatest(now(), v_starts) then
      raise exception 'task_window_invalid' using errcode = '22023';
    end if;
  end if;

  if (
    select count(*) from public.agency_tasks where agency_id = p_agency_id and status = 'active'
  ) >= 50 then
    raise exception 'task_limit_reached' using errcode = '22023';
  end if;

  insert into public.agency_tasks (
    agency_id, title, description, metric, target_value, period, starts_at, ends_at, assignee_user_id, created_by
  )
  values (
    p_agency_id, v_title, v_description, v_metric, v_target, v_period, v_starts, v_ends, v_assignee, v_uid
  )
  returning * into v_task;

  for v_target_row in
    select t.user_id
      from (
        select am.user_id
          from public.agency_members am
         where am.agency_id = p_agency_id and am.status = 'active'
        union
        select cm.creator_user_id
          from public.agency_creator_memberships cm
         where cm.agency_id = p_agency_id and cm.creator_status = 'active'
      ) t
     where v_assignee is null or t.user_id = v_assignee
  loop
    perform public.agency_notify(
      v_target_row.user_id, p_agency_id, 'task_new', 'Yeni görev',
      'Yeni ajans görevi: ' || v_task.title || ' — hedef ' || v_task.target_value || '.',
      jsonb_build_object('task_id', v_task.id, 'deep_link', 'sigo://agency/tasks'),
      'task_new:' || v_task.id::text || ':' || v_target_row.user_id::text
    );
  end loop;

  perform public.agency_audit(p_agency_id, 'task_create', 'agency_task', v_task.id::text, null, to_jsonb(v_task), null, v_uid);

  return jsonb_build_object(
    'id', v_task.id,
    'title', v_task.title,
    'metric', v_task.metric,
    'target_value', v_task.target_value,
    'period', v_task.period
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3) Guc puani ve uye kazanc analizi fonksiyonlari
-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
-- YENI FONKSIYON: agency_power_breakdown
-- ---------------------------------------------------------------------------
create or replace function public.agency_power_breakdown(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_as_of timestamptz := now();
  v_team integer := 0;
  v_creators integer := 0;
  v_live_minutes bigint := 0;
  v_package_sales integer := 0;
  v_package_coins bigint := 0;
  v_minutes bigint := 0;
  v_coins bigint := 0;
  v_tasks integer := 0;
  v_task_avg integer := 0;
  v_task_sum numeric := 0;
  v_task_n integer := 0;
  v_task_id uuid;
  v_prog jsonb;
  v_rows integer;
  v_done integer;
  v_live_pts integer := 0;
  v_package_pts integer := 0;
  v_team_pts integer := 0;
  v_creator_pts integer := 0;
  v_minutes_pts integer := 0;
  v_coins_pts integer := 0;
  v_task_pts integer := 0;
begin
  if p_agency_id is null then
    return jsonb_build_object('score', 0, 'max', 100, 'components', '{}'::jsonb);
  end if;

  with people as (
    select m.user_id
      from public.agency_members m
     where m.agency_id = p_agency_id
       and m.status = 'active'
    union
    select cm.creator_user_id
      from public.agency_creator_memberships cm
     where cm.agency_id = p_agency_id
       and cm.creator_status = 'active'
  )
  select
    (select count(*) from public.agency_members m
      where m.agency_id = p_agency_id and m.status = 'active')::int,
    (select count(*) from public.agency_creator_memberships cm
      where cm.agency_id = p_agency_id and cm.creator_status = 'active')::int,
    (select coalesce(
        sum(greatest(extract(epoch from (least(coalesce(lr.ended_at, v_as_of), v_as_of) - lr.started_at)), 0)) / 60,
        0
      )::bigint
       from public.live_rooms lr
      where lr.host_id in (select user_id from people)
        and lr.started_at >= v_as_of - interval '30 days'
        and lr.started_at < v_as_of),
    (select count(*)::int
       from public.call_package_sales s
      where s.host_id in (select user_id from people)
        and s.status = 'paid'
        and s.environment = 'live'
        and coalesce(s.paid_at, s.created_at) >= v_as_of - interval '30 days'
        and coalesce(s.paid_at, s.created_at) < v_as_of),
    (select coalesce(sum(s.base_coins + s.bonus_coins), 0)::bigint
       from public.call_package_sales s
      where s.host_id in (select user_id from people)
        and s.status = 'paid'
        and s.environment = 'live'
        and coalesce(s.paid_at, s.created_at) >= v_as_of - interval '30 days'
        and coalesce(s.paid_at, s.created_at) < v_as_of),
    (select (coalesce(
        sum(c.billed_seconds) filter (
          where c.ended_at >= v_as_of - interval '30 days'
            and coalesce(c.billed_seconds, 0) > 0
        ), 0) / 60)::bigint
       from public.calls c
      where c.callee_id in (select user_id from people)
        and c.status = 'ended'
        and c.ended_at >= v_as_of - interval '30 days'),
    (select coalesce(
        sum(el.gross_coins) filter (where el.created_at >= v_as_of - interval '30 days'),
        0
      )::bigint
       from public.earnings_ledger el
      where el.user_id in (select user_id from people)
        and el.status in ('pending', 'available', 'paid'))
  into v_team, v_creators, v_live_minutes, v_package_sales, v_package_coins, v_minutes, v_coins;

  for v_task_id in
    select t.id
      from public.agency_tasks t
     where t.agency_id = p_agency_id
       and t.status = 'active'
     order by t.created_at
  loop
    v_prog := public.agency_task_progress(v_task_id);
    select count(*)::int,
           count(*) filter (where e.value ->> 'state' = 'done')::int
      into v_rows, v_done
      from jsonb_array_elements(coalesce(v_prog -> 'rows', '[]'::jsonb)) as e(value);
    v_tasks := v_tasks + 1;
    if v_rows > 0 then
      v_task_sum := v_task_sum + (v_done::numeric * 100 / v_rows);
      v_task_n := v_task_n + 1;
    end if;
  end loop;

  v_task_avg := case when v_task_n > 0 then round(v_task_sum / v_task_n)::int else 0 end;

  v_live_pts := least(20, (v_live_minutes / 600)::int);      -- 10 saat yayin = 1 puan (max 20)
  v_package_pts := least(15, v_package_sales / 2);            -- 2 paket satisi = 1 puan (max 15)
  v_team_pts := least(10, greatest(v_team, 0));               -- 1 aktif ekip uyesi = 1 puan (max 10)
  v_creator_pts := least(15, greatest(v_creators, 0));        -- 1 aktif yaratici = 1 puan (max 15)
  v_minutes_pts := least(15, (v_minutes / 200)::int);         -- 200 gorusme dakikasi = 1 puan (max 15)
  v_coins_pts := least(15, (v_coins / 2000)::int);            -- 2000 coin ciro = 1 puan (max 15)
  v_task_pts := least(10, v_task_avg / 10);                   -- %10 gorev uyumu = 1 puan (max 10)

  return jsonb_build_object(
    'score', v_live_pts + v_package_pts + v_team_pts + v_creator_pts + v_minutes_pts + v_coins_pts + v_task_pts,
    'max', 100,
    'components', jsonb_build_object(
      'live', jsonb_build_object(
        'points', v_live_pts, 'max', 20, 'live_minutes_30d', v_live_minutes
      ),
      'package_sales', jsonb_build_object(
        'points', v_package_pts, 'max', 15, 'sales_30d', v_package_sales, 'coins_30d', v_package_coins
      ),
      'team', jsonb_build_object(
        'points', v_team_pts, 'max', 10, 'team_size', v_team
      ),
      'creators', jsonb_build_object(
        'points', v_creator_pts, 'max', 15, 'active_creators', v_creators
      ),
      'minutes', jsonb_build_object(
        'points', v_minutes_pts, 'max', 15, 'minutes_30d', v_minutes
      ),
      'coins', jsonb_build_object(
        'points', v_coins_pts, 'max', 15, 'coins_30d', v_coins
      ),
      'tasks', jsonb_build_object(
        'points', v_task_pts, 'max', 10, 'active_tasks', v_tasks, 'avg_compliance_percent', v_task_avg
      )
    )
  );
end;
$$;

revoke all on function public.agency_power_breakdown(uuid) from public, anon, authenticated;
grant execute on function public.agency_power_breakdown(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- YENI FONKSIYON: agency_member_insights
-- Bir ajans uyesi/yaraticisi icin kazanc dagilimi (uye / ajans / platform),
-- gunluk seri, bugun / dun / son 7 gun / son 30 gun toplamlari ve gorev durumu.
-- Ajans ekibi herhangi bir uyeyi gorebilir; uye yalnizca kendini gorebilir.
-- ---------------------------------------------------------------------------
create or replace function public.agency_member_insights(
  p_agency_id uuid,
  p_user_id uuid,
  p_days integer default 14
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_agency public.agencies;
  v_member public.agency_creator_memberships;
  v_plan public.commission_plans;
  v_platform_bps integer := 4000;
  v_rate_bps integer := 0;
  v_today date;
  v_days integer := greatest(1, least(coalesce(p_days, 14), 31));
  v_from_day date;
  v_base_from_ts timestamptz;
  v_base_to_ts timestamptz;
  v_totals jsonb;
  v_active_tasks jsonb := '[]'::jsonb;
  v_history jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_agency_id is null or p_user_id is null then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if v_agency.id is null then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;

  if v_uid = p_user_id then
    -- Uye kendi karnesini gorur (aktif ekip uyesi ya da aktif/duraklatilmis yaratici).
    if not (
      exists (
        select 1 from public.agency_members m
         where m.agency_id = p_agency_id
           and m.user_id = p_user_id
           and m.status = 'active'
      )
      or exists (
        select 1 from public.agency_creator_memberships cm
         where cm.agency_id = p_agency_id
           and cm.creator_user_id = p_user_id
           and cm.creator_status in ('active', 'paused')
      )
    ) then
      raise exception 'member_not_found' using errcode = 'P0002';
    end if;
  else
    perform public.agency_require_member(
      p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
    );
    if not (
      exists (
        select 1 from public.agency_members m
         where m.agency_id = p_agency_id and m.user_id = p_user_id
      )
      or exists (
        select 1 from public.agency_creator_memberships cm
         where cm.agency_id = p_agency_id and cm.creator_user_id = p_user_id
      )
    ) then
      raise exception 'member_not_found' using errcode = 'P0002';
    end if;
  end if;

  -- Uyenin ajans yaratici uyeligi (komisyon orani icin; aktif once).
  select * into v_member
    from public.agency_creator_memberships cm
   where cm.agency_id = p_agency_id
     and cm.creator_user_id = p_user_id
     and cm.creator_status in ('active', 'paused')
   order by cm.accepted_at desc nulls last, cm.created_at desc
   limit 1;
  if v_member.id is null then
    select * into v_member
      from public.agency_creator_memberships cm
     where cm.agency_id = p_agency_id
       and cm.creator_user_id = p_user_id
     order by cm.accepted_at desc nulls last, cm.created_at desc
     limit 1;
  end if;

  if v_member.id is not null then
    v_plan := public.agency_resolve_plan(p_agency_id, null, v_member.id, 'creator_revenue', null);
  end if;
  if v_plan.id is null then
    -- Ajansin commission_plan_id alanı edinim planını taşıyabilir; bu yüzden
    -- creator_revenue icin varsayılan/geçerli plana düşülür.
    select * into v_plan
      from public.commission_plans cp
     where cp.plan_type = 'creator_revenue'
       and cp.status in ('approved', 'active')
       and (cp.effective_from is null or cp.effective_from <= now())
       and (cp.effective_until is null or cp.effective_until > now())
     order by cp.is_default desc, cp.effective_from desc nulls last, cp.created_at desc
     limit 1;
  end if;
  v_rate_bps := coalesce(v_plan.commission_rate_bps, 0);

  select coalesce(
    (select fs.commission_rate_bps from public.finance_settings fs where fs.id = 1),
    4000
  ) into v_platform_bps;

  v_today := (now() at time zone 'UTC')::date;
  v_from_day := v_today - (v_days - 1);
  v_base_from_ts := ((v_today - 29)::timestamp at time zone 'UTC');
  v_base_to_ts := ((v_today + 1)::timestamp at time zone 'UTC');

  v_totals := (
    with src as (
      select el.id,
             (el.created_at at time zone 'UTC')::date as day,
             coalesce(el.gross_minor, 0)::bigint as gross_minor,
             coalesce(el.net_minor, 0)::bigint as member_net_minor,
             coalesce(
               el.commission_minor,
               greatest(coalesce(el.gross_minor, 0) - coalesce(el.net_minor, 0), 0)
             )::bigint as platform_commission_minor,
             coalesce(
               (
                 select l.commission_amount_minor
                   from public.agency_commission_ledger l
                  where l.agency_id = p_agency_id
                    and l.creator_user_id = p_user_id
                    and l.commission_type = 'creator_revenue'
                    and l.ledger_status <> 'rejected'
                    and l.source_transaction_id = el.id::text
                  order by l.created_at desc
                  limit 1
               ),
               case
                 when v_plan.id is null or coalesce(el.net_minor, 0) <= 0 then 0
                 else coalesce(
                   public.agency_plan_compute(
                     v_plan,
                     public.agency_convert_minor(
                       public.agency_revenue_base(
                         v_plan.revenue_basis,
                         coalesce(el.gross_minor, 0),
                         coalesce(el.net_minor, 0)
                       ),
                       coalesce(
                         (public.agency_fx_lookup(el.currency::text, v_plan.currency_code::text) ->> 'rate_micros')::bigint,
                         case when el.currency::text = v_plan.currency_code::text then 1000000::bigint end
                       )
                     )
                   ),
                   0
                 )
               end
             )::bigint as agency_share_minor
        from public.earnings_ledger el
       where el.user_id = p_user_id
         and el.status in ('pending', 'available', 'paid')
         and el.created_at >= v_base_from_ts
         and el.created_at < v_base_to_ts
    ),
    enriched as (
      select s.*,
             s.platform_commission_minor - s.agency_share_minor as platform_net_minor
        from src s
    ),
    per_day as (
      select w.day,
             count(e.id)::int as entries,
             coalesce(sum(e.gross_minor), 0)::bigint as gross_minor,
             coalesce(sum(e.platform_commission_minor), 0)::bigint as platform_commission_minor,
             coalesce(sum(e.member_net_minor), 0)::bigint as member_net_minor,
             coalesce(sum(e.agency_share_minor), 0)::bigint as agency_share_minor,
             coalesce(sum(e.platform_net_minor), 0)::bigint as platform_net_minor
        from (
          select gs.ts::date as day
            from generate_series(v_from_day::timestamp, v_today::timestamp, interval '1 day') gs(ts)
        ) w
        left join enriched e on e.day = w.day
       group by w.day
    )
    select jsonb_build_object(
             'from', to_char(v_from_day, 'YYYY-MM-DD'),
             'to', to_char(v_today, 'YYYY-MM-DD'),
             'currency', 'USD',
             'rates', jsonb_build_object(
               'platform_commission_bps', v_platform_bps,
               'agency_commission_bps', v_rate_bps,
               'plan_id', v_plan.id,
               'plan_name', v_plan.name
             ),
             'buckets', jsonb_build_object(
               'today', (
                 select jsonb_build_object(
                          'entries', p.entries,
                          'gross_minor', p.gross_minor,
                          'platform_commission_minor', p.platform_commission_minor,
                          'member_net_minor', p.member_net_minor,
                          'agency_share_minor', p.agency_share_minor,
                          'platform_net_minor', p.platform_net_minor
                        )
                   from per_day p
                  where p.day = v_today
               ),
               'yesterday', (
                 select jsonb_build_object(
                          'entries', p.entries,
                          'gross_minor', p.gross_minor,
                          'platform_commission_minor', p.platform_commission_minor,
                          'member_net_minor', p.member_net_minor,
                          'agency_share_minor', p.agency_share_minor,
                          'platform_net_minor', p.platform_net_minor
                        )
                   from per_day p
                  where p.day = v_today - 1
               ),
               'last_7', (
                 select jsonb_build_object(
                          'from', to_char(v_today - 6, 'YYYY-MM-DD'),
                          'to', to_char(v_today, 'YYYY-MM-DD'),
                          'entries', coalesce(sum(p.entries), 0)::int,
                          'gross_minor', coalesce(sum(p.gross_minor), 0)::bigint,
                          'platform_commission_minor', coalesce(sum(p.platform_commission_minor), 0)::bigint,
                          'member_net_minor', coalesce(sum(p.member_net_minor), 0)::bigint,
                          'agency_share_minor', coalesce(sum(p.agency_share_minor), 0)::bigint,
                          'platform_net_minor', coalesce(sum(p.platform_net_minor), 0)::bigint
                        )
                   from per_day p
                  where p.day >= v_today - 6
               ),
               'last_30', (
                 select jsonb_build_object(
                          'from', to_char(v_today - 29, 'YYYY-MM-DD'),
                          'to', to_char(v_today, 'YYYY-MM-DD'),
                          'entries', coalesce(sum(p.entries), 0)::int,
                          'gross_minor', coalesce(sum(p.gross_minor), 0)::bigint,
                          'platform_commission_minor', coalesce(sum(p.platform_commission_minor), 0)::bigint,
                          'member_net_minor', coalesce(sum(p.member_net_minor), 0)::bigint,
                          'agency_share_minor', coalesce(sum(p.agency_share_minor), 0)::bigint,
                          'platform_net_minor', coalesce(sum(p.platform_net_minor), 0)::bigint
                        )
                   from per_day p
                  where p.day >= v_today - 29
               )
             ),
             'days', coalesce((
               select jsonb_agg(jsonb_build_object(
                        'day', to_char(p.day, 'YYYY-MM-DD'),
                        'entries', p.entries,
                        'gross_minor', p.gross_minor,
                        'platform_commission_minor', p.platform_commission_minor,
                        'member_net_minor', p.member_net_minor,
                        'agency_share_minor', p.agency_share_minor,
                        'platform_net_minor', p.platform_net_minor
                      ) order by p.day desc)
                 from per_day p
             ), '[]'::jsonb)
           )
  );

  -- Aktif gorevler: bu uyeye atanmis (ya da tum ekibe verilmis) gorevler.
  select coalesce(jsonb_agg(jsonb_build_object(
           'task_id', x.id,
           'title', x.title,
           'description', x.description,
           'metric', x.metric,
           'period', x.period,
           'target_value', x.target_value,
           'value', coalesce(x.value, 0),
           'percent', coalesce(x.percent, 0),
           'state', x.state,
           'last_warned_at', x.last_warned_at,
           'window_from', x.window_from,
           'window_to', x.window_to,
           'window_end', x.window_end,
           'window_ended', coalesce(x.window_ended, false)
         ) order by x.created_at desc), '[]'::jsonb)
    into v_active_tasks
    from (
      select t.id, t.title, t.description, t.metric, t.period, t.target_value, t.created_at,
             (r.elem ->> 'value')::bigint as value,
             (r.elem ->> 'percent')::int as percent,
             r.elem ->> 'state' as state,
             r.elem ->> 'last_warned_at' as last_warned_at,
             p.prog ->> 'window_from' as window_from,
             p.prog ->> 'window_to' as window_to,
             p.prog ->> 'window_end' as window_end,
             (p.prog ->> 'window_ended')::boolean as window_ended
        from public.agency_tasks t
        cross join lateral (
          select public.agency_task_progress(t.id) as prog
        ) p
        cross join lateral (
          select e.value as elem
            from jsonb_array_elements(coalesce(p.prog -> 'rows', '[]'::jsonb)) as e(value)
           where e.value ->> 'user_id' = p_user_id::text
           limit 1
        ) r
       where t.agency_id = p_agency_id
         and t.status = 'active'
         and (t.assignee_user_id is null or t.assignee_user_id = p_user_id)
    ) x;

  -- Gunluk gorev gecmisi: son 7 tam gun (dun ve oncesi) x gunluk gorevler.
  select coalesce(jsonb_agg(jsonb_build_object(
           'day', to_char(h.day, 'YYYY-MM-DD'),
           'task_id', h.task_id,
           'title', h.title,
           'metric', h.metric,
           'target_value', h.target_value,
           'value', h.value,
           'met', h.value >= h.target_value
         ) order by h.day desc, h.title asc), '[]'::jsonb)
    into v_history
    from (
      select d.day as day,
             t.id as task_id,
             t.title,
             t.metric,
             t.target_value,
             public.agency_person_metrics(
               p_user_id,
               t.metric,
               (d.day::timestamp at time zone 'UTC'),
               ((d.day + 1)::timestamp at time zone 'UTC')
             ) as value
        from public.agency_tasks t
        cross join generate_series(
          (v_today - 7)::timestamp,
          (v_today - 1)::timestamp,
          interval '1 day'
        ) as gs(ts)
        cross join lateral (select gs.ts::date as day) as d
       where t.agency_id = p_agency_id
         and t.period = 'daily'
         and (t.assignee_user_id is null or t.assignee_user_id = p_user_id)
         and (t.created_at at time zone 'UTC')::date <= d.day
         and (t.ends_at is null or (t.ends_at at time zone 'UTC')::date >= d.day)
    ) h;

  return v_totals || jsonb_build_object(
    'agency_id', p_agency_id,
    'user_id', p_user_id,
    'tasks', jsonb_build_object(
      'active', v_active_tasks,
      'daily_history', v_history
    )
  );
end;
$$;

revoke all on function public.agency_member_insights(uuid, uuid, integer) from public, anon;
grant execute on function public.agency_member_insights(uuid, uuid, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) Guc puani icin sirala kaynagi (drop + create: yeni kolon)
-- ---------------------------------------------------------------------------
drop function if exists public.agency_rank_source(uuid);

CREATE OR REPLACE FUNCTION public.agency_rank_source(p_viewer uuid)
 RETURNS TABLE(agency_id uuid, user_id uuid, name text, slug text, username text, logo_url text, cover_url text, public_bio text, country_code text, verification_status text, listing_enabled boolean, applications_open boolean, owner_user_id uuid, owner_username text, owner_name text, owner_avatar_url text, owner_is_online boolean, active_creators integer, recent_creators integer, online_creators integer, team_size integer, minutes_all bigint, calls_all integer, coins_all bigint, minutes_30d bigint, calls_30d integer, coins_30d bigint, conditions text[], conditions_met integer, power_score integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with as_of as (
    select now() as ts
  ),
  base as (
    select a.id as agency_id,
           a.agency_user_id as user_id,
           a.name,
           a.slug,
           a.logo_url,
           a.cover_url,
           a.public_bio,
           a.country_code,
           a.verification_status::text as verification_status,
           coalesce(a.listing_enabled, true) as listing_enabled,
           coalesce(a.applications_open, true) as applications_open,
           pr.username,
           a.owner_user_id as fallback_owner_id
      from public.agencies a
      join public.profiles pr on pr.id = a.agency_user_id
     where a.status = 'active'
       and coalesce(a.listing_enabled, true)
       and a.agency_user_id is not null
       and pr.discoverable
       and exists (
         select 1 from public.profiles_private pp
          where pp.user_id = a.agency_user_id
            and pp.status = 'active'
       )
       and (
         p_viewer is null
         or not exists (
           select 1 from public.blocks b
            where (b.blocker_id = p_viewer and b.blocked_id = a.agency_user_id)
               or (b.blocker_id = a.agency_user_id and b.blocked_id = p_viewer)
         )
       )
  ),
  people as (
    select cm.agency_id, cm.creator_user_id as member_id
      from public.agency_creator_memberships cm
     where cm.creator_status = 'active'
    union
    select m.agency_id, m.user_id as member_id
      from public.agency_members m
     where m.status = 'active'
  ),
  creators as (
    select cm.agency_id,
           count(*)::int as active_creators,
           count(*) filter (where up.last_seen_at > x.ts - interval '30 days')::int as recent_creators,
           count(*) filter (where up.last_seen_at > x.ts - interval '2 minutes')::int as online_creators
      from public.agency_creator_memberships cm
      cross join as_of x
      left join public.user_presence up on up.user_id = cm.creator_user_id
     where cm.creator_status = 'active'
     group by cm.agency_id
  ),
  team as (
    select m.agency_id, count(*)::int as team_size
      from public.agency_members m
     where m.status = 'active'
     group by m.agency_id
  ),
  call_agg as (
    select p.agency_id,
           (coalesce(sum(c.billed_seconds) filter (where coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_all,
           count(*) filter (where c.status = 'ended')::int as calls_all,
           (coalesce(sum(c.billed_seconds) filter (where c.ended_at >= x.ts - interval '30 days' and coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_30d,
           count(*) filter (where c.status = 'ended' and c.ended_at >= x.ts - interval '30 days')::int as calls_30d
      from people p
      join public.calls c on c.callee_id = p.member_id
      cross join as_of x
     group by p.agency_id
  ),
  earn_agg as (
    select p.agency_id,
           coalesce(sum(el.gross_coins), 0)::bigint as coins_all,
           coalesce(sum(el.gross_coins) filter (where el.created_at >= x.ts - interval '30 days'), 0)::bigint as coins_30d
      from people p
      join public.earnings_ledger el on el.user_id = p.member_id
      cross join as_of x
     where el.status in ('pending', 'available', 'paid')
     group by p.agency_id
  ),
  owner_pick as (
    select distinct on (m.agency_id) m.agency_id, m.user_id as owner_user_id
      from public.agency_members m
     where m.status = 'active'
       and m.agency_role::text = 'owner'
     order by m.agency_id, m.joined_at nulls last, m.created_at nulls last, m.id
  ),
  owner_eff as (
    select b.agency_id,
           coalesce(op.owner_user_id, b.fallback_owner_id) as owner_user_id
      from base b
      left join owner_pick op on op.agency_id = b.agency_id
  ),
  owner_info as (
    select oe.agency_id,
           oe.owner_user_id,
           pr.username as owner_username,
           nullif(btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, '')), '') as owner_name,
           pr.avatar_url as owner_avatar_url,
           coalesce(up.last_seen_at > x.ts - interval '2 minutes', false) as owner_is_online
      from owner_eff oe
      cross join as_of x
      left join public.profiles pr on pr.id = oe.owner_user_id
      left join public.user_presence up on up.user_id = oe.owner_user_id
  ),
  merged as (
    select b.agency_id, b.user_id, b.name, b.slug, b.username, b.logo_url, b.cover_url,
           b.public_bio, b.country_code, b.verification_status, b.listing_enabled, b.applications_open,
           oi.owner_user_id, oi.owner_username, oi.owner_name, oi.owner_avatar_url, oi.owner_is_online,
           coalesce(cr.active_creators, 0) as active_creators,
           coalesce(cr.recent_creators, 0) as recent_creators,
           coalesce(cr.online_creators, 0) as online_creators,
           coalesce(tm.team_size, 0) as team_size,
           coalesce(ca.minutes_all, 0) as minutes_all,
           coalesce(ca.calls_all, 0) as calls_all,
           coalesce(ca.minutes_30d, 0) as minutes_30d,
           coalesce(ca.calls_30d, 0) as calls_30d,
           coalesce(ea.coins_all, 0) as coins_all,
           coalesce(ea.coins_30d, 0) as coins_30d
      from base b
      left join owner_info oi on oi.agency_id = b.agency_id
      left join creators cr on cr.agency_id = b.agency_id
      left join team tm on tm.agency_id = b.agency_id
      left join call_agg ca on ca.agency_id = b.agency_id
      left join earn_agg ea on ea.agency_id = b.agency_id
  ),
  flagged as (
    select m.*,
           public.agency_conditions(
             m.verification_status = 'verified',
             m.applications_open,
             m.team_size,
             m.active_creators,
             m.minutes_all,
             m.coins_all,
             (m.minutes_30d > 0 or m.coins_30d > 0)
           ) as conditions
      from merged m
  )
  select f.agency_id, f.user_id, f.name, f.slug, f.username, f.logo_url, f.cover_url,
         f.public_bio, f.country_code, f.verification_status, f.listing_enabled, f.applications_open,
         f.owner_user_id, f.owner_username, f.owner_name, f.owner_avatar_url, f.owner_is_online,
         f.active_creators, f.recent_creators, f.online_creators, f.team_size,
         f.minutes_all, f.calls_all, f.coins_all, f.minutes_30d, f.calls_30d, f.coins_30d,
         f.conditions, coalesce(cardinality(f.conditions), 0) as conditions_met,
         coalesce((public.agency_power_breakdown(f.agency_id) ->> 'score')::int, 0) as power_score
    from flagged f;
$function$;

revoke all on function public.agency_rank_source(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Liderlik tablosu: varsayilan siralama guc puani
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_leaderboard(p_country_codes text[] DEFAULT NULL::text[], p_search text DEFAULT NULL::text, p_limit integer DEFAULT 30, p_offset integer DEFAULT 0, p_min_creators integer DEFAULT 0, p_min_team integer DEFAULT 0, p_recent_only boolean DEFAULT false, p_sort text DEFAULT 'score'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_countries text[] := (
    select nullif(array_agg(distinct upper(btrim(c))), '{}'::text[])
      from unnest(coalesce(p_country_codes, '{}'::text[])) as c
     where btrim(c) <> ''
  );
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_min_creators integer := greatest(coalesce(p_min_creators, 0), 0);
  v_min_team integer := greatest(coalesce(p_min_team, 0), 0);
  v_recent_only boolean := coalesce(p_recent_only, false);
  v_sort text := case lower(btrim(coalesce(p_sort, '')))
                   when 'minutes' then 'minutes'
                   when 'coins' then 'coins'
                   else 'score'
                 end;
  v_as_of timestamptz := now();
  v_rows jsonb;
  v_total integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  with filtered as (
    select s.*
      from public.agency_rank_source(v_uid) s
     where (v_countries is null or s.country_code = any (v_countries))
       and (
         v_search is null
         or lower(s.name) like '%' || v_search || '%'
         or lower(s.slug) like '%' || v_search || '%'
         or lower(coalesce(s.username, '')) like '%' || v_search || '%'
       )
       and s.active_creators >= v_min_creators
       and s.team_size >= v_min_team
       and (not v_recent_only or s.minutes_30d > 0 or s.coins_30d > 0)
  ),
  counted as (select count(*)::integer as total from filtered),
  ordered as (
    select f.*,
           row_number() over (
             order by
               case when v_sort = 'score' then f.power_score end desc nulls last,
               case when v_sort = 'score' then f.conditions_met end desc nulls last,
               case when v_sort = 'coins' then f.coins_all end desc nulls last,
               case when v_sort = 'minutes' then f.minutes_all end desc nulls last,
               case when v_sort = 'score' then f.minutes_all end desc nulls last,
               case when v_sort = 'minutes' then f.coins_all end desc nulls last,
               case when v_sort = 'coins' then f.minutes_all end desc nulls last,
               case when v_sort = 'coins' then f.conditions_met end desc nulls last,
               case when v_sort = 'minutes' then f.conditions_met end desc nulls last,
               f.active_creators desc,
               f.team_size desc,
               lower(f.name) asc,
               f.agency_id asc
           ) as rank
      from filtered f
  ),
  page as (
    select * from ordered
     where rank > v_offset
     order by rank
     limit v_limit
  )
  select (select total from counted),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'rank', pg.rank,
                    'agency_id', pg.agency_id,
                    'user_id', pg.user_id,
                    'name', pg.name,
                    'slug', pg.slug,
                    'username', pg.username,
                    'logo_url', pg.logo_url,
                    'cover_url', pg.cover_url,
                    'public_bio', pg.public_bio,
                    'country_code', pg.country_code,
                    'verification_status', pg.verification_status,
                    'listing_enabled', pg.listing_enabled,
                    'applications_open', pg.applications_open,
                    'owner_user_id', pg.owner_user_id,
                    'owner_username', pg.owner_username,
                    'owner_name', pg.owner_name,
                    'owner_avatar_url', pg.owner_avatar_url,
                    'owner_is_online', pg.owner_is_online,
                    'active_creators', pg.active_creators,
                    'recent_creators', pg.recent_creators,
                    'online_creators', pg.online_creators,
                    'team_size', pg.team_size,
                    'minutes_all', pg.minutes_all,
                    'calls_all', pg.calls_all,
                    'coins_all', pg.coins_all,
                    'minutes_30d', pg.minutes_30d,
                    'calls_30d', pg.calls_30d,
                    'coins_30d', pg.coins_30d,
                    'conditions', to_jsonb(pg.conditions),
                    'conditions_met', pg.conditions_met,
                    'conditions_total', 6,
                    'power_score', pg.power_score
                  ) order by pg.rank)
             from page pg
         ), '[]'::jsonb)
    into v_total, v_rows;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'sort', v_sort,
    'as_of', to_char(v_as_of at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 6) Ajans vitrini: guc puani ve kirilimi
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_public_profile(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_as_of timestamptz := now();
  v_agency public.agencies;
  v_owner_id uuid;
  v_owner_effective uuid;
  v_member_role text;
  v_is_owner_profile boolean := false;
  v_is_member_profile boolean := false;
  v_is_member boolean := false;
  v_can_manage boolean := false;
  v_pending boolean := false;
  v_pending_id uuid;
  v_self boolean := false;
  v_in_agency boolean := false;
  v_show_team boolean;
  v_show_rates boolean;
  v_show_volume boolean;
  v_roster jsonb;
  v_staff jsonb;
  v_owner jsonb;
  v_volume jsonb;
  v_lifetime jsonb;
  v_conditions text[];
  v_conditions_met integer := 0;
  v_power jsonb;
  v_power_score integer := 0;
  v_rank integer;
  v_rank_total integer;
  v_minutes_all bigint := 0;
  v_calls_all integer := 0;
  v_minutes_30d bigint := 0;
  v_calls_30d integer := 0;
  v_coins_all bigint := 0;
  v_coins_30d bigint := 0;
  v_active_creators integer := 0;
  v_recent_creators integer := 0;
  v_online_creators integer := 0;
  v_team_size integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    return null;
  end if;

  -- Ajansı kimlik hesabından, aktif üyelikten veya aktif temsilcilikten çöz.
  -- Kimlik eşleşmesi önceliklidir; ardından rol yetkisi ve ajans kimliği gelir.
  select a.* into v_agency
    from public.agencies a
   where a.status = 'active'
     and (
       a.agency_user_id = p_user_id
       or exists (
         select 1
           from public.agency_members m
          where m.agency_id = a.id
            and m.user_id = p_user_id
            and m.status = 'active'
       )
       or exists (
         select 1
           from public.agency_representatives r
          where r.agency_id = a.id
            and r.user_id = p_user_id
            and r.status = 'active'
       )
     )
     and (
       a.agency_user_id is null
       or exists (
         select 1
           from public.profiles pr
           join public.profiles_private pp on pp.user_id = pr.id
          where pr.id = a.agency_user_id
            and pr.discoverable
            and pp.status = 'active'
       )
     )
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p_user_id)
           or (b.blocker_id = p_user_id and b.blocked_id = v_uid)
           or (
             a.agency_user_id is not null
             and (
               (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
               or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
             )
           )
     )
   order by
     (a.agency_user_id = p_user_id) desc nulls last,
     coalesce((
       select min(case m.agency_role::text
                    when 'owner' then 1
                    when 'admin' then 2
                    when 'manager' then 3
                    when 'representative' then 4
                    when 'finance' then 5
                    when 'viewer' then 6
                    else 9
                  end)
         from public.agency_members m
        where m.agency_id = a.id
          and m.user_id = p_user_id
          and m.status = 'active'
     ), 7) asc,
     a.id
   limit 1;

  if v_agency.id is null then
    return null;
  end if;

  v_show_team := coalesce(v_agency.show_team, true);
  v_show_rates := coalesce(v_agency.show_rates, true);
  v_show_volume := coalesce(v_agency.show_volume, true);
  v_self := coalesce(v_agency.agency_user_id = v_uid, false);

  -- Profilin bu ajansla ilişkisi: aktif ekip üyeliği (her rol) ya da aktif
  -- temsilcilik. Kimlik hesabı ayrı yoldan çözülür; üyeliği yoksa rolü null.
  select m.agency_role::text into v_member_role
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = p_user_id
     and m.status = 'active'
   limit 1;

  if v_member_role is null then
    select 'representative' into v_member_role
      from public.agency_representatives r
     where r.agency_id = v_agency.id
       and r.user_id = p_user_id
       and r.status = 'active'
     limit 1;
  end if;

  v_is_member_profile := v_member_role is not null;
  v_is_owner_profile := coalesce(v_member_role = 'owner', false);

  select m.user_id into v_owner_id
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active'
     and m.agency_role::text = 'owner'
   order by m.joined_at nulls last, m.created_at nulls last, m.id
   limit 1;

  v_owner_effective := coalesce(v_owner_id, v_agency.owner_user_id, v_agency.agency_user_id);

  select count(*) > 0 into v_is_member
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active';

  -- Vitrindeki "ismi düzenle" girişi yalnızca ajans sahibi/yöneticisi için çizilir.
  select count(*) > 0 into v_can_manage
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active'
     and m.agency_role::text in ('owner', 'admin');

  select jr.id into v_pending_id
    from public.agency_join_requests jr
   where jr.agency_id = v_agency.id
     and jr.user_id = v_uid
     and jr.status = 'pending'
   order by jr.created_at desc
   limit 1;
  v_pending := v_pending_id is not null;

  -- İzleyici herhangi bir ajansta çalışan/üretici/temsilci olarak bağlı mı?
  -- Bağlı kişi başka bir ajansa katılım isteği gönderemez; ajanstan çıkınca
  -- (üyelik active/terminated olunca) bu bayrak kalkar ve başvuru açılır.
  v_in_agency :=
    exists (
      select 1 from public.agency_members m
       where m.user_id = v_uid
         and m.status = 'active'
    )
    or exists (
      select 1 from public.agency_creator_memberships cm
       where cm.creator_user_id = v_uid
         and cm.creator_status in ('active', 'paused')
    )
    or exists (
      select 1 from public.agency_representatives r
       where r.user_id = v_uid
         and r.status = 'active'
    );

  -- Kişiler kümesi: aktif ekip ∪ aktif yaratıcı kayıtları (tekil).
  -- Tüm zamanlar sıfırlanmaz; ajansın başlangıcından bu yana birikir.
  -- Yalnızca dakika / görüşme / brüt coin cirosu okunur; net kazanç,
  -- komisyon, bakiye ve ödeme bilgisi hiç okunmaz.
  with people as (
    select m.user_id
      from public.agency_members m
     where m.agency_id = v_agency.id
       and m.status = 'active'
    union
    select cm.creator_user_id
      from public.agency_creator_memberships cm
     where cm.agency_id = v_agency.id
       and cm.creator_status = 'active'
  ),
  ca as (
    select (coalesce(sum(c.billed_seconds) filter (where coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_all,
           count(*) filter (where c.status = 'ended')::int as calls_all,
           (coalesce(sum(c.billed_seconds) filter (where c.ended_at >= v_as_of - interval '30 days' and coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_30d,
           count(*) filter (where c.status = 'ended' and c.ended_at >= v_as_of - interval '30 days')::int as calls_30d
      from public.calls c
     where c.callee_id in (select user_id from people)
  ),
  ea as (
    select coalesce(sum(el.gross_coins), 0)::bigint as coins_all,
           coalesce(sum(el.gross_coins) filter (where el.created_at >= v_as_of - interval '30 days'), 0)::bigint as coins_30d
      from public.earnings_ledger el
     where el.user_id in (select user_id from people)
       and el.status in ('pending', 'available', 'paid')
  )
  select ca.minutes_all, ca.calls_all, ca.minutes_30d, ca.calls_30d, ea.coins_all, ea.coins_30d
    into v_minutes_all, v_calls_all, v_minutes_30d, v_calls_30d, v_coins_all, v_coins_30d
    from ca cross join ea;

  select count(*)::int into v_active_creators
    from public.agency_creator_memberships cm
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active';

  select count(*)::int into v_recent_creators
    from public.agency_creator_memberships cm
    join public.user_presence up on up.user_id = cm.creator_user_id
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active'
     and up.last_seen_at > v_as_of - interval '30 days';

  select count(*)::int into v_online_creators
    from public.agency_creator_memberships cm
    join public.user_presence up on up.user_id = cm.creator_user_id
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active'
     and up.last_seen_at > v_as_of - interval '2 minutes';

  select count(*)::int into v_team_size
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active';

  v_conditions := public.agency_conditions(
    v_agency.verification_status::text = 'verified',
    coalesce(v_agency.applications_open, true),
    v_team_size,
    v_active_creators,
    v_minutes_all,
    v_coins_all,
    (v_minutes_30d > 0 or v_coins_30d > 0)
  );
  v_conditions_met := coalesce(cardinality(v_conditions), 0);

  v_power := public.agency_power_breakdown(v_agency.id);
  v_power_score := coalesce((v_power ->> 'score')::int, 0);

  if v_show_volume then
    v_volume := jsonb_build_object(
      'minutes_30d', v_minutes_30d,
      'calls_30d', v_calls_30d,
      'coins_30d', v_coins_30d
    );
    v_lifetime := jsonb_build_object(
      'minutes_all', v_minutes_all,
      'calls_all', v_calls_all,
      'coins_all', v_coins_all
    );
  else
    v_volume := null;
    v_lifetime := null;
  end if;

  -- Varsayılan (score) sıralamadaki yer; listelenmeyen ajanslarda null.
  select r.rk, r.rt
    into v_rank, v_rank_total
    from (
      select s.agency_id,
             row_number() over (
               order by s.power_score desc,
                        s.conditions_met desc,
                        s.minutes_all desc,
                        s.coins_all desc,
                        s.active_creators desc,
                        s.team_size desc,
                        lower(s.name) asc,
                        s.agency_id asc
             ) as rk,
             count(*) over () as rt
        from public.agency_rank_source(v_uid) s
    ) r
   where r.agency_id = v_agency.id;

  -- Sahip kartı (ekip listesi kapalı olsa da ajansın sahibi görünür).
  select jsonb_build_object(
           'user_id', p.id,
           'username', p.username,
           'display_name', nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
           'avatar_url', p.avatar_url,
           'is_online', coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false),
           'price_per_minute', case when v_show_rates then p.price_per_minute else null::smallint end,
           'minutes_all', case when v_show_volume then coalesce((
                  select (sum(cc.billed_seconds) / 60)::bigint
                    from public.calls cc
                   where cc.callee_id = p.id
                     and coalesce(cc.billed_seconds, 0) > 0
                ), 0) else null end,
           'coins_all', case when v_show_volume then coalesce((
                  select sum(el.gross_coins)::bigint
                    from public.earnings_ledger el
                   where el.user_id = p.id
                     and el.status in ('pending', 'available', 'paid')
                ), 0) else null end
         )
    into v_owner
    from public.profiles p
    left join public.user_presence up on up.user_id = p.id
   where p.id = v_owner_effective;

  if v_show_team then
    -- Ekip (staff): agency_members aktif üyeleri; sahip en başta.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', s.id,
             'role', s.role,
             'username', s.username,
             'display_name', s.display_name,
             'avatar_url', s.avatar_url,
             'is_online', s.is_online,
             'price_per_minute', s.price_per_minute,
             'minutes_30d', s.minutes_30d,
             'calls_30d', s.calls_30d,
             'coins_30d', s.coins_30d,
             'minutes_all', s.minutes_all,
             'calls_all', s.calls_all,
             'coins_all', s.coins_all,
             'joined_at', s.joined_at
           ) order by s.role_prio, s.is_online desc, s.seen_at desc nulls last, s.username), '[]'::jsonb)
      into v_staff
      from (
        select m.user_id,
               m.agency_role::text as role,
               case m.agency_role::text
                 when 'owner' then 0
                 when 'admin' then 1
                 else 2
               end as role_prio,
               p.id,
               p.username,
               nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), '') as display_name,
               p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_all,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                    ), 0) else null end as calls_all,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_all,
               to_char(coalesce(m.joined_at, m.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as joined_at
          from public.agency_members m
          join public.profiles p on p.id = m.user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where m.agency_id = v_agency.id
           and m.status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by role_prio, is_online desc, seen_at desc nulls last, p.username
         limit 24
      ) s;

    -- Yaratıcılar: aktif yaratıcı kayıtları; tüm zamanlar alanları eklendi.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', c.id,
             'username', c.username,
             'display_name', c.first_name,
             'avatar_url', c.avatar_url,
             'is_online', c.is_online,
             'price_per_minute', c.price_per_minute,
             'minutes_30d', c.minutes_30d,
             'calls_30d', c.calls_30d,
             'coins_30d', c.coins_30d,
             'minutes_all', c.minutes_all,
             'calls_all', c.calls_all,
             'coins_all', c.coins_all
           ) order by c.is_online desc, c.seen_at desc nulls last), '[]'::jsonb)
      into v_roster
      from (
        select p.id, p.username, p.first_name, p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_all,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                    ), 0) else null end as calls_all,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_all
          from public.agency_creator_memberships cm
          join public.profiles p on p.id = cm.creator_user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by up.last_seen_at desc nulls last
         limit 24
      ) c;
  else
    v_staff := null;
    v_roster := null;
  end if;

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_user_id', v_agency.agency_user_id,
    'owner_user_id', v_owner_effective,
    'is_owner_profile', v_is_owner_profile,
    'is_member_profile', v_is_member_profile,
    'member_role', v_member_role,
    'name', v_agency.name,
    'slug', v_agency.slug,
    'username', (select pr.username from public.profiles pr where pr.id = v_agency.agency_user_id),
    'logo_url', v_agency.logo_url,
    'cover_url', v_agency.cover_url,
    'public_bio', nullif(btrim(coalesce(nullif(btrim(coalesce(v_agency.public_bio, '')), ''),
                                        coalesce(v_agency.description, ''), '')), ''),
    'website_url', v_agency.website_url,
    'country_code', v_agency.country_code,
    'agency_level', v_agency.agency_level,
    'verification_status', v_agency.verification_status::text,
    'listing_enabled', coalesce(v_agency.listing_enabled, true),
    'applications_open', coalesce(v_agency.applications_open, true),
    'rank', v_rank,
    'rank_total', v_rank_total,
    'power_score', v_power_score,
    'conditions', to_jsonb(v_conditions),
    'conditions_met', v_conditions_met,
    'conditions_total', 6,
    'visibility', jsonb_build_object(
      'show_team', v_show_team,
      'show_rates', v_show_rates,
      'show_volume', v_show_volume
    ),
    'highlights', coalesce(v_agency.highlights, '[]'::jsonb),
    'owner', v_owner,
    'metrics', jsonb_build_object(
      'active_creators', v_active_creators,
      'recent_creators', v_recent_creators,
      'online_creators', v_online_creators,
      'team_size', v_team_size
    ),
    'volume', v_volume,
    'lifetime', v_lifetime,
    'power', case when v_show_volume then v_power else null end,
    'viewer', jsonb_build_object(
      'is_member', v_is_member,
      'is_self', v_self,
      'can_manage', v_can_manage,
      'has_pending_request', v_pending,
      'pending_request_id', v_pending_id,
      'in_agency', v_in_agency,
      'can_apply', (
        not v_self
        and not v_is_member
        and not v_in_agency
        -- Bekleyen başvurusu olan yeniden başvurmaz: agency_join_apply onu
        -- join_request_pending ile reddediyor, payload da aynı şeyi söylemeli.
        and not v_pending
        and coalesce(v_agency.applications_open, true)
        and public.account_is_person(v_uid)
      )
    ),
    'staff', v_staff,
    'creators', v_roster
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 7) Ajans paneli: guc puani kirilimi
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_dashboard(p_agency_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_member public.agency_members;
  v_agency public.agencies;
  v_plan public.commission_plans;
  v_referrals integer;
  v_registered integer;
  v_qualified integer;
  v_active_users integer;
  v_reps integer;
  v_creators integer;
  v_pending_invites integer;
  v_creator_revenue bigint;
  v_monthly jsonb;
  v_countries jsonb;
  v_wallets jsonb;
  v_ledger_totals jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  select * into v_agency from public.agencies where id = p_agency_id;
  select * into v_plan from public.commission_plans where id = v_agency.commission_plan_id;

  select count(*), count(*) filter (where e.event_type = 'registered'),
         count(*) filter (where e.status = 'qualified')
  into v_referrals, v_registered, v_qualified
  from public.agency_referral_events e
  where e.agency_id = p_agency_id
    and e.event_type <> 'manual';

  select count(*) into v_active_users
  from public.agency_referral_attributions ar
  join public.profiles_private pp on pp.user_id = ar.referred_user_id
  where ar.agency_id = p_agency_id
    and ar.attribution_status = 'active'
    and pp.status = 'active';

  select count(*) into v_reps
  from public.agency_representatives where agency_id = p_agency_id and status = 'active';

  select count(*) into v_creators
  from public.agency_creator_memberships
  where agency_id = p_agency_id and creator_status = 'active';

  select count(*) into v_pending_invites
  from public.agency_creator_memberships
  where agency_id = p_agency_id and creator_status = 'invited';

  select coalesce(sum(commission_amount_minor) filter (where currency_code = 'USD'), 0)
  into v_creator_revenue
  from public.agency_commission_ledger
  where agency_id = p_agency_id and commission_type = 'creator_revenue';

  select coalesce(jsonb_agg(jsonb_build_object(
    'month', to_char(m.month, 'YYYY-MM'),
    'referrals', coalesce(r.cnt, 0),
    'qualified', coalesce(q.cnt, 0)
  ) order by m.month), '[]'::jsonb)
  into v_monthly
  from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m(month)
  left join (
    select date_trunc('month', attributed_at) as month, count(*) as cnt
    from public.agency_referral_attributions
    where agency_id = p_agency_id and attributed_at >= date_trunc('month', now()) - interval '5 months'
    group by 1
  ) r on r.month = m.month
  left join (
    select date_trunc('month', qualified_at) as month, count(*) as cnt
    from public.agency_referral_events
    where agency_id = p_agency_id and status = 'qualified' and qualified_at is not null
    group by 1
  ) q on q.month = m.month;

  select coalesce(jsonb_agg(jsonb_build_object(
    'country_code', c.country_code,
    'referrals', c.referrals,
    'qualified', c.qualified
  ) order by c.referrals desc), '[]'::jsonb)
  into v_countries
  from (
    select coalesce(p.country_code, 'XX') as country_code,
           count(*) as referrals,
           count(*) filter (where exists (
             select 1 from public.agency_referral_events e
             where e.attribution_id = ar.id and e.status = 'qualified'
           )) as qualified
    from public.agency_referral_attributions ar
    join public.profiles p on p.id = ar.referred_user_id
    where ar.agency_id = p_agency_id
    group by 1
    order by 2 desc
    limit 12
  ) c;

  select coalesce(jsonb_agg(jsonb_build_object(
    'currency_code', l.currency_code,
    'pending_minor', coalesce(l.pending, 0),
    'available_minor', coalesce(l.available, 0),
    'on_hold_minor', coalesce(l.on_hold, 0),
    'paid_minor', coalesce(l.paid, 0)
  )), '[]'::jsonb)
  into v_ledger_totals
  from (
    select currency_code,
      sum(commission_amount_minor) filter (where ledger_status in ('pending','approved')) as pending,
      sum(commission_amount_minor) filter (where ledger_status = 'available') as available,
      sum(commission_amount_minor) filter (where ledger_status = 'on_hold') as on_hold,
      0::bigint as paid
    from public.agency_commission_ledger
    where agency_id = p_agency_id
    group by currency_code
  ) l;

  v_wallets := public.agency_wallet_refresh_all(p_agency_id);

  return jsonb_build_object(
    'agency', jsonb_build_object(
      'id', v_agency.id,
      'name', v_agency.name,
      'slug', v_agency.slug,
      'legal_name', v_agency.legal_name,
      'country_code', v_agency.country_code,
      'operating_countries', to_jsonb(v_agency.operating_countries),
      'status', v_agency.status,
      'verification_status', v_agency.verification_status,
      'agency_level', v_agency.agency_level,
      'logo_url', v_agency.logo_url,
      'description', v_agency.description,
      'website_url', v_agency.website_url,
      'contact_email', v_agency.contact_email,
      'contact_phone', v_agency.contact_phone,
      'created_at', v_agency.created_at,
      'approved_at', v_agency.approved_at,
      'commission_plan', public.agency_public_plan(v_plan)
    ),
    'role', v_member.agency_role,
    'stats', jsonb_build_object(
      'referrals', v_referrals,
      'registered', v_registered,
      'qualified', v_qualified,
      'active_users', v_active_users,
      'active_representatives', v_reps,
      'active_creators', v_creators,
      'pending_creator_invites', v_pending_invites,
      'creator_commission_base_usd_minor', v_creator_revenue,
      'conversion_rate_bps', case when v_referrals > 0
        then round(v_qualified::numeric * 10000 / v_referrals)::integer else 0 end
    ),
    'wallets', v_wallets,
    'ledger_totals', v_ledger_totals,
    'monthly', v_monthly,
    'countries', v_countries,
    'power', public.agency_power_breakdown(p_agency_id)
  );
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270526000000', 'agency_power_member_insights')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
