-- =============================================================================
-- 20270410000000_referral_invitee_progress.sql
--
-- Talep: Davet ettiklerim sekmesinde davet eden, davetlilerin istatistiklerini,
-- kalan görevlerini, kazandığı coini ve mevcut davetlileri görevlerini
-- bitirince kazanacağı potansiyeli görebilsin; her görev tamamlandığında
-- "Davet ettiğin @x kişi ... görevini tamamladı" bildirimi alsın.
--
-- DEĞİŞİKLİK
--   1) get_my_referral_dashboard: her davetli satırına kalan görev/coin,
--      görev tamamlanma sayıları, uygun görüşme saniyesi, satın alınmış coin
--      harcaması ve adım ilerleme değerleri eklendi. stats.potential_coins /
--      stats.remaining_coins artık yalnızca mevcut davetlilerden kalan
--      ödül toplamını verir (ödenmiş aşamalar düşülür).
--   2) get_my_referral_summary: aynı kalan potansiyel hesabı.
--   3) referral_notify: görev tamamlama bildirimleri "Görev tamamlandı" başlığı
--      ve "Davet ettiğin @kullanıcı kişi ... görevini tamamladı." gövdesiyle
--      gider; uygulama içi bildirim detayında da bu cümle gösterilir.
--      'registration_completed' türü eklendi.
--   4) referral_refresh_invite: kayıt/profil aşaması tamamlanınca da (ödül
--      bekletilse bile) bir kez görev tamamlama bildirimi üretilir.
--
-- Canlı tanımlar (get_my_referral_dashboard, get_my_referral_summary,
-- referral_notify, referral_refresh_invite) uygulamadan önce Management API
-- ile okundu ve taban olarak canlı gövdeler kullanıldı.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) get_my_referral_dashboard
-- ---------------------------------------------------------------------------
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
    ), 0)::bigint
  into v_total, v_registered, v_completed, v_pending, v_expired, v_suspicious, v_earned, v_remaining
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
      'remaining_coins', v_remaining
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
$function$;

revoke all on function public.get_my_referral_dashboard(integer, integer, text) from public, anon;
grant execute on function public.get_my_referral_dashboard(integer, integer, text) to authenticated, service_role;

comment on function public.get_my_referral_dashboard(integer, integer, text) is
  'Davet edenin panel verisi: davetlilerin durum/adım ilerlemesi, kalan görevleri, kazanılan ve kalan potansiyel coinleri ile toplu istatistikler.';

-- ---------------------------------------------------------------------------
-- 2) get_my_referral_summary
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
    coalesce(sum(total_reward_coins), 0)::bigint,
    coalesce(sum(
      case
        when status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
          then greatest(v_total_reward - total_reward_coins, 0)
        else 0
      end
    ), 0)::bigint
  into v_total, v_registered, v_completed, v_pending, v_earned, v_remaining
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
      'remaining_coins', v_remaining
    )
  );
end;
$function$;

revoke all on function public.get_my_referral_summary() from public, anon;
grant execute on function public.get_my_referral_summary() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) referral_notify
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
  ) || case
    when p_kind in (
      'registration_completed', 'call_completed', 'spending_completed', 'referral_completed'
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

revoke all on function public.referral_notify(uuid, uuid, uuid, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.referral_notify(uuid, uuid, uuid, text, text, integer, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4) referral_refresh_invite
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
    'total_reward_coins', v_inv.total_reward_coins
  );
end;
$function$;

revoke all on function public.referral_refresh_invite(uuid, boolean) from public, anon, authenticated;
grant execute on function public.referral_refresh_invite(uuid, boolean) to service_role;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270410000000', 'referral_invitee_progress')
on conflict (version) do nothing;

commit;
