-- Hikâyeler (Stories): 24 saat yaşayan, tam ekran dikey içerik akışı.
--
-- Tasarım ilkeleri:
--  * Feed'e dokunulmaz; `stories` / `story_media` kardeş tablolardır ve
--    `feed_posts` / `feed_media` ile aynı erişim sözleşmesini kullanır.
--  * Tablolar hiçbir istemciye açık değildir (RLS + revoke). Okuma ve yazma
--    yalnızca SECURITY DEFINER RPC'ler üzerinden olur; görünürlük kuralları
--    (blok, gizli hesap, kısıtlı hesap, aktif hesap) fonksiyon içindedir.
--  * Süre dolması sunucuda hesaplanır: `expires_at`. İstemcideki geri sayım
--    yalnızca görseldir. R2 nesneleri `stories/` öneki için tanımlanan
--    lifecycle kuralıyla kendiliğinden düşer (3 gün), bu yüzden veritabanı
--    süpürmesi nesne silme sorumluluğu taşımaz.
--  * Metin/lokasyon/link katmanları görselin üstüne gömülmez, `overlays`
--    jsonb olarak saklanır ve izleyicide gerçek bileşen olarak çizilir.
--  * Realtime publication'a tablo EKLENMEZ (feed'deki aynı sebep: SELECT
--    politikası açmak tüm görünürlük kurallarını baypas ettirir).

begin;

-- ---------------------------------------------------------------------------
-- 1) Türler
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'story_media_kind') then
    create type public.story_media_kind as enum ('photo', 'video');
  end if;
  if not exists (select 1 from pg_type where typname = 'story_status') then
    create type public.story_status as enum ('visible', 'under_review', 'removed', 'deleted');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2) Tablolar
-- ---------------------------------------------------------------------------

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  caption text check (caption is null or char_length(caption) <= 2200),
  status public.story_status not null default 'visible',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  location_label text check (location_label is null or char_length(location_label) <= 96),
  location_lat double precision check (location_lat is null or location_lat between -90 and 90),
  location_lng double precision check (location_lng is null or location_lng between -180 and 180),
  report_count integer not null default 0 check (report_count >= 0),
  removed_at timestamptz,
  removal_reason text check (removal_reason is null or char_length(removal_reason) <= 400),
  review_safe boolean not null default true,
  constraint stories_expiry_after_creation check (expires_at > created_at)
);

create table if not exists public.story_media (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories (id) on delete cascade,
  position smallint not null default 0 check (position >= 0 and position < 32),
  kind public.story_media_kind not null,
  url text not null check (url ~ '^https?://'),
  thumb_url text check (thumb_url is null or thumb_url ~ '^https?://'),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  duration_ms integer check (duration_ms is null or duration_ms > 0),
  size_bytes bigint check (size_bytes is null or size_bytes > 0),
  overlays jsonb not null default '[]'::jsonb check (jsonb_typeof(overlays) = 'array'),
  created_at timestamptz not null default now(),
  unique (story_id, position)
);

create table if not exists public.story_views (
  story_id uuid not null references public.stories (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  first_viewed_at timestamptz not null default now(),
  last_viewed_at timestamptz not null default now(),
  view_count integer not null default 1 check (view_count > 0),
  primary key (story_id, viewer_id)
);

create table if not exists public.story_likes (
  story_id uuid not null references public.stories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

-- Yanıt DM'e düşer (istemci mevcut sohbet gönderim hattını kullanır); bu tablo
-- yalnızca "yanıt verenler" listesinin ve sayacın kaynağıdır.
create table if not exists public.story_replies (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Instagram gibi: kişi başına hikâyede tek yanıt balonu, yenisi üzerine yazılır.
  unique (story_id, user_id)
);

create table if not exists public.story_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default true,
  max_segments smallint not null default 20 check (max_segments between 1 and 32),
  image_ms integer not null default 6000 check (image_ms between 1000 and 60000),
  max_video_seconds integer not null default 60 check (max_video_seconds between 5 and 300),
  max_image_bytes bigint not null default 8388608 check (max_image_bytes > 0),
  max_video_bytes bigint not null default 41943040 check (max_video_bytes > 0),
  daily_limit smallint not null default 20 check (daily_limit between 1 and 200),
  link_allowed boolean not null default true,
  location_allowed boolean not null default true,
  ttl_hours integer not null default 24 check (ttl_hours between 1 and 168),
  updated_at timestamptz not null default now()
);

insert into public.story_settings (id)
values (1)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 3) İndeksler ve tetikleyiciler
-- ---------------------------------------------------------------------------

create index if not exists stories_active_idx
  on public.stories (expires_at desc, user_id, id desc)
  where status = 'visible';
create index if not exists stories_user_idx
  on public.stories (user_id, expires_at desc, created_at desc);
create index if not exists stories_expiry_idx
  on public.stories (expires_at)
  where status <> 'deleted';
create index if not exists story_media_story_idx
  on public.story_media (story_id, position);
create index if not exists story_views_recent_idx
  on public.story_views (story_id, last_viewed_at desc);
create index if not exists story_views_viewer_idx
  on public.story_views (viewer_id, last_viewed_at desc);
create index if not exists story_likes_story_idx
  on public.story_likes (story_id);
create index if not exists story_replies_story_idx
  on public.story_replies (story_id, created_at desc);

drop trigger if exists stories_set_updated_at on public.stories;
create trigger stories_set_updated_at
  before update on public.stories
  for each row execute function public.set_updated_at();

drop trigger if exists story_replies_set_updated_at on public.story_replies;
create trigger story_replies_set_updated_at
  before update on public.story_replies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4) Erişim kilidi: istemci tabloları hiç göremez
-- ---------------------------------------------------------------------------

alter table public.stories enable row level security;
alter table public.story_media enable row level security;
alter table public.story_views enable row level security;
alter table public.story_likes enable row level security;
alter table public.story_replies enable row level security;
alter table public.story_settings enable row level security;

revoke all on table public.stories from public, anon, authenticated;
revoke all on table public.story_media from public, anon, authenticated;
revoke all on table public.story_views from public, anon, authenticated;
revoke all on table public.story_likes from public, anon, authenticated;
revoke all on table public.story_replies from public, anon, authenticated;
revoke all on table public.story_settings from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Yardımcılar
-- ---------------------------------------------------------------------------

-- Hikâye medyası yalnızca kullanıcının kendi `stories/` önekindeki nesnedir.
-- Worker tarafında da aynı önek allowlist'e eklenir (cloudflare/src/index.ts).
create or replace function public.story_media_owned(p_url text, p_uid uuid)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select coalesce(p_url ~ (
    '^https://(tire\.litxtech\.com|[a-z0-9-]+\.workers\.dev)/media/stories/'
    || p_uid::text || '/[A-Za-z0-9._%\-]+$'
  ), false);
$$;

revoke all on function public.story_media_owned(text, uuid) from public, anon;
grant execute on function public.story_media_owned(text, uuid) to service_role;

