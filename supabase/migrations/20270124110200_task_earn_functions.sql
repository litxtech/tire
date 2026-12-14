-- Task & Earn: sunucu tarafı iş kuralları ve kullanıcı RPC'leri.
--
-- Tüm ödüller sunucuda, mevcut coin cüzdanına bonus coin olarak yazılır.
-- İstemci tutar, limit veya durum belirleyemez; yalnızca kanıt ve form verisi
-- gönderir. Kanıtlar özel kovada tutulur ve yalnızca sahibine/yetkiliye açılır.

begin;

-- ---------------------------------------------------------------------------
-- Yardımcılar
-- ---------------------------------------------------------------------------

create or replace function public.task_earn_rule(p_task_id uuid)
returns public.task_reward_rules
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rule public.task_reward_rules;
begin
  select * into v_rule from public.task_reward_rules where task_id = p_task_id;
  if not found then
    v_rule.task_id := p_task_id;
    v_rule.daily_submission_limit := 1;
    v_rule.monthly_submission_limit := 3;
    v_rule.lifetime_submission_limit := 10;
    v_rule.daily_reward_coins_limit := 0;
    v_rule.monthly_reward_coins_limit := 0;
    v_rule.lifetime_reward_coins_limit := 0;
    v_rule.hold_hours := 0;
    v_rule.max_per_hour := 5;
    v_rule.min_text_length := 0;
    v_rule.max_text_length := 4000;
    v_rule.max_evidence_count := 3;
    v_rule.auto_approve := false;
    v_rule.allow_appeal := true;
    v_rule.appeal_window_days := 14;
    v_rule.metadata := '{}'::jsonb;
  end if;
  return v_rule;
end;
$$;

revoke all on function public.task_earn_rule(uuid) from public, anon, authenticated;

create or replace function public.task_earn_text_length(p_body text, p_form jsonb)
returns integer
language sql
immutable
as $$
  select
    char_length(btrim(coalesce(p_body, '')))
    + coalesce((
      select sum(char_length(btrim(value)))::int
      from jsonb_each_text(coalesce(p_form, '{}'::jsonb))
      where value is not null
    ), 0);
$$;

revoke all on function public.task_earn_text_length(text, jsonb) from public, anon, authenticated;

