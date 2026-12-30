-- 20270524000000_friends_live_restrict_presence_story.sql
-- Arkadaşlar ekranı canlandırma:
--   1) user_contact_restrictions: sessiz kısıt (kişi seni mesajla/aramayla rahatsız edemez;
--      arkadaşlık ve sohbet geçmişi korunur, karşı tarafa bildirilmez). Yazma yalnızca RPC ile.
--   2) restrict_contact / unrestrict_contact: kullanıcı çağrılabilir RPC'ler.
--   3) messaging_assert_not_blocked / create_call / respond_call: kısıt kapısı eklendi.
--   4) friend_list: friends dalına çevrimiçi, son görülme (gizlilik saygılı), aktif story
--      (ilk story id + okunmamış), kısıt durumu ve ad/soyad alanları eklendi.
-- Canlı gövdeler .tmp/friends-live dökümlerinden birebir alınmış, yalnızca ekleme yapılmıştır.

-- 1) Sessiz kısıt tablosu
create table if not exists public.user_contact_restrictions (
  restricter_id uuid not null references auth.users (id) on delete cascade,
  restricted_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (restricter_id, restricted_id),
  constraint user_contact_restrictions_not_self check (restricter_id <> restricted_id)
);

create index if not exists user_contact_restrictions_restricted_idx
  on public.user_contact_restrictions (restricted_id);

alter table public.user_contact_restrictions enable row level security;

revoke all on public.user_contact_restrictions from public, anon, authenticated;
grant select (restricter_id, restricted_id, created_at) on public.user_contact_restrictions to authenticated;

create policy user_contact_restrictions_select_own_or_admin
  on public.user_contact_restrictions for select to authenticated
  using (restricter_id = (select auth.uid()) or public.is_admin());

-- 2) Kullanıcı RPC'leri: kısıtla / kısıtlamayı kaldır
create or replace function public.restrict_contact(p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_target_id is null or p_target_id = v_uid then
    raise exception 'invalid_target';
  end if;
  if not exists (select 1 from public.profiles pr where pr.id = p_target_id) then
    raise exception 'target_not_found';
  end if;
  insert into public.user_contact_restrictions (restricter_id, restricted_id)
  values (v_uid, p_target_id)
  on conflict (restricter_id, restricted_id) do nothing;
end;
$$;

revoke all on function public.restrict_contact(uuid) from public, anon;
grant execute on function public.restrict_contact(uuid) to authenticated, service_role;

create or replace function public.unrestrict_contact(p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from public.user_contact_restrictions r
  where r.restricter_id = v_uid
    and r.restricted_id = p_target_id;
end;
$$;

revoke all on function public.unrestrict_contact(uuid) from public, anon;
grant execute on function public.unrestrict_contact(uuid) to authenticated, service_role;

-- 3a) Mesaj/hediye/sohbet kapısı: kısıtlayan (p_b), kısıtladığından (p_a) geleni reddeder.
create or replace function public.messaging_assert_not_blocked(p_a uuid, p_b uuid)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b)
       or (blocker_id = p_b and blocked_id = p_a)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  -- Sessiz kısıt: alıcı göndereni kısıtladıysa mesaj/hediye işlemi ve yeni sohbet engellenir.
  if exists (
    select 1 from public.user_contact_restrictions r
    where r.restricter_id = p_b and r.restricted_id = p_a
  ) then
    raise exception 'restricted' using errcode = '42501';
  end if;
end;
$$;

-- 3b) Arama başlatma: aranan kişi arayanı kısıtladıysa çağrı hiç kurulmaz.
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
  v_state jsonb;
  v_welcome smallint := 0;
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

  -- Sessiz kısıt: aranan kişi arayanı kısıtladıysa çağrı çalmaz, bildirim gitmez.
  if exists (
    select 1
    from public.user_contact_restrictions r
    where r.restricter_id = p_callee_id
      and r.restricted_id = v_uid
  ) then
    raise exception 'restricted';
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

  -- Hoş geldin araması: yeni hesap ilk görüşmesinde dakikanın bedelini
  -- odemezse de arayabilir; buradaki kontrol yalnizca okuma yapar, hak
  -- arama satiri kurulurken ayrilir.
  v_state := public.welcome_call_state(v_uid, p_callee_id);
  if coalesce((v_state ->> 'eligible')::boolean, false) then
    v_welcome := coalesce((v_state ->> 'minutes')::smallint, 0);
  end if;

  if v_welcome = 0 and public.wallet_available_coins(v_uid) < v_price then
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

  -- Hak ancak arama gercekten kuruluyken ayrilir; boylece megul/red
  -- denenmeleri hos geldin dakikalarini tuketmez.
  if v_welcome > 0 then
    v_welcome := public.welcome_call_reserve(v_uid, p_callee_id, v_price);
    -- Rezervasyon bu anda reddedilirse (yaris durumunda baska arama hakki
    -- tuketmis olabilir) bakiye kapiyasi yeniden uygulanir.
    if v_welcome = 0 and public.wallet_available_coins(v_uid) < v_price then
      raise exception 'insufficient_balance';
    end if;
  end if;

  insert into public.calls (
    room_name, caller_id, callee_id, price_per_minute, welcome_minutes
  )
  values (
    'six7_' || replace(gen_random_uuid()::text, '-', ''),
    v_uid,
    p_callee_id,
    v_price,
    v_welcome
  )
  returning * into v_call;

  if v_welcome > 0 then
    perform public.welcome_call_attach(v_call.id, v_uid);
  end if;

  return v_call;
