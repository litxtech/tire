-- ---------------------------------------------------------------------------
-- Web admin: hesabını kendi silen kullanıcılar alanı
--
-- * Kullanıcı kendi hesabını sildiğinde (delete_my_account) kişisel veriler
--   erase_personal_data ile silinmeden hemen önce kimlik, kayıt, cihaz,
--   etkinlik (nerelere baktı / ne yaptı) ve silme bilgileri
--   self_deleted_users tablosuna anlık görüntü olarak yazılır.
-- * Tablo auth.users'a bağlı değildir; sonradan yapılacak sert silmelerde de
--   kayıt korunur. Yalnızca yönetici RPC'leriyle (self_deleted.view) okunur.
-- * Geçmişte bu özellikten önce kendi hesabını silmiş kullanıcılar için
--   account_deletions kayıtlarından kalan verilerle geriye dönük kayıt
--   oluşturulur (e-posta/ad varsa account_deleted e-posta kuyruğundan alınır).
-- * İzin: self_deleted.view (varsayılan yalnızca super_admin).
-- ---------------------------------------------------------------------------

begin;

-- 1) Tablo -------------------------------------------------------------------

create table if not exists public.self_deleted_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  email text,
  username text,
  first_name text,
  last_name text,
  display_name text,
  avatar_url text,
  country_code text,
  language text,
  provider text,
  registered_at timestamptz,
  last_sign_in_at timestamptz,
  last_active_at timestamptz,
  deleted_at timestamptz not null default now(),
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists self_deleted_users_deleted_idx
  on public.self_deleted_users (deleted_at desc);

alter table public.self_deleted_users enable row level security;
revoke all on public.self_deleted_users from public, anon, authenticated;

comment on table public.self_deleted_users is
  'Kendi hesabını silen kullanıcıların silme anı anlık görüntüsü (yalnızca admin RPC).';

-- 2) Silme anı anlık görüntüsü ----------------------------------------------

