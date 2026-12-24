begin;

-- ---------------------------------------------------------------------------
-- Destek = tek gelen kutusu
--
-- CANLI teşhis (2026-12-24, proje jcgrzizdcnelaitenczl):
--   • support_tickets: 2 talep. admin_official_inbox: 560 sohbet, 22 kullanıcı
--     iletişi, 17 sohbet yanıtsız, 60 okunmamış balon. Yani yöneticinin gerçek
--     iş yükü @sigo sohbetlerinde; destek talepleri ise ayrı bir sayfada ve
--     ayrı bir arayüzde (balon değil, tablo + düz liste) duruyor.
--   • Uygulama içi yöneticide destek talebi ekranı hiç yok; @sigo gelen
--     kutusu var (/admin/official). Web panelde tam tersi: Destek sayfası
--     talep listesi, Sigo Hesabı sayfasında gelen kutusu.
--
-- Karar (kullanıcı): "sigo official mesajları support mesajlara düşsün, normal
-- mesajlaşma gibi mesajlaşılsın, çeviri de olsun, yazan kullanıcının tüm
-- bilgilerine rahatça ulaşılsın, normal mesajmış gibi sohbetlere cevap
-- verilebilsin". Onaylanan kapsam:
--   1) Destek ekranı tek gelen kutusudur: @sigo sohbetleri + destek talepleri
--      aynı listede, sekmelerle süzülür.
--   2) Sohbet balon biçiminde açılır; yanıt @sigo adına normal mesaj olarak
--      gider (20270228670000_official_inbox.sql), taleplerde ise destek
--      yanıt hattı kullanılır (vip_support_reply_notify bildirim + push üretir).
--   3) Yönetici panelinde otomatik çeviri: gelen metin yöneticinin dilinde,
--      kaynağın altında gösterilir; çeviri sunucuda saklanır ve yeniden
--      çevrilmez.
--   4) Yazan kullanıcının künyesi tek dokunuşla görünür (sohbet başındaki kart
--      + tam kullanıcı kaydı bağlantısı).
--
-- Bu göç yalnızca OKUNAN/DERLENMİŞ tarafı ekler; hiçbir veri modeli, RLS
-- policy'si veya kullanıcı tarafı akışı değişmez. Eski RPC'ler
-- (admin_official_inbox, admin_list_support_tickets) durmaya devam eder,
-- istemciler artık birleşik olanı çağırır. Bildirim derin bağlantıları
-- (/admin/official?conversation=…) bilinçli olarak değiştirilmez: her iki
-- panelde de bu yol yeni Destek ekranına yönlendirilir, böylece eski
-- bildirimler de çalışır.
--
-- Okunmamış sayısı: @sigo sohbetlerinde resmî hesabın message_receipts satırları
-- tek doğrudur (yanıtlayan herkesi ilgilendirir, ekip ortak kutu kullanır).
-- Taleplerde okunmamış kavramı yoktur; bunun yerine "yanıt bekliyor" (son mesaj
-- kullanıcıdan ve talep kapalı değil) kullanılır. Bu yüzden istemciler
-- taleplerde unread_count değerini göstermez.

-- ---------------------------------------------------------------------------
-- 1) Birleşik gelen kutusu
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
  if v_scope not in ('all', 'attention', 'inbox', 'waiting', 'unread', 'answered') then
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
        and (s.last_reply_at is null or s.last_inbound_at > s.last_reply_at) as waiting
      from chats ch
      join public.conversations c on c.id = ch.conversation_id
      join chat_peers pr on pr.conversation_id = c.id
      join public.profiles p on p.id = pr.peer_user_id
      join public.profiles_private pp on pp.user_id = pr.peer_user_id
      left join public.user_presence up on up.user_id = pr.peer_user_id
      left join chat_stats s on s.conversation_id = c.id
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
        and (ts.last_admin_at is null or ts.last_user_at > ts.last_admin_at) as waiting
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
    m.priority desc nulls last,
    m.waiting desc nulls last,
    m.unread_count desc,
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
-- 2) Birleşik özet (sektme sayıları)
-- ---------------------------------------------------------------------------
create or replace function public.admin_support_inbox_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
      max(m.created_at) filter (where m.sender_id <> v_official) as last_inbound_at,
      max(m.created_at) filter (where m.sender_id = v_official) as last_reply_at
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
        where m.ticket_id = s.id and m.author_role = 'user') as user_messages,
      (select max(m.created_at) from public.support_ticket_messages m
        where m.ticket_id = s.id and m.author_role = 'admin') as last_admin_at,
      (select max(m.created_at) from public.support_ticket_messages m
        where m.ticket_id = s.id and m.author_role = 'user') as last_user_at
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
$$;

