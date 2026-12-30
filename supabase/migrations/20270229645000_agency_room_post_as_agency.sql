-- =============================================================================
-- 20270229645000_agency_room_post_as_agency.sql
--
-- "Ajans olarak yaz" (onaylanan karar: SAHİP + YÖNETİCİ, AÇIK ANAHTAR)
-- docs/ajans-kimlik-yeniden-yapilanma-plani-2026-12-25.md §11 / karar 12-15
--
-- 20270229640000_agency_group_chats.sql odaları kurar; bu göç eksik kalan tek
-- parçayı ekler: kişinin kendisi yerine AJANS KİMLİĞİNİN yazabilmesi.
--
-- Ne getiriyor
--   * messages.sent_as_agency (agencies.id) + messages.sent_by_person (kişi)
--   * messaging_message_json artık oda alanlarını taşıyor: mentions, read_count,
--     pinned_at, forwarded_from, sent_as_agency, sent_by_person, as_agency{...}
--     → ajans adı/logo/rozeti tek kaynaktan gelir, istemci tahmin etmez.
--   * group_post_as_agency(...) — yazım anında Rol YENİDEN doğrulanır
--   * group_as_agency_status(...) — besteci anahtarının dürüst durumu
--   * admin_group_audit(...) — denetim defterini yönetici paneli okur
--   * group_audit.action beyaz listesi genişledi: post_as_agency
--
-- Neden AYRI göç
--   * Oda göçü (20270229640000) offline doğrulamasından geçmiş hâlde duruyor;
--     aynı dosyaya yazmak o doğrulamayı geçersiz kılardı. Bu dosya ADDITIVE'dir:
--     hiçbir nesneyi silmez, hiçbir mevcut fonksiyonun DM sözleşmesini bozmaz,
--     messaging_message_json'a YALNIZ yeni anahtar ekler.
--
-- Güvenlik notları
--   * Gönderen yalnıca agencies.agency_user_id olabilir; kişi satırı sahtelenemez,
--     çünkü INSERT'i yalnız bu definer fonksiyon yapar (messages insert politikası
--     DM'de olduğu gibi sender_id = auth.uid() ister → istemci doğrudan ajans
--     kimliğiyle mesaj yazamaz).
--   * İki kapı birden: odada rank>=3 (owner/admin) VE ajans kadrosunda
--     owner/admin (agency_room_actor_agency). Oda rolüyle ajans rolü ayrışırsa
--     ajans rolü kazanır → ekip dışına itilen kişi ajans adına yazamaz.
--   * agencies.posting_enabled = false → kapalı (yöneticinin kill-switch'i).
--   * Kota: ajans başına odada günde 20 + iki yazım arasında 3 saniye.
--     Kişinin DM kotasına (assert_message_quota) dokunmaz.
--   * Bu dosyada begin/commit YOKTUR (göç tek transaction'da çalışır).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) messages: kimin adına yazıldığı
-- -----------------------------------------------------------------------------
alter table public.messages
  add column if not exists sent_as_agency uuid references public.agencies (id) on delete set null,
  add column if not exists sent_by_person uuid references public.profiles (id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.messages'::regclass and conname = 'messages_as_agency_shape_check'
  ) then
    -- Ajans adına yazan her satır hangi kişinin anahtarıyla yazıldığını taşır;
    -- bu olmadan denetim kaydı anlamsız olur.
    alter table public.messages
      add constraint messages_as_agency_shape_check
      check (sent_as_agency is null or sent_by_person is not null);
  end if;
end $$;

comment on column public.messages.sent_as_agency is
  'Doluysa mesaj ajansın resmî kimliğiyle yazıldı (agencies.agency_user_id gönderendir).';
comment on column public.messages.sent_by_person is
  'Anahtarı çeviren kişi; ajans adına yazılan her mesajın denetim sorumlusu.';

create index if not exists messages_sent_as_agency_idx
  on public.messages (sent_as_agency, created_at desc)
  where sent_as_agency is not null;

-- -----------------------------------------------------------------------------
-- 2) Denetim defteri yeni eylemleri kabul etsin
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.group_audit'::regclass and conname = 'group_audit_action_check'
  ) then
    alter table public.group_audit drop constraint group_audit_action_check;
  end if;
  alter table public.group_audit
    add constraint group_audit_action_check
    check (action in (
      'create', 'rename', 'settings', 'add_members', 'remove_member', 'ban', 'unban',
      'set_role', 'mute', 'unmute', 'leave', 'pin', 'unpin', 'delete_message',
      'restore_message', 'report', 'archive', 'unarchive', 'transfer', 'invite_reset',
      'join_request', 'overflow', 'sync_join', 'sync_leave', 'post_as_agency'
    ));
