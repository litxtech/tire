-- =============================================================================
-- 20270230800000_group_moderator_controls.sql
--
-- Grup/oda yönetiminde moderatör (oda 'admin' rolü) yetki eşitliği + üye arama.
--
-- İstek: platform yöneticisi dilediği zaman grup kurabilmeli, profil fotoğrafı
-- koyabilmeli, moderatör atayabilmeli, kullanıcı ekleyip çıkarabilmeli ve
-- grupta tüm işlemleri yapabilmeli; atadığı moderatör de aynı işlemleri
-- yapabilmeli.
--
-- Önceki durum (20270229640000_agency_group_chats.sql):
--   * group_create serbest grupları zaten `agencies.manage` izinli yöneticilere
--     açıyor ve p_avatar_url / p_admin_ids / p_member_ids kabul ediyordu; istemci
--     yalnızca başlık gönderiyordu (bu göç sunucu tarafında ek bir kapı açmaz).
--   * group_remove_member admin'in (rol 'admin', rütbe 3) başka bir admin'i
--     çıkarmasını engelliyordu (`target_rank >= rank`). Artık rütbe eşitliği
--     serbest; yalnız rütbe 4 (oda sahibi / resmî @sigo) ve resmî hesap korunur.
--   * group_mute admin'in başka bir admin'i susturmasını engelliyordu; eşit
--     rütbeli moderatörler artık birbirini susturabilir (rütbe 4 yine korunur).
--   * group_update_settings `member_limit` değişikliğini yalnız rütbe 4'e
--     açıyordu; oda moderatörü de değiştirebilir.
--   * Yeni `group_search_users(conversation_id, query, limit)`: oda moderatörünün
--     üye eklerken kullanıcı arayabilmesi için. Sonuçlar yalnız aktif hesapları
--     döndürür, mevcut üyelik/yasak durumunu işaretler; ajans odasında çağıran
--     platform yöneticisi veya rütbe 4 değilse ajansla ilişkili hesaplarla
--     sınırlanır (group_add_members ile aynı kural).
--
-- İşletim sistemi güncelleme ekranı göçü (20270230780000) bu göçün kapsamı
-- dışındadır; canlı tanımlar yazılmadan önce tekrar okunmalıdır.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Üye çıkarma: eşit rütbeli (moderatör → moderatör) çıkarma serbest
-- ---------------------------------------------------------------------------

