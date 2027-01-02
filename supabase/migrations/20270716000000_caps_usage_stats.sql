-- Caps kullanım istatistikleri: her cap'in kaç farklı kullanıcı tarafından
-- kaç kez gönderildiği.
--
--   * `sticker_usage`: (sticker_id, user_id) başına toplam gönderim sayısı
--     (`use_count`), ilk ve son kullanım zamanı. `sticker_recent_uses` yalnızca
--     son kullanılanlar listesi için tek satır tutar; gönderim sayısını
--     bilemediği için ayrı ve kalıcı bir sayaç tablosu eklenir.
--   * Eski gönderimler geriye dönük doldurulur: `sticker_recent_uses`te satırı
--     olan her (kullanıcı, cap) çifti en az bir kez gönderilmiş sayılır.
--   * `sticker_json` çıktısına `useCount` (toplam gönderim) ve `userCount`
--     (farklı kullanıcı sayısı) eklenir; Keşfet paket toplamları da bu
--     tablodan hesaplanır.
--   * Tabloya istemci doğrudan erişemez; tüm okuma/yazma security definer
--     RPC'lerden geçer.

begin;

create table if not exists public.sticker_usage (
  sticker_id uuid not null references public.stickers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  use_count integer not null default 1 check (use_count >= 1),
  first_used_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  primary key (sticker_id, user_id)
);

create index if not exists sticker_usage_user_idx
  on public.sticker_usage (user_id);

alter table public.sticker_usage enable row level security;
revoke all on table public.sticker_usage from public, anon, authenticated;

-- Eski son kullanım satırlarından geriye dönük doldurma ------------------------
insert into public.sticker_usage (sticker_id, user_id, use_count, first_used_at, last_used_at)
select r.sticker_id, r.user_id, 1, r.used_at, r.used_at
from public.sticker_recent_uses r
on conflict (sticker_id, user_id) do nothing;

-- Cap JSON'u: kullanım sayaçları eklenir ---------------------------------------
-- Canlı tanım (20270710000000_caps_stickers.sql) korunur; yalnız sayaçlar eklenir.
create or replace function public.sticker_json(p_sticker_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'id', s.id,
    'packId', s.pack_id,
    'packTitle', pk.title,
    'packShared', pk.is_shared,
    'ownerId', s.owner_id,
    'name', s.name,
    'url', s.url,
    'storageKey', s.storage_key,
    'contentType', s.content_type,
    'sizeBytes', s.size_bytes,
    'width', s.width,
    'height', s.height,
    'createdAt', s.created_at,
    'creatorId', s.owner_id,
    'creatorUsername', pr.username,
    'creatorName', nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
    'useCount', coalesce(u.uses, 0),
    'userCount', coalesce(u.users, 0)
  )
  from public.stickers s
  join public.sticker_packs pk on pk.id = s.pack_id
  left join public.profiles pr on pr.id = s.owner_id
  left join lateral (
    select
      coalesce(sum(su.use_count), 0)::bigint as uses,
      count(*)::bigint as users
    from public.sticker_usage su
    where su.sticker_id = s.id
  ) u on true
  where s.id = p_sticker_id;
$function$;

revoke all on function public.sticker_json(uuid) from public, anon, authenticated;

