-- ---------------------------------------------------------------------------
-- Cevapsız arama geri dönüş e-postası + hesap silme e-postası sıcak ton
--
-- * user_email_outbox.kind: 'missed_call' türü eklenir.
-- * Bir kullanıcı 24 saat içinde en az 2 cevapsız arama aldığında otomatik
--   "aranıyorsun, uygulamaya dön, kimin aradığını gör, para kazan" e-postası
--   kuyruğa alınır. Aynı kullanıcıya 24 saatte en fazla 1 kez gönderilir.
-- * Cevapsız arama sayımı, bildirim üreten kurallarla aynıdır:
--   timeout, cancelled veya rejected/unavailable.
-- * Aranan kullanıcının cevapsız arama bildirimleri kapalıysa, hesabı
--   silinmişse, e-posta adresi geçersizse veya adres sessize alınmışsa mail
--   kuyruğa girmez.
-- * Hesabını silen kullanıcıya gönderilen e-posta metni "aramızdan ayrıldığın
--   için üzgünüz, dönmek istersen uygulamayı indirebilirsin" tonuna çevrilir.
-- * Gönderim mevcut pg_cron + send-user-email akışıyla otomatik yapılır.
-- ---------------------------------------------------------------------------

begin;

-- 1) Kuyruk türü ve indeks ---------------------------------------------------

alter table public.user_email_outbox
  drop constraint if exists user_email_outbox_kind_check;
alter table public.user_email_outbox
  add constraint user_email_outbox_kind_check
  check (kind in ('admin', 'welcome', 'account_deleted', 'missed_call'));

create index if not exists user_email_outbox_missed_call_user_idx
  on public.user_email_outbox (user_id, created_at desc)
  where kind = 'missed_call' and user_id is not null;

-- 2) Hesap silme e-postası: sıcak / kurumsal ton ------------------------------

create or replace function public.queue_account_deleted_email(
  p_user_id uuid,
  p_email text,
  p_name text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_greeting text;
  v_subject text := 'We''re sorry to see you go — your Sigo account has been deleted';
  v_body text;
begin
  if p_user_id is null then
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

  v_greeting := case
    when v_name is not null then 'Hello ' || v_name || ','
    else 'Hello,'
  end;

  v_body := v_greeting || E'\n\n' ||
'Your Sigo account has been permanently deleted. We''re sorry to see you go.

Your profile and personal information have been removed, your active sessions have been closed, and your profile is no longer visible to other users on Sigo.

Some records may be kept for a limited period where required for legal, tax, fraud-prevention, or payment obligations. These records are stored with your identity anonymized.

If you''d like to come back, you''re always welcome. You can download the Sigo app again from the App Store or Google Play using the links at the bottom of this email.

If you did not request this deletion, please contact us immediately at support@litxtech.com.

We''re sorry to see you go,
Sigo Management

Sigo is for adults 18+.';

  begin
    insert into public.user_email_outbox (
      user_id, recipient_email, recipient_name,
      subject, body_text, body_html, kind
    )
    values (
      p_user_id, v_email, v_name,
      v_subject, v_body, null, 'account_deleted'
    )
    on conflict do nothing;
  exception
    when others then
      raise warning 'account deleted email queue failed for %: %', p_user_id, sqlerrm;
      return false;
  end;

  return true;
end;
$$;

revoke all on function public.queue_account_deleted_email(uuid, text, text) from public, anon, authenticated;

-- 3) Cevapsız arama geri dönüş e-postası kuyruğu ------------------------------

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

Open Sigo: https://litxtech.com/sigo/calls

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

-- 4) Cevapsız arama bildirimi tetiklendiğinde geri dönüş mailini dene --------

create or replace function public.notifications_on_call()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_missed boolean := false;
  v_language text;
  v_username text;
  v_avatar text;
begin
  if TG_OP = 'INSERT' then
    -- Meşgul aranan için create_call rejected satır açar.
    v_missed := new.status = 'rejected' and new.end_reason = 'unavailable';
  elsif TG_OP = 'UPDATE' then
    v_missed := old.status = 'ringing' and new.status in ('cancelled', 'timeout');
  end if;

  if not v_missed then
    return new;
  end if;
  if public.feed_blocked(new.callee_id, new.caller_id) then
    return new;
  end if;
  if not public.notifications_enabled(new.callee_id, 'missed_call') then
    return new;
  end if;

  insert into public.notifications (
    user_id, kind, actor_id, entity_type, entity_id, data
  )
  values (
    new.callee_id, 'missed_call', new.caller_id, 'call', new.id,
    jsonb_build_object(
      'call_id', new.id,
      'caller_id', new.caller_id,
      'status', new.status
    )
  );

  -- Push yalnızca cihaz varsa ve push tercihi açıksa kuyruğa girer.
  if exists (
    select 1 from public.push_devices
    where user_id = new.callee_id and not disabled
  ) then
    select ppl.language
    into v_language
    from public.profiles_private ppl
    where ppl.user_id = new.callee_id;

    select pr.username, pr.avatar_url
    into v_username, v_avatar
    from public.profiles pr
    where pr.id = new.caller_id;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      new.callee_id,
      'missed_call',
      'call:' || new.id::text || ':missed',
      jsonb_build_object(
        'title',
          case when v_language = 'tr' then 'Cevapsız arama' else 'Missed call' end,
        'body',
          case
            when v_language = 'tr' then '@' || coalesce(v_username, 'Sigo') || ' seni aradı'
            else '@' || coalesce(v_username, 'Sigo') || ' tried to call you'
          end,
        'data', jsonb_build_object(
          'deep_link', '/calls',
          'type', 'missed_call',
          'collapse_key', 'call:' || new.id::text,
          'call_id', new.id::text,
          'caller_id', new.caller_id::text,
          'caller_name', coalesce(v_username, ''),
          'caller_avatar', coalesce(v_avatar, '')
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  -- E-posta kuyruğu çağrı akışını asla bloklamaz.
  begin
    perform public.queue_missed_call_email(new.callee_id);
  exception
    when others then
      raise warning 'missed call email trigger failed for %: %', new.callee_id, sqlerrm;
  end;

  return new;
end;
$$;

revoke all on function public.notifications_on_call() from public, anon, authenticated;

commit;
