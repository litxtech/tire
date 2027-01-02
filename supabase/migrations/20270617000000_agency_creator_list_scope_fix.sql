-- Ajans üretici listesi kapsam düzeltmesi.
--
-- 20270230210000_user_activity_stats.sql yeniden yazımında
-- `agency_creator_memberships_list` sorgusundan `where cm.agency_id = p_agency_id`
-- koşulu düşmüştü. Sonuç: RPC çağıran ajansın üyeleri doğru denetleniyor ama
-- liste TÜM ajansların üretici üyeliklerini döndürüyordu. Bu hem ajanslar arası
-- veri sızıntısıydı hem de "Tüm davetleri iptal et" düğmesini bozuyordu: başka
-- ajanslara ait bekleyen davet satırları da hedefe giriyor, ilk yabancı satırda
-- `agency_creator_update` yetki hatası verince toplu döngü yarıda kalıyordu
-- (yalnızca ekip daveti kaldırılıyor, yayıncı davetleri iptal edilmiyordu).
--
-- Çözüm: canlı tanımın aynısına kapsam filtresini geri ekle.

begin;

create or replace function public.agency_creator_memberships_list(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', cm.id,
    'creator_user_id', cm.creator_user_id,
    'username', p.username,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'creator_status', cm.creator_status,
    'contract_status', cm.contract_status,
    'exclusive', cm.exclusive,
    'commission_plan', public.agency_public_plan(cp),
    'effective_plan', public.agency_public_plan(
      public.agency_resolve_plan(cm.agency_id, null, cm.id, 'creator_revenue', null)
    ),
    'start_date', cm.start_date,
    'end_date', cm.end_date,
    'accepted_at', cm.accepted_at,
    'created_at', cm.created_at,
    'revenue_30d_usd_minor', coalesce((
      select sum(el.net_minor) from public.earnings_ledger el
      where el.user_id = cm.creator_user_id
        and el.created_at >= now() - interval '30 days'
        and el.created_at::date >= cm.start_date
        and (cm.end_date is null or el.created_at::date <= cm.end_date)
        and el.status in ('pending', 'available', 'paid')
    ), 0),
    'agency_commission_30d_minor', coalesce((
      select sum(l.commission_amount_minor) from public.agency_commission_ledger l
      where l.creator_user_id = cm.creator_user_id
        and l.agency_id = cm.agency_id
        and l.created_at >= now() - interval '30 days'
        and l.ledger_status <> 'rejected'
    ), 0),
    'commission_currency', (select l.currency_code from public.agency_commission_ledger l
      where l.creator_user_id = cm.creator_user_id and l.agency_id = cm.agency_id
      order by l.created_at desc limit 1),
    'gifts_30d_count', coalesce((
      select count(*) from public.gift_transactions g
      where g.recipient_id = cm.creator_user_id
        and g.status = 'sent'
        and g.created_at >= now() - interval '30 days'
        and g.created_at::date >= cm.start_date
        and (cm.end_date is null or g.created_at::date <= cm.end_date)
    ), 0),
    'gifts_30d_coins', coalesce((
      select sum(g.total_coins) from public.gift_transactions g
      where g.recipient_id = cm.creator_user_id
        and g.status = 'sent'
        and g.created_at >= now() - interval '30 days'
        and g.created_at::date >= cm.start_date
        and (cm.end_date is null or g.created_at::date <= cm.end_date)
    ), 0),
    'calls_30d', coalesce((
      select count(*) from public.calls c
      where c.callee_id = cm.creator_user_id
        and c.status = 'ended'
        and c.created_at >= now() - interval '30 days'
        and c.created_at::date >= cm.start_date
        and (cm.end_date is null or c.created_at::date <= cm.end_date)
    ), 0),
    'minutes_30d', coalesce((
      select sum(c.duration_seconds) / 60 from public.calls c
      where c.callee_id = cm.creator_user_id
        and c.status = 'ended'
        and c.created_at >= now() - interval '30 days'
        and c.created_at::date >= cm.start_date
        and (cm.end_date is null or c.created_at::date <= cm.end_date)
    ), 0),
    'stories_30d', coalesce((sn->>'stories_30d')::int, 0),
    'stories_all', coalesce((sn->>'stories_all')::int, 0),
    'lives_30d', coalesce((sn->>'lives_30d')::int, 0),
    'live_minutes_30d', coalesce((sn->>'live_minutes_30d')::bigint, 0),
    'live_minutes_all', coalesce((sn->>'live_minutes_all')::bigint, 0),
    'live_peak_viewers', coalesce((sn->>'live_peak_viewers')::int, 0),
    'last_active_at', (select up.last_seen_at from public.user_presence up where up.user_id = cm.creator_user_id)
  ) order by cm.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_creator_memberships cm
  join public.profiles p on p.id = cm.creator_user_id
  left join public.commission_plans cp on cp.id = cm.commission_plan_id
  cross join lateral (select public.user_activity_snapshot(cm.creator_user_id) as sn) act
  where cm.agency_id = p_agency_id;

  return v_rows;
end;
$$;

revoke all on function public.agency_creator_memberships_list(uuid) from public, anon;
grant execute on function public.agency_creator_memberships_list(uuid) to authenticated;

comment on function public.agency_creator_memberships_list(uuid) is
  'Ajansın üretici listesi; kazanç kırılımına ek olarak hikâye ve canlı yayın hacmini de taşır.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270617000000', 'agency_creator_list_scope_fix')
on conflict (version) do update set name = excluded.name;

commit;
