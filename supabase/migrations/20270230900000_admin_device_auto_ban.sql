begin;

-- ---------------------------------------------------------------------------
-- Aynı cihazda 3+ hesap otomatik banı (admin inceleme akışı)
--
-- Kural:
--   * register_device(hash) her cihaz eşleşmesini public.user_devices
--     tablosuna yazar. Bir device_hash'te 3 farklı hesap oluştuğunda
--     (yeni hesap eklendiği anda) aynı cihazdaki uygun hesaplar otomatik
--     olarak kalıcı askıya alınır (inceleme tamamlanana kadar).
--   * Yönetici (admin_members) veya resmi hesap (official_accounts) bulunan
--     cihaz gruplarında otomatik ban çalışmaz; kurucu/test hesapları korunur.
--   * Daha önce manuel askıya alınmış (suspended/closed) hesaplara dokunulmaz.
--   * Ban; profiles_private status/suspension_reason, auth.users.banned_until,
--     auth.sessions silme ve kullanıcıya 'banned' bildirimi ile uygulanır.
--   * Her otomatik ban vakası device_auto_ban_cases + hesaplar
--     device_auto_ban_accounts tablolarında saklanır; yöneticilere
--     notify_admins_queue_event ile zil + push bildirimi gider.
--   * admin_list_device_auto_bans: vakaları/hesapları listeler (users.view).
--   * admin_release_device_auto_ban: tek hesabı tekrar kullanıma açar; yalnızca
--     hesap hâlâ bu otomatik banın kendi gerekçesiyle askıdaysa geri açar,
--     başka bir manuel banı kaldırmaz (users.manage).
-- ---------------------------------------------------------------------------

create table if not exists public.device_auto_ban_cases (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null check (device_hash ~ '^[a-f0-9]{64}$'),
  account_count integer not null default 0,
  reason text not null,
  status text not null default 'active' check (status in ('active', 'released')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  released_at timestamptz,
  released_by uuid,
  release_reason text
);

create unique index if not exists device_auto_ban_cases_active_device_uidx
  on public.device_auto_ban_cases (device_hash)
  where status = 'active';

create index if not exists device_auto_ban_cases_created_idx
  on public.device_auto_ban_cases (created_at desc);

create table if not exists public.device_auto_ban_accounts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.device_auto_ban_cases(id) on delete cascade,
  user_id uuid not null,
  username text,
  status_before public.account_status not null default 'active',
  banned_at timestamptz not null default now(),
  released_at timestamptz,
  released_by uuid,
  release_reason text,
  unique (case_id, user_id)
);

create index if not exists device_auto_ban_accounts_case_idx
  on public.device_auto_ban_accounts (case_id, banned_at desc);

create index if not exists device_auto_ban_accounts_user_idx
  on public.device_auto_ban_accounts (user_id, banned_at desc);

alter table public.device_auto_ban_cases enable row level security;
alter table public.device_auto_ban_accounts enable row level security;
revoke all on table public.device_auto_ban_cases from public, anon, authenticated;
revoke all on table public.device_auto_ban_accounts from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Trigger: yeni cihaz eşleşmesi eklendiğinde eşik kontrolü ve otomatik ban.
-- Hatalar kayıt akışını bozmaması için dışarıda yakalanır.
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

drop trigger if exists device_auto_ban_on_link on public.user_devices;
create trigger device_auto_ban_on_link
  after insert on public.user_devices
  for each row
  execute function public.device_auto_ban_on_link();