create or replace function public.task_earn_targets_user(
  p_task public.tasks,
  p_uid uuid,
  p_at timestamptz default now()
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_language text;
begin
  if p_uid is null or p_task.earn_category is null then
    return false;
  end if;
  if not public.task_targets_user(p_task, p_uid, p_at) then
    return false;
  end if;

  if p_task.language_codes is not null and cardinality(p_task.language_codes) > 0 then
    select pp.language into v_language
    from public.profiles_private pp
    where pp.user_id = p_uid;
    if v_language is null or not (v_language = any (p_task.language_codes)) then
      return false;
    end if;
  end if;

  return true;
end;
$$;

revoke all on function public.task_earn_targets_user(public.tasks, uuid, timestamptz)
  from public, anon, authenticated;

create or replace function public.task_earn_condition_complete(p_task public.tasks, p_uid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer := 0;
begin
  if p_task.condition_type = 'first_post' then
    return exists (
      select 1 from public.feed_posts fp
      where fp.user_id = p_uid
        and fp.status in ('visible', 'under_review')
    );
  end if;

  v_count := public.task_progress_count(
    p_task, p_uid, now() - interval '400 days', now() + interval '1 day'
  );
  return v_count >= greatest(p_task.target_count, 1);
end;
$$;

revoke all on function public.task_earn_condition_complete(public.tasks, uuid)
  from public, anon, authenticated;

create or replace function public.task_earn_counts(p_uid uuid, p_task_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_day_start timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v_month_start timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  v_daily integer;
  v_monthly integer;
  v_lifetime integer;
  v_hour integer;
  v_daily_coins bigint;
  v_monthly_coins bigint;
  v_lifetime_coins bigint;
begin
  select
    count(*) filter (where s.submitted_at >= v_day_start),
    count(*) filter (where s.submitted_at >= v_month_start),
    count(*),
    count(*) filter (where s.submitted_at >= now() - interval '1 hour')
  into v_daily, v_monthly, v_lifetime, v_hour
  from public.task_submissions s
  where s.user_id = p_uid and s.task_id = p_task_id and s.status <> 'cancelled';

  select
    coalesce(sum(r.coins) filter (where r.credited_at >= v_day_start), 0),
    coalesce(sum(r.coins) filter (where r.credited_at >= v_month_start), 0),
    coalesce(sum(r.coins) filter (where r.status = 'credited'), 0)
  into v_daily_coins, v_monthly_coins, v_lifetime_coins
  from public.task_reward_ledger r
  where r.user_id = p_uid and r.task_id = p_task_id;

  return jsonb_build_object(
    'daily_submitted', coalesce(v_daily, 0),
    'monthly_submitted', coalesce(v_monthly, 0),
    'lifetime_submitted', coalesce(v_lifetime, 0),
    'hour_submitted', coalesce(v_hour, 0),
    'daily_coins', coalesce(v_daily_coins, 0),
    'monthly_coins', coalesce(v_monthly_coins, 0),
    'lifetime_coins', coalesce(v_lifetime_coins, 0)
  );
end;
$$;

revoke all on function public.task_earn_counts(uuid, uuid) from public, anon, authenticated;

create or replace function public.task_earn_shared_device(p_uid uuid, p_other uuid default null)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_uid is null then
    return false;
  end if;

  if p_other is not null then
    return exists (
      select 1
      from public.user_devices a
      join public.user_devices b on b.device_hash = a.device_hash
      where a.user_id = p_uid and b.user_id = p_other
    );
  end if;

  return exists (
    select 1
    from public.user_devices a
    join public.user_devices b on b.device_hash = a.device_hash
    where a.user_id = p_uid and b.user_id <> p_uid
  );
end;
$$;

revoke all on function public.task_earn_shared_device(uuid, uuid)
  from public, anon, authenticated;

create or replace function public.task_earn_risk(
  p_uid uuid,
  p_task_id uuid,
  p_body text,
  p_device_hash text
)
returns table (score smallint, flags jsonb)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_text text := lower(btrim(coalesce(p_body, '')));
  v_flags jsonb := '{}'::jsonb;
  v_score integer := 0;
  v_dup boolean := false;
  v_shared boolean := false;
begin
  if char_length(v_text) >= 40 then
    select exists (
      select 1 from public.task_submissions s
      where s.task_id = p_task_id
        and s.user_id <> p_uid
        and s.status not in ('cancelled', 'rejected')
        and lower(btrim(coalesce(s.body, ''))) = v_text
    ) into v_dup;
  end if;

  if v_dup then
    v_flags := v_flags || jsonb_build_object('reused_text', true);
    v_score := v_score + 40;
  end if;

  if p_device_hash is not null and p_device_hash ~ '^[a-f0-9]{64}$' then
    select exists (
      select 1 from public.user_devices d
      where d.device_hash = p_device_hash and d.user_id <> p_uid
    ) into v_shared;
  else
    v_shared := public.task_earn_shared_device(p_uid, null);
  end if;

  if v_shared then
    v_flags := v_flags || jsonb_build_object('shared_device', true);
    v_score := v_score + 50;
  end if;

  return query select least(v_score, 100)::smallint, v_flags;
end;
$$;

revoke all on function public.task_earn_risk(uuid, uuid, text, text)
  from public, anon, authenticated;

create or replace function public.task_earn_notify(
  p_uid uuid,
  p_kind text,
  p_dedupe text,
  p_payload jsonb
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.task_notifications (user_id, kind, payload, dedupe_key)
  values (
    p_uid,
    p_kind,
    coalesce(p_payload, '{}'::jsonb)
      || jsonb_build_object('deep_link', coalesce(p_payload ->> 'deep_link', '/tasks')),
    p_dedupe
  )
  on conflict (dedupe_key) do nothing;
$$;

revoke all on function public.task_earn_notify(uuid, text, text, jsonb)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Atomik ödül yazımı
-- ---------------------------------------------------------------------------

create or replace function public.task_earn_credit(
  p_user_id uuid,
  p_task_id uuid,
  p_submission_id uuid,
  p_role text,
  p_counterpart uuid,
  p_claim_key text,
  p_amount integer default null,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_task public.tasks;
  v_rule public.task_reward_rules;
  v_reward public.task_reward_ledger;
  v_wallet public.coin_wallets;
  v_coins integer;
  v_ledger_id uuid;
  v_credit boolean := true;
  v_hold boolean := false;
  v_lifetime bigint;
  v_existing_ledger public.coin_ledger;
  v_new boolean := false;
begin
  if p_user_id is null or p_task_id is null then
    raise exception 'task_earn_invalid' using errcode = '22023';
  end if;
  if p_claim_key is null or char_length(p_claim_key) < 8 then
    raise exception 'task_earn_invalid_claim' using errcode = '22023';
  end if;

  select * into v_task from public.tasks where id = p_task_id;
  if not found or v_task.earn_category is null then
    raise exception 'task_not_found' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('task_earn:' || p_claim_key, 0));

  select * into v_reward
  from public.task_reward_ledger
  where claim_key = p_claim_key;

  if found then
    if v_reward.status = 'credited' then
      return jsonb_build_object(
        'credited', false,
        'already_claimed', true,
        'held', false,
        'coins', v_reward.coins,
        'reward_id', v_reward.id,
        'ledger_id', v_reward.coin_ledger_id
      );
    end if;
    if v_reward.status in ('failed', 'reversed') and not coalesce(p_force, false) then
      return jsonb_build_object(
        'credited', false,
        'already_claimed', true,
        'held', false,
        'failed', true,
        'coins', 0,
        'reward_id', v_reward.id
      );
    end if;
    if v_reward.status = 'held' and not coalesce(p_force, false) then
      return jsonb_build_object(
        'credited', false,
        'already_claimed', false,
        'held', true,
        'coins', v_reward.coins,
        'reward_id', v_reward.id
      );
    end if;
  end if;

  v_coins := greatest(1, least(coalesce(p_amount, v_reward.coins, v_task.reward_coins), 100000));
  v_rule := public.task_earn_rule(p_task_id);

  if coalesce(p_force, false) = false then
    if v_rule.lifetime_reward_coins_limit > 0 then
      select coalesce(sum(r.coins), 0) into v_lifetime
      from public.task_reward_ledger r
      where r.user_id = p_user_id and r.task_id = p_task_id and r.status = 'credited';
      if v_lifetime + v_coins > v_rule.lifetime_reward_coins_limit then
        raise exception 'task_earn_limit_reached' using errcode = '54000';
      end if;
    end if;

    if v_rule.daily_reward_coins_limit > 0 and not coalesce(p_force, false) then
      select coalesce(sum(r.coins), 0) into v_lifetime
      from public.task_reward_ledger r
      where r.user_id = p_user_id and r.task_id = p_task_id
        and r.status = 'credited'
        and r.credited_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
      if v_lifetime + v_coins > v_rule.daily_reward_coins_limit then
        raise exception 'task_earn_daily_limit' using errcode = '54000';
      end if;
    end if;

    if v_rule.monthly_reward_coins_limit > 0 and not coalesce(p_force, false) then
      select coalesce(sum(r.coins), 0) into v_lifetime
      from public.task_reward_ledger r
      where r.user_id = p_user_id and r.task_id = p_task_id
        and r.status = 'credited'
        and r.credited_at >= date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
      if v_lifetime + v_coins > v_rule.monthly_reward_coins_limit then
        raise exception 'task_earn_monthly_limit' using errcode = '54000';
      end if;
    end if;

    if public.task_earn_shared_device(p_user_id, p_counterpart)
       or exists (
         select 1 from public.task_fraud_flags f
         where f.user_id = p_user_id and f.status = 'open' and f.severity >= 70
       ) then
      v_credit := false;
      v_hold := true;
    end if;
  end if;

  if v_hold then
    insert into public.task_reward_ledger (
      user_id, task_id, submission_id, campaign_id, role, counterpart_user_id,
      coins, status, claim_key, risk_flags
    )
    values (
      p_user_id, p_task_id, p_submission_id, v_task.campaign_id, coalesce(p_role, 'user'),
      p_counterpart, v_coins, 'held', p_claim_key, '{"hold": true}'::jsonb
    )
    on conflict (claim_key) do update
    set status = 'held',
        coins = excluded.coins,
        risk_flags = excluded.risk_flags
    returning * into v_reward;

    insert into public.task_user_progress (
      user_id, task_id, status, last_submission_id
    )
    values (p_user_id, p_task_id, 'under_review', p_submission_id)
    on conflict (user_id, task_id) do update
    set status = 'under_review',
        last_submission_id = coalesce(excluded.last_submission_id, task_user_progress.last_submission_id),
        updated_at = now();

    perform public.task_earn_notify(
      p_user_id, 'reward_held',
      'task_earn_held:' || p_claim_key,
      jsonb_build_object(
        'task_id', p_task_id,
        'title', v_task.title,
        'coins', v_coins,
        'submission_id', p_submission_id
      )
    );

    return jsonb_build_object(
      'credited', false,
      'held', true,
      'already_claimed', false,
      'coins', v_coins,
      'reward_id', v_reward.id
    );
  end if;

  perform public.ensure_finance_accounts(p_user_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'wallet_not_found' using errcode = 'P0001';
  end if;

  if v_reward.id is null then
    insert into public.task_reward_ledger (
      user_id, task_id, submission_id, campaign_id, role, counterpart_user_id,
      coins, status, claim_key, risk_flags
    )
    values (
      p_user_id, p_task_id, p_submission_id, v_task.campaign_id, coalesce(p_role, 'user'),
      p_counterpart, v_coins, 'pending', p_claim_key, '{}'::jsonb
    )
    returning * into v_reward;
    v_new := true;
  else
    update public.task_reward_ledger
    set status = 'pending',
        coins = v_coins,
        submission_id = coalesce(p_submission_id, submission_id),
        updated_at = now()
    where id = v_reward.id
    returning * into v_reward;
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, task_earn_reward_id, idempotency_key
  )
  values (
    p_user_id, 'task_reward', 'bonus', v_coins,
    v_wallet.bonus_coins, v_wallet.bonus_coins + v_coins,
    'completed', v_reward.id, 'task_earn:' || p_claim_key
  )
  on conflict (idempotency_key) do nothing
  returning id into v_ledger_id;

  if v_ledger_id is null then
    select * into v_existing_ledger
    from public.coin_ledger
    where idempotency_key = 'task_earn:' || p_claim_key;

    update public.task_reward_ledger
    set status = 'credited',
        coin_ledger_id = v_existing_ledger.id,
        credited_at = coalesce(credited_at, now())
    where id = v_reward.id;

    return jsonb_build_object(
      'credited', false,
      'already_claimed', true,
      'held', false,
      'coins', v_existing_ledger.delta,
      'reward_id', v_reward.id,
      'ledger_id', v_existing_ledger.id
    );
  end if;

  update public.coin_wallets
  set bonus_coins = bonus_coins + v_coins,
      updated_at = now()
  where user_id = p_user_id;

  update public.task_reward_ledger
  set status = 'credited',
      coin_ledger_id = v_ledger_id,
      credited_at = now()
  where id = v_reward.id
  returning * into v_reward;

  if p_submission_id is not null then
    update public.task_submissions
    set status = 'rewarded',
        coins_awarded = v_coins,
        reward_ledger_id = v_reward.id,
        decided_at = coalesce(decided_at, now()),
        first_reviewed_at = coalesce(first_reviewed_at, now())
    where id = p_submission_id and user_id = p_user_id;
  end if;

  insert into public.task_user_progress (
    user_id, task_id, status, rewarded_count, total_coins,
    last_submission_id, last_submitted_at, last_rewarded_at
  )
  values (
    p_user_id, p_task_id, 'rewarded', 1, v_coins,
    p_submission_id, now(), now()
  )
  on conflict (user_id, task_id) do update
  set status = 'rewarded',
      rewarded_count = task_user_progress.rewarded_count + 1,
      total_coins = task_user_progress.total_coins + v_coins,
      last_submission_id = coalesce(excluded.last_submission_id, task_user_progress.last_submission_id),
      last_rewarded_at = now(),
      updated_at = now();

  insert into public.task_daily_limits (user_id, day, task_id, rewards_coins)
  values (p_user_id, (now() at time zone 'UTC')::date, p_task_id, v_coins)
  on conflict (user_id, day, task_id) do update
  set rewards_coins = task_daily_limits.rewards_coins + v_coins,
      updated_at = now();

  perform public.task_earn_notify(
    p_user_id, 'reward_credited',
    'task_earn_reward:' || v_reward.id::text,
    jsonb_build_object(
      'task_id', p_task_id,
      'submission_id', p_submission_id,
      'title', v_task.title,
      'coins', v_coins,
      'ledger_id', v_ledger_id,
      'reward_id', v_reward.id,
      'deep_link', '/tasks'
    )
  );

  return jsonb_build_object(
    'credited', true,
    'held', false,
    'already_claimed', false,
    'coins', v_coins,
    'reward_id', v_reward.id,
    'ledger_id', v_ledger_id,
    'bonus_balance', v_wallet.bonus_coins + v_coins
  );
end;
$$;

revoke all on function public.task_earn_credit(uuid, uuid, uuid, text, uuid, text, integer, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Davet eşleştirmesi (mevcut invites tablosuna ek Task & Earn ödülü)
-- ---------------------------------------------------------------------------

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
    p_invitee, v_invite.inviter_id, v_invite.invitee_id, v_invite.campaign_id,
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

revoke all on function public.task_earn_process_invite(uuid, boolean)
  from public, anon, authenticated;

create or replace function public.task_earn_process_user_invites(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
begin
  if p_uid is null then
    return;
  end if;

  for v_row in
    select i.invitee_id
    from public.invites i
    where i.invitee_id = p_uid or i.inviter_id = p_uid
    order by i.created_at desc
    limit 25
  loop
    begin
      perform public.task_earn_process_invite(v_row.invitee_id, false);
    exception when others then
      raise warning 'task earn invite processing failed for %: %', v_row.invitee_id, sqlerrm;
    end;
  end loop;
end;
$$;

revoke all on function public.task_earn_process_user_invites(uuid)
  from public, anon, authenticated;

create or replace function public.task_earn_on_invite_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    perform public.task_earn_process_invite(new.invitee_id, false);
  exception when others then
    raise warning 'task earn invite trigger failed for %: %', new.invitee_id, sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.task_earn_on_invite_change()
  from public, anon, authenticated;

drop trigger if exists task_earn_invite_process on public.invites;
create trigger task_earn_invite_process
after insert or update of status, verified_at, review_status, flagged, risk_score, reward_hold
on public.invites
for each row execute function public.task_earn_on_invite_change();

-- ---------------------------------------------------------------------------
-- Kanıt doğrulama
-- ---------------------------------------------------------------------------

create or replace function public.task_earn_add_evidence_rows(
  p_uid uuid,
  p_submission_id uuid,
  p_task public.tasks,
  p_rule public.task_reward_rules,
  p_evidence jsonb
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_kind text;
  v_path text;
  v_source text;
  v_hash text;
  v_mime text;
  v_size bigint;
  v_count integer := 0;
begin
  if p_evidence is null or jsonb_typeof(p_evidence) <> 'array' then
    if p_task.requires_evidence then
      raise exception 'evidence_required' using errcode = '22023';
    end if;
    return 0;
  end if;

  if jsonb_array_length(p_evidence) > p_rule.max_evidence_count then
    raise exception 'task_earn_too_many_evidence' using errcode = '22023';
  end if;

  if p_task.requires_evidence and jsonb_array_length(p_evidence) = 0 then
    raise exception 'evidence_required' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_evidence)
  loop
    v_kind := btrim(coalesce(v_item ->> 'kind', ''));
    v_path := btrim(coalesce(v_item ->> 'storage_path', ''));
    v_source := btrim(coalesce(v_item ->> 'source_url', ''));
    v_hash := lower(btrim(coalesce(v_item ->> 'content_hash', '')));
    v_mime := btrim(coalesce(v_item ->> 'mime_type', ''));
    v_size := nullif(v_item ->> 'size_bytes', '')::bigint;

    if v_kind not in ('image', 'video', 'document') then
      raise exception 'invalid_evidence_kind' using errcode = '22023';
    end if;
    if not (v_kind = any (p_task.evidence_kinds)) then
      raise exception 'evidence_kind_not_allowed' using errcode = '22023';
    end if;
    if v_path = '' then
      raise exception 'invalid_evidence_path' using errcode = '22023';
    end if;
    if v_path not like p_uid::text || '/' || p_submission_id::text || '/%' then
      raise exception 'invalid_evidence_path' using errcode = '22023';
    end if;
    if char_length(v_path) > 320 then
      raise exception 'invalid_evidence_path' using errcode = '22023';
    end if;
    if v_hash !~ '^[a-f0-9]{64}$' then
      raise exception 'invalid_evidence_hash' using errcode = '22023';
    end if;
    if v_size is null or v_size <= 0 or v_size > 26214400 then
      raise exception 'invalid_file_size' using errcode = '22023';
    end if;

    if v_kind = 'image' and v_mime not in ('image/jpeg', 'image/png', 'image/webp') then
      raise exception 'invalid_mime_type' using errcode = '22023';
    end if;
    if v_kind = 'video' and v_mime not in ('video/mp4', 'video/quicktime') then
      raise exception 'invalid_mime_type' using errcode = '22023';
    end if;
    if v_kind = 'document' and v_mime not in ('application/pdf') then
      raise exception 'invalid_mime_type' using errcode = '22023';
    end if;

    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'task-evidence' and o.name = v_path
    ) then
      raise exception 'evidence_not_uploaded' using errcode = '22023';
    end if;

    begin
      insert into public.task_submission_evidence (
        submission_id, user_id, kind, storage_path, source_url, mime_type,
        size_bytes, content_hash, width, height, duration_seconds, note
      )
      values (
        p_submission_id, p_uid, v_kind, v_path, nullif(v_source, ''), v_mime,
        v_size, v_hash,
        nullif(v_item ->> 'width', '')::int,
        nullif(v_item ->> 'height', '')::int,
        nullif(v_item ->> 'duration_seconds', '')::int,
        nullif(left(coalesce(v_item ->> 'note', ''), 1000), '')
      );
    exception when unique_violation then
      insert into public.task_fraud_flags (
        user_id, task_id, submission_id, flag_type, severity, details
      )
      values (
        p_uid, p_task.id, p_submission_id, 'duplicate_evidence', 80,
        jsonb_build_object('content_hash', v_hash)
      );
      raise exception 'evidence_already_used' using errcode = '22023';
    end;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.task_earn_add_evidence_rows(uuid, uuid, public.tasks, public.task_reward_rules, jsonb)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Kullanıcı RPC'leri
-- ---------------------------------------------------------------------------

create or replace function public.get_my_task_earn_board()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
  v_task public.tasks;
  v_rule public.task_reward_rules;
  v_counts jsonb;
  v_latest public.task_submissions;
  v_has_claim boolean;
  v_condition boolean;
  v_status text;
  v_can_submit boolean;
  v_can_claim boolean;
  v_limit_reached boolean;
  v_progress integer;
  v_tasks jsonb := '[]'::jsonb;
  v_wallet public.coin_wallets;
  v_summary jsonb;
  v_history jsonb;
  v_pending integer := 0;
  v_completed integer := 0;
  v_total_earned bigint := 0;
  v_unread integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.ensure_finance_accounts(v_uid);
  perform public.task_earn_process_user_invites(v_uid);

  select * into v_wallet from public.coin_wallets where user_id = v_uid;

  select coalesce(sum(r.coins), 0) into v_total_earned
  from public.task_reward_ledger r
  where r.user_id = v_uid and r.status = 'credited';

  select count(distinct r.task_id) into v_completed
  from public.task_reward_ledger r
  where r.user_id = v_uid and r.status = 'credited';

  select count(*) into v_pending
  from public.task_submissions s
  where s.user_id = v_uid and s.status in ('pending', 'in_review', 'evidence_needed');

  for v_task in
    select * from public.tasks
    where earn_category is not null and active and archived_at is null
    order by sort_order, created_at
  loop
    if not public.task_earn_targets_user(v_task, v_uid, v_now) then
      continue;
    end if;

    v_rule := public.task_earn_rule(v_task.id);
    v_counts := public.task_earn_counts(v_uid, v_task.id);
    v_condition := public.task_earn_condition_complete(v_task, v_uid);

    select * into v_latest
    from public.task_submissions s
    where s.user_id = v_uid and s.task_id = v_task.id
    order by s.submitted_at desc
    limit 1;

    if v_task.code = 'earn_invite_friend' then
      v_has_claim := exists (
        select 1 from public.task_referral_attributions a
        where a.inviter_id = v_uid and a.status = 'rewarded'
      );
    elsif v_task.code = 'earn_invite_welcome' then
      v_has_claim := exists (
        select 1 from public.task_referral_attributions a
        where a.invitee_id = v_uid and a.status = 'rewarded'
      );
    else
      v_has_claim := exists (
        select 1 from public.task_reward_ledger r
        where r.user_id = v_uid
          and r.task_id = v_task.id
          and r.claim_key = 'earn_auto:' || v_task.id::text || ':' || v_uid::text
      );
    end if;

    v_limit_reached :=
      (v_counts ->> 'daily_submitted')::int >= v_rule.daily_submission_limit
      or (v_counts ->> 'monthly_submitted')::int >= v_rule.monthly_submission_limit
      or (v_counts ->> 'lifetime_submitted')::int >= v_rule.lifetime_submission_limit
      or (v_counts ->> 'hour_submitted')::int >= v_rule.max_per_hour
      or (
        v_rule.lifetime_reward_coins_limit > 0
        and (v_counts ->> 'lifetime_coins')::bigint + v_task.reward_coins > v_rule.lifetime_reward_coins_limit
      );

    v_can_submit :=
      v_task.earn_action = 'submit'
      and not v_limit_reached
      and not exists (
        select 1 from public.task_submissions s
        where s.user_id = v_uid and s.task_id = v_task.id
          and s.status in ('pending', 'in_review', 'evidence_needed', 'appealed')
      );

    v_can_claim :=
      v_task.earn_action = 'claim'
      and v_condition
      and not v_has_claim
      and not v_limit_reached;

    v_status := case
      when v_latest.id is null then
        case
          when v_has_claim then 'rewarded'
          when v_can_claim then 'in_progress'
          when v_limit_reached then 'expired'
          else 'not_started'
        end
      when v_latest.status = 'rewarded' then 'rewarded'
      when v_latest.status = 'approved' then 'approved'
      when v_latest.status = 'rejected' then 'rejected'
      when v_latest.status = 'expired' then 'expired'
      when v_latest.status = 'evidence_needed' then 'evidence_needed'
      when v_latest.status = 'appealed' then 'under_review'
      else 'under_review'
    end;

    v_progress := case
      when v_task.code = 'earn_invite_friend' then (
        select count(*)::int from public.task_referral_attributions a
        where a.inviter_id = v_uid and a.status = 'rewarded'
      )
      when v_task.code = 'earn_invite_welcome' then (
        select count(*)::int from public.task_referral_attributions a
        where a.invitee_id = v_uid and a.status = 'rewarded'
      )
      when v_task.condition_type in ('profile_complete', 'first_post') then
        case when v_condition then 1 else 0 end
      else greatest(
        (v_counts ->> 'lifetime_submitted')::int,
        case when v_has_claim then 1 else 0 end
      )
    end;

    v_tasks := v_tasks || jsonb_build_array(jsonb_build_object(
      'id', v_task.id,
      'code', v_task.code,
      'category', v_task.earn_category,
      'mode', v_task.earn_mode,
      'action', v_task.earn_action,
      'title', v_task.title,
      'description', v_task.description,
      'instructions', v_task.instructions,
      'icon', v_task.icon,
      'image_url', v_task.image_url,
      'reward_coins', v_task.reward_coins,
      'sort_order', v_task.sort_order,
      'cta_label', v_task.cta_label,
      'cta_route', v_task.cta_route,
      'share_text', v_task.share_text,
      'share_url', v_task.share_url,
      'requires_evidence', v_task.requires_evidence,
      'evidence_kinds', v_task.evidence_kinds,
      'review_required', v_task.review_required,
      'language_codes', v_task.language_codes,
      'starts_at', v_task.starts_at,
      'ends_at', v_task.ends_at,
      'country_codes', v_task.country_codes,
      'status', v_status,
      'condition_complete', v_condition,
      'claimed', v_has_claim,
      'claimable', v_can_claim,
      'can_submit', v_can_submit,
      'limit_reached', v_limit_reached,
      'progress', least(v_progress, greatest(v_task.target_count, 1)),
      'target_count', greatest(v_task.target_count, 1),
      'counts', v_counts,
      'limits', jsonb_build_object(
        'daily_submission_limit', v_rule.daily_submission_limit,
        'monthly_submission_limit', v_rule.monthly_submission_limit,
        'lifetime_submission_limit', v_rule.lifetime_submission_limit,
        'hold_hours', v_rule.hold_hours,
        'min_text_length', v_rule.min_text_length,
        'max_text_length', v_rule.max_text_length,
        'max_evidence_count', v_rule.max_evidence_count,
        'allow_appeal', v_rule.allow_appeal
      ),
      'latest_submission', case when v_latest.id is null then null else jsonb_build_object(
        'id', v_latest.id,
        'status', v_latest.status,
        'submitted_at', v_latest.submitted_at,
        'review_eligible_at', v_latest.review_eligible_at,
        'decision_reason', v_latest.decision_reason,
        'coins_awarded', v_latest.coins_awarded,
        'appeal_deadline', v_latest.appeal_deadline,
        'suspicious', v_latest.suspicious
      ) end
    ));
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'task_id', r.task_id,
    'task_code', t.code,
    'title', t.title,
    'role', r.role,
    'coins', r.coins,
    'status', r.status,
    'submission_id', r.submission_id,
    'credited_at', r.credited_at,
    'created_at', r.created_at
  ) order by r.created_at desc), '[]'::jsonb)
  into v_history
  from (
    select * from public.task_reward_ledger
    where user_id = v_uid and status in ('credited', 'held')
    order by created_at desc
    limit 30
  ) r
  join public.tasks t on t.id = r.task_id;

  select count(*)::int into v_unread
  from public.task_notifications
  where user_id = v_uid and read_at is null;

  v_summary := jsonb_build_object(
    'total_earned', v_total_earned,
    'completed_tasks', v_completed,
    'pending_submissions', v_pending,
    'today_earned', (
      select coalesce(sum(r.coins), 0) from public.task_reward_ledger r
      where r.user_id = v_uid and r.status = 'credited'
        and r.credited_at >= date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC'
    )
  );

  return jsonb_build_object(
    'server_now', v_now,
    'wallet', jsonb_build_object(
      'purchased_coins', coalesce(v_wallet.purchased_coins, 0),
      'bonus_coins', coalesce(v_wallet.bonus_coins, 0),
      'total_coins', coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0)
    ),
    'summary', v_summary,
    'unread_notifications', v_unread,
    'tasks', v_tasks,
    'history', v_history,
    'campaigns', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'code', c.code, 'name', c.name,
        'description', c.description, 'ends_at', c.ends_at
      ) order by c.starts_at desc)
      from public.task_campaigns c
      where c.status = 'active' and c.starts_at <= v_now
        and (c.ends_at is null or c.ends_at > v_now)
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_my_task_earn_board() from public;
grant execute on function public.get_my_task_earn_board() to authenticated;