revoke all on function public.admin_support_inbox_stats() from public;
grant execute on function public.admin_support_inbox_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Konuşanın künyesi
--
-- Sohbet/talep başlığındaki kart, yöneticinin "yazan kim, ne yüklemiş, VIP mi,
-- kaç talebi var" sorusunu tam kullanıcı kaydına gitmeden yanıtlar. E-posta
-- yalnızca users.email.view yetkisi varsa döner; telefon/TCN kimlik verileri
-- bu kutunun dışında tutulur (tam kayıt admin_get_user'dadır).
-- ---------------------------------------------------------------------------
create or replace function public.admin_support_peer(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_peer jsonb;
  v_total bigint;
  v_level public.avatar_levels;
  v_next public.avatar_levels;
begin
  if p_user_id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if not public.admin_has_permission('support.view')
     and not public.admin_has_permission('official_messages.view') then
    perform public.admin_require('support.view');
  end if;

  select jsonb_build_object(
           'user_id', p.id,
           'username', p.username,
           'first_name', p.first_name,
           'last_name', p.last_name,
           'avatar_url', p.avatar_url,
           'bio', left(coalesce(p.bio, ''), 280),
           'gender', p.gender::text,
           'country_code', p.country_code::text,
           'language', pp.language,
           'account_status', pp.status::text,
           'role', pp.role::text,
           'is_admin', exists (select 1 from public.admin_members am where am.user_id = p.id),
           'created_at', p.created_at,
           'last_seen_at', up.last_seen_at,
           'is_online', coalesce(up.last_seen_at > now() - interval '2 minutes', false),
           'identity_verified', coalesce(p.identity_verified, false),
           'discoverable', coalesce(p.discoverable, false),
           'email', case when public.admin_has_permission('users.email.view')
             then (select u.email from auth.users u where u.id = p.id) else null end
         )
    into v_peer
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
   where p.id = p_user_id;

  if v_peer is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  v_total := public.user_total_purchased_coins(p_user_id);

  select * into v_level
    from public.avatar_levels
   where is_active and min_total_coins <= v_total
   order by min_total_coins desc
   limit 1;

  select * into v_next
    from public.avatar_levels
   where is_active and min_total_coins > v_total
   order by min_total_coins asc
   limit 1;

  return v_peer || jsonb_build_object(
    'total_purchased_coins', v_total,
    'level', case when v_level.code is null then null else jsonb_build_object(
      'code', v_level.code,
      'name', v_level.name,
      'sort_order', v_level.sort_order,
      'min_total_coins', v_level.min_total_coins
    ) end,
    'next_level', case when v_next.code is null then null else jsonb_build_object(
      'code', v_next.code,
      'name', v_next.name,
      'sort_order', v_next.sort_order,
      'min_total_coins', v_next.min_total_coins,
      'coins_to_next', v_next.min_total_coins - v_total
    ) end,
    'wallet', (
      select coalesce(jsonb_build_object(
               'purchased_coins', cw.purchased_coins,
               'bonus_coins', cw.bonus_coins,
               'total_coins', cw.total_coins
             ), jsonb_build_object(
               'purchased_coins', 0, 'bonus_coins', 0, 'total_coins', 0
             ))
        from public.coin_wallets cw
       where cw.user_id = p_user_id
    ),
    'vip', jsonb_build_object(
      'active', public.vip_active_for(p_user_id),
      'expires_at', (
        select max(vs.expires_at)
          from public.vip_subscriptions vs
         where vs.user_id = p_user_id
           and vs.status in ('trialing', 'active', 'grace_period', 'billing_retry')
      )
    ),
    'counts', jsonb_build_object(
      'posts', (select count(*) from public.feed_posts fp where fp.user_id = p_user_id),
      'friends', (
        select count(*)
          from public.friendships f
         where f.status = 'accepted'
           and (f.requester_id = p_user_id or f.addressee_id = p_user_id)
      ),
      'tickets', (select count(*) from public.support_tickets st where st.user_id = p_user_id),
      'tickets_open', (
        select count(*) from public.support_tickets st
         where st.user_id = p_user_id and st.status not in ('resolved', 'closed')
      ),
      'official_threads', (
        select count(distinct cp.conversation_id)
          from public.conversation_participants cp
         where cp.user_id = public.official_account_user('sigo')
           and exists (
             select 1 from public.conversation_participants other
              where other.conversation_id = cp.conversation_id
                and other.user_id = p_user_id
           )
      )
    )
  );
end;
$$;

revoke all on function public.admin_support_peer(uuid) from public;
grant execute on function public.admin_support_peer(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Yönetici çeviri önbelleği
--
-- Çeviri metni yöneticinin diline göredir, kişiye göre değil; bu yüzden tek
-- satır (kaynak ileti, dil) ikilisine anahtarlanır. E-posta/telefon gibi
-- kimlik verisi saklanmaz, yalnızca çevrilmiş gövde tutulur.
--
-- İki tablo, iki ayrı ana tabloya FK: silme/hesap imhası yönetiminde çeviri
-- satırları kaynaklarıyla birlikte düşsün diye çoklu (polimorfik) tek tablo
-- yerine ayrı tutuldu. Yalnızca service_role erişir (worker yazarak/okuyarak
-- yönetir); istemciler bu RPC'lere doğrudan erişmez.
-- ---------------------------------------------------------------------------
create table if not exists public.admin_official_message_translations (
  message_id uuid not null references public.messages (id) on delete cascade,
  language text not null check (language ~ '^[a-z]{2,3}(-[A-Za-z0-9]+)*$'),
  source_hash text not null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (message_id, language)
);

create table if not exists public.admin_ticket_message_translations (
  ticket_message_id uuid not null references public.support_ticket_messages (id) on delete cascade,
  language text not null check (language ~ '^[a-z]{2,3}(-[A-Za-z0-9]+)*$'),
  source_hash text not null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (ticket_message_id, language)
);

create index if not exists admin_official_message_translations_lang_idx
  on public.admin_official_message_translations (language, message_id);
create index if not exists admin_ticket_message_translations_lang_idx
  on public.admin_ticket_message_translations (language, ticket_message_id);

alter table public.admin_official_message_translations enable row level security;
alter table public.admin_ticket_message_translations enable row level security;

-- Okuma: p_items = [{"id": "...", "hash": "..."}]; yalnızca kaynak metni hâlâ
-- aynı olan satırlar döner (istemci yanıltmışsa eski çeviri yapışmaz).
create or replace function public.admin_message_translations_get(
  p_kind text,
  p_language text,
  p_items jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text := lower(btrim(coalesce(p_language, '')));
  v_out jsonb;
begin
  if v_lang !~ '^[a-z]{2,3}(-[a-z0-9]+)*$' then
    return '{}'::jsonb;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return '{}'::jsonb;
  end if;

  if p_kind = 'ticket' then
    select coalesce(jsonb_object_agg(row_key, body), '{}'::jsonb) into v_out
      from (
        select t.id::text as row_key, max(tr.body) as body
          from jsonb_to_recordset(p_items) as t(id uuid, hash text)
          join public.admin_ticket_message_translations tr
            on tr.ticket_message_id = t.id
           and tr.language = v_lang
           and tr.source_hash = coalesce(t.hash, '')
         group by t.id
      ) found;
  else
    select coalesce(jsonb_object_agg(row_key, body), '{}'::jsonb) into v_out
      from (
        select t.id::text as row_key, max(tr.body) as body
          from jsonb_to_recordset(p_items) as t(id uuid, hash text)
          join public.admin_official_message_translations tr
            on tr.message_id = t.id
           and tr.language = v_lang
           and tr.source_hash = coalesce(t.hash, '')
         group by t.id
      ) found;
  end if;

  return coalesce(v_out, '{}'::jsonb);
end;
$$;

-- Yazma: p_items = [{"id": "...", "hash": "...", "body": "..."}]
create or replace function public.admin_message_translations_put(
  p_kind text,
  p_language text,
  p_items jsonb
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text := lower(btrim(coalesce(p_language, '')));
  v_count integer := 0;
begin
  if v_lang !~ '^[a-z]{2,3}(-[a-z0-9]+)*$' then
    return 0;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return 0;
  end if;

  if p_kind = 'ticket' then
    insert into public.admin_ticket_message_translations as tr (
      ticket_message_id, language, source_hash, body
    )
    select t.id, v_lang, coalesce(t.hash, left(t.body, 40)), t.body
      from jsonb_to_recordset(p_items) as t(id uuid, hash text, body text)
     where t.id is not null
       and char_length(coalesce(t.body, '')) between 1 and 4000
       and exists (
         select 1 from public.support_ticket_messages m where m.id = t.id
       )
    on conflict (ticket_message_id, language) do update
      set source_hash = excluded.source_hash,
          body = excluded.body,
          updated_at = now();
  else
    insert into public.admin_official_message_translations as tr (
      message_id, language, source_hash, body
    )
    select t.id, v_lang, coalesce(t.hash, left(t.body, 40)), t.body
      from jsonb_to_recordset(p_items) as t(id uuid, hash text, body text)
     where t.id is not null
       and char_length(coalesce(t.body, '')) between 1 and 4000
       and exists (
         select 1 from public.messages m where m.id = t.id
       )
    on conflict (message_id, language) do update
      set source_hash = excluded.source_hash,
          body = excluded.body,
          updated_at = now();
  end if;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.admin_message_translations_get(text, text, jsonb) from public;
revoke all on function public.admin_message_translations_put(text, text, jsonb) from public;
grant execute on function public.admin_message_translations_get(text, text, jsonb) to service_role;
grant execute on function public.admin_message_translations_put(text, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Migration version row
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228710000', 'support_unified_inbox')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
