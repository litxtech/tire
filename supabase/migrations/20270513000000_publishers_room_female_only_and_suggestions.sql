-- =============================================================================
-- "Sigo Yayıncılar" grubu — erkeklere kapalı + kadın yayıncılara erkek önerileri
-- =============================================================================
-- Bu göç iki isteği birlikte karşılar:
--
--   A) Erkek yayıncılar "Sigo Yayıncılar" grubuna GİREMEZ, YAZAMAZ, GÖREMEZ.
--      - Yayıncı unvanı (rozet) erkeklere de verilebilir; ancak grup üyeliği
--        yalnız kadın yayıncılar içindir. `publishers_room_sync` erkek hesabı
--        odaya almaz; üyeyse çıkarır ve 'gender_blocked' döner.
--      - `messaging_room_add` (tüm katılım yollarının tek kapısı) erkek hesabı
--        bu odaya eklemez ('gender_blocked'); elle ekleme, kod ve istek onayı
--        dahil hiçbir yol ayrıcalık tanımaz.
--      - `messaging_room_of` erkek hesaba oda politikasını hiç döndürmez: oda
--        onun için yoktur (göremez, okuyamaz, yazamaz).
--      - Yönetici kadrosu ve resmî Sigo hesapları kuralın dışındadır (sistem
--        odasını yöneten ekip).
--
--   B) Grubun İÇİNDE, kadın yayıncıların göreceği "erkek önerileri" şeridi.
--      - Kaynak: son 30 günde coin yüklemesi (satın alma) yapan ya da akışa
--        gönderi yükleyen (son 7 günde hikâye yükleyen) erkek hesaplar.
--      - Yalnız kadın yayıncı ve odanın etkin üyesi çağırabilir; başka herkese
--        boş liste döner (erkek yayıncılar dahil).
--      - Sıra: önce coin yükleyen → gönderi yükleyen → hikâye yükleyen, sonra
--        en yeni yükleme; şerit istemcide odanın en üstünde sabit durur.
--
-- Bağımlılıklar: 20270508000000_sigo_publishers_room.sql (publishers_room_*,
-- admin_set_publisher, admins) ve 20270230420000_friend_suggestions.sql
-- (friend_suggestion_state). Gövdesi birebir canlı tanımdan alınan paylaşılan
-- fonksiyonlar aşağıda yeniden tanımlanır (Supabase drift kuralı).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Yardımcı: bu hesap "Sigo Yayıncılar" odasına erkek olduğu için kapalı mı?
--    Yönetici kadrosu (admin_members.active) ve resmî Sigo hesapları hariçtir.
-- -----------------------------------------------------------------------------
create or replace function public.publishers_room_gender_blocked(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and public.discovery_gender(p.gender) = 'male'
      and not exists (
        select 1 from public.official_accounts oa
        where oa.user_id = p_user_id
      )
      and not exists (
        select 1 from public.admin_members am
        where am.user_id = p_user_id and am.active
      )
  );
$$;

comment on function public.publishers_room_gender_blocked(uuid) is
  'true: hesap erkek ve yönetici/resmî değil — "Sigo Yayıncılar" odası bu hesaba kapalıdır.';

-- -----------------------------------------------------------------------------
-- 2) messaging_room_add: tüm katılım yollarının tek kapısı.
--    "Sigo Yayıncılar" odası için erkek hesap eklenmez/geri döndürülmez; varsa
--    etkin üyeliği kapatılır ve 'gender_blocked' döner.
-- -----------------------------------------------------------------------------
create or replace function public.messaging_room_add(
  p_conversation_id uuid,
  p_user_id uuid,
  p_role text default 'member',
  p_notif_mode text default 'all',
  p_joined_via text default 'manual'
)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_row public.conversation_participants;
  v_is_room boolean;
  v_room jsonb;
  v_system_room text;
  v_role text := case when p_role in ('owner', 'admin', 'member', 'guest') then p_role else 'member' end;
