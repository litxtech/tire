-- ===========================================================================
-- TEK TİP DESTEK / FASTCOIN SOHBETİ · Mesaj gizleme + destek kutusu
--
-- Amaç: Destek talepleri (@sigo resmî sohbetleri ve destek ticket'ları) ile
-- Fastcoin satıcı sohbetleri yönetim tarafında tek bir sohbet listesinde
-- gösterilecek. Yönetici her kanaldan gelen mesajı silebilmeli; silinen
-- mesajın gövdesi, eki, hediyesi, teklifi ve çevirileri temizlenmeli; kutu
-- sayaçları, önizlemeler ve kullanıcı ekranları silinen içeriği
-- göstermemelidir.
--
-- Canlı tanımlar esas alınmıştır:
--   1. `support_ticket_messages` tablosuna soft-delete kolonları eklenir.
--   2. `admin_get_support_ticket` / `get_my_support_ticket`: silinen mesajın
--      gövdesi null, eki boş dizi, deleted_at / deleted_for_all alanları
--      döner.
--   3. `admin_support_inbox` / `admin_support_inbox_stats` / `list_my_support_tickets`:
--      silinen ticket mesajları sayım, son aktivite ve önizlemelerden düşer;
--      resmî sohbetlerin son aktivite zamanları da silinen mesajları dışlar.
--   4. `admin_official_thread` / `admin_seller_thread`: silinen mesajın
--      gövdesi, hediyesi, teklifi, yanıt önizlemesi ve ekleri gizlenir.
--   5. `admin_seller_inbox`: silinen mesajlar son aktivite / bekleyen
--      hesabından düşer.
--   6. `admin_inbox_delete_message`: ticket / official / fastcoin kanalından
--      tek RPC ile mesaj siler; gövdeyi ve medya bağlantılarını veritabanından
--      temizler, çevirileri kaldırır, son mesaj önizlemesini geri alır ve
--      admin_audit_log'a yazar. Yetki kanala göre denetlenir:
--        ticket   -> support.manage
--        official -> official_messages.send
--        fastcoin -> seller_operator_require(seller_id, false)
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Ticket mesajlarına soft-delete kolonları
-- ---------------------------------------------------------------------------
alter table public.support_ticket_messages
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null,
  add column if not exists deleted_for_all boolean not null default false;

-- ---------------------------------------------------------------------------
-- 2) Silme RPC'si
-- ---------------------------------------------------------------------------
create or replace function public.admin_inbox_delete_message(
  p_kind text,
  p_target_id uuid,
  p_message_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_kind text := lower(btrim(coalesce(p_kind, '')));
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 300), '');
  v_ticket_msg public.support_ticket_messages;
  v_row public.messages;
  v_conv public.conversations;
  v_prev public.messages;
  v_official uuid;
  v_seller_user uuid;
  v_before jsonb;
  v_after jsonb;
