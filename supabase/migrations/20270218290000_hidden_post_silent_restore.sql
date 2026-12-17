-- Herkesten gizlenen (removed) gönderi:
-- * Sahibi için sessizce erişilemezdir; yalnızca şikâyet eden kullanıcı kendi
--   şikâyet sonucunu görebilir. Böylece gizleme kullanıcıya "içerik kaldırıldı"
--   mesajı göstermez ve bildirim üretmez.
-- * Profil kartına kopyalanmış akış medyaları da gizlenen gönderilerle birlikte
--   listeden düşer; gönderi geri yüklendiğinde yeniden görünür.
-- Yönetici gizleme/geri yükleme RPC'si (admin_set_feed_post_status) değişmez;
-- zaten yalnızca admin_audit_log kaydı yazar, notifications/push_queue yazmaz.

begin;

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
  if v_post.archived_at is not null and v_post.user_id <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_post.status = 'removed'
     and not exists (
       select 1 from public.reports r
       where r.reporter_id = v_uid
         and r.content_type = 'feed_post'
         and r.content_id = p_post_id
     ) then
    raise exception 'post_not_found';
  end if;
  if v_post.status = 'under_review'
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

create or replace function public.profile_card_media_items(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'kind', m.kind,
        'source', m.source,
        'feed_media_id', m.feed_media_id,
        'url', m.url,
        'thumb_url', m.thumb_url,
        'width', m.width,
        'height', m.height,
        'duration_ms', m.duration_ms,
        'position', m.position
      )
      order by m.position, m.created_at, m.id
    ),
    '[]'::jsonb
  )
  from public.profile_card_media m
  left join public.feed_media fm on fm.id = m.feed_media_id
  left join public.feed_posts fp on fp.id = fm.post_id
  where m.user_id = p_uid
    and (
      m.source <> 'feed'
      or fp.status = 'visible'
    );
$$;

revoke all on function public.profile_card_media_items(uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