-- 0..1 aralığına sabitlenmiş konum değeri; geçersiz/eksik değer 0.5 (orta).
create or replace function public.story_unit(p_value jsonb)
returns numeric
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_value is null or jsonb_typeof(p_value) <> 'number' then 0.5::numeric
    else least(1, greatest(0, (p_value #>> '{}')::double precision))::numeric
  end;
$$;

revoke all on function public.story_unit(jsonb) from public, anon;
grant execute on function public.story_unit(jsonb) to service_role;

-- Katman listesi kanonik biçime indirgenir; tanınmayan öğe ve alan atılır.
-- Uzun tekrar bound'lu regex'li CHECK yerine PL/pgSQL kullanılır.
create or replace function public.story_validate_overlays(p_overlays jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_type text;
  v_out jsonb := '[]'::jsonb;
  v_text text;
  v_url text;
  v_lat double precision;
  v_lng double precision;
  v_size integer;
begin
  if p_overlays is null then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_overlays) <> 'array' then
    raise exception 'invalid_overlays';
  end if;
  if jsonb_array_length(p_overlays) > 16 then
    raise exception 'too_many_overlays';
  end if;

  for v_item in select * from jsonb_array_elements(p_overlays)
  loop
    begin
      if jsonb_typeof(v_item) <> 'object' then
        raise exception 'invalid_overlays';
      end if;
      v_type := v_item ->> 't';

      if v_type = 'text' then
        v_text := left(coalesce(nullif(v_item ->> 'text', ''), ''), 500);
        begin
          v_size := nullif(v_item ->> 's', '')::integer;
        exception when others then
          v_size := null;
        end;
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          't', 'text',
          'text', v_text,
          'x', public.story_unit(v_item -> 'x'),
          'y', public.story_unit(v_item -> 'y'),
          's', coalesce(v_size, 20),
          'c', left(coalesce(nullif(v_item ->> 'c', ''), '#FFFFFF'), 24),
          'bg', nullif(left(coalesce(v_item ->> 'bg', ''), 24), ''),
          'align', case
            when v_item ->> 'align' in ('left', 'center', 'right') then v_item ->> 'align'
            else 'center'
          end
        ));
      elsif v_type = 'location' then
        begin
          v_lat := nullif(v_item ->> 'lat', '')::double precision;
          v_lng := nullif(v_item ->> 'lng', '')::double precision;
        exception when others then
          raise exception 'invalid_overlays';
        end;
        if v_lat is not null and (v_lat < -90 or v_lat > 90) then
          raise exception 'invalid_overlays';
        end if;
        if v_lng is not null and (v_lng < -180 or v_lng > 180) then
          raise exception 'invalid_overlays';
        end if;
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          't', 'location',
          'label', left(coalesce(nullif(v_item ->> 'label', ''), ''), 96),
          'lat', v_lat,
          'lng', v_lng,
          'x', public.story_unit(v_item -> 'x'),
          'y', public.story_unit(v_item -> 'y')
        ));
      elsif v_type = 'link' then
        v_url := btrim(coalesce(v_item ->> 'url', ''));
        -- Yalnızca https kabul edilir; şema taklitlerini engellemek için
        -- küçük harfle yeniden yazılır.
        if char_length(v_url) > 2048 or left(lower(v_url), 8) <> 'https://' then
          raise exception 'invalid_link';
        end if;
        v_out := v_out || jsonb_build_array(jsonb_build_object(
          't', 'link',
          'url', v_url,
          'label', left(coalesce(nullif(v_item ->> 'label', ''), ''), 60),
          'x', public.story_unit(v_item -> 'x'),
          'y', public.story_unit(v_item -> 'y')
        ));
      else
        raise exception 'invalid_overlays';
      end if;
    exception
      when raise_exception then
        raise;
      when others then
        raise exception 'invalid_overlays';
    end;
  end loop;

  return v_out;
end;
$$;

revoke all on function public.story_validate_overlays(jsonb) from public, anon;
grant execute on function public.story_validate_overlays(jsonb) to service_role;

-- Karşılıklı arkadaşlık (hikâye yanıtları ve kısıtlı hesap kuralı için).
create or replace function public.story_are_friends(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = p_a and f.addressee_id = p_b)
        or (f.requester_id = p_b and f.addressee_id = p_a))
  );
$$;

revoke all on function public.story_are_friends(uuid, uuid) from public, anon;
grant execute on function public.story_are_friends(uuid, uuid) to service_role;

-- Süresi dolan / silinen hikâyelerin R2 nesneleri, hesap silmede de kullanılan
-- mevcut medya temizleme kuyruğuna atılır. Worker kuyruğu 20 dakikada bir
-- boşaltır; `r2-` ile başlayan her kapsam herkese açık kovada aranır.
create or replace function public.story_queue_purge(p_story_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  if p_story_ids is null or array_length(p_story_ids, 1) is null then
    return 0;
  end if;

  -- Bir dosya adı birden çok hikâyede kullanılamaz (buildKey rastgele taşır),
  -- yine de aynı önek için tek satır garanti altına alınır.
  insert into public.media_purge_queue (user_id, scope, prefix, phase)
  select distinct on (substring(m.url from '/media/(.+)$'))
    s.user_id,
    'r2-stories',
    substring(m.url from '/media/(.+)$'),
    'personal'
  from public.story_media m
  join public.stories s on s.id = m.story_id
  where m.story_id = any (p_story_ids)
    and substring(m.url from '/media/(.+)$') like 'stories/%'
  on conflict (prefix) do update
    set status = 'queued',
        phase = 'personal',
        next_attempt_at = least(public.media_purge_queue.next_attempt_at, now());

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.story_queue_purge(uuid[]) from public, anon;
grant execute on function public.story_queue_purge(uuid[]) to service_role;

-- Görünürlük çekirdeği: aktif hesap, blok yok, gizli hesap yok.
-- Kısıtlı hesap yalnızca arkadaşlarının hikâyelerini görür.
create or replace function public.story_visible_to(p_author uuid, p_viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    case
      when p_author is null or p_viewer is null then false
      when p_author = p_viewer then true
      when public.feed_blocked(p_viewer, p_author) then false
      when not exists (
        select 1
        from public.profiles pr
        join public.profiles_private pp on pp.user_id = pr.id
        where pr.id = p_author and pp.status = 'active'
      ) then false
      when public.account_is_hidden(p_author) then false
      -- Kısıtlı izleyici yalnızca arkadaşlarının hikâyelerini görür.
      when public.feed_is_restricted(p_viewer)
        and not public.story_are_friends(p_viewer, p_author) then false
      else true
    end,
    false
  );
$$;

revoke all on function public.story_visible_to(uuid, uuid) from public, anon;
grant execute on function public.story_visible_to(uuid, uuid) to service_role;

-- Hikâyenin payload'ı. Sahibi `under_review` satırını da görür; başkası görmez.
create or replace function public.story_json(p_story_id uuid, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', s.id,
    'user_id', s.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', s.caption,
    'status', s.status,
    'created_at', s.created_at,
    'expires_at', s.expires_at,
    'country_code', s.country_code,
    'location_label', s.location_label,
    'location_lat', s.location_lat,
    'location_lng', s.location_lng,
    'is_owner', s.user_id = p_viewer,
    'like_count', (select count(*) from public.story_likes l where l.story_id = s.id),
    'reply_count', (select count(*) from public.story_replies r where r.story_id = s.id),
    'view_count', (select count(*) from public.story_views v where v.story_id = s.id),
    'viewed_by_me', exists (
      select 1 from public.story_views v
      where v.story_id = s.id and v.viewer_id = p_viewer
    ),
    'liked_by_me', exists (
      select 1 from public.story_likes l
      where l.story_id = s.id and l.user_id = p_viewer
    ),
    'media', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'kind', m.kind,
          'url', m.url,
          'thumb_url', m.thumb_url,
          'width', m.width,
          'height', m.height,
          'duration_ms', m.duration_ms,
          'position', m.position,
          'overlays', m.overlays
        )
        order by m.position
      )
      from public.story_media m
      where m.story_id = s.id
    ), '[]'::jsonb)
  )
  from public.stories s
  join public.profiles pr on pr.id = s.user_id
  where s.id = p_story_id
    and s.status <> 'deleted'
    and (
      s.user_id = p_viewer
      or (
        s.status = 'visible'
        and s.expires_at > now()
        and public.story_visible_to(s.user_id, p_viewer)
      )
    );
