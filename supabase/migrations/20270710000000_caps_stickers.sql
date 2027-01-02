-- Caps (çıkartma) sistemi: kullanıcıların Ayarlar > Caps ekranında kendi
-- çıkartma paketlerini oluşturup Keşfet kütüphanesinde paylaşabildiği hafif
-- bir çıkartma altyapısı.
--
-- Tasarım:
--   * Her çıkartma R2'de TEK kez küçük ve sıkıştırılmış bir görsel olarak
--     durur (en fazla 512 px, en fazla 400 KB). Mesaj gönderimi görseli tekrar
--     yüklemez; `send_sticker_message` mevcut `send_message` yolunu çağırıp
--     ek metadata'sına çıkartma + üretici anlık görüntüsünü yazar. Böylece
--     depolama ve trafik büyümez.
--   * "Kimin cap'i?" bilgisi mesajla birlikte saklanır; çıkartma sonradan
--     silinse bile gönderilmiş mesajda üretici bilgisi kalır.
--   * Son kullanılanlar `sticker_recent_uses` tablosunda kullanıcı başına
--     tutulur; seçici ilk açılışta bu listeyi en üste koyar.
--   * Paket/cap oluşturma sayısı sınırsızdır; kullanıcı istediği kadar paket
--     ve cap oluşturabilir. Yalnızca dosya türü, boyutu (400 KB) ve kenar
--     uzunluğu (512 px) güvenlik/trafik için denetlenir. Tüm yazma işlemleri
--     security definer RPC'lerden geçer; tablolara doğrudan yazma verilmez.

begin;

create table if not exists public.sticker_packs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sticker_packs_title_len check (char_length(btrim(title)) between 1 and 40)
);

create index if not exists sticker_packs_owner_idx
  on public.sticker_packs (owner_id, updated_at desc);
create index if not exists sticker_packs_shared_idx
  on public.sticker_packs (is_shared, updated_at desc) where is_shared = true;

create table if not exists public.stickers (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.sticker_packs (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text,
  url text not null,
  storage_key text not null,
  content_type text not null,
  size_bytes integer not null,
  width integer not null,
  height integer not null,
  created_at timestamptz not null default now(),
  constraint stickers_name_len check (name is null or char_length(name) <= 40),
  constraint stickers_url_https check (url like 'https://%'),
  constraint stickers_size_cap check (size_bytes between 1 and 409600),
  constraint stickers_dim_cap check (width between 1 and 512 and height between 1 and 512),
  constraint stickers_type_allowed check (content_type in ('image/png', 'image/jpeg', 'image/webp'))
);

create index if not exists stickers_pack_idx
  on public.stickers (pack_id, created_at desc);
create index if not exists stickers_owner_idx
  on public.stickers (owner_id);

create table if not exists public.sticker_recent_uses (
  user_id uuid not null references auth.users (id) on delete cascade,
  sticker_id uuid not null references public.stickers (id) on delete cascade,
  used_at timestamptz not null default now(),
  primary key (user_id, sticker_id)
);

create index if not exists sticker_recent_user_idx
  on public.sticker_recent_uses (user_id, used_at desc);

-- ---------------------------------------------------------------------------
-- RLS + yetkiler: istemci yalnızca RPC kullanır; tablolara doğrudan yazamaz.
-- ---------------------------------------------------------------------------
alter table public.sticker_packs enable row level security;
alter table public.stickers enable row level security;
alter table public.sticker_recent_uses enable row level security;

revoke all on table public.sticker_packs from public, anon, authenticated;
revoke all on table public.stickers from public, anon, authenticated;
revoke all on table public.sticker_recent_uses from public, anon, authenticated;

grant select on table public.sticker_packs to authenticated;
grant select on table public.stickers to authenticated;
grant select on table public.sticker_recent_uses to authenticated;

drop policy if exists sticker_packs_select on public.sticker_packs;
create policy sticker_packs_select on public.sticker_packs
  for select to authenticated
  using (owner_id = (select auth.uid()) or is_shared = true);

drop policy if exists stickers_select on public.stickers;
create policy stickers_select on public.stickers
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.sticker_packs pk
      where pk.id = stickers.pack_id and pk.is_shared = true
    )
  );

