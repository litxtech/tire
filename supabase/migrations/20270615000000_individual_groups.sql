-- ===========================================================================
-- BİREYSEL GRUPLAR · Tam grup sistemi (ajans gerektirmeyen)
--
-- Amaç: Ajans hesabı olmayan bireysel kullanıcılar da kendi gruplarını
-- kurabilsin; grup sahibi (yönetici) + moderatör hiyerarşisi, üye ekleme /
-- çıkarma, fotoğraf-video paylaşımı, üye çevrimiçi/son görülme bilgisi,
-- mesaj başına "görenler / görmeyenler" akışı uçtan uca çalışsın.
--
-- Mevcut odalar altyapısı (20270229640000_agency_group_chats.sql ve devamı)
-- zaten medya, sabitleme, okundu makbuzu, çevrimiçi bilgisi (group_members)
-- ve moderasyon RPC'lerini içeriyor. Bu göç yalnızca bireysel kullanım için
-- eksik/hatalı olan parçaları düzeltir (canlı tanımlar esas alınmıştır):
--
--   1. `group_create`  : serbest grubu platform yöneticisi şartından çıkarır.
--                        Grup sahibi artık kuran bireysel kullanıcıdır (owner,
--                        rank 4); @sigo resmî hesabı bireysel gruba eklenmez.
--                        Kötüye kullanıma karşı kota: en fazla 20 aktif sahip
--                        olunan bireysel grup ve 24 saatte 5 yeni grup
--                        (platform yöneticileri muaf). İlk mesaj sistem notu
--                        değil sahibin normal mesajıdır (zaman damgası, push,
--                        okunmamış sayısı normal akar). Ajans odası davranışı
--                        birebir korunur.
--   2. `messaging_room_is_personal` (iç yardımcı): ajanssız, platform dışı,
--                        sistem odası olmayan serbest grup mu? Yeni eklenen
--                        üyelere varsayılan bildirim modu: bireysel grupta
--                        'all' (her mesaj), ajans/sistem odalarında 'mentions'
--                        (mevcut davranış).
--   3. `group_add_members`, `group_join_by_code`, `group_decide_join`:
--                        bireysel grupta yeni üyeyi 'all' moduyla ekler; kota
--                        / cinsiyet / yayıncı odası kapıları korunur.
--   4. `group_set_role` : yetki yükseltme açığı kapatılır. Moderatör (rank 3)
--                        sahibi (rank 4) düşüremez; hiç kimse kendini sahip
--                        dışı role çekip grubu sahipsiz bırakamaz; sahiplik
--                        yalnız mevcut sahibin devriyle el değiştirir. Sahip
--                        olmayan rol değişiklikleri eşit/alt kıdemle sınırlı
--                        ve hedefin aktif üye olması şarttır.
--   5. `group_leave`    : sahip ayrılırsa sahiplik ajans kimliği -> en kıdemli
--                        moderatör -> en kıdemli aktif üye sırasıyla devredilir
--                        (@sigo son tercih); kimse kalmadıysa oda arşivlenir.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) İç yardımcı: serbest (bireysel) grup mu?
--    Ajans odası, birebir sohbet, platform/sistem odaları (Sigo Ajanslar,
--    Yayıncılar, Mahkeme, Denetim) kapsam dışıdır.
-- ---------------------------------------------------------------------------
create or replace function public.messaging_room_is_personal(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
  select exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and c.kind = 'group'
      and c.agency_id is null
      and not coalesce(c.is_platform, false)
      and coalesce(c.settings ->> 'system_room', '') = ''
  );
$function$;

comment on function public.messaging_room_is_personal(uuid) is
  'Ajanssız, platform dışı serbest grup mu? (bireysel grupların varsayılan bildirim üretimi için iç yardımcı)';

