-- ---------------------------------------------------------------------------
-- Kullanıcı e-postaları: modern pembe şablonlar için abonelikten çıkma altyapısı
--
-- * user_email_outbox.unsubscribe_token: her gönderim kaydı için tekil token.
-- * email_unsubscribes: abonelikten çıkan e-posta adresleri (lowercase).
-- * email_unsubscribe_with_token: herkese açık onay bağlantısının çağırdığı RPC.
-- * Kuyruğa alma RPC'leri abone olmayan adresleri atlar.
-- * Gönderim claim RPC'si token'ı edge function'a döndürür ve bastırılmış
--   adresleri yeniden göndermez.
-- ---------------------------------------------------------------------------

begin;

-- 1) Abonelikten çıkan adresler ---------------------------------------------

create table if not exists public.email_unsubscribes (
  email text primary key
    check (email = lower(email) and char_length(email) between 3 and 320),
  source text not null default 'unsubscribe_link',
  created_at timestamptz not null default now()
);

alter table public.email_unsubscribes enable row level security;
revoke all on public.email_unsubscribes from public, anon, authenticated;

-- 2) Gönderim kayıtlarına tekil abonelikten çıkma token'ı -------------------

alter table public.user_email_outbox
  add column if not exists unsubscribe_token uuid;

update public.user_email_outbox
set unsubscribe_token = gen_random_uuid()
where unsubscribe_token is null;

alter table public.user_email_outbox
  alter column unsubscribe_token set default gen_random_uuid(),
  alter column unsubscribe_token set not null;

create unique index if not exists user_email_outbox_unsubscribe_token_idx
  on public.user_email_outbox (unsubscribe_token);

-- 3) Bağlantıdaki token ile abonelikten çıkma --------------------------------

create or replace function public.email_unsubscribe_with_token(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_email text;
  v_masked text;
  v_already boolean := false;
begin
  if p_token is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_token');
  end if;

  select lower(btrim(o.recipient_email))
    into v_email
  from public.user_email_outbox o
  where o.unsubscribe_token = p_token
  limit 1;

  if v_email is null or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select exists (
    select 1 from public.email_unsubscribes s where s.email = v_email
  ) into v_already;

  insert into public.email_unsubscribes (email, source)
  values (v_email, 'unsubscribe_link')
  on conflict (email) do nothing;

  -- Henüz gönderilmemiş kuyruk kayıtlarını kaldır.
  delete from public.user_email_outbox o
  where o.status = 'queued'
    and lower(btrim(o.recipient_email)) = v_email;

  v_masked := left(v_email, 1) || '***' || substring(v_email from position('@' in v_email));

  return jsonb_build_object(
    'ok', true,
    'already', v_already,
    'masked_email', v_masked
  );
end;
$$;

revoke all on function public.email_unsubscribe_with_token(uuid) from public;
grant execute on function public.email_unsubscribe_with_token(uuid) to anon, authenticated;

-- 4) Tekli gönderim kuyruğu: abone olmayanları atla -------------------------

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
      and not exists (
        select 1 from public.email_unsubscribes s
        where s.email = lower(btrim(u.email))
      )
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

-- 5) Tüm kullanıcılara gönderim: abone olmayanları atla ---------------------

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
      and not exists (
        select 1 from public.email_unsubscribes s
        where s.email = lower(btrim(u.email))
      )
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

-- 6) Gönderim claim RPC'si: token döndür, bastırılmışları atla ----------------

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

commit;
