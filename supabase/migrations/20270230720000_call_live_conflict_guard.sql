-- ---------------------------------------------------------------------------
-- Görüşme ile canlı yayın çakışma koruması (sunucu tarafı, tüm istemciler).
--
-- Neden: Bir kullanıcı hem kendi canlı yayınında hem de bir görüşmede
-- olabiliyordu; iki LiveKit odası aynı kamerayı ve ortak ses oturumunu
-- paylaşamadığı için görüşme sessize/siyaha düşüyor ya da bağlantı kopuyordu.
-- İstemci tarafındaki koruma yalnızca yeni sürümleri kapsar; eski iOS/Android
-- kurulumları korumak için kural sunucuda uygulanır.
--
-- Davranış (eski istemcilerle uyumlu):
--   1) user_is_live_host(p_user_id): kullanıcının nefes alan (host_seen_at
--      taze) açık yayını var mı? Herkese açık RPC değildir.
--   2) create_call:
--      - Arayan yayındaysa 'caller_on_live' hatası (çağrı satırı açılmaz,
--        yeni istemci "Yayındayken görüşme başlatamazsın" gösterir; eski
--        istemci genel başarısız mesajıyla temiz şekilde geri döner).
--      - Aranan yayındaysa 'callee_on_live' hatası; çalan çağrı, cevapsız
--        bildirimi veya push'u oluşmaz, yayın bölünmez.
--      - Bu iki durum rejected satırı AÇMAZ; notifications_on_call tetikleyicisi
--        yanlışlıkla "cevapsız arama" üretmez.
--   3) respond_call (kabul): taraflardan biri yayındaysa çağrı standart
--      'rejected' + end_reason='unavailable' satırına döner; arayan eski
--      sürümde de bilinen "reddedildi" akışını görür, bağlantı hatası yaşamaz.
--   4) start_live: arayan/aranan olarak etkin (accepted ya da 45 saniyeden
--      yeni ringing) çağrısı olan yayıncı 'live_call_active' hatası alır.
--      Eski istemci yayın açılamadı mesajıyla formda kalır; oda kurulmaz.
--   5) create_call/respond_call ile aynı advisory kilit anahtarı (7) alınır;
--      eşzamanlı "arama aç + yayın aç" yarışı serileşir.
--   6) 20270230610000_live_start_notifications.sql uygulanmışsa yeni yayın
--      odası arkadaş bildirimini yine tetikler; uygulanmamışsa atlanır.
--
-- Uygulamadan önce canlı create_call / respond_call / start_live tanımlarının
-- bu dosyadaki taban tanımlarla aynı olduğu doğrulanmıştır.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1) Etkin yayın sahibi yardımcısı
-- ---------------------------------------------------------------------------