-- Keşfet: paket sayaçları da yeni tablodan hesaplanır --------------------------
-- Canlı tanım (20270710000000_caps_stickers.sql) korunur; skor ve sayaçlar
-- `sticker_usage` üzerinden hesaplanır, çıktıya `userCount` eklenir.
create or replace function public.discover_sticker_packs(
  p_query text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_query text := lower(nullif(btrim(coalesce(p_query, '')), ''));
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return coalesce((
    select jsonb_agg(item order by score desc, updated_at desc)
    from (
      select
        s_use.uses as score,
        pk.updated_at,
        jsonb_build_object(
          'id', pk.id,
          'title', pk.title,
          'isShared', true,
          'isMine', pk.owner_id = v_uid,
          'createdAt', pk.created_at,
          'updatedAt', pk.updated_at,
          'stickerCount', (select count(*) from public.stickers s2 where s2.pack_id = pk.id),
          'useCount', s_use.uses,
          'userCount', s_use.users,
          'creatorId', pk.owner_id,
          'creatorUsername', pr.username,
          'creatorName', nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
          'stickers', coalesce((
            select jsonb_agg(public.sticker_json(s.id) order by s.created_at desc)
            from public.stickers s
            where s.pack_id = pk.id
          ), '[]'::jsonb)
        ) as item
      from public.sticker_packs pk
      left join public.profiles pr on pr.id = pk.owner_id
      cross join lateral (
        select
          coalesce(sum(su.use_count), 0)::bigint as uses,
          count(distinct su.user_id)::bigint as users
        from public.sticker_usage su
        join public.stickers s3 on s3.id = su.sticker_id
        where s3.pack_id = pk.id
      ) s_use
      where pk.is_shared = true
        and exists (select 1 from public.stickers s0 where s0.pack_id = pk.id)
        and not public.account_is_hidden(pk.owner_id)
        and not exists (
          select 1 from public.blocks b
          where (b.blocker_id = v_uid and b.blocked_id = pk.owner_id)
             or (b.blocker_id = pk.owner_id and b.blocked_id = v_uid)
        )
        and (
          v_query is null
          or lower(pk.title) like '%' || v_query || '%'
          or lower(coalesce(pr.username, '')) like '%' || v_query || '%'
          or lower(concat_ws(' ', pr.first_name, pr.last_name)) like '%' || v_query || '%'
        )
      order by s_use.uses desc, pk.updated_at desc
      limit v_limit offset v_offset
    ) rows
  ), '[]'::jsonb);
end;
$function$;

-- Çıkartma gönderimi: sayaç da güncellenir -------------------------------------
-- Canlı tanım (20270710000000_caps_stickers.sql) korunur; yalnız
-- `sticker_usage` upsert'i eklenir.
create or replace function public.send_sticker_message(
  p_conversation_id uuid,
  p_client_id uuid,
  p_sticker_id uuid,
  p_reply_to uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_sticker public.stickers%rowtype;
  v_pack public.sticker_packs%rowtype;
  v_creator_username text;
  v_creator_name text;
  v_attachment jsonb;
  v_message jsonb;
  v_id uuid;
  v_snapshot jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_sticker_id is null then
    raise exception 'sticker_not_found' using errcode = '22023';
  end if;

  select * into v_sticker
  from public.stickers
  where id = p_sticker_id;
  if not found then
    raise exception 'sticker_not_found' using errcode = '22023';
  end if;

  select * into v_pack
  from public.sticker_packs
  where id = v_sticker.pack_id;
  if not found then
    raise exception 'sticker_not_found' using errcode = '22023';
  end if;

  -- Başkasının paylaşıma kapalı paketinden (ya da gizli hesabından) çıkartma
  -- gönderilemez.
  if v_pack.owner_id <> v_uid then
    if v_pack.is_shared is not true or public.account_is_hidden(v_pack.owner_id) then
      raise exception 'sticker_not_found' using errcode = '22023';
    end if;
  end if;

  select pr.username, nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '')
    into v_creator_username, v_creator_name
  from public.profiles pr
  where pr.id = v_pack.owner_id;

  v_attachment := jsonb_build_object(
    'kind', 'image',
    'url', v_sticker.url,
    'storage_key', v_sticker.storage_key,
    'file_name', 'caps.' || case v_sticker.content_type
      when 'image/png' then 'png'
      when 'image/webp' then 'webp'
      else 'jpg'
    end,
    'content_type', v_sticker.content_type,
    'size_bytes', v_sticker.size_bytes,
    'width', v_sticker.width,
    'height', v_sticker.height
  );

  v_message := public.send_message(
    p_conversation_id,
    p_client_id,
    null,
    'image',
    p_reply_to,
    v_attachment
  );

  v_id := nullif(v_message ->> 'id', '')::uuid;
  if v_id is null then
    raise exception 'send_failed' using errcode = '22023';
  end if;

  v_snapshot := jsonb_build_object(
    'id', v_sticker.id,
    'packId', v_pack.id,
    'packTitle', v_pack.title,
    'name', v_sticker.name,
    'creatorId', v_pack.owner_id,
    'creatorUsername', v_creator_username,
    'creatorName', v_creator_name,
    'url', v_sticker.url
  );

  update public.message_attachments a
  set metadata = jsonb_build_object('sticker', v_snapshot)
  where a.id = (
    select a2.id
    from public.message_attachments a2
    where a2.message_id = v_id
      and a2.kind = 'image'
    order by a2.position asc, a2.created_at asc
    limit 1
  );

  insert into public.sticker_recent_uses (user_id, sticker_id, used_at)
  values (v_uid, v_sticker.id, now())
  on conflict (user_id, sticker_id)
  do update set used_at = excluded.used_at;

  insert into public.sticker_usage (sticker_id, user_id, use_count, first_used_at, last_used_at)
  values (v_sticker.id, v_uid, 1, now(), now())
  on conflict (sticker_id, user_id)
  do update
    set use_count = public.sticker_usage.use_count + 1,
        last_used_at = now();

  return public.messaging_message_json(v_id);
end;
$function$;

alter function public.sticker_json(uuid) owner to postgres;
alter function public.discover_sticker_packs(text, integer, integer) owner to postgres;
alter function public.send_sticker_message(uuid, uuid, uuid, uuid) owner to postgres;

revoke all on function public.discover_sticker_packs(text, integer, integer) from public, anon;
revoke all on function public.send_sticker_message(uuid, uuid, uuid, uuid) from public, anon;

grant execute on function public.discover_sticker_packs(text, integer, integer) to authenticated;
grant execute on function public.send_sticker_message(uuid, uuid, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270716000000', 'caps_usage_stats')
on conflict (version) do update set name = excluded.name;

commit;
