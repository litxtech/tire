-- 20270520000000_invite_purchase_rewards.sql
-- SIGO INVITE satın alma modeline geçer:
--   * Davetli $4.99 ve üzeri ilk coin paketini satın alırsa davet edene $0.40
--   * Davetli bir görüntülü görüşmede $1.99 ve üzeri paket satarsa davet edene $0.20
--   Her görev davetli başına bir kez geçerlidir. Ödüller 72 saat onayda
--   bekletilir; ödeme iade edilirse ödül iptal edilir (yatırıldıysa geri alınır).
--   Davet eden, takip listesinden bağlantıyı kesebilir (referral_unlink_invitee):
--   bekleyen ödüller iptal olur, kazanılmış ödüller korunur.
-- Coin muhasebe değeri 1.00 -> 0.80 sent/coin (usd_per_coin_micros 10000 -> 8000).
-- Komisyon oranı değişmez (%40/%60).

begin;

-- ---------------------------------------------------------------------------
-- 1) Şema: yeni kampanya alanları ve bağlantı kesme izleri
-- ---------------------------------------------------------------------------
alter table public.referral_campaigns
  add column if not exists purchase_reward_minor integer not null default 0,
  add column if not exists sale_reward_minor integer not null default 0,
  add column if not exists min_purchase_minor integer not null default 499,
  add column if not exists min_sale_minor integer not null default 199,
  add column if not exists reward_hold_hours smallint not null default 72;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'referral_campaigns_purchase_reward_minor_check') then
    alter table public.referral_campaigns
      add constraint referral_campaigns_purchase_reward_minor_check
      check (purchase_reward_minor between 0 and 100000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'referral_campaigns_sale_reward_minor_check') then
    alter table public.referral_campaigns
      add constraint referral_campaigns_sale_reward_minor_check
      check (sale_reward_minor between 0 and 100000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'referral_campaigns_min_purchase_minor_check') then
    alter table public.referral_campaigns
      add constraint referral_campaigns_min_purchase_minor_check
      check (min_purchase_minor between 0 and 10000000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'referral_campaigns_min_sale_minor_check') then
    alter table public.referral_campaigns
      add constraint referral_campaigns_min_sale_minor_check
      check (min_sale_minor between 0 and 10000000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'referral_campaigns_reward_hold_hours_check') then
    alter table public.referral_campaigns
      add constraint referral_campaigns_reward_hold_hours_check
      check (reward_hold_hours between 1 and 720);
  end if;
end $$;

alter table public.invites
  add column if not exists unlinked_at timestamptz,
  add column if not exists unlinked_by uuid;

alter table public.invites drop constraint if exists invites_status_check;
alter table public.invites add constraint invites_status_check check (status in (
  'LINK_OPENED', 'REGISTRATION_PENDING', 'REGISTERED', 'CONTACT_VERIFIED',
  'PROFILE_COMPLETED', 'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED',
  'SPENDING_PENDING', 'SPENDING_COMPLETED', 'FINAL_REVIEW',
  'PURCHASE_COMPLETED', 'SALE_COMPLETED',
  'COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED', 'SUSPICIOUS'
));

alter table public.referral_steps drop constraint if exists referral_steps_kind_check;
alter table public.referral_steps add constraint referral_steps_kind_check
  check (kind in ('registration', 'first_call', 'spending', 'final', 'purchase', 'sale'));

alter table public.referral_milestones drop constraint if exists referral_milestones_kind_check;
alter table public.referral_milestones add constraint referral_milestones_kind_check
  check (kind in ('registration', 'first_call', 'spending', 'final', 'purchase', 'sale'));

alter table public.referral_rewards drop constraint if exists referral_rewards_kind_check;
alter table public.referral_rewards add constraint referral_rewards_kind_check
  check (kind in ('registration', 'first_call', 'spending', 'final', 'purchase', 'sale'));

-- ---------------------------------------------------------------------------
-- 2) Durum sıralaması ve geçiş bekçisi
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referral_status_rank(p_status text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
AS $function$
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
    when 'PURCHASE_COMPLETED' then 60
    when 'SALE_COMPLETED' then 60
    when 'COMPLETED' then 100
    when 'REWARD_DISTRIBUTED' then 110
    when 'SUSPICIOUS' then 0
    when 'REJECTED' then 0
    when 'EXPIRED' then 0
    else 0
  end;
$function$;

CREATE OR REPLACE FUNCTION public.referral_validate_status_transition()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  -- Satın alma görevleri iade ile geri alınabilir; davet durumu artık
  -- ödül durumlarından türetilen bir özet olduğu için tüm geçişlere izin verilir.
  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3) Bildirim metinleri
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referral_notify(p_user_id uuid, p_actor_id uuid, p_entity_id uuid, p_username text, p_kind text, p_coins integer DEFAULT 0, p_dedupe text DEFAULT NULL::text)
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
    when 'registration_completed' then
      case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
    when 'call_completed' then
      case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
    when 'call_reward' then
      case when v_lang = 'tr' then 'Görüşme ödülü kazandın' else 'Call reward earned' end
    when 'spending_completed' then
      case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
    when 'spending_reward' then
      case when v_lang = 'tr' then 'Harcama ödülü kazandın' else 'Spending reward earned' end
    when 'referral_completed' then
      case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
    when 'final_reward' then
      case when v_lang = 'tr' then 'Final ödülü kazandın' else 'Final reward earned' end
    when 'purchase_completed' then
      case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
    when 'sale_completed' then
      case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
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
    when 'registration_completed' then
      case when v_lang = 'tr'
        then 'Davet ettiğin @' || v_friend || ' kişi kayıt ve profil görevini tamamladı.'
        else 'The person you invited (@' || v_friend || ') completed the registration and profile task.'
      end
    when 'registration_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' kaydını tamamladı. +' || p_coins || ' bonus coin hesabına eklendi.'
        else '@' || v_friend || ' completed registration. +' || p_coins || ' bonus coins were added to your wallet.'
      end
    when 'call_completed' then
      case when v_lang = 'tr'
        then 'Davet ettiğin @' || v_friend || ' kişi ilk görüntülü görüşme görevini tamamladı.'
        else 'The person you invited (@' || v_friend || ') completed the first video call task.'
      end
    when 'call_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' için +' || p_coins || ' bonus coin kazandın.'
        else 'You earned +' || p_coins || ' bonus coins for @' || v_friend || '.'
      end
    when 'spending_completed' then
      case when v_lang = 'tr'
        then 'Davet ettiğin @' || v_friend || ' kişi uygun coin harcaması görevini tamamladı.'
        else 'The person you invited (@' || v_friend || ') completed the eligible coin spending task.'
      end
    when 'spending_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' için +' || p_coins || ' bonus coin kazandın.'
        else 'You earned +' || p_coins || ' bonus coins for @' || v_friend || '.'
      end
    when 'referral_completed' then
      case when v_lang = 'tr'
        then 'Davet ettiğin @' || v_friend || ' kişi final bonusu görevini tamamladı.'
        else 'The person you invited (@' || v_friend || ') completed the final bonus task.'
      end
    when 'final_reward' then
      case when v_lang = 'tr'
        then 'Final bonusu +' || p_coins || ' coin hesabına eklendi.'
        else 'The final bonus of +' || p_coins || ' coins was added to your wallet.'
      end
    when 'purchase_completed' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' ilk kez coin paketi satın aldı. Ödülün onaydan sonra kazanç bakiyene eklenecek.'
        else '@' || v_friend || ' made a first coin package purchase. Your reward will be added to your earnings balance after confirmation.'
      end
    when 'sale_completed' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' görüşmede coin paketi sattı. Ödülün onaydan sonra kazanç bakiyene eklenecek.'
        else '@' || v_friend || ' sold a coin package in a video call. Your reward will be added to your earnings balance after confirmation.'
      end
    when 'expiring' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' davetini tamamlamak için 3 gün kaldı.'
        else 'Only 3 days left to complete the referral for @' || v_friend || '.'
      end
    when 'expired' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' daveti süresinde tamamlanmadı. Kazanılan ödüller korunur.'
        else 'The referral for @' || v_friend || ' was not completed in time. Earned rewards are kept.'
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
  ) || case
    when p_kind in (
      'registration_completed', 'call_completed', 'spending_completed',
      'referral_completed', 'purchase_completed', 'sale_completed'
    ) then jsonb_build_object('title', v_body)
    else '{}'::jsonb
  end;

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