-- ---------------------------------------------------------------------------
-- 2) group_create — bireysel grup kurma açılır
-- ---------------------------------------------------------------------------
create or replace function public.group_create(
  p_title text,
  p_avatar_url text default null,
  p_agency_id uuid default null,
  p_member_ids uuid[] default '{}',
  p_admin_ids uuid[] default '{}',
  p_kind text default 'group',
  p_is_primary boolean default false,
  p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_agency uuid;
  v_official uuid := public.official_account_user('sigo');
  v_conv uuid;
  v_kind text := case when p_kind in ('group', 'agency') then p_kind else 'group' end;
  v_added jsonb := '[]'::jsonb;
  v_members jsonb := '[]'::jsonb;
  v_primary boolean := false;
  v_open integer;
  v_limit integer;
  v_is_admin boolean := public.admin_has_permission(v_uid, 'agencies.manage');
  v_owner uuid;
  v_member_notif text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_title is null or char_length(v_title) > 80 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  -- Askıya alınmış / silinmiş hesap yeni grup açamaz.
  if exists (
    select 1 from public.profiles_private pp
    where pp.user_id = v_uid and pp.status <> 'active'
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_kind = 'agency' then
    if p_agency_id is null then
      raise exception 'agency_required' using errcode = '22023';
    end if;
  end if;

  if v_kind = 'agency' then
    -- Ajans odası: çağıran o ajansın yöneticisi (veya platform) olmalı.
    v_agency := public.agency_room_actor_agency(v_uid, p_agency_id, 'create');
    if v_agency is null then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  else
    -- Bireysel (serbest) grup: her aktif hesap kurabilir. Platform yöneticisi
    -- değilse makul kota uygulanır (kötüye kullanım / spam grubu engeli).
    v_agency := null;
    if not v_is_admin then
      select count(*)::int into v_open
      from public.conversations c
      where c.kind = 'group'
        and c.agency_id is null
        and not coalesce(c.is_platform, false)
        and c.archived_at is null
        and c.owner_user_id = v_uid;
      if v_open >= 20 then
        raise exception 'group_limit_reached' using errcode = '42501';
      end if;
      if (
        select count(*)::int from public.conversations c
        where c.kind = 'group'
          and c.agency_id is null
          and not coalesce(c.is_platform, false)
          and c.created_at > now() - interval '24 hours'
          and (c.created_by = v_uid or c.owner_user_id = v_uid)
      ) >= 5 then
        raise exception 'group_daily_limit' using errcode = '42501';
      end if;
    end if;
  end if;

  if v_kind = 'agency' then
    -- Kota, ajansın KENDİ açtığı odaları sayar. Platformun otomatik kurduğu
    -- resmî oda (is_primary) hak olarak gelir ve kotadan düşmez.
    select count(*)::int into v_open
    from public.conversations c
    where c.agency_id = v_agency and c.archived_at is null and not c.is_primary;

    select greatest(coalesce(a.group_limit, 50), 1) into v_limit
    from public.agencies a where a.id = v_agency;

    if v_open >= v_limit then
      raise exception 'group_limit_reached' using errcode = '42501';
    end if;
    if (
      select count(*)::int from public.conversations c
      where c.agency_id = v_agency and not c.is_primary
        and c.created_at > now() - interval '24 hours'
    ) >= 10 then
      raise exception 'group_daily_limit' using errcode = '42501';
    end if;

    -- Ana oda yalnız boşsa verilir (partial unique tek resmî odaya izin verir).
    v_primary := coalesce(p_is_primary, false) and not exists (
      select 1 from public.conversations c
      where c.agency_id = v_agency and c.is_primary and c.archived_at is null
    );
  end if;

  -- Ajans odasının sahibi platformdur (@sigo); bireysel grubun sahibi kuran
  -- kişinin kendisidir.
  v_owner := case when v_kind = 'agency' then v_official else v_uid end;
  v_member_notif := case when v_kind = 'agency' then 'mentions' else 'all' end;

  insert into public.conversations (
    kind, title, avatar_url, owner_user_id, agency_id, settings,
    is_primary, is_platform, member_limit, created_by_admin, created_by
  )
  values (
    v_kind,
    left(v_title, 80),
    case when p_avatar_url like 'https://%' then left(btrim(p_avatar_url), 512) else null end,
    v_owner,
    case when v_kind = 'agency' then v_agency else null end,
    jsonb_build_object(
      'can_send', 'all',
      'slow_mode_seconds', 0,
      'allow_media', true,
      'allow_member_list', true,
      'announcement_only', false
    ),
    v_primary,
    false,
    case when v_kind = 'agency' then 500 else 200 end,
    v_is_admin,
    v_uid
  )
  returning id into v_conv;

  if v_kind = 'agency' then
    -- Lider platform; çağıran yönetici; ajans türünde ajans kimliği yönetici.
    perform public.messaging_room_add(v_conv, v_official, 'owner', 'all', 'platform');
    perform public.messaging_room_add(v_conv, v_uid, 'admin', 'all', 'creator');
    perform public.messaging_room_add(
      v_conv,
      (select a.agency_user_id from public.agencies a where a.id = v_agency),
      'admin', 'all', 'identity'
    );
  else
    -- Bireysel grup: kuran kişi sahiptir; resmî hesap otomatik eklenmez.
    perform public.messaging_room_add(v_conv, v_uid, 'owner', 'all', 'creator');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('user_id', u, 'state', s)), '[]'::jsonb) into v_added
  from (
    select u, public.messaging_room_add(v_conv, u, 'admin', v_member_notif, 'manual') as s
    from unnest(coalesce(p_admin_ids, '{}'::uuid[])) as u
    where u is not null and u <> v_official and u <> v_uid
  ) a_rows;

  select coalesce(jsonb_agg(jsonb_build_object('user_id', u, 'state', s)), '[]'::jsonb) into v_members
  from (
    select u, public.messaging_room_add(v_conv, u, 'member', v_member_notif, 'manual') as s
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as u
    where u is not null and u <> v_official and u <> v_uid
  ) m_rows;

  perform public.messaging_room_audit(v_conv, v_uid, 'create', null, null, null,
    jsonb_build_object('title', left(v_title, 80), 'kind', v_kind, 'agency_id', v_agency));

  if nullif(btrim(coalesce(p_message, '')), '') is not null then
    if v_kind = 'agency' then
      perform public.messaging_room_system(v_conv, v_official, p_message);
    else
      -- Bireysel grupta ilk mesaj sahibin normal mesajıdır: zaman çizelgesinde
      -- görünür, okunmamış sayılır ve bildirim tetikler.
      perform public.send_message(
        v_conv,
        gen_random_uuid(),
        left(btrim(coalesce(p_message, '')), 4000),
        'text',
        null,
        null
      );
    end if;
  end if;

  return jsonb_build_object(
    'conversation_id', v_conv,
    'room', public.messaging_room_of(v_conv, v_uid)
      || jsonb_build_object('invite_code', (select c.invite_code from public.conversations c where c.id = v_conv)),
    'admins', v_added,
    'members', v_members
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3) group_add_members — bireysel grupta yeni üye her mesajdan haberdar olur
-- ---------------------------------------------------------------------------
create or replace function public.group_add_members(
  p_conversation_id uuid,
  p_user_ids uuid[],
  p_role text default 'member'
)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_agency uuid;
  v_free boolean;
  v_target uuid;
  v_state text;
  v_out jsonb := '[]'::jsonb;
  v_role text := case when p_role in ('admin', 'member', 'guest') then p_role else 'member' end;
  v_notif text := case when public.messaging_room_is_personal(p_conversation_id) then 'all' else 'mentions' end;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if (v_room ->> 'archived') = 'true' then
    raise exception 'room_closed' using errcode = '42501';
  end if;

  v_agency := (v_room ->> 'agency_id')::uuid;
  v_free := v_agency is null
    or public.messaging_role_rank(v_room ->> 'role') >= 4
    or public.admin_has_permission(v_uid, 'agencies.manage');

  foreach v_target in array coalesce(p_user_ids, '{}'::uuid[])
  loop
    if v_target is null then
      continue;
    end if;
    if exists (
      select 1 from public.profiles_private pp
      where pp.user_id = v_target and pp.status <> 'active'
    ) then
      v_out := v_out || jsonb_build_object('user_id', v_target, 'state', 'unavailable');
      continue;
    end if;

    if not v_free and not exists (
      select 1 from public.agency_members am
      where am.agency_id = v_agency and am.user_id = v_target and am.status = 'active'
      union all
      select 1 from public.agency_creator_memberships acm
      where acm.agency_id = v_agency and acm.creator_user_id = v_target
        and acm.creator_status = 'active'
    ) then
      v_out := v_out || jsonb_build_object('user_id', v_target, 'state', 'not_affiliated');
      continue;
    end if;

    v_state := public.messaging_room_add(p_conversation_id, v_target, v_role, v_notif, 'manual');
    v_out := v_out || jsonb_build_object('user_id', v_target, 'state', v_state);

    if v_state in ('added', 'revived') then
      perform public.messaging_room_system(
        p_conversation_id, v_uid,
        coalesce(
          (select nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '') || ' '
           from public.profiles pr where pr.id = v_target),
          (select '@' || pr.username || ' ' from public.profiles pr where pr.id = v_target),
          ''
        ) || case
          when (select coalesce(pp.language = 'tr', true) from public.profiles_private pp where pp.user_id = v_target)
            then 'odaya katıldı.'
          else 'joined the room.'
        end
      );
    end if;
  end loop;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'add_members', null, null, null,
    jsonb_build_object('user_ids', to_jsonb(coalesce(p_user_ids, '{}'::uuid[])), 'role', v_role));

  return jsonb_build_object('ok', true, 'conversation_id', p_conversation_id, 'result', v_out);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) group_join_by_code — davet koduyla katılan bireysel üye 'all' modu alır
