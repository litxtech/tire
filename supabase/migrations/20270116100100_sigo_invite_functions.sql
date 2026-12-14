-- SIGO INVITE çekirdek sunucu mantığı.
--
-- Tüm ödül kararları buradadır. İstemci yalnızca RPC çağırır; durum, aşama
-- ve bakiye değişikliklerini doğrudan yazamaz. Ödül defteri mevcut
-- coin_ledger + coin_wallets yapısını kullanır; ayrı cüzdan açılmaz.

begin;

-- ---------------------------------------------------------------------------
-- 1) Yardımcılar: durum sırası, aktif kampanya, kod, bildirim
-- ---------------------------------------------------------------------------

create or replace function public.referral_status_rank(p_status text)
returns integer
language sql
immutable
as $$
  select case p_status
    when 'LINK_OPENED' then 5
    when 'REGISTRATION_PENDING' then 10
    when 'REGISTERED' then 20
    when 'CONTACT_VERIFIED' then 30
    when 'PROFILE_COMPLETED' then 40
    when 'FIRST_CALL_PENDING' then 50
    when 'FIRST_CALL_COMPLETED' then 60
    when 'SPENDING_PENDING' then 70
    when 'SPENDING_COMPLETED' then 80
    when 'FINAL_REVIEW' then 90
    when 'COMPLETED' then 100
    when 'REWARD_DISTRIBUTED' then 110
    when 'SUSPICIOUS' then 0
    when 'REJECTED' then 0
    when 'EXPIRED' then 0
    else 0
  end;
$$;

revoke all on function public.referral_status_rank(text) from public, anon, authenticated;

create or replace function public.referral_active_campaign()
returns public.referral_campaigns
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.*
  from public.referral_campaigns c
  where c.status = 'active'
    and c.starts_at <= now()
    and (c.ends_at is null or c.ends_at > now())
  order by c.starts_at desc
  limit 1;
$$;

revoke all on function public.referral_active_campaign() from public, anon, authenticated;

create or replace function public.referral_public_campaign(p_campaign public.referral_campaigns)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
          'reward_coins', s.reward_coins
        )
        order by s.position
      )
      from public.referral_steps s
      where s.campaign_id = p_campaign.id
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.referral_public_campaign(public.referral_campaigns) from public, anon, authenticated;

