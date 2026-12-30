-- 20270518000000_referral_cash_rewards.sql
-- SIGO INVITE: davet ödülleri bonus coin yerine çekilebilir kazanç cüzdanına
-- (earnings_wallets.available_minor) USD olarak tanımlanır.
--
-- 1) Şema:
--    - referral_campaigns: registration/first_call/spending/final_bonus_reward_minor
--      (integer, USD sent, 0..100000). Eski *_coins kolonları geriye dönük uyum
--      için kalır (yeni kampanyada 0).
--    - referral_steps.reward_minor, referral_rewards.amount_minor (coins >= 0
--      olacak şekilde gevşetilir; coins > 0 veya amount_minor > 0 zorunlu),
--      invites.total_reward_minor.
-- 2) Davranış:
--    - referral_award: kampanya nakit alanı > 0 ise ödülü amount_minor ile yazar.
--    - referral_credit_reward: amount_minor > 0 ise coin basmaz; çekilebilir
--      bakiyeye ekler. Para hareketi admin_earnings_adjustments tablosuna
--      idempotency_key = 'referral_reward:<reward id>' ile yazılır (denetim izi).
--      Eski coin ödülleri (coins > 0) eski yoldan çalışmaya devam eder.
--    - referral_notify_cash: nakit ödül bildirimi/push'u ($ tutarıyla).
--    - admin_review_referral: reject + clawback artık nakit ödülleri de geri alır
--      (çekilebilir bakiye yetersizse insufficient_available_for_clawback).
--    - Tüm özet/panel/leaderboard/admin RPC'leri *_minor alanlarını da döner;
--      eski *_coins alanları korunur.
-- 3) Kampanyanın 5/10/30/10 cent olarak tanımlanıp tekrar açılması ve
--    yalnızca invite.screen + profile.invite bayraklarının açılması ayrı
--    migration'dadır (20270518000100).

begin;

-- -----------------------------------------------------------------------------
-- 1) Şema değişiklikleri
-- -----------------------------------------------------------------------------
alter table public.referral_campaigns
  add column if not exists registration_reward_minor integer not null default 0,
  add column if not exists first_call_reward_minor integer not null default 0,
  add column if not exists spending_reward_minor integer not null default 0,
  add column if not exists final_bonus_minor integer not null default 0;

alter table public.referral_campaigns drop constraint if exists referral_campaigns_registration_reward_minor_check;
alter table public.referral_campaigns add constraint referral_campaigns_registration_reward_minor_check
  check (registration_reward_minor >= 0 and registration_reward_minor <= 100000);

alter table public.referral_campaigns drop constraint if exists referral_campaigns_first_call_reward_minor_check;
alter table public.referral_campaigns add constraint referral_campaigns_first_call_reward_minor_check
  check (first_call_reward_minor >= 0 and first_call_reward_minor <= 100000);

alter table public.referral_campaigns drop constraint if exists referral_campaigns_spending_reward_minor_check;
alter table public.referral_campaigns add constraint referral_campaigns_spending_reward_minor_check
  check (spending_reward_minor >= 0 and spending_reward_minor <= 100000);

alter table public.referral_campaigns drop constraint if exists referral_campaigns_final_bonus_minor_check;
alter table public.referral_campaigns add constraint referral_campaigns_final_bonus_minor_check
  check (final_bonus_minor >= 0 and final_bonus_minor <= 100000);

alter table public.referral_steps
  add column if not exists reward_minor integer not null default 0;
alter table public.referral_steps drop constraint if exists referral_steps_reward_minor_check;
alter table public.referral_steps add constraint referral_steps_reward_minor_check
  check (reward_minor >= 0 and reward_minor <= 100000);

alter table public.referral_rewards
  add column if not exists amount_minor integer not null default 0;
alter table public.referral_rewards drop constraint if exists referral_rewards_coins_check;
alter table public.referral_rewards add constraint referral_rewards_coins_check
  check (coins >= 0);
alter table public.referral_rewards drop constraint if exists referral_rewards_amount_minor_check;
alter table public.referral_rewards add constraint referral_rewards_amount_minor_check
  check (amount_minor >= 0 and amount_minor <= 100000);
alter table public.referral_rewards drop constraint if exists referral_rewards_value_present;
alter table public.referral_rewards add constraint referral_rewards_value_present
  check (coins > 0 or amount_minor > 0);

alter table public.invites
  add column if not exists total_reward_minor integer not null default 0;
alter table public.invites drop constraint if exists invites_total_reward_minor_check;
alter table public.invites add constraint invites_total_reward_minor_check
  check (total_reward_minor >= 0);

-- -----------------------------------------------------------------------------
-- 2) Fonksiyonlar (canlı tanımlar üzerine nakit alanları eklenir)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referral_public_campaign(p_campaign referral_campaigns)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'id', p_campaign.id,
    'code', p_campaign.code,
    'name', p_campaign.name,
    'status', p_campaign.status,
    'starts_at', p_campaign.starts_at,
    'ends_at', p_campaign.ends_at,
    'expiration_days', p_campaign.expiration_days,
    'registration_reward_coins', p_campaign.registration_reward_coins,
    'first_call_reward_coins', p_campaign.first_call_reward_coins,
    'spending_reward_coins', p_campaign.spending_reward_coins,
    'final_bonus_coins', p_campaign.final_bonus_coins,
    'total_reward_coins',
      p_campaign.registration_reward_coins
      + p_campaign.first_call_reward_coins
      + p_campaign.spending_reward_coins
      + p_campaign.final_bonus_coins,
    'registration_reward_minor', p_campaign.registration_reward_minor,
    'first_call_reward_minor', p_campaign.first_call_reward_minor,
    'spending_reward_minor', p_campaign.spending_reward_minor,
    'final_bonus_minor', p_campaign.final_bonus_minor,
    'total_reward_minor',
      p_campaign.registration_reward_minor
      + p_campaign.first_call_reward_minor
      + p_campaign.spending_reward_minor
      + p_campaign.final_bonus_minor,
    'min_call_seconds', p_campaign.min_call_seconds,
    'min_spend_coins', p_campaign.min_spend_coins,
    'max_referral_age_days', p_campaign.max_referral_age_days,
    'eligible_countries', p_campaign.eligible_countries,
    'leaderboard_enabled', p_campaign.leaderboard_enabled,
    'leaderboard_prize_coins', p_campaign.leaderboard_prize_coins,
    'share_base_url', p_campaign.share_base_url,
    'steps', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'kind', s.kind,
          'position', s.position,
          'title', s.title,
          'description', s.description,
          'reward_coins', s.reward_coins,
          'reward_minor', s.reward_minor
        )
        order by s.position
      )
      from public.referral_steps s
      where s.campaign_id = p_campaign.id
    ), '[]'::jsonb)
  );
$function$;