exception when undefined_table then
  -- Oda göçü henüz çalışmamışsa sessiz geç; oda göçü kendi listesini kurar.
  null;
end $$;

-- -----------------------------------------------------------------------------
-- 3) messaging_message_json: oda + ajans alanları (canlı tanımın ÜSTÜNE, additif)
--
--    Canlı gövde olduğu gibi korundu; yalnız aşağıdaki anahtarlar eklendi:
--    pinned_at, forwarded_from, mentions, read_count, sent_as_agency,
--    sent_by_person, as_agency. Eski anahtarların adı/yeri/değeri değişmedi.
-- -----------------------------------------------------------------------------
create or replace function public.messaging_message_json(p_message_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'id', m.id,
    'conversation_id', m.conversation_id,
    'sender_id', m.sender_id,
    'client_id', m.client_id,
    'body', case when m.deleted_for_all then null else m.body end,
    'kind', m.kind,
    'reply_to_id', m.reply_to_id,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', m.deleted_for_all,
    'created_at', m.created_at,
    'gift', case when m.deleted_for_all then null else m.gift end,
    -- Oda alanları (DM'de null/boş gelir; istemci dalı buna göre açılır).
    'mentions', case when m.deleted_for_all then null else m.mentions end,
    'read_count', m.read_count,
    'pinned_at', m.pinned_at,
    'forwarded_from', m.forwarded_from,
    'sent_as_agency', m.sent_as_agency,
    'sent_by_person', m.sent_by_person,
    'as_agency', case
      when m.sent_as_agency is null then null
      else jsonb_build_object(
        'id', ag.id,
        'name', ag.name,
        'slug', ag.slug,
        'logo_url', case when ag.logo_url like 'https://%' then ag.logo_url else null end,
        'username', ap.username,
        'by_person', case
          when pp.id is null then null
          else jsonb_build_object('id', pp.id, 'username', pp.username, 'first_name', pp.first_name)
        end
      )
    end,
    'sender', jsonb_build_object(
      'id', m.sender_id,
      'username', coalesce(p.username, 'deleted-user'),
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'position', a.position,
        'metadata', a.metadata
      ) order by a.position, a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb) end,
    'reactions', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb) end,
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rc.user_id,
        'delivered_at', rc.delivered_at,
        'read_at', rc.read_at
      ))
      from public.message_receipts rc
      where rc.message_id = m.id
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_object_agg(t.language, t.body)
      from public.message_translations t
      where t.message_id = m.id
        and t.user_id = (select auth.uid())
    ), '{}'::jsonb)
  )
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  left join public.agencies ag on ag.id = m.sent_as_agency
  left join public.profiles ap on ap.id = ag.agency_user_id
  left join public.profiles pp on pp.id = m.sent_by_person
  where m.id = p_message_id
    and (
      (select auth.uid()) is null
      or exists (
        select 1
        from public.conversation_participants cp
        where cp.conversation_id = m.conversation_id
          and cp.user_id = (select auth.uid())
      )
    );
$function$;