--    (Yayıncılar odasının erkeklere kapalı kapısı korunur.)
-- ---------------------------------------------------------------------------
create or replace function public.group_join_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_room jsonb;
  v_state text;
  v_notif text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select c.id into v_conv
  from public.conversations c
  where c.invite_code = btrim(coalesce(p_code, ''))
    and c.kind <> 'direct'
    and c.archived_at is null
  limit 1;
  if v_conv is null then
    raise exception 'invalid_code' using errcode = '22023';
  end if;

  -- Odalar açık dizin değildir: yalnız davet kodu/ekleme ile girilir (§11.7).
  -- "Sigo Yayıncılar" odası erkeklere kapalıdır.
  if public.publishers_room_gender_blocked(v_uid)
     and exists (
       select 1 from public.conversations c
       where c.id = v_conv
         and coalesce(c.settings ->> 'system_room', '') = 'publishers'
     ) then
    raise exception 'room_restricted' using errcode = '42501';
  end if;

  v_room := public.messaging_room_of(v_conv, v_uid);
  if (v_room ->> 'banned') = 'true' then
    raise exception 'room_banned' using errcode = '42501';
  end if;

  v_notif := case when public.messaging_room_is_personal(v_conv) then 'all' else 'mentions' end;
  v_state := public.messaging_room_add(v_conv, v_uid, 'member', v_notif, 'code');
  if v_state = 'overflow' then
    raise exception 'room_full' using errcode = '42501';
  end if;
  if v_state = 'gender_blocked' then
    raise exception 'room_restricted' using errcode = '42501';
  end if;

  perform public.messaging_room_audit(v_conv, v_uid, 'join_request', v_uid, null, 'code',
    jsonb_build_object('state', v_state));
  perform public.messaging_room_system(v_conv, v_uid,
    coalesce(
      (select nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '')
       from public.profiles pr where pr.id = v_uid),
      (select pr.username from public.profiles pr where pr.id = v_uid),
      'Bir kullanıcı'
    ) || ' davet bağlantısıyla odaya katıldı.');

  return jsonb_build_object('ok', true, 'conversation_id', v_conv, 'state', v_state,
    'room', public.messaging_room_of(v_conv, v_uid));
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) group_decide_join — onaylanan katılma isteği bireysel grupta 'all' alır
-- ---------------------------------------------------------------------------
create or replace function public.group_decide_join(p_request_id uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_req public.group_join_requests;
  v_state text;
  v_approve boolean := coalesce(p_approve, false);
  v_system_room text;
  v_notif text;
begin
  select * into v_req from public.group_join_requests where id = p_request_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_room_assert(v_req.conversation_id, v_uid, 'admin');

  select coalesce(c.settings ->> 'system_room', '') into v_system_room
  from public.conversations c where c.id = v_req.conversation_id;

  -- "Sigo Yayıncılar" odası erkeklere kapalı: onay isteği de odaya almaz.
  if v_approve and v_system_room = 'publishers'
     and public.publishers_room_gender_blocked(v_req.requester_id) then
    v_approve := false;
    v_state := 'gender_blocked';
  end if;

  update public.group_join_requests
  set status = case when v_approve then 'approved' else 'rejected' end,
      decided_by = v_uid,
      decided_at = now(),
      updated_at = now()
  where id = p_request_id and status = 'pending';

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'already_decided');
  end if;

  if v_approve then
    v_notif := case when public.messaging_room_is_personal(v_req.conversation_id) then 'all' else 'mentions' end;
    v_state := public.messaging_room_add(v_req.conversation_id, v_req.requester_id, 'member', v_notif, 'request');
  elsif v_state is null then
    v_state := 'rejected';
  end if;

  perform public.messaging_room_audit(v_req.conversation_id, v_uid, 'join_request',
    v_req.requester_id, null, v_state, jsonb_build_object('request_id', p_request_id));

  if public.notifications_enabled(v_req.requester_id, 'system') then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_req.requester_id,
      'system',
      'room_join_decision:' || p_request_id::text,
      jsonb_build_object(
        'title', (select c.title from public.conversations c where c.id = v_req.conversation_id),
        'body', case when v_approve then 'Katılma isteğin onaylandı.'
                     else 'Katılma isteğin reddedildi.' end,
        'data', jsonb_build_object(
          'deep_link', '/chat/' || v_req.conversation_id::text,
          'type', 'room_join_decision',
          'conversation_id', v_req.conversation_id::text,
          'approved', v_approve
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return jsonb_build_object('ok', true, 'state', v_state);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 6) group_set_role — rol hiyerarşisi ve sahiplik devri güvenliği
--    * p_role='owner' yalnız mevcut sahip (rank 4) tarafından kullanılabilir:
--      eski sahip moderatör (admin) olur, hedef aktif üye sahip olur,
--      conversations.owner_user_id güncellenir.
--    * Moderasyon rolleri (admin/member/guest): hedef aktif üye olmalı;
--      sahip (rank 4) hiçbir şekilde düşürülemez; kimse kendi rank'ından
--      yüksek kıdemi değiştiremez; rank 3 moderatör @sigo resmî hesabına
--      dokunamaz. Sahip kendini sahip dışı role çekemez (devir kullanılır).
-- ---------------------------------------------------------------------------
create or replace function public.group_set_role(
  p_conversation_id uuid,
  p_user_id uuid,
  p_role text
)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_caller_rank integer;
  v_target_role text;
  v_target_rank integer;
  v_official uuid := public.official_account_user('sigo');
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if p_role not in ('owner', 'admin', 'member', 'guest') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if p_user_id is null then
    raise exception 'user_required' using errcode = '22023';
  end if;
  v_caller_rank := public.messaging_role_rank(v_room ->> 'role');

  select cp.role into v_target_role
  from public.conversation_participants cp
  where cp.conversation_id = p_conversation_id
    and cp.user_id = p_user_id
    and cp.left_at is null
    and cp.banned_at is null;
  if v_target_role is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  v_target_rank := public.messaging_role_rank(v_target_role);

  if p_role = 'owner' then
    -- Devir yalnız mevcut lidere aittir.
    if v_caller_rank < 4 then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if p_user_id = v_uid then
      return jsonb_build_object('ok', true, 'role', 'owner');
    end if;
    update public.conversation_participants
    set role = 'admin'
    where conversation_id = p_conversation_id and user_id = v_uid and role = 'owner';
    update public.conversation_participants
    set role = 'owner', left_at = null
    where conversation_id = p_conversation_id and user_id = p_user_id;
    update public.conversations set owner_user_id = p_user_id where id = p_conversation_id;
    perform public.messaging_room_audit(p_conversation_id, v_uid, 'transfer', p_user_id, null, null,
      jsonb_build_object('role', 'owner'));
    return jsonb_build_object('ok', true, 'role', 'owner');
  end if;

  if v_target_rank >= 4 then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_user_id = v_official and v_caller_rank < 4 then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_target_rank > v_caller_rank then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.conversation_participants
  set role = p_role, left_at = null
  where conversation_id = p_conversation_id and user_id = p_user_id;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'set_role', p_user_id, null, null,
    jsonb_build_object('role', p_role));

  return jsonb_build_object('ok', true, 'role', p_role);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 7) group_leave — sahip ayrılırsa tam sahiplik devri / boş oda arşivi
