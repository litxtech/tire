-- ============================================================================
-- 20270701000000_fastcoin_pause_and_cleanup.sql
--
-- Fastcoin otomatik tanıtım/duyuru iletilerini geçici olarak durdurur ve daha
-- önce gönderilmiş otomatik iletileri temizler. Yönetici sohbet denetiminde
-- Fastcoin hesabından giden mesajlar gizlenir.
--
-- 1) sellers.promo_enabled = false: karşılama (onboarding trigger) durur,
--    seller_broadcast_run kampanya göndermez, seller_campaign_enqueue yeni
--    kampanya kuyruğa almaz. Manuel yanıtlar ve sipariş sistem mesajları
--    çalışmaya devam eder. Yeniden açmak için admin panelden "Tanıtım"
--    anahtarı açılır.
-- 2) Yalnızca seller_message_log.kind in ('welcome','broadcast') olan otomatik
--    iletiler (mesaj, push kuyruğu, bildirim, kuyruk/kampanya kayıtları)
--    silinir; manuel yanıt, sistem/sipariş iletileri ve siparişler korunur.
--    Promosyon dışı mesajı kalmayan ve siparişi olmayan sohbetler silinir;
--    kalan sohbetlerin son mesaj önizlemesi güncellenir.
-- 3) admin_get_chat_conversation: fastcoin satıcı hesabından giden mesajlar
--    sonuç listesinden, sayaçlardan ve medya/risk özetinden çıkarılır.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Otomatik gönderimi duraklat
-- ---------------------------------------------------------------------------
update public.sellers s
   set promo_enabled = false,
       updated_at = now()
 where s.slug = 'fastcoin'
   and s.promo_enabled;

-- Bekleyen/aktif kampanyaları ve kuyruğu kapat; eski kampanya kayıtlarını temizle.
delete from public.seller_broadcast_queue q
using public.sellers s
where q.seller_id = s.id
  and s.slug = 'fastcoin';

delete from public.seller_campaigns c
using public.sellers s
where c.seller_id = s.id
  and s.slug = 'fastcoin';

-- ---------------------------------------------------------------------------
-- 2) Gönderilmiş otomatik karşılama/duyuru mesajlarını temizle
-- ---------------------------------------------------------------------------
create temporary table _fc_promo_msgs on commit drop as
select m.id, m.conversation_id
from public.messages m
join public.seller_message_log l on l.message_id = m.id
join public.sellers s on s.id = l.seller_id
where s.slug = 'fastcoin'
  and l.kind in ('welcome', 'broadcast');

create temporary table _fc_affected_convs on commit drop as
select distinct conversation_id
from _fc_promo_msgs;

-- Silinecek iletilere ait bekleyen push bildirimleri.
delete from public.push_queue pq
using _fc_promo_msgs t
where pq.dedupe_key = 'message:' || t.id::text || ':' || pq.user_id::text
   or pq.payload -> 'data' ->> 'message_id' = t.id::text;

-- Karşılama bildirimleri.
delete from public.notifications n
where n.entity_type in ('seller_welcome', 'seller_broadcast')
   or n.data ->> 'source' in ('seller_welcome', 'seller_broadcast');

delete from public.messages m
using _fc_promo_msgs t
where m.id = t.id;

delete from public.seller_message_log l
using public.sellers s
where l.seller_id = s.id
  and s.slug = 'fastcoin'
  and l.kind in ('welcome', 'broadcast');

-- Etkilenen sohbetlerin son mesaj özetini kalan canlı mesaja göre yenile.
with latest as (
  select distinct on (m.conversation_id)
    m.conversation_id,
    m.created_at,
    m.kind,
    m.body
  from public.messages m
  join _fc_affected_convs a on a.conversation_id = m.conversation_id
  where m.deleted_at is null
    and not coalesce(m.deleted_for_all, false)
  order by m.conversation_id, m.created_at desc, m.id desc
)
update public.conversations c
   set last_message_at = latest.created_at,
       last_message_preview = case
         when latest.conversation_id is null then null
         else left(regexp_replace(coalesce(latest.body, ''), '\s+', ' ', 'g'), 140)
       end,
       last_message_kind = latest.kind
  from _fc_affected_convs a
  left join latest on latest.conversation_id = a.conversation_id
 where c.id = a.conversation_id;

