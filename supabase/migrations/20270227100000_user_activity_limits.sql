begin;

-- ---------------------------------------------------------------------------
-- Mesaj / gönderi günlük kotaları ve admin aktivite liderleri
--
-- * profiles_private.message_daily_limit: dolu ise kullanıcı Europe/Istanbul
--   günü içinde en fazla bu kadar mesaj gönderebilir (0 = hiç).
-- * profiles_private.post_daily_limit: dolu ise günde en fazla bu kadar
--   feed gönderisi paylaşabilir. posts_blocked = true ise hiç paylaşamaz.
-- * send_message (ve onu çağıran send_media_message) ile feed_create_post
--   kotaları uygular; aynı client_id ile idempotent tekrar denemede mesaj
--   kotası yeniden kontrol edilmez.
-- * admin_set_user_restrictions / admin_get_user_restrictions kısıtlamayı
--   yönetir; admin_activity_leaders en çok mesaj/arama/gönderi yapan
--   hesapları döner (sıralama ölçütü p_metric: messages | calls | posts).
-- ---------------------------------------------------------------------------

alter table public.profiles_private
  add column if not exists message_daily_limit integer,
  add column if not exists post_daily_limit integer,
  add column if not exists posts_blocked boolean not null default false,
  add column if not exists restrictions_updated_at timestamptz,
  add column if not exists restrictions_updated_by uuid;

alter table public.profiles_private drop constraint if exists profiles_private_message_daily_limit_check;
alter table public.profiles_private
  add constraint profiles_private_message_daily_limit_check
  check (message_daily_limit is null or (message_daily_limit >= 0 and message_daily_limit <= 10000));

alter table public.profiles_private drop constraint if exists profiles_private_post_daily_limit_check;
alter table public.profiles_private
  add constraint profiles_private_post_daily_limit_check
  check (post_daily_limit is null or (post_daily_limit >= 0 and post_daily_limit <= 1000));

comment on column public.profiles_private.message_daily_limit is
  'Günlük mesaj kotası (Europe/Istanbul günü); NULL = sınırsız, 0 = mesaj gönderilemez.';
comment on column public.profiles_private.post_daily_limit is
  'Günlük gönderi kotası (Europe/Istanbul günü); NULL = sınırsız, 0 = gönderi paylaşılamaz.';
comment on column public.profiles_private.posts_blocked is
  'true ise kullanıcı hiç feed gönderisi paylaşamaz.';

create or replace function public.user_day_start()
returns timestamptz
language sql
stable
as $$
  select date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul'
$$;

revoke all on function public.user_day_start() from public, anon, authenticated;

