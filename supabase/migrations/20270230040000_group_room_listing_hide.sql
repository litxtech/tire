-- =============================================================================
-- 20270230040000_group_room_listing_hide.sql
--
-- "Sildiğim / kapattığım ajans grubu hâlâ gruplar alanında listeleniyor"
-- düzeltmesi. Kapsam YALNIZ veritabanı: listeyi üreten iki RPC + katılım
-- yardımcısı.
--
-- İki sızıntı vardı
--   1) `list_conversations` oda kolu, DM'deki "karşı taraf yazınca sohbet
--      geri gelsin" kuralını odalara da uyguluyordu
--      (`c.last_message_at > cp.deleted_at`). Ajans odası aktiftir: tek yeni
--      mesaj, kullanıcının SİLDİĞİ odayı hem sohbet listesine hem Odalar
--      ekranına geri getiriyordu. "Sil" eylemi pratikte etkisizdi.
--   2) `group_rooms` (ajansın odaları) katılımcı üzerindeki `deleted_at` ve
--      `banned_at` bayraklarını hiç okumuyor, oda düzeyinde arşivlenmiş
--      (`conversations.archived_at`) grupları da listeliyordu.
--
-- Yeni kural
--   * ODA SİLME KALICIDIR: `conversation_participants.deleted_at` dolu bir
--     oda, içinde yeni mesaj gelse bile listelerde geri belirmez. DM davranışı
--     BİREBİR korunur (oradaki "yeni mesajla görünsün" kasten böyleydi).
--   * `group_rooms` yalnız görülebilir odaları döner: kullanıcının sildiği ve
--     yasaklandığı odalar, oda düzeyinde arşivlenmiş gruplar düşer.
--     Arşivdeki gruplar artık `p_include_archived => true` ile istenir;
--     imza değiştiği için eski tek argümanlı sürüm düşürülür, yalnız
--     `p_agency_id` ile çağıran istemciler aynı şekilde çalışmaya devam eder.
--   * Hiçbir satır silinmez, hiçbir kayıt geri alınamaz hale gelmez:
--     `restore_conversations(uuid[])` silmeyi, `group_archive(id, false)`
--     arşivi çözer; `list_conversations(p_conversation_id => <ida>)` ile
--     tekil çağrıda oda yine döner (sohbeti açma yolu açık kalır). Yönetici
--     odaya yeniden eklerse veya üye davet koduyla kendisi dönerse silme
--     damgası sıfırlanır (`messaging_room_add`).
--   * Odanın arşiv bayrağı `list_conversations` içinde olduğu gibi durur
--     (`archived: cp.archived or c.archived_at is not null`): sohbet
--     listesindeki "Arşiv" sekmesi bu bayrağa bakıyor, onu kırmamak için
--     arşivli odalar bu RPC'den atılmadı.
--
-- Gövdeler CANLI `pg_get_functiondef` çıktısından üretildi (2026-12-26
-- doğrulandı: `list_conversations`, `group_rooms`, `messaging_room_add`
-- canlıda 20270229640000 zinciriyle birebir); yalnız WHERE kapıları ve bir
-- katılım dalı eklendi, DM sözleşmesine dokunulmadı.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) list_conversations: oda kolunda silme kalıcı
-- -----------------------------------------------------------------------------
create or replace function public.list_conversations(p_conversation_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with me as (
    select (select auth.uid()) as uid
  ),
  dm as (
    select
      jsonb_build_object(
        'id', c.id,
        'kind', 'direct',
        'room', null,
        'peer', jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'first_name', p.first_name,
          'last_name', p.last_name,
          'avatar_url', p.avatar_url,
          'country_code', p.country_code,
          'language', pv.language
        ),
        'online', (up.last_seen_at is not null
          and up.last_seen_at > now() - interval '90 seconds'),
        'last_seen_at', case
          when coalesce(pv.show_last_seen, true) then up.last_seen_at
          else null
        end,
        'unread_count', (
          select count(*)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
            and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
            and not exists (
              select 1 from public.message_deletions md
              where md.message_id = m.id and md.user_id = me.uid
            )
        ),
        'pinned', cp.pinned,
        'archived', cp.archived,
        'muted', cp.muted,
        'last_read_at', cp.last_read_at,
        'last_message_at', c.last_message_at,
        'last_message_preview', c.last_message_preview,
        'last_message_kind', c.last_message_kind
      ) as item,
      c.last_message_at
    from public.conversation_participants cp
    cross join me
    join public.conversations c
      on c.id = cp.conversation_id and c.kind = 'direct'
    join public.conversation_participants other
      on other.conversation_id = c.id and other.user_id <> me.uid
    join public.profiles p on p.id = other.user_id
    left join public.profiles_private pv on pv.user_id = other.user_id
    left join public.user_presence up on up.user_id = other.user_id
    where cp.user_id = me.uid
      and (p_conversation_id is null or c.id = p_conversation_id)
      -- Yasaklı / silinmiş karşı tarafla sohbet hiçbir yerde görünmez.
      and not public.account_is_hidden(other.user_id)
      -- Silinen sohbet, karşı taraf yeni bir mesaj gönderene kadar gizli kalır.
      and (
        p_conversation_id is not null
        or cp.deleted_at is null
        or (c.last_message_at is not null and c.last_message_at > cp.deleted_at)
      )
  ),
  room as (
    select
      jsonb_build_object(
        'id', c.id,
        'kind', c.kind,
        'peer', null,
        'room', coalesce(
          public.messaging_room_of(c.id, me.uid),
          jsonb_build_object('conversation_id', c.id, 'title', c.title)
        ) || jsonb_build_object(
          'agency_name', a.name,
          'agency_slug', a.slug,
          'agency_username', ai.username,
          'agency_logo_url', a.logo_url,
          'agency_cover_url', a.cover_url,
          'platform_room', coalesce(c.is_platform, false)
        ),
        'online', false,
        'last_seen_at', null,
        'unread_count', (
          select count(*)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
            and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
            and not exists (
              select 1 from public.message_deletions md
              where md.message_id = m.id and md.user_id = me.uid
            )
        ),
        'first_unread_at', (
          select min(m.created_at)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
        ),
        'pinned', cp.pinned,
        'archived', cp.archived or c.archived_at is not null,
        'muted', cp.muted or (cp.mute_until is not null and cp.mute_until > now()),
        'notif_mode', cp.notif_mode,
        'mute_until', cp.mute_until,
        'last_read_at', cp.last_read_at,
        'last_message_at', c.last_message_at,
        'last_message_preview', c.last_message_preview,
        'last_message_kind', c.last_message_kind,
        'last_message_sender', (
          select coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
                          pr.username, 'Sigo')
          from public.messages m
          left join public.profiles pr on pr.id = m.sender_id
          where m.conversation_id = c.id
          order by m.created_at desc
          limit 1
        )
      ) as item,
      c.last_message_at
    from public.conversation_participants cp
    cross join me
    join public.conversations c
      on c.id = cp.conversation_id and c.kind <> 'direct'
    left join public.agencies a on a.id = c.agency_id
    left join public.profiles ai on ai.id = a.agency_user_id
    where cp.user_id = me.uid
      and cp.left_at is null
      and cp.banned_at is null
      and (p_conversation_id is null or c.id = p_conversation_id)
      -- ODA SİLME KALICI: gelen mesajlar odayı listeye geri getirmez.
      -- (DM kolu eski davranışında; odada "karşı taraf" yoktur, aktif bir
      --  ajans odası kullanıcı her sildiğinde kendiliğinden geri dönerdi.)
      and (p_conversation_id is not null or cp.deleted_at is null)
  )
  select coalesce(jsonb_agg(item order by last_message_at desc nulls last), '[]'::jsonb)
  from (
    select item, last_message_at from dm
    union all
    select item, last_message_at from room
  ) threads;
