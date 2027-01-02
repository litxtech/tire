-- ===========================================================================
-- SİGO YAYINCILAR · Telegram tarzı grup için yönetici canlı özeti (Faz 1)
--
-- Bağlam: Yayıncı grubunda yönetici, her üyenin güncel kazancını ve hesap
-- özetini grupta isminin yanında görmek istiyor; eski akışta her kişi için
-- yönetim paneline tek tek girmek gerekiyordu. Bu migration yeni üç RPC ekler:
--
--   1. `admin_publishers_group_members(p_conversation_id uuid)`
--        Grubun tüm üyelerini tek çağrıda canlı özetle döndürür: bugünkü
--        kazanç (coin + USD), cüzdan/kazanç bakiyesi, bugünkü ve 30 günlük
--        görüşme/dakika, cevaplama oranı, toplam dakika, puan/reputasyon,
--        arkadaş/engel sayıları, en çok görüştüğü kişi, o anki aktif çağrı
--        (kiminle), son cihaz/işletim sistemi, son para çekme, çevrimiçi ve
--        son görülme. Yetki: `publishers.view` veya `chats.view`.
--
--   2. `admin_person_social(p_user_id uuid)`
--        Kişi kartının sosyal/oturum bölümü: engellediği / kendisini
--        engelleyenler, arkadaşlar (kabul edilmiş + bekleyen sayıları),
--        değerlendirme özeti ve son oylar, cihaz/OS kayıtları, giriş
--        istatistikleri, çevrimiçilik, oturum geçmişi ve günlük/haftalık/30
--        günlük/toplam uygulamada geçirilen dakika, hediye alıp verme özeti,
--        son para çekme talepleri. Yetki: `users.view`.
--
--   3. `admin_chat_send_message(p_conversation_id uuid, p_client_id uuid, p_body text)`
--        Yöneticinin herhangi bir sohbete (grup ya da birebir) kendi hesabından
--        metin mesajı yazması. Mesaj `messages` tablosuna normal kullanıcı
--        mesajı gibi düşer (makbuzlar, bildirim/push tetikleri, sohbet son
--        mesaj özeti korunur); her gönderim `admin_audit_log`'a
--        `chat_audit.send` olarak yazılır. `send_message`'in aksine katılımcı
--        şartı aramaz; `chats.view` yetkisi ister. Mevcut tablo RLS politikaları
--        ve `send_message` değiştirilmez.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Grup üyeleri + yönetici canlı özeti
-- ---------------------------------------------------------------------------
create or replace function public.admin_publishers_group_members(
  p_conversation_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_conv uuid := p_conversation_id;
  -- "Bugün" Türkiye saatine göre başlar; kullanıcılar TR diliminde.
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
  v_members jsonb;
begin
  if not (public.admin_has_permission('publishers.view') or public.admin_has_permission('chats.view')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if v_conv is null then
    select c.id into v_conv
      from public.conversations c
     where coalesce(c.settings ->> 'system_room', '') = 'publishers'
     order by (c.archived_at is not null), c.created_at
     limit 1;
  end if;

  if v_conv is null or not exists (select 1 from public.conversations c where c.id = v_conv) then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  with m as (
    select
      cp.user_id,
      cp.role,
      cp.joined_at,
      cp.banned_at,
      coalesce(
        nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
        nullif(btrim(coalesce(pr.username, '')), ''),
        left(cp.user_id::text, 8)
      ) as name,
      pr.username,
      nullif(btrim(coalesce(pr.avatar_url, '')), '') as avatar_url,
      coalesce(pr.is_publisher, false) as is_publisher,
      pr.publisher_granted_at,
      coalesce(pr.identity_verified, false) as identity_verified,
      coalesce(pr.price_per_minute, 0) as price_per_minute,
      coalesce(pv.status::text, 'active') as account_status,
      up.last_seen_at as presence_seen_at
    from public.conversation_participants cp
    left join public.profiles pr on pr.id = cp.user_id
    left join public.profiles_private pv on pv.user_id = cp.user_id
    left join public.user_presence up on up.user_id = cp.user_id
    where cp.conversation_id = v_conv
      and cp.left_at is null
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', m.user_id,
        'username', m.username,
        'name', m.name,
        'avatar_url', m.avatar_url,
        'role', m.role,
        'joined_at', m.joined_at,
        'banned_at', m.banned_at,
        'is_publisher', m.is_publisher,
        'publisher_granted_at', m.publisher_granted_at,
        'identity_verified', m.identity_verified,
        'account_status', m.account_status,
        'vip', coalesce(public.vip_active_for(m.user_id), false),
        'price_per_minute', m.price_per_minute,
        'online', (m.presence_seen_at is not null
                   and m.presence_seen_at > now() - interval '90 seconds'),
        'last_seen_at', greatest(
          m.presence_seen_at,
          (select max(ci.last_seen_at) from public.user_client_info ci where ci.user_id = m.user_id)
        ),

        -- Bugünkü kazanç ve görüşme
        'today_minor', coalesce((
          select sum(el.net_minor) from public.earnings_ledger el
           where el.user_id = m.user_id
             and el.created_at >= v_day_start
             and el.status in ('pending', 'available', 'paid')
        ), 0),
        'today_coins', coalesce((
          select sum(el.net_coins) from public.earnings_ledger el
           where el.user_id = m.user_id
             and el.created_at >= v_day_start
             and el.status in ('pending', 'available', 'paid')
        ), 0),
        'today_calls', coalesce((
          select count(*)::int from public.calls c
           where c.callee_id = m.user_id
             and c.answered_at is not null
             and c.created_at >= v_day_start
        ), 0),
        'today_minutes', coalesce((
          select round(sum(coalesce(c.billed_seconds, c.duration_seconds, 0))::numeric / 60, 1)
            from public.calls c
           where c.callee_id = m.user_id
             and c.answered_at is not null
             and c.created_at >= v_day_start
        ), 0),

        -- 30 günlük performans ve toplam
        'calls_30d', coalesce((
          select count(*)::int from public.calls c
           where c.callee_id = m.user_id
             and c.created_at >= now() - interval '30 days'
        ), 0),
        'minutes_30d', coalesce((
          select round(sum(coalesce(c.billed_seconds, c.duration_seconds, 0))::numeric / 60, 1)
            from public.calls c
           where c.callee_id = m.user_id
             and c.answered_at is not null
             and c.created_at >= now() - interval '30 days'
        ), 0),
        'answer_rate_30d', coalesce((
          select round(
                   (count(*) filter (where c.answered_at is not null)::numeric
                    / nullif(count(*), 0) * 100)
                 )::int
            from public.calls c
           where c.callee_id = m.user_id
             and c.created_at >= now() - interval '30 days'
        ), 0),
        'total_minutes', coalesce((
          select round(sum(coalesce(c.billed_seconds, c.duration_seconds, 0))::numeric / 60, 0)
            from public.calls c
           where c.callee_id = m.user_id
             and c.answered_at is not null
        ), 0),
        'last_call_at', (
          select max(c.created_at) from public.calls c
           where c.callee_id = m.user_id or c.caller_id = m.user_id
        ),

        -- Cüzdan / kazanç bakiyesi / son para çekme
        'earnings', jsonb_build_object(
          'available_usd', round(coalesce((select ew.available_minor from public.earnings_wallets ew where ew.user_id = m.user_id), 0)::numeric / 100, 2),
          'pending_usd', round(coalesce((select ew.pending_minor from public.earnings_wallets ew where ew.user_id = m.user_id), 0)::numeric / 100, 2),
          'in_transaction_usd', round(coalesce((select ew.in_transaction_minor from public.earnings_wallets ew where ew.user_id = m.user_id), 0)::numeric / 100, 2),
          'withdrawn_usd', round(coalesce((select ew.withdrawn_minor from public.earnings_wallets ew where ew.user_id = m.user_id), 0)::numeric / 100, 2),
          'lifetime_coins', coalesce((
            select sum(greatest(el.net_coins, 0)) from public.earnings_ledger el
             where el.user_id = m.user_id and el.entry_type <> 'reversal'
          ), 0)
        ),
        'wallet_coins', coalesce((
          select cw.total_coins from public.coin_wallets cw where cw.user_id = m.user_id
        ), 0),
        'last_withdrawal', (
          select jsonb_build_object(
                   'at', w.requested_at,
                   'amount_minor', w.amount_minor,
                   'currency', w.currency,
                   'status', w.status::text,
                   'resolved_at', w.resolved_at
                 )
            from public.withdrawal_requests w
           where w.user_id = m.user_id
           order by w.requested_at desc
           limit 1
        ),

        -- Sevgi / itibar
        'reputation', jsonb_build_object(
          'ratings_count', coalesce((select ur.ratings_count from public.user_reputation ur where ur.user_id = m.user_id), 0),
          'respectful', coalesce((select ur.respectful_count from public.user_reputation ur where ur.user_id = m.user_id), 0),
          'neutral', coalesce((select ur.neutral_count from public.user_reputation ur where ur.user_id = m.user_id), 0),
          'disrespectful', coalesce((select ur.disrespectful_count from public.user_reputation ur where ur.user_id = m.user_id), 0),
          'score', (
            select case when ur.ratings_count > 0
                        then round((ur.respectful_count - ur.disrespectful_count)::numeric / ur.ratings_count, 2)
                        else null end
              from public.user_reputation ur
             where ur.user_id = m.user_id
          )
        ),
        'friends_count', coalesce((
          select count(*)::int from public.friendships f
           where f.status = 'accepted'
             and (f.requester_id = m.user_id or f.addressee_id = m.user_id)
        ), 0),
        'blocked_count', coalesce((
          select count(*)::int from public.blocks b where b.blocker_id = m.user_id
        ), 0),
        'blocked_by_count', coalesce((
          select count(*)::int from public.blocks b where b.blocked_id = m.user_id
        ), 0),

        -- En çok görüştüğü kişi (son 90 gün)
        'top_partner', (
          select jsonb_build_object(
                   'user_id', p.peer_id,
                   'name', coalesce(
                     nullif(btrim(concat_ws(' ', pp.first_name, pp.last_name)), ''),
                     nullif(btrim(coalesce(pp.username, '')), ''),
                     left(p.peer_id::text, 8)
                   ),
                   'username', pp.username,
                   'avatar_url', nullif(btrim(coalesce(pp.avatar_url, '')), ''),
                   'calls', p.calls,
                   'minutes', round(p.seconds::numeric / 60, 1)
                 )
            from (
              select case when c.caller_id = m.user_id then c.callee_id else c.caller_id end as peer_id,
                     count(*)::int as calls,
                     sum(coalesce(c.billed_seconds, c.duration_seconds, 0))::bigint as seconds
                from public.calls c
               where (c.caller_id = m.user_id or c.callee_id = m.user_id)
                 and c.answered_at is not null
                 and c.created_at >= now() - interval '90 days'
               group by 1
               order by count(*) desc, max(c.created_at) desc
               limit 1
            ) p
            left join public.profiles pp on pp.id = p.peer_id
        ),

        -- O an süren çağrı (çalıyor ya da konuşuluyor)
        'active_call', (
          select jsonb_build_object(
                   'call_id', c.id,
                   'status', c.status::text,
                   'started_at', c.created_at,
                   'answered_at', c.answered_at,
                   'incoming', (c.callee_id = m.user_id),
                   'peer_id', case when c.caller_id = m.user_id then c.callee_id else c.caller_id end,
                   'peer_name', coalesce(
                     nullif(btrim(concat_ws(' ', pp.first_name, pp.last_name)), ''),
                     nullif(btrim(coalesce(pp.username, '')), ''),
                     left((case when c.caller_id = m.user_id then c.callee_id else c.caller_id end)::text, 8)
                   ),
                   'peer_username', pp.username,
                   'peer_avatar_url', nullif(btrim(coalesce(pp.avatar_url, '')), '')
                 )
            from public.calls c
            left join public.profiles pp
              on pp.id = (case when c.caller_id = m.user_id then c.callee_id else c.caller_id end)
           where c.status in ('ringing', 'accepted')
             and (c.caller_id = m.user_id or c.callee_id = m.user_id)
           order by c.created_at desc
           limit 1
        ),

        -- Telefon / işletim sistemi
        'device', (
          select jsonb_build_object(
                   'platform', ci.platform,
                   'os_name', ci.os_name,
                   'os_version', ci.os_version,
                   'device_model', ci.device_model,
                   'app_version', ci.app_version,
                   'last_seen_at', ci.last_seen_at
                 )
            from public.user_client_info ci
           where ci.user_id = m.user_id
           order by ci.last_seen_at desc nulls last
           limit 1
        )
      )
      order by public.messaging_role_rank(m.role) desc nulls last, m.joined_at asc nulls last
    ),
    '[]'::jsonb
  )
  into v_members
  from m;

  return jsonb_build_object(
    'conversation_id', v_conv,
    'generated_at', now(),
    'total', jsonb_array_length(v_members),
    'members', v_members
  );