CREATE OR REPLACE FUNCTION public.referral_notify_cash(p_user_id uuid, p_actor_id uuid, p_entity_id uuid, p_username text, p_kind text, p_amount_minor integer, p_dedupe text DEFAULT NULL::text)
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
    when 'purchase_reward' then
      case when v_lang = 'tr' then 'Davet ödülü kazandın' else 'Referral reward earned' end
    when 'sale_reward' then
      case when v_lang = 'tr' then 'Davet ödülü kazandın' else 'Referral reward earned' end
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
    when 'purchase_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' ilk coin paketini satın aldı. +' || v_amount || ' çekilebilir kazanç bakiyene eklendi.'
        else '@' || v_friend || ' made their first coin package purchase. +' || v_amount || ' was added to your withdrawable earnings balance.'
      end
    when 'sale_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' görüşmede coin paketi sattı. +' || v_amount || ' çekilebilir kazanç bakiyene eklendi.'
        else '@' || v_friend || ' sold a coin package in a call. +' || v_amount || ' was added to your withdrawable earnings balance.'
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

-- ---------------------------------------------------------------------------
-- 4) Kampanya genel görünümü
-- ---------------------------------------------------------------------------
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
    'purchase_reward_minor', p_campaign.purchase_reward_minor,
    'sale_reward_minor', p_campaign.sale_reward_minor,
    'min_purchase_minor', p_campaign.min_purchase_minor,
    'min_sale_minor', p_campaign.min_sale_minor,
    'reward_hold_hours', p_campaign.reward_hold_hours,
    'total_reward_minor',
      p_campaign.registration_reward_minor
      + p_campaign.first_call_reward_minor
      + p_campaign.spending_reward_minor
      + p_campaign.final_bonus_minor
      + p_campaign.purchase_reward_minor
      + p_campaign.sale_reward_minor,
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

-- ---------------------------------------------------------------------------
-- 5) Ödül oluşturma / yatırma
-- ---------------------------------------------------------------------------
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
  v_release timestamptz;
  v_meta jsonb;
begin
  if p_invitee is null or p_campaign.id is null then
    return null;
  end if;
  if p_kind not in ('registration', 'first_call', 'spending', 'final', 'purchase', 'sale') then
    return null;
  end if;

  v_coins := coalesce(case p_kind
    when 'registration' then p_campaign.registration_reward_coins
    when 'first_call' then p_campaign.first_call_reward_coins
    when 'spending' then p_campaign.spending_reward_coins
    when 'purchase' then 0
    when 'sale' then 0
    else p_campaign.final_bonus_coins
  end, 0);

  v_minor := coalesce(case p_kind
    when 'registration' then p_campaign.registration_reward_minor
    when 'first_call' then p_campaign.first_call_reward_minor
    when 'spending' then p_campaign.spending_reward_minor
    when 'purchase' then p_campaign.purchase_reward_minor
    when 'sale' then p_campaign.sale_reward_minor
    else p_campaign.final_bonus_minor
  end, 0);

  if v_coins <= 0 and v_minor <= 0 then
    return null;
  end if;

  select * into v_inv from public.invites where invitee_id = p_invitee;
  if v_inv.invitee_id is null then
    return null;
  end if;
  if v_inv.review_status = 'rejected' or v_inv.unlinked_at is not null then
    return null;
  end if;

  v_release := nullif(btrim(coalesce(p_evidence ->> 'release_after', '')), '')::timestamptz;

  insert into public.referral_milestones (
    invite_id, campaign_id, kind, status, completed_at, evidence
  )
  values (
    p_invitee, p_campaign.id, p_kind, 'completed', now(),
    coalesce(p_evidence, '{}'::jsonb)
  )
  on conflict do nothing;

  v_key := 'referral:' || p_invitee::text || ':' || p_kind;

  v_meta := jsonb_build_object(
    'campaign_code', p_campaign.code,
    'risk_score', v_inv.risk_score,
    'review_status', v_inv.review_status
  ) || case
    when v_release is not null then jsonb_build_object('release_after', v_release)
    else '{}'::jsonb
  end;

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
    case when p_hold or (v_release is not null and v_release > now()) then 'held' else 'pending' end,
    v_key,
    v_meta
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
      where invite_id = p_invitee and kind = p_kind and status <> 'awarded';
    end if;
    return v_reward.id;
  end if;

  if v_release is not null and v_release > now() then
    -- Zamanlı onay: ödül 72 saat onayda bekler, süre dolunca tazeleme yatırır.
    if v_reward.status in ('pending', 'failed') then
      update public.referral_rewards
      set
        status = 'held',
        metadata = metadata
          || jsonb_build_object('held_reason', coalesce(metadata ->> 'held_reason', 'settlement'))
          || jsonb_build_object('release_after', v_release)
      where id = v_reward.id
      returning * into v_reward;
    elsif v_reward.status = 'held' then
      update public.referral_rewards
      set metadata = metadata || jsonb_build_object('release_after', v_release)
      where id = v_reward.id
      returning * into v_reward;
    end if;

    update public.referral_milestones
    set
      status = 'held',
      evidence = coalesce(evidence, '{}'::jsonb) || jsonb_build_object('release_after', v_release)
    where invite_id = p_invitee and kind = p_kind
      and status not in ('awarded', 'rejected');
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

  if v_reward.id is null then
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
    when 'purchase' then 'purchase_reward'
    when 'sale' then 'sale_reward'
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

