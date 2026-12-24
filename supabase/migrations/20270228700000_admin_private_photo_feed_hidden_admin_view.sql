-- Özel Koleksiyon: gizli ilanları yöneticinin Keşfet akışında görünür tut.
--
-- 20270228690000_admin_private_photo_feed_hidden.sql ile eklenen feed_hidden
-- bayrağı ilanı HERKESİN (yönetici dâhil) akışından düşürüyordu; bu yüzden
-- "Akıştan gizle" kararı Keşfet sayfasından verilebiliyor ama geri açma
-- yalnızca Yönetici → Özel Fotoğraflar ekranından yapılabiliyordu.
--
-- Bu değişiklik private_photo_list_active içine tek bir yetki kontrolü ekler:
-- feed.moderate yetkisini taşıyan hesaplar gizli ilanları listesinde görmeye
-- devam eder ve her satıra feed_hidden bayrağı eklenir. Normal kullanıcılar
-- için görünürlük önceki davranışla birebir aynıdır (gizli satır dönmez) ve
-- bayrak onlarda her zaman false gelir; satıcının kendi yüklemesinde de true
-- olmaz, böylece gizleme bilgisi satıcıya sızmaz.
--
-- Yöneticiye görünen gizli satır yalnızca listeleme hakkıdır: private_photo_get
-- ve private_photo_purchase üzerindeki photo_not_found / not_available
-- korumaları yönetici için de geçerlidir; orijinal içerik admin_get_private_photo
-- ve /admin/private-photo ucu üzerinden denetim kaydıyla açılmaya devam eder.

create or replace function public.private_photo_list_active(p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  -- Tek seferlik yetki okuması: satır başına değil, istek başına bir sorgu.
  v_moderator boolean := public.admin_has_permission('feed.moderate');
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if public.feed_is_restricted(v_uid) then
    return jsonb_build_object('items', '[]'::jsonb, 'next_cursor', null);
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select ph.id, ph.created_at, ph.feed_hidden
    from public.private_photos ph
    join public.profiles pr on pr.id = ph.seller_id
    join public.profiles_private pp
      on pp.user_id = ph.seller_id and pp.status = 'active'
    where ph.status = 'active'
      -- Yönetici gizlemesi: satıcının kendi akışı ve moderatörün denetim
      -- görünümü hariç herkes için listeden düşer.
      and (ph.seller_id = v_uid or not ph.feed_hidden or v_moderator)
      and (p_cursor is null or (ph.created_at, ph.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, ph.seller_id)
    order by ph.created_at desc, ph.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at, feed_hidden from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.private_photo_item_json(page.id, v_uid)
          -- Bayrak yalnızca moderatörün yanıtında true olur; satıcının kendi
          -- yüklemesinde gizleme bilgisi taşınmaz (satıcıya bildirim gitmez).
          || jsonb_build_object('feed_hidden', page.feed_hidden and v_moderator)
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
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270228700000', 'admin_private_photo_feed_hidden_admin_view')
on conflict (version) do nothing;
