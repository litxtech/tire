-- =============================================================================
-- 20270508000000_sigo_publishers_room.sql
--
-- "Sigo Yayıncılar" grubu: elle onaylanan yayıncılar otomatik olarak tek bir
-- tam yetenekli grup odasına katılır, oda Mesajlar listesinde üstte sabit durur
-- ve bildirimleri diğer sohbetlerden FARKLI, rahatsız etmeyen bir kanaldan gelir.
--
-- Ne getiriyor
--   * profiles.publisher_granted_by / publisher_granted_at: yöneticinin BAŞVURU
--     BEKLEMEDEN elle yayıncı ataması. Yalnız admin_set_publisher yazar.
--   * publisher_status_refresh(user): "yayıncı mı?" sorusunun tek cevabı
--     (onaylı başvuru VAR veya elle atanmış). profiles.is_publisher + unvan
--     rozeti + grup üyelikleri buradan geçer; mevcut tetikleyici incecik sarıldı.
--   * publishers_room_ensure(): "Sigo Yayıncılar" odasını kurar/yeniden kullanır.
--     Lider @sigo botu, Sigo ekili admin_members kadrosu `admin`, yayıncılar
--     `member`. Medya/resim/video ve üye listesi AÇIK, herkes yazabilir.
--   * publishers_room_sync(user): katıl/ayrıl + `pinned = true` (liste başı).
--   * notifications_room_fanout: odanın `settings.notify_channel/notify_sound`
--     alanlarını push yüküne taşır → Android'de "publishers" kanalı (düşük önem,
--     titreşimsiz, kendi çanı), iOS'ta aynı adlı paket içi ses çalar.
--   * admin_set_publisher / admin_publishers_room: yönetici RPC'leri.
--
-- Tasarım kararları
--   * `is_platform` KULLANILMAZ: o rozet "Sigo Ajanslar" odasına ait ve üstünde
--     tekil indeks var (conversations_platform_uidx). Ayırt edici işaret
--     `settings.system_room = 'publishers'` — platform_oversight ile aynı kalıp.
--   * Oda arşivlenirse ensure() arşivi açar ve ayarları tazeler; kendi kendini
--     onaran tek kaynak.
--   * Sistem mesajı (katıldı duyurusu) push ÜRETMEZ: fanout `kind='system'`
--     satırlarını baştan atlar. Yani grup kalabalıklaşırken kimse zil duymaz.
--   * Grubun otomatik katılım damgası `publisher_auto`; yönetici kadrosu
--     `platform_staff` (mevcut grup_platform_room_staff_sync yeniden kullanılır),
--     @sigo owner satırı `platform`. Ayrılan kişi ancak yeniden yayıncı
--     onaylandığında ya da yönetici eklediğinde döner.
--   * Bu dosya tek transaction'da koşar (begin/commit).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Elle yayıncı atama kolonları
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists publisher_granted_by uuid references auth.users (id) on delete set null,
  add column if not exists publisher_granted_at timestamptz;

comment on column public.profiles.publisher_granted_by is
  'Yayıncı unvanını başvurusuz elle veren yönetici; yalnizca admin_set_publisher yazar.';
comment on column public.profiles.publisher_granted_at is
  'Elle yayıncı atama zamani; geri alininda null olur.';

-- -----------------------------------------------------------------------------
-- 2) "Sigo Yayıncılar" odası
-- -----------------------------------------------------------------------------
create or replace function public.publishers_room_ensure()
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_conv uuid;
  v_official uuid := public.official_account_user('sigo');
  v_avatar text;
  v_defaults jsonb := jsonb_build_object(
    'can_send', 'all',
    'slow_mode_seconds', 0,
    'allow_media', true,
    'allow_member_list', true,
    'announcement_only', false,
    'system_room', 'publishers',
    'notify_channel', 'publishers',
    'notify_sound', 'publisher_chime.wav'
  );