begin
  if v_kind not in ('ticket', 'official', 'fastcoin') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_target_id is null or p_message_id is null then
    raise exception 'message_not_found' using errcode = 'P0002';
  end if;

  -- -------------------------------------------------------------------------
  -- Ticket
  -- -------------------------------------------------------------------------
  if v_kind = 'ticket' then
    perform public.admin_require('support.manage');

    select * into v_ticket_msg
      from public.support_ticket_messages m
     where m.id = p_message_id
       and m.ticket_id = p_target_id
     for update;

    if not found then
      raise exception 'message_not_found' using errcode = 'P0002';
    end if;

    if v_ticket_msg.deleted_at is not null or coalesce(v_ticket_msg.deleted_for_all, false) then
      return jsonb_build_object(
        'ok', true, 'kind', 'ticket', 'message_id', p_message_id,
        'ticket_id', p_target_id, 'already_deleted', true
      );
    end if;

    v_before := jsonb_build_object(
      'ticket_id', v_ticket_msg.ticket_id::text,
      'author_id', v_ticket_msg.author_id::text,
      'author_role', v_ticket_msg.author_role,
      'body_preview', left(coalesce(v_ticket_msg.body, ''), 160),
      'attachment_count', jsonb_array_length(coalesce(v_ticket_msg.attachments, '[]'::jsonb))
    );

    -- Gövdeyi boşalt: kullanıcı tarafında RLS ile doğrudan okunsa bile eski
    -- içerik kalmaz. Kontrol kısıtı body uzunluğu >= 1 istediği için tek boşluk.
    update public.support_ticket_messages
       set body = ' ',
           attachments = '[]'::jsonb,
           deleted_at = now(),
           deleted_by = v_uid,
           deleted_for_all = true
     where id = p_message_id;

    delete from public.user_ticket_message_translations
     where ticket_message_id = p_message_id;
    delete from public.admin_ticket_message_translations
     where ticket_message_id = p_message_id;

    update public.support_tickets s
       set last_message_at = greatest(
             s.created_at,
             coalesce((
               select max(m.created_at)
                 from public.support_ticket_messages m
                where m.ticket_id = s.id
                  and m.deleted_at is null
                  and not coalesce(m.deleted_for_all, false)
             ), s.created_at)
           )
     where s.id = p_target_id;

    v_after := jsonb_build_object(
      'ticket_id', p_target_id::text,
      'deleted_at', now(),
      'deleted_by', v_uid::text
    );

    perform public.admin_log(
      'support_ticket_message_deleted',
      'support_ticket_messages',
      p_message_id::text,
      v_before,
      v_after,
      v_reason
    );

    return jsonb_build_object(
      'ok', true, 'kind', 'ticket', 'message_id', p_message_id,
      'ticket_id', p_target_id, 'already_deleted', false
    );
  end if;

  -- -------------------------------------------------------------------------
  -- Resmî @sigo sohbeti ve Fastcoin satıcı sohbeti
  -- -------------------------------------------------------------------------
  if v_kind = 'official' then
    perform public.admin_require('official_messages.send');

    v_official := public.official_account_user('sigo');
    if v_official is null or not exists (
      select 1
        from public.conversation_participants cp
       where cp.conversation_id = p_target_id
         and cp.user_id = v_official
    ) then
      raise exception 'conversation_not_found' using errcode = 'P0002';
    end if;

    select * into v_row
      from public.messages m
     where m.id = p_message_id
       and m.conversation_id = p_target_id
     for update;

    if not found then
      raise exception 'message_not_found' using errcode = 'P0002';
    end if;
  else
    perform public.seller_operator_require(p_target_id, false);

    select s.user_id into v_seller_user
      from public.sellers s
     where s.id = p_target_id;

    if v_seller_user is null then
      raise exception 'seller_not_found' using errcode = 'P0002';
    end if;

    select * into v_row
      from public.messages m
     where m.id = p_message_id
     for update;

    if not found then
      raise exception 'message_not_found' using errcode = 'P0002';
    end if;

    if not exists (
      select 1
        from public.conversation_participants cp
       where cp.conversation_id = v_row.conversation_id
         and cp.user_id = v_seller_user
    ) then
      raise exception 'conversation_not_found' using errcode = 'P0002';
    end if;
  end if;

  if v_row.deleted_at is not null or v_row.deleted_for_all then
    return jsonb_build_object(
      'ok', true, 'kind', v_kind, 'message_id', p_message_id,
      'conversation_id', v_row.conversation_id, 'already_deleted', true
    );
  end if;

  v_before := jsonb_build_object(
    'conversation_id', v_row.conversation_id::text,
    'sender_id', v_row.sender_id::text,
    'kind', v_row.kind,
    'body_preview', left(coalesce(v_row.body, ''), 160),
    'has_gift', v_row.gift is not null,
    'has_offer', v_row.seller_offer is not null
  );

  -- İçeriği ve medya bağlantılarını gerçekten temizle; bayraklar tüm
  -- istemcilerde "silinmiş mesaj" görünümünü sürdürür.
  update public.messages
     set deleted_at = now(),
         deleted_for_all = true,
         deleted_by_moderator = true,
         body = null,
         gift = null,
         seller_offer = null,
         mentions = null,
         pinned_at = null,
         call = null
   where id = p_message_id;

  delete from public.message_attachments
   where message_id = p_message_id;
  delete from public.message_translations
   where message_id = p_message_id;
  delete from public.admin_official_message_translations
   where message_id = p_message_id;

  -- Sohbetin son mesajı silindiyse önizleme ve sıralama önceki canlı mesaja
  -- çekilir; başka mesaj kalmadıysa önizleme boşaltılır.
  select * into v_conv
    from public.conversations c
   where c.id = v_row.conversation_id
   for update;

  if v_conv.id is not null and v_conv.last_message_at = v_row.created_at then
    select * into v_prev
      from public.messages m
     where m.conversation_id = v_row.conversation_id
       and m.id <> p_message_id
       and m.deleted_at is null
       and not m.deleted_for_all
     order by m.created_at desc, m.id desc
     limit 1;

    if v_prev.id is not null then
      update public.conversations
         set last_message_at = v_prev.created_at,
             last_message_preview = left(coalesce(v_prev.body, ''), 140),
             last_message_kind = v_prev.kind
       where id = v_row.conversation_id;
    else
      update public.conversations
         set last_message_preview = null
       where id = v_row.conversation_id;
    end if;
  end if;

  v_after := jsonb_build_object(
    'conversation_id', v_row.conversation_id::text,
    'deleted_at', now(),
    'deleted_by', v_uid::text
  );

  perform public.admin_log(
    case when v_kind = 'official' then 'official_message.deleted' else 'seller_message.deleted' end,
    case when v_kind = 'official' then 'official_message' else 'seller_message' end,
    p_message_id::text,
    v_before, v_after, v_reason
  );

  return jsonb_build_object(
    'ok', true, 'kind', v_kind, 'message_id', p_message_id,
    'conversation_id', v_row.conversation_id, 'already_deleted', false
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3) Yönetici ticket detayı — silinen mesaj gizlenir
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_support_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_ticket jsonb;
  v_messages jsonb;
