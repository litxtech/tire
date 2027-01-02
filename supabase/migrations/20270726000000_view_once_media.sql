-- Tek kullanımlık (view once) fotoğraf/video mesajları.
--
-- * message_attachments.view_once: ek tek kullanımlık mı?
-- * message_attachment_views: her alıcı için "açıldı" kaydı (bir kez açılır).
-- * messaging_message_json: view_once eklerin URL'sini hiç yayınlamaz; yalnız
--   "view_once" ve "viewed" durumunu döndürür. URL yalnız
--   open_view_once_attachment RPC'si ile, alıcı ilk kez açarken verilir.
-- * message_attachments SELECT politikası view_once satırlarını doğrudan
--   tablo okumasından gizler; security definer fonksiyonlar etkilenmez.
--
-- Not: Bu migration canlıdaki send_message (12 coin DM açma ücreti ve admin
-- muafiyeti dahil), messaging_message_json (support_name dahil) ve
-- send_media_message tanımlarının güncel halleri üzerine kuruludur. Sürüm
-- numarası, send_message'ı yeniden tanımlayan 20270724000100 numaralı DM
-- ücret migration'ından SONRA çalışacak şekilde seçilmiştir; böylece taze
-- kurulumda da view_once ekleme mantığı korunur.

alter table public.message_attachments
  add column if not exists view_once boolean not null default false;
-- Tek kullanımlık eklerin küçük, bulanık önizlemesi (data:image/jpeg;base64).
-- URL sunucudan hiç gelmez; yalnız bu güvenli küçük kare istemciye taşınır.
alter table public.message_attachments
  add column if not exists preview_data text;

alter table public.messages
  add column if not exists view_once_consumed_at timestamptz;

create table if not exists public.message_attachment_views (
  attachment_id uuid not null references public.message_attachments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (attachment_id, user_id)
);

alter table public.message_attachment_views enable row level security;
revoke all on table public.message_attachment_views from public, anon, authenticated;

drop policy if exists message_attachments_select_participant on public.message_attachments;
create policy message_attachments_select_participant on public.message_attachments
  for select to authenticated
  using (
    (not view_once)
    and exists (
      select 1
      from public.messages m
      join public.conversation_participants p on p.conversation_id = m.conversation_id
      where m.id = message_attachments.message_id
        and p.user_id = (select auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.messaging_message_json(p_message_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'id', m.id,
    'conversation_id', m.conversation_id,
    'sender_id', m.sender_id,
    'client_id', m.client_id,
    'body', case when m.deleted_for_all then null else m.body end,
    'kind', m.kind,
    'reply_to_id', m.reply_to_id,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', m.deleted_for_all,
    'view_once_consumed', (m.deleted_for_all and m.view_once_consumed_at is not null),
    'created_at', m.created_at,
    'gift', case when m.deleted_for_all then null else m.gift end,
    'call', case when m.deleted_for_all then null else m.call end,
    'seller_offer', case when m.deleted_for_all then null else m.seller_offer end,
    'support_name', case when m.deleted_for_all then null else m.support_name end,
    -- Oda alanları (DM'de null/boş gelir; istemci dalı buna göre açılır).
    'mentions', case when m.deleted_for_all then null else m.mentions end,
    'read_count', m.read_count,
    'pinned_at', m.pinned_at,
    'forwarded_from', m.forwarded_from,
    'sent_as_agency', m.sent_as_agency,
    'sent_by_person', m.sent_by_person,
    'as_agency', case
      when m.sent_as_agency is null then null
      else jsonb_build_object(
        'id', ag.id,
        'name', ag.name,
        'slug', ag.slug,
        'logo_url', case when ag.logo_url like 'https://%' then ag.logo_url else null end,
        'username', ap.username,
        'by_person', case
          when pp.id is null then null
          else jsonb_build_object('id', pp.id, 'username', pp.username, 'first_name', pp.first_name)
        end
      )
    end,
    'sender', jsonb_build_object(
      'id', m.sender_id,
      'username', coalesce(p.username, 'deleted-user'),
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', case when a.view_once then null else a.url end,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'position', a.position,
        'metadata', a.metadata,
        'preview', case when coalesce(a.view_once, false) then a.preview_data else null end,
        'view_once', coalesce(a.view_once, false),
        'viewed', case
          when coalesce(a.view_once, false) then
            case
              when m.sender_id = (select auth.uid()) then exists (
                select 1 from public.message_attachment_views v
                where v.attachment_id = a.id and v.user_id <> m.sender_id
              )
              else exists (
                select 1 from public.message_attachment_views v
                where v.attachment_id = a.id and v.user_id = (select auth.uid())
              )
            end
          else null
        end
      ) order by a.position, a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb) end,
    'reactions', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb) end,
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rc.user_id,
        'delivered_at', rc.delivered_at,
        'read_at', rc.read_at
      ))
      from public.message_receipts rc
      where rc.message_id = m.id
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_object_agg(t.language, t.body)
      from public.message_translations t
      where t.message_id = m.id
        and t.user_id = (select auth.uid())
    ), '{}'::jsonb)
  )
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  left join public.agencies ag on ag.id = m.sent_as_agency
  left join public.profiles ap on ap.id = ag.agency_user_id
  left join public.profiles pp on pp.id = m.sent_by_person
  where m.id = p_message_id
    and (
      (select auth.uid()) is null
      or exists (
        select 1
        from public.conversation_participants cp
        where cp.conversation_id = m.conversation_id
          and cp.user_id = (select auth.uid())
      )
    );