-- Promosyon mesajı dışında içeriği kalmayan ve siparişe bağlı olmayan
-- sohbetleri sil (siparişler conversation FK'sı nedeniyle korunur).
delete from public.conversations c
using _fc_affected_convs a
where c.id = a.conversation_id
  and c.kind = 'direct'
  and not exists (
    select 1 from public.messages m where m.conversation_id = c.id
  )
  and not exists (
    select 1 from public.seller_orders o where o.conversation_id = c.id
  );

-- ---------------------------------------------------------------------------
-- 3) Otomatik gönderim kapıları
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seller_broadcast_run(p_batch integer DEFAULT 500, p_seller_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_row record;
  v_sent integer := 0;
  v_skipped integer := 0;
  v_failed integer := 0;
  v_batch integer := least(greatest(coalesce(p_batch, 500), 1), 2000);
  v_cached_id uuid;
  v_ok boolean := false;
  v_s_user uuid;
  v_s_name text;
  v_c_body text;
  v_c_offer jsonb;
  v_c_by uuid;
  v_name text;
  v_body text;
  v_delivered record;
begin
  for v_row in
    select q.id as queue_id, q.campaign_id, q.seller_id, q.user_id
    from public.seller_broadcast_queue q
    where q.status = 'queued'
      and (p_seller_id is null or q.seller_id = p_seller_id)
    order by q.id
    limit v_batch
    for update of q skip locked
  loop
    begin
      if v_cached_id is distinct from v_row.campaign_id then
        v_cached_id := v_row.campaign_id;
        v_ok := false;
        v_c_offer := null;
        v_c_body := null;
        v_c_by := null;
        select s.user_id, s.display_name, c.body, c.offer, c.created_by
          into v_s_user, v_s_name, v_c_body, v_c_offer, v_c_by
          from public.seller_campaigns c
          join public.sellers s on s.id = c.seller_id
         where c.id = v_row.campaign_id
           and c.seller_id = v_row.seller_id
           and s.active
           and s.promo_enabled
           and c.cancelled_at is null;
        if found then
          v_ok := true;
        end if;
      end if;

      if not v_ok then
        update public.seller_broadcast_queue
           set status = 'skipped', error = 'campaign_inactive', sent_at = now()
         where id = v_row.queue_id;
        v_skipped := v_skipped + 1;
        continue;
      end if;

      select p.first_name into v_name from public.profiles p where p.id = v_row.user_id;
      v_name := coalesce(nullif(btrim(coalesce(v_name, '')), ''), 'there');
      v_body := trim(replace(replace(coalesce(v_c_body, ''), '{name}', v_name), '{seller}', v_s_name));

      if char_length(v_body) = 0 or char_length(v_body) > 4000 then
        update public.seller_broadcast_queue
           set status = 'skipped', error = 'invalid_body', sent_at = now()
         where id = v_row.queue_id;
        v_skipped := v_skipped + 1;
        continue;
      end if;

      select * into v_delivered
      from public.seller_deliver(
        v_row.seller_id, v_row.user_id, v_body, 'broadcast', 'promo',
        v_c_offer, null, coalesce(v_c_by, v_s_user), false
      );

      if v_delivered.delivered_message_id is null then
        update public.seller_broadcast_queue
           set status = 'skipped', error = 'not_delivered', sent_at = now()
         where id = v_row.queue_id;
        v_skipped := v_skipped + 1;
      else
        update public.seller_broadcast_queue
           set status = 'sent',
               sent_at = now(),
               message_id = v_delivered.delivered_message_id,
               error = null
         where id = v_row.queue_id;
        v_sent := v_sent + 1;
      end if;
    exception when others then
      update public.seller_broadcast_queue
         set status = 'failed', error = left(sqlerrm, 240), sent_at = now()
       where id = v_row.queue_id;
      v_failed := v_failed + 1;
    end;
  end loop;

  return jsonb_build_object('sent', v_sent, 'skipped', v_skipped, 'failed', v_failed);
end;
$function$;

CREATE OR REPLACE FUNCTION public.seller_campaign_enqueue(p_seller_id uuid, p_body text, p_offer jsonb DEFAULT NULL::jsonb, p_audience text DEFAULT 'all'::text, p_gender text DEFAULT 'all'::text, p_user_ids uuid[] DEFAULT NULL::uuid[], p_sent_by uuid DEFAULT NULL::uuid, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_audience text := coalesce(nullif(btrim(coalesce(p_audience, '')), ''), 'all');
  v_gender text := coalesce(nullif(btrim(coalesce(p_gender, '')), ''), 'all');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_ids uuid[];
  v_offer jsonb;
  v_campaign_id uuid;
  v_queued integer := 0;
begin
  if not exists (
    select 1 from public.sellers s where s.id = p_seller_id and s.active
  ) then
    if exists (select 1 from public.sellers s where s.id = p_seller_id) then
      raise exception 'seller_inactive' using errcode = 'P0001';
    end if;
    raise exception 'seller_not_found' using errcode = 'P0002';
  end if;

  -- Tanıtım/otomatik gönderim kapalıyken kampanya kuyruğa alınmaz.
  if not exists (
    select 1 from public.sellers s where s.id = p_seller_id and s.promo_enabled
  ) then
    raise exception 'seller_promo_disabled' using errcode = 'P0001';
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  if v_audience not in ('all', 'new', 'selected') then
    raise exception 'invalid_audience' using errcode = '22023';
  end if;

  if v_gender not in ('all', 'female', 'male') then
    raise exception 'invalid_gender' using errcode = '22023';
  end if;

  if v_audience = 'selected' then
    select array_agg(distinct x)
      into v_ids
      from unnest(coalesce(p_user_ids, '{}'::uuid[])) as x
     where x is not null;

    if v_ids is null or cardinality(v_ids) = 0 then
      raise exception 'no_recipients' using errcode = '22023';
    end if;

    if cardinality(v_ids) > 2000 then
      raise exception 'too_many_recipients' using errcode = '22023';
    end if;
  end if;

  if p_offer is null then
    v_offer := public.seller_offer_json(p_seller_id);
  else
    if jsonb_typeof(p_offer) <> 'object'
       or jsonb_typeof(p_offer -> 'packages') is distinct from 'array' then
      raise exception 'invalid_offer' using errcode = '22023';
    end if;

    if jsonb_array_length(p_offer -> 'packages') not between 1 and 20 then
      raise exception 'invalid_offer' using errcode = '22023';
    end if;

    v_offer := public.seller_custom_offer_json(p_seller_id, p_offer -> 'packages');
  end if;

  if v_offer is null then
    raise exception 'invalid_offer' using errcode = '22023';
  end if;

  if coalesce(jsonb_array_length(case when jsonb_typeof(v_offer -> 'packages') = 'array'
                                       then v_offer -> 'packages' else '[]'::jsonb end), 0) = 0
     or coalesce(jsonb_array_length(case when jsonb_typeof(v_offer -> 'methods') = 'array'
                                          then v_offer -> 'methods' else '[]'::jsonb end), 0) = 0 then
    raise exception 'invalid_offer' using errcode = '22023';
  end if;

  insert into public.seller_campaigns (
    seller_id, body, offer, audience, gender, reason, created_by
  )
  values (
    p_seller_id, v_body, v_offer, v_audience, v_gender,
    nullif(btrim(coalesce(p_reason, '')), ''), p_sent_by
  )
  returning id into v_campaign_id;

  insert into public.seller_broadcast_queue (campaign_id, seller_id, user_id)
  select v_campaign_id, p_seller_id, p.id
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where pp.status = 'active'
    and pp.onboarding_completed
    and not exists (select 1 from public.sellers s where s.user_id = p.id)
    and not exists (select 1 from public.official_accounts oa where oa.user_id = p.id)
    and not public.account_is_agency_identity(
      p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
    )
    and not public.account_is_agency_personal_subaccount(
      p.id, (select u.raw_user_meta_data from auth.users u where u.id = p.id)
    )
    and not public.seller_review_account(p.id)
    and (v_gender = 'all' or p.gender = v_gender)
    and (
      case v_audience
        when 'selected' then p.id = any(v_ids)
        when 'new' then not exists (
          select 1 from public.seller_message_log l
          where l.seller_id = p_seller_id
            and l.target_user_id = p.id
            and l.kind in ('welcome', 'broadcast')
        )
        else true
      end
    )
  on conflict (campaign_id, user_id) do nothing;

  get diagnostics v_queued = row_count;

  if v_queued = 0 then
    raise exception 'no_recipients' using errcode = 'P0001';
  end if;

  update public.seller_campaigns
     set recipient_count = v_queued
   where id = v_campaign_id;

  return jsonb_build_object(
    'campaign_id', v_campaign_id,
    'queued', v_queued,
    'audience', v_audience,
    'gender', v_gender
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) Yönetici sohbet denetimi: Fastcoin'den giden mesajlar gizli
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_chat_conversation(p_conversation_id uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 60, p_before_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 60), 10), 120);
  v_conv public.conversations;
  v_conv_json jsonb;
  v_participants jsonb;
  v_ids uuid[];
  v_messages jsonb;
  v_has_more boolean := false;
  v_next_before timestamptz;
  v_next_before_id uuid;
  v_total_messages integer;
  v_risk_max integer;
  v_risk_hits integer;
  v_fastcoin_user uuid;