begin
  perform public.admin_require('support.view');

  select to_jsonb(t) into v_ticket
  from (
    select
      s.*, pr.username, pr.country_code,
      ap.username as assigned_username,
      public.vip_active_for(s.user_id) as is_vip,
      (s.status not in ('resolved', 'closed') and public.vip_entitled(s.user_id, 'vip_support_priority')) as priority,
      case when public.admin_has_permission('users.email.view')
        then (select u.email from auth.users u where u.id = s.user_id) else null end as email
    from public.support_tickets s
    join public.profiles pr on pr.id = s.user_id
    left join public.profiles ap on ap.id = s.assigned_to
    where s.id = p_ticket_id
  ) t;

  if v_ticket is null then
    raise exception 'ticket_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'author_id', m.author_id,
    'author_role', m.author_role,
    'author_username', (select p.username from public.profiles p where p.id = m.author_id),
    'body', case when m.deleted_at is not null or coalesce(m.deleted_for_all, false) then null else m.body end,
    'created_at', m.created_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', coalesce(m.deleted_for_all, false) or m.deleted_at is not null,
    'attachments', case when m.deleted_at is not null or coalesce(m.deleted_for_all, false)
      then '[]'::jsonb else coalesce(m.attachments, '[]'::jsonb) end
  ) order by m.created_at), '[]'::jsonb)
  into v_messages
  from public.support_ticket_messages m
  where m.ticket_id = p_ticket_id;

  return jsonb_build_object('ticket', v_ticket, 'messages', v_messages);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) Kullanıcı ticket detayı — silinen mesaj gizlenir
-- ---------------------------------------------------------------------------
create or replace function public.get_my_support_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_ticket jsonb;
  v_messages jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select to_jsonb(t) into v_ticket
  from (
    select id, category, subject, status, last_message_at, created_at, updated_at, closed_at
    from public.support_tickets
    where id = p_ticket_id and user_id = v_uid
  ) t;

  if v_ticket is null then
    raise exception 'ticket_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'author_role', m.author_role,
    'body', case when m.deleted_at is not null or coalesce(m.deleted_for_all, false) then null else m.body end,
    'created_at', m.created_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', coalesce(m.deleted_for_all, false) or m.deleted_at is not null,
    'attachments', case when m.deleted_at is not null or coalesce(m.deleted_for_all, false)
      then '[]'::jsonb else coalesce(m.attachments, '[]'::jsonb) end
  ) order by m.created_at), '[]'::jsonb)
  into v_messages
  from public.support_ticket_messages m
  where m.ticket_id = p_ticket_id;

  return jsonb_build_object('ticket', v_ticket, 'messages', v_messages);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) Kullanıcı ticket listesi — silinen mesajları sayma
-- ---------------------------------------------------------------------------
create or replace function public.list_my_support_tickets()
returns jsonb
language plpgsql
stable security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.last_message_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id, s.category, s.subject, s.status, s.last_message_at,
      s.created_at, s.updated_at, s.closed_at,
      (select count(*) from public.support_ticket_messages m
        where m.ticket_id = s.id
          and m.deleted_at is null
          and not coalesce(m.deleted_for_all, false)) as message_count
    from public.support_tickets s
    where s.user_id = v_uid
  ) t;

  return v_rows;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 6) Destek kutusu — silinen mesajlar sayılmaz, önizlenmez