begin
  if p_conversation_id is null or p_user_id is null then
    return 'skipped';
  end if;

  select c.kind <> 'direct', coalesce(c.settings ->> 'system_room', '')
    into v_is_room, v_system_room
  from public.conversations c
  where c.id = p_conversation_id;
  if v_is_room is null then
    return 'missing_room';
  end if;
  if not v_is_room then
    return 'skipped';
  end if;

  -- "Sigo Yayıncılar" yalnız kadın yayıncılarındır: erkek hesap hiçbir yolla
  -- (elle ekleme, davet kodu, istek onayı, otomatik senkron) giremez.
  if v_system_room = 'publishers' and public.publishers_room_gender_blocked(p_user_id) then
    update public.conversation_participants cp
    set left_at = now(),
        pinned = false
    where cp.conversation_id = p_conversation_id
      and cp.user_id = p_user_id
      and cp.left_at is null
      and public.messaging_role_rank(cp.role) < 3
      and coalesce(cp.joined_via, '') not in ('platform', 'platform_staff');
    return 'gender_blocked';
  end if;

  select * into v_row
  from public.conversation_participants
  where conversation_id = p_conversation_id and user_id = p_user_id;

  if found then
    if v_row.banned_at is not null then
      return 'banned';
    end if;

    -- Bilinçli katılım (yönetici ekledi / kodla geldi / isteği onaylandı)
    -- eski silmeyi siler; aşağıdaki dalların hiçbiri odayı gizli bırakmaz.
    if v_row.deleted_at is not null and p_joined_via in ('manual', 'code', 'request') then
      update public.conversation_participants
      set deleted_at = null
      where conversation_id = p_conversation_id and user_id = p_user_id;
      v_row.deleted_at := null;
    end if;

    if v_row.left_at is not null then
      -- Ayrılan kişi otomatik geri dönmez (§11.6.1); yönetici çağrısı canlandırır.
      if p_joined_via = 'sync' then
        return 'left';
      end if;
      update public.conversation_participants
      set left_at = null,
          role = v_role,
          notif_mode = coalesce(nullif(p_notif_mode, ''), notif_mode),
          joined_via = p_joined_via
      where conversation_id = p_conversation_id and user_id = p_user_id;
      return 'revived';
    end if;

    if public.messaging_role_rank(v_role) > public.messaging_role_rank(v_row.role) then
      update public.conversation_participants
      set role = v_role
      where conversation_id = p_conversation_id and user_id = p_user_id;
      return 'promoted';
    end if;

    return 'existing';
  end if;

  v_room := public.messaging_room_of(p_conversation_id, p_user_id);
  if (v_room ->> 'overflow') = 'true' then
    perform public.messaging_room_audit(
      p_conversation_id, null, 'overflow', p_user_id, null, null,
      jsonb_build_object('member_limit', v_room ->> 'member_limit', 'via', p_joined_via)
    );
    return 'overflow';
  end if;

  insert into public.conversation_participants
    (conversation_id, user_id, role, notif_mode, joined_via)
  values
    (p_conversation_id, p_user_id, v_role,
     case when p_notif_mode in ('all', 'mentions', 'mute') then p_notif_mode else 'all' end,
     p_joined_via)
  on conflict (conversation_id, user_id) do nothing;

  if not found then
    return 'existing';
  end if;
  return 'added';
end;
$function$;