$function$;

CREATE OR REPLACE FUNCTION public.send_message(p_conversation_id uuid, p_client_id uuid, p_body text DEFAULT NULL::text, p_kind text DEFAULT 'text'::text, p_reply_to uuid DEFAULT NULL::uuid, p_attachment jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  c_fee constant integer := 12;
  v_uid uuid := (select auth.uid());
  v_peer uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_id uuid;
  v_recent integer;
  v_attachment_kind text;
  v_attachment_url text;
  v_view_once boolean := false;
  v_preview text;
  v_metadata jsonb;
  v_latitude double precision;
  v_longitude double precision;
  v_conv_kind text;
  v_room jsonb;
  v_slow integer := 0;
  v_last_mine timestamptz;
  v_limit integer := 20;
  v_everyone boolean := false;
  v_users uuid[] := '{}'::uuid[];
  v_reply_author uuid;
  v_mentions jsonb;
  v_sender_gender text;
  v_peer_gender text;
  v_unlock_id uuid;
  v_wallet public.coin_wallets;
  v_settings public.finance_settings;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select c.kind into v_conv_kind
  from public.conversations c
  where c.id = p_conversation_id;
  if v_conv_kind is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  if v_conv_kind = 'direct' then
    v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
    if v_peer is null then
      raise exception 'invalid_conversation' using errcode = '22023';
    end if;
    if public.account_is_hidden(v_peer) then
      raise exception 'peer_unavailable' using errcode = '22023';
    end if;
    perform public.messaging_assert_not_blocked(v_uid, v_peer);
  else
    v_room := public.messaging_room_of(p_conversation_id, v_uid);
    if v_room is null or (v_room ->> 'archived') = 'true' then
      raise exception 'room_closed' using errcode = '42501';
    end if;
    if (v_room ->> 'banned') = 'true' then
      raise exception 'room_banned' using errcode = '42501';
    end if;
    if (v_room ->> 'left') = 'true' then
      raise exception 'not_a_member' using errcode = '42501';
    end if;
    if (v_room ->> 'can_send') is distinct from 'true' then
      raise exception 'room_read_only' using errcode = '42501';
    end if;
    v_slow := coalesce((v_room ->> 'slow_mode_seconds')::int, 0);
    v_limit := 10;
  end if;

  if p_client_id is null then
    raise exception 'client_id_required' using errcode = '22023';
  end if;
  if p_kind not in ('text', 'image', 'video', 'audio', 'file', 'location') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) < 1) then
    raise exception 'empty_message' using errcode = '22023';
  end if;
  if p_kind <> 'text' and v_conv_kind <> 'direct'
     and coalesce((v_room -> 'settings' ->> 'allow_media'), 'true') = 'false' then
    raise exception 'room_media_disabled' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_uid
      and client_id = p_client_id
  ) then
    perform public.assert_message_quota(v_uid);
  end if;

  if p_kind = 'location' then
    if p_attachment is null
       or jsonb_typeof(p_attachment) <> 'object'
       or p_attachment ->> 'kind' is distinct from 'location' then
      raise exception 'location_required' using errcode = '22023';
    end if;
    begin
      v_latitude := (p_attachment ->> 'latitude')::double precision;
      v_longitude := (p_attachment ->> 'longitude')::double precision;
    exception when others then
      raise exception 'invalid_location' using errcode = '22023';
    end;
    if v_latitude is null or v_longitude is null
       or v_latitude < -90 or v_latitude > 90
       or v_longitude < -180 or v_longitude > 180 then
      raise exception 'invalid_location' using errcode = '22023';
    end if;
    v_metadata := jsonb_build_object(
      'latitude', v_latitude,
      'longitude', v_longitude,
      'label', nullif(btrim(coalesce(p_attachment ->> 'label', '')), '')
    );
  end if;

  select count(*) into v_recent
  from public.messages
  where sender_id = v_uid
    and conversation_id = p_conversation_id
    and created_at > now() - interval '10 seconds';
  if v_recent >= v_limit then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  if v_slow > 0 then
    select max(m.created_at) into v_last_mine
    from public.messages m
    where m.conversation_id = p_conversation_id
      and m.sender_id = v_uid;
    if v_last_mine is not null
       and v_last_mine > now() - make_interval(secs => v_slow) then
      raise exception 'slow_mode' using errcode = '54000';
    end if;
  end if;

  if p_reply_to is not null and not exists (
    select 1 from public.messages
    where id = p_reply_to and conversation_id = p_conversation_id
  ) then
    raise exception 'invalid_reply' using errcode = '22023';
  end if;

  -- Oda bahsetmeleri: @kullanıcı_adı (üye olanlar) + @tüm ekip (yalnız owner/admin).
  if v_conv_kind <> 'direct' and v_body is not null then
    if lower(v_body) ~ '@(everyone|herkes|tüm ekip|tüm_ekip)' then
      if public.messaging_role_rank(v_room ->> 'role') < 3 then
        raise exception 'mention_all_denied' using errcode = '42501';
      end if;
      v_everyone := true;
    end if;

    select coalesce(array_agg(m.user_id), '{}'::uuid[]) into v_users
    from public.profiles pr
    join public.conversation_participants m
      on m.user_id = pr.id and m.conversation_id = p_conversation_id
    where pr.username is not null
      and char_length(pr.username) >= 3
      and m.user_id <> v_uid
      and m.left_at is null
      and m.banned_at is null
      and position('@' || pr.username in v_body) > 0;

    if p_reply_to is not null then
      select m.sender_id into v_reply_author
      from public.messages m
      where m.id = p_reply_to;
      if v_reply_author is not null and v_reply_author <> v_uid then
        v_users := array_append(v_users, v_reply_author);
      end if;
    end if;

    if v_everyone or coalesce(array_length(v_users, 1), 0) > 0 then
      v_mentions := jsonb_build_object(
        'all', v_everyone,
        'users', coalesce((select jsonb_agg(distinct u)
                           from unnest(v_users) as u), '[]'::jsonb)
      );
    end if;
  end if;

  -- Kadınlara ilk mesaj: erkek -> kadın DM'de tek seferlik 12 coin.
  -- Kabul edilmiş arkadaşlıkta ücret alınmaz; daha önce açılmış çiftlerde
  -- tekrar ücret alınmaz. Eski sohbetlerde de ilk ücretli mesajda 12 coin düşer.
  if v_conv_kind = 'direct'
     and public.feature_enabled('chat.women_message_fee') then
    select coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender))
      into v_sender_gender
    from public.profiles pr
    where pr.id = v_uid;
    select coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender))
      into v_peer_gender
    from public.profiles pr
    where pr.id = v_peer;

    if v_sender_gender = 'male' and v_peer_gender = 'female'
       and not public.is_admin_account(v_uid)
       and not public.is_admin_account(v_peer)
       and not exists (
         select 1 from public.friendships f
         where f.status = 'accepted'
           and (
             (f.requester_id = v_uid and f.addressee_id = v_peer)
             or (f.requester_id = v_peer and f.addressee_id = v_uid)
           )
       ) then
      if not exists (
        select 1 from public.direct_message_unlocks u
        where u.user_id = v_uid and u.peer_id = v_peer
      ) then
        -- Eşzamanlı ilk mesaj istekleri çift başına tek sıraya girer.
        perform pg_advisory_xact_lock(
          hashtextextended(
            'direct_message_unlock:'
              || least(v_uid::text, v_peer::text)
              || ':' || greatest(v_uid::text, v_peer::text),
            0
          )
        );

        select u.id into v_unlock_id
        from public.direct_message_unlocks u
        where u.user_id = v_uid and u.peer_id = v_peer;

        if v_unlock_id is null then
          perform public.ensure_finance_accounts(v_uid);
          select * into v_wallet
          from public.coin_wallets
          where user_id = v_uid
          for update;

          v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
          if v_available < c_fee then
            raise exception 'insufficient_balance';
          end if;

          select * into v_settings from public.finance_settings where id = 1;
          if coalesce(v_settings.bonus_spend_first, true) then
            v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), c_fee), 0);
            v_purchased_used := c_fee - v_bonus_used;
          else
            v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), c_fee), 0);
            v_bonus_used := c_fee - v_purchased_used;
          end if;

          insert into public.direct_message_unlocks (
            user_id, peer_id, coins, bonus_coins_spent, purchased_coins_spent
          )
          values (
            v_uid, v_peer, c_fee, v_bonus_used::integer, v_purchased_used::integer
          )
          returning id into v_unlock_id;

          if v_bonus_used > 0 then
            insert into public.coin_ledger (
              user_id, entry_type, coin_kind, delta, balance_before, balance_after,
              status, direct_message_unlock_id, idempotency_key
            )
            values (
              v_uid, 'message_unlock_spend', 'bonus', -v_bonus_used,
              v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
              'completed', v_unlock_id,
              'direct_message_unlock:' || v_unlock_id::text || ':bonus'
            );
          end if;

          if v_purchased_used > 0 then
            insert into public.coin_ledger (
              user_id, entry_type, coin_kind, delta, balance_before, balance_after,
              status, direct_message_unlock_id, idempotency_key
            )
            values (
              v_uid, 'message_unlock_spend', 'purchased', -v_purchased_used,
              v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
              'completed', v_unlock_id,
              'direct_message_unlock:' || v_unlock_id::text || ':purchased'
            );
          end if;

          update public.coin_wallets
          set
            purchased_coins = purchased_coins - v_purchased_used,
            bonus_coins = bonus_coins - v_bonus_used,
            spent_coins = spent_coins + c_fee,
            updated_at = now()
          where user_id = v_uid;
        end if;
      end if;
    end if;
  end if;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, reply_to_id, mentions
  )
  values (p_conversation_id, v_uid, p_client_id, v_body, p_kind, p_reply_to, v_mentions)
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id
    from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_uid
      and client_id = p_client_id;
  end if;

  if p_attachment is not null and jsonb_typeof(p_attachment) = 'object' then
    v_attachment_kind := p_attachment ->> 'kind';
    v_attachment_url := p_attachment ->> 'url';
    v_view_once := coalesce(
      v_attachment_kind in ('image', 'video')
      and lower(coalesce(p_attachment ->> 'view_once', 'false')) = 'true',
      false
    );
    v_preview := case
      when v_view_once
       and p_attachment ->> 'preview' like 'data:image/jpeg;base64,%'
       and char_length(p_attachment ->> 'preview') between 23 and 4096
      then p_attachment ->> 'preview'
      else null
    end;
    if v_attachment_kind in ('image', 'video', 'audio', 'file', 'location')
       and v_attachment_url like 'https://%' then
      insert into public.message_attachments (
        message_id, kind, url, storage_key, file_name,
        content_type, size_bytes, duration_ms, width, height, metadata, view_once, preview_data
      )
      values (
        v_id,
        v_attachment_kind,
        v_attachment_url,
        nullif(p_attachment ->> 'storage_key', ''),
        nullif(p_attachment ->> 'file_name', ''),
        nullif(p_attachment ->> 'content_type', ''),
        nullif(p_attachment ->> 'size_bytes', '')::bigint,
        nullif(p_attachment ->> 'duration_ms', '')::integer,
        nullif(p_attachment ->> 'width', '')::integer,
        nullif(p_attachment ->> 'height', '')::integer,
        v_metadata,
        v_view_once,
        v_preview
      )
      on conflict do nothing;
    end if;
  end if;

  -- Bahsedilen kişiler (rows) — @tüm ekip satır üretmez, fan-out mentions jsonb okur.
  if v_mentions is not null and jsonb_typeof(v_mentions -> 'users') = 'array' then
    insert into public.message_mentions (message_id, user_id, kind)
    select v_id, mu::uuid, 'user'
    from jsonb_array_elements_text(v_mentions -> 'users') as mm(mu)
    on conflict (message_id, user_id) do nothing;
  end if;

  insert into public.message_receipts (message_id, user_id)
  select v_id, user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where message_id = v_id and user_id = v_uid;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_id),
      last_message_preview = left(
        coalesce(v_body, nullif(p_attachment ->> 'label', ''), '[' || p_kind || ']'),
        140
      ),
      last_message_kind = p_kind
  where id = p_conversation_id;

  return public.messaging_message_json(v_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.send_media_message(p_conversation_id uuid, p_client_id uuid, p_body text DEFAULT NULL::text, p_kind text DEFAULT 'image'::text, p_reply_to uuid DEFAULT NULL::uuid, p_attachments jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_count integer;
  v_message jsonb;
  v_id uuid;
  v_first jsonb;
begin
  if jsonb_typeof(p_attachments) is distinct from 'array' then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_attachments);
  if v_count < 1 or v_count > 20 then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_attachments) as item
    where jsonb_typeof(item) is distinct from 'object'
      or coalesce(item ->> 'kind', '') not in ('image', 'video')
      or coalesce(item ->> 'url', '') not like 'https://%'
  ) then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;
  if p_kind not in ('image', 'video', 'file') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;

  v_first := p_attachments -> 0;
  v_message := public.send_message(
    p_conversation_id,
    p_client_id,
    p_body,
    p_kind,
    p_reply_to,
    v_first
  );
  v_id := nullif(v_message ->> 'id', '')::uuid;
  if v_id is null then
    raise exception 'send_failed' using errcode = '22023';
  end if;

  insert into public.message_attachments (
    message_id, kind, url, storage_key, file_name,
    content_type, size_bytes, duration_ms, width, height, position, view_once, preview_data
  )
  select
    v_id,
    item ->> 'kind',
    item ->> 'url',
    nullif(item ->> 'storage_key', ''),
    nullif(item ->> 'file_name', ''),
    nullif(item ->> 'content_type', ''),
    nullif(item ->> 'size_bytes', '')::bigint,
    nullif(item ->> 'duration_ms', '')::integer,
    nullif(item ->> 'width', '')::integer,
    nullif(item ->> 'height', '')::integer,
    (ordinality - 1)::integer,
    coalesce(
      item ->> 'kind' in ('image', 'video')
      and lower(coalesce(item ->> 'view_once', 'false')) = 'true',
      false
    ),
    case
      when item ->> 'kind' in ('image', 'video')
       and lower(coalesce(item ->> 'view_once', 'false')) = 'true'
       and item ->> 'preview' like 'data:image/jpeg;base64,%'
       and char_length(item ->> 'preview') between 23 and 4096
      then item ->> 'preview'
      else null
    end
  from jsonb_array_elements(p_attachments) with ordinality as entries(item, ordinality)
  where ordinality > 1
  on conflict do nothing;

  return public.messaging_message_json(v_id);