create or replace function public.referral_get_code(p_uid uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
  v_campaign uuid;
  v_try integer := 0;
begin
  if p_uid is null then
    return null;
  end if;

  select id into v_campaign from public.referral_active_campaign();

  select code into v_code
  from public.invite_codes
  where user_id = p_uid;

  if v_code is not null then
    if v_campaign is not null then
      update public.invite_codes
      set campaign_id = v_campaign
      where user_id = p_uid and campaign_id is distinct from v_campaign;
    end if;
    return v_code;
  end if;

  while v_code is null and v_try < 8 loop
    v_try := v_try + 1;
    insert into public.invite_codes (user_id, code, campaign_id)
    values (
      p_uid,
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
      v_campaign
    )
    on conflict (code) do nothing
    returning code into v_code;
  end loop;

  if v_code is null then
    raise exception 'invite_code_unavailable' using errcode = '54000';
  end if;

  return v_code;
end;
$$;

revoke all on function public.referral_get_code(uuid) from public, anon, authenticated;

create or replace function public.referral_notify(
  p_user_id uuid,
  p_actor_id uuid,
  p_entity_id uuid,
  p_username text,
  p_kind text,
  p_coins integer default 0,
  p_dedupe text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text;
  v_title text;
  v_body text;
  v_dedupe text;
  v_data jsonb;
  v_friend text;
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
  v_dedupe := coalesce(
    nullif(btrim(p_dedupe), ''),
    'referral:' || coalesce(p_entity_id::text, p_user_id::text) || ':' || p_kind
  );

  v_title := case p_kind
    when 'link_opened' then
      case when v_lang = 'tr' then 'Davet linkin açıldı' else 'Your invite link was opened' end
    when 'joined' then
      case when v_lang = 'tr' then 'Yeni davet kaydı' else 'New referral signup' end
    when 'registration_reward' then
      case when v_lang = 'tr' then 'Davet ödülü kazandın' else 'Referral reward earned' end
    when 'call_completed' then
      case when v_lang = 'tr' then 'İlk görüntülü görüşme tamamlandı' else 'First video call completed' end
    when 'call_reward' then
      case when v_lang = 'tr' then 'Görüşme ödülü kazandın' else 'Call reward earned' end
    when 'spending_completed' then
      case when v_lang = 'tr' then 'Coin harcaması tamamlandı' else 'Coin spending completed' end
    when 'spending_reward' then
      case when v_lang = 'tr' then 'Harcama ödülü kazandın' else 'Spending reward earned' end
    when 'referral_completed' then
      case when v_lang = 'tr' then 'Davetin tamamlandı' else 'Your referral is complete' end
    when 'final_reward' then
      case when v_lang = 'tr' then 'Final ödülü kazandın' else 'Final reward earned' end
    when 'expiring' then
      case when v_lang = 'tr' then 'Davetin sona eriyor' else 'Your referral is expiring' end
    when 'expired' then
      case when v_lang = 'tr' then 'Davet süresi doldu' else 'Referral expired' end
    when 'under_review' then
      case when v_lang = 'tr' then 'Davet incelemede' else 'Referral under review' end
    else
      case when v_lang = 'tr' then 'SIGO INVITE' else 'SIGO INVITE' end
  end;

  v_body := case p_kind
    when 'link_opened' then
      case when v_lang = 'tr'
        then 'Biri davet linkini açtı. Yeni bir arkadaşın yolda olabilir.'
        else 'Someone opened your invite link. A new friend may be on the way.'
      end
    when 'joined' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' davetini kullandı.'
        else '@' || v_friend || ' used your invite.'
      end
    when 'registration_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' kaydını tamamladı. +' || p_coins || ' bonus coin hesabına eklendi.'
        else '@' || v_friend || ' completed registration. +' || p_coins || ' bonus coins were added to your wallet.'
      end
    when 'call_completed' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' ilk görüntülü görüşmesini tamamladı.'
        else '@' || v_friend || ' completed their first video call.'
      end
    when 'call_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' için +' || p_coins || ' bonus coin kazandın.'
        else 'You earned +' || p_coins || ' bonus coins for @' || v_friend || '.'
      end
    when 'spending_completed' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' ilk uygun coin harcamasını yaptı.'
        else '@' || v_friend || ' made their first eligible coin spend.'
      end
    when 'spending_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' için +' || p_coins || ' bonus coin kazandın.'
        else 'You earned +' || p_coins || ' bonus coins for @' || v_friend || '.'
      end
    when 'referral_completed' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' tüm davet aşamalarını tamamladı.'
        else '@' || v_friend || ' completed every referral stage.'
      end
    when 'final_reward' then
      case when v_lang = 'tr'
        then 'Final bonusu +' || p_coins || ' coin hesabına eklendi.'
        else 'The final bonus of +' || p_coins || ' coins was added to your wallet.'
      end
    when 'expiring' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' davetini tamamlamak için 3 gün kaldı.'
        else 'Only 3 days left to complete the referral for @' || v_friend || '.'
      end
    when 'expired' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' daveti süresinde tamamlanmadı. Kazanılan aşama ödülleri korunur.'
        else 'The referral for @' || v_friend || ' was not completed in time. Earned stage rewards are kept.'
      end
    when 'under_review' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' daveti güvenlik incelemesinde. Ödüller onay sonrası verilecek.'
        else 'The referral for @' || v_friend || ' is under security review. Rewards will be released after approval.'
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
    'coins', p_coins,
    'entity_id', p_entity_id
  );

  if public.notifications_enabled(p_user_id, 'task') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      p_user_id, 'task', p_actor_id, 'referral', p_entity_id, v_data
    )
    on conflict do nothing;
  end if;

  if public.notifications_enabled(p_user_id, 'task') then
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
$$;