end;
$$;

comment on function public.admin_publishers_group_members(uuid) is
  'Sigo Yayıncılar grubu üyeleri + yönetici canlı özeti (kazanç, çağrı, itibar, cihaz, aktif çağrı).';

alter function public.admin_publishers_group_members(uuid) owner to postgres;
revoke all on function public.admin_publishers_group_members(uuid) from public, anon;
grant execute on function public.admin_publishers_group_members(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Kişi sosyal / oturum özeti
-- ---------------------------------------------------------------------------
create or replace function public.admin_person_social(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
  v_client jsonb;
  v_devices jsonb;
  v_blocks_out jsonb;
  v_blocks_in jsonb;
  v_friends jsonb;
  v_pending_in integer := 0;
  v_pending_out integer := 0;
  v_rep jsonb;
  v_ratings jsonb;
  v_login jsonb;
  v_presence jsonb;
  v_settings jsonb;
  v_usage jsonb;
  v_sessions jsonb;
  v_gifts jsonb;
  v_withdrawals jsonb;
begin
  perform public.admin_require('users.view');
  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;

  -- Cihaz / işletim sistemi kayıtları
  select coalesce(jsonb_agg(jsonb_build_object(
           'platform', ci.platform,
           'os_name', ci.os_name,
           'os_version', ci.os_version,
           'device_model', ci.device_model,
           'app_version', ci.app_version,
           'browser', ci.browser,
           'first_seen_at', ci.first_seen_at,
           'last_seen_at', ci.last_seen_at
         ) order by ci.last_seen_at desc nulls last), '[]'::jsonb)
    into v_client
    from (
      select * from public.user_client_info
       where user_id = p_user_id
       order by last_seen_at desc nulls last
       limit 5
    ) ci;

  select coalesce(jsonb_agg(jsonb_build_object(
           'platform', d.platform,
           'os_name', d.os_name,
           'os_version', d.os_version,
           'device_model', d.device_model,
           'device_brand', d.device_brand,
           'is_emulator', d.is_emulator,
           'app_version', d.app_version,
           'first_seen_at', d.first_seen_at,
           'last_seen_at', d.last_seen_at
         ) order by d.last_seen_at desc nulls last), '[]'::jsonb)
    into v_devices
    from (
      select * from public.user_device_stable
       where user_id = p_user_id
       order by last_seen_at desc nulls last, created_at desc
       limit 5
    ) d;

  -- Engeller
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', b.blocked_id,
           'name', coalesce(
             nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
             nullif(btrim(coalesce(pr.username, '')), ''),
             left(b.blocked_id::text, 8)
           ),
           'username', pr.username,
           'avatar_url', nullif(btrim(coalesce(pr.avatar_url, '')), ''),
           'created_at', b.created_at
         ) order by b.created_at desc), '[]'::jsonb)
    into v_blocks_out
    from public.blocks b
    left join public.profiles pr on pr.id = b.blocked_id
   where b.blocker_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', b.blocker_id,
           'name', coalesce(
             nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
             nullif(btrim(coalesce(pr.username, '')), ''),
             left(b.blocker_id::text, 8)
           ),
           'username', pr.username,
           'avatar_url', nullif(btrim(coalesce(pr.avatar_url, '')), ''),
           'created_at', b.created_at
         ) order by b.created_at desc), '[]'::jsonb)
    into v_blocks_in
    from public.blocks b
    left join public.profiles pr on pr.id = b.blocker_id
   where b.blocked_id = p_user_id;

  -- Arkadaşlar
  select coalesce(jsonb_agg(jsonb_build_object(
           'friendship_id', f.id,
           'user_id', f.peer_id,
           'name', coalesce(
             nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
             nullif(btrim(coalesce(pr.username, '')), ''),
             left(f.peer_id::text, 8)
           ),
           'username', pr.username,
           'avatar_url', nullif(btrim(coalesce(pr.avatar_url, '')), ''),
           'since', coalesce(f.responded_at, f.created_at),
           'online', (up.last_seen_at is not null and up.last_seen_at > now() - interval '90 seconds')
         ) order by coalesce(f.responded_at, f.created_at) desc), '[]'::jsonb)
    into v_friends
    from (
      select x.id, x.responded_at, x.created_at,
             case when x.requester_id = p_user_id then x.addressee_id else x.requester_id end as peer_id
        from public.friendships x
       where x.status = 'accepted'
         and (x.requester_id = p_user_id or x.addressee_id = p_user_id)
    ) f
    left join public.profiles pr on pr.id = f.peer_id
    left join public.user_presence up on up.user_id = f.peer_id;

  select count(*) filter (where addressee_id = p_user_id)::int,
         count(*) filter (where requester_id = p_user_id)::int
    into v_pending_in, v_pending_out
    from public.friendships
   where status = 'pending'
     and (requester_id = p_user_id or addressee_id = p_user_id);

  -- İtibar / değerlendirme
  select jsonb_build_object(
           'ratings_count', coalesce(ur.ratings_count, 0),
           'respectful', coalesce(ur.respectful_count, 0),
           'neutral', coalesce(ur.neutral_count, 0),
           'disrespectful', coalesce(ur.disrespectful_count, 0),
           'score', case when coalesce(ur.ratings_count, 0) > 0
                         then round((ur.respectful_count - ur.disrespectful_count)::numeric / ur.ratings_count, 2)
                         else null end,
           'tags', coalesce(ur.tag_counts, '{}'::jsonb),
           'updated_at', ur.updated_at
         )
    into v_rep
    from (select 1) d
    left join public.user_reputation ur on ur.user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'rater_id', r.rater_id,
           'name', coalesce(
             nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
             nullif(btrim(coalesce(pr.username, '')), ''),
             left(r.rater_id::text, 8)
           ),
           'username', pr.username,
           'avatar_url', nullif(btrim(coalesce(pr.avatar_url, '')), ''),
           'respect', r.respect,
           'tags', r.tags,
           'created_at', r.created_at
         ) order by r.created_at desc), '[]'::jsonb)
    into v_ratings
    from (
      select * from public.user_ratings
       where ratee_id = p_user_id
       order by created_at desc
       limit 20
    ) r
    left join public.profiles pr on pr.id = r.rater_id;

  -- Giriş istatistikleri, çevrimiçilik, gizlilik tercihleri
  select jsonb_build_object(
           'login_count', coalesce(ls.login_count, 0),
           'first_login_at', ls.first_login_at,
           'last_login_at', ls.last_login_at
         )
    into v_login
    from (select 1) d
    left join public.user_login_stats ls on ls.user_id = p_user_id;

  select jsonb_build_object(
           'last_seen_at', up.last_seen_at,
           'online', (up.last_seen_at is not null and up.last_seen_at > now() - interval '90 seconds')
         )
    into v_presence
    from (select 1) d
    left join public.user_presence up on up.user_id = p_user_id;

  select jsonb_build_object(
           'show_last_seen', coalesce(pp.show_last_seen, true),
           'show_read_receipts', coalesce(pp.show_read_receipts, true),
           'language', pp.language
         )
    into v_settings
    from (select 1) d
    left join public.profiles_private pp on pp.user_id = p_user_id;

  -- Uygulamada geçirilen süre (oturumlar)
  select jsonb_build_object(
           'minutes_today', coalesce(round(sum(
             greatest(0, extract(epoch from (
               least(coalesce(s.ended_at, s.last_seen_at, s.started_at), now()) - greatest(s.started_at, v_day_start)
             ))) / 60
           ) filter (where least(coalesce(s.ended_at, s.last_seen_at, s.started_at), now()) > v_day_start))::numeric, 0),
           'minutes_7d', coalesce(round(sum(
             greatest(0, extract(epoch from (
               least(coalesce(s.ended_at, s.last_seen_at, s.started_at), now()) - greatest(s.started_at, now() - interval '7 days')
             ))) / 60
           ) filter (where least(coalesce(s.ended_at, s.last_seen_at, s.started_at), now()) > now() - interval '7 days'))::numeric, 0),
           'minutes_30d', coalesce(round(sum(
             greatest(0, extract(epoch from (
               least(coalesce(s.ended_at, s.last_seen_at, s.started_at), now()) - greatest(s.started_at, now() - interval '30 days')
             ))) / 60
           ) filter (where least(coalesce(s.ended_at, s.last_seen_at, s.started_at), now()) > now() - interval '30 days'))::numeric, 0),
           'minutes_total', coalesce(round(sum(
             greatest(0, extract(epoch from (
               least(coalesce(s.ended_at, s.last_seen_at, s.started_at), now()) - s.started_at
             ))) / 60
           ))::numeric, 0),
           'session_count', count(*)::int,
           'first_started_at', min(s.started_at),
           'last_started_at', max(s.started_at)
         )
    into v_usage
    from public.visitor_sessions s
   where s.user_id = p_user_id
     and coalesce(s.is_bot, false) = false;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id,
           'started_at', s.started_at,
           'last_seen_at', s.last_seen_at,
           'ended_at', s.ended_at,
           'minutes', round(greatest(0, extract(epoch from (
             least(coalesce(s.ended_at, s.last_seen_at, s.started_at), now()) - s.started_at
           )))::numeric / 60, 1),
           'platform', s.platform,
           'os_name', s.os_name,
           'os_version', s.os_version,
           'device_model', s.device_model,
           'app_version', s.app_version,
           'city', s.city,
           'source', s.source
         ) order by s.started_at desc), '[]'::jsonb)
    into v_sessions
    from (
      select * from public.visitor_sessions
       where user_id = p_user_id
         and coalesce(is_bot, false) = false
       order by started_at desc
       limit 12
    ) s;

  -- Hediye: kimden ne aldı, kime ne verdi
  select jsonb_build_object(
           'received_coins', coalesce((select sum(greatest(coalesce(g.total_coins, 0), 0)) from public.gift_transactions g where g.recipient_id = p_user_id), 0),
           'sent_coins', coalesce((select sum(greatest(coalesce(g.total_coins, 0), 0)) from public.gift_transactions g where g.sender_id = p_user_id), 0),
           'received_count', coalesce((select count(*)::int from public.gift_transactions g where g.recipient_id = p_user_id), 0),
           'sent_count', coalesce((select count(*)::int from public.gift_transactions g where g.sender_id = p_user_id), 0),
           'received', coalesce((
             select jsonb_agg(jsonb_build_object('gift_id', x.gift_id, 'qty', x.qty, 'coins', x.coins) order by x.coins desc)
               from (
                 select g.gift_id,
                        sum(coalesce(g.quantity, 1))::int as qty,
                        sum(coalesce(g.total_coins, 0))::bigint as coins
                   from public.gift_transactions g
                  where g.recipient_id = p_user_id
                  group by g.gift_id
               ) x
           ), '[]'::jsonb),
           'sent', coalesce((
             select jsonb_agg(jsonb_build_object('gift_id', x.gift_id, 'qty', x.qty, 'coins', x.coins) order by x.coins desc)
               from (
                 select g.gift_id,
                        sum(coalesce(g.quantity, 1))::int as qty,
                        sum(coalesce(g.total_coins, 0))::bigint as coins
                   from public.gift_transactions g
                  where g.sender_id = p_user_id
                  group by g.gift_id
               ) x
           ), '[]'::jsonb)
         )
    into v_gifts;

  -- Para çekme geçmişi
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', w.id,
           'amount_minor', w.amount_minor,
           'currency', w.currency,
           'status', w.status::text,
           'requested_at', w.requested_at,
           'resolved_at', w.resolved_at,
           'provider', w.provider,
           'failure_reason', w.failure_reason
         ) order by w.requested_at desc), '[]'::jsonb)
    into v_withdrawals
    from (
      select * from public.withdrawal_requests
       where user_id = p_user_id
       order by requested_at desc
       limit 10
    ) w;

  return jsonb_build_object(
    'user_id', p_user_id,
    'client', v_client,
    'devices', v_devices,
    'blocks', jsonb_build_object(
      'blocked', v_blocks_out,
      'blocked_by', v_blocks_in,
      'blocked_count', jsonb_array_length(v_blocks_out),
      'blocked_by_count', jsonb_array_length(v_blocks_in)
    ),
    'friends', jsonb_build_object(
      'accepted', v_friends,
      'accepted_count', jsonb_array_length(v_friends),
      'pending_incoming', v_pending_in,
      'pending_outgoing', v_pending_out
    ),
    'reputation', v_rep,
    'ratings', v_ratings,
    'login', v_login,
    'presence', v_presence,
    'settings', v_settings,
    'usage', v_usage,
    'sessions', v_sessions,
    'gifts', v_gifts,
    'withdrawals', v_withdrawals
  );
