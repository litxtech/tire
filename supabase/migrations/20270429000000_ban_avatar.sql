-- ---------------------------------------------------------------------------
-- Ban profil resmi.
--
-- Askıya alınan (banlanan) hesabın profil fotoğrafı "ban görseli" ile
-- değiştirilir; özgün avatar alanları (avatar_url, avatar_key,
-- avatar_character) profiles_private.pre_ban_avatar içinde saklanır ve ban
-- kalkınca (süre dolunca veya yönetici geri açınca) geri yüklenir.
--
-- Görsel: tire-media kovası system/banned-avatar.jpg → /media/system/...
-- Kapsanan ban yolları:
--   admin_ban_user, admin_set_user_status('suspended'),
--   device_auto_ban_on_link, signup_ip_block_check
-- Kapsanan geri açma yolları:
--   admin_set_user_status(active/restricted/closed),
--   admin_expire_user_bans, admin_release_device_auto_ban
-- ---------------------------------------------------------------------------

alter table public.profiles_private
  add column if not exists pre_ban_avatar jsonb;

comment on column public.profiles_private.pre_ban_avatar is
  'Ban sırasında ban görseli konan hesabın özgün avatar alanları (avatar_url, avatar_key, avatar_character). NULL değilse hesap ban avatarlıdır; ban kalkınca geri yüklenip temizlenir.';

create or replace function public.ban_avatar_url()
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select 'https://tire.litxtech.com/media/system/banned-avatar.jpg'::text;
$$;

revoke all on function public.ban_avatar_url() from public, anon, authenticated;