create or replace function public.user_is_live_host(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_user_id is not null
    and exists (
      select 1
      from public.live_rooms lr
      where lr.host_id = p_user_id
        and lr.status = 'live'
        and lr.host_seen_at > now() - public.live_host_timeout()
    );
$$;

revoke all on function public.user_is_live_host(uuid) from public, anon, authenticated;
grant execute on function public.user_is_live_host(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 2) create_call: yayıncı arayamaz, yayıncı aranamaz
-- ---------------------------------------------------------------------------

create or replace function public.create_call(p_callee_id uuid)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_price smallint;
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_callee_id is null then
    raise exception 'invalid_call';
  end if;
  if p_callee_id = v_uid then
    raise exception 'self_call';
  end if;

  if v_uid::text < p_callee_id::text then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
  else
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
  end if;

  update public.calls
  set status = 'timeout', ended_at = now(), end_reason = 'timeout'
  where status = 'ringing'
    and created_at < now() - interval '45 seconds'
    and (
      caller_id in (v_uid, p_callee_id)
      or callee_id in (v_uid, p_callee_id)
    );

  if not exists (
    select 1
    from public.profiles_private pp
    left join public.age_verifications av on av.user_id = pp.user_id
    where pp.user_id = v_uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) then
    raise exception 'caller_unavailable';
  end if;

  -- Arayan kendi yayınındayken görüşme başlatamaz (kamera/ses çakışması).
  if public.user_is_live_host(v_uid) then
    raise exception 'caller_on_live';
  end if;

  select p.price_per_minute
  into v_price
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.age_verifications av on av.user_id = p.id
  where p.id = p_callee_id
    and pp.status = 'active'
    and pp.birth_date <= (current_date - interval '18 years')::date
    and p.discoverable
    and coalesce(av.status::text, 'declared') not in ('failed', 'restricted');

  if v_price is null then
    raise exception 'callee_unavailable';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_callee_id)
       or (b.blocker_id = p_callee_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  -- Aranan kişi canlı yayındaysa çağrı çalmaz; yayını bölünmez ve
  -- kendisine yanlış "cevapsız arama" bildirimi gitmez.
  if public.user_is_live_host(p_callee_id) then
    raise exception 'callee_on_live';
  end if;

  -- Arayanın önceki cevapsız giden araması hâlâ çalıyorsa kapatılır; böylece
  -- cevapsız aramadan hemen sonra tekrar aramak caller_busy'ye takılmaz.
  update public.calls
  set status = 'cancelled', ended_at = now(), end_reason = 'caller_cancelled'
  where caller_id = v_uid
    and status = 'ringing';

  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = v_uid or callee_id = v_uid)
  ) then
    raise exception 'caller_busy';
  end if;

  if public.wallet_available_coins(v_uid) < v_price then
    raise exception 'insufficient_balance';
  end if;

  -- Hız sınırı: aynı kişi 5 dakikada en fazla 6 kez aranabilir; toplamda
  -- 10 dakikada en fazla 20 arama denemesi yapılabilir.
  if (
    select count(*)
    from public.calls
    where caller_id = v_uid
      and callee_id = p_callee_id
      and created_at > now() - interval '5 minutes'
  ) >= 6 then
    raise exception 'rate_limited';
  end if;

  if (
    select count(*)
    from public.calls
    where caller_id = v_uid
      and created_at > now() - interval '10 minutes'
  ) >= 20 then
    raise exception 'rate_limited';
  end if;

  -- Aranan başka bir görüşmedeyse çağrı kurulmaz; arayan "meşgul" görür,
  -- aranan ise "X seni aradı" bildirimi alır. Satır rejected olarak açılır ki
  -- bildirim ve çağrı geçmişi tek işlemde tutarlı olsun.
  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = p_callee_id or callee_id = p_callee_id)
  ) then
    insert into public.calls (
      room_name, caller_id, callee_id, price_per_minute,
      status, ended_at, end_reason
    )
    values (
      'six7_' || replace(gen_random_uuid()::text, '-', ''),
      v_uid,
      p_callee_id,
      v_price,
      'rejected',
      now(),
      'unavailable'
    )
    returning * into v_call;

    return v_call;
  end if;

  insert into public.calls (room_name, caller_id, callee_id, price_per_minute)
  values (
    'six7_' || replace(gen_random_uuid()::text, '-', ''),
    v_uid,
    p_callee_id,
    v_price
  )
  returning * into v_call;

  return v_call;
end;
$function$;

revoke all on function public.create_call(uuid) from public, anon;
grant execute on function public.create_call(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) respond_call: kabul anında yayın çakışması engellenir
-- ---------------------------------------------------------------------------

