-- Birleşik bildirim merkezi.
--
-- Sosyal etkileşim (beğeni, yorum, arkadaşlık), mesajlar, cevapsız çağrılar,
-- görev/finans olayları ve sistem duyuruları tek tabloda toplanır. Görünen
-- metinler istemcide i18n anahtarlarıyla üretilir; tablo yalnızca yapısal
-- veri (aktör, hedef, önizleme) saklar.
--
-- Tüm yazmalar sunucu tarafındaki tetikleyicilerden ve security definer
-- RPC'lerden yapılır; istemci yalnızca kendi satırlarını okuyabilir.

begin;

-- ---------------------------------------------------------------------------
-- Tercihler: hangi bildirim türü oluşturulsun / push gönderilsin
-- ---------------------------------------------------------------------------

alter table public.push_preferences
  add column if not exists likes boolean not null default true,
  add column if not exists comments boolean not null default true,
  add column if not exists messages boolean not null default true,
  add column if not exists calls boolean not null default true,
  add column if not exists tasks boolean not null default true,
  add column if not exists finance boolean not null default true,
  add column if not exists announcements boolean not null default true;

-- ---------------------------------------------------------------------------
-- Tablo
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'like', 'comment', 'friend_request', 'friend_accept',
    'message', 'missed_call', 'task', 'finance', 'system'
  )),
  actor_id uuid references auth.users (id) on delete set null,
  entity_type text check (entity_type is null or char_length(entity_type) <= 40),
  entity_id uuid,
  group_key text check (group_key is null or char_length(group_key) <= 120),
  preview_url text,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

-- Aynı gönderiye tekrar beğeni / aynı sohbete yeni mesaj tek satırda birleşir.
create unique index notifications_like_uidx
  on public.notifications (user_id, entity_id, actor_id)
  where kind = 'like' and entity_id is not null and actor_id is not null;

create unique index notifications_message_uidx
  on public.notifications (user_id, entity_id, actor_id)
  where kind = 'message' and entity_id is not null and actor_id is not null;

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;

create policy notifications_select_own
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

-- Realtime: rozet ve liste canlı güncellenir; RLS satırları kullanıcıya daraltır.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Yardımcı: tür kapalıysa bildirim üretilmez
-- ---------------------------------------------------------------------------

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
      when 'task' then tasks
      when 'finance' then finance
      when 'system' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$$;