create or replace function public.self_deleted_user_snapshot(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_captured_at timestamptz := now();
  v_auth auth.users;
  v_profile public.profiles;
  v_private public.profiles_private;
  v_profile_json jsonb := '{}'::jsonb;
  v_private_json jsonb := '{}'::jsonb;
  v_deletion public.account_deletions;
  v_email text;
  v_anon_email boolean := false;
  v_outbox_email text;
  v_outbox_name text;
  v_username text;
  v_first text;
  v_last text;
  v_display text;
  v_avatar text;
  v_providers jsonb := '[]'::jsonb;
  v_provider_raw text;
  v_registered_at timestamptz;
  v_profile_created_at timestamptz;
  v_last_sign_in_at timestamptz;
  v_auth_deleted_at timestamptz;
  v_age integer;
  v_kyc jsonb;
  v_age_verification jsonb;
  v_presence timestamptz;
  v_last_session timestamptz;
  v_first_session timestamptz;
  v_sessions_count integer := 0;
  v_sessions_seconds bigint := 0;
  v_last_platform text;
  v_last_os text;
  v_last_device text;
  v_last_app_version text;
  v_last_country text;
  v_last_city text;
  v_page_views_count integer := 0;
  v_actions_count integer := 0;
  v_page_time_ms bigint := 0;
  v_pages jsonb := '[]'::jsonb;
  v_actions jsonb := '[]'::jsonb;
  v_recent_events jsonb := '[]'::jsonb;
  v_recent_sessions jsonb := '[]'::jsonb;
  v_device_clients jsonb := '[]'::jsonb;
  v_push_devices jsonb := '[]'::jsonb;
  v_push_count integer := 0;
  v_user_devices integer := 0;
  v_device_last_seen timestamptz;
  v_push_last_seen timestamptz;
  v_active_days integer := 0;
  v_first_active_day date;
  v_last_active_day date;
  v_active_day_last_seen timestamptz;
  v_pv_distinct integer := 0;
  v_pv_total integer := 0;
  v_profile_views jsonb := '[]'::jsonb;
  v_feed_views_count integer := 0;
  v_feed_views jsonb := '[]'::jsonb;
  v_messages_sent integer := 0;
  v_conversations integer := 0;
  v_calls_started integer := 0;
  v_calls_received integer := 0;
  v_calls_ended integer := 0;
  v_calls_seconds bigint := 0;
  v_calls_coins bigint := 0;
  v_calls_last timestamptz;
  v_gifts_sent integer := 0;
  v_gifts_sent_coins bigint := 0;
  v_gifts_received integer := 0;
  v_gifts_received_coins bigint := 0;
  v_gifts_last timestamptz;
  v_posts_count integer := 0;
  v_comments_count integer := 0;
  v_likes_count integer := 0;
  v_recent_posts jsonb := '[]'::jsonb;
  v_friends_count integer := 0;
  v_photos_listed integer := 0;
  v_photos_purchased integer := 0;
  v_photos_purchase_coins bigint := 0;
  v_photos_sold integer := 0;
  v_tasks_submitted integer := 0;
  v_tasks_coins bigint := 0;
  v_task_rewards integer := 0;
  v_task_reward_coins bigint := 0;
  v_invites_sent integer := 0;
  v_invites_completed integer := 0;
  v_support_tickets integer := 0;
  v_reports_made integer := 0;
  v_reports_against integer := 0;
  v_blocks integer := 0;
  v_screenshot_attempts integer := 0;
  v_coin_wallet jsonb;
  v_earnings_wallet jsonb;
  v_payout_methods integer := 0;
  v_payments_count integer := 0;
  v_payments_paid integer := 0;
  v_payments_refunded integer := 0;
  v_payments_total bigint := 0;
  v_payments_last timestamptz;
  v_recent_payments jsonb := '[]'::jsonb;
  v_avatar_frames integer := 0;
  v_wealth_entries integer := 0;
  v_auth_sessions integer := 0;
  v_last_active_at timestamptz;
begin
  if p_uid is null then
    raise exception 'invalid_user' using errcode = '22023';
  end if;

  select * into v_auth from auth.users u where u.id = p_uid;
  select * into v_profile from public.profiles p where p.id = p_uid;
  select * into v_private from public.profiles_private pp where pp.user_id = p_uid;
  select * into v_deletion from public.account_deletions ad where ad.user_id = p_uid;

  v_profile_json := coalesce(to_jsonb(v_profile), '{}'::jsonb);
  v_private_json := coalesce(to_jsonb(v_private), '{}'::jsonb);

  -- Kimlik: eski silmelerde auth satırı anonimleştirilmiştir. O durumda
  -- yalnızca account_deleted e-posta kuyruğundaki eski adres/ad kurtarılır.
  v_anon_email := coalesce(v_auth.email, '') like 'deleted+%@deleted.invalid';
  v_registered_at := coalesce(v_auth.created_at, (v_profile_json ->> 'created_at')::timestamptz);
  v_profile_created_at := (v_profile_json ->> 'created_at')::timestamptz;

  if v_anon_email then
    select e.recipient_email, e.recipient_name
      into v_outbox_email, v_outbox_name
      from public.user_email_outbox e
     where e.user_id = p_uid
       and e.kind = 'account_deleted'
       and e.recipient_email not like 'deleted+%@deleted.invalid'
     order by e.created_at asc
     limit 1;
    v_email := nullif(btrim(coalesce(v_outbox_email, '')), '');
    v_username := null;
    v_first := null;
    v_last := null;
    v_display := nullif(btrim(coalesce(v_outbox_name, '')), '');
    v_avatar := null;
    v_last_sign_in_at := null;
    v_auth_deleted_at := v_auth.deleted_at;
  else
    v_email := v_auth.email;
    v_username := nullif(v_profile_json ->> 'username', '');
    v_first := nullif(v_profile_json ->> 'first_name', '');
    v_last := nullif(v_profile_json ->> 'last_name', '');
    v_display := coalesce(
      nullif(btrim(concat_ws(' ', v_first, v_last)), ''),
      v_username
    );
    v_avatar := v_profile_json ->> 'avatar_url';
    v_last_sign_in_at := v_auth.last_sign_in_at;
    v_auth_deleted_at := v_auth.deleted_at;
  end if;

  select coalesce(jsonb_agg(distinct i.provider), '[]'::jsonb)
    into v_providers
    from auth.identities i
   where i.user_id = p_uid;
  v_provider_raw := nullif(coalesce(v_auth.raw_app_meta_data ->> 'provider', ''), '');
  if v_provider_raw is not null and not (v_providers ? v_provider_raw) then
    v_providers := v_providers || to_jsonb(array[v_provider_raw]);
  end if;

  if not v_anon_email and (v_private_json ->> 'birth_date') is not null then
    v_age := date_part('year', age(current_date, (v_private_json ->> 'birth_date')::date))::int;
  end if;

  select jsonb_build_object(
           'status', k.status::text,
           'provider', k.provider,
           'submitted_at', k.submitted_at,
           'reviewed_at', k.reviewed_at,
           'decision_reason', k.decision_reason
         )
    into v_kyc
    from public.kyc_verifications k
   where k.user_id = p_uid
   order by k.created_at desc
   limit 1;

  select jsonb_build_object('status', av.status::text, 'reviewed_at', av.reviewed_at)
    into v_age_verification
    from public.age_verifications av
   where av.user_id = p_uid
   order by av.created_at desc
   limit 1;

  select up.last_seen_at
    into v_presence
    from public.user_presence up
   where up.user_id = p_uid;

  -- Uygulama içi gezinme / etkinlik kayıtları -------------------------------
  select count(*),
         coalesce(sum(greatest(0, extract(epoch from (coalesce(s.ended_at, s.last_seen_at) - s.started_at)))), 0)::bigint,
         min(s.started_at),
         max(s.last_seen_at)
    into v_sessions_count, v_sessions_seconds, v_first_session, v_last_session
    from public.visitor_sessions s
   where s.user_id = p_uid and s.source = 'app';

  select s.platform, s.os_name, s.device_model, s.app_version, s.country, s.city
    into v_last_platform, v_last_os, v_last_device, v_last_app_version, v_last_country, v_last_city
    from public.visitor_sessions s
   where s.user_id = p_uid and s.source = 'app'
   order by s.last_seen_at desc
   limit 1;

  select count(*) filter (where e.type = 'page_view'),
         count(*) filter (where e.type = 'action'),
         coalesce(sum(e.duration_ms) filter (where e.type = 'page_leave'), 0)::bigint
    into v_page_views_count, v_actions_count, v_page_time_ms
    from public.visitor_events e
   where e.user_id = p_uid and e.source = 'app';

  select coalesce(jsonb_agg(jsonb_build_object(
           'page', t.name,
           'views', t.views,
           'duration_ms', t.duration_ms,
           'last_at', t.last_at
         ) order by t.views desc, t.duration_ms desc), '[]'::jsonb)
    into v_pages
    from (
      select e.name,
             count(*) filter (where e.type = 'page_view') as views,
             coalesce(sum(e.duration_ms) filter (where e.type = 'page_leave'), 0)::bigint as duration_ms,
             max(e.created_at) as last_at
        from public.visitor_events e
       where e.user_id = p_uid and e.source = 'app'
         and e.name is not null
         and e.type in ('page_view', 'page_leave')
       group by e.name
      having count(*) filter (where e.type = 'page_view') > 0
          or coalesce(sum(e.duration_ms) filter (where e.type = 'page_leave'), 0) > 0
       order by views desc, duration_ms desc
       limit 80
    ) t;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', a.name,
           'count', a.cnt,
           'last_at', a.last_at
         ) order by a.cnt desc, a.last_at desc), '[]'::jsonb)
    into v_actions
    from (
      select e.name, count(*) as cnt, max(e.created_at) as last_at
        from public.visitor_events e
       where e.user_id = p_uid and e.source = 'app'
         and e.type = 'action' and e.name is not null
       group by e.name
       order by cnt desc, last_at desc
       limit 40
    ) a;

  select coalesce(jsonb_agg(jsonb_build_object(
           'type', t.type,
           'name', t.name,
           'page', t.page,
           'duration_ms', t.duration_ms,
           'metadata', t.metadata,
           'created_at', t.created_at
         ) order by t.created_at asc, t.id asc), '[]'::jsonb)
    into v_recent_events
    from (
      select e.id, e.type, e.name, e.page, e.duration_ms, e.metadata, e.created_at
        from public.visitor_events e
       where e.user_id = p_uid and e.source = 'app'
       order by e.created_at desc, e.id desc
       limit 150
    ) t;

  select coalesce(jsonb_agg(jsonb_build_object(
           'started_at', s.started_at,
           'last_seen_at', s.last_seen_at,
           'ended_at', s.ended_at,
           'entry_page', s.entry_page,
           'current_page', s.current_page,
           'platform', s.platform,
           'os_name', s.os_name,
           'device_model', s.device_model,
           'app_version', s.app_version,
           'country', s.country,
           'city', s.city
         ) order by s.started_at desc), '[]'::jsonb)
    into v_recent_sessions
    from (
      select s.started_at, s.last_seen_at, s.ended_at, s.entry_page, s.current_page,
             s.platform, s.os_name, s.device_model, s.app_version, s.country, s.city
        from public.visitor_sessions s
       where s.user_id = p_uid and s.source = 'app'
       order by s.started_at desc
       limit 25
    ) s;

  select coalesce(jsonb_agg(jsonb_build_object(
           'platform', d.platform,
           'os_name', d.os_name,
           'os_version', d.os_version,
           'device_model', d.device_model,
           'app_version', d.app_version,
           'browser', d.browser,
           'country', d.country,
           'city', d.city,
           'sessions', d.cnt,
           'last_seen_at', d.last_seen_at
         ) order by d.cnt desc, d.last_seen_at desc), '[]'::jsonb)
    into v_device_clients
    from (
      select s.platform, s.os_name, s.os_version, s.device_model, s.app_version, s.browser,
             s.country, s.city, count(*) as cnt, max(s.last_seen_at) as last_seen_at
        from public.visitor_sessions s
       where s.user_id = p_uid and s.source = 'app'
       group by s.platform, s.os_name, s.os_version, s.device_model, s.app_version, s.browser, s.country, s.city
       order by cnt desc, last_seen_at desc
       limit 12
    ) d;

  select count(*), max(ud.last_seen_at)
    into v_user_devices, v_device_last_seen
    from public.user_devices ud
   where ud.user_id = p_uid;

  select count(*) filter (where not pd.disabled),
         coalesce(jsonb_agg(jsonb_build_object(
           'platform', pd.platform,
           'environment', pd.environment,
           'disabled', pd.disabled,
           'created_at', pd.created_at,
           'last_seen_at', pd.last_seen_at
         ) order by pd.last_seen_at desc nulls last), '[]'::jsonb),
         max(pd.last_seen_at)
    into v_push_count, v_push_devices, v_push_last_seen
    from public.push_devices pd
   where pd.user_id = p_uid;

  select count(*), min(ad.day), max(ad.day), max(ad.last_seen_at)
    into v_active_days, v_first_active_day, v_last_active_day, v_active_day_last_seen
    from public.user_activity_days ad
   where ad.user_id = p_uid;

  -- Baktığı profiller / gönderiler -------------------------------------------
  select count(distinct pv.viewed_id), count(*)
    into v_pv_distinct, v_pv_total
    from public.profile_views pv
   where pv.viewer_id = p_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'viewed_id', t.viewed_id,
           'username', t.username,
           'display_name', t.display_name,
           'days', t.days,
           'last_viewed_at', t.last_viewed_at
         ) order by t.last_viewed_at desc), '[]'::jsonb)
    into v_profile_views
    from (
      select pv.viewed_id,
             case when p.username like 'deleted\_%' then null else p.username end as username,
             nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as display_name,
             count(*) as days,
             max(pv.created_at) as last_viewed_at
        from public.profile_views pv
        left join public.profiles p on p.id = pv.viewed_id
       where pv.viewer_id = p_uid
       group by pv.viewed_id, p.username, p.first_name, p.last_name
       order by last_viewed_at desc
       limit 100
    ) t;

  select count(*)
    into v_feed_views_count
    from public.feed_post_views fv
   where fv.viewer_id = p_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'post_id', t.post_id,
           'author_username', t.author_username,
           'caption', t.caption,
           'viewed_at', t.viewed_at
         ) order by t.viewed_at desc), '[]'::jsonb)
    into v_feed_views
    from (
      select fv.post_id,
             max(fv.viewed_at) as viewed_at,
             max(case when p.username like 'deleted\_%' then null else p.username end) as author_username,
             left(max(fp.caption), 140) as caption
        from public.feed_post_views fv
        left join public.feed_posts fp on fp.id = fv.post_id
        left join public.profiles p on p.id = fp.user_id
       where fv.viewer_id = p_uid
       group by fv.post_id
       order by viewed_at desc
       limit 30
    ) t;

  -- Ne yaptı (ömür boyu sayımlar) --------------------------------------------
  select count(*), count(distinct m.conversation_id)
    into v_messages_sent, v_conversations
    from public.messages m
   where m.sender_id = p_uid;

  select count(*) filter (where c.caller_id = p_uid),
         count(*) filter (where c.callee_id = p_uid),
         count(*) filter (where c.status::text = 'ended'),
         coalesce(sum(c.duration_seconds) filter (where c.caller_id = p_uid or c.callee_id = p_uid), 0)::bigint,
         coalesce(sum(c.charged_coins) filter (where c.caller_id = p_uid or c.callee_id = p_uid), 0)::bigint,
         max(c.created_at)
    into v_calls_started, v_calls_received, v_calls_ended, v_calls_seconds, v_calls_coins, v_calls_last
    from public.calls c
   where c.caller_id = p_uid or c.callee_id = p_uid;

  select count(*) filter (where g.sender_id = p_uid),
         coalesce(sum(g.total_coins) filter (where g.sender_id = p_uid), 0)::bigint,
         count(*) filter (where g.recipient_id = p_uid),
         coalesce(sum(g.total_coins) filter (where g.recipient_id = p_uid), 0)::bigint,
         max(g.created_at) filter (where g.sender_id = p_uid)
    into v_gifts_sent, v_gifts_sent_coins, v_gifts_received, v_gifts_received_coins, v_gifts_last
    from public.gift_transactions g
   where g.sender_id = p_uid or g.recipient_id = p_uid;

  select count(*) into v_posts_count from public.feed_posts fp where fp.user_id = p_uid;
  select count(*) into v_comments_count from public.feed_comments fc where fc.user_id = p_uid;
  select count(*) into v_likes_count from public.feed_likes fl where fl.user_id = p_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', t.id,
           'caption', t.caption,
           'status', t.status,
           'created_at', t.created_at
         ) order by t.created_at desc), '[]'::jsonb)
    into v_recent_posts
    from (
      select fp.id, left(fp.caption, 140) as caption, fp.status::text as status, fp.created_at
        from public.feed_posts fp
       where fp.user_id = p_uid
       order by fp.created_at desc
       limit 5
    ) t;

  select count(*)
    into v_friends_count
    from public.friendships f
   where (f.requester_id = p_uid or f.addressee_id = p_uid)
     and f.status::text = 'accepted';

  select count(*) into v_photos_listed
    from public.private_photos ph where ph.seller_id = p_uid;
  select count(*), coalesce(sum(pu.price_coins), 0)::bigint
    into v_photos_purchased, v_photos_purchase_coins
    from public.private_photo_purchases pu where pu.buyer_id = p_uid;
  select count(*) into v_photos_sold
    from public.private_photo_purchases pu where pu.seller_id = p_uid;

  select count(*), coalesce(sum(ts.coins_awarded), 0)::bigint
    into v_tasks_submitted, v_tasks_coins
    from public.task_submissions ts where ts.user_id = p_uid;
  select count(*), coalesce(sum(tr.coins), 0)::bigint
    into v_task_rewards, v_task_reward_coins
    from public.task_rewards tr where tr.user_id = p_uid;

  select count(*) filter (where i.inviter_id = p_uid),
         count(*) filter (where i.inviter_id = p_uid and i.completed_at is not null)
    into v_invites_sent, v_invites_completed
    from public.invites i
   where i.inviter_id = p_uid;

  select count(*) into v_support_tickets
    from public.support_tickets st where st.user_id = p_uid;
  select count(*) filter (where r.reporter_id = p_uid),
         count(*) filter (where r.reported_user_id = p_uid)
    into v_reports_made, v_reports_against
    from public.reports r
   where r.reporter_id = p_uid or r.reported_user_id = p_uid;
  select count(*) into v_blocks
    from public.blocks b where b.blocker_id = p_uid or b.blocked_id = p_uid;
  select count(*) into v_screenshot_attempts
    from public.screenshot_attempts sa where sa.user_id = p_uid;

  select to_jsonb(w) into v_coin_wallet
    from public.coin_wallets w where w.user_id = p_uid;
  select to_jsonb(ew) into v_earnings_wallet
    from public.earnings_wallets ew where ew.user_id = p_uid;
  select count(*) into v_payout_methods
    from public.payout_methods pm where pm.user_id = p_uid;

  select count(*),
         count(*) filter (where p.paid_at is not null),
         count(*) filter (where p.status::text = 'refunded'),
         coalesce(sum(p.amount_minor) filter (where p.paid_at is not null), 0)::bigint,
         max(p.paid_at)
    into v_payments_count, v_payments_paid, v_payments_refunded, v_payments_total, v_payments_last
    from public.payments p
   where p.user_id = p_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
           'created_at', t.created_at,
           'paid_at', t.paid_at,
           'amount_minor', t.amount_minor,
           'currency', t.currency,
           'total_coins', t.total_coins,
           'status', t.status,
           'provider', t.provider,
           'platform', t.platform,
           'payment_method', t.payment_method
         ) order by t.created_at desc), '[]'::jsonb)
    into v_recent_payments
    from (
      select p.created_at, p.paid_at, p.amount_minor, p.currency, p.total_coins,
             p.status::text as status, p.provider, p.platform, p.payment_method
        from public.payments p
       where p.user_id = p_uid
       order by p.created_at desc
       limit 20
    ) t;

  select count(*) into v_avatar_frames
    from public.user_avatar_frames uaf where uaf.user_id = p_uid;
  select count(*) into v_wealth_entries
    from public.weekly_wealth_membership wm where wm.user_id = p_uid;
  select count(*) into v_auth_sessions
    from auth.sessions s where s.user_id = p_uid;

  -- Son aktiflik: etkinlik sinyallerinin en yenisi (yoksa profil oluşturma).
  v_last_active_at := greatest(
    v_last_session,
    v_presence,
    v_active_day_last_seen,
    v_device_last_seen,
    v_push_last_seen,
    v_last_sign_in_at,
    v_profile_created_at
  );

  return jsonb_build_object(
    'version', 1,
    'captured_at', v_captured_at,
    'identity_erased', v_anon_email,
    'account', jsonb_build_object(
      'identity_erased', v_anon_email,
      'user_id', p_uid,
      'public_id', case when v_anon_email then null else v_profile_json ->> 'public_id' end,
      'email', v_email,
      'phone', case when v_anon_email then null else v_auth.phone end,
      'username', v_username,
      'first_name', v_first,
      'last_name', v_last,
      'display_name', v_display,
      'bio', case when v_anon_email then null else v_profile_json ->> 'bio' end,
      'avatar_url', v_avatar,
      'gender', case when v_anon_email then null else v_profile_json ->> 'gender' end,
      'country_code', case when v_anon_email then null else v_profile_json ->> 'country_code' end,
      'birth_date', case when v_anon_email then null else v_private_json ->> 'birth_date' end,
      'age', v_age,
      'language', case when v_anon_email then null else v_private_json ->> 'language' end,
      'role', case when v_anon_email then null else v_private_json ->> 'role' end,
      'status', case when v_anon_email then null else v_private_json ->> 'status' end,
      'price_per_minute', case when v_anon_email then null else v_profile_json -> 'price_per_minute' end,
      'discoverable', case when v_anon_email then null else (v_profile_json ->> 'discoverable')::boolean end,
      'profile_theme', case when v_anon_email then null else v_profile_json ->> 'profile_theme' end,
      'identity_verified', case when v_anon_email then null else (v_profile_json ->> 'identity_verified')::boolean end,
      'identity_gender', case when v_anon_email then null else v_profile_json ->> 'identity_gender' end,
      'discover_preference', case when v_anon_email then null else v_profile_json ->> 'discover_preference' end,
      'registered_at', v_registered_at,
      'profile_created_at', v_profile_created_at,
      'last_sign_in_at', v_last_sign_in_at,
      'last_active_at', v_last_active_at,
      'auth_deleted_at', v_auth_deleted_at,
      'providers', v_providers,
      'email_confirmed_at', case when v_anon_email then null else v_auth.email_confirmed_at end
    ),
    'location', jsonb_build_object(
      'label', case when v_anon_email then null else v_private_json ->> 'location_label' end,
      'latitude', case when v_anon_email then null else v_private_json -> 'latitude' end,
      'longitude', case when v_anon_email then null else v_private_json -> 'longitude' end,
      'share_location', case when v_anon_email then null else (v_private_json ->> 'share_location')::boolean end
    ),
    'preferences', jsonb_build_object(
      'show_last_seen', (v_private_json ->> 'show_last_seen')::boolean,
      'show_read_receipts', (v_private_json ->> 'show_read_receipts')::boolean,
      'onboarding_completed', (v_private_json ->> 'onboarding_completed')::boolean,
      'rich_badge_expires_at', v_profile_json ->> 'rich_badge_expires_at',
      'equipped_frame_id', v_profile_json ->> 'equipped_frame_id'
    ),
    'verification', jsonb_build_object(
      'kyc', v_kyc,
      'age_verification', v_age_verification
    ),
    'devices', jsonb_build_object(
      'push_devices', v_push_devices,
      'push_count', v_push_count,
      'device_count', v_user_devices,
      'clients', v_device_clients
    ),
    'activity', jsonb_build_object(
      'sessions_count', v_sessions_count,
      'sessions_total_seconds', v_sessions_seconds,
      'first_session_at', v_first_session,
      'last_session_at', v_last_session,
      'page_views_count', v_page_views_count,
      'page_time_ms', v_page_time_ms,
      'actions_count', v_actions_count,
      'active_days', v_active_days,
      'first_active_day', v_first_active_day,
      'last_active_day', v_last_active_day,
      'last_presence_at', v_presence,
      'last_active_at', v_last_active_at,
      'last_country', v_last_country,
      'last_city', v_last_city,
      'last_platform', v_last_platform,
      'last_os', v_last_os,
      'last_device_model', v_last_device,
      'last_app_version', v_last_app_version
    ),
    'pages', v_pages,
    'actions', v_actions,
    'recent_events', v_recent_events,
    'recent_sessions', v_recent_sessions,
    'profile_views', jsonb_build_object(
      'distinct_viewed', v_pv_distinct,
      'total_days', v_pv_total,
      'items', v_profile_views
    ),
    'feed_views', jsonb_build_object(
      'posts_viewed', v_feed_views_count,
      'items', v_feed_views
    ),
    'what_they_did', jsonb_build_object(
      'messages_sent', v_messages_sent,
      'conversations_count', v_conversations,
      'calls', jsonb_build_object(
        'started', v_calls_started,
        'received', v_calls_received,
        'ended', v_calls_ended,
        'total_seconds', v_calls_seconds,
        'charged_coins', v_calls_coins,
        'last_call_at', v_calls_last
      ),
      'gifts', jsonb_build_object(
        'sent_count', v_gifts_sent,
        'sent_coins', v_gifts_sent_coins,
        'received_count', v_gifts_received,
        'received_coins', v_gifts_received_coins,
        'last_sent_at', v_gifts_last
      ),
      'posts', jsonb_build_object(
        'count', v_posts_count,
        'comments', v_comments_count,
        'likes_given', v_likes_count,
        'recent', v_recent_posts
      ),
      'friends_count', v_friends_count,
      'private_photos', jsonb_build_object(
        'listed', v_photos_listed,
        'purchased', v_photos_purchased,
        'purchase_coins', v_photos_purchase_coins,
        'sales', v_photos_sold
      ),
      'tasks', jsonb_build_object(
        'submissions', v_tasks_submitted,
        'awarded_coins', v_tasks_coins,
        'rewards_count', v_task_rewards,
        'reward_coins', v_task_reward_coins
      ),
      'invites', jsonb_build_object(
        'sent', v_invites_sent,
        'completed', v_invites_completed
      ),
      'support_tickets', v_support_tickets,
      'reports_made', v_reports_made,
      'reports_against', v_reports_against,
      'blocks', v_blocks,
      'screenshot_attempts', v_screenshot_attempts,
      'coin_wallet', v_coin_wallet,
      'earnings_wallet', v_earnings_wallet,
      'payout_methods', v_payout_methods,
      'payments', jsonb_build_object(
        'count', v_payments_count,
        'paid', v_payments_paid,
        'refunded', v_payments_refunded,
        'total_amount_minor', v_payments_total,
        'last_paid_at', v_payments_last,
        'recent', v_recent_payments
      ),
      'avatar_frames', v_avatar_frames,
      'weekly_wealth_entries', v_wealth_entries,
      'auth_sessions', v_auth_sessions
    )
  );
