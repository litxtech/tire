-- =============================================================================
-- 20270230050000_platform_room_staff_post.sql
--
-- "Sigo Ajanslar" odasında Sigo ekibi de yazamıyor.
--
-- Kök neden
--   Platform odası `can_send = 'admins'` ile doğuyor (20270229640000), yani
--   yalnız owner/admin yazar. Odaya giren herkesi kaydeden tek kapı
--   `agency_room_platform_enroll`, o da HERKES'i — ajans kimliği, ajans sahibi
--   ve süper admin dahil — `role = 'member'` olarak ekliyor. Odadaki tek
--   owner/yönetici satırı @sigo botu; bir insan o kimlikle oturum açamadığı
--   için pratikte odada hiç kimse yazamıyordu. Canlı doğrulama (2026-12-26):
--   12 katılımcının 11'i `member`, aktif super_admin'in bile
--   `messaging_room_of(...)->>'can_send' = false`.
--
-- Yeni kural
--   * Platform odasında "yönetici" = Sigo ekibi. `admin_members` satırı aktif
--     (`active = true`) ve hesabı ayaktaki (`profiles_private.status =
--     'active'`) herkes odada `admin` olur; `messaging_room_of` bunlara
--     `can_send = true` ve yönetici yetkisi verir. Ekipten olmayan biri
--     yönetici yapılmaz: ajans sahipleri/kimlikleri `member` kalır ve oda
--     onlar için duyuru tahtası olarak durur.
--   * Ekipten çıkarılan (pasife çekilen/silinen) kişi odada `member`'a düşer;
--     yöneticiliği admin kaydına bağlı kalır, ele geçmez hale gelmez.
--   * @sigo botunun `owner` satırına hiç dokunulmaz (rank 4 > admin).
--
-- Kapsam dışı (bilinçli)
--   Ajans odalarına (`kind = 'agency'`) dokunulmaz; ajans sahibinin kendi
--   odasında yazamaması ayrı bir konu ve orada `can_send = 'members'`.
--   Platform odasına "Sigo kimliğiyle" (bot adına) yazma yolu bu göçte
--   açılmıyor: `group_post_as_agency` ajans odası ister, platform odasında
--   `agency_id` boştur. Ekip şimdilik kendi hesabıyla yazar.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Eşitleme tek noktası: platform odası ↔ aktif Sigo ekibi
--
--    Idempotent ve çift yönlü. Bir kez çağrıldığında odayı `admin_members`
--    ile senkronlar: aktif olanları yükseltir, artık aktif olmayan personeli
--    düşürür. Yalnız `joined_via = 'platform_staff'` damgalı satırları
--    düşürür; ajans akışıyla gelmiş üyelikler kendi halinde bırakılır.
-- -----------------------------------------------------------------------------
create or replace function public.group_platform_room_staff_sync(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_up integer := 0;
  v_down integer := 0;
begin
  if p_conversation_id is null then
    return jsonb_build_object('promoted', 0, 'demoted', 0);
  end if;

  -- Yükselt: aktif Sigo ekibi odada yöneticidir.
  insert into public.conversation_participants
    (conversation_id, user_id, role, notif_mode, joined_via)
  select p_conversation_id, am.user_id, 'admin', 'all', 'platform_staff'
  from public.admin_members am
  join public.profiles_private pp on pp.user_id = am.user_id
  where am.active
    and pp.status = 'active'
  on conflict (conversation_id, user_id) do update
  set role = 'admin',
      joined_via = 'platform_staff',
      left_at = null
  where conversation_participants.banned_at is null
    and (
      public.messaging_role_rank(conversation_participants.role) < 3
      or conversation_participants.joined_via = 'platform_staff'
    );
  get diagnostics v_up = row_count;

  -- Düşür: admin kaydı pasife alınmış ya da silinmiş personel.
  update public.conversation_participants cp
  set role = 'member'
  where cp.conversation_id = p_conversation_id
    and cp.role = 'admin'
    and cp.joined_via = 'platform_staff'
    and not exists (
      select 1
      from public.admin_members am
      join public.profiles_private pp on pp.user_id = am.user_id
      where am.user_id = cp.user_id
        and am.active
        and pp.status = 'active'
    );
  get diagnostics v_down = row_count;

  return jsonb_build_object('promoted', v_up, 'demoted', v_down);
end;
$function$;

comment on function public.group_platform_room_staff_sync(uuid) is
  'Platform odasının yönetici kadrosunu aktif admin_members ile eşitler; idempotent, çift yönlü.';

-- -----------------------------------------------------------------------------
-- 2) Oda kurulurken de eşitle
--
--    group_platform_room_ensure yalnız oda yokken üretiyor, kadroya hiç
--    dokunmuyordu. Artık her çağrıda (yani ilk açılışta ve her ajans
--    kaydında) personel kadrosu da tazelenir. Mevcut ACL korunur:
--    `create or replace` hakları olduğu gibi bırakır.
-- -----------------------------------------------------------------------------
create or replace function public.group_platform_room_ensure()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_conv uuid;
  v_official uuid := public.official_account_user('sigo');
