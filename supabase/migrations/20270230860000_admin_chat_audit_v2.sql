begin;

-- ---------------------------------------------------------------------------
-- Admin sohbet denetimi v2 (2026-12-27)
--
-- Kullanım iyileştirmeleri:
--   * Sohbet listesi kullanıcıya göre süzülebilir; yanıtta kullanıcı kartı
--     (id, kullanıcı adı, ad soyad, avatar, durum) birlikte döner.
--   * Medya türü filtresi (p_media_kind): resim/video/ses/dosya içeren
--     sohbetler listelenebilir; her satırda medya sayıları döner.
--   * Anahtar kelime/risk filtresinde eşleşen en son mesaj özeti
--     (search_match / risk_match) ve eşleşme sayısı döner.
--   * Tek sohbet medya galerisi RPC'si: resim/video/ses/dosya sekmeleri
--     için sayfalı, gönderen ve mesaj bağlamıyla medya listesi.
--
-- Mevcut salt okunur güvenlik modeli aynen korunur:
--   admin_require('chats.view'), tablolara doğrudan erişim kapalı,
--   hiçbir kullanıcı mesajı değiştirilmez/silinmez.
-- ---------------------------------------------------------------------------

-- Medya filtresi için yardımcı dizin (mevcut tablo küçük; ileride hızlandırır).
create index if not exists message_attachments_kind_message_idx
  on public.message_attachments (kind, message_id);

-- ---------------------------------------------------------------------------
-- 1) Sohbet listesi v2
-- ---------------------------------------------------------------------------
drop function if exists public.admin_chat_conversations(
  text, uuid, text, text, smallint, text, boolean, timestamptz, timestamptz, text, integer, integer
);

