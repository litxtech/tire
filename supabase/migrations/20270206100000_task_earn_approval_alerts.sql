-- Task & Earn: tüm kanıtlı görevler yönetici onayına tabidir.
--
-- 1) submit_task_earn artık otomatik onay/ödeme yapmaz; gönderim her zaman
--    'pending' durumunda kalır ve coin yalnızca admin_review_task_earn_submission
--    ('approve' / 'override_reward') çağrısıyla yüklenir.
-- 2) admin_review_task_earn_submission, review_eligible_at bekleme süresini
--    kaldırır; yönetici onayladığı anda coin cüzdana/task_reward_ledger'a yazılır.
-- 3) Yeni görev gönderimi, kanıt yeniden gönderimi ve itirazlar admin paneli
--    bildirim merkezine + push kuyruğuna 'admin_alert' olarak düşer
--    (tasks.manage yetkili yöneticiler; deep_link /admin/task-earn?submission_id=...).

begin;

-- Mevcut kural satırlarında otomatik onay kapalı olsun (yeni kural yazımında
-- submit_task_earn zaten otomatik ödeme yapmaz).
update public.task_reward_rules r
set auto_approve = false
from public.tasks t
where t.id = r.task_id
  and t.earn_mode = 'evidence'
  and r.auto_approve;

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

  -- Kanıtlı görevler kural ne derse desin yönetici onayı olmadan ödenmez.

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

