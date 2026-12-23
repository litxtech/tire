-- Güvenli (kısıtlı) hesap görünürlüğü varsayılan olarak açık hale getirilir.
-- Önceden review_safe varsayılanı false idi; bu yüzden x@litxtech.com gibi güvenli
-- hesapların akışı tamamen boş görünüyordu. Artık:
--   * review_safe = true (varsayılan): pencere güvenli hesapta normal görünür.
--   * review_safe = false: yalnızca o pencere güvenli hesaptan gizlenir
--     (admin_set_feed_post_review_safe ile işaretlenir).
--   * feed_hidden = true: pencere ana akıştan (herkes için) gizlenir; profilde kalır.
-- Özel fotoğraf koleksiyonu güvenli hesaplara kapalı kalmaya devam eder.

begin;

alter table public.feed_posts alter column review_safe set default true;

update public.feed_posts
   set review_safe = true
 where review_safe = false;

comment on column public.feed_posts.review_safe is
  'Güvenli (kısıtlı) hesaplarda görünürlük. Varsayılan true: güvenli hesap pencereyi akışta görür. false: yalnızca bu pencere güvenli hesaptan gizlenir.';

comment on table public.feed_safe_viewers is
  'Kısıtlı (güvenli) görünen hesaplar. Bu hesaplarda review_safe = false olan pencereler akıştan ve gönderi ekranından gizlenir; özel fotoğraf koleksiyonu kapalıdır.';

-- Canlı tanımdan (feed_hidden filtreleri korunarak) güvenli hesap kontrolü geri eklenir.
CREATE OR REPLACE FUNCTION public.feed_post_get(p_post_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  if public.feed_is_restricted(v_uid)
     and not v_post.review_safe
     and v_post.user_id <> v_uid then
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
$function$;

revoke all on function public.feed_post_get(uuid) from public, anon;
grant execute on function public.feed_post_get(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