create or replace function public.respond_call(p_call_id uuid, p_accept boolean)
returns public.calls
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_call public.calls;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_call
  from public.calls
  where id = p_call_id;

  if not found then
    raise exception 'invalid_call';
  end if;

  if v_uid::text < v_call.caller_id::text then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_call.caller_id::text, 7));
  else
    perform pg_advisory_xact_lock(hashtextextended(v_call.caller_id::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
  end if;

  select * into v_call from public.calls where id = p_call_id for update;

  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.callee_id <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_call.status <> 'ringing' then
    raise exception 'invalid_call_state';
  end if;

  if not coalesce(p_accept, false) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'callee_rejected'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_call.caller_id and b.blocked_id = v_call.callee_id)
       or (b.blocker_id = v_call.callee_id and b.blocked_id = v_call.caller_id)
  ) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'blocked'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  -- Taraflardan biri (arayan ya da kabul eden) canlı yayındaysa görüşme
  -- kabul edilmez: iki LiveKit odası aynı kamerayı/sesi paylaşamaz. Eski
  -- istemci de standart reddedildi yanıtını alır, siyah ekran/bağlantı
  -- kopması yaşanmaz.
  if public.user_is_live_host(v_call.caller_id)
     or public.user_is_live_host(v_call.callee_id) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'unavailable'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if exists (
    select 1
    from public.calls
    where status = 'accepted'
      and id <> v_call.id
      and (
        caller_id in (v_call.caller_id, v_call.callee_id)
        or callee_id in (v_call.caller_id, v_call.callee_id)
      )
  ) then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'unavailable'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if (
    select count(*)
    from public.profiles_private pp
    left join public.age_verifications av on av.user_id = pp.user_id
    where pp.user_id in (v_call.caller_id, v_call.callee_id)
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) < 2 then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'unavailable'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  if public.wallet_available_coins(v_call.caller_id) < v_call.price_per_minute then
    update public.calls
    set status = 'rejected', ended_at = now(), end_reason = 'insufficient_balance'
    where id = p_call_id
    returning * into v_call;
    return v_call;
  end if;

  update public.calls
  set
    status = 'accepted',
    answered_at = now(),
    billing_status = 'not_started',
    billing_started_at = null,
    billing_last_verified_at = null
  where id = p_call_id
  returning * into v_call;

  return v_call;
end;
$function$;

revoke all on function public.respond_call(uuid, boolean) from public, anon;
grant execute on function public.respond_call(uuid, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) start_live: etkin görüşme varken yayın açılamaz
-- ---------------------------------------------------------------------------

create or replace function public.start_live(
  p_title text default null,
  p_description text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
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

  -- create_call/respond_call ile aynı anahtar: arama ve yayın açma aynı
  -- kullanıcı için sırayla işlenir, eşzamanlı yarış çakışma kaçıramaz.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));

  if exists (select 1 from public.live_rooms where host_id = v_uid and status = 'live') then
    raise exception 'already_live';
  end if;

  if not public.live_host_is_eligible(v_uid) then
    raise exception 'live_unavailable';
  end if;

  -- Etkin görüşme (kabul edilmiş ya da süresi dolmamış çalan çağrı) varken
  -- yayın odası açılmaz. Eski istemci hata mesajını gösterip formda kalır.
  if exists (
    select 1
    from public.calls
    where (caller_id = v_uid or callee_id = v_uid)
      and (
        status = 'accepted'
        or (status = 'ringing' and created_at > now() - interval '45 seconds')
      )
  ) then
    raise exception 'live_call_active';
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

  -- Yayin basladi bildirimi (20270230610000 uygulanmissa): arkadaslara merkez
  -- + push. Bildirim hatasi yayini asla engellemez; yardimci yoksa atlanir.
  if to_regprocedure('public.live_start_notify_friends(uuid)') is not null then
    begin
      perform public.live_start_notify_friends(v_live.id);
    exception when others then
      raise warning 'live_start_notify_friends failed for %: %', v_live.id, sqlerrm;
    end;
  end if;

  return public.build_live_receipt(v_live.id);
end;
$function$;

revoke all on function public.start_live(text, text) from public, anon;
grant execute on function public.start_live(text, text) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230720000', 'call_live_conflict_guard')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
