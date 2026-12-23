-- ---------------------------------------------------------------------------
-- Yeni kayıt olan kullanıcılara otomatik hoşgeldin e-postası
--
-- * user_email_outbox.kind: 'admin' (yönetici toplu/tekil maili) veya
--   'welcome' (yeni üyelik hoşgeldin maili).
-- * Bir kullanıcıya en fazla bir hoşgeldin maili kuyruğa alınır.
-- * auth.users INSERT trigger'ı geçerli e-postası olan yeni kullanıcıyı
--   kuyruğa ekler; abonelikten çıkmış adresler ve anonim hesaplar atlanır.
-- * Gönderim mevcut pg_cron + send-user-email akışıyla otomatik yapılır.
-- ---------------------------------------------------------------------------

begin;

-- 1) Kuyruk türü -------------------------------------------------------------

alter table public.user_email_outbox
  add column if not exists kind text not null default 'admin';

alter table public.user_email_outbox
  drop constraint if exists user_email_outbox_kind_check;
alter table public.user_email_outbox
  add constraint user_email_outbox_kind_check
  check (kind in ('admin', 'welcome'));

create unique index if not exists user_email_outbox_welcome_user_idx
  on public.user_email_outbox (user_id)
  where kind = 'welcome' and user_id is not null;

-- 2) Yeni kullanıcı hoşgeldin maili kuyruğu ----------------------------------

create or replace function public.tg_auth_user_welcome_email()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_name text;
  v_subject text := 'Welcome to Sigo — we''re so happy to have you!';
  v_body text := $body$Welcome to Sigo — we're so happy to have you with us!

Sigo is where real conversations, new connections and fun moments come together. We're glad you joined our community.

Here are a few things you can do right away:
- Discover people: meet new people from around the world and find conversations that match your vibe.
- Private messages with translation: keep the conversation going, even across languages.
- Video and voice calls: turn a good chat into a face-to-face moment with consent-first video and voice calls.
- Share moments: post photos and updates so people can get to know the real you.

Make your profile stand out:
- Add a clear profile photo. Profiles with a photo appear higher in Discover, and your first profile photo earns bonus coins.
- Complete identity verification. Verified profiles get a verification badge and a one-time 100 coin bonus, and verification helps keep Sigo safe for everyone.
- Be respectful and use the report and block tools if anything feels off.

Explore Sigo: https://sigochat.com

Welcome to the Sigo family,
Sigo Management

Sigo is for adults 18+.$body$;
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  if new.deleted_at is not null then
    return new;
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return new;
  end if;
  if exists (
    select 1 from public.email_unsubscribes s where s.email = v_email
  ) then
    return new;
  end if;

  v_name := nullif(btrim(concat_ws(' ',
    coalesce(new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'given_name'),
    new.raw_user_meta_data ->> 'last_name'
  )), '');
  if v_name is null then
    v_name := nullif(btrim(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    )), '');
  end if;

  begin
    insert into public.user_email_outbox (
      user_id, recipient_email, recipient_name,
      subject, body_text, body_html, kind
    )
    values (
      new.id, v_email, v_name,
      v_subject, v_body, null, 'welcome'
    )
    on conflict do nothing;
  exception
    when others then
      raise warning 'welcome email queue failed for %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

revoke all on function public.tg_auth_user_welcome_email() from public, anon, authenticated;

drop trigger if exists on_auth_user_welcome_email on auth.users;
create trigger on_auth_user_welcome_email
after insert on auth.users
for each row execute function public.tg_auth_user_welcome_email();

-- 3) Claim RPC: kuyruk türünü edge function'a döndür -------------------------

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
              o.subject, o.body_text, o.body_html, o.unsubscribe_token, o.kind
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'batch_id', batch_id,
    'recipient', recipient_email,
    'recipient_name', recipient_name,
    'subject', subject,
    'body_text', body_text,
    'body_html', body_html,
    'unsubscribe_token', unsubscribe_token,
    'kind', kind
  )), '[]'::jsonb)
  into v_emails
  from updated;

  return jsonb_build_object('emails', v_emails);
end;
$$;

revoke all on function public.admin_claim_user_email_batch(integer) from public, anon;
grant execute on function public.admin_claim_user_email_batch(integer) to authenticated, service_role;

commit;