begin
  perform public.admin_require('chats.view');

  -- Fastcoin satıcı hesabından giden mesajlar yönetici sohbet denetiminde
  -- gizlenir; yalnızca karşı tarafın mesajları listelenir.
  select s.user_id into v_fastcoin_user
  from public.sellers s
  where s.slug = 'fastcoin'
  limit 1;

  if p_conversation_id is null then
    raise exception 'chat_not_found' using errcode = 'P0002';
  end if;

  select * into v_conv
  from public.conversations
  where id = p_conversation_id;

  if not found then
    raise exception 'chat_not_found' using errcode = 'P0002';
  end if;

  select
    count(distinct m.id)::int,
    coalesce(max(f.severity), 0)::int,
    count(f.message_id)::int
  into v_total_messages, v_risk_max, v_risk_hits
  from public.messages m
  left join public.admin_chat_message_flags f on f.message_id = m.id
  where m.conversation_id = p_conversation_id
    and (v_fastcoin_user is null or m.sender_id is distinct from v_fastcoin_user);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.user_id,
        'username', x.username,
        'first_name', x.first_name,
        'last_name', x.last_name,
        'avatar_url', x.avatar_url,
        'status', x.status,
        'role', x.role,
        'banned_at', x.banned_at,
        'left_at', x.left_at,
        'joined_at', x.joined_at
      )
      order by x.joined_at
    ),
    '[]'::jsonb
  )
  into v_participants
  from (
    select
      cp.user_id,
      cp.role,
      cp.banned_at,
      cp.left_at,
      cp.joined_at,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      pp.status
    from public.conversation_participants cp
    left join public.profiles p on p.id = cp.user_id
    left join public.profiles_private pp on pp.user_id = cp.user_id
    where cp.conversation_id = p_conversation_id
    order by cp.joined_at
  ) x;

  v_conv_json := jsonb_build_object(
    'id', v_conv.id,
    'kind', v_conv.kind,
    'title', v_conv.title,
    'avatar_url', v_conv.avatar_url,
    'created_at', v_conv.created_at,
    'last_message_at', v_conv.last_message_at,
    'last_message_preview', v_conv.last_message_preview,
    'last_message_kind', v_conv.last_message_kind,
    'owner_user_id', v_conv.owner_user_id,
    'agency_id', v_conv.agency_id,
    'is_platform', v_conv.is_platform,
    'archived_at', v_conv.archived_at,
    'message_count', v_total_messages,
    'media_count', (
      select count(*)::int
      from public.messages m
      join public.message_attachments a on a.message_id = m.id
      where m.conversation_id = p_conversation_id
        and (v_fastcoin_user is null or m.sender_id is distinct from v_fastcoin_user)
    ),
    'media_counts', (
      select jsonb_build_object(
        'image', count(*) filter (where a.kind = 'image'),
        'video', count(*) filter (where a.kind = 'video'),
        'audio', count(*) filter (where a.kind = 'audio'),
        'file', count(*) filter (where a.kind not in ('image', 'video', 'audio'))
      )
      from public.messages m
      join public.message_attachments a on a.message_id = m.id
      where m.conversation_id = p_conversation_id
        and (v_fastcoin_user is null or m.sender_id is distinct from v_fastcoin_user)
    ),
    'risk_max', v_risk_max,
    'risk_hits', v_risk_hits,
    'risk_terms', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('term', t.term, 'severity', t.severity, 'category', t.category)
          order by t.severity desc, t.hits desc, t.term
        ),
        '[]'::jsonb
      )
      from (
        select f.term, f.severity, f.category, count(*)::int as hits
        from public.admin_chat_message_flags f
        join public.messages fm on fm.id = f.message_id
        where f.conversation_id = p_conversation_id
          and (v_fastcoin_user is null or fm.sender_id is distinct from v_fastcoin_user)
        group by f.term, f.severity, f.category
        order by f.severity desc, count(*) desc, f.term
      ) t
    )
  );

  -- Sayfanın mesaj kimlikleri: en yeniden eskiye limit+1 aday al, en eski
  -- adayı "daha eski var" işareti olarak kullan. İmleç (created_at, id)
  -- çiftidir; aynı saniyeye düşen iki mesaj arasında atlama/tekrar olmaz.
  select coalesce(array_agg(picked.id order by picked.created_at desc, picked.id desc), '{}'::uuid[])
  into v_ids
  from (
    select m.id, m.created_at
    from public.messages m
    where m.conversation_id = p_conversation_id
      and (v_fastcoin_user is null or m.sender_id is distinct from v_fastcoin_user)
      and (
        p_before is null
        or m.created_at < p_before
        or (m.created_at = p_before and (p_before_id is null or m.id < p_before_id))
      )
    order by m.created_at desc, m.id desc
    limit v_limit + 1
  ) picked;

  if cardinality(v_ids) > v_limit then
    v_has_more := true;
    v_ids := v_ids[1:v_limit];
  end if;

  if cardinality(v_ids) > 0 and v_has_more then
    select m.created_at, m.id
    into v_next_before, v_next_before_id
    from public.messages m
    where m.id = v_ids[cardinality(v_ids)];
  else
    v_next_before := null;
    v_next_before_id := null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.id,
        'conversation_id', x.conversation_id,
        'sender_id', x.sender_id,
        'sender_username', x.sender_username,
        'sender_first_name', x.sender_first_name,
        'sender_last_name', x.sender_last_name,
        'sender_avatar_url', x.sender_avatar_url,
        'sender_status', x.sender_status,
        'kind', x.kind,
        'body', x.body,
        'created_at', x.created_at,
        'edited_at', x.edited_at,
        'deleted_at', x.deleted_at,
        'deleted_for_all', x.deleted_for_all,
        'deleted_by_moderator', x.deleted_by_moderator,
        'reply_to_id', x.reply_to_id,
        'reply_to_body', x.reply_to_body,
        'reply_to_sender_username', x.reply_to_sender_username,
        'forwarded_from', x.forwarded_from,
        'sent_as_agency', x.sent_as_agency,
        'gift', x.gift,
        'call', x.call,
        'attachments', x.attachments,
        'risk_terms', x.risk_terms
      )
      order by x.created_at asc, x.id asc
    ),
    '[]'::jsonb
  )
  into v_messages
  from (
    select
      m.id,
      m.conversation_id,
      m.sender_id,
      p.username as sender_username,
      p.first_name as sender_first_name,
      p.last_name as sender_last_name,
      p.avatar_url as sender_avatar_url,
      pp.status as sender_status,
      m.kind,
      m.body,
      m.created_at,
      m.edited_at,
      m.deleted_at,
      m.deleted_for_all,
      m.deleted_by_moderator,
      m.reply_to_id,
      rm.body as reply_to_body,
      rp.username as reply_to_sender_username,
      m.forwarded_from,
      m.sent_as_agency,
      m.gift,
      m.call,
      (
        select coalesce(
          jsonb_agg(
            jsonb_build_object(
              'id', a.id,
              'kind', a.kind,
              'url', a.url,
              'file_name', a.file_name,
              'content_type', a.content_type,
              'size_bytes', a.size_bytes,
              'duration_ms', a.duration_ms,
              'width', a.width,
              'height', a.height,
              'metadata', a.metadata
            )
            order by a.position, a.created_at, a.id
          ),
          '[]'::jsonb
        )
        from public.message_attachments a
        where a.message_id = m.id
      ) as attachments,
      (
        select coalesce(
          jsonb_agg(
            jsonb_build_object(
              'term', f.term,
              'severity', f.severity,
              'category', f.category
            )
            order by f.severity desc, f.term
          ),
          '[]'::jsonb
        )
        from public.admin_chat_message_flags f
        where f.message_id = m.id
      ) as risk_terms
    from public.messages m
    left join public.profiles p on p.id = m.sender_id
    left join public.profiles_private pp on pp.user_id = m.sender_id
    left join public.messages rm on rm.id = m.reply_to_id
    left join public.profiles rp on rp.id = rm.sender_id
    where m.id = any(v_ids)
  ) x;

  if p_before is null then
    perform public.admin_log(
      'chat_audit.view',
      'conversation',
      p_conversation_id::text,
      null,
      jsonb_build_object(
        'kind', v_conv.kind,
        'title', v_conv.title,
        'risk_max', v_risk_max,
        'risk_hits', v_risk_hits,
        'message_count', v_total_messages
      ),
      null
    );
  end if;

  return jsonb_build_object(
    'conversation', v_conv_json,
    'participants', v_participants,
    'messages', v_messages,
    'has_more', v_has_more,
    'next_before', v_next_before,
    'next_before_id', v_next_before_id,
    'total_messages', v_total_messages
  );
end;
$function$;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270701000000', 'fastcoin_pause_and_cleanup')
on conflict (version) do update set name = excluded.name;

commit;