create or replace function public.group_remove_member(
  p_conversation_id uuid,
  p_user_id uuid,
  p_ban boolean default false,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_target jsonb;
  v_rank integer;
  v_target_rank integer;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if p_user_id is null then
    raise exception 'user_required' using errcode = '22023';
  end if;
  if p_user_id = v_uid then
    return public.group_leave(p_conversation_id);
  end if;

  v_rank := public.messaging_role_rank(v_room ->> 'role');
  select public.messaging_role_rank(cp.role) into v_target_rank
  from public.conversation_participants cp
  where cp.conversation_id = p_conversation_id and cp.user_id = p_user_id;

  if v_target_rank is null then
    return jsonb_build_object('ok', true, 'state', 'not_member');
  end if;
  -- Lider (platform) herkesi atar; moderatörler eşit rütbeli diğer moderatörü
  -- çıkarabilir; rütbe 4 (oda sahibi) ve resmî @sigo hesabı korunur.
  if v_rank < 4 and (v_target_rank > v_rank or p_user_id = public.official_account_user('sigo')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.conversation_participants
  set left_at = case when coalesce(p_ban, false) then left_at else coalesce(left_at, now()) end,
      banned_at = case when coalesce(p_ban, false) then now() else banned_at end
  where conversation_id = p_conversation_id and user_id = p_user_id;

  v_target := jsonb_build_object('username',
    (select pr.username from public.profiles pr where pr.id = p_user_id));

  perform public.messaging_room_audit(p_conversation_id, v_uid,
    case when coalesce(p_ban, false) then 'ban' else 'remove_member' end,
    p_user_id, null, p_reason, v_target);

  perform public.messaging_room_system(
    p_conversation_id, v_uid,
    coalesce(v_target ->> 'username', 'Bir üye') ||
      case when coalesce(p_ban, false) then ' odadan uzaklaştırıldı.' else ' odadan çıkarıldı.' end
  );

  return jsonb_build_object('ok', true, 'state',
    case when coalesce(p_ban, false) then 'banned' else 'removed' end);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2) Susturma: moderatör eşit rütbeli moderatörü susturabilir (rütbe 4 hariç)
-- ---------------------------------------------------------------------------

create or replace function public.group_mute(
  p_conversation_id uuid,
  p_user_id uuid default null,
  p_until timestamp with time zone default null,
  p_forever boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_target uuid;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'member');
  v_target := coalesce(p_user_id, v_uid);

  if v_target <> v_uid then
    if public.messaging_role_rank(v_room ->> 'role') < 3 then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if public.messaging_role_rank(v_room ->> 'role') < public.messaging_role_rank(
      (select cp.role from public.conversation_participants cp
       where cp.conversation_id = p_conversation_id and cp.user_id = v_target)
    ) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    perform public.messaging_room_audit(p_conversation_id, v_uid, 'mute', v_target, null, null,
      jsonb_build_object('until', p_until, 'forever', coalesce(p_forever, false)));
  else
    perform public.messaging_room_audit(p_conversation_id, v_uid,
      case when p_until is null and not coalesce(p_forever, false) then 'unmute' else 'mute' end,
      v_uid, null, null, jsonb_build_object('until', p_until, 'forever', coalesce(p_forever, false)));
  end if;

  update public.conversation_participants
  set mute_until = case
        when coalesce(p_forever, false) then 'infinity'::timestamptz
        else p_until
      end,
      muted = case
        when v_target = v_uid and p_until is null and not coalesce(p_forever, false) then false
        when v_target = v_uid then true
        else muted
      end
  where conversation_id = p_conversation_id and user_id = v_target;

  return jsonb_build_object('ok', found, 'mute_until',
    (select cp.mute_until from public.conversation_participants cp
     where cp.conversation_id = p_conversation_id and cp.user_id = v_target));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Oda ayarları: member_limit moderatör (rütbe 3+) tarafından da değişir
-- ---------------------------------------------------------------------------

create or replace function public.group_update_settings(
  p_conversation_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_next jsonb;
  v_can_send text;
  v_slow integer;
  v_limit integer;
  v_bubble text;
begin
  -- messaging_room_assert 'admin' zaten rütbe >= 3 (moderatör ve sahip) ister.
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if jsonb_typeof(p_patch) is distinct from 'object' then
    raise exception 'invalid_patch' using errcode = '22023';
  end if;

  v_can_send := nullif(btrim(coalesce(p_patch ->> 'can_send', '')), '');
  if v_can_send is not null and v_can_send not in ('all', 'members', 'admins') then
    raise exception 'invalid_can_send' using errcode = '22023';
  end if;

  v_slow := nullif(coalesce(p_patch ->> 'slow_mode_seconds', ''), '')::int;
  if v_slow is not null and (v_slow < 0 or v_slow > 3600) then
    raise exception 'invalid_slow_mode' using errcode = '22023';
  end if;

  -- Palet anahtarları: istemcideki `ROOM_BUBBLE_COLORS` ile aynı liste.
  -- Bilinmeyen değer sessizce yutulmaz; arayüz hatayı `rooms.settingsFailed`
  -- olarak gösterir. Sıfırlama 'default' anahtarıyla yapılır (jsonb_strip_nulls
  -- null'ı tamamen düşürdüğü için "anahtarı sil" anlamına gelirdi).
  v_bubble := nullif(btrim(coalesce(p_patch ->> 'bubble_color', '')), '');
  if v_bubble is not null and v_bubble not in (
    'default', 'violet', 'azure', 'teal', 'green', 'amber', 'rose', 'graphite'
  ) then
    raise exception 'invalid_bubble_color' using errcode = '22023';
  end if;

  v_limit := nullif(coalesce(p_patch ->> 'member_limit', ''), '')::int;
  if v_limit is not null and (v_limit < 1 or v_limit > 5000) then
    raise exception 'invalid_member_limit' using errcode = '22023';
  end if;

  update public.conversations c
  set settings = coalesce(c.settings, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
        'can_send', v_can_send,
        'slow_mode_seconds', v_slow,
        'allow_media', case when p_patch ? 'allow_media'
                            then coalesce((p_patch ->> 'allow_media')::boolean, true) end,
        'allow_member_list', case when p_patch ? 'allow_member_list'
                            then coalesce((p_patch ->> 'allow_member_list')::boolean, true) end,
        'announcement_only', case when p_patch ? 'announcement_only'
                            then coalesce((p_patch ->> 'announcement_only')::boolean, false) end,
        'bubble_color', v_bubble
      ))
  where c.id = p_conversation_id;

  if v_limit is not null then
    update public.conversations set member_limit = v_limit where id = p_conversation_id;
  end if;

  select coalesce(settings, '{}'::jsonb) into v_next
  from public.conversations where id = p_conversation_id;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'settings', null, null, null, v_next);
  return jsonb_build_object('ok', true, 'settings', v_next,
    'room', public.messaging_room_of(p_conversation_id, v_uid));
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) Üye eklemek için kullanıcı arama (oda moderatörü)
-- ---------------------------------------------------------------------------