end;
$function$;

create or replace function public.open_view_once_attachment(p_attachment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_attachment public.message_attachments%rowtype;
  v_sender uuid;
  v_conversation uuid;
  v_deleted boolean;
  v_inserted integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_attachment
  from public.message_attachments a
  where a.id = p_attachment_id
  for update;
  if not found then
    raise exception 'attachment_not_found' using errcode = '22023';
  end if;
  select m.sender_id, m.conversation_id, m.deleted_for_all
    into v_sender, v_conversation, v_deleted
  from public.messages m
  where m.id = v_attachment.message_id;
  if v_sender is null then
    raise exception 'attachment_not_found' using errcode = '22023';
  end if;
  perform public.messaging_assert_participant(v_conversation, v_uid);
  if v_deleted then
    raise exception 'message_deleted' using errcode = '42501';
  end if;
  if coalesce(v_attachment.view_once, false) is not true
     or v_attachment.kind not in ('image', 'video') then
    raise exception 'not_view_once' using errcode = '22023';
  end if;
  if v_sender = v_uid then
    raise exception 'view_once_sender' using errcode = '42501';
  end if;
  insert into public.message_attachment_views (attachment_id, user_id)
  values (p_attachment_id, v_uid)
  on conflict (attachment_id, user_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    raise exception 'already_viewed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'id', v_attachment.id,
    'kind', v_attachment.kind,
    'url', v_attachment.url,
    'file_name', v_attachment.file_name,
    'content_type', v_attachment.content_type,
    'size_bytes', v_attachment.size_bytes,
    'duration_ms', v_attachment.duration_ms,
    'width', v_attachment.width,
    'height', v_attachment.height,
    'view_once', true,
    'viewed', true
  );
end;
$function$;

revoke all on function public.open_view_once_attachment(uuid) from public, anon;
grant execute on function public.open_view_once_attachment(uuid) to authenticated;

-- Alıcı görüntüleyiciyi kapattığında tek kullanımlık ek kalıcı olarak kaldırılır:
-- ek satırı ve görüntüleme kaydı silinir, R2 nesnesi mevcut media_purge_queue
-- üzerinden temizlenmeye bırakılır, mesaj boş kaldıysa iki taraftan da
-- görünmeyecek şekilde silinmiş işaretlenir. Mesajda başka ekler veya metin
-- varsa yalnızca tüketilen ek düşer. Çağrı idempotenttir.
create or replace function public.consume_view_once_attachment(p_attachment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_attachment public.message_attachments%rowtype;
  v_msg public.messages%rowtype;
  v_remaining integer := 0;
  v_has_body boolean := false;
  v_deleted boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_attachment
  from public.message_attachments a
  where a.id = p_attachment_id
  for update;
  if not found then
    return jsonb_build_object('ok', true, 'message_deleted', false);
  end if;

  select * into v_msg
  from public.messages m
  where m.id = v_attachment.message_id
  for update;
  if not found then
    delete from public.message_attachments where id = p_attachment_id;
    return jsonb_build_object('ok', true, 'message_deleted', false);
  end if;

  perform public.messaging_assert_participant(v_msg.conversation_id, v_uid);

  if coalesce(v_attachment.view_once, false) is not true
     or v_attachment.kind not in ('image', 'video') then
    raise exception 'not_view_once' using errcode = '22023';
  end if;
  if v_msg.sender_id = v_uid then
    raise exception 'view_once_sender' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.message_attachment_views v
    where v.attachment_id = p_attachment_id
      and v.user_id = v_uid
  ) then
    raise exception 'not_viewed' using errcode = '42501';
  end if;

  if v_attachment.storage_key is not null and char_length(v_attachment.storage_key) between 1 and 200 then
    insert into public.media_purge_queue (user_id, scope, prefix, phase)
    values (v_msg.sender_id, 'r2-chat', v_attachment.storage_key, 'personal')
    on conflict (prefix) do nothing;
  end if;

  delete from public.message_attachments where id = p_attachment_id;

  select count(*) into v_remaining
  from public.message_attachments a
  where a.message_id = v_msg.id;
  v_has_body := nullif(btrim(coalesce(v_msg.body, '')), '') is not null;

  if v_remaining = 0 and not v_has_body then
    update public.messages
    set deleted_at = now(),
        deleted_for_all = true,
        view_once_consumed_at = now()
    where id = v_msg.id;

    update public.conversations
    set last_message_preview = null,
        last_message_kind = null
    where id = v_msg.conversation_id
      and last_message_at = v_msg.created_at;
    v_deleted := true;
  else
    update public.messages
    set view_once_consumed_at = now(),
        kind = case when v_remaining = 0 then 'text' else kind end
    where id = v_msg.id;
  end if;

  return jsonb_build_object('ok', true, 'message_deleted', v_deleted);
end;
$function$;

revoke all on function public.consume_view_once_attachment(uuid) from public, anon;
grant execute on function public.consume_view_once_attachment(uuid) to authenticated;
