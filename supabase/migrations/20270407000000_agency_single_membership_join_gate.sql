-- =============================================================================
-- 20270407000000_agency_single_membership_join_gate.sql
--
-- Talep: Bir ajansta bulunan kullanıcı başka bir ajansa katılım isteği
-- gönderemez. Ajans profilindeki aksiyon bandında "Ajansınız var, başvuru
-- yapamazsınız" düğmesi görünür; kullanıcı mevcut ajansından çıkarsa
-- (üretici kaydı terminated olunca) yeniden başvurabilir.
--
-- DEĞİŞİKLİK
--   1) agency_join_apply: aynı ajansın özel hatalarından sonra, kullanıcının
--      herhangi bir ajansta aktif ekip üyeliği (agency_members.status='active'),
--      aktif/duraklatılmış üretici kaydı (agency_creator_memberships) veya
--      aktif temsilciliği (agency_representatives) varsa
--      'user_in_agency_cannot_apply' hatası fırlatılır.
--   2) agency_public_profile: viewer payload'ına 'in_agency' eklendi ve
--      can_apply artık in_agency=false şartına bağlı. Böylece istemci,
--      düğmeyi "Ajansa katıl" yerine kilitli/açıklamalı halde çizer.
-- =============================================================================

begin;

CREATE OR REPLACE FUNCTION public.agency_join_apply(p_agency_id uuid, p_message text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_agency public.agencies;
  v_note text := nullif(btrim(coalesce(p_message, '')), '');
  v_request public.agency_join_requests;
  v_row record;
  v_applicant text := (
    select coalesce(nullif(btrim(p.first_name), ''), nullif(btrim(p.username), ''), 'A user')
      from public.profiles p where p.id = (select auth.uid())
  );
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_agency_id is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'join_request_message_too_long' using errcode = '22003';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found or v_agency.status <> 'active' then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if not coalesce(v_agency.applications_open, true) then
    raise exception 'agency_applications_closed' using errcode = '22023';
  end if;
  if v_agency.agency_user_id = v_uid then
    raise exception 'cannot_apply_to_own_agency' using errcode = '22023';
  end if;
  -- Ekip üyesi zaten ajansın personeli; üretici başvurusu yapması anlamsız.
  if exists (
    select 1 from public.agency_members m
     where m.agency_id = p_agency_id
       and m.user_id = v_uid
       and m.status = 'active'
  ) then
    raise exception 'agency_member_cannot_apply' using errcode = '22023';
  end if;
  if not public.account_is_person(v_uid) then
    raise exception 'agency_identity_cannot_apply' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.blocks b
     where (b.blocker_id = v_uid and b.blocked_id = v_agency.agency_user_id)
        or (b.blocker_id = v_agency.agency_user_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  -- Zaten bağlıysa başvuru gereksiz.
  if exists (
    select 1 from public.agency_creator_memberships cm
     where cm.agency_id = p_agency_id
       and cm.creator_user_id = v_uid
       and cm.creator_status in ('invited', 'pending_acceptance', 'active')
  ) then
    raise exception 'creator_membership_exists' using errcode = '23505';
  end if;
  -- Başka bir ajansın ekibinde, üretici kadrosunda ya da temsilciliğinde olan
  -- kişi yeni bir ajansa katılım isteği gönderemez; önce mevcut ajansından
  -- çıkması gerekir. Duraklatılmış üretici kaydı da bağ sayılır (sözleşme
  -- kapanmadı). Aynı ajansın üyelikleri yukarıdaki daha özel hatalarla döner.
  if exists (
    select 1 from public.agency_members m
     where m.user_id = v_uid
       and m.status = 'active'
  ) or exists (
    select 1 from public.agency_creator_memberships cm
     where cm.creator_user_id = v_uid
       and cm.creator_status in ('active', 'paused')
  ) or exists (
    select 1 from public.agency_representatives r
     where r.user_id = v_uid
       and r.status = 'active'
  ) then
    raise exception 'user_in_agency_cannot_apply' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.agency_join_requests jr
     where jr.agency_id = p_agency_id and jr.user_id = v_uid and jr.status = 'pending'
  ) then
    raise exception 'join_request_pending' using errcode = '23505';
  end if;
  -- Başka bir ajana münhasıran bağlıysa yeni ajansla sözleşme yapılamaz.
  if coalesce((select exclusivity_default from public.agency_settings where id = 1), true)
     and exists (
    select 1 from public.agency_creator_memberships cm
     where cm.creator_user_id = v_uid
       and cm.creator_status = 'active'
       and cm.exclusive
  ) then
    raise exception 'creator_has_exclusive_agency' using errcode = '22023';
  end if;
  -- Spam koruması: saatte en fazla 5 başvuru.
  if (
    select count(*) from public.agency_join_requests jr
     where jr.user_id = v_uid and jr.created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'join_request_rate_limited' using errcode = '22023';
  end if;

  insert into public.agency_join_requests (agency_id, user_id, message)
  values (p_agency_id, v_uid, v_note)
  returning * into v_request;

  -- Bildirim hedefleri: sahip, yöneticiler ve müdürler; başvuru sahibi kendini
  -- engellediyse o kişiye düşmez. plpgsql PERFORM deyimi FROM kabul etmediği için
  -- hedefler kayıt döngüsüyle gezilir.
  for v_row in
    select m.user_id as target_uid
      from public.agency_members m
     where m.agency_id = p_agency_id
       and m.status = 'active'
       and m.agency_role::text in ('owner', 'admin', 'manager')
       and m.user_id <> v_uid
       and not exists (
         select 1 from public.blocks b
          where b.blocker_id = v_uid and b.blocked_id = m.user_id
       )
  loop
    perform public.agency_notify(
      v_row.target_uid, p_agency_id, 'join_request',
      'New agency application',
      v_applicant || ' applied to join ' || v_agency.name || ' on Sigo.',
      jsonb_build_object(
        'request_id', v_request.id,
        'applicant_user_id', v_uid,
        'agency_name', v_agency.name,
        'message', v_note,
        -- Sistem bildirimi ana akışta data.deep_link ile yönlendirilir: yönetici
        -- bildirimden doğrudan kendi inceleme kuyruğuna düşer.
        'deep_link', '/agency/applications?agencyId=' || p_agency_id::text
      ),
      'agency-join-request:' || v_request.id::text || ':' || v_row.target_uid::text
    );
  end loop;

  perform public.agency_audit(
    p_agency_id, 'join_requested', 'agency_join_requests', v_request.id::text,
    null, jsonb_build_object('user_id', v_uid, 'has_message', v_note is not null), null, v_uid
  );

  return jsonb_build_object(
    'request_id', v_request.id,
    'agency_id', p_agency_id,
    'status', v_request.status,
    'created_at', v_request.created_at
  );
end;
$function$;

revoke all on function public.agency_join_apply(uuid, text) from public, anon;
grant execute on function public.agency_join_apply(uuid, text) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.agency_public_profile(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_as_of timestamptz := now();
  v_agency public.agencies;
  v_owner_id uuid;
  v_owner_effective uuid;
  v_member_role text;
  v_is_owner_profile boolean := false;
  v_is_member_profile boolean := false;
  v_is_member boolean := false;
  v_can_manage boolean := false;
  v_pending boolean := false;
  v_pending_id uuid;
  v_self boolean := false;
  v_in_agency boolean := false;
  v_show_team boolean;
  v_show_rates boolean;
  v_show_volume boolean;
  v_roster jsonb;
  v_staff jsonb;
  v_owner jsonb;
  v_volume jsonb;
  v_lifetime jsonb;
  v_conditions text[];
  v_conditions_met integer := 0;
  v_rank integer;
  v_rank_total integer;
  v_minutes_all bigint := 0;
  v_calls_all integer := 0;
  v_minutes_30d bigint := 0;
  v_calls_30d integer := 0;
  v_coins_all bigint := 0;
  v_coins_30d bigint := 0;
  v_active_creators integer := 0;
  v_recent_creators integer := 0;
  v_online_creators integer := 0;
  v_team_size integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    return null;
  end if;

  -- Ajansı kimlik hesabından, aktif üyelikten veya aktif temsilcilikten çöz.
  -- Kimlik eşleşmesi önceliklidir; ardından rol yetkisi ve ajans kimliği gelir.
  select a.* into v_agency
    from public.agencies a
   where a.status = 'active'
     and (
       a.agency_user_id = p_user_id
       or exists (
         select 1
           from public.agency_members m
          where m.agency_id = a.id
            and m.user_id = p_user_id
            and m.status = 'active'
       )
       or exists (
         select 1
           from public.agency_representatives r
          where r.agency_id = a.id
            and r.user_id = p_user_id
            and r.status = 'active'
       )
     )
     and (
       a.agency_user_id is null
       or exists (
         select 1
           from public.profiles pr
           join public.profiles_private pp on pp.user_id = pr.id
          where pr.id = a.agency_user_id
            and pr.discoverable
            and pp.status = 'active'
       )
     )
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p_user_id)
           or (b.blocker_id = p_user_id and b.blocked_id = v_uid)
           or (
             a.agency_user_id is not null
             and (
               (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
               or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
             )
           )
     )
   order by
     (a.agency_user_id = p_user_id) desc nulls last,
     coalesce((
       select min(case m.agency_role::text
                    when 'owner' then 1
                    when 'admin' then 2
                    when 'manager' then 3
                    when 'representative' then 4
                    when 'finance' then 5
                    when 'viewer' then 6
                    else 9
                  end)
         from public.agency_members m
        where m.agency_id = a.id
          and m.user_id = p_user_id
          and m.status = 'active'
     ), 7) asc,
     a.id
   limit 1;

  if v_agency.id is null then
    return null;
  end if;

  v_show_team := coalesce(v_agency.show_team, true);
  v_show_rates := coalesce(v_agency.show_rates, true);
  v_show_volume := coalesce(v_agency.show_volume, true);
  v_self := coalesce(v_agency.agency_user_id = v_uid, false);

  -- Profilin bu ajansla ilişkisi: aktif ekip üyeliği (her rol) ya da aktif
  -- temsilcilik. Kimlik hesabı ayrı yoldan çözülür; üyeliği yoksa rolü null.
  select m.agency_role::text into v_member_role
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = p_user_id
     and m.status = 'active'
   limit 1;

  if v_member_role is null then
    select 'representative' into v_member_role
      from public.agency_representatives r
     where r.agency_id = v_agency.id
       and r.user_id = p_user_id
       and r.status = 'active'
     limit 1;
  end if;

  v_is_member_profile := v_member_role is not null;
  v_is_owner_profile := coalesce(v_member_role = 'owner', false);

  select m.user_id into v_owner_id
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active'
     and m.agency_role::text = 'owner'
   order by m.joined_at nulls last, m.created_at nulls last, m.id
   limit 1;

  v_owner_effective := coalesce(v_owner_id, v_agency.owner_user_id, v_agency.agency_user_id);

  select count(*) > 0 into v_is_member
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active';

  -- Vitrindeki "ismi düzenle" girişi yalnızca ajans sahibi/yöneticisi için çizilir.
  select count(*) > 0 into v_can_manage
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active'
     and m.agency_role::text in ('owner', 'admin');

  select jr.id into v_pending_id
    from public.agency_join_requests jr
   where jr.agency_id = v_agency.id
     and jr.user_id = v_uid
     and jr.status = 'pending'
   order by jr.created_at desc
   limit 1;
  v_pending := v_pending_id is not null;

  -- İzleyici herhangi bir ajansta çalışan/üretici/temsilci olarak bağlı mı?
  -- Bağlı kişi başka bir ajansa katılım isteği gönderemez; ajanstan çıkınca
  -- (üyelik active/terminated olunca) bu bayrak kalkar ve başvuru açılır.
  v_in_agency :=
    exists (
      select 1 from public.agency_members m
       where m.user_id = v_uid
         and m.status = 'active'
    )
    or exists (
      select 1 from public.agency_creator_memberships cm
       where cm.creator_user_id = v_uid
         and cm.creator_status in ('active', 'paused')
    )
    or exists (
      select 1 from public.agency_representatives r
       where r.user_id = v_uid
         and r.status = 'active'
    );

  -- Kişiler kümesi: aktif ekip ∪ aktif yaratıcı kayıtları (tekil).
  -- Tüm zamanlar sıfırlanmaz; ajansın başlangıcından bu yana birikir.
  -- Yalnızca dakika / görüşme / brüt coin cirosu okunur; net kazanç,
  -- komisyon, bakiye ve ödeme bilgisi hiç okunmaz.
  with people as (
    select m.user_id
      from public.agency_members m
     where m.agency_id = v_agency.id
       and m.status = 'active'
    union
    select cm.creator_user_id
      from public.agency_creator_memberships cm
     where cm.agency_id = v_agency.id
       and cm.creator_status = 'active'
  ),
  ca as (
    select (coalesce(sum(c.billed_seconds) filter (where coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_all,
           count(*) filter (where c.status = 'ended')::int as calls_all,
           (coalesce(sum(c.billed_seconds) filter (where c.ended_at >= v_as_of - interval '30 days' and coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_30d,
           count(*) filter (where c.status = 'ended' and c.ended_at >= v_as_of - interval '30 days')::int as calls_30d
      from public.calls c
     where c.callee_id in (select user_id from people)
  ),
  ea as (
    select coalesce(sum(el.gross_coins), 0)::bigint as coins_all,
           coalesce(sum(el.gross_coins) filter (where el.created_at >= v_as_of - interval '30 days'), 0)::bigint as coins_30d
      from public.earnings_ledger el
     where el.user_id in (select user_id from people)
       and el.status in ('pending', 'available', 'paid')
  )
  select ca.minutes_all, ca.calls_all, ca.minutes_30d, ca.calls_30d, ea.coins_all, ea.coins_30d
    into v_minutes_all, v_calls_all, v_minutes_30d, v_calls_30d, v_coins_all, v_coins_30d
    from ca cross join ea;

  select count(*)::int into v_active_creators
    from public.agency_creator_memberships cm
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active';

  select count(*)::int into v_recent_creators
    from public.agency_creator_memberships cm
    join public.user_presence up on up.user_id = cm.creator_user_id
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active'
     and up.last_seen_at > v_as_of - interval '30 days';

  select count(*)::int into v_online_creators
    from public.agency_creator_memberships cm
    join public.user_presence up on up.user_id = cm.creator_user_id
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active'
     and up.last_seen_at > v_as_of - interval '2 minutes';

  select count(*)::int into v_team_size
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active';

  v_conditions := public.agency_conditions(
    v_agency.verification_status::text = 'verified',
    coalesce(v_agency.applications_open, true),
    v_team_size,
    v_active_creators,
    v_minutes_all,
    v_coins_all,
    (v_minutes_30d > 0 or v_recent_creators > 0)
  );
  v_conditions_met := coalesce(cardinality(v_conditions), 0);

  if v_show_volume then
    v_volume := jsonb_build_object(
      'minutes_30d', v_minutes_30d,
      'calls_30d', v_calls_30d,
      'coins_30d', v_coins_30d
    );
    v_lifetime := jsonb_build_object(
      'minutes_all', v_minutes_all,
      'calls_all', v_calls_all,
      'coins_all', v_coins_all
    );
  else
    v_volume := null;
    v_lifetime := null;
  end if;

  -- Varsayılan (score) sıralamadaki yer; listelenmeyen ajanslarda null.
  select r.rk, r.rt
    into v_rank, v_rank_total
    from (
      select s.agency_id,
             row_number() over (
               order by s.conditions_met desc,
                        s.minutes_all desc,
                        s.coins_all desc,
                        s.active_creators desc,
                        s.team_size desc,
                        lower(s.name) asc,
                        s.agency_id asc
             ) as rk,
             count(*) over () as rt
        from public.agency_rank_source(v_uid) s
    ) r
   where r.agency_id = v_agency.id;

  -- Sahip kartı (ekip listesi kapalı olsa da ajansın sahibi görünür).
  select jsonb_build_object(
           'user_id', p.id,
           'username', p.username,
           'display_name', nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
           'avatar_url', p.avatar_url,
           'is_online', coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false),
           'price_per_minute', case when v_show_rates then p.price_per_minute else null::smallint end,
           'minutes_all', case when v_show_volume then coalesce((
                  select (sum(cc.billed_seconds) / 60)::bigint
                    from public.calls cc
                   where cc.callee_id = p.id
                     and coalesce(cc.billed_seconds, 0) > 0
                ), 0) else null end,
           'coins_all', case when v_show_volume then coalesce((
                  select sum(el.gross_coins)::bigint
                    from public.earnings_ledger el
                   where el.user_id = p.id
                     and el.status in ('pending', 'available', 'paid')
                ), 0) else null end
         )
    into v_owner
    from public.profiles p
    left join public.user_presence up on up.user_id = p.id
   where p.id = v_owner_effective;

  if v_show_team then
    -- Ekip (staff): agency_members aktif üyeleri; sahip en başta.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', s.id,
             'role', s.role,
             'username', s.username,
             'display_name', s.display_name,
             'avatar_url', s.avatar_url,
             'is_online', s.is_online,
             'price_per_minute', s.price_per_minute,
             'minutes_30d', s.minutes_30d,
             'calls_30d', s.calls_30d,
             'coins_30d', s.coins_30d,
             'minutes_all', s.minutes_all,
             'calls_all', s.calls_all,
             'coins_all', s.coins_all,
             'joined_at', s.joined_at
           ) order by s.role_prio, s.is_online desc, s.seen_at desc nulls last, s.username), '[]'::jsonb)
      into v_staff
      from (
        select m.user_id,
               m.agency_role::text as role,
               case m.agency_role::text
                 when 'owner' then 0
                 when 'admin' then 1
                 else 2
               end as role_prio,
               p.id,
               p.username,
               nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), '') as display_name,
               p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_all,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                    ), 0) else null end as calls_all,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_all,
               to_char(coalesce(m.joined_at, m.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as joined_at
          from public.agency_members m
          join public.profiles p on p.id = m.user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where m.agency_id = v_agency.id
           and m.status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by role_prio, is_online desc, seen_at desc nulls last, p.username
         limit 24
      ) s;

    -- Yaratıcılar: aktif yaratıcı kayıtları; tüm zamanlar alanları eklendi.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', c.id,
             'username', c.username,
             'display_name', c.first_name,
             'avatar_url', c.avatar_url,
             'is_online', c.is_online,
             'price_per_minute', c.price_per_minute,
             'minutes_30d', c.minutes_30d,
             'calls_30d', c.calls_30d,
             'coins_30d', c.coins_30d,
             'minutes_all', c.minutes_all,
             'calls_all', c.calls_all,
             'coins_all', c.coins_all
           ) order by c.is_online desc, c.seen_at desc nulls last), '[]'::jsonb)
      into v_roster
      from (
        select p.id, p.username, p.first_name, p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_all,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                    ), 0) else null end as calls_all,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_all
          from public.agency_creator_memberships cm
          join public.profiles p on p.id = cm.creator_user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by up.last_seen_at desc nulls last
         limit 24
      ) c;
  else
    v_staff := null;
    v_roster := null;
  end if;

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_user_id', v_agency.agency_user_id,
    'owner_user_id', v_owner_effective,
    'is_owner_profile', v_is_owner_profile,
    'is_member_profile', v_is_member_profile,
    'member_role', v_member_role,
    'name', v_agency.name,
    'slug', v_agency.slug,
    'username', (select pr.username from public.profiles pr where pr.id = v_agency.agency_user_id),
    'logo_url', v_agency.logo_url,
    'cover_url', v_agency.cover_url,
    'public_bio', nullif(btrim(coalesce(nullif(btrim(coalesce(v_agency.public_bio, '')), ''),
                                        coalesce(v_agency.description, ''), '')), ''),
    'website_url', v_agency.website_url,
    'country_code', v_agency.country_code,
    'agency_level', v_agency.agency_level,
    'verification_status', v_agency.verification_status::text,
    'listing_enabled', coalesce(v_agency.listing_enabled, true),
    'applications_open', coalesce(v_agency.applications_open, true),
    'rank', v_rank,
    'rank_total', v_rank_total,
    'conditions', to_jsonb(v_conditions),
    'conditions_met', v_conditions_met,
    'conditions_total', 7,
    'visibility', jsonb_build_object(
      'show_team', v_show_team,
      'show_rates', v_show_rates,
      'show_volume', v_show_volume
    ),
    'highlights', coalesce(v_agency.highlights, '[]'::jsonb),
    'owner', v_owner,
    'metrics', jsonb_build_object(
      'active_creators', v_active_creators,
      'recent_creators', v_recent_creators,
      'online_creators', v_online_creators,
      'team_size', v_team_size
    ),
    'volume', v_volume,
    'lifetime', v_lifetime,
    'viewer', jsonb_build_object(
      'is_member', v_is_member,
      'is_self', v_self,
      'can_manage', v_can_manage,
      'has_pending_request', v_pending,
      'pending_request_id', v_pending_id,
      'in_agency', v_in_agency,
      'can_apply', (
        not v_self
        and not v_is_member
        and not v_in_agency
        -- Bekleyen başvurusu olan yeniden başvurmaz: agency_join_apply onu
        -- join_request_pending ile reddediyor, payload da aynı şeyi söylemeli.
        and not v_pending
        and coalesce(v_agency.applications_open, true)
        and public.account_is_person(v_uid)
      )
    ),
    'staff', v_staff,
    'creators', v_roster
  );
end;
$function$;

revoke all on function public.agency_public_profile(uuid) from public, anon;
grant execute on function public.agency_public_profile(uuid) to authenticated, service_role;

comment on function public.agency_public_profile(uuid) is
  'Ajans vitrin verisi: profil kimliğini (kimlik hesabı, aktif üye veya aktif temsilci) ajansa çözer; sahip, ekip, yaratıcılar, tüm zamanlar + son 30 gün istatistikleri, sıralama şartları ve sıra ile döner; viewer.in_agency herhangi bir ajansta bağlı olmayı, can_apply ise başvuru uygunluğunu söyler.';

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270407000000', 'agency_single_membership_join_gate')
on conflict (version) do nothing;

commit;
