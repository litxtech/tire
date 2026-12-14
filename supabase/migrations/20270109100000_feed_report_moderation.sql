begin;

-- ---------------------------------------------------------------------------
-- Akış şikâyet moderasyonu
-- Şikâyet artık içeriği otomatik olarak gizlemez/incelemeye almaz. Kaldırma
-- kararı yalnızca yönetici panelinden verilir. Şikâyetçi kendi bildiriminin
-- durumunu görebilir (my_report) ve kaldırılan gönderiye yalnızca şikâyetçi
-- erişebilir; medya şikâyetçiye tekrar gösterilmez.
-- ---------------------------------------------------------------------------

create or replace function public.report_feed_content(
  p_content_type text,
  p_content_id uuid,
  p_reason public.report_reason,
  p_details text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_author uuid;
  v_post_id uuid;
  v_status public.feed_post_status;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_report_id uuid;
begin
  if p_content_type not in ('feed_post', 'feed_comment') then
    raise exception 'invalid_content_type';
  end if;

  if p_content_type = 'feed_post' then
    select user_id, status into v_author, v_status
    from public.feed_posts where id = p_content_id;
    v_post_id := p_content_id;
  else
    select c.user_id, p.status, c.post_id into v_author, v_status, v_post_id
    from public.feed_comments c
    join public.feed_posts p on p.id = c.post_id
    where c.id = p_content_id;
  end if;

  if v_author is null then
    raise exception 'content_not_found';
  end if;
  if v_status <> 'visible' then
    raise exception 'content_not_available';
  end if;
  if v_author = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if public.feed_blocked(v_uid, v_author) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id
  )
  values (v_uid, v_author, p_reason, v_details, p_content_type, p_content_id)
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  update public.feed_posts
     set report_count = report_count + 1
   where id = v_post_id;

  return jsonb_build_object('status', 'received', 'under_review', false);
end;
$$;