-- ---------------------------------------------------------------------------
create or replace function public.admin_support_inbox(
  p_kind text default 'all',
  p_scope text default 'attention',
  p_ticket_status text default null,
  p_assigned_to_me boolean default false,
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table(
  kind text, id uuid, user_id uuid, username text, first_name text,
  last_name text, avatar_url text, gender text, country_code text,
  account_status text, is_online boolean, last_seen_at timestamptz,
  subject text, category text, ticket_status text, assigned_to uuid,
  assigned_username text, is_vip boolean, priority boolean,
  inbound_count integer, unread_count integer, message_count integer,
  last_inbound_at timestamptz, last_reply_at timestamptz,
  last_message_at timestamptz, last_preview text, waiting boolean,
  total bigint
)
language plpgsql
stable security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_official uuid;
  v_term text;
  v_kind text;
  v_scope text;
  v_limit integer;
  v_offset integer;
  v_see_official boolean;
  v_see_tickets boolean;
begin
  v_see_official := public.admin_has_permission('official_messages.view');
  v_see_tickets := public.admin_has_permission('support.view');

  if not v_see_official and not v_see_tickets then
    perform public.admin_require('support.view');
  end if;

  v_official := case when v_see_official then public.official_account_user('sigo') else null end;
  v_term := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_kind := lower(btrim(coalesce(nullif(p_kind, ''), 'all')));
  v_scope := lower(btrim(coalesce(nullif(p_scope, ''), 'attention')));
  v_limit := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset := greatest(0, coalesce(p_offset, 0));

  if v_kind not in ('all', 'official', 'ticket') then
    v_kind := 'all';
  end if;
  if v_scope not in ('all', 'attention', 'inbox', 'waiting', 'unread', 'answered', 'engaged') then
    v_scope := 'attention';
  end if;

  return query
  with chats as (
    select cp.conversation_id
      from public.conversation_participants cp
     where cp.user_id = v_official
  ),
  chat_peers as (
    select distinct on (cp.conversation_id) cp.conversation_id, cp.user_id as peer_user_id
      from public.conversation_participants cp
     where cp.conversation_id in (select c.conversation_id from chats c)
       and cp.user_id <> v_official
     order by cp.conversation_id, cp.joined_at
  ),
  chat_stats as (
    select
      m.conversation_id,
      count(*) filter (
        where m.sender_id <> v_official and not m.deleted_for_all and m.deleted_at is null
      )::integer as inbound_count,
      count(*) filter (
        where m.sender_id <> v_official
          and not m.deleted_for_all
          and m.deleted_at is null
          and mr.read_at is null
      )::integer as unread_count,
      count(*) filter (where not m.deleted_for_all and m.deleted_at is null)::integer as message_count,
      max(m.created_at) filter (
        where m.sender_id <> v_official and not m.deleted_for_all and m.deleted_at is null
      ) as last_inbound_at,
      max(m.created_at) filter (
        where m.sender_id = v_official and not m.deleted_for_all and m.deleted_at is null
      ) as last_reply_at
      from public.messages m
      join chats ch on ch.conversation_id = m.conversation_id
      left join public.message_receipts mr
        on mr.message_id = m.id and mr.user_id = v_official
     group by m.conversation_id
  ),
  chat_last_out as (
    select distinct on (m.conversation_id)
      m.conversation_id,
      m.id as message_id,
      lower(coalesce(oml.template, '')) as template
      from public.messages m
      join chats ch on ch.conversation_id = m.conversation_id
      left join public.official_message_log oml on oml.message_id = m.id
     where m.sender_id = v_official
       and not m.deleted_for_all
       and m.deleted_at is null
     order by m.conversation_id, m.created_at desc, m.id desc
  ),
  ticket_stats as (
    select
      m.ticket_id,
      count(*) filter (where m.author_role = 'user')::integer as inbound_count,
      count(*)::integer as message_count,
      max(m.created_at) filter (where m.author_role = 'user') as last_user_at,
      max(m.created_at) filter (where m.author_role = 'admin') as last_admin_at
      from public.support_ticket_messages m
     where m.deleted_at is null
       and not coalesce(m.deleted_for_all, false)
     group by m.ticket_id
  ),
  ticket_previews as (
    select distinct on (m.ticket_id) m.ticket_id, left(m.body, 140) as last_preview
      from public.support_ticket_messages m
     where m.deleted_at is null
       and not coalesce(m.deleted_for_all, false)
     order by m.ticket_id, m.created_at desc, m.id desc
  ),
  official_rows as (
    select
      'official'::text as kind,
      c.id,
      pr.peer_user_id as user_id,
      p.username::text,
      p.first_name::text,
      p.last_name::text,
      p.avatar_url::text,
      p.gender::text,
      p.country_code::text,
      pp.status::text as account_status,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      up.last_seen_at,
      null::text as subject,
      null::text as category,
      null::text as ticket_status,
      null::uuid as assigned_to,
      null::text as assigned_username,
      public.vip_active_for(pr.peer_user_id) as is_vip,
      false as priority,
      coalesce(s.inbound_count, 0) as inbound_count,
      coalesce(s.unread_count, 0) as unread_count,
      coalesce(s.message_count, 0) as message_count,
      s.last_inbound_at,
      s.last_reply_at,
      c.last_message_at,
      c.last_message_preview::text as last_preview,
      coalesce(s.inbound_count, 0) > 0
        and (s.last_reply_at is null or s.last_inbound_at > s.last_reply_at) as waiting,
      coalesce(s.inbound_count, 0) > 0
        and s.last_reply_at is not null
        and s.last_inbound_at <= s.last_reply_at
        and coalesce(lo.template, '') in ('reply', 'manual', 'publisher_message') as engaged
      from chats ch
      join public.conversations c on c.id = ch.conversation_id
      join chat_peers pr on pr.conversation_id = c.id
      join public.profiles p on p.id = pr.peer_user_id
      join public.profiles_private pp on pp.user_id = pr.peer_user_id
      left join public.user_presence up on up.user_id = pr.peer_user_id
      left join chat_stats s on s.conversation_id = c.id
      left join chat_last_out lo on lo.conversation_id = c.id
  ),
  ticket_rows as (
    select
      'ticket'::text as kind,
      s.id,
      s.user_id,
      p.username::text,
      p.first_name::text,
      p.last_name::text,
      p.avatar_url::text,
      p.gender::text,
      p.country_code::text,
      pp.status::text as account_status,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      up.last_seen_at,
      s.subject::text,
      s.category::text,
      s.status::text as ticket_status,
      s.assigned_to,
      ap.username::text as assigned_username,
      public.vip_active_for(s.user_id) as is_vip,
      (s.status not in ('resolved', 'closed')
        and public.vip_entitled(s.user_id, 'vip_support_priority')) as priority,
      coalesce(ts.inbound_count, 0) as inbound_count,
      0 as unread_count,
      coalesce(ts.message_count, 0) as message_count,
      ts.last_user_at as last_inbound_at,
      ts.last_admin_at as last_reply_at,
      s.last_message_at,
      tp.last_preview,
      coalesce(ts.inbound_count, 0) > 0
        and s.status not in ('resolved', 'closed')
        and (ts.last_admin_at is null or ts.last_user_at > ts.last_admin_at) as waiting,
      coalesce(ts.inbound_count, 0) > 0
        and s.status not in ('resolved', 'closed')
        and ts.last_admin_at is not null
        and ts.last_user_at <= ts.last_admin_at as engaged
      from public.support_tickets s
      join public.profiles p on p.id = s.user_id
      join public.profiles_private pp on pp.user_id = s.user_id
      left join public.profiles ap on ap.id = s.assigned_to
      left join public.user_presence up on up.user_id = s.user_id
      left join ticket_stats ts on ts.ticket_id = s.id
      left join ticket_previews tp on tp.ticket_id = s.id
     where v_see_tickets
  ),
  merged as (
    select * from official_rows
    union all
    select * from ticket_rows
  )
  select
    m.kind,
    m.id,
    m.user_id,
    m.username,
    m.first_name,
    m.last_name,
    m.avatar_url,
    m.gender,
    m.country_code,
    m.account_status,
    m.is_online,
    m.last_seen_at,
    m.subject,
    m.category,
    m.ticket_status,
    m.assigned_to,
    m.assigned_username,
    m.is_vip,
    m.priority,
    m.inbound_count,
    m.unread_count,
    m.message_count,
    m.last_inbound_at,
    m.last_reply_at,
    m.last_message_at,
    m.last_preview,
    m.waiting,
    count(*) over ()
  from merged m
  where (v_kind = 'all' or m.kind = v_kind)
    and (
      case v_scope
        when 'all' then true
        when 'unread' then m.unread_count > 0
        when 'answered' then m.inbound_count > 0 and not m.waiting
        when 'engaged' then m.engaged
        else m.waiting
      end
    )
    and (
      m.kind <> 'ticket'
      or nullif(btrim(coalesce(p_ticket_status, '')), '') is null
      or m.ticket_status = btrim(p_ticket_status)
    )
    and (
      m.kind <> 'ticket'
      or not coalesce(p_assigned_to_me, false)
      or m.assigned_to = (select auth.uid())
    )
    and (
      v_term is null
      or lower(coalesce(m.username, '')) like '%' || v_term || '%'
      or lower(coalesce(m.first_name, '')) like '%' || v_term || '%'
      or lower(coalesce(m.last_name, '')) like '%' || v_term || '%'
      or lower(coalesce(m.subject, '')) like '%' || v_term || '%'
      or m.id::text ilike '%' || v_term || '%'
    )
  order by
    coalesce(m.last_inbound_at, m.last_message_at) desc nulls last,
    m.kind,
    m.id
  limit v_limit
  offset v_offset;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 7) Destek kutusu istatistikleri — silinen mesajları dışla