end;
$$;

revoke all on function public.self_deleted_user_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.self_deleted_user_snapshot(uuid) to service_role;

-- 3) Kayıt yazıcı (silme fonksiyonu + geriye dönük doldurma) ----------------

create or replace function public.record_self_deleted_user(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_snapshot jsonb;
  v_account jsonb;
  v_providers jsonb;
  v_deletion public.account_deletions;
  v_deleted_at timestamptz;
  v_provider text;
begin
  if p_uid is null then
    return;
  end if;

  v_snapshot := public.self_deleted_user_snapshot(p_uid);
  v_account := coalesce(v_snapshot -> 'account', '{}'::jsonb);
  v_providers := coalesce(v_account -> 'providers', '[]'::jsonb);

  select string_agg(value, ', ')
    into v_provider
    from jsonb_array_elements_text(v_providers) as t(value);

  select * into v_deletion
    from public.account_deletions ad
   where ad.user_id = p_uid;

  v_deleted_at := coalesce(
    v_deletion.requested_at,
    (v_snapshot ->> 'captured_at')::timestamptz,
    now()
  );

  insert into public.self_deleted_users (
    user_id, email, username, first_name, last_name, display_name, avatar_url,
    country_code, language, provider, registered_at, last_sign_in_at,
    last_active_at, deleted_at, snapshot
  )
  values (
    p_uid,
    nullif(v_account ->> 'email', ''),
    nullif(v_account ->> 'username', ''),
    nullif(v_account ->> 'first_name', ''),
    nullif(v_account ->> 'last_name', ''),
    nullif(v_account ->> 'display_name', ''),
    nullif(v_account ->> 'avatar_url', ''),
    nullif(v_account ->> 'country_code', ''),
    nullif(v_account ->> 'language', ''),
    nullif(v_provider, ''),
    (v_account ->> 'registered_at')::timestamptz,
    (v_account ->> 'last_sign_in_at')::timestamptz,
    (v_account ->> 'last_active_at')::timestamptz,
    v_deleted_at,
    v_snapshot
  )
  -- İlk kayıt (gerçek silme anı) esastır: tekrarlanan delete_my_account
  -- çağrıları veya geriye dönük doldurma mevcut özeti bozmaz.
  on conflict (user_id) do nothing;
end;
$$;

revoke all on function public.record_self_deleted_user(uuid) from public, anon, authenticated;
grant execute on function public.record_self_deleted_user(uuid) to service_role;

-- 4) delete_my_account: silmeden hemen önce anlık görüntüyü kaydet ----------
-- (20270212100000_admin_screenshot_attempts.sql sürümüyle aynı; yalnızca
--  erase_personal_data çağrısından önce record_self_deleted_user eklendi.)

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_role text;
  v_summary jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select pp.role::text into v_role
    from public.profiles_private pp
   where pp.user_id = v_uid;

  if v_role in ('admin', 'superadmin')
     or exists (
       select 1 from public.admin_members am
        where am.user_id = v_uid and am.active
     ) then
    raise exception 'account_protected' using errcode = '42501';
  end if;

  -- Çözümü bekleyen ödeme talebi varsa para kaybı olmaması için durdur.
  if exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = v_uid and wr.resolved_at is null
  ) then
    raise exception 'withdrawal_pending' using errcode = 'P0001';
  end if;

  -- Satır önce yazılır: yarıda kalan bir işlem bile takvimi kaydetmesin.
  insert into public.account_deletions (user_id, actor, phase)
  values (v_uid, 'self', 'personal_erased')
  on conflict (user_id) do nothing;

  -- Admin paneli için silme anı özeti; hata olsa bile silme engellenmez.
  begin
    perform public.record_self_deleted_user(v_uid);
  exception when others then
    raise warning 'record_self_deleted_user failed for %: %', v_uid, sqlerrm;
  end;

  v_summary := public.erase_personal_data(v_uid, 'self');

  update public.account_deletions
     set phase = 'personal_erased',
         personal_summary = coalesce(v_summary, '{}'::jsonb),
         personal_erased_at = now()
   where user_id = v_uid;
