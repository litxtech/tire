-- ===========================================================================
-- SESLİ SOHBET: YÖNETİCİ MODERASYONU (SUSTUR / ODADAN AT / BANLA)
--
-- İstek (2027-01-01): Yönetici hesapları, yönetim paneline girmeden sesli
-- sohbette bir katılımcıya basılı tutarak hesabı banlayabilmeli, sessize
-- alabilmeli ve odadan atabilmeli.
--
-- Tasarım:
--   * `room_voice_moderation` (yeni tablo): oda + kullanıcı başına kalıcı
--     moderasyon durumu. `muted_by_admin` kullanıcı odadan çıkıp yeniden
--     girse bile korunur; `kicked_until` odadan atılan kullanıcının ne zamana
--     kadar geri giremeyeceğini tutar (varsayılan 10 dakika; kalıcı engel için
--     hesap banı kullanılır).
--   * `room_voice_participants.muted_by_admin` (yeni sütun): payload ve
--     Realtime istemcileri susturma durumunu görebilsin diye moderasyon
--     tablosundaki susturma durumunun yansıması. İstemci bu sütunu yazamaz.
--   * `admin_room_voice_moderate`: `users.manage` izniyle çağrılan yönetici
--     RPC'si. `mute`, `unmute`, `kick`, `ban` eylemlerini destekler; her işlem
--     `admin_log` denetim kaydına yazılır. `ban` eylemi mevcut
--     `admin_ban_user`ı çağırır (oturumları iptal eder, kullanıcıya bildirim
--     gönderir, ban avatarını uygular) ve kişiyi sesli sohbet satırından
--     anında siler.
--   * `room_voice_request_floor` / `room_voice_join` / `room_voice_heartbeat`:
--     yönetici tarafından susturulan kullanıcı söz isteyemez (`room_muted`),
--     odadan atılan kullanıcının kalp atışı/katılımı reddedilir
--     (`room_kicked`). Süreli susturma kullanıcı istemcisinin kalp atışıyla
--     (p_muted) ezilemez; söz/sıra/konuşma bayrakları da sunucuda temizlenir.
--   * `room_voice_promote`: sıradaki ilk kişiyi seçerken yönetici tarafından
--     susturulmuş kişileri atlar.
--   * `room_voice_can_join` (Worker token kapısı): odadan atılmış (süresi
--     dolmamış) kullanıcıya token vermez.
--
-- Canlı tanımlar okunarak yazıldı (2027-01-01): room_voice_payload,
-- room_voice_join, room_voice_heartbeat, room_voice_request_floor,
-- room_voice_set_speaking, room_voice_promote, room_voice_can_join,
-- admin_ban_user, admin_has_permission, admin_require.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Moderasyon durumu tablosu + katılımcı yansıma sütunu
-- ---------------------------------------------------------------------------
create table if not exists public.room_voice_moderation (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  muted_by_admin boolean not null default false,
  muted_by uuid references auth.users (id) on delete set null,
  muted_at timestamptz,
  kicked_until timestamptz,
  kicked_by uuid references auth.users (id) on delete set null,
  kicked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists room_voice_moderation_kicked_idx
  on public.room_voice_moderation (conversation_id, kicked_until)
  where kicked_until is not null;

alter table public.room_voice_moderation enable row level security;
revoke all on public.room_voice_moderation from public, anon, authenticated;
grant all on public.room_voice_moderation to service_role;

alter table public.room_voice_participants
  add column if not exists muted_by_admin boolean not null default false;

comment on column public.room_voice_participants.muted_by_admin is
  'Yönetici tarafından susturuldu mu? Yalnız sunucu RPC''leri yazar; istemci yazamaz.';

-- ---------------------------------------------------------------------------
-- 2) Payload: muted_by_admin + etkin susturma/söz alanları
-- ---------------------------------------------------------------------------
create or replace function public.room_voice_payload(p_conversation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'conversation_id', p_conversation_id,
    'viewer', (
      select jsonb_build_object(
        'user_id', vp.id,
        'username', vp.username,
        'first_name', vp.first_name,
        'last_name', vp.last_name,
        'avatar_url', vp.avatar_url
      )
      from public.profiles vp
      where vp.id = (select auth.uid())
    ),
    'participants', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', merged.user_id,
          'username', pr.username,
          'first_name', pr.first_name,
          'last_name', pr.last_name,
          'avatar_url', pr.avatar_url,
          'muted', (merged.muted or merged.muted_by_admin),
          'muted_by_admin', merged.muted_by_admin,
          'is_sample', merged.is_sample,
          'is_me', merged.user_id = (select auth.uid()),
          'joined_at', merged.joined_at,
          'speaking', (merged.speaking and not merged.muted_by_admin),
          'on_floor', (merged.on_floor and not merged.muted_by_admin),
          'queued_at', case
            when merged.muted_by_admin or merged.on_floor then null::timestamptz
            else merged.queued_at
          end
        )
        order by
          (merged.on_floor and not merged.muted_by_admin) desc,
          (merged.speaking and not merged.muted_by_admin) desc,
          (merged.user_id = (select auth.uid())) desc,
          merged.is_sample asc,
          merged.joined_at asc
      )
      from (
        select
          rv.user_id,
          rv.muted,
          rv.muted_by_admin,
          false as is_sample,
          rv.joined_at,
          rv.speaking,
          rv.on_floor,
          case when rv.on_floor then null::timestamptz else rv.queued_at end as queued_at
        from public.room_voice_participants rv
        where rv.conversation_id = p_conversation_id
        union all
        select
          s.user_id,
          s.muted,
          false as muted_by_admin,
          true as is_sample,
          s.joined_at,
          false as speaking,
          false as on_floor,
          null::timestamptz as queued_at
        from public.room_voice_samples s
        where s.conversation_id = p_conversation_id
          and exists (
            select 1
            from public.conversation_participants cp
            where cp.conversation_id = p_conversation_id
              and cp.user_id = s.user_id
              and cp.left_at is null
              and cp.banned_at is null
              and cp.deleted_at is null
          )
          and not exists (
            select 1
            from public.room_voice_participants rv2
            where rv2.conversation_id = p_conversation_id
              and rv2.user_id = s.user_id
          )
      ) merged
      left join public.profiles pr on pr.id = merged.user_id
    ), '[]'::jsonb)
  );
