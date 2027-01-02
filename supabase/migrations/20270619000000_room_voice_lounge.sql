-- ===========================================================================
-- GRUP SESLİ SOHBET (ROOM VOICE LOUNGE)
--
-- Amaç: Her grupta (ajans odası, bireysel grup, platform grubu) isteyen her
-- üyenin tek dokunuşla katılabildiği sesli sohbet odası. Katılanların modern
-- avatarları grup sohbet ekranının üstündeki şeritte görünür.
--
-- Mimari:
--   * Ses akışı LiveKit üzerinden yürür; oda adı `sigo_voice_<conversation_id>`
--     ve token yalnızca Worker'dan (`POST /rooms/voice-token`) alınır. Worker,
--     `room_voice_can_join` RPC'siyle çağıranın odanın aktif üyesi olduğunu
--     doğrular; oda açma/kapatma yetkisi diye bir şey yoktur — grupta olan
--     herkes katılabilir.
--   * Gerçek katılımcılar `room_voice_participants`, örnek (demo) katılımcılar
--     `room_voice_samples` tablosundadır. İkisi `room_voice_payload` içinde
--     birleştirilir: bir kullanıcı hem örnek hem gerçek satırda olamaz; gerçek
--     katılım örnek satırın yerini alır, ayrılınca örnek satır geri görünür.
--     Örnek tablo `20270619000100_room_voice_samples.sql` ile doldurulur.
--   * İstemci `room_voice_participants` tablosunu Realtime ile dinler;
--     satırlar 20 sn'de bir `room_voice_heartbeat` ile tazelenir, 75 sn
--     görülmeyen gerçek katılımcı düşmüş sayılır.
--
-- Güvenlik:
--   * Tablolara doğrudan yazma yoktur (revoke + yalnız SELECT politikası).
--     Tüm yazmalar security definer RPC'lerden geçer ve üyelik her çağrıda
--     sunucuda yeniden denetlenir.
--   * RLS SELECT politikası, Realtime aboneliğinde yalnız odanın aktif
--     üyelerine satır teslim edilmesini sağlar.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Tablolar
-- ---------------------------------------------------------------------------
create table if not exists public.room_voice_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists room_voice_participants_conversation_idx
  on public.room_voice_participants (conversation_id, joined_at asc);

alter table public.room_voice_participants enable row level security;
revoke all on public.room_voice_participants from public, anon, authenticated;
grant select on public.room_voice_participants to authenticated;
grant all on public.room_voice_participants to service_role;