create or replace function public.get_my_task_earn_task(p_task_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_task public.tasks;
  v_rule public.task_reward_rules;
  v_submissions jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id and earn_category is not null and archived_at is null;
  if not found then
    raise exception 'task_not_found' using errcode = '22023';
  end if;
  if not public.task_earn_targets_user(v_task, v_uid, now()) then
    raise exception 'task_not_available' using errcode = '22023';
  end if;

  v_rule := public.task_earn_rule(v_task.id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id,
    'status', s.status,
    'attempt_no', s.attempt_no,
    'title', s.title,
    'body', s.body,
    'form', s.form,
    'submitted_at', s.submitted_at,
    'review_eligible_at', s.review_eligible_at,
    'decided_at', s.decided_at,
    'decision_reason', s.decision_reason,
    'coins_awarded', s.coins_awarded,
    'appeal_deadline', s.appeal_deadline,
    'suspicious', s.suspicious,
    'evidence', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'kind', e.kind,
        'storage_path', e.storage_path,
        'mime_type', e.mime_type,
        'size_bytes', e.size_bytes,
        'width', e.width,
        'height', e.height,
        'duration_seconds', e.duration_seconds,
        'note', e.note,
        'created_at', e.created_at
      ) order by e.created_at)
      from public.task_submission_evidence e
      where e.submission_id = s.id
    ), '[]'::jsonb),
    'appeal', (
      select jsonb_build_object(
        'id', a.id, 'status', a.status, 'reason', a.reason,
        'resolution', a.resolution, 'created_at', a.created_at,
        'resolved_at', a.resolved_at
      )
      from public.task_appeals a where a.submission_id = s.id
    )
  ) order by s.submitted_at desc), '[]'::jsonb)
  into v_submissions
  from (
    select * from public.task_submissions
    where user_id = v_uid and task_id = v_task.id
    order by submitted_at desc
    limit 20
  ) s;

  return jsonb_build_object(
    'task', jsonb_build_object(
      'id', v_task.id,
      'code', v_task.code,
      'category', v_task.earn_category,
      'mode', v_task.earn_mode,
      'action', v_task.earn_action,
      'title', v_task.title,
      'description', v_task.description,
      'instructions', v_task.instructions,
      'icon', v_task.icon,
      'image_url', v_task.image_url,
      'reward_coins', v_task.reward_coins,
      'cta_label', v_task.cta_label,
      'cta_route', v_task.cta_route,
      'share_text', v_task.share_text,
      'share_url', v_task.share_url,
      'requires_evidence', v_task.requires_evidence,
      'evidence_kinds', v_task.evidence_kinds,
      'ends_at', v_task.ends_at,
      'limits', jsonb_build_object(
        'daily_submission_limit', v_rule.daily_submission_limit,
        'monthly_submission_limit', v_rule.monthly_submission_limit,
        'lifetime_submission_limit', v_rule.lifetime_submission_limit,
        'hold_hours', v_rule.hold_hours,
        'min_text_length', v_rule.min_text_length,
        'max_text_length', v_rule.max_text_length,
        'max_evidence_count', v_rule.max_evidence_count,
        'allow_appeal', v_rule.allow_appeal,
        'appeal_window_days', v_rule.appeal_window_days
      )
    ),
    'counts', public.task_earn_counts(v_uid, v_task.id),
    'condition_complete', public.task_earn_condition_complete(v_task, v_uid),
    'submissions', v_submissions
  );