-- ---------------------------------------------------------------------------
-- 6) Davet tazeleme: iki görevli satın alma modeli
-- ---------------------------------------------------------------------------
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
  v_hold boolean := false;
  v_reward public.referral_rewards;
  v_new_status text;
  v_review text;
  v_old_rank integer;
  v_new_rank integer;
  v_payment_id uuid;
  v_payment_minor integer := 0;
  v_payment_paid_at timestamptz;
  v_sale_id uuid;
  v_sale_minor integer := 0;
  v_sale_paid_at timestamptz;
  v_purchase_done boolean := false;
  v_sale_done boolean := false;
  v_kind text;
  v_done boolean;
  v_evidence jsonb := '{}'::jsonb;
  v_release timestamptz;
  v_pr text;
  v_sr text;
  v_completed boolean := false;
  v_expire boolean := false;
  v_earn public.earnings_wallets;
  v_adj uuid;
  v_reason text;
begin
  if p_invitee is null then
    return null;
  end if;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee
  for update;

  if v_inv.invitee_id is null then
    return null;
  end if;

  if v_inv.campaign_id is null then
    return jsonb_build_object('legacy', true, 'status', v_inv.status);
  end if;

  select * into v_camp
  from public.referral_campaigns
  where id = v_inv.campaign_id;

  if v_camp.id is null then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtext('referral:' || p_invitee::text));

  if v_inv.unlinked_at is not null then
    return jsonb_build_object('status', v_inv.status, 'unlinked', true);
  end if;

  if v_inv.review_status = 'rejected' then
    return jsonb_build_object('status', v_inv.status, 'rejected', true);
  end if;

  -- Davetli hesabını sildiyse ya da silme sürecine girdiyse kalan ödüller
  -- iptal edilir; silinmiş hesap yeni görev tamamlayamaz.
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

  if v_inv.status = 'EXPIRED' and not p_admin then
    return jsonb_build_object('status', 'EXPIRED', 'expired', true);
  end if;

  -- Kanıt 1: davetli, pencere içinde eşik ve üzeri ilk canlı paketi satın aldı mı?
  select p.id, p.amount_minor, coalesce(p.paid_at, p.created_at)
    into v_payment_id, v_payment_minor, v_payment_paid_at
  from public.payments p
  where p.user_id = p_invitee
    and p.status::text = 'paid'
    and p.environment = 'live'
    and p.amount_minor >= v_camp.min_purchase_minor
    and coalesce(p.paid_at, p.created_at) >= v_inv.created_at
    and coalesce(p.paid_at, p.created_at) <= v_inv.expires_at
  order by coalesce(p.paid_at, p.created_at)
  limit 1;

  v_purchase_done := v_payment_id is not null;

  -- Kanıt 2: davetli, pencere içinde eşik ve üzeri canlı görüşme içi paket sattı mı?
  select s.id, s.amount_minor, coalesce(s.paid_at, s.created_at)
    into v_sale_id, v_sale_minor, v_sale_paid_at
  from public.call_package_sales s
  where s.host_id = p_invitee
    and s.status::text = 'paid'
    and s.environment = 'live'
    and s.amount_minor >= v_camp.min_sale_minor
    and coalesce(s.paid_at, s.created_at) >= v_inv.created_at
    and coalesce(s.paid_at, s.created_at) <= v_inv.expires_at
  order by coalesce(s.paid_at, s.created_at)
  limit 1;

  v_sale_done := v_sale_id is not null;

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
    v_hold := false;
  elsif v_inv.review_status = 'approved' then
    v_hold := false;
  else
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

  -- Görev ödülleri: purchase ($4.99+ ilk alım) ve sale ($1.99+ görüşme içi satış).
  foreach v_kind in array array['purchase', 'sale']::text[] loop
    v_evidence := '{}'::jsonb;
    v_release := null;

    if v_kind = 'purchase' then
      v_done := v_purchase_done;
      if v_done then
        v_release := v_payment_paid_at + make_interval(hours => v_camp.reward_hold_hours);
        v_evidence := jsonb_build_object(
          'payment_id', v_payment_id,
          'amount_minor', v_payment_minor,
          'qualifying_at', v_payment_paid_at,
          'release_after', v_release
        );
      end if;
    else
      v_done := v_sale_done;
      if v_done then
        v_release := v_sale_paid_at + make_interval(hours => v_camp.reward_hold_hours);
        v_evidence := jsonb_build_object(
          'sale_id', v_sale_id,
          'amount_minor', v_sale_minor,
          'qualifying_at', v_sale_paid_at,
          'release_after', v_release
        );
      end if;
    end if;

    select * into v_reward
    from public.referral_rewards
    where invite_id = p_invitee and kind = v_kind
    for update;

    if v_done then
      if v_reward.id is null then
        perform public.referral_notify(
          v_inv.inviter_id, p_invitee, p_invitee, v_username,
          v_kind || '_completed', 0,
          'referral_' || v_kind || '_completed:' || p_invitee::text
        );
        perform public.referral_award(p_invitee, v_camp, v_kind, v_hold, v_evidence);
      else
        v_release := nullif(btrim(coalesce(v_reward.metadata ->> 'release_after', '')), '')::timestamptz;
        if v_release is null then
          if v_kind = 'purchase' then
            v_release := v_payment_paid_at + make_interval(hours => v_camp.reward_hold_hours);
          else
            v_release := v_sale_paid_at + make_interval(hours => v_camp.reward_hold_hours);
          end if;
        end if;

        if v_reward.status = 'pending' and v_hold then
          update public.referral_rewards
          set status = 'held',
              metadata = metadata || jsonb_build_object('held_reason', 'risk')
          where id = v_reward.id;

          update public.referral_milestones
          set status = 'held'
          where invite_id = p_invitee and kind = v_kind and status = 'completed';
        elsif v_reward.status in ('held', 'pending')
              and (not v_hold or v_inv.review_status = 'approved' or p_admin)
              and (v_release is null or v_release <= now()) then
          begin
            perform public.referral_credit_reward(v_reward.id);
          exception when others then
            update public.referral_rewards
            set status = 'failed', attempts = attempts + 1, last_error = left(sqlerrm, 500)
            where id = v_reward.id;
          end;
        elsif v_reward.status = 'failed'
              and (v_inv.review_status = 'approved' or p_admin or v_reward.attempts < 5)
              and (not v_hold or v_inv.review_status = 'approved' or p_admin)
              and (v_release is null or v_release <= now()) then
          begin
            perform public.referral_credit_reward(v_reward.id);
          exception when others then
            update public.referral_rewards
            set status = 'failed', attempts = attempts + 1, last_error = left(sqlerrm, 500)
            where id = v_reward.id;
          end;
        end if;
      end if;
    else
      -- Kanıt yok: ödeme iade/iptal edildi ya da hiç yapılmadı.
      if v_reward.id is not null and v_reward.status in ('pending', 'held', 'failed') then
        update public.referral_rewards
        set status = 'rejected',
            metadata = metadata || jsonb_build_object(
              'rejected_reason', 'payment_refunded',
              'rejected_at', now()
            )
        where id = v_reward.id;

        update public.referral_milestones
        set status = 'rejected'
        where invite_id = p_invitee and kind = v_kind;
      elsif v_reward.id is not null and v_reward.status = 'credited'
            and coalesce(v_reward.amount_minor, 0) > 0 then
        -- Ödül yatırıldıktan sonra iade geldi: bakiye yeterliyse otomatik geri al.
        perform public.ensure_finance_accounts(v_inv.inviter_id);
        select * into v_earn
        from public.earnings_wallets
        where user_id = v_inv.inviter_id
        for update;

        if v_earn.available_minor >= v_reward.amount_minor then
          v_reason := 'SIGO INVITE iade: ' || v_kind || ' ödülü iade nedeniyle geri alındı';
          insert into public.admin_earnings_adjustments (
            actor_id, target_user_id, idempotency_key, before_minor, after_minor,
            delta_minor, currency, reason
          )
          values (
            null,
            v_inv.inviter_id,
            'referral:refund_clawback:' || v_reward.id::text,
            v_earn.available_minor,
            v_earn.available_minor - v_reward.amount_minor,
            -v_reward.amount_minor,
            'USD',
            v_reason
          )
          on conflict (idempotency_key) do nothing
          returning id into v_adj;

          if v_adj is not null then
            update public.earnings_wallets
            set
              available_minor = available_minor - v_reward.amount_minor,
              updated_at = now()
            where user_id = v_inv.inviter_id;

            update public.referral_rewards
            set
              status = 'reversed',
              metadata = metadata || jsonb_build_object(
                'clawed_back_at', now(),
                'clawback_reason', 'payment_refunded',
                'clawback_adjustment_id', v_adj
              )
            where id = v_reward.id;

            update public.referral_milestones
            set status = 'rejected'
            where invite_id = p_invitee and kind = v_kind;

            update public.invites
            set
              total_reward_minor = greatest(total_reward_minor - v_reward.amount_minor, 0),
              updated_at = now()
            where invitee_id = p_invitee;
          end if;
        else
          -- Bakiye yetmiyor: yönetici incelemesine düşür (para hareketi yapılmaz).
          update public.invites
          set
            flagged = true,
            flag_reason = coalesce(flag_reason, 'referral_refund'),
            reward_hold = true,
            review_status = case
              when review_status in ('approved', 'rejected') then review_status
              else 'pending'
            end,
            updated_at = now()
          where invitee_id = p_invitee;

          perform public.referral_notify(
            v_inv.inviter_id, p_invitee, p_invitee, v_username,
            'under_review', 0, 'referral_under_review:' || p_invitee::text
          );
        end if;
      end if;
    end if;
  end loop;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee;

  select status into v_pr
  from public.referral_rewards
  where invite_id = p_invitee and kind = 'purchase';
  select status into v_sr
  from public.referral_rewards
  where invite_id = p_invitee and kind = 'sale';

  v_completed := coalesce(v_pr, '') = 'credited' and coalesce(v_sr, '') = 'credited';
  v_review := v_inv.review_status;

  if v_review = 'rejected' then
    v_new_status := 'REJECTED';
  elsif v_hold then
    v_new_status := 'SUSPICIOUS';
  elsif v_completed then
    v_new_status := 'REWARD_DISTRIBUTED';
  elsif v_sale_done then
    v_new_status := 'SALE_COMPLETED';
  elsif v_purchase_done then
    v_new_status := 'PURCHASE_COMPLETED';
  elsif v_inv.status = 'EXPIRED' then
    v_new_status := 'EXPIRED';
  elsif v_email is not null or v_phone is not null then
    v_new_status := 'CONTACT_VERIFIED';
  else
    v_new_status := 'REGISTERED';
  end if;

  -- Pencere kapandıysa ve onayda bekleyen ödül kalmadıysa davet kapanır.
  v_expire := now() > v_inv.expires_at
    and not p_admin
    and v_new_status not in ('REWARD_DISTRIBUTED', 'REJECTED', 'EXPIRED')
    and not exists (
      select 1 from public.referral_rewards r
      where r.invite_id = p_invitee
        and r.kind in ('purchase', 'sale')
        and r.status in ('pending', 'held', 'failed')
    );

  if v_expire then
    v_new_status := 'EXPIRED';
  end if;

  if v_new_status <> v_inv.status then
    update public.invites
    set
      status = v_new_status,
      completed_at = case
        when v_new_status = 'REWARD_DISTRIBUTED' then coalesce(completed_at, now())
        else completed_at
      end,
      final_rewarded_at = case
        when v_new_status = 'REWARD_DISTRIBUTED' then coalesce(final_rewarded_at, now())
        else final_rewarded_at
      end,
      expired_at = case
        when v_new_status = 'EXPIRED' then coalesce(expired_at, now())
        else expired_at
      end,
      updated_at = now()
    where invitee_id = p_invitee;

    if v_new_status = 'EXPIRED' and v_inv.status <> 'EXPIRED' then
      perform public.referral_notify(
        v_inv.inviter_id, p_invitee, p_invitee, v_username,
        'expired', 0, 'referral_expired:' || p_invitee::text
      );
    end if;
  elsif v_new_status = v_inv.status
        and v_new_status = 'REWARD_DISTRIBUTED'
        and v_inv.completed_at is null then
    update public.invites
    set
      completed_at = coalesce(completed_at, now()),
      final_rewarded_at = coalesce(final_rewarded_at, now()),
      updated_at = now()
    where invitee_id = p_invitee;
  end if;

  update public.invites
  set last_refreshed_at = now()
  where invitee_id = p_invitee;

  -- Dönen durum, gerçekten yazılmış olan durumdur.
  select * into v_inv
  from public.invites
  where invitee_id = p_invitee;
  select status into v_pr
  from public.referral_rewards
  where invite_id = p_invitee and kind = 'purchase';
  select status into v_sr
  from public.referral_rewards
  where invite_id = p_invitee and kind = 'sale';

  return jsonb_build_object(
    'status', v_inv.status,
    'stages', jsonb_build_object('purchase', v_purchase_done, 'sale', v_sale_done),
    'purchase_done', v_purchase_done,
    'sale_done', v_sale_done,
    'purchase_reward_status', v_pr,
    'sale_reward_status', v_sr,
    'expired', v_inv.status = 'EXPIRED',
    'purchase_release_after', case
      when v_purchase_done then v_payment_paid_at + make_interval(hours => v_camp.reward_hold_hours)
    end,
    'sale_release_after', case
      when v_sale_done then v_sale_paid_at + make_interval(hours => v_camp.reward_hold_hours)
    end,
    'risk_score', v_risk,
    'risk_flags', v_flags,
    'reward_hold', v_hold,
    'total_reward_coins', v_inv.total_reward_coins,
    'total_reward_minor', v_inv.total_reward_minor
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 7) Tazeleme kuyruğu ve zamanlanmış işler
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referral_enqueue_refresh(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if p_user_id is null then
    return;
  end if;

  insert into public.referral_refresh_queue (invitee_id)
  select i.invitee_id
  from public.invites i
  where i.invitee_id = p_user_id
    and i.campaign_id is not null
    and i.unlinked_at is null
    and i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
  on conflict (invitee_id) do nothing;
end;
$function$;

CREATE OR REPLACE FUNCTION public.run_referral_jobs()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_queued integer := 0;
  v_refreshed integer := 0;
  v_failed integer := 0;
  v_expiring integer := 0;
  v_expired integer := 0;
  v_rec record;
begin
  -- Ödeme / satış sonrası bekleyen tazelemeler önce işlenir.
  for v_rec in
    select invitee_id
    from public.referral_refresh_queue
    order by requested_at
    limit 500
  loop
    begin
      perform public.referral_refresh_invite(v_rec.invitee_id, false);
      v_refreshed := v_refreshed + 1;
    exception when others then
      v_failed := v_failed + 1;
    end;

    delete from public.referral_refresh_queue
    where invitee_id = v_rec.invitee_id;

    v_queued := v_queued + 1;
  end loop;

  for v_rec in
    select i.invitee_id
    from public.invites i
    where i.campaign_id is not null
      and i.unlinked_at is null
      and i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
      and (i.last_refreshed_at is null or i.last_refreshed_at < now() - interval '10 minutes')
    order by i.last_refreshed_at nulls first, i.expires_at
    limit 500
  loop
    begin
      perform public.referral_refresh_invite(v_rec.invitee_id, false);
      v_refreshed := v_refreshed + 1;
    exception when others then
      v_failed := v_failed + 1;
    end;
  end loop;

  -- Onay bekleyen ödülü olan davetler için "süre doluyor" bildirimi gitmez.
  for v_rec in
    select i.invitee_id, i.inviter_id, p.username
    from public.invites i
    left join public.profiles p on p.id = i.invitee_id
    where i.campaign_id is not null
      and i.unlinked_at is null
      and i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
      and i.expires_at <= now() + interval '3 days'
      and i.expires_at > now()
      and i.expiring_notified_at is null
      and not exists (
        select 1 from public.referral_rewards r
        where r.invite_id = i.invitee_id
          and r.kind in ('purchase', 'sale')
          and r.status in ('pending', 'held', 'failed')
      )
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

  -- Onayda bekleyen ödülü olan davet kapanmaz; ödül süresi dolunca tazeleme yatırır.
  for v_rec in
    select i.invitee_id, i.inviter_id, p.username
    from public.invites i
    left join public.profiles p on p.id = i.invitee_id
    where i.campaign_id is not null
      and i.unlinked_at is null
      and i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
      and i.expires_at <= now()
      and not exists (
        select 1 from public.referral_rewards r
        where r.invite_id = i.invitee_id
          and r.kind in ('purchase', 'sale')
          and r.status in ('pending', 'held', 'failed')
      )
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
    'queued', v_queued,
    'refreshed', v_refreshed,
    'failed', v_failed,
    'expiring_notified', v_expiring,
    'expired', v_expired
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 8) Ödeme ve görüşme içi satış tetikleyicileri (kuyruğa yazma)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referral_on_payment_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.user_id is null then
    return new;
  end if;
  if new.status::text not in ('paid', 'refunded') then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and old.status is not distinct from new.status
     and old.paid_at is not distinct from new.paid_at then
    return new;
  end if;

  begin
    perform public.referral_enqueue_refresh(new.user_id);
  exception when others then
    null;
  end;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.referral_on_call_sale_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.host_id is null then
    return new;
  end if;
  if new.status::text not in ('paid', 'refunded') then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and old.status is not distinct from new.status
     and old.paid_at is not distinct from new.paid_at then
    return new;
  end if;

  begin
    perform public.referral_enqueue_refresh(new.host_id);
  exception when others then
    null;
  end;

  return new;
