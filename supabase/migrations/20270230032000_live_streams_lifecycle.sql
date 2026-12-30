-- ---------------------------------------------------------------------------
-- SIGO Canlı Yayın — yayın yaşam döngüsü (3/3)
--
-- İki şey eklenir:
--   1) Yayın açıklaması: başlıktan ayrı, uzun tanıtım metni. TikTok'taki
--      "başlık + açıklama" alanının karşılığı.
--   2) Yayıncı yoklaması: yayın, yayıncının nefesine bağlanır. Uygulama
--      kapatılır ya da süreç öldürülürse nefes kesilir ve oda kendiliğinden
--      "connection_lost" ile kapanır; izleyici ölü kart görmez, yayıncı
--      döndüğünde temiz bir başlangıç yapar.
--
-- Damgalama sunucu tarafında yapılır: yayıncının çağırdığı heartbeat_live
-- host_seen_at'i tazeler. Eski istemci sürümü de aynı RPC'yi çağırdığı için
-- sürüm uyumsuzluğu doğurmaz.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1) Açıklama ve yayıncı nefesi kolonları
-- ---------------------------------------------------------------------------

alter table public.live_rooms
  add column if not exists description text;

alter table public.live_rooms
  drop constraint if exists live_rooms_description_length;
alter table public.live_rooms
  add constraint live_rooms_description_length
  check (description is null or char_length(btrim(description)) <= 200);

-- Yayıncının en son yoklama verdiği an. Oda açılırken now() ile dolar;
-- sonraki her yayıncı kalp atışı tazelenir.
alter table public.live_rooms
  add column if not exists host_seen_at timestamptz not null default now();

-- Solmuş odaları tek indeksle süpür: yalnızca açık yayınlar taranır.
create index if not exists live_rooms_host_seen_idx
  on public.live_rooms (host_seen_at)
  where status = 'live';

-- ---------------------------------------------------------------------------
-- 2) Yayın ömrü
-- ---------------------------------------------------------------------------

-- Kalp atışı 20 saniyede bir gelir; 75 saniye = üç kaçan yoklama. LiveKit
-- bağlantısı çoktan koptuğu için bu süre dolmadan izleyici donmuş kareyi
-- zaten görmez.
create or replace function public.live_host_timeout()
returns interval
language sql
immutable
set search_path = public, pg_temp
as $$
  select interval '75 seconds';
$$;

revoke all on function public.live_host_timeout() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Solmuş yayın süpürgesi
--
-- Zamanlanmış işe bel bağlanmaz: okuma yapan her istemci süpürmeyi tetikler.
-- Böylece uygulama öldüğünde oda, ilk temas eden okumada kapanmış olur.
-- ---------------------------------------------------------------------------