begin
  select nullif(btrim(coalesce(p.avatar_url, '')), '') into v_avatar
  from public.profiles p
  where p.id = v_official;

  select c.id into v_conv
  from public.conversations c
  where coalesce(c.settings ->> 'system_room', '') = 'publishers'
  order by (c.archived_at is not null), c.created_at
  limit 1;

  if v_conv is null then
    insert into public.conversations (
      kind, title, avatar_url, owner_user_id, settings,
      is_primary, is_platform, member_limit, created_by_admin, created_by
    )
    values (
      'group',
      'Sigo Yayıncılar',
      v_avatar,
      v_official,
      v_defaults,
      false,
      false,
      5000,
      true,
      v_official
    )
    returning id into v_conv;

    perform public.messaging_room_add(v_conv, v_official, 'owner', 'all', 'platform');
    perform public.messaging_room_audit(v_conv, v_official, 'create', null, null, null,
      jsonb_build_object('system_room', 'publishers'));
    perform public.messaging_room_system(v_conv, v_official,
      'Sigo Yayıncılar odası: onaylı yayıncılar ve Sigo ekibi burada. Fotoğraf, video '
      || 've duyuru paylaşımı serbest; bu odanın bildirimleri sessiz kanaldan gelir.');
  else
    -- Oda zaten var: başlık/avatar/ayarlar yeniden yazılır, arşiv açılır.
    update public.conversations c
    set title = 'Sigo Yayıncılar',
        avatar_url = coalesce(nullif(btrim(coalesce(c.avatar_url, '')), ''), v_avatar),
        owner_user_id = coalesce(c.owner_user_id, v_official),
        settings = coalesce(c.settings, '{}'::jsonb) || v_defaults,
        member_limit = greatest(coalesce(c.member_limit, 200), 5000),
        archived_at = null
    where c.id = v_conv;

    perform public.messaging_room_add(v_conv, v_official, 'owner', 'all', 'platform');
  end if;

  -- Sigo ekibi odada yönetici: ajans odasındakiyle aynı kadro eşitleyicisi.
  perform public.group_platform_room_staff_sync(v_conv);

  -- Yönetici kadrosu ve lider için de liste başı sabitleme: admin de bu odayı
  -- Mesajlar ekranının en üstünde görür.
  update public.conversation_participants cp
  set pinned = true
  where cp.conversation_id = v_conv
    and cp.left_at is null
    and cp.banned_at is null
    and (cp.role in ('owner', 'admin') or coalesce(cp.joined_via, '') = 'platform_staff')
    and coalesce(cp.pinned, false) is distinct from true;

  return v_conv;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 3) Otomatik katılım / ayrılış + listenin başına sabitleme
-- -----------------------------------------------------------------------------
create or replace function public.publishers_room_sync(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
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
-- 4) Yayıncı durumunun tek kaynağı (bayrak + rozet + grup)
-- -----------------------------------------------------------------------------
create or replace function public.publisher_status_refresh(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_approved boolean := false;
  v_granted boolean := false;
  v_active boolean := false;
  v_badge_id uuid;
  v_room text := 'skipped';
begin
  if p_user_id is null then
    return jsonb_build_object('user_id', null, 'is_publisher', false);
  end if;

  select exists (
    select 1
    from public.publisher_applications pa
    where pa.user_id = p_user_id
      and pa.status = 'approved'
  ) into v_approved;

  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and p.publisher_granted_by is not null
  ) into v_granted;

  v_active := v_approved or v_granted;

  update public.profiles p
  set is_publisher = v_active
  where p.id = p_user_id
    and p.is_publisher is distinct from v_active;

  select b.id into v_badge_id
  from public.name_badges b
  where b.code = 'publisher'
  limit 1;

  if v_badge_id is not null then
    if v_active then
      insert into public.user_name_badges (user_id, badge_id, assigned_by, assigned_at)
      values (p_user_id, v_badge_id, null, now())
      on conflict (user_id, badge_id) do nothing;
    else
      delete from public.user_name_badges ub
      where ub.user_id = p_user_id
        and ub.badge_id = v_badge_id;
    end if;
  end if;

  begin
    v_room := public.publishers_room_sync(p_user_id);
  exception when others then
    raise notice 'publishers_room_sync failed: %', sqlerrm;
    v_room := 'error';
  end;

  return jsonb_build_object(
    'user_id', p_user_id,
    'is_publisher', v_active,
    'application_approved', v_approved,
    'manually_granted', v_granted,
    'room', v_room
  );
end;
$function$;

-- Mevcut tetikleyici aynı imzayla incecik bir sarmalayıcıya döner: başvuru
-- durumunda her değiştiğinde bayrak, rozet VE grup birlikte tazelenir.
create or replace function public.sync_profile_publisher_title()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  perform public.publisher_status_refresh(new.user_id);
  return new;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 5) Fanout: odanın sessiz kanalı ve kendi çanı push yüküne taşınır
