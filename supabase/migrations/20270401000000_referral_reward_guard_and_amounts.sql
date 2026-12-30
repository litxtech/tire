-- 20270401000000_referral_reward_guard_and_amounts.sql
-- SIGO INVITE ödül koşulları + ödül tutarları.
--
-- Amaç: davetlinin hesabı AKTİF ve SİLİNMEMİŞKEN iletişim (>=3 dk görüntülü
-- görüşme) ve satın alınmış coin harcaması (>=500) tamamlanınca davet edenin
-- coin cüzdanına (bonus) otomatik yatırılan ödülü netleştirmek.
--
-- 1) referral_refresh_invite:
--    * Davetli hesabını sildiyse (account_deletions / self_deleted_users)
--      veya profil kaydı yoksa davet REJECTED olur; bekleyen/askıdaki/failed
--      ödüller rejected yapılır, yatırılmış coin geri alınmaz.
--    * Aşama 2 (ilk görüntülü görüşme) ve Aşama 3 (ilk 500 coin harcama)
--      yalnızca davetli hesabı 'active' iken tamamlanır. Askıya alınan
--      hesapta ödüller bekler; hesap yeniden aktif olursa devam eder.
--    * Final bonusu ilk üç aşama + aktif hesap + güvenlik incelemesi
--      olmadığında verilir (mevcut mantık korunur).
-- 2) referral_handle_invitee_deletion: davetli silinince daveti REJECTED
--    yapar, kalan ödülleri ve aşama kayıtlarını iptal eder, referral_audit_logs
--    tablosuna 'invitee_account_deleted' izi düşer (davet satırı hesap
--    imhasında silinse bile iz kalır).
-- 3) Tetikleyiciler:
--    * account_deletions AFTER INSERT -> referral_on_account_deletion
--      (hesap silme anında, satırlar temizlenmeden önce iptal).
--    * invites BEFORE DELETE -> referral_invite_delete_cancel
--      (başka herhangi bir yoldan davet satırı silinirse kalan ödüller iptal).
-- 4) Kampanya tutarları (SIGO INVITE): toplam 750 yerine 250 bonus coin;
--      kayıt 25, ilk görüntülü görüşme 50, ilk 500 coin harcama 125, final 50.
--      Gerekçe: davetlinin nitelikli ilk harcaması ~500 coin (~4-5 $);
--      platform payı ~1,4-1,7 $; 250 bonus coin harcandığında ~1,0-1,5 $
--      gerçek creator maliyeti (1 coin = 0,01 $, komisyon %40 / creator %60).
--      Final adım açıklaması aktif hesap + silinmemiş koşulunu belirtir.
--
-- Canlı tanımlar (referral_refresh_invite, admin_update_referral_campaign,
-- referral_validate_status_transition, admin_has_permission) uygulamadan önce
-- Management API ile okundu ve taban olarak canlı referral_refresh_invite
-- gövdesi kullanıldı.

begin;

-- ---------------------------------------------------------------------------
-- 1) Davetli hesabı silinince ödül iptali
-- ---------------------------------------------------------------------------

create or replace function public.referral_handle_invitee_deletion(p_invitee uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.invites;
  v_before jsonb;
  v_after jsonb;
  v_rejected integer := 0;
  v_rejected_coins integer := 0;
begin
  if p_invitee is null then
    return null;
  end if;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee
  for update;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  if v_inv.campaign_id is null then
    return jsonb_build_object('found', true, 'legacy', true);
  end if;

  -- Tamamlanmış / dağıtılmış ya da zaten reddedilmiş davetlere dokunulmaz.
  if v_inv.status in ('COMPLETED', 'REWARD_DISTRIBUTED', 'REJECTED') then
    return jsonb_build_object(
      'found', true, 'changed', false, 'status', v_inv.status
    );
  end if;

  v_before := to_jsonb(v_inv);

  with cancelled as (
    update public.referral_rewards
       set status = 'rejected',
           metadata = metadata || jsonb_build_object(
             'rejected_reason', 'invitee_account_deleted',
             'rejected_at', now()
           )
     where invite_id = p_invitee
       and status in ('pending', 'held', 'failed')
    returning coins
  )
  select count(*), coalesce(sum(coins), 0)
    into v_rejected, v_rejected_coins
    from cancelled;

  update public.referral_milestones
     set status = 'rejected'
   where invite_id = p_invitee
     and status in ('pending', 'completed', 'held');

  update public.invites
     set status = 'REJECTED',
         review_status = 'rejected',
         review_reason = coalesce(
           nullif(btrim(coalesce(review_reason, '')), ''),
           'invitee_account_deleted'
         ),
         reward_hold = true,
         flagged = true,
         flag_reason = coalesce(
           nullif(btrim(coalesce(flag_reason, '')), ''),
           'invitee_account_deleted'
         ),
         updated_at = now()
   where invitee_id = p_invitee;

  select to_jsonb(i) into v_after
  from public.invites i
  where i.invitee_id = p_invitee;

  insert into public.referral_audit_logs (
    admin_id, action, invite_id, target_user_id,
    before_data, after_data, reason
  )
  values (
    null,
    'invitee_account_deleted',
    p_invitee,
    p_invitee,
    v_before,
    v_after,
    'Davetli hesabını sildi; yatırılmamış ödüller iptal edildi.'
  );

  return jsonb_build_object(
    'found', true,
    'changed', true,
    'status', 'REJECTED',
    'rejected_rewards', v_rejected,
    'rejected_coins', v_rejected_coins
  );
end;
$$;

revoke all on function public.referral_handle_invitee_deletion(uuid)
  from public, anon, authenticated;

comment on function public.referral_handle_invitee_deletion(uuid) is
  'Davetli hesabını silince daveti REJECTED yapar, yatırılmamış ödülleri iptal eder ve denetim izi yazar. Yatırılmış bonus coin geri alınmaz.';

-- ---------------------------------------------------------------------------
-- 2) Tetikleyiciler
-- ---------------------------------------------------------------------------