revoke all on function public.notifications_enabled(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Beğeni
-- ---------------------------------------------------------------------------

create or replace function public.notifications_on_feed_like()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid;
  v_preview text;
  v_media_kind text;
begin
  select p.user_id into v_owner
  from public.feed_posts p
  where p.id = new.post_id and p.status = 'visible';

  if v_owner is null or v_owner = new.user_id then
    return new;
  end if;
  if public.feed_blocked(v_owner, new.user_id) then
    return new;
  end if;
  if not public.notifications_enabled(v_owner, 'like') then
    return new;
  end if;

  select coalesce(m.thumb_url, m.url), m.kind::text
    into v_preview, v_media_kind
  from public.feed_media m
  where m.post_id = new.post_id
  order by m.position
  limit 1;

  insert into public.notifications (
    user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
  )
  values (
    v_owner, 'like', new.user_id, 'post', new.post_id,
    'like:' || new.post_id::text, v_preview,
    jsonb_build_object('post_id', new.post_id, 'media_kind', v_media_kind)
  )
  on conflict (user_id, entity_id, actor_id)
    where kind = 'like' and entity_id is not null and actor_id is not null
  do update set
    created_at = now(),
    read_at = null,
    preview_url = excluded.preview_url,
    data = excluded.data;

  return new;
end;
$$;

drop trigger if exists feed_likes_notifications on public.feed_likes;
create trigger feed_likes_notifications
after insert on public.feed_likes
for each row execute function public.notifications_on_feed_like();

-- Beğeni geri alınınca bildirim de kalkar.
create or replace function public.notifications_on_feed_unlike()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid;
begin
  select p.user_id into v_owner
  from public.feed_posts p
  where p.id = old.post_id;

  if v_owner is not null then
    delete from public.notifications
    where user_id = v_owner
      and kind = 'like'
      and entity_id = old.post_id
      and actor_id = old.user_id;
  end if;
  return old;
end;
$$;

drop trigger if exists feed_likes_notifications_cleanup on public.feed_likes;
create trigger feed_likes_notifications_cleanup
after delete on public.feed_likes
for each row execute function public.notifications_on_feed_unlike();

-- ---------------------------------------------------------------------------
-- Yorum
-- ---------------------------------------------------------------------------

create or replace function public.notifications_on_feed_comment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid;
  v_parent_author uuid;
  v_preview text;
  v_media_kind text;
  v_body text := left(coalesce(new.body, ''), 140);
begin
  select p.user_id into v_owner
  from public.feed_posts p
  where p.id = new.post_id and p.status = 'visible';

  if v_owner is null or v_owner = new.user_id then
    v_owner := null;
  end if;

  select coalesce(m.thumb_url, m.url), m.kind::text
    into v_preview, v_media_kind
  from public.feed_media m
  where m.post_id = new.post_id
  order by m.position
  limit 1;

  if v_owner is not null and not public.feed_blocked(v_owner, new.user_id) then
    if public.notifications_enabled(v_owner, 'comment') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
      )
      values (
        v_owner, 'comment', new.user_id, 'post', new.post_id,
        null, v_preview,
        jsonb_build_object(
          'post_id', new.post_id,
          'comment_id', new.id,
          'body', v_body,
          'media_kind', v_media_kind
        )
      );
    end if;
  end if;

  if new.parent_id is not null then
    select c.user_id into v_parent_author
    from public.feed_comments c
    where c.id = new.parent_id;

    if v_parent_author is not null
       and v_parent_author <> new.user_id
       and v_parent_author is distinct from v_owner
       and not public.feed_blocked(v_parent_author, new.user_id)
       and public.notifications_enabled(v_parent_author, 'comment') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
      )
      values (
        v_parent_author, 'comment', new.user_id, 'post', new.post_id,
        null, v_preview,
        jsonb_build_object(
          'post_id', new.post_id,
          'comment_id', new.id,
          'parent_id', new.parent_id,
          'body', v_body,
          'reply', true,
          'media_kind', v_media_kind
        )
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists feed_comments_notifications on public.feed_comments;
create trigger feed_comments_notifications
after insert on public.feed_comments
for each row execute function public.notifications_on_feed_comment();

-- Silinen gönderi/yorumun bildirimleri de temizlenir.
create or replace function public.notifications_cleanup_post()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.notifications
  where entity_id = old.id
    and kind in ('like', 'comment');
  return old;
end;
$$;

drop trigger if exists feed_posts_notifications_cleanup on public.feed_posts;
create trigger feed_posts_notifications_cleanup
after update of status on public.feed_posts
for each row
when (new.status = 'deleted' and old.status <> 'deleted')
execute function public.notifications_cleanup_post();

drop trigger if exists feed_posts_notifications_cleanup_delete on public.feed_posts;
create trigger feed_posts_notifications_cleanup_delete
after delete on public.feed_posts
for each row execute function public.notifications_cleanup_post();

create or replace function public.notifications_cleanup_comment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.notifications
  where kind = 'comment'
    and data ->> 'comment_id' = old.id::text;
  return old;
end;
$$;

drop trigger if exists feed_comments_notifications_cleanup on public.feed_comments;
create trigger feed_comments_notifications_cleanup
after delete on public.feed_comments
for each row execute function public.notifications_cleanup_comment();

-- ---------------------------------------------------------------------------
-- Arkadaşlık isteği / kabulü
-- ---------------------------------------------------------------------------

create or replace function public.notifications_on_friendship()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    if not public.feed_blocked(new.addressee_id, new.requester_id)
       and public.notifications_enabled(new.addressee_id, 'friend_request') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, data
      )
      values (
        new.addressee_id, 'friend_request', new.requester_id, 'friendship', new.id,
        jsonb_build_object('request_id', new.id, 'user_id', new.requester_id)
      );
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'pending'
     and new.status <> 'pending' then
    -- İstek yanıtlandı/iptal edildi: alıcıdaki bekleyen istek bildirimi kalkar.
    delete from public.notifications
    where kind = 'friend_request' and entity_id = new.id;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'pending'
     and new.status = 'accepted'
     and public.notifications_enabled(new.requester_id, 'friend_accept') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      new.requester_id, 'friend_accept', new.addressee_id, 'profile', new.addressee_id,
      jsonb_build_object('user_id', new.addressee_id)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists friendships_notifications on public.friendships;
