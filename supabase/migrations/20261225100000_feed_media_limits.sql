-- Feed video sıkıştırma sonrası süre/boyut sınırları kaldırılır.
-- max_video_seconds 86400 (24 saat) üst sınırı, create_feed_post içindeki
-- max_video_seconds * 1000 ifadesinin integer taşmasını önlemek içindir.

alter table public.feed_settings
  alter column max_video_bytes set default 2147483647,
  alter column max_video_seconds set default 86400;

update public.feed_settings
   set max_video_bytes = 2147483647,
       max_video_seconds = 86400,
       updated_at = now()
 where id = 1;

create or replace function public.admin_update_feed_settings(
  p_enabled boolean,
  p_max_photos integer,
  p_max_image_bytes integer,
  p_max_video_bytes integer,
  p_max_video_seconds integer,
  p_max_caption_length integer,
  p_max_comment_length integer,
  p_preview_seconds integer,
  p_reason text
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
begin
  perform public.admin_require('feed.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if p_max_photos is null or p_max_photos not between 1 and 20 then
    raise exception 'invalid_limits';
  end if;
  if p_max_image_bytes is null or p_max_image_bytes not between 102400 and 20971520 then
    raise exception 'invalid_limits';
  end if;
  if p_max_video_bytes is null or p_max_video_bytes not between 1048576 and 2147483647 then
    raise exception 'invalid_limits';
  end if;
  if p_max_video_seconds is null or p_max_video_seconds not between 5 and 86400 then
    raise exception 'invalid_limits';
  end if;
  if p_max_caption_length is null or p_max_caption_length not between 10 and 4000 then
    raise exception 'invalid_limits';
  end if;
  if p_max_comment_length is null or p_max_comment_length not between 1 and 2000 then
    raise exception 'invalid_limits';
  end if;
  if p_preview_seconds is null or p_preview_seconds not between 1 and 10 then
    raise exception 'invalid_limits';
  end if;

  select to_jsonb(s) into v_before from public.feed_settings s where s.id = 1;

  update public.feed_settings
     set enabled = coalesce(p_enabled, true),
         max_photos = p_max_photos,
         max_image_bytes = p_max_image_bytes,
         max_video_bytes = p_max_video_bytes,
         max_video_seconds = p_max_video_seconds,
         max_caption_length = p_max_caption_length,
         max_comment_length = p_max_comment_length,
         preview_seconds = p_preview_seconds,
         updated_at = now(),
         updated_by = (select auth.uid())
   where id = 1;

  select to_jsonb(s) into v_after from public.feed_settings s where s.id = 1;

  perform public.admin_log(
    'feed.settings',
    'feed_settings',
    '1',
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_update_feed_settings(boolean, integer, integer, integer, integer, integer, integer, integer, text) from public, anon;
grant execute on function public.admin_update_feed_settings(boolean, integer, integer, integer, integer, integer, integer, integer, text) to authenticated;
