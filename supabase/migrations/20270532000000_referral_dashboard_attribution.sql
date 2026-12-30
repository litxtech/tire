-- 20270532000000_referral_dashboard_attribution.sql
-- SIGO INVITE sayfasındaki "Davet kodun var mı?" kartı yalnızca henüz hiç
-- atfı olmayan hesaplara gösterilecek. Bunun için get_my_referral_dashboard
-- yanıtına 'attribution' alanı eklenir:
--   personal: davetli olarak bağlı, bağlantısı kesilmemiş bir davet satırı var mı
--   agency:   aktif bir ajans atfı var mı
-- Bağlantı/kod ile kayıt olan kullanıcıda bu bayraklar true döner; istemci
-- kodu elle girme kartını gizler. Mevcut alanlar ve davranış aynen korunur;
-- ek alan geriye dönük uyumludur.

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
      'attribution', jsonb_build_object(
        'personal', exists (
          select 1 from public.invites i
          where i.invitee_id = v_uid and i.unlinked_at is null
        ),
        'agency', exists (
          select 1 from public.agency_referral_attributions a
          where a.referred_user_id = v_uid and a.attribution_status = 'active'
        )
      ),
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
    'attribution', jsonb_build_object(
      'personal', exists (
        select 1 from public.invites i
        where i.invitee_id = v_uid and i.unlinked_at is null
      ),
      'agency', exists (
        select 1 from public.agency_referral_attributions a
        where a.referred_user_id = v_uid and a.attribution_status = 'active'
      )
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

revoke all on function public.get_my_referral_dashboard(integer, integer, text) from public, anon;
grant execute on function public.get_my_referral_dashboard(integer, integer, text) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270532000000', 'referral_dashboard_attribution')
on conflict (version) do update set name = excluded.name;
