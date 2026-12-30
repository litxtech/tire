-- ---------------------------------------------------------------------------
-- Canli yayin basladiginda arkadaslara bildirim altyapisi.
--
-- 1) notifications.kind kumesine 'live_start' eklenir.
-- 2) push_preferences.live_starts tercih sutunu (varsayilan acik) eklenir;
--    notifications_enabled, get_notification_settings ve
--    set_notification_settings canli tanimlarindan turetilerek yenilenir.
-- 3) live_start_notify_friends(p_live_id): yayinci arkadaslarina merkez
--    bildirimi + push kuyrugu yazar. Gonderim feature_controls icindeki
--    'live.start_notifications' bayragi acik degilse HICBIR SEY yazmaz.
-- 4) Bu migration bayragi enabled = true ile ekler; migration uygulandigi
--    andan itibaren arkadaslara canli yayin bildirimi gonderilir.
-- 5) start_live canli tanimindan turetilerek oda acildiktan sonra yardimciyi
--    cagirir; bildirim hatasi yayin acmayi asla engellemez.
--
-- Uygulanmadan once canli tanimlarin ayni oldugu dogrulanmalidir.
-- ---------------------------------------------------------------------------

begin;

alter table public.push_preferences
  add column if not exists live_starts boolean not null default true;

comment on column public.push_preferences.live_starts is
  'Arkadaslarim canli yayin actiginda bildirim almak istiyor muyum (merkez + push).';

alter table public.notifications
  drop constraint if exists notifications_kind_check;

alter table public.notifications
  add constraint notifications_kind_check check (
    kind = any (array[
      'like',
      'comment',
      'friend_request',
      'friend_accept',
      'message',
      'missed_call',
      'task',
      'finance',
      'system',
      'profile_view',
      'gift',
      'private_photo_sale',
      'story_like',
      'story_reply',
      'new_story',
      'reservation',
      'auto_match',
      'live_start'
    ])
  );

create unique index if not exists notifications_live_start_uidx
  on public.notifications (user_id, entity_id)
  where kind = 'live_start' and entity_id is not null;

-- ---------------------------------------------------------------------------
-- Canli yayin baslangic bildirimi (arkadaslara merkez + push).
--
-- Gonderim feature_controls icindeki 'live.start_notifications' satiri
-- enabled = true olmadan HICBIR SEY yazmaz (fail-closed): satir yoksa da
-- kapali sayilir. Bu migration satiri enabled = true ile ekler; bayrak
-- yonetici panelinden her an kapatilabilir.
--
-- Alici kumesi: yayincinin kabul edilmis arkadaslari (en fazla 500), hesabi
-- gizlenmis olanlar, engel iliskisi olanlar ve 'live_start' tercihi kapali
-- olanlar haric. In-app satir her aliciya, push yalnizca etkin cihazi olan
-- alicilara ve alicinin kendi dilinde (17 dil, bilinmeyen -> en) yazilir.
-- Tiklaninca deep_link '/live/<id>' sahneyi acar.
-- ---------------------------------------------------------------------------