end;
$function$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 5) Geriye dönük doldurma: bu özellikten önce kendi hesabını silenler ------

do $$
declare
  v_uid uuid;
begin
  for v_uid in
    select ad.user_id
      from public.account_deletions ad
     where ad.actor = 'self'
       and not exists (
         select 1 from public.self_deleted_users s where s.user_id = ad.user_id
       )
     order by ad.requested_at asc
  loop
    begin
      perform public.record_self_deleted_user(v_uid);
    exception when others then
      raise warning 'self deleted backfill failed for %: %', v_uid, sqlerrm;
    end;
  end loop;
end;
$$;

-- 6) Yetki ve admin RPC'leri ------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values ('self_deleted.view', 'Kendi hesabını silen kullanıcılar ve silme anı özetleri')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values ('super_admin', 'self_deleted.view')
on conflict do nothing;

create or replace function public.admin_list_self_deleted_users(
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb := '[]'::jsonb;
  v_stats jsonb;
begin
  perform public.admin_require('self_deleted.view');

  v_pattern := '%' || replace(replace(replace(coalesce(v_search, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';

  select count(*)
    into v_total
    from public.self_deleted_users s
   where v_search is null
      or s.user_id::text = v_search
      or s.email ilike v_pattern
      or s.username ilike v_pattern
      or s.display_name ilike v_pattern
      or s.first_name ilike v_pattern
      or s.last_name ilike v_pattern;

  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.deleted_at desc), '[]'::jsonb)
    into v_rows
    from (
      select
        s.id,
        s.user_id,
        s.email,
        s.username,
        s.first_name,
        s.last_name,
        s.display_name,
        s.avatar_url,
        s.country_code,
        s.language,
        s.provider,
        s.registered_at,
        s.last_sign_in_at,
        s.last_active_at,
        s.deleted_at,
        coalesce((s.snapshot ->> 'identity_erased')::boolean, false) as identity_erased,
        coalesce((s.snapshot #>> '{activity,sessions_count}')::integer, 0) as sessions_count,
        coalesce((s.snapshot #>> '{activity,page_views_count}')::integer, 0) as page_views_count,
        coalesce((s.snapshot #>> '{activity,actions_count}')::integer, 0) as actions_count,
        coalesce((s.snapshot #>> '{what_they_did,messages_sent}')::integer, 0) as messages_sent,
        coalesce((s.snapshot #>> '{what_they_did,calls,started}')::integer, 0) as calls_started,
        coalesce((s.snapshot #>> '{what_they_did,gifts,sent_count}')::integer, 0) as gifts_sent,
        coalesce((s.snapshot #>> '{what_they_did,posts,count}')::integer, 0) as posts_count,
        coalesce((s.snapshot #>> '{what_they_did,payments,count}')::integer, 0) as payments_count,
        coalesce(ad.phase, 'personal_erased') as phase,
        ad.purge_at,
        ad.financial_erased_at,
        ad.personal_erased_at
      from public.self_deleted_users s
      left join public.account_deletions ad on ad.user_id = s.user_id
     where v_search is null
        or s.user_id::text = v_search
        or s.email ilike v_pattern
        or s.username ilike v_pattern
        or s.display_name ilike v_pattern
        or s.first_name ilike v_pattern
        or s.last_name ilike v_pattern
     order by s.deleted_at desc, s.created_at desc
     limit v_limit
     offset v_offset
    ) x;

  select jsonb_build_object(
           'total', (select count(*) from public.self_deleted_users),
           'last_7d', (select count(*) from public.self_deleted_users where deleted_at >= now() - interval '7 days'),
           'last_30d', (select count(*) from public.self_deleted_users where deleted_at >= now() - interval '30 days'),
           'pending_financial', (
             select count(*)
               from public.account_deletions ad
               join public.self_deleted_users s on s.user_id = ad.user_id
              where ad.phase = 'personal_erased'
           )
         )
    into v_stats;

  return jsonb_build_object(
    'total', v_total,
    'stats', v_stats,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_self_deleted_users(text, integer, integer) from public, anon;
grant execute on function public.admin_list_self_deleted_users(text, integer, integer) to authenticated;

create or replace function public.admin_get_self_deleted_user(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_row public.self_deleted_users;
  v_ad public.account_deletions;
begin
  perform public.admin_require('self_deleted.view');

  select * into v_row
    from public.self_deleted_users s
   where s.id = p_id;

  if v_row.id is null then
    raise exception 'self_deleted_user_not_found' using errcode = 'P0002';
  end if;

  select * into v_ad
    from public.account_deletions ad
   where ad.user_id = v_row.user_id;

  return jsonb_build_object(
    'id', v_row.id,
    'user_id', v_row.user_id,
    'email', v_row.email,
    'username', v_row.username,
    'first_name', v_row.first_name,
    'last_name', v_row.last_name,
    'display_name', v_row.display_name,
    'avatar_url', v_row.avatar_url,
    'country_code', v_row.country_code,
    'language', v_row.language,
    'provider', v_row.provider,
    'registered_at', v_row.registered_at,
    'last_sign_in_at', v_row.last_sign_in_at,
    'last_active_at', v_row.last_active_at,
    'deleted_at', v_row.deleted_at,
    'snapshot', v_row.snapshot,
    'deletion', jsonb_build_object(
      'actor', coalesce(v_ad.actor, 'self'),
      'phase', coalesce(v_ad.phase, 'personal_erased'),
      'reason', v_ad.reason,
      'requested_at', coalesce(v_ad.requested_at, v_row.deleted_at),
      'personal_erased_at', coalesce(v_ad.personal_erased_at, v_row.deleted_at),
      'purge_at', v_ad.purge_at,
      'financial_erased_at', v_ad.financial_erased_at,
      'personal_summary', coalesce(v_ad.personal_summary, '{}'::jsonb),
      'financial_summary', coalesce(v_ad.financial_summary, '{}'::jsonb)
    )
  );
end;
$$;

revoke all on function public.admin_get_self_deleted_user(uuid) from public, anon;
grant execute on function public.admin_get_self_deleted_user(uuid) to authenticated;

commit;
