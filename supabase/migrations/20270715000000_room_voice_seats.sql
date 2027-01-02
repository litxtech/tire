-- ===========================================================================
-- SESLİ SOHBET: 8 KİŞİLİK ÇOKLU KONUŞMA KOLTUKLARI
--
-- İstek (2027-01-01): Sesli sohbet odasında ekranda 8 koltuk (2 sıra x 4)
-- dursun; kullanıcı odaya girince dinlesin, boş koltuğa dokununca oturup
-- konuşsun. Koltukta kalır, kendi koltuğuna tekrar dokununca veya odadan
-- çıkınca kalkar. Sağ alttaki mikrofon düğmesi konuşmayı anında açar/kapatır.
--
-- Tasarım:
--   * `room_voice_participants.seat_index` (0..7) eklendi; `on_floor` artık
--     "koltukta oturuyor" demektir (koltuk doluysa on_floor = true).
--     Aynı odada aynı koltuk iki kişiye verilemez (tekil kısmi indeks);
--     tetikleyici seat_index ile on_floor/unutulmuş eski güncellemeleri
--     (ör. yönetici susturması) tutarlı tutar.
--   * Söz/sıra mantığı çoklu koltuğa genelleştirildi: `room_voice_promote`
--     boş koltuk kaldıkça FIFO sıradaki kişileri oturtur; aynı anda 8 kişi
--     konuşabilir. Tek kişilik söz kilidi kaldırıldı.
--   * Yeni RPC'ler:
--       - `room_voice_take_seat(conversation_id, seat)` : belirli boş koltuğa
--         otur + mikrofonu aç (yönetici susturmuşsa `room_muted`, koltuk
--         doluysa `seat_taken`).
--       - `room_voice_leave_seat(conversation_id)`      : koltuktan kalk,
--         mikrofonu kapat, boşalan koltuğa sıradakini oturt.
--       - `room_voice_set_muted(conversation_id, muted)`: koltukta otururken
--         mikrofonu aç/kapat (sağ alttaki düğme). Yönetici susturması
--         ezilemez.
--   * `room_voice_request_floor` / `room_voice_release_floor` eski
--     istemciler ve ana sayfa çubuğundaki bas-konuş için korunur: söz
--     istemek ilk boş koltuğa oturmak, bırakmak koltuktan kalkmaktır; boş
--     koltuk yoksa FIFO sıraya girer.
--   * `room_voice_payload` her katılımcı için `seat_index` alanını döner.
--   * Yönetici moderasyonu (sustur/at/banla), 39 kişilik katılım sınırı ve
--     yer (home/groups) açma-kapama kapısı korunur.
--
-- Bağımlılık: 20270628000000 (moderasyon), 20270712000000 (yer kapısı) ve
-- 20270714000000 (39 sınırı) bu dosyadan ÖNCE uygulanmış olmalıdır.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Koltuk sütunu, mevcut verilerin taşınması, tekil koltuk indeksi
-- ---------------------------------------------------------------------------
alter table public.room_voice_participants
  add column if not exists seat_index smallint;

comment on column public.room_voice_participants.seat_index is
  'Konuşma koltuğu (0..7); null ise kullanıcı dinleyicidir. on_floor = (seat_index is not null).';

-- Eski tek-söz verisini koltuklara dağıt (en fazla 8 kişi oturtulur).
with ranked as (
  select
    rv.conversation_id,
    rv.user_id,
    (row_number() over (
      partition by rv.conversation_id
      order by rv.joined_at asc, rv.user_id asc
    ) - 1)::smallint as idx
  from public.room_voice_participants rv
  where rv.on_floor
)
update public.room_voice_participants rv
   set seat_index = ranked.idx
  from ranked
 where rv.conversation_id = ranked.conversation_id
   and rv.user_id = ranked.user_id
   and ranked.idx < 8;