-- ---------------------------------------------------------------------------
create or replace function public.admin_support_inbox_stats()
returns jsonb
language plpgsql
stable security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_official uuid;
  v_see_tickets boolean;
  v_out jsonb;
begin
  v_see_tickets := public.admin_has_permission('support.view');

  if not public.admin_has_permission('support.view')
     and not public.admin_has_permission('official_messages.view') then
    perform public.admin_require('support.view');
  end if;

  v_official := case
    when public.admin_has_permission('official_messages.view')
      then public.official_account_user('sigo')
    else null
  end;

  with chat_peers as (
    select distinct on (cp.conversation_id) cp.conversation_id, cp.user_id as peer_user_id
      from public.conversation_participants cp
     where cp.user_id = v_official
     order by cp.conversation_id, cp.joined_at
  ),
  chat_stats as (
    select
      m.conversation_id,
      count(*) filter (
        where m.sender_id <> v_official and not m.deleted_for_all and m.deleted_at is null
      )::integer as inbound_count,
      count(*) filter (
        where m.sender_id <> v_official
          and not m.deleted_for_all
          and m.deleted_at is null
          and mr.read_at is null
      )::integer as unread_count,
      max(m.created_at) filter (
        where m.sender_id <> v_official and not m.deleted_for_all and m.deleted_at is null
      ) as last_inbound_at,
      max(m.created_at) filter (
        where m.sender_id = v_official and not m.deleted_for_all and m.deleted_at is null
      ) as last_reply_at
      from public.messages m
      join chat_peers cp on cp.conversation_id = m.conversation_id
      left join public.message_receipts mr
        on mr.message_id = m.id and mr.user_id = v_official
     group by m.conversation_id
  ),
  ticket_flags as (
    select
      s.id,
      s.status,
      (select count(*) from public.support_ticket_messages m
        where m.ticket_id = s.id and m.author_role = 'user'
          and m.deleted_at is null and not coalesce(m.deleted_for_all, false)) as user_messages,
      (select max(m.created_at) from public.support_ticket_messages m
        where m.ticket_id = s.id and m.author_role = 'admin'
          and m.deleted_at is null and not coalesce(m.deleted_for_all, false)) as last_admin_at,
      (select max(m.created_at) from public.support_ticket_messages m
        where m.ticket_id = s.id and m.author_role = 'user'
          and m.deleted_at is null and not coalesce(m.deleted_for_all, false)) as last_user_at
      from public.support_tickets s
     where v_see_tickets
  )
  select jsonb_build_object(
    'threads', (select count(*) from chat_peers),
    'inbound', (select coalesce(sum(inbound_count), 0) from chat_stats),
    'unread', (select coalesce(sum(unread_count), 0) from chat_stats),
    'waiting_threads', (
      select count(*) from chat_stats
       where inbound_count > 0 and (last_reply_at is null or last_inbound_at > last_reply_at)
    ),
    'tickets', case when v_see_tickets then (select count(*) from ticket_flags) else null end,
    'tickets_open', case when v_see_tickets then (
      select count(*) from ticket_flags where status = 'open') else null end,
    'tickets_active', case when v_see_tickets then (
      select count(*) from ticket_flags where status not in ('resolved', 'closed')) else null end,
    'tickets_waiting', case when v_see_tickets then (
      select count(*) from ticket_flags
       where status not in ('resolved', 'closed')
         and user_messages > 0
         and (last_admin_at is null or last_user_at > last_admin_at)) else null end,
    'last_inbound_at', (
      select greatest(
        (select max(last_inbound_at) from chat_stats),
        (select max(last_user_at) from ticket_flags)
      )
    )
  ) into v_out;

  return coalesce(v_out, '{}'::jsonb);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 8) Resmî @sigo thread — silinen mesajın içeriği/ekleri dönmez
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_thread(
  p_conversation_id uuid,
  p_limit integer default 200
)
returns table(
  message_id uuid, conversation_id uuid, sender_id uuid,
  is_from_official boolean, body text, kind text, gift jsonb,
  created_at timestamptz, edited_at timestamptz, deleted_for_all boolean,
  reply_to_body text, attachments jsonb, is_read boolean,
  peer_user_id uuid, peer_username text, peer_first_name text,
  peer_last_name text, peer_avatar_url text, peer_gender text,
  peer_country_code text, peer_account_status text, peer_is_online boolean,
  peer_last_seen_at timestamptz
)
language plpgsql
stable security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_official uuid;
begin
  perform public.admin_require('official_messages.view');

  v_official := public.official_account_user('sigo');

  if p_conversation_id is null or v_official is null or not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_official
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  return query
  with peer as (
    select cp.user_id as peer_user_id
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id <> v_official
    order by cp.joined_at
    limit 1
  ),
  recent as (
    select m.*
    from public.messages m
    where m.conversation_id = p_conversation_id
    order by m.created_at desc, m.id desc
    limit least(greatest(coalesce(p_limit, 200), 1), 500)
  )
  select
    r.id,
    r.conversation_id,
    r.sender_id,
    r.sender_id = v_official,
    case when r.deleted_for_all or r.deleted_at is not null then null else r.body end,
    r.kind,
    case when r.deleted_for_all or r.deleted_at is not null then null else r.gift end,
    r.created_at,
    r.edited_at,
    r.deleted_for_all or r.deleted_at is not null,
    (select left(rb.body, 140) from public.messages rb
      where rb.id = r.reply_to_id
        and rb.deleted_at is null
        and not rb.deleted_for_all),
    case
      when r.deleted_for_all or r.deleted_at is not null then '[]'::jsonb
      else coalesce(
        (
          select jsonb_agg(
                   jsonb_build_object(
                     'kind', a.kind,
                     'url', a.url,
                     'file_name', a.file_name,
                     'width', a.width,
                     'height', a.height
                   )
                   order by a.created_at
                 )
          from public.message_attachments a
          where a.message_id = r.id
        ),
        '[]'::jsonb
      )
    end,
    case
      when r.sender_id = v_official then true
      when r.deleted_for_all or r.deleted_at is not null then true
      else mr.read_at is not null
    end,
    pe.peer_user_id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    p.gender,
    p.country_code::text,
    pp.status::text,
    coalesce(up.last_seen_at > now() - interval '2 minutes', false),
    up.last_seen_at
  from recent r
  cross join peer pe
  left join public.profiles p on p.id = pe.peer_user_id
  left join public.profiles_private pp on pp.user_id = pe.peer_user_id
  left join public.user_presence up on up.user_id = pe.peer_user_id
  left join public.message_receipts mr
    on mr.message_id = r.id and mr.user_id = v_official
  order by r.created_at asc, r.id asc;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 9) Fastcoin satıcı thread — silinen mesajın içeriği/ekleri dönmez