drop policy if exists sticker_recent_select on public.sticker_recent_uses;
create policy sticker_recent_select on public.sticker_recent_uses
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Yardımcı: çıkartmanın istemciye giden JSON'u (üretici + paket bilgisi dahil).
-- Doğrudan çağrılmaz; yalnızca aşağıdaki RPC'ler kullanır.
-- ---------------------------------------------------------------------------
create or replace function public.sticker_json(p_sticker_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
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
    'creatorName', nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '')
  )
  from public.stickers s
  join public.sticker_packs pk on pk.id = s.pack_id
  left join public.profiles pr on pr.id = s.owner_id
  where s.id = p_sticker_id;
$$;

revoke all on function public.sticker_json(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Paketler: kullanıcının kendi paketleri (çıkartmalarıyla birlikte).
-- ---------------------------------------------------------------------------
create or replace function public.my_sticker_packs()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', pk.id,
        'title', pk.title,
        'isShared', pk.is_shared,
        'isMine', true,
        'createdAt', pk.created_at,
        'updatedAt', pk.updated_at,
        'stickerCount', coalesce((
          select count(*) from public.stickers s where s.pack_id = pk.id
        ), 0),
        'stickers', coalesce((
          select jsonb_agg(public.sticker_json(s.id) order by s.created_at desc)
          from public.stickers s
          where s.pack_id = pk.id
        ), '[]'::jsonb)
      )
      order by pk.updated_at desc
    )
    from public.sticker_packs pk
    where pk.owner_id = v_uid
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Keşfet: paylaşıma açık paketler; arama başlık, kullanıcı adı ve isimde.
-- ---------------------------------------------------------------------------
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
as $$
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
        s_use.cnt as score,
        pk.updated_at,
        jsonb_build_object(
          'id', pk.id,
          'title', pk.title,
          'isShared', true,
          'isMine', pk.owner_id = v_uid,
          'createdAt', pk.created_at,
          'updatedAt', pk.updated_at,
          'stickerCount', (select count(*) from public.stickers s2 where s2.pack_id = pk.id),
          'useCount', s_use.cnt,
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
        select count(*) as cnt
        from public.sticker_recent_uses r
        join public.stickers s3 on s3.id = r.sticker_id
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
      order by s_use.cnt desc, pk.updated_at desc
      limit v_limit offset v_offset
    ) rows
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Son kullanılan çıkartmalar: şu an erişilebilir olanlar (kendi paketi ya da
-- hâlâ paylaşımdaki bir paket), en son kullanılan en üstte.
-- ---------------------------------------------------------------------------
create or replace function public.my_recent_stickers(p_limit integer default 48)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 48), 1), 100);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return coalesce((
    select jsonb_agg(
      public.sticker_json(x.id) || jsonb_build_object('usedAt', x.used_at)
      order by x.used_at desc
    )
    from (
      select r.sticker_id as id, r.used_at
      from public.sticker_recent_uses r
      join public.stickers s on s.id = r.sticker_id
      join public.sticker_packs pk on pk.id = s.pack_id
      where r.user_id = v_uid
        and (
          pk.owner_id = v_uid
          or (
            pk.is_shared = true
            and not public.account_is_hidden(pk.owner_id)
            and not exists (
              select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = pk.owner_id)
                 or (b.blocker_id = pk.owner_id and b.blocked_id = v_uid)
            )
          )
        )
      order by r.used_at desc
      limit v_limit
    ) x
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Paket oluştur / yeniden adlandır / paylaşım / sil
-- ---------------------------------------------------------------------------
create or replace function public.create_sticker_pack(p_title text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_pack public.sticker_packs%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 40 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;

  insert into public.sticker_packs (owner_id, title)
  values (v_uid, v_title)
  returning * into v_pack;

  return jsonb_build_object(
    'id', v_pack.id,
    'title', v_pack.title,
    'isShared', v_pack.is_shared,
    'isMine', true,
    'createdAt', v_pack.created_at,
    'updatedAt', v_pack.updated_at,
    'stickerCount', 0,
    'stickers', '[]'::jsonb
  );
end;
$$;

create or replace function public.rename_sticker_pack(p_pack_id uuid, p_title text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text := btrim(coalesce(p_title, ''));
  v_pack public.sticker_packs%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 40 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;

  update public.sticker_packs
  set title = v_title, updated_at = now()
  where id = p_pack_id and owner_id = v_uid
  returning * into v_pack;
  if not found then
    raise exception 'pack_not_found' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'id', v_pack.id,
    'title', v_pack.title,
    'isShared', v_pack.is_shared,
    'isMine', true,
    'createdAt', v_pack.created_at,
    'updatedAt', v_pack.updated_at
  );
end;
$$;

create or replace function public.set_sticker_pack_shared(p_pack_id uuid, p_shared boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pack public.sticker_packs%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.sticker_packs
  set is_shared = coalesce(p_shared, false), updated_at = now()
  where id = p_pack_id and owner_id = v_uid
  returning * into v_pack;
  if not found then
    raise exception 'pack_not_found' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'id', v_pack.id,
    'title', v_pack.title,
    'isShared', v_pack.is_shared,
    'isMine', true,
    'createdAt', v_pack.created_at,
    'updatedAt', v_pack.updated_at
  );
end;
$$;

create or replace function public.delete_sticker_pack(p_pack_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_keys jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform 1 from public.sticker_packs
  where id = p_pack_id and owner_id = v_uid
  for update;
  if not found then
    raise exception 'pack_not_found' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(s.storage_key), '[]'::jsonb) into v_keys
  from public.stickers s
  where s.pack_id = p_pack_id;

  delete from public.sticker_packs
  where id = p_pack_id and owner_id = v_uid;

  return jsonb_build_object('deleted', true, 'keys', v_keys);
end;
$$;

-- ---------------------------------------------------------------------------
-- Çıkartma ekle / adlandır / sil
-- ---------------------------------------------------------------------------
create or replace function public.add_sticker(
  p_pack_id uuid,
  p_name text,
  p_url text,
  p_storage_key text,
  p_content_type text,
  p_size_bytes integer,
  p_width integer,
  p_height integer
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_pack_id uuid;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select id into v_pack_id
  from public.sticker_packs
  where id = p_pack_id and owner_id = v_uid
  for update;
  if v_pack_id is null then
    raise exception 'pack_not_found' using errcode = '42501';
  end if;

  if v_name is not null and char_length(v_name) > 40 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if p_url is null or p_url not like 'https://%' or char_length(p_url) > 2048 then
    raise exception 'invalid_url' using errcode = '22023';
  end if;
  if p_storage_key is null
     or p_storage_key not like ('stickers/' || v_uid::text || '/%')
     or char_length(p_storage_key) > 300 then
    raise exception 'invalid_storage_key' using errcode = '22023';
  end if;
  if coalesce(p_content_type, '') not in ('image/png', 'image/jpeg', 'image/webp') then
    raise exception 'invalid_type' using errcode = '22023';
  end if;
  if coalesce(p_size_bytes, 0) < 1 or p_size_bytes > 409600 then
    raise exception 'sticker_too_large' using errcode = '22023';
  end if;
  if coalesce(p_width, 0) < 1 or p_width > 512
     or coalesce(p_height, 0) < 1 or p_height > 512 then
    raise exception 'invalid_dimensions' using errcode = '22023';
  end if;

  insert into public.stickers (
    pack_id, owner_id, name, url, storage_key, content_type,
    size_bytes, width, height
  )
  values (
    p_pack_id, v_uid, v_name, p_url, p_storage_key, p_content_type,
    p_size_bytes, p_width, p_height
  )
  returning id into v_id;

  update public.sticker_packs
  set updated_at = now()
  where id = p_pack_id;

  return public.sticker_json(v_id);
end;
$$;

create or replace function public.rename_sticker(p_sticker_id uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_pack_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_name is not null and char_length(v_name) > 40 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  update public.stickers
  set name = v_name
  where id = p_sticker_id and owner_id = v_uid
  returning pack_id into v_pack_id;
  if v_pack_id is null then
    raise exception 'sticker_not_found' using errcode = '42501';
  end if;

  update public.sticker_packs
  set updated_at = now()
  where id = v_pack_id;

  return public.sticker_json(p_sticker_id);
end;
$$;

create or replace function public.delete_sticker(p_sticker_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_key text;
  v_pack_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  delete from public.stickers
  where id = p_sticker_id and owner_id = v_uid
  returning storage_key, pack_id into v_key, v_pack_id;
  if v_key is null then
    raise exception 'sticker_not_found' using errcode = '42501';
  end if;

  update public.sticker_packs
  set updated_at = now()
  where id = v_pack_id;

  return jsonb_build_object('deleted', true, 'storageKey', v_key);
end;
$$;

-- ---------------------------------------------------------------------------
-- Çıkartma mesajı gönder: görsel TEKRAR YÜKLENMEZ; mevcut send_message
-- sözleşmesinin tüm kontrolleri (katılımcı, engel, oda politikası, yavaş
-- mod, hız sınırı, kota) korunur. Ek metadata'sına üretici anlık görüntüsü
-- yazılır ve gönderenin son kullanılanları güncellenir.
-- ---------------------------------------------------------------------------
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
as $$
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

  return public.messaging_message_json(v_id);
end;
$$;

alter function public.my_sticker_packs() owner to postgres;
alter function public.discover_sticker_packs(text, integer, integer) owner to postgres;
alter function public.my_recent_stickers(integer) owner to postgres;
alter function public.create_sticker_pack(text) owner to postgres;
alter function public.rename_sticker_pack(uuid, text) owner to postgres;
alter function public.set_sticker_pack_shared(uuid, boolean) owner to postgres;
alter function public.delete_sticker_pack(uuid) owner to postgres;
alter function public.add_sticker(uuid, text, text, text, text, integer, integer, integer) owner to postgres;
alter function public.rename_sticker(uuid, text) owner to postgres;
alter function public.delete_sticker(uuid) owner to postgres;
alter function public.send_sticker_message(uuid, uuid, uuid, uuid) owner to postgres;

revoke all on function public.my_sticker_packs() from public, anon;
revoke all on function public.discover_sticker_packs(text, integer, integer) from public, anon;
revoke all on function public.my_recent_stickers(integer) from public, anon;
revoke all on function public.create_sticker_pack(text) from public, anon;
revoke all on function public.rename_sticker_pack(uuid, text) from public, anon;
revoke all on function public.set_sticker_pack_shared(uuid, boolean) from public, anon;
revoke all on function public.delete_sticker_pack(uuid) from public, anon;
revoke all on function public.add_sticker(uuid, text, text, text, text, integer, integer, integer) from public, anon;
revoke all on function public.rename_sticker(uuid, text) from public, anon;
revoke all on function public.delete_sticker(uuid) from public, anon;
revoke all on function public.send_sticker_message(uuid, uuid, uuid, uuid) from public, anon;

grant execute on function public.my_sticker_packs() to authenticated;
grant execute on function public.discover_sticker_packs(text, integer, integer) to authenticated;
grant execute on function public.my_recent_stickers(integer) to authenticated;
grant execute on function public.create_sticker_pack(text) to authenticated;
grant execute on function public.rename_sticker_pack(uuid, text) to authenticated;
grant execute on function public.set_sticker_pack_shared(uuid, boolean) to authenticated;
grant execute on function public.delete_sticker_pack(uuid) to authenticated;
grant execute on function public.add_sticker(uuid, text, text, text, text, integer, integer, integer) to authenticated;
grant execute on function public.rename_sticker(uuid, text) to authenticated;
grant execute on function public.delete_sticker(uuid) to authenticated;
grant execute on function public.send_sticker_message(uuid, uuid, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270710000000', 'caps_stickers')
on conflict (version) do nothing;

commit;
