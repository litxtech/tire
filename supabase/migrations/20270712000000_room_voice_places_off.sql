-- Sesli sohbet yerleri: ana sayfa (Genel Sesli Sohbet) ve mesajlar / grup
-- sohbetleri için ayrı açma-kapama anahtarları.
--
--   * `chat.room_voice_home`   : Ana sayfadaki Genel Sesli Sohbet rayı + genel
--                                odanın sesli sohbet erişimi.
--   * `chat.room_voice_groups` : Mesajlar / grup sohbeti ekranındaki sesli
--                                sohbet şeridi + grup sesli sohbet odaları.
--   * `chat.room_voice`        : Ana şalter (mevcut anahtar; ikisini de kapatır).
--
-- Kayıt yoksa anahtar açık kabul edilir (feature_controls genel kuralı).
-- Bir yer kapatıldığında:
--   1) `room_voice_member_ok` o yerin odalarına girişi reddeder (join,
--      heartbeat, list, söz isteme, worker token kapısı `room_voice_can_join`).
--   2) `feature_controls` üzerindeki trigger, o yere ait aktif katılımcı
--      satırlarını siler; istemciler Realtime DELETE ile odadan düşer ve
--      açık salon oturumu istemci tarafında kendiliğinden kapanır.
--
-- `room_voice_global_id()` değişmez: istemci genel odayı tanımaya devam eder,
-- böylece kapatılan genel oda açık kalmış oturumlarda da doğru yeri bilir.

begin;

-- 1) Yer kapısı ---------------------------------------------------------------
create or replace function public.room_voice_place_enabled(p_place text)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select
    coalesce(
      (select fc.enabled from public.feature_controls fc where fc.feature_key = 'chat.room_voice'),
      true
    )
    and coalesce(
      (
        select fc.enabled
        from public.feature_controls fc
        where fc.feature_key = case
          when p_place = 'home' then 'chat.room_voice_home'
          else 'chat.room_voice_groups'
        end
      ),
      true
    );
$function$;

comment on function public.room_voice_place_enabled(text) is
  'Sesli sohbet yerinin (home = ana sayfa genel oda, groups = mesajlar/grup odaları) açık olup olmadığını feature_controls anahtarlarından okur.';

revoke all on function public.room_voice_place_enabled(text) from public, anon, authenticated;
grant execute on function public.room_voice_place_enabled(text) to service_role;

-- 2) Üyelik kapısı: yer kapalıysa o yerdeki tüm odalar kapalıdır --------------
-- Canlı tanım (20270620000000_global_voice_lounge.sql) korunarak yalnız yer
-- koşulu eklenir.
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
      and public.room_voice_place_enabled(
        case
          when coalesce(c.settings ->> 'system_room', '') = 'global_voice' then 'home'
          else 'groups'
        end
      )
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

revoke all on function public.room_voice_member_ok(uuid, uuid) from public, anon, authenticated;
grant execute on function public.room_voice_member_ok(uuid, uuid) to service_role;

-- 2b) Kalp atışı: yer kapalıysa eski sürümlerin de oturumu kapanabilsin diye
-- `room_kicked` döner (eski istemciler yalnız bu hatada salonu kapatıyor).
-- Canlı tanım (2027-01-01) korunur; yalnız yer kontrolü eklenir.
create or replace function public.room_voice_heartbeat(p_conversation_id uuid, p_muted boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_muted boolean := coalesce(p_muted, false);
  v_place text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select case
    when coalesce(c.settings ->> 'system_room', '') = 'global_voice' then 'home'
    else 'groups'
  end
  into v_place
  from public.conversations c
  where c.id = p_conversation_id
    and c.kind <> 'direct'
    and c.archived_at is null;

  if v_place is not null and not public.room_voice_place_enabled(v_place) then
    raise exception 'room_kicked' using errcode = '42501';
  end if;

  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  perform public.room_voice_prune(p_conversation_id);

  update public.room_voice_participants rv
     set last_seen_at = now(),
         muted = v_muted
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid;
  if not found then
    insert into public.room_voice_participants (conversation_id, user_id, muted, joined_at, last_seen_at)
    values (p_conversation_id, v_uid, v_muted, now(), now())
    on conflict (conversation_id, user_id) do update
      set muted = excluded.muted,
          last_seen_at = now();
  end if;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

-- 3) Yer kapatılınca aktif katılımcıları düşür ---------------------------------
create or replace function public.room_voice_place_cleanup()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if coalesce(new.enabled, true) then
    return new;
  end if;

  if new.feature_key = 'chat.room_voice' then
    delete from public.room_voice_participants;
  elsif new.feature_key = 'chat.room_voice_home' then
    delete from public.room_voice_participants rv
    using public.conversations c
    where c.id = rv.conversation_id
      and c.kind <> 'direct'
      and coalesce(c.settings ->> 'system_room', '') = 'global_voice';
  elsif new.feature_key = 'chat.room_voice_groups' then
    delete from public.room_voice_participants rv
    using public.conversations c
    where c.id = rv.conversation_id
      and c.kind <> 'direct'
      and coalesce(c.settings ->> 'system_room', '') <> 'global_voice';
  end if;

  return new;
end;
$function$;

revoke all on function public.room_voice_place_cleanup() from public, anon, authenticated;

drop trigger if exists room_voice_place_cleanup on public.feature_controls;
create trigger room_voice_place_cleanup
  after insert or update on public.feature_controls
  for each row
  execute function public.room_voice_place_cleanup();

-- 4) Başlangıç kayıtları (varsayılan açık) -------------------------------------
insert into public.feature_controls (feature_key, enabled)
values
  ('chat.room_voice_home', true),
  ('chat.room_voice_groups', true)
on conflict (feature_key) do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270712000000', 'room_voice_places_off')
on conflict (version) do update set name = excluded.name;

commit;