create or replace function public.admin_review_task_earn_submission(
  p_submission_id uuid,
  p_action text,
  p_reason text default null,
  p_coins integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_sub public.task_submissions;
  v_task public.tasks;
  v_rule public.task_reward_rules;
  v_before jsonb;
  v_after jsonb;
  v_reward jsonb;
  v_coins integer;
begin
  perform public.admin_require('tasks.manage');

  if v_action not in ('approve', 'reject', 'request_evidence', 'hold', 'reopen', 'override_reward') then
    raise exception 'invalid_review_action' using errcode = '22023';
  end if;

  select * into v_sub
  from public.task_submissions
  where id = p_submission_id
  for update;
  if not found then
    raise exception 'submission_not_found' using errcode = '22023';
  end if;
  select * into v_task from public.tasks where id = v_sub.task_id;
  v_rule := public.task_earn_rule(v_task.id);
  v_before := jsonb_build_object(
    'status', v_sub.status,
    'coins_awarded', v_sub.coins_awarded,
    'decision_reason', v_sub.decision_reason
  );

  if v_action in ('approve', 'override_reward') then
    if v_sub.status = 'rewarded' then
      return jsonb_build_object('ok', true, 'already_rewarded', true);
    end if;
    -- Yönetici onayı bekleme süresine takılmaz; onaylanan görev anında coin yükler.

    v_coins := greatest(1, least(coalesce(p_coins, v_task.reward_coins), 100000));

    insert into public.task_reviews (
      submission_id, reviewer_id, action, previous_status, new_status,
      reason, coins_delta
    )
    values (
      v_sub.id, (select auth.uid()),
      case when v_action = 'override_reward' then 'override_reward' else 'approve' end,
      v_sub.status, 'rewarded', v_reason, v_coins
    );

    update public.task_submissions
    set decision_reason = coalesce(v_reason, 'approved'),
        first_reviewed_at = coalesce(first_reviewed_at, now()),
        decided_at = now(),
        suspicious = false
    where id = v_sub.id;

    v_reward := public.task_earn_credit(
      v_sub.user_id, v_task.id, v_sub.id, 'user', null,
      'earn_submission:' || v_sub.id::text, v_coins, true
    );

    perform public.task_earn_notify(
      v_sub.user_id, 'submission_approved',
      'task_earn_approved:' || v_sub.id::text,
      jsonb_build_object(
        'task_id', v_task.id,
        'submission_id', v_sub.id,
        'title', v_task.title,
        'coins', v_coins,
        'reason', v_reason,
        'deep_link', '/task/' || v_task.id::text
      )
    );

  elsif v_action = 'reject' then
    if v_sub.status = 'rewarded' then
      raise exception 'task_earn_already_rewarded' using errcode = '22023';
    end if;
    if v_reason is null then
      raise exception 'task_earn_reason_required' using errcode = '22023';
    end if;

    insert into public.task_reviews (
      submission_id, reviewer_id, action, previous_status, new_status,
      reason, coins_delta
    )
    values (
      v_sub.id, (select auth.uid()), 'reject', v_sub.status, 'rejected', v_reason, 0
    );

    update public.task_submissions
    set status = 'rejected',
        decision_reason = v_reason,
        first_reviewed_at = coalesce(first_reviewed_at, now()),
        decided_at = now(),
        appeal_deadline = case
          when v_rule.allow_appeal then now() + make_interval(days => v_rule.appeal_window_days)
          else null
        end
    where id = v_sub.id
    returning * into v_sub;

    update public.task_reward_ledger
    set status = 'failed',
        risk_flags = risk_flags || jsonb_build_object('rejected_reason', v_reason)
    where submission_id = v_sub.id and status in ('held', 'pending');

    update public.task_user_progress
    set status = 'rejected', updated_at = now()
    where user_id = v_sub.user_id and task_id = v_task.id;

    perform public.task_earn_notify(
      v_sub.user_id, 'submission_rejected',
      'task_earn_rejected:' || v_sub.id::text,
      jsonb_build_object(
        'task_id', v_task.id,
        'submission_id', v_sub.id,
        'title', v_task.title,
        'reason', v_reason,
        'appeal_deadline', v_sub.appeal_deadline,
        'deep_link', '/task/' || v_task.id::text
      )
    );

  elsif v_action = 'request_evidence' then
    if v_reason is null then
      raise exception 'task_earn_reason_required' using errcode = '22023';
    end if;
    if v_sub.status = 'rewarded' then
      raise exception 'task_earn_already_rewarded' using errcode = '22023';
    end if;

    insert into public.task_reviews (
      submission_id, reviewer_id, action, previous_status, new_status,
      reason, coins_delta
    )
    values (
      v_sub.id, (select auth.uid()), 'request_evidence',
      v_sub.status, 'evidence_needed', v_reason, 0
    );

    update public.task_submissions
    set status = 'evidence_needed',
        decision_reason = v_reason,
        first_reviewed_at = coalesce(first_reviewed_at, now()),
        review_round = review_round + 1
    where id = v_sub.id
    returning * into v_sub;

    update public.task_user_progress
    set status = 'evidence_needed', updated_at = now()
    where user_id = v_sub.user_id and task_id = v_task.id;

    perform public.task_earn_notify(
      v_sub.user_id, 'evidence_required',
      'task_earn_evidence:' || v_sub.id::text || ':' || v_sub.review_round::text,
      jsonb_build_object(
        'task_id', v_task.id,
        'submission_id', v_sub.id,
        'title', v_task.title,
        'reason', v_reason,
        'deep_link', '/task/' || v_task.id::text
      )
    );

  elsif v_action = 'hold' then
    insert into public.task_reviews (
      submission_id, reviewer_id, action, previous_status, new_status,
      reason, coins_delta
    )
    values (
      v_sub.id, (select auth.uid()), 'hold', v_sub.status, 'in_review',
      v_reason, 0
    );

    update public.task_submissions
    set status = 'in_review', suspicious = true, decision_reason = v_reason
    where id = v_sub.id
    returning * into v_sub;

    update public.task_user_progress
    set status = 'under_review', updated_at = now()
    where user_id = v_sub.user_id and task_id = v_task.id;

    perform public.task_earn_notify(
      v_sub.user_id, 'reward_held',
      'task_earn_hold:' || v_sub.id::text || ':' || v_sub.review_round::text,
      jsonb_build_object(
        'task_id', v_task.id,
        'submission_id', v_sub.id,
        'title', v_task.title,
        'reason', v_reason,
        'deep_link', '/task/' || v_task.id::text
      )
    );

  else -- reopen
    insert into public.task_reviews (
      submission_id, reviewer_id, action, previous_status, new_status,
      reason, coins_delta
    )
    values (
      v_sub.id, (select auth.uid()), 'reopen', v_sub.status, 'pending',
      v_reason, 0
    );

    update public.task_submissions
    set status = 'pending', decided_at = null, decision_reason = v_reason,
        review_round = review_round + 1
    where id = v_sub.id
    returning * into v_sub;

    update public.task_user_progress
    set status = 'under_review', updated_at = now()
    where user_id = v_sub.user_id and task_id = v_task.id;
  end if;

  select * into v_sub from public.task_submissions where id = p_submission_id;
  v_after := jsonb_build_object(
    'status', v_sub.status,
    'coins_awarded', v_sub.coins_awarded,
    'decision_reason', v_sub.decision_reason,
    'reward', v_reward
  );

  perform public.admin_log(
    'task_earn_review',
    'task_submission',
    p_submission_id::text,
    v_before,
    v_after,
    v_reason
  );

  return jsonb_build_object('ok', true, 'submission', to_jsonb(v_sub), 'reward', v_reward);
end;
$$;

revoke all on function public.admin_review_task_earn_submission(uuid, text, text, integer) from public;
grant execute on function public.admin_review_task_earn_submission(uuid, text, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Yönetici uyarıları: görev gönderimi / kanıt yenileme / itiraz
-- ---------------------------------------------------------------------------

create or replace function public.notify_admins_task_submission()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event text;
  v_title_tr text := 'Görev gönderimi';
  v_title_en text := 'Task submission';
  v_username text := '';
  v_task_title_tr text := '';
  v_task_title_en text := '';
  v_task_code text := '';
  v_reward integer := 0;
  v_body_tr text;
  v_body_en text;
begin
  if tg_op = 'INSERT' then
    if new.status not in ('pending', 'in_review', 'appealed') then
      return new;
    end if;
    v_event := 'task_submission';
    v_title_tr := 'Yeni görev onayı bekliyor';
    v_title_en := 'New task submission awaiting approval';
  elsif tg_op = 'UPDATE' then
    if old.status is not distinct from new.status then
      return new;
    end if;
    if new.status = 'pending' then
      v_event := 'task_submission_resubmitted';
      v_title_tr := 'Görev kanıtı yeniden gönderildi';
      v_title_en := 'Task evidence resubmitted';
    elsif new.status = 'appealed' then
      v_event := 'task_appeal';
      v_title_tr := 'Görev itirazı';
      v_title_en := 'Task appeal';
    else
      return new;
    end if;
  else
    return new;
  end if;

  begin
    select p.username into v_username from public.profiles p where p.id = new.user_id;
    select
      coalesce(t.title ->> 'tr', t.title ->> 'en', t.code),
      coalesce(t.title ->> 'en', t.title ->> 'tr', t.code),
      t.code,
      t.reward_coins
    into v_task_title_tr, v_task_title_en, v_task_code, v_reward
    from public.tasks t
    where t.id = new.task_id;

    if v_event = 'task_appeal' then
      v_body_tr := '@' || coalesce(nullif(v_username, ''), 'kullanıcı') || ' · "' ||
        coalesce(v_task_title_tr, 'Görev') || '" görevi için itiraz gönderdi.';
      v_body_en := '@' || coalesce(nullif(v_username, ''), 'user') || ' · submitted an appeal for "' ||
        coalesce(v_task_title_en, 'Task') || '".';
    elsif v_event = 'task_submission_resubmitted' then
      v_body_tr := '@' || coalesce(nullif(v_username, ''), 'kullanıcı') || ' · "' ||
        coalesce(v_task_title_tr, 'Görev') || '" görevi için yeni kanıt yükledi, onay bekliyor (+' ||
        coalesce(v_reward, 0)::text || ' coin).';
      v_body_en := '@' || coalesce(nullif(v_username, ''), 'user') || ' · uploaded new evidence for "' ||
        coalesce(v_task_title_en, 'Task') || '", awaiting approval (+' ||
        coalesce(v_reward, 0)::text || ' coins).';
    else
      v_body_tr := '@' || coalesce(nullif(v_username, ''), 'kullanıcı') || ' · "' ||
        coalesce(v_task_title_tr, 'Görev') || '" görevini tamamladı, onayınızı bekliyor (+' ||
        coalesce(v_reward, 0)::text || ' coin).';
      v_body_en := '@' || coalesce(nullif(v_username, ''), 'user') || ' · completed "' ||
        coalesce(v_task_title_en, 'Task') || '", awaiting your approval (+' ||
        coalesce(v_reward, 0)::text || ' coins).';
    end if;

    perform public.notify_admins_queue_event(
      v_event,
      'tasks.manage',
      v_title_tr,
      v_title_en,
      v_body_tr,
      v_body_en,
      '/admin/task-earn?submission_id=' || new.id::text,
      'task_submission',
      new.id,
      new.user_id,
      jsonb_build_object(
        'task_id', new.task_id::text,
        'task_code', v_task_code,
        'submission_status', new.status,
        'reward_coins', coalesce(v_reward, 0),
        'review_round', new.review_round
      )
    );
  exception when others then
    -- Bildirim hatası gönderimi/incelemeyi asla bozmaz.
    null;
  end;

  return new;
end;
$$;

revoke all on function public.notify_admins_task_submission() from public, anon, authenticated;

drop trigger if exists task_submissions_admin_alert_insert on public.task_submissions;
create trigger task_submissions_admin_alert_insert
after insert on public.task_submissions
for each row execute function public.notify_admins_task_submission();

drop trigger if exists task_submissions_admin_alert_update on public.task_submissions;
create trigger task_submissions_admin_alert_update
after update of status on public.task_submissions
for each row execute function public.notify_admins_task_submission();

commit;