create or replace function public.apply_ban_avatar(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then
    return false;
  end if;

  -- Özgün fotoğrafı yedekle (hesap zaten ban avatarlıysa yedeğe dokunma).
  update public.profiles_private pp
     set pre_ban_avatar = jsonb_build_object(
           'avatar_url', p.avatar_url,
           'avatar_key', p.avatar_key,
           'avatar_character', p.avatar_character
         )
    from public.profiles p
   where pp.user_id = p_user_id
     and p.id = pp.user_id
     and pp.pre_ban_avatar is null;

  if not found then
    return false;
  end if;

  update public.profiles
     set avatar_url = public.ban_avatar_url(),
         avatar_key = null,
         avatar_character = null
   where id = p_user_id;

  return true;
end;
$$;

revoke all on function public.apply_ban_avatar(uuid) from public, anon, authenticated;

create or replace function public.restore_ban_avatar(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_backup jsonb;
  v_char jsonb;
begin
  if p_user_id is null then
    return false;
  end if;

  select pp.pre_ban_avatar into v_backup
    from public.profiles_private pp
   where pp.user_id = p_user_id
   for update;

  if v_backup is null then
    return false;
  end if;

  v_char := v_backup -> 'avatar_character';
  if v_char is not null and jsonb_typeof(v_char) = 'null' then
    v_char := null;
  end if;

  -- Kullanıcı bu arada kendi fotoğrafını değiştirdiyse (ör. süreli ban
  -- süresi dolup oturum açtıysa) yeni fotoğrafı ezme; yalnızca hâlâ ban
  -- görseli duruyorsa özgün fotoğrafı geri koy.
  if exists (
    select 1
      from public.profiles p
     where p.id = p_user_id
       and p.avatar_url is not distinct from public.ban_avatar_url()
  ) then
    update public.profiles
       set avatar_url = v_backup ->> 'avatar_url',
           avatar_key = v_backup ->> 'avatar_key',
           avatar_character = v_char
     where id = p_user_id;
  end if;

  update public.profiles_private
     set pre_ban_avatar = null
   where user_id = p_user_id;

  return true;
end;
$$;

revoke all on function public.restore_ban_avatar(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ban yolları: admin_ban_user
-- ---------------------------------------------------------------------------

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
  v_notice jsonb;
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
         suspended_until = v_until,
         suspension_reason = left(v_reason, 500)
   where user_id = p_user_id;

  update auth.users
     set banned_until = v_auth_until,
         updated_at = now()
   where id = p_user_id;

  delete from auth.sessions where user_id = p_user_id;

  perform public.apply_ban_avatar(p_user_id);

  -- Kullanıcıya yöneticinin girdiği süre ve gerekçe ile bildirim gider.
  v_notice := public.account_notify(p_user_id, 'banned', v_until, v_reason);

  perform public.admin_log(
    'user_banned',
    'profiles_private',
    p_user_id::text,
    jsonb_build_object('status', v_before::text),
    jsonb_build_object(
      'status', 'suspended',
      'suspended_until', v_until,
      'duration_hours', p_duration_hours,
      'permanent', p_duration_hours is null,
      'notified', coalesce((v_notice ->> 'pushed')::boolean, false)
    ),
    v_reason
  );

  return jsonb_build_object(
    'user_id', p_user_id,
    'status', 'suspended',
    'suspended_until', v_until,
    'duration_hours', p_duration_hours,
    'permanent', p_duration_hours is null,
    'notified', coalesce((v_notice ->> 'pushed')::boolean, false)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Ban yolları: admin_set_user_status (suspended → ban avatarı, diğerleri → geri yükle)
-- ---------------------------------------------------------------------------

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
  v_notice jsonb := null;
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
      suspended_until = null,
      suspension_reason = case
        when p_status in ('suspended', 'closed') then v_reason
        else null
      end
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

  if p_status = 'suspended' then
    perform public.apply_ban_avatar(p_user_id);
  else
    perform public.restore_ban_avatar(p_user_id);
  end if;

  if p_status in ('suspended', 'closed') then
    delete from auth.sessions where user_id = p_user_id;
    v_notice := public.account_notify(
      p_user_id,
      case when p_status = 'closed' then 'closed' else 'banned' end,
      null,
      v_reason
    );
  end if;

  perform public.admin_log(
    'user_status_changed',
    'profiles_private',
    p_user_id::text,
    jsonb_build_object('status', v_before::text),
    jsonb_build_object('status', p_status::text, 'notified', coalesce((v_notice ->> 'pushed')::boolean, false)),
    v_reason
  );

  return jsonb_build_object('user_id', p_user_id, 'status', p_status);
end;
$$;

-- ---------------------------------------------------------------------------
-- Geri açma yolu: admin_expire_user_bans
-- ---------------------------------------------------------------------------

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
           suspended_until = null,
           suspension_reason = null
     where user_id = v_uid;

    update auth.users
       set banned_until = null,
           updated_at = now()
     where id = v_uid;

    perform public.restore_ban_avatar(v_uid);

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

-- ---------------------------------------------------------------------------
-- Ban yolu: device_auto_ban_on_link (otomatik cihaz banı)
-- ---------------------------------------------------------------------------

create or replace function public.device_auto_ban_on_link()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_count integer;
  v_has_protected boolean := false;
  v_case_id uuid;
  v_case_created boolean := false;
  v_rec record;
  v_before public.account_status;
  v_last_ban_id uuid;
  v_banned_ids uuid[] := '{}';
  v_banned_names text[] := '{}';
  v_notice jsonb;
  v_body_tr text;
  v_body_en text;
  v_reason constant text := 'Aynı cihazdan 3 veya daha fazla hesap açıldı (otomatik güvenlik banı).';
begin
  begin
    select count(distinct d.user_id)::int
      into v_count
      from public.user_devices d
     where d.device_hash = new.device_hash;

    if v_count < 3 then
      return new;
    end if;

    -- Yönetici veya resmi hesap içeren cihaz gruplarında otomatik ban yok.
    select exists (
      select 1
      from public.user_devices d
      left join public.admin_members am on am.user_id = d.user_id
      left join public.official_accounts oa on oa.user_id = d.user_id
      where d.device_hash = new.device_hash
        and (am.user_id is not null or oa.user_id is not null)
    ) into v_has_protected;

    if v_has_protected then
      return new;
    end if;

    select c.id
      into v_case_id
      from public.device_auto_ban_cases c
     where c.device_hash = new.device_hash
       and c.status = 'active'
     for update;

    if v_case_id is null then
      begin
        insert into public.device_auto_ban_cases (device_hash, account_count, reason)
        values (new.device_hash, v_count, v_reason)
        returning id into v_case_id;
        v_case_created := true;
      exception when unique_violation then
        select c.id
          into v_case_id
          from public.device_auto_ban_cases c
         where c.device_hash = new.device_hash
           and c.status = 'active'
         for update;
      end;
    end if;

    if v_case_id is null then
      return new;
    end if;

    update public.device_auto_ban_cases
       set account_count = v_count,
           updated_at = now()
     where id = v_case_id;

    for v_rec in
      select d.user_id, p.username, pp.status
        from public.user_devices d
        join public.profiles_private pp on pp.user_id = d.user_id
        left join public.profiles p on p.id = d.user_id
       where d.device_hash = new.device_hash
         and pp.status in ('active', 'restricted')
         and not exists (
           select 1
             from public.device_auto_ban_accounts a
            where a.case_id = v_case_id
              and a.user_id = d.user_id
         )
       order by d.user_id
    loop
      v_before := v_rec.status;

      update public.profiles_private
         set status = 'suspended',
             suspended_until = null,
             suspension_reason = left(v_reason, 500)
       where user_id = v_rec.user_id
         and status in ('active', 'restricted');

      if not found then
        continue;
      end if;

      update auth.users
         set banned_until = now() + interval '100 years',
             updated_at = now()
       where id = v_rec.user_id;

      delete from auth.sessions where user_id = v_rec.user_id;

      perform public.apply_ban_avatar(v_rec.user_id);

      insert into public.device_auto_ban_accounts (
        case_id, user_id, username, status_before
      )
      values (
        v_case_id, v_rec.user_id, v_rec.username, v_before
      )
      returning id into v_last_ban_id;

      v_banned_ids := array_append(v_banned_ids, v_rec.user_id);
      v_banned_names := array_append(
        v_banned_names,
        coalesce(v_rec.username, left(v_rec.user_id::text, 8))
      );

      begin
        v_notice := public.account_notify(v_rec.user_id, 'banned', null, v_reason);
      exception when others then
        -- Kullanıcı bildirimi başarısız olsa da ban uygulanmış kalır.
        null;
      end;
    end loop;

    if coalesce(array_length(v_banned_ids, 1), 0) > 0 then
      insert into public.admin_audit_log (
        action, entity, entity_id, after_data, reason
      )
      values (
        'device_auto_banned',
        'device_auto_ban_cases',
        v_case_id::text,
        jsonb_build_object(
          'device_hash', new.device_hash,
          'account_count', v_count,
          'user_ids', to_jsonb(v_banned_ids),
          'usernames', to_jsonb(v_banned_names),
          'triggered_by', new.user_id
        ),
        v_reason
      );

      v_body_tr := array_length(v_banned_ids, 1)::text
        || ' hesap aynı cihazda algılandı ve otomatik askıya alındı: '
        || array_to_string(v_banned_names, ', ')
        || '. İncelemek ve gerekirse tekrar açmak için Aynı Cihazdaki Hesaplar > Otomatik Banlananlar.';
      v_body_en := array_length(v_banned_ids, 1)::text
        || ' accounts detected on the same device and auto-suspended: '
        || array_to_string(v_banned_names, ', ')
        || '. Review and restore them from Same Device Accounts > Auto-banned.';

      begin
        perform public.notify_admins_queue_event(
          'device_multi_account_auto_ban',
          'users.view',
          'Otomatik ban: aynı cihazda 3+ hesap',
          'Auto-ban: 3+ accounts on same device',
          v_body_tr,
          v_body_en,
          '/admin/device-accounts?tab=auto-banned&case=' || v_case_id::text,
          'device_auto_ban_account',
          v_last_ban_id,
          new.user_id,
          jsonb_build_object(
            'device_hash', new.device_hash,
            'case_id', v_case_id,
            'account_ids', to_jsonb(v_banned_ids),
            'usernames', to_jsonb(v_banned_names)
          )
        );
      exception when others then
        -- Yönetici bildirimi başarısız olsa da ban ve kayıt tamamdır.
        null;
      end;
    elsif v_case_created then
      delete from public.device_auto_ban_cases
       where id = v_case_id
         and not exists (
           select 1 from public.device_auto_ban_accounts a where a.case_id = v_case_id
         );
    end if;
  exception when others then
    raise warning 'device_auto_ban_on_link failed: %', sqlerrm;
  end;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Geri açma yolu: admin_release_device_auto_ban
-- ---------------------------------------------------------------------------

create or replace function public.admin_release_device_auto_ban(
  p_account_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rec record;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before public.account_status;
  v_susp_reason text;
  v_restore public.account_status;
  v_restored boolean := false;
  v_case_released boolean := false;
  v_log_reason text;
begin
  perform public.admin_require('users.manage');

  if p_account_id is null then
    raise exception 'invalid_auto_ban_account';
  end if;

  select a.id, a.case_id, a.user_id, a.status_before, a.released_at,
         c.device_hash, c.status as case_status, c.reason as case_reason
    into v_rec
    from public.device_auto_ban_accounts a
    join public.device_auto_ban_cases c on c.id = a.case_id
   where a.id = p_account_id
   for update of a, c;

  if not found then
    raise exception 'auto_ban_not_found';
  end if;

  if v_rec.released_at is not null then
    return jsonb_build_object(
      'account_id', p_account_id,
      'user_id', v_rec.user_id,
      'already_released', true,
      'restored', false
    );
  end if;

  if exists (select 1 from public.admin_members where user_id = v_rec.user_id)
     and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select pp.status, pp.suspension_reason
    into v_before, v_susp_reason
    from public.profiles_private pp
   where pp.user_id = v_rec.user_id
   for update;

  if not found then
    raise exception 'user_not_found';
  end if;

  v_log_reason := coalesce(v_reason, 'Otomatik ban incelemesi sonrası uygun bulundu');

  -- Yalnızca hesap hâlâ bu otomatik banın kendi gerekçesiyle askıdaysa geri aç.
  -- Başka bir yönetici farklı bir ban uyguladıysa ona dokunulmaz.
  if v_before = 'suspended'
     and v_susp_reason is not distinct from v_rec.case_reason then
    v_restore := case
      when v_rec.status_before in ('active', 'restricted') then v_rec.status_before
      else 'active'
    end;

    update public.profiles_private
       set status = v_restore,
           suspended_until = null,
           suspension_reason = null
     where user_id = v_rec.user_id;

    update auth.users
       set banned_until = null,
           updated_at = now()
     where id = v_rec.user_id;

    perform public.restore_ban_avatar(v_rec.user_id);

    v_restored := true;
  end if;

  update public.device_auto_ban_accounts
     set released_at = now(),
         released_by = v_uid,
         release_reason = v_log_reason
   where id = p_account_id;

  if not exists (
    select 1
    from public.device_auto_ban_accounts
    where case_id = v_rec.case_id
      and released_at is null
  ) then
    update public.device_auto_ban_cases
       set status = 'released',
           released_at = now(),
           released_by = v_uid,
           release_reason = v_log_reason,
           updated_at = now()
     where id = v_rec.case_id;
    v_case_released := true;
  else
    update public.device_auto_ban_cases
       set updated_at = now()
     where id = v_rec.case_id;
  end if;

  perform public.admin_log(
    'device_auto_ban_released',
    'device_auto_ban_accounts',
    p_account_id::text,
    jsonb_build_object(
      'user_id', v_rec.user_id,
      'status', v_before::text,
      'suspension_reason', v_susp_reason,
      'case_id', v_rec.case_id
    ),
    jsonb_build_object(
      'restored', v_restored,
      'status', case when v_restored then v_restore::text else v_before::text end,
      'case_released', v_case_released,
      'device_hash', v_rec.device_hash
    ),
    v_log_reason
  );

  return jsonb_build_object(
    'account_id', p_account_id,
    'user_id', v_rec.user_id,
    'restored', v_restored,
    'status', case when v_restored then v_restore::text else v_before::text end,
    'case_released', v_case_released
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Ban yolu: signup_ip_block_check (engellenen IP'den kayıt → otomatik askı)
-- ---------------------------------------------------------------------------

create or replace function public.signup_ip_block_check(
  p_user_id uuid,
  p_ip inet,
  p_platform text default null
)
returns text
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
  v_created timestamptz;
  v_reason text;
  v_status public.account_status;
  v_username text;
  v_reason_short text;
begin
  if p_user_id is null or p_ip is null then
    return null;
  end if;

  select u.email, u.created_at
    into v_email, v_created
    from auth.users u
   where u.id = p_user_id;
  if not found then
    return null;
  end if;

  -- Kurucu/test, yönetici ve resmi hesaplar muaf.
  if public.email_domain_of(v_email) = 'litxtech.com' then
    return null;
  end if;
  if exists (select 1 from public.admin_members am where am.user_id = p_user_id)
     or exists (select 1 from public.official_accounts oa where oa.user_id = p_user_id) then
    return null;
  end if;

  -- Yalnız taze hesaplar: eski bir hesabın aynı IP'yi sonradan görmesi engellenmez.
  if v_created < now() - interval '48 hours' then
    return null;
  end if;

  select r.reason
    into v_reason
    from public.signup_block_rules r
   where r.enabled
     and (r.expires_at is null or r.expires_at > now())
     and r.kind = 'signup_ip'
     and r.value = host(p_ip)
     and (r.platform is null or r.platform = lower(coalesce(p_platform, '')))
   limit 1;
  if v_reason is null then
    return null;
  end if;

  select pp.status
    into v_status
    from public.profiles_private pp
   where pp.user_id = p_user_id
   for update;
  if not found then
    return null;
  end if;

  if v_status not in ('active', 'restricted') then
    return 'skipped:' || v_status::text;
  end if;

  select p.username
    into v_username
    from public.profiles p
   where p.id = p_user_id;

  v_reason_short := left('Kayıt engeli (IP): ' || v_reason, 500);

  update public.profiles_private
     set status = 'suspended',
         suspended_until = null,
         suspension_reason = v_reason_short
   where user_id = p_user_id;

  update auth.users
     set banned_until = now() + interval '100 years',
         updated_at = now()
   where id = p_user_id;

  delete from auth.sessions where user_id = p_user_id;

  perform public.apply_ban_avatar(p_user_id);

  begin
    perform public.account_notify(p_user_id, 'banned', null, v_reason_short);
  exception when others then
    null;
  end;

  insert into public.admin_audit_log (action, entity, entity_id, after_data, reason, ip)
  values (
    'signup_block_ip_enforced',
    'users',
    p_user_id::text,
    jsonb_build_object(
      'rule_kind', 'signup_ip',
      'rule_value', host(p_ip),
      'username', v_username,
      'status_before', v_status::text
    ),
    left(v_reason, 500),
    p_ip
  );

  begin
    perform public.notify_admins_queue_event(
      'signup_block_ip_enforced',
      'users.view',
      'Kayıt engeli: engellenen IP''den yeni hesap',
      'Signup block: new account from blocked IP',
      'Engellenen IP ' || host(p_ip) || ' üzerinden açılan '
        || coalesce(v_username, left(p_user_id::text, 8))
        || ' hesabı otomatik askıya alındı.',
      'Account ' || coalesce(v_username, left(p_user_id::text, 8))
        || ' created from blocked IP ' || host(p_ip)
        || ' was auto-suspended.',
      '/admin/users/' || p_user_id::text,
      'user',
      p_user_id,
      p_user_id,
      jsonb_build_object('ip', host(p_ip), 'rule', v_reason)
    );
  exception when others then
    null;
  end;

  return 'enforced';
end;
$$;

-- ---------------------------------------------------------------------------
-- Mevcut askıdaki hesaplara ban avatarlı geçiş (geri dönük).
-- Süresi dolmuş ama cron'u bekleyen askılarda ban avatarlı kalınmışsa geri
-- yüklenir.
-- ---------------------------------------------------------------------------

do $$
declare
  v_uid uuid;
begin
  for v_uid in
    select pp.user_id
      from public.profiles_private pp
     where pp.status = 'suspended'
       and (pp.suspended_until is null or pp.suspended_until > now())
       and pp.pre_ban_avatar is null
  loop
    perform public.apply_ban_avatar(v_uid);
  end loop;

  for v_uid in
    select pp.user_id
      from public.profiles_private pp
     where pp.status = 'suspended'
       and pp.suspended_until is not null
       and pp.suspended_until <= now()
       and pp.pre_ban_avatar is not null
  loop
    perform public.restore_ban_avatar(v_uid);
  end loop;
end;
$$;
