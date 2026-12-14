-- SIGO INVITE canlı düzeltmeleri.
--
-- 1) Davet kodu üretimi: invite_codes.user_id birincil anahtarı da çakışma
--    kapsamına alınır; eşzamanlı özet/panel çağrıları hata vermez.
-- 2) Eski görev motoru (daily_invite / weekly_invite) yalnızca kampanya dışı
--    davetleri sayar; kampanya davetleri çift ödül üretmez.
-- 3) Harcama ve çağrı ücreti tetikleyicileri davet satırını kilitlemez;
--    yenileme isteği kuyruğa yazılır ve cron içinde işlenir. Böylece
--    cüzdan -> defter ile davet -> cüzdan kilit sırası çakışmaz.
-- 4) Davet eden hesabı aktif değilse kodu geçersiz sayılır; anonim tıklama
--    IP başına sınırlanır.
--
-- Mevcut davet, ödül ve defter kayıtları değiştirilmez.

begin;

-- ---------------------------------------------------------------------------
-- 1) Yenileme kuyruğu (yalnızca sunucu tarafından kullanılır)
-- ---------------------------------------------------------------------------

create table if not exists public.referral_refresh_queue (
  invitee_id uuid primary key references public.invites (invitee_id) on delete cascade,
  requested_at timestamptz not null default now()
);

alter table public.referral_refresh_queue enable row level security;
revoke all on table public.referral_refresh_queue from public, anon, authenticated;