-- -----------------------------------------------------------------------------
-- 4) Kapı: bu kişi bu odada ajans adına yazabilir mi?
--
--    Yazım ve durum okumasi AYNI fonksiyonu çağırır → anahtarın göründüğü her
--    durumda sunucu da aynı cevabı verir (istemici tahmin yürütmez).
--    p_write = true ise odaya giriş satırı da garanti edilir (idempotent).
-- -----------------------------------------------------------------------------
create or replace function public.agency_room_post_gate(
  p_conversation_id uuid,
  p_write boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_rank integer;
  v_agency uuid;
  v_agencies public.agencies;
  v_identity uuid;
  v_state text;
  v_used integer;
  v_allowed boolean := false;
  v_reason text;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'not_authenticated');
  end if;

  v_room := public.messaging_room_of(p_conversation_id, v_uid);
  if v_room is null then
    return jsonb_build_object('allowed', false, 'reason', 'conversation_not_found');
  end if;

  v_rank := coalesce((v_room ->> 'my_rank')::int, 0);
  v_agency := nullif(v_room ->> 'agency_id', '')::uuid;

  if coalesce((v_room ->> 'archived')::boolean, false) then
    v_reason := 'room_archived';
  elsif v_rank < 3 then
    -- Odada konuğu/üyesi olan kişi ajans adına yazamaz (§karar: sahip + yönetici).
    v_reason := 'not_room_admin';
  elsif v_agency is null then
    -- Serbest gruplarda ajans kimliği yoktur; anahtar anlamsız.
    v_reason := 'not_agency_room';
  else
    v_allowed := true;
  end if;

  if v_allowed then
    select * into v_agencies from public.agencies a where a.id = v_agency;
    if v_agencies.id is null then
      v_allowed := false; v_reason := 'agency_missing';
    elsif v_agencies.agency_user_id is null then
      v_allowed := false; v_reason := 'agency_identity_missing';
    elsif v_agencies.status::text <> 'active' then
      v_allowed := false; v_reason := 'agency_inactive';
    elsif not coalesce(v_agencies.posting_enabled, true) then
      v_allowed := false; v_reason := 'agency_posting_disabled';
    elsif public.agency_room_actor_agency(v_uid, v_agency, 'manage') is null then
      -- Ajans kadrosundaki rol yitirilmişse oda rolü tek başına yetmez.
      v_allowed := false; v_reason := 'forbidden';
    else
      v_identity := v_agencies.agency_user_id;
      if p_write then
        -- Ajans kimliği odada değilse yönetici olarak alınır; ban/taşma engellenir.
        v_state := public.messaging_room_add(p_conversation_id, v_identity, 'admin', 'all', 'identity');
        if v_state = 'banned' then
          v_allowed := false; v_reason := 'agency_identity_banned';
        elsif v_state = 'overflow' then
          v_allowed := false; v_reason := 'room_full';
        end if;
      else
        -- Okuma yolunda yazma yapılmaz: kimlik henüz odada değilse sorun değil,
        -- ilk yazımda messaging_room_add onu yönetici olarak alır.
        v_state := case when exists (
          select 1 from public.conversation_participants cp
          where cp.conversation_id = p_conversation_id
            and cp.user_id = v_identity
            and cp.left_at is null
            and cp.banned_at is null
        ) then 'existing' else 'not_in_room' end;
      end if;

      if v_allowed and v_state in ('banned', 'overflow') then
        v_allowed := false;
        v_reason := case when v_state = 'banned' then 'agency_identity_banned' else 'room_full' end;
      end if;
    end if;
  end if;

  select count(*)::int into v_used
  from public.messages m
  where m.conversation_id = p_conversation_id
    and m.sent_as_agency = v_agency
    and m.created_at >= public.user_day_start();

  return jsonb_build_object(
    'allowed', v_allowed,
    'reason', case when v_allowed then null else v_reason end,
    'conversation_id', p_conversation_id,
    'agency_id', v_agency,
    'agency_user_id', v_identity,
    'agency_name', v_agencies.name,
    'agency_logo_url', case when v_agencies.logo_url like 'https://%' then v_agencies.logo_url else null end,
    'identity_in_room', v_state in ('added', 'promoted', 'existing', 'revived'),
    'my_rank', v_rank,
    'daily_cap', 20,
    'daily_used', coalesce(v_used, 0),
    'min_seconds', 3
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 5) group_as_agency_status — bestecinin anahtarı bu cevaba göre açılır/kapanır
-- -----------------------------------------------------------------------------
create or replace function public.group_as_agency_status(p_conversation_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select public.agency_room_post_gate(p_conversation_id, false);
$function$;

-- -----------------------------------------------------------------------------
-- 6) group_post_as_agency — ajans kimliğiyle oda mesajı yazmak
--
--    DM'deki send_message ile aynı sözleşmeyi döndürür (messaging_message_json),
--    böylece istemci tek mesaj tipini işler. Sistem/medya üretmez.
-- -----------------------------------------------------------------------------
create or replace function public.group_post_as_agency(
  p_conversation_id uuid,
  p_client_id uuid,
  p_body text,
  p_reply_to uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_gate jsonb;
  v_agency uuid;
  v_identity uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_id uuid;
  v_reply_author uuid;
  v_last timestamptz;
  v_mentions jsonb;
  v_everyone boolean := false;
  v_users uuid[];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_client_id is null then
    -- client_id olmadan yeniden gönderim tek satırda birleşmez.
    raise exception 'missing_client_id' using errcode = '22023';
  end if;
  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if not public.feature_enabled('chat.groups') then
    raise exception 'feature_disabled' using errcode = '42501';
  end if;

  v_gate := public.agency_room_post_gate(p_conversation_id, true);
  if coalesce((v_gate ->> 'allowed')::boolean, false) is not true then
    raise exception '%', coalesce(v_gate ->> 'reason', 'forbidden') using errcode = '42501';
  end if;

  v_agency := (v_gate ->> 'agency_id')::uuid;
  v_identity := (v_gate ->> 'agency_user_id')::uuid;

  if coalesce((v_gate ->> 'daily_used')::int, 0) >= coalesce((v_gate ->> 'daily_cap')::int, 20) then
    raise exception 'agency_daily_limit' using errcode = '42501';
  end if;

  select max(m.created_at) into v_last
  from public.messages m
  where m.conversation_id = p_conversation_id
    and m.sender_id = v_identity;
  if v_last is not null and v_last > now() - interval '3 seconds' then
    raise exception 'slow_down' using errcode = '42501';
  end if;

  if p_reply_to is not null then
    select m.sender_id into v_reply_author
    from public.messages m
    where m.id = p_reply_to
      and m.conversation_id = p_conversation_id
      and m.deleted_at is null;
    if v_reply_author is null then
      raise exception 'invalid_reply_to' using errcode = '22023';
    end if;
  end if;

  -- @bahsetme: send_message'ın oda dalıyle aynı sözleşme. Ajans adına yazarken
  -- de bahsedilen kişi bildirilir; fan-out `mentions` jsonb'sini okur. Anahtarı
  -- çeviren kişi ile ajans kimliği kendinden bahsetmiş sayılmaz.
  if lower(v_body) ~ '@(everyone|herkes|tüm ekip|tüm_ekip)' then
    v_everyone := true;
  end if;

  select coalesce(array_agg(m.user_id), '{}'::uuid[]) into v_users
  from public.profiles pr
  join public.conversation_participants m
    on m.user_id = pr.id and m.conversation_id = p_conversation_id
  where pr.username is not null
    and char_length(pr.username) >= 3
    and m.user_id <> v_uid
    and m.user_id <> v_identity
    and m.left_at is null
    and m.banned_at is null
    and position('@' || pr.username in v_body) > 0;

  if v_reply_author is not null
     and v_reply_author <> v_uid and v_reply_author <> v_identity then
    v_users := array_append(v_users, v_reply_author);
  end if;

  if v_everyone or coalesce(array_length(v_users, 1), 0) > 0 then
    v_mentions := jsonb_build_object(
      'all', v_everyone,
      'users', coalesce((select jsonb_agg(distinct u)
                         from unnest(v_users) as u), '[]'::jsonb)
    );
  end if;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, reply_to_id, mentions,
    sent_as_agency, sent_by_person
  )
  values (
    p_conversation_id, v_identity, p_client_id, v_body, 'text', p_reply_to, v_mentions,
    v_agency, v_uid
  )
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then
    -- Aynı client_id ile ikinci çağrı: yeni satır açılmaz, mevcut döner.
    select m.id into v_id
    from public.messages m
    where m.conversation_id = p_conversation_id
      and m.sender_id = v_identity
      and m.client_id = p_client_id;
  end if;

  -- Bahsedilen kişiler (rows) — @tüm ekip satır üretmez, fan-out mentions jsonb okur.
  if v_mentions is not null and jsonb_typeof(v_mentions -> 'users') = 'array' then
    insert into public.message_mentions (message_id, user_id, kind)
    select v_id, mu::uuid, 'user'
    from jsonb_array_elements_text(v_mentions -> 'users') as mm(mu)
    on conflict (message_id, user_id) do nothing;
  end if;

  perform public.messaging_room_audit(
    p_conversation_id, v_uid, 'post_as_agency', null, v_id, null,
    jsonb_build_object('agency_id', v_agency, 'chars', char_length(v_body))
  );

  insert into public.message_receipts (message_id, user_id)
  select v_id, user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where message_id = v_id and user_id = v_identity;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_id),
      last_message_preview = left(v_body, 140),
      last_message_kind = 'text'
  where id = p_conversation_id;

  return public.messaging_message_json(v_id);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 7) Yönetici okuması: ajans adına yazılanlar denetim defterinden izlenir