-- -----------------------------------------------------------------------------
create or replace function public.notifications_room_fanout(p_message_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_message public.messages;
  v_room_title text;
  v_channel text;
  v_sound text;
  v_rec record;
  v_preview text;
  v_lang text;
  v_tr boolean;
  v_sender text;
  v_title text;
  v_body text;
  v_bucket integer;
  v_everyone boolean := false;
  v_sent integer := 0;
begin
  select m.* into v_message from public.messages m where m.id = p_message_id;
  if not found or v_message.kind = 'system' or v_message.deleted_at is not null then
    return 0;
  end if;

  select c.title,
         nullif(btrim(coalesce(c.settings ->> 'notify_channel', '')), ''),
         nullif(btrim(coalesce(c.settings ->> 'notify_sound', '')), '')
  into v_room_title, v_channel, v_sound
  from public.conversations c
  where c.id = v_message.conversation_id;

  select coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
                  pr.username, 'Sigo')
  into v_sender
  from public.profiles pr
  where pr.id = v_message.sender_id;

  v_preview := left(coalesce(v_message.body, ''), 140);
  v_everyone := coalesce((v_message.mentions ->> 'all')::boolean, false);
  v_bucket := floor(extract(epoch from now()) / 60)::int;

  for v_rec in
    select cp.user_id,
           cp.muted,
           cp.notif_mode,
           cp.mute_until,
           (
             exists (
               select 1 from jsonb_array_elements_text(
                 case when jsonb_typeof(v_message.mentions -> 'users') = 'array'
                      then v_message.mentions -> 'users'
                      else '[]'::jsonb end
               ) as mu(uid)
               where mu.uid = cp.user_id::text
             )
             or exists (
               select 1 from public.message_mentions mm
               where mm.message_id = v_message.id and mm.user_id = cp.user_id
             )
           ) as mentioned,
           (v_message.reply_to_id is not null and exists (
              select 1 from public.messages r
              where r.id = v_message.reply_to_id and r.sender_id = cp.user_id
           )) as replied
    from public.conversation_participants cp
    where cp.conversation_id = v_message.conversation_id
      and cp.user_id <> v_message.sender_id
      and cp.left_at is null
      and cp.banned_at is null
  loop
    if coalesce(v_rec.muted, false) then
      continue;
    end if;
    if v_rec.mute_until is not null and v_rec.mute_until > now() then
      continue;
    end if;
    if v_rec.notif_mode = 'mute' then
      continue;
    end if;
    if v_rec.notif_mode = 'mentions' and not (v_rec.mentioned or v_rec.replied or v_everyone) then
      continue;
    end if;
    if public.feed_blocked(v_rec.user_id, v_message.sender_id) then
      continue;
    end if;
    if not public.notifications_enabled(v_rec.user_id, 'message') then
      continue;
    end if;
    if not exists (
      select 1 from public.push_devices d
      where d.user_id = v_rec.user_id and not d.disabled
    ) then
      continue;
    end if;

    select pp.language into v_lang
    from public.profiles_private pp
    where pp.user_id = v_rec.user_id;
    v_tr := (v_lang = 'tr');

    if v_rec.notif_mode = 'mentions' and v_rec.mentioned and not v_everyone then
      v_title := (v_sender || ' · ' || coalesce(v_room_title, 'Sigo')) ||
                 case when v_tr then ' — senden bahsetti' else ' mentioned you' end;
    else
      v_title := v_sender || ' · ' || coalesce(v_room_title, 'Sigo');
    end if;

    v_body := case
      when char_length(v_preview) > 0 then v_preview
      when v_message.kind = 'image' then case when v_tr then '[Fotoğraf]' else '[Photo]' end
      when v_message.kind = 'video' then case when v_tr then '[Video]' else '[Video]' end
      when v_message.kind = 'audio' then case when v_tr then '[Ses kaydı]' else '[Voice message]' end
      when v_message.kind = 'file' then case when v_tr then '[Dosya]' else '[File]' end
      when v_message.kind = 'gift' then case when v_tr then '[Hediye]' else '[Gift]' end
      when v_message.kind = 'location' then case when v_tr then '[Konum]' else '[Location]' end
      else case when v_tr then 'Yeni mesaj' else 'New message' end
    end;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_rec.user_id,
      'message',
      'group:' || v_message.conversation_id::text || ':' || v_rec.user_id::text || ':' || v_bucket::text,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/chat/' || v_message.conversation_id::text,
          'type', 'message',
          'room', true,
          'conversation_id', v_message.conversation_id::text,
          'message_id', v_message.id::text,
          'sender_id', v_message.sender_id::text
        )
        -- Sessiz kanal yalnız işaretli odalarda yazılır; diğer odaların yükü
        -- bayt bayt eskisiyle aynı kalır.
        || case when v_channel is not null
             then jsonb_build_object('channel', v_channel) else '{}'::jsonb end
        || case when v_sound is not null
             then jsonb_build_object('sound', v_sound) else '{}'::jsonb end
      )
    )
    on conflict (dedupe_key) do update
      set payload = excluded.payload,
          created_at = now()
      where push_queue.status = 'queued';

    if found then
      v_sent := v_sent + 1;
    end if;
  end loop;

  return v_sent;