create trigger friendships_notifications
after insert or update of status on public.friendships
for each row execute function public.notifications_on_friendship();

-- ---------------------------------------------------------------------------
-- Mesaj (sohbet başına tek satır; her yeni mesaj satırı günceller)
-- ---------------------------------------------------------------------------

create or replace function public.notifications_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rec record;
  v_preview text := left(coalesce(new.body, ''), 140);
begin
  if new.kind = 'system' or new.deleted_at is not null then
    return new;
  end if;

  for v_rec in
    select cp.user_id, cp.muted
    from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id
      and cp.user_id <> new.sender_id
  loop
    if coalesce(v_rec.muted, false) then
      continue;
    end if;
    if public.feed_blocked(v_rec.user_id, new.sender_id) then
      continue;
    end if;
    if not public.notifications_enabled(v_rec.user_id, 'message') then
      continue;
    end if;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, data
    )
    values (
      v_rec.user_id, 'message', new.sender_id, 'conversation', new.conversation_id,
      'message:' || new.conversation_id::text,
      jsonb_build_object(
        'conversation_id', new.conversation_id,
        'message_id', new.id,
        'preview', v_preview,
        'message_kind', new.kind
      )
    )
    on conflict (user_id, entity_id, actor_id)
      where kind = 'message' and entity_id is not null and actor_id is not null
    do update set
      created_at = now(),
      read_at = null,
      data = excluded.data;
  end loop;

  return new;
end;
$$;

drop trigger if exists messages_notifications on public.messages;
create trigger messages_notifications
after insert on public.messages
for each row execute function public.notifications_on_message();