$$;

revoke all on function public.story_json(uuid, uuid) from public, anon;
grant execute on function public.story_json(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 6) Okuma RPC'leri
-- ---------------------------------------------------------------------------

-- Şerit: aktif yazarlar, halka durumu ve önizleme. Tek istekte döner.
-- Sıralama: okunmamışlar en yeni etkinliğe göre önce, okunanlar en sonda.
create or replace function public.story_tray()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.story_settings;
begin
  select * into v_settings from public.story_settings where id = 1;
  if v_settings.id is null or not v_settings.enabled then
    return jsonb_build_object('enabled', false, 'items', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'enabled', true,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', t.user_id,
          'username', t.username,
          'avatar_url', t.avatar_url,
          'story_count', t.story_count,
          'segment_count', t.segment_count,
          'unread_count', t.unread_count,
          'viewed_by_me', t.unread_count = 0,
          'latest_story_id', t.latest_story_id,
          'first_story_id', t.first_story_id,
          'preview_thumb_url', t.preview_thumb_url,
          'preview_kind', t.preview_kind,
          'latest_at', t.latest_at,
          'total_ms', t.total_ms
        )
        order by (t.unread_count > 0) desc, t.latest_at desc, t.user_id
      )
      from (
        select
          s.user_id,
          pr.username,
          pr.avatar_url,
          count(*)::int as story_count,
          sum(sm.segments)::int as segment_count,
          count(*) filter (
            where not exists (
              select 1 from public.story_views v
              where v.story_id = s.id and v.viewer_id = v_uid
            )
          )::int as unread_count,
          (array_agg(s.id order by s.created_at desc, s.id desc))[1] as latest_story_id,
          (array_agg(s.id order by s.created_at asc, s.id asc))[1] as first_story_id,
          (array_agg(sm.thumb order by s.created_at desc, s.id desc))[1] as preview_thumb_url,
          (array_agg(sm.kind order by s.created_at desc, s.id desc))[1] as preview_kind,
          max(s.created_at) as latest_at,
          sum(sm.ms)::bigint as total_ms
        from public.stories s
        join public.profiles pr on pr.id = s.user_id
        cross join lateral (
          select
            count(*)::int as segments,
            coalesce(sum(
              case when m.kind = 'video'
                then coalesce(m.duration_ms, v_settings.image_ms)
                else v_settings.image_ms
              end
            ), 0)::bigint as ms,
            (array_agg(m.thumb_url order by m.position asc))[1] as thumb,
            (array_agg(m.kind::text order by m.position asc))[1] as kind
          from public.story_media m
          where m.story_id = s.id
        ) sm
        where s.status = 'visible'
          and s.expires_at > now()
          and (
            s.user_id = v_uid
            or public.story_visible_to(s.user_id, v_uid)
          )
        group by s.user_id, pr.username, pr.avatar_url
        order by max(s.created_at) desc
        limit 60
      ) t
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.story_tray() from public, anon;
grant execute on function public.story_tray() to authenticated, service_role;

-- Bir yazarın aktif hikâyeleri (izleme kuyruğu), eskiden yeniye.
create or replace function public.story_list_for_user(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_items jsonb;
begin
  if p_user_id is null then
    return jsonb_build_object('items', '[]'::jsonb);
  end if;
  if p_user_id <> v_uid and not public.story_visible_to(p_user_id, v_uid) then
    return jsonb_build_object('items', '[]'::jsonb);
  end if;

  select coalesce((
    select jsonb_agg(
      public.story_json(s.id, v_uid)
      order by s.created_at asc, s.id asc
    )
    from public.stories s
    where s.user_id = p_user_id
      and s.expires_at > now()
      and (
        s.status = 'visible'
        or (s.user_id = v_uid and s.status = 'under_review')
      )
  ), '[]'::jsonb)
  into v_items;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.story_list_for_user(uuid) from public, anon;
grant execute on function public.story_list_for_user(uuid) to authenticated, service_role;

-- Tek hikâye.
create or replace function public.story_get(p_story_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_story jsonb;
begin
  v_story := public.story_json(p_story_id, v_uid);
  if v_story is null then
    raise exception 'story_not_found';
  end if;
  return v_story;
end;
$$;

revoke all on function public.story_get(uuid) from public, anon;
grant execute on function public.story_get(uuid) to authenticated, service_role;

-- Uygulama içi ayarlar (süre limitleri, link/konum açık mı).
create or replace function public.story_client_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'enabled', enabled,
    'max_segments', max_segments,
    'image_ms', image_ms,
    'max_video_seconds', max_video_seconds,
    'max_image_bytes', max_image_bytes,
    'max_video_bytes', max_video_bytes,
    'daily_limit', daily_limit,
    'link_allowed', link_allowed,
    'location_allowed', location_allowed,
    'ttl_hours', ttl_hours
  )
  from public.story_settings
  where id = 1;
$$;

revoke all on function public.story_client_settings() from public, anon;
grant execute on function public.story_client_settings() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7) Yazma RPC'leri
-- ---------------------------------------------------------------------------