create or replace function public.admin_chat_conversations(
  p_search text default null,
  p_user_id uuid default null,
  p_kind text default null,
  p_risk_term text default null,
  p_min_severity smallint default null,
  p_message_kind text default null,
  p_has_media boolean default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0,
  p_media_kind text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
  v_norm_search text;
  v_risk_norm text := nullif(public.admin_chat_norm(coalesce(p_risk_term, '')), '');
  v_kind text := nullif(btrim(coalesce(p_kind, '')), '');
  v_message_kind text := nullif(btrim(coalesce(p_message_kind, '')), '');
  v_media_kind text := nullif(btrim(lower(coalesce(p_media_kind, ''))), '');
  v_sort text := coalesce(nullif(btrim(coalesce(p_sort, '')), ''), 'recent');
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_tsq tsquery;
  v_total integer;
  v_rows jsonb;
  v_user_json jsonb;
begin
  perform public.admin_require('chats.view');

  if v_media_kind is not null and v_media_kind not in ('image', 'video', 'audio', 'file', 'other') then
    v_media_kind := null;
  end if;

  if v_search is not null then
    if char_length(v_search) > 200 then
      v_search := left(v_search, 200);
    end if;
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    v_norm_search := public.admin_chat_norm(v_search);
    begin
      v_tsq := websearch_to_tsquery('simple', v_search);
    exception when others then
      v_tsq := null;
    end;
  end if;

  with risk_all as (
    select
      f.conversation_id,
      max(f.severity)::int as risk_max,
      count(*)::int as risk_hits
    from public.admin_chat_message_flags f
    group by f.conversation_id
  ),
  base as (
    select
      c.id,
      c.kind,
      c.title,
      c.avatar_url,
      c.last_message_at,
      c.last_message_preview,
      c.last_message_kind,
      c.created_at,
      coalesce(r.risk_max, 0) as risk_max,
      coalesce(r.risk_hits, 0) as risk_hits
    from public.conversations c
    left join risk_all r on r.conversation_id = c.id
    where
      (v_kind is null or c.kind = v_kind)
      and (p_from is null or c.last_message_at >= p_from)
      and (p_to is null or c.last_message_at <= p_to)
      and (
        p_user_id is null
        or exists (
          select 1 from public.conversation_participants cp
          where cp.conversation_id = c.id and cp.user_id = p_user_id
        )
      )
      and (
        v_risk_norm is null
        or exists (
          select 1 from public.admin_chat_message_flags f
          where f.conversation_id = c.id and f.normalized = v_risk_norm
        )
      )
      and (
        p_min_severity is null or p_min_severity <= 0
        or coalesce(r.risk_max, 0) >= p_min_severity
      )
      and (
        v_message_kind is null
        or exists (
          select 1 from public.messages m
          where m.conversation_id = c.id and m.kind = v_message_kind
        )
      )
      and (
        p_has_media is not true
        or exists (
          select 1
          from public.messages m
          join public.message_attachments a on a.message_id = m.id
          where m.conversation_id = c.id
        )
      )
      and (
        v_media_kind is null
        or (
          v_media_kind = 'other'
          and exists (
            select 1
            from public.messages m
            join public.message_attachments a on a.message_id = m.id
            where m.conversation_id = c.id
              and a.kind not in ('image', 'video')
          )
        )
        or (
          v_media_kind <> 'other'
          and exists (
            select 1
            from public.messages m
            join public.message_attachments a on a.message_id = m.id
            where m.conversation_id = c.id
              and a.kind = v_media_kind
          )
        )
      )
      and (
        v_search is null
        or c.id::text ilike v_like
        or coalesce(c.title, '') ilike v_like
        or coalesce(c.last_message_preview, '') ilike v_like
        or (
          v_norm_search is not null and v_norm_search <> ''
          and position(
            v_norm_search in public.admin_chat_norm(
              coalesce(c.title, '') || ' ' || coalesce(c.last_message_preview, '')
            )
          ) > 0
        )
        or exists (
          select 1
          from public.conversation_participants cp
          left join public.profiles p on p.id = cp.user_id
          where cp.conversation_id = c.id
            and (
              coalesce(p.username, '') ilike v_like
              or coalesce(p.username_lower, '') ilike v_like
              or coalesce(p.first_name, '') ilike v_like
              or coalesce(p.last_name, '') ilike v_like
              or (
                coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')
              ) ilike v_like
              or (
                v_norm_search is not null and v_norm_search <> ''
                and position(
                  v_norm_search in public.admin_chat_norm(
                    coalesce(p.username, '') || ' ' || coalesce(p.first_name, '') || ' ' ||
                    coalesce(p.last_name, '') || ' ' || cp.user_id::text
                  )
                ) > 0
              )
            )
        )
        or exists (
          select 1 from public.messages m
          where m.conversation_id = c.id
            and (
              (v_tsq is not null and m.search_vector @@ v_tsq)
              or coalesce(m.body, '') ilike v_like
            )
        )
        or exists (
          select 1 from public.admin_chat_message_flags f
          where f.conversation_id = c.id
            and (
              f.term ilike v_like
              or (
                v_norm_search is not null and v_norm_search <> ''
                and f.normalized like '%' || v_norm_search || '%'
              )
            )
        )
      )
  )
  select count(*)::int into v_total from base;

  with risk_all as (
    select
      f.conversation_id,
      max(f.severity)::int as risk_max,
      count(*)::int as risk_hits
    from public.admin_chat_message_flags f
    group by f.conversation_id
  ),
  base as (
    select
      c.id,
      c.kind,
      c.title,
      c.avatar_url,
      c.last_message_at,
      c.last_message_preview,
      c.last_message_kind,
      c.created_at,
      coalesce(r.risk_max, 0) as risk_max,
      coalesce(r.risk_hits, 0) as risk_hits
    from public.conversations c
    left join risk_all r on r.conversation_id = c.id
    where
      (v_kind is null or c.kind = v_kind)
      and (p_from is null or c.last_message_at >= p_from)
      and (p_to is null or c.last_message_at <= p_to)
      and (
        p_user_id is null
        or exists (
          select 1 from public.conversation_participants cp
          where cp.conversation_id = c.id and cp.user_id = p_user_id
        )
      )
      and (
        v_risk_norm is null
        or exists (
          select 1 from public.admin_chat_message_flags f
          where f.conversation_id = c.id and f.normalized = v_risk_norm
        )
      )
      and (
        p_min_severity is null or p_min_severity <= 0
        or coalesce(r.risk_max, 0) >= p_min_severity
      )
      and (
        v_message_kind is null
        or exists (
          select 1 from public.messages m
          where m.conversation_id = c.id and m.kind = v_message_kind
        )
      )
      and (
        p_has_media is not true
        or exists (
          select 1
          from public.messages m
          join public.message_attachments a on a.message_id = m.id
          where m.conversation_id = c.id
        )
      )
      and (
        v_media_kind is null
        or (
          v_media_kind = 'other'
          and exists (
            select 1
            from public.messages m
            join public.message_attachments a on a.message_id = m.id
            where m.conversation_id = c.id
              and a.kind not in ('image', 'video')
          )
        )
        or (
          v_media_kind <> 'other'
          and exists (
            select 1
            from public.messages m
            join public.message_attachments a on a.message_id = m.id
            where m.conversation_id = c.id
              and a.kind = v_media_kind
          )
        )
      )
      and (
        v_search is null
        or c.id::text ilike v_like
        or coalesce(c.title, '') ilike v_like
        or coalesce(c.last_message_preview, '') ilike v_like
        or (
          v_norm_search is not null and v_norm_search <> ''
          and position(
            v_norm_search in public.admin_chat_norm(
              coalesce(c.title, '') || ' ' || coalesce(c.last_message_preview, '')
            )
          ) > 0
        )
        or exists (
          select 1
          from public.conversation_participants cp
          left join public.profiles p on p.id = cp.user_id
          where cp.conversation_id = c.id
            and (
              coalesce(p.username, '') ilike v_like
              or coalesce(p.username_lower, '') ilike v_like
              or coalesce(p.first_name, '') ilike v_like
              or coalesce(p.last_name, '') ilike v_like
              or (
                coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')
              ) ilike v_like
              or (
                v_norm_search is not null and v_norm_search <> ''
                and position(
                  v_norm_search in public.admin_chat_norm(
                    coalesce(p.username, '') || ' ' || coalesce(p.first_name, '') || ' ' ||
                    coalesce(p.last_name, '') || ' ' || cp.user_id::text
                  )
                ) > 0
              )
            )
        )
        or exists (
          select 1 from public.messages m
          where m.conversation_id = c.id
            and (
              (v_tsq is not null and m.search_vector @@ v_tsq)
              or coalesce(m.body, '') ilike v_like
            )
        )
        or exists (
          select 1 from public.admin_chat_message_flags f
          where f.conversation_id = c.id
            and (
              f.term ilike v_like
              or (
                v_norm_search is not null and v_norm_search <> ''
                and f.normalized like '%' || v_norm_search || '%'
              )
            )
        )
      )
  ),
  paged as (
    select
      b.*,
      row_number() over (
        order by
          case when v_sort = 'risk' then b.risk_max end desc nulls last,
          case when v_sort = 'risk' then b.risk_hits end desc nulls last,
          case when v_sort = 'oldest' then b.last_message_at end asc nulls last,
          case when v_sort = 'recent' then b.last_message_at end desc nulls last,
          b.last_message_at desc nulls last,
          b.id
      ) as page_order
    from base b
    order by
      case when v_sort = 'risk' then b.risk_max end desc nulls last,
      case when v_sort = 'risk' then b.risk_hits end desc nulls last,
      case when v_sort = 'oldest' then b.last_message_at end asc nulls last,
      case when v_sort = 'recent' then b.last_message_at end desc nulls last,
      b.last_message_at desc nulls last,
      b.id
    limit v_limit offset v_offset
  )
  select coalesce(jsonb_agg(row_obj order by page_order), '[]'::jsonb)
  into v_rows
  from (
    select
      b.page_order,
      jsonb_build_object(
        'id', b.id,
        'kind', b.kind,
        'title', b.title,
        'avatar_url', b.avatar_url,
        'last_message_at', b.last_message_at,
        'last_message_preview', b.last_message_preview,
        'last_message_kind', b.last_message_kind,
        'created_at', b.created_at,
        'risk_max', b.risk_max,
        'risk_hits', b.risk_hits,
        'member_count', (
          select count(*)::int from public.conversation_participants cp
          where cp.conversation_id = b.id
        ),
        'message_count', (
          select count(*)::int from public.messages m
          where m.conversation_id = b.id
        ),
        'media_count', (
          select count(*)::int
          from public.messages m
          join public.message_attachments a on a.message_id = m.id
          where m.conversation_id = b.id
        ),
        'media_counts', (
          select jsonb_build_object(
            'image', count(*) filter (where a.kind = 'image'),
            'video', count(*) filter (where a.kind = 'video'),
            'audio', count(*) filter (where a.kind = 'audio'),
            'file', count(*) filter (where a.kind not in ('image', 'video', 'audio'))
          )
          from public.messages m
          join public.message_attachments a on a.message_id = m.id
          where m.conversation_id = b.id
        ),
        'search_hits', case
          when v_search is null then 0
          else (
            select count(*)::int
            from public.messages m
            where m.conversation_id = b.id
              and (
                (v_tsq is not null and m.search_vector @@ v_tsq)
                or coalesce(m.body, '') ilike v_like
              )
          )
        end,
        'search_match', case
          when v_search is null then null
          else (
            select jsonb_build_object(
              'message_id', sm.id,
              'body', left(coalesce(sm.body, ''), 220),
              'created_at', sm.created_at,
              'sender_id', sm.sender_id,
              'sender_username', sp.username,
              'sender_first_name', sp.first_name,
              'sender_last_name', sp.last_name
            )
            from public.messages sm
            left join public.profiles sp on sp.id = sm.sender_id
            where sm.conversation_id = b.id
              and (
                (v_tsq is not null and sm.search_vector @@ v_tsq)
                or coalesce(sm.body, '') ilike v_like
              )
            order by sm.created_at desc, sm.id desc
            limit 1
          )
        end,
        'risk_match', case
          when v_risk_norm is null then null
          else (
            select jsonb_build_object(
              'message_id', rm.id,
              'body', left(coalesce(rm.body, ''), 220),
              'created_at', rm.created_at,
              'sender_id', rm.sender_id,
              'sender_username', rp.username,
              'sender_first_name', rp.first_name,
              'sender_last_name', rp.last_name
            )
            from public.admin_chat_message_flags rf
            join public.messages rm on rm.id = rf.message_id
            left join public.profiles rp on rp.id = rm.sender_id
            where rf.conversation_id = b.id
              and rf.normalized = v_risk_norm
            order by rm.created_at desc, rm.id desc
            limit 1
          )
        end,
        'participants', (
          select coalesce(
            jsonb_agg(
              jsonb_build_object(
                'id', x.user_id,
                'username', x.username,
                'first_name', x.first_name,
                'last_name', x.last_name,
                'avatar_url', x.avatar_url,
                'status', x.status,
                'role', x.role,
                'left_at', x.left_at
              )
              order by x.sort_active desc, x.joined_at
            ),
            '[]'::jsonb
          )
          from (
            select
              cp.user_id,
              cp.joined_at,
              cp.role,
              cp.left_at,
              (cp.left_at is null) as sort_active,
              p.username,
              p.first_name,
              p.last_name,
              p.avatar_url,
              pp.status
            from public.conversation_participants cp
            left join public.profiles p on p.id = cp.user_id
            left join public.profiles_private pp on pp.user_id = cp.user_id
            where cp.conversation_id = b.id
            order by (cp.left_at is null) desc, cp.joined_at
            limit 8
          ) x
        ),
        'risk_terms', (
          select coalesce(
            jsonb_agg(
              jsonb_build_object(
                'term', t.term,
                'severity', t.severity,
                'category', t.category
              )
              order by t.severity desc, t.hits desc, t.term
            ),
            '[]'::jsonb
          )
          from (
            select f.term, f.severity, f.category, count(*)::int as hits
            from public.admin_chat_message_flags f
            where f.conversation_id = b.id
            group by f.term, f.severity, f.category
            order by f.severity desc, count(*) desc, f.term
            limit 6
          ) t
        )
      ) as row_obj
    from paged b
  ) out;

  if p_user_id is not null then
    select jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'status', pp.status,
      'role', null,
      'left_at', null
    )
    into v_user_json
    from public.profiles p
    left join public.profiles_private pp on pp.user_id = p.id
    where p.id = p_user_id;
  end if;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows,
    'user', v_user_json
  );
