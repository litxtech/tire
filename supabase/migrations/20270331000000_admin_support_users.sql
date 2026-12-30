begin;

-- ---------------------------------------------------------------------------
-- Destek: "mesajı olan kullanıcılar" sayısı ve listesi (kullanıcı bazlı görünüm)
--
-- Kullanıcı isteği (2026-12-28): Destek gelen kutusunda her mesaj satırında
-- kullanıcının mesaj sayısı görülsün; ayrıca bu alanda mesajı olan
-- kullanıcıların sayısı ve listesi olsun.
--
-- Mevcut admin_support_inbox SATIR bazlıdır: aynı kullanıcı birden fazla
-- konuşmada (ör. @sigo sohbeti + destek talebi) ayrı satır olarak çıkar ve
-- toplam sayıyı veremez. 1.621 konuşma için "kaç farklı kullanıcı yazdı"
-- sorusu istemcide sayılamaz, çünkü sayfalar sınırlıdır (p_limit <= 100).
--
-- Bu migration YENİ bir fonksiyon ekler; hiçbir mevcut fonksiyonun imzası ya
-- da davranışı değişmez. CTE iskeleti admin_support_inbox ile birebir aynıdır
-- (aynı 'chats' yetki sınırı, aynı inbound/unread/waiting tanımı), yalnızca
-- sonuç kullanıcı bazında toplanır:
--   • threads         : kullanıcının destek alanındaki konuşma + talep sayısı
--   • write_threads   : kullanıcının en az 1 mesaj yazdığı konuşma sayısı
--   • inbound         : kullanıcının yazdığı toplam mesaj sayısı
--   • unread          : yöneticinin okumadığı mesaj sayısı
--   • waiting_threads : yanıt bekleyen konuşma sayısı
--   • thread_samples  : en yeni 5 konuşma/talep (istemcide aç-kapa listesi ve
--                       doğrudan sohbeti açmak için; ikinci bir sorgu gerekmez)
--   • total           : pencere fonksiyonuyla filtreye uyan kullanıcı sayısı
--                       (istatistik kutusu bu değeri okur, ayrıca bir sayım
--                       fonksiyonuna gerek yoktur)
--
-- Kapsamlar: 'writers' (varsayılan; en az 1 mesaj yazanlar), 'waiting',
-- 'unread', 'all' (yazmasa da konuşması olanlar). Sıralama yazılan saate
-- göredir (en yeni üstte), admin_support_inbox ile aynı.
-- ---------------------------------------------------------------------------
create or replace function public.admin_support_users(
  p_scope text default 'writers',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  account_status text,
  is_online boolean,
  last_seen_at timestamptz,
  is_vip boolean,
  threads integer,
  write_threads integer,
  inbound integer,
  unread integer,
  waiting_threads integer,
  last_inbound_at timestamptz,
  last_preview text,
  thread_samples jsonb,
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
  v_scope := lower(btrim(coalesce(nullif(p_scope, ''), 'writers')));
  v_limit := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset := greatest(0, coalesce(p_offset, 0));

  if v_scope not in ('all', 'writers', 'waiting', 'unread') then
    v_scope := 'writers';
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
      max(m.created_at) filter (where m.sender_id <> v_official) as last_inbound_at,
      max(m.created_at) filter (where m.sender_id = v_official) as last_reply_at
      from public.messages m
      join chats ch on ch.conversation_id = m.conversation_id
      left join public.message_receipts mr
        on mr.message_id = m.id and mr.user_id = v_official
     group by m.conversation_id
  ),
  ticket_stats as (
    select
      m.ticket_id,
      count(*) filter (where m.author_role = 'user')::integer as inbound_count,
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
  -- Konuşma ve talep satırları, admin_support_inbox ile aynı tanımlarla.
  threads as (
    select
      'official'::text as kind,
      c.id,
      pr.peer_user_id as user_id,
      p.username::text as username,
      p.first_name::text as first_name,
      p.last_name::text as last_name,
      p.avatar_url::text as avatar_url,
      p.country_code::text as country_code,
      pp.status::text as account_status,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      up.last_seen_at,
      public.vip_active_for(pr.peer_user_id) as is_vip,
      null::text as subject,
      coalesce(s.inbound_count, 0) as inbound_count,
      coalesce(s.unread_count, 0) as unread_count,
      s.last_inbound_at,
      c.last_message_at,
      c.last_message_preview::text as last_preview,
      coalesce(s.inbound_count, 0) > 0
        and (s.last_reply_at is null or s.last_inbound_at > s.last_reply_at) as waiting
      from chats ch
      join public.conversations c on c.id = ch.conversation_id
      join chat_peers pr on pr.conversation_id = c.id
      join public.profiles p on p.id = pr.peer_user_id
      join public.profiles_private pp on pp.user_id = pr.peer_user_id
      left join public.user_presence up on up.user_id = pr.peer_user_id
      left join chat_stats s on s.conversation_id = c.id
    union all
    select
      'ticket'::text as kind,
      s.id,
      s.user_id,
      p.username::text,
      p.first_name::text,
      p.last_name::text,
      p.avatar_url::text,
      p.country_code::text,
      pp.status::text,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false),
      up.last_seen_at,
      public.vip_active_for(s.user_id),
      s.subject::text,
      coalesce(ts.inbound_count, 0),
      0,
      ts.last_user_at,
      s.last_message_at,
      tp.last_preview,
      coalesce(ts.inbound_count, 0) > 0
        and s.status not in ('resolved', 'closed')
        and (ts.last_admin_at is null or ts.last_user_at > ts.last_admin_at)
      from public.support_tickets s
      join public.profiles p on p.id = s.user_id
      join public.profiles_private pp on pp.user_id = s.user_id
      left join public.user_presence up on up.user_id = s.user_id
      left join ticket_stats ts on ts.ticket_id = s.id
      left join ticket_previews tp on tp.ticket_id = s.id
     where v_see_tickets
  ),
  user_agg as (
    select
      t.user_id,
      count(*)::integer as threads,
      count(*) filter (where t.inbound_count > 0)::integer as write_threads,
      coalesce(sum(t.inbound_count), 0)::integer as inbound,
      coalesce(sum(t.unread_count), 0)::integer as unread,
      count(*) filter (where t.waiting)::integer as waiting_threads,
      max(t.last_inbound_at) as last_inbound_at,
      bool_or(t.is_vip) as is_vip
      from threads t
     group by t.user_id
  ),
  -- Kimlik bilgileri ve son yazılan mesajın önizlemesi: kullanıcının en yeni
  -- kullanıcı mesajı olan satırı esas alınır (yazmadıysa en yeni satırı).
  user_pick as (
    select distinct on (t.user_id)
      t.user_id,
      t.username,
      t.first_name,
      t.last_name,
      t.avatar_url,
      t.country_code,
      t.account_status,
      t.is_online,
      t.last_seen_at,
      t.last_preview
      from threads t
     order by
      t.user_id,
      (t.inbound_count > 0) desc,
      coalesce(t.last_inbound_at, t.last_message_at) desc nulls last
  ),
  -- Aç-kapa listesi: kullanıcının en yeni 5 konuşması/talebi.
  user_samples as (
    select
      r.user_id,
      jsonb_agg(
        jsonb_build_object(
          'kind', r.kind,
          'id', r.id,
          'subject', r.subject,
          'preview', r.last_preview,
          'inbound', r.inbound_count,
          'unread', r.unread_count,
          'waiting', r.waiting,
          'at', coalesce(r.last_inbound_at, r.last_message_at)
        )
        order by coalesce(r.last_inbound_at, r.last_message_at) desc nulls last
      ) as thread_samples
      from (
        select t.*, row_number() over (
          partition by t.user_id
          order by coalesce(t.last_inbound_at, t.last_message_at) desc nulls last, t.kind, t.id
        ) as rn
          from threads t
      ) r
     where r.rn <= 5
     group by r.user_id
  )
  select
    a.user_id,
    k.username,
    k.first_name,
    k.last_name,
    k.avatar_url,
    k.country_code,
    k.account_status,
    k.is_online,
    k.last_seen_at,
    a.is_vip,
    a.threads,
    a.write_threads,
    a.inbound,
    a.unread,
    a.waiting_threads,
    a.last_inbound_at,
    k.last_preview,
    coalesce(smp.thread_samples, '[]'::jsonb) as thread_samples,
    count(*) over () as total
  from user_agg a
  join user_pick k on k.user_id = a.user_id
  left join user_samples smp on smp.user_id = a.user_id
  where (
      case v_scope
        when 'all' then true
        when 'waiting' then a.waiting_threads > 0
        when 'unread' then a.unread > 0
        else a.inbound > 0
      end
    )
    and (
      v_term is null
      or lower(coalesce(k.username, '')) like '%' || v_term || '%'
      or lower(coalesce(k.first_name, '')) like '%' || v_term || '%'
      or lower(coalesce(k.last_name, '')) like '%' || v_term || '%'
      or a.user_id::text ilike '%' || v_term || '%'
    )
  order by a.last_inbound_at desc nulls last, a.user_id
  limit v_limit
  offset v_offset;
end;
$$;

comment on function public.admin_support_users(text, text, integer, integer) is
  'Destek: @sigo sohbetleri ve taleplerde mesajı olan kullanıcıların kullanıcı bazlı listesi (sayı + örnek konuşmalar).';

revoke all on function public.admin_support_users(text, text, integer, integer) from public;
grant execute on function public.admin_support_users(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Migration version row
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270331000000', 'admin_support_users')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