$function$;

-- -----------------------------------------------------------------------------
-- 2) group_rooms: görülebilen odalar + arşivi seçime bağlı kıl
-- -----------------------------------------------------------------------------
-- İmza değiştiği için (yeni opsiyonel argüman) eski sürüm düşürülür; aksi halde
-- PostgREST iki aşırı yüklü imzada "ambiguous function" (P0001/3003) verirdi.
drop function if exists public.group_rooms(uuid);

create or replace function public.group_rooms(
  p_agency_id uuid,
  p_include_archived boolean default false
)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce((
    select jsonb_agg(jsonb_build_object(
             'conversation_id', c.id,
             'kind', c.kind,
             'title', c.title,
             'avatar_url', c.avatar_url,
             'is_primary', c.is_primary,
             'archived', c.archived_at is not null,
             'created_at', c.created_at,
             'last_message_at', c.last_message_at,
             'member_count', (
               select count(*)::int from public.conversation_participants
               where conversation_id = c.id and left_at is null and banned_at is null
             ),
             'member_limit', c.member_limit,
             'my_role', cp.role,
             'unread_count', (
               select count(*)::int from public.messages m
               where m.conversation_id = c.id
                 and m.sender_id <> (select auth.uid())
                 and m.deleted_at is null
                 and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
             )
           ) order by c.is_primary desc, c.last_message_at desc nulls last)
    from public.conversations c
    join public.conversation_participants cp
      on cp.conversation_id = c.id and cp.user_id = (select auth.uid())
    where c.agency_id = p_agency_id
      and c.kind <> 'direct'
      -- Katılımcının kendi tercihi: ayrılmış, yasaklanmış veya SİLMİŞ olduğu
      -- oda grup listesinde dönmez (silme restore_conversations ile çözülür).
      and cp.left_at is null
      and cp.banned_at is null
      and cp.deleted_at is null
      -- Oda düzeyinde kapatılmış/arşivlenmiş grup varsayılan olarak listelenmez.
      and (p_include_archived or c.archived_at is null)
  ), '[]'::jsonb)
  where p_agency_id is not null
    and public.agency_room_actor_agency((select auth.uid()), p_agency_id, 'manage') is not null;
