-- 20270517000000_destek_inbox_admin_alerts_off.sql
-- Destek kutusu (@sigo sohbetleri + destek talepleri) yönetim panelinden
-- kaldırılıp uygulama içi Mesajlar > Destek ekranına taşındı. Yönetim
-- panelinde artık bir destek gelen kutusu olmadığından:
-- 1) official_inbox_on_message(): @sigo hesabına gelen her yeni mesaj için
--    yöneticilere yazılan 'official_inbox_message' bildirimi ve push kuyruğu
--    kaydı durdurulur; tetikleyici yalnızca mesajı geçirir (return new).
--    Mesajın saklanması, sohbet akışı ve kullanıcı bildirimleri değişmez.
-- 2) admin_official_reply(...): yönetici @sigo adına yanıt verdiğinde diğer
--    yöneticilere yazılan 'official_inbox_reply' bildirimi ve push kuyruğu
--    kaydı kaldırılır. Yanıtın kullanıcıya teslimi, makbuzlar, denetim kaydı
--    (admin_log) ve dönen değer aynen korunur.

-- ---------------------------------------------------------------------------
-- 1) official_inbox_on_message: yönetici bildirimi/push üretmez
-- ---------------------------------------------------------------------------
create or replace function public.official_inbox_on_message()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  -- Yönetim panelindeki destek kutusu kaldırıldı; gelen mesaj için yöneticilere
  -- bildirim ya da push kuyruğu kaydı yazılmaz. Yalnızca mesajı geçirir.
  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 2) admin_official_reply: diğer yöneticilere bildirim/push yazmaz
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_reply(p_conversation_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_official uuid := public.official_account_user('sigo');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_peer uuid;
  v_username text;
  v_status public.account_status;
  v_delivered record;
begin
  perform public.admin_require('official_messages.send');

  if p_conversation_id is null or v_official is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  select cp.user_id
    into v_peer
    from public.conversation_participants cp
   where cp.conversation_id = p_conversation_id
     and cp.user_id <> v_official
   order by cp.joined_at
   limit 1;

  if v_peer is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  -- Sohbet gerçekten resmî hesabın olmalı.
  if not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_official
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  select pr.username, pp.status
    into v_username, v_status
    from public.profiles pr
    join public.profiles_private pp on pp.user_id = pr.id
   where pr.id = v_peer;

  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'account_not_active' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_peer and b.blocked_id = v_official)
       or (b.blocker_id = v_official and b.blocked_id = v_peer)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  select *
    into v_delivered
    from public.official_deliver(v_peer, 'manual', v_body, 'reply', v_uid);

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  -- Yanıt verildiğine göre bekleyen iletiler okunmuş sayılır. Resmî hesabın
  -- kendi makbuzlarına dokunulur; kullanıcının okundu durumu değişmez.
  -- Makbuzu olmayan iletiler de burada okundu olarak üretilir.
  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  select m.id, v_official, now(), now()
    from public.messages m
   where m.conversation_id = v_delivered.delivered_conversation_id
     and m.sender_id <> v_official
   on conflict do nothing;

  update public.message_receipts mr
     set delivered_at = coalesce(mr.delivered_at, now()),
         read_at = coalesce(mr.read_at, now())
    from public.messages answered
   where mr.message_id = answered.id
     and answered.conversation_id = v_delivered.delivered_conversation_id
     and mr.user_id = v_official
     and answered.sender_id <> v_official
     and mr.read_at is null;

  -- Destek kutusu yönetim panelinden kaldırıldı: diğer yöneticilere
  -- 'official_inbox_reply' bildirimi ve push kuyruğu kaydı yazılmaz.

  perform public.admin_log(
    'official_message.reply',
    'official_message',
    v_delivered.delivered_message_id::text,
    null,
    jsonb_build_object(
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'target_user_id', v_peer::text,
      'target_username', v_username,
      'body_preview', left(v_body, 160)
    ),
    'Resmî Sigo hesabından gelen kutusu yanıtı'
  );

  return jsonb_build_object(
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id,
    'target_user_id', v_peer,
    'target_username', v_username
  );
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270517000000', 'destek_inbox_admin_alerts_off')
on conflict (version) do update set name = excluded.name;
