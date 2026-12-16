-- ---------------------------------------------------------------------------
-- Yönetici kalıcı kullanıcı silme arşivi
--
-- Süper admin bir kullanıcıyı sildiğinde:
--   * kimlik, profil, e-posta, içerik, cihazlar, KYC, cüzdan bakiyeleri ve medya
--     canlı sistemden kaldırılır,
--   * karşı tarafın sohbet/çağrı/hediye kayıtları korunur (kullanıcı anonim
--     kabuk olarak kalır; bu kabuk panelde görünmez),
--   * silinen veriler yalnızca bu arşiv tablosunda ve özel R2 arşivinde tutulur,
--   * süper admin geri yükleyebilir veya kalıcı olarak temizleyebilir.
--
-- Arşiv yalnızca RPC'lerle, yalnızca süper admin tarafından okunur. Tablolarda
-- RLS açıktır ve doğrudan erişim tamamen geri alınmıştır.
-- ---------------------------------------------------------------------------

begin;

create table if not exists public.admin_deleted_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete restrict,
  deleted_by uuid not null,
  deleted_by_username text,
  reason text not null check (char_length(reason) between 3 and 500),
  email text,
  username text,
  display_name text,
  avatar_url text,
  snapshot jsonb not null,
  row_counts jsonb not null default '{}'::jsonb,
  media_status text not null default 'pending'
    check (media_status in ('pending', 'ready', 'failed')),
  media_error text,
  restore_status text not null default 'none'
    check (restore_status in ('none', 'restoring', 'restore_failed')),
  restored_at timestamptz,
  purging_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_deleted_users_created_idx
  on public.admin_deleted_users (created_at desc);

alter table public.admin_deleted_users enable row level security;
revoke all on public.admin_deleted_users from public, anon, authenticated;

