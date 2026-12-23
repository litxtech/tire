-- 1) mark_messages_delivered / mark_messages_read deadlock düzeltmesi.
-- İki RPC de aynı kullanıcı için sohbet açılışında eşzamanlı çağrılıyor;
-- önceden delivered önce message_receipts, read önce conversation_participants
-- satırını kilitliyordu (AB/BA deadlock -> 40P01 -> HTTP 500). Artık ikisi de
-- önce conversation_participants, sonra message_receipts güncelliyor.
create or replace function public.mark_messages_delivered(
  p_conversation_id uuid,
  p_up_to timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  update public.conversation_participants
  set last_delivered_at = greatest(coalesce(last_delivered_at, 'epoch'::timestamptz), p_up_to)
  where conversation_id = p_conversation_id and user_id = v_uid;

  update public.message_receipts rc
  set delivered_at = coalesce(rc.delivered_at, now())
  where rc.user_id = v_uid
    and rc.delivered_at is null
    and rc.message_id in (
      select m.id from public.messages m
      where m.conversation_id = p_conversation_id
        and m.sender_id <> v_uid
        and m.created_at <= p_up_to
    );

  return jsonb_build_object('ok', true);
end;
$$;

-- 2) task_earn_process_invite: invites.campaign_id -> referral_campaigns(id)
-- FK'sına bağlı; task_referral_attributions.campaign_id ise task_campaigns(id)
-- bekliyor. Uyumsuz değer yazılınca FK ihlali oluşup davet attribution/ödülü
-- hiç yazılamıyordu (günde ~108 uyarı). Artık campaign_id yalnızca
-- task_campaigns içinde karşılığı varsa yazılır, yoksa null kalır.
create or replace function public.task_earn_process_invite(
  p_invitee uuid,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.invites;
  v_onboarding boolean := false;
  v_eligible boolean := false;
  v_shared boolean := false;
  v_inv_task public.tasks;
  v_welcome_task public.tasks;
  v_inviter_result jsonb;
  v_invitee_result jsonb;
  v_attribution public.task_referral_attributions;
  v_rank integer;
  v_username text;
  v_coins_inviter integer := 0;
  v_coins_invitee integer := 0;
  v_status text;
begin
  if p_invitee is null then
    return jsonb_build_object('ok', false);
  end if;

  select * into v_invite from public.invites where invitee_id = p_invitee;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_invite');
  end if;

  select coalesce(pp.onboarding_completed, false)
  into v_onboarding
  from public.profiles_private pp
  where pp.user_id = p_invitee;

  v_rank := public.referral_status_rank(v_invite.status);
  v_shared := public.task_earn_shared_device(v_invite.inviter_id, p_invitee);

  v_eligible :=
    (v_rank >= 30 or (v_invite.verified_at is not null and coalesce(v_onboarding, false)))
    and coalesce(v_onboarding, false)
    and not v_invite.flagged
    and not v_invite.reward_hold
    and coalesce(v_invite.review_status, 'none') not in ('rejected', 'hold')
    and coalesce(v_invite.risk_score, 0) < 50
    and v_invite.status not in ('EXPIRED', 'REJECTED', 'SUSPICIOUS');

  v_status := case
    when v_invite.status in ('EXPIRED', 'REJECTED', 'SUSPICIOUS') then 'rejected'
    when v_eligible and (v_shared or v_invite.flagged) then 'verified'
    when v_eligible then 'active'
    when v_invite.verified_at is not null then 'verified'
    else 'registered'
  end;

  insert into public.task_referral_attributions (
    invitee_id, inviter_id, invite_id, campaign_id, referral_code,
    attribution_source, status, invitee_verified_at, risk_score, risk_flags
  )
  values (
    p_invitee, v_invite.inviter_id, v_invite.invitee_id,
    case
      when v_invite.campaign_id is not null
       and exists (select 1 from public.task_campaigns tc where tc.id = v_invite.campaign_id)
      then v_invite.campaign_id
      else null
    end,
    v_invite.code, v_invite.attribution_source, v_status,
    v_invite.verified_at,
    case when v_shared then 50 else coalesce(v_invite.risk_score, 0) end,
    case when v_shared then jsonb_build_object('shared_device', true) else '{}'::jsonb end
  )
  on conflict (invitee_id) do update
  set status = case
        when task_referral_attributions.status = 'rewarded' then 'rewarded'
        else excluded.status
      end,
      invitee_verified_at = coalesce(task_referral_attributions.invitee_verified_at, excluded.invitee_verified_at),
      risk_score = greatest(task_referral_attributions.risk_score, excluded.risk_score),
      risk_flags = task_referral_attributions.risk_flags || excluded.risk_flags,
      updated_at = now()
  returning * into v_attribution;

  if not v_eligible then
    return jsonb_build_object(
      'ok', true,
      'eligible', false,
      'status', v_status,
      'shared_device', v_shared
    );
  end if;

  select * into v_inv_task from public.tasks where code = 'earn_invite_friend';
  select * into v_welcome_task from public.tasks where code = 'earn_invite_welcome';
  if v_inv_task.id is null or v_welcome_task.id is null then
    return jsonb_build_object('ok', false, 'reason', 'tasks_missing');
  end if;

  v_inviter_result := public.task_earn_credit(
    v_invite.inviter_id, v_inv_task.id, null, 'inviter', p_invitee,
    'earn_invite_inviter:' || p_invitee::text, v_inv_task.reward_coins, p_force
  );
  v_invitee_result := public.task_earn_credit(
    p_invitee, v_welcome_task.id, null, 'invitee', v_invite.inviter_id,
    'earn_invite_invitee:' || p_invitee::text, v_welcome_task.reward_coins, p_force
  );

  if coalesce((v_inviter_result ->> 'credited')::boolean, false) then
    v_coins_inviter := coalesce((v_inviter_result ->> 'coins')::int, 0);
  end if;
  if coalesce((v_invitee_result ->> 'credited')::boolean, false) then
    v_coins_invitee := coalesce((v_invitee_result ->> 'coins')::int, 0);
  end if;

  update public.task_referral_attributions
  set status = case
        when coalesce((v_inviter_result ->> 'credited')::boolean, false)
          and coalesce((v_invitee_result ->> 'credited')::boolean, false) then 'rewarded'
        when coalesce((v_inviter_result ->> 'held')::boolean, false)
          or coalesce((v_invitee_result ->> 'held')::boolean, false) then 'verified'
        else status
      end,
      inviter_rewarded_at = case
        when coalesce((v_inviter_result ->> 'credited')::boolean, false) then now()
        else inviter_rewarded_at
      end,
      invitee_rewarded_at = case
        when coalesce((v_invitee_result ->> 'credited')::boolean, false) then now()
        else invitee_rewarded_at
      end,
      inviter_reward_coins = greatest(inviter_reward_coins, v_coins_inviter),
      invitee_reward_coins = greatest(invitee_reward_coins, v_coins_invitee),
      updated_at = now()
  where invitee_id = p_invitee;

  if v_shared then
    insert into public.task_fraud_flags (user_id, task_id, flag_type, severity, details)
    values (
      v_invite.inviter_id, v_inv_task.id, 'shared_device', 70,
      jsonb_build_object('invitee_id', p_invitee, 'invite_id', v_invite.invitee_id)
    );
  end if;

  if coalesce((v_inviter_result ->> 'credited')::boolean, false)
     or coalesce((v_invitee_result ->> 'credited')::boolean, false) then
    select username into v_username from public.profiles where id = p_invitee;

    if coalesce((v_inviter_result ->> 'credited')::boolean, false) then
      perform public.task_earn_notify(
        v_invite.inviter_id, 'invite_completed',
        'task_earn_invite_ok:' || p_invitee::text,
        jsonb_build_object(
          'task_id', v_inv_task.id,
          'invitee_id', p_invitee,
          'username', v_username,
          'coins', v_coins_inviter,
          'deep_link', '/tasks'
        )
      );
    end if;

    if coalesce((v_invitee_result ->> 'credited')::boolean, false) then
      perform public.task_earn_notify(
        p_invitee, 'invite_completed',
        'task_earn_welcome_ok:' || p_invitee::text,
        jsonb_build_object(
          'task_id', v_welcome_task.id,
          'coins', v_coins_invitee,
          'deep_link', '/tasks'
        )
      );
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'eligible', true,
    'status', (select status from public.task_referral_attributions where invitee_id = p_invitee),
    'inviter', v_inviter_result,
    'invitee', v_invitee_result,
    'shared_device', v_shared
  );
end;
$$;
