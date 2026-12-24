-- 20270228540000_notification_preference_categories.sql
-- Kullanıcının kendi bildirim tercihleri iki yeni kategoriyle ayrışır:
--   * gifts                → hediye bildirimleri (gönderilen/received gift kayıtları)
--   * private_photo_sales  → özel fotoğraf satışı bildirimleri (artık "finance"e bağlı değil)
-- Eşleme tek yerde toplanır; böylece "kapatınca push gitmez" kuralı üretilen her
-- bildirim türü için geçerli olur. Yeni sütunlar default true → mevcut kullanıcı
-- davranışı birebir korunur, hiçbir kayıt silinmez veya geriye dönük değişmez.

-- ---------------------------------------------------------------------------
-- 1) Tercih sütunları
-- ---------------------------------------------------------------------------

alter table public.push_preferences
  add column if not exists gifts boolean not null default true;

alter table public.push_preferences
  add column if not exists private_photo_sales boolean not null default true;

-- ---------------------------------------------------------------------------
-- 2) Tür → tercih eşlemesi (canlıdaki sürümün genişletilmiş hali)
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
      when 'incoming_call' then calls
      when 'profile_view' then profile_views
      when 'task' then tasks
      when 'finance' then finance
      when 'private_photo_sale' then private_photo_sales
      when 'gift' then gifts
      when 'weekly_wealth' then weekly_wealth
      when 'system' then announcements
      when 'reengagement' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$$;

revoke all on function public.notifications_enabled(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Ayar RPC'leri: yeni anahtarlar
-- ---------------------------------------------------------------------------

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
    updated_at = now()
  where user_id = v_uid;

  return public.get_notification_settings();
end;
$$;

revoke all on function public.set_notification_settings(jsonb) from public, anon;
grant execute on function public.set_notification_settings(jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228540000', 'notification_preference_categories')
on conflict (version) do nothing;