create or replace function public.story_create(
  p_media jsonb,
  p_caption text default null,
  p_country_code text default null,
  p_location jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.story_settings;
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_country text := upper(btrim(coalesce(p_country_code, '')));
  v_item jsonb;
  v_kind text;
  v_url text;
  v_thumb text;
  v_size bigint;
  v_duration integer;
  v_position integer := 0;
  v_videos integer := 0;
  v_status public.story_status := 'visible';
  v_story_id uuid;
  v_today integer;
  v_lat double precision;
  v_lng double precision;
  v_label text := nullif(btrim(coalesce(p_location ->> 'label', '')), '');
  v_audience uuid[];
  v_author_name text;
begin
  select * into v_settings from public.story_settings where id = 1;
  if v_settings.id is null or not v_settings.enabled then
    raise exception 'story_disabled';
  end if;

  if v_country = '' then
    v_country := null;
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country';
  end if;
  if p_media is null or jsonb_typeof(p_media) <> 'array' then
    raise exception 'invalid_media';
  end if;
  if jsonb_array_length(p_media) = 0 then
    raise exception 'media_required';
  end if;
  if jsonb_array_length(p_media) > v_settings.max_segments then
    raise exception 'too_many_media';
  end if;
  if v_caption is not null and char_length(v_caption) > 2200 then
    raise exception 'caption_too_long';
  end if;

  -- Hikâyeye özgü günlük kota (feed kotasından bağımsız).
  select count(*) into v_today
  from public.stories
  where user_id = v_uid
    and created_at > now() - interval '24 hours'
    and status <> 'deleted';
  if v_today >= v_settings.daily_limit then
    raise exception 'story_daily_limit_reached';
  end if;

  -- Konum: rozet olarak katmanlarda da taşınabilir; burada hikâyenin kendi
  -- meta alanına yazılır (izleyenler ekranında "Konum" satırı olarak gösterilir).
  if p_location is not null and jsonb_typeof(p_location) = 'object' then
    if not v_settings.location_allowed then
      raise exception 'location_disabled';
    end if;
    begin
      v_lat := nullif(p_location ->> 'lat', '')::double precision;
      v_lng := nullif(p_location ->> 'lng', '')::double precision;
    exception when others then
      raise exception 'invalid_location';
    end;
    if v_lat is not null and (v_lat < -90 or v_lat > 90) then
      raise exception 'invalid_location';
    end if;
    if v_lng is not null and (v_lng < -180 or v_lng > 180) then
      raise exception 'invalid_location';
    end if;
    v_label := left(coalesce(v_label, ''), 96);
  end if;

  for v_item in select * from jsonb_array_elements(p_media)
  loop
    begin
      v_kind := v_item ->> 'kind';
      v_url := v_item ->> 'url';
      v_thumb := nullif(v_item ->> 'thumb_url', '');
      v_size := nullif(v_item ->> 'size_bytes', '')::bigint;
      v_duration := nullif(v_item ->> 'duration_ms', '')::integer;
    exception when others then
      raise exception 'invalid_media';
    end;

    if v_kind is null or v_kind not in ('photo', 'video') then
      raise exception 'invalid_media';
    end if;
    if v_url is null or not public.story_media_owned(v_url, v_uid) then
      raise exception 'media_not_owned';
    end if;
    if v_thumb is not null and not public.story_media_owned(v_thumb, v_uid) then
      raise exception 'media_not_owned';
    end if;

    if v_kind = 'photo' then
      if v_size is not null and v_size > v_settings.max_image_bytes then
        raise exception 'image_too_large';
      end if;
    else
      v_videos := v_videos + 1;
      if v_size is not null and v_size > v_settings.max_video_bytes then
        raise exception 'video_too_large';
      end if;
      if v_duration is null then
        raise exception 'video_duration_required';
      end if;
      if v_duration > v_settings.max_video_seconds * 1000 then
        raise exception 'video_too_long';
      end if;
    end if;

    if jsonb_typeof(coalesce(v_item -> 'overlays', '[]'::jsonb)) <> 'array' then
      raise exception 'invalid_overlays';
    end if;
    if not v_settings.link_allowed
       and exists (
         select 1 from jsonb_array_elements(v_item -> 'overlays') as o
         where o.value ->> 't' = 'link'
       ) then
      raise exception 'link_disabled';
    end if;
    if not v_settings.location_allowed
       and exists (
         select 1 from jsonb_array_elements(v_item -> 'overlays') as o
         where o.value ->> 't' = 'location'
       ) then
      raise exception 'location_disabled';
    end if;

    v_position := v_position + 1;
  end loop;

  -- Metin ön filtresi: feed ile aynı sözlük, aynı davranış.
  if v_caption is not null and public.feed_text_flag(v_caption) then
    v_status := 'under_review';
  end if;

  insert into public.stories (
    user_id, caption, status, country_code,
    location_label, location_lat, location_lng,
    created_at, expires_at
  )
  values (
    v_uid, v_caption, v_status, v_country,
    nullif(v_label, ''), v_lat, v_lng,
    now(), now() + make_interval(hours => v_settings.ttl_hours)
  )
  returning id into v_story_id;

  v_position := 0;
  for v_item in select * from jsonb_array_elements(p_media)
  loop
    insert into public.story_media (
      story_id, position, kind, url, thumb_url,
      width, height, duration_ms, size_bytes, overlays
    )
    values (
      v_story_id,
      v_position,
      (v_item ->> 'kind')::public.story_media_kind,
      v_item ->> 'url',
      nullif(v_item ->> 'thumb_url', ''),
      nullif(v_item ->> 'width', '')::integer,
      nullif(v_item ->> 'height', '')::integer,
      nullif(v_item ->> 'duration_ms', '')::integer,
      nullif(v_item ->> 'size_bytes', '')::bigint,
      public.story_validate_overlays(v_item -> 'overlays')
    );
    v_position := v_position + 1;
  end loop;

  -- Yeni hikâye bildirimi: yalnızca arkadaşlara, yalnızca hikâyeyi
  -- görebileceklere ve yalnızca tercihi açık olanlara. 500 alıcıyla sınırlı
  -- tutulur; şerit halkası zaten canlı olduğundan bildirim bir kolaylıktır,
  -- tek gerçek değildir. Alıcı kümesi tek seferde çözülür ki merkez bildirimi
  -- ile push aynı kişilere gitsin.
  if v_status = 'visible' then
    select array_agg(f.user_id) into v_audience
    from (
      select case
        when fs.requester_id = v_uid then fs.addressee_id
        else fs.requester_id
      end as user_id
      from public.friendships fs
      where fs.status = 'accepted'
        and (fs.requester_id = v_uid or fs.addressee_id = v_uid)
      limit 500
    ) f
    where public.story_visible_to(v_uid, f.user_id)
      and public.notifications_enabled(f.user_id, 'new_story');

    if v_audience is not null then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
      )
      select
        a.user_id,
        'new_story',
        v_uid,
        'story',
        v_story_id,
        left('new_story:' || v_story_id::text, 120),
        coalesce(
          (select m.thumb_url from public.story_media m
            where m.story_id = v_story_id order by m.position limit 1),
          (select pr.avatar_url from public.profiles pr where pr.id = v_uid)
        ),
        jsonb_build_object('story_id', v_story_id, 'author_id', v_uid)
      from unnest(v_audience) as a(user_id)
      on conflict do nothing;

      -- Push: yalnızca etkin cihazı olan alıcılara, alıcının kendi dilinde.
      select prs.username into v_author_name from public.profiles prs where prs.id = v_uid;

      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      select
        a.user_id,
        'new_story',
        'new_story:' || v_story_id::text || ':' || a.user_id::text,
        jsonb_build_object(
          'title', case when ppb.language = 'tr' then 'Yeni hikâye' else 'New story' end,
          'body', case
            when ppb.language = 'tr' then
              '@' || coalesce(v_author_name, 'Bir arkadaşın') || ' yeni bir hikâye paylaştı.'
            else
              '@' || coalesce(v_author_name, 'A friend') || ' shared a new story.'
          end,
          'data', jsonb_build_object(
            'deep_link', '/story/' || v_story_id::text || '?author=' || v_uid::text,
            'type', 'new_story',
            'story_id', v_story_id::text
          )
        )
      from unnest(v_audience) as a(user_id)
      join public.profiles_private ppb on ppb.user_id = a.user_id
      where exists (
        select 1 from public.push_devices d
        where d.user_id = a.user_id and not d.disabled
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    'id', v_story_id,
    'status', v_status,
    'expires_at', (select expires_at from public.stories where id = v_story_id)
  );
end;
$$;

revoke all on function public.story_create(jsonb, text, text, jsonb) from public, anon;
grant execute on function public.story_create(jsonb, text, text, jsonb) to authenticated, service_role;

