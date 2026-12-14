-- Task & Earn: yönetim paneli RPC'leri.
--
-- Tüm yazma işlemleri tasks.manage, okuma işlemleri tasks.view izni ister.
-- Her inceleme ve karar admin_audit_log içine yazılır. Kullanıcı kapatma
-- işlemi burada yapılmaz; yalnızca inceleme ve kanıt kararları verilir.

begin;

-- ---------------------------------------------------------------------------
-- Başvuru listesi ve detayı
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_task_earn_submissions(
  p_status text default null,
  p_category text default null,
  p_task_id uuid default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_suspicious boolean default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('tasks.view');

  select count(*) into v_total
  from public.task_submissions s
  join public.tasks t on t.id = s.task_id
  join public.profiles p on p.id = s.user_id
  where (nullif(p_status, '') is null or s.status = p_status)
    and (nullif(p_category, '') is null or t.earn_category = p_category)
    and (p_task_id is null or s.task_id = p_task_id)
    and (p_suspicious is null or s.suspicious = p_suspicious)
    and (p_from is null or s.submitted_at >= p_from)
    and (p_to is null or s.submitted_at <= p_to)
    and (
      v_search is null
      or p.username ilike '%' || v_search || '%'
      or s.title ilike '%' || v_search || '%'
      or s.body ilike '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(row_data order by submitted_at desc), '[]'::jsonb)
  into v_rows
  from (
    select jsonb_build_object(
      'id', s.id,
      'status', s.status,
      'submitted_at', s.submitted_at,
      'review_eligible_at', s.review_eligible_at,
      'decided_at', s.decided_at,
      'coins_awarded', s.coins_awarded,
      'suspicious', s.suspicious,
      'risk_score', s.risk_score,
      'attempt_no', s.attempt_no,
      'task_id', t.id,
      'task_code', t.code,
      'task_title', t.title,
      'category', t.earn_category,
      'reward_coins', t.reward_coins,
      'user_id', s.user_id,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'evidence_count', (
        select count(*) from public.task_submission_evidence e
        where e.submission_id = s.id
      )
    ) as row_data,
    s.submitted_at
    from public.task_submissions s
    join public.tasks t on t.id = s.task_id
    join public.profiles p on p.id = s.user_id
    where (nullif(p_status, '') is null or s.status = p_status)
      and (nullif(p_category, '') is null or t.earn_category = p_category)
      and (p_task_id is null or s.task_id = p_task_id)
      and (p_suspicious is null or s.suspicious = p_suspicious)
      and (p_from is null or s.submitted_at >= p_from)
      and (p_to is null or s.submitted_at <= p_to)
      and (
        v_search is null
        or p.username ilike '%' || v_search || '%'
        or s.title ilike '%' || v_search || '%'
        or s.body ilike '%' || v_search || '%'
      )
    order by s.submitted_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_task_earn_submissions(text, text, uuid, text, timestamptz, timestamptz, boolean, integer, integer) from public;
grant execute on function public.admin_list_task_earn_submissions(text, text, uuid, text, timestamptz, timestamptz, boolean, integer, integer) to authenticated;

create or replace function public.admin_get_task_earn_submission(p_submission_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_sub public.task_submissions;
  v_task public.tasks;
  v_user jsonb;
  v_evidence jsonb;
  v_reviews jsonb;
  v_appeal jsonb;
  v_flags jsonb;
  v_reward jsonb;
begin
  perform public.admin_require('tasks.view');

  select * into v_sub from public.task_submissions where id = p_submission_id;
  if not found then
    raise exception 'submission_not_found' using errcode = '22023';
  end if;
  select * into v_task from public.tasks where id = v_sub.task_id;

  select jsonb_build_object(
    'id', p.id, 'username', p.username, 'avatar_url', p.avatar_url,
    'country_code', p.country_code, 'created_at', p.created_at
  ) into v_user
  from public.profiles p where p.id = v_sub.user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'kind', e.kind, 'storage_path', e.storage_path,
    'mime_type', e.mime_type, 'size_bytes', e.size_bytes,
    'width', e.width, 'height', e.height,
    'duration_seconds', e.duration_seconds, 'note', e.note,
    'content_hash', e.content_hash, 'created_at', e.created_at
  ) order by e.created_at), '[]'::jsonb)
  into v_evidence
  from public.task_submission_evidence e
  where e.submission_id = v_sub.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'action', r.action, 'previous_status', r.previous_status,
    'new_status', r.new_status, 'reason', r.reason,
    'internal_note', r.internal_note, 'coins_delta', r.coins_delta,
    'reviewer', rp.username, 'created_at', r.created_at
  ) order by r.created_at desc), '[]'::jsonb)
  into v_reviews
  from public.task_reviews r
  left join public.profiles rp on rp.id = r.reviewer_id
  where r.submission_id = v_sub.id;

  select jsonb_build_object(
    'id', a.id, 'status', a.status, 'reason', a.reason,
    'resolution', a.resolution, 'created_at', a.created_at,
    'resolved_at', a.resolved_at
  ) into v_appeal
  from public.task_appeals a
  where a.submission_id = v_sub.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'flag_type', f.flag_type, 'severity', f.severity,
    'status', f.status, 'details', f.details, 'created_at', f.created_at,
    'resolution_note', f.resolution_note
  ) order by f.created_at desc), '[]'::jsonb)
  into v_flags
  from public.task_fraud_flags f
  where f.submission_id = v_sub.id;

  select jsonb_build_object(
    'id', r.id, 'status', r.status, 'coins', r.coins,
    'claim_key', r.claim_key, 'coin_ledger_id', r.coin_ledger_id,
    'credited_at', r.credited_at, 'created_at', r.created_at
  ) into v_reward
  from public.task_reward_ledger r
  where r.id = v_sub.reward_ledger_id;

  return jsonb_build_object(
    'submission', to_jsonb(v_sub),
    'task', jsonb_build_object(
      'id', v_task.id, 'code', v_task.code, 'title', v_task.title,
      'description', v_task.description, 'category', v_task.earn_category,
      'mode', v_task.earn_mode, 'action', v_task.earn_action,
      'reward_coins', v_task.reward_coins, 'instructions', v_task.instructions,
      'requires_evidence', v_task.requires_evidence,
      'evidence_kinds', v_task.evidence_kinds,
      'review_required', v_task.review_required,
      'ends_at', v_task.ends_at
    ),
    'user', v_user,
    'evidence', v_evidence,
    'reviews', v_reviews,
    'appeal', v_appeal,
    'flags', v_flags,
    'reward', v_reward,
    'rules', to_jsonb(public.task_earn_rule(v_task.id))
  );