-- -----------------------------------------------------------------------------
create or replace function public.admin_group_audit(
  p_conversation_id uuid default null,
  p_agency_id uuid default null,
  p_limit integer default 100
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  perform public.admin_require('agencies.groups.manage');

  return (
    select jsonb_build_object(
      'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', g.id,
                 'conversation_id', g.conversation_id,
                 'room_title', c.title,
                 'agency_id', c.agency_id,
                 'agency_name', a.name,
                 'action', g.action,
                 'actor', jsonb_build_object(
                   'user_id', g.actor_id,
                   'username', ap.username,
                   'first_name', ap.first_name
                 ),
                 'agency_role', (
                   select am.agency_role::text
                   from public.agency_members am
                   where am.agency_id = c.agency_id and am.user_id = g.actor_id
                   limit 1
                 ),
                 'target_user_id', g.target_user_id,
                 'message_id', g.message_id,
                 'reason', g.reason,
                 'details', g.details,
                 'at', g.at
               ) order by g.at desc)
        from public.group_audit g
        join public.conversations c on c.id = g.conversation_id
        left join public.agencies a on a.id = c.agency_id
        left join public.profiles ap on ap.id = g.actor_id
        where (p_conversation_id is null or g.conversation_id = p_conversation_id)
          and (p_agency_id is null or c.agency_id = p_agency_id)
        limit v_limit
      ), '[]'::jsonb),
      'total', (
        select count(*)::int
        from public.group_audit g
        join public.conversations c on c.id = g.conversation_id
        where (p_conversation_id is null or g.conversation_id = p_conversation_id)
          and (p_agency_id is null or c.agency_id = p_agency_id)
      )
    )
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
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'agency_room_post_gate'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;

  for r in
    select p.oid::regprocedure::text as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('group_post_as_agency', 'group_as_agency_status')
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;

  for r in
    select p.oid::regprocedure::text as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'admin_group_audit'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 9) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270229645000', 'agency_room_post_as_agency')
on conflict (version) do update set name = excluded.name;