-- Sohbeti okuyunca o sohbetin mesaj bildirimleri de okundu sayılır.
create or replace function public.mark_messages_read(
  p_conversation_id uuid,
  p_up_to timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_show_receipts boolean := true;
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  select coalesce(show_read_receipts, true) into v_show_receipts
  from public.profiles_private where user_id = v_uid;

  update public.conversation_participants
  set last_read_at = greatest(coalesce(last_read_at, 'epoch'::timestamptz), p_up_to),
      last_delivered_at = greatest(coalesce(last_delivered_at, 'epoch'::timestamptz), p_up_to)
  where conversation_id = p_conversation_id and user_id = v_uid;

  if v_show_receipts then
    update public.message_receipts rc
    set delivered_at = coalesce(rc.delivered_at, now()),
        read_at = coalesce(rc.read_at, now())
    where rc.user_id = v_uid
      and rc.read_at is null
      and rc.message_id in (
        select m.id from public.messages m
        where m.conversation_id = p_conversation_id
          and m.sender_id <> v_uid
          and m.created_at <= p_up_to
      );
  end if;

  update public.notifications
  set read_at = coalesce(read_at, now())
  where user_id = v_uid
    and kind = 'message'
    and entity_id = p_conversation_id
    and read_at is null;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.mark_messages_read(uuid, timestamptz) from public;
grant execute on function public.mark_messages_read(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Cevapsız çağrı (arayan iptal etti / zaman aşımı)
-- ---------------------------------------------------------------------------

create or replace function public.notifications_on_call()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.status = 'ringing'
     and new.status in ('cancelled', 'timeout')
     and not public.feed_blocked(new.callee_id, new.caller_id)
     and public.notifications_enabled(new.callee_id, 'missed_call') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      new.callee_id, 'missed_call', new.caller_id, 'call', new.id,
      jsonb_build_object(
        'call_id', new.id,
        'caller_id', new.caller_id,
        'status', new.status
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists calls_notifications on public.calls;
create trigger calls_notifications
after update of status on public.calls
for each row execute function public.notifications_on_call();

-- ---------------------------------------------------------------------------
-- Görev ve finans olayları (mevcut tablolardan merkeze kopyalanır)
-- ---------------------------------------------------------------------------

create or replace function public.notifications_on_task()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.notifications_enabled(new.user_id, 'task') then
    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      new.user_id, 'task', 'task', new.id,
      coalesce(new.payload, '{}'::jsonb) || jsonb_build_object('task_kind', new.kind)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists task_notifications_center on public.task_notifications;
create trigger task_notifications_center
after insert on public.task_notifications
for each row execute function public.notifications_on_task();

create or replace function public.notifications_on_finance()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if public.notifications_enabled(new.user_id, 'finance') then
    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      new.user_id, 'finance', 'finance', new.id,
      coalesce(new.payload, '{}'::jsonb) || jsonb_build_object('finance_kind', new.kind)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists finance_notifications_center on public.finance_notifications;
create trigger finance_notifications_center
after insert on public.finance_notifications
for each row execute function public.notifications_on_finance();

-- Haftalık zenginler push'u aynı zamanda uygulama içi bildirim olur.
create or replace function public.notifications_on_weekly_push()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.kind = 'weekly_wealth'
     and coalesce((select weekly_wealth from public.push_preferences where user_id = new.user_id), true) then
    insert into public.notifications (
      user_id, kind, entity_type, data
    )
    values (
      new.user_id, 'system', 'weekly_wealth',
      jsonb_build_object(
        'source', 'weekly_wealth',
        'title', new.payload ->> 'title',
        'body', new.payload ->> 'body',
        'deep_link', '/wealth'
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists push_queue_weekly_notifications on public.push_queue;
create trigger push_queue_weekly_notifications
after insert on public.push_queue
for each row execute function public.notifications_on_weekly_push();

-- ---------------------------------------------------------------------------
-- İstemci RPC'leri
-- ---------------------------------------------------------------------------

create or replace function public.notifications_list(
  p_limit integer default 40,
  p_before timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_items jsonb;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb)
  into v_items
  from (
    select n.created_at, jsonb_build_object(
      'id', n.id,
      'kind', n.kind,
      'created_at', n.created_at,
      'read_at', n.read_at,
      'group_key', n.group_key,
      'preview_url', n.preview_url,
      'actor_id', n.actor_id,
      'actor_username', pr.username,
      'actor_first_name', pr.first_name,
      'actor_last_name', pr.last_name,
      'actor_avatar_url', pr.avatar_url,
      'data', n.data
    ) as item
    from public.notifications n
    left join public.profiles pr on pr.id = n.actor_id
    where n.user_id = v_uid
      and (p_before is null or n.created_at < p_before)
    order by n.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100))
  ) s;

  select count(*)::int into v_unread
  from public.notifications
  where user_id = v_uid and read_at is null;

  return jsonb_build_object('items', v_items, 'unread', v_unread);
end;
$$;

revoke all on function public.notifications_list(integer, timestamptz) from public, anon;
grant execute on function public.notifications_list(integer, timestamptz) to authenticated;

create or replace function public.notifications_unread_count()
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::int
  from public.notifications
  where user_id = (select auth.uid()) and read_at is null;
$$;

revoke all on function public.notifications_unread_count() from public, anon;
grant execute on function public.notifications_unread_count() to authenticated;

create or replace function public.notifications_mark_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.notifications
  set read_at = now()
  where user_id = v_uid
    and read_at is null
    and (p_ids is null or id = any(p_ids));

  select count(*)::int into v_unread
  from public.notifications
  where user_id = v_uid and read_at is null;

  return v_unread;
end;
$$;

revoke all on function public.notifications_mark_read(uuid[]) from public, anon;
grant execute on function public.notifications_mark_read(uuid[]) to authenticated;

create or replace function public.notifications_delete(p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_deleted integer;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 then
    return jsonb_build_object('deleted', 0, 'unread', public.notifications_unread_count());
  end if;
  if cardinality(p_ids) > 500 then
    raise exception 'too_many_ids' using errcode = '22023';
  end if;

  delete from public.notifications
  where user_id = v_uid and id = any(p_ids);
  get diagnostics v_deleted = row_count;

  select count(*)::int into v_unread
  from public.notifications
  where user_id = v_uid and read_at is null;

  return jsonb_build_object('deleted', v_deleted, 'unread', v_unread);
end;
$$;

revoke all on function public.notifications_delete(uuid[]) from public, anon;
grant execute on function public.notifications_delete(uuid[]) to authenticated;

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
    'messages', coalesce(pp.messages, true),
    'calls', coalesce(pp.calls, true),
    'tasks', coalesce(pp.tasks, true),
    'finance', coalesce(pp.finance, true),
    'weekly_wealth', coalesce(pp.weekly_wealth, true),
    'announcements', coalesce(pp.announcements, true)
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
    messages = coalesce(case when jsonb_typeof(p_patch -> 'messages') = 'boolean'
      then (p_patch ->> 'messages')::boolean end, messages),
    calls = coalesce(case when jsonb_typeof(p_patch -> 'calls') = 'boolean'
      then (p_patch ->> 'calls')::boolean end, calls),
    tasks = coalesce(case when jsonb_typeof(p_patch -> 'tasks') = 'boolean'
      then (p_patch ->> 'tasks')::boolean end, tasks),
    finance = coalesce(case when jsonb_typeof(p_patch -> 'finance') = 'boolean'
      then (p_patch ->> 'finance')::boolean end, finance),
    weekly_wealth = coalesce(case when jsonb_typeof(p_patch -> 'weekly_wealth') = 'boolean'
      then (p_patch ->> 'weekly_wealth')::boolean end, weekly_wealth),
    announcements = coalesce(case when jsonb_typeof(p_patch -> 'announcements') = 'boolean'
      then (p_patch ->> 'announcements')::boolean end, announcements),
    updated_at = now()
  where user_id = v_uid;

  return public.get_notification_settings();
end;
$$;

revoke all on function public.set_notification_settings(jsonb) from public, anon;
grant execute on function public.set_notification_settings(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yönetici: tüm kullanıcılara toplu duyuru (uygulama içi + push)
-- ---------------------------------------------------------------------------

create or replace function public.admin_send_broadcast(
  p_title text,
  p_body text,
  p_deep_link text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_link text := nullif(btrim(coalesce(p_deep_link, '')), '');
  v_sent integer := 0;
  v_pushed integer := 0;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 120 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 800 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if v_link is not null and v_link !~ '^/' then
    raise exception 'invalid_link' using errcode = '22023';
  end if;

  with targets as (
    select pp.user_id
    from public.profiles_private pp
    where pp.onboarding_completed
      and pp.status = 'active'
  ), inserted as (
    insert into public.notifications (user_id, kind, entity_type, data)
    select
      t.user_id,
      'system',
      'broadcast',
      jsonb_build_object(
        'source', 'broadcast',
        'title', v_title,
        'body', v_body,
        'deep_link', coalesce(v_link, '/notifications')
      )
    from targets t
    where coalesce((select announcements from public.push_preferences where user_id = t.user_id), true)
    returning 1
  )
  select count(*)::int into v_sent from inserted;

  with devices as (
    select distinct d.user_id
    from public.push_devices d
    where not d.disabled
  )
  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  select
    dv.user_id,
    'broadcast',
    'broadcast:' || gen_random_uuid()::text || ':' || dv.user_id::text,
    jsonb_build_object(
      'title', v_title,
      'body', v_body,
      'data', jsonb_build_object(
        'deep_link', coalesce(v_link, '/notifications'),
        'type', 'broadcast'
      )
    )
  from devices dv
  where coalesce((select announcements from public.push_preferences where user_id = dv.user_id), true)
  on conflict (dedupe_key) do nothing;

  get diagnostics v_pushed = row_count;

  return jsonb_build_object('sent', v_sent, 'pushed', v_pushed);
end;
$$;

revoke all on function public.admin_send_broadcast(text, text, text) from public, anon;
grant execute on function public.admin_send_broadcast(text, text, text) to authenticated;

-- Tetikleyici fonksiyonları RPC olarak çağrılamaz.
revoke all on function public.notifications_on_feed_like() from public, anon, authenticated;
revoke all on function public.notifications_on_feed_unlike() from public, anon, authenticated;
revoke all on function public.notifications_on_feed_comment() from public, anon, authenticated;
revoke all on function public.notifications_cleanup_post() from public, anon, authenticated;
revoke all on function public.notifications_cleanup_comment() from public, anon, authenticated;
revoke all on function public.notifications_on_friendship() from public, anon, authenticated;
revoke all on function public.notifications_on_message() from public, anon, authenticated;
revoke all on function public.notifications_on_call() from public, anon, authenticated;
revoke all on function public.notifications_on_task() from public, anon, authenticated;
revoke all on function public.notifications_on_finance() from public, anon, authenticated;
revoke all on function public.notifications_on_weekly_push() from public, anon, authenticated;

comment on table public.notifications is
  'Birleşik bildirim merkezi: beğeni, yorum, arkadaşlık, mesaj, çağrı, görev, finans, sistem.';

commit;