end;
$$;

revoke all on function public.admin_get_task_earn_submission(uuid) from public;
grant execute on function public.admin_get_task_earn_submission(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- İnceleme kararı
-- ---------------------------------------------------------------------------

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
    if now() < v_sub.review_eligible_at then
      raise exception 'task_earn_review_hold' using errcode = '22023';
    end if;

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
-- Görev, kampanya, itiraz, risk ve rapor
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_task_earn_tasks()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('tasks.view');

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.id,
      'code', t.code,
      'title', t.title,
      'description', t.description,
      'category', t.earn_category,
      'mode', t.earn_mode,
      'action', t.earn_action,
      'icon', t.icon,
      'image_url', t.image_url,
      'instructions', t.instructions,
      'reward_coins', t.reward_coins,
      'active', t.active,
      'sort_order', t.sort_order,
      'starts_at', t.starts_at,
      'ends_at', t.ends_at,
      'language_codes', t.language_codes,
      'country_codes', t.country_codes,
      'evidence_kinds', t.evidence_kinds,
      'requires_evidence', t.requires_evidence,
      'review_required', t.review_required,
      'cta_label', t.cta_label,
      'cta_route', t.cta_route,
      'share_text', t.share_text,
      'share_url', t.share_url,
      'campaign_id', t.campaign_id,
      'archived_at', t.archived_at,
      'rules', to_jsonb(public.task_earn_rule(t.id)),
      'stats', jsonb_build_object(
        'submissions', (select count(*) from public.task_submissions s where s.task_id = t.id),
        'pending', (select count(*) from public.task_submissions s where s.task_id = t.id and s.status in ('pending', 'in_review', 'evidence_needed', 'appealed')),
        'rewarded', (select count(*) from public.task_reward_ledger r where r.task_id = t.id and r.status = 'credited'),
        'coins', (select coalesce(sum(r.coins), 0) from public.task_reward_ledger r where r.task_id = t.id and r.status = 'credited'),
        'rejected', (select count(*) from public.task_submissions s where s.task_id = t.id and s.status = 'rejected'),
        'held', (select count(*) from public.task_reward_ledger r where r.task_id = t.id and r.status = 'held')
      )
    ) order by t.sort_order, t.created_at)
    from public.tasks t
    where t.earn_category is not null
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_list_task_earn_tasks() from public;
grant execute on function public.admin_list_task_earn_tasks() to authenticated;

