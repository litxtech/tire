-- ===========================================================================
-- YORUMLARDA @ETİKETLEME BİLDİRİMİ
--
-- Gönderi yorumlarında geçen `@kullanici` etiketleri artık yorum sahibine ek
-- olarak etiketlenen aktif kullanıcılara da bildirim yazar. Metin ayrıştırma
-- istemciden bağımsız olarak sunucuda yapılır: `@` başta ya da kelime dışı
-- bir karakterden sonra gelmelidir; e-posta adresleri etiket sayılmaz.
-- Gönderi sahibine / yanıtlanan yorumun yazarına zaten yorum bildirimi
-- gittiği için aynı kişiye etiket bildirimi ikinci kez yazılmaz.
--
-- Canlı tanım `pg_get_functiondef` ile doğrulandı; yalnız etiket döngüsü
-- eklenmiş, mevcut bildirim davranışı korunmuştur.
-- ===========================================================================

begin;

create or replace function public.notifications_on_feed_comment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_owner uuid;
  v_parent_author uuid;
  v_preview text;
  v_media_kind text;
  v_body text := left(coalesce(new.body, ''), 140);
  v_token record;
  v_uname text;
  v_mentioned uuid;
  v_seen text[] := array[]::text[];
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

  -- Yorumdaki @kullanici etiketleri (e-posta adreslerindeki @ hariç).
  for v_token in
    select m[2] as username
    from regexp_matches(
      coalesce(new.body, ''),
      '(^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{3,20})',
      'g'
    ) as t(m)
  loop
    v_uname := lower(v_token.username);
    continue when v_uname = any(v_seen);
    v_seen := array_append(v_seen, v_uname);

    select pr.id into v_mentioned
    from public.profiles pr
    where lower(pr.username) = v_uname
    limit 1;

    if v_mentioned is not null
       and v_mentioned <> new.user_id
       and v_mentioned is distinct from v_owner
       and v_mentioned is distinct from v_parent_author
       and not public.feed_blocked(v_mentioned, new.user_id)
       and public.notifications_enabled(v_mentioned, 'comment') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
      )
      values (
        v_mentioned, 'comment', new.user_id, 'post', new.post_id,
        null, v_preview,
        jsonb_build_object(
          'post_id', new.post_id,
          'comment_id', new.id,
          'body', v_body,
          'mention', true,
          'media_kind', v_media_kind
        )
      );
    end if;
  end loop;

  return new;
end;
$function$;

revoke all on function public.notifications_on_feed_comment() from public, anon, authenticated;

select pg_notify('pgrst', 'reload schema');

commit;