end;
$$;

revoke all on function public.get_my_task_earn_task(uuid) from public;
grant execute on function public.get_my_task_earn_task(uuid) to authenticated;

create or replace function public.submit_task_earn(
  p_task_id uuid,
  p_submission_id uuid default null,
  p_title text default null,
  p_body text default null,
  p_form jsonb default '{}'::jsonb,
  p_share_platform text default null,
  p_device_hash text default null,
  p_evidence jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
  v_task public.tasks;
  v_rule public.task_reward_rules;
  v_counts jsonb;
  v_submission_id uuid := coalesce(p_submission_id, gen_random_uuid());
  v_attempt integer;
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_form jsonb := coalesce(p_form, '{}'::jsonb);
  v_device text := lower(btrim(coalesce(p_device_hash, '')));
  v_text_length integer;
  v_risk record;
  v_result jsonb;
  v_row public.task_submissions;
  v_rating integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(v_form) <> 'object' then
    raise exception 'invalid_form' using errcode = '22023';
  end if;
  if v_device <> '' and v_device !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_device' using errcode = '22023';
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id and earn_category is not null and archived_at is null;
  if not found then
    raise exception 'task_not_found' using errcode = '22023';
  end if;
  if v_task.earn_action <> 'submit' or v_task.earn_mode <> 'evidence' then
    raise exception 'task_not_submittable' using errcode = '22023';
  end if;
  if not public.task_earn_targets_user(v_task, v_uid, v_now) then
    raise exception 'task_not_available' using errcode = '22023';
  end if;

  v_rule := public.task_earn_rule(v_task.id);
  v_counts := public.task_earn_counts(v_uid, v_task.id);

  if exists (
    select 1 from public.task_submissions s
    where s.user_id = v_uid and s.task_id = v_task.id
      and s.status in ('pending', 'in_review', 'evidence_needed', 'appealed')
  ) then
    raise exception 'task_earn_submission_pending' using errcode = '22023';
  end if;

  if (v_counts ->> 'daily_submitted')::int >= v_rule.daily_submission_limit then
    raise exception 'task_earn_daily_limit' using errcode = '54000';
  end if;
  if (v_counts ->> 'monthly_submitted')::int >= v_rule.monthly_submission_limit then
    raise exception 'task_earn_monthly_limit' using errcode = '54000';
  end if;
  if (v_counts ->> 'lifetime_submitted')::int >= v_rule.lifetime_submission_limit then
    raise exception 'task_earn_lifetime_limit' using errcode = '54000';
  end if;
  if (v_counts ->> 'hour_submitted')::int >= v_rule.max_per_hour then
    raise exception 'task_earn_too_frequent' using errcode = '54000';
  end if;
  if v_rule.lifetime_reward_coins_limit > 0
     and (v_counts ->> 'lifetime_coins')::bigint + v_task.reward_coins > v_rule.lifetime_reward_coins_limit then
    raise exception 'task_earn_limit_reached' using errcode = '54000';
  end if;

  if v_task.code = 'earn_feedback' then
    if coalesce(char_length(btrim(v_form ->> 'favorite_feature')), 0) = 0
       or coalesce(char_length(btrim(v_form ->> 'improve')), 0) = 0
       or coalesce(char_length(btrim(v_form ->> 'issues')), 0) = 0
       or coalesce(char_length(btrim(v_form ->> 'ideas')), 0) = 0 then
      raise exception 'task_earn_form_incomplete' using errcode = '22023';
    end if;
    begin
      v_rating := (v_form ->> 'rating')::int;
    exception when others then
      v_rating := null;
    end;
    if v_rating is null or v_rating < 1 or v_rating > 5 then
      raise exception 'task_earn_rating_required' using errcode = '22023';
    end if;
  end if;

  if v_task.code in ('earn_bug_report', 'earn_bug_critical') then
    if coalesce(char_length(btrim(v_form ->> 'screen')), 0) = 0 then
      raise exception 'task_earn_form_incomplete' using errcode = '22023';
    end if;
    if v_title is null or char_length(v_title) < 10 then
      raise exception 'task_earn_title_required' using errcode = '22023';
    end if;
  end if;

  v_text_length := public.task_earn_text_length(v_body, v_form);
  if v_text_length < v_rule.min_text_length then
    raise exception 'task_earn_text_too_short' using errcode = '22023';
  end if;
  if char_length(coalesce(v_body, '')) > v_rule.max_text_length then
    raise exception 'task_earn_text_too_long' using errcode = '22023';
  end if;

  select * into v_risk
  from public.task_earn_risk(v_uid, v_task.id, v_body, nullif(v_device, ''));

  perform pg_advisory_xact_lock(
    hashtextextended('task_earn_submit:' || v_uid::text || ':' || v_task.id::text, 0)
  );

  select coalesce(max(s.attempt_no), 0) + 1 into v_attempt
  from public.task_submissions s
  where s.user_id = v_uid and s.task_id = v_task.id;

  insert into public.task_submissions (
    id, user_id, task_id, attempt_no, status, title, body, form, platform,
    device_hash, share_platform, submitted_at, review_eligible_at, expires_at,
    risk_score, risk_flags, suspicious
  )
  values (
    v_submission_id, v_uid, v_task.id, v_attempt, 'pending', v_title, v_body, v_form,
    null, nullif(v_device, ''), nullif(btrim(coalesce(p_share_platform, '')), ''),
    v_now, v_now + make_interval(hours => v_rule.hold_hours), v_task.ends_at,
    v_risk.score, v_risk.flags, (v_risk.score >= 40)
  )
  returning * into v_row;

  perform public.task_earn_add_evidence_rows(
    v_uid, v_submission_id, v_task, v_rule, p_evidence
  );

  insert into public.task_user_progress (
    user_id, task_id, status, submissions_count, last_submission_id, last_submitted_at
  )
  values (v_uid, v_task.id, 'under_review', 1, v_submission_id, v_now)
  on conflict (user_id, task_id) do update
  set status = 'under_review',
      submissions_count = task_user_progress.submissions_count + 1,
      last_submission_id = v_submission_id,
      last_submitted_at = v_now,
      updated_at = now();

  insert into public.task_daily_limits (user_id, day, task_id, submissions)
  values (v_uid, (v_now at time zone 'UTC')::date, v_task.id, 1)
  on conflict (user_id, day, task_id) do update
  set submissions = task_daily_limits.submissions + 1,
      updated_at = now();

  perform public.task_earn_notify(
    v_uid, 'submission_received',
    'task_earn_submitted:' || v_submission_id::text,
    jsonb_build_object(
      'task_id', v_task.id,
      'submission_id', v_submission_id,
      'title', v_task.title,
      'review_eligible_at', v_row.review_eligible_at,
      'deep_link', '/task/' || v_task.id::text
    )
  );

  if v_rule.auto_approve and v_rule.hold_hours = 0 and v_risk.score < 50 then
    v_result := public.task_earn_credit(
      v_uid, v_task.id, v_submission_id, 'user', null,
      'earn_submission:' || v_submission_id::text, v_task.reward_coins, false
    );
  end if;

  return jsonb_build_object(
    'submitted', true,
    'submission_id', v_submission_id,
    'status', (select status from public.task_submissions where id = v_submission_id),
    'review_eligible_at', v_row.review_eligible_at,
    'risk_score', v_risk.score,
    'reward', v_result
  );
end;
$$;

revoke all on function public.submit_task_earn(uuid, uuid, text, text, jsonb, text, text, jsonb) from public;
grant execute on function public.submit_task_earn(uuid, uuid, text, text, jsonb, text, text, jsonb) to authenticated;

create or replace function public.add_task_earn_evidence(
  p_submission_id uuid,
  p_evidence jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.task_submissions;
  v_task public.tasks;
  v_rule public.task_reward_rules;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_sub
  from public.task_submissions
  where id = p_submission_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'submission_not_found' using errcode = '22023';
  end if;
  if v_sub.status <> 'evidence_needed' then
    raise exception 'task_earn_evidence_not_requested' using errcode = '22023';
  end if;

  select * into v_task from public.tasks where id = v_sub.task_id;
  v_rule := public.task_earn_rule(v_task.id);

  perform public.task_earn_add_evidence_rows(
    v_uid, p_submission_id, v_task, v_rule, p_evidence
  );

  update public.task_submissions
  set status = 'pending',
      decision_reason = null,
      review_round = review_round + 1,
      review_eligible_at = now() + make_interval(hours => v_rule.hold_hours),
      updated_at = now()
  where id = p_submission_id;

  update public.task_user_progress
  set status = 'under_review', updated_at = now()
  where user_id = v_uid and task_id = v_task.id;

  perform public.task_earn_notify(
    v_uid, 'submission_received',
    'task_earn_resubmitted:' || p_submission_id::text || ':' || (v_sub.review_round + 1)::text,
    jsonb_build_object(
      'task_id', v_task.id,
      'submission_id', p_submission_id,
      'title', v_task.title,
      'deep_link', '/task/' || v_task.id::text
    )
  );

  return jsonb_build_object('ok', true, 'submission_id', p_submission_id, 'status', 'pending');
end;
$$;

revoke all on function public.add_task_earn_evidence(uuid, jsonb) from public;
grant execute on function public.add_task_earn_evidence(uuid, jsonb) to authenticated;

create or replace function public.claim_task_earn(p_task_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_task public.tasks;
  v_rule public.task_reward_rules;
  v_claim text;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id and earn_category is not null and archived_at is null;
  if not found then
    raise exception 'task_not_found' using errcode = '22023';
  end if;
  if v_task.earn_action <> 'claim' then
    raise exception 'task_not_claimable' using errcode = '22023';
  end if;
  if not public.task_earn_targets_user(v_task, v_uid, now()) then
    raise exception 'task_not_available' using errcode = '22023';
  end if;
  if not public.task_earn_condition_complete(v_task, v_uid) then
    raise exception 'task_not_completed' using errcode = '22023';
  end if;

  v_rule := public.task_earn_rule(v_task.id);
  v_claim := 'earn_auto:' || v_task.id::text || ':' || v_uid::text;

  v_result := public.task_earn_credit(
    v_uid, v_task.id, null, 'user', null, v_claim, v_task.reward_coins, false
  );

  return v_result;
end;
$$;

revoke all on function public.claim_task_earn(uuid) from public;
grant execute on function public.claim_task_earn(uuid) to authenticated;

create or replace function public.request_task_earn_appeal(
  p_submission_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.task_submissions;
  v_task public.tasks;
  v_rule public.task_reward_rules;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_sub
  from public.task_submissions
  where id = p_submission_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'submission_not_found' using errcode = '22023';
  end if;
  if v_sub.status not in ('rejected') then
    raise exception 'task_earn_appeal_not_allowed' using errcode = '22023';
  end if;
  if v_sub.appeal_deadline is not null and now() > v_sub.appeal_deadline then
    raise exception 'task_earn_appeal_expired' using errcode = '22023';
  end if;
  if char_length(v_reason) < 10 then
    raise exception 'task_earn_appeal_reason_short' using errcode = '22023';
  end if;

  select * into v_task from public.tasks where id = v_sub.task_id;
  v_rule := public.task_earn_rule(v_task.id);
  if not v_rule.allow_appeal then
    raise exception 'task_earn_appeal_not_allowed' using errcode = '22023';
  end if;

  insert into public.task_appeals (submission_id, user_id, task_id, reason)
  values (p_submission_id, v_uid, v_task.id, v_reason)
  on conflict (submission_id) do nothing;

  if not found then
    raise exception 'task_earn_appeal_exists' using errcode = '22023';
  end if;

  update public.task_submissions
  set status = 'appealed', updated_at = now()
  where id = p_submission_id;

  return jsonb_build_object('ok', true, 'submission_id', p_submission_id, 'status', 'appealed');
end;
$$;

revoke all on function public.request_task_earn_appeal(uuid, text) from public;
grant execute on function public.request_task_earn_appeal(uuid, text) to authenticated;

create or replace function public.get_my_task_earn_history(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id,
      'task_id', r.task_id,
      'task_code', t.code,
      'title', t.title,
      'category', t.earn_category,
      'role', r.role,
      'coins', r.coins,
      'status', r.status,
      'submission_id', r.submission_id,
      'credited_at', r.credited_at,
      'created_at', r.created_at
    ) order by r.created_at desc)
    from (
      select * from public.task_reward_ledger
      where user_id = v_uid
      order by created_at desc
      limit v_limit
    ) r
    join public.tasks t on t.id = r.task_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.get_my_task_earn_history(integer) from public;
grant execute on function public.get_my_task_earn_history(integer) to authenticated;

-- Eski görev merkezi yeni kazanç görevlerini göstermez; iki akış ayrı kalır.
create or replace function public.get_my_tasks()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
  v_today date := (now() at time zone 'UTC')::date;
  v_day_start timestamptz := date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';
  v_day_end timestamptz := v_day_start + interval '1 day';
  v_week_start timestamptz := date_trunc('week', v_now at time zone 'UTC') at time zone 'UTC';
  v_week_end timestamptz := v_week_start + interval '7 days';
  v_task public.tasks;
  v_start timestamptz;
  v_end timestamptz;
  v_period_start date;
  v_progress integer;
  v_reward_id uuid;
  v_ledger_id uuid;
  v_claimed_at timestamptz;
  v_tasks jsonb := '[]'::jsonb;
  v_history jsonb;
  v_wallet public.coin_wallets;
  v_total_earned bigint := 0;
  v_unread integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.task_refresh_invites(v_uid);

  select * into v_wallet from public.coin_wallets where user_id = v_uid;

  select coalesce(sum(coins), 0) into v_total_earned
  from public.task_rewards where user_id = v_uid;

  for v_task in
    select * from public.tasks
    where archived_at is null and active and earn_category is null
    order by sort_order, created_at
  loop
    if not public.task_targets_user(v_task, v_uid, v_now) then
      continue;
    end if;

    select b.starts_at, b.ends_at, b.period_start
    into v_start, v_end, v_period_start
    from public.task_period_bounds(v_task, v_now) b;

    if v_now < v_start or v_now >= v_end then
      continue;
    end if;

    v_progress := least(
      public.task_progress_count(v_task, v_uid, v_start, v_end),
      v_task.target_count
    );

    select id, ledger_id, created_at
    into v_reward_id, v_ledger_id, v_claimed_at
    from public.task_rewards
    where user_id = v_uid
      and task_id = v_task.id
      and period_start = v_period_start;

    v_tasks := v_tasks || jsonb_build_array(jsonb_build_object(
      'id', v_task.id,
      'code', v_task.code,
      'task_type', v_task.task_type,
      'condition_type', v_task.condition_type,
      'title', v_task.title,
      'description', v_task.description,
      'reward_coins', v_task.reward_coins,
      'target_count', v_task.target_count,
      'progress', v_progress,
      'completed', (v_progress >= v_task.target_count),
      'claimed', (v_reward_id is not null),
      'claimable', (v_reward_id is null and v_progress >= v_task.target_count),
      'auto_claim', v_task.auto_claim,
      'claimed_at', v_claimed_at,
      'period_start', v_period_start,
      'ends_at', v_end
    ));

    if v_task.task_type = 'special' and v_task.starts_at >= v_now - interval '24 hours' then
      perform public.task_notify(
        v_uid, 'campaign_started',
        'campaign_started:' || v_uid::text || ':' || v_task.id::text,
        jsonb_build_object('task_id', v_task.id, 'title', v_task.title)
      );
    end if;
  end loop;

  if v_week_end - v_now <= interval '24 hours' then
    perform public.task_notify(
      v_uid, 'weekly_expiring',
      'weekly_expiring:' || v_uid::text || ':' || (v_week_start at time zone 'UTC')::date::text,
      jsonb_build_object('ends_at', v_week_end)
    );
  end if;

  perform public.task_notify(
    v_uid, 'daily_tasks',
    'daily_tasks:' || v_uid::text || ':' || v_today::text,
    jsonb_build_object('day', v_today)
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', tr.id,
    'task_id', t.id,
    'task_code', t.code,
    'task_type', t.task_type,
    'title', t.title,
    'coins', tr.coins,
    'period_start', tr.period_start,
    'ledger_id', tr.ledger_id,
    'flagged', tr.flagged,
    'created_at', tr.created_at
  ) order by tr.created_at desc), '[]'::jsonb)
  into v_history
  from (
    select * from public.task_rewards
    where user_id = v_uid
    order by created_at desc
    limit 20
  ) tr
  join public.tasks t on t.id = tr.task_id;

  select count(*)::int into v_unread
  from public.task_notifications
  where user_id = v_uid and read_at is null;

  return jsonb_build_object(
    'server_now', v_now,
    'daily_starts_at', v_day_start,
    'daily_ends_at', v_day_end,
    'weekly_starts_at', v_week_start,
    'weekly_ends_at', v_week_end,
    'wallet', jsonb_build_object(
      'purchased_coins', coalesce(v_wallet.purchased_coins, 0),
      'bonus_coins', coalesce(v_wallet.bonus_coins, 0),
      'total_coins', coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0)
    ),
    'total_earned', v_total_earned,
    'unread_notifications', v_unread,
    'tasks', v_tasks,
    'history', v_history
  );