create or replace function public.admin_upsert_task_earn_task(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_id uuid := nullif(v_payload ->> 'id', '')::uuid;
  v_code text := lower(btrim(coalesce(v_payload ->> 'code', '')));
  v_before jsonb;
  v_task public.tasks;
  v_rules jsonb;
  v_loc jsonb;
  v_evidence_kinds text[];
  v_languages text[];
begin
  perform public.admin_require('tasks.manage');

  if jsonb_typeof(v_payload) <> 'object' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  if v_id is null then
    if v_code !~ '^[a-z0-9_]{3,40}$' then
      raise exception 'invalid_task_code' using errcode = '22023';
    end if;
    if coalesce(v_payload ->> 'earn_category', '') not in ('instagram', 'referral', 'feedback', 'bug', 'onboarding') then
      raise exception 'invalid_task_category' using errcode = '22023';
    end if;
    if jsonb_typeof(v_payload -> 'title') <> 'object'
       or coalesce(char_length(btrim(v_payload -> 'title' ->> 'en')), 0) = 0 then
      raise exception 'task_title_required' using errcode = '22023';
    end if;

    v_evidence_kinds := case
      when v_payload ? 'evidence_kinds' then array(
        select jsonb_array_elements_text(v_payload -> 'evidence_kinds')
      )
      else '{image}'::text[]
    end;
    v_languages := case
      when v_payload ? 'language_codes' and jsonb_array_length(v_payload -> 'language_codes') > 0 then array(
        select jsonb_array_elements_text(v_payload -> 'language_codes')
      )
      else null
    end;

    insert into public.tasks (
      code, task_type, condition_type, title, description, target_count,
      reward_coins, active, sort_order, earn_category, earn_mode, earn_action,
      icon, image_url, instructions, requires_evidence, evidence_kinds,
      review_required, language_codes, country_codes, cta_label, cta_route, share_text,
      share_url, campaign_id, starts_at, ends_at
    )
    values (
      v_code,
      'special',
      coalesce(
        nullif(v_payload ->> 'condition_type', '')::public.task_condition,
        case when coalesce(v_payload ->> 'mode', 'evidence') = 'evidence'
          then 'manual_review'::public.task_condition
          else 'profile_complete'::public.task_condition
        end
      ),
      v_payload -> 'title',
      coalesce(v_payload -> 'description', '{}'::jsonb),
      greatest(1, coalesce((v_payload ->> 'target_count')::int, 1)),
      greatest(1, least(coalesce((v_payload ->> 'reward_coins')::int, 10), 100000)),
      coalesce((v_payload ->> 'active')::boolean, true),
      coalesce((v_payload ->> 'sort_order')::int, 100),
      v_payload ->> 'earn_category',
      coalesce(nullif(v_payload ->> 'mode', ''), 'evidence'),
      coalesce(nullif(v_payload ->> 'action', ''), 'submit'),
      nullif(v_payload ->> 'icon', ''),
      nullif(v_payload ->> 'image_url', ''),
      coalesce(v_payload -> 'instructions', '{}'::jsonb),
      coalesce((v_payload ->> 'requires_evidence')::boolean, true),
      v_evidence_kinds,
      coalesce((v_payload ->> 'review_required')::boolean, true),
      v_languages,
      case
        when v_payload ? 'country_codes' and jsonb_array_length(v_payload -> 'country_codes') > 0 then array(
          select upper(jsonb_array_elements_text(v_payload -> 'country_codes'))
        )
        else null
      end,
      coalesce(v_payload -> 'cta_label', '{}'::jsonb),
      nullif(v_payload ->> 'cta_route', ''),
      coalesce(v_payload -> 'share_text', '{}'::jsonb),
      nullif(v_payload ->> 'share_url', ''),
      nullif(v_payload ->> 'campaign_id', '')::uuid,
      coalesce((v_payload ->> 'starts_at')::timestamptz, now()),
      nullif(v_payload ->> 'ends_at', '')::timestamptz
    )
    returning * into v_task;

    insert into public.task_reward_rules (task_id) values (v_task.id)
    on conflict (task_id) do nothing;
  else
    select * into v_task from public.tasks where id = v_id;
    if not found or v_task.earn_category is null then
      raise exception 'task_not_found' using errcode = '22023';
    end if;
    v_before := to_jsonb(v_task);

    update public.tasks
    set title = coalesce(v_payload -> 'title', title),
        description = coalesce(v_payload -> 'description', description),
        target_count = coalesce((v_payload ->> 'target_count')::int, target_count),
        reward_coins = coalesce((v_payload ->> 'reward_coins')::int, reward_coins),
        active = coalesce((v_payload ->> 'active')::boolean, active),
        sort_order = coalesce((v_payload ->> 'sort_order')::int, sort_order),
        earn_category = coalesce(nullif(v_payload ->> 'earn_category', ''), earn_category),
        earn_mode = coalesce(nullif(v_payload ->> 'mode', ''), earn_mode),
        earn_action = coalesce(nullif(v_payload ->> 'action', ''), earn_action),
        condition_type = coalesce(
          nullif(v_payload ->> 'condition_type', '')::public.task_condition,
          condition_type
        ),
        icon = case when v_payload ? 'icon' then nullif(v_payload ->> 'icon', '') else icon end,
        image_url = case when v_payload ? 'image_url' then nullif(v_payload ->> 'image_url', '') else image_url end,
        instructions = coalesce(v_payload -> 'instructions', instructions),
        requires_evidence = coalesce((v_payload ->> 'requires_evidence')::boolean, requires_evidence),
        evidence_kinds = case
          when v_payload ? 'evidence_kinds' then array(
            select jsonb_array_elements_text(v_payload -> 'evidence_kinds')
          )
          else evidence_kinds
        end,
        review_required = coalesce((v_payload ->> 'review_required')::boolean, review_required),
        language_codes = case
          when v_payload ? 'language_codes' then case
            when jsonb_array_length(v_payload -> 'language_codes') = 0 then null
            else array(select jsonb_array_elements_text(v_payload -> 'language_codes'))
          end
          else language_codes
        end,
        country_codes = case
          when v_payload ? 'country_codes' then case
            when jsonb_array_length(v_payload -> 'country_codes') = 0 then null
            else array(select upper(jsonb_array_elements_text(v_payload -> 'country_codes')))
          end
          else country_codes
        end,
        cta_label = coalesce(v_payload -> 'cta_label', cta_label),
        cta_route = case when v_payload ? 'cta_route' then nullif(v_payload ->> 'cta_route', '') else cta_route end,
        share_text = coalesce(v_payload -> 'share_text', share_text),
        share_url = case when v_payload ? 'share_url' then nullif(v_payload ->> 'share_url', '') else share_url end,
        campaign_id = case when v_payload ? 'campaign_id' then nullif(v_payload ->> 'campaign_id', '')::uuid else campaign_id end,
        starts_at = coalesce((v_payload ->> 'starts_at')::timestamptz, starts_at),
        ends_at = case when v_payload ? 'ends_at' then nullif(v_payload ->> 'ends_at', '')::timestamptz else ends_at end,
        updated_at = now()
    where id = v_id
    returning * into v_task;
  end if;

  v_rules := v_payload -> 'rules';
  if jsonb_typeof(v_rules) = 'object' then
    insert into public.task_reward_rules (task_id) values (v_task.id)
    on conflict (task_id) do nothing;

    update public.task_reward_rules
    set daily_submission_limit = coalesce((v_rules ->> 'daily_submission_limit')::int, daily_submission_limit),
        monthly_submission_limit = coalesce((v_rules ->> 'monthly_submission_limit')::int, monthly_submission_limit),
        lifetime_submission_limit = coalesce((v_rules ->> 'lifetime_submission_limit')::int, lifetime_submission_limit),
        daily_reward_coins_limit = coalesce((v_rules ->> 'daily_reward_coins_limit')::int, daily_reward_coins_limit),
        monthly_reward_coins_limit = coalesce((v_rules ->> 'monthly_reward_coins_limit')::int, monthly_reward_coins_limit),
        lifetime_reward_coins_limit = coalesce((v_rules ->> 'lifetime_reward_coins_limit')::int, lifetime_reward_coins_limit),
        hold_hours = coalesce((v_rules ->> 'hold_hours')::int, hold_hours),
        max_per_hour = coalesce((v_rules ->> 'max_per_hour')::int, max_per_hour),
        min_text_length = coalesce((v_rules ->> 'min_text_length')::int, min_text_length),
        max_text_length = coalesce((v_rules ->> 'max_text_length')::int, max_text_length),
        max_evidence_count = coalesce((v_rules ->> 'max_evidence_count')::int, max_evidence_count),
        auto_approve = coalesce((v_rules ->> 'auto_approve')::boolean, auto_approve),
        allow_appeal = coalesce((v_rules ->> 'allow_appeal')::boolean, allow_appeal),
        appeal_window_days = coalesce((v_rules ->> 'appeal_window_days')::int, appeal_window_days),
        updated_at = now()
    where task_id = v_task.id;
  end if;

  for v_loc in
    select value from jsonb_array_elements(coalesce(v_payload -> 'localizations', '[]'::jsonb))
  loop
    if coalesce(char_length(btrim(v_loc ->> 'title')), 0) > 0 then
      insert into public.task_localizations (
        task_id, language, title, short_description, description,
        instructions, cta_label, share_text
      )
      values (
        v_task.id,
        v_loc ->> 'language',
        v_loc ->> 'title',
        nullif(v_loc ->> 'short_description', ''),
        nullif(v_loc ->> 'description', ''),
        nullif(v_loc ->> 'instructions', ''),
        nullif(v_loc ->> 'cta_label', ''),
        nullif(v_loc ->> 'share_text', '')
      )
      on conflict (task_id, language) do update
      set title = excluded.title,
          short_description = excluded.short_description,
          description = excluded.description,
          instructions = excluded.instructions,
          cta_label = excluded.cta_label,
          share_text = excluded.share_text,
          updated_at = now();
    end if;
  end loop;

  perform public.admin_log(
    case when v_id is null then 'task_earn_create' else 'task_earn_update' end,
    'task',
    v_task.id::text,
    v_before,
    to_jsonb(v_task),
    null
  );

  return jsonb_build_object(
    'ok', true,
    'task', to_jsonb(v_task),
    'rules', to_jsonb(public.task_earn_rule(v_task.id))
  );
end;
$$;

revoke all on function public.admin_upsert_task_earn_task(jsonb) from public;
grant execute on function public.admin_upsert_task_earn_task(jsonb) to authenticated;

create or replace function public.admin_archive_task_earn_task(p_task_id uuid, p_archived boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_task public.tasks;
begin
  perform public.admin_require('tasks.manage');

  update public.tasks
  set archived_at = case when coalesce(p_archived, true) then now() else null end,
      active = case when coalesce(p_archived, true) then false else active end,
      updated_at = now()
  where id = p_task_id and earn_category is not null
  returning * into v_task;

  if not found then
    raise exception 'task_not_found' using errcode = '22023';
  end if;

  perform public.admin_log(
    'task_earn_archive', 'task', p_task_id::text, null, to_jsonb(v_task),
    case when coalesce(p_archived, true) then 'archived' else 'restored' end
  );

  return jsonb_build_object('ok', true, 'task', to_jsonb(v_task));
end;
$$;

revoke all on function public.admin_archive_task_earn_task(uuid, boolean) from public;
grant execute on function public.admin_archive_task_earn_task(uuid, boolean) to authenticated;

create or replace function public.admin_list_task_earn_campaigns()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('tasks.view');

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'code', c.code, 'name', c.name, 'description', c.description,
      'status', c.status, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
      'audience', c.audience, 'config', c.config, 'created_at', c.created_at,
      'task_count', (select count(*) from public.tasks t where t.campaign_id = c.id),
      'coins', (
        select coalesce(sum(r.coins), 0) from public.task_reward_ledger r
        where r.campaign_id = c.id and r.status = 'credited'
      )
    ) order by c.starts_at desc)
    from public.task_campaigns c
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_list_task_earn_campaigns() from public;
grant execute on function public.admin_list_task_earn_campaigns() to authenticated;

