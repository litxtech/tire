begin;

-- ---------------------------------------------------------------------------
-- Ajans odası sohbet başlığı (2026-12-27)
--
-- Ajans odasında üst başlıkta oda başlığı ("... Odası") yerine ajans sahibi
-- kişinin adı ve kendi profil fotoğrafı gösterilecek; oda başlığı alt bilgi
-- satırına iner. İstemci bunun için ajans kaydındaki `owner_user_id`
-- profilinin herkese açık alanlarını tek yanıttan okur.
--
-- `group_info` yanıtına yalnızca EK alan girer:
--   * `agency_owner`: ajansın sahibi kişinin profili (id, username,
--     first_name, last_name, avatar_url). Ajans odası değilse ya da sahip
--     profili yoksa null döner. Mevcut tüm alanlar ve yetki kapısı aynen
--     korunur; başka hiçbir akış değişmez.
-- ---------------------------------------------------------------------------

create or replace function public.group_info(p_conversation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Odalar açık dizin değildir: politikayı yalnız üyeler görür (§11.4).
  -- messaging_room_of katılımcı olmayan için de politika üretir (davet akışı
  -- odayı görür), bu yüzden ayrıca `role` denetlenir.
  v_room := public.messaging_room_of(p_conversation_id, v_uid);
  if v_room is null or (v_room ->> 'role') is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'room', v_room,
    'agency', (
      select jsonb_build_object(
        'id', a.id,
        'name', a.name,
        'slug', a.slug,
        'logo_url', a.logo_url,
        'cover_url', a.cover_url,
        'username', ai.username,
        'status', a.status::text,
        'verification_status', a.verification_status::text
      )
      from public.agencies a
      left join public.profiles ai on ai.id = a.agency_user_id
      where a.id = (select c.agency_id from public.conversations c where c.id = p_conversation_id)
    ),
    -- Ajans sahibi kişi: yalnız ajans odasında dolu döner.
    'agency_owner', (
      select jsonb_build_object(
        'id', pr.id,
        'username', pr.username,
        'first_name', pr.first_name,
        'last_name', pr.last_name,
        'avatar_url', pr.avatar_url
      )
      from public.agencies a
      join public.profiles pr on pr.id = a.owner_user_id
      where a.id = (select c.agency_id from public.conversations c where c.id = p_conversation_id)
    ),
    'owner', (
      select jsonb_build_object('id', pr.id, 'username', pr.username,
                               'first_name', pr.first_name, 'last_name', pr.last_name,
                               'avatar_url', pr.avatar_url)
      from public.conversations c
      left join public.profiles pr on pr.id = c.owner_user_id
      where c.id = p_conversation_id
    ),
    'pins', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'message_id', cp.message_id,
               'pinned_at', cp.pinned_at,
               'pinned_by', cp.pinned_by
             ) order by cp.pinned_at desc), '[]'::jsonb)
      from public.conversation_pins cp
      join public.messages m on m.id = cp.message_id and m.deleted_at is null
      where cp.conversation_id = p_conversation_id
    ),
    'admins', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'user_id', cp.user_id, 'role', cp.role, 'username', pr.username,
               'first_name', pr.first_name, 'last_name', pr.last_name, 'avatar_url', pr.avatar_url
             ) order by (cp.role = 'owner') desc, cp.joined_at), '[]'::jsonb)
      from public.conversation_participants cp
      left join public.profiles pr on pr.id = cp.user_id
      where cp.conversation_id = p_conversation_id
        and cp.role in ('owner', 'admin')
        and cp.left_at is null and cp.banned_at is null
    ),
    'my_unread', (
      select count(*)::int
      from public.messages m
      where m.conversation_id = p_conversation_id
        and m.sender_id <> v_uid
        and m.deleted_at is null
        and m.created_at > coalesce((select cp.last_read_at from public.conversation_participants cp
                                     where cp.conversation_id = p_conversation_id
                                       and cp.user_id = v_uid), 'epoch'::timestamptz)
    ),
    -- Katılma isteği sayacı yöneticiye aittir; üyeye sızdırılmaz.
    'join_requests', case
      when public.messaging_role_rank(v_room ->> 'role') >= 3 then (
        select count(*)::int
        from public.group_join_requests r
        where r.conversation_id = p_conversation_id and r.status = 'pending'
      )
      else null
    end
  );
end;
$function$;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230800000', 'agency_room_owner_header')
on conflict (version) do nothing;

commit;
