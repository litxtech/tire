-- ---------------------------------------------------------------------------
-- Kullanıcı Mail'leri: e-posta/telefon rehberi, giriş sayacı ve mail kuyruğu
--
-- * user_login_stats: auth.audit_log_entries üzerindeki `login` ve
--   `user_signedup` olaylarından kullanıcı başına giriş sayısı + son giriş.
--   Geçmiş kayıtlar bir kez backfill edilir; yeni olaylar trigger ile sayılır.
-- * user_email_outbox: tekli/toplu yönetici e-postaları için kuyruk.
-- * admin_list_user_mail_contacts: rehber listesi (son giriş desc).
-- * admin_queue_user_email / admin_claim_user_email_batch /
--   admin_mark_user_email_sent / admin_mark_user_email_failed /
--   admin_list_user_email_outbox: kuyruk ve gönderim RPC'leri.
-- ---------------------------------------------------------------------------

begin;

-- 1) Giriş istatistikleri ----------------------------------------------------

create table if not exists public.user_login_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  login_count integer not null default 0 check (login_count >= 0),
  first_login_at timestamptz,
  last_login_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_login_stats enable row level security;
revoke all on public.user_login_stats from public, anon, authenticated;

create or replace function public.tg_auth_audit_user_login_stats()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_action text := new.payload ->> 'action';
  v_actor text := new.payload ->> 'actor_id';
  v_uid uuid;
begin
  if v_action not in ('login', 'user_signedup') then
    return new;
  end if;
  if v_actor is null
     or v_actor !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return new;
  end if;

  v_uid := v_actor::uuid;
  if not exists (select 1 from auth.users u where u.id = v_uid) then
    return new;
  end if;

  insert into public.user_login_stats (user_id, login_count, first_login_at, last_login_at, updated_at)
  values (v_uid, 1, new.created_at, new.created_at, now())
  on conflict (user_id) do update
  set login_count = public.user_login_stats.login_count + 1,
      first_login_at = least(public.user_login_stats.first_login_at, excluded.first_login_at),
      last_login_at = greatest(public.user_login_stats.last_login_at, excluded.last_login_at),
      updated_at = now();

  return new;
end;
$$;

revoke all on function public.tg_auth_audit_user_login_stats() from public, anon, authenticated;

drop trigger if exists trg_auth_audit_user_login_stats on auth.audit_log_entries;
create trigger trg_auth_audit_user_login_stats
after insert on auth.audit_log_entries
for each row execute function public.tg_auth_audit_user_login_stats();

-- Geçmiş girişler: login + kayıt olayları (kayıt da ilk giriş sayılır).
insert into public.user_login_stats (user_id, login_count, first_login_at, last_login_at, updated_at)
select a.user_id,
       count(*)::integer,
       min(a.created_at),
       max(a.created_at),
       now()
from (
  select case
           when i.payload ->> 'actor_id'
                ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then (i.payload ->> 'actor_id')::uuid
         end as user_id,
         i.created_at
  from auth.audit_log_entries i
  where i.payload ->> 'action' in ('login', 'user_signedup')
) a
join auth.users u on u.id = a.user_id
where a.user_id is not null
group by a.user_id
on conflict (user_id) do update
set login_count = greatest(public.user_login_stats.login_count, excluded.login_count),
    first_login_at = least(public.user_login_stats.first_login_at, excluded.first_login_at),
    last_login_at = greatest(public.user_login_stats.last_login_at, excluded.last_login_at),
    updated_at = now();

-- 2) E-posta kuyruğu ---------------------------------------------------------

create table if not exists public.user_email_outbox (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  recipient_email text not null,
  recipient_name text,
  subject text not null check (char_length(subject) between 1 and 200),
  body_text text not null check (char_length(body_text) between 1 and 20000),
  body_html text,
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'sent', 'failed')),
  provider_message_id text,
  error text,
  attempts smallint not null default 0 check (attempts >= 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists user_email_outbox_status_idx
  on public.user_email_outbox (status, created_at);
create index if not exists user_email_outbox_created_idx
  on public.user_email_outbox (created_at desc);
create index if not exists user_email_outbox_batch_idx
  on public.user_email_outbox (batch_id);

alter table public.user_email_outbox enable row level security;
revoke all on public.user_email_outbox from public, anon, authenticated;

-- 3) İzin --------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values ('users.mail.send', 'Kullanıcılara tekli veya toplu e-posta gönderme')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'users.mail.send'),
  ('admin', 'users.mail.send'),
  ('support', 'users.mail.send')
on conflict do nothing;

-- 4) Rehber listesi ----------------------------------------------------------

