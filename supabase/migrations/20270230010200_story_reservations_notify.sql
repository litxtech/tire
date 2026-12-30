-- Hikâye rezervasyonu — işlevler.
--
-- Sıra önemli: `20270230010000` enum değerlerini ayık transaction'da ekler,
-- `20270230010100` tabloları kurar; bu göç o tabloların üstüne RPC'leri yazar.
--
-- Bildirim tek türle (`reservation`) çalışır: aşama `data.stage` içinde taşınır.
-- Böylece 17 dilli çeviri sözlüğüne, rozet haritasına ve tür birliğine tek bir
-- yeni değer girer; push metinleri mevcut desene uygun olarak sunucuda
-- (alıcının `profiles_private.language` alanına göre tr/other) üretilir.

begin;

-- ---------------------------------------------------------------------------
-- 1) Bildirim altyapısı
-- ---------------------------------------------------------------------------

alter table public.push_preferences
  add column if not exists reservations boolean not null default true;

alter table public.notifications
  drop constraint if exists notifications_kind_check;

alter table public.notifications
  add constraint notifications_kind_check check (kind in (
    'like', 'comment', 'friend_request', 'friend_accept',
    'message', 'missed_call', 'task', 'finance', 'system',
    'profile_view', 'gift', 'private_photo_sale',
    'story_like', 'story_reply', 'new_story',
    'reservation'
  ));

-- Aşama başına tek satır: aynı rezervasyon için aynı uyarı yeniden yazılmaz.
create unique index if not exists notifications_reservation_stage_uidx
  on public.notifications (entity_id, user_id, kind, (data ->> 'stage'))
  where kind = 'reservation' and entity_id is not null;

-- Gövde, canlı şemadaki eşlemenin aynısıdır; yalnızca `reservation` eklendi.
create or replace function public.notifications_enabled(p_uid uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
      when 'system' then announcements
      when 'reengagement' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$$;

revoke all on function public.notifications_enabled(uuid, text) from public, anon;
grant execute on function public.notifications_enabled(uuid, text) to authenticated, service_role;

create or replace function public.get_notification_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
    'reservations', coalesce(pp.reservations, true)
  )
  from (select 1) one
  left join public.push_preferences pp
    on pp.user_id = (select auth.uid());
$$;

revoke all on function public.get_notification_settings() from public, anon;
grant execute on function public.get_notification_settings() to authenticated, service_role;

create or replace function public.set_notification_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
    updated_at = now()
  where user_id = v_uid;

  return public.get_notification_settings();
end;
$$;

revoke all on function public.set_notification_settings(jsonb) from public, anon;
grant execute on function public.set_notification_settings(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Bildirim/push metinleri (tek yerden, tr + diğer diller İngilizce)
-- ---------------------------------------------------------------------------

create or replace function public.story_reservation_text(
  p_stage text,
  p_lang text,
  p_author text,
  p_reserver text,
  p_coins integer,
  p_clock text,
  p_minutes integer
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case p_stage
    when 'confirmed_author' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seans ayırıldı' else 'Session reserved' end,
      'body', case when p_lang = 'tr'
        then '@' || coalesce(nullif(p_reserver, ''), 'Bir kullanıcı') || ' seninle '
          || coalesce(p_clock, '') || ' için seans ayırdı. Kapora: ' || p_coins::text || ' coin.'
        else '@' || coalesce(nullif(p_reserver, ''), 'Someone') || ' booked a session with you at '
          || coalesce(p_clock, '') || '. Deposit: ' || p_coins::text || ' coins.' end
    )
    when 'confirmed_reserver' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seansın hazır' else 'Your session is booked' end,
      'body', case when p_lang = 'tr'
        then '@' || coalesce(nullif(p_author, ''), 'kullanıcı') || ' ile ' || coalesce(p_clock, '')
          || ' için anlaştın. ' || p_coins::text || ' coin kapora ödendi, saat gelince seni arayacağız.'
        else 'Session with @' || coalesce(nullif(p_author, ''), 'user') || ' set for '
          || coalesce(p_clock, '') || '. ' || p_coins::text || ' coins held as deposit.' end
    )
    when 'reminder_author' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seans yaklaşıyor' else 'Session coming up' end,
      'body', case when p_lang = 'tr'
        then '@' || coalesce(nullif(p_reserver, ''), 'kullanıcı') || ' ile seansın '
          || coalesce(p_minutes::text, '5') || ' dakika sonra başlıyor. Hazır ol.'
        else 'Your session with @' || coalesce(nullif(p_reserver, ''), 'user') || ' starts in '
          || coalesce(p_minutes::text, '5') || ' minutes. Get ready.' end
    )
    when 'reminder_reserver' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Rezerve yaklaştı' else 'Session approaching' end,
      'body', case when p_lang = 'tr'
        then '@' || coalesce(nullif(p_author, ''), 'kullanıcı') || ' ile seansın '
          || coalesce(p_minutes::text, '5') || ' dakika sonra. Hazırlan, arıyoruz.'
        else 'Your session with @' || coalesce(nullif(p_author, ''), 'user') || ' starts in '
          || coalesce(p_minutes::text, '5') || ' minutes. Get ready.' end
    )
    when 'dialing' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seans zamanı' else 'Time for your session' end,
      'body', case when p_lang = 'tr'
        then '@' || coalesce(nullif(p_author, ''), 'kullanıcı') || ' aranıyor, bağlantıyı açıyoruz.'
        else 'Calling @' || coalesce(nullif(p_author, ''), 'user') || ' now — join when it connects.' end
    )
    when 'started' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seans başladı' else 'Session connected' end,
      'body', case when p_lang = 'tr'
        then '@' || coalesce(nullif(p_author, ''), 'kullanıcı') || ' aramayı yanıtladı, görüşmeye bağlan.'
        else '@' || coalesce(nullif(p_author, ''), 'user') || ' answered — join the call now.' end
    )
    when 'earned' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seans tamamlandı' else 'Session completed' end,
      'body', case when p_lang = 'tr'
        then p_coins::text || ' coin kapora hesabına eklendi.'
        else p_coins::text || ' coins deposit was credited to you.' end
    )
    when 'refunded' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Kapora iade edildi' else 'Deposit refunded' end,
      'body', case when p_lang = 'tr'
        then 'Seans gerçekleşmedi, ' || p_coins::text || ' coin geri yatırıldı.'
        else 'The session did not happen. ' || p_coins::text || ' coins were refunded.' end
    )
    when 'cancelled_by_author' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seans iptal edildi' else 'Session cancelled' end,
      'body', case when p_lang = 'tr'
        then '@' || coalesce(nullif(p_author, ''), 'kullanıcı') || ' seansı iptal etti, '
          || p_coins::text || ' coin iade edildi.'
        else '@' || coalesce(nullif(p_author, ''), 'user') || ' cancelled the session. '
          || p_coins::text || ' coins refunded.' end
    )
    when 'cancelled_by_reserver' then jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seans iptal edildi' else 'Session cancelled' end,
      'body', case when p_lang = 'tr'
        then '@' || coalesce(nullif(p_reserver, ''), 'kullanıcı') || ' seninle ayırdığı seansı iptal etti.'
        else '@' || coalesce(nullif(p_reserver, ''), 'user') || ' cancelled the session with you.' end
    )
    else jsonb_build_object(
      'title', case when p_lang = 'tr' then 'Seans' else 'Session' end,
      'body', case when p_lang = 'tr' then 'Seans durumu güncellendi.' else 'Session status updated.' end
    )
  end;
