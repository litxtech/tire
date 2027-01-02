-- ---------------------------------------------------------------------------
-- Kadınlara ilk mesaj ücreti: admin hesapları muaf.
--
-- Aktif admin_members kaydı olan (herhangi bir admin rolü) ve profili aktif
-- olan hesaplar ile onlara mesaj gönderenler 12 coin ücretinden muaftır.
-- Bu değişiklik canlıdaki güncel fonksiyon tanımları (pg_get_functiondef)
-- korunarak yalnızca admin muafiyeti eklenerek yazılmıştır.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.is_admin_account(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select exists (
    select 1
    from public.admin_members am
    join public.profiles_private pp on pp.user_id = am.user_id
    where am.user_id = p_user_id
      and am.active
      and pp.status = 'active'
  );
$function$;

revoke all on function public.is_admin_account(uuid) from public, anon, authenticated;
grant execute on function public.is_admin_account(uuid) to service_role;

CREATE OR REPLACE FUNCTION public.get_direct_message_fee(p_conversation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  c_cost constant integer := 12;
  v_uid uuid := (select auth.uid());
  v_kind text;
  v_peer uuid;
  v_enabled boolean;
  v_sender_gender text;
  v_peer_gender text;
  v_unlocked boolean := false;
  v_eligible boolean := false;
  v_balance bigint := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_conversation_id is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  select c.kind into v_kind
  from public.conversations c
  where c.id = p_conversation_id;
  if v_kind is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  v_enabled := public.feature_enabled('chat.women_message_fee');

  select coalesce(
    (select w.purchased_coins + w.bonus_coins
     from public.coin_wallets w
     where w.user_id = v_uid),
    0
  ) into v_balance;

  if v_kind <> 'direct' then
    return jsonb_build_object(
      'enabled', v_enabled,
      'eligible', false,
      'required', false,
      'unlocked', true,
      'price_coins', c_cost,
      'balance_total', v_balance
    );
  end if;

  v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
  if v_peer is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  select coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender))
    into v_sender_gender
  from public.profiles pr
  where pr.id = v_uid;

  select coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender))
    into v_peer_gender
  from public.profiles pr
  where pr.id = v_peer;

  -- Admin hesapları ücretten muaftır (gönderen veya alıcı aktif admin).
  v_eligible := (v_sender_gender = 'male' and v_peer_gender = 'female')
    and not public.is_admin_account(v_uid)
    and not public.is_admin_account(v_peer);

  if v_eligible then
    v_unlocked :=
      exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and (
            (f.requester_id = v_uid and f.addressee_id = v_peer)
            or (f.requester_id = v_peer and f.addressee_id = v_uid)
          )
      )
      or exists (
        select 1 from public.direct_message_unlocks u
        where u.user_id = v_uid and u.peer_id = v_peer
      )
      or exists (
        select 1 from public.messages m
        where m.conversation_id = p_conversation_id
          and m.sender_id = v_uid
          and m.kind in ('text', 'image', 'video', 'audio', 'file', 'location')
      );
  else
    v_unlocked := true;
  end if;

  return jsonb_build_object(
    'enabled', v_enabled,
    'eligible', v_eligible,
    'required', (v_enabled and v_eligible and not v_unlocked),
    'unlocked', v_unlocked,
    'price_coins', c_cost,
    'balance_total', v_balance
  );
end;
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
  -- Kabul edilmiş arkadaşlıkta, geçmişte bu sohbete gönderilmiş mesaj varsa
  -- (eski sohbetler) veya aynı client_id daha önce başarıyla yazıldıysa
  -- tekrar ücret alınmaz.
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
      ) and not exists (
        select 1 from public.messages m
        where m.conversation_id = p_conversation_id
          and m.sender_id = v_uid
          and m.kind in ('text', 'image', 'video', 'audio', 'file', 'location')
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

        if v_unlock_id is null and not exists (
          select 1 from public.messages m
          where m.conversation_id = p_conversation_id
            and m.sender_id = v_uid
            and m.kind in ('text', 'image', 'video', 'audio', 'file', 'location')
        ) then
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
    if v_attachment_kind in ('image', 'video', 'audio', 'file', 'location')
       and v_attachment_url like 'https://%' then
      insert into public.message_attachments (
        message_id, kind, url, storage_key, file_name,
        content_type, size_bytes, duration_ms, width, height, metadata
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
        v_metadata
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

commit;
