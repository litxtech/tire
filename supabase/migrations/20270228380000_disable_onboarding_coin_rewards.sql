-- New-member and profile-completion actions no longer grant free coins.
-- Preserve existing balances, purchase bonuses, referral rewards, earned income,
-- verification badges, and the identity-review/audit/notification workflow.
-- Draft: requires approval before application to the live database.

begin;

insert into public.feature_controls (feature_key, enabled)
values
  ('rewards.welcome_bonus', false),
  ('rewards.first_avatar', false),
  ('tasks.screen', false),
  ('tasks.earn', false),
  ('tasks.legacy', false),
  ('profile.tasks', false)
on conflict (feature_key) do update
set enabled = excluded.enabled,
    updated_at = now();

-- Based on the live definition observed on 2026-12-23. Remove only the
-- identity_reward ledger/wallet credit block; all review decisions stay intact.
create or replace function public.admin_review_kyc_verification(
  p_user_id uuid,
  p_status public.kyc_status,
  p_reason text default null,
  p_provider_reference text default null
)
returns public.kyc_verifications
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_row public.kyc_verifications;
  v_before jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_kind text;
  v_profile_gender text;
  v_gender text;
begin
  perform public.admin_require('kyc.review');
  if p_status not in ('verified', 'rejected', 'resubmission_required') then
    raise exception 'invalid_kyc_status';
  end if;
  if p_status <> 'verified' and v_reason is null then
    raise exception 'kyc_reason_required';
  end if;

  select to_jsonb(kv) into v_before
  from public.kyc_verifications kv
  where kv.user_id = p_user_id;

  insert into public.kyc_verifications (
    user_id, status, provider_reference, decision_reason, submitted_at, reviewed_at
  )
  values (p_user_id, p_status, v_ref, v_reason, now(), now())
  on conflict (user_id) do update
  set status = excluded.status,
      provider_reference = excluded.provider_reference,
      decision_reason = excluded.decision_reason,
      submitted_at = coalesce(public.kyc_verifications.submitted_at, now()),
      reviewed_at = now()
  returning * into v_row;

  select p.gender into v_profile_gender
  from public.profiles p
  where p.id = p_user_id;

  if p_status = 'verified' then
    v_gender := coalesce(
      v_row.gender,
      case when v_profile_gender in ('female', 'male') then v_profile_gender end
    );

    update public.profiles
    set identity_verified = true,
        identity_gender = v_gender,
        gender = case
          when v_profile_gender is null or v_profile_gender in ('female', 'male')
            then coalesce(v_gender, v_profile_gender)
          else v_profile_gender
        end
    where id = p_user_id;
  else
    update public.profiles
    set identity_verified = false
    where id = p_user_id;
  end if;

  v_kind := case p_status
    when 'verified' then 'kyc_verified'
    when 'rejected' then 'kyc_rejected'
    else 'kyc_resubmission'
  end;
  perform public.notify_finance(
    p_user_id, v_kind,
    jsonb_build_object('reason', v_reason, 'reward_coins', 0)
  );

  perform public.admin_log(
    'kyc_reviewed', 'kyc_verifications', p_user_id::text,
    v_before, to_jsonb(v_row), v_reason
  );

  return v_row;
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270228380000', 'disable_onboarding_coin_rewards')
on conflict (version) do update set name = excluded.name;

commit;
