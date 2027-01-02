-- ===========================================================================
-- SESLİ SOHBET: 16 KOLTUK + ODA BAŞINA AYARLANABİLİR KOLTUK SAYISI
--
-- İstek (2027-01-02): Sesli odalarda koltukları 16'ya çıkar; yönetici
-- moderasyon sırasında odanın koltuk sayısını azaltıp artırabilsin.
--
-- Tasarım:
--   * Varsayılan koltuk sayısı 16'dır (1..16). Oda bazlı ayar
--     `conversations.settings.room_voice_seats` alanında tutulur; alan yoksa
--     veya geçersizse 16 kabul edilir (`room_voice_seat_count`).
--   * `room_voice_participants.seat_index` kontrolü 0..15'e genişletildi.
--   * `room_voice_payload` artık üst düzeyde `seat_count` döner; istemci
--     koltuk ızgarasını bu sayıya göre çizer.
--   * `room_voice_promote`, `room_voice_take_seat` ve
--     `room_voice_request_floor` sabit 8 yerine odanın güncel koltuk sayısını
--     kullanır. `room_voice_promote` ayrıca kapsam dışı kalmış (ayar
--     küçültüldüğünde) koltukları güvenli biçimde boşaltır ve sıradakileri
--     boş koltuklara oturtur.
--   * Yeni yönetici RPC'si `admin_room_voice_set_seats(conversation_id,
--     seat_count)`: `users.manage` yetkisi ve denetim kaydıyla koltuk sayısını
--     günceller. Koltuk sayısı düşürülürse yeni sınırın dışında kalan oturan
--     kişiler dinleyiciye alınır (mikrofonları kapanır), ardından sıradakiler
--     uygun boş koltuklara yerleştirilir.
--
-- Bağımlılık: 20270715000000 (koltuklar) ve 20270628000000 (moderasyon)
-- canlıda uygulanmış olmalıdır.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Koltuk sayısı yardımcısı + sütun sınırını 16'ya genişlet
-- ---------------------------------------------------------------------------
create or replace function public.room_voice_seat_count(p_conversation_id uuid)
returns smallint
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(
    (
      select least(
        16,
        greatest(
          1,
          coalesce(
            case
              when coalesce(c.settings ->> 'room_voice_seats', '') ~ '^[0-9]{1,2}$'
                then (c.settings ->> 'room_voice_seats')::integer
              else null
            end,
            16
          )
        )
      )::smallint
      from public.conversations c
      where c.id = p_conversation_id
    ),
    16::smallint
  );
$function$;

revoke all on function public.room_voice_seat_count(uuid) from public, anon, authenticated;
grant execute on function public.room_voice_seat_count(uuid) to service_role;

comment on column public.room_voice_participants.seat_index is
  'Konuşma koltuğu (0..15); null ise kullanıcı dinleyicidir. on_floor = (seat_index is not null).';

alter table public.room_voice_participants
  drop constraint if exists room_voice_participants_seat_index_check;
alter table public.room_voice_participants
  add constraint room_voice_participants_seat_index_check
  check (seat_index is null or (seat_index >= 0 and seat_index < 16));

-- ---------------------------------------------------------------------------
-- 2) Payload: üst düzey seat_count alanı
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
    'seat_count', public.room_voice_seat_count(p_conversation_id),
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
-- 3) Sıradakileri güncel koltuk sayısına göre oturt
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
  v_count integer := public.room_voice_seat_count(p_conversation_id);
begin
  -- Ayar sonradan küçültülmüşse sınır dışındaki koltukları güvenle boşalt.
  update public.room_voice_participants rv
     set seat_index = null,
         on_floor = false,
         queued_at = null,
         speaking = false,
         muted = true,
         last_seen_at = now()
   where rv.conversation_id = p_conversation_id
     and rv.seat_index is not null
     and rv.seat_index >= v_count;

  for v_seat in 0..(v_count - 1) loop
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

-- ---------------------------------------------------------------------------
-- 4) Koltuk RPC'leri: güncel oda koltuk sayısına göre sınır denetimi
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
  v_seat_count integer := public.room_voice_seat_count(p_conversation_id);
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
  if p_seat is null or p_seat < 0 or p_seat >= v_seat_count then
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
  v_seat_count integer := public.room_voice_seat_count(p_conversation_id);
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

  if v_on_floor and v_seat is not null and v_seat < v_seat_count then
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
    from generate_series(0, v_seat_count - 1) as s(i)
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

revoke all on function public.room_voice_take_seat(uuid, integer) from public, anon;
grant execute on function public.room_voice_take_seat(uuid, integer) to authenticated, service_role;
revoke all on function public.room_voice_request_floor(uuid) from public, anon;
grant execute on function public.room_voice_request_floor(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Yönetici: oda koltuk sayısını artır / azalt
-- ---------------------------------------------------------------------------
create or replace function public.admin_room_voice_set_seats(
  p_conversation_id uuid,
  p_seat_count integer
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_previous smallint;
  v_count smallint;
  v_unseated integer := 0;
begin
  perform public.admin_require('users.manage');

  if p_conversation_id is null then
    raise exception 'room_not_found';
  end if;
  if not exists (
    select 1 from public.conversations c where c.id = p_conversation_id
  ) then
    raise exception 'room_not_found';
  end if;
  if p_seat_count is null or p_seat_count < 1 or p_seat_count > 16 then
    raise exception 'invalid_seat_count';
  end if;

  v_count := p_seat_count::smallint;

  perform pg_advisory_xact_lock(hashtext('room_voice'), hashtext(p_conversation_id::text));
  v_previous := public.room_voice_seat_count(p_conversation_id);

  update public.conversations c
     set settings = jsonb_set(
       coalesce(c.settings, '{}'::jsonb),
       '{room_voice_seats}',
       to_jsonb(v_count::integer),
       true
     )
   where c.id = p_conversation_id;

  -- Yeni sınırın dışında kalan oturanlar dinleyiciye alınır.
  update public.room_voice_participants rv
     set seat_index = null,
         on_floor = false,
         queued_at = null,
         speaking = false,
         muted = true,
         last_seen_at = now()
   where rv.conversation_id = p_conversation_id
     and rv.seat_index is not null
     and rv.seat_index >= v_count;
  get diagnostics v_unseated = row_count;

  -- Koltuk açıldıysa (veya azaltma sonrası boşluk oluştuysa) sıradakileri oturt.
  perform public.room_voice_promote(p_conversation_id);

  perform public.admin_log(
    'room_voice_set_seats',
    'conversation',
    p_conversation_id::text,
    jsonb_build_object('seat_count', v_previous),
    jsonb_build_object('seat_count', v_count, 'unseated', v_unseated),
    null
  );

  return jsonb_build_object(
    'conversation_id', p_conversation_id,
    'seat_count', v_count,
    'previous_seat_count', v_previous,
    'unseated', v_unseated,
    'payload', public.room_voice_payload(p_conversation_id)
  );
end;
$function$;

revoke all on function public.admin_room_voice_set_seats(uuid, integer) from public, anon;
grant execute on function public.admin_room_voice_set_seats(uuid, integer) to authenticated, service_role;

select pg_notify('pgrst', 'reload schema');

insert into supabase_migrations.schema_migrations (version, name)
values ('20270723000000', 'room_voice_seat_capacity')
on conflict (version) do update set name = excluded.name;

commit;
