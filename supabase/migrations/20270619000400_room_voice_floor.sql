-- ===========================================================================
-- GRUP SESLİ SOHBETİ: SÖZ SIRASI, KONUŞAN ÖNE, SES KISMA (DUCKING)
--
-- Aynı anda konuşma sorununu çözer:
--   * `room_voice_participants` üç yeni durum sütunu kazanır:
--       - speaking  : kişi o an gerçekten konuşuyor mu (ses algılama),
--       - on_floor  : mikrofonu/konuşma sırası onda mı (tek konuşmacı),
--       - queued_at : sıraya girdiği an (FIFO).
--   * `room_voice_request_floor` : söz serbestse hemen verilir, değilse kişi
--     sıraya eklenir (aynı kişi tekrar çağırırsa sırası korunur).
--   * `room_voice_release_floor`: sözü bırakır (veya sıradan çıkar) ve sıradaki
--     ilk kişiye sözü ANINDA devreder.
--   * `room_voice_promote`      : sıradaki ilk kişiyi sözcü yapar (yardımcı).
--   * `room_voice_prune`        : bayat katılımcıları silmenin yanında sözcüsü
--     düşen odada sıradaki ilk kişiyi otomatik sözcü yapar.
--   * `room_voice_leave`        : ayrılan kişi sözcüyse sıradakine devreder.
--   * `room_voice_set_speaking` : yalnız söz sahibi için konuşma bayrağını
--     günceller; şeritte konuşan avatarın öne kaymasını sağlar.
--   * `room_voice_payload`      : yeni alanlar + çağıranın kendi profili
--     (`viewer`) döner; böylece kullanıcı henüz katılmadan da kendi avatarını
--     şeritte görebilir.
--
-- Tüm durum değişiklikleri oda başına transaction seviyesinde kilitlenir
-- (`pg_advisory_xact_lock`); iki kişinin aynı anda söz alması engellenir.
-- Örnek (demo) satırlar `room_voice_samples` tablosunda kalır; sıraya girmez.
-- ===========================================================================

begin;

alter table public.room_voice_participants
  add column if not exists speaking boolean not null default false,
  add column if not exists on_floor boolean not null default false,
  add column if not exists queued_at timestamptz;

create index if not exists room_voice_participants_floor_idx
  on public.room_voice_participants (conversation_id)
  where on_floor;

-- Sıradaki ilk kişiyi (FIFO) sözcü yapar; sözcü varsa dokunmaz. Yardımcı.
create or replace function public.room_voice_promote(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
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

revoke all on function public.room_voice_promote(uuid) from public, anon, authenticated;
grant execute on function public.room_voice_promote(uuid) to service_role;

-- Bayatları siler ve sözcüsü düşmüş odada sıradakini hemen sözcü yapar.
create or replace function public.room_voice_prune(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
begin
  perform pg_advisory_xact_lock(hashtext('room_voice'), hashtext(p_conversation_id::text));

  delete from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.last_seen_at < now() - interval '75 seconds';

  perform public.room_voice_promote(p_conversation_id);
end;
$function$;

-- Payload: yeni söz/sıra alanları + çağıranın kendi profili (viewer).
create or replace function public.room_voice_payload(p_conversation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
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
          'muted', merged.muted,
          'is_sample', merged.is_sample,
          'is_me', merged.user_id = (select auth.uid()),
          'joined_at', merged.joined_at,
          'speaking', merged.speaking,
          'on_floor', merged.on_floor,
          'queued_at', merged.queued_at
        )
        order by
          merged.on_floor desc,
          merged.speaking desc,
          (merged.user_id = (select auth.uid())) desc,
          merged.is_sample asc,
          merged.joined_at asc
      )
      from (
        select
          rv.user_id,
          rv.muted,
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

create or replace function public.room_voice_list(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  perform public.room_voice_prune(p_conversation_id);
  return public.room_voice_payload(p_conversation_id);
end;
$function$;

create or replace function public.room_voice_join(p_conversation_id uuid, p_muted boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_muted boolean := coalesce(p_muted, false);
  v_active integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  perform public.room_voice_prune(p_conversation_id);

  select count(*)::int into v_active
  from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.user_id <> v_uid;
  if v_active >= 40 then
    raise exception 'room_full' using errcode = '54000';
  end if;

  insert into public.room_voice_participants (conversation_id, user_id, muted, joined_at, last_seen_at)
  values (p_conversation_id, v_uid, v_muted, now(), now())
  on conflict (conversation_id, user_id) do update
    set muted = excluded.muted,
        last_seen_at = now(),
        speaking = false;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

create or replace function public.room_voice_heartbeat(p_conversation_id uuid, p_muted boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_muted boolean := coalesce(p_muted, false);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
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

create or replace function public.room_voice_leave(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform pg_advisory_xact_lock(hashtext('room_voice'), hashtext(p_conversation_id::text));

  delete from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.user_id = v_uid;

  perform public.room_voice_prune(p_conversation_id);

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

-- Söz iste: serbestse hemen ver, doluysa sıraya gir (idempotent).
create or replace function public.room_voice_request_floor(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_floor uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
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

revoke all on function public.room_voice_request_floor(uuid) from public, anon;
grant execute on function public.room_voice_request_floor(uuid) to authenticated, service_role;

-- Sözü bırak / sıradan çık: sıradaki ilk kişiye sözü hemen devreder.
create or replace function public.room_voice_release_floor(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('room_voice'), hashtext(p_conversation_id::text));
  perform public.room_voice_prune(p_conversation_id);

  update public.room_voice_participants rv
     set on_floor = false,
         queued_at = null,
         speaking = false,
         muted = true,
         last_seen_at = now()
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid
     and (rv.on_floor or rv.queued_at is not null);

  perform public.room_voice_promote(p_conversation_id);

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

revoke all on function public.room_voice_release_floor(uuid) from public, anon;
grant execute on function public.room_voice_release_floor(uuid) to authenticated, service_role;

-- Konuşma bayrağı: yalnız söz sahibi yazabilir; değişmedikçe UPDATE olmaz.
create or replace function public.room_voice_set_speaking(
  p_conversation_id uuid,
  p_speaking boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_speaking boolean := coalesce(p_speaking, false);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  update public.room_voice_participants rv
     set speaking = v_speaking,
         last_seen_at = now()
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid
     and rv.on_floor
     and rv.speaking is distinct from v_speaking;

  return found;
end;
$function$;

revoke all on function public.room_voice_set_speaking(uuid, boolean) from public, anon;
grant execute on function public.room_voice_set_speaking(uuid, boolean) to authenticated, service_role;

select pg_notify('pgrst', 'reload schema');

commit;
