-- Mobil admin kullanıcı detayı: kullanıcıya özel gönderi ve arkadaşlık listeleri.
create or replace function public.admin_list_user_posts(
  p_user_id uuid,
  p_status text default null,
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
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('feed.view');
  if p_user_id is null then
    raise exception 'user_not_found';
  end if;
  if p_status is not null and p_status not in ('visible', 'under_review', 'removed', 'deleted') then
    raise exception 'invalid_status';
  end if;

  select count(*)
  into v_total
  from public.feed_posts p
  where p.user_id = p_user_id
    and (p_status is null or p.status::text = p_status);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id desc), '[]'::jsonb)
  into v_rows
  from (
    select
      p.id, p.user_id, pr.username, pr.avatar_url, p.caption, p.status,
      p.report_count, p.created_at, p.removed_at, p.removal_reason,
      (select count(*) from public.feed_likes l where l.post_id = p.id) as like_count,
      (select count(*) from public.feed_comments c where c.post_id = p.id) as comment_count,
      (select count(*) from public.feed_media m where m.post_id = p.id) as media_count,
      coalesce((
        select jsonb_agg(
          jsonb_build_object('kind', m.kind, 'url', m.url, 'thumb_url', m.thumb_url, 'duration_ms', m.duration_ms)
          order by m.position
        )
        from public.feed_media m where m.post_id = p.id
      ), '[]'::jsonb) as media
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    where p.user_id = p_user_id
      and (p_status is null or p.status::text = p_status)
    order by p.created_at desc, p.id desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_user_posts(uuid, text, integer, integer) from public, anon;
grant execute on function public.admin_list_user_posts(uuid, text, integer, integer) to authenticated;

create or replace function public.admin_list_user_friendships(
  p_user_id uuid,
  p_status text default null,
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
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('friends.view');
  if p_user_id is null then
    raise exception 'user_not_found';
  end if;
  if p_status is not null and p_status not in ('pending', 'accepted', 'declined', 'cancelled', 'removed') then
    raise exception 'invalid_status';
  end if;

  select count(*)
  into v_total
  from public.friendships f
  where (f.requester_id = p_user_id or f.addressee_id = p_user_id)
    and (p_status is null or f.status::text = p_status);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      f.id,
      f.requester_id,
      rq.username as requester_username,
      rq.avatar_url as requester_avatar_url,
      f.addressee_id,
      ad.username as addressee_username,
      ad.avatar_url as addressee_avatar_url,
      f.status, f.created_at, f.responded_at, f.updated_at
    from public.friendships f
    join public.profiles rq on rq.id = f.requester_id
    join public.profiles ad on ad.id = f.addressee_id
    where (f.requester_id = p_user_id or f.addressee_id = p_user_id)
      and (p_status is null or f.status::text = p_status)
    order by f.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_user_friendships(uuid, text, integer, integer) from public, anon;
grant execute on function public.admin_list_user_friendships(uuid, text, integer, integer) to authenticated;
