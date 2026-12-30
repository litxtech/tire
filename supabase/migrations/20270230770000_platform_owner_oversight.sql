-- =============================================================================
-- 20270230770000_platform_owner_oversight.sql
--
-- "Platform sahibi denetimde" modu.
--
-- Ne getiriyor
--   * Yönetici panelinden bir kişi "platform sahibi" seçilir ve denetim modu
--     açılır. Mod açıkken uygulamanın Keşfet başlığında (kampanya bannerı ve
--     bildirim ziliyle aynı bölgede) sahibin adı/avatarıyla bir banner çıkar:
--     "Platform sahibi denetimde — endişeleriniz veya sorularınız varsa hemen sorun."
--   * Bannera dokunan kullanıcı otomatik olarak özel sohbet odasına katılır ve
--     tasarımlı oda ekranı açılır; sorularını oradan sorar.
--   * Mod kapatılınca banner kaybolur; oda ve geçmiş korunur, yeniden açılınca
--     aynı oda yeniden kullanılır. Yönetici kişiyi değiştirebilir: oda sahibi
--     yeni kişiye devredilir, eski sahip normal üye olur.
--
-- Tasarım kararları
--   * Tek satırlık singleton ayar tablosu (`platform_owner_oversight`), RLS açık
--     ve istemciye kapalı; yalnız security definer RPC'ler okur/yazar.
--   * Oda `kind='group'` + `is_platform=false` olarak açılır. `is_platform` true
--     YAPILMAZ: platform rozeti `group_platform_room_ensure()` (Sigo Ajanslar)
--     odasına aittir. Denetim odası ayırt ediciliği `settings.oversight = true`
--     ve tekilliği singleton tablodaki `conversation_id` ile sağlanır.
--   * Üye tavanı 5000, `can_send='all'` (herkes soru sorabilsin), medya açık,
--     yavaş mod yok, duyuru modu kapalı.
--   * Yeni izinler: `platform_oversight.view` / `platform_oversight.manage`
--     (super_admin + admin).
--   * Bu dosya begin/commit İÇERMEZ (uygulayıcı tek transaction'a sarar).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Singleton ayar tablosu
-- -----------------------------------------------------------------------------
create table if not exists public.platform_owner_oversight (
  id boolean primary key default true,
  enabled boolean not null default false,
  owner_user_id uuid references auth.users (id) on delete set null,
  conversation_id uuid references public.conversations (id) on delete set null,
  started_at timestamptz,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint platform_owner_oversight_singleton check (id)
);

insert into public.platform_owner_oversight (id)
values (true)
on conflict (id) do nothing;

alter table public.platform_owner_oversight enable row level security;
revoke all on table public.platform_owner_oversight from public, anon, authenticated;
grant select on table public.platform_owner_oversight to service_role;

comment on table public.platform_owner_oversight is
  'Platform sahibi denetimde modu: seçilen sahip, banner ve otomatik açılan soru odası (tek satır).';

-- -----------------------------------------------------------------------------
-- 2) Yardımcılar (istemciye kapalı; yalnız security definer RPC'ler çağırır)
-- -----------------------------------------------------------------------------
create or replace function public.platform_oversight_owner_json(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', case when p.avatar_url like 'https://%' then p.avatar_url else null end,
    'identity_verified', coalesce(p.identity_verified, false),
    'identity_gender', p.identity_gender
  )
  from public.profiles p
  where p.id = p_user_id;
$$;

-- Yönetici paneli yükü: ayar + sahibin profili + odanın canlı özeti.
create or replace function public.platform_oversight_admin_payload()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.platform_owner_oversight;
  v_conv public.conversations;
  v_room jsonb;
  v_members integer := 0;
  v_effective boolean := false;
begin
  select * into v_row from public.platform_owner_oversight where id = true;
  if not found then
    return jsonb_build_object('enabled', false, 'stored_enabled', false);
  end if;

  if v_row.conversation_id is not null then
    select * into v_conv from public.conversations where id = v_row.conversation_id;
  end if;

  if v_conv.id is not null then
    select count(*)::int into v_members
    from public.conversation_participants cp
    where cp.conversation_id = v_conv.id
      and cp.left_at is null
      and cp.banned_at is null;

    v_room := jsonb_build_object(
      'conversation_id', v_conv.id,
      'title', v_conv.title,
      'avatar_url', v_conv.avatar_url,
      'kind', v_conv.kind,
      'member_count', v_members,
      'member_limit', v_conv.member_limit,
      'created_at', v_conv.created_at,
      'last_message_at', v_conv.last_message_at,
      'last_message_preview', v_conv.last_message_preview,
      'archived', v_conv.archived_at is not null
    );
  end if;

  v_effective := coalesce(v_row.enabled, false)
    and v_row.owner_user_id is not null
    and v_room is not null
    and coalesce((v_room ->> 'archived')::boolean, false) = false;

  return jsonb_build_object(
    'enabled', v_effective,
    'stored_enabled', coalesce(v_row.enabled, false),
    'owner_user_id', v_row.owner_user_id,
    'owner', case
      when v_row.owner_user_id is not null
        then public.platform_oversight_owner_json(v_row.owner_user_id)
      else null
    end,
    'conversation_id', v_row.conversation_id,
    'room', v_room,
    'started_at', v_row.started_at,
    'updated_at', v_row.updated_at,
    'updated_by', v_row.updated_by
  );
end;
$$;

-- Odayı kurar/yeniden kullanır ve sahibini günceller; oda kimliğini döner.
-- Yalnız admin_set_platform_owner_oversight çağırır (yetki orada denetlenir).
create or replace function public.platform_oversight_room_ensure(
  p_owner uuid,
  p_actor uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.platform_owner_oversight;
  v_profile public.profiles;
  v_conv uuid;
  constant_title text := 'Platform Sahibi Denetimde';
  v_avatar text;
begin
  if p_owner is null then
    raise exception 'user_required' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = p_owner;
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  v_avatar := case
    when v_profile.avatar_url like 'https://%' then v_profile.avatar_url
    else null
  end;

  select * into v_row from public.platform_owner_oversight where id = true;
  if not found then
    insert into public.platform_owner_oversight (id) values (true)
    on conflict (id) do nothing;
    select * into v_row from public.platform_owner_oversight where id = true;
  end if;

  if v_row.conversation_id is not null then
    select c.id into v_conv
    from public.conversations c
    where c.id = v_row.conversation_id
      and c.kind <> 'direct';
  end if;

  if v_conv is null then
    insert into public.conversations (
      kind, title, avatar_url, owner_user_id, settings,
      is_primary, is_platform, member_limit, created_by_admin, created_by
    )
    values (
      'group',
      constant_title,
      v_avatar,
      p_owner,
      jsonb_build_object(
        'can_send', 'all',
        'slow_mode_seconds', 0,
        'allow_media', true,
        'allow_member_list', true,
        'announcement_only', false,
        'oversight', true
      ),
      false,
      false,
      5000,
      true,
      coalesce(p_actor, p_owner)
    )
    returning id into v_conv;

    perform public.messaging_room_audit(
      v_conv, coalesce(p_actor, p_owner), 'create', p_owner, null, null,
      jsonb_build_object('oversight', true)
    );
  else
    -- Var olan oda yeniden kullanılır: başlık/avatar/sahip tazelenir, arşiv açılır.
    update public.conversations
    set title = constant_title,
        owner_user_id = p_owner,
        avatar_url = v_avatar,
        settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object(
          'oversight', true,
          'can_send', 'all',
          'announcement_only', false
        ),
        archived_at = null,
        member_limit = greatest(coalesce(member_limit, 200), 5000)
    where id = v_conv;
  end if;

  update public.platform_owner_oversight
  set conversation_id = v_conv
  where id = true;

  return v_conv;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3) Yönetici RPC'leri
-- -----------------------------------------------------------------------------
create or replace function public.admin_get_platform_owner_oversight()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('platform_oversight.view');
  return public.platform_oversight_admin_payload();
end;
$$;

create or replace function public.admin_set_platform_owner_oversight(
  p_user_id uuid default null,
  p_enabled boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := (select auth.uid());
  v_row public.platform_owner_oversight;
  v_owner public.profiles;
  v_conv uuid;
  v_old_owner uuid;
  v_before jsonb;
  v_after jsonb;
  v_want boolean := coalesce(p_enabled, true);
begin
  perform public.admin_require('platform_oversight.manage');

  select * into v_row from public.platform_owner_oversight where id = true;
  if not found then
    insert into public.platform_owner_oversight (id) values (true)
    on conflict (id) do nothing;
    select * into v_row from public.platform_owner_oversight where id = true;
  end if;

  v_before := public.platform_oversight_admin_payload();

  if v_want then
    if p_user_id is null then
      raise exception 'user_required' using errcode = '22023';
    end if;

    select * into v_owner from public.profiles where id = p_user_id;
    if not found then
      raise exception 'user_not_found' using errcode = 'P0002';
    end if;

    v_old_owner := v_row.owner_user_id;
    v_conv := public.platform_oversight_room_ensure(p_user_id, v_actor);

    -- Eski sahip artık platform sahibi değilse oda içinde normal üye olur.
    if v_old_owner is not null and v_old_owner <> p_user_id then
      update public.conversation_participants
      set role = 'member'
      where conversation_id = v_conv
        and user_id = v_old_owner
        and role = 'owner'
        and banned_at is null;
    end if;

    -- Yeni sahip odanın owner'ı olur; daha önce yasaklanmış/ayrılmış olsa bile
    -- sahip olarak geri döner (üye tavanı sahibi engellemez).
    insert into public.conversation_participants
      (conversation_id, user_id, role, notif_mode, joined_via)
    values (v_conv, p_user_id, 'owner', 'all', 'oversight')
    on conflict (conversation_id, user_id) do update
    set role = 'owner',
        left_at = null,
        banned_at = null,
        notif_mode = 'all',
        joined_via = 'oversight';

    -- İşlemi yapan yönetici de odaya admin olarak katılır; odada yanıt verebilir.
    if v_actor is not null then
      perform public.messaging_room_add(v_conv, v_actor, 'admin', 'all', 'oversight_admin');
    end if;

    update public.platform_owner_oversight
    set enabled = true,
        owner_user_id = p_user_id,
        conversation_id = v_conv,
        started_at = case
          when v_row.enabled
            and v_row.owner_user_id is not distinct from p_user_id
            and v_row.started_at is not null
            then v_row.started_at
          else now()
        end,
        updated_by = v_actor,
        updated_at = now()
    where id = true;

    -- Sahip ilk kez atandığında ya da değiştiğinde odada sistem notu düşülür.
    if v_old_owner is distinct from p_user_id then
      perform public.messaging_room_system(
        v_conv,
        p_user_id,
        'Platform sahibi denetimde: @' || coalesce(v_owner.username, 'platform')
          || '. Endişelerinizi ve sorularınızı bu odadan iletebilirsiniz.'
      );
    end if;
  else
    update public.platform_owner_oversight
    set enabled = false,
        updated_by = v_actor,
        updated_at = now()
    where id = true;
  end if;

  v_after := public.platform_oversight_admin_payload();

  perform public.admin_log(
    case when v_want then 'platform_oversight.enable' else 'platform_oversight.disable' end,
    'platform_owner_oversight',
    'singleton',
    v_before,
    v_after,
    p_reason
  );

  return v_after;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4) Uygulama RPC'leri (oturum açmış her kullanıcı)
-- -----------------------------------------------------------------------------
create or replace function public.platform_oversight_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.platform_owner_oversight;
  v_owner jsonb;
  v_room public.conversations;
  v_members integer := 0;
  v_joined boolean := false;
begin
  select * into v_row from public.platform_owner_oversight where id = true;
  if not found
     or not v_row.enabled
     or v_row.owner_user_id is null
     or v_row.conversation_id is null then
    return jsonb_build_object('enabled', false);
  end if;

  select * into v_room
  from public.conversations c
  where c.id = v_row.conversation_id
    and c.kind <> 'direct'
    and c.archived_at is null;
  if not found then
    return jsonb_build_object('enabled', false);
  end if;

  v_owner := public.platform_oversight_owner_json(v_row.owner_user_id);
  if v_owner is null then
    return jsonb_build_object('enabled', false);
  end if;

  select count(*)::int into v_members
  from public.conversation_participants cp
  where cp.conversation_id = v_room.id
    and cp.left_at is null
    and cp.banned_at is null;

  if v_uid is not null then
    select exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = v_room.id
        and cp.user_id = v_uid
        and cp.left_at is null
        and cp.banned_at is null
    ) into v_joined;
  end if;

  return jsonb_build_object(
    'enabled', true,
    'owner', v_owner,
    'conversation_id', v_room.id,
    'joined', coalesce(v_joined, false),
    'member_count', coalesce(v_members, 0),
    'started_at', v_row.started_at
  );
