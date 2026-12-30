begin;

-- ---------------------------------------------------------------------------
-- Arama kalıbı otomatik banı (yeni hesap → aynı yayıncıyı 3 kez arama)
--
-- Kural:
--   * Yeni açılmış bir hesap (ilk 24 saat içinde) başka hiç kimseyi aramadan
--     aynı kişiyi (yayıncıyı) 3 kez arar ve bu 3 arama 30 dakika içinde
--     olursa otomatik güvenlik banı tetiklenir.
--   * Arayan hesap her zaman kalıcı askıya alınır. Aranan (yayıncı) hesap,
--     aynı kalıpla son 48 saat içinde 3. farklı yeni hesap tarafından
--     arandığında askıya alınır (tek hesap yüzünden masum/popüler yayıncı
--     banlanmaz, kötü niyetli biri yayıncıyı banlatamaz). Yönetici yayıncıyı
--     elle açtıysa otomatik yayıncı banı bir daha uygulanmaz.
--   * Yönetici (admin_members), resmi hesap (official_accounts) veya
--     @litxtech.com e-postalı hesaplarda otomatik ban çalışmaz.
--   * Daha önce manuel askıya alınmış (suspended/closed) hesaplara dokunulmaz.
--   * Ban; profiles_private status/suspension_reason, auth.users.banned_until,
--     auth.sessions silme ve kullanıcıya 'banned' bildirimi ile uygulanır
--     (cihaz otomatik banıyla aynı adımlar).
--   * Aynı (arayan, aranan) çifti için bir kez vaka açılır; yönetici vakayı
--     kapattıysa aynı çift tekrar otomatik banlanmaz.
--   * Vakalar call_pattern_auto_ban_cases + call_pattern_auto_ban_accounts
--     tablolarında saklanır; yöneticilere notify_admins_queue_event ile
--     zil + push bildirimi gider.
--   * admin_list_call_pattern_auto_bans: vakaları listeler (users.view).
--   * admin_release_call_pattern_auto_ban: tek hesabı tekrar kullanıma açar;
--     yalnızca hesap hâlâ bu otomatik banın kendi gerekçesiyle askıdaysa
--     geri açar (users.manage).
--   * Hatalar arama akışını bozmaması için tetikleyici içinde yakalanır.
-- ---------------------------------------------------------------------------

create table if not exists public.call_pattern_auto_ban_cases (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null,
  callee_id uuid not null,
  call_count integer not null default 0,
  caller_age_minutes integer,
  first_call_at timestamptz,
  last_call_at timestamptz,
  reason text not null,
  status text not null default 'active' check (status in ('active', 'released')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  released_at timestamptz,
  released_by uuid,
  release_reason text
);

create unique index if not exists call_pattern_auto_ban_cases_active_pair_uidx
  on public.call_pattern_auto_ban_cases (caller_id, callee_id)
  where status = 'active';

create index if not exists call_pattern_auto_ban_cases_created_idx
  on public.call_pattern_auto_ban_cases (created_at desc);

create index if not exists call_pattern_auto_ban_cases_callee_idx
  on public.call_pattern_auto_ban_cases (callee_id, created_at desc);

create index if not exists call_pattern_auto_ban_cases_caller_idx
  on public.call_pattern_auto_ban_cases (caller_id, created_at desc);

create table if not exists public.call_pattern_auto_ban_accounts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.call_pattern_auto_ban_cases(id) on delete cascade,
  user_id uuid not null,
  username text,
  role text not null check (role in ('caller', 'callee')),
  status_before public.account_status not null default 'active',
  banned_at timestamptz not null default now(),
  released_at timestamptz,
  released_by uuid,
  release_reason text,
  unique (case_id, user_id)
);

create index if not exists call_pattern_auto_ban_accounts_case_idx
  on public.call_pattern_auto_ban_accounts (case_id, banned_at desc);

create index if not exists call_pattern_auto_ban_accounts_user_idx
  on public.call_pattern_auto_ban_accounts (user_id, banned_at desc);