create or replace function public.admin_list_user_mail_contacts(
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
  v_total bigint;
  v_rows jsonb;
  v_summary jsonb;
begin
  perform public.admin_require('users.email.view');

  with base as (
    select
      u.id,
      p.username,
      p.first_name,
      p.last_name,
      nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as full_name,
      u.email,
      u.email_confirmed_at,
      coalesce(
        nullif(btrim(u.phone), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'phone'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'phone_number'), '')
      ) as phone,
      u.phone_confirmed_at,
      p.avatar_url,
      p.country_code,
      pp.language,
      pp.status::text as status,
      u.created_at,
      greatest(u.last_sign_in_at, s.last_login_at) as last_login_at,
      coalesce(
        s.login_count,
        case when u.last_sign_in_at is not null then 1 else 0 end
      )::integer as login_count,
      coalesce(up.last_seen_at >= now() - interval '5 minutes', false) as online,
      up.last_seen_at,
      am.role::text as admin_role
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.profiles_private pp on pp.user_id = u.id
    left join public.user_login_stats s on s.user_id = u.id
    left join public.user_presence up on up.user_id = u.id
    left join public.admin_members am on am.user_id = u.id and am.active
  ),
  filtered as (
    select b.*
    from base b
    where v_search is null
       or b.id::text ilike '%' || v_search || '%'
       or coalesce(b.username, '') ilike '%' || v_search || '%'
       or coalesce(b.first_name, '') ilike '%' || v_search || '%'
       or coalesce(b.last_name, '') ilike '%' || v_search || '%'
       or coalesce(b.full_name, '') ilike '%' || v_search || '%'
       or coalesce(b.email, '') ilike '%' || v_search || '%'
       or coalesce(b.phone, '') ilike '%' || v_search || '%'
  )
  select
    (select count(*) from filtered),
    (select coalesce(jsonb_agg(to_jsonb(t) order by t.last_login_at desc nulls last, t.created_at desc), '[]'::jsonb)
       from (
         select * from filtered
         order by last_login_at desc nulls last, created_at desc
         limit v_limit offset v_offset
       ) t),
    (select jsonb_build_object(
       'total_users', count(*),
       'with_email', count(*) filter (where email is not null and btrim(email) <> ''),
       'with_phone', count(*) filter (where phone is not null),
       'signed_in', count(*) filter (where last_login_at is not null),
       'active_24h', count(*) filter (where last_login_at >= now() - interval '24 hours'),
       'total_logins', coalesce(sum(login_count), 0)
     ) from base)
  into v_total, v_rows, v_summary;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows,
    'summary', v_summary
  );
end;
$$;

revoke all on function public.admin_list_user_mail_contacts(text, integer, integer) from public, anon;
grant execute on function public.admin_list_user_mail_contacts(text, integer, integer) to authenticated;

-- 5) Mail kuyruğa alma -------------------------------------------------------

create or replace function public.admin_queue_user_email(
  p_user_ids uuid[],
  p_subject text,
  p_body_text text,
  p_body_html text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_subject text := nullif(btrim(coalesce(p_subject, '')), '');
  v_body_text text := nullif(btrim(coalesce(p_body_text, '')), '');
  v_body_html text := nullif(btrim(coalesce(p_body_html, '')), '');
  v_input_count integer;
  v_queued integer := 0;
  v_skipped integer := 0;
  v_batch uuid := gen_random_uuid();
begin
  perform public.admin_require('users.mail.send');

  if p_user_ids is null or array_length(p_user_ids, 1) is null then
    raise exception 'invalid_recipients' using errcode = '22023';
  end if;
  if array_length(p_user_ids, 1) > 5000 then
    raise exception 'invalid_recipients' using errcode = '22023';
  end if;
  if v_subject is null or char_length(v_subject) > 200 then
    raise exception 'invalid_subject' using errcode = '22023';
  end if;
  if v_body_text is null or char_length(v_body_text) > 20000 then
    raise exception 'invalid_email_body' using errcode = '22023';
  end if;

  select count(distinct x) into v_input_count from unnest(p_user_ids) x;

  with input as (
    select distinct x as id from unnest(p_user_ids) x
  ),
  resolved as (
    select
      u.id,
      lower(btrim(u.email)) as email,
      nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as full_name
    from input i
    join auth.users u on u.id = i.id
    left join public.profiles p on p.id = u.id
    where u.email is not null
      and btrim(u.email) ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  inserted as (
    insert into public.user_email_outbox (
      batch_id, user_id, recipient_email, recipient_name,
      subject, body_text, body_html, created_by
    )
    select v_batch, r.id, r.email, r.full_name, v_subject, v_body_text, v_body_html, v_uid
    from resolved r
    returning id
  )
  select count(*) into v_queued from inserted;

  v_skipped := greatest(0, coalesce(v_input_count, 0) - coalesce(v_queued, 0));
  if coalesce(v_queued, 0) = 0 then
    raise exception 'no_recipients' using errcode = '22023';
  end if;

  perform public.admin_log(
    'user_email_queued',
    'user_email_batch',
    v_batch::text,
    null,
    jsonb_build_object(
      'queued', v_queued,
      'skipped', v_skipped,
      'subject', v_subject
    )
  );

  return jsonb_build_object(
    'batch_id', v_batch,
    'queued', v_queued,
    'skipped', v_skipped
  );
end;
$$;

revoke all on function public.admin_queue_user_email(uuid[], text, text, text) from public, anon;
grant execute on function public.admin_queue_user_email(uuid[], text, text, text) to authenticated;

-- 6) Edge Function gönderim RPC'leri ----------------------------------------

create or replace function public.admin_claim_user_email_batch(p_limit integer default 10)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 50));
  v_emails jsonb;
