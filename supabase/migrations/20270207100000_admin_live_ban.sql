begin;

-- ---------------------------------------------------------------------------
-- Canlı izleme yönetimi: süreli / kalıcı kullanıcı banı.
--
-- * profiles_private.suspended_until süreli banın bitişini tutar. Kalıcı
--   bantta NULL kalır; kalıcılık status='suspended' + auth.users.banned_until
--   (100 yıl) ile uygulanır.
-- * admin_ban_user yalnızca users.manage izniyle çalışır, hedef admin ise
--   yalnızca super_admin dokunabilir, gerekçe zorunludur, oturumları iptal
--   eder ve denetim kaydı yazar.
-- * admin_expire_user_bans pg_cron ile dakikada bir çalışır; süresi dolan
--   süreli banları kaldırır, auth banını temizler ve denetim kaydı bırakır.
-- * admin_set_user_status ile manuel durum değişiminde eski süreli ban
--   alanları ve auth banı temizlenir; askıya almada kalıcı auth banı uygulanır.
-- ---------------------------------------------------------------------------

alter table public.profiles_private
  add column if not exists suspended_until timestamptz;

comment on column public.profiles_private.suspended_until is
  'Süreli banın bitiş zamanı; kalıcı ban veya normal durumda NULL.';

create or replace function public.admin_set_user_status(
  p_user_id uuid,
  p_status public.account_status,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before public.account_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_is_admin boolean;
begin
  perform public.admin_require('users.manage');
  if p_user_id is null or p_status is null then
    raise exception 'invalid_user_update';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;

  select exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) into v_is_admin;
  if v_is_admin and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select status into v_before from public.profiles_private where user_id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
  if v_before = p_status then
    return jsonb_build_object('user_id', p_user_id, 'status', p_status);
  end if;

  if p_status in ('suspended', 'restricted', 'closed')
     and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'reason_required';
  end if;

  if p_status = 'closed' and exists (
    select 1 from public.withdrawal_requests
    where user_id = p_user_id
      and status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'user_has_pending_withdrawals';
  end if;

  update public.profiles_private
  set status = p_status,
      suspended_until = null
  where user_id = p_user_id;

  if p_status = 'suspended' then
    update auth.users
       set banned_until = now() + interval '100 years',
           updated_at = now()
     where id = p_user_id;
  else
    update auth.users
       set banned_until = null,
           updated_at = now()
     where id = p_user_id;
  end if;

  if p_status in ('suspended', 'closed') then
    delete from auth.sessions where user_id = p_user_id;
  end if;

  perform public.admin_log(
    'user_status_changed',
    'profiles_private',
    p_user_id::text,
    jsonb_build_object('status', v_before::text),
    jsonb_build_object('status', p_status::text),
    v_reason
  );

  return jsonb_build_object('user_id', p_user_id, 'status', p_status);
end;
$$;

revoke all on function public.admin_set_user_status(uuid, public.account_status, text) from public, anon;
grant execute on function public.admin_set_user_status(uuid, public.account_status, text) to authenticated;

create or replace function public.admin_ban_user(
  p_user_id uuid,
  p_duration_hours integer default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before public.account_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_is_admin boolean;
  v_until timestamptz;
  v_auth_until timestamptz;
begin
  perform public.admin_require('users.manage');
  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;

  select exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) into v_is_admin;
  if v_is_admin and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select status into v_before from public.profiles_private where user_id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
  if v_before = 'closed' then
    raise exception 'invalid_user_status';
  end if;

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if p_duration_hours is not null and (p_duration_hours < 1 or p_duration_hours > 87600) then
    raise exception 'invalid_ban_duration';
  end if;

  v_until := case
    when p_duration_hours is null then null
    else now() + make_interval(hours => p_duration_hours)
  end;
  v_auth_until := coalesce(v_until, now() + interval '100 years');

  update public.profiles_private
     set status = 'suspended',
         suspended_until = v_until
   where user_id = p_user_id;

  update auth.users
     set banned_until = v_auth_until,
         updated_at = now()
   where id = p_user_id;

  delete from auth.sessions where user_id = p_user_id;

  perform public.admin_log(
    'user_banned',
    'profiles_private',
    p_user_id::text,
    jsonb_build_object('status', v_before::text),
    jsonb_build_object(
      'status', 'suspended',
      'suspended_until', v_until,
      'duration_hours', p_duration_hours,
      'permanent', p_duration_hours is null
    ),
    v_reason
  );

  return jsonb_build_object(
    'user_id', p_user_id,
    'status', 'suspended',
    'suspended_until', v_until,
    'duration_hours', p_duration_hours,
    'permanent', p_duration_hours is null
  );
end;
$$;

revoke all on function public.admin_ban_user(uuid, integer, text) from public, anon;
grant execute on function public.admin_ban_user(uuid, integer, text) to authenticated;

create or replace function public.admin_expire_user_bans()
returns integer
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid;
  v_count integer := 0;
begin
  for v_uid in
    select user_id
    from public.profiles_private
    where status = 'suspended'
      and suspended_until is not null
      and suspended_until <= now()
    for update skip locked
  loop
    update public.profiles_private
       set status = 'active',
           suspended_until = null
     where user_id = v_uid;

    update auth.users
       set banned_until = null,
           updated_at = now()
     where id = v_uid;

    insert into public.admin_audit_log (
      actor_id, actor_role, action, entity, entity_id,
      before_data, after_data, reason
    )
    values (
      null, null, 'user_ban_expired', 'profiles_private', v_uid::text,
      jsonb_build_object('status', 'suspended'),
      jsonb_build_object('status', 'active'),
      'Süreli ban süresi doldu.'
    );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.admin_expire_user_bans() from public, anon, authenticated;
grant execute on function public.admin_expire_user_bans() to service_role;

create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule('admin_expire_user_bans');
exception
  when others then null;
end;
$$;

select cron.schedule(
  'admin_expire_user_bans',
  '* * * * *',
  $$select public.admin_expire_user_bans()$$
);

commit;
