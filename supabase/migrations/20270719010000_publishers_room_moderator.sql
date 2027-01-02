-- =============================================================================
-- "Sigo Yayıncılar" grubu — dışarıdan yetkili moderatör atama + tanıtım mesajı
-- =============================================================================
-- Amaç: Yönetici, yayıncı olmayan (dışarıdan) bir hesabı "Sigo Yayıncılar"
-- grubuna yetkili/moderatör (oda rolü 'admin') olarak ekleyebilsin ve gruba
-- onu tanıtan bir duyuru mesajı gönderebilsin. Tek RPC hem üyeliği hem
-- tanıtımı atomik biçimde yazar.
--
-- 1) `publishers_room_gender_blocked` yeniden tanımlanır: oda yalnız kadın
--    yayıncılara kapalıdır; ancak odada etkin `owner`/`admin` rolüyle bulunan
--    hesap (yöneticinin atadığı dışarıdan moderatör) cinsiyet kuralından
--    muaftır. Böylece `messaging_room_of` odayı ona açar, okuyabilir/yazabilir.
--    `messaging_room_add` üzerinden gelen otomatik eklemeler yine kurala tabidir.
--
-- 2) `admin_publishers_room_add_moderator(p_user_id, p_reason, p_intro)`:
--      - Yetki: `publishers.manage`; gerekçe zorunlu (en az 3 karakter).
--      - Hedef hesap: var olmalı, etkin olmalı, grupta sahip (owner) olmamalı,
--        gruptan yasaklanmış olmamalı.
--      - Oda yoksa `publishers_room_ensure()` kurar; üyelik `conversation_participants`
--        tablosuna role='admin', joined_via='manual' (personel değilse), pinned=true
--        olarak yazılır/güncellenir. `joined_via='manual'` seçimi, personel
--        eşitleyicisinin (`group_platform_room_staff_sync`) dışarıdan moderatörü
--        daha sonra düşürmemesi içindir.
--      - `p_intro` doluysa yöneticinin kendi hesabından normal metin mesajı olarak
--        gruba yazılır (makbuzlar, sohbet son mesajı ve bildirim/push tetikleri
--        `admin_chat_send_message` ile aynı biçimde işlenir).
--      - Tüm işlem oda denetimine (`group_audit`, 'set_role') ve yönetici işlem
--        geçmişine (`admin_audit_log`, 'publisher_room_moderator_add') yazılır.
--
-- Paylaşılan fonksiyon `publishers_room_gender_blocked` gövdesi canlı tanımdan
-- birebir alınıp yalnızca moderatör muafiyeti eklenmiştir (Supabase drift kuralı).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Cinsiyet kuralı: odada etkin owner/admin olan hesap muaftır.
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
      and not exists (
        select 1
        from public.conversation_participants cp
        join public.conversations c on c.id = cp.conversation_id
        where cp.user_id = p_user_id
          and coalesce(c.settings ->> 'system_room', '') = 'publishers'
          and cp.left_at is null
          and cp.banned_at is null
          and cp.role in ('owner', 'admin')
      )
  );
$$;

comment on function public.publishers_room_gender_blocked(uuid) is
  'true: hesap erkek ve yönetici/resmî/atadığı moderatör değil — "Sigo Yayıncılar" odası bu hesaba kapalıdır.';