-- ---------------------------------------------------------------------------
-- Admin listeleme RPC'i
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_device_auto_bans(
  p_status text default null,
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_active_cases bigint;
  v_active_accounts bigint;
  v_released_accounts bigint;
  v_rows jsonb;
begin
  perform public.admin_require('users.view');

  if v_status is not null and v_status not in ('active', 'released') then
    v_status := null;
  end if;

  if v_search is not null then
    if char_length(v_search) > 120 then
      v_search := left(v_search, 120);
    end if;
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  select
    count(distinct c.id) filter (where c.status = 'active')::bigint,
    count(*) filter (where a.released_at is null and c.status = 'active')::bigint,
    count(*) filter (where a.released_at is not null)::bigint
  into v_active_cases, v_active_accounts, v_released_accounts
  from public.device_auto_ban_cases c
  left join public.device_auto_ban_accounts a on a.case_id = c.id;

  with filtered_cases as (
    select c.*
    from public.device_auto_ban_cases c
    where (v_status is null or c.status = v_status)
      and (
        v_search is null
        or c.device_hash ilike v_like
        or c.id::text ilike v_like
        or exists (
          select 1
          from public.device_auto_ban_accounts a
          left join public.profiles p on p.id = a.user_id
          left join auth.users u on u.id = a.user_id
          where a.case_id = c.id
            and (
              a.username ilike v_like
              or p.username ilike v_like
              or p.first_name ilike v_like
              or p.last_name ilike v_like
              or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike v_like
              or a.user_id::text ilike v_like
              or (v_email_ok and u.email ilike v_like)
            )
        )
      )
  )
  select count(*) into v_total from filtered_cases;

  with filtered_cases as (
    select c.*
    from public.device_auto_ban_cases c
    where (v_status is null or c.status = v_status)
      and (
        v_search is null
        or c.device_hash ilike v_like
        or c.id::text ilike v_like
        or exists (
          select 1
          from public.device_auto_ban_accounts a
          left join public.profiles p on p.id = a.user_id
          left join auth.users u on u.id = a.user_id
          where a.case_id = c.id
            and (
              a.username ilike v_like
              or p.username ilike v_like
              or p.first_name ilike v_like
              or p.last_name ilike v_like
              or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike v_like
              or a.user_id::text ilike v_like
              or (v_email_ok and u.email ilike v_like)
            )
        )
      )
  ),
  page as (
    select *
    from filtered_cases
    order by (status = 'active') desc, created_at desc, id
    limit v_limit offset v_offset
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', pg.id,
        'device_hash', pg.device_hash,
        'account_count', pg.account_count,
        'reason', pg.reason,
        'status', pg.status,
        'created_at', pg.created_at,
        'updated_at', pg.updated_at,
        'released_at', pg.released_at,
        'release_reason', pg.release_reason,
        'released_by_username', rbp.username,
        'accounts', (
          select coalesce(jsonb_agg(account_json order by banned_at asc, username), '[]'::jsonb)
          from (
            select
              jsonb_build_object(
                'id', a.id,
                'user_id', a.user_id,
                'username', coalesce(a.username, p.username),
                'first_name', p.first_name,
                'last_name', p.last_name,
                'email', case when v_email_ok then u.email else null end,
                'country_code', p.country_code,
                'avatar_url', p.avatar_url,
                'created_at', p.created_at,
                'status', pp.status,
                'status_before', a.status_before,
                'role', pp.role,
                'admin_role', am.role,
                'email_confirmed_at', u.email_confirmed_at,
                'kyc_status', kv.status,
                'age_status', av.status,
                'last_seen_at', pr.last_seen_at,
                'online', coalesce(pr.last_seen_at >= now() - interval '5 minutes', false),
                'banned_at', a.banned_at,
                'released_at', a.released_at,
                'released_by', a.released_by,
                'released_by_username', rbp2.username,
                'release_reason', a.release_reason
              ) as account_json,
              a.banned_at,
              coalesce(a.username, p.username) as username
            from public.device_auto_ban_accounts a
            left join public.profiles p on p.id = a.user_id
            left join public.profiles_private pp on pp.user_id = a.user_id
            left join auth.users u on u.id = a.user_id
            left join public.age_verifications av on av.user_id = a.user_id
            left join public.kyc_verifications kv on kv.user_id = a.user_id
            left join public.user_presence pr on pr.user_id = a.user_id
            left join public.admin_members am on am.user_id = a.user_id
            left join public.profiles rbp2 on rbp2.id = a.released_by
            where a.case_id = pg.id
          ) acc
        )
      )
      order by (pg.status = 'active') desc, pg.created_at desc, pg.id
    ),
    '[]'::jsonb
  )
  into v_rows
  from page pg
  left join public.profiles rbp on rbp.id = pg.released_by;

  return jsonb_build_object(
    'total', v_total,
    'active_cases', v_active_cases,
    'active_accounts', v_active_accounts,
    'released_accounts', v_released_accounts,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_device_auto_bans(text, text, integer, integer) from public;
grant execute on function public.admin_list_device_auto_bans(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin tekrar açma RPC'i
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

revoke all on function public.admin_release_device_auto_ban(uuid, text) from public;
grant execute on function public.admin_release_device_auto_ban(uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230900000', 'admin_device_auto_ban')
on conflict (version) do nothing;

commit;
