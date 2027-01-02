-- Kadınlara ilk mesaj ücreti: erkek hesabından kadın hesabına ilk mesaj
-- tek seferlik 12 coin ile açılır; sonraki mesajlar ücretsizdir.
--
-- Tasarım ilkeleri:
--   * Kilit çift (gönderen, alıcı) başına tek kayıttır. Aynı kadına daha önce
--     mesaj göndermiş erkekler (geçmiş sohbetler), kabul edilmiş arkadaşlar ve
--     özellik kapalıyken gönderilenler ücretlendirilmez.
--   * Ücret denetimi ve bakiye düşümü yalnızca sunucudaki send_message içinde
--     yapılır. Çift başına advisory transaction lock eşzamanlı ilk mesajları
--     sıraya sokar; ikinci istekte kilit zaten açılmış olur.
--   * Mesaj ekleme başarısız olursa aynı transaction geri alınır; ücret ve
--     kilit birlikte yuvarlanır. Aynı client_id ile tekrar deneme ücret almaz.
--   * Tabloya doğrudan erişim kapalıdır; yalnızca security definer RPC.
--   * Kayıtlar mali kayıttır: yalnızca hesap silme fazında temizlenir.

begin;

-- ---------------------------------------------------------------------------
-- 1) İlk mesaj açılış kayıtları
-- ---------------------------------------------------------------------------

create table if not exists public.direct_message_unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  peer_id uuid not null references auth.users (id) on delete restrict,
  coins integer not null default 12
    constraint direct_message_unlocks_coins_check check (coins = 12),
  bonus_coins_spent integer not null default 0
    constraint direct_message_unlocks_bonus_check check (bonus_coins_spent >= 0),
  purchased_coins_spent integer not null default 0
    constraint direct_message_unlocks_purchased_check check (purchased_coins_spent >= 0),
  created_at timestamptz not null default now(),
  constraint direct_message_unlocks_unique unique (user_id, peer_id),
  constraint direct_message_unlocks_distinct check (user_id <> peer_id),
  constraint direct_message_unlocks_spend_math check (
    bonus_coins_spent + purchased_coins_spent = coins
  )
);

create index if not exists direct_message_unlocks_user_created_idx
  on public.direct_message_unlocks (user_id, created_at desc);

alter table public.direct_message_unlocks enable row level security;
revoke all on public.direct_message_unlocks from public, anon, authenticated;

drop trigger if exists direct_message_unlocks_immutable on public.direct_message_unlocks;
create trigger direct_message_unlocks_immutable
before update or delete on public.direct_message_unlocks
for each row execute function public.prevent_financial_mutation();

-- ---------------------------------------------------------------------------
-- 2) Defter bağı
-- ---------------------------------------------------------------------------

alter table public.coin_ledger
  add column if not exists direct_message_unlock_id uuid
    references public.direct_message_unlocks (id) on delete restrict;

create index if not exists coin_ledger_direct_message_unlock_idx
  on public.coin_ledger (direct_message_unlock_id)
  where direct_message_unlock_id is not null;

alter table public.coin_ledger drop constraint if exists coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or task_earn_reward_id is not null
  or frame_id is not null
  or gift_transaction_id is not null
  or referral_reward_id is not null
  or private_photo_id is not null
  or call_voice_unlock_id is not null
  or reservation_id is not null
  or direct_message_unlock_id is not null
  or entry_type = any (array[
    'admin_adjustment'::public.coin_entry_type,
    'frame_purchase'::public.coin_entry_type,
    'star_reward'::public.coin_entry_type,
    'identity_reward'::public.coin_entry_type,
    'welcome_bonus'::public.coin_entry_type,
    'avatar_bonus'::public.coin_entry_type
  ])
);

-- ---------------------------------------------------------------------------
-- 3) Sohbet ekranı ücret durumu RPC
-- ---------------------------------------------------------------------------