-- -----------------------------------------------------------------------------
-- 3) publishers_room_sync: otomatik katılım artık yalnız kadın yayıncılara.
--    Erkek yayıncı unvanını korur, gruba alınmaz; üyeyse çıkarılır.
-- -----------------------------------------------------------------------------
create or replace function public.publishers_room_sync(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_active boolean := false;
  v_conv uuid;
  v_official uuid := public.official_account_user('sigo');
  v_state text;
  v_name text;
begin
  if p_user_id is null then
    return 'skipped';
  end if;

  select exists (
    select 1
    from public.publisher_applications pa
    where pa.user_id = p_user_id
      and pa.status = 'approved'
  ) or exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and p.publisher_granted_by is not null
  ) into v_active;

  begin
    v_conv := public.publishers_room_ensure();
  exception when others then
    -- Grup kurulumu yayıncılığı asla engellemesin (ajans emsalindeki gibi).
    raise notice 'publishers_room_ensure failed: %', sqlerrm;
    return 'room_unavailable';
  end;

  if v_active then
    -- Erkek yayıncılar bu gruba giremez/göremez: unvan kalır, üyelik açılmaz.
    if public.publishers_room_gender_blocked(p_user_id) then
      update public.conversation_participants cp
      set left_at = now(),
          pinned = false
      where cp.conversation_id = v_conv
        and cp.user_id = p_user_id
        and cp.left_at is null
        and public.messaging_role_rank(cp.role) < 3
        and coalesce(cp.joined_via, '') not in ('platform', 'platform_staff');
      if found then
        perform public.messaging_room_audit(v_conv, null, 'sync_leave_gender', p_user_id, null, null,
          jsonb_build_object('system_room', 'publishers', 'reason', 'male_excluded'));
      end if;
      return 'gender_blocked';
    end if;

    v_state := public.messaging_room_add(v_conv, p_user_id, 'member', 'all', 'publisher_auto');

    if v_state in ('added', 'revived', 'existing', 'promoted') then
      -- Sabitleme: Mesajlar listesi `cp.pinned` okur; yönetici kadrosu da sabitler.
      update public.conversation_participants cp
      set pinned = true
      where cp.conversation_id = v_conv
        and cp.user_id = p_user_id
        and coalesce(cp.pinned, false) is distinct from true;
    end if;

    if v_state = 'added' then
      select coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
                      pr.username, 'Yeni üye')
      into v_name
      from public.profiles pr
      where pr.id = p_user_id;

      perform public.messaging_room_system(v_conv, v_official,
        coalesce(v_name, 'Yeni üye') || ' artık Sigo yayıncısı. Aramıza hoş geldin!');
      perform public.messaging_room_audit(v_conv, null, 'sync_join', p_user_id, null, null,
        jsonb_build_object('system_room', 'publishers'));
    end if;

    return v_state;
  end if;

  -- Yayıncılık geri alındı: yalnız otomatik katılım satırı bırakılır, yönetici
  -- tarafından elle eklenen kişi odada kalır.
  update public.conversation_participants cp
  set left_at = now(),
      pinned = false
  where cp.conversation_id = v_conv
    and cp.user_id = p_user_id
    and cp.left_at is null
    and public.messaging_role_rank(cp.role) < 3
    and coalesce(cp.joined_via, '') = 'publisher_auto';

  if found then
    perform public.messaging_room_audit(v_conv, null, 'sync_leave', p_user_id, null, null,
      jsonb_build_object('system_room', 'publishers'));
    return 'left';
  end if;
  return 'not_member';
end;
$function$;