create or replace function public.assert_message_quota(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer;
  v_used integer;
begin
  select pp.message_daily_limit into v_limit
  from public.profiles_private pp
  where pp.user_id = p_uid;
  if v_limit is null then
    return;
  end if;
  select count(*) into v_used
  from public.messages m
  where m.sender_id = p_uid
    and m.created_at >= public.user_day_start();
  if v_used >= v_limit then
    raise exception 'message_daily_limit_reached' using errcode = '42501', detail = v_limit::text;
  end if;
end;
$$;

create or replace function public.assert_post_quota(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer;
  v_blocked boolean;
  v_used integer;
begin
  select pp.post_daily_limit, pp.posts_blocked into v_limit, v_blocked
  from public.profiles_private pp
  where pp.user_id = p_uid;
  if coalesce(v_blocked, false) then
    raise exception 'posting_restricted' using errcode = '42501';
  end if;
  if v_limit is null then
    return;
  end if;
  select count(*) into v_used
  from public.feed_posts f
  where f.user_id = p_uid
    and f.created_at >= public.user_day_start();
  if v_used >= v_limit then
    raise exception 'post_daily_limit_reached' using errcode = '42501', detail = v_limit::text;
  end if;
end;
$$;

revoke all on function public.assert_message_quota(uuid) from public, anon, authenticated;
revoke all on function public.assert_post_quota(uuid) from public, anon, authenticated;

create or replace function public.admin_set_user_restrictions(
  p_user_id uuid,
  p_message_daily_limit integer default null,
  p_post_daily_limit integer default null,
  p_posts_blocked boolean default false,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_msg integer := p_message_daily_limit;
  v_post integer := p_post_daily_limit;
  v_blocked boolean := coalesce(p_posts_blocked, false);
  v_is_admin boolean;
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('users.manage');
  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;
  select exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) into v_is_admin;
  if v_is_admin and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_msg is not null and (v_msg < 0 or v_msg > 10000) then
    raise exception 'invalid_message_limit' using errcode = '22023';
  end if;
  if v_post is not null and (v_post < 0 or v_post > 1000) then
    raise exception 'invalid_post_limit' using errcode = '22023';
  end if;
  if (v_msg is not null or v_post is not null or v_blocked)
     and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'reason_required';
  end if;

  select jsonb_build_object(
      'message_daily_limit', pp.message_daily_limit,
      'post_daily_limit', pp.post_daily_limit,
      'posts_blocked', pp.posts_blocked
    ) into v_before
  from public.profiles_private pp
  where pp.user_id = p_user_id
  for update;
  if not found then
    raise exception 'user_not_found';
  end if;

  update public.profiles_private
  set message_daily_limit = v_msg,
      post_daily_limit = v_post,
      posts_blocked = v_blocked,
      restrictions_updated_at = now(),
      restrictions_updated_by = v_uid
  where user_id = p_user_id;

  v_after := jsonb_build_object(
    'message_daily_limit', v_msg,
    'post_daily_limit', v_post,
    'posts_blocked', v_blocked
  );

  perform public.admin_log(
    'user_restrictions_changed',
    'profiles_private',
    p_user_id::text,
    v_before,
    v_after,
    v_reason
  );

  return jsonb_build_object(
    'user_id', p_user_id,
    'message_daily_limit', v_msg,
    'post_daily_limit', v_post,
    'posts_blocked', v_blocked
  );
end;
$$;

revoke all on function public.admin_set_user_restrictions(uuid, integer, integer, boolean, text) from public, anon;
grant execute on function public.admin_set_user_restrictions(uuid, integer, integer, boolean, text) to authenticated;

create or replace function public.admin_get_user_restrictions(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_msg_used integer;
  v_post_used integer;
begin
  perform public.admin_require('users.view');
  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;
  select pp.status::text as status,
         pp.message_daily_limit,
         pp.post_daily_limit,
         pp.posts_blocked,
         pp.restrictions_updated_at
    into v_row
  from public.profiles_private pp
  where pp.user_id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
  select count(*)::int into v_msg_used
  from public.messages m
  where m.sender_id = p_user_id
    and m.created_at >= public.user_day_start();
  select count(*)::int into v_post_used
  from public.feed_posts f
  where f.user_id = p_user_id
    and f.created_at >= public.user_day_start();
  return jsonb_build_object(
    'user_id', p_user_id,
    'account_status', v_row.status,
    'message_daily_limit', v_row.message_daily_limit,
    'post_daily_limit', v_row.post_daily_limit,
    'posts_blocked', v_row.posts_blocked,
    'restrictions_updated_at', v_row.restrictions_updated_at,
    'messages_today', v_msg_used,
    'posts_today', v_post_used,
    'day_start', public.user_day_start()
  );
end;
$$;

revoke all on function public.admin_get_user_restrictions(uuid) from public, anon;
grant execute on function public.admin_get_user_restrictions(uuid) to authenticated;

create or replace function public.admin_activity_leaders(
  p_metric text default 'messages',
  p_days integer default 7,
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_metric text := lower(btrim(coalesce(p_metric, 'messages')));
  v_days integer := greatest(1, least(coalesce(p_days, 7), 365));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('users.view');
  if v_metric not in ('messages', 'calls', 'posts') then
    raise exception 'invalid_metric' using errcode = '22023';
  end if;

  with bounds as (
    select now() - make_interval(days => v_days) as since
  ),
  msg as (
    select m.sender_id as uid, count(*)::bigint as c
    from public.messages m, bounds b
    where m.created_at >= b.since
    group by m.sender_id
  ),
  cal as (
    select c.caller_id as uid, count(*)::bigint as c
    from public.calls c, bounds b
    where c.created_at >= b.since
    group by c.caller_id
  ),
  pst as (
    select f.user_id as uid, count(*)::bigint as c
    from public.feed_posts f, bounds b
    where f.created_at >= b.since
    group by f.user_id
  ),
  agg as (
    select uid,
           sum(messages_sent)::bigint as messages_sent,
           sum(calls_started)::bigint as calls_started,
           sum(posts_created)::bigint as posts_created
    from (
      select uid, c as messages_sent, 0::bigint as calls_started, 0::bigint as posts_created from msg
      union all
      select uid, 0, c, 0 from cal
      union all
      select uid, 0, 0, c from pst
    ) u
    group by uid
  ),
  filtered as (
    select a.uid,
           a.messages_sent,
           a.calls_started,
           a.posts_created,
           case v_metric
             when 'messages' then a.messages_sent
             when 'calls' then a.calls_started
             else a.posts_created
           end as metric_value
    from agg a
    join public.profiles p on p.id = a.uid
    join public.profiles_private pp on pp.user_id = a.uid
    where (v_search is null
           or p.username ilike '%' || v_search || '%'
           or coalesce(p.first_name, '') ilike '%' || v_search || '%'
           or p.id::text = v_search)
  )
  select count(*)::int into v_total
  from filtered
  where metric_value > 0;

  with bounds as (
    select now() - make_interval(days => v_days) as since
  ),
  msg as (
    select m.sender_id as uid, count(*)::bigint as c
    from public.messages m, bounds b
    where m.created_at >= b.since
    group by m.sender_id
  ),
  cal as (
    select c.caller_id as uid, count(*)::bigint as c
    from public.calls c, bounds b
    where c.created_at >= b.since
    group by c.caller_id
  ),
  pst as (
    select f.user_id as uid, count(*)::bigint as c
    from public.feed_posts f, bounds b
    where f.created_at >= b.since
    group by f.user_id
  ),
  agg as (
    select uid,
           sum(messages_sent)::bigint as messages_sent,
           sum(calls_started)::bigint as calls_started,
           sum(posts_created)::bigint as posts_created
    from (
      select uid, c as messages_sent, 0::bigint as calls_started, 0::bigint as posts_created from msg
      union all
      select uid, 0, c, 0 from cal
      union all
      select uid, 0, 0, c from pst
    ) u
    group by uid
  ),
  page as (
    select a.uid,
           a.messages_sent,
           a.calls_started,
           a.posts_created,
           case v_metric
             when 'messages' then a.messages_sent
             when 'calls' then a.calls_started
             else a.posts_created
           end as metric_value,
           p.username,
           p.first_name,
           p.avatar_url,
           p.country_code,
           pp.status::text as account_status,
           pp.message_daily_limit,
           pp.post_daily_limit,
           pp.posts_blocked
    from agg a
    join public.profiles p on p.id = a.uid
    join public.profiles_private pp on pp.user_id = a.uid
    where (v_search is null
           or p.username ilike '%' || v_search || '%'
           or coalesce(p.first_name, '') ilike '%' || v_search || '%'
           or p.id::text = v_search)
      and (case v_metric
             when 'messages' then a.messages_sent
             when 'calls' then a.calls_started
             else a.posts_created
           end) > 0
    order by (case v_metric
             when 'messages' then a.messages_sent
             when 'calls' then a.calls_started
             else a.posts_created
           end) desc, p.username asc, a.uid asc
    limit v_limit
    offset v_offset
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', pg.uid,
    'username', pg.username,
    'first_name', pg.first_name,
    'avatar_url', pg.avatar_url,
    'country_code', pg.country_code,
    'account_status', pg.account_status,
    'message_daily_limit', pg.message_daily_limit,
    'post_daily_limit', pg.post_daily_limit,
    'posts_blocked', pg.posts_blocked,
    'messages_sent', pg.messages_sent,
    'calls_started', pg.calls_started,
    'posts_created', pg.posts_created,
    'metric_value', pg.metric_value
  ) order by pg.metric_value desc, pg.username asc, pg.uid asc), '[]'::jsonb)
  into v_rows
  from page pg;

  return jsonb_build_object(
    'metric', v_metric,
    'days', v_days,
    'limit', v_limit,
    'offset', v_offset,
    'total', v_total,
    'items', v_rows
  );
end;
$$;

revoke all on function public.admin_activity_leaders(text, integer, text, integer, integer) from public, anon;
grant execute on function public.admin_activity_leaders(text, integer, text, integer, integer) to authenticated;

-- Mesaj gönderimi: günlük kota kontrolü (idempotent retry hariç)
CREATE OR REPLACE FUNCTION public.send_message(p_conversation_id uuid, p_client_id uuid, p_body text DEFAULT NULL::text, p_kind text DEFAULT 'text'::text, p_reply_to uuid DEFAULT NULL::uuid, p_attachment jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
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
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);
  v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
  if v_peer is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;
  perform public.messaging_assert_not_blocked(v_uid, v_peer);

  if p_client_id is null then
    raise exception 'client_id_required' using errcode = '22023';
  end if;
  if p_kind not in ('text', 'image', 'video', 'audio', 'file', 'location') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) < 1) then
    raise exception 'empty_message' using errcode = '22023';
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
  if v_recent >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  if p_reply_to is not null and not exists (
    select 1 from public.messages
    where id = p_reply_to and conversation_id = p_conversation_id
  ) then
    raise exception 'invalid_reply' using errcode = '22023';
  end if;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, reply_to_id
  )
  values (p_conversation_id, v_uid, p_client_id, v_body, p_kind, p_reply_to)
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