-- ---------------------------------------------------------------------------
create or replace function public.admin_seller_thread(
  p_seller_id uuid,
  p_conversation_id uuid,
  p_limit integer default 200
)
returns table(
  message_id uuid, conversation_id uuid, sender_id uuid,
  is_from_seller boolean, body text, kind text, gift jsonb,
  seller_offer jsonb, created_at timestamptz, edited_at timestamptz,
  deleted_for_all boolean, reply_to_body text, attachments jsonb,
  is_read boolean, peer_user_id uuid, peer_username text,
  peer_first_name text, peer_last_name text, peer_avatar_url text,
  peer_gender text, peer_country_code text, peer_account_status text,
  peer_is_online boolean, peer_last_seen_at timestamptz
)
language plpgsql
stable security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_seller uuid;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select s.user_id into v_seller from public.sellers s where s.id = p_seller_id;

  if p_conversation_id is null or v_seller is null or not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_seller
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  return query
  with peer as (
    select cp.user_id as peer_user_id
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id <> v_seller
    order by cp.joined_at
    limit 1
  ),
  recent as (
    select m.*
    from public.messages m
    where m.conversation_id = p_conversation_id
    order by m.created_at desc, m.id desc
    limit least(greatest(coalesce(p_limit, 200), 1), 500)
  )
  select
    r.id,
    r.conversation_id,
    r.sender_id,
    r.sender_id = v_seller,
    case when r.deleted_for_all or r.deleted_at is not null then null else r.body end,
    r.kind,
    case when r.deleted_for_all or r.deleted_at is not null then null else r.gift end,
    case when r.deleted_for_all or r.deleted_at is not null then null else r.seller_offer end,
    r.created_at,
    r.edited_at,
    r.deleted_for_all or r.deleted_at is not null,
    (select left(rb.body, 140) from public.messages rb
      where rb.id = r.reply_to_id
        and rb.deleted_at is null
        and not rb.deleted_for_all),
    case
      when r.deleted_for_all or r.deleted_at is not null then '[]'::jsonb
      else coalesce(
        (
          select jsonb_agg(
                   jsonb_build_object(
                     'kind', a.kind,
                     'url', a.url,
                     'file_name', a.file_name,
                     'width', a.width,
                     'height', a.height
                   )
                   order by a.created_at
                 )
          from public.message_attachments a
          where a.message_id = r.id
        ),
        '[]'::jsonb
      )
    end,
    case
      when r.sender_id = v_seller then true
      when r.deleted_for_all or r.deleted_at is not null then true
      else mr.read_at is not null
    end,
    pe.peer_user_id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    p.gender,
    p.country_code::text,
    pp.status::text,
    coalesce(up.last_seen_at > now() - interval '2 minutes', false),
    up.last_seen_at
  from recent r
  cross join peer pe
  left join public.profiles p on p.id = pe.peer_user_id
  left join public.profiles_private pp on pp.user_id = pe.peer_user_id
  left join public.user_presence up on up.user_id = pe.peer_user_id
  left join public.message_receipts mr
    on mr.message_id = r.id and mr.user_id = v_seller
  order by r.created_at asc, r.id asc;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 10) Fastcoin satıcı kutusu — silinen mesajlar son aktiviteden düşer
