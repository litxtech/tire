-- =============================================================================
-- "Sigo Yayıncılar" — sohbet içinden erkek yetkili (moderatör) ekleme
-- =============================================================================
-- Amaç: Oda yöneticisi/patronu, sohbetin "Üye ekle" ekranında rol olarak
-- "Moderatör" seçip bir erkek hesabı gruba alabilir. Cinsiyet kuralı normal
-- üyeler (rol 'member' / 'guest', davet kodu, katılma isteği, otomatik senkron)
-- için aynen sürer; yalnızca açıkça 'admin' rolüyle elle eklenen erkek hesap
-- muaf olur. Hesap odaya etkin admin olarak yazıldığı anda
-- `publishers_room_gender_blocked` onu muaf tutar; okuyabilir, yazabilir,
-- moderasyon yetkilerini kullanabilir.
--
-- Yönetici panelindeki `admin_publishers_room_add_moderator` akışı ayrıca
-- çalışmaya devam eder; bu migration sohbet içi `group_add_members` yolunu
-- aynı kuralla tamamlar. Paylaşılan fonksiyon gövdesi canlı tanımdan
-- (pg_get_functiondef) birebir alınıp yalnızca bu dal eklenmiştir.
-- =============================================================================

begin;

create or replace function public.group_add_members(
  p_conversation_id uuid,
  p_user_ids uuid[],
  p_role text default 'member'
)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_agency uuid;
  v_free boolean;
  v_target uuid;
  v_state text;
  v_out jsonb := '[]'::jsonb;
  v_role text := case when p_role in ('admin', 'member', 'guest') then p_role else 'member' end;
  v_notif text := case when public.messaging_room_is_personal(p_conversation_id) then 'all' else 'mentions' end;
  v_system_room text;
  v_row public.conversation_participants;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if (v_room ->> 'archived') = 'true' then
    raise exception 'room_closed' using errcode = '42501';
  end if;

  v_system_room := coalesce(v_room -> 'settings' ->> 'system_room', '');
  v_agency := (v_room ->> 'agency_id')::uuid;
  v_free := v_agency is null
    or public.messaging_role_rank(v_room ->> 'role') >= 4
    or public.admin_has_permission(v_uid, 'agencies.manage');

  foreach v_target in array coalesce(p_user_ids, '{}'::uuid[])
  loop
    if v_target is null then
      continue;
    end if;
    if exists (
      select 1 from public.profiles_private pp
      where pp.user_id = v_target and pp.status <> 'active'
    ) then
      v_out := v_out || jsonb_build_object('user_id', v_target, 'state', 'unavailable');
      continue;
    end if;

    if not v_free and not exists (
      select 1 from public.agency_members am
      where am.agency_id = v_agency and am.user_id = v_target and am.status = 'active'
      union all
      select 1 from public.agency_creator_memberships acm
      where acm.agency_id = v_agency and acm.creator_user_id = v_target
        and acm.creator_status = 'active'
    ) then
      v_out := v_out || jsonb_build_object('user_id', v_target, 'state', 'not_affiliated');
      continue;
    end if;

    if v_system_room = 'publishers'
       and v_role = 'admin'
       and public.publishers_room_gender_blocked(v_target) then
      -- Erkek hesap "Sigo Yayıncılar"a yalnız yetkili/moderatör olarak girer.
      select * into v_row
      from public.conversation_participants
      where conversation_id = p_conversation_id and user_id = v_target;

      if found then
        if v_row.banned_at is not null then
          v_state := 'banned';
        elsif public.messaging_role_rank(v_row.role) >= 4 then
          v_state := 'existing';
        elsif v_row.left_at is not null then
          update public.conversation_participants
          set left_at = null,
              deleted_at = null,
              role = 'admin',
              notif_mode = v_notif,
              joined_via = 'manual',
              pinned = true
          where conversation_id = p_conversation_id and user_id = v_target;
          v_state := 'revived';
        elsif public.messaging_role_rank(v_row.role) < 3 or v_row.deleted_at is not null then
          update public.conversation_participants
          set left_at = null,
              deleted_at = null,
              role = 'admin',
              notif_mode = v_notif,
              joined_via = 'manual',
              pinned = true
          where conversation_id = p_conversation_id and user_id = v_target;
          v_state := case when v_row.deleted_at is not null then 'revived' else 'promoted' end;
        else
          v_state := 'existing';
        end if;
      elsif (v_room ->> 'overflow') = 'true' then
        perform public.messaging_room_audit(
          p_conversation_id, null, 'overflow', v_target, null, null,
          jsonb_build_object('member_limit', v_room ->> 'member_limit', 'via', 'manual')
        );
        v_state := 'overflow';
      else
        insert into public.conversation_participants
          (conversation_id, user_id, role, notif_mode, joined_via, pinned)
        values
          (p_conversation_id, v_target, 'admin',
           case when v_notif in ('all', 'mentions', 'mute') then v_notif else 'all' end,
           'manual', true)
        on conflict (conversation_id, user_id) do nothing;
        v_state := case when found then 'added' else 'existing' end;
      end if;
    else
      v_state := public.messaging_room_add(p_conversation_id, v_target, v_role, v_notif, 'manual');
    end if;

    v_out := v_out || jsonb_build_object('user_id', v_target, 'state', v_state);

    if v_state in ('added', 'revived') then
      perform public.messaging_room_system(
        p_conversation_id, v_uid,
        coalesce(
          (select nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '') || ' '
           from public.profiles pr where pr.id = v_target),
          (select '@' || pr.username || ' ' from public.profiles pr where pr.id = v_target),
          ''
        ) || case
          when (select coalesce(pp.language = 'tr', true) from public.profiles_private pp where pp.user_id = v_target)
            then 'odaya katıldı.'
          else 'joined the room.'
        end
      );
    end if;
  end loop;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'add_members', null, null, null,
    jsonb_build_object('user_ids', to_jsonb(coalesce(p_user_ids, '{}'::uuid[])), 'role', v_role));

  return jsonb_build_object('ok', true, 'conversation_id', p_conversation_id, 'result', v_out);
end;
$function$;

revoke all on function public.group_add_members(uuid, uuid[], text) from public, anon;
grant execute on function public.group_add_members(uuid, uuid[], text) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270727000000', 'publishers_room_male_moderator_chat')
on conflict (version) do update set name = excluded.name;

commit;
