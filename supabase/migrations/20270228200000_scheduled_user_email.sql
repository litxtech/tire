-- ---------------------------------------------------------------------------
-- Kullanıcı e-postaları: anlık veya zamanlanmış toplu gönderim
--
-- * user_email_outbox.scheduled_at: NULL ise hemen gönderilebilir; doluysa
--   yalnızca zamanı geldiğinde claim edilir.
-- * Kuyruğa alma RPC'leri isteğe bağlı p_scheduled_at alır.
-- * Claim RPC'si zamanı gelmemiş kayıtları göndermez.
-- * pg_cron her dakika zamanı gelen kuyruk varsa send-user-email'i tetikler;
--   HTTP isteği yalnızca gönderilecek kayıt varken yapılır.
-- ---------------------------------------------------------------------------

begin;

-- 1) Zamanlanmış gönderim alanı ve indeksleri -------------------------------

alter table public.user_email_outbox
  add column if not exists scheduled_at timestamptz;

comment on column public.user_email_outbox.scheduled_at is
  'NULL = hemen gönderilebilir; doluysa e-posta bu zamandan önce claim edilmez.';

create index if not exists user_email_outbox_due_idx
  on public.user_email_outbox (scheduled_at, status)
  where status in ('queued', 'failed');

create index if not exists user_email_outbox_scheduled_idx
  on public.user_email_outbox (scheduled_at)
  where status = 'queued' and scheduled_at is not null;

-- 2) Seçili kullanıcılara kuyruk (anlık veya zamanlanmış) --------------------

drop function if exists public.admin_queue_user_email(uuid[], text, text, text);

create function public.admin_queue_user_email(
  p_user_ids uuid[],
  p_subject text,
  p_body_text text,
  p_body_html text default null,
  p_scheduled_at timestamptz default null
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
  if p_scheduled_at is not null and p_scheduled_at <= now() + interval '30 seconds' then
    raise exception 'invalid_schedule_time' using errcode = '22023';
  end if;
  if p_scheduled_at is not null and p_scheduled_at > now() + interval '366 days' then
    raise exception 'invalid_schedule_time' using errcode = '22023';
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
      and not exists (
        select 1 from public.email_unsubscribes s
        where s.email = lower(btrim(u.email))
      )
  ),
  inserted as (
    insert into public.user_email_outbox (
      batch_id, user_id, recipient_email, recipient_name,
      subject, body_text, body_html, created_by, scheduled_at
    )
    select v_batch, r.id, r.email, r.full_name, v_subject, v_body_text, v_body_html, v_uid, p_scheduled_at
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
      'subject', v_subject,
      'scheduled_at', p_scheduled_at
    )
  );

  return jsonb_build_object(
    'batch_id', v_batch,
    'queued', v_queued,
    'skipped', v_skipped,
    'scheduled_at', p_scheduled_at
  );
end;
$$;

revoke all on function public.admin_queue_user_email(uuid[], text, text, text, timestamptz) from public, anon;
grant execute on function public.admin_queue_user_email(uuid[], text, text, text, timestamptz) to authenticated;

-- 3) Tüm kullanıcılara kuyruk (anlık veya zamanlanmış) -----------------------

drop function if exists public.admin_queue_all_user_emails(text, text, text);

create function public.admin_queue_all_user_emails(
  p_subject text,
  p_body_text text,
  p_body_html text default null,
  p_scheduled_at timestamptz default null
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
  if p_scheduled_at is not null and p_scheduled_at <= now() + interval '30 seconds' then
    raise exception 'invalid_schedule_time' using errcode = '22023';
  end if;
  if p_scheduled_at is not null and p_scheduled_at > now() + interval '366 days' then
    raise exception 'invalid_schedule_time' using errcode = '22023';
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
      and not exists (
        select 1 from public.email_unsubscribes s
        where s.email = lower(btrim(u.email))
      )
  ),
  inserted as (
    insert into public.user_email_outbox (
      batch_id, user_id, recipient_email, recipient_name,
      subject, body_text, body_html, created_by, scheduled_at
    )
    select v_batch, r.id, r.email, r.full_name, v_subject, v_body_text, v_body_html, v_uid, p_scheduled_at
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
      'all_users', true,
      'scheduled_at', p_scheduled_at
    )
  );

  return jsonb_build_object(
    'batch_id', v_batch,
    'queued', v_queued,
    'skipped', v_skipped,
    'scheduled_at', p_scheduled_at
  );
end;
$$;

revoke all on function public.admin_queue_all_user_emails(text, text, text, timestamptz) from public, anon;
grant execute on function public.admin_queue_all_user_emails(text, text, text, timestamptz) to authenticated;