-- ---------------------------------------------------------------------------
create or replace function public.group_leave(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_was_owner boolean;
  v_next uuid;
  v_official uuid := public.official_account_user('sigo');
  v_archived boolean := false;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'any');
  if (v_room ->> 'banned') = 'true' then
    raise exception 'room_banned' using errcode = '42501';
  end if;

  v_was_owner := (v_room ->> 'role') = 'owner';

  update public.conversation_participants
  set left_at = coalesce(left_at, now()),
      role = case when v_was_owner then 'member' else role end
  where conversation_id = p_conversation_id and user_id = v_uid;

  if v_was_owner then
    -- 1) Ajans odasında ajans kimliği
    select cp.user_id into v_next
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id <> v_uid
      and cp.left_at is null and cp.banned_at is null
      and cp.user_id = (select a.agency_user_id from public.agencies a
                        where a.id = (v_room ->> 'agency_id')::uuid)
    limit 1;
    -- 2) En kıdemli moderatör
    if v_next is null then
      select cp.user_id into v_next
      from public.conversation_participants cp
      where cp.conversation_id = p_conversation_id
        and cp.user_id <> v_uid
        and cp.role = 'admin' and cp.left_at is null and cp.banned_at is null
      order by cp.joined_at asc
      limit 1;
    end if;
    -- 3) En kıdemli aktif üye (@sigo son tercih)
    if v_next is null then
      select cp.user_id into v_next
      from public.conversation_participants cp
      where cp.conversation_id = p_conversation_id
        and cp.user_id <> v_uid
        and cp.user_id is distinct from v_official
        and cp.left_at is null and cp.banned_at is null
      order by cp.joined_at asc
      limit 1;
    end if;
    if v_next is null then
      select cp.user_id into v_next
      from public.conversation_participants cp
      where cp.conversation_id = p_conversation_id
        and cp.user_id <> v_uid
        and cp.left_at is null and cp.banned_at is null
      order by cp.joined_at asc
      limit 1;
    end if;

    if v_next is not null then
      update public.conversation_participants
      set role = 'owner', left_at = null
      where conversation_id = p_conversation_id and user_id = v_next;
      update public.conversations
      set owner_user_id = v_next
      where id = p_conversation_id;
      perform public.messaging_room_audit(p_conversation_id, v_uid, 'transfer', v_next, null, null,
        jsonb_build_object('reason', 'owner_left'));
    else
      -- Grupta başka aktif üye kalmadı: sahipsiz boş grup arşivlenir.
      update public.conversations
      set owner_user_id = null,
          archived_at = coalesce(archived_at, now())
      where id = p_conversation_id;
      v_archived := true;
    end if;
  end if;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'leave', v_uid, null, null, null);
  return jsonb_build_object('ok', true, 'transferred_to', v_next, 'archived', v_archived);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 8) Yetki kabuğu
-- ---------------------------------------------------------------------------
revoke all on function public.messaging_room_is_personal(uuid) from public, anon, authenticated;
grant execute on function public.messaging_room_is_personal(uuid) to service_role;

revoke all on function public.group_create(text, text, uuid, uuid[], uuid[], text, boolean, text) from public, anon;
grant execute on function public.group_create(text, text, uuid, uuid[], uuid[], text, boolean, text) to authenticated, service_role;

revoke all on function public.group_add_members(uuid, uuid[], text) from public, anon;
grant execute on function public.group_add_members(uuid, uuid[], text) to authenticated, service_role;

revoke all on function public.group_join_by_code(text) from public, anon;
grant execute on function public.group_join_by_code(text) to authenticated, service_role;

revoke all on function public.group_decide_join(uuid, boolean) from public, anon;
grant execute on function public.group_decide_join(uuid, boolean) to authenticated, service_role;

revoke all on function public.group_set_role(uuid, uuid, text) from public, anon;
grant execute on function public.group_set_role(uuid, uuid, text) to authenticated, service_role;

revoke all on function public.group_leave(uuid) from public, anon;
grant execute on function public.group_leave(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270615000000', 'individual_groups')
on conflict (version) do update set name = excluded.name;

commit;
