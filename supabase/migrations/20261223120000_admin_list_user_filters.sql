-- Mobil admin kullanıcı detayı: ödeme ve çekim listelerini kullanıcıya göre filtrele.
-- Eski imzalar kaldırılır; aksi halde varsayılan argümanlar PostgREST çağrılarını belirsizleştirir.
drop function if exists public.admin_list_payments(text, text, timestamptz, timestamptz, integer, integer);
drop function if exists public.admin_list_withdrawals(text, text, timestamptz, timestamptz, integer, integer);

create or replace function public.admin_list_payments(
  p_search text default null,
  p_status text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('finance.view');

  select count(*)
  into v_total
  from public.payments p
  join public.profiles pr on pr.id = p.user_id
  join auth.users u on u.id = p.user_id
  where (v_search is null
         or p.id::text ilike '%' || v_search || '%'
         or pr.username ilike '%' || v_search || '%'
         or p.provider_payment_id ilike '%' || v_search || '%'
         or (v_email_ok and u.email ilike '%' || v_search || '%'))
    and (p_user_id is null or p.user_id = p_user_id)
    and (nullif(p_status, '') is null or p.status = p_status::public.payment_status)
    and (p_from is null or p.created_at >= p_from)
    and (p_to is null or p.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      p.id, p.user_id, pr.username, case when v_email_ok then u.email else null end as email,
      p.package_id, pk.code as package_code,
      p.amount_minor, p.currency, p.base_coins, p.bonus_coins, p.total_coins,
      p.provider, p.status, p.provider_payment_id, p.failure_code,
      p.created_at, p.paid_at, p.refunded_at
    from public.payments p
    join public.profiles pr on pr.id = p.user_id
    join auth.users u on u.id = p.user_id
    left join public.coin_packages pk on pk.id = p.package_id
    where (v_search is null
           or p.id::text ilike '%' || v_search || '%'
           or pr.username ilike '%' || v_search || '%'
           or p.provider_payment_id ilike '%' || v_search || '%'
           or (v_email_ok and u.email ilike '%' || v_search || '%'))
      and (p_user_id is null or p.user_id = p_user_id)
      and (nullif(p_status, '') is null or p.status = p_status::public.payment_status)
      and (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at <= p_to)
    order by p.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_payments(text, text, timestamptz, timestamptz, integer, integer, uuid) from public;
grant execute on function public.admin_list_payments(text, text, timestamptz, timestamptz, integer, integer, uuid) to authenticated;

create or replace function public.admin_list_withdrawals(
  p_search text default null,
  p_status text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('withdrawals.view');

  select count(*)
  into v_total
  from public.withdrawal_requests w
  join public.profiles pr on pr.id = w.user_id
  join auth.users u on u.id = w.user_id
  where (v_search is null
         or w.id::text ilike '%' || v_search || '%'
         or pr.username ilike '%' || v_search || '%'
         or w.provider_reference ilike '%' || v_search || '%'
         or (v_email_ok and u.email ilike '%' || v_search || '%'))
    and (p_user_id is null or w.user_id = p_user_id)
    and (nullif(p_status, '') is null or w.status = p_status::public.withdrawal_status)
    and (p_from is null or w.requested_at >= p_from)
    and (p_to is null or w.requested_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.requested_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      w.id, w.user_id, pr.username, case when v_email_ok then u.email else null end as email,
      w.amount_minor, w.currency, w.status, w.payout_snapshot,
      w.provider, w.provider_reference, w.failure_reason,
      w.requested_at, w.resolved_at,
      kv.status as kyc_status
    from public.withdrawal_requests w
    join public.profiles pr on pr.id = w.user_id
    join auth.users u on u.id = w.user_id
    left join public.kyc_verifications kv on kv.user_id = w.user_id
    where (v_search is null
           or w.id::text ilike '%' || v_search || '%'
           or pr.username ilike '%' || v_search || '%'
           or w.provider_reference ilike '%' || v_search || '%'
           or (v_email_ok and u.email ilike '%' || v_search || '%'))
      and (p_user_id is null or w.user_id = p_user_id)
      and (nullif(p_status, '') is null or w.status = p_status::public.withdrawal_status)
      and (p_from is null or w.requested_at >= p_from)
      and (p_to is null or w.requested_at <= p_to)
    order by w.requested_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_withdrawals(text, text, timestamptz, timestamptz, integer, integer, uuid) from public;
grant execute on function public.admin_list_withdrawals(text, text, timestamptz, timestamptz, integer, integer, uuid) to authenticated;