create or replace function public.live_start_notify_friends(p_live_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_live public.live_rooms;
  v_host uuid;
  v_host_name text;
  v_audience uuid[];
begin
  -- Fail-closed bayrak: satir yoksa veya enabled degilse gonderim yok.
  if not exists (
    select 1
    from public.feature_controls fc
    where fc.feature_key = 'live.start_notifications'
      and fc.enabled = true
  ) then
    return 0;
  end if;

  select * into v_live
  from public.live_rooms
  where id = p_live_id
    and status = 'live';
  if v_live.id is null then
    return 0;
  end if;

  v_host := v_live.host_id;
  if v_host is null or public.account_is_hidden(v_host) then
    return 0;
  end if;

  v_host_name := left(
    coalesce(
      nullif(btrim(coalesce(public.live_display_name(v_host), '')), ''),
      'SIGO'
    ),
    60
  );

  -- Arkadaslar: kabul edilmis arkadaslik bagi iki yonlu saklanir.
  select array_agg(a.user_id) into v_audience
  from (
    select x.user_id
    from (
      select case
        when fs.requester_id = v_host then fs.addressee_id
        else fs.requester_id
      end as user_id
      from public.friendships fs
      where fs.status = 'accepted'
        and (fs.requester_id = v_host or fs.addressee_id = v_host)
    ) x
    where x.user_id <> v_host
      and not public.account_is_hidden(x.user_id)
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v_host and b.blocked_id = x.user_id)
           or (b.blocker_id = x.user_id and b.blocked_id = v_host)
      )
      and public.notifications_enabled(x.user_id, 'live_start')
    order by x.user_id
    limit 500
  ) a;

  if v_audience is null or cardinality(v_audience) = 0 then
    return 0;
  end if;

  insert into public.notifications (
    user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
  )
  select
    a.user_id,
    'live_start',
    v_host,
    'live',
    v_live.id,
    left('live_start:' || v_live.id::text, 120),
    null,
    jsonb_build_object(
      'live_id', v_live.id,
      'host_id', v_host,
      'live_title', v_live.title,
      'host_name', v_host_name,
      'deep_link', '/live/' || v_live.id::text
    )
  from unnest(v_audience) as a(user_id)
  on conflict do nothing;

  -- Push: yalnizca etkin cihazi olan alicilara, alicinin kendi dilinde.
  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  select
    a.user_id,
    'live_start',
    'live_start:' || v_live.id::text || ':' || a.user_id::text,
    jsonb_build_object(
      'title', case coalesce(ppb.language, 'en')
        when 'tr' then 'Canlı yayın başladı'
        when 'ar' then 'بدأ البث المباشر'
        when 'de' then 'Live-Übertragung gestartet'
        when 'es' then 'Transmisión en vivo iniciada'
        when 'fa' then 'پخش زنده شروع شد'
        when 'fil' then 'Nagsimula ang live stream'
        when 'fr' then 'Diffusion en direct commencée'
        when 'hi' then 'लाइव प्रसारण शुरू हुआ'
        when 'id' then 'Siaran langsung dimulai'
        when 'ja' then 'ライブ配信が始まりました'
        when 'ko' then '라이브 방송이 시작되었습니다'
        when 'ms' then 'Siaran langsung bermula'
        when 'pt' then 'Transmissão ao vivo iniciada'
        when 'ru' then 'Прямой эфир начался'
        when 'th' then 'เริ่มไลฟ์สดแล้ว'
        when 'zh' then '直播开始了'
        else 'Live stream started'
      end,
      'body', case coalesce(ppb.language, 'en')
        when 'tr' then v_host_name || ' canlı yayın açtı. Hemen izle!'
        when 'ar' then v_host_name || ' يبث الآن. شاهد الآن!'
        when 'de' then v_host_name || ' ist jetzt live. Schau jetzt zu!'
        when 'es' then v_host_name || ' está en vivo ahora. ¡Mira ya!'
        when 'fa' then v_host_name || ' اکنون زنده است. همین حالا تماشا کن!'
        when 'fil' then 'Live na si ' || v_host_name || '. Manood na!'
        when 'fr' then v_host_name || ' est en direct. Regarde maintenant !'
        when 'hi' then v_host_name || ' अभी लाइव है। अभी देखें!'
        when 'id' then v_host_name || ' sedang live sekarang. Tonton sekarang!'
        when 'ja' then v_host_name || 'さんがライブ中です。今すぐ見る！'
        when 'ko' then v_host_name || '님이 지금 라이브 중입니다. 지금 시청하세요!'
        when 'ms' then v_host_name || ' sedang live sekarang. Tonton sekarang!'
        when 'pt' then v_host_name || ' está ao vivo agora. Assista agora!'
        when 'ru' then v_host_name || ' сейчас в эфире. Смотри сейчас!'
        when 'th' then v_host_name || ' กำลังไลฟ์สดอยู่ ดูเลย!'
        when 'zh' then v_host_name || ' 正在直播，立即观看！'
        else v_host_name || ' is live now. Watch now!'
      end,
      'data', jsonb_build_object(
        'deep_link', '/live/' || v_live.id::text,
        'type', 'live_start',
        'live_id', v_live.id::text,
        'host_id', v_host::text
      )
    )
  from unnest(v_audience) as a(user_id)
  join public.profiles_private ppb on ppb.user_id = a.user_id
  where exists (
    select 1
    from public.push_devices d
    where d.user_id = a.user_id
      and not d.disabled
  )
  on conflict (dedupe_key) do nothing;

  return cardinality(v_audience);
end;
$function$;

revoke all on function public.live_start_notify_friends(uuid) from public, anon, authenticated;
grant execute on function public.live_start_notify_friends(uuid) to service_role;