create table if not exists public.admin_deleted_media_jobs (
  id bigint generated always as identity primary key,
  archive_id uuid not null references public.admin_deleted_users (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  direction text not null check (direction in ('archive', 'restore', 'purge')),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'done', 'failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_deleted_media_jobs_due_idx
  on public.admin_deleted_media_jobs (status, next_attempt_at);

alter table public.admin_deleted_media_jobs enable row level security;
revoke all on public.admin_deleted_media_jobs from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1) Anlık görüntü
-- ---------------------------------------------------------------------------

-- Kişisel satırları silmeden önce JSONB olarak saklar. Finansal defterler
-- arşivde ham olarak tutulmaz; cüzdan bakiyeleri ve ödeme yöntemleri saklanır.
-- (Finansal geçmişin canlı kopyası silinir; geri yükleme bakiyeyi geri getirir.)
create or replace function public.admin_deleted_snapshot_user(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_tables jsonb := '{}'::jsonb;
  v_counts jsonb := '{}'::jsonb;
  v_auth jsonb;
  v_idents jsonb := '[]'::jsonb;
  v_profile jsonb;
  v_email text;
  v_username text;
  v_display text;
  v_avatar text;
  v_fin jsonb := '{}'::jsonb;
  v_tbl record;
  v_spec record;
  v_rows jsonb;
  v_exclude text[] := array[
    'profiles', 'payments', 'coin_ledger', 'call_charges', 'earnings_ledger',
    'commission_ledger', 'earnings_releases', 'withdrawal_events',
    'withdrawal_requests', 'payout_methods', 'earnings_wallets', 'coin_wallets',
    'payment_events', 'payment_refunds', 'coin_lot_allocations',
    'earnings_clawbacks', 'task_rewards', 'task_submissions',
    'task_submission_evidence', 'task_reviews', 'task_reward_ledger',
    'task_referral_attributions', 'finance_audit_log', 'admin_audit_log',
    'admin_members', 'admin_member_permissions', 'admin_deleted_users',
    'admin_deleted_media_jobs', 'account_deletions', 'media_purge_queue',
    'official_accounts', 'official_message_log', 'push_queue'
  ];
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  select to_jsonb(p), p.username,
         nullif(trim(concat_ws(' ', p.first_name, p.last_name)), ''),
         p.avatar_url
    into v_profile, v_username, v_display, v_avatar
    from public.profiles p
   where p.id = p_uid;

  select to_jsonb(u), u.email
    into v_auth, v_email
    from auth.users u
   where u.id = p_uid;

  select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at), '[]'::jsonb)
    into v_idents
    from auth.identities i
   where i.user_id = p_uid;

  if v_profile is not null then
    v_tables := v_tables || jsonb_build_object('profiles', jsonb_build_array(v_profile));
    v_counts := v_counts || jsonb_build_object('profiles', 1);
  end if;

  -- user_id sütunu taşıyan kişisel tablolar (şema büyüdükçe otomatik kapsanır).
  for v_tbl in
    select c.relname::text as relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'r'
       and c.relname <> all (v_exclude)
       and exists (
         select 1
           from pg_attribute a
          where a.attrelid = c.oid
            and a.attname = 'user_id'
            and a.attnum > 0
            and not a.attisdropped
       )
     order by c.relname
  loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb)
         from public.%I t
        where t.user_id = $1',
      v_tbl.relname
    )
    into v_rows
    using p_uid;

    if v_rows is distinct from '[]'::jsonb then
      v_tables := v_tables || jsonb_build_object(v_tbl.relname, v_rows);
      v_counts := v_counts || jsonb_build_object(v_tbl.relname, jsonb_array_length(v_rows));
    end if;
  end loop;

  -- user_id yerine taraf sütunları kullanan kişisel/sosyal tablolar.
  for v_spec in
    select *
      from (values
        ('friendships', 't.requester_id = $1 or t.addressee_id = $1'),
        ('blocks', 't.blocker_id = $1 or t.blocked_id = $1'),
        ('profile_views', 't.viewer_id = $1'),
        ('feed_post_views', 't.viewer_id = $1'),
        ('invites', 't.inviter_id = $1 or t.invitee_id = $1'),
        ('reports', 't.reporter_id = $1 or t.reported_user_id = $1'),
        ('support_ticket_messages', 't.author_id = $1')
      ) as s(tbl, predicate)
  loop
    continue when to_regclass(format('public.%I', v_spec.tbl)) is null;

    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb)
         from public.%I t
        where %s',
      v_spec.tbl, v_spec.predicate
    )
    into v_rows
    using p_uid;

    if v_rows is distinct from '[]'::jsonb then
      v_tables := v_tables || jsonb_build_object(v_spec.tbl, v_rows);
      v_counts := v_counts || jsonb_build_object(v_spec.tbl, jsonb_array_length(v_rows));
    end if;
  end loop;

  select jsonb_build_object(
    'coin_wallet',
      (select to_jsonb(w) from public.coin_wallets w where w.user_id = p_uid),
    'earnings_wallet',
      (select to_jsonb(w) from public.earnings_wallets w where w.user_id = p_uid),
    'payout_methods',
      coalesce((
        select jsonb_agg(to_jsonb(pm) order by pm.created_at)
          from public.payout_methods pm
         where pm.user_id = p_uid
      ), '[]'::jsonb)
  )
  into v_fin;

  return jsonb_build_object(
    'version', 1,
    'user_id', p_uid,
    'email', v_email,
    'username', v_username,
    'display_name', v_display,
    'avatar_url', v_avatar,
    'auth_user', v_auth,
    'identities', v_idents,
    'tables', v_tables,
    'counts', v_counts,
    'financial', v_fin,
    'captured_at', now()
  );
end;
$$;