end;
$function$;

drop trigger if exists referral_payments_enqueue on public.payments;
create trigger referral_payments_enqueue
  after insert or update of status, paid_at on public.payments
  for each row execute function public.referral_on_payment_change();

drop trigger if exists referral_call_sales_enqueue on public.call_package_sales;
create trigger referral_call_sales_enqueue
  after insert or update of status, paid_at on public.call_package_sales
  for each row execute function public.referral_on_call_sale_change();

revoke all on function public.referral_on_payment_change() from public, anon, authenticated;
revoke all on function public.referral_on_call_sale_change() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 9) Davet edenin bağlantıyı kesmesi
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.referral_unlink_invitee(p_invitee uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invites;
  v_rejected integer := 0;
  v_kept_minor integer := 0;
  v_status text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_invitee is null then
    raise exception 'referral_not_found' using errcode = '22023';
  end if;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee
  for update;

  if v_inv.invitee_id is null or v_inv.inviter_id <> v_uid then
    raise exception 'referral_not_found' using errcode = '22023';
  end if;

  if v_inv.unlinked_at is not null then
    return jsonb_build_object(
      'invitee_id', p_invitee,
      'unlinked', true,
      'already', true,
      'status', v_inv.status,
      'cancelled_rewards', 0,
      'kept_minor', v_inv.total_reward_minor
    );
  end if;

  -- Bekleyen / onaydaki ödüller iptal edilir; yatırılmış ödüller korunur.
  update public.referral_rewards
     set status = 'rejected',
         metadata = metadata || jsonb_build_object(
           'rejected_reason', 'inviter_unlinked',
           'rejected_at', now()
         )
   where invite_id = p_invitee
     and status in ('pending', 'held', 'failed');
  get diagnostics v_rejected = row_count;

  update public.referral_milestones
     set status = 'rejected'
   where invite_id = p_invitee
     and status in ('pending', 'completed', 'held');

  delete from public.referral_refresh_queue
  where invitee_id = p_invitee;

  update public.invites
     set
       unlinked_at = now(),
       unlinked_by = v_uid,
       flag_reason = coalesce(flag_reason, 'inviter_unlinked'),
       status = case
         when status in ('REWARD_DISTRIBUTED', 'COMPLETED') then status
         else 'REJECTED'
       end,
       updated_at = now()
   where invitee_id = p_invitee;

  select coalesce(sum(amount_minor), 0)::int
    into v_kept_minor
  from public.referral_rewards
  where invite_id = p_invitee and status = 'credited';

  select status into v_status
  from public.invites
  where invitee_id = p_invitee;

  return jsonb_build_object(
    'invitee_id', p_invitee,
    'unlinked', true,
    'already', false,
    'status', v_status,
    'cancelled_rewards', v_rejected,
    'kept_minor', v_kept_minor
  );
end;
$function$;

revoke all on function public.referral_unlink_invitee(uuid) from public, anon;
grant execute on function public.referral_unlink_invitee(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 10) Özet ve panel
-- ---------------------------------------------------------------------------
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
  v_task_total integer := 0;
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
      + v_camp.final_bonus_minor
      + v_camp.purchase_reward_minor
      + v_camp.sale_reward_minor;

    select count(*)::int into v_task_total
    from public.referral_steps
    where campaign_id = v_camp.id;
  end if;

  select
    count(*)::int,
    count(*) filter (
      where i.status in (
        'REGISTERED', 'CONTACT_VERIFIED', 'PROFILE_COMPLETED',
        'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED', 'SPENDING_PENDING',
        'SPENDING_COMPLETED', 'FINAL_REVIEW', 'PURCHASE_COMPLETED',
        'SALE_COMPLETED', 'COMPLETED', 'REWARD_DISTRIBUTED'
      )
    )::int,
    count(*) filter (
      where v_task_total > 0
        and i.status not in ('EXPIRED', 'REJECTED')
        and (
          select count(*)
          from public.referral_rewards r
          where r.invite_id = i.invitee_id
            and r.status = 'credited'
            and r.kind in (select s.kind from public.referral_steps s where s.campaign_id = v_camp.id)
        ) = v_task_total
    )::int,
    count(*) filter (
      where i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
    )::int,
    coalesce(sum(i.total_reward_coins), 0)::bigint,
    coalesce(sum(
      case
        when i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward - i.total_reward_coins, 0)
        else 0
      end
    ), 0)::bigint,
    coalesce(sum(i.total_reward_minor), 0)::bigint,
    coalesce(sum(
      case
        when i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward_minor - i.total_reward_minor, 0)
        else 0
      end
    ), 0)::bigint
  into v_total, v_registered, v_completed, v_pending,
       v_earned, v_remaining, v_earned_minor, v_remaining_minor
  from public.invites i
  where i.inviter_id = v_uid
    and i.campaign_id = v_camp.id
    and i.unlinked_at is null;

  select count(*)::int into v_level
  from public.invites i
  where i.inviter_id = v_uid
    and i.campaign_id = v_camp.id
    and i.unlinked_at is null
    and v_task_total > 0
    and i.status not in ('EXPIRED', 'REJECTED')
    and (
      select count(*)
      from public.referral_rewards r
      where r.invite_id = i.invitee_id
        and r.status = 'credited'
        and r.kind in (select s.kind from public.referral_steps s where s.campaign_id = v_camp.id)
    ) = v_task_total;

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
  v_result jsonb;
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
        'expired', 0,
        'suspicious', 0,
        'earned_coins', 0,
        'potential_coins', 0,
        'remaining_coins', 0,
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
    + v_camp.final_bonus_minor
    + v_camp.purchase_reward_minor
    + v_camp.sale_reward_minor;

  select count(*)::int into v_task_total
  from public.referral_steps
  where campaign_id = v_camp.id;

  -- Panel açılırken bekleyen davetleri tazele; bağlantısı kesilenler hariç, en fazla 50.
  for v_invitee in
    select invitee_id
    from public.invites
    where inviter_id = v_uid
      and campaign_id = v_camp.id
      and unlinked_at is null
      and status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
    order by last_refreshed_at nulls first, created_at
    limit 50
  loop
    begin
      v_result := public.referral_refresh_invite(v_invitee, false);
    exception when others then
      null;
    end;
  end loop;

  select
    count(*)::int,
    count(*) filter (
      where i.status in (
        'REGISTERED', 'CONTACT_VERIFIED', 'PROFILE_COMPLETED',
        'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED', 'SPENDING_PENDING',
        'SPENDING_COMPLETED', 'FINAL_REVIEW', 'PURCHASE_COMPLETED',
        'SALE_COMPLETED', 'COMPLETED', 'REWARD_DISTRIBUTED'
      )
    )::int,
    count(*) filter (
      where v_task_total > 0
        and i.status not in ('EXPIRED', 'REJECTED')
        and (
          select count(*)
          from public.referral_rewards r
          where r.invite_id = i.invitee_id
            and r.status = 'credited'
            and r.kind in (select s.kind from public.referral_steps s where s.campaign_id = v_camp.id)
        ) = v_task_total
    )::int,
    count(*) filter (
      where i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
    )::int,
    count(*) filter (where i.status = 'EXPIRED')::int,
    count(*) filter (
      where i.status = 'SUSPICIOUS'
        or i.review_status in ('pending', 'hold')
        or i.risk_score >= v_camp.risk_hold_threshold
    )::int,
    coalesce(sum(i.total_reward_coins), 0)::bigint,
    coalesce(sum(
      case
        when i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward - i.total_reward_coins, 0)
        else 0
      end
    ), 0)::bigint,
    coalesce(sum(i.total_reward_minor), 0)::bigint,
    coalesce(sum(
      case
        when i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward_minor - i.total_reward_minor, 0)
        else 0
      end
    ), 0)::bigint
  into v_total, v_registered, v_completed, v_pending, v_expired, v_suspicious,
       v_earned, v_remaining, v_earned_minor, v_remaining_minor
  from public.invites i
  where i.inviter_id = v_uid
    and i.campaign_id = v_camp.id
    and i.unlinked_at is null;

  with steps as (
    select s.kind, s.position, s.title, s.description, s.reward_coins, s.reward_minor
    from public.referral_steps s
    where s.campaign_id = v_camp.id
  ),
  filtered as (
    select
      i.*,
      p.username as invitee_username,
      p.first_name as invitee_first_name,
      p.avatar_url as invitee_avatar_url,
      (
        select count(*)::int
        from public.referral_rewards r
        where r.invite_id = i.invitee_id
          and r.status = 'credited'
          and r.kind in (select st.kind from steps st)
      ) as credited_tasks
    from public.invites i
    left join public.profiles p on p.id = i.invitee_id
    where i.inviter_id = v_uid
      and i.campaign_id = v_camp.id
      and i.unlinked_at is null
      and (
        v_filter = 'all'
        or (v_filter = 'invited' and i.status in ('LINK_OPENED', 'REGISTRATION_PENDING'))
        or (v_filter = 'registered' and i.status in ('REGISTERED', 'CONTACT_VERIFIED', 'PROFILE_COMPLETED'))
        or (v_filter = 'in_progress' and i.status in (
          'PURCHASE_COMPLETED', 'SALE_COMPLETED',
          'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED',
          'SPENDING_PENDING', 'SPENDING_COMPLETED', 'FINAL_REVIEW'
        ))
        or (v_filter = 'completed' and v_task_total > 0 and (
          select count(*)::int
          from public.referral_rewards r
          where r.invite_id = i.invitee_id
            and r.status = 'credited'
            and r.kind in (select st.kind from steps st)
        ) = v_task_total)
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
            'unlinked', false,
            'earned_coins', x.total_reward_coins,
            'potential_coins', v_total_reward,
            'remaining_coins', case
              when x.status in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED') then 0
              else greatest(v_total_reward - x.total_reward_coins, 0)
            end,
            'earned_minor', x.total_reward_minor,
            'potential_minor', coalesce((
              select sum(st.reward_minor)
              from steps st
              where not exists (
                select 1 from public.referral_rewards rr
                where rr.invite_id = x.invitee_id
                  and rr.kind = st.kind
                  and rr.status in ('rejected', 'reversed')
              )
            ), v_total_reward_minor),
            'remaining_minor', case
              when x.status in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED') then 0
              else greatest(
                coalesce((
                  select sum(st.reward_minor)
                  from steps st
                  where not exists (
                    select 1 from public.referral_rewards rr
                    where rr.invite_id = x.invitee_id
                      and rr.kind = st.kind
                      and rr.status in ('rejected', 'reversed')
                  )
                ), v_total_reward_minor) - x.total_reward_minor,
                0
              )
            end,
            'tasks_total', v_task_total,
            'tasks_completed', (
              select count(*)::int
              from public.referral_milestones m
              where m.invite_id = x.invitee_id
                and m.kind in (select st.kind from steps st)
                and m.status in ('completed', 'awarded', 'held')
            ),
            'tasks_remaining', greatest(
              v_task_total - (
                select count(*)::int
                from public.referral_milestones m
                where m.invite_id = x.invitee_id
                  and m.kind in (select st.kind from steps st)
                  and m.status in ('completed', 'awarded', 'held')
              ),
              0
            ),
            'remaining_tasks', coalesce((
              select jsonb_agg(st.kind order by st.position)
              from steps st
              where not exists (
                select 1 from public.referral_milestones m
                where m.invite_id = x.invitee_id
                  and m.kind = st.kind
                  and m.status in ('completed', 'awarded', 'held')
              )
              and not exists (
                select 1 from public.referral_rewards rr
                where rr.invite_id = x.invitee_id
                  and rr.kind = st.kind
                  and rr.status in ('rejected', 'reversed')
              )
            ), '[]'::jsonb),
            'call_seconds', 0,
            'spend_coins', 0,
            'min_call_seconds', v_camp.min_call_seconds,
            'min_spend_coins', v_camp.min_spend_coins,
            'progress_percent', least(100, round(
              100.0 * coalesce((
                select count(*)
                from public.referral_milestones m
                where m.invite_id = x.invitee_id
                  and m.kind in (select st.kind from steps st)
                  and m.status in ('completed', 'awarded', 'held')
              ), 0) / greatest(v_task_total, 1)::numeric
            )::int),
            'reward_status', case
              when x.status = 'REJECTED' then 'rejected'
              when v_task_total > 0 and x.credited_tasks >= v_task_total then 'credited'
              when exists (
                select 1 from public.referral_rewards r
                where r.invite_id = x.invitee_id and r.status = 'held'
              ) then 'held'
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
            'hold_until', (
              select min((r.metadata ->> 'release_after')::timestamptz)
              from public.referral_rewards r
              where r.invite_id = x.invitee_id
                and r.status = 'held'
                and r.metadata ->> 'release_after' is not null
            ),
            'steps', coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'kind', st.kind,
                  'position', st.position,
                  'title', st.title,
                  'description', st.description,
                  'reward_coins', st.reward_coins,
                  'reward_minor', st.reward_minor,
                  'status', case
                    when r.status = 'credited' then 'completed'
                    when r.status = 'held' then 'held'
                    when r.status in ('pending', 'failed') then 'pending'
                    when r.status in ('rejected', 'reversed') then 'cancelled'
                    when m.status in ('completed', 'awarded') then 'completed'
                    else 'pending'
                  end,
                  'reward_status', r.status,
                  'completed_at', coalesce(r.credited_at, m.completed_at),
                  'release_after', r.metadata ->> 'release_after',
                  'progress_current', case when r.id is not null then 1 else 0 end,
                  'progress_target', 1
                )
                order by st.position
              )
              from steps st
              left join public.referral_rewards r
                on r.invite_id = x.invitee_id and r.kind = st.kind
              left join public.referral_milestones m
                on m.invite_id = x.invitee_id and m.kind = st.kind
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