end;
$$;

revoke all on function public.admin_chat_conversations(
  text, uuid, text, text, smallint, text, boolean, timestamptz, timestamptz, text, integer, integer, text
) from public, anon;
grant execute on function public.admin_chat_conversations(
  text, uuid, text, text, smallint, text, boolean, timestamptz, timestamptz, text, integer, integer, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Tek sohbet detayı v2 — yalnızca medya sayıları eklendi
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_chat_conversation(
  p_conversation_id uuid,
  p_before timestamptz default null,
  p_limit integer default 60,
  p_before_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 60), 10), 120);
  v_conv public.conversations;
  v_conv_json jsonb;
  v_participants jsonb;
  v_ids uuid[];
  v_messages jsonb;
  v_has_more boolean := false;
  v_next_before timestamptz;
  v_next_before_id uuid;
  v_total_messages integer;
  v_risk_max integer;
  v_risk_hits integer;
begin
  perform public.admin_require('chats.view');

  if p_conversation_id is null then
    raise exception 'chat_not_found' using errcode = 'P0002';
  end if;

  select * into v_conv
  from public.conversations
  where id = p_conversation_id;

  if not found then
    raise exception 'chat_not_found' using errcode = 'P0002';
  end if;

  select
    count(distinct m.id)::int,
    coalesce(max(f.severity), 0)::int,
    count(f.message_id)::int
  into v_total_messages, v_risk_max, v_risk_hits
  from public.messages m
  left join public.admin_chat_message_flags f on f.message_id = m.id
  where m.conversation_id = p_conversation_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.user_id,
        'username', x.username,
        'first_name', x.first_name,
        'last_name', x.last_name,
        'avatar_url', x.avatar_url,
        'status', x.status,
        'role', x.role,
        'banned_at', x.banned_at,
        'left_at', x.left_at,
        'joined_at', x.joined_at
      )
      order by x.joined_at
    ),
    '[]'::jsonb
  )
  into v_participants
  from (
    select
      cp.user_id,
      cp.role,
      cp.banned_at,
      cp.left_at,
      cp.joined_at,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      pp.status
    from public.conversation_participants cp
    left join public.profiles p on p.id = cp.user_id
    left join public.profiles_private pp on pp.user_id = cp.user_id
    where cp.conversation_id = p_conversation_id
    order by cp.joined_at
  ) x;

  v_conv_json := jsonb_build_object(
    'id', v_conv.id,
    'kind', v_conv.kind,
    'title', v_conv.title,
    'avatar_url', v_conv.avatar_url,
    'created_at', v_conv.created_at,
    'last_message_at', v_conv.last_message_at,
    'last_message_preview', v_conv.last_message_preview,
    'last_message_kind', v_conv.last_message_kind,
    'owner_user_id', v_conv.owner_user_id,
    'agency_id', v_conv.agency_id,
    'is_platform', v_conv.is_platform,
    'archived_at', v_conv.archived_at,
    'message_count', v_total_messages,
    'media_count', (
      select count(*)::int
      from public.messages m
      join public.message_attachments a on a.message_id = m.id
      where m.conversation_id = p_conversation_id
    ),
    'media_counts', (
      select jsonb_build_object(
        'image', count(*) filter (where a.kind = 'image'),
        'video', count(*) filter (where a.kind = 'video'),
        'audio', count(*) filter (where a.kind = 'audio'),
        'file', count(*) filter (where a.kind not in ('image', 'video', 'audio'))
      )
      from public.messages m
      join public.message_attachments a on a.message_id = m.id
      where m.conversation_id = p_conversation_id
    ),
    'risk_max', v_risk_max,
    'risk_hits', v_risk_hits,
    'risk_terms', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('term', t.term, 'severity', t.severity, 'category', t.category)
          order by t.severity desc, t.hits desc, t.term
        ),
        '[]'::jsonb
      )
      from (
        select f.term, f.severity, f.category, count(*)::int as hits
        from public.admin_chat_message_flags f
        where f.conversation_id = p_conversation_id
        group by f.term, f.severity, f.category
        order by f.severity desc, count(*) desc, f.term
      ) t
    )
  );

  -- Sayfanın mesaj kimlikleri: en yeniden eskiye limit+1 aday al, en eski
  -- adayı "daha eski var" işareti olarak kullan. İmleç (created_at, id)
  -- çiftidir; aynı saniyeye düşen iki mesaj arasında atlama/tekrar olmaz.
  select coalesce(array_agg(picked.id order by picked.created_at desc, picked.id desc), '{}'::uuid[])
  into v_ids
  from (
    select m.id, m.created_at
    from public.messages m
    where m.conversation_id = p_conversation_id
      and (
        p_before is null
        or m.created_at < p_before
        or (m.created_at = p_before and (p_before_id is null or m.id < p_before_id))
      )
    order by m.created_at desc, m.id desc
    limit v_limit + 1
  ) picked;

  if cardinality(v_ids) > v_limit then
    v_has_more := true;
    v_ids := v_ids[1:v_limit];
  end if;

  if cardinality(v_ids) > 0 and v_has_more then
    select m.created_at, m.id
    into v_next_before, v_next_before_id
    from public.messages m
    where m.id = v_ids[cardinality(v_ids)];
  else
    v_next_before := null;
    v_next_before_id := null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.id,
        'conversation_id', x.conversation_id,
        'sender_id', x.sender_id,
        'sender_username', x.sender_username,
        'sender_first_name', x.sender_first_name,
        'sender_last_name', x.sender_last_name,
        'sender_avatar_url', x.sender_avatar_url,
        'sender_status', x.sender_status,
        'kind', x.kind,
        'body', x.body,
        'created_at', x.created_at,
        'edited_at', x.edited_at,
        'deleted_at', x.deleted_at,
        'deleted_for_all', x.deleted_for_all,
        'deleted_by_moderator', x.deleted_by_moderator,
        'reply_to_id', x.reply_to_id,
        'reply_to_body', x.reply_to_body,
        'reply_to_sender_username', x.reply_to_sender_username,
        'forwarded_from', x.forwarded_from,
        'sent_as_agency', x.sent_as_agency,
        'gift', x.gift,
        'call', x.call,
        'attachments', x.attachments,
        'risk_terms', x.risk_terms
      )
      order by x.created_at asc, x.id asc
    ),
    '[]'::jsonb
  )
  into v_messages
  from (
    select
      m.id,
      m.conversation_id,
      m.sender_id,
      p.username as sender_username,
      p.first_name as sender_first_name,
      p.last_name as sender_last_name,
      p.avatar_url as sender_avatar_url,
      pp.status as sender_status,
      m.kind,
      m.body,
      m.created_at,
      m.edited_at,
      m.deleted_at,
      m.deleted_for_all,
      m.deleted_by_moderator,
      m.reply_to_id,
      rm.body as reply_to_body,
      rp.username as reply_to_sender_username,
      m.forwarded_from,
      m.sent_as_agency,
      m.gift,
      m.call,
      (
        select coalesce(
          jsonb_agg(
            jsonb_build_object(
              'id', a.id,
              'kind', a.kind,
              'url', a.url,
              'file_name', a.file_name,
              'content_type', a.content_type,
              'size_bytes', a.size_bytes,
              'duration_ms', a.duration_ms,
              'width', a.width,
              'height', a.height,
              'metadata', a.metadata
            )
            order by a.position, a.created_at, a.id
          ),
          '[]'::jsonb
        )
        from public.message_attachments a
        where a.message_id = m.id
      ) as attachments,
      (
        select coalesce(
          jsonb_agg(
            jsonb_build_object(
              'term', f.term,
              'severity', f.severity,
              'category', f.category
            )
            order by f.severity desc, f.term
          ),
          '[]'::jsonb
        )
        from public.admin_chat_message_flags f
        where f.message_id = m.id
      ) as risk_terms
    from public.messages m
    left join public.profiles p on p.id = m.sender_id
    left join public.profiles_private pp on pp.user_id = m.sender_id
    left join public.messages rm on rm.id = m.reply_to_id
    left join public.profiles rp on rp.id = rm.sender_id
    where m.id = any(v_ids)
  ) x;

  if p_before is null then
    perform public.admin_log(
      'chat_audit.view',
      'conversation',
      p_conversation_id::text,
      null,
      jsonb_build_object(
        'kind', v_conv.kind,
        'title', v_conv.title,
        'risk_max', v_risk_max,
        'risk_hits', v_risk_hits,
        'message_count', v_total_messages
      ),
      null
    );
  end if;

  return jsonb_build_object(
    'conversation', v_conv_json,
    'participants', v_participants,
    'messages', v_messages,
    'has_more', v_has_more,
    'next_before', v_next_before,
    'next_before_id', v_next_before_id,
    'total_messages', v_total_messages
  );