revoke all on function public.report_feed_content(text, uuid, public.report_reason, text) from public, anon;
grant execute on function public.report_feed_content(text, uuid, public.report_reason, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Akış payload'ı: şikâyetçinin kendi bildirimi + kaldırılan içerikte medya gizleme
-- (Canlı tanım: star_functions; view_count geri eklenir.)
-- ---------------------------------------------------------------------------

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
    'my_report', (
      select jsonb_build_object(
        'status', r.status,
        'reason', r.reason,
        'created_at', r.created_at,
        'resolution', r.resolution,
        'resolved_at', r.resolved_at
      )
      from public.reports r
      where r.reporter_id = p_viewer
        and r.content_type = 'feed_post'
        and r.content_id = p.id
      order by r.created_at desc
      limit 1
    ),
    'star_rating_count', coalesce(s.rating_count, 0),
    'star_average', s.average_rating,
    'star_weighted', s.weighted_score,
    'star_my_rating', (
      select r.rating
      from public.star_ratings r
      where r.post_id = p.id
        and r.user_id = p_viewer
        and r.status = 'valid'
      limit 1
    ),
    'media', case
      when p.status = 'removed' and p.user_id <> p_viewer then '[]'::jsonb
      else coalesce((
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
    end
  )
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.star_rating_stats s on s.post_id = p.id
  where p.id = p_post_id
    and not public.feed_blocked(p.user_id, p_viewer);
$$;

revoke all on function public.feed_post_json(uuid, uuid) from public, anon;
grant execute on function public.feed_post_json(uuid, uuid) to authenticated, service_role;

-- İncelemeye alınmış içerik sahibine ve onu şikâyet eden kullanıcıya görünür.
create or replace function public.feed_list(
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 24,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where (
        p.status = 'visible'
        or (
          p.status = 'under_review'
          and (
            (p_user_id = v_uid and p.user_id = v_uid)
            or exists (
              select 1 from public.reports r
              where r.reporter_id = v_uid
                and r.content_type = 'feed_post'
                and r.content_id = p.id
            )
          )
        )
      )
      and (p_user_id is null or p.user_id = p_user_id)
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, p.user_id)
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.feed_post_json(page.id, v_uid)
        order by page.created_at desc, page.id desc
      )
      from page
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$$;

revoke all on function public.feed_list(timestamptz, uuid, integer, uuid) from public, anon;
grant execute on function public.feed_list(timestamptz, uuid, integer, uuid) to authenticated, service_role;

-- Şikâyetçi, kaldırılan gönderiyi durumunu görebilmek için açabilir.
create or replace function public.feed_post_get(p_post_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_post public.feed_posts;
  v_json jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_post from public.feed_posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_post.status = 'deleted' then
    raise exception 'post_not_found';
  end if;
  if v_post.status in ('removed', 'under_review')
     and v_post.user_id <> v_uid
     and not exists (
       select 1 from public.reports r
       where r.reporter_id = v_uid
         and r.content_type = 'feed_post'
         and r.content_id = p_post_id
     ) then
    raise exception 'post_not_found';
  end if;
  if v_post.user_id <> v_uid and public.feed_blocked(v_uid, v_post.user_id) then
    raise exception 'post_not_found';
  end if;
  v_json := public.feed_post_json(p_post_id, v_uid);
  if v_json is null then
    raise exception 'post_not_found';
  end if;
  return v_json;
end;
$$;

revoke all on function public.feed_post_get(uuid) from public, anon;
grant execute on function public.feed_post_get(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yönetici şikâyet listesi/detayı: içerik önizlemesi
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_reports(
  p_status text default null,
  p_reason text default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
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
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('reports.view');

  select count(*)
  into v_total
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id
  join public.profiles tp on tp.id = r.reported_user_id
  where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
    and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
    and (v_search is null
         or r.id::text ilike '%' || v_search || '%'
         or rp.username ilike '%' || v_search || '%'
         or tp.username ilike '%' || v_search || '%')
    and (p_from is null or r.created_at >= p_from)
    and (p_to is null or r.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      r.id, r.status, r.reason, r.details, r.created_at, r.updated_at,
      r.reporter_id, rp.username as reporter_username,
      r.reported_user_id, tp.username as reported_username,
      r.admin_note, r.resolution, r.handled_by, r.resolved_at,
      r.content_type, r.content_id,
      case
        when r.content_type = 'feed_post' then (
          select fp.status::text from public.feed_posts fp where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          case
            when exists (select 1 from public.feed_comments fc where fc.id = r.content_id)
              then 'visible'
            else 'deleted'
          end
        )
      end as content_status,
      case
        when r.content_type = 'feed_post' then (
          select left(coalesce(fp.caption, ''), 140) from public.feed_posts fp where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          select left(fc.body, 140) from public.feed_comments fc where fc.id = r.content_id
        )
      end as content_preview,
      (select p.username from public.profiles p where p.id = r.handled_by) as handled_by_username
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    join public.profiles tp on tp.id = r.reported_user_id
    where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
      and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
      and (v_search is null
           or r.id::text ilike '%' || v_search || '%'
           or rp.username ilike '%' || v_search || '%'
           or tp.username ilike '%' || v_search || '%')
      and (p_from is null or r.created_at >= p_from)
      and (p_to is null or r.created_at <= p_to)
    order by r.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_reports(text, text, text, timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.admin_list_reports(text, text, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_get_report(p_report_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
begin
  perform public.admin_require('reports.view');

  select to_jsonb(t) into v_row
  from (
    select
      r.*,
      rp.username as reporter_username,
      tp.username as reported_username,
      rpp.country_code as reporter_country,
      tpp.country_code as reported_country,
      (select p.username from public.profiles p where p.id = r.handled_by) as handled_by_username,
      case
        when r.content_type = 'feed_post' then (
          select jsonb_build_object(
            'type', 'feed_post',
            'id', fp.id,
            'status', fp.status,
            'text', fp.caption,
            'username', author.username,
            'created_at', fp.created_at,
            'media', coalesce((
              select jsonb_agg(
                jsonb_build_object('kind', m.kind, 'url', m.url, 'thumb_url', m.thumb_url)
                order by m.position
              )
              from public.feed_media m where m.post_id = fp.id
            ), '[]'::jsonb)
          )
          from public.feed_posts fp
          join public.profiles author on author.id = fp.user_id
          where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          select jsonb_build_object(
            'type', 'feed_comment',
            'id', fc.id,
            'status', 'visible',
            'text', fc.body,
            'username', author.username,
            'created_at', fc.created_at,
            'post_id', fc.post_id,
            'media', '[]'::jsonb
          )
          from public.feed_comments fc
          join public.profiles author on author.id = fc.user_id
          where fc.id = r.content_id
        )
      end as content
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    join public.profiles tp on tp.id = r.reported_user_id
    left join public.profiles rpp on rpp.id = r.reporter_id
    left join public.profiles tpp on tpp.id = r.reported_user_id
    where r.id = p_report_id
  ) t;

  if v_row is null then
    raise exception 'report_not_found';
  end if;

  return v_row;
end;
$$;

revoke all on function public.admin_get_report(uuid) from public, anon;
grant execute on function public.admin_get_report(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Yönetici kararı: içeriği kaldır (tüm açık şikâyetleri sonuçlandır) veya
-- şikâyeti reddet (içerik yayında kalır).
-- ---------------------------------------------------------------------------

create or replace function public.admin_decide_feed_report(
  p_report_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_report public.reports;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_post public.feed_posts;
  v_content_status text;
begin
  perform public.admin_require('reports.manage');

  if p_decision not in ('remove', 'dismiss') then
    raise exception 'invalid_decision';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select * into v_report from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'report_not_found';
  end if;
  if v_report.content_type is null or v_report.content_id is null then
    raise exception 'not_content_report';
  end if;
  if v_report.status not in ('open', 'reviewing') then
    raise exception 'report_already_closed';
  end if;

  if p_decision = 'remove' then
    perform public.admin_require('feed.moderate');

    if v_report.content_type = 'feed_post' then
      select * into v_post
      from public.feed_posts where id = v_report.content_id for update;
      if not found then
        raise exception 'content_not_found';
      end if;
      if v_post.status = 'deleted' then
        raise exception 'post_deleted';
      end if;
      update public.feed_posts
         set status = 'removed',
             removed_at = now(),
             removed_by = (select auth.uid()),
             removal_reason = v_reason,
             updated_at = now()
       where id = v_post.id;
      v_content_status := 'removed';
    else
      delete from public.feed_comments where id = v_report.content_id;
      v_content_status := 'removed';
    end if;

    update public.reports
       set status = 'resolved',
           resolution = coalesce(resolution, 'İçerik kaldırıldı: ' || v_reason),
           handled_by = (select auth.uid()),
           resolved_at = coalesce(resolved_at, now())
     where content_type = v_report.content_type
       and content_id = v_report.content_id
       and status in ('open', 'reviewing');
  else
    update public.reports
       set status = 'dismissed',
           resolution = v_reason,
           handled_by = (select auth.uid()),
           resolved_at = now()
     where id = p_report_id;

    v_content_status := case
      when v_report.content_type = 'feed_post' then (
        select fp.status::text from public.feed_posts fp where fp.id = v_report.content_id
      )
      when exists (select 1 from public.feed_comments fc where fc.id = v_report.content_id) then 'visible'
      else 'deleted'
    end;
  end if;

  perform public.admin_log(
    case p_decision when 'remove' then 'feed.report.remove' else 'feed.report.dismiss' end,
    'reports',
    p_report_id::text,
    to_jsonb(v_report),
    jsonb_build_object(
      'decision', p_decision,
      'content_type', v_report.content_type,
      'content_id', v_report.content_id,
      'content_status', v_content_status
    ),
    v_reason
  );

  return jsonb_build_object(
    'report_id', p_report_id,
    'decision', p_decision,
    'content_type', v_report.content_type,
    'content_id', v_report.content_id,
    'content_status', v_content_status
  );
end;
$$;

revoke all on function public.admin_decide_feed_report(uuid, text, text) from public, anon;
grant execute on function public.admin_decide_feed_report(uuid, text, text) to authenticated;

-- Akış sayfasından kaldırma/silme yapılırsa açık şikâyetler de sonuçlanır.
create or replace function public.admin_set_feed_post_status(
  p_post_id uuid,
  p_action text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_new public.feed_post_status;
  v_current public.feed_post_status;
begin
  perform public.admin_require('feed.moderate');
  if p_action not in ('remove', 'restore', 'review', 'delete') then
    raise exception 'invalid_action';
  end if;
  if p_action in ('remove', 'delete') and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'reason_required';
  end if;

  select to_jsonb(p), p.status into v_before, v_current
  from public.feed_posts p where p.id = p_post_id;
  if v_before is null then
    raise exception 'post_not_found';
  end if;
  if v_current = 'deleted' then
    raise exception 'post_deleted';
  end if;

  v_new := case p_action
    when 'remove' then 'removed'
    when 'restore' then 'visible'
    when 'delete' then 'deleted'
    else 'under_review'
  end;

  update public.feed_posts
     set status = v_new,
         removed_at = case when v_new in ('removed', 'deleted') then now() else null end,
         removed_by = case when v_new in ('removed', 'deleted') then (select auth.uid()) else null end,
         removal_reason = case when v_new in ('removed', 'deleted') then v_reason else null end,
         updated_at = now()
   where id = p_post_id;

  if v_new in ('removed', 'deleted') then
    update public.reports
       set status = 'resolved',
           resolution = coalesce(resolution, 'İçerik kaldırıldı: ' || v_reason),
           handled_by = (select auth.uid()),
           resolved_at = coalesce(resolved_at, now())
     where content_type = 'feed_post'
       and content_id = p_post_id
       and status in ('open', 'reviewing');
  end if;

  select to_jsonb(p) into v_after from public.feed_posts p where p.id = p_post_id;

  perform public.admin_log(
    'feed.post.' || p_action,
    'feed_posts',
    p_post_id::text,
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_feed_post_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_feed_post_status(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Geçmiş otomatik gizlemeleri geri al
-- Metin filtresiyle incelemeye alınmış (child safety vb.) gönderiler korunur;
-- yalnızca şikâyet nedeniyle otomatik gizlenmiş ve hiçbir yöneticinin
-- "review" kararı bulunmayan gönderiler yeniden yayına alınır.
-- ---------------------------------------------------------------------------

update public.feed_posts p
   set status = 'visible',
       updated_at = now()
 where p.status = 'under_review'
   and not public.feed_text_flag(coalesce(p.caption, ''))
   and exists (
     select 1 from public.reports r
     where r.content_type = 'feed_post' and r.content_id = p.id
   )
   and not exists (
     select 1 from public.admin_audit_log l
     where l.entity = 'feed_posts'
       and l.entity_id = p.id::text
       and l.action = 'feed.post.review'
   );

commit;