create or replace function public.group_search_users(
  p_conversation_id uuid,
  p_query text default null,
  p_limit integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_rank integer;
  v_agency uuid;
  v_free boolean;
  v_q text := nullif(btrim(coalesce(p_query, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  v_rank := public.messaging_role_rank(v_room ->> 'role');
  v_agency := (v_room ->> 'agency_id')::uuid;
  -- group_add_members ile aynı kural: serbest odada veya platform yöneticisi /
  -- oda sahibi için ajans bağı aranmaz; aksi halde sonuçlar ajansla sınırlanır.
  v_free := v_agency is null
    or v_rank >= 4
    or public.admin_has_permission(v_uid, 'agencies.manage');

  if v_q is null or char_length(v_q) < 2 then
    return jsonb_build_object('conversation_id', p_conversation_id, 'users', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'conversation_id', p_conversation_id,
    'users', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.id,
        'username', u.username,
        'first_name', u.first_name,
        'last_name', u.last_name,
        'avatar_url', u.avatar_url,
        'country_code', u.country_code,
        'identity_verified', u.identity_verified,
        'role', u.role,
        'in_room', u.in_room,
        'banned', u.banned,
        'left', u.left
      ) order by u.addable asc, u.username)
      from (
        select
          pr.id,
          pr.username,
          pr.first_name,
          pr.last_name,
          pr.avatar_url,
          pr.country_code,
          coalesce(pr.identity_verified, false) as identity_verified,
          cp.role,
          (cp.user_id is not null and cp.left_at is null and cp.banned_at is null) as in_room,
          (cp.banned_at is not null) as banned,
          (cp.user_id is not null and cp.banned_at is null and cp.left_at is not null) as left,
          case
            when cp.user_id is null or cp.left_at is not null or cp.banned_at is not null then 0
            else 1
          end as addable
        from public.profiles pr
        join public.profiles_private pp on pp.user_id = pr.id
        left join public.conversation_participants cp
          on cp.conversation_id = p_conversation_id and cp.user_id = pr.id
        where pp.status = 'active'
          and pr.id <> v_uid
          and pr.id is distinct from public.official_account_user('sigo')
          and (
            coalesce(pr.username, '') ilike '%' || v_q || '%'
            or btrim(concat_ws(' ', pr.first_name, pr.last_name)) ilike '%' || v_q || '%'
          )
          and (
            v_free
            or exists (
              select 1 from public.agency_members am
              where am.agency_id = v_agency and am.user_id = pr.id and am.status = 'active'
              union all
              select 1 from public.agency_creator_memberships acm
              where acm.agency_id = v_agency and acm.creator_user_id = pr.id
                and acm.creator_status = 'active'
            )
          )
        order by addable asc, pr.username
        limit v_limit
      ) u
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.group_search_users(uuid, text, integer) from public, anon;
grant execute on function public.group_search_users(uuid, text, integer) to authenticated, service_role;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230800000', 'group_moderator_controls')
on conflict (version) do nothing;

commit;
