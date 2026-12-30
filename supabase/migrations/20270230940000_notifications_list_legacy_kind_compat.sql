-- =============================================================================
-- 20270230940000_notifications_list_legacy_kind_compat.sql
--
-- Eski mobil yapılarda "Bildirimler" ekranının çökmesini düzeltir.
--
-- Eski iOS/Android yapıları (iOS build 2/4/7 ve karşılık gelen Android
-- sürümleri) satırdaki ikon kimliğini `BADGES[entry.kind].icon` şeklinde
-- koşulsuz okuyor. Sunucu sonradan yeni türler üretti
-- (`new_story`, `story_like`, `story_reply`, `live_start`, `auto_match`,
-- `reservation`); bu türlerden biri listenin ilk sayfasına girdiğinde eski
-- istemcide `BADGES[kind]` undefined oluyor ve bildirim ekranı açılırken
-- uygulama kapanıyordu.
--
-- Çözüm: `notifications_list` her istemcinin anladığı eski tür kümesini
-- `kind` alanında döndürür; bilinmeyen yeni türler eski istemciler için
-- güvenli `system` olarak eşlenir. Gerçek tür yeni istemciler için
-- `kind_v2` alanında korunur (`deep_link_v2` ile aynı desen). Böylece eski
-- istemciler çökmeden listelemeye devam eder; yeni istemci `api.ts` içinde
-- `kind_v2 ?? kind` okuyarak özel ikon/davranışları korur.
--
-- Okunmamış sayımı, filtreler ve veri alanları değişmez.
-- =============================================================================

begin;

create or replace function public.notifications_list(p_limit integer default 40, p_before timestamp with time zone default null::timestamp with time zone)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_profile_views_enabled boolean;
  v_tasks_enabled boolean;
  v_items jsonb;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(fc.enabled, true)
  into v_profile_views_enabled
  from (select 1) one
  left join public.feature_controls fc
    on fc.feature_key = 'notifications.profile_views';

  v_tasks_enabled := public.feature_enabled('tasks.screen');

  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb)
  into v_items
  from (
    select n.created_at, jsonb_build_object(
      'id', n.id,
      'kind', case
        when n.kind in (
          'like', 'comment', 'friend_request', 'friend_accept', 'profile_view',
          'message', 'missed_call', 'task', 'gift', 'private_photo_sale',
          'finance', 'system'
        ) then n.kind
        else 'system'
      end,
      'kind_v2', n.kind,
      'created_at', n.created_at,
      'read_at', n.read_at,
      'group_key', n.group_key,
      'preview_url', n.preview_url,
      'actor_id', n.actor_id,
      'actor_username', pr.username,
      'actor_first_name', pr.first_name,
      'actor_last_name', pr.last_name,
      'actor_avatar_url', pr.avatar_url,
      'data', n.data
    ) as item
    from public.notifications n
    left join public.profiles pr on pr.id = n.actor_id
    where n.user_id = v_uid
      and (p_before is null or n.created_at < p_before)
      and (v_profile_views_enabled or n.kind <> 'profile_view')
      and (v_tasks_enabled or not (n.kind = 'task' and n.entity_type = 'task'))
    order by n.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100))
  ) s;

  select count(*)::int into v_unread
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and (v_profile_views_enabled or n.kind <> 'profile_view')
    and (v_tasks_enabled or not (n.kind = 'task' and n.entity_type = 'task'));

  return jsonb_build_object('items', v_items, 'unread', v_unread);
end;
$function$;

-- Canlıdaki ACL izi korunur (postgres/authenticated/service_role; anon yok).
revoke all on function public.notifications_list(integer, timestamp with time zone) from public, anon;
grant execute on function public.notifications_list(integer, timestamp with time zone) to authenticated, service_role;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230940000', 'notifications_list_legacy_kind_compat')
on conflict (version) do nothing;

commit;