$function$;

-- ---------------------------------------------------------------------------
-- 3) Söz sırası yardımcıları
-- ---------------------------------------------------------------------------
create or replace function public.room_voice_promote(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_next uuid;
begin
  if exists (
    select 1
    from public.room_voice_participants rv
    where rv.conversation_id = p_conversation_id
      and rv.on_floor
  ) then
    return;
  end if;

  select rv.user_id into v_next
  from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.queued_at is not null
    and not rv.muted_by_admin
  order by rv.queued_at asc, rv.joined_at asc, rv.user_id asc
  limit 1;

  if v_next is not null then
    update public.room_voice_participants rv
       set on_floor = true,
           queued_at = null,
           muted = false,
           speaking = false,
           last_seen_at = now()
     where rv.conversation_id = p_conversation_id
       and rv.user_id = v_next;
  end if;
end;
$function$;

-- Worker token kapısı: süresi dolmamış odadan atılma varsa token verilmez.
create or replace function public.room_voice_can_join(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select public.room_voice_member_ok(p_conversation_id, (select auth.uid()))
    and not exists (
      select 1
      from public.room_voice_moderation m
      where m.conversation_id = p_conversation_id
        and m.user_id = (select auth.uid())
        and m.kicked_until > now()
    );
$function$;

-- ---------------------------------------------------------------------------
-- 4) İstemci RPC'leri: moderasyon kapıları
-- ---------------------------------------------------------------------------
create or replace function public.room_voice_join(p_conversation_id uuid, p_muted boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_muted boolean := coalesce(p_muted, false);
  v_active integer;
  v_admin_muted boolean := false;
  v_kicked boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  select
    coalesce(bool_or(m.muted_by_admin), false),
    coalesce(bool_or(m.kicked_until > now()), false)
  into v_admin_muted, v_kicked
  from public.room_voice_moderation m
  where m.conversation_id = p_conversation_id
    and m.user_id = v_uid;

  if v_kicked then
    raise exception 'room_kicked' using errcode = '42501';
  end if;
  if v_admin_muted then
    v_muted := true;
  end if;

  perform public.room_voice_prune(p_conversation_id);

  select count(*)::int into v_active
  from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.user_id <> v_uid;
  if v_active >= 40 then
    raise exception 'room_full' using errcode = '54000';
  end if;

  insert into public.room_voice_participants (
    conversation_id, user_id, muted, muted_by_admin, joined_at, last_seen_at
  )
  values (p_conversation_id, v_uid, v_muted, v_admin_muted, now(), now())
  on conflict (conversation_id, user_id) do update
    set muted = excluded.muted,
        muted_by_admin = excluded.muted_by_admin,
        last_seen_at = now(),
        speaking = false,
        on_floor = case
          when excluded.muted_by_admin then false
          else public.room_voice_participants.on_floor
        end,
        queued_at = case
          when excluded.muted_by_admin then null
          else public.room_voice_participants.queued_at
        end;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

create or replace function public.room_voice_heartbeat(p_conversation_id uuid, p_muted boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_muted boolean := coalesce(p_muted, false);
  v_admin_muted boolean := false;
  v_kicked boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  select
    coalesce(bool_or(m.muted_by_admin), false),
    coalesce(bool_or(m.kicked_until > now()), false)
  into v_admin_muted, v_kicked
  from public.room_voice_moderation m
  where m.conversation_id = p_conversation_id
    and m.user_id = v_uid;

  if v_kicked then
    raise exception 'room_kicked' using errcode = '42501';
  end if;
  if v_admin_muted then
    v_muted := true;
  end if;

  perform public.room_voice_prune(p_conversation_id);

  update public.room_voice_participants rv
     set last_seen_at = now(),
         muted = v_muted,
         muted_by_admin = v_admin_muted,
         on_floor = case when v_admin_muted then false else rv.on_floor end,
         queued_at = case when v_admin_muted then null else rv.queued_at end,
         speaking = case when v_admin_muted then false else rv.speaking end
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid;
  if not found then
    insert into public.room_voice_participants (
      conversation_id, user_id, muted, muted_by_admin, joined_at, last_seen_at
    )
    values (p_conversation_id, v_uid, v_muted, v_admin_muted, now(), now())
    on conflict (conversation_id, user_id) do update
      set muted = excluded.muted,
          muted_by_admin = excluded.muted_by_admin,
          last_seen_at = now(),
          speaking = false;
  end if;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

create or replace function public.room_voice_request_floor(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_floor uuid;
  v_admin_muted boolean := false;
  v_kicked boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  select
    coalesce(bool_or(m.muted_by_admin), false),
    coalesce(bool_or(m.kicked_until > now()), false)
  into v_admin_muted, v_kicked
  from public.room_voice_moderation m
  where m.conversation_id = p_conversation_id
    and m.user_id = v_uid;

  if v_kicked then
    raise exception 'room_kicked' using errcode = '42501';
  end if;
  if v_admin_muted then
    raise exception 'room_muted' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('room_voice'), hashtext(p_conversation_id::text));
  perform public.room_voice_prune(p_conversation_id);

  insert into public.room_voice_participants (conversation_id, user_id, muted, joined_at, last_seen_at)
  values (p_conversation_id, v_uid, true, now(), now())
  on conflict (conversation_id, user_id) do update
    set last_seen_at = now();

  select rv.user_id into v_floor
  from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.on_floor
  order by rv.joined_at asc
  limit 1;

  if v_floor = v_uid then
    update public.room_voice_participants rv
       set queued_at = null,
           last_seen_at = now()
     where rv.conversation_id = p_conversation_id
       and rv.user_id = v_uid;
  elsif v_floor is null then
    update public.room_voice_participants rv
       set on_floor = true,
           queued_at = null,
           muted = false,
           speaking = false,
           last_seen_at = now()
     where rv.conversation_id = p_conversation_id
       and rv.user_id = v_uid;
  else
    update public.room_voice_participants rv
       set queued_at = coalesce(rv.queued_at, clock_timestamp()),
           last_seen_at = now()
     where rv.conversation_id = p_conversation_id
       and rv.user_id = v_uid
       and not rv.on_floor;
  end if;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

create or replace function public.room_voice_set_speaking(
  p_conversation_id uuid,
  p_speaking boolean default false
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_speaking boolean := coalesce(p_speaking, false);
  v_admin_muted boolean := false;
  v_kicked boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  select
    coalesce(bool_or(m.muted_by_admin), false),
    coalesce(bool_or(m.kicked_until > now()), false)
  into v_admin_muted, v_kicked
  from public.room_voice_moderation m
  where m.conversation_id = p_conversation_id
    and m.user_id = v_uid;

  if v_kicked then
    raise exception 'room_kicked' using errcode = '42501';
  end if;
  if v_admin_muted then
    return false;
  end if;

  update public.room_voice_participants rv
     set speaking = v_speaking,
         last_seen_at = now()
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid
     and rv.on_floor
     and not rv.muted_by_admin
     and rv.speaking is distinct from v_speaking;

  return found;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) Yönetici RPC'si: sustur / sesini aç / odadan at / banla
-- ---------------------------------------------------------------------------
create or replace function public.admin_room_voice_moderate(
  p_conversation_id uuid,
  p_user_id uuid,
  p_action text,
  p_duration_hours integer default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_is_admin boolean;
  v_before jsonb;
  v_ban jsonb := null;
  v_kicked_until timestamptz := null;
  v_participant boolean := false;
begin
  perform public.admin_require('users.manage');

  if p_conversation_id is null or p_user_id is null then
    raise exception 'invalid_user_id';
  end if;
  if v_action not in ('mute', 'unmute', 'kick', 'ban') then
    raise exception 'invalid_action';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;

  select exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) into v_is_admin;
  if v_is_admin and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.conversations c where c.id = p_conversation_id
  ) then
    raise exception 'room_not_found';
  end if;

  if not exists (
    select 1 from public.profiles pr where pr.id = p_user_id
  ) then
    raise exception 'user_not_found';
  end if;

  perform pg_advisory_xact_lock(hashtext('room_voice'), hashtext(p_conversation_id::text));

  select exists (
    select 1
    from public.room_voice_participants rv
    where rv.conversation_id = p_conversation_id
      and rv.user_id = p_user_id
  ) into v_participant;

  select jsonb_build_object(
    'was_participant', v_participant,
    'muted', rv.muted,
    'muted_by_admin', rv.muted_by_admin,
    'on_floor', rv.on_floor,
    'queued_at', rv.queued_at,
    'speaking', rv.speaking
  ) into v_before
  from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.user_id = p_user_id;

  if v_before is null then
    v_before := jsonb_build_object('was_participant', false);
  end if;

  if v_action = 'mute' then
    insert into public.room_voice_moderation (
      conversation_id, user_id, muted_by_admin, muted_by, muted_at, updated_at
    )
    values (p_conversation_id, p_user_id, true, v_uid, now(), now())
    on conflict (conversation_id, user_id) do update
      set muted_by_admin = true,
          muted_by = excluded.muted_by,
          muted_at = now(),
          updated_at = now();

    update public.room_voice_participants rv
       set muted = true,
           muted_by_admin = true,
           on_floor = false,
           queued_at = null,
           speaking = false,
           last_seen_at = now()
     where rv.conversation_id = p_conversation_id
       and rv.user_id = p_user_id;

    perform public.room_voice_promote(p_conversation_id);

    perform public.admin_log(
      'room_voice_mute',
      'room_voice_participant',
      p_user_id::text,
      v_before,
      jsonb_build_object(
        'conversation_id', p_conversation_id,
        'muted_by_admin', true
      ),
      v_reason
    );
  elsif v_action = 'unmute' then
    update public.room_voice_moderation
       set muted_by_admin = false,
           muted_by = null,
           muted_at = null,
           updated_at = now()
     where conversation_id = p_conversation_id
       and user_id = p_user_id;

    update public.room_voice_participants rv
       set muted = false,
           muted_by_admin = false
     where rv.conversation_id = p_conversation_id
       and rv.user_id = p_user_id;

    perform public.admin_log(
      'room_voice_unmute',
      'room_voice_participant',
      p_user_id::text,
      v_before,
      jsonb_build_object(
        'conversation_id', p_conversation_id,
        'muted_by_admin', false
      ),
      v_reason
    );
  elsif v_action = 'kick' then
    v_kicked_until := now() + interval '10 minutes';

    insert into public.room_voice_moderation (
      conversation_id, user_id, kicked_until, kicked_by, kicked_at, updated_at
    )
    values (p_conversation_id, p_user_id, v_kicked_until, v_uid, now(), now())
    on conflict (conversation_id, user_id) do update
      set kicked_until = excluded.kicked_until,
          kicked_by = excluded.kicked_by,
          kicked_at = now(),
          updated_at = now();

    delete from public.room_voice_participants rv
     where rv.conversation_id = p_conversation_id
       and rv.user_id = p_user_id;

    perform public.room_voice_promote(p_conversation_id);

    perform public.admin_log(
      'room_voice_kick',
      'room_voice_participant',
      p_user_id::text,
      v_before,
      jsonb_build_object(
        'conversation_id', p_conversation_id,
        'kicked_until', v_kicked_until
      ),
      v_reason
    );
  elsif v_action = 'ban' then
    v_ban := public.admin_ban_user(p_user_id, p_duration_hours, v_reason);

    delete from public.room_voice_participants rv
     where rv.conversation_id = p_conversation_id
       and rv.user_id = p_user_id;

    perform public.room_voice_promote(p_conversation_id);

    perform public.admin_log(
      'room_voice_ban',
      'room_voice_participant',
      p_user_id::text,
      v_before,
      jsonb_build_object(
        'conversation_id', p_conversation_id,
        'ban', v_ban
      ),
      v_reason
    );
  end if;

  return jsonb_build_object(
    'action', v_action,
    'user_id', p_user_id,
    'conversation_id', p_conversation_id,
    'kicked_until', v_kicked_until,
    'ban', v_ban,
    'payload', public.room_voice_payload(p_conversation_id)
  );
end;
$function$;

revoke all on function public.admin_room_voice_moderate(uuid, uuid, text, integer, text)
  from public, anon;
grant execute on function public.admin_room_voice_moderate(uuid, uuid, text, integer, text)
  to authenticated, service_role;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270628000000', 'room_voice_admin_moderation')
on conflict (version) do update set name = excluded.name;

commit;