create or replace function public.get_direct_message_fee(p_conversation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to public, pg_temp
as $$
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

  v_eligible := (v_sender_gender = 'male' and v_peer_gender = 'female');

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
$$;

revoke all on function public.get_direct_message_fee(uuid) from public, anon;
grant execute on function public.get_direct_message_fee(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) send_message: ilk mesajda tek seferlik 12 coin
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- 5) Hesap silme: ilk mesaj kilitlerini temizle (açık ödeme talebi hariç)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.erase_financial_records(p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_open_withdrawals boolean;
  v_ledger integer := 0;
  v_ledger_left integer := 0;
  v_charges integer := 0;
  v_payments integer := 0;
  v_rewards integer := 0;
  v_wallet_coins integer := 0;
  v_private_purchases integer := 0;
  v_voice_unlocks integer := 0;
  v_message_unlocks integer := 0;
  v_wallet_docs integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Uçan ödeme/ödeme talebi varsa kazanç defteri kanıt olarak kalır.
  select exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = p_uid and wr.resolved_at is null
  ) into v_open_withdrawals;

  select count(*) into v_ledger from public.coin_ledger where user_id = p_uid;

  -- Sohbet medyası 30 günlük itiraz süresi sonrası kuyruğa girer.
  perform public.queue_media_purge(p_uid, 'financial');

  perform set_config('app.erasure', 'on', true);

  -- Cüzdan belgeleri (dekont / resmi belge) kişisel veri taşır. Satır silinince
  -- AFTER DELETE tetikleyicisi dosyayı storage.objects üzerinden de kaldırır.
  select count(*) into v_wallet_docs from public.wallet_documents where user_id = p_uid;
  delete from public.wallet_documents where user_id = p_uid;

  -- task_rewards <-> coin_ledger arasında karşılıklı RESTRICT FK döngüsü var.
  -- Döngü task_rewards tarafından kırılır; coin_ledger.task_reward_id
  -- boşaltılmaz, çünkü coin_ledger_relation beklemesi entry_type
  -- 'task_reward' satırının en az bir bağ taşımasını zorunlu kılıyor ve
  -- boşaltma 23514 ile tüm mali silmeyi iptal ediyordu (canlı testte görüldü).
  -- Bekleyen ödeme talebi olan hesapta görev ödülleri ve defter satırları
  -- kazancın dayanağı olarak kalır; kimlik zaten silinmiş profil maskeyle
  -- örtüldüğü için kişisel veri taşımazlar.
  if not v_open_withdrawals then
    select count(*) into v_rewards
      from public.task_rewards where user_id = p_uid;

    update public.task_rewards tr
       set ledger_id = null
     where tr.user_id = p_uid and tr.ledger_id is not null;

    delete from public.coin_ledger cl
     where cl.task_reward_id in (
       select tr.id from public.task_rewards tr where tr.user_id = p_uid
     );

    delete from public.task_rewards where user_id = p_uid;
  end if;

  if v_open_withdrawals then
    -- IBAN ve hesap bilgisi silinir, talep ve kazanç satırları kalır.
    -- account_holder/bank_name NOT NULL, payout_methods_channel ise
    -- iban <-> account_number tekini zorunlu tutuyor; bu yüzden maskeleme
    -- boşaltarak değil yer tutucuyla yapılır (canlı testte 23502/23514
    -- verildiği için bu şekli aldı).
    update public.payout_methods
       set account_holder = 'REDACTED',
           bank_name = 'REDACTED',
           iban = case when iban is not null then 'REDACTED' else null end,
           account_number = case when account_number is not null then 'REDACTED' else null end,
           payout_details = case when payout_details is not null then 'REDACTED' else null end,
           note = case when note is not null then 'REDACTED' else null end,
           bank_address = null,
           updated_at = now()
     where user_id = p_uid;

    -- Talep satırı kanıt olarak kalsa da içindeki IBAN kopyası aynı kişisel
    -- veridir; anahtar adı korunarak maskelenir.
    update public.withdrawal_requests
       set payout_snapshot = coalesce((
             select jsonb_object_agg(k, case
                      when k in ('iban', 'account_number', 'account_holder',
                                 'bank_name', 'bank_address', 'holder',
                                 'payout_details', 'note')
                        then '"REDACTED"'::jsonb else v end)
             from jsonb_each(payout_snapshot) as t(k, v)
           ), '{}'::jsonb),
           updated_at = now()
     where user_id = p_uid;
  else
    delete from public.earnings_releases where user_id = p_uid;
    delete from public.commission_ledger where callee_id = p_uid;
    -- Kendi kazanç satırları önce gider: call_charges üzerindeki
    -- earnings_ledger_call_charge_id_fkey (RESTRICT) aksi halde ücret
    -- silmeyi iptal ettiriyor (canlı testte 23503 görüldü).
    delete from public.earnings_ledger where user_id = p_uid;

    -- Silinecek ücretin dayandığı coin_ledger satırı KALIR: o satır çağıran
    -- kullanıcının kendi harcama kanıtıdır ve RESTRICT FK ile ücreti tutar.
    -- Böyle bir satır varsa ücret silinmez (ürün kararı: karşı tarafın
    -- kaydına dokunma), fonksiyon 23503 ile iptal olmaz.
    select count(*) into v_charges
      from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    delete from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    -- cc.caller_id = p_uid olan çağrı ücretleri KALIR: o kayıt karşı
    -- kullanıcının kazancının dayanağıdır (ürün kararı).
    delete from public.earnings_ledger where user_id = p_uid;

    delete from public.withdrawal_events where user_id = p_uid;
    delete from public.withdrawal_requests where user_id = p_uid;
    delete from public.payout_methods where user_id = p_uid;
    delete from public.earnings_wallets where user_id = p_uid;
  end if;

  -- Satın alma tarafı: son 90 günün ödemeleri iade eşleştirmesi için durur.
  delete from public.payment_events pe
   where pe.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  delete from public.payment_refunds pr
   where pr.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  select count(*) into v_payments from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  delete from public.coin_ledger cl
   where cl.user_id = p_uid
     and (cl.payment_id is null
          or not exists (
            select 1 from public.payments pp
             where pp.id = cl.payment_id
               and pp.paid_at >= now() - interval '90 days'
          ))
     -- Bekleyen ödeme talebi olan hesapta task_rewards satırları kanıt olarak
     -- duruyor; onların defter satırı silinirse RESTRICT FK fonksiyonu
     -- iptal ettirir (canlı testte 23503 görüldü).
     and not exists (
       select 1 from public.task_rewards tr where tr.ledger_id = cl.id
     );

  delete from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  select coalesce(sum(total_coins), 0) into v_wallet_coins
    from public.coin_wallets where user_id = p_uid;

  delete from public.coin_wallets where user_id = p_uid;

  if not v_open_withdrawals then
    -- Bağlı defter satırları silindiyse kalan coin_ledger satırları da gider.
    delete from public.coin_ledger where user_id = p_uid;

    -- Özel fotoğraf satın alma kayıtları mali kayıttır; çağıran tarafta
    -- (alıcı ya da satıcı) temizlenir. İlan satırı varsa erişimi zaten
    -- kapatılmıştır; karşı tarafın defterindeki bağ bozulmaz.
    delete from public.private_photo_purchases pu
     where pu.buyer_id = p_uid or pu.seller_id = p_uid;
    get diagnostics v_private_purchases = row_count;

    -- Mikrofon açma kayıtları defter satırlarından sonra silinir;
    -- coin_ledger.call_voice_unlock_id RESTRICT bağı buna izin verir.
    delete from public.call_voice_unlocks vu
     where vu.user_id = p_uid;
    get diagnostics v_voice_unlocks = row_count;

    -- İlk mesaj açılış kayıtları da defter satırlarından sonra silinir;
    -- coin_ledger.direct_message_unlock_id RESTRICT bağı buna izin verir.
    -- Yalnızca bu kullanıcının ödediği kilitler (user_id) silinir; başka bir
    -- kullanıcının bu kişiye ödediği açılış kaydı varsa korunur.
    delete from public.direct_message_unlocks dmu
     where dmu.user_id = p_uid;
    get diagnostics v_message_unlocks = row_count;
  end if;

  select count(*) into v_ledger_left from public.coin_ledger where user_id = p_uid;

  perform set_config('app.erasure', 'off', true);

  return jsonb_build_object(
    'coin_ledger_deleted', greatest(0, v_ledger - v_ledger_left),
    'coin_ledger_retained', v_ledger_left,
    'task_rewards_deleted', v_rewards,
    'call_charges_deleted', v_charges,
    'payments_deleted', v_payments,
    'private_purchases_deleted', v_private_purchases,
    'voice_unlocks_deleted', v_voice_unlocks,
    'message_unlocks_deleted', v_message_unlocks,
    'coins_forfeited', v_wallet_coins,
    'wallet_documents_deleted', v_wallet_docs,
    'earnings_retained_for_withdrawal', v_open_withdrawals
  );
end;
$function$;

notify pgrst, 'reload schema';

commit;