end
$function$;

revoke all on function public.create_call(uuid) from public, anon;
grant execute on function public.create_call(uuid) to authenticated, service_role;

-- 3c) Arama yanıtı: çağrı çalarken aranan arayanı kısıtladıysa kabul edilmez.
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

  -- Sessiz kısıt: aranan, arayanı kısıtladıysa çağrı kabul edilmez.
  if exists (
    select 1
    from public.user_contact_restrictions r
    where r.restricter_id = v_call.callee_id
      and r.restricted_id = v_call.caller_id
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

  -- Platformun kapattigi dakikalar arayanin bakiyesinden bagimsizdir.
  if coalesce(v_call.welcome_minutes, 0) = 0
     and public.wallet_available_coins(v_call.caller_id) < v_call.price_per_minute then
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
end
$function$;

revoke all on function public.respond_call(uuid, boolean) from public, anon;
grant execute on function public.respond_call(uuid, boolean) to authenticated, service_role;

-- 4) Arkadaş listesi: çevrimiçi / son görülme / story / kısıt / ad-soyad
create or replace function public.friend_list(p_kind text default 'friends')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_kind not in ('friends', 'incoming', 'outgoing') then
    raise exception 'invalid_kind';
  end if;

  if p_kind = 'friends' then
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.responded_at as created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'first_name', pr.first_name,
          'last_name', pr.last_name,
          'avatar_url', pr.avatar_url,
          'avatar_character', pr.avatar_character,
          'relation_kind', f.relation_kind,
          'since', f.responded_at,
          'state', 'friends',
          -- Çevrimiçi: son kalp atışı 2 dakikadan tazeyse (touch_presence ile aynı eşik).
          'is_online', coalesce(up.last_seen_at > now() - interval '2 minutes', false),
          -- Son görülme yalnızca kişi paylaşmayı açtıysa döner.
          'last_seen_at', case when coalesce(pp.show_last_seen, false) then up.last_seen_at else null end,
          'has_story', st.story_count > 0,
          'story_unseen', st.unseen_count > 0,
          'story_first_id', st.first_id,
          'restricted', exists (
            select 1
            from public.user_contact_restrictions r
            where r.restricter_id = v_uid
              and r.restricted_id = pr.id
          )
        ) as item
      from public.friendships f
      join public.profiles pr
        on pr.id = case when f.requester_id = v_uid then f.addressee_id else f.requester_id end
      left join public.profiles_private pp on pp.user_id = pr.id
      left join public.user_presence up on up.user_id = pr.id
      left join lateral (
        select
          count(*)::int as story_count,
          count(*) filter (
            where not exists (
              select 1
              from public.story_views sv
              where sv.story_id = s.id
                and sv.viewer_id = v_uid
            )
          )::int as unseen_count,
          (array_agg(s.id order by s.created_at asc, s.id asc))[1] as first_id
        from public.stories s
        where s.user_id = pr.id
          and s.status = 'visible'
          and s.expires_at > now()
          and public.story_visible_to(s.user_id, v_uid)
      ) st on true
      where f.status = 'accepted'
        and (f.requester_id = v_uid or f.addressee_id = v_uid)
        and not public.account_is_hidden(pr.id)
    ) s;
  elsif p_kind = 'incoming' then
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'first_name', pr.first_name,
          'last_name', pr.last_name,
          'avatar_url', pr.avatar_url,
          'avatar_character', pr.avatar_character,
          'relation_kind', f.relation_kind,
          'created_at', f.created_at,
          'state', 'incoming'
        ) as item
      from public.friendships f
      join public.profiles pr on pr.id = f.requester_id
      where f.status = 'pending' and f.addressee_id = v_uid
        and not public.account_is_hidden(pr.id)
    ) s;
  else
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'first_name', pr.first_name,
          'last_name', pr.last_name,
          'avatar_url', pr.avatar_url,
          'avatar_character', pr.avatar_character,
          'relation_kind', f.relation_kind,
          'created_at', f.created_at,
          'state', 'outgoing'
        ) as item
      from public.friendships f
      join public.profiles pr on pr.id = f.addressee_id
      where f.status = 'pending' and f.requester_id = v_uid
        and not public.account_is_hidden(pr.id)
    ) s;
  end if;

  return jsonb_build_object('items', coalesce(v_items, '[]'::jsonb));
end;
$function$;

revoke all on function public.friend_list(text) from public, anon;
grant execute on function public.friend_list(text) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270524000000', 'friends_live_restrict_presence_story')
on conflict (version) do update set name = excluded.name;