CREATE OR REPLACE FUNCTION public.referral_award(p_invitee uuid, p_campaign referral_campaigns, p_kind text, p_hold boolean, p_evidence jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_inv public.invites;
  v_reward public.referral_rewards;
  v_coins integer;
  v_minor integer;
  v_key text;
  v_attempts smallint;
begin
  if p_invitee is null or p_campaign.id is null then
    return null;
  end if;
  if p_kind not in ('registration', 'first_call', 'spending', 'final') then
    return null;
  end if;

  v_coins := coalesce(case p_kind
    when 'registration' then p_campaign.registration_reward_coins
    when 'first_call' then p_campaign.first_call_reward_coins
    when 'spending' then p_campaign.spending_reward_coins
    else p_campaign.final_bonus_coins
  end, 0);

  v_minor := coalesce(case p_kind
    when 'registration' then p_campaign.registration_reward_minor
    when 'first_call' then p_campaign.first_call_reward_minor
    when 'spending' then p_campaign.spending_reward_minor
    else p_campaign.final_bonus_minor
  end, 0);

  if v_coins <= 0 and v_minor <= 0 then
    return null;
  end if;

  select * into v_inv from public.invites where invitee_id = p_invitee;
  if not found then
    return null;
  end if;
  if v_inv.review_status = 'rejected' then
    return null;
  end if;

  insert into public.referral_milestones (
    invite_id, campaign_id, kind, status, completed_at, evidence
  )
  values (
    p_invitee, p_campaign.id, p_kind, 'completed', now(),
    coalesce(p_evidence, '{}'::jsonb)
  )
  on conflict do nothing;

  v_key := 'referral:' || p_invitee::text || ':' || p_kind;

  insert into public.referral_rewards (
    invite_id, campaign_id, inviter_user_id, kind, coins, amount_minor, status,
    idempotency_key, metadata
  )
  values (
    p_invitee,
    p_campaign.id,
    v_inv.inviter_id,
    p_kind,
    v_coins,
    v_minor,
    case when p_hold then 'held' else 'pending' end,
    v_key,
    jsonb_build_object(
      'campaign_code', p_campaign.code,
      'risk_score', v_inv.risk_score,
      'review_status', v_inv.review_status
    )
  )
  on conflict (idempotency_key) do nothing
  returning * into v_reward;

  if v_reward.id is null then
    select * into v_reward
    from public.referral_rewards
    where idempotency_key = v_key
    for update;
  end if;

  if v_reward.id is null then
    return null;
  end if;

  if p_hold then
    if v_reward.status in ('pending', 'failed') then
      update public.referral_rewards
      set status = 'held', metadata = metadata || jsonb_build_object('held_reason', 'risk')
      where id = v_reward.id
      returning * into v_reward;
      update public.referral_milestones
      set status = 'held'
      where invite_id = p_invitee and kind = p_kind;
    end if;
    return v_reward.id;
  end if;

  if v_reward.status in ('held', 'pending')
     or (v_reward.status = 'failed' and v_reward.attempts < 5) then
    begin
      perform public.referral_credit_reward(v_reward.id);
    exception when others then
      update public.referral_rewards
      set
        status = 'failed',
        attempts = attempts + 1,
        last_error = left(sqlerrm, 500)
      where id = v_reward.id;
    end;
  end if;

  return v_reward.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.referral_credit_reward(p_reward_id uuid)
 RETURNS referral_rewards
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_reward public.referral_rewards;
  v_wallet public.coin_wallets;
  v_ledger public.coin_ledger;
  v_earn public.earnings_wallets;
  v_username text;
  v_key text;
  v_ledger_created boolean := false;
  v_notify_kind text;
  v_adjustment_id uuid;
  v_before bigint;
  v_reason text;
begin
  if p_reward_id is null then
    return null;
  end if;

  select * into v_reward
  from public.referral_rewards
  where id = p_reward_id
  for update;

  if not found then
    raise exception 'referral_reward_not_found' using errcode = '22023';
  end if;
  if v_reward.invite_id is null then
    return v_reward;
  end if;
  if v_reward.status in ('credited', 'reversed', 'rejected') then
    return v_reward;
  end if;
  if coalesce(v_reward.coins, 0) <= 0 and coalesce(v_reward.amount_minor, 0) <= 0 then
    return v_reward;
  end if;

  perform pg_advisory_xact_lock(hashtext('referral_reward:' || v_reward.id::text));

  select username into v_username
  from public.profiles where id = v_reward.invite_id;

  v_notify_kind := case v_reward.kind
    when 'registration' then 'registration_reward'
    when 'first_call' then 'call_reward'
    when 'spending' then 'spending_reward'
    else 'final_reward'
  end;

  -- Nakit (USD) ödül: çekilebilir kazanç cüzdanına eklenir. Para hareketi
  -- admin_earnings_adjustments tablosunda idempotent olarak tutulur.
  if v_reward.amount_minor > 0 then
    perform public.ensure_finance_accounts(v_reward.inviter_user_id);
    select * into v_earn
    from public.earnings_wallets
    where user_id = v_reward.inviter_user_id
    for update;

    v_key := 'referral_reward:' || v_reward.id::text;
    v_before := v_earn.available_minor;
    v_reason := 'SIGO INVITE ' || v_reward.kind || ' ödülü'
      || case when v_username is not null then ' (@' || v_username || ')' else '' end;

    insert into public.admin_earnings_adjustments (
      actor_id, target_user_id, idempotency_key, before_minor, after_minor,
      delta_minor, currency, reason
    )
    values (
      null,
      v_reward.inviter_user_id,
      v_key,
      v_before,
      v_before + v_reward.amount_minor,
      v_reward.amount_minor,
      'USD',
      left(v_reason, 500)
    )
    on conflict (idempotency_key) do nothing
    returning id into v_adjustment_id;

    if v_adjustment_id is not null then
      update public.earnings_wallets
      set
        available_minor = available_minor + v_reward.amount_minor,
        updated_at = now()
      where user_id = v_reward.inviter_user_id;
    else
      select id into v_adjustment_id
      from public.admin_earnings_adjustments
      where idempotency_key = v_key;
      if v_adjustment_id is null then
        raise exception 'referral_reward_adjustment_missing' using errcode = '54000';
      end if;
    end if;

    update public.referral_rewards
    set
      status = 'credited',
      credited_at = coalesce(credited_at, now()),
      attempts = attempts + 1,
      last_error = null,
      metadata = metadata || jsonb_build_object(
        'earning_adjustment_id', v_adjustment_id,
        'currency', 'USD'
      )
    where id = v_reward.id
    returning * into v_reward;

    update public.referral_milestones
    set status = 'awarded', awarded_at = coalesce(awarded_at, now())
    where invite_id = v_reward.invite_id and kind = v_reward.kind;

    update public.invites
    set
      total_reward_minor = total_reward_minor + v_reward.amount_minor,
      completed_at = case
        when v_reward.kind = 'final' then coalesce(completed_at, now())
        else completed_at
      end,
      final_rewarded_at = case
        when v_reward.kind = 'final' then coalesce(final_rewarded_at, now())
        else final_rewarded_at
      end,
      status = case
        when v_reward.kind = 'final' then 'REWARD_DISTRIBUTED'
        else status
      end,
      updated_at = now()
    where invitee_id = v_reward.invite_id;

    begin
      perform public.referral_notify_cash(
        v_reward.inviter_user_id,
        v_reward.invite_id,
        v_reward.invite_id,
        v_username,
        v_notify_kind,
        v_reward.amount_minor,
        'referral_reward:' || v_reward.id::text
      );
    exception when others then
      null;
    end;

    return v_reward;
  end if;

  -- Eski coin ödülleri (geçmiş kampanya kayıtları) değişmeden çalışır.
  if v_reward.coins <= 0 then
    return v_reward;
  end if;

  perform public.ensure_finance_accounts(v_reward.inviter_user_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_reward.inviter_user_id
  for update;

  v_key := coalesce(
    nullif(v_reward.idempotency_key, ''),
    'referral:reward:' || v_reward.id::text
  );

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, referral_reward_id, idempotency_key
  )
  values (
    v_reward.inviter_user_id,
    'referral_reward',
    'bonus',
    v_reward.coins,
    v_wallet.bonus_coins,
    v_wallet.bonus_coins + v_reward.coins,
    'completed',
    v_reward.id,
    v_key
  )
  on conflict (idempotency_key) do nothing
  returning * into v_ledger;

  if v_ledger.id is not null then
    v_ledger_created := true;
    update public.coin_wallets
    set
      bonus_coins = bonus_coins + v_reward.coins,
      updated_at = now()
    where user_id = v_reward.inviter_user_id;
  else
    select * into v_ledger
    from public.coin_ledger
    where idempotency_key = v_key;
    if v_ledger.id is null then
      raise exception 'referral_reward_ledger_missing' using errcode = '54000';
    end if;
  end if;

  update public.referral_rewards
  set
    status = 'credited',
    ledger_id = v_ledger.id,
    credited_at = coalesce(credited_at, now()),
    attempts = attempts + 1,
    last_error = null
  where id = v_reward.id
  returning * into v_reward;

  update public.referral_milestones
  set status = 'awarded', awarded_at = coalesce(awarded_at, now())
  where invite_id = v_reward.invite_id and kind = v_reward.kind;

  update public.invites
  set
    total_reward_coins = total_reward_coins + v_reward.coins,
    completed_at = case
      when v_reward.kind = 'final' then coalesce(completed_at, now())
      else completed_at
    end,
    final_rewarded_at = case
      when v_reward.kind = 'final' then coalesce(final_rewarded_at, now())
      else final_rewarded_at
    end,
    status = case
      when v_reward.kind = 'final' then 'REWARD_DISTRIBUTED'
      else status
    end,
    updated_at = now()
  where invitee_id = v_reward.invite_id;

  perform public.referral_notify(
    v_reward.inviter_user_id,
    v_reward.invite_id,
    v_reward.invite_id,
    v_username,
    v_notify_kind,
    v_reward.coins,
    'referral_reward:' || v_reward.id::text
  );

  return v_reward;
end;
$function$;

CREATE OR REPLACE FUNCTION public.referral_notify_cash(
  p_user_id uuid,
  p_actor_id uuid,
  p_entity_id uuid,
  p_username text,
  p_kind text,
  p_amount_minor integer,
  p_dedupe text DEFAULT NULL::text
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_lang text;
  v_title text;
  v_body text;
  v_dedupe text;
  v_data jsonb;
  v_friend text;
  v_amount text;
begin
  if p_user_id is null then
    return;
  end if;

  select coalesce(nullif(language, ''), 'en')
  into v_lang
  from public.profiles_private
  where user_id = p_user_id;

  v_lang := case when v_lang = 'tr' then 'tr' else 'en' end;
  v_friend := coalesce(nullif(btrim(p_username), ''), 'SIGO');
  v_amount := '$' || to_char(coalesce(p_amount_minor, 0) / 100.0, 'FM999999990.00');
  v_dedupe := coalesce(
    nullif(btrim(p_dedupe), ''),
    'referral_cash:' || coalesce(p_entity_id::text, p_user_id::text) || ':' || p_kind
  );

  v_title := case p_kind
    when 'registration_reward' then
      case when v_lang = 'tr' then 'Davet ödülü kazandın' else 'Referral reward earned' end
    when 'call_reward' then
      case when v_lang = 'tr' then 'Görüşme ödülü kazandın' else 'Call reward earned' end
    when 'spending_reward' then
      case when v_lang = 'tr' then 'Harcama ödülü kazandın' else 'Spending reward earned' end
    when 'final_reward' then
      case when v_lang = 'tr' then 'Final ödülü kazandın' else 'Final reward earned' end
    else
      case when v_lang = 'tr' then 'SIGO INVITE' else 'SIGO INVITE' end
  end;

  v_body := case p_kind
    when 'registration_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' kaydını tamamladı. +' || v_amount || ' çekilebilir kazanç bakiyene eklendi.'
        else '@' || v_friend || ' completed registration. +' || v_amount || ' was added to your withdrawable earnings balance.'
      end
    when 'call_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' ilk görüntülü görüşme görevini tamamladı. +' || v_amount || ' çekilebilir kazanç bakiyene eklendi.'
        else '@' || v_friend || ' completed the first video call task. +' || v_amount || ' was added to your withdrawable earnings balance.'
      end
    when 'spending_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' harcama görevini tamamladı. +' || v_amount || ' çekilebilir kazanç bakiyene eklendi.'
        else '@' || v_friend || ' completed the spending task. +' || v_amount || ' was added to your withdrawable earnings balance.'
      end
    when 'final_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' tüm görevleri tamamladı. Final bonusu +' || v_amount || ' çekilebilir kazanç bakiyene eklendi.'
        else '@' || v_friend || ' completed all tasks. The final bonus of +' || v_amount || ' was added to your withdrawable earnings balance.'
      end
    else
      case when v_lang = 'tr' then 'SIGO INVITE güncellemesi.' else 'SIGO INVITE update.' end
  end;

  v_data := jsonb_build_object(
    'task_kind', 'referral_' || p_kind,
    'referral_kind', p_kind,
    'dedupe_key', v_dedupe,
    'deep_link', '/invite',
    'friend_username', p_username,
    'coins', 0,
    'amount_minor', p_amount_minor,
    'currency', 'USD',
    'entity_id', p_entity_id
  );

  if public.notifications_enabled(p_user_id, 'referral') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      p_user_id, 'task', p_actor_id, 'referral', p_entity_id, v_data
    )
    on conflict do nothing;
  end if;

  if public.notifications_enabled(p_user_id, 'referral') then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'referral',
      'referral_push:' || v_dedupe,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', v_data || jsonb_build_object('type', 'referral')
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_referral_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_camp public.referral_campaigns;
  v_code text;
  v_total integer := 0;
  v_registered integer := 0;
  v_completed integer := 0;
  v_pending integer := 0;
  v_earned bigint := 0;
  v_total_reward integer := 0;
  v_remaining bigint := 0;
  v_earned_minor bigint := 0;
  v_total_reward_minor integer := 0;
  v_remaining_minor bigint := 0;
  v_level integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_camp from public.referral_active_campaign();
  v_code := public.referral_get_code(v_uid);

  if v_camp.id is not null then
    v_total_reward :=
      v_camp.registration_reward_coins
      + v_camp.first_call_reward_coins
      + v_camp.spending_reward_coins
      + v_camp.final_bonus_coins;
    v_total_reward_minor :=
      v_camp.registration_reward_minor
      + v_camp.first_call_reward_minor
      + v_camp.spending_reward_minor
      + v_camp.final_bonus_minor;
  end if;

  select
    count(*)::int,
    count(*) filter (
      where status in (
        'REGISTERED', 'CONTACT_VERIFIED', 'PROFILE_COMPLETED',
        'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED', 'SPENDING_PENDING',
        'SPENDING_COMPLETED', 'FINAL_REVIEW', 'COMPLETED', 'REWARD_DISTRIBUTED'
      )
    )::int,
    count(*) filter (
      where status in ('COMPLETED', 'REWARD_DISTRIBUTED')
    )::int,
    count(*) filter (
      where status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
    )::int,
    coalesce(sum(total_reward_coins), 0)::bigint,
    coalesce(sum(
      case
        when status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward - total_reward_coins, 0)
        else 0
      end
    ), 0)::bigint,
    coalesce(sum(total_reward_minor), 0)::bigint,
    coalesce(sum(
      case
        when status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward_minor - total_reward_minor, 0)
        else 0
      end
    ), 0)::bigint
  into v_total, v_registered, v_completed, v_pending,
       v_earned, v_remaining, v_earned_minor, v_remaining_minor
  from public.invites
  where inviter_id = v_uid
    and campaign_id = v_camp.id;

  select count(*)::int into v_level
  from public.invites
  where inviter_id = v_uid
    and campaign_id = v_camp.id
    and status in ('COMPLETED', 'REWARD_DISTRIBUTED');

  return jsonb_build_object(
    'code', v_code,
    'link', case when v_camp.id is not null then v_camp.share_base_url || v_code else null end,
    'deep_link', case when v_code is not null then 'sigo://invite/' || v_code else null end,
    'campaign', case when v_camp.id is not null then public.referral_public_campaign(v_camp) else null end,
    'stats', jsonb_build_object(
      'total_invited', v_total,
      'registered', v_registered,
      'completed', v_completed,
      'pending', v_pending,
      'earned_coins', v_earned,
      'potential_coins', v_remaining,
      'remaining_coins', v_remaining,
      'earned_minor', v_earned_minor,
      'potential_minor', v_remaining_minor,
      'remaining_minor', v_remaining_minor
    )
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_referral_dashboard(p_limit integer DEFAULT 20, p_offset integer DEFAULT 0, p_filter text DEFAULT 'all'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_camp public.referral_campaigns;
  v_code text;
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_filter text := lower(btrim(coalesce(p_filter, 'all')));
  v_total integer := 0;
  v_registered integer := 0;
  v_completed integer := 0;
  v_pending integer := 0;
  v_expired integer := 0;
  v_suspicious integer := 0;
  v_earned bigint := 0;
  v_total_reward integer := 0;
  v_rows jsonb := '[]'::jsonb;
  v_filtered_total integer := 0;
  v_invitee uuid;
  v_attempt integer := 0;
  v_result jsonb;
  v_refresh jsonb := '{}'::jsonb;
  v_remaining bigint := 0;
  v_earned_minor bigint := 0;
  v_total_reward_minor integer := 0;
  v_remaining_minor bigint := 0;
  v_task_total integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_camp from public.referral_active_campaign();
  v_code := public.referral_get_code(v_uid);

  if v_camp.id is null then
    return jsonb_build_object(
      'code', v_code,
      'campaign', null,
      'stats', jsonb_build_object(
        'total_invited', 0,
        'registered', 0,
        'completed', 0,
        'pending', 0,
        'earned_coins', 0,
        'potential_coins', 0,
        'earned_minor', 0,
        'potential_minor', 0,
        'remaining_minor', 0
      ),
      'friends', jsonb_build_object('rows', '[]'::jsonb, 'total', 0, 'limit', v_limit, 'offset', v_offset),
      'reward_history', '[]'::jsonb
    );
  end if;

  v_total_reward :=
    v_camp.registration_reward_coins
    + v_camp.first_call_reward_coins
    + v_camp.spending_reward_coins
    + v_camp.final_bonus_coins;

  v_total_reward_minor :=
    v_camp.registration_reward_minor
    + v_camp.first_call_reward_minor
    + v_camp.spending_reward_minor
    + v_camp.final_bonus_minor;

  select count(*)::int into v_task_total
  from public.referral_steps
  where campaign_id = v_camp.id;

  -- Panel açılırken bekleyen davetleri tazele; en fazla 50 davet.
  for v_invitee in
    select invitee_id
    from public.invites
    where inviter_id = v_uid
      and campaign_id = v_camp.id
      and status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
    order by last_refreshed_at nulls first, created_at
    limit 50
  loop
    begin
      v_result := public.referral_refresh_invite(v_invitee, false);
      if v_result is not null then
        v_refresh := jsonb_set(v_refresh, array[v_invitee::text], v_result, true);
      end if;
    exception when others then
      null;
    end;
  end loop;

  select
    count(*)::int,
    count(*) filter (
      where status in (
        'REGISTERED', 'CONTACT_VERIFIED', 'PROFILE_COMPLETED',
        'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED', 'SPENDING_PENDING',
        'SPENDING_COMPLETED', 'FINAL_REVIEW', 'COMPLETED', 'REWARD_DISTRIBUTED'
      )
    )::int,
    count(*) filter (
      where status in ('COMPLETED', 'REWARD_DISTRIBUTED')
    )::int,
    count(*) filter (
      where status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
    )::int,
    count(*) filter (where status = 'EXPIRED')::int,
    count(*) filter (
      where status = 'SUSPICIOUS'
        or review_status in ('pending', 'hold')
        or risk_score >= v_camp.risk_hold_threshold
    )::int,
    coalesce(sum(total_reward_coins), 0)::bigint,
    coalesce(sum(
      case
        when status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward - total_reward_coins, 0)
        else 0
      end
    ), 0)::bigint,
    coalesce(sum(total_reward_minor), 0)::bigint,
    coalesce(sum(
      case
        when status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward_minor - total_reward_minor, 0)
        else 0
      end
    ), 0)::bigint
  into v_total, v_registered, v_completed, v_pending, v_expired, v_suspicious,
       v_earned, v_remaining, v_earned_minor, v_remaining_minor
  from public.invites
  where inviter_id = v_uid
    and campaign_id = v_camp.id;

  with filtered as (
    select i.*, p.username as invitee_username, p.first_name as invitee_first_name,
           p.avatar_url as invitee_avatar_url
    from public.invites i
    left join public.profiles p on p.id = i.invitee_id
    where i.inviter_id = v_uid
      and i.campaign_id = v_camp.id
      and (
        v_filter = 'all'
        or (v_filter = 'invited' and i.status in ('LINK_OPENED', 'REGISTRATION_PENDING'))
        or (v_filter = 'registered' and i.status in ('REGISTERED', 'CONTACT_VERIFIED', 'PROFILE_COMPLETED'))
        or (v_filter = 'in_progress' and i.status in (
          'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED',
          'SPENDING_PENDING', 'SPENDING_COMPLETED', 'FINAL_REVIEW'
        ))
        or (v_filter = 'completed' and i.status in ('COMPLETED', 'REWARD_DISTRIBUTED'))
        or (v_filter = 'expired' and i.status = 'EXPIRED')
        or (v_filter = 'rewarded' and (i.total_reward_coins > 0 or i.total_reward_minor > 0))
        or (v_filter = 'suspicious' and (
          i.status = 'SUSPICIOUS' or i.review_status in ('pending', 'hold')
        ))
      )
  ),
  page as (
    select * from filtered
    order by created_at desc
    limit v_limit offset v_offset
  ),
  metrics as (
    select
      x.*,
      coalesce(
        (v_refresh -> x.invitee_id::text ->> 'call_seconds')::int,
        (
          select coalesce(max((m.evidence ->> 'seconds')::int), 0)
          from public.referral_milestones m
          where m.invite_id = x.invitee_id
            and m.kind = 'first_call'
        ),
        0
      ) as call_seconds,
      coalesce(
        (v_refresh -> x.invitee_id::text ->> 'spend_coins')::bigint,
        (
          select coalesce(max((m.evidence ->> 'purchased_spend')::bigint), 0)
          from public.referral_milestones m
          where m.invite_id = x.invitee_id
            and m.kind = 'spending'
        ),
        0
      ) as spend_coins
    from page x
  )
  select
    (select count(*)::int from filtered),
    coalesce((
      select jsonb_agg(row_json order by created_at desc)
      from (
        select
          x.created_at,
          jsonb_build_object(
            'invitee_id', x.invitee_id,
            'username', x.invitee_username,
            'name', coalesce(nullif(btrim(x.invitee_first_name), ''), x.invitee_username, 'SIGO'),
            'avatar_url', x.invitee_avatar_url,
            'invited_at', x.created_at,
            'registered_at', x.registered_at,
            'completed_at', x.completed_at,
            'status', x.status,
            'expires_at', x.expires_at,
            'remaining_days', greatest(
              0,
              ceil(extract(epoch from (x.expires_at - now())) / 86400.0)::int
            ),
            'earned_coins', x.total_reward_coins,
            'potential_coins', v_total_reward,
            'remaining_coins', case
              when x.status in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED') then 0
              else greatest(v_total_reward - x.total_reward_coins, 0)
            end,
            'earned_minor', x.total_reward_minor,
            'potential_minor', v_total_reward_minor,
            'remaining_minor', case
              when x.status in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED') then 0
              else greatest(v_total_reward_minor - x.total_reward_minor, 0)
            end,
            'tasks_total', v_task_total,
            'tasks_completed', (
              select count(*)::int
              from public.referral_milestones m
              where m.invite_id = x.invitee_id
                and m.status in ('completed', 'awarded')
            ),
            'tasks_remaining', greatest(
              v_task_total - (
                select count(*)::int
                from public.referral_milestones m
                where m.invite_id = x.invitee_id
                  and m.status in ('completed', 'awarded')
              ),
              0
            ),
            'remaining_tasks', coalesce((
              select jsonb_agg(s.kind order by s.position)
              from public.referral_steps s
              left join public.referral_milestones m
                on m.invite_id = x.invitee_id and m.kind = s.kind
              where s.campaign_id = v_camp.id
                and coalesce(m.status, '') not in ('completed', 'awarded')
            ), '[]'::jsonb),
            'call_seconds', x.call_seconds,
            'spend_coins', x.spend_coins,
            'min_call_seconds', v_camp.min_call_seconds,
            'min_spend_coins', v_camp.min_spend_coins,
            'progress_percent', round(
              100.0 * coalesce((
                select count(*)
                from public.referral_milestones m
                where m.invite_id = x.invitee_id
                  and m.status in ('completed', 'awarded', 'held')
              ), 0) / 4.0
            )::int,
            'reward_status', case
              when x.status = 'REJECTED' then 'rejected'
              when exists (
                select 1 from public.referral_rewards r
                where r.invite_id = x.invitee_id and r.status = 'held'
              ) then 'held'
              when x.status in ('COMPLETED', 'REWARD_DISTRIBUTED') then 'credited'
              when x.status = 'EXPIRED' then 'expired'
              else 'pending'
            end,
            'review_status', x.review_status,
            'risk_level', case
              when x.risk_score >= v_camp.risk_hold_threshold then 'high'
              when x.risk_score >= v_camp.risk_review_threshold then 'review'
              when x.risk_score > 0 then 'watch'
              else 'ok'
            end,
            'attribution_source', x.attribution_source,
            'steps', coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'kind', s.kind,
                  'position', s.position,
                  'title', s.title,
                  'description', s.description,
                  'reward_coins', s.reward_coins,
                  'reward_minor', s.reward_minor,
                  'status', case
                    when m.status in ('completed', 'awarded') then 'completed'
                    when m.status = 'held' then 'held'
                    when s.kind = 'final' and x.status = 'FINAL_REVIEW' then 'review'
                    else 'pending'
                  end,
                  'completed_at', m.completed_at,
                  'progress_current', case s.kind
                    when 'first_call' then least(x.call_seconds, v_camp.min_call_seconds)
                    when 'spending' then least(x.spend_coins, v_camp.min_spend_coins::bigint)::int
                    when 'registration' then
                      case when m.status in ('completed', 'awarded', 'held') then 1 else 0 end
                    when 'final' then (
                      select count(*)::int
                      from public.referral_milestones fm
                      where fm.invite_id = x.invitee_id
                        and fm.kind in ('registration', 'first_call', 'spending')
                        and fm.status in ('completed', 'awarded', 'held')
                    )
                    else null
                  end,
                  'progress_target', case s.kind
                    when 'first_call' then v_camp.min_call_seconds
                    when 'spending' then v_camp.min_spend_coins
                    when 'registration' then 1
                    when 'final' then 3
                    else null
                  end
                )
                order by s.position
              )
              from public.referral_steps s
              left join public.referral_milestones m
                on m.invite_id = x.invitee_id and m.kind = s.kind
              where s.campaign_id = v_camp.id
            ), '[]'::jsonb)
          ) as row_json
        from metrics x
      ) q
    ), '[]'::jsonb)
  into v_filtered_total, v_rows;

  return jsonb_build_object(
    'code', v_code,
    'link', v_camp.share_base_url || v_code,
    'deep_link', 'sigo://invite/' || v_code,
    'campaign', public.referral_public_campaign(v_camp),
    'stats', jsonb_build_object(
      'total_invited', v_total,
      'registered', v_registered,
      'completed', v_completed,
      'pending', v_pending,
      'expired', v_expired,
      'suspicious', v_suspicious,
      'earned_coins', v_earned,
      'potential_coins', v_remaining,
      'remaining_coins', v_remaining,
      'earned_minor', v_earned_minor,
      'potential_minor', v_remaining_minor,
      'remaining_minor', v_remaining_minor
    ),
    'friends', jsonb_build_object(
      'rows', v_rows,
      'total', v_filtered_total,
      'limit', v_limit,
      'offset', v_offset
    ),
    'reward_history', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'kind', r.kind,
          'coins', r.coins,
          'amount_minor', r.amount_minor,
          'status', r.status,
          'created_at', r.created_at,
          'credited_at', r.credited_at,
          'username', p.username
        )
        order by r.created_at desc
      )
      from (
        select *
        from public.referral_rewards
        where inviter_user_id = v_uid
        order by created_at desc
        limit 20
      ) r
      left join public.profiles p on p.id = r.invite_id
    ), '[]'::jsonb)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_referral_leaderboard(p_period text DEFAULT 'week'::text, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_camp public.referral_campaigns;
  v_period text := lower(btrim(coalesce(p_period, 'week')));
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_start timestamptz;
begin
  select * into v_camp from public.referral_active_campaign();

  if v_camp.id is null or not v_camp.leaderboard_enabled then
    return jsonb_build_object(
      'enabled', false,
      'period', v_period,
      'rows', '[]'::jsonb,
      'me', null,
      'total_participants', 0
    );
  end if;

  if v_period = 'month' then
    v_start := date_trunc('month', now() at time zone 'Europe/Istanbul')
      at time zone 'Europe/Istanbul';
  elsif v_period = 'all' then
    v_start := null;
  else
    v_period := 'week';
    v_start := date_trunc('week', now() at time zone 'Europe/Istanbul')
      at time zone 'Europe/Istanbul';
  end if;

  return (
    with valid as (
      select i.invitee_id, i.inviter_id
      from public.invites i
      where i.campaign_id = v_camp.id
        and i.status in ('COMPLETED', 'REWARD_DISTRIBUTED')
        and not i.flagged
        and i.review_status <> 'rejected'
        and i.risk_score < v_camp.risk_hold_threshold
        and (v_start is null or i.completed_at >= v_start)
        and not public.account_is_hidden(i.inviter_id)
    ),
    agg as (
      select
        v.inviter_id,
        count(distinct v.invitee_id)::int as completed_referrals,
        coalesce(sum(r.coins), 0)::bigint as earned_coins,
        coalesce(sum(r.amount_minor), 0)::bigint as earned_minor
      from valid v
      left join public.referral_rewards r
        on r.invite_id = v.invitee_id and r.status = 'credited'
      group by v.inviter_id
    ),
    ranked as (
      select
        a.inviter_id,
        a.completed_referrals,
        a.earned_coins,
        a.earned_minor,
        row_number() over (
          order by a.completed_referrals desc, a.earned_minor desc, a.earned_coins desc, a.inviter_id
        ) as rank,
        count(*) over () as total
      from agg a
    )
    select jsonb_build_object(
      'enabled', true,
      'period', v_period,
      'prize_coins', v_camp.leaderboard_prize_coins,
      'rows', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'rank', rr.rank,
            'username', p.username,
            'avatar_url', p.avatar_url,
            'completed', rr.completed_referrals,
            'coins', rr.earned_coins,
            'earned_minor', rr.earned_minor,
            'is_me', rr.inviter_id = v_uid
          )
          order by rr.rank
        )
        from (
          select * from ranked order by rank limit v_limit
        ) rr
        join public.profiles p on p.id = rr.inviter_id
      ), '[]'::jsonb),
      'me', (
        select jsonb_build_object(
          'rank', rr.rank,
          'completed', rr.completed_referrals,
          'coins', rr.earned_coins,
          'earned_minor', rr.earned_minor
        )
        from ranked rr
        where rr.inviter_id = v_uid
      ),
      'total_participants', coalesce((select max(total) from ranked), 0)
    )
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_referral_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_camp public.referral_campaigns;
  v_status jsonb := '{}'::jsonb;
  v_totals jsonb;
  v_rewards jsonb;
  v_review jsonb;
  v_clicks bigint := 0;
  v_top jsonb := '[]'::jsonb;