-- ---------------------------------------------------------------------------
-- 11) Davet kodu uygulama (doğrulanmış bayrağı yeni ödülleri de kapsar)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_referral_code(p_code text, p_click_id uuid DEFAULT NULL::uuid, p_source text DEFAULT 'code'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_source text := lower(btrim(coalesce(p_source, 'code')));
  v_camp public.referral_campaigns;
  v_inviter uuid;
  v_inviter_status text;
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

  select pp.status::text into v_inviter_status
  from public.profiles_private pp
  where pp.user_id = v_inviter;

  if v_inviter_status is distinct from 'active' then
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
        where invite_id = v_uid
          and kind in ('registration', 'purchase', 'sale')
          and status = 'credited'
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

  if v_inv.invitee_id is null then
    raise exception 'invite_apply_failed' using errcode = '54000';
  end if;

  -- Eşzamanlı başka bir kod önce yazıldıysa gerçek davet edeni döndür;
  -- yanlış davet edene bildirim gönderilmez ve tıklama bağlanmaz.
  if v_inv.inviter_id <> v_inviter then
    select username into v_inviter_username
    from public.profiles where id = v_inv.inviter_id;

    return jsonb_build_object(
      'inviter_username', v_inviter_username,
      'flagged', v_inv.flagged,
      'verified', exists (
        select 1 from public.referral_rewards
        where invite_id = v_uid
          and kind in ('registration', 'purchase', 'sale')
          and status = 'credited'
      ),
      'already_applied', true,
      'status', v_inv.status,
      'expires_at', v_inv.expires_at,
      'campaign', public.referral_public_campaign(v_camp)
    );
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
    where invite_id = v_uid
      and kind in ('registration', 'purchase', 'sale')
      and status = 'credited'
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
$function$;

-- ---------------------------------------------------------------------------
-- 12) Yönetim: kampanya güncelleme, listeler, özet
-- ---------------------------------------------------------------------------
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
  if p_patch ? 'purchase_reward_minor' then
    v_camp.purchase_reward_minor := (p_patch ->> 'purchase_reward_minor')::integer;
  end if;
  if p_patch ? 'sale_reward_minor' then
    v_camp.sale_reward_minor := (p_patch ->> 'sale_reward_minor')::integer;
  end if;
  if p_patch ? 'min_purchase_minor' then
    v_camp.min_purchase_minor := (p_patch ->> 'min_purchase_minor')::integer;
  end if;
  if p_patch ? 'min_sale_minor' then
    v_camp.min_sale_minor := (p_patch ->> 'min_sale_minor')::integer;
  end if;
  if p_patch ? 'reward_hold_hours' then
    v_camp.reward_hold_hours := (p_patch ->> 'reward_hold_hours')::smallint;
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
    purchase_reward_minor = v_camp.purchase_reward_minor,
    sale_reward_minor = v_camp.sale_reward_minor,
    min_purchase_minor = v_camp.min_purchase_minor,
    min_sale_minor = v_camp.min_sale_minor,
    reward_hold_hours = v_camp.reward_hold_hours,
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

  -- Görev kartlarındaki tutarlar kampanya ile aynı kalır; geçmiş
  -- ödüller kampanya değişiminden etkilenmez (referral_rewards snapshot).
  update public.referral_steps s
  set reward_coins = case s.kind
      when 'registration' then v_camp.registration_reward_coins
      when 'first_call' then v_camp.first_call_reward_coins
      when 'spending' then v_camp.spending_reward_coins
      when 'final' then v_camp.final_bonus_coins
      else 0
    end,
  reward_minor = case s.kind
      when 'registration' then v_camp.registration_reward_minor
      when 'first_call' then v_camp.first_call_reward_minor
      when 'spending' then v_camp.spending_reward_minor
      when 'final' then v_camp.final_bonus_minor
      when 'purchase' then v_camp.purchase_reward_minor
      when 'sale' then v_camp.sale_reward_minor
      else 0
    end
  where s.campaign_id = v_camp.id;

  if p_patch ? 'steps' and jsonb_typeof(p_patch -> 'steps') = 'array' then
    for v_step in select * from jsonb_array_elements(p_patch -> 'steps') loop
      v_kind := v_step ->> 'kind';
      if v_kind in ('registration', 'first_call', 'spending', 'final', 'purchase', 'sale') then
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
  v_campaign uuid := p_campaign_id;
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
    'registration', 'first_call', 'spending', 'final', 'purchase', 'sale'
  ) then
    raise exception 'invalid_reward_kind' using errcode = '22023';
  end if;

  if v_campaign is null then
    select id into v_campaign
    from public.referral_campaigns
    order by (status = 'active') desc, created_at desc
    limit 1;
  end if;

  select count(*) into v_total
  from public.referral_rewards r
  join public.profiles p on p.id = r.inviter_user_id
  left join public.profiles ip on ip.id = r.invite_id
  where (v_campaign is null or r.campaign_id = v_campaign)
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
        'metadata', r.metadata,
        'created_at', r.created_at,
        'credited_at', r.credited_at
      ) as row_data
    from public.referral_rewards r
    join public.profiles p on p.id = r.inviter_user_id
    left join public.profiles ip on ip.id = r.invite_id
    where (v_campaign is null or r.campaign_id = v_campaign)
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
    'SPENDING_PENDING', 'SPENDING_COMPLETED', 'FINAL_REVIEW',
    'PURCHASE_COMPLETED', 'SALE_COMPLETED', 'COMPLETED',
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
        'unlinked_at', i.unlinked_at,
        'unlinked_by', i.unlinked_by,
        'total_reward_coins', i.total_reward_coins,
        'total_reward_minor', i.total_reward_minor,
        'progress', least(100, round(
          100.0 * (
            select count(*)
            from public.referral_milestones m
            where m.invite_id = i.invitee_id
              and m.status in ('completed', 'awarded', 'held')
              and m.kind in (select s.kind from public.referral_steps s where s.campaign_id = i.campaign_id)
          ) / greatest(
            (select count(*) from public.referral_steps s where s.campaign_id = i.campaign_id), 1
          )::numeric
        )::int),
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
        'minor_awarded', 0, 'unlinked', 0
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
        and not exists (
          select 1 from public.referral_rewards r
          where r.invite_id = i.invitee_id
            and r.kind in ('purchase', 'sale')
            and r.status in ('reversed', 'rejected')
        )
    ),
    'review_pending', count(*) filter (
      where i.review_status in ('pending', 'hold')
    ),
    'suspicious', count(*) filter (where i.status = 'SUSPICIOUS'),
    'expired', count(*) filter (where i.status = 'EXPIRED'),
    'rejected', count(*) filter (where i.status = 'REJECTED'),
    'unlinked', count(*) filter (where i.unlinked_at is not null),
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
      and i.unlinked_at is null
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

