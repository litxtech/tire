-- ---------------------------------------------------------------------------
-- Yönetici kullanıcı coin raporu.
--
-- Tek bir kullanıcının coin defterini (satın alma, bonus, harcama, iade,
-- görev/çerçeve/star/gönderi-hediye kazanımları ve yönetici düzeltmeleri)
-- kimlik bilgileri ve cüzdan özetiyle birlikte döndürür. Yalnızca okuma
-- yapar; hiçbir bakiyeyi veya defter satırını değiştirmez.
--
-- E-posta alanı `users.email.view` izni yoksa boş döner. Rapor, kullanıcı
-- detayını ve finans görünümünü görebilen rollerle sınırlıdır.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.admin_user_coin_report(
  p_user_id uuid,
  p_entry_type text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 500));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_entry_type public.coin_entry_type :=
    nullif(btrim(coalesce(p_entry_type, '')), '')::public.coin_entry_type;
  v_profile public.profiles;
  v_private public.profiles_private;
  v_email text;
  v_email_confirmed timestamptz;
  v_presence timestamptz;
  v_identity jsonb;
  v_wallet jsonb;
  v_summary jsonb;
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('users.view');
  perform public.admin_require('finance.view');

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;

  select * into v_private
  from public.profiles_private
  where user_id = p_user_id;

  begin
    select u.email, u.email_confirmed_at
      into v_email, v_email_confirmed
    from auth.users u
    where u.id = p_user_id;
  exception when others then
    v_email := null;
    v_email_confirmed := null;
  end;

  select last_seen_at into v_presence
  from public.user_presence
  where user_id = p_user_id;

  v_identity := jsonb_build_object(
    'user_id', v_profile.id,
    'username', v_profile.username,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'display_name', coalesce(
      nullif(btrim(concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
      v_profile.username
    ),
    'avatar_url', v_profile.avatar_url,
    'email', case when v_email_ok then v_email else null end,
    'email_confirmed_at', case when v_email_ok then v_email_confirmed else null end,
    'country_code', v_profile.country_code,
    'language', v_private.language,
    'birth_date', v_private.birth_date,
    'status', v_private.status,
    'role', v_private.role,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at,
    'last_seen_at', v_presence,
    'online', coalesce(v_presence >= now() - interval '5 minutes', false)
  );

  select jsonb_build_object(
    'purchased_coins', cw.purchased_coins,
    'bonus_coins', cw.bonus_coins,
    'spent_coins', cw.spent_coins,
    'total_coins', cw.purchased_coins + cw.bonus_coins,
    'updated_at', cw.updated_at
  )
  into v_wallet
  from public.coin_wallets cw
  where cw.user_id = p_user_id;

  v_wallet := coalesce(
    v_wallet,
    jsonb_build_object(
      'purchased_coins', 0,
      'bonus_coins', 0,
      'spent_coins', 0,
      'total_coins', 0,
      'updated_at', null
    )
  );

  select count(*)
    into v_total
  from public.coin_ledger cl
  where cl.user_id = p_user_id
    and (v_entry_type is null or cl.entry_type = v_entry_type)
    and (p_from is null or cl.created_at >= p_from)
    and (p_to is null or cl.created_at <= p_to);

  with filtered as (
    select cl.*
    from public.coin_ledger cl
    where cl.user_id = p_user_id
      and (v_entry_type is null or cl.entry_type = v_entry_type)
      and (p_from is null or cl.created_at >= p_from)
      and (p_to is null or cl.created_at <= p_to)
  ),
  totals as (
    select
      count(*) as ledger_count,
      coalesce(sum(delta) filter (where delta > 0), 0) as total_in,
      coalesce(-sum(delta) filter (where delta < 0), 0) as total_out
    from filtered
  ),
  by_type as (
    select
      entry_type::text as entry_type,
      count(*) as cnt,
      coalesce(sum(delta) filter (where delta > 0), 0) as inflow,
      coalesce(-sum(delta) filter (where delta < 0), 0) as outflow
    from filtered
    group by entry_type
  )
  select jsonb_build_object(
    'ledger_count', t.ledger_count,
    'total_in', t.total_in,
    'total_out', t.total_out,
    'net', t.total_in - t.total_out,
    'by_type', coalesce(
      (
        select jsonb_object_agg(
          b.entry_type,
          jsonb_build_object('count', b.cnt, 'in', b.inflow, 'out', b.outflow)
        )
        from by_type b
      ),
      '{}'::jsonb
    )
  )
  into v_summary
  from totals t;

  with filtered as (
    select cl.*
    from public.coin_ledger cl
    where cl.user_id = p_user_id
      and (v_entry_type is null or cl.entry_type = v_entry_type)
      and (p_from is null or cl.created_at >= p_from)
      and (p_to is null or cl.created_at <= p_to)
    order by cl.created_at desc, cl.id
    limit v_limit offset v_offset
  ),
  base as (
    select
      cl.*,
      cp.code as package_code,
      cp.name as package_name,
      p.amount_minor as payment_amount_minor,
      p.currency as payment_currency,
      p.provider as payment_provider,
      p.status as payment_status,
      p.paid_at as payment_paid_at,
      p.refunded_at as payment_refunded_at,
      (
        select coalesce(sum(pr.amount_minor), 0)
        from public.payment_refunds pr
        where pr.payment_id = p.id
      ) as payment_refunded_minor,
      c.id as call_id,
      c.status as call_status,
      c.duration_seconds as call_duration_seconds,
      cc.billed_seconds as call_billed_seconds,
      cc.charged_coins as call_charged_coins,
      tk.code as task_code,
      coalesce(
        nullif(btrim(tk.title ->> 'tr'), ''),
        nullif(btrim(tk.title ->> 'en'), ''),
        'Görev'
      ) as task_title,
      tr.coins as task_coins,
      tr.period_start as task_period_start,
      tr.period_end as task_period_end,
      tr.flagged as task_flagged,
      af.code as frame_code,
      af.rarity as frame_rarity,
      af.name ->> 'tr' as frame_name_tr,
      af.name ->> 'en' as frame_name_en,
      gt.gift_id,
      gc.name_tr as gift_name_tr,
      gc.name_en as gift_name_en,
      gc.rarity as gift_rarity,
      gt.quantity as gift_quantity,
      gt.post_id as gift_post_id,
      gt.call_id as gift_call_id,
      srt.reward_type as star_reward_type,
      sr.reward_rank as star_reward_rank,
      sc.title as star_contest_title,
      sc.starts_at as star_contest_starts_at,
      sc.ends_at as star_contest_ends_at,
      fa.details ->> 'reason' as adjustment_reason,
      fa.actor_id as adjustment_actor_id,
      aa.username as adjustment_actor_username,
      case
        when cc.id is not null then
          case when cc.caller_id = cl.user_id then cc.callee_id else cc.caller_id end
        when gt.id is not null then gt.recipient_id
        else null
      end as counterparty_id
    from filtered cl
    left join public.payments p on p.id = cl.payment_id
    left join public.coin_packages cp on cp.id = p.package_id
    left join public.call_charges cc on cc.id = cl.call_charge_id
    left join public.calls c on c.id = cc.call_id
    left join public.task_rewards tr on tr.id = cl.task_reward_id
    left join public.tasks tk on tk.id = tr.task_id
    left join public.avatar_frames af on af.id = cl.frame_id
    left join public.gift_transactions gt on gt.id = cl.gift_transaction_id
    left join public.gift_catalog gc on gc.id = gt.gift_id
    left join public.star_reward_transactions srt on srt.ledger_id = cl.id
    left join public.star_rewards sr on sr.id = srt.reward_id
    left join public.star_weekly_contests sc on sc.id = srt.contest_id
    left join lateral (
      select f.actor_id, f.details
      from public.finance_audit_log f
      where cl.entry_type = 'admin_adjustment'
        and f.target_user_id = cl.user_id
        and f.action = 'coin_wallet_adjusted'
        and f.created_at = cl.created_at
      order by f.id
      limit 1
    ) fa on true
    left join public.profiles aa on aa.id = fa.actor_id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'entry_type', b.entry_type,
        'coin_kind', b.coin_kind,
        'delta', b.delta,
        'balance_before', b.balance_before,
        'balance_after', b.balance_after,
        'status', b.status,
        'created_at', b.created_at,
        'payment_id', b.payment_id,
        'call_charge_id', b.call_charge_id,
        'task_reward_id', b.task_reward_id,
        'frame_id', b.frame_id,
        'gift_transaction_id', b.gift_transaction_id,
        'package_code', b.package_code,
        'package_name', b.package_name,
        'payment_amount_minor', b.payment_amount_minor,
        'payment_currency', b.payment_currency,
        'payment_provider', b.payment_provider,
        'payment_status', b.payment_status,
        'payment_paid_at', b.payment_paid_at,
        'payment_refunded_at', b.payment_refunded_at,
        'payment_refunded_minor', b.payment_refunded_minor
      ) || jsonb_build_object(
        'call_id', b.call_id,
        'call_status', b.call_status,
        'call_duration_seconds', b.call_duration_seconds,
        'call_billed_seconds', b.call_billed_seconds,
        'call_charged_coins', b.call_charged_coins,
        'task_code', b.task_code,
        'task_title', b.task_title,
        'task_coins', b.task_coins,
        'task_period_start', b.task_period_start,
        'task_period_end', b.task_period_end,
        'task_flagged', b.task_flagged,
        'frame_code', b.frame_code,
        'frame_rarity', b.frame_rarity,
        'frame_name_tr', b.frame_name_tr,
        'frame_name_en', b.frame_name_en,
        'gift_id', b.gift_id,
        'gift_name_tr', b.gift_name_tr,
        'gift_name_en', b.gift_name_en,
        'gift_rarity', b.gift_rarity,
        'gift_quantity', b.gift_quantity,
        'gift_post_id', b.gift_post_id,
        'gift_call_id', b.gift_call_id
      ) || jsonb_build_object(
        'star_reward_type', b.star_reward_type,
        'star_reward_rank', b.star_reward_rank,
        'star_contest_title', b.star_contest_title,
        'star_contest_starts_at', b.star_contest_starts_at,
        'star_contest_ends_at', b.star_contest_ends_at,
        'adjustment_reason', b.adjustment_reason,
        'adjustment_actor_id', b.adjustment_actor_id,
        'adjustment_actor_username', b.adjustment_actor_username,
        'counterparty_id', b.counterparty_id,
        'counterparty_username', cp.username,
        'counterparty_name', coalesce(
          nullif(btrim(concat_ws(' ', cp.first_name, cp.last_name)), ''),
          cp.username
        )
      )
      order by b.created_at desc, b.id
    ),
    '[]'::jsonb
  )
  into v_rows
  from base b
  left join public.profiles cp on cp.id = b.counterparty_id;

  return jsonb_build_object(
    'identity', v_identity,
    'wallet', v_wallet,
    'summary', v_summary,
    'filters', jsonb_build_object(
      'entry_type', v_entry_type,
      'from', p_from,
      'to', p_to
    ),
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$function$;

revoke all on function public.admin_user_coin_report(
  uuid, text, timestamptz, timestamptz, integer, integer
) from public;

grant execute on function public.admin_user_coin_report(
  uuid, text, timestamptz, timestamptz, integer, integer
) to authenticated;

insert into supabase_migrations.schema_migrations (version, name, statements)
values (
  '20270112120000',
  'admin_user_coin_report',
  array['select 1']
)
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