-- İzlenmeyi tek tek değil, toplu yazıyoruz (yazma amplifikasyonu olmaması için).
create or replace function public.story_record_views(p_story_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_id uuid;
  v_written integer := 0;
begin
  if p_story_ids is null or array_length(p_story_ids, 1) is null then
    return jsonb_build_object('written', 0);
  end if;

  for v_id in
    select distinct s.sid
    from unnest(p_story_ids[1:40]) as s(sid)
  loop
    -- Yalnızca görünebilir ve kendi olmayan hikâyeler sayılır.
    if not exists (
      select 1 from public.stories s
      where s.id = v_id
        and s.status = 'visible'
        and s.expires_at > now()
        and s.user_id <> v_uid
        and public.story_visible_to(s.user_id, v_uid)
    ) then
      continue;
    end if;

    insert into public.story_views (story_id, viewer_id)
    values (v_id, v_uid)
    on conflict (story_id, viewer_id)
    do update set
      last_viewed_at = now(),
      view_count = public.story_views.view_count + 1;
    v_written := v_written + 1;
  end loop;

  return jsonb_build_object('written', v_written);
end;
$$;

revoke all on function public.story_record_views(uuid[]) from public, anon;
grant execute on function public.story_record_views(uuid[]) to authenticated, service_role;

create or replace function public.story_like(p_story_id uuid, p_like boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_story public.stories;
  v_count integer;
  v_actor_name text;
  v_lang text;
  v_title text;
  v_body text;
begin
  select * into v_story from public.stories where id = p_story_id;
  if not found or v_story.status = 'deleted' or v_story.expires_at <= now() then
    raise exception 'story_not_found';
  end if;
  if v_story.user_id <> v_uid
     and (v_story.status <> 'visible' or not public.story_visible_to(v_story.user_id, v_uid)) then
    raise exception 'story_not_found';
  end if;

  if coalesce(p_like, true) then
    insert into public.story_likes (story_id, user_id)
    values (p_story_id, v_uid)
    on conflict (story_id, user_id) do nothing;

    -- Sahibine bildirim (kendi hikâyesini beğenirse yazılmaz). Aşağıdaki
    -- kısmi unique indeks tekrarını engeller.
    if v_story.user_id <> v_uid
       and public.notifications_enabled(v_story.user_id, 'story_like') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
      )
      select
        v_story.user_id,
        'story_like',
        v_uid,
        'story',
        p_story_id,
        left('story_like:' || p_story_id::text || ':' || v_uid::text, 120),
        (
          select m.thumb_url
          from public.story_media m
          where m.story_id = p_story_id
          order by m.position
          limit 1
        ),
        jsonb_build_object('story_id', p_story_id, 'author_id', v_story.user_id)
      on conflict do nothing;

      -- Push: aynı kişiye, yalnızca etkin cihazı varsa. dedupe_key beğeni
      -- başına tek bildirim üretir; geri al-yeniden beğen spam'i de engellenir.
      if exists (
        select 1 from public.push_devices d
        where d.user_id = v_story.user_id and not d.disabled
      ) then
        select pr.username into v_actor_name from public.profiles pr where pr.id = v_uid;
        select pp.language into v_lang from public.profiles_private pp where pp.user_id = v_story.user_id;

        v_title := case when v_lang = 'tr' then 'Hikâyene beğeni' else 'Story like' end;
        v_body := case
          when v_lang = 'tr' then
            '@' || coalesce(v_actor_name, 'Bir kullanıcı') || ' hikâyeni beğendi.'
          else
            '@' || coalesce(v_actor_name, 'Someone') || ' liked your story.'
        end;

        insert into public.push_queue (user_id, kind, dedupe_key, payload)
        values (
          v_story.user_id,
          'story_like',
          'story_like:' || p_story_id::text || ':' || v_uid::text,
          jsonb_build_object(
            'title', v_title,
            'body', v_body,
            'data', jsonb_build_object(
              'deep_link', '/story/' || p_story_id::text || '?author=' || v_story.user_id::text,
              'type', 'story_like',
              'story_id', p_story_id::text
            )
          )
        )
        on conflict (dedupe_key) do nothing;
      end if;
    end if;
  else
    delete from public.story_likes
    where story_id = p_story_id and user_id = v_uid;
    delete from public.notifications
    where user_id = v_story.user_id
      and kind = 'story_like'
      and entity_id = p_story_id
      and actor_id = v_uid;
  end if;

  select count(*) into v_count from public.story_likes where story_id = p_story_id;
  return jsonb_build_object('like_count', v_count, 'liked_by_me', coalesce(p_like, true));
end;
$$;

revoke all on function public.story_like(uuid, boolean) from public, anon;
grant execute on function public.story_like(uuid, boolean) to authenticated, service_role;

-- Yanıt: satırı yazar, DM sohbetini çözer ve sahibine bildirim düşürür.
-- Mesajın kendisi mevcut sohbet gönderim hattıyla yazılır (burada kopyalanmaz),
-- böylece okundu bilgisi, sayaçlar ve push tek yerden yönetilmeye devam eder.
create or replace function public.story_reply(p_story_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_story public.stories;
  v_reply public.story_replies;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_conversation uuid;
  v_lang text;
  v_actor_name text;
  v_push_title text;
  v_push_body text;
begin
  if v_body is null then
    raise exception 'reply_empty';
  end if;
  if char_length(v_body) > 1000 then
    raise exception 'reply_too_long';
  end if;

  select * into v_story from public.stories where id = p_story_id;
  if not found or v_story.status = 'deleted' or v_story.expires_at <= now() then
    raise exception 'story_not_found';
  end if;
  if v_story.user_id = v_uid then
    raise exception 'cannot_reply_self';
  end if;
  if v_story.status <> 'visible' or not public.story_visible_to(v_story.user_id, v_uid) then
    raise exception 'story_not_found';
  end if;

  -- Sohbeti mevcut yardımcıyla çöz; engellilik gibi nedenlerle açılamazsa
  -- yanıt yine de kaydedilir, yalnızca sohbet köprüsü boş kalır.
  begin
    v_conversation := (public.start_direct_conversation(v_story.user_id) ->> 'conversation_id')::uuid;
  exception when others then
    v_conversation := null;
  end;

  insert into public.story_replies (story_id, user_id, conversation_id, body)
  values (p_story_id, v_uid, v_conversation, left(v_body, 1000))
  on conflict (story_id, user_id)
  do update set
    body = excluded.body,
    conversation_id = coalesce(excluded.conversation_id, public.story_replies.conversation_id)
  returning * into v_reply;

  if public.notifications_enabled(v_story.user_id, 'story_reply') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    select
      v_story.user_id,
      'story_reply',
      v_uid,
      'story',
      p_story_id,
      left('story_reply:' || p_story_id::text || ':' || v_uid::text, 120),
      (
        select m.thumb_url
        from public.story_media m
        where m.story_id = p_story_id
        order by m.position
        limit 1
      ),
      jsonb_build_object(
        'story_id', p_story_id,
        'author_id', v_story.user_id,
        'conversation_id', v_conversation,
        'body', left(v_body, 160)
      )
    on conflict do nothing;
  end if;

  -- Yanıt DM'ye düştüyse mesaj hattının kendi push bildirimi vardır; ikinci
  -- push spam olmaması için yalnızca köprü kurulamadığında yazılır.
  if v_conversation is null
     and public.notifications_enabled(v_story.user_id, 'story_reply')
     and exists (
       select 1 from public.push_devices d
       where d.user_id = v_story.user_id and not d.disabled
     ) then
    select pr.username into v_actor_name from public.profiles pr where pr.id = v_uid;
    select pp.language into v_lang from public.profiles_private pp where pp.user_id = v_story.user_id;

    v_push_title := case when v_lang = 'tr' then 'Hikâyene yanıt' else 'Story reply' end;
    v_push_body := case
      when v_lang = 'tr' then
        '@' || coalesce(v_actor_name, 'Bir kullanıcı') || ' hikâyene yanıt verdi: ' || left(v_body, 90)
      else
        '@' || coalesce(v_actor_name, 'Someone') || ' replied to your story: ' || left(v_body, 90)
    end;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_story.user_id,
      'story_reply',
      'story_reply:' || v_reply.id::text,
      jsonb_build_object(
        'title', v_push_title,
        'body', v_push_body,
        'data', jsonb_build_object(
          'deep_link', '/story/' || p_story_id::text || '?author=' || v_story.user_id::text,
          'type', 'story_reply',
          'story_id', p_story_id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return jsonb_build_object(
    'id', v_reply.id,
    'conversation_id', v_reply.conversation_id,
    'created_at', v_reply.created_at
  );
end;
$$;

revoke all on function public.story_reply(uuid, text) from public, anon;
grant execute on function public.story_reply(uuid, text) to authenticated, service_role;

-- "Kim, ne zaman izledi" — yalnızca hikâyenin sahibi görür.
create or replace function public.story_viewers(
  p_story_id uuid,
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
  v_items jsonb;
  v_next jsonb;
begin
  if not exists (
    select 1 from public.stories where id = p_story_id and user_id = v_uid
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select v.last_viewed_at, v.viewer_id, v.view_count
    from public.story_views v
    where v.story_id = p_story_id
      and (p_cursor is null or (v.last_viewed_at, v.viewer_id) < (p_cursor, p_cursor_id))
    order by v.last_viewed_at desc, v.viewer_id desc
    limit v_limit + 1
  ),
  page as (
    select last_viewed_at, viewer_id, view_count from candidates
    order by last_viewed_at desc, viewer_id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', p.viewer_id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'viewed_at', p.last_viewed_at,
          'view_count', p.view_count
        )
        order by p.last_viewed_at desc, p.viewer_id desc
      )
      from page p
      join public.profiles pr on pr.id = p.viewer_id
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('last_viewed_at', q.last_viewed_at, 'viewer_id', q.viewer_id)
          from page q
          order by q.last_viewed_at asc, q.viewer_id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$$;

revoke all on function public.story_viewers(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.story_viewers(uuid, timestamptz, uuid, integer) to authenticated, service_role;

-- Yanıt verenler — yalnızca sahip.
create or replace function public.story_repliers(p_story_id uuid, p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
begin
  if not exists (
    select 1 from public.stories where id = p_story_id and user_id = v_uid
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', r.user_id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'body', r.body,
          'conversation_id', r.conversation_id,
          'created_at', r.created_at
        )
        order by r.created_at desc, r.id desc
      )
      from (
        select rr.* from public.story_replies rr
        where rr.story_id = p_story_id
        order by rr.created_at desc, rr.id desc
        limit v_limit
      ) r
      join public.profiles pr on pr.id = r.user_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.story_repliers(uuid, integer) from public, anon;
grant execute on function public.story_repliers(uuid, integer) to authenticated, service_role;

-- Sahibi siler: satır hemen kaybolur, medya nesneleri lifecycle ile düşer.
create or replace function public.story_delete(p_story_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
begin
  if not exists (
    select 1 from public.stories where id = p_story_id and user_id = v_uid
  ) then
    raise exception 'story_not_found';
  end if;

  update public.stories
     set status = 'deleted',
         expires_at = least(expires_at, now())
   where id = p_story_id
     and user_id = v_uid;

  perform public.story_queue_purge(array[p_story_id]);

  return jsonb_build_object('id', p_story_id, 'status', 'deleted');
end;
$$;

revoke all on function public.story_delete(uuid) from public, anon;
grant execute on function public.story_delete(uuid) to authenticated, service_role;

-- Şikâyet: mevcut `reports` + `content_type` sözleşmesi genişletilir (8. bölüm).
create or replace function public.story_report(
  p_story_id uuid,
  p_reason public.report_reason,
  p_details text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_story public.stories;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_report_id uuid;
  v_severe boolean := p_reason::text in (
    'child_safety', 'non_consensual', 'sexual_content', 'threats', 'minor_suspicion'
  );
begin
  select * into v_story from public.stories where id = p_story_id;
  if not found or v_story.status = 'deleted' then
    raise exception 'content_not_found';
  end if;
  if v_story.user_id = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if public.feed_blocked(v_uid, v_story.user_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id
  )
  values (
    v_uid, v_story.user_id, p_reason, v_details, 'story', p_story_id
  )
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  update public.stories
     set report_count = report_count + 1,
         status = case
           when v_severe and status = 'visible' then 'under_review'::public.story_status
           else status
         end
   where id = p_story_id;

  return jsonb_build_object('status', 'open');
end;
$$;

revoke all on function public.story_report(uuid, public.report_reason, text) from public, anon;
grant execute on function public.story_report(uuid, public.report_reason, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8) Bildirim türleri, şikâyet türü ve tercih eşlemesi
-- ---------------------------------------------------------------------------

alter table public.notifications
  drop constraint if exists notifications_kind_check;

alter table public.notifications
  add constraint notifications_kind_check check (kind in (
    'like', 'comment', 'friend_request', 'friend_accept',
    'message', 'missed_call', 'task', 'finance', 'system',
    'profile_view', 'gift', 'private_photo_sale',
    'story_like', 'story_reply', 'new_story'
  ));

-- Tekrar eden beğeni/yanıt tek satırda birleşsin (mevcut like/message deseni).
create unique index if not exists notifications_story_like_uidx
  on public.notifications (user_id, entity_id, actor_id)
  where kind = 'story_like' and entity_id is not null and actor_id is not null;

create unique index if not exists notifications_story_reply_uidx
  on public.notifications (user_id, entity_id, actor_id)
  where kind = 'story_reply' and entity_id is not null and actor_id is not null;

alter table public.push_preferences
  add column if not exists stories boolean not null default true;

-- Hikâye türleri tercih haritasına girer. Gövde, canlı şemadaki eşlemenin
-- aynısıdır: gelen arama `calls`, özel fotoğraf satışı `private_photo_sales`,
-- hediye `gifts`, haftalık servet `weekly_wealth`, yeniden etkileşim
-- `announcements` sütununa bağlıdır; yalnızca üç hikâye türü eklenmiştir.
create or replace function public.notifications_enabled(p_uid uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select case p_kind
      when 'like' then likes
      when 'comment' then comments
      when 'friend_request' then friend_requests
      when 'friend_accept' then friend_requests
      when 'message' then messages
      when 'missed_call' then calls
      when 'incoming_call' then calls
      when 'profile_view' then profile_views
      when 'task' then tasks
      when 'finance' then finance
      when 'private_photo_sale' then private_photo_sales
      when 'gift' then gifts
      when 'weekly_wealth' then weekly_wealth
      when 'story_like' then stories
      when 'story_reply' then stories
      when 'new_story' then stories
      when 'system' then announcements
      when 'reengagement' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$$;

revoke all on function public.notifications_enabled(uuid, text) from public, anon;
grant execute on function public.notifications_enabled(uuid, text) to authenticated, service_role;

-- Tercih demeti sabit anahtar listesi döndürdüğü için `stories` sütunu eklenmekle
-- görünmez olur; okuma ve yazma fonksiyonları aynı davranışla yeniden tanımlanır.
-- Listede olmayan hiçbir anahtar kabul edilmez, eski ayarların anlamı değişmez.
create or replace function public.get_notification_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'likes', coalesce(pp.likes, true),
    'comments', coalesce(pp.comments, true),
    'friend_requests', coalesce(pp.friend_requests, true),
    'profile_views', coalesce(pp.profile_views, true),
    'messages', coalesce(pp.messages, true),
    'calls', coalesce(pp.calls, true),
    'tasks', coalesce(pp.tasks, true),
    'finance', coalesce(pp.finance, true),
    'private_photo_sales', coalesce(pp.private_photo_sales, true),
    'gifts', coalesce(pp.gifts, true),
    'weekly_wealth', coalesce(pp.weekly_wealth, true),
    'announcements', coalesce(pp.announcements, true),
    'stories', coalesce(pp.stories, true)
  )
  from (select 1) one
  left join public.push_preferences pp
    on pp.user_id = (select auth.uid());
$$;

revoke all on function public.get_notification_settings() from public, anon;
grant execute on function public.get_notification_settings() to authenticated, service_role;

create or replace function public.set_notification_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch' using errcode = '22023';
  end if;

  insert into public.push_preferences (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  update public.push_preferences
  set
    likes = coalesce(case when jsonb_typeof(p_patch -> 'likes') = 'boolean'
      then (p_patch ->> 'likes')::boolean end, likes),
    comments = coalesce(case when jsonb_typeof(p_patch -> 'comments') = 'boolean'
      then (p_patch ->> 'comments')::boolean end, comments),
    friend_requests = coalesce(case when jsonb_typeof(p_patch -> 'friend_requests') = 'boolean'
      then (p_patch ->> 'friend_requests')::boolean end, friend_requests),
    profile_views = coalesce(case when jsonb_typeof(p_patch -> 'profile_views') = 'boolean'
      then (p_patch ->> 'profile_views')::boolean end, profile_views),
    messages = coalesce(case when jsonb_typeof(p_patch -> 'messages') = 'boolean'
      then (p_patch ->> 'messages')::boolean end, messages),
    calls = coalesce(case when jsonb_typeof(p_patch -> 'calls') = 'boolean'
      then (p_patch ->> 'calls')::boolean end, calls),
    tasks = coalesce(case when jsonb_typeof(p_patch -> 'tasks') = 'boolean'
      then (p_patch ->> 'tasks')::boolean end, tasks),
    finance = coalesce(case when jsonb_typeof(p_patch -> 'finance') = 'boolean'
      then (p_patch ->> 'finance')::boolean end, finance),
    private_photo_sales = coalesce(case when jsonb_typeof(p_patch -> 'private_photo_sales') = 'boolean'
      then (p_patch ->> 'private_photo_sales')::boolean end, private_photo_sales),
    gifts = coalesce(case when jsonb_typeof(p_patch -> 'gifts') = 'boolean'
      then (p_patch ->> 'gifts')::boolean end, gifts),
    weekly_wealth = coalesce(case when jsonb_typeof(p_patch -> 'weekly_wealth') = 'boolean'
      then (p_patch ->> 'weekly_wealth')::boolean end, weekly_wealth),
    announcements = coalesce(case when jsonb_typeof(p_patch -> 'announcements') = 'boolean'
      then (p_patch ->> 'announcements')::boolean end, announcements),
    stories = coalesce(case when jsonb_typeof(p_patch -> 'stories') = 'boolean'
      then (p_patch ->> 'stories')::boolean end, stories),
    updated_at = now()
  where user_id = v_uid;

  return public.get_notification_settings();
end;
$$;

revoke all on function public.set_notification_settings(jsonb) from public, anon;
grant execute on function public.set_notification_settings(jsonb) to authenticated, service_role;

-- Şikâyet kuyruğu 'story' varlığını tanıyabilsin (mevcut satırlar etkilenmez).
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.reports'::regclass and conname = 'reports_content_type_check'
      and pg_get_constraintdef(oid) not like '%story%'
  ) then
    alter table public.reports drop constraint reports_content_type_check;
    alter table public.reports add constraint reports_content_type_check
      check (content_type is null or content_type in
             ('feed_post', 'feed_comment', 'private_photo', 'room_message', 'room_member', 'story'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 9) Yönetim (admin)
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values
  ('story.view', 'Hikâyeleri görüntüleme'),
  ('story.manage', 'Hikâye kaldırma ve hikâye ayarlarını düzenleme')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'story.view'),
  ('super_admin', 'story.manage'),
  ('admin', 'story.view'),
  ('admin', 'story.manage')
on conflict (role, permission) do nothing;

create or replace function public.admin_list_stories(
  p_status text default null,
  p_search text default null,
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
  v_items jsonb;
  v_next jsonb;
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  perform public.admin_require('story.view');

  if p_status is not null
     and p_status not in ('visible', 'under_review', 'removed', 'deleted', 'expired') then
    raise exception 'invalid_status';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select s.id, s.created_at
    from public.stories s
    join public.profiles pr on pr.id = s.user_id
    where (p_status is null
           or (p_status = 'expired' and s.expires_at <= now() and s.status = 'visible')
           or (p_status <> 'expired' and s.status::text = p_status))
      and (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or coalesce(s.caption, '') ilike '%' || v_search || '%')
      and (p_cursor is null or (s.created_at, s.id) < (p_cursor, p_cursor_id))
    order by s.created_at desc, s.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'user_id', s.user_id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'caption', s.caption,
          'status', s.status,
          'review_safe', s.review_safe,
          'report_count', s.report_count,
          'created_at', s.created_at,
          'expires_at', s.expires_at,
          'expired', s.expires_at <= now(),
          'removed_at', s.removed_at,
          'removal_reason', s.removal_reason,
          'country_code', s.country_code,
          'location_label', s.location_label,
          'like_count', (select count(*) from public.story_likes l where l.story_id = s.id),
          'reply_count', (select count(*) from public.story_replies r where r.story_id = s.id),
          'view_count', (select count(*) from public.story_views v where v.story_id = s.id),
          'media_count', (select count(*) from public.story_media m where m.story_id = s.id),
          'media', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'kind', m.kind,
                'url', m.url,
                'thumb_url', m.thumb_url,
                'duration_ms', m.duration_ms
              )
              order by m.position
            )
            from public.story_media m where m.story_id = s.id
          ), '[]'::jsonb)
        )
        order by s.created_at desc, s.id desc
      )
      from page
      join public.stories s on s.id = page.id
      join public.profiles pr on pr.id = s.user_id
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$$;

revoke all on function public.admin_list_stories(text, text, timestamptz, uuid, integer) from public, anon;
grant execute on function public.admin_list_stories(text, text, timestamptz, uuid, integer) to authenticated;

create or replace function public.admin_remove_story(p_story_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
begin
  perform public.admin_require('story.manage');

  select jsonb_build_object('status', status, 'user_id', user_id)
    into v_before
  from public.stories where id = p_story_id;

  if v_before is null then
    raise exception 'story_not_found';
  end if;

  update public.stories
     set status = 'removed',
         removed_at = now(),
         removal_reason = left(nullif(btrim(coalesce(p_reason, '')), ''), 400),
         expires_at = least(expires_at, now())
   where id = p_story_id;

  perform public.story_queue_purge(array[p_story_id]);

  perform public.admin_log(
    'story.remove', 'story', p_story_id::text, v_before,
    jsonb_build_object('status', 'removed'), p_reason
  );

  return jsonb_build_object('id', p_story_id, 'status', 'removed');
end;
$$;

revoke all on function public.admin_remove_story(uuid, text) from public, anon;
grant execute on function public.admin_remove_story(uuid, text) to authenticated;

create or replace function public.admin_update_story_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('story.manage');
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch';
  end if;

  update public.story_settings set
    enabled = coalesce((p_patch ->> 'enabled')::boolean, enabled),
    max_segments = coalesce((p_patch ->> 'max_segments')::smallint, max_segments),
    image_ms = coalesce((p_patch ->> 'image_ms')::integer, image_ms),
    max_video_seconds = coalesce((p_patch ->> 'max_video_seconds')::integer, max_video_seconds),
    max_image_bytes = coalesce((p_patch ->> 'max_image_bytes')::bigint, max_image_bytes),
    max_video_bytes = coalesce((p_patch ->> 'max_video_bytes')::bigint, max_video_bytes),
    daily_limit = coalesce((p_patch ->> 'daily_limit')::smallint, daily_limit),
    link_allowed = coalesce((p_patch ->> 'link_allowed')::boolean, link_allowed),
    location_allowed = coalesce((p_patch ->> 'location_allowed')::boolean, location_allowed),
    ttl_hours = coalesce((p_patch ->> 'ttl_hours')::integer, ttl_hours),
    updated_at = now()
  where id = 1;

  perform public.admin_log(
    'story.settings', 'story_settings', '1', null, p_patch, null
  );

  return public.story_client_settings();
end;
$$;

revoke all on function public.admin_update_story_settings(jsonb) from public, anon;
grant execute on function public.admin_update_story_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 10) Bakım RPC'leri (yalnızca service_role / Worker cron)
-- ---------------------------------------------------------------------------

-- Süresi geçenleri işaretle, 7 günden eski silinmiş kayıtları da fiziksel
-- kaldır. R2 nesneleri lifecycle kuralıyla düştüğü için burada DELETE yoktur.
create or replace function public.story_purge_expired(p_batch integer default 500)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_batch integer := least(greatest(coalesce(p_batch, 500), 1), 2000);
  v_ids uuid[];
  v_marked integer := 0;
  v_swept integer := 0;
begin
  with marked as (
    update public.stories s
       set status = 'deleted',
           expires_at = least(s.expires_at, now())
      from (
        select id
        from public.stories
        where status = 'visible'
          and expires_at < now() - interval '2 hours'
        order by expires_at
        limit v_batch
      ) due
     where s.id = due.id
     returning s.id
  )
  select array_agg(id) into v_ids from marked;

  v_marked := coalesce(array_length(v_ids, 1), 0);
  if v_marked > 0 then
    perform public.story_queue_purge(v_ids);
  end if;

  with swept as (
    delete from public.stories s
     where s.status = 'deleted'
       and s.updated_at < now() - interval '7 days'
     returning s.id
  )
  select count(*) into v_swept from swept;

  -- Kuyruk hijyeni: yalnızca bu kapsamın bitmiş satırları silinir.
  delete from public.media_purge_queue
   where scope = 'r2-stories'
     and status = 'done'
     and completed_at < now() - interval '7 days';

  return jsonb_build_object('marked', v_marked, 'swept', v_swept);
end;
$$;

revoke all on function public.story_purge_expired(integer) from public, anon, authenticated;
grant execute on function public.story_purge_expired(integer) to service_role;

-- Hesap silme akışı: kullanıcı kapanırken hikâyeleri de toplanır.
create or replace function public.story_purge_user(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Kullanıcın tüm hikâye nesneleri tek önek altında; medya satırları silinmeden
  -- önce kuyruğa yazılır (hesap silme akışıyla aynı desen).
  insert into public.media_purge_queue (user_id, scope, prefix, phase)
  values (p_uid, 'r2-stories', 'stories/' || p_uid::text || '/', 'personal')
  on conflict (prefix) do update
    set status = 'queued',
        phase = 'personal',
        next_attempt_at = least(public.media_purge_queue.next_attempt_at, now());

  with doomed as (
    delete from public.stories where user_id = p_uid
    returning id
  )
  select count(*) into v_count from doomed;

  return jsonb_build_object('removed', v_count);
end;
$$;

revoke all on function public.story_purge_user(uuid) from public, anon, authenticated;
grant execute on function public.story_purge_user(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 11) Zamanlama ve canlı kapatma anahtarı
-- ---------------------------------------------------------------------------

-- Medya temizleme kuyruğu hikâye nesnelerini de taşıyabilsin. Mevcut listeden
-- tek fark 'r2-stories'; guard sayesinde göç tekrar çalıştığında tablo
-- kilitleyen drop/add yeniden edilmez.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.media_purge_queue'::regclass
      and conname = 'media_purge_queue_scope_check'
      and pg_get_constraintdef(oid) not like '%r2-stories%'
  ) then
    alter table public.media_purge_queue drop constraint media_purge_queue_scope_check;
    alter table public.media_purge_queue add constraint media_purge_queue_scope_check
      check (scope in ('r2-avatars', 'r2-chat', 'r2-private', 'storage-kyc', 'storage-info', 'r2-stories'));
  end if;
end $$;

-- Hesap silme akışı hikâye nesnelerini de toplasın: 20270228783000'deki canlı
-- tanımın aynen kopyası + tek yeni satır. Böylece `erase_personal_data`
-- değiştirmeden stories/<uid>/ öneki de 20 dakikalık boşaltımda silinir.
create or replace function public.queue_media_purge(p_uid uuid, p_phase text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  if p_uid is null then
    return 0;
  end if;

  insert into public.media_purge_queue (user_id, scope, prefix, phase)
  values
    -- Kişisel faz: avatar, gönderi önizlemeleri ve özel fotoğraf orijinalleri.
    (p_uid, 'r2-avatars', 'avatars/' || p_uid::text || '/', 'personal'),
    (p_uid, 'r2-private', 'private/' || p_uid::text || '/', 'personal'),
    (p_uid, 'storage-kyc', p_uid::text || '/', 'personal'),
    -- Kimlik/banka talebinde yüklenen görseller ayrı kovada durur; önek
    -- '<uid>/info-requests/' olduğundan storage-kyc önekiyle çakışmaz.
    (p_uid, 'storage-info', p_uid::text || '/info-requests/', 'personal'),
    -- Hikâyeler 24 saatlik içeriktir; süre süpürmesi zaten siler, bu satır
    -- hesap silme sırasında o gün kalan nesneleri toplar.
    (p_uid, 'r2-stories', 'stories/' || p_uid::text || '/', 'personal'),
    -- Mali faz: sohbet medyası 30 gün bekler; karşı tarafın görüntüleme
    -- hakkı var ve yönetici iptal edebilir.
    (p_uid, 'r2-chat', 'chat/' || p_uid::text || '/', 'financial')
  on conflict (prefix) do update
    set phase = excluded.phase,
        status = 'queued',
        next_attempt_at = least(public.media_purge_queue.next_attempt_at, now());

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.queue_media_purge(uuid, text) from public, anon;
grant execute on function public.queue_media_purge(uuid, text) to service_role;

-- Süre dolması salt-veritabanı işi olduğundan pg_cron'da koşar (Worker cron'u
-- yalnızca dış servis isteyen işler için ayrıldı). Ortamda pg_cron yoksa hikâye
-- görünürlüğü zaten `expires_at > now()` koşuluyla kendiliğinden düşer; yalnız
-- fiziksel süpürme gecikir.
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron kurulu değil; story_purge_expired zamanlanmadı.';
    return;
  end if;
  begin
    perform cron.unschedule('story_purge_expired');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'story_purge_expired',
    '*/30 * * * *',
    $job$select public.story_purge_expired(500);$job$
  );
exception when others then
  raise notice 'story_purge_expired zamanlanamadı: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- 12) Canlı kapatma anahtarı (build'siz kill-switch)
-- ---------------------------------------------------------------------------

insert into public.feature_controls (feature_key, enabled)
values ('stories.enabled', true)
on conflict (feature_key) do nothing;

notify pgrst, 'reload schema';

commit;