-- ---------------------------------------------------------------------------
-- 13) Kampanya verisi: yeni model + eski açık davetlerin kapatılması
-- ---------------------------------------------------------------------------
do $$
declare
  v_admin constant uuid := '75e65104-52d6-45b5-800e-fbf30162a190';
  v_camp_id uuid;
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text,
    true
  );

  perform public.admin_set_usd_per_coin(
    8000,
    'Coin muhasebe değeri 1.00 -> 0.80 sent: %30 mağaza kesintisi ve davet ödülleri sonrası birim ekonomi korunur.'
  );

  perform public.admin_update_referral_campaign(
    jsonb_build_object(
      'status', 'active',
      'registration_reward_coins', 0,
      'first_call_reward_coins', 0,
      'spending_reward_coins', 0,
      'final_bonus_coins', 0,
      'registration_reward_minor', 0,
      'first_call_reward_minor', 0,
      'spending_reward_minor', 0,
      'final_bonus_minor', 0,
      'purchase_reward_minor', 40,
      'sale_reward_minor', 20,
      'min_purchase_minor', 499,
      'min_sale_minor', 199,
      'reward_hold_hours', 72,
      'expiration_days', 30,
      'min_call_seconds', 180,
      'min_spend_coins', 500
    ),
    'SIGO INVITE satın alma modeli: ilk $4.99+ paket alımı $0.40, görüşmede $1.99+ paket satışı $0.20; ödüller 72 saat onayda bekletilir ve iade olursa iptal edilir.'
  );

  select id into v_camp_id
  from public.referral_campaigns
  where code = 'sigo-invite';

  -- Eski dört aşamalı adımlar kaldırılır, iki satın alma görevi yazılır.
  delete from public.referral_steps
  where campaign_id = v_camp_id
    and kind in ('registration', 'first_call', 'spending', 'final');

  insert into public.referral_steps (
    campaign_id, kind, position, title, description, reward_coins, reward_minor
  )
  values
    (
      v_camp_id, 'purchase', 1,
      jsonb_build_object('tr', 'İlk paket alımı', 'en', 'First package purchase'),
      jsonb_build_object(
        'tr', '$4,99 ve üzeri ilk coin paketini satın aldığında',
        'en', 'When they buy their first coin package of $4.99 or more'
      ),
      0, 40
    ),
    (
      v_camp_id, 'sale', 2,
      jsonb_build_object('tr', 'Görüşmede satış', 'en', 'Package sale in a call'),
      jsonb_build_object(
        'tr', 'Bir görüntülü görüşmede $1,99 ve üzeri paket sattığında',
        'en', 'When they sell a package of $1.99 or more in a video call'
      ),
      0, 20
    )
  on conflict (campaign_id, kind) do update
    set
      position = excluded.position,
      title = excluded.title,
      description = excluded.description,
      reward_coins = excluded.reward_coins,
      reward_minor = excluded.reward_minor,
      updated_at = now();

  -- Eski modelde açık kalan davetler kapatılır; yatırılmamış ödüller iptal edilir.
  -- Daha önce kazanılmış (credited) coin ödülleri korunur.
  update public.referral_rewards
     set
       status = 'rejected',
       metadata = metadata || jsonb_build_object(
         'rejected_reason', 'invite_model_changed',
         'rejected_at', now()
       )
   where campaign_id = v_camp_id
     and status in ('pending', 'held', 'failed');

  update public.referral_milestones
     set status = 'rejected'
   where campaign_id = v_camp_id
     and status in ('pending', 'completed', 'held');

  update public.invites
     set
       status = 'EXPIRED',
       expired_at = coalesce(expired_at, now()),
       updated_at = now()
   where campaign_id = v_camp_id
     and status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED');

  delete from public.referral_refresh_queue;

  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270520000000', 'invite_purchase_rewards')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
