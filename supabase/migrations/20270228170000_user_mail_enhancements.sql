-- ---------------------------------------------------------------------------
-- Kullanıcı Mail'leri geliştirmeleri:
-- * user_login_daily: günlük giriş sayacı (Europe/Istanbul günü)
-- * admin_list_user_mail_contacts: logins_today alanı, 500'erli sayfalama
-- * admin_queue_all_user_emails: tek çağrıda tüm geçerli e-postalara gönderim
-- ---------------------------------------------------------------------------

begin;

-- 1) Günlük giriş sayacı -----------------------------------------------------

create table if not exists public.user_login_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  login_date date not null,
  login_count integer not null default 0 check (login_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, login_date)
);

create index if not exists user_login_daily_date_idx
  on public.user_login_daily (login_date, user_id);

alter table public.user_login_daily enable row level security;
revoke all on public.user_login_daily from public, anon, authenticated;

-- Trigger: toplam istatistiğe ek olarak günlük sayacı da artırır.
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

  insert into public.user_login_daily (user_id, login_date, login_count, updated_at)
  values (v_uid, (new.created_at at time zone 'Europe/Istanbul')::date, 1, now())
  on conflict (user_id, login_date) do update
  set login_count = public.user_login_daily.login_count + 1,
      updated_at = now();

  return new;
end;
$$;

revoke all on function public.tg_auth_audit_user_login_stats() from public, anon, authenticated;

-- Geçmiş günlük girişler (mevcut audit kayıtlarından backfill).
insert into public.user_login_daily (user_id, login_date, login_count, updated_at)
select a.user_id,
       (a.created_at at time zone 'Europe/Istanbul')::date as login_date,
       count(*)::integer,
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
group by a.user_id, (a.created_at at time zone 'Europe/Istanbul')::date
on conflict (user_id, login_date) do update
set login_count = greatest(public.user_login_daily.login_count, excluded.login_count),
    updated_at = now();

-- 2) Rehber listesi: bugünkü giriş + 500'lük sayfa --------------------------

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
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 500));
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
      coalesce(d.login_count, 0)::integer as logins_today,
      coalesce(up.last_seen_at >= now() - interval '5 minutes', false) as online,
      up.last_seen_at,
      am.role::text as admin_role
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.profiles_private pp on pp.user_id = u.id
    left join public.user_login_stats s on s.user_id = u.id
    left join public.user_login_daily d
      on d.user_id = u.id
     and d.login_date = (now() at time zone 'Europe/Istanbul')::date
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
       'active_today', count(*) filter (where logins_today > 0),
       'logins_today', coalesce(sum(logins_today), 0),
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

-- 3) Tüm kullanıcılara mail kuyruğa alma -------------------------------------

create or replace function public.admin_queue_all_user_emails(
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
  v_total integer := 0;
  v_queued integer := 0;
  v_skipped integer := 0;
  v_batch uuid := gen_random_uuid();
begin
  perform public.admin_require('users.mail.send');

  if v_subject is null or char_length(v_subject) > 200 then
    raise exception 'invalid_subject' using errcode = '22023';
  end if;
  if v_body_text is null or char_length(v_body_text) > 20000 then
    raise exception 'invalid_email_body' using errcode = '22023';
  end if;

  select count(*) into v_total
  from auth.users u
  where u.email is not null
    and btrim(u.email) ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$';

  with resolved as (
    select
      u.id,
      lower(btrim(u.email)) as email,
      nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as full_name
    from auth.users u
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

  if coalesce(v_queued, 0) = 0 then
    raise exception 'no_recipients' using errcode = '22023';
  end if;

  select greatest(0, (select count(*) from auth.users) - v_queued) into v_skipped;

  perform public.admin_log(
    'user_email_queued',
    'user_email_batch',
    v_batch::text,
    null,
    jsonb_build_object(
      'queued', v_queued,
      'skipped', v_skipped,
      'subject', v_subject,
      'all_users', true
    )
  );

  return jsonb_build_object(
    'batch_id', v_batch,
    'queued', v_queued,
    'skipped', v_skipped
  );
end;
$$;

revoke all on function public.admin_queue_all_user_emails(text, text, text) from public, anon;
grant execute on function public.admin_queue_all_user_emails(text, text, text) to authenticated;

commit;