create or replace function public.admin_upsert_task_earn_campaign(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_id uuid := nullif(v_payload ->> 'id', '')::uuid;
  v_campaign public.task_campaigns;
  v_before jsonb;
begin
  perform public.admin_require('tasks.manage');

  if v_id is null then
    if coalesce(v_payload ->> 'code', '') !~ '^[a-z0-9_-]{3,60}$' then
      raise exception 'invalid_campaign_code' using errcode = '22023';
    end if;
    if coalesce(char_length(btrim(v_payload -> 'name' ->> 'en')), 0) = 0 then
      raise exception 'campaign_name_required' using errcode = '22023';
    end if;

    insert into public.task_campaigns (
      code, name, description, status, starts_at, ends_at, audience, config, created_by
    )
    values (
      v_payload ->> 'code',
      v_payload -> 'name',
      coalesce(v_payload -> 'description', '{}'::jsonb),
      coalesce(nullif(v_payload ->> 'status', ''), 'draft'),
      coalesce((v_payload ->> 'starts_at')::timestamptz, now()),
      nullif(v_payload ->> 'ends_at', '')::timestamptz,
      coalesce(v_payload -> 'audience', '{}'::jsonb),
      coalesce(v_payload -> 'config', '{}'::jsonb),
      (select auth.uid())
    )
    returning * into v_campaign;
  else
    select * into v_campaign from public.task_campaigns where id = v_id;
    if not found then
      raise exception 'campaign_not_found' using errcode = '22023';
    end if;
    v_before := to_jsonb(v_campaign);

    update public.task_campaigns
    set name = coalesce(v_payload -> 'name', name),
        description = coalesce(v_payload -> 'description', description),
        status = coalesce(nullif(v_payload ->> 'status', ''), status),
        starts_at = coalesce((v_payload ->> 'starts_at')::timestamptz, starts_at),
        ends_at = case when v_payload ? 'ends_at' then nullif(v_payload ->> 'ends_at', '')::timestamptz else ends_at end,
        audience = coalesce(v_payload -> 'audience', audience),
        config = coalesce(v_payload -> 'config', config),
        updated_at = now()
    where id = v_id
    returning * into v_campaign;
  end if;

  perform public.admin_log(
    case when v_id is null then 'task_earn_campaign_create' else 'task_earn_campaign_update' end,
    'task_campaign', v_campaign.id::text, v_before, to_jsonb(v_campaign), null
  );

  return jsonb_build_object('ok', true, 'campaign', to_jsonb(v_campaign));
end;
$$;

revoke all on function public.admin_upsert_task_earn_campaign(jsonb) from public;
grant execute on function public.admin_upsert_task_earn_campaign(jsonb) to authenticated;

create or replace function public.admin_list_task_earn_appeals(
  p_status text default 'pending',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('tasks.view');

  select count(*) into v_total
  from public.task_appeals a
  where (nullif(p_status, '') is null or a.status = p_status);

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select jsonb_build_object(
      'id', a.id,
      'status', a.status,
      'reason', a.reason,
      'resolution', a.resolution,
      'created_at', a.created_at,
      'resolved_at', a.resolved_at,
      'submission_id', a.submission_id,
      'submission_status', s.status,
      'decision_reason', s.decision_reason,
      'submitted_at', s.submitted_at,
      'task_id', t.id,
      'task_code', t.code,
      'task_title', t.title,
      'reward_coins', t.reward_coins,
      'user_id', a.user_id,
      'username', p.username,
      'evidence_count', (
        select count(*) from public.task_submission_evidence e
        where e.submission_id = a.submission_id
      )
    ) as row_data,
    a.created_at
    from public.task_appeals a
    join public.task_submissions s on s.id = a.submission_id
    join public.tasks t on t.id = a.task_id
    join public.profiles p on p.id = a.user_id
    where (nullif(p_status, '') is null or a.status = p_status)
    order by a.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_task_earn_appeals(text, integer, integer) from public;
grant execute on function public.admin_list_task_earn_appeals(text, integer, integer) to authenticated;

create or replace function public.admin_resolve_task_earn_appeal(
  p_appeal_id uuid,
  p_decision text,
  p_resolution text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_resolution text := nullif(btrim(coalesce(p_resolution, '')), '');
  v_appeal public.task_appeals;
  v_sub public.task_submissions;
  v_task public.tasks;
  v_reward jsonb;
begin
  perform public.admin_require('tasks.manage');

  if v_decision not in ('upheld', 'rejected') then
    raise exception 'invalid_appeal_decision' using errcode = '22023';
  end if;
  if v_resolution is null then
    raise exception 'task_earn_reason_required' using errcode = '22023';
  end if;

  select * into v_appeal
  from public.task_appeals
  where id = p_appeal_id
  for update;
  if not found then
    raise exception 'appeal_not_found' using errcode = '22023';
  end if;
  if v_appeal.status <> 'pending' then
    raise exception 'appeal_already_resolved' using errcode = '22023';
  end if;

  select * into v_sub from public.task_submissions where id = v_appeal.submission_id;
  select * into v_task from public.tasks where id = v_appeal.task_id;

  if v_decision = 'upheld' then
    insert into public.task_reviews (
      submission_id, reviewer_id, action, previous_status, new_status,
      reason, coins_delta
    )
    values (
      v_sub.id, (select auth.uid()), 'appeal_upheld',
      v_sub.status, 'rewarded', v_resolution, v_task.reward_coins
    );

    v_reward := public.task_earn_credit(
      v_sub.user_id, v_task.id, v_sub.id, 'user', null,
      'earn_submission:' || v_sub.id::text, v_task.reward_coins, true
    );

    update public.task_appeals
    set status = 'upheld', resolution = v_resolution,
        resolved_by = (select auth.uid()), resolved_at = now(),
        updated_at = now()
    where id = p_appeal_id;

    update public.task_submissions
    set status = 'rewarded', decision_reason = v_resolution
    where id = v_sub.id;

    perform public.task_earn_notify(
      v_sub.user_id, 'appeal_resolved',
      'task_earn_appeal_upheld:' || p_appeal_id::text,
      jsonb_build_object(
        'task_id', v_task.id, 'submission_id', v_sub.id,
        'title', v_task.title, 'decision', 'upheld',
        'resolution', v_resolution, 'coins', v_task.reward_coins,
        'deep_link', '/task/' || v_task.id::text
      )
    );
  else
    insert into public.task_reviews (
      submission_id, reviewer_id, action, previous_status, new_status,
      reason, coins_delta
    )
    values (
      v_sub.id, (select auth.uid()), 'appeal_rejected',
      v_sub.status, 'rejected', v_resolution, 0
    );

    update public.task_appeals
    set status = 'rejected', resolution = v_resolution,
        resolved_by = (select auth.uid()), resolved_at = now(),
        updated_at = now()
    where id = p_appeal_id;

    update public.task_submissions
    set status = 'rejected', decision_reason = v_resolution
    where id = v_sub.id;

    perform public.task_earn_notify(
      v_sub.user_id, 'appeal_resolved',
      'task_earn_appeal_rejected:' || p_appeal_id::text,
      jsonb_build_object(
        'task_id', v_task.id, 'submission_id', v_sub.id,
        'title', v_task.title, 'decision', 'rejected',
        'resolution', v_resolution,
        'deep_link', '/task/' || v_task.id::text
      )
    );
  end if;

  perform public.admin_log(
    'task_earn_appeal_resolve', 'task_appeal', p_appeal_id::text,
    to_jsonb(v_appeal),
    (select to_jsonb(a) from public.task_appeals a where a.id = p_appeal_id),
    v_resolution
  );

  return jsonb_build_object(
    'ok', true,
    'appeal', (select to_jsonb(a) from public.task_appeals a where a.id = p_appeal_id),
    'reward', v_reward
  );
end;
$$;

revoke all on function public.admin_resolve_task_earn_appeal(uuid, text, text) from public;
grant execute on function public.admin_resolve_task_earn_appeal(uuid, text, text) to authenticated;

create or replace function public.admin_list_task_earn_flags(
  p_status text default 'open',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('tasks.view');

  select count(*) into v_total
  from public.task_fraud_flags f
  where (nullif(p_status, '') is null or f.status = p_status);

  select coalesce(jsonb_agg(row_data order by severity desc, created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select jsonb_build_object(
      'id', f.id, 'flag_type', f.flag_type, 'severity', f.severity,
      'status', f.status, 'details', f.details, 'created_at', f.created_at,
      'resolution_note', f.resolution_note, 'resolved_at', f.resolved_at,
      'user_id', f.user_id, 'username', p.username,
      'task_id', f.task_id, 'task_title', t.title,
      'submission_id', f.submission_id
    ) as row_data,
    f.severity,
    f.created_at
    from public.task_fraud_flags f
    left join public.profiles p on p.id = f.user_id
    left join public.tasks t on t.id = f.task_id
    where (nullif(p_status, '') is null or f.status = p_status)
    order by f.severity desc, f.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_task_earn_flags(text, integer, integer) from public;
grant execute on function public.admin_list_task_earn_flags(text, integer, integer) to authenticated;

create or replace function public.admin_resolve_task_earn_flag(
  p_flag_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_flag public.task_fraud_flags;
begin
  perform public.admin_require('tasks.manage');

  if v_decision not in ('confirmed', 'dismissed') then
    raise exception 'invalid_flag_decision' using errcode = '22023';
  end if;

  select * into v_flag from public.task_fraud_flags where id = p_flag_id for update;
  if not found then
    raise exception 'flag_not_found' using errcode = '22023';
  end if;

  update public.task_fraud_flags
  set status = v_decision,
      resolution_note = nullif(btrim(coalesce(p_note, '')), ''),
      resolved_by = (select auth.uid()),
      resolved_at = now(),
      updated_at = now()
  where id = p_flag_id
  returning * into v_flag;

  perform public.admin_log(
    'task_earn_flag_resolve', 'task_fraud_flag', p_flag_id::text,
    null, to_jsonb(v_flag), v_decision
  );

  return jsonb_build_object('ok', true, 'flag', to_jsonb(v_flag));
end;
$$;

revoke all on function public.admin_resolve_task_earn_flag(uuid, text, text) from public;
grant execute on function public.admin_resolve_task_earn_flag(uuid, text, text) to authenticated;

create or replace function public.admin_list_task_earn_held_rewards(
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('tasks.view');

  select count(*) into v_total
  from public.task_reward_ledger r
  where r.status = 'held';

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select jsonb_build_object(
      'id', r.id, 'coins', r.coins, 'role', r.role, 'claim_key', r.claim_key,
      'created_at', r.created_at, 'risk_flags', r.risk_flags,
      'user_id', r.user_id, 'username', p.username,
      'counterpart_username', cp.username,
      'task_id', r.task_id, 'task_title', t.title,
      'submission_id', r.submission_id
    ) as row_data,
    r.created_at
    from public.task_reward_ledger r
    left join public.profiles p on p.id = r.user_id
    left join public.profiles cp on cp.id = r.counterpart_user_id
    left join public.tasks t on t.id = r.task_id
    where r.status = 'held'
    order by r.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_task_earn_held_rewards(integer, integer) from public;
grant execute on function public.admin_list_task_earn_held_rewards(integer, integer) to authenticated;

create or replace function public.admin_release_task_earn_reward(
  p_reward_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reward public.task_reward_ledger;
  v_result jsonb;
begin
  perform public.admin_require('tasks.manage');

  select * into v_reward
  from public.task_reward_ledger
  where id = p_reward_id
  for update;
  if not found then
    raise exception 'reward_not_found' using errcode = '22023';
  end if;
  if v_reward.status <> 'held' then
    raise exception 'reward_not_held' using errcode = '22023';
  end if;

  v_result := public.task_earn_credit(
    v_reward.user_id, v_reward.task_id, v_reward.submission_id,
    v_reward.role, v_reward.counterpart_user_id, v_reward.claim_key,
    v_reward.coins, true
  );

  perform public.admin_log(
    'task_earn_reward_release', 'task_reward', p_reward_id::text,
    to_jsonb(v_reward), v_result, nullif(btrim(coalesce(p_note, '')), '')
  );

  return jsonb_build_object('ok', true, 'result', v_result);
end;
$$;

revoke all on function public.admin_release_task_earn_reward(uuid, text) from public;
grant execute on function public.admin_release_task_earn_reward(uuid, text) to authenticated;

create or replace function public.admin_deny_task_earn_reward(
  p_reward_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reward public.task_reward_ledger;
begin
  perform public.admin_require('tasks.manage');

  update public.task_reward_ledger
  set status = 'failed',
      risk_flags = risk_flags || jsonb_build_object(
        'denied_note', nullif(btrim(coalesce(p_note, '')), '')
      ),
      updated_at = now()
  where id = p_reward_id and status = 'held'
  returning * into v_reward;

  if not found then
    raise exception 'reward_not_held' using errcode = '22023';
  end if;

  perform public.admin_log(
    'task_earn_reward_deny', 'task_reward', p_reward_id::text,
    null, to_jsonb(v_reward), nullif(btrim(coalesce(p_note, '')), '')
  );

  return jsonb_build_object('ok', true, 'reward', to_jsonb(v_reward));
end;
$$;

revoke all on function public.admin_deny_task_earn_reward(uuid, text) from public;
grant execute on function public.admin_deny_task_earn_reward(uuid, text) to authenticated;

create or replace function public.admin_list_task_earn_referrals(
  p_status text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('tasks.view');

  select count(*) into v_total
  from public.task_referral_attributions a
  where (nullif(p_status, '') is null or a.status = p_status);

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select jsonb_build_object(
      'id', a.id, 'status', a.status, 'referral_code', a.referral_code,
      'attribution_source', a.attribution_source,
      'invitee_verified_at', a.invitee_verified_at,
      'inviter_rewarded_at', a.inviter_rewarded_at,
      'invitee_rewarded_at', a.invitee_rewarded_at,
      'inviter_reward_coins', a.inviter_reward_coins,
      'invitee_reward_coins', a.invitee_reward_coins,
      'risk_score', a.risk_score, 'risk_flags', a.risk_flags,
      'created_at', a.created_at,
      'inviter_id', a.inviter_id, 'inviter_username', ip.username,
      'invitee_id', a.invitee_id, 'invitee_username', ep.username
    ) as row_data,
    a.created_at
    from public.task_referral_attributions a
    left join public.profiles ip on ip.id = a.inviter_id
    left join public.profiles ep on ep.id = a.invitee_id
    where (nullif(p_status, '') is null or a.status = p_status)
    order by a.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_task_earn_referrals(text, integer, integer) from public;
grant execute on function public.admin_list_task_earn_referrals(text, integer, integer) to authenticated;

create or replace function public.admin_task_earn_report(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_from timestamptz := coalesce(p_from, now() - interval '30 days');
  v_to timestamptz := coalesce(p_to, now());
  v_submissions bigint;
  v_rewarded bigint;
  v_rejected bigint;
  v_pending bigint;
  v_coins bigint;
  v_users bigint;
  v_per_task jsonb;
  v_per_country jsonb;
  v_referrals jsonb;
  v_fraud jsonb;
begin
  perform public.admin_require('tasks.view');

  if v_to < v_from then
    raise exception 'invalid_date_range' using errcode = '22023';
  end if;

  select
    count(*),
    count(*) filter (where s.status = 'rewarded'),
    count(*) filter (where s.status = 'rejected'),
    count(*) filter (where s.status in ('pending', 'in_review', 'evidence_needed', 'appealed')),
    count(distinct s.user_id)
  into v_submissions, v_rewarded, v_rejected, v_pending, v_users
  from public.task_submissions s
  where s.submitted_at between v_from and v_to;

  select coalesce(sum(r.coins), 0) into v_coins
  from public.task_reward_ledger r
  where r.status = 'credited' and r.credited_at between v_from and v_to;

  select coalesce(jsonb_agg(jsonb_build_object(
    'task_id', t.id,
    'task_code', t.code,
    'title', t.title,
    'category', t.earn_category,
    'reward_coins', t.reward_coins,
    'submissions', (
      select count(*) from public.task_submissions s
      where s.task_id = t.id and s.submitted_at between v_from and v_to
    ),
    'rewarded', (
      select count(*) from public.task_submissions s
      where s.task_id = t.id and s.status = 'rewarded'
        and s.submitted_at between v_from and v_to
    ),
    'rejected', (
      select count(*) from public.task_submissions s
      where s.task_id = t.id and s.status = 'rejected'
        and s.submitted_at between v_from and v_to
    ),
    'coins', (
      select coalesce(sum(r.coins), 0) from public.task_reward_ledger r
      where r.task_id = t.id and r.status = 'credited'
        and r.credited_at between v_from and v_to
    )
  ) order by t.sort_order), '[]'::jsonb)
  into v_per_task
  from public.tasks t
  where t.earn_category is not null;

  select coalesce(jsonb_agg(x.row_data order by x.submissions desc), '[]'::jsonb)
  into v_per_country
  from (
    select jsonb_build_object(
      'country_code', coalesce(p.country_code, '??'),
      'submissions', count(*),
      'users', count(distinct s.user_id),
      'coins', coalesce(sum(r.coins), 0)
    ) as row_data,
    count(*) as submissions
    from public.task_submissions s
    join public.profiles p on p.id = s.user_id
    left join public.task_reward_ledger r
      on r.submission_id = s.id and r.status = 'credited'
    where s.submitted_at between v_from and v_to
    group by coalesce(p.country_code, '??')
  ) x;

  select jsonb_build_object(
    'registered', count(*) filter (where a.status in ('registered', 'verified', 'active', 'rewarded')),
    'verified', count(*) filter (where a.status in ('verified', 'active', 'rewarded')),
    'rewarded', count(*) filter (where a.status = 'rewarded'),
    'inviter_coins', coalesce(sum(a.inviter_reward_coins), 0),
    'invitee_coins', coalesce(sum(a.invitee_reward_coins), 0),
    'conversion', case
      when count(*) = 0 then 0
      else round(
        100.0 * count(*) filter (where a.status = 'rewarded') / count(*), 2
      )
    end
  )
  into v_referrals
  from public.task_referral_attributions a
  where a.created_at between v_from and v_to;

  select jsonb_build_object(
    'open', count(*) filter (where f.status = 'open'),
    'confirmed', count(*) filter (where f.status = 'confirmed'),
    'dismissed', count(*) filter (where f.status = 'dismissed'),
    'held_rewards', (
      select count(*) from public.task_reward_ledger r where r.status = 'held'
    )
  )
  into v_fraud
  from public.task_fraud_flags f
  where f.created_at between v_from and v_to;

  return jsonb_build_object(
    'from', v_from,
    'to', v_to,
    'summary', jsonb_build_object(
      'submissions', v_submissions,
      'rewarded', v_rewarded,
      'rejected', v_rejected,
      'pending', v_pending,
      'coins_distributed', v_coins,
      'unique_users', v_users,
      'approval_rate', case
        when v_submissions = 0 then 0
        else round(100.0 * v_rewarded / v_submissions, 2)
      end
    ),
    'per_task', v_per_task,
    'per_country', v_per_country,
    'referrals', v_referrals,
    'fraud', v_fraud
  );
end;
$$;

revoke all on function public.admin_task_earn_report(timestamptz, timestamptz) from public;
grant execute on function public.admin_task_earn_report(timestamptz, timestamptz) to authenticated;

-- Eski görev yönetimi listesi yeni kazanç görevlerini göstermez.
create or replace function public.admin_list_tasks(
  p_search text default null,
  p_type text default null,
  p_active boolean default null,
  p_include_archived boolean default false,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('tasks.view');

  select count(*) into v_total
  from public.tasks t
  where t.earn_category is null
    and (coalesce(p_include_archived, false) or t.archived_at is null)
    and (p_active is null or t.active = p_active)
    and (nullif(p_type, '') is null or t.task_type = p_type::public.task_type)
    and (
      v_search is null
      or t.code ilike '%' || v_search || '%'
      or t.title ->> 'en' ilike '%' || v_search || '%'
      or t.title ->> 'tr' ilike '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order, x.created_at), '[]'::jsonb)
  into v_rows
  from (
    select
      t.id, t.code, t.task_type, t.condition_type, t.title, t.description,
      t.target_count, t.reward_coins, t.auto_claim, t.active,
      t.starts_at, t.ends_at, t.country_codes, t.signup_after, t.signup_before,
      t.segment, t.max_claims_total, t.daily_budget_coins, t.sort_order,
      t.archived_at, t.created_at, t.updated_at,
      (select count(*) from public.task_rewards r where r.task_id = t.id) as total_completions,
      (select coalesce(sum(r.coins), 0) from public.task_rewards r where r.task_id = t.id) as total_coins,
      (select count(*) from public.task_rewards r
        where r.task_id = t.id
          and r.created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') as completions_today,
      (select coalesce(sum(r.coins), 0) from public.task_rewards r
        where r.task_id = t.id
          and r.created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') as coins_today,
      (select max(r.created_at) from public.task_rewards r where r.task_id = t.id) as last_completion_at,
      (select count(*) from public.task_rewards r where r.task_id = t.id and r.flagged) as flagged_completions
    from public.tasks t
    where t.earn_category is null
      and (coalesce(p_include_archived, false) or t.archived_at is null)
      and (p_active is null or t.active = p_active)
      and (nullif(p_type, '') is null or t.task_type = p_type::public.task_type)
      and (
        v_search is null
        or t.code ilike '%' || v_search || '%'
        or t.title ->> 'en' ilike '%' || v_search || '%'
        or t.title ->> 'tr' ilike '%' || v_search || '%'
      )
    order by t.sort_order, t.created_at
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_tasks(text, text, boolean, boolean, integer, integer) from public;
grant execute on function public.admin_list_tasks(text, text, boolean, boolean, integer, integer) to authenticated;

commit;