revoke all on function public.admin_deleted_snapshot_user(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Task/refund bağımlılıklarını temizle
-- ---------------------------------------------------------------------------

-- Yeni görev kazanç şeması ve iade/clawback tabloları mevcut mali silme
-- fonksiyonundan önce temizlenmelidir; aksi halde restrict FK'lar engeller.
create or replace function public.admin_deleted_cleanup_extensions(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tasks integer := 0;
begin
  perform set_config('app.erasure', 'on', true);

  -- Canlı şema her ortamda aynı değil: refund/clawback veya görev tabloları
  -- uygulanmamış olabilir. Var olmayan tabloya dokunmak tüm silmeyi 42P01 ile
  -- iptal ettiği için her blok to_regclass ile korunur.
  if to_regclass('public.task_submissions') is not null then
    if to_regclass('public.task_reward_ledger') is not null then
      delete from public.task_reward_ledger trl
       where trl.user_id = p_uid
          or trl.submission_id in (
            select s.id from public.task_submissions s where s.user_id = p_uid
          );
    end if;

    if to_regclass('public.task_reviews') is not null then
      delete from public.task_reviews tr
       where tr.submission_id in (
         select s.id from public.task_submissions s where s.user_id = p_uid
       )
       or tr.reviewer_id = p_uid;
    end if;

    if to_regclass('public.task_submission_evidence') is not null then
      delete from public.task_submission_evidence ev
       where ev.user_id = p_uid
          or ev.submission_id in (
            select s.id from public.task_submissions s where s.user_id = p_uid
          );
    end if;

    delete from public.task_submissions s where s.user_id = p_uid;
    get diagnostics v_tasks = row_count;
  end if;

  if to_regclass('public.coin_lot_allocations') is not null then
    delete from public.coin_lot_allocations a where a.caller_id = p_uid;
  end if;

  if to_regclass('public.earnings_clawbacks') is not null then
    delete from public.earnings_clawbacks c
     where c.caller_id = p_uid or c.earner_id = p_uid;
  end if;

  perform set_config('app.erasure', 'off', true);

  return jsonb_build_object('task_submissions_deleted', v_tasks);
end;
$$;

revoke all on function public.admin_deleted_cleanup_extensions(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Kalan kişisel user_id satırlarını sırayla sil
-- ---------------------------------------------------------------------------

create or replace function public.admin_deleted_delete_remaining(p_uid uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tbl record;
  v_pass integer;
  v_pending boolean;
  v_deleted integer := 0;
  v_rows integer;
  v_exclude text[] := array[
    'profiles', 'payments', 'coin_ledger', 'call_charges', 'earnings_ledger',
    'commission_ledger', 'earnings_releases', 'withdrawal_events',
    'withdrawal_requests', 'payout_methods', 'earnings_wallets', 'coin_wallets',
    'payment_events', 'payment_refunds', 'coin_lot_allocations',
    'earnings_clawbacks', 'task_rewards', 'task_submissions',
    'task_submission_evidence', 'task_reviews', 'task_reward_ledger',
    'task_referral_attributions', 'finance_audit_log', 'admin_audit_log',
    'admin_members', 'admin_member_permissions', 'admin_deleted_users',
    'admin_deleted_media_jobs', 'account_deletions', 'media_purge_queue',
    'official_accounts', 'official_message_log', 'push_queue'
  ];
begin
  -- FK sırası şemaya göre değişebilir: birkaç turda yeniden denenir.
  for v_pass in 1..5 loop
    v_pending := false;

    for v_tbl in
      select c.relname::text as relname
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relkind = 'r'
         and c.relname <> all (v_exclude)
         and exists (
           select 1
             from pg_attribute a
            where a.attrelid = c.oid
              and a.attname = 'user_id'
              and a.attnum > 0
              and not a.attisdropped
         )
       order by c.relname
    loop
      begin
        execute format('delete from public.%I where user_id = $1', v_tbl.relname)
        using p_uid;
        get diagnostics v_rows = row_count;
        v_deleted := v_deleted + v_rows;
      exception when others then
        -- Bağımlı satır henüz silinmemiş olabilir; sonraki turda tekrar dene.
        v_pending := true;
      end;
    end loop;

    exit when not v_pending;
  end loop;

  return v_deleted;
end;
$$;

revoke all on function public.admin_deleted_delete_remaining(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Geri yükleme yardımcıları
-- ---------------------------------------------------------------------------

create or replace function public.admin_deleted_restore_rows(p_uid uuid, p_tables jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text;
  v_cols text;
  v_defs text;
  v_pass integer;
  v_pending text[] := '{}';
  v_failures jsonb := '{}'::jsonb;
  v_keys text[];
  v_err text;
begin
  if p_tables is null or jsonb_typeof(p_tables) <> 'object' then
    return '{}'::jsonb;
  end if;

  -- Profil ayrı güncellenir. Görev ilerleme/şüphe satırları silinen görev
  -- başvurularına bağlı olduğundan geri yüklenmez (arşivde saklanır).
  select coalesce(array_agg(k order by k), '{}'::text[])
    into v_keys
    from jsonb_object_keys(p_tables) as k
   where k <> 'profiles'
     and k not in ('task_user_progress', 'task_fraud_flags');

  for v_pass in 1..6 loop
    if v_pass = 1 then
      v_pending := v_keys;
    end if;
    exit when coalesce(array_length(v_pending, 1), 0) = 0;

    foreach v_key in array v_pending loop
      if to_regclass(format('public.%I', v_key)) is null then
        v_pending := array_remove(v_pending, v_key);
        continue;
      end if;

      select
        string_agg(quote_ident(a.attname), ', ' order by a.attnum),
        string_agg(
          quote_ident(a.attname) || ' ' || format_type(a.atttypid, a.atttypmod),
          ', ' order by a.attnum
        )
        into v_cols, v_defs
        from pg_attribute a
       where a.attrelid = format('public.%I', v_key)::regclass
         and a.attnum > 0
         and not a.attisdropped
         and a.attgenerated = ''
         and coalesce(a.attidentity, '') = '';

      if v_cols is null then
        v_pending := array_remove(v_pending, v_key);
        continue;
      end if;

      begin
        execute format(
          'insert into public.%I (%s)
           select %s
             from jsonb_to_recordset($1) as x(%s)
           on conflict do nothing',
          v_key, v_cols, v_cols, v_defs
        )
        using p_tables -> v_key;

        v_pending := array_remove(v_pending, v_key);
        v_failures := v_failures - v_key;
      exception when others then
        v_err := sqlerrm;
        v_failures := v_failures || jsonb_build_object(v_key, v_err);
      end;
    end loop;
  end loop;

  return v_failures;
end;
$$;

revoke all on function public.admin_deleted_restore_rows(uuid, jsonb) from public, anon, authenticated;

create or replace function public.admin_deleted_restore_profile(p_uid uuid, p_profile jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_set text;
  v_defs text;
  v_username text;
  v_suffix text;
begin
  if p_profile is null or jsonb_typeof(p_profile) <> 'array'
     or jsonb_array_length(p_profile) = 0 then
    return;
  end if;

  v_username := p_profile -> 0 ->> 'username';
  if v_username is not null and exists (
    select 1 from public.profiles
     where id <> p_uid and lower(username) = lower(v_username)
  ) then
    v_suffix := left(replace(p_uid::text, '-', ''), 4);
    p_profile := jsonb_set(
      p_profile,
      '{0,username}',
      to_jsonb(v_username || '_' || v_suffix),
      false
    );
  end if;

  select
    string_agg(format('%I = x.%I', a.attname, a.attname), ', ' order by a.attnum),
    string_agg(
      quote_ident(a.attname) || ' ' || format_type(a.atttypid, a.atttypmod),
      ', ' order by a.attnum
    )
    into v_set, v_defs
    from pg_attribute a
   where a.attrelid = 'public.profiles'::regclass
     and a.attnum > 0
     and not a.attisdropped
     and a.attgenerated = ''
     and a.attname <> 'id';

  if v_set is null then
    return;
  end if;

  execute format(
    'update public.profiles p
        set %s
       from jsonb_to_record($1) as x(%s)
      where p.id = $2',
    v_set, v_defs
  )
  using p_profile -> 0, p_uid;
end;
$$;

revoke all on function public.admin_deleted_restore_profile(uuid, jsonb) from public, anon, authenticated;

create or replace function public.admin_deleted_restore_auth(p_uid uuid, p_snapshot jsonb)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_auth jsonb := p_snapshot -> 'auth_user';
  v_email text := nullif(p_snapshot ->> 'email', '');
  v_ident jsonb;
  v_ident_rows jsonb := coalesce(p_snapshot -> 'identities', '[]'::jsonb);
  v_updated integer;
begin
  if v_auth is null or jsonb_typeof(v_auth) <> 'object' then
    raise exception 'archive_snapshot_invalid';
  end if;

  if v_email is not null and exists (
    select 1 from auth.users
     where id <> p_uid and lower(email) = lower(v_email)
  ) then
    raise exception 'email_taken';
  end if;

  update auth.users
     set email = v_email,
         phone = nullif(v_auth ->> 'phone', ''),
         encrypted_password = coalesce(v_auth ->> 'encrypted_password', ''),
         email_confirmed_at = (v_auth ->> 'email_confirmed_at')::timestamptz,
         phone_confirmed_at = (v_auth ->> 'phone_confirmed_at')::timestamptz,
         last_sign_in_at = (v_auth ->> 'last_sign_in_at')::timestamptz,
         raw_user_meta_data = coalesce(v_auth -> 'raw_user_meta_data', '{}'::jsonb),
         raw_app_meta_data = coalesce(v_auth -> 'raw_app_meta_data', '{}'::jsonb),
         is_sso_user = coalesce((v_auth ->> 'is_sso_user')::boolean, false),
         banned_until = null,
         deleted_at = null,
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_confirm_status = 0,
         phone_change = '',
         phone_change_token = '',
         recovery_token = '',
         confirmation_token = '',
         reauthentication_token = '',
         updated_at = now()
   where id = p_uid;

  for v_ident in select * from jsonb_array_elements(v_ident_rows)
  loop
    update auth.identities
       set provider_id = v_ident ->> 'provider_id',
           identity_data = coalesce(v_ident -> 'identity_data', '{}'::jsonb),
           last_sign_in_at = (v_ident ->> 'last_sign_in_at')::timestamptz,
           updated_at = now()
     where id = (v_ident ->> 'id')::uuid
       and user_id = p_uid;

    get diagnostics v_updated = row_count;
    if v_updated = 0 then
      insert into auth.identities (
        id, user_id, provider_id, provider, identity_data,
        last_sign_in_at, created_at, updated_at
      )
      values (
        (v_ident ->> 'id')::uuid,
        p_uid,
        v_ident ->> 'provider_id',
        coalesce(v_ident ->> 'provider', 'email'),
        coalesce(v_ident -> 'identity_data', '{}'::jsonb),
        (v_ident ->> 'last_sign_in_at')::timestamptz,
        coalesce((v_ident ->> 'created_at')::timestamptz, now()),
        now()
      );
    end if;
  end loop;
end;
$$;

revoke all on function public.admin_deleted_restore_auth(uuid, jsonb) from public, anon, authenticated;

create or replace function public.admin_deleted_restore_wallets(p_uid uuid, p_fin jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_coin jsonb := p_fin -> 'coin_wallet';
  v_earn jsonb := p_fin -> 'earnings_wallet';
begin
  if v_coin is not null and jsonb_typeof(v_coin) = 'object' then
    insert into public.coin_wallets (
      user_id, purchased_coins, bonus_coins, spent_coins, updated_at
    )
    values (
      p_uid,
      coalesce((v_coin ->> 'purchased_coins')::bigint, 0),
      coalesce((v_coin ->> 'bonus_coins')::bigint, 0),
      coalesce((v_coin ->> 'spent_coins')::bigint, 0),
      now()
    )
    on conflict (user_id) do update
      set purchased_coins = excluded.purchased_coins,
          bonus_coins = excluded.bonus_coins,
          spent_coins = excluded.spent_coins,
          updated_at = now();
  end if;

  if v_earn is not null and jsonb_typeof(v_earn) = 'object' then
    insert into public.earnings_wallets (
      user_id, currency, pending_minor, available_minor, withdrawn_minor, updated_at
    )
    values (
      p_uid,
      coalesce(nullif(v_earn ->> 'currency', ''), 'USD'),
      coalesce((v_earn ->> 'pending_minor')::bigint, 0),
      coalesce((v_earn ->> 'available_minor')::bigint, 0),
      coalesce((v_earn ->> 'withdrawn_minor')::bigint, 0),
      now()
    )
    on conflict (user_id) do update
      set pending_minor = excluded.pending_minor,
          available_minor = excluded.available_minor,
          withdrawn_minor = excluded.withdrawn_minor,
          updated_at = now();
  end if;

  if p_fin -> 'payout_methods' is not null
     and jsonb_typeof(p_fin -> 'payout_methods') = 'array' then
    perform public.admin_deleted_restore_rows(
      p_uid,
      jsonb_build_object('payout_methods', p_fin -> 'payout_methods')
    );
  end if;
end;
$$;

revoke all on function public.admin_deleted_restore_wallets(uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Süper admin kontrolü
-- ---------------------------------------------------------------------------

create or replace function public.admin_deleted_require_super()
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('users.manage');
  if public.admin_current_role() is distinct from 'super_admin' then
    raise exception 'super_admin_required' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.admin_deleted_require_super() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6) Kalıcı silme
-- ---------------------------------------------------------------------------

create or replace function public.admin_hard_delete_user(
  p_user_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, storage, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := btrim(coalesce(p_reason, ''));
  v_snapshot jsonb;
  v_archive_id uuid;
  v_deleter text;
  v_personal jsonb;
  v_financial jsonb;
  v_remaining integer;
  v_email text;
  v_constraint text;
begin
  perform public.admin_deleted_require_super();

  if p_user_id is null then
    raise exception 'invalid_user';
  end if;
  if char_length(v_reason) < 10 then
    raise exception 'delete_reason_too_short';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_delete_self';
  end if;

  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  if exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) then
    raise exception 'user_is_admin';
  end if;

  if exists (
    select 1 from public.official_accounts where user_id = p_user_id
  ) then
    raise exception 'user_is_official';
  end if;

  if exists (
    select 1 from public.agencies where owner_user_id = p_user_id
  ) then
    raise exception 'agency_owner';
  end if;

  if exists (
    select 1 from public.withdrawal_requests
     where user_id = p_user_id
       and status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'pending_withdrawals';
  end if;

  if exists (
    select 1 from public.admin_deleted_users where user_id = p_user_id
  ) then
    raise exception 'deletion_in_progress';
  end if;

  v_snapshot := public.admin_deleted_snapshot_user(p_user_id);
  v_email := v_snapshot ->> 'email';

  select username into v_deleter from public.profiles where id = v_uid;

  -- Kişisel veri ve içerik; profil satırı anonim kabuk olarak kalır.
  v_personal := public.erase_personal_data(p_user_id, 'admin');

  -- Task/refund zinciri mali silmeden önce temizlenir.
  perform public.admin_deleted_cleanup_extensions(p_user_id);
  v_financial := public.erase_financial_records(p_user_id);

  -- erase_personal_data medya silme kuyruğu açar; arşiv işçisi devralacağı
  -- için bu satırlar aynı işlemde iptal edilir.
  delete from public.media_purge_queue where user_id = p_user_id;
  delete from public.account_deletions where user_id = p_user_id;

  -- Kalan kişisel user_id satırları (şema ilerledikçe otomatik).
  v_remaining := public.admin_deleted_delete_remaining(p_user_id);

  insert into public.admin_deleted_users (
    user_id, deleted_by, deleted_by_username, reason, email, username,
    display_name, avatar_url, snapshot, row_counts, media_status
  )
  values (
    p_user_id, v_uid, v_deleter, left(v_reason, 500), v_email,
    v_snapshot ->> 'username',
    v_snapshot ->> 'display_name',
    v_snapshot ->> 'avatar_url',
    v_snapshot,
    coalesce(v_snapshot -> 'counts', '{}'::jsonb),
    'pending'
  )
  returning id into v_archive_id;

  insert into public.admin_deleted_media_jobs (archive_id, user_id, direction)
  values (v_archive_id, p_user_id, 'archive');

  perform public.admin_log(
    'admin_hard_delete_user',
    'user',
    p_user_id::text,
    null,
    jsonb_build_object(
      'archive_id', v_archive_id,
      'email', v_email,
      'username', v_snapshot ->> 'username',
      'personal', v_personal,
      'financial', v_financial,
      'remaining_rows_deleted', v_remaining
    ),
    left(v_reason, 500)
  );

  return jsonb_build_object(
    'archive_id', v_archive_id,
    'personal', v_personal,
    'financial', v_financial,
    'remaining_rows_deleted', v_remaining
  );
exception
  when foreign_key_violation then
    get stacked diagnostics v_constraint = constraint_name;
    raise exception 'delete_conflict:%', coalesce(v_constraint, 'unknown')
      using errcode = 'P0001';
end;
$$;

revoke all on function public.admin_hard_delete_user(uuid, text) from public, anon;
grant execute on function public.admin_hard_delete_user(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Geri yükleme
-- ---------------------------------------------------------------------------

create or replace function public.admin_restore_deleted_user(
  p_archive_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, storage, pg_temp
as $$
declare
  v_archive public.admin_deleted_users;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_failures jsonb;
  v_username text;
begin
  perform public.admin_deleted_require_super();

  if p_archive_id is null then
    raise exception 'archive_not_found';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select * into v_archive
    from public.admin_deleted_users
   where id = p_archive_id
   for update;

  if not found then
    raise exception 'archive_not_found';
  end if;
  if v_archive.restore_status = 'restoring' then
    raise exception 'restore_in_progress';
  end if;
  if v_archive.media_status <> 'ready' then
    raise exception 'archive_not_ready';
  end if;

  -- Kimlik ve e-posta (çakışma varsa işlem geri alınır).
  perform public.admin_deleted_restore_auth(v_archive.user_id, v_archive.snapshot);

  -- Profil: anonim kabuk üzerine orijinal alanlar yazılır.
  perform public.admin_deleted_restore_profile(
    v_archive.user_id, v_archive.snapshot -> 'tables' -> 'profiles'
  );

  v_failures := public.admin_deleted_restore_rows(
    v_archive.user_id, v_archive.snapshot -> 'tables'
  );

  perform public.admin_deleted_restore_wallets(
    v_archive.user_id, v_archive.snapshot -> 'financial'
  );

  update public.admin_deleted_users
     set restore_status = 'restoring'
   where id = p_archive_id;

  insert into public.admin_deleted_media_jobs (archive_id, user_id, direction)
  values (p_archive_id, v_archive.user_id, 'restore');

  select username into v_username from public.profiles where id = v_archive.user_id;

  perform public.admin_log(
    'admin_restore_deleted_user',
    'user',
    v_archive.user_id::text,
    jsonb_build_object('archive_id', p_archive_id),
    jsonb_build_object(
      'email', v_archive.email,
      'username', v_username,
      'restore_failures', v_failures
    ),
    left(v_reason, 500)
  );

  return jsonb_build_object(
    'archive_id', p_archive_id,
    'user_id', v_archive.user_id,
    'restore_failures', v_failures
  );
end;
$$;

revoke all on function public.admin_restore_deleted_user(uuid, text) from public, anon;
grant execute on function public.admin_restore_deleted_user(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Kalıcı arşiv temizliği
-- ---------------------------------------------------------------------------

create or replace function public.admin_purge_deleted_user(
  p_archive_id uuid,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_archive public.admin_deleted_users;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  perform public.admin_deleted_require_super();

  if p_archive_id is null then
    raise exception 'archive_not_found';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select * into v_archive
    from public.admin_deleted_users
   where id = p_archive_id
   for update;

  if not found then
    raise exception 'archive_not_found';
  end if;
  if v_archive.restore_status = 'restoring' then
    raise exception 'restore_in_progress';
  end if;
  if v_archive.purging_at is not null then
    raise exception 'purge_in_progress';
  end if;
  if v_archive.media_status <> 'ready' then
    raise exception 'archive_not_ready';
  end if;

  update public.admin_deleted_users
     set purging_at = now()
   where id = p_archive_id;

  insert into public.admin_deleted_media_jobs (archive_id, user_id, direction)
  values (p_archive_id, v_archive.user_id, 'purge');

  perform public.admin_log(
    'admin_purge_deleted_user',
    'user',
    v_archive.user_id::text,
    jsonb_build_object('archive_id', p_archive_id, 'email', v_archive.email),
    null,
    left(v_reason, 500)
  );

  return true;
end;
$$;

revoke all on function public.admin_purge_deleted_user(uuid, text) from public, anon;
grant execute on function public.admin_purge_deleted_user(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9) Medya iş kuyruğu (Worker service_role)
-- ---------------------------------------------------------------------------

create or replace function public.admin_claim_media_jobs(p_limit integer default 5)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  with picked as (
    select j.id
      from public.admin_deleted_media_jobs j
     where j.status = 'pending'
       and j.next_attempt_at <= now()
     order by j.id
     for update skip locked
     limit greatest(1, least(coalesce(p_limit, 5), 20))
  ),
  updated as (
    update public.admin_deleted_media_jobs j
       set status = 'processing',
           attempts = j.attempts + 1,
           updated_at = now()
      from picked
     where j.id = picked.id
    returning j.id, j.archive_id, j.user_id, j.direction, j.attempts
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', u.id,
           'archive_id', u.archive_id,
           'user_id', u.user_id,
           'direction', u.direction,
           'attempts', u.attempts
         ) order by u.id), '[]'::jsonb)
    into v_rows
    from updated u;

  return v_rows;
end;
$$;

revoke all on function public.admin_claim_media_jobs(integer) from public, anon, authenticated;
grant execute on function public.admin_claim_media_jobs(integer) to service_role;

create or replace function public.admin_report_media_job(
  p_id bigint,
  p_ok boolean,
  p_error text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_job public.admin_deleted_media_jobs;
  v_pending integer;
begin
  select * into v_job
    from public.admin_deleted_media_jobs
   where id = p_id
   for update;

  if not found then
    raise exception 'media_job_not_found';
  end if;

  if p_ok then
    update public.admin_deleted_media_jobs
       set status = 'done',
           last_error = null,
           updated_at = now()
     where id = p_id;

    if v_job.direction = 'archive' then
      update public.admin_deleted_users
         set media_status = 'ready',
             media_error = null
       where id = v_job.archive_id;

    elsif v_job.direction = 'restore' then
      select count(*) into v_pending
        from public.admin_deleted_media_jobs
       where archive_id = v_job.archive_id
         and direction = 'restore'
         and status <> 'done'
         and id <> p_id;

      if v_pending = 0 then
        delete from public.admin_deleted_users where id = v_job.archive_id;
      end if;

    elsif v_job.direction = 'purge' then
      delete from public.admin_deleted_users where id = v_job.archive_id;
    end if;

    return jsonb_build_object('ok', true, 'direction', v_job.direction);
  end if;

  update public.admin_deleted_media_jobs
     set status = case when attempts >= 5 then 'failed' else 'pending' end,
         next_attempt_at = now() + interval '5 minutes',
         last_error = left(coalesce(p_error, 'media_job_failed'), 400),
         updated_at = now()
   where id = p_id;

  if v_job.direction = 'archive' and v_job.attempts >= 5 then
    update public.admin_deleted_users
       set media_status = 'failed',
           media_error = left(coalesce(p_error, 'media_job_failed'), 400)
     where id = v_job.archive_id;
  elsif v_job.direction = 'restore' and v_job.attempts >= 5 then
    update public.admin_deleted_users
       set restore_status = 'restore_failed',
           media_error = left(coalesce(p_error, 'media_job_failed'), 400)
     where id = v_job.archive_id;
  end if;

  return jsonb_build_object('ok', false, 'direction', v_job.direction);
end;
$$;

revoke all on function public.admin_report_media_job(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_report_media_job(bigint, boolean, text) to service_role;

create or replace function public.admin_retry_media_job(p_archive_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_direction text;
begin
  perform public.admin_deleted_require_super();

  select direction into v_direction
    from public.admin_deleted_media_jobs
   where archive_id = p_archive_id
   order by id desc
   limit 1;

  if v_direction is null then
    raise exception 'media_job_not_found';
  end if;

  update public.admin_deleted_media_jobs
     set status = 'pending',
         attempts = 0,
         next_attempt_at = now(),
         last_error = null,
         updated_at = now()
   where archive_id = p_archive_id
     and direction = v_direction;

  update public.admin_deleted_users
     set media_status = 'pending',
         media_error = null,
         restore_status = case
           when v_direction = 'restore' then 'none'
           else restore_status
         end
   where id = p_archive_id;

  return true;
end;
$$;

revoke all on function public.admin_retry_media_job(uuid) from public, anon;
grant execute on function public.admin_retry_media_job(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 10) Liste ve detay
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_deleted_users(
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_rows jsonb;
  v_total integer;
begin
  perform public.admin_deleted_require_super();

  select count(*) into v_total
    from public.admin_deleted_users d
   where v_search is null
      or d.email ilike '%' || v_search || '%'
      or d.username ilike '%' || v_search || '%'
      or d.display_name ilike '%' || v_search || '%'
      or d.user_id::text = v_search;

  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc), '[]'::jsonb)
    into v_rows
    from (
      select d.id,
             d.user_id,
             d.email,
             d.username,
             d.display_name,
             d.avatar_url,
             d.reason,
             d.deleted_by,
             d.deleted_by_username,
             d.media_status,
             d.media_error,
             d.restore_status,
             d.purging_at,
             d.created_at,
             d.row_counts
        from public.admin_deleted_users d
       where v_search is null
          or d.email ilike '%' || v_search || '%'
          or d.username ilike '%' || v_search || '%'
          or d.display_name ilike '%' || v_search || '%'
          or d.user_id::text = v_search
       order by d.created_at desc
       limit v_limit
      offset v_offset
    ) x;

  return jsonb_build_object('rows', v_rows, 'total', v_total);
end;
$$;

revoke all on function public.admin_list_deleted_users(text, integer, integer) from public, anon;
grant execute on function public.admin_list_deleted_users(text, integer, integer) to authenticated;

create or replace function public.admin_get_deleted_user(p_archive_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_archive public.admin_deleted_users;
  v_profile jsonb;
  v_fin jsonb;
begin
  perform public.admin_deleted_require_super();

  select * into v_archive
    from public.admin_deleted_users
   where id = p_archive_id;

  if not found then
    raise exception 'archive_not_found';
  end if;

  v_profile := v_archive.snapshot -> 'tables' -> 'profiles' -> 0;
  v_fin := v_archive.snapshot -> 'financial';

  return jsonb_build_object(
    'id', v_archive.id,
    'user_id', v_archive.user_id,
    'email', v_archive.email,
    'username', v_archive.username,
    'display_name', v_archive.display_name,
    'avatar_url', v_archive.avatar_url,
    'reason', v_archive.reason,
    'deleted_by', v_archive.deleted_by,
    'deleted_by_username', v_archive.deleted_by_username,
    'created_at', v_archive.created_at,
    'media_status', v_archive.media_status,
    'media_error', v_archive.media_error,
    'restore_status', v_archive.restore_status,
    'purging_at', v_archive.purging_at,
    'row_counts', v_archive.row_counts,
    'profile', jsonb_build_object(
      'username', v_profile ->> 'username',
      'first_name', v_profile ->> 'first_name',
      'last_name', v_profile ->> 'last_name',
      'bio', v_profile ->> 'bio',
      'country_code', v_profile ->> 'country_code',
      'avatar_url', v_profile ->> 'avatar_url',
      'created_at', v_profile ->> 'created_at',
      'discoverable', v_profile -> 'discoverable'
    ),
    'coin_wallet', v_fin -> 'coin_wallet',
    'earnings_wallet', v_fin -> 'earnings_wallet',
    'payout_methods_count',
      coalesce(jsonb_array_length(v_fin -> 'payout_methods'), 0)
  );
end;
$$;

revoke all on function public.admin_get_deleted_user(uuid) from public, anon;
grant execute on function public.admin_get_deleted_user(uuid) to authenticated;

commit;
