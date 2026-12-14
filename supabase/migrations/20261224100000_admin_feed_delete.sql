begin;

-- Admin panelinden gönderi silme: 'delete' eylemi gönderiyi kalıcı olarak
-- akıştan kaldırır (status = 'deleted'). Silme nedeni zorunludur ve denetim
-- kaydına yazılır. R2 nesnelerinin temizliği medya Worker'ının işidir.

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

commit;