revoke all on function public.referral_notify(uuid, uuid, uuid, text, text, integer, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Risk puanı
-- ---------------------------------------------------------------------------

create or replace function public.referral_risk_score(p_invitee uuid)
returns table (risk_score integer, risk_flags jsonb)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.invites;
  v_camp public.referral_campaigns;
  v_flags jsonb := '{}'::jsonb;
  v_score integer := 0;
  v_count integer := 0;
  v_domain text;
  v_click public.referral_clicks;
  v_profile_created timestamptz;
  v_disposable text[] := array[
    'mailinator.com', 'yopmail.com', 'tempmail.com', '10minutemail.com',
    'guerrillamail.com', 'sharklasers.com', 'throwawaymail.com',
    'trashmail.com', 'dispostable.com', 'getnada.com', 'temp-mail.org',
    'maildrop.cc', 'mintemail.com'
  ];
begin
  select * into v_inv from public.invites where invitee_id = p_invitee;
  if not found or v_inv.campaign_id is null then
    return query select 0, '{}'::jsonb;
    return;
  end if;

  select * into v_camp from public.referral_campaigns where id = v_inv.campaign_id;
  if not found then
    return query select 0, '{}'::jsonb;
    return;
  end if;

  -- Aynı cihazın davet edenle paylaşılması: en güçlü sinyal.
  if exists (
    select 1
    from public.user_devices mine
    join public.user_devices theirs on theirs.device_hash = mine.device_hash
    where mine.user_id = p_invitee
      and theirs.user_id = v_inv.inviter_id
  ) then
    v_flags := v_flags || jsonb_build_object('shared_device', 70);
  end if;

  -- Davet edenin başka davetlileriyle aynı cihaz kümesi.
  if exists (
    select 1
    from public.user_devices mine
    join public.user_devices other on other.device_hash = mine.device_hash
    join public.invites oi on oi.invitee_id = other.user_id
    where mine.user_id = p_invitee
      and other.user_id <> p_invitee
      and oi.inviter_id = v_inv.inviter_id
      and oi.invitee_id <> p_invitee
  ) then
    v_flags := v_flags || jsonb_build_object('device_cluster', 30);
  end if;

  -- Davet edenin son 24 saatteki hacmi.
  select count(*)::int into v_count
  from public.invites
  where inviter_id = v_inv.inviter_id
    and created_at >= now() - interval '24 hours';

  if v_count > 30 then
    v_flags := v_flags || jsonb_build_object('inviter_velocity', 40);
  elsif v_count > 10 then
    v_flags := v_flags || jsonb_build_object('inviter_velocity', 20);
  elsif v_count > 5 then
    v_flags := v_flags || jsonb_build_object('inviter_velocity', 10);
  end if;

  -- Davetlinin kayıt anındaki hesap yaşı.
  select created_at into v_profile_created
  from public.profiles where id = p_invitee;

  if v_profile_created is not null
     and v_profile_created > v_inv.created_at - interval '10 minutes' then
    v_flags := v_flags || jsonb_build_object('new_account', 15);
  end if;

  -- Tek kullanımlık e-posta alan adları.
  select lower(split_part(coalesce(email, ''), '@', 2))
  into v_domain
  from auth.users
  where id = p_invitee;

  if v_domain = any(v_disposable) then
    v_flags := v_flags || jsonb_build_object('disposable_email', 45);
  end if;

  -- Olağandışı hızlı dönüşüm: kayıttan 5 dakika içinde 3 dakikalık çağrı.
  if exists (
    select 1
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
      and c.created_at <= v_inv.created_at + interval '5 minutes'
  ) then
    v_flags := v_flags || jsonb_build_object('fast_conversion', 15);
  end if;

  -- İlk 24 saatte aynı kişiyle yoğun tekrarlı aramalar.
  select count(*)::int into v_count
  from public.calls
  where (caller_id = p_invitee or callee_id = p_invitee)
    and created_at >= v_inv.created_at
    and created_at < v_inv.created_at + interval '24 hours';

  if v_count > 5 then
    v_flags := v_flags || jsonb_build_object('repeated_calls', 20);
  elsif v_count > 3 then
    v_flags := v_flags || jsonb_build_object('repeated_calls', 10);
  end if;

  -- Aynı tıklama IP'sinin aynı kodda tekrarı (tek başına yasak değil).
  if v_inv.click_id is not null then
    select * into v_click from public.referral_clicks where id = v_inv.click_id;
    if found and v_click.ip_hash is not null and exists (
      select 1
      from public.referral_clicks rc
      where rc.code = v_click.code
        and rc.ip_hash = v_click.ip_hash
        and rc.id <> v_click.id
        and rc.created_at >= v_click.created_at - interval '7 days'
    ) then
      v_flags := v_flags || jsonb_build_object('shared_ip', 10);
    end if;
  end if;

  select coalesce(sum((value)::int), 0)::int
  into v_score
  from jsonb_each_text(v_flags);

  return query select least(100, greatest(0, v_score)), v_flags;
end;
$$;

revoke all on function public.referral_risk_score(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Ödül verme (idempotent, atomik)
-- ---------------------------------------------------------------------------

create or replace function public.referral_credit_reward(p_reward_id uuid)
returns public.referral_rewards
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reward public.referral_rewards;
  v_wallet public.coin_wallets;
  v_ledger public.coin_ledger;
  v_username text;
  v_key text;
  v_ledger_created boolean := false;
  v_notify_kind text;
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
  if v_reward.coins <= 0 then
    return v_reward;
  end if;

  perform pg_advisory_xact_lock(hashtext('referral_reward:' || v_reward.id::text));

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

  select username into v_username
  from public.profiles where id = v_reward.invite_id;

  v_notify_kind := case v_reward.kind
    when 'registration' then 'registration_reward'
    when 'first_call' then 'call_reward'
    when 'spending' then 'spending_reward'
    else 'final_reward'
  end;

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
$$;

revoke all on function public.referral_credit_reward(uuid) from public, anon, authenticated;

create or replace function public.referral_award(
  p_invitee uuid,
  p_campaign public.referral_campaigns,
  p_kind text,
  p_hold boolean,
  p_evidence jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.invites;
  v_reward public.referral_rewards;
  v_coins integer;
  v_key text;
  v_attempts smallint;
begin
  if p_invitee is null or p_campaign.id is null then
    return null;
  end if;
  if p_kind not in ('registration', 'first_call', 'spending', 'final') then
    return null;
  end if;

  v_coins := case p_kind
    when 'registration' then p_campaign.registration_reward_coins
    when 'first_call' then p_campaign.first_call_reward_coins
    when 'spending' then p_campaign.spending_reward_coins
    else p_campaign.final_bonus_coins
  end;

  if v_coins <= 0 then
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
    invite_id, campaign_id, inviter_user_id, kind, coins, status,
    idempotency_key, metadata
  )
  values (
    p_invitee,
    p_campaign.id,
    v_inv.inviter_id,
    p_kind,
    v_coins,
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
$$;

revoke all on function public.referral_award(uuid, public.referral_campaigns, text, boolean, jsonb)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Aşama motoru ve durum geçişleri
-- ---------------------------------------------------------------------------

create or replace function public.referral_refresh_invite(
  p_invitee uuid,
  p_admin boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
    return null;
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

  v_stage2 := v_call_id is not null;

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

  v_stage3 := v_spend >= v_camp.min_spend_coins;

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
    'total_reward_coins', v_inv.total_reward_coins
  );
end;
$$;

revoke all on function public.referral_refresh_invite(uuid, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) İstemci RPC'leri: link tıklaması, atıf, kod uygulama
-- ---------------------------------------------------------------------------

create or replace function public.record_referral_click(
  p_code text,
  p_visitor_id text default null,
  p_platform text default null,
  p_user_agent text default null,
  p_ip_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_camp public.referral_campaigns;
  v_inviter uuid;
  v_click public.referral_clicks;
  v_username text;
  v_avatar text;
begin
  if v_code !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  select * into v_camp from public.referral_active_campaign();
  if not found then
    raise exception 'referral_campaign_inactive' using errcode = '22023';
  end if;

  select ic.user_id into v_inviter
  from public.invite_codes ic
  where ic.code = v_code and ic.active;

  if v_inviter is null then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  if p_visitor_id is not null and (
    select count(*) from public.referral_clicks
    where visitor_id = p_visitor_id
      and created_at >= now() - interval '1 minute'
  ) >= 20 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

  insert into public.referral_clicks (
    code, inviter_user_id, campaign_id, visitor_id, platform,
    user_agent, ip_hash, status, expires_at
  )
  values (
    v_code, v_inviter, v_camp.id,
    nullif(left(btrim(coalesce(p_visitor_id, '')), 128), ''),
    nullif(left(btrim(coalesce(p_platform, '')), 20), ''),
    nullif(left(btrim(coalesce(p_user_agent, '')), 400), ''),
    nullif(left(btrim(coalesce(p_ip_hash, '')), 128), ''),
    'open',
    now() + make_interval(days => v_camp.expiration_days)
  )
  returning * into v_click;

  select username, avatar_url into v_username, v_avatar
  from public.profiles where id = v_inviter;

  perform public.referral_notify(
    v_inviter, null, v_click.id, v_username,
    'link_opened', 0,
    'referral_link_opened:' || v_inviter::text || ':' ||
      to_char(now() at time zone 'UTC', 'YYYYMMDD')
  );

  return jsonb_build_object(
    'token', v_click.id,
    'code', v_code,
    'expires_at', v_click.expires_at,
    'inviter_username', v_username,
    'inviter_avatar_url', v_avatar,
    'campaign', public.referral_public_campaign(v_camp)
  );
end;
$$;

revoke all on function public.record_referral_click(text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_referral_click(text, text, text, text, text)
  to anon, authenticated;

create or replace function public.resolve_referral_attribution(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_click public.referral_clicks;
  v_username text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_token is null then
    return null;
  end if;

  select * into v_click
  from public.referral_clicks
  where id = p_token
  for update;

  if not found then
    return null;
  end if;
  if v_click.inviter_user_id = v_uid then
    return null;
  end if;
  if v_click.attributed_user_id is not null and v_click.attributed_user_id <> v_uid then
    return null;
  end if;
  if v_click.expires_at <= now() then
    update public.referral_clicks set status = 'expired' where id = p_token;
    return null;
  end if;

  update public.referral_clicks
  set
    status = case when attributed_user_id = v_uid then status else 'resolved' end,
    resolved_at = coalesce(resolved_at, now())
  where id = p_token
  returning * into v_click;

  select username into v_username
  from public.profiles where id = v_click.inviter_user_id;

  return jsonb_build_object(
    'token', v_click.id,
    'code', v_click.code,
    'source', 'link',
    'inviter_username', v_username
  );
end;
$$;

revoke all on function public.resolve_referral_attribution(uuid) from public, anon, authenticated;
grant execute on function public.resolve_referral_attribution(uuid) to authenticated;

create or replace function public.apply_referral_code(
  p_code text,
  p_click_id uuid default null,
  p_source text default 'code'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_source text := lower(btrim(coalesce(p_source, 'code')));
  v_camp public.referral_campaigns;
  v_inviter uuid;
  v_inviter_username text;
  v_username text;
  v_existing public.invites;
  v_inv public.invites;
  v_click public.referral_clicks;
  v_use_click boolean := false;
  v_created_at timestamptz;
  v_role text;
  v_status text;
  v_country text;
  v_flagged boolean := false;
  v_verified boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_code !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  if v_source not in ('link', 'deeplink', 'code', 'manual', 'store') then
    v_source := 'code';
  end if;

  select ic.user_id into v_inviter
  from public.invite_codes ic
  where ic.code = v_code and ic.active;

  if v_inviter is null then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  select username into v_inviter_username
  from public.profiles where id = v_inviter;

  select username into v_username
  from public.profiles where id = v_uid;

  select * into v_existing
  from public.invites
  where invitee_id = v_uid;

  if found then
    select username into v_inviter_username
    from public.profiles where id = v_existing.inviter_id;

    return jsonb_build_object(
      'inviter_username', v_inviter_username,
      'flagged', v_existing.flagged,
      'verified', exists (
        select 1 from public.referral_rewards
        where invite_id = v_uid and kind = 'registration' and status = 'credited'
      ),
      'already_applied', true,
      'status', v_existing.status,
      'expires_at', v_existing.expires_at
    );
  end if;

  if v_inviter = v_uid then
    raise exception 'invite_not_eligible' using errcode = '22023';
  end if;

  select * into v_camp from public.referral_active_campaign();
  if not found then
    raise exception 'referral_campaign_inactive' using errcode = '22023';
  end if;

  select p.created_at, pp.role::text, pp.status::text, p.country_code
  into v_created_at, v_role, v_status, v_country
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id = v_uid;

  if v_created_at is null then
    raise exception 'invite_not_eligible' using errcode = '22023';
  end if;
  if v_created_at < now() - make_interval(days => v_camp.max_referral_age_days) then
    raise exception 'invite_not_eligible' using errcode = '22023';
  end if;
  if v_status <> 'active' or not (v_role = any(v_camp.eligible_account_types)) then
    raise exception 'invite_not_eligible' using errcode = '22023';
  end if;
  if v_camp.eligible_countries is not null
     and (v_country is null
          or not (v_country = any(v_camp.eligible_countries))) then
    raise exception 'invite_not_eligible' using errcode = '22023';
  end if;

  if p_click_id is not null then
    select * into v_click
    from public.referral_clicks
    where id = p_click_id
    for update;

    if found
       and v_click.code = v_code
       and v_click.inviter_user_id = v_inviter
       and v_click.expires_at > now()
       and (v_click.attributed_user_id is null or v_click.attributed_user_id = v_uid) then
      v_use_click := true;
      v_source := 'link';
    end if;
  end if;

  begin
    insert into public.invites (
      invitee_id, inviter_id, code, campaign_id, status,
      attribution_source, attributed_at, registered_at, expires_at,
      click_id, risk_score, risk_flags, review_status, reward_hold,
      total_reward_coins, updated_at
    )
    values (
      v_uid, v_inviter, v_code, v_camp.id, 'REGISTRATION_PENDING',
      case when v_use_click then 'link' else v_source end,
      now(), now(), now() + make_interval(days => v_camp.expiration_days),
      case when v_use_click then p_click_id else null end,
      0, '{}'::jsonb, 'none', false, 0, now()
    );
  exception when unique_violation then
    null;
  end;

  select * into v_inv
  from public.invites
  where invitee_id = v_uid;

  if not found then
    raise exception 'invite_apply_failed' using errcode = '54000';
  end if;

  if v_use_click then
    update public.referral_clicks
    set
      status = 'attributed',
      attributed_user_id = v_uid,
      resolved_at = coalesce(resolved_at, now()),
      attributed_at = now()
    where id = p_click_id
      and (attributed_user_id is null or attributed_user_id = v_uid);
  end if;

  perform public.referral_notify(
    v_inviter, v_uid, v_uid, v_username,
    'joined', 0, 'referral_joined:' || v_uid::text
  );

  perform public.referral_refresh_invite(v_uid, false);

  select * into v_inv from public.invites where invitee_id = v_uid;
  v_flagged := v_inv.flagged;
  v_verified := exists (
    select 1 from public.referral_rewards
    where invite_id = v_uid and kind = 'registration' and status = 'credited'
  );

  return jsonb_build_object(
    'inviter_username', v_inviter_username,
    'flagged', v_flagged,
    'verified', v_verified,
    'already_applied', false,
    'status', v_inv.status,
    'expires_at', v_inv.expires_at,
    'campaign', public.referral_public_campaign(v_camp)
  );
end;
$$;

revoke all on function public.apply_referral_code(text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.apply_referral_code(text, uuid, text)
  to authenticated;

-- Eski istemciler aynı davranışı sürdürür; artık kampanyaya da bağlanır.
create or replace function public.apply_invite_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
  v_inv public.invites;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_result := public.apply_referral_code(p_code, null, 'code');

  select * into v_inv from public.invites where invitee_id = v_uid;

  return jsonb_build_object(
    'inviter_username', v_result ->> 'inviter_username',
    'flagged', coalesce((v_result ->> 'flagged')::boolean, false),
    'verified', coalesce((v_result ->> 'verified')::boolean, false),
    'already_applied', coalesce((v_result ->> 'already_applied')::boolean, false)
  );
end;
$$;

revoke all on function public.apply_invite_code(text) from public, anon, authenticated;
grant execute on function public.apply_invite_code(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Genel yapılandırma ve kullanıcı paneli
-- ---------------------------------------------------------------------------

create or replace function public.get_referral_public_config(p_code text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_camp public.referral_campaigns;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_inviter uuid;
  v_username text;
  v_avatar text;
begin
  select * into v_camp from public.referral_active_campaign();

  if not found then
    return jsonb_build_object('campaign', null, 'valid', false);
  end if;

  if v_code ~ '^[A-Z0-9]{6,12}$' then
    select ic.user_id into v_inviter
    from public.invite_codes ic
    where ic.code = v_code and ic.active;
  end if;

  if v_inviter is not null then
    select username, avatar_url into v_username, v_avatar
    from public.profiles where id = v_inviter;
  end if;

  return jsonb_build_object(
    'campaign', public.referral_public_campaign(v_camp),
    'valid', v_inviter is not null and v_inviter <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid),
    'inviter_username', v_username,
    'inviter_avatar_url', v_avatar
  );
end;
$$;

revoke all on function public.get_referral_public_config(text) from public, anon, authenticated;
grant execute on function public.get_referral_public_config(text) to anon, authenticated;

create or replace function public.get_my_referral_summary()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
    coalesce(sum(total_reward_coins), 0)::bigint
  into v_total, v_registered, v_completed, v_pending, v_earned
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
      'potential_coins', v_pending * v_total_reward
    )
  );
end;
$$;

revoke all on function public.get_my_referral_summary() from public, anon, authenticated;
grant execute on function public.get_my_referral_summary() to authenticated;

create or replace function public.get_my_referral_dashboard(
  p_limit integer default 20,
  p_offset integer default 0,
  p_filter text default 'all'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
        'potential_coins', 0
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
      perform public.referral_refresh_invite(v_invitee, false);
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
    coalesce(sum(total_reward_coins), 0)::bigint
  into v_total, v_registered, v_completed, v_pending, v_expired, v_suspicious, v_earned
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
        or (v_filter = 'rewarded' and i.total_reward_coins > 0)
        or (v_filter = 'suspicious' and (
          i.status = 'SUSPICIOUS' or i.review_status in ('pending', 'hold')
        ))
      )
  ),
  page as (
    select * from filtered
    order by created_at desc
    limit v_limit offset v_offset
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
                  'status', case
                    when m.status in ('completed', 'awarded') then 'completed'
                    when m.status = 'held' then 'held'
                    when s.kind = 'final' and x.status = 'FINAL_REVIEW' then 'review'
                    else 'pending'
                  end,
                  'completed_at', m.completed_at
                )
                order by s.position
              )
              from public.referral_steps s
              left join public.referral_milestones m
                on m.invite_id = x.invitee_id and m.kind = s.kind
              where s.campaign_id = v_camp.id
            ), '[]'::jsonb)
          ) as row_json
        from page x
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
      'potential_coins', v_pending * v_total_reward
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
$$;

revoke all on function public.get_my_referral_dashboard(integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.get_my_referral_dashboard(integer, integer, text)
  to authenticated;

create or replace function public.get_referral_leaderboard(
  p_period text default 'week',
  p_limit integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
    ),
    agg as (
      select
        v.inviter_id,
        count(*)::int as completed_referrals,
        coalesce((
          select sum(r.coins)
          from public.referral_rewards r
          where r.invite_id = v.invitee_id and r.status = 'credited'
        ), 0)::bigint as earned_coins
      from valid v
      group by v.inviter_id
    ),
    ranked as (
      select
        a.inviter_id,
        a.completed_referrals,
        a.earned_coins,
        row_number() over (
          order by a.completed_referrals desc, a.earned_coins desc, a.inviter_id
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
          'coins', rr.earned_coins
        )
        from ranked rr
        where rr.inviter_id = v_uid
      ),
      'total_participants', coalesce((select max(total) from ranked), 0)
    )
  );
end;
$$;

revoke all on function public.get_referral_leaderboard(text, integer)
  from public, anon, authenticated;
grant execute on function public.get_referral_leaderboard(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Zamanlanmış işler (Worker cron; yalnızca service role)
-- ---------------------------------------------------------------------------

create or replace function public.run_referral_jobs()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_refreshed integer := 0;
  v_failed integer := 0;
  v_expiring integer := 0;
  v_expired integer := 0;
  v_rec record;
begin
  for v_rec in
    select invitee_id
    from public.invites
    where campaign_id is not null
      and status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
      and (last_refreshed_at is null or last_refreshed_at < now() - interval '10 minutes')
    order by last_refreshed_at nulls first, expires_at
    limit 500
  loop
    begin
      perform public.referral_refresh_invite(v_rec.invitee_id, false);
      v_refreshed := v_refreshed + 1;
    exception when others then
      v_failed := v_failed + 1;
    end;
  end loop;

  for v_rec in
    select i.invitee_id, i.inviter_id, p.username
    from public.invites i
    left join public.profiles p on p.id = i.invitee_id
    where i.campaign_id is not null
      and i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
      and i.expires_at <= now() + interval '3 days'
      and i.expires_at > now()
      and i.expiring_notified_at is null
    limit 500
  loop
    update public.invites
    set expiring_notified_at = now()
    where invitee_id = v_rec.invitee_id;

    perform public.referral_notify(
      v_rec.inviter_id, v_rec.invitee_id, v_rec.invitee_id, v_rec.username,
      'expiring', 0, 'referral_expiring:' || v_rec.invitee_id::text
    );
    v_expiring := v_expiring + 1;
  end loop;

  for v_rec in
    select i.invitee_id, i.inviter_id, p.username
    from public.invites i
    left join public.profiles p on p.id = i.invitee_id
    where i.campaign_id is not null
      and i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
      and i.expires_at <= now()
    limit 500
  loop
    update public.invites
    set
      status = 'EXPIRED',
      expired_at = coalesce(expired_at, now()),
      expired_notified_at = now(),
      updated_at = now()
    where invitee_id = v_rec.invitee_id;

    perform public.referral_notify(
      v_rec.inviter_id, v_rec.invitee_id, v_rec.invitee_id, v_rec.username,
      'expired', 0, 'referral_expired:' || v_rec.invitee_id::text
    );
    v_expired := v_expired + 1;
  end loop;

  update public.referral_clicks
  set status = 'expired'
  where status in ('open', 'resolved')
    and expires_at <= now();

  return jsonb_build_object(
    'refreshed', v_refreshed,
    'failed', v_failed,
    'expiring_notified', v_expiring,
    'expired', v_expired
  );
end;
$$;

revoke all on function public.run_referral_jobs() from public, anon, authenticated;
grant execute on function public.run_referral_jobs() to service_role;

-- ---------------------------------------------------------------------------
-- 8) Olay tetikleyicileri: profil, çağrı, defter, cihaz
-- ---------------------------------------------------------------------------

create or replace function public.referral_on_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.referral_refresh_invite(new.id, false);
  return new;
end;
$$;

revoke all on function public.referral_on_profile_update() from public, anon, authenticated;

create or replace function public.referral_on_private_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.referral_refresh_invite(new.user_id, false);
  return new;
end;
$$;

revoke all on function public.referral_on_private_profile_update() from public, anon, authenticated;

create or replace function public.referral_on_auth_user_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.referral_refresh_invite(new.id, false);
  return new;
end;
$$;

revoke all on function public.referral_on_auth_user_update() from public, anon, authenticated;

create or replace function public.referral_on_call_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'ended' then
    perform public.referral_refresh_invite(new.caller_id, false);
    perform public.referral_refresh_invite(new.callee_id, false);
  end if;
  return new;
end;
$$;

revoke all on function public.referral_on_call_update() from public, anon, authenticated;

create or replace function public.referral_on_call_charge()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.referral_refresh_invite(new.caller_id, false);
  if new.callee_id <> new.caller_id then
    perform public.referral_refresh_invite(new.callee_id, false);
  end if;
  return new;
end;
$$;

revoke all on function public.referral_on_call_charge() from public, anon, authenticated;

create or replace function public.referral_on_coin_ledger()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.coin_kind = 'purchased' and (
    (new.delta < 0 and new.entry_type::text in ('call_spend', 'gift_spend', 'frame_purchase'))
    or new.entry_type::text = 'refund'
  ) then
    perform public.referral_refresh_invite(new.user_id, false);
  end if;
  return new;
end;
$$;

revoke all on function public.referral_on_coin_ledger() from public, anon, authenticated;

create or replace function public.referral_on_user_device()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.referral_refresh_invite(new.user_id, false);
  return new;
end;
$$;

revoke all on function public.referral_on_user_device() from public, anon, authenticated;

drop trigger if exists referral_profile_update on public.profiles;
create trigger referral_profile_update
after update of first_name, last_name, bio, avatar_url, country_code on public.profiles
for each row execute function public.referral_on_profile_update();

drop trigger if exists referral_private_profile_update on public.profiles_private;
create trigger referral_private_profile_update
after update of onboarding_completed, status, role on public.profiles_private
for each row execute function public.referral_on_private_profile_update();

drop trigger if exists referral_auth_user_update on auth.users;
create trigger referral_auth_user_update
after update of email_confirmed_at, phone_confirmed_at on auth.users
for each row execute function public.referral_on_auth_user_update();

drop trigger if exists referral_call_update on public.calls;
create trigger referral_call_update
after update of status on public.calls
for each row execute function public.referral_on_call_update();

drop trigger if exists referral_call_charge_insert on public.call_charges;
create trigger referral_call_charge_insert
after insert on public.call_charges
for each row execute function public.referral_on_call_charge();

drop trigger if exists referral_coin_ledger_insert on public.coin_ledger;
create trigger referral_coin_ledger_insert
after insert on public.coin_ledger
for each row execute function public.referral_on_coin_ledger();

drop trigger if exists referral_user_device_change on public.user_devices;
create trigger referral_user_device_change
after insert or update of device_hash on public.user_devices
for each row execute function public.referral_on_user_device();

-- ---------------------------------------------------------------------------
-- 9) Durum geçişi bekçisi
-- ---------------------------------------------------------------------------

create or replace function public.referral_validate_status_transition()
returns trigger
language plpgsql
as $$
begin
  if old.status = new.status then
    return new;
  end if;

  if old.status in ('SUSPICIOUS', 'REJECTED', 'EXPIRED')
     or new.status in ('SUSPICIOUS', 'REJECTED', 'EXPIRED') then
    return new;
  end if;

  if public.referral_status_rank(new.status) < public.referral_status_rank(old.status) then
    raise exception 'invalid_referral_status_transition'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.referral_validate_status_transition() from public, anon, authenticated;

drop trigger if exists referral_invites_status_guard on public.invites;
create trigger referral_invites_status_guard
before update of status on public.invites
for each row execute function public.referral_validate_status_transition();

commit;