-- -----------------------------------------------------------------------------
-- 4) messaging_room_of: erkek hesap için "Sigo Yayıncılar" odası YOKTUR.
--    (Göremez: oda politikası, üye listesi, mesajlar, arama — hiçbiri dönmez.)
-- -----------------------------------------------------------------------------
create or replace function public.messaging_room_of(p_conversation_id uuid, p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
  select case
    when c.id is null or c.kind = 'direct' then null
    when coalesce(c.settings ->> 'system_room', '') = 'publishers'
      and public.publishers_room_gender_blocked(p_user_id) then null
    else jsonb_build_object(
    'conversation_id', c.id,
    'kind', c.kind,
    'title', c.title,
    'avatar_url', c.avatar_url,
    'owner_user_id', c.owner_user_id,
    'agency_id', c.agency_id,
    'is_primary', coalesce(c.is_primary, false),
    'is_platform', coalesce(c.is_platform, false),
    'archived', c.archived_at is not null,
    'archived_at', c.archived_at,
    'settings', coalesce(c.settings, '{}'::jsonb),
    'created_at', c.created_at,
    'role', cp.role,
    'banned', cp.banned_at is not null,
    'left', cp.left_at is not null,
    'notif_mode', coalesce(cp.notif_mode, 'all'),
    'mute_until', cp.mute_until,
    'muted', coalesce(cp.muted, false),
    'last_seen_message_id', cp.last_seen_message_id,
    'member_count', coalesce(cnt.n, 0),
    'member_limit', greatest(coalesce(c.member_limit, 200), 1),
    'overflow', coalesce(cnt.n, 0) >= greatest(coalesce(c.member_limit, 200), 1),
    'slow_mode_seconds', greatest(0, coalesce((c.settings ->> 'slow_mode_seconds')::int, 0)),
    'can_send', case
      when cp.user_id is null then false
      when c.archived_at is not null then false
      when cp.banned_at is not null or cp.left_at is not null then false
      when coalesce((c.settings ->> 'announcement_only')::boolean, false)
        then public.messaging_role_rank(cp.role) >= 3
      when public.messaging_role_rank(cp.role) >= 3 then true
      when cp.role = 'member'
        then coalesce(nullif(c.settings ->> 'can_send', ''), 'all') in ('all', 'members')
      else coalesce(nullif(c.settings ->> 'can_send', ''), 'all') = 'all'
    end,
    -- Davet kodu yalnız yöneticiye sızar.
    'invite_code', case when public.messaging_role_rank(cp.role) >= 3 then c.invite_code end,
    'my_rank', public.messaging_role_rank(cp.role)
  ) end
  from (select 1) one
  left join lateral (
    select c0.id, c0.kind, c0.title, c0.avatar_url, c0.owner_user_id, c0.agency_id,
           c0.is_primary, c0.is_platform, c0.archived_at, c0.settings, c0.created_at,
           c0.member_limit, c0.invite_code
    from public.conversations c0
    where c0.id = p_conversation_id
  ) c on true
  left join public.conversation_participants cp
    on cp.conversation_id = c.id and cp.user_id = p_user_id
  left join lateral (
    select count(*)::int as n
    from public.conversation_participants m
    where m.conversation_id = c.id
      and m.left_at is null
      and m.banned_at is null
  ) cnt on true
  where c.id is not null;
$function$;

-- -----------------------------------------------------------------------------
-- 5) group_request_join: erkek hesap "Sigo Yayıncılar" odasına istek yazamaz.
-- -----------------------------------------------------------------------------
create or replace function public.group_request_join(p_conversation_id uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_room jsonb;
  v_id uuid;
  v_system_room text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select c.id, coalesce(c.settings ->> 'system_room', '')
    into v_conv, v_system_room
  from public.conversations c
  where c.id = p_conversation_id and c.kind <> 'direct' and c.archived_at is null;
  if v_conv is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  -- "Sigo Yayıncılar" grubu erkeklere kapalıdır: katılma isteği bile açılamaz.
  if v_system_room = 'publishers' and public.publishers_room_gender_blocked(v_uid) then
    raise exception 'room_restricted' using errcode = '42501';
  end if;

  v_room := public.messaging_room_of(p_conversation_id, v_uid);
  if v_room is not null and (v_room ->> 'banned') = 'true' then
    raise exception 'room_banned' using errcode = '42501';
  end if;

  insert into public.group_join_requests (conversation_id, requester_id, note)
  values (p_conversation_id, v_uid, left(nullif(btrim(coalesce(p_note, '')), ''), 400))
  on conflict (conversation_id, requester_id) where status = 'pending'
  do update set note = excluded.note, updated_at = now()
  returning id into v_id;

  -- Yöneticilere push (tekilleştirilmiş: oda + isteği yapan).
  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  select cp.user_id,
         'system',
         'room_join_request:' || p_conversation_id::text || ':' || v_uid::text,
         jsonb_build_object(
           'title', (select c.title from public.conversations c where c.id = p_conversation_id),
           'body', 'Odaya katılma isteği var',
           'data', jsonb_build_object(
             'deep_link', '/chat/' || p_conversation_id::text,
             'type', 'room_join_request',
             'conversation_id', p_conversation_id::text,
             'requester_id', v_uid::text
           )
         )
  from public.conversation_participants cp
  where cp.conversation_id = p_conversation_id
    and cp.role in ('owner', 'admin')
    and cp.left_at is null and cp.banned_at is null
    and cp.user_id <> v_uid
    and public.notifications_enabled(cp.user_id, 'system')
    and exists (
      select 1 from public.push_devices d where d.user_id = cp.user_id and not d.disabled
    )
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object('ok', true, 'request_id', v_id);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 6) group_join_by_code: davet kodu yolunda da erkek hesap odaya alınmaz.
-- -----------------------------------------------------------------------------
create or replace function public.group_join_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_room jsonb;
  v_state text;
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

  v_state := public.messaging_room_add(v_conv, v_uid, 'member', 'mentions', 'code');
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

