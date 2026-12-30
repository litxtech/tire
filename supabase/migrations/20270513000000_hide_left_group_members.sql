-- =============================================================================
-- 20270513000000_hide_left_group_members.sql
--
-- Gruptan ayrılan/yönetici tarafından çıkarılan hesaplar üye listesinde
-- "Ayrıldı" etiketiyle görünmeye devam ediyordu: `group_members` odadan
-- çıkmış satırları (left_at dolu) yöneticilere hâlâ döndürüyordu. Artık
-- hangi role sahip olursa olsun ayrılmış satırlar üye listesine hiç gelmez;
-- liste yalnız aktif üyeleri gösterir. Hedefli yasaklı (banned) satırlar
-- yöneticiye görünmeye devam eder (ban kaldırma akışı için gerekli).
-- Geri getirme / tekrar ekleme `group_search_users` + `group_add_members`
-- üzerinden çalışır ve bu değişiklikten etkilenmez.
--
-- Gövde CANLI `pg_get_functiondef` çıktısından üretildi (2026-12-29 doğrulandı);
-- tek fark aşağıdaki left_at koşuludur.
-- =============================================================================

begin;

CREATE OR REPLACE FUNCTION public.group_members(p_conversation_id uuid, p_q text DEFAULT NULL::text, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_rank integer;
  v_q text := nullif(btrim(coalesce(p_q, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 300));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'member');
  v_rank := public.messaging_role_rank(v_room ->> 'role');

  return (
    select jsonb_build_object(
      'conversation_id', p_conversation_id,
      'my_role', v_room ->> 'role',
      'total', (
        select count(*)::int from public.conversation_participants cp
        where cp.conversation_id = p_conversation_id
          and cp.left_at is null and cp.banned_at is null
      ),
      'members', coalesce((
        select jsonb_agg(jsonb_build_object(
          'user_id', cp.user_id,
          'role', cp.role,
          'notif_mode', cp.notif_mode,
          'mute_until', cp.mute_until,
          'muted', cp.muted,
          'joined_at', cp.joined_at,
          'left_at', cp.left_at,
          'banned_at', cp.banned_at,
          'is_me', cp.user_id = v_uid,
          'username', pr.username,
          'first_name', pr.first_name,
          'last_name', pr.last_name,
          'avatar_url', pr.avatar_url,
          'country_code', pr.country_code,
          'identity_verified', coalesce(pr.identity_verified, false),
          'online', (up.last_seen_at is not null
                     and up.last_seen_at > now() - interval '90 seconds'
                     and coalesce(pv.show_last_seen, true)),
          'last_seen_at', case when coalesce(pv.show_last_seen, true) then up.last_seen_at end
        ) order by (public.messaging_role_rank(cp.role)) desc, cp.joined_at asc)
        from public.conversation_participants cp
        left join public.profiles pr on pr.id = cp.user_id
        left join public.profiles_private pv on pv.user_id = cp.user_id
        left join public.user_presence up on up.user_id = cp.user_id
        where cp.conversation_id = p_conversation_id
          and (
            coalesce((v_room -> 'settings' ->> 'allow_member_list'), 'true') <> 'false'
            or cp.user_id = v_uid
            or v_rank >= 3
          )
          and cp.left_at is null
          and (cp.banned_at is null or v_rank >= 3)
          and (
            v_q is null
            or coalesce(pr.username, '') ilike '%' || v_q || '%'
            or btrim(concat_ws(' ', pr.first_name, pr.last_name)) ilike '%' || v_q || '%'
          )
        limit v_limit offset v_offset
      ), '[]'::jsonb)
    )
  );
end;
$function$;

revoke all on function public.group_members(uuid, text, integer, integer) from public, anon;
grant execute on function public.group_members(uuid, text, integer, integer) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270513000000', 'hide_left_group_members')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