$$;

revoke all on function public.story_reservation_text(text, text, text, text, integer, text, integer)
  from public, anon;
grant execute on function public.story_reservation_text(text, text, text, text, integer, text, integer)
  to service_role;

-- Rezervasyon bildirimi + (cihaz varsa) push. `notifications_enabled` tek
-- kapıdır; push kuyruğu dedupe anahtarıyla idempotent'tir.
create or replace function public.story_reservation_notify(
  p_user_id uuid,
  p_reservation public.story_reservations,
  p_actor_id uuid,
  p_stage text,
  p_data jsonb,
  p_deep_link text,
  p_minutes integer default 5
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text;
  v_author text;
  v_reserver text;
  v_copy jsonb;
  v_clock text;
  v_exists integer;
begin
  if p_user_id is null or p_reservation.id is null then
    return;
  end if;
  if not public.notifications_enabled(p_user_id, 'reservation') then
    return;
  end if;

  select pp.language into v_lang from public.profiles_private pp where pp.user_id = p_user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  select pr.username into v_author from public.profiles pr where pr.id = p_reservation.author_id;
  select pr.username into v_reserver from public.profiles pr where pr.id = p_reservation.reserver_id;

  v_clock := (public.story_reservation_clock(p_reservation.starts_at, p_reservation.author_tz) ->> 'clock')
    || (case when public.story_timezone_name(p_reservation.author_tz) is not null then ' (' || p_reservation.author_tz || ')' else '' end);

  v_copy := public.story_reservation_text(
    p_stage, v_lang, v_author, v_reserver, p_reservation.price_coins, v_clock, p_minutes
  );

  -- Aynı aşama iki kez yazılmasın (cron yeniden denemeleri için sigorta).
  select count(*) into v_exists
  from public.notifications n
  where n.user_id = p_user_id
    and n.kind = 'reservation'
    and n.entity_id = p_reservation.id
    and n.data ->> 'stage' = p_stage;
  if v_exists > 0 then
    return;
  end if;

  insert into public.notifications (
    user_id, kind, actor_id, entity_type, entity_id, group_key, data
  )
  values (
    p_user_id,
    'reservation',
    p_actor_id,
    'story_reservation',
    p_reservation.id,
    'reservation:' || p_reservation.id::text || ':' || p_stage,
    jsonb_build_object(
      'stage', p_stage,
      'reservation_id', p_reservation.id,
      'story_id', p_reservation.story_id,
      'author_id', p_reservation.author_id,
      'reserver_id', p_reservation.reserver_id,
      'starts_at', p_reservation.starts_at,
      'price_coins', p_reservation.price_coins,
      'deep_link', p_deep_link
    ) || coalesce(p_data, '{}'::jsonb)
  );

  if exists (select 1 from public.push_devices d where d.user_id = p_user_id and not d.disabled) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'reservation',
      'reservation:' || p_reservation.id::text || ':' || p_stage || ':' || p_user_id::text,
      jsonb_build_object(
        'title', v_copy ->> 'title',
        'body', v_copy ->> 'body',
        'data', jsonb_build_object(
          'deep_link', p_deep_link,
          'type', 'reservation',
          'stage', p_stage,
          'reservation_id', p_reservation.id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$$;

revoke all on function public.story_reservation_notify(uuid, public.story_reservations, uuid, text, jsonb, text, integer)
  from public, anon;
grant execute on function public.story_reservation_notify(uuid, public.story_reservations, uuid, text, jsonb, text, integer)
  to service_role;

commit;