end;
$$;

revoke all on function public.get_my_tasks() from public;
grant execute on function public.get_my_tasks() to authenticated;

-- Eski ödül RPC'si kazanç görevlerinde kullanılamaz.
create or replace function public.claim_task_reward(p_task_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
  v_task public.tasks;
  v_start timestamptz;
  v_end timestamptz;
  v_period_start date;
  v_period_end date;
  v_progress integer;
  v_reward public.task_rewards;
  v_wallet public.coin_wallets;
  v_ledger_id uuid;
  v_reward_id uuid;
  v_idem text;
  v_today_coins bigint;
  v_total_claims bigint;
  v_flagged boolean := false;
  v_flags jsonb := '{}'::jsonb;
  v_fast_invites integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_task from public.tasks where id = p_task_id;
  if not found or v_task.archived_at is not null then
    raise exception 'task_not_found' using errcode = '22023';
  end if;
  if v_task.earn_category is not null then
    raise exception 'task_earn_use_earn_rpc' using errcode = '22023';
  end if;

  if not public.task_targets_user(v_task, v_uid, v_now) then
    raise exception 'task_not_available' using errcode = '22023';
  end if;

  select b.starts_at, b.ends_at, b.period_start
  into v_start, v_end, v_period_start
  from public.task_period_bounds(v_task, v_now) b;

  if v_now < v_start or v_now >= v_end then
    raise exception 'task_not_available' using errcode = '22023';
  end if;
  v_period_end := (v_end at time zone 'UTC')::date;

  perform public.task_refresh_invites(v_uid);

  v_progress := public.task_progress_count(v_task, v_uid, v_start, v_end);
  if v_progress < v_task.target_count then
    raise exception 'task_not_completed' using errcode = '22023';
  end if;

  select * into v_reward
  from public.task_rewards
  where user_id = v_uid
    and task_id = v_task.id
    and period_start = v_period_start;

  if found then
    return jsonb_build_object(
      'credited', false,
      'already_claimed', true,
      'coins', v_reward.coins,
      'ledger_id', v_reward.ledger_id,
      'period_start', v_reward.period_start
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended('task_wallet:' || v_uid::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('task_budget:' || v_task.id::text, 0));

  if v_task.daily_budget_coins is not null then
    select coalesce(sum(coins), 0) into v_today_coins
    from public.task_rewards
    where task_id = v_task.id
      and created_at >= date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';

    if v_today_coins + v_task.reward_coins > v_task.daily_budget_coins then
      raise exception 'task_budget_exhausted' using errcode = '54000';
    end if;
  end if;

  if v_task.max_claims_total is not null then
    select count(*) into v_total_claims
    from public.task_rewards
    where task_id = v_task.id;

    if v_total_claims >= v_task.max_claims_total then
      raise exception 'task_limit_reached' using errcode = '54000';
    end if;
  end if;

  if v_task.condition_type = 'invite_verified' then
    select count(*)::int into v_fast_invites
    from public.invites i
    join public.profiles p on p.id = i.invitee_id
    where i.inviter_id = v_uid
      and not i.flagged
      and i.verified_at is not null
      and i.verified_at >= v_start
      and i.verified_at < v_end
      and p.created_at > now() - interval '10 minutes';

    if v_fast_invites > 0 then
      v_flagged := true;
      v_flags := jsonb_build_object('instant_invite_verification', v_fast_invites);
    end if;
  end if;

  v_reward_id := gen_random_uuid();
  v_idem := 'task:' || v_uid::text || ':' || v_task.id::text || ':' || v_period_start::text;

  insert into public.task_rewards (
    id, user_id, task_id, period_start, period_end, coins,
    flagged, risk_flags, idempotency_key
  )
  values (
    v_reward_id, v_uid, v_task.id, v_period_start, v_period_end, v_task.reward_coins,
    v_flagged, v_flags, v_idem
  )
  on conflict (user_id, task_id, period_start) do nothing;

  if not found then
    select * into v_reward
    from public.task_rewards
    where user_id = v_uid
      and task_id = v_task.id
      and period_start = v_period_start;

    return jsonb_build_object(
      'credited', false,
      'already_claimed', true,
      'coins', v_reward.coins,
      'ledger_id', v_reward.ledger_id,
      'period_start', v_reward.period_start
    );
  end if;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_uid
  for update;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, task_reward_id, idempotency_key
  )
  values (
    v_uid, 'task_reward', 'bonus', v_task.reward_coins,
    v_wallet.bonus_coins, v_wallet.bonus_coins + v_task.reward_coins,
    'completed', v_reward_id, v_idem
  )
  returning id into v_ledger_id;

  update public.coin_wallets
  set bonus_coins = bonus_coins + v_task.reward_coins,
      updated_at = now()
  where user_id = v_uid;

  update public.task_rewards
  set ledger_id = v_ledger_id
  where id = v_reward_id;

  perform public.task_notify(
    v_uid, 'reward_credited',
    'reward:' || v_reward_id::text,
    jsonb_build_object(
      'task_id', v_task.id,
      'title', v_task.title,
      'coins', v_task.reward_coins,
      'ledger_id', v_ledger_id
    )
  );

  return jsonb_build_object(
    'credited', true,
    'already_claimed', false,
    'coins', v_task.reward_coins,
    'ledger_id', v_ledger_id,
    'bonus_balance', v_wallet.bonus_coins + v_task.reward_coins,
    'period_start', v_period_start
  );
end;
$$;

revoke all on function public.claim_task_reward(uuid) from public;
grant execute on function public.claim_task_reward(uuid) to authenticated;

commit;