-- 4) Claim: yalnızca zamanı gelmiş veya anlık kayıtları gönder -----------------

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

  -- Abonelikten çıkan adresler için bekleyen kuyruk kayıtlarını temizle.
  delete from public.user_email_outbox o
  using public.email_unsubscribes s
  where o.status = 'queued'
    and s.email = lower(btrim(o.recipient_email));

  with picked as (
    select o.id
    from public.user_email_outbox o
    where o.status in ('queued', 'failed')
      and o.attempts < 3
      and (o.scheduled_at is null or o.scheduled_at <= now())
      and not exists (
        select 1 from public.email_unsubscribes s
        where s.email = lower(btrim(o.recipient_email))
      )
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
              o.subject, o.body_text, o.body_html, o.unsubscribe_token
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'batch_id', batch_id,
    'recipient', recipient_email,
    'recipient_name', recipient_name,
    'subject', subject,
    'body_text', body_text,
    'body_html', body_html,
    'unsubscribe_token', unsubscribe_token
  )), '[]'::jsonb)
  into v_emails
  from updated;

  return jsonb_build_object('emails', v_emails);
end;
$$;

revoke all on function public.admin_claim_user_email_batch(integer) from public, anon;
grant execute on function public.admin_claim_user_email_batch(integer) to authenticated, service_role;

-- 5) Gönderim geçmişi: scheduled_at ve zamanlanmış filtre/özet ----------------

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

  if v_status is not null and v_status not in ('queued', 'scheduled', 'sending', 'sent', 'failed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  select count(*) into v_total
  from public.user_email_outbox o
  where case
    when v_status is null then true
    when v_status = 'scheduled' then
      o.status = 'queued' and o.scheduled_at is not null and o.scheduled_at > now()
    when v_status = 'queued' then
      o.status = 'queued' and (o.scheduled_at is null or o.scheduled_at <= now())
    else o.status = v_status
  end;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      o.id, o.batch_id, o.user_id, o.recipient_email, o.recipient_name,
      o.subject, o.status, o.attempts, o.error, o.provider_message_id,
      o.created_by, p.username as created_by_username,
      o.created_at, o.scheduled_at, o.sent_at
    from public.user_email_outbox o
    left join public.profiles p on p.id = o.created_by
    where case
      when v_status is null then true
      when v_status = 'scheduled' then
        o.status = 'queued' and o.scheduled_at is not null and o.scheduled_at > now()
      when v_status = 'queued' then
        o.status = 'queued' and (o.scheduled_at is null or o.scheduled_at <= now())
      else o.status = v_status
    end
    order by o.created_at desc
    limit v_limit offset v_offset
  ) t;

  select jsonb_build_object(
    'total', count(*),
    'queued', count(*) filter (
      where status = 'queued' and (scheduled_at is null or scheduled_at <= now())
    ),
    'scheduled', count(*) filter (
      where status = 'queued' and scheduled_at is not null and scheduled_at > now()
    ),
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

-- 6) Dakikalık otomatik tetikleyici ------------------------------------------

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function public.user_email_dispatch_scheduled()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_due integer := 0;
  v_token text;
  v_request bigint;
begin
  select count(*)::integer
    into v_due
  from public.user_email_outbox o
  where o.status in ('queued', 'failed')
    and o.attempts < 3
    and (o.scheduled_at is null or o.scheduled_at <= now())
    and not exists (
      select 1 from public.email_unsubscribes s
      where s.email = lower(btrim(o.recipient_email))
    );

  if v_due = 0 then
    return jsonb_build_object('due', 0, 'triggered', false);
  end if;

  select s.decrypted_secret
    into v_token
    from vault.decrypted_secrets s
   where s.name = 'user_email_dispatch_token'
   limit 1;

  if v_token is null or char_length(v_token) < 24 then
    raise warning 'user_email_dispatch_scheduled: missing user_email_dispatch_token';
    return jsonb_build_object('due', v_due, 'triggered', false, 'reason', 'missing_token');
  end if;

  begin
    select net.http_post(
      url := 'https://jcgrzizdcnelaitenczl.supabase.co/functions/v1/send-user-email',
      body := '{"action":"flush"}'::jsonb,
      headers := jsonb_build_object(
        'content-type', 'application/json',
        'x-dispatch-secret', v_token
      ),
      timeout_milliseconds := 5000
    ) into v_request;
  exception
    when others then
      raise warning 'user_email_dispatch_scheduled: %', sqlerrm;
      return jsonb_build_object('due', v_due, 'triggered', false, 'reason', 'http_post_failed');
  end;

  return jsonb_build_object('due', v_due, 'triggered', true, 'request_id', v_request);
end;
$$;

revoke all on function public.user_email_dispatch_scheduled() from public, anon, authenticated;
grant execute on function public.user_email_dispatch_scheduled() to service_role;

comment on function public.user_email_dispatch_scheduled() is
  'Zamanı gelen kullanıcı e-postası kuyruğu varsa send-user-email edge function''ını tetikler.';

do $$
begin
  perform cron.unschedule('user_email_scheduled_dispatch');
exception
  when others then null;
end;
$$;

select cron.schedule(
  'user_email_scheduled_dispatch',
  '* * * * *',
  $$select public.user_email_dispatch_scheduled()$$
);

commit;