update public.room_voice_participants rv
   set on_floor = false,
       speaking = false,
       seat_index = null
 where rv.on_floor
   and (rv.seat_index is null or rv.seat_index >= 8);

update public.room_voice_participants rv
   set seat_index = null
 where rv.seat_index is not null
   and not rv.on_floor;

alter table public.room_voice_participants
  drop constraint if exists room_voice_participants_seat_index_check;
alter table public.room_voice_participants
  add constraint room_voice_participants_seat_index_check
  check (seat_index is null or (seat_index >= 0 and seat_index < 8));

create unique index if not exists room_voice_participants_seat_uidx
  on public.room_voice_participants (conversation_id, seat_index)
  where seat_index is not null;

-- Koltuk <-> on_floor tutarlılığı: on_floor false ise koltuk boştur; koltuk
-- yoksa on_floor true olamaz. Yönetici moderasyonu gibi on_floor'u kapatan
-- eski güncellemeler de koltuğu otomatik serbest bırakır.
create or replace function public.room_voice_seat_sync()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.seat_index is not null and new.on_floor is not true then
    new.seat_index := null;
  elsif new.seat_index is null and new.on_floor is true then
    new.on_floor := false;
    new.speaking := false;
  end if;
  return new;
end;
$function$;

revoke all on function public.room_voice_seat_sync() from public, anon, authenticated;

drop trigger if exists room_voice_seat_sync on public.room_voice_participants;
create trigger room_voice_seat_sync
  before insert or update on public.room_voice_participants
  for each row
  execute function public.room_voice_seat_sync();