create or replace function public.referral_on_account_deletion()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    perform public.referral_handle_invitee_deletion(new.user_id);
  exception when others then
    -- Hesap silme akışı ödül iptali yüzünden asla durmamalı.
    raise warning 'referral_handle_invitee_deletion failed for %: %', new.user_id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists referral_account_deletion_notice on public.account_deletions;
create trigger referral_account_deletion_notice
after insert on public.account_deletions
for each row execute function public.referral_on_account_deletion();

create or replace function public.referral_on_invite_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.campaign_id is null then
    return old;
  end if;

  update public.referral_rewards
     set status = 'rejected',
         metadata = metadata || jsonb_build_object(
           'rejected_reason', 'invite_deleted',
           'rejected_at', now()
         )
   where invite_id = old.invitee_id
     and status in ('pending', 'held', 'failed');

  update public.referral_milestones
     set status = 'rejected'
   where invite_id = old.invitee_id
     and status in ('pending', 'completed', 'held');

  return old;
end;
$$;

drop trigger if exists referral_invite_delete_cancel on public.invites;
create trigger referral_invite_delete_cancel
before delete on public.invites
for each row execute function public.referral_on_invite_delete();

revoke all on function public.referral_on_account_deletion()
  from public, anon, authenticated;
revoke all on function public.referral_on_invite_delete()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) referral_refresh_invite: silinen hesap + aktif hesap koşulu
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.referral_refresh_invite(p_invitee uuid, p_admin boolean default false)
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
$function$;

revoke all on function public.referral_refresh_invite(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.referral_refresh_invite(uuid, boolean)
  to service_role;

comment on function public.referral_refresh_invite(uuid, boolean) is
  'Davet aşamalarını sunucuda yeniler. Ödül yalnızca davetli hesabı aktif ve silinmemişken verilir; hesap silinirse kalan ödüller iptal edilir.';

-- ---------------------------------------------------------------------------
-- 4) SIGO INVITE kampanya tutarları (750 -> 250 bonus coin)
-- ---------------------------------------------------------------------------

do $campaign$
declare
  v_camp public.referral_campaigns;
  v_admin uuid;
begin
  select * into v_camp
  from public.referral_campaigns
  where code = 'sigo-invite';

  if not found then
    return;
  end if;

  if v_camp.registration_reward_coins = 25
     and v_camp.first_call_reward_coins = 50
     and v_camp.spending_reward_coins = 125
     and v_camp.final_bonus_coins = 50
     and exists (
       select 1 from public.referral_steps s
       where s.campaign_id = v_camp.id
         and s.kind = 'final'
         and coalesce(s.description ->> 'tr', '') like 'İlk üç aşama tamamlanır, hesap aktif%'
     ) then
    return;
  end if;

  select am.user_id into v_admin
  from public.admin_members am
  join public.profiles_private pp on pp.user_id = am.user_id
  where am.role = 'super_admin'
    and am.active
    and pp.status = 'active'
  order by am.user_id
  limit 1;

  if v_admin is null then
    raise exception 'super_admin_not_found_for_campaign_update' using errcode = '22023';
  end if;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', v_admin::text,
      'role', 'authenticated',
      'aal', 'aal2'
    )::text,
    true
  );

  perform public.admin_update_referral_campaign(
    jsonb_build_object(
      'registration_reward_coins', 25,
      'first_call_reward_coins', 50,
      'spending_reward_coins', 125,
      'final_bonus_coins', 50,
      'steps', jsonb_build_array(
        jsonb_build_object(
          'kind', 'final',
          'description', jsonb_build_object(
            'tr', 'İlk üç aşama tamamlanır, hesap aktif kalır ve silinmemiş olursa verilir.',
            'en', 'Granted after the first three stages when the account stays active and is not deleted.'
          )
        )
      )
    ),
    'Davet ödülleri 750 -> 250 bonus coine indirildi; aktif hesap ve hesap silinmeme koşulu eklendi.'
  );
end;
$campaign$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270401000000', 'referral_reward_guard_and_amounts')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