alter table public.call_pattern_auto_ban_cases enable row level security;
alter table public.call_pattern_auto_ban_accounts enable row level security;
revoke all on table public.call_pattern_auto_ban_cases from public, anon, authenticated;
revoke all on table public.call_pattern_auto_ban_accounts from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Vaka + ban uygulayıcı (iç kullanım): vaka açar, hedefleri askıya alır,
-- denetim kaydı yazar ve yöneticilere bildirim gönderir.
-- ---------------------------------------------------------------------------
create or replace function public.call_pattern_auto_ban_apply(
  p_caller_id uuid,
  p_callee_id uuid,
  p_call_count integer,
  p_first_call_at timestamptz,
  p_last_call_at timestamptz,
  p_caller_age_minutes integer,
  p_ban_callee boolean,
  p_source text default 'trigger'
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_case_id uuid;
  v_reason constant text := 'Yeni hesap hiçbir etkinlik yapmadan aynı yayıncıyı 3 kez aradı (otomatik güvenlik banı).';
  v_caller_name text;
  v_callee_name text;
  v_caller_label text;
  v_callee_label text;
  v_targets uuid[];
  v_target uuid;
  v_role text;
  v_name text;
  v_before public.account_status;
  v_last_ban_id uuid;
  v_banned_ids uuid[] := '{}';
  v_banned_names text[] := '{}';
  v_notice jsonb;
  v_body_tr text;
  v_body_en text;
begin
  select p.username into v_caller_name from public.profiles p where p.id = p_caller_id;
  select p.username into v_callee_name from public.profiles p where p.id = p_callee_id;
  v_caller_label := '@' || coalesce(v_caller_name, left(p_caller_id::text, 8));
  v_callee_label := '@' || coalesce(v_callee_name, left(p_callee_id::text, 8));

  insert into public.call_pattern_auto_ban_cases (
    caller_id, callee_id, call_count, caller_age_minutes,
    first_call_at, last_call_at, reason
  )
  values (
    p_caller_id, p_callee_id, greatest(0, coalesce(p_call_count, 0)),
    p_caller_age_minutes, p_first_call_at, p_last_call_at, v_reason
  )
  returning id into v_case_id;

  v_targets := array[p_caller_id];
  if coalesce(p_ban_callee, false) then
    v_targets := array_append(v_targets, p_callee_id);
  end if;

  foreach v_target in array v_targets loop
    v_role := case when v_target = p_caller_id then 'caller' else 'callee' end;
    v_name := case when v_role = 'caller' then v_caller_name else v_callee_name end;

    select pp.status
      into v_before
      from public.profiles_private pp
     where pp.user_id = v_target
     for update;

    if not found or v_before not in ('active', 'restricted') then
      continue;
    end if;

    update public.profiles_private
       set status = 'suspended',
           suspended_until = null,
           suspension_reason = left(v_reason, 500)
     where user_id = v_target
       and status in ('active', 'restricted');

    if not found then
      continue;
    end if;

    update auth.users
       set banned_until = now() + interval '100 years',
           updated_at = now()
     where id = v_target;

    delete from auth.sessions where user_id = v_target;

    insert into public.call_pattern_auto_ban_accounts (
      case_id, user_id, username, role, status_before
    )
    values (
      v_case_id, v_target, v_name, v_role, v_before
    )
    returning id into v_last_ban_id;

    v_banned_ids := array_append(v_banned_ids, v_target);
    v_banned_names := array_append(
      v_banned_names,
      coalesce(v_name, left(v_target::text, 8))
    );

    begin
      v_notice := public.account_notify(v_target, 'banned', null, v_reason);
    exception when others then
      -- Kullanıcı bildirimi başarısız olsa da ban uygulanmış kalır.
      null;
    end;
  end loop;

  if coalesce(array_length(v_banned_ids, 1), 0) = 0 then
    delete from public.call_pattern_auto_ban_cases where id = v_case_id;
    return null;
  end if;

  insert into public.admin_audit_log (
    action, entity, entity_id, after_data, reason
  )
  values (
    'call_pattern_auto_banned',
    'call_pattern_auto_ban_cases',
    v_case_id::text,
    jsonb_build_object(
      'caller_id', p_caller_id,
      'caller_username', v_caller_name,
      'callee_id', p_callee_id,
      'callee_username', v_callee_name,
      'call_count', p_call_count,
      'caller_age_minutes', p_caller_age_minutes,
      'first_call_at', p_first_call_at,
      'last_call_at', p_last_call_at,
      'ban_callee', coalesce(p_ban_callee, false),
      'source', p_source,
      'user_ids', to_jsonb(v_banned_ids),
      'usernames', to_jsonb(v_banned_names)
    ),
    v_reason
  );

  v_body_tr := v_caller_label || ' (yeni hesap) ' || v_callee_label
    || ' hesabını ' || greatest(0, coalesce(p_call_count, 0))::text
    || ' kez aradı ve otomatik askıya alındı: '
    || array_to_string(v_banned_names, ', ')
    || '. İncelemek ve gerekirse tekrar açmak için Aynı Cihazdaki Hesaplar > Arama Kalıbı Banları.';
  v_body_en := v_caller_label || ' (new account) called ' || v_callee_label
    || ' ' || greatest(0, coalesce(p_call_count, 0))::text
    || ' times and was auto-suspended: '
    || array_to_string(v_banned_names, ', ')
    || '. Review and restore from Same Device Accounts > Call Pattern Bans.';

  begin
    perform public.notify_admins_queue_event(
      'call_pattern_auto_ban',
      'users.view',
      'Otomatik ban: yeni hesap aynı yayıncıyı 3 kez aradı',
      'Auto-ban: new account called the same broadcaster 3 times',
      v_body_tr,
      v_body_en,
      '/admin/device-accounts?tab=call-banned&case=' || v_case_id::text,
      'call_pattern_auto_ban_account',
      v_last_ban_id,
      p_caller_id,
      jsonb_build_object(
        'case_id', v_case_id,
        'caller_id', p_caller_id,
        'caller_username', v_caller_name,
        'callee_id', p_callee_id,
        'callee_username', v_callee_name,
        'call_count', p_call_count,
        'ban_callee', coalesce(p_ban_callee, false),
        'account_ids', to_jsonb(v_banned_ids),
        'usernames', to_jsonb(v_banned_names)
      )
    );
  exception when others then
    -- Yönetici bildirimi başarısız olsa da ban ve kayıt tamamdır.
    null;
  end;

  return v_case_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Değerlendirici (iç kullanım): kural koşullarını kontrol eder ve uygunsa
-- call_pattern_auto_ban_apply çağırır. Tetikleyici ve geriye dönük tarama
-- aynı fonksiyonu kullanır.
-- ---------------------------------------------------------------------------
create or replace function public.call_pattern_auto_ban_evaluate(
  p_caller_id uuid,
  p_callee_id uuid,
  p_at timestamptz default now(),
  p_source text default 'trigger'
)
returns uuid
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_ref_time timestamptz := coalesce(p_at, now());
  v_caller_created timestamptz;
  v_age interval;
  v_call_count integer;
  v_first_call_at timestamptz;
  v_last_call_at timestamptz;
  v_other_callees integer;
  v_protected boolean;
  v_prior_callers integer;
  v_callee_released_by_admin boolean := false;
  v_ban_callee boolean := false;
begin
  if p_caller_id is null or p_callee_id is null or p_caller_id = p_callee_id then
    return null;
  end if;

  -- Aynı çift için daha önce vaka açıldıysa (aktif ya da yönetici kapatmış)
  -- tekrar otomatik ban uygulanmaz.
  if exists (
    select 1
      from public.call_pattern_auto_ban_cases c
     where c.caller_id = p_caller_id
       and c.callee_id = p_callee_id
  ) then
    update public.call_pattern_auto_ban_cases c
       set updated_at = now()
     where c.caller_id = p_caller_id
       and c.callee_id = p_callee_id
       and c.status = 'active';
    return null;
  end if;

  -- Yalnızca yeni hesap: ilk 24 saat.
  select u.created_at into v_caller_created
    from auth.users u
   where u.id = p_caller_id;
  if v_caller_created is null then
    return null;
  end if;
  v_age := v_ref_time - v_caller_created;
  if v_age < interval '0' or v_age > interval '24 hours' then
    return null;
  end if;

  -- Yönetici / resmi hesap / kurucu e-posta korumalı.
  select exists (
    select 1
      from (values (p_caller_id), (p_callee_id)) as x(uid)
      left join public.admin_members am on am.user_id = x.uid
      left join public.official_accounts oa on oa.user_id = x.uid
      left join auth.users u on u.id = x.uid
     where am.user_id is not null
        or oa.user_id is not null
        or lower(coalesce(u.email, '')) like '%@litxtech.com'
  ) into v_protected;
  if v_protected then
    return null;
  end if;

  -- Aynı kişiye 3+ arama, hepsi 30 dakika içinde.
  select count(*), min(c.created_at), max(c.created_at)
    into v_call_count, v_first_call_at, v_last_call_at
    from public.calls c
   where c.caller_id = p_caller_id
     and c.callee_id = p_callee_id
     and c.created_at <= v_ref_time;

  if v_call_count < 3 then
    return null;
  end if;
  if v_last_call_at - v_first_call_at > interval '30 minutes' then
    return null;
  end if;

  -- "Hiçbir şeye basmadan": başka hiç kimseyi aramamış olmalı.
  select count(*)
    into v_other_callees
    from public.calls c
   where c.caller_id = p_caller_id
     and c.callee_id <> p_callee_id
     and c.created_at <= v_ref_time;
  if v_other_callees > 0 then
    return null;
  end if;

  -- Yayıncı banı: aynı kalıpla son 48 saatte kaç farklı yeni hesap bu yayıncıyı
  -- aradı? Bu vaka 3. farklı hesap olduğunda yayıncı da askıya alınır.
  -- Yöneticinin elle açtığı yayıncı otomatik banlanmaz.
  select exists (
    select 1
      from public.call_pattern_auto_ban_accounts a
      join public.call_pattern_auto_ban_cases c on c.id = a.case_id
     where c.callee_id = p_callee_id
       and a.role = 'callee'
       and a.released_at is not null
  ) into v_callee_released_by_admin;

  if v_callee_released_by_admin then
    v_ban_callee := false;
  else
    select count(distinct c.caller_id)
      into v_prior_callers
      from public.call_pattern_auto_ban_cases c
     where c.callee_id = p_callee_id
       and c.caller_id <> p_caller_id
       and c.created_at > now() - interval '48 hours'
       and not exists (
         select 1
           from public.call_pattern_auto_ban_accounts a
          where a.case_id = c.id
            and a.role = 'callee'
            and a.released_at is not null
       );
    v_ban_callee := (v_prior_callers >= 2);
  end if;

  return public.call_pattern_auto_ban_apply(
    p_caller_id,
    p_callee_id,
    v_call_count,
    v_first_call_at,
    v_last_call_at,
    greatest(1, floor(extract(epoch from v_age) / 60.0)::int),
    v_ban_callee,
    p_source
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Trigger: her arama denemesi (public.calls insert) sonrası kural kontrolü.
-- Hatalar arama akışını bozmaması için dışarıda yakalanır.
-- ---------------------------------------------------------------------------
create or replace function public.call_pattern_auto_ban_on_call()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  begin
    perform public.call_pattern_auto_ban_evaluate(
      new.caller_id,
      new.callee_id,
      coalesce(new.created_at, now()),
      'trigger'
    );
  exception when others then
    raise warning 'call_pattern_auto_ban_on_call failed: %', sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists call_pattern_auto_ban_on_call on public.calls;
create trigger call_pattern_auto_ban_on_call
  after insert on public.calls
  for each row
  execute function public.call_pattern_auto_ban_on_call();

-- ---------------------------------------------------------------------------
-- Admin listeleme RPC'i
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_call_pattern_auto_bans(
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
  from public.call_pattern_auto_ban_cases c
  left join public.call_pattern_auto_ban_accounts a on a.case_id = c.id;

  with filtered_cases as (
    select c.*
    from public.call_pattern_auto_ban_cases c
    where (v_status is null or c.status = v_status)
      and (
        v_search is null
        or c.id::text ilike v_like
        or c.caller_id::text ilike v_like
        or c.callee_id::text ilike v_like
        or exists (
          select 1
          from public.call_pattern_auto_ban_accounts a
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
        or exists (
          select 1
          from public.profiles px
          where px.id in (c.caller_id, c.callee_id)
            and px.username ilike v_like
        )
      )
  )
  select count(*) into v_total from filtered_cases;

  with filtered_cases as (
    select c.*
    from public.call_pattern_auto_ban_cases c
    where (v_status is null or c.status = v_status)
      and (
        v_search is null
        or c.id::text ilike v_like
        or c.caller_id::text ilike v_like
        or c.callee_id::text ilike v_like
        or exists (
          select 1
          from public.call_pattern_auto_ban_accounts a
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
        or exists (
          select 1
          from public.profiles px
          where px.id in (c.caller_id, c.callee_id)
            and px.username ilike v_like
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
        'caller_id', pg.caller_id,
        'callee_id', pg.callee_id,
        'call_count', pg.call_count,
        'caller_age_minutes', pg.caller_age_minutes,
        'first_call_at', pg.first_call_at,
        'last_call_at', pg.last_call_at,
        'reason', pg.reason,
        'status', pg.status,
        'created_at', pg.created_at,
        'updated_at', pg.updated_at,
        'released_at', pg.released_at,
        'release_reason', pg.release_reason,
        'released_by_username', rbp.username,
        'caller', (
          select jsonb_build_object(
            'user_id', p.id,
            'username', p.username,
            'first_name', p.first_name,
            'last_name', p.last_name,
            'email', case when v_email_ok then u.email else null end,
            'country_code', p.country_code,
            'avatar_url', p.avatar_url,
            'gender', p.gender,
            'created_at', u.created_at,
            'status', pp.status,
            'admin_role', am.role,
            'kyc_status', kv.status,
            'age_status', av.status
          )
          from public.profiles p
          left join auth.users u on u.id = p.id
          left join public.profiles_private pp on pp.user_id = p.id
          left join public.admin_members am on am.user_id = p.id
          left join public.age_verifications av on av.user_id = p.id
          left join public.kyc_verifications kv on kv.user_id = p.id
          where p.id = pg.caller_id
        ),
        'callee', (
          select jsonb_build_object(
            'user_id', p.id,
            'username', p.username,
            'first_name', p.first_name,
            'last_name', p.last_name,
            'email', case when v_email_ok then u.email else null end,
            'country_code', p.country_code,
            'avatar_url', p.avatar_url,
            'gender', p.gender,
            'created_at', u.created_at,
            'status', pp.status,
            'admin_role', am.role,
            'kyc_status', kv.status,
            'age_status', av.status
          )
          from public.profiles p
          left join auth.users u on u.id = p.id
          left join public.profiles_private pp on pp.user_id = p.id
          left join public.admin_members am on am.user_id = p.id
          left join public.age_verifications av on av.user_id = p.id
          left join public.kyc_verifications kv on kv.user_id = p.id
          where p.id = pg.callee_id
        ),
        'accounts', (
          select coalesce(jsonb_agg(account_json order by banned_at asc, username), '[]'::jsonb)
          from (
            select
              jsonb_build_object(
                'id', a.id,
                'user_id', a.user_id,
                'username', coalesce(a.username, p.username),
                'role', a.role,
                'first_name', p.first_name,
                'last_name', p.last_name,
                'email', case when v_email_ok then u.email else null end,
                'country_code', p.country_code,
                'avatar_url', p.avatar_url,
                'created_at', p.created_at,
                'status', pp.status,
                'status_before', a.status_before,
                'profile_role', pp.role,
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
            from public.call_pattern_auto_ban_accounts a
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

revoke all on function public.admin_list_call_pattern_auto_bans(text, text, integer, integer) from public;
grant execute on function public.admin_list_call_pattern_auto_bans(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin tekrar açma RPC'i
-- ---------------------------------------------------------------------------
create or replace function public.admin_release_call_pattern_auto_ban(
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

  select a.id, a.case_id, a.user_id, a.role, a.status_before, a.released_at,
         c.caller_id, c.callee_id, c.status as case_status, c.reason as case_reason
    into v_rec
    from public.call_pattern_auto_ban_accounts a
    join public.call_pattern_auto_ban_cases c on c.id = a.case_id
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

  update public.call_pattern_auto_ban_accounts
     set released_at = now(),
         released_by = v_uid,
         release_reason = v_log_reason
   where id = p_account_id;

  if not exists (
    select 1
    from public.call_pattern_auto_ban_accounts
    where case_id = v_rec.case_id
      and released_at is null
  ) then
    update public.call_pattern_auto_ban_cases
       set status = 'released',
           released_at = now(),
           released_by = v_uid,
           release_reason = v_log_reason,
           updated_at = now()
     where id = v_rec.case_id;
    v_case_released := true;
  else
    update public.call_pattern_auto_ban_cases
       set updated_at = now()
     where id = v_rec.case_id;
  end if;

  perform public.admin_log(
    'call_pattern_auto_ban_released',
    'call_pattern_auto_ban_accounts',
    p_account_id::text,
    jsonb_build_object(
      'user_id', v_rec.user_id,
      'role', v_rec.role,
      'status', v_before::text,
      'suspension_reason', v_susp_reason,
      'case_id', v_rec.case_id
    ),
    jsonb_build_object(
      'restored', v_restored,
      'status', case when v_restored then v_restore::text else v_before::text end,
      'case_released', v_case_released,
      'caller_id', v_rec.caller_id,
      'callee_id', v_rec.callee_id
    ),
    v_log_reason
  );

  return jsonb_build_object(
    'account_id', p_account_id,
    'user_id', v_rec.user_id,
    'role', v_rec.role,
    'restored', v_restored,
    'status', case when v_restored then v_restore::text else v_before::text end,
    'case_released', v_case_released
  );
end;
$$;

revoke all on function public.admin_release_call_pattern_auto_ban(uuid, text) from public;
grant execute on function public.admin_release_call_pattern_auto_ban(uuid, text) to authenticated;

-- İç fonksiyonlar yalnızca sunucu tarafında (SECURITY DEFINER tetikleyici / RPC) çalışır.
revoke all on function public.call_pattern_auto_ban_apply(uuid, uuid, integer, timestamptz, timestamptz, integer, boolean, text) from public;
revoke all on function public.call_pattern_auto_ban_evaluate(uuid, uuid, timestamptz, text) from public;
revoke all on function public.call_pattern_auto_ban_on_call() from public;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270602000000', 'call_pattern_auto_ban')
on conflict (version) do nothing;

commit;