begin
  select c.id into v_conv
  from public.conversations c
  where c.is_platform and c.archived_at is null
  limit 1;

  if v_conv is null then
    insert into public.conversations (
      kind, title, owner_user_id, settings, is_primary, is_platform,
      member_limit, created_by_admin, created_by
    )
    values (
      'group',
      'Sigo Ajanslar',
      v_official,
      jsonb_build_object(
        'can_send', 'admins',
        'slow_mode_seconds', 0,
        'allow_media', true,
        'allow_member_list', true,
        'announcement_only', false
      ),
      false,
      true,
      2000,
      true,
      v_official
    )
    returning id into v_conv;

    perform public.messaging_room_add(v_conv, v_official, 'owner', 'all', 'platform');
    perform public.messaging_room_audit(v_conv, v_official, 'create', null, null, null,
      jsonb_build_object('platform', true));
    perform public.messaging_room_system(v_conv, v_official,
      'Platform odası: ajanslar ve Sigo ekibi burada. Duyuruları yalnız yöneticiler yazar.');
  end if;

  perform public.group_platform_room_staff_sync(v_conv);

  return jsonb_build_object(
    'conversation_id', v_conv,
    'room', public.messaging_room_of(v_conv, (select auth.uid()))
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 3) Ekip değiştiğinde oda da tazelenir
--
--    Statement düzeyinde: tek tekil admin değişikliğinde de toplu yazmada da
--    eşitleme bir kez koşar. Oda henüz yoksa bir şey yapılmaz; ilk
--    `group_platform_room_ensure` çağrısı kadroyu zaten kurar.
-- -----------------------------------------------------------------------------
create or replace function public.admin_members_platform_room_staff()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_conv uuid;
begin
  select c.id into v_conv
  from public.conversations c
  where c.is_platform and c.archived_at is null
  limit 1;
  if v_conv is null then
    return null;
  end if;
  perform public.group_platform_room_staff_sync(v_conv);
  return null;
end;
$function$;

drop trigger if exists admin_members_platform_room_staff on public.admin_members;
create trigger admin_members_platform_room_staff
after insert or update or delete on public.admin_members
for each statement execute function public.admin_members_platform_room_staff();

-- -----------------------------------------------------------------------------
-- 4) Mevcut odayı hemen eşitle (backfill)
-- -----------------------------------------------------------------------------
do $$
declare
  v_conv uuid;
begin
  select c.id into v_conv
  from public.conversations c
  where c.is_platform and c.archived_at is null
  limit 1;
  if v_conv is not null then
    perform public.group_platform_room_staff_sync(v_conv);
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5) Yetki kabuğu: yardımcılar iç kullanım, RPC olarak dışarı açılmaz
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure::text as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('group_platform_room_staff_sync', 'admin_members_platform_room_staff')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 6) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230050000', 'platform_room_staff_post')
on conflict (version) do update set name = excluded.name;
