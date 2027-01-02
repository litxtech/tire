-- =============================================================================
-- 20270620000000_global_voice_lounge.sql
--
-- "Genel Sesli Sohbet": ana sayfadaki hikâye şeridinin altında herkese açık
-- tek bir sesli sohbet odası. Yeni bir ses altyapısı kurulmaz; mevcut oda
-- sesli sohbet yığını (room_voice_* RPC'leri, LiveKit worker'ı, istemci
-- lounge'ı) aynen kullanılır.
--
-- Yapılanlar
--   1) Gizli bir sistem odası (`conversations.settings.system_room =
--      'global_voice'`) tohumlanır. `conversation_participants` satırı
--      olmadığı için sohbet/grup listelerinde görünmez; istemci bu odanın
--      kimliğini `room_voice_global_id()` RPC'siyle alır.
--   2) `room_voice_member_ok` canlı tanımından üretilir; yalnız
--      `system_room = 'global_voice'` olan oda için katılımcı şartı kaldırılır.
--      Normal grup odaları ve yayıncı odası cinsiyet kapısı birebir korunur.
--   3) `room_voice_global_id()` eklenir (yalnız authenticated + service_role).
--      Böylece genel oda kimliği istemcide sabit tutulmaz.
-- =============================================================================

begin;

-- 1) Gizli genel sesli sohbet odası -----------------------------------------
insert into public.conversations (
  id, kind, title, created_by_admin, settings
)
values (
  '7b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e',
  'group',
  'Genel Sesli Sohbet',
  true,
  jsonb_build_object(
    'system_room', 'global_voice',
    'global_voice', true,
    'can_send', 'all',
    'allow_media', true
  )
)
on conflict (id) do update
set kind = excluded.kind,
    title = excluded.title,
    archived_at = null,
    settings = public.conversations.settings || excluded.settings;

-- 2) Sesli sohbet kapısı: genel oda herkese açık ----------------------------
create or replace function public.room_voice_member_ok(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select p_user_id is not null and exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and c.kind <> 'direct'
      and c.archived_at is null
      and (
        coalesce(c.settings ->> 'system_room', '') = 'global_voice'
        or (
          exists (
            select 1
            from public.conversation_participants cp
            where cp.conversation_id = c.id
              and cp.user_id = p_user_id
              and cp.left_at is null
              and cp.banned_at is null
              and cp.deleted_at is null
          )
          and (
            coalesce(c.settings ->> 'system_room', '') <> 'publishers'
            or not public.publishers_room_gender_blocked(p_user_id)
          )
        )
      )
  );
$function$;

-- 3) Genel oda kimliği ------------------------------------------------------
create or replace function public.room_voice_global_id()
returns uuid
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select c.id
  from public.conversations c
  where c.settings ->> 'system_room' = 'global_voice'
    and c.kind <> 'direct'
    and c.archived_at is null
  order by c.created_at asc
  limit 1;
$function$;

comment on function public.room_voice_global_id() is
  'Genel Sesli Sohbet odasının kimliği; gizli sistem odasını istemciye açar.';

revoke all on function public.room_voice_member_ok(uuid, uuid) from public, anon, authenticated;
grant execute on function public.room_voice_member_ok(uuid, uuid) to service_role;

revoke all on function public.room_voice_global_id() from public, anon;
grant execute on function public.room_voice_global_id() to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270620000000', 'global_voice_lounge')
on conflict (version) do update set name = excluded.name;

commit;