end;
$function$;

-- -----------------------------------------------------------------------------
-- 6) Yönetici RPC'si: başvuruya gerek olmadan yayıncı ata / geri al
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_publisher(
  p_user_id uuid,
  p_enabled boolean default true,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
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
        'Tebrikler ' || v_name || '! Sigo yayıncısı oldun ve "Sigo Yayıncılar" grubuna eklendin.',
        jsonb_build_object('source', 'publisher', 'deep_link', '/rooms'),
        'publisher-manual-' || p_user_id::text || '-granted',
        'Your Sigo publisher status is approved',
        'Congratulations ' || v_name || '! You are a Sigo publisher and joined the "Sigo Publishers" group.'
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
-- 7) Yönetici RPC'si: grup odasının canlı durumu
-- -----------------------------------------------------------------------------
create or replace function public.admin_publishers_room()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_title text;
  v_avatar text;
  v_members integer := 0;
  v_admins integer := 0;
  v_last timestamptz;
  v_preview text;
  v_publisher_count integer := 0;
  v_joined boolean := false;
begin
  perform public.admin_require('publishers.view');

  select c.id, c.title, c.avatar_url, c.last_message_at, c.last_message_preview
  into v_conv, v_title, v_avatar, v_last, v_preview
  from public.conversations c
  where coalesce(c.settings ->> 'system_room', '') = 'publishers'
  order by (c.archived_at is not null), c.created_at
  limit 1;

  if v_conv is not null then
    select count(*)::int into v_members
    from public.conversation_participants cp
    where cp.conversation_id = v_conv
      and cp.left_at is null
      and cp.banned_at is null;

    select count(*)::int into v_admins
    from public.conversation_participants cp
    where cp.conversation_id = v_conv
      and cp.left_at is null
      and cp.banned_at is null
      and public.messaging_role_rank(cp.role) >= 3;
  end if;

  select count(*)::int into v_publisher_count
  from public.profiles p
  where p.is_publisher;

  if v_uid is not null and v_conv is not null then
    select exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = v_conv
        and cp.user_id = v_uid
        and cp.left_at is null
        and cp.banned_at is null
    ) into v_joined;
  end if;

  return jsonb_build_object(
    'conversation_id', v_conv,
    'title', coalesce(v_title, 'Sigo Yayıncılar'),
    'avatar_url', v_avatar,
    'member_count', coalesce(v_members, 0),
    'admin_count', coalesce(v_admins, 0),
    'publisher_count', coalesce(v_publisher_count, 0),
    'last_message_at', v_last,
    'last_message_preview', v_preview,
    'joined', coalesce(v_joined, false)
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 8) Yetki kabuğu
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure::text as sig
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('publishers_room_ensure', 'publishers_room_sync', 'publisher_status_refresh')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;

  for r in
    select p.oid::regprocedure::text as sig
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('admin_set_publisher', 'admin_publishers_room')
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 9) Backfill: odayı kur, mevcut tüm yayıncıları sabitli olarak al
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  perform public.publishers_room_ensure();

  for r in
    select distinct target.id as user_id
    from (
      select pa.user_id as id
      from public.publisher_applications pa
      where pa.status = 'approved'
      union
      select p.id
      from public.profiles p
      where p.publisher_granted_by is not null
         or p.is_publisher
    ) target
  loop
    begin
      perform public.publisher_status_refresh(r.user_id);
    exception when others then
      raise notice 'publisher_status_refresh(% ) failed: %', r.user_id, sqlerrm;
    end;
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 10) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270508000000', 'sigo_publishers_room')
on conflict (version) do update set name = excluded.name;

commit;
