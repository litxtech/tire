-- Keşfet ızgarası için gerçek görüntülenme sayacı.
-- Kullanıcı başına gönderi başına tek kayıt tutulur; sahibinin görüntülemesi sayılmaz.

create table if not exists public.feed_post_views (
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (post_id, viewer_id)
);

alter table public.feed_post_views enable row level security;
revoke all on public.feed_post_views from public, anon, authenticated;

create index if not exists feed_post_views_post_idx on public.feed_post_views (post_id);
create index if not exists feed_post_views_viewer_idx on public.feed_post_views (viewer_id);

create or replace function public.feed_record_view(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_post public.feed_posts;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_post from public.feed_posts where id = p_post_id;
  if not found or v_post.status <> 'visible' then
    raise exception 'post_not_found';
  end if;

  if v_post.user_id <> v_uid and public.feed_blocked(v_uid, v_post.user_id) then
    raise exception 'post_not_found';
  end if;

  if v_post.user_id <> v_uid then
    insert into public.feed_post_views (post_id, viewer_id)
    values (p_post_id, v_uid)
    on conflict (post_id, viewer_id) do nothing;
  end if;

  select count(*)::int into v_count
  from public.feed_post_views v
  where v.post_id = p_post_id;

  return jsonb_build_object('view_count', v_count);
end;
$$;

revoke all on function public.feed_record_view(uuid) from public, anon;
grant execute on function public.feed_record_view(uuid) to authenticated, service_role;

-- feed_post_json çıktısına view_count eklenir.
create or replace function public.feed_post_json(p_post_id uuid, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', p.caption,
    'status', p.status,
    'report_count', p.report_count,
    'created_at', p.created_at,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'view_count', (select count(*) from public.feed_post_views v where v.post_id = p.id),
    'liked_by_me', coalesce((
      select exists (
        select 1 from public.feed_likes l
        where l.post_id = p.id and l.user_id = p_viewer
      )
    ), false),
    'is_owner', p.user_id = p_viewer,
    'removal_reason', p.removal_reason,
    'media', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'kind', m.kind,
          'url', m.url,
          'thumb_url', m.thumb_url,
          'width', m.width,
          'height', m.height,
          'duration_ms', m.duration_ms,
          'position', m.position
        )
        order by m.position
      )
      from public.feed_media m
      where m.post_id = p.id
    ), '[]'::jsonb)
  )
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  where p.id = p_post_id;
$$;

revoke all on function public.feed_post_json(uuid, uuid) from public, anon;
grant execute on function public.feed_post_json(uuid, uuid) to authenticated, service_role;