-- Örnek (demo) katılımcılar: süresi dolmaz, istemci yazamaz; yalnız migration
-- ile eklenir/silinir. Gerçek katılım olduğunda payload bunları gölgeler.
create table if not exists public.room_voice_samples (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

alter table public.room_voice_samples enable row level security;
revoke all on public.room_voice_samples from public, anon, authenticated;
grant select on public.room_voice_samples to authenticated;
grant all on public.room_voice_samples to service_role;

-- ---------------------------------------------------------------------------
-- 2) Üyelik kapısı (istemciye kapalı iç yardımcı)
--    Doğrudan conversation_participants satırına bakılır: aktif üye, oda
--    arşivlenmemiş, "Sigo Yayıncılar" cinsiyet kapısı korunur.
-- ---------------------------------------------------------------------------
create or replace function public.room_voice_member_ok(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
  select p_user_id is not null and exists (
    select 1
    from public.conversations c
    join public.conversation_participants cp
      on cp.conversation_id = c.id
    where c.id = p_conversation_id
      and c.kind <> 'direct'
      and c.archived_at is null
      and cp.user_id = p_user_id
      and cp.left_at is null
      and cp.banned_at is null
      and cp.deleted_at is null
      and (
        coalesce(c.settings ->> 'system_room', '') <> 'publishers'
        or not public.publishers_room_gender_blocked(p_user_id)
      )
  );
$function$;

comment on function public.room_voice_member_ok(uuid, uuid) is
  'Sesli sohbet kapısı: kullanıcı odanın aktif üyesi mi? (iç yardımcı)';

-- RLS politikalarının çağırabileceği, yalnız auth.uid() için cevap veren sarmalayıcı.
create or replace function public.room_voice_is_member(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
  select public.room_voice_member_ok(p_conversation_id, (select auth.uid()));
$function$;

-- Worker'ın token öncesi kapısı: çağıranın kendi JWT'siyle oda üyeliğini sorar.
create or replace function public.room_voice_can_join(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
  select public.room_voice_member_ok(p_conversation_id, (select auth.uid()));
$function$;

-- ---------------------------------------------------------------------------
-- 3) İç yardımcılar: bayat satır temizliği + katılımcı gövdesi
-- ---------------------------------------------------------------------------
-- 75 sn görülmeyen gerçek katılımcı düşmüş sayılır (20 sn kalp atışı × 3).
create or replace function public.room_voice_prune(p_conversation_id uuid)
returns void
language sql
volatile
security definer
set search_path = 'public', 'pg_temp'
as $function$
  delete from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.last_seen_at < now() - interval '75 seconds';
$function$;

-- Gerçek katılımcılar + (gölgelenmemiş) örnek katılımcılar tek listede.
-- Örnek satır yalnız hâlâ odanın aktif üyesiyse ve kullanıcı gerçekten
-- sohbette değilse gösterilir.
create or replace function public.room_voice_payload(p_conversation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'conversation_id', p_conversation_id,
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
          'joined_at', merged.joined_at
        )
        order by
          (merged.user_id = (select auth.uid())) desc,
          merged.is_sample asc,
          merged.joined_at asc
      )
      from (
        select rv.user_id, rv.muted, false as is_sample, rv.joined_at
        from public.room_voice_participants rv
        where rv.conversation_id = p_conversation_id
        union all
        select s.user_id, s.muted, true as is_sample, s.joined_at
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
-- 4) İstemci RPC'leri
-- ---------------------------------------------------------------------------

-- Şeridin okuması: bayatları temizler, güncel listeyi döner.
create or replace function public.room_voice_list(p_conversation_id uuid)
returns jsonb
language plpgsql
volatile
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

-- Katıl: dileyen her aktif üye. Kalp atışıyla aynı kapı; satır yoksa açar,
-- varsa tazeler. Eşzamanlı gerçek katılımcı sınırı 40'tır (LiveKit odası 48).
create or replace function public.room_voice_join(
  p_conversation_id uuid,
  p_muted boolean default false
)
returns jsonb
language plpgsql
volatile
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
        last_seen_at = now();

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

-- Kalp atışı: satırı tazele (düşmüşse yeniden aç), susturma durumunu yaz.
create or replace function public.room_voice_heartbeat(
  p_conversation_id uuid,
  p_muted boolean default false
)
returns jsonb
language plpgsql
volatile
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

-- Ayrıl: yalnız çağıranın kendi satırını siler (üyelik düşmüş olsa bile).
create or replace function public.room_voice_leave(p_conversation_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  delete from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.user_id = v_uid;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) RLS SELECT politikaları (Realtime teslimi + tablo okuma)
-- ---------------------------------------------------------------------------
drop policy if exists room_voice_participants_select on public.room_voice_participants;
create policy room_voice_participants_select
  on public.room_voice_participants
  for select
  to authenticated
  using (public.room_voice_is_member(conversation_id));

drop policy if exists room_voice_samples_select on public.room_voice_samples;
create policy room_voice_samples_select
  on public.room_voice_samples
  for select
  to authenticated
  using (public.room_voice_is_member(conversation_id));

-- ---------------------------------------------------------------------------
-- 6) Yetkiler
-- ---------------------------------------------------------------------------
revoke all on function public.room_voice_member_ok(uuid, uuid) from public, anon, authenticated;
revoke all on function public.room_voice_prune(uuid) from public, anon, authenticated;
revoke all on function public.room_voice_payload(uuid) from public, anon, authenticated;
grant execute on function public.room_voice_member_ok(uuid, uuid) to service_role;
grant execute on function public.room_voice_prune(uuid) to service_role;
grant execute on function public.room_voice_payload(uuid) to service_role;

revoke all on function public.room_voice_is_member(uuid) from public, anon;
grant execute on function public.room_voice_is_member(uuid) to authenticated, service_role;

revoke all on function public.room_voice_can_join(uuid) from public, anon;
grant execute on function public.room_voice_can_join(uuid) to authenticated, service_role;

revoke all on function public.room_voice_list(uuid) from public, anon;
grant execute on function public.room_voice_list(uuid) to authenticated, service_role;

revoke all on function public.room_voice_join(uuid, boolean) from public, anon;
grant execute on function public.room_voice_join(uuid, boolean) to authenticated, service_role;

revoke all on function public.room_voice_heartbeat(uuid, boolean) from public, anon;
grant execute on function public.room_voice_heartbeat(uuid, boolean) to authenticated, service_role;

revoke all on function public.room_voice_leave(uuid) from public, anon;
grant execute on function public.room_voice_leave(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7) Realtime yayını (şerit katılımcıları anında güncellensin)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'room_voice_participants'
  ) then
    alter publication supabase_realtime add table public.room_voice_participants;
  end if;
end $$;

select pg_notify('pgrst', 'reload schema');

commit;