CREATE OR REPLACE FUNCTION public.notifications_enabled(p_uid uuid, p_kind text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce((
    select case p_kind
      when 'like' then likes
      when 'comment' then comments
      when 'friend_request' then friend_requests
      when 'friend_accept' then friend_requests
      when 'message' then messages
      when 'missed_call' then calls
      when 'incoming_call' then calls
      when 'reservation' then reservations
      when 'profile_view' then profile_views
      when 'task' then tasks
      when 'finance' then finance
      when 'private_photo_sale' then private_photo_sales
      when 'gift' then gifts
      when 'weekly_wealth' then weekly_wealth
      when 'story_like' then stories
      when 'story_reply' then stories
      when 'new_story' then stories
      when 'live_start' then live_starts
      when 'auto_match' then auto_match
      when 'referral' then referral
      when 'publisher' then publisher
      when 'agency' then agency
      when 'reengagement' then reengagement
      when 'account_notice' then account_notices
      when 'admin_warning' then admin_warnings
      when 'admin_alert' then admin_alerts
      when 'official_message' then admin_alerts
      when 'announcement' then announcements
      when 'broadcast' then announcements
      when 'system' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$function$;

CREATE OR REPLACE FUNCTION public.get_notification_settings()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'likes', coalesce(pp.likes, true),
    'comments', coalesce(pp.comments, true),
    'friend_requests', coalesce(pp.friend_requests, true),
    'profile_views', coalesce(pp.profile_views, true),
    'messages', coalesce(pp.messages, true),
    'calls', coalesce(pp.calls, true),
    'tasks', coalesce(pp.tasks, true),
    'finance', coalesce(pp.finance, true),
    'private_photo_sales', coalesce(pp.private_photo_sales, true),
    'gifts', coalesce(pp.gifts, true),
    'weekly_wealth', coalesce(pp.weekly_wealth, true),
    'announcements', coalesce(pp.announcements, true),
    'stories', coalesce(pp.stories, true),
    'reservations', coalesce(pp.reservations, true),
    'auto_match', coalesce(pp.auto_match, true),
    'referral', coalesce(pp.referral, true),
    'publisher', coalesce(pp.publisher, true),
    'agency', coalesce(pp.agency, true),
    'reengagement', coalesce(pp.reengagement, true),
    'account_notices', coalesce(pp.account_notices, true),
    'admin_warnings', coalesce(pp.admin_warnings, true),
    'admin_alerts', coalesce(pp.admin_alerts, true),
    'live_starts', coalesce(pp.live_starts, true)
  )
  from (select 1) one
  left join public.push_preferences pp
    on pp.user_id = (select auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.set_notification_settings(p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch' using errcode = '22023';
  end if;

  insert into public.push_preferences (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  update public.push_preferences
  set
    likes = coalesce(case when jsonb_typeof(p_patch -> 'likes') = 'boolean'
      then (p_patch ->> 'likes')::boolean end, likes),
    comments = coalesce(case when jsonb_typeof(p_patch -> 'comments') = 'boolean'
      then (p_patch ->> 'comments')::boolean end, comments),
    friend_requests = coalesce(case when jsonb_typeof(p_patch -> 'friend_requests') = 'boolean'
      then (p_patch ->> 'friend_requests')::boolean end, friend_requests),
    profile_views = coalesce(case when jsonb_typeof(p_patch -> 'profile_views') = 'boolean'
      then (p_patch ->> 'profile_views')::boolean end, profile_views),
    messages = coalesce(case when jsonb_typeof(p_patch -> 'messages') = 'boolean'
      then (p_patch ->> 'messages')::boolean end, messages),
    calls = coalesce(case when jsonb_typeof(p_patch -> 'calls') = 'boolean'
      then (p_patch ->> 'calls')::boolean end, calls),
    tasks = coalesce(case when jsonb_typeof(p_patch -> 'tasks') = 'boolean'
      then (p_patch ->> 'tasks')::boolean end, tasks),
    finance = coalesce(case when jsonb_typeof(p_patch -> 'finance') = 'boolean'
      then (p_patch ->> 'finance')::boolean end, finance),
    private_photo_sales = coalesce(case when jsonb_typeof(p_patch -> 'private_photo_sales') = 'boolean'
      then (p_patch ->> 'private_photo_sales')::boolean end, private_photo_sales),
    gifts = coalesce(case when jsonb_typeof(p_patch -> 'gifts') = 'boolean'
      then (p_patch ->> 'gifts')::boolean end, gifts),
    weekly_wealth = coalesce(case when jsonb_typeof(p_patch -> 'weekly_wealth') = 'boolean'
      then (p_patch ->> 'weekly_wealth')::boolean end, weekly_wealth),
    announcements = coalesce(case when jsonb_typeof(p_patch -> 'announcements') = 'boolean'
      then (p_patch ->> 'announcements')::boolean end, announcements),
    stories = coalesce(case when jsonb_typeof(p_patch -> 'stories') = 'boolean'
      then (p_patch ->> 'stories')::boolean end, stories),
    reservations = coalesce(case when jsonb_typeof(p_patch -> 'reservations') = 'boolean'
      then (p_patch ->> 'reservations')::boolean end, reservations),
    auto_match = coalesce(case when jsonb_typeof(p_patch -> 'auto_match') = 'boolean'
      then (p_patch ->> 'auto_match')::boolean end, auto_match),
    referral = coalesce(case when jsonb_typeof(p_patch -> 'referral') = 'boolean'
      then (p_patch ->> 'referral')::boolean end, referral),
    publisher = coalesce(case when jsonb_typeof(p_patch -> 'publisher') = 'boolean'
      then (p_patch ->> 'publisher')::boolean end, publisher),
    agency = coalesce(case when jsonb_typeof(p_patch -> 'agency') = 'boolean'
      then (p_patch ->> 'agency')::boolean end, agency),
    reengagement = coalesce(case when jsonb_typeof(p_patch -> 'reengagement') = 'boolean'
      then (p_patch ->> 'reengagement')::boolean end, reengagement),
    account_notices = coalesce(case when jsonb_typeof(p_patch -> 'account_notices') = 'boolean'
      then (p_patch ->> 'account_notices')::boolean end, account_notices),
    admin_warnings = coalesce(case when jsonb_typeof(p_patch -> 'admin_warnings') = 'boolean'
      then (p_patch ->> 'admin_warnings')::boolean end, admin_warnings),
    admin_alerts = coalesce(case when jsonb_typeof(p_patch -> 'admin_alerts') = 'boolean'
      then (p_patch ->> 'admin_alerts')::boolean end, admin_alerts),
    live_starts = coalesce(case when jsonb_typeof(p_patch -> 'live_starts') = 'boolean'
      then (p_patch ->> 'live_starts')::boolean end, live_starts),
    updated_at = now()
  where user_id = v_uid;

  return public.get_notification_settings();
end;
$function$;

CREATE OR REPLACE FUNCTION public.start_live(p_title text DEFAULT NULL::text, p_description text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_title text;
  v_description text;
  v_live public.live_rooms;
  v_cooldown_until timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- create_call/respond_call ile aynı anahtar: arama ve yayın açma aynı
  -- kullanıcı için sırayla işlenir, eşzamanlı yarış çakışma kaçıramaz.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));

  if exists (select 1 from public.live_rooms where host_id = v_uid and status = 'live') then
    raise exception 'already_live';
  end if;

  if not public.live_host_is_eligible(v_uid) then
    raise exception 'live_unavailable';
  end if;

  -- Etkin görüşme (kabul edilmiş ya da süresi dolmamış çalan çağrı) varken
  -- yayın odası açılmaz; iki LiveKit odası aynı kamerayı paylaşamaz.
  if exists (
    select 1
    from public.calls
    where (caller_id = v_uid or callee_id = v_uid)
      and (
        status = 'accepted'
        or (status = 'ringing' and created_at > now() - interval '45 seconds')
      )
  ) then
    raise exception 'live_call_active';
  end if;

  -- Kapat-at spamını engelleyen kısa bekleme; tek tuşla açmayı bozmayacak kadar kısa.
  -- Bağlantı kaybıyla kapanan yayın bekleme sayılmaz: kullanıcı uygulamayı
  -- yeniden açtığında yayınına kesintisiz devam edebilmeli.
  select max(ended_at) into v_cooldown_until
  from public.live_rooms
  where host_id = v_uid
    and coalesce(end_reason, 'host_ended') <> 'connection_lost';
  if v_cooldown_until is not null
     and v_cooldown_until > now() - interval '10 seconds' then
    raise exception 'rate_limited';
  end if;

  v_title := left(nullif(btrim(coalesce(p_title, '')), ''), 60);
  if v_title is null then
    v_title := left(public.live_display_name(v_uid), 60);
  end if;
  if v_title is null or v_title = '' then
    v_title := 'SIGO';
  end if;

  v_description := left(nullif(btrim(coalesce(p_description, '')), ''), 200);

  insert into public.live_rooms (host_id, room_name, title, description, host_seen_at)
  values (
    v_uid,
    'sigo_live_' || replace(gen_random_uuid()::text, '-', ''),
    v_title,
    nullif(v_description, ''),
    now()
  )
  returning * into v_live;

  -- Yayin basladi bildirimi: arkadaslara merkez + push. Bildirim hatasi yayini
  -- asla engellemez; gonderim feature_controls bayragi kapaliyken hicbir sey yazmaz.
  begin
    perform public.live_start_notify_friends(v_live.id);
  exception when others then
    raise warning 'live_start_notify_friends failed for %: %', v_live.id, sqlerrm;
  end;

  return public.build_live_receipt(v_live.id);
end;
$function$;

-- Gonderim bayragi: acik. Kapatmak icin feature_controls satirini guncellemek yeterli.
insert into public.feature_controls (feature_key, enabled, updated_at)
values ('live.start_notifications', true, now())
on conflict (feature_key) do update
set enabled = true,
    updated_at = now();

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230610000', 'live_start_notifications')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