-- ---------------------------------------------------------------------------
-- 2) Payload: seat_index alanı + moderasyon maskeleme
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
        'avatar_url', vp.avatar_url,
        'avatar_character', vp.avatar_character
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
          'avatar_character', pr.avatar_character,
          'muted', (merged.muted or merged.muted_by_admin),
          'muted_by_admin', merged.muted_by_admin,
          'is_sample', merged.is_sample,
          'is_me', merged.user_id = (select auth.uid()),
          'joined_at', merged.joined_at,
          'speaking', (merged.speaking and not merged.muted_by_admin),
          'on_floor', (merged.on_floor and not merged.muted_by_admin),
          'seat_index', case
            when merged.muted_by_admin then null::smallint
            else merged.seat_index
          end,
          'queued_at', case
            when merged.muted_by_admin or merged.on_floor then null::timestamptz
            else merged.queued_at
          end
        )
        order by
          (merged.seat_index is null) asc,
          merged.seat_index asc nulls last,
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
          rv.seat_index,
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
          null::smallint as seat_index,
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
-- 3) Çoklu koltuk yardımcıları: sıradakileri boş koltuklara oturt
-- ---------------------------------------------------------------------------
create or replace function public.room_voice_promote(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_seat integer;
  v_next uuid;
begin
  for v_seat in 0..7 loop
    if exists (
      select 1
      from public.room_voice_participants rv
      where rv.conversation_id = p_conversation_id
        and rv.seat_index = v_seat
    ) then
      continue;
    end if;

    select rv.user_id into v_next
    from public.room_voice_participants rv
    where rv.conversation_id = p_conversation_id
      and rv.seat_index is null
      and not rv.on_floor
      and rv.queued_at is not null
      and not rv.muted_by_admin
    order by rv.queued_at asc, rv.joined_at asc, rv.user_id asc
    limit 1;

    exit when v_next is null;

    update public.room_voice_participants rv
       set seat_index = v_seat,
           on_floor = true,
           queued_at = null,
           muted = false,
           speaking = false,
           last_seen_at = now()
     where rv.conversation_id = p_conversation_id
       and rv.user_id = v_next;
  end loop;
end;
$function$;

create or replace function public.room_voice_prune(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  perform pg_advisory_xact_lock(hashtext('room_voice'), hashtext(p_conversation_id::text));

  delete from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.last_seen_at < now() - interval '75 seconds';

  perform public.room_voice_promote(p_conversation_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) Katılım ve kalp atışı (39 sınırı + moderasyon + yer kapısı korunur)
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
  -- En fazla 39 katılımcı: 40. kişi reddedilir.
  if v_active >= 39 then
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
        speaking = case
          when excluded.muted_by_admin then false
          else public.room_voice_participants.speaking
        end,
        on_floor = case
          when excluded.muted_by_admin then false
          else public.room_voice_participants.on_floor
        end,
        seat_index = case
          when excluded.muted_by_admin then null
          else public.room_voice_participants.seat_index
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
         seat_index = case when v_admin_muted then null else rv.seat_index end,
         queued_at = case when v_admin_muted then null else rv.queued_at end,
         speaking = case
           when v_admin_muted or v_muted then false
           else rv.speaking
         end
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

  if v_admin_muted then
    perform public.room_voice_promote(p_conversation_id);
  end if;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) Koltuk RPC'leri: otur, kalk, mikrofonu aç/kapat
-- ---------------------------------------------------------------------------
create or replace function public.room_voice_take_seat(p_conversation_id uuid, p_seat integer)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_seat smallint;
  v_admin_muted boolean := false;
  v_kicked boolean := false;
  v_taken boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if p_seat is null or p_seat < 0 or p_seat > 7 then
    raise exception 'invalid_seat' using errcode = '22023';
  end if;
  v_seat := p_seat::smallint;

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

  insert into public.room_voice_participants (
    conversation_id, user_id, muted, muted_by_admin, joined_at, last_seen_at
  )
  values (p_conversation_id, v_uid, true, false, now(), now())
  on conflict (conversation_id, user_id) do update
    set last_seen_at = now(),
        muted_by_admin = excluded.muted_by_admin;

  select exists (
    select 1
    from public.room_voice_participants rv
    where rv.conversation_id = p_conversation_id
      and rv.seat_index = v_seat
      and rv.user_id <> v_uid
  ) into v_taken;

  if v_taken then
    raise exception 'seat_taken' using errcode = 'P0001';
  end if;

  update public.room_voice_participants rv
     set seat_index = v_seat,
         on_floor = true,
         queued_at = null,
         muted = false,
         muted_by_admin = false,
         speaking = false,
         last_seen_at = now()
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid;

  -- Başka koltuktan taşındıysa boşalan koltuğa sıradakini oturt.
  perform public.room_voice_promote(p_conversation_id);

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

revoke all on function public.room_voice_take_seat(uuid, integer) from public, anon;
grant execute on function public.room_voice_take_seat(uuid, integer) to authenticated, service_role;

create or replace function public.room_voice_leave_seat(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_kicked boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  select coalesce(bool_or(m.kicked_until > now()), false)
  into v_kicked
  from public.room_voice_moderation m
  where m.conversation_id = p_conversation_id
    and m.user_id = v_uid;
  if v_kicked then
    raise exception 'room_kicked' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('room_voice'), hashtext(p_conversation_id::text));
  perform public.room_voice_prune(p_conversation_id);

  update public.room_voice_participants rv
     set seat_index = null,
         on_floor = false,
         queued_at = null,
         speaking = false,
         muted = true,
         last_seen_at = now()
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid;

  perform public.room_voice_promote(p_conversation_id);

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

revoke all on function public.room_voice_leave_seat(uuid) from public, anon;
grant execute on function public.room_voice_leave_seat(uuid) to authenticated, service_role;

create or replace function public.room_voice_set_muted(p_conversation_id uuid, p_muted boolean default true)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_muted boolean := coalesce(p_muted, true);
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
    if not v_muted then
      raise exception 'room_muted' using errcode = '42501';
    end if;
    v_muted := true;
  end if;

  if not v_muted then
    if not exists (
      select 1
      from public.room_voice_participants rv
      where rv.conversation_id = p_conversation_id
        and rv.user_id = v_uid
        and rv.seat_index is not null
        and rv.on_floor
    ) then
      raise exception 'not_seated' using errcode = 'P0001';
    end if;
  end if;

  update public.room_voice_participants rv
     set last_seen_at = now(),
         muted = v_muted,
         muted_by_admin = v_admin_muted,
         speaking = case
           when v_muted or v_admin_muted then false
           else rv.speaking
         end
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid;

  if not found then
    insert into public.room_voice_participants (
      conversation_id, user_id, muted, muted_by_admin, joined_at, last_seen_at
    )
    values (p_conversation_id, v_uid, v_muted, v_admin_muted, now(), now())
    on conflict (conversation_id, user_id) do update
      set last_seen_at = now(),
          muted = excluded.muted,
          muted_by_admin = excluded.muted_by_admin,
          speaking = case when excluded.muted then false else public.room_voice_participants.speaking end;
  end if;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

revoke all on function public.room_voice_set_muted(uuid, boolean) from public, anon;
grant execute on function public.room_voice_set_muted(uuid, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6) Söz iste / bırak: ilk boş koltuğa otur / koltuktan kalk (eski akış uyumu)
-- ---------------------------------------------------------------------------
create or replace function public.room_voice_request_floor(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_seat smallint;
  v_on_floor boolean := false;
  v_queued_at timestamptz;
  v_free smallint;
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

  select rv.seat_index, rv.on_floor, rv.queued_at
    into v_seat, v_on_floor, v_queued_at
  from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.user_id = v_uid;

  if v_on_floor and v_seat is not null then
    update public.room_voice_participants rv
       set muted = false,
           queued_at = null,
           last_seen_at = now()
     where rv.conversation_id = p_conversation_id
       and rv.user_id = v_uid;
  elsif v_queued_at is not null then
    update public.room_voice_participants rv
       set queued_at = coalesce(rv.queued_at, clock_timestamp()),
           last_seen_at = now()
     where rv.conversation_id = p_conversation_id
       and rv.user_id = v_uid;
  else
    select s.i::smallint into v_free
    from generate_series(0, 7) as s(i)
    where not exists (
      select 1
      from public.room_voice_participants rv
      where rv.conversation_id = p_conversation_id
        and rv.seat_index = s.i
    )
    order by s.i
    limit 1;

    if v_free is not null then
      update public.room_voice_participants rv
         set seat_index = v_free,
             on_floor = true,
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
  end if;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

create or replace function public.room_voice_release_floor(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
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
     set seat_index = null,
         on_floor = false,
         queued_at = null,
         speaking = false,
         muted = true,
         last_seen_at = now()
   where rv.conversation_id = p_conversation_id
     and rv.user_id = v_uid
     and (rv.on_floor or rv.queued_at is not null or rv.seat_index is not null);

  perform public.room_voice_promote(p_conversation_id);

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
     and rv.seat_index is not null
     and not rv.muted_by_admin
     and not rv.muted
     and rv.speaking is distinct from v_speaking;

  return found;
end;
$function$;

-- Yeni fonksiyonlar için yetki izinleri (recreate mevcut izinleri korur).
revoke all on function public.room_voice_take_seat(uuid, integer) from public, anon;
grant execute on function public.room_voice_take_seat(uuid, integer) to authenticated, service_role;
revoke all on function public.room_voice_leave_seat(uuid) from public, anon;
grant execute on function public.room_voice_leave_seat(uuid) to authenticated, service_role;
revoke all on function public.room_voice_set_muted(uuid, boolean) from public, anon;
grant execute on function public.room_voice_set_muted(uuid, boolean) to authenticated, service_role;

select pg_notify('pgrst', 'reload schema');

insert into supabase_migrations.schema_migrations (version, name)
values ('20270715000000', 'room_voice_seats')
on conflict (version) do update set name = excluded.name;

commit;