-- -----------------------------------------------------------------------------
-- 7) group_decide_join: erkek hesabın isteği onaylansa bile odaya alınmaz;
--    istek "reddedildi" olarak kapanır ve kullanıcıya yanlış "onaylandı" push'u
--    gitmez.
-- -----------------------------------------------------------------------------
create or replace function public.group_decide_join(p_request_id uuid, p_approve boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_req public.group_join_requests;
  v_state text;
  v_approve boolean := coalesce(p_approve, false);
  v_system_room text;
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
    v_state := public.messaging_room_add(v_req.conversation_id, v_req.requester_id, 'member', 'mentions', 'request');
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

-- -----------------------------------------------------------------------------
-- 8) admin_set_publisher: erkek yayıncıya verilen bildirim metni gruba
--    eklendiğini söylemez (unvan verilir, grup üyeliği verilmez).
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_publisher(
  p_user_id uuid,
  p_enabled boolean default true,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_profile public.profiles;
  v_status text;
  v_before jsonb;
  v_after jsonb;
  v_room text;
  v_name text;
  v_want boolean := coalesce(p_enabled, true);
  v_blocked boolean := public.publishers_room_gender_blocked(p_user_id);
begin
  perform public.admin_require('publishers.manage');

  if p_user_id is null then
    raise exception 'user_required' using errcode = '22023';
  end if;
  if v_actor is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.official_accounts oa where oa.user_id = p_user_id) then
    raise exception 'official_account' using errcode = '42501';
  end if;

  select pp.status into v_status
  from public.profiles_private pp
  where pp.user_id = p_user_id;
  if v_want and coalesce(v_status, 'active') <> 'active' then
    raise exception 'user_not_active' using errcode = '42501';
  end if;

  v_before := jsonb_build_object(
    'is_publisher', coalesce(v_profile.is_publisher, false),
    'granted_by', v_profile.publisher_granted_by,
    'granted_at', v_profile.publisher_granted_at
  );

  if v_want then
    update public.profiles
    set publisher_granted_by = v_actor,
        publisher_granted_at = now()
    where id = p_user_id
      and publisher_granted_by is distinct from v_actor;
  else
    update public.profiles
    set publisher_granted_by = null,
        publisher_granted_at = null
    where id = p_user_id;

    -- Onaylı başvuru da varsa unvanın kaynağı söndürülür; aksi halde elle
    -- alma kararı tek başına yeterli olmazdı. `revoked` etiketi enum'da yok,
    -- başvuru şemasındaki karşılığı `rejected` + gerekçe notu.
    update public.publisher_applications pa
    set status = 'rejected',
        reviewed_by = v_actor,
        reviewed_at = now(),
        decision_note = left(
          coalesce(nullif(btrim(coalesce(p_note, '')), ''),
                   'Yönetici yayıncı unvanını geri aldı'),
          500
        )
    where pa.id = (
      select pa2.id
      from public.publisher_applications pa2
      where pa2.user_id = p_user_id
        and pa2.status = 'approved'
      order by pa2.reviewed_at desc nulls last, pa2.created_at desc
      limit 1
    );
  end if;

  v_room := public.publisher_status_refresh(p_user_id) ->> 'room';

  v_after := jsonb_build_object(
    'is_publisher', (select p.is_publisher from public.profiles p where p.id = p_user_id),
    'granted_by', (select p.publisher_granted_by from public.profiles p where p.id = p_user_id),
    'granted_at', (select p.publisher_granted_at from public.profiles p where p.id = p_user_id),
    'room', v_room
  );

  if v_want then
    v_name := coalesce(nullif(btrim(concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
                       v_profile.username, 'Sigo');
    begin
      perform public.publisher_notify(
        p_user_id,
        'manual_grant',
        'Sigo yayıncılığın onaylandı',
        case when v_blocked
          then 'Tebrikler ' || v_name || '! Sigo yayıncısı oldun.'
          else 'Tebrikler ' || v_name || '! Sigo yayıncısı oldun ve "Sigo Yayıncılar" grubuna eklendin.'
        end,
        jsonb_build_object('source', 'publisher', 'deep_link', '/rooms'),
        'publisher-manual-' || p_user_id::text || '-granted',
        'Your Sigo publisher status is approved',
        case when v_blocked
          then 'Congratulations ' || v_name || '! You are a Sigo publisher now.'
          else 'Congratulations ' || v_name || '! You are a Sigo publisher and joined the "Sigo Publishers" group.'
        end
      );
    exception when others then
      raise notice 'publisher_notify failed: %', sqlerrm;
    end;
  end if;

  perform public.admin_log(
    case when v_want then 'publisher_manual_grant' else 'publisher_manual_revoke' end,
    'profiles',
    p_user_id::text,
    v_before,
    v_after,
    nullif(btrim(coalesce(p_note, '')), '')
  );

  return v_after;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 9) Yeni RPC: grup içi erkek önerileri (yalnız kadın yayıncılar).
--    Kaynak: son 30 günde coin yüklemesi yapan veya gönderi yükleyen,
--    son 7 günde hikâye yükleyen erkek hesaplar. Sıra: yükleme türü
--    (coin → gönderi → hikâye), sonra en yeni yükleme.
-- -----------------------------------------------------------------------------
create or replace function public.publishers_room_suggestions(p_limit integer default 8)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  gender text,
  identity_verified boolean,
  price_per_minute integer,
  is_online boolean,
  last_seen_at timestamptz,
  mutual boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_limit integer := least(greatest(coalesce(p_limit, 8), 1), 10);
  v_viewer_gender text;
  v_viewer_publisher boolean := false;
begin
  if v_uid is null then
    return;
  end if;

  select public.discovery_gender(vp.gender), coalesce(vp.is_publisher, false)
    into v_viewer_gender, v_viewer_publisher
  from public.profiles vp
  where vp.id = v_uid;

  -- Yalnız kadın yayıncılar görür; erkek yayıncılar dahil herkese boş döner.
  if v_viewer_gender is distinct from 'female' or not v_viewer_publisher then
    return;
  end if;

  -- Yalnız "Sigo Yayıncılar" odasının etkin üyeleri çağırabilir.
  if not exists (
    select 1
    from public.conversations c
    join public.conversation_participants cp
      on cp.conversation_id = c.id and cp.user_id = v_uid
    where coalesce(c.settings ->> 'system_room', '') = 'publishers'
      and cp.left_at is null
      and cp.banned_at is null
  ) then
    return;
  end if;

  return query
  with uploaders as (
    -- Coin yükleyen erkekler (satın alma tamamlandı).
    select cl.user_id, 0 as kind_rank, max(cl.created_at) as last_at
    from public.coin_ledger cl
    where cl.entry_type = 'purchase'
      and cl.status = 'completed'
      and cl.delta > 0
      and cl.created_at > now() - interval '30 days'
    group by cl.user_id
    union all
    -- Akışa gönderi yükleyenler (görünür ve kaldırılmamış).
    select fp.user_id, 1, max(fp.created_at)
    from public.feed_posts fp
    where fp.status = 'visible'
      and fp.removed_at is null
      and coalesce(fp.feed_hidden, false) = false
      and fp.archived_at is null
      and fp.created_at > now() - interval '30 days'
    group by fp.user_id
    union all
    -- Son 7 günde hikâye yükleyenler.
    select s.user_id, 2, max(s.created_at)
    from public.stories s
    where s.status = 'visible'
      and s.removed_at is null
      and s.created_at > now() - interval '7 days'
    group by s.user_id
  ),
  signals as (
    select u.user_id, min(u.kind_rank) as kind_rank, max(u.last_at) as last_at
    from uploaders u
    group by u.user_id
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code::text as country_code,
      p.gender,
      p.identity_verified,
      coalesce(p.price_per_minute, 20)::integer as price_per_minute,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when coalesce(pp.show_last_seen, true) then up.last_seen_at else null end as last_seen_at,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      sig.kind_rank,
      sig.last_at,
      exists (
        select 1
        from public.friend_suggestion_state o
        where o.user_id = p.id
          and o.target_id = v_uid
          and o.served_at > now() - interval '14 days'
          and (o.dismissed_at is null or o.dismissed_at < o.served_at)
      ) as mutual
    from signals sig
    join public.profiles p on p.id = sig.user_id
    join public.profiles_private pp on pp.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    where p.id <> v_uid
      -- Yalnız erkek hesaplar önerilir.
      and public.discovery_gender(p.gender) = 'male'
      and pp.status = 'active'
      and p.discoverable
      -- Ajans, yönetici ve resmî hesaplar önerilmez.
      and pp.role::text not in ('admin', 'superadmin', 'agency')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and not exists (
        select 1 from public.official_accounts oa where oa.user_id = p.id
      )
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      -- Engel (iki yön) olanlar önerilmez.
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v_uid)
      )
      -- Mevcut sohbeti olanlar önerilmez.
      and not exists (
        select 1
        from public.conversations c
        where c.pair_key =
          least(v_uid::text, p.id::text) || ':' || greatest(v_uid::text, p.id::text)
      )
      -- "Geç" denilen kişi 30 gün boyunca gösterilmez.
      and not exists (
        select 1
        from public.friend_suggestion_state st
        where st.user_id = v_uid
          and st.target_id = p.id
          and st.dismissed_at is not null
          and st.dismissed_at > now() - interval '30 days'
          and (st.served_at is null or st.dismissed_at >= st.served_at)
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.avatar_url,
    c.country_code,
    c.gender,
    c.identity_verified,
    c.price_per_minute,
    c.is_online,
    c.last_seen_at,
    c.mutual
  from candidates c
  order by
    c.kind_rank asc,
    c.last_at desc,
    c.is_online desc,
    c.has_avatar desc,
    md5(v_uid::text || ':' || c.id::text || ':' || current_date::text) asc,
    c.id asc
  limit v_limit;
end;
$function$;

comment on function public.publishers_room_suggestions(integer) is
  'Sigo Yayıncılar grubundaki kadın yayıncılar için "yükleme yapan erkek" önerileri (profil kartı + mesaj).';

-- -----------------------------------------------------------------------------
-- 10) Yetki kabuğu
-- -----------------------------------------------------------------------------
revoke all on function public.publishers_room_gender_blocked(uuid) from public, anon, authenticated;
grant execute on function public.publishers_room_gender_blocked(uuid) to service_role;

