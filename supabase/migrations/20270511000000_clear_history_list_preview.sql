-- =============================================================================
-- 20270511000000_clear_history_list_preview.sql
--
-- "Sohbeti temizle" (clear_conversation_history) sonrası sohbet listesindeki
-- son mesaj özeti eski mesajı göstermeye devam ediyordu: `last_message_preview`
-- ve `last_message_kind` konuşma düzeyinden (c.*) geliyor, kişiye özel
-- `message_deletions` defterine bakmıyordu. Artık son mesaj bu kullanıcı için
-- gizlenmişse özet ve tür null döner; yeni mesaj gelince özet kendiliğinden
-- geri gelir (yeni mesaj silinmişler defterinde yoktur). Oda kolunda
-- `last_message_sender` da yalnız görünür mesajlardan seçilir.
--
-- Gövde CANLI `pg_get_functiondef` çıktısından üretildi (2026-12-29 doğrulandı);
-- yalnız iki kolun son mesaj özeti/sağlayıcı kapıları eklendi, başka hiçbir
-- davranış değişmedi.
-- =============================================================================

begin;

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
          'language', pv.language,
          'supporter_tier', case
            when coalesce(public.discovery_gender(me_profile.gender), public.discovery_gender(me_profile.identity_gender)) = 'female'
             and coalesce(public.discovery_gender(p.gender), public.discovery_gender(p.identity_gender)) = 'male'
            then public.supporter_tier_for(p.id)
            else null
          end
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
        -- Son mesaj bu kullanıcının temizlediği geçmişteyse özet/tür gösterilmez.
        'last_message_preview', case when exists (
          select 1
          from public.messages lm
          join public.message_deletions md
            on md.message_id = lm.id and md.user_id = me.uid
          where lm.conversation_id = c.id
            and lm.created_at >= c.last_message_at
        ) then null else c.last_message_preview end,
        'last_message_kind', case when exists (
          select 1
          from public.messages lm
          join public.message_deletions md
            on md.message_id = lm.id and md.user_id = me.uid
          where lm.conversation_id = c.id
            and lm.created_at >= c.last_message_at
        ) then null else c.last_message_kind end
      ) as item,
      c.last_message_at
    from public.conversation_participants cp
    cross join me
    join public.conversations c
      on c.id = cp.conversation_id and c.kind = 'direct'
    join public.conversation_participants other
      on other.conversation_id = c.id and other.user_id <> me.uid
    join public.profiles p on p.id = other.user_id
    left join public.profiles me_profile on me_profile.id = me.uid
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
        'peer', jsonb_build_object(
          'id', c.id,
          'username', coalesce(ai.username, ''),
          'first_name', coalesce(
            nullif(btrim(coalesce(rb.base->>'title', '')), ''),
            nullif(btrim(coalesce(c.title, '')), ''),
            nullif(btrim(coalesce(a.name, '')), ''),
            'Oda'
          ),
          'last_name', null,
          'avatar_url', coalesce(
            nullif(rb.base->>'avatar_url', ''),
            nullif(a.logo_url, '')
          ),
          'country_code', null,
          'language', null
        ),
        'room', rb.base || jsonb_build_object(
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
        -- Son mesaj bu kullanıcının temizlediği geçmişteyse özet/tür gösterilmez.
        'last_message_preview', case when exists (
          select 1
          from public.messages lm
          join public.message_deletions md
            on md.message_id = lm.id and md.user_id = me.uid
          where lm.conversation_id = c.id
            and lm.created_at >= c.last_message_at
        ) then null else c.last_message_preview end,
        'last_message_kind', case when exists (
          select 1
          from public.messages lm
          join public.message_deletions md
            on md.message_id = lm.id and md.user_id = me.uid
          where lm.conversation_id = c.id
            and lm.created_at >= c.last_message_at
        ) then null else c.last_message_kind end,
        'last_message_sender', (
          select coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
                          pr.username, 'Sigo')
          from public.messages m
          left join public.profiles pr on pr.id = m.sender_id
          where m.conversation_id = c.id
            and not exists (
              select 1 from public.message_deletions md
              where md.message_id = m.id and md.user_id = me.uid
            )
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
    cross join lateral (
      select coalesce(
        public.messaging_room_of(c.id, me.uid),
        jsonb_build_object('conversation_id', c.id, 'title', c.title)
      ) as base
    ) rb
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

insert into supabase_migrations.schema_migrations (version, name)
values ('20270511000000', 'clear_history_list_preview')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