$function$;

-- -----------------------------------------------------------------------------
-- 3) messaging_room_add: bilinçli katılım eski "sil"i geçersiz kılar
--
--    Silme artık kalıcı olduğundan, yöneticinin geri eklediği veya davet
--    koduyla kendilen dönen üye odayı BİR DAHA hiç görememeli değildi; bu
--    köşeyi kapatmak için katılım yollarında silme damgası sıfırlanır.
--    Otomatik kurulum yolları ('sync', 'agency_auto', 'platform', 'identity',
--    'creator') kullanıcının tercihine dokunmaz — arka plan senkronu bir
--    odayı insanın listesine geri zorlamaz.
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
  v_role text := case when p_role in ('owner', 'admin', 'member', 'guest') then p_role else 'member' end;
begin
  if p_conversation_id is null or p_user_id is null then
    return 'skipped';
  end if;

  select c.kind <> 'direct' into v_is_room
  from public.conversations c
  where c.id = p_conversation_id;
  if v_is_room is null then
    return 'missing_room';
  end if;
  if not v_is_room then
    return 'skipped';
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
-- 4) Yetki kabuğu: yalnız YENİ imza için (canlı ACL aynen korunur)
--
--    `create or replace function` mevcut ACL'i korur, bu yüzden
--    list_conversations'a dokunulmaz (canlıda anon X/postgres izi var; onu
--    bu göçün işi değil). group_rooms ise DROP+CREATE ile yeniden doğduğu için
--    hakkı burada verilir. Imza pg_proc'ten okunur, elle argüman yazılmaz.
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure::text as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'group_rooms'
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 5) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230040000', 'group_room_listing_hide')
on conflict (version) do update set name = excluded.name;