end;
$$;

comment on function public.admin_person_social(uuid) is
  'Kişi kartı sosyal/oturum özeti: engeller, arkadaşlar, itibar, cihaz/OS, girişler, oturum dakikaları, hediyeler, para çekmeler.';

alter function public.admin_person_social(uuid) owner to postgres;
revoke all on function public.admin_person_social(uuid) from public, anon;
grant execute on function public.admin_person_social(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) Yöneticinin herhangi bir sohbete mesaj yazması
-- ---------------------------------------------------------------------------
create or replace function public.admin_chat_send_message(
  p_conversation_id uuid,
  p_client_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_client uuid := coalesce(p_client_id, gen_random_uuid());
  v_id uuid;
  v_created timestamptz;
  v_conv_kind text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.admin_require('chats.view');

  select c.kind into v_conv_kind
    from public.conversations c
   where c.id = p_conversation_id;
  if v_conv_kind is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;
  if v_body is null then
    raise exception 'empty_message' using errcode = '22023';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'message_too_long' using errcode = '22023';
  end if;

  insert into public.messages (conversation_id, sender_id, client_id, body, kind)
  values (p_conversation_id, v_uid, v_client, v_body, 'text')
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id, created_at into v_id, v_created;

  if v_id is null then
    select m.id, m.created_at into v_id, v_created
      from public.messages m
     where m.conversation_id = p_conversation_id
       and m.sender_id = v_uid
       and m.client_id = v_client;
  end if;

  insert into public.message_receipts (message_id, user_id)
  select v_id, cp.user_id
    from public.conversation_participants cp
   where cp.conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
     set delivered_at = coalesce(delivered_at, now()),
         read_at = coalesce(read_at, now())
   where message_id = v_id
     and user_id = v_uid;

  update public.conversations
     set last_message_at = v_created,
         last_message_preview = left(v_body, 140),
         last_message_kind = 'text'
   where id = p_conversation_id;

  perform public.admin_log(
    'chat_audit.send',
    'conversation',
    p_conversation_id::text,
    null,
    jsonb_build_object(
      'message_id', v_id,
      'sender_id', v_uid,
      'kind', 'text',
      'body_preview', left(v_body, 240)
    ),
    'Yönetici sohbete mesaj gönderdi'
  );

  return jsonb_build_object(
    'id', v_id,
    'conversation_id', p_conversation_id,
    'sender_id', v_uid,
    'body', v_body,
    'kind', 'text',
    'created_at', v_created
  );
end;
$$;

comment on function public.admin_chat_send_message(uuid, uuid, text) is
  'Yöneticinin herhangi bir sohbete kendi hesabından metin mesajı yazması (chats.view; admin_audit_log: chat_audit.send).';

alter function public.admin_chat_send_message(uuid, uuid, text) owner to postgres;
revoke all on function public.admin_chat_send_message(uuid, uuid, text) from public, anon;
grant execute on function public.admin_chat_send_message(uuid, uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270613000000', 'publishers_group_telegram_admin')
on conflict (version) do update set name = excluded.name;

commit;
