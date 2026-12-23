-- ---------------------------------------------------------------------------
-- E-posta bağlantıları uygulamayı açsın (web sitesini değil)
--
-- * "You're being called on Sigo" (missed_call) ve hoşgeldin mailinin düz metin
--   bağlantıları litxtech.com/sigo/calls ve sigochat.com yerine
--   sigochat.com/open/ köprüsüne gider. Köprü Android'de intent:// ile,
--   iOS'ta sigo:// şemasıyla uygulamayı açar; uygulama yoksa mağazaya yönlendirir.
-- * litxtech.com AASA dosyası /sigo/calls yolunu kapsamadığı için eski bağlantı
--   iOS'ta her zaman web sitesini açıyordu.
-- * Fonksiyon gövdeleri 20270228210000 / 20270228240000 ile birebir aynıdır;
--   yalnızca bağlantı satırları değişti.
-- ---------------------------------------------------------------------------

begin;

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

Open the Sigo app: https://sigochat.com/open/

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

create or replace function public.queue_missed_call_email(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
  v_name text;
  v_meta_name text;
  v_missed integer := 0;
  v_greeting text;
  v_subject text := 'You''re being called on Sigo — come back and see who called';
  v_body text;
begin
  if p_user_id is null then
    return false;
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('sigo:missed_call_email:' || p_user_id::text, 21)
  );

  select
    lower(btrim(coalesce(u.email, ''))),
    nullif(btrim(concat_ws(' ',
      coalesce(u.raw_user_meta_data ->> 'first_name', u.raw_user_meta_data ->> 'given_name'),
      u.raw_user_meta_data ->> 'last_name'
    )), ''),
    nullif(btrim(coalesce(
      u.raw_user_meta_data ->> 'full_name',
      u.raw_user_meta_data ->> 'name'
    )), '')
  into v_email, v_meta_name, v_name
  from auth.users u
  where u.id = p_user_id
    and u.deleted_at is null
    and coalesce(u.is_anonymous, false) = false;

  if not found then
    return false;
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return false;
  end if;
  if v_email like 'deleted+%@deleted.invalid' then
    return false;
  end if;
  if exists (
    select 1 from public.email_unsubscribes s where s.email = v_email
  ) then
    return false;
  end if;

  -- Aynı kullanıcıya 24 saat içinde ikinci geri dönüş maili gönderilmez.
  if exists (
    select 1
    from public.user_email_outbox o
    where o.user_id = p_user_id
      and o.kind = 'missed_call'
      and o.created_at > now() - interval '24 hours'
  ) then
    return false;
  end if;

  select count(*)::integer
    into v_missed
  from public.calls c
  where c.callee_id = p_user_id
    and c.created_at > now() - interval '24 hours'
    and (
      c.status = 'timeout'
      or c.status = 'cancelled'
      or (c.status = 'rejected' and c.end_reason = 'unavailable')
    );

  if v_missed < 2 then
    return false;
  end if;

  select nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '')
    into v_name
  from public.profiles p
  where p.id = p_user_id;

  v_name := coalesce(v_name, v_meta_name);

  v_greeting := case
    when v_name is not null then 'Hello ' || v_name || ','
    else 'Hello,'
  end;

  v_body := v_greeting || E'\n\n' ||
'You have missed calls on Sigo and someone is trying to reach you.

Come back to the app now to see who called you, call them back, and start earning on Sigo.

Open the Sigo app: https://sigochat.com/open/?to=calls

Don''t keep them waiting,
Sigo Management

Sigo is for adults 18+.';

  begin
    insert into public.user_email_outbox (
      user_id, recipient_email, recipient_name,
      subject, body_text, body_html, kind
    )
    values (
      p_user_id, v_email, v_name,
      v_subject, v_body, null, 'missed_call'
    )
    on conflict do nothing;
  exception
    when others then
      raise warning 'missed call email queue failed for %: %', p_user_id, sqlerrm;
      return false;
  end;

  return true;
end;
$$;

revoke all on function public.queue_missed_call_email(uuid) from public, anon, authenticated;

commit;