create or replace function public.reap_stale_live(p_live_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_live public.live_rooms;
begin
  select * into v_live from public.live_rooms where id = p_live_id for update;
  if not found or v_live.status <> 'live' then
    return coalesce(v_live.status, 'ended');
  end if;
  if v_live.host_seen_at > now() - public.live_host_timeout() then
    return 'live';
  end if;

  update public.live_rooms
  set status = 'ended',
      ended_at = now(),
      end_reason = 'connection_lost',
      viewer_count = 0,
      pk_battle_id = null
  where id = v_live.id;

  update public.live_viewers
  set left_at = now()
  where live_room_id = v_live.id
    and left_at is null;

  -- Yarıda kalan maç aynı anda biter; iki odanın da bağı temizlenir.
  update public.live_pk_battles
  set status = 'ended',
      end_reason = 'room_closed',
      winner_host_id = case
        when score_a > score_b then host_a
        when score_b > score_a then host_b
        else null
      end,
      ended_at = now(),
      decided_at = now(),
      ends_at = null,
      expires_at = null
  where (room_a = v_live.id or room_b = v_live.id)
    and status in ('invited', 'active');

  -- Rakip odanın bağı da temizlenir; yoksa karşı tarafta sona ermiş bir
  -- maçın kimliği asılı kalır.
  update public.live_rooms
  set pk_battle_id = null
  where id <> v_live.id
    and pk_battle_id is not null
    and id in (
      select case when room_a = v_live.id then room_b else room_a end
      from public.live_pk_battles
      where room_a = v_live.id or room_b = v_live.id
    );

  return 'ended';
end;
$$;

-- İç yardımcısı: istemciden çağrılamaz, yalnızca definer zincirinden görünür.
revoke all on function public.reap_stale_live(uuid) from public, anon, authenticated;

create or replace function public.reap_stale_lives()
returns integer
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select id
    from public.live_rooms
    where status = 'live'
      and host_seen_at <= now() - public.live_host_timeout()
    order by host_seen_at
    limit 40
  loop
    if public.reap_stale_live(v_id) = 'ended' then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.reap_stale_lives() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Kart: açıklama ve nefes alanı
-- ---------------------------------------------------------------------------

create or replace function public.build_live_receipt(p_live_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'v', 1,
    'live_id', lr.id,
    'room_name', lr.room_name,
    'host_id', lr.host_id,
    'host', public.build_live_host(lr.host_id),
    'title', lr.title,
    'description', lr.description,
    'status', lr.status,
    'started_at', lr.started_at,
    'ended_at', lr.ended_at,
    'end_reason', lr.end_reason,
    'host_seen_at', lr.host_seen_at,
    'viewer_count', lr.viewer_count,
    'peak_viewers', lr.peak_viewers,
    'gift_coins', lr.gift_coins,
    'gift_count', lr.gift_count,
    'pk_battle_id', lr.pk_battle_id,
    'is_host', lr.host_id = (select auth.uid())
  )
  from public.live_rooms lr
  where lr.id = p_live_id;
$$;

revoke all on function public.build_live_receipt(uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- 5) Yayın açma: başlık + açıklama
-- ---------------------------------------------------------------------------

drop function if exists public.start_live(text);

create or replace function public.start_live(
  p_title text default null,
  p_description text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text;
  v_description text;
  v_live public.live_rooms;
  v_cooldown_until timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if exists (select 1 from public.live_rooms where host_id = v_uid and status = 'live') then
    raise exception 'already_live';
  end if;

  if not public.live_host_is_eligible(v_uid) then
    raise exception 'live_unavailable';
  end if;

  -- Kapat-at spamını engelleyen kısa bekleme; tek tuşla açmayı bozmayacak kadar kısa.
  -- Bağlantı kaybıyla kapanan yayın bekleme sayılmaz: kullanıcı uygulamayı
  -- yeniden açtığında yayınına kesintisiz devam edebilmeli.
  select max(ended_at) into v_cooldown_until
  from public.live_rooms
  where host_id = v_uid
    and coalesce(end_reason, 'host_ended') <> 'connection_lost';
  if v_cooldown_until is not null
     and v_cooldown_until > now() - interval '10 seconds' then
    raise exception 'rate_limited';
  end if;

  v_title := left(nullif(btrim(coalesce(p_title, '')), ''), 60);
  if v_title is null then
    v_title := left(public.live_display_name(v_uid), 60);
  end if;
  if v_title is null or v_title = '' then
    v_title := 'SIGO';
  end if;

  v_description := left(nullif(btrim(coalesce(p_description, '')), ''), 200);

  insert into public.live_rooms (host_id, room_name, title, description, host_seen_at)
  values (
    v_uid,
    'sigo_live_' || replace(gen_random_uuid()::text, '-', ''),
    v_title,
    nullif(v_description, ''),
    now()
  )
  returning * into v_live;

  return public.build_live_receipt(v_live.id);
end;
$$;

revoke all on function public.start_live(text, text) from public, anon;
grant execute on function public.start_live(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Kalp atışı: yayıncı nefesi + izleyiciye erken kapanış
-- ---------------------------------------------------------------------------

create or replace function public.heartbeat_live(p_live_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
  v_count integer;
  v_status text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'live_not_found';
  end if;

  -- İzleyici nefes vermeden önce odanın hâlâ nefes alıp almadığına bakar:
  -- yayıncının uygulaması kapandıysa kapanış ekranını o an görür.
  if v_live.status = 'live' and v_live.host_id <> v_uid then
    v_status := public.reap_stale_live(p_live_id);
    if v_status = 'ended' then
      return jsonb_build_object(
        'v', 1, 'status', 'ended', 'viewer_count', 0, 'end_reason', 'connection_lost'
      );
    end if;
  end if;

  if v_live.status <> 'live' then
    return jsonb_build_object(
      'v', 1,
      'status', v_live.status,
      'viewer_count', 0,
      'end_reason', coalesce(v_live.end_reason, 'host_ended')
    );
  end if;

  if v_uid = v_live.host_id then
    -- Yayıncı nefesi. Uygulama öldüğünde bu satır durur ve süpürge devreye girer.
    update public.live_rooms
    set host_seen_at = now()
    where id = p_live_id
      and host_seen_at < now() - interval '5 seconds';
  end if;

  update public.live_viewers
  set last_seen_at = now()
  where live_room_id = p_live_id
    and user_id = v_uid
    and left_at is null;

  v_count := public.refresh_live_viewer_count(p_live_id);

  if v_live.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_live.pk_battle_id);
  end if;

  return jsonb_build_object(
    'v', 1,
    'status', 'live',
    'viewer_count', v_count,
    'pk', case
      when v_live.pk_battle_id is null then null
      else public.build_live_pk_battle(v_live.pk_battle_id)
    end
  );
end;
$$;

revoke all on function public.heartbeat_live(uuid) from public, anon;
grant execute on function public.heartbeat_live(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Okuma yüzeyleri süpürmeyi tetikler
-- ---------------------------------------------------------------------------

create or replace function public.list_lives(p_limit integer default 24)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.reap_stale_lives();
  perform public.settle_live_pk_battles();

  v_limit := greatest(1, least(coalesce(p_limit, 24), 60));

  select coalesce(
           jsonb_agg(r.card order by r.viewers desc, r.started desc),
           '[]'::jsonb
         )
  into v_result
  from (
    select public.build_live_receipt(lr.id) as card,
           lr.viewer_count as viewers,
           lr.started_at as started
    from public.live_rooms lr
    join public.profiles_private pp on pp.user_id = lr.host_id
    left join public.age_verifications av on av.user_id = lr.host_id
    where lr.status = 'live'
      and lr.host_id <> v_uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = lr.host_id and b.blocked_id = v_uid)
           or (b.blocker_id = v_uid and b.blocked_id = lr.host_id)
      )
    limit v_limit
  ) r;

  return jsonb_build_object('v', 1, 'items', v_result, 'server_time', now());
end;
$$;

revoke all on function public.list_lives(integer) from public, anon;
grant execute on function public.list_lives(integer) to authenticated;

create or replace function public.get_live(p_live_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.reap_stale_live(p_live_id);

  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'live_not_found';
  end if;
  if v_live.status = 'ended' and v_live.host_id <> v_uid then
    raise exception 'live_not_active';
  end if;

  if v_live.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_live.pk_battle_id);
  end if;

  return jsonb_build_object(
    'v', 1,
    'live', public.build_live_receipt(p_live_id),
    'pk', case
      when v_live.pk_battle_id is null then null
      else public.build_live_pk_battle(v_live.pk_battle_id)
    end
  );
end;
$$;

revoke all on function public.get_live(uuid) from public, anon;
grant execute on function public.get_live(uuid) to authenticated;

create or replace function public.get_my_live()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Uygulama kapandıysa açılışta "yayınım var" yalanı kalmaz.
  perform public.reap_stale_lives();

  select * into v_live from public.live_rooms
  where host_id = v_uid and status = 'live'
  order by started_at desc
  limit 1;

  if not found then
    return jsonb_build_object('v', 1, 'live', null);
  end if;

  return jsonb_build_object('v', 1, 'live', public.build_live_receipt(v_live.id));
end;
$$;

revoke all on function public.get_my_live() from public, anon;
grant execute on function public.get_my_live() to authenticated;

select pg_notify('pgrst', 'reload schema');

commit;