begin
  perform public.admin_require('invite.view');

  select * into v_camp
  from public.referral_campaigns
  order by (status = 'active') desc, created_at desc
  limit 1;

  if v_camp.id is null then
    return jsonb_build_object(
      'campaign', null,
      'status_counts', '{}'::jsonb,
      'totals', jsonb_build_object(
        'invites', 0, 'completed', 0, 'review_pending', 0,
        'suspicious', 0, 'expired', 0, 'inviters', 0,
        'new_30d', 0, 'completed_30d', 'coins_awarded', 0,
        'minor_awarded', 0
      ),
      'rewards', '{}'::jsonb,
      'clicks_30d', 0,
      'top_inviters', '[]'::jsonb
    );
  end if;

  select coalesce(jsonb_object_agg(s.status, s.c), '{}'::jsonb)
  into v_status
  from (
    select i.status, count(*)::int as c
    from public.invites i
    where i.campaign_id = v_camp.id
    group by i.status
  ) s;

  select jsonb_build_object(
    'invites', count(*),
    'completed', count(*) filter (
      where i.status in ('COMPLETED', 'REWARD_DISTRIBUTED')
    ),
    'review_pending', count(*) filter (
      where i.review_status in ('pending', 'hold')
    ),
    'suspicious', count(*) filter (where i.status = 'SUSPICIOUS'),
    'expired', count(*) filter (where i.status = 'EXPIRED'),
    'rejected', count(*) filter (where i.status = 'REJECTED'),
    'inviters', count(distinct i.inviter_id),
    'new_30d', count(*) filter (where i.created_at >= now() - interval '30 days'),
    'completed_30d', count(*) filter (
      where i.completed_at >= now() - interval '30 days'
    ),
    'coins_awarded', coalesce(sum(i.total_reward_coins), 0),
    'minor_awarded', coalesce(sum(i.total_reward_minor), 0)
  )
  into v_totals
  from public.invites i
  where i.campaign_id = v_camp.id;

  select jsonb_build_object(
    'credited_coins', coalesce(sum(r.coins) filter (where r.status = 'credited'), 0),
    'held_coins', coalesce(sum(r.coins) filter (where r.status = 'held'), 0),
    'failed_count', count(*) filter (where r.status = 'failed'),
    'pending_count', count(*) filter (where r.status = 'pending'),
    'reversed_coins', coalesce(sum(r.coins) filter (where r.status = 'reversed'), 0),
    'credited_minor', coalesce(sum(r.amount_minor) filter (where r.status = 'credited'), 0),
    'held_minor', coalesce(sum(r.amount_minor) filter (where r.status = 'held'), 0),
    'reversed_minor', coalesce(sum(r.amount_minor) filter (where r.status = 'reversed'), 0),
    'by_kind', coalesce((
      select jsonb_object_agg(k.kind, k.c)
      from (
        select r2.kind, count(*)::int as c
        from public.referral_rewards r2
        where r2.campaign_id = v_camp.id and r2.status = 'credited'
        group by r2.kind
      ) k
    ), '{}'::jsonb)
  )
  into v_rewards
  from public.referral_rewards r
  where r.campaign_id = v_camp.id;

  select jsonb_build_object(
    'pending', count(*) filter (where i.review_status = 'pending'),
    'hold', count(*) filter (where i.review_status = 'hold'),
    'approved', count(*) filter (where i.review_status = 'approved'),
    'rejected', count(*) filter (where i.review_status = 'rejected')
  )
  into v_review
  from public.invites i
  where i.campaign_id = v_camp.id;

  select count(*) into v_clicks
  from public.referral_clicks c
  where c.campaign_id = v_camp.id
    and c.created_at >= now() - interval '30 days';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'inviter_id', t.inviter_id,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'completed', t.completed,
      'coins', t.coins,
      'minor', t.minor
    )
    order by t.completed desc, t.minor desc, t.coins desc
  ), '[]'::jsonb)
  into v_top
  from (
    select
      i.inviter_id,
      count(*)::int as completed,
      coalesce(sum(i.total_reward_coins), 0)::bigint as coins,
      coalesce(sum(i.total_reward_minor), 0)::bigint as minor
    from public.invites i
    where i.campaign_id = v_camp.id
      and i.status in ('COMPLETED', 'REWARD_DISTRIBUTED')
      and not i.flagged
    group by i.inviter_id
    order by completed desc, minor desc, coins desc
    limit 5
  ) t
  join public.profiles p on p.id = t.inviter_id;

  return jsonb_build_object(
    'campaign', public.referral_public_campaign(v_camp)
      || jsonb_build_object(
        'eligible_account_types', v_camp.eligible_account_types,
        'risk_review_threshold', v_camp.risk_review_threshold,
        'risk_hold_threshold', v_camp.risk_hold_threshold,
        'updated_at', v_camp.updated_at
      ),
    'status_counts', v_status,
    'totals', v_totals,
    'review', v_review,
    'rewards', v_rewards,
    'clicks_30d', v_clicks,
    'top_inviters', v_top
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_get_referral(p_invitee uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_inv public.invites;
  v_invitee jsonb;
  v_inviter jsonb;
  v_milestones jsonb := '[]'::jsonb;
  v_rewards jsonb := '[]'::jsonb;
  v_risk jsonb := '[]'::jsonb;
  v_audit jsonb := '[]'::jsonb;
  v_clicks jsonb := '[]'::jsonb;
  v_email_ok boolean := public.admin_has_permission('users.email.view');
begin
  perform public.admin_require('invite.view');

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee;

  if not found then
    raise exception 'referral_not_found' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'created_at', p.created_at,
    'email', case when v_email_ok then u.email else null end,
    'status', pp.status,
    'role', pp.role,
    'onboarding_completed', pp.onboarding_completed,
    'birth_date', pp.birth_date
  )
  into v_invitee
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join auth.users u on u.id = p.id
  where p.id = p_invitee;

  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'created_at', p.created_at,
    'email', case when v_email_ok then u.email else null end
  )
  into v_inviter
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.id = v_inv.inviter_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'kind', m.kind,
    'status', m.status,
    'completed_at', m.completed_at,
    'awarded_at', m.awarded_at,
    'evidence', m.evidence
  ) order by m.completed_at), '[]'::jsonb)
  into v_milestones
  from public.referral_milestones m
  where m.invite_id = p_invitee;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'kind', r.kind,
    'coins', r.coins,
    'amount_minor', r.amount_minor,
    'status', r.status,
    'attempts', r.attempts,
    'last_error', r.last_error,
    'ledger_id', r.ledger_id,
    'created_at', r.created_at,
    'credited_at', r.credited_at
  ) order by r.created_at), '[]'::jsonb)
  into v_rewards
  from public.referral_rewards r
  where r.invite_id = p_invitee;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id,
    'event_type', e.event_type,
    'severity', e.severity,
    'details', e.details,
    'resolved_at', e.resolved_at,
    'created_at', e.created_at
  ) order by e.created_at desc), '[]'::jsonb)
  into v_risk
  from public.referral_risk_events e
  where e.invite_id = p_invitee;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'admin_id', a.admin_id,
    'action', a.action,
    'before', a.before_data,
    'after', a.after_data,
    'reason', a.reason,
    'created_at', a.created_at
  ) order by a.created_at desc), '[]'::jsonb)
  into v_audit
  from public.referral_audit_logs a
  where a.invite_id = p_invitee;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'platform', c.platform,
    'status', c.status,
    'created_at', c.created_at,
    'expires_at', c.expires_at
  ) order by c.created_at desc), '[]'::jsonb)
  into v_clicks
  from public.referral_clicks c
  where c.attributed_user_id = p_invitee
     or c.id = v_inv.click_id;

  return jsonb_build_object(
    'invite', to_jsonb(v_inv),
    'invitee', v_invitee,
    'inviter', v_inviter,
    'milestones', v_milestones,
    'rewards', v_rewards,
    'risk_events', v_risk,
    'audit', v_audit,
    'clicks', v_clicks
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_referral_rewards(p_search text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_campaign_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_kind text := nullif(lower(btrim(coalesce(p_kind, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('invite.view');

  if v_status is not null and v_status not in (
    'pending', 'credited', 'held', 'failed', 'reversed', 'rejected'
  ) then
    raise exception 'invalid_reward_status' using errcode = '22023';
  end if;
  if v_kind is not null and v_kind not in (
    'registration', 'first_call', 'spending', 'final'
  ) then
    raise exception 'invalid_reward_kind' using errcode = '22023';
  end if;

  select count(*) into v_total
  from public.referral_rewards r
  join public.profiles p on p.id = r.inviter_user_id
  left join public.profiles ip on ip.id = r.invite_id
  where (p_campaign_id is null or r.campaign_id = p_campaign_id)
    and (v_status is null or r.status = v_status)
    and (v_kind is null or r.kind = v_kind)
    and (
      v_search is null
      or p.username ilike '%' || v_search || '%'
      or ip.username ilike '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      r.created_at,
      jsonb_build_object(
        'id', r.id,
        'invite_id', r.invite_id,
        'campaign_id', r.campaign_id,
        'inviter_id', r.inviter_user_id,
        'inviter_username', p.username,
        'invitee_id', r.invite_id,
        'invitee_username', ip.username,
        'kind', r.kind,
        'coins', r.coins,
        'amount_minor', r.amount_minor,
        'status', r.status,
        'attempts', r.attempts,
        'last_error', r.last_error,
        'ledger_id', r.ledger_id,
        'created_at', r.created_at,
        'credited_at', r.credited_at
      ) as row_data
    from public.referral_rewards r
    join public.profiles p on p.id = r.inviter_user_id
    left join public.profiles ip on ip.id = r.invite_id
    where (p_campaign_id is null or r.campaign_id = p_campaign_id)
      and (v_status is null or r.status = v_status)
      and (v_kind is null or r.kind = v_kind)
      and (
        v_search is null
        or p.username ilike '%' || v_search || '%'
        or ip.username ilike '%' || v_search || '%'
      )
    order by r.created_at desc
    limit v_limit
    offset v_offset
  ) rws;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_referrals(p_search text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_review text DEFAULT NULL::text, p_campaign_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_status text := nullif(upper(btrim(coalesce(p_status, ''))), '');
  v_review text := nullif(lower(btrim(coalesce(p_review, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_campaign uuid := p_campaign_id;
  v_total bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('invite.view');

  if v_status is not null and v_status not in (
    'LINK_OPENED', 'REGISTRATION_PENDING', 'REGISTERED', 'CONTACT_VERIFIED',
    'PROFILE_COMPLETED', 'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED',
    'SPENDING_PENDING', 'SPENDING_COMPLETED', 'FINAL_REVIEW', 'COMPLETED',
    'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED', 'SUSPICIOUS'
  ) then
    raise exception 'invalid_referral_status' using errcode = '22023';
  end if;

  if v_review is not null and v_review not in (
    'none', 'pending', 'hold', 'approved', 'rejected'
  ) then
    raise exception 'invalid_review_status' using errcode = '22023';
  end if;

  if v_campaign is null then
    select id into v_campaign
    from public.referral_campaigns
    order by (status = 'active') desc, created_at desc
    limit 1;
  end if;

  select count(*) into v_total
  from public.invites i
  join public.profiles ip on ip.id = i.invitee_id
  join public.profiles rp on rp.id = i.inviter_id
  where (v_campaign is null or i.campaign_id = v_campaign)
    and (v_status is null or i.status = v_status)
    and (v_review is null or i.review_status = v_review)
    and (
      v_search is null
      or ip.username ilike '%' || v_search || '%'
      or rp.username ilike '%' || v_search || '%'
      or i.code ilike '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      i.created_at,
      jsonb_build_object(
        'invitee_id', i.invitee_id,
        'invitee_username', ip.username,
        'invitee_avatar_url', ip.avatar_url,
        'inviter_id', i.inviter_id,
        'inviter_username', rp.username,
        'inviter_avatar_url', rp.avatar_url,
        'code', i.code,
        'campaign_id', i.campaign_id,
        'status', i.status,
        'attribution_source', i.attribution_source,
        'registered_at', i.registered_at,
        'expires_at', i.expires_at,
        'completed_at', i.completed_at,
        'risk_score', i.risk_score,
        'risk_flags', i.risk_flags,
        'review_status', i.review_status,
        'reward_hold', i.reward_hold,
        'flagged', i.flagged,
        'total_reward_coins', i.total_reward_coins,
        'total_reward_minor', i.total_reward_minor,
        'progress', least(100, 25 * (
          select count(*)
          from public.referral_milestones m
          where m.invite_id = i.invitee_id
        )),
        'stages', coalesce((
          select jsonb_object_agg(m2.kind, m2.status)
          from public.referral_milestones m2
          where m2.invite_id = i.invitee_id
        ), '{}'::jsonb),
        'rewards', coalesce((
          select jsonb_object_agg(
            r.kind,
            jsonb_build_object('status', r.status, 'coins', r.coins, 'amount_minor', r.amount_minor)
          )
          from public.referral_rewards r
          where r.invite_id = i.invitee_id
        ), '{}'::jsonb)
      ) as row_data
    from public.invites i
    join public.profiles ip on ip.id = i.invitee_id
    join public.profiles rp on rp.id = i.inviter_id
    where (v_campaign is null or i.campaign_id = v_campaign)
      and (v_status is null or i.status = v_status)
      and (v_review is null or i.review_status = v_review)
      and (
        v_search is null
        or ip.username ilike '%' || v_search || '%'
        or rp.username ilike '%' || v_search || '%'
        or i.code ilike '%' || v_search || '%'
      )
    order by i.created_at desc
    limit v_limit
    offset v_offset
  ) rws;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'campaign_id', v_campaign
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_referral_campaign(p_patch jsonb, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_camp public.referral_campaigns;
  v_before jsonb;
  v_step jsonb;
  v_kind text;
begin
  perform public.admin_require('invite.manage');

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_campaign_patch' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_camp
  from public.referral_campaigns
  order by (status = 'active') desc, created_at desc
  limit 1
  for update;

  if v_camp.id is null then
    raise exception 'referral_campaign_not_found' using errcode = '22023';
  end if;

  v_before := to_jsonb(v_camp);

  if p_patch ? 'name' then
    v_camp.name := btrim(p_patch ->> 'name');
  end if;
  if p_patch ? 'status' then
    v_camp.status := lower(btrim(p_patch ->> 'status'));
  end if;
  if p_patch ? 'starts_at' then
    v_camp.starts_at := (p_patch ->> 'starts_at')::timestamptz;
  end if;
  if p_patch ? 'ends_at' then
    v_camp.ends_at := nullif(p_patch ->> 'ends_at', '')::timestamptz;
  end if;
  if p_patch ? 'expiration_days' then
    v_camp.expiration_days := (p_patch ->> 'expiration_days')::smallint;
  end if;
  if p_patch ? 'registration_reward_coins' then
    v_camp.registration_reward_coins := (p_patch ->> 'registration_reward_coins')::integer;
  end if;
  if p_patch ? 'first_call_reward_coins' then
    v_camp.first_call_reward_coins := (p_patch ->> 'first_call_reward_coins')::integer;
  end if;
  if p_patch ? 'spending_reward_coins' then
    v_camp.spending_reward_coins := (p_patch ->> 'spending_reward_coins')::integer;
  end if;
  if p_patch ? 'final_bonus_coins' then
    v_camp.final_bonus_coins := (p_patch ->> 'final_bonus_coins')::integer;
  end if;
  if p_patch ? 'registration_reward_minor' then
    v_camp.registration_reward_minor := (p_patch ->> 'registration_reward_minor')::integer;
  end if;
  if p_patch ? 'first_call_reward_minor' then
    v_camp.first_call_reward_minor := (p_patch ->> 'first_call_reward_minor')::integer;
  end if;
  if p_patch ? 'spending_reward_minor' then
    v_camp.spending_reward_minor := (p_patch ->> 'spending_reward_minor')::integer;
  end if;
  if p_patch ? 'final_bonus_minor' then
    v_camp.final_bonus_minor := (p_patch ->> 'final_bonus_minor')::integer;
  end if;
  if p_patch ? 'min_call_seconds' then
    v_camp.min_call_seconds := (p_patch ->> 'min_call_seconds')::integer;
  end if;
  if p_patch ? 'min_spend_coins' then
    v_camp.min_spend_coins := (p_patch ->> 'min_spend_coins')::integer;
  end if;
  if p_patch ? 'max_referral_age_days' then
    v_camp.max_referral_age_days := (p_patch ->> 'max_referral_age_days')::smallint;
  end if;
  if p_patch ? 'eligible_countries' then
    v_camp.eligible_countries := case
      when jsonb_typeof(p_patch -> 'eligible_countries') = 'array'
        then array(select upper(btrim(x))
                   from jsonb_array_elements_text(p_patch -> 'eligible_countries') x)
      else null
    end;
  end if;
  if p_patch ? 'eligible_account_types' then
    v_camp.eligible_account_types := case
      when jsonb_typeof(p_patch -> 'eligible_account_types') = 'array'
        then array(select btrim(x)
                   from jsonb_array_elements_text(p_patch -> 'eligible_account_types') x)
      else array['user']::text[]
    end;
  end if;
  if p_patch ? 'leaderboard_enabled' then
    v_camp.leaderboard_enabled := (p_patch ->> 'leaderboard_enabled')::boolean;
  end if;
  if p_patch ? 'leaderboard_prize_coins' then
    v_camp.leaderboard_prize_coins := (p_patch ->> 'leaderboard_prize_coins')::integer;
  end if;
  if p_patch ? 'risk_review_threshold' then
    v_camp.risk_review_threshold := (p_patch ->> 'risk_review_threshold')::smallint;
  end if;
  if p_patch ? 'risk_hold_threshold' then
    v_camp.risk_hold_threshold := (p_patch ->> 'risk_hold_threshold')::smallint;
  end if;
  if p_patch ? 'share_base_url' then
    v_camp.share_base_url := btrim(p_patch ->> 'share_base_url');
  end if;

  v_camp.updated_by := (select auth.uid());

  update public.referral_campaigns
  set
    name = v_camp.name,
    status = v_camp.status,
    starts_at = v_camp.starts_at,
    ends_at = v_camp.ends_at,
    expiration_days = v_camp.expiration_days,
    registration_reward_coins = v_camp.registration_reward_coins,
    first_call_reward_coins = v_camp.first_call_reward_coins,
    spending_reward_coins = v_camp.spending_reward_coins,
    final_bonus_coins = v_camp.final_bonus_coins,
    registration_reward_minor = v_camp.registration_reward_minor,
    first_call_reward_minor = v_camp.first_call_reward_minor,
    spending_reward_minor = v_camp.spending_reward_minor,
    final_bonus_minor = v_camp.final_bonus_minor,
    min_call_seconds = v_camp.min_call_seconds,
    min_spend_coins = v_camp.min_spend_coins,
    max_referral_age_days = v_camp.max_referral_age_days,
    eligible_countries = v_camp.eligible_countries,
    eligible_account_types = v_camp.eligible_account_types,
    leaderboard_enabled = v_camp.leaderboard_enabled,
    leaderboard_prize_coins = v_camp.leaderboard_prize_coins,
    risk_review_threshold = v_camp.risk_review_threshold,
    risk_hold_threshold = v_camp.risk_hold_threshold,
    share_base_url = v_camp.share_base_url,
    updated_by = v_camp.updated_by
  where id = v_camp.id
  returning * into v_camp;

  -- Aşama kartlarındaki tutarlar kampanya ile aynı kalır; geçmiş
  -- ödüller kampanya değişiminden etkilenmez (referral_rewards snapshot).
  update public.referral_steps s
  set reward_coins = case s.kind
    when 'registration' then v_camp.registration_reward_coins
    when 'first_call' then v_camp.first_call_reward_coins
    when 'spending' then v_camp.spending_reward_coins
    else v_camp.final_bonus_coins
  end,
  reward_minor = case s.kind
    when 'registration' then v_camp.registration_reward_minor
    when 'first_call' then v_camp.first_call_reward_minor
    when 'spending' then v_camp.spending_reward_minor
    else v_camp.final_bonus_minor
  end
  where s.campaign_id = v_camp.id;

  if p_patch ? 'steps' and jsonb_typeof(p_patch -> 'steps') = 'array' then
    for v_step in select * from jsonb_array_elements(p_patch -> 'steps') loop
      v_kind := v_step ->> 'kind';
      if v_kind in ('registration', 'first_call', 'spending', 'final') then
        update public.referral_steps s
        set
          title = case
            when jsonb_typeof(v_step -> 'title') = 'object'
              then v_step -> 'title'
            else s.title
          end,
          description = case
            when jsonb_typeof(v_step -> 'description') = 'object'
              then v_step -> 'description'
            else s.description
          end
        where s.campaign_id = v_camp.id and s.kind = v_kind;
      end if;
    end loop;
  end if;

  perform public.admin_referral_audit(
    'campaign_update',
    null,
    null,
    v_before,
    to_jsonb(v_camp),
    p_reason
  );

  return public.admin_get_referral_campaign(v_camp.id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_review_referral(p_invitee uuid, p_action text, p_reason text, p_extend_days integer DEFAULT NULL::integer, p_clawback boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_inv public.invites;
  v_before jsonb;
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_reward public.referral_rewards;
  v_wallet public.coin_wallets;
  v_earn public.earnings_wallets;
  v_sum integer := 0;
  v_sum_minor integer := 0;
  v_adjustment_id uuid;
  v_reason text;
  v_after jsonb;
begin
  perform public.admin_require('invite.manage');

  if p_invitee is null then
    raise exception 'referral_not_found' using errcode = '22023';
  end if;
  if v_action not in ('approve', 'release', 'hold', 'reject', 'extend', 'refresh') then
    raise exception 'invalid_review_action' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee
  for update;

  if not found then
    raise exception 'referral_not_found' using errcode = '22023';
  end if;

  v_before := to_jsonb(v_inv);
  v_action := case when v_action = 'release' then 'approve' else v_action end;

  if v_action = 'approve' then
    update public.invites
    set
      review_status = 'approved',
      review_reason = left(btrim(p_reason), 500),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      reward_hold = false,
      flagged = false,
      flag_reason = null,
      updated_at = now()
    where invitee_id = p_invitee;

  elsif v_action = 'hold' then
    update public.invites
    set
      review_status = 'hold',
      review_reason = left(btrim(p_reason), 500),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      reward_hold = true,
      flagged = true,
      flag_reason = coalesce(flag_reason, 'admin_hold'),
      status = 'SUSPICIOUS',
      updated_at = now()
    where invitee_id = p_invitee;

  elsif v_action = 'reject' then
    update public.invites
    set
      review_status = 'rejected',
      review_reason = left(btrim(p_reason), 500),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      reward_hold = true,
      flagged = true,
      flag_reason = coalesce(flag_reason, 'admin_reject'),
      status = 'REJECTED',
      updated_at = now()
    where invitee_id = p_invitee;

    if coalesce(p_clawback, false) then
      -- Yalnızca gerçekten dağıtılmış promosyon bakiyesi geri alınır.
      -- Bonus bakiye yetersizse işlem tümüyle geri alınır; yönetici
      -- cüzdan aracıyla ayrıca düzeltme yapabilir.
      for v_reward in
        select * from public.referral_rewards
        where invite_id = p_invitee and status = 'credited'
        for update
      loop
        if coalesce(v_reward.amount_minor, 0) > 0 then
          -- Nakit (USD) ödül geri alınır; çekilebilir bakiye yeterli olmalı.
          perform public.ensure_finance_accounts(v_inv.inviter_id);
          select * into v_earn
          from public.earnings_wallets
          where user_id = v_inv.inviter_id
          for update;

          if v_earn.available_minor < v_reward.amount_minor then
            raise exception 'insufficient_available_for_clawback' using errcode = '22023';
          end if;

          v_reason := 'SIGO INVITE iade: ' || left(btrim(p_reason), 460);

          insert into public.admin_earnings_adjustments (
            actor_id, target_user_id, idempotency_key, before_minor, after_minor,
            delta_minor, currency, reason
          )
          values (
            (select auth.uid()),
            v_inv.inviter_id,
            'referral:clawback:' || v_reward.id::text,
            v_earn.available_minor,
            v_earn.available_minor - v_reward.amount_minor,
            -v_reward.amount_minor,
            'USD',
            v_reason
          )
          on conflict (idempotency_key) do nothing
          returning id into v_adjustment_id;

          if v_adjustment_id is not null then
            update public.earnings_wallets
            set
              available_minor = available_minor - v_reward.amount_minor,
              updated_at = now()
            where user_id = v_inv.inviter_id;
          end if;

          update public.referral_rewards
          set
            status = 'reversed',
            metadata = metadata || jsonb_build_object(
              'clawed_back_at', now(),
              'clawback_reason', left(btrim(p_reason), 500),
              'clawback_adjustment_id', v_adjustment_id
            )
          where id = v_reward.id;

          update public.referral_milestones
          set status = 'rejected'
          where invite_id = p_invitee and kind = v_reward.kind;

          v_sum_minor := v_sum_minor + v_reward.amount_minor;
        elsif coalesce(v_reward.coins, 0) > 0 then
          perform public.ensure_finance_accounts(v_inv.inviter_id);
          select * into v_wallet
          from public.coin_wallets
          where user_id = v_inv.inviter_id
          for update;

          if v_wallet.bonus_coins < v_reward.coins then
            raise exception 'insufficient_bonus_for_clawback' using errcode = '22023';
          end if;

          insert into public.coin_ledger (
            user_id, entry_type, coin_kind, delta, balance_before, balance_after,
            status, referral_reward_id, idempotency_key
          )
          values (
            v_inv.inviter_id,
            'referral_reward',
            'bonus',
            -v_reward.coins,
            v_wallet.bonus_coins,
            v_wallet.bonus_coins - v_reward.coins,
            'completed',
            v_reward.id,
            'referral:clawback:' || v_reward.id::text
          )
          on conflict (idempotency_key) do nothing;

          if found then
            update public.coin_wallets
            set bonus_coins = bonus_coins - v_reward.coins,
                updated_at = now()
            where user_id = v_inv.inviter_id;
          end if;

          update public.referral_rewards
          set
            status = 'reversed',
            metadata = metadata || jsonb_build_object(
              'clawed_back_at', now(),
              'clawback_reason', left(btrim(p_reason), 500)
            )
          where id = v_reward.id;

          update public.referral_milestones
          set status = 'rejected'
          where invite_id = p_invitee and kind = v_reward.kind;

          v_sum := v_sum + v_reward.coins;
        end if;
      end loop;

      update public.invites
      set
        total_reward_coins = greatest(total_reward_coins - v_sum, 0),
        total_reward_minor = greatest(total_reward_minor - v_sum_minor, 0)
      where invitee_id = p_invitee;
    end if;

  elsif v_action = 'extend' then
    if coalesce(p_extend_days, 0) < 1 or coalesce(p_extend_days, 0) > 90 then
      raise exception 'invalid_extension' using errcode = '22023';
    end if;

    update public.invites
    set
      expires_at = greatest(expires_at, now())
        + make_interval(days => p_extend_days),
      review_reason = left(btrim(p_reason), 500),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      updated_at = now()
    where invitee_id = p_invitee;

  else
    update public.invites
    set
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      review_reason = left(btrim(p_reason), 500)
    where invitee_id = p_invitee;
  end if;

  if v_action in ('approve', 'extend', 'refresh') then
    perform public.referral_refresh_invite(p_invitee, true);
  end if;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee;
  v_after := to_jsonb(v_inv);

  perform public.admin_referral_audit(
    'referral_' || v_action,
    p_invitee,
    v_inv.invitee_id,
    v_before,
    v_after,
    p_reason
  );

  return jsonb_build_object(
    'invitee_id', p_invitee,
    'action', v_action,
    'status', v_inv.status,
    'review_status', v_inv.review_status,
    'reward_hold', v_inv.reward_hold,
    'expires_at', v_inv.expires_at,
    'clawback_coins', case when v_action = 'reject' then v_sum else 0 end,
    'clawback_minor', case when v_action = 'reject' then v_sum_minor else 0 end,
    'total_reward_coins', v_inv.total_reward_coins,
    'total_reward_minor', v_inv.total_reward_minor
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.referral_refresh_invite(p_invitee uuid, p_admin boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_inv public.invites;
  v_camp public.referral_campaigns;
  v_risk integer := 0;
  v_flags jsonb := '{}'::jsonb;
  v_flag record;
  v_username text;
  v_first text;
  v_last text;
  v_bio text;
  v_avatar text;
  v_country text;
  v_onboarding boolean := false;
  v_account_status text := 'active';
  v_role text := 'user';
  v_birth date;
  v_email timestamptz;
  v_phone timestamptz;
  v_stage1 boolean := false;
  v_stage2 boolean := false;
  v_stage3 boolean := false;
  v_hold boolean := false;
  v_final_hold boolean := false;
  v_reward public.referral_rewards;
  v_milestone public.referral_milestones;
  v_call_id uuid;
  v_call_seconds integer := 0;
  v_call_charged integer := 0;
  v_spend bigint := 0;
  v_new_status text;
  v_r1 text;
  v_r2 text;
  v_r3 text;
  v_rf text;
  v_review text;
  v_old_rank integer;
  v_new_rank integer;
begin
  if p_invitee is null then
    return null;
  end if;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee
  for update;

  if not found then
    return null;
  end if;

  if v_inv.campaign_id is null then
    return jsonb_build_object('legacy', true, 'status', v_inv.status);
  end if;

  select * into v_camp
  from public.referral_campaigns
  where id = v_inv.campaign_id;

  if not found then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtext('referral:' || p_invitee::text));

  if v_inv.review_status = 'rejected' then
    return jsonb_build_object('status', v_inv.status, 'rejected', true);
  end if;

  -- Davetli hesabını sildiyse ya da silme sürecine girdiyse kalan ödüller
  -- iptal edilir; silinmiş hesap yeni aşama tamamlayamaz.
  if exists (
    select 1 from public.account_deletions
    where user_id = p_invitee and phase <> 'cancelled'
  ) or exists (
    select 1 from public.self_deleted_users
    where user_id = p_invitee
  ) then
    perform public.referral_handle_invitee_deletion(p_invitee);
    return jsonb_build_object(
      'status', 'REJECTED', 'rejected', true, 'account_deleted', true
    );
  end if;

  if now() > v_inv.expires_at
     and v_inv.status not in ('COMPLETED', 'REWARD_DISTRIBUTED')
     and not p_admin then
    if v_inv.status <> 'EXPIRED' then
      update public.invites
      set
        status = 'EXPIRED',
        expired_at = coalesce(expired_at, now()),
        updated_at = now()
      where invitee_id = p_invitee
        and status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED');

      select username into v_username from public.profiles where id = p_invitee;
      perform public.referral_notify(
        v_inv.inviter_id, p_invitee, p_invitee, v_username,
        'expired', 0, 'referral_expired:' || p_invitee::text
      );
    end if;
    return jsonb_build_object('status', 'EXPIRED', 'expired', true);
  end if;

  select
    u.email_confirmed_at,
    u.phone_confirmed_at,
    p.username,
    p.first_name,
    p.last_name,
    p.bio,
    p.avatar_url,
    p.country_code,
    pp.onboarding_completed,
    pp.status::text,
    pp.role::text,
    pp.birth_date
  into
    v_email,
    v_phone,
    v_username,
    v_first,
    v_last,
    v_bio,
    v_avatar,
    v_country,
    v_onboarding,
    v_account_status,
    v_role,
    v_birth
  from auth.users u
  join public.profiles p on p.id = u.id
  join public.profiles_private pp on pp.user_id = u.id
  where u.id = p_invitee;

  if not found then
    perform public.referral_handle_invitee_deletion(p_invitee);
    return jsonb_build_object(
      'status', 'REJECTED', 'rejected', true, 'account_deleted', true
    );
  end if;

  -- Risk yeniden hesaplanır; skor düşse bile yönetici onayı olmadan
  -- daha önce konan ödül bekletmesi kaldırılmaz.
  select r.risk_score, r.risk_flags
  into v_risk, v_flags
  from public.referral_risk_score(p_invitee) r;

  v_risk := coalesce(v_risk, 0);
  v_flags := coalesce(v_flags, '{}'::jsonb);

  update public.invites
  set
    risk_score = v_risk,
    risk_flags = v_flags,
    last_refreshed_at = now(),
    attributed_at = coalesce(attributed_at, created_at)
  where invitee_id = p_invitee;

  for v_flag in select key, value from jsonb_each_text(v_flags) loop
    if not exists (
      select 1 from public.referral_risk_events
      where invite_id = p_invitee and event_type = v_flag.key
    ) then
      insert into public.referral_risk_events (
        invite_id, user_id, event_type, severity, details
      )
      values (
        p_invitee, p_invitee, v_flag.key, (v_flag.value)::smallint,
        jsonb_build_object('campaign_code', v_camp.code)
      );
    end if;
  end loop;

  if v_inv.status in ('COMPLETED', 'REWARD_DISTRIBUTED') then
    -- Tamamlanmış davetlerde geç gelen risk sinyali durumu geri düşürmez;
    -- şüpheli durum yalnızca yönetici kararıyla ayrıca ele alınır.
    v_hold := false;
  elsif v_inv.review_status = 'approved' then
    v_hold := false;
  else
    -- İnceleme eşiği (ör. 40) tek başına ilk üç aşamayı kilitlemez;
    -- yalnızca final bonusunu bekletir. İlk üç aşama için açık ödül
    -- bekletmesi veya yüksek risk eşiği (ör. 70) gerekir.
    v_hold := v_inv.reward_hold
      or v_risk >= v_camp.risk_hold_threshold;
  end if;

  if v_inv.status not in ('COMPLETED', 'REWARD_DISTRIBUTED')
     and v_inv.review_status = 'none'
     and v_risk >= v_camp.risk_review_threshold then
    update public.invites
    set review_status = 'pending'
    where invitee_id = p_invitee;

    perform public.referral_notify(
      v_inv.inviter_id, p_invitee, p_invitee, v_username,
      'under_review', 0, 'referral_under_review:' || p_invitee::text
    );
  end if;

  if v_hold then
    update public.invites
    set
      reward_hold = true,
      flagged = true,
      flag_reason = coalesce(flag_reason, 'referral_risk'),
      review_status = case
        when review_status in ('approved', 'rejected') then review_status
        else 'pending'
      end,
      status = case when status = 'REJECTED' then status else 'SUSPICIOUS' end,
      updated_at = now()
    where invitee_id = p_invitee;

    perform public.referral_notify(
      v_inv.inviter_id, p_invitee, p_invitee, v_username,
      'under_review', 0, 'referral_under_review:' || p_invitee::text
    );
  end if;

  -- Aşama 1: kayıt, iletişim doğrulaması, profil ve yaş.
  v_stage1 :=
    (v_email is not null or v_phone is not null)
    and coalesce(v_onboarding, false)
    and v_account_status = 'active'
    and v_birth is not null
    and v_birth <= (current_date - interval '18 years')::date
    and not exists (
      select 1 from public.age_verifications
      where user_id = p_invitee and status::text in ('failed', 'restricted')
    )
    and btrim(coalesce(v_first, '')) <> ''
    and btrim(coalesce(v_last, '')) <> ''
    and btrim(coalesce(v_bio, '')) <> ''
    and btrim(coalesce(v_avatar, '')) <> ''
    and v_role = any(v_camp.eligible_account_types)
    and (
      v_camp.eligible_countries is null
      or (v_country is not null and v_country = any(v_camp.eligible_countries))
    );

  -- Aşama 2: sunucuda kapatılmış ve faturalanmış, yeterince uzun ilk çağrı.
  select
    c.id,
    greatest(coalesce(c.duration_seconds, 0), coalesce(c.billed_seconds, 0)),
    cc.charged_coins
  into v_call_id, v_call_seconds, v_call_charged
  from public.calls c
  join public.call_charges cc on cc.call_id = c.id
  where (c.caller_id = p_invitee or c.callee_id = p_invitee)
    and c.status = 'ended'
    and c.answered_at is not null
    and greatest(
      coalesce(c.duration_seconds, 0),
      coalesce(c.billed_seconds, 0)
    ) >= v_camp.min_call_seconds
    and cc.charged_coins > 0
    and c.created_at >= v_inv.created_at
    and c.created_at <= v_inv.expires_at
    and c.caller_id <> c.callee_id
    and not exists (
      select 1
      from public.user_devices d1
      join public.user_devices d2 on d2.device_hash = d1.device_hash
      where d1.user_id = p_invitee
        and d2.user_id = case
          when c.caller_id = p_invitee then c.callee_id
          else c.caller_id
        end
    )
  order by c.created_at
  limit 1;

  -- Hesap askıya alınmış / pasif hale geldiyse iletişim ve harcama
  -- aşamaları ilerlemez; hesap yeniden aktif olunca kaldığı yerden sürer.
  v_stage2 := v_call_id is not null and v_account_status = 'active';

  -- Aşama 3: satın alınmış coin harcaması; iadeler düşülür.
  select coalesce(sum(
    case when l.entry_type::text = 'refund' then l.delta else -l.delta end
  ), 0)
  into v_spend
  from public.coin_ledger l
  where l.user_id = p_invitee
    and l.coin_kind = 'purchased'
    and l.status = 'completed'
    and l.entry_type::text in ('call_spend', 'gift_spend', 'frame_purchase', 'refund')
    and l.created_at >= v_inv.created_at
    and l.created_at <= v_inv.expires_at;

  v_stage3 := v_spend >= v_camp.min_spend_coins
    and v_account_status = 'active';

  -- Aşama 1 tamamlandı bildirimi (ödül bekletilse de bir kez gider).
  if v_stage1
     and not exists (
       select 1 from public.referral_milestones
       where invite_id = p_invitee and kind = 'registration'
     ) then
    perform public.referral_notify(
      v_inv.inviter_id, p_invitee, p_invitee, v_username,
      'registration_completed', 0, 'referral_registration_completed:' || p_invitee::text
    );
  end if;

  -- Aşama 1 ödülü.
  if v_stage1 then
    select * into v_reward
    from public.referral_rewards
    where invite_id = p_invitee and kind = 'registration';

    if not found then
      perform public.referral_award(
        p_invitee, v_camp, 'registration', v_hold,
        jsonb_build_object(
          'email_verified', v_email is not null,
          'phone_verified', v_phone is not null,
          'onboarding', v_onboarding
        )
      );
    elsif v_reward.status = 'held'
          and (not v_hold or v_inv.review_status = 'approved' or p_admin) then
      perform public.referral_credit_reward(v_reward.id);
    elsif v_reward.status = 'failed'
          and (v_inv.review_status = 'approved' or p_admin or v_reward.attempts < 5) then
      perform public.referral_credit_reward(v_reward.id);
    end if;
  end if;

  -- Aşama 2 ödülü ve tamamlanma bildirimi.
  if v_stage2 then
    if not exists (
      select 1 from public.referral_milestones
      where invite_id = p_invitee and kind = 'first_call'
    ) then
      perform public.referral_notify(
        v_inv.inviter_id, p_invitee, p_invitee, v_username,
        'call_completed', 0, 'referral_call_completed:' || p_invitee::text
      );
    end if;

    select * into v_reward
    from public.referral_rewards
    where invite_id = p_invitee and kind = 'first_call';

    if not found then
      perform public.referral_award(
        p_invitee, v_camp, 'first_call', v_hold,
        jsonb_build_object(
          'call_id', v_call_id,
          'seconds', v_call_seconds,
          'charged_coins', v_call_charged
        )
      );
    elsif v_reward.status = 'held'
          and (not v_hold or v_inv.review_status = 'approved' or p_admin) then
      perform public.referral_credit_reward(v_reward.id);
    elsif v_reward.status = 'failed'
          and (v_inv.review_status = 'approved' or p_admin or v_reward.attempts < 5) then
      perform public.referral_credit_reward(v_reward.id);
    end if;
  end if;

  -- Aşama 3 ödülü ve tamamlanma bildirimi.
  if v_stage3 then
    if not exists (
      select 1 from public.referral_milestones
      where invite_id = p_invitee and kind = 'spending'
    ) then
      perform public.referral_notify(
        v_inv.inviter_id, p_invitee, p_invitee, v_username,
        'spending_completed', 0, 'referral_spending_completed:' || p_invitee::text
      );
    end if;

    select * into v_reward
    from public.referral_rewards
    where invite_id = p_invitee and kind = 'spending';

    if not found then
      perform public.referral_award(
        p_invitee, v_camp, 'spending', v_hold,
        jsonb_build_object('purchased_spend', v_spend)
      );
    elsif v_reward.status = 'held'
          and (not v_hold or v_inv.review_status = 'approved' or p_admin) then
      perform public.referral_credit_reward(v_reward.id);
    elsif v_reward.status = 'failed'
          and (v_inv.review_status = 'approved' or p_admin or v_reward.attempts < 5) then
      perform public.referral_credit_reward(v_reward.id);
    end if;
  end if;

  -- Final: ilk üç aşama tamamlanmış olmalı. İnceleme varsa yalnızca final bekletilir.
  v_final_hold := v_hold
    or (v_inv.review_status <> 'approved' and (
      v_inv.review_status in ('pending', 'hold')
      or v_risk >= v_camp.risk_review_threshold
    ));

  if v_stage1 and v_stage2 and v_stage3 then
    select status into v_r1
    from public.referral_rewards
    where invite_id = p_invitee and kind = 'registration';
    select status into v_r2
    from public.referral_rewards
    where invite_id = p_invitee and kind = 'first_call';
    select status into v_r3
    from public.referral_rewards
    where invite_id = p_invitee and kind = 'spending';

    if coalesce(v_r1, '') not in ('credited', 'held')
       or coalesce(v_r2, '') not in ('credited', 'held')
       or coalesce(v_r3, '') not in ('credited', 'held') then
      v_final_hold := true;
    end if;

    select * into v_reward
    from public.referral_rewards
    where invite_id = p_invitee and kind = 'final';

    if not found then
      if v_final_hold then
        perform public.referral_notify(
          v_inv.inviter_id, p_invitee, p_invitee, v_username,
          'under_review', 0, 'referral_under_review:' || p_invitee::text
        );
      else
        perform public.referral_notify(
          v_inv.inviter_id, p_invitee, p_invitee, v_username,
          'referral_completed', 0, 'referral_completed:' || p_invitee::text
        );
        perform public.referral_award(
          p_invitee, v_camp, 'final', false,
          jsonb_build_object(
            'registration_reward', v_r1,
            'call_reward', v_r2,
            'spending_reward', v_r3
          )
        );
      end if;
    elsif v_reward.status = 'held'
          and not v_final_hold then
      perform public.referral_credit_reward(v_reward.id);
    elsif v_reward.status = 'failed'
          and (v_inv.review_status = 'approved' or p_admin or v_reward.attempts < 5) then
      perform public.referral_credit_reward(v_reward.id);
    end if;
  end if;

  select status into v_r1
  from public.referral_rewards
  where invite_id = p_invitee and kind = 'registration';
  select status into v_r2
  from public.referral_rewards
  where invite_id = p_invitee and kind = 'first_call';
  select status into v_r3
  from public.referral_rewards
  where invite_id = p_invitee and kind = 'spending';
  select status into v_rf
  from public.referral_rewards
  where invite_id = p_invitee and kind = 'final';

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee;
  v_review := v_inv.review_status;

  if v_review = 'rejected' then
    v_new_status := 'REJECTED';
  elsif v_rf = 'credited' then
    v_new_status := 'REWARD_DISTRIBUTED';
  elsif v_hold then
    v_new_status := 'SUSPICIOUS';
  elsif v_stage1 and v_stage2 and v_stage3 then
    v_new_status := 'FINAL_REVIEW';
  elsif v_stage3 then
    v_new_status := 'SPENDING_COMPLETED';
  elsif v_stage2 then
    v_new_status := 'SPENDING_PENDING';
  elsif v_stage1 then
    v_new_status := case
      when v_r1 = 'credited' then 'FIRST_CALL_PENDING'
      else 'PROFILE_COMPLETED'
    end;
  elsif v_email is not null or v_phone is not null then
    v_new_status := 'CONTACT_VERIFIED';
  else
    v_new_status := 'REGISTERED';
  end if;

  v_old_rank := public.referral_status_rank(v_inv.status);
  v_new_rank := public.referral_status_rank(v_new_status);

  if v_new_status <> v_inv.status
     and (
       v_inv.status in ('SUSPICIOUS', 'REJECTED', 'EXPIRED')
       or v_new_rank >= v_old_rank
     ) then
    update public.invites
    set status = v_new_status, updated_at = now()
    where invitee_id = p_invitee;
  end if;

  update public.invites
  set last_refreshed_at = now()
  where invitee_id = p_invitee;

  -- Dönen durum, gerçekten yazılmış olan durumdur; bekçi nedeniyle
  -- uygulanmamış bir geçiş istemciye bildirilmez.
  select status into v_new_status
  from public.invites
  where invitee_id = p_invitee;

  return jsonb_build_object(
    'status', v_new_status,
    'stages', jsonb_build_object(
      'registration', v_stage1,
      'first_call', v_stage2,
      'spending', v_stage3,
      'final', v_rf = 'credited'
    ),
    'spend_coins', v_spend,
    'call_seconds', v_call_seconds,
    'risk_score', v_risk,
    'risk_flags', v_flags,
    'reward_hold', v_hold,
    'final_hold', v_final_hold,
    'total_reward_coins', v_inv.total_reward_coins,
    'total_reward_minor', v_inv.total_reward_minor
  );
end;
$function$;

revoke all on function public.referral_notify_cash(uuid, uuid, uuid, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.referral_notify_cash(uuid, uuid, uuid, text, text, integer, text) to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270518000000', 'referral_cash_rewards')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
