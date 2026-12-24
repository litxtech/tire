-- Resmî Sigo hesabına (@sigo) yazan kullanıcıların mesajları hiçbir yöneticiye
-- ulaşmıyordu; yöneticiler yalnızca kendi gönderdikleri karşılama/manuel
-- mesajların kaydını görebiliyordu.
--
-- CANLI teşhis (2026-12-24, proje jcgrzizdcnelaitenczl):
--   • official_account_user('sigo') = 5160c0de-0000-4000-8000-000000000001,
--     560 sohbet, @sigo'ya yazılmış 22 kullanıcı mesajı ve 22'si de
--     okunmamış (17 farklı kullanıcı, sonuncusu bugün). Kutuya hiç bakılmıyor
--     çünkü bakan bir arayüz yok.
--   • @sigo: profiles_private.role = 'user', admin_members satırı yok,
--     user_presence satırı yok (last_seen null), konum yok, share_location
--     false, status active, avatar var, gender null.
--   • profiles.discoverable = false → kullanıcı @sigo'yu aratıp yepyeni bir
--     sohbet açamıyordu; yalnızca otomatik karşılama sohbetinin içinden
--     yazabiliyordu (start_direct_conversation discoverable'a bakmıyor, yani
--     profil ekranından da yazılabilir ama profile ulaşmanın tek yolu vardı).
--   • Yönetici tarafında sohbet mesajı okuyan hiçbir RPC yok:
--     admin_official_account() yalnızca official_message_log'u (gidenler)
--     listeliyor. message_receipts'te @sigo makbuzları mevcut ve read_at
--     null → okundu/okunmadı modeli kuruluştan doğru çalışır.
--
-- Karar (kullanıcı): "sigo official hesabına yazılan mesajlar admin yetkili
-- hesaba düşsün, admin yetkili hesaplar sigo official adına yazabilir,
-- kullanıcılara gelen mesaj official hesabından geldi görünecek".
-- Onaylanan kapsam:
--   1) Okuma/yanıtlama hem web panelde hem uygulama içi yöneticide.
--   2) Kullanıcılar resmî Sigo hesabına yeni sohbet açabilsin.
--   3) Her yeni iletide official_messages.view yetkisine sahip TÜM yöneticiler
--      bilgilendirilsin.
--
-- Bu migration yalnızca OKUNAN tarafı ekler. Yanıt zaten resmî hesap adına
-- gidiyordu (official_deliver sender_id = @sigo yazar), yani "kullanıcıya
-- resmî hesaptan gelmiş görünecek" şartı yeni bir şey gerektirmez; yanıt
-- fonksiyonu da aynı yolu kullanır. Balonların altında yatan sohbet, katılımcı
-- ve makbuz tabloları değişmez; hiçbir RLS policy'si değişmez (yönetici
-- okumaları security definer RPC'lerden yapılır, istemci messages tablosunu
-- doğrudan okumaz).
--
-- Etkileri (düşünüldü, istenen davranış):
--   • profiles.discoverable = true (@sigo): Keşfet AKIŞINDA hâlâ görünmez,
--     çünkü akış presence kaydı olan veya son 30 günde görülmüş hesapları
--     listeler (discover_users_page: t.q is null → up.last_seen_at filtresi)
--     ve @sigo'nun user_presence satırı yoktur; haritada koordinat olmadığı
--     için çıkmaz; "yeni mesaj" önerilerinde 14 gün filtresine takılır.
--     Aramada ise bulunur — kullanıcıların resmî hesaba yazabilmesi için
--     bu gerekir. Canlı kuru koşuda doğrulandı.
--   • Resmî hesapların akıştan tamamen dışlanması 20270228630000 göçündeki
--     yönetici/allowlist predikatine dayanır; @sigo yönetici olmadığı için
--     akıştan onu kesen şey presence filtresidir.
--   • Bildirimler notify_admins_queue_event üzerinden üretilir (dedupe
--     entity_id = mesaj UUID'si → her iletilde ayrı bildirim), deep_link
--     '/admin/official?conversation=…' hem uygulama içi yöneticide hem web
--     panelde aynı hedefe düşer.

-- ---------------------------------------------------------------------------
-- 1) Gelen kutusu listesi
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_inbox(
  p_search text default null,
  p_scope text default 'inbox',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  conversation_id uuid,
  peer_user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  gender text,
  country_code text,
  account_status text,
  is_online boolean,
  last_seen_at timestamptz,
  inbound_count integer,
  unread_count integer,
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
begin
  perform public.admin_require('official_messages.view');

  v_official := public.official_account_user('sigo');
  v_term := nullif(lower(btrim(coalesce(p_search, ''))), '');

  if v_official is null then
    return;
  end if;

  return query
  with mine as (
    -- Yönetici kutusu yalnızca resmî hesabın katılımcısı olduğu sohbetlerdir.
    select cp.conversation_id
    from public.conversation_participants cp
    where cp.user_id = v_official
  ),
  peers as (
    -- Birebir sohbetlerde tek karşı taraf vardır; yedek katılım satırı kalması
    -- durumunda en eski katılım esas alınır (postgres'te min(uuid) yoktur).
    select distinct on (cp.conversation_id) cp.conversation_id, cp.user_id as peer_user_id
    from public.conversation_participants cp
    where cp.conversation_id in (select m.conversation_id from mine m)
      and cp.user_id <> v_official
    order by cp.conversation_id, cp.joined_at
  ),
  stats as (
    select
      m.conversation_id,
      count(*) filter (
        where m.sender_id <> v_official
          and not m.deleted_for_all
          and m.deleted_at is null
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
    join mine mn on mn.conversation_id = m.conversation_id
    left join public.message_receipts mr
      on mr.message_id = m.id and mr.user_id = v_official
    group by m.conversation_id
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
    count(*) over ()
  from mine mn
  join public.conversations c on c.id = mn.conversation_id
  join peers pr on pr.conversation_id = c.id
  join public.profiles p on p.id = pr.peer_user_id
  join public.profiles_private pp on pp.user_id = pr.peer_user_id
  left join public.user_presence up on up.user_id = pr.peer_user_id
  left join stats s on s.conversation_id = c.id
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
        else coalesce(s.inbound_count, 0) > 0
      end
    )
  order by
    (coalesce(s.inbound_count, 0) > 0
      and (s.last_reply_at is null or s.last_inbound_at > s.last_reply_at)) desc nulls last,
    coalesce(s.unread_count, 0) desc,
    s.last_inbound_at desc nulls last,
    c.last_message_at desc nulls last,
    c.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.admin_official_inbox(text, text, integer, integer) from public;
grant execute on function public.admin_official_inbox(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Gelen kutusu özeti (roket sayıları)
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_inbox_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_official uuid;
  v_out jsonb;
begin
  perform public.admin_require('official_messages.view');

  v_official := public.official_account_user('sigo');
  if v_official is null then
    return jsonb_build_object(
      'threads', 0, 'inbound', 0, 'unread', 0, 'unread_threads', 0, 'last_inbound_at', null
    );
  end if;

  select jsonb_build_object(
           'threads', count(distinct m.conversation_id),
           'inbound', count(*),
           'unread', count(*) filter (where mr.read_at is null),
           'unread_threads', count(distinct m.conversation_id) filter (
             where mr.read_at is null
           ),
           'last_inbound_at', max(m.created_at)
         )
    into v_out
  from public.messages m
  join public.conversation_participants cp
    on cp.conversation_id = m.conversation_id and cp.user_id = v_official
  left join public.message_receipts mr
    on mr.message_id = m.id and mr.user_id = v_official
  where m.sender_id <> v_official
    and not m.deleted_for_all
    and m.deleted_at is null;

  return coalesce(v_out, jsonb_build_object(
    'threads', 0, 'inbound', 0, 'unread', 0, 'unread_threads', 0, 'last_inbound_at', null
  ));
end;
$$;

revoke all on function public.admin_official_inbox_stats() from public;
grant execute on function public.admin_official_inbox_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Sohbet akışı: resmî hesabın tarafındaki tüm balonlar + karşı profil
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_thread(
  p_conversation_id uuid,
  p_limit integer default 200
)
returns table (
  message_id uuid,
  conversation_id uuid,
  sender_id uuid,
  is_from_official boolean,
  body text,
  kind text,
  gift jsonb,
  created_at timestamptz,
  edited_at timestamptz,
  deleted_for_all boolean,
  reply_to_body text,
  attachments jsonb,
  is_read boolean,
  peer_user_id uuid,
  peer_username text,
  peer_first_name text,
  peer_last_name text,
  peer_avatar_url text,
  peer_gender text,
  peer_country_code text,
  peer_account_status text,
  peer_is_online boolean,
  peer_last_seen_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
    case when r.deleted_for_all then null else r.body end,
    r.kind,
    r.gift,
    r.created_at,
    r.edited_at,
    r.deleted_for_all,
    (select left(rb.body, 140) from public.messages rb where rb.id = r.reply_to_id),
    coalesce(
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
    ),
    -- Balon resmî hesaptan değilse @sigo makbuzunun okunma durumu. Herkese
    -- silinmiş balon sayaclardan zaten düştüğü için kabartma olarak kalsa da
    -- okunmuş sayılır; yoksa Thread'de sonsuza dek "okunmadı" durur.
    case
      when r.sender_id = v_official then true
      when r.deleted_for_all then true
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
$$;

revoke all on function public.admin_official_thread(uuid, integer) from public;
grant execute on function public.admin_official_thread(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Okundu işaretle
--
-- Yalnızca resmî hesabın kendi makbuzları güncellenir; karşı tarafın
-- (kullanıcının) okundu/teslim durumu ve sohbet satırı değişmez.
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_mark_read(p_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_official uuid;
  v_created integer := 0;
  v_count integer := 0;
begin
  perform public.admin_require('official_messages.view');

  v_official := public.official_account_user('sigo');
  if p_conversation_id is null or v_official is null then
    return 0;
  end if;

  if not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_official
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  -- Makbuzu olmayan iletiler (hediyeler, sistem balonları, doğrudan yazılmış
  -- mesajlar) sonsuza dek okunmamış kalmasın: resmî hesabın makbuzu yoksa
  -- şimdi okundu olarak üretilir.
  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  select m.id, v_official, now(), now()
    from public.messages m
   where m.conversation_id = p_conversation_id
     and m.sender_id <> v_official
   on conflict do nothing;

  get diagnostics v_created = row_count;

  update public.message_receipts mr
     set delivered_at = coalesce(mr.delivered_at, now()),
         read_at = coalesce(mr.read_at, now())
    from public.messages m
   where mr.message_id = m.id
     and m.conversation_id = p_conversation_id
     and mr.user_id = v_official
     and m.sender_id <> v_official
     and mr.read_at is null;

  get diagnostics v_count = row_count;
  return v_created + v_count;
end;
$$;

revoke all on function public.admin_official_mark_read(uuid) from public;
grant execute on function public.admin_official_mark_read(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Resmî hesap adına yanıt
--
-- official_deliver normal sohbet akışına yazar: sohbet varsa yeniden
-- kullanılır, balonun göndereni @sigo'dur, makbuzlar iki tarafa düşer ve
-- official_message_log (kind='manual', template='reply') kaydı oluşur.
-- Yanıt sonrası gelen kutusu okundu sayılır ve diğer yetkililer bilgilendirilir.
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_reply(
  p_conversation_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_official uuid := public.official_account_user('sigo');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_peer uuid;
  v_username text;
  v_status public.account_status;
  v_delivered record;
  v_admin record;
  v_title text;
  v_text text;
  v_link text;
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

  v_link := '/admin/official?conversation=' || v_delivered.delivered_conversation_id::text
    || '&user=' || v_peer::text;

  -- Gönderen hariç diğer yetkilileri bilgilendir (kendi kendine bildirim yok).
  for v_admin in
    select r.user_id, r.language
      from public.admin_queue_recipients('official_messages.view') r
     where r.user_id <> v_uid
     order by r.user_id
  loop
    if coalesce(v_admin.language, 'tr') = 'tr' then
      v_title := 'Sigo hesabı yanıt verdi';
      v_text := '@' || coalesce(v_username, 'üye') || ': ' || left(v_body, 120);
    else
      v_title := 'The Sigo account replied';
      v_text := '@' || coalesce(v_username, 'member') || ': ' || left(v_body, 120);
    end if;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      v_official,
      'message',
      v_delivered.delivered_message_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', 'official_inbox_reply',
        'title', v_title,
        'body', v_text,
        'deep_link', v_link,
        'dedupe_key', 'official_inbox_reply:' || v_delivered.delivered_message_id::text,
        'conversation_id', v_delivered.delivered_conversation_id::text,
        'target_user_id', v_peer::text,
        'message_id', v_delivered.delivered_message_id::text,
        'sent_by', v_uid::text,
        'user_id', v_peer::text,
        'entity_id', v_delivered.delivered_message_id::text
      )
    );

    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'admin_alert',
        'admin_alert:official_inbox_reply:' || v_delivered.delivered_message_id::text
          || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_text,
          'data', jsonb_build_object(
            'deep_link', v_link,
            'type', 'admin_alert',
            'event', 'official_inbox_reply',
            'user_id', v_peer::text,
            'conversation_id', v_delivered.delivered_conversation_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;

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
$$;

revoke all on function public.admin_official_reply(uuid, text) from public;
grant execute on function public.admin_official_reply(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Gelen ileti bekçisi: her yeni kullanıcı mesajında tüm yetkililer
--
-- notify_admins_queue_event dedupe'ı event + entity_id ile yapar; buraya
-- mesajın kendi UUID'si verildiği için iletilen mesaj kadar bildirim üretilir.
-- Bildirim üretimi hiçbir koşulda kullanıcının mesaj gönderimini
-- engellememeli: gövde bir exception bloğunun içindedir ve hata yutulur.
-- ---------------------------------------------------------------------------
create or replace function public.official_inbox_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_official uuid;
  v_name text;
  v_snippet text;
begin
  v_official := public.official_account_user('sigo');

  if v_official is null or new.sender_id = v_official then
    return new;
  end if;

  if not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id
      and cp.user_id = v_official
  ) then
    return new;
  end if;

  -- Yetkili, kendi hesabından değil de yönetici kimliğiyle yazıyorsa (ör.
  -- ileride eklenecek bir akış) kutu kendi yanıtını kendine bildirmez.
  if exists (
    select 1 from public.admin_members am where am.user_id = new.sender_id
  ) then
    return new;
  end if;

  select coalesce(p.username, 'üye')
    into v_name
    from public.profiles p
   where p.id = new.sender_id;

  v_snippet := case
    when new.kind = 'text' then left(coalesce(nullif(btrim(new.body), ''), '…'), 120)
    when new.kind = 'image' then '[görsel]'
    when new.kind = 'video' then '[video]'
    when new.kind = 'audio' then '[sesli mesaj]'
    when new.kind = 'file' then '[dosya]'
    when new.kind = 'location' then '[konum]'
    when new.kind = 'gift' then '[hediye]'
    else '[' || new.kind || ']'
  end;

  begin
    perform public.notify_admins_queue_event(
      'official_inbox_message',
      'official_messages.view',
      'Sigo hesabına yeni mesaj',
      'New message to the Sigo account',
      '@' || coalesce(v_name, 'üye') || ': ' || v_snippet,
      '@' || coalesce(v_name, 'member') || ': ' || v_snippet,
      '/admin/official?conversation=' || new.conversation_id::text
        || '&user=' || new.sender_id::text,
      'message',
      new.id,
      new.sender_id,
      jsonb_build_object(
        'conversation_id', new.conversation_id::text,
        'target_user_id', new.sender_id::text,
        'message_id', new.id::text
      )
    );
  exception when others then
    -- Bildirim hattı sohbet yazımını asla düşürmez.
    null;
  end;

  return new;
end;
$$;

revoke all on function public.official_inbox_on_message() from public;

drop trigger if exists messages_official_inbox_alert on public.messages;

create trigger messages_official_inbox_alert
after insert on public.messages
for each row
execute function public.official_inbox_on_message();

-- ---------------------------------------------------------------------------
-- 7) Kullanıcılar resmî hesaba yazabilsin
--
-- @sigo aramada bulunur; akışta/haritada bulunmaz (teşhis bölümüne bakın).
-- ---------------------------------------------------------------------------
update public.profiles
   set discoverable = true
 where id = public.official_account_user('sigo')
   and discoverable is distinct from true;

-- ---------------------------------------------------------------------------
-- Migration version row
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228670000', 'official_inbox')
on conflict (version) do nothing;