end;
$$;

revoke all on function public.admin_get_chat_conversation(uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function public.admin_get_chat_conversation(uuid, timestamptz, integer, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Tek sohbet medya galerisi (resim / video / ses / dosya sekmeleri)
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_chat_conversation_media(
  p_conversation_id uuid,
  p_kind text default null,
  p_limit integer default 60,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 60), 1), 120);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_kind text := nullif(btrim(lower(coalesce(p_kind, ''))), '');
  v_total integer;
  v_rows jsonb;
  v_counts jsonb;
begin
  perform public.admin_require('chats.view');

  if p_conversation_id is null or not exists (
    select 1 from public.conversations c where c.id = p_conversation_id
  ) then
    raise exception 'chat_not_found' using errcode = 'P0002';
  end if;

  if v_kind is not null and v_kind not in ('image', 'video', 'audio', 'file', 'other') then
    v_kind := null;
  end if;

  select jsonb_build_object(
    'image', count(*) filter (where a.kind = 'image'),
    'video', count(*) filter (where a.kind = 'video'),
    'audio', count(*) filter (where a.kind = 'audio'),
    'file', count(*) filter (where a.kind not in ('image', 'video', 'audio'))
  )
  into v_counts
  from public.messages m
  join public.message_attachments a on a.message_id = m.id
  where m.conversation_id = p_conversation_id;

  select count(*)::int
  into v_total
  from public.messages m
  join public.message_attachments a on a.message_id = m.id
  where m.conversation_id = p_conversation_id
    and (
      v_kind is null
      or (v_kind = 'other' and a.kind not in ('image', 'video'))
      or a.kind = v_kind
    );

  select coalesce(
    jsonb_agg(row_obj order by message_created_at desc, attachment_position asc, attachment_id asc),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      a.id as attachment_id,
      a.position as attachment_position,
      m.created_at as message_created_at,
      jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'metadata', a.metadata,
        'message_id', m.id,
        'message_created_at', m.created_at,
        'message_body', m.body,
        'deleted', (m.deleted_for_all or m.deleted_at is not null),
        'sender_id', m.sender_id,
        'sender_username', p.username,
        'sender_first_name', p.first_name,
        'sender_last_name', p.last_name,
        'sender_avatar_url', p.avatar_url
      ) as row_obj
    from public.messages m
    join public.message_attachments a on a.message_id = m.id
    left join public.profiles p on p.id = m.sender_id
    where m.conversation_id = p_conversation_id
      and (
        v_kind is null
        or (v_kind = 'other' and a.kind not in ('image', 'video'))
        or a.kind = v_kind
      )
    order by m.created_at desc, a.position asc, a.id asc
    limit v_limit offset v_offset
  ) s;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'counts', v_counts,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_get_chat_conversation_media(uuid, text, integer, integer) from public, anon;
grant execute on function public.admin_get_chat_conversation_media(uuid, text, integer, integer) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230860000', 'admin_chat_audit_v2')
on conflict (version) do nothing;

commit;