create or replace function public.referral_enqueue_refresh(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then
    return;
  end if;

  insert into public.referral_refresh_queue (invitee_id)
  select i.invitee_id
  from public.invites i
  where i.invitee_id = p_user_id
    and i.campaign_id is not null
    and i.status not in ('COMPLETED', 'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED')
  on conflict (invitee_id) do nothing;
end;
$$;

revoke all on function public.referral_enqueue_refresh(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Davet kodu üretimi: kullanıcı başına tek satır, çakışmaya dayanıklı
-- ---------------------------------------------------------------------------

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

  while v_try < 8 loop
    v_try := v_try + 1;

    -- Hedefsiz ON CONFLICT hem user_id (PK) hem code (UNIQUE) çakışmasını
    -- yutar. Kod başkasına aitse aşağıdaki SELECT boş döner ve döngü yeni
    -- kod dener; satır bu kullanıcıya aitse mevcut kod döndürülür.
    insert into public.invite_codes (user_id, code, campaign_id)
    values (
      p_uid,
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
      v_campaign
    )
    on conflict do nothing
    returning code into v_code;

    if v_code is not null then
      return v_code;
    end if;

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
  end loop;

  raise exception 'invite_code_unavailable' using errcode = '54000';
end;
$$;

revoke all on function public.referral_get_code(uuid) from public, anon, authenticated;

-- Eski istemciler aynı RPC'yi kullanır; aynı güvenli üretimden geçer.
create or replace function public.get_my_invite_code()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_code := public.referral_get_code(v_uid);
  return jsonb_build_object('code', v_code);
end;
$$;

revoke all on function public.get_my_invite_code() from public;
grant execute on function public.get_my_invite_code() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Görev motoru: kampanya davetleri eski davet görevlerine sayılmaz
-- ---------------------------------------------------------------------------

create or replace function public.task_refresh_invites(p_uid uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.invites i
  set verified_at = now()
  where i.inviter_id = p_uid
    and i.campaign_id is null
    and i.verified_at is null
    and not i.flagged
    and exists (
      select 1
      from auth.users u
      join public.profiles_private pp on pp.user_id = u.id
      where u.id = i.invitee_id
        and u.email_confirmed_at is not null
        and pp.onboarding_completed
        and pp.status = 'active'
    );
$$;

revoke all on function public.task_refresh_invites(uuid) from public;

create or replace function public.task_progress_count(
  p_task public.tasks,
  p_uid uuid,
  p_start timestamptz,
  p_end timestamptz
)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_start_date date := (p_start at time zone 'UTC')::date;
  v_end_date date := (p_end at time zone 'UTC')::date;
  v_count integer := 0;
begin
  if p_task.condition_type = 'login_day' then
    select count(*)::int into v_count
    from public.user_activity_days
    where user_id = p_uid and day = v_today;

  elsif p_task.condition_type = 'login_days' then
    select count(*)::int into v_count
    from public.user_activity_days
    where user_id = p_uid and day >= v_start_date and day < v_end_date;

  elsif p_task.condition_type = 'login_streak' then
    select count(*)::int into v_count
    from (
      select day, row_number() over (order by day desc) as rn
      from public.user_activity_days
      where user_id = p_uid and day <= v_today
    ) d
    where d.day = v_today - (d.rn - 1)::int;

  elsif p_task.condition_type = 'profile_complete' then
    select case when
      btrim(coalesce(p.first_name, '')) <> ''
      and btrim(coalesce(p.last_name, '')) <> ''
      and btrim(coalesce(p.bio, '')) <> ''
      and btrim(coalesce(p.avatar_url, '')) <> ''
    then 1 else 0 end
    into v_count
    from public.profiles p
    where p.id = p_uid;

  elsif p_task.condition_type = 'email_verified' then
    select case when u.email_confirmed_at is not null then 1 else 0 end
    into v_count
    from auth.users u
    where u.id = p_uid;

  elsif p_task.condition_type = 'first_call' then
    select case when
      exists (
        select 1 from public.calls c
        where (c.caller_id = p_uid or c.callee_id = p_uid)
          and c.status = 'ended'
          and c.answered_at is not null
          and c.answered_at >= p_start
          and c.answered_at < p_end
      )
      and not exists (
        select 1 from public.calls c
        where (c.caller_id = p_uid or c.callee_id = p_uid)
          and c.answered_at is not null
          and c.answered_at < p_start
      )
    then 1 else 0 end
    into v_count;

  elsif p_task.condition_type = 'profile_views' then
    select count(distinct viewed_id)::int into v_count
    from public.profile_views
    where viewer_id = p_uid
      and created_at >= p_start
      and created_at < p_end;

  elsif p_task.condition_type = 'invite_verified' then
    select count(*)::int into v_count
    from public.invites
    where inviter_id = p_uid
      and campaign_id is null
      and not flagged
      and verified_at is not null
      and verified_at >= p_start
      and verified_at < p_end;
  end if;

  return greatest(coalesce(v_count, 0), 0);
end;
$$;

revoke all on function public.task_progress_count(public.tasks, uuid, timestamptz, timestamptz) from public;

-- ---------------------------------------------------------------------------
-- 4) Harcama tetikleyicileri: satır kilidi yerine kuyruğa yaz
-- ---------------------------------------------------------------------------

create or replace function public.referral_on_call_charge()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.referral_enqueue_refresh(new.caller_id);
  if new.callee_id <> new.caller_id then
    perform public.referral_enqueue_refresh(new.callee_id);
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
    perform public.referral_enqueue_refresh(new.user_id);
  end if;
  return new;
end;
$$;

revoke all on function public.referral_on_coin_ledger() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Cron: kuyruğu boşalt, sonra eskiyen davetleri tazele
-- ---------------------------------------------------------------------------

create or replace function public.run_referral_jobs()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_queued integer := 0;
  v_refreshed integer := 0;
  v_failed integer := 0;
  v_expiring integer := 0;
  v_expired integer := 0;
  v_rec record;
begin
  -- Harcama/çağrı sonrası bekleyen tazelemeler önce işlenir.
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
    'queued', v_queued,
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
-- 6) Tıklama ve kod uygulama: aktif davet eden + IP sınırı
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
  v_inviter_status text;
  v_click public.referral_clicks;
  v_username text;
  v_avatar text;
  v_visitor text := nullif(left(btrim(coalesce(p_visitor_id, '')), 128), '');
  v_ip text := nullif(left(btrim(coalesce(p_ip_hash, '')), 128), '');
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

  select pp.status::text into v_inviter_status
  from public.profiles_private pp
  where pp.user_id = v_inviter;

  if v_inviter_status is distinct from 'active' then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  if v_visitor is not null and (
    select count(*) from public.referral_clicks
    where visitor_id = v_visitor
      and created_at >= now() - interval '1 minute'
  ) >= 20 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

  if v_ip is not null and (
    select count(*) from public.referral_clicks
    where ip_hash = v_ip
      and created_at >= now() - interval '1 minute'
  ) >= 30 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

  insert into public.referral_clicks (
    code, inviter_user_id, campaign_id, visitor_id, platform,
    user_agent, ip_hash, status, expires_at
  )
  values (
    v_code, v_inviter, v_camp.id,
    v_visitor,
    nullif(left(btrim(coalesce(p_platform, '')), 20), ''),
    nullif(left(btrim(coalesce(p_user_agent, '')), 400), ''),
    v_ip,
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
        where invite_id = v_uid and kind = 'registration' and status = 'credited'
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
  v_inviter_status text;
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
    select pp.status::text into v_inviter_status
    from public.profiles_private pp
    where pp.user_id = v_inviter;

    if v_inviter_status is distinct from 'active' then
      v_inviter := null;
    else
      select username, avatar_url into v_username, v_avatar
      from public.profiles where id = v_inviter;
    end if;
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

-- ---------------------------------------------------------------------------
-- 7) Migrasyon kaydı
-- ---------------------------------------------------------------------------

insert into supabase_migrations.schema_migrations (version, name)
values ('20270118110000', 'sigo_invite_fixes')
on conflict (version) do nothing;

commit;
