-- ---------------------------------------------------------------------------
-- Agency earnings summary
--
-- Tek çağrıda:
--   * Üyelerin (içerik üreticileri) tüm zamanlar / son 30 gün / bugünkü
--     brüt, platform komisyonu ve net toplamları (USD),
--   * Üye bazında brüt / platform komisyonu / net ve ajans komisyonu
--     (para birimi bazında toplam + pending/available/on_hold/paid),
--   * Temsilci bazında kazanılan komisyon ve aktivite.
--
-- Ajans komisyonu, earnings_ledger.net_minor'dan ayrıca tahakkuk eder;
-- üyenin cüzdanından düşülmez. Bu yüzden "net" alanları platform komisyonu
-- sonrası üye netidir, ajans payı ayrı gösterilir.
-- ---------------------------------------------------------------------------

create or replace function public.agency_earnings_summary(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_totals jsonb;
  v_creators jsonb;
  v_reps jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  -- -------------------------------------------------------------------------
  -- 1) Toplamlar (üyelerin earnings_ledger kayıtları, üyelik dönemleriyle
  --    sınırlı; aynı kayıt birden çok dönemle eşleşse bile bir kez sayılır)
  -- -------------------------------------------------------------------------
  with periods as (
    select cm.creator_user_id, cm.start_date, cm.end_date
    from public.agency_creator_memberships cm
    where cm.agency_id = p_agency_id
  ),
  earnings as (
    select distinct el.id, el.gross_minor, el.commission_minor, el.net_minor, el.created_at
    from public.earnings_ledger el
    where el.status in ('pending', 'available', 'paid')
      and exists (
        select 1
        from periods pr
        where pr.creator_user_id = el.user_id
          and el.created_at::date >= pr.start_date
          and (pr.end_date is null or el.created_at::date <= pr.end_date)
      )
  )
  select jsonb_build_object(
    'gross_all_time_minor', coalesce(sum(gross_minor), 0),
    'platform_commission_all_time_minor', coalesce(sum(
      coalesce(commission_minor, greatest(gross_minor - coalesce(net_minor, 0), 0))
    ), 0),
    'net_all_time_minor', coalesce(sum(coalesce(net_minor, 0)), 0),
    'gross_30d_minor', coalesce(sum(gross_minor) filter (
      where created_at >= now() - interval '30 days'
    ), 0),
    'platform_commission_30d_minor', coalesce(sum(
      coalesce(commission_minor, greatest(gross_minor - coalesce(net_minor, 0), 0))
    ) filter (where created_at >= now() - interval '30 days'), 0),
    'net_30d_minor', coalesce(sum(coalesce(net_minor, 0)) filter (
      where created_at >= now() - interval '30 days'
    ), 0),
    'gross_today_minor', coalesce(sum(gross_minor) filter (
      where created_at::date = current_date
    ), 0),
    'net_today_minor', coalesce(sum(coalesce(net_minor, 0)) filter (
      where created_at::date = current_date
    ), 0),
    'creator_count', (
      select count(*) from (
        select distinct cm.creator_user_id
        from public.agency_creator_memberships cm
        where cm.agency_id = p_agency_id
          and cm.creator_status in ('active', 'paused', 'terminated')
      ) c
    ),
    'active_creator_count', (
      select count(*)
      from public.agency_creator_memberships cm
      where cm.agency_id = p_agency_id and cm.creator_status = 'active'
    ),
    'representative_count', (
      select count(*)
      from public.agency_representatives r
      where r.agency_id = p_agency_id
    ),
    'agency_commission', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency_code', c.currency_code,
        'total_minor', c.total,
        'pending_minor', c.pending,
        'available_minor', c.available,
        'on_hold_minor', c.on_hold,
        'paid_minor', c.paid
      ) order by c.currency_code)
      from (
        select l.currency_code,
          sum(l.commission_amount_minor) as total,
          sum(l.commission_amount_minor) filter (
            where l.ledger_status in ('pending', 'approved')
          ) as pending,
          sum(l.commission_amount_minor) filter (
            where l.ledger_status = 'available'
          ) as available,
          sum(l.commission_amount_minor) filter (
            where l.ledger_status = 'on_hold'
          ) as on_hold,
          sum(l.commission_amount_minor) filter (
            where l.ledger_status = 'paid'
          ) as paid
        from public.agency_commission_ledger l
        where l.agency_id = p_agency_id
          and l.ledger_status <> 'rejected'
        group by l.currency_code
      ) c
    ), '[]'::jsonb),
    'agency_creator_commission', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency_code', c.currency_code,
        'total_minor', c.total,
        'pending_minor', c.pending,
        'available_minor', c.available,
        'on_hold_minor', c.on_hold,
        'paid_minor', c.paid
      ) order by c.currency_code)
      from (
        select l.currency_code,
          sum(l.commission_amount_minor) as total,
          sum(l.commission_amount_minor) filter (
            where l.ledger_status in ('pending', 'approved')
          ) as pending,
          sum(l.commission_amount_minor) filter (
            where l.ledger_status = 'available'
          ) as available,
          sum(l.commission_amount_minor) filter (
            where l.ledger_status = 'on_hold'
          ) as on_hold,
          sum(l.commission_amount_minor) filter (
            where l.ledger_status = 'paid'
          ) as paid
        from public.agency_commission_ledger l
        where l.agency_id = p_agency_id
          and l.commission_type = 'creator_revenue'
          and l.ledger_status <> 'rejected'
        group by l.currency_code
      ) c
    ), '[]'::jsonb)
  )
  into v_totals
  from earnings;

  -- -------------------------------------------------------------------------
  -- 2) Üye (içerik üreticisi) bazında kırılım. Bir üretici için tek satır:
  --    aktif/duraklatılmış üyelik önceliklidir, yoksa en yeni üyelik.
  -- -------------------------------------------------------------------------
  with periods as (
    select cm.creator_user_id, cm.start_date, cm.end_date
    from public.agency_creator_memberships cm
    where cm.agency_id = p_agency_id
  ),
  earnings as (
    select distinct el.id, el.user_id, el.gross_minor, el.commission_minor,
      el.net_minor, el.created_at
    from public.earnings_ledger el
    where el.status in ('pending', 'available', 'paid')
      and exists (
        select 1
        from periods pr
        where pr.creator_user_id = el.user_id
          and el.created_at::date >= pr.start_date
          and (pr.end_date is null or el.created_at::date <= pr.end_date)
      )
  ),
  agg as (
    select el.user_id,
      sum(el.gross_minor) as gross_total,
      sum(coalesce(el.commission_minor, greatest(el.gross_minor - coalesce(el.net_minor, 0), 0))) as platform_total,
      sum(coalesce(el.net_minor, 0)) as net_total,
      sum(el.gross_minor) filter (
        where el.created_at >= now() - interval '30 days'
      ) as gross_30d,
      sum(coalesce(el.net_minor, 0)) filter (
        where el.created_at >= now() - interval '30 days'
      ) as net_30d
    from earnings el
    group by el.user_id
  ),
  latest as (
    select distinct on (cm.creator_user_id)
      cm.creator_user_id,
      cm.id as membership_id,
      cm.creator_status,
      cm.contract_status,
      cm.exclusive,
      cm.start_date,
      cm.end_date
    from public.agency_creator_memberships cm
    where cm.agency_id = p_agency_id
      and cm.creator_status in ('active', 'paused', 'terminated')
    order by cm.creator_user_id,
      case when cm.creator_status in ('active', 'paused') then 0 else 1 end,
      cm.created_at desc
  )
  select coalesce(jsonb_agg(x.payload order by x.net_total desc nulls last, x.username), '[]'::jsonb)
  into v_creators
  from (
    select p.username,
      coalesce(a.net_total, 0) as net_total,
      jsonb_build_object(
        'membership_id', l.membership_id,
        'creator_user_id', l.creator_user_id,
        'username', p.username,
        'avatar_url', p.avatar_url,
        'country_code', p.country_code,
        'creator_status', l.creator_status,
        'contract_status', l.contract_status,
        'exclusive', l.exclusive,
        'start_date', l.start_date,
        'end_date', l.end_date,
        'last_active_at', (
          select up.last_seen_at from public.user_presence up
          where up.user_id = l.creator_user_id
        ),
        'plan_name', (
          select public.agency_public_plan(
            public.agency_resolve_plan(
              p_agency_id, null, l.membership_id, 'creator_revenue', null
            )
          ) ->> 'name'
        ),
        'gross_all_time_minor', coalesce(a.gross_total, 0),
        'platform_commission_all_time_minor', coalesce(a.platform_total, 0),
        'net_all_time_minor', coalesce(a.net_total, 0),
        'gross_30d_minor', coalesce(a.gross_30d, 0),
        'net_30d_minor', coalesce(a.net_30d, 0),
        'agency_commission', coalesce((
          select jsonb_agg(jsonb_build_object(
            'currency_code', c.currency_code,
            'total_minor', c.total,
            'pending_minor', c.pending,
            'available_minor', c.available,
            'on_hold_minor', c.on_hold,
            'paid_minor', c.paid
          ) order by c.currency_code)
          from (
            select l2.currency_code,
              sum(l2.commission_amount_minor) as total,
              sum(l2.commission_amount_minor) filter (
                where l2.ledger_status in ('pending', 'approved')
              ) as pending,
              sum(l2.commission_amount_minor) filter (
                where l2.ledger_status = 'available'
              ) as available,
              sum(l2.commission_amount_minor) filter (
                where l2.ledger_status = 'on_hold'
              ) as on_hold,
              sum(l2.commission_amount_minor) filter (
                where l2.ledger_status = 'paid'
              ) as paid
            from public.agency_commission_ledger l2
            where l2.agency_id = p_agency_id
              and l2.creator_user_id = l.creator_user_id
              and l2.commission_type = 'creator_revenue'
              and l2.ledger_status <> 'rejected'
            group by l2.currency_code
          ) c
        ), '[]'::jsonb)
      ) as payload
    from latest l
    join public.profiles p on p.id = l.creator_user_id
    left join agg a on a.user_id = l.creator_user_id
  ) x;

  -- -------------------------------------------------------------------------
  -- 3) Temsilci bazında kazanılan komisyon (acquisition + varsa diğerleri)
  -- -------------------------------------------------------------------------
  select coalesce(jsonb_agg(x.payload order by x.sort_total desc nulls last, x.username), '[]'::jsonb)
  into v_reps
  from (
    select p.username,
      coalesce((
        select sum(l.commission_amount_minor)
        from public.agency_commission_ledger l
        where l.agency_id = p_agency_id
          and l.representative_id = r.id
          and l.ledger_status <> 'rejected'
      ), 0) as sort_total,
      jsonb_build_object(
        'user_id', r.user_id,
        'username', p.username,
        'avatar_url', p.avatar_url,
        'representative_code', r.representative_code,
        'status', r.status,
        'attributions', (
          select count(*)
          from public.agency_referral_attributions ar
          where ar.representative_id = r.id
        ),
        'qualified', (
          select count(*)
          from public.agency_referral_events e
          where e.representative_id = r.id and e.status = 'qualified'
        ),
        'last_active_at', (
          select up.last_seen_at from public.user_presence up
          where up.user_id = r.user_id
        ),
        'commission', coalesce((
          select jsonb_agg(jsonb_build_object(
            'currency_code', c.currency_code,
            'total_minor', c.total,
            'pending_minor', c.pending,
            'available_minor', c.available,
            'on_hold_minor', c.on_hold,
            'paid_minor', c.paid
          ) order by c.currency_code)
          from (
            select l.currency_code,
              sum(l.commission_amount_minor) as total,
              sum(l.commission_amount_minor) filter (
                where l.ledger_status in ('pending', 'approved')
              ) as pending,
              sum(l.commission_amount_minor) filter (
                where l.ledger_status = 'available'
              ) as available,
              sum(l.commission_amount_minor) filter (
                where l.ledger_status = 'on_hold'
              ) as on_hold,
              sum(l.commission_amount_minor) filter (
                where l.ledger_status = 'paid'
              ) as paid
            from public.agency_commission_ledger l
            where l.agency_id = p_agency_id
              and l.representative_id = r.id
              and l.ledger_status <> 'rejected'
            group by l.currency_code
          ) c
        ), '[]'::jsonb)
      ) as payload
    from public.agency_representatives r
    join public.profiles p on p.id = r.user_id
    where r.agency_id = p_agency_id
  ) x;

  return jsonb_build_object(
    'role', v_member.agency_role,
    'totals', v_totals,
    'creators', v_creators,
    'representatives', v_reps
  );
end;
$$;

revoke all on function public.agency_earnings_summary(uuid) from public;
grant execute on function public.agency_earnings_summary(uuid) to authenticated;