revoke all on function public.publishers_room_suggestions(integer) from public, anon;
grant execute on function public.publishers_room_suggestions(integer) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 11) Backfill: odada kalan erkek üyeleri (varsa) çıkar.
-- -----------------------------------------------------------------------------
do $$
declare
  v_conv uuid;
  r record;
begin
  select c.id into v_conv
  from public.conversations c
  where coalesce(c.settings ->> 'system_room', '') = 'publishers'
  order by c.created_at
  limit 1;

  if v_conv is null then
    return;
  end if;

  for r in
    select cp.user_id
    from public.conversation_participants cp
    where cp.conversation_id = v_conv
      and cp.left_at is null
      and public.publishers_room_gender_blocked(cp.user_id)
  loop
    update public.conversation_participants cp
    set left_at = now(),
        pinned = false
    where cp.conversation_id = v_conv
      and cp.user_id = r.user_id
      and cp.left_at is null
      and public.messaging_role_rank(cp.role) < 3
      and coalesce(cp.joined_via, '') not in ('platform', 'platform_staff');
    if found then
      perform public.messaging_room_audit(v_conv, null, 'sync_leave_gender', r.user_id, null, null,
        jsonb_build_object('system_room', 'publishers', 'reason', 'male_excluded', 'backfill', true));
    end if;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 12) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270513000000', 'publishers_room_female_only_and_suggestions')
on conflict (version) do update set name = excluded.name;

commit;
