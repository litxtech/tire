begin;

-- ---------------------------------------------------------------------------
-- Destek gelen kutusu: yazılan saate göre sıralama + "Görüşülenler" kapsamı
--
-- Kullanıcı isteği (2026-12-27): @sigo'ya yazılan mesajlar yazılan saate göre
-- sıralanır; görüşülen (yanıtlanan) sohbetler aynı sayfada ayrı bölümde kalır,
-- yanıt bekleyenlerle karışmaz.
--
-- Önceki sıralama `priority > waiting > unread_count > zaman` idi; okunmamış
-- balonu fazla olan eski sohbet, 8 dakika önce yazılan yeni sohbetin önüne
-- geçiyordu (canlı örnek: danitha_02 en yeni yazmasına rağmen 6 saatlik
-- "test" sohbetlerinin altında kalıyordu). Yeni sıralama yalnızca zamana
-- bakar: coalesce(last_inbound_at, last_message_at) desc. Öncelik, bekleme
-- ve okunmamış sayısı sıralamayı artık bozmaz; satır rozetlerinde görünmeye
-- devam eder.
--
-- Yeni 'engaged' kapsamı ("görüşülenler"): kullanıcı yazmış, son söz
-- yöneticiden (beklemiyor) ve son yönetici mesajı otomatik/toplu değil.
--   • @sigo sohbetlerinde otomatik mesajlar official_message_log'da
--     'welcome' (karşılama) ya da 'broadcast' (toplu duyuru) şablonuyla
--     işaretlidir; günlükte yer almayan resmî mesajlar da otomatik sohbet
--     bildirimleridir (ör. eşleşme önerisi). Son resmî mesaj gerçek bir
--     yönetici mesajı ('reply'/'manual'/'publisher_message') değilse sohbet
--     "görüşülen" sayılmaz. Böylece toplu duyuru alan yüzlerce kişi bu
--     bölümü doldurmaz; yalnızca gerçekten yazışılmış sohbetler listelenir.
--   • Destek taleplerinde durum kapanmamış (resolved/closed değil) ve son
--     mesaj yöneticiden olmalıdır; kapanmış talepler "Talepler" sekmesinde
--     kalır.
-- İstemciler bu kapsamı yalnızca "Yanıt bekleyen" görünümünde, bekleyenlerin
-- altında ikinci bir liste olarak çağırır. 'attention', 'unread', 'answered'
-- ve 'all' kapsamlarının anlamı değişmez; yalnızca sıralamaları düzelir.
--
-- İmza değişmez: istemci sözleşmesi aynıdır, yalnızca yeni bir kapsam değeri
-- ('engaged') kabul edilir.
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
returns table (
  kind text,
  id uuid,
  user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  gender text,
  country_code text,
  account_status text,
  is_online boolean,
  last_seen_at timestamptz,
  subject text,
  category text,
  ticket_status text,
  assigned_to uuid,
  assigned_username text,
  is_vip boolean,
  priority boolean,
  inbound_count integer,
  unread_count integer,
  message_count integer,
  last_inbound_at timestamptz,
  last_reply_at timestamptz,
  last_message_at timestamptz,
  last_preview text,
  waiting boolean,
  total bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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

  -- İkisi de yoksa admin_require tanıdık hata koduyla 403 üretir.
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
    -- Yönetici kutusu yalnızca resmî hesabın katılımcısı olduğu sohbetlerdir.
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
      count(*)::integer as message_count,
      max(m.created_at) filter (where m.sender_id <> v_official) as last_inbound_at,
      max(m.created_at) filter (where m.sender_id = v_official) as last_reply_at
      from public.messages m
      join chats ch on ch.conversation_id = m.conversation_id
      left join public.message_receipts mr
        on mr.message_id = m.id and mr.user_id = v_official
     group by m.conversation_id
  ),
  -- Sohbetin son resmî mesajı ve şablonu. official_message_log'da 'welcome'
  -- (karşılama) ya da 'broadcast' (toplu duyuru) olan mesajlar otomatik
  -- sayılır. Günlükte hiç yer almayan resmî mesajlar da otomatik sohbet
  -- bildirimleridir (ör. eşleşme önerisi); yalnızca günlükte 'reply',
  -- 'manual' ya da 'publisher_message' şablonuyla duran mesajlar gerçek
  -- yönetici mesajıdır.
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
     group by m.ticket_id
  ),
  ticket_previews as (
    select distinct on (m.ticket_id) m.ticket_id, left(m.body, 140) as last_preview
      from public.support_ticket_messages m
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
  -- Yazılan saate göre: son kullanıcı mesajı en yeni olan üstte.
  order by
    coalesce(m.last_inbound_at, m.last_message_at) desc nulls last,
    m.kind,
    m.id
  limit v_limit
  offset v_offset;
end;
$$;

revoke all on function public.admin_support_inbox(text, text, text, boolean, text, integer, integer) from public;
grant execute on function public.admin_support_inbox(text, text, text, boolean, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Migration version row
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230750000', 'support_inbox_time_order_engaged')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