-- -----------------------------------------------------------------------------
-- 2) Yönetici: dışarıdan yetkili moderatör ekle + tanıtım mesajı yaz.
-- -----------------------------------------------------------------------------
create or replace function public.admin_publishers_room_add_moderator(
  p_user_id uuid,
  p_reason text default null,
  p_intro text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := btrim(coalesce(p_reason, ''));
  v_intro text := nullif(btrim(coalesce(p_intro, '')), '');
  v_conv uuid;
  v_profile public.profiles%rowtype;
  v_status text;
  v_row public.conversation_participants%rowtype;
  v_before jsonb := null;
  v_state text := 'added';
  v_msg_id uuid;
  v_msg_at timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.admin_require('publishers.manage');

  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_user_id;
  if not found then
    raise exception 'user_not_found' using errcode = '22023';
  end if;

  select pp.status::text into v_status
  from public.profiles_private pp
  where pp.user_id = p_user_id;
  if coalesce(v_status, 'active') <> 'active' then
    raise exception 'account_not_active' using errcode = '22023';
  end if;

  v_conv := public.publishers_room_ensure();

  select * into v_row
  from public.conversation_participants
  where conversation_id = v_conv and user_id = p_user_id
  for update;

  if found then
    if public.messaging_role_rank(v_row.role) >= 4 then
      raise exception 'room_owner_protected' using errcode = '42501';
    end if;
    if v_row.banned_at is not null then
      raise exception 'room_banned' using errcode = '42501';
    end if;

    v_before := jsonb_build_object(
      'role', v_row.role,
      'joined_via', v_row.joined_via,
      'left', v_row.left_at is not null,
      'banned', v_row.banned_at is not null
    );

    if v_row.role = 'admin' and v_row.left_at is null and v_row.deleted_at is null then
      v_state := 'existing';
    else
      v_state := 'updated';
    end if;

    update public.conversation_participants cp
    set role = 'admin',
        left_at = null,
        deleted_at = null,
        pinned = true,
        joined_via = case
          when cp.joined_via = 'platform_staff' then 'platform_staff'
          else 'manual'
        end
    where cp.conversation_id = v_conv
      and cp.user_id = p_user_id;
  else
    insert into public.conversation_participants (
      conversation_id, user_id, role, notif_mode, joined_via, pinned, joined_at
    )
    values (
      v_conv, p_user_id, 'admin', 'all', 'manual', true, now()
    );
  end if;

  if v_intro is not null then
    if char_length(v_intro) > 4000 then
      raise exception 'message_too_long' using errcode = '22023';
    end if;

    insert into public.messages (conversation_id, sender_id, client_id, body, kind)
    values (v_conv, v_uid, gen_random_uuid(), v_intro, 'text')
    returning id, created_at into v_msg_id, v_msg_at;

    insert into public.message_receipts (message_id, user_id)
    select v_msg_id, cp.user_id
    from public.conversation_participants cp
    where cp.conversation_id = v_conv
    on conflict do nothing;

    update public.message_receipts
    set delivered_at = coalesce(delivered_at, now()),
        read_at = coalesce(read_at, now())
    where message_id = v_msg_id
      and user_id = v_uid;

    update public.conversations
    set last_message_at = v_msg_at,
        last_message_preview = left(v_intro, 140),
        last_message_kind = 'text'
    where id = v_conv;
  end if;

  perform public.messaging_room_audit(
    v_conv,
    v_uid,
    'set_role',
    p_user_id,
    v_msg_id,
    v_reason,
    jsonb_build_object('role', 'admin', 'source', 'publishers_moderator')
  );

  perform public.admin_log(
    'publisher_room_moderator_add',
    'conversation',
    v_conv::text,
    v_before,
    jsonb_build_object(
      'user_id', p_user_id,
      'username', v_profile.username,
      'role', 'admin',
      'state', v_state,
      'joined_via', case when v_row.joined_via = 'platform_staff' then 'platform_staff' else 'manual' end,
      'intro_message_id', v_msg_id,
      'intro_preview', case when v_intro is null then null else left(v_intro, 240) end
    ),
    v_reason
  );

  return jsonb_build_object(
    'ok', true,
    'conversation_id', v_conv,
    'user_id', p_user_id,
    'username', v_profile.username,
    'name', coalesce(
      nullif(btrim(concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
      nullif(btrim(coalesce(v_profile.username, '')), ''),
      left(p_user_id::text, 8)
    ),
    'avatar_url', v_profile.avatar_url,
    'role', 'admin',
    'state', v_state,
    'intro_message_id', v_msg_id,
    'intro_sent', v_msg_id is not null
  );
end;
$$;

revoke all on function public.admin_publishers_room_add_moderator(uuid, text, text) from public, anon;
grant execute on function public.admin_publishers_room_add_moderator(uuid, text, text) to authenticated;
grant execute on function public.admin_publishers_room_add_moderator(uuid, text, text) to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270719010000', 'publishers_room_moderator')
on conflict (version) do update set name = excluded.name;

commit;