end;
$$;

-- Banner'a dokunan kullanıcıyı denetim odasına katar ve oda kimliğini döner.
create or replace function public.platform_oversight_join()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.platform_owner_oversight;
  v_state text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_row from public.platform_owner_oversight where id = true;
  if not found
     or not v_row.enabled
     or v_row.owner_user_id is null
     or v_row.conversation_id is null
     or not exists (
       select 1 from public.conversations c
       where c.id = v_row.conversation_id
         and c.kind <> 'direct'
         and c.archived_at is null
     ) then
    raise exception 'oversight_disabled' using errcode = 'P0002';
  end if;

  v_state := public.messaging_room_add(v_row.conversation_id, v_uid, 'member', 'all', 'oversight');

  if v_state = 'banned' then
    raise exception 'room_banned' using errcode = '42501';
  elsif v_state = 'overflow' then
    raise exception 'room_overflow' using errcode = '54000';
  elsif v_state = 'missing_room' or v_state = 'skipped' then
    raise exception 'oversight_disabled' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'conversation_id', v_row.conversation_id,
    'state', v_state
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 5) Erişim izinleri
-- -----------------------------------------------------------------------------
revoke all on function public.platform_oversight_owner_json(uuid) from public, anon, authenticated;
revoke all on function public.platform_oversight_admin_payload() from public, anon, authenticated;
revoke all on function public.platform_oversight_room_ensure(uuid, uuid) from public, anon, authenticated;

revoke all on function public.admin_get_platform_owner_oversight() from public, anon;
grant execute on function public.admin_get_platform_owner_oversight() to authenticated;

revoke all on function public.admin_set_platform_owner_oversight(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_platform_owner_oversight(uuid, boolean, text) to authenticated;

revoke all on function public.platform_oversight_state() from public, anon;
grant execute on function public.platform_oversight_state() to authenticated;

revoke all on function public.platform_oversight_join() from public, anon;
grant execute on function public.platform_oversight_join() to authenticated;

-- -----------------------------------------------------------------------------
-- 6) Yetki kataloğu
-- -----------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description) values
  ('platform_oversight.view', 'Platform sahibi denetimi durumunu görüntüleme'),
  ('platform_oversight.manage', 'Platform sahibi denetimini başlatma, durdurma ve sahip seçme')
on conflict (permission) do update set description = excluded.description;

insert into public.admin_role_permissions (role, permission) values
  ('super_admin', 'platform_oversight.view'),
  ('super_admin', 'platform_oversight.manage'),
  ('admin', 'platform_oversight.view'),
  ('admin', 'platform_oversight.manage')
on conflict do nothing;