grant execute on function public.send_message(uuid, uuid, text, text, uuid, jsonb) to authenticated;

-- Feed gönderisi: gönderi kısıtı / günlük kota kontrolü (iki aşırı yükleme)
CREATE OR REPLACE FUNCTION public.feed_create_post(p_caption text, p_media jsonb, p_country_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.feed_settings;
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_country text := upper(btrim(coalesce(p_country_code, '')));
  v_item jsonb;
  v_kind text;
  v_url text;
  v_thumb text;
  v_size bigint;
  v_duration integer;
  v_position integer := 0;
  v_photos integer := 0;
  v_videos integer := 0;
  v_status public.feed_post_status := 'visible';
  v_post_id uuid;
begin
  perform public.assert_post_quota(v_uid);
  select * into v_settings from public.feed_settings where id = 1;
  if v_settings.id is null or not v_settings.enabled then
    raise exception 'feed_disabled';
  end if;
  if v_country = '' then
    v_country := null;
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country';
  end if;
  if p_media is null or jsonb_typeof(p_media) <> 'array' then
    raise exception 'invalid_media';
  end if;
  if jsonb_array_length(p_media) = 0 then
    raise exception 'media_required';
  end if;
  if jsonb_array_length(p_media) > v_settings.max_photos + 1 then
    raise exception 'too_many_media';
  end if;
  if v_caption is not null and char_length(v_caption) > v_settings.max_caption_length then
    raise exception 'caption_too_long';
  end if;

  for v_item in select * from jsonb_array_elements(p_media)
  loop
    begin
      v_kind := v_item ->> 'kind';
      v_url := v_item ->> 'url';
      v_thumb := nullif(v_item ->> 'thumb_url', '');
      v_size := nullif(v_item ->> 'size_bytes', '')::bigint;
      v_duration := nullif(v_item ->> 'duration_ms', '')::integer;
    exception when others then
      raise exception 'invalid_media';
    end;

    if v_kind is null or v_kind not in ('photo', 'video') then
      raise exception 'invalid_media';
    end if;
    if v_url is null or not public.feed_media_owned(v_url, v_uid) then
      raise exception 'media_not_owned';
    end if;
    if v_thumb is not null and not public.feed_media_owned(v_thumb, v_uid) then
      raise exception 'media_not_owned';
    end if;

    if v_kind = 'photo' then
      v_photos := v_photos + 1;
      if v_photos > v_settings.max_photos then
        raise exception 'too_many_photos';
      end if;
      if v_size is not null and v_size > v_settings.max_image_bytes then
        raise exception 'image_too_large';
      end if;
    else
      v_videos := v_videos + 1;
      if v_size is not null and v_size > v_settings.max_video_bytes then
        raise exception 'video_too_large';
      end if;
      if v_duration is not null and v_duration > v_settings.max_video_seconds * 1000 then
        raise exception 'video_too_long';
      end if;
    end if;
    v_position := v_position + 1;
  end loop;

  if v_videos > 1 or (v_videos = 1 and v_photos > 0) then
    raise exception 'invalid_media_mix';
  end if;
  if v_videos = 1 and v_duration is null then
    raise exception 'video_duration_required';
  end if;

  if v_caption is not null and public.feed_text_flag(v_caption) then
    v_status := 'under_review';
  end if;

  insert into public.feed_posts (user_id, caption, status, country_code)
  values (v_uid, v_caption, v_status, v_country)
  returning id into v_post_id;

  v_position := 0;
  for v_item in select * from jsonb_array_elements(p_media)
  loop
    insert into public.feed_media (
      post_id, position, kind, url, thumb_url, width, height, duration_ms, size_bytes
    )
    values (
      v_post_id,
      v_position,
      (v_item ->> 'kind')::public.feed_media_kind,
      v_item ->> 'url',
      nullif(v_item ->> 'thumb_url', ''),
      nullif(v_item ->> 'width', '')::integer,
      nullif(v_item ->> 'height', '')::integer,
      nullif(v_item ->> 'duration_ms', '')::integer,
      nullif(v_item ->> 'size_bytes', '')::bigint
    );
    v_position := v_position + 1;
  end loop;

  return jsonb_build_object('id', v_post_id, 'status', v_status);
end;
$function$;

CREATE OR REPLACE FUNCTION public.feed_create_post(p_caption text, p_media jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.feed_settings;
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_item jsonb;
  v_kind text;
  v_url text;
  v_thumb text;
  v_size bigint;
  v_duration integer;
  v_position integer := 0;
  v_photos integer := 0;
  v_videos integer := 0;
  v_status public.feed_post_status := 'visible';
  v_post_id uuid;
begin
  perform public.assert_post_quota(v_uid);
  select * into v_settings from public.feed_settings where id = 1;
  if v_settings.id is null or not v_settings.enabled then
    raise exception 'feed_disabled';
  end if;
  if p_media is null or jsonb_typeof(p_media) <> 'array' then
    raise exception 'invalid_media';
  end if;
  if jsonb_array_length(p_media) = 0 then
    raise exception 'media_required';
  end if;
  if jsonb_array_length(p_media) > v_settings.max_photos + 1 then
    raise exception 'too_many_media';
  end if;
  if v_caption is not null and char_length(v_caption) > v_settings.max_caption_length then
    raise exception 'caption_too_long';
  end if;

  for v_item in select * from jsonb_array_elements(p_media)
  loop
    begin
      v_kind := v_item ->> 'kind';
      v_url := v_item ->> 'url';
      v_thumb := nullif(v_item ->> 'thumb_url', '');
      v_size := nullif(v_item ->> 'size_bytes', '')::bigint;
      v_duration := nullif(v_item ->> 'duration_ms', '')::integer;
    exception when others then
      raise exception 'invalid_media';
    end;

    if v_kind is null or v_kind not in ('photo', 'video') then
      raise exception 'invalid_media';
    end if;
    if v_url is null or not public.feed_media_owned(v_url, v_uid) then
      raise exception 'media_not_owned';
    end if;
    if v_thumb is not null and not public.feed_media_owned(v_thumb, v_uid) then
      raise exception 'media_not_owned';
    end if;

    if v_kind = 'photo' then
      v_photos := v_photos + 1;
      if v_photos > v_settings.max_photos then
        raise exception 'too_many_photos';
      end if;
      if v_size is not null and v_size > v_settings.max_image_bytes then
        raise exception 'image_too_large';
      end if;
    else
      v_videos := v_videos + 1;
      if v_size is not null and v_size > v_settings.max_video_bytes then
        raise exception 'video_too_large';
      end if;
      if v_duration is not null and v_duration > v_settings.max_video_seconds * 1000 then
        raise exception 'video_too_long';
      end if;
    end if;
    v_position := v_position + 1;
  end loop;

  if v_videos > 1 or (v_videos = 1 and v_photos > 0) then
    raise exception 'invalid_media_mix';
  end if;
  if v_videos = 1 and v_duration is null then
    raise exception 'video_duration_required';
  end if;

  if v_caption is not null and public.feed_text_flag(v_caption) then
    v_status := 'under_review';
  end if;

  insert into public.feed_posts (user_id, caption, status)
  values (v_uid, v_caption, v_status)
  returning id into v_post_id;

  v_position := 0;
  for v_item in select * from jsonb_array_elements(p_media)
  loop
    insert into public.feed_media (
      post_id, position, kind, url, thumb_url, width, height, duration_ms, size_bytes
    )
    values (
      v_post_id,
      v_position,
      (v_item ->> 'kind')::public.feed_media_kind,
      v_item ->> 'url',
      nullif(v_item ->> 'thumb_url', ''),
      nullif(v_item ->> 'width', '')::integer,
      nullif(v_item ->> 'height', '')::integer,
      nullif(v_item ->> 'duration_ms', '')::integer,
      nullif(v_item ->> 'size_bytes', '')::bigint
    );
    v_position := v_position + 1;
  end loop;

  return jsonb_build_object('id', v_post_id, 'status', v_status);
end;
$function$;

notify pgrst, 'reload schema';
commit;