begin
  if (select auth.uid()) is not null then
    perform public.admin_require('users.mail.send');
  elsif coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with picked as (
    select o.id
    from public.user_email_outbox o
    where o.status in ('queued', 'failed')
      and o.attempts < 3
    order by o.created_at
    for update skip locked
    limit v_limit
  ),
  updated as (
    update public.user_email_outbox o
    set status = 'sending',
        attempts = o.attempts + 1,
        updated_at = now()
    from picked
    where o.id = picked.id
    returning o.id, o.batch_id, o.recipient_email, o.recipient_name,
              o.subject, o.body_text, o.body_html
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'batch_id', batch_id,
    'recipient', recipient_email,
    'recipient_name', recipient_name,
    'subject', subject,
    'body_text', body_text,
    'body_html', body_html
  )), '[]'::jsonb)
  into v_emails
  from updated;

  return jsonb_build_object('emails', v_emails);
end;
$$;

revoke all on function public.admin_claim_user_email_batch(integer) from public, anon;
grant execute on function public.admin_claim_user_email_batch(integer) to authenticated, service_role;

create or replace function public.admin_mark_user_email_sent(
  p_id uuid,
  p_provider_message_id text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is not null then
    perform public.admin_require('users.mail.send');
  elsif coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.user_email_outbox
  set status = 'sent',
      sent_at = now(),
      error = null,
      provider_message_id = nullif(btrim(coalesce(p_provider_message_id, '')), ''),
      updated_at = now()
  where id = p_id;

  if not found then
    raise exception 'email_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_mark_user_email_sent(uuid, text) from public, anon;
grant execute on function public.admin_mark_user_email_sent(uuid, text) to authenticated, service_role;

create or replace function public.admin_mark_user_email_failed(
  p_id uuid,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is not null then
    perform public.admin_require('users.mail.send');
  elsif coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.user_email_outbox
  set status = 'failed',
      error = left(nullif(btrim(coalesce(p_error, '')), ''), 1000),
      updated_at = now()
  where id = p_id;

  if not found then
    raise exception 'email_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_mark_user_email_failed(uuid, text) from public, anon;
grant execute on function public.admin_mark_user_email_failed(uuid, text) to authenticated, service_role;

-- 7) Gönderim geçmişi --------------------------------------------------------

create or replace function public.admin_list_user_email_outbox(
  p_status text default null,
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
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
  v_summary jsonb;
begin
  perform public.admin_require('users.mail.send');

  if v_status is not null and v_status not in ('queued', 'sending', 'sent', 'failed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  select count(*) into v_total
  from public.user_email_outbox o
  where v_status is null or o.status = v_status;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      o.id, o.batch_id, o.user_id, o.recipient_email, o.recipient_name,
      o.subject, o.status, o.attempts, o.error, o.provider_message_id,
      o.created_by, p.username as created_by_username,
      o.created_at, o.sent_at
    from public.user_email_outbox o
    left join public.profiles p on p.id = o.created_by
    where v_status is null or o.status = v_status
    order by o.created_at desc
    limit v_limit offset v_offset
  ) t;

  select jsonb_build_object(
    'total', count(*),
    'queued', count(*) filter (where status = 'queued'),
    'sending', count(*) filter (where status = 'sending'),
    'sent', count(*) filter (where status = 'sent'),
    'failed', count(*) filter (where status = 'failed')
  )
  into v_summary
  from public.user_email_outbox;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows,
    'summary', v_summary
  );
end;
$$;

revoke all on function public.admin_list_user_email_outbox(text, integer, integer) from public, anon;
grant execute on function public.admin_list_user_email_outbox(text, integer, integer) to authenticated;

commit;