-- ---------------------------------------------------------------------------
create or replace function public.admin_seller_inbox(
  p_seller_id uuid,
  p_scope text default 'inbox',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table(
  conversation_id uuid, peer_user_id uuid, username text,
  first_name text, last_name text, avatar_url text, gender text,
  country_code text, account_status text, is_online boolean,
  last_seen_at timestamptz, inbound_count integer, unread_count integer,
  last_inbound_at timestamptz, last_reply_at timestamptz,
  last_message_at timestamptz, last_preview text, waiting boolean,
  open_orders integer, total bigint
)
language plpgsql
stable security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_seller uuid;
  v_term text;
begin
  perform public.seller_operator_require(p_seller_id, false);

  select s.user_id into v_seller from public.sellers s where s.id = p_seller_id;
  v_term := nullif(lower(btrim(coalesce(p_search, ''))), '');

  if v_seller is null then
    return;
  end if;

  return query
  with mine as (
    select cp.conversation_id
    from public.conversation_participants cp
    where cp.user_id = v_seller
  ),
  peers as (
    select distinct on (cp.conversation_id) cp.conversation_id, cp.user_id as peer_user_id
    from public.conversation_participants cp
    where cp.conversation_id in (select m.conversation_id from mine m)
      and cp.user_id <> v_seller
    order by cp.conversation_id, cp.joined_at
  ),
  stats as (
    select
      m.conversation_id,
      count(*) filter (
        where m.sender_id <> v_seller
          and not m.deleted_for_all
          and m.deleted_at is null
      )::integer as inbound_count,
      count(*) filter (
        where m.sender_id <> v_seller
          and not m.deleted_for_all
          and m.deleted_at is null
          and mr.read_at is null
      )::integer as unread_count,
      max(m.created_at) filter (
        where m.sender_id <> v_seller
          and not m.deleted_for_all
          and m.deleted_at is null
      ) as last_inbound_at,
      max(m.created_at) filter (
        where m.sender_id = v_seller
          and not m.deleted_for_all
          and m.deleted_at is null
      ) as last_reply_at
    from public.messages m
    join mine mn on mn.conversation_id = m.conversation_id
    left join public.message_receipts mr
      on mr.message_id = m.id and mr.user_id = v_seller
    group by m.conversation_id
  ),
  ord as (
    select
      o.conversation_id,
      count(*) filter (where o.status in ('awaiting_payment', 'receipt_sent'))::integer as open_orders
    from public.seller_orders o
    where o.seller_id = p_seller_id
    group by o.conversation_id
  )
  select
    c.id,
    pr.peer_user_id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    p.gender,
    p.country_code::text,
    pp.status::text,
    coalesce(up.last_seen_at > now() - interval '2 minutes', false),
    up.last_seen_at,
    coalesce(s.inbound_count, 0),
    coalesce(s.unread_count, 0),
    s.last_inbound_at,
    s.last_reply_at,
    c.last_message_at,
    c.last_message_preview,
    coalesce(s.inbound_count, 0) > 0
      and (s.last_reply_at is null or s.last_inbound_at > s.last_reply_at),
    coalesce(od.open_orders, 0),
    count(*) over ()
  from mine mn
  join public.conversations c on c.id = mn.conversation_id
  join peers pr on pr.conversation_id = c.id
  join public.profiles p on p.id = pr.peer_user_id
  join public.profiles_private pp on pp.user_id = pr.peer_user_id
  left join public.user_presence up on up.user_id = pr.peer_user_id
  left join stats s on s.conversation_id = c.id
  left join ord od on od.conversation_id = c.id
  where (
    v_term is null
    or p.username_lower like '%' || v_term || '%'
    or lower(coalesce(p.first_name, '')) like '%' || v_term || '%'
    or lower(coalesce(p.last_name, '')) like '%' || v_term || '%'
  )
    and (
      case coalesce(nullif(btrim(p_scope), ''), 'inbox')
        when 'all' then true
        when 'unread' then coalesce(s.unread_count, 0) > 0
        when 'waiting' then coalesce(s.inbound_count, 0) > 0
          and (s.last_reply_at is null or s.last_inbound_at > s.last_reply_at)
        when 'orders' then coalesce(od.open_orders, 0) > 0
        else coalesce(s.inbound_count, 0) > 0
      end
    )
  order by
    coalesce(greatest(s.last_inbound_at, s.last_reply_at), c.last_message_at) desc nulls last,
    coalesce(s.unread_count, 0) desc,
    c.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 11) Yetki kabuğu
-- ---------------------------------------------------------------------------
revoke all on function public.admin_inbox_delete_message(text, uuid, uuid, text) from public, anon;
grant execute on function public.admin_inbox_delete_message(text, uuid, uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270616000000', 'unified_support_fastcoin_chat')
on conflict (version) do update set name = excluded.name;

commit;
