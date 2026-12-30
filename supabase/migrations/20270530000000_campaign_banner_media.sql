-- 2026-12-30 — Kampanya pencereleri: video medyası ve bağlantısız (tam ekran) yayın.
--
-- Yönetici artık Keşfet penceresine yalnızca görsel değil VİDEO da koyabilir ve
-- bağlantı eklemek zorunda kalmaz:
--   * media_kind: 'image' (varsayılan, eski satırlar) veya 'video'.
--   * video_url: media_kind='video' iken zorunlu https adresi (12–1000 karakter,
--     boşluksuz). Görsel satırlarda NULL kalır. Video için image_url varsa kapak
--     resmi olarak kullanılır; yoksa istemci oynat simgeli koyu zemin çizer.
--   * target_kind='none': bannerın bağlantısı yoktur; dokununca görsel veya
--     video uygulama İÇİNDE tam ekran açılır. target_key='none', target_route ve
--     web_url NULL olur. Bağlantısız bannerın gösterilecek medyası olmak zorunda
--     (video ya da görsel).
--
-- Eski satırlar ve eski istemciler etkilenmez: yeni kolonların varsayılanı
-- 'image'/NULL, 'none' türü eski istemci önbelleğinde zaten gösterilmez.
-- Yeni RPC parametreleri sona eklendiği ve varsayılanlı olduğu için eski
-- yönetici sürümlerinin çağrıları aynı imzayla çalışmaya devam eder.
--
-- Güvenlik: RLS ve yazma kısıtları aynı kalır; tüm yazma yine
-- admin_require('campaigns.manage') + admin_log üzerinden yürür.

-- ---------------------------------------------------------------------------
-- Tablo genişletme
-- ---------------------------------------------------------------------------

alter table public.campaign_banners
  add column if not exists media_kind text not null default 'image'
    check (media_kind in ('image', 'video')),
  add column if not exists video_url text;

alter table public.campaign_banners
  drop constraint if exists campaign_banners_video_url_check;
alter table public.campaign_banners
  add constraint campaign_banners_video_url_check
  check (
    video_url is null
    or (
      video_url ~ '^https://'
      and video_url !~ '[[:space:]]'
      and char_length(video_url) between 12 and 1000
    )
  );

-- Medya türü ile adres tutarlı olmalı: video satırının adresi vardır, görsel
-- satırının video adresi olmaz.
alter table public.campaign_banners
  drop constraint if exists campaign_banners_media_match_check;
alter table public.campaign_banners
  add constraint campaign_banners_media_match_check
  check (
    (media_kind = 'image' and video_url is null)
    or (media_kind = 'video' and video_url is not null)
  );

-- Bağlantı üç türlü olur: uygulama ekranı, uygulama içi web sayfası ya da yok.
alter table public.campaign_banners
  drop constraint if exists campaign_banners_target_kind_check;
alter table public.campaign_banners
  add constraint campaign_banners_target_kind_check
  check (target_kind in ('route', 'web', 'none'));

alter table public.campaign_banners
  drop constraint if exists campaign_banners_target_match_check;
alter table public.campaign_banners
  add constraint campaign_banners_target_match_check
  check (
    (target_kind = 'route' and target_route is not null and web_url is null)
    or (target_kind = 'web' and web_url is not null and target_route is null)
    or (target_kind = 'none' and target_route is null and web_url is null)
  );

-- Bağlantısız banner dokununca tam ekran bir medya açmalı.
alter table public.campaign_banners
  drop constraint if exists campaign_banners_media_only_check;
alter table public.campaign_banners
  add constraint campaign_banners_media_only_check
  check (
    target_kind <> 'none'
    or media_kind = 'video'
    or image_url is not null
  );

comment on column public.campaign_banners.media_kind is
  'Banner medyası: image=görsel (varsayılan), video=oynatılabilir video.';
comment on column public.campaign_banners.video_url is
  'media_kind=video iken oynatılan https video adresi; görsel satırlarda NULL. image_url doluysa kapak resmi olur.';
comment on column public.campaign_banners.target_kind is
  'route=dokununca uygulama içi ekran, web=dokununca uygulama içi web sayfası, none=bağlantı yok; medya tam ekran açılır.';

-- ---------------------------------------------------------------------------
-- Yönetici okuma (medya alanları eklendi)
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_campaign_banners()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.admin_require('campaigns.view');
  select coalesce(
    jsonb_agg(row_obj order by is_live desc, placement asc, slot asc nulls last, priority asc, created_at desc),
    '[]'::jsonb
  )
  into v_items
  from (
    select
      b.priority,
      b.created_at,
      (b.status = 'live') as is_live,
      b.placement,
      b.slot,
      jsonb_build_object(
        'id', b.id,
        'code', b.code,
        'placement', b.placement,
        'layout', b.layout,
        'slot', b.slot,
        'template', b.template,
        'title', b.title,
        'subtitle', b.subtitle,
        'cta_label', b.cta_label,
        'badge', b.badge,
        'note', b.note,
        'media_kind', b.media_kind,
        'image_url', b.image_url,
        'video_url', b.video_url,
        'title_en', b.title_en,
        'subtitle_en', b.subtitle_en,
        'cta_label_en', b.cta_label_en,
        'badge_en', b.badge_en,
        'note_en', b.note_en,
        'target_kind', b.target_kind,
        'target_key', b.target_key,
        'target_route', b.target_route,
        'web_url', b.web_url,
        'status', b.status,
        'priority', b.priority,
        'starts_at', b.starts_at,
        'ends_at', b.ends_at,
        'created_at', b.created_at,
        'updated_at', b.updated_at
      ) as row_obj
    from public.campaign_banners b
  ) s;
  return v_items;
end;
$$;

revoke all on function public.admin_list_campaign_banners() from public, anon, authenticated;
grant execute on function public.admin_list_campaign_banners() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yönetici kayıt/güncelleme: eski 26 parametreli imza kaldırılır, medya
-- parametreleri sona eklenir (varsayılanlı olduğu için eski çağrılar çalışır).
-- ---------------------------------------------------------------------------

drop function if exists public.admin_save_campaign_banner(
  uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, smallint,
  timestamptz, timestamptz, text, text, text, smallint, text, text, text, text, text
);

create or replace function public.admin_save_campaign_banner(
  p_id uuid default null,
  p_code text default null,
  p_template text default 'coin',
  p_title text default null,
  p_subtitle text default null,
  p_cta_label text default null,
  p_badge text default null,
  p_title_en text default null,
  p_subtitle_en text default null,
  p_cta_label_en text default null,
  p_badge_en text default null,
  p_target_key text default null,
  p_target_route text default null,
  p_status text default 'draft',
  p_priority smallint default 100,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_reason text default null,
  p_placement text default 'discover_header',
  p_layout text default 'strip',
  p_slot smallint default null,
  p_image_url text default null,
  p_note text default null,
  p_note_en text default null,
  p_target_kind text default 'route',
  p_web_url text default null,
  p_media_kind text default 'image',
  p_video_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_subtitle text := nullif(btrim(coalesce(p_subtitle, '')), '');
  v_cta text := nullif(btrim(coalesce(p_cta_label, '')), '');
  v_badge text := nullif(btrim(coalesce(p_badge, '')), '');
  v_title_en text := nullif(btrim(coalesce(p_title_en, '')), '');
  v_subtitle_en text := nullif(btrim(coalesce(p_subtitle_en, '')), '');
  v_cta_en text := nullif(btrim(coalesce(p_cta_label_en, '')), '');
  v_badge_en text := nullif(btrim(coalesce(p_badge_en, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_note_en text := nullif(btrim(coalesce(p_note_en, '')), '');
  v_image text := nullif(btrim(coalesce(p_image_url, '')), '');
  v_web text := nullif(btrim(coalesce(p_web_url, '')), '');
  v_video text := nullif(btrim(coalesce(p_video_url, '')), '');
  v_media text := lower(btrim(coalesce(p_media_kind, 'image')));
  v_template text := lower(btrim(coalesce(p_template, 'coin')));
  v_status text := lower(btrim(coalesce(p_status, 'draft')));
  v_placement text := lower(btrim(coalesce(p_placement, 'discover_header')));
  v_layout text := lower(btrim(coalesce(p_layout, 'strip')));
  v_kind text := lower(btrim(coalesce(p_target_kind, 'route')));
  v_slot smallint := p_slot;
  v_target_key text := lower(btrim(coalesce(p_target_key, '')));
  v_target_route text := nullif(btrim(coalesce(p_target_route, '')), '');
  v_priority smallint := coalesce(p_priority, 100);
  v_starts timestamptz := coalesce(p_starts_at, now());
  v_ends timestamptz := p_ends_at;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_row public.campaign_banners;
begin
  perform public.admin_require('campaigns.manage');

  if v_code !~ '^[a-z0-9][a-z0-9_-]{2,63}$' then
    raise exception 'invalid_banner_code';
  end if;
  if v_template not in ('coin', 'bonus', 'vip', 'gift', 'event', 'hot') then
    raise exception 'invalid_banner_template';
  end if;
  if v_status not in ('draft', 'live', 'paused', 'expired') then
    raise exception 'invalid_banner_status';
  end if;
  if v_placement not in ('discover_header', 'discover_grid') then
    raise exception 'invalid_banner_placement';
  end if;
  if v_layout not in ('strip', 'window', 'portrait') then
    raise exception 'invalid_banner_layout';
  end if;
  if v_kind not in ('route', 'web', 'none') then
    raise exception 'invalid_banner_target';
  end if;
  if v_media not in ('image', 'video') then
    raise exception 'invalid_banner_media';
  end if;
  if v_media = 'video' then
    if v_video is null or v_video !~ '^https://' or v_video ~ '[[:space:]]'
       or char_length(v_video) < 12 or char_length(v_video) > 1000 then
      raise exception 'invalid_banner_video_url';
    end if;
  else
    v_video := null;
  end if;
  if char_length(v_title) < 2 or char_length(v_title) > 46 then
    raise exception 'invalid_banner_title';
  end if;
  if v_subtitle is not null and char_length(v_subtitle) not between 2 and 60 then
    raise exception 'invalid_banner_subtitle';
  end if;
  if v_cta is not null and char_length(v_cta) > 18 then
    raise exception 'invalid_banner_cta';
  end if;
  if v_badge is not null and char_length(v_badge) > 16 then
    raise exception 'invalid_banner_badge';
  end if;
  if v_note is not null and char_length(v_note) not between 2 and 220 then
    raise exception 'invalid_banner_note';
  end if;
  if v_note_en is not null and char_length(v_note_en) not between 2 and 220 then
    raise exception 'invalid_banner_note';
  end if;
  if v_title_en is not null and char_length(v_title_en) not between 2 and 46 then
    raise exception 'invalid_banner_title';
  end if;
  if v_subtitle_en is not null and char_length(v_subtitle_en) not between 2 and 60 then
    raise exception 'invalid_banner_subtitle';
  end if;
  if v_cta_en is not null and char_length(v_cta_en) > 18 then
    raise exception 'invalid_banner_cta';
  end if;
  if v_badge_en is not null and char_length(v_badge_en) > 16 then
    raise exception 'invalid_banner_badge';
  end if;
  if v_image is not null and (v_image !~ '^https://' or char_length(v_image) > 512) then
    raise exception 'invalid_banner_image';
  end if;

  -- Hedef: uygulama içi ekran, uygulama içi web sayfası ya da bağlantı yok.
  if v_kind = 'none' then
    -- Bağlantısız banner dokununca tam ekran medya açar; gösterilecek medya şart.
    if v_media <> 'video' and v_image is null then
      raise exception 'invalid_banner_media';
    end if;
    v_web := null;
    v_target_route := null;
    v_target_key := 'none';
  elsif v_kind = 'web' then
    -- Adres kuralı regex tekrar sayacı kullanmaz ({5,500} PostgreSQL'de derlenmez).
    if v_web is null or v_web !~ '^https://' or v_web ~ '[[:space:]]'
       or char_length(v_web) < 12 or char_length(v_web) > 500 then
      raise exception 'invalid_banner_web_url';
    end if;
    v_target_route := null;
    if v_target_key !~ '^[a-z][a-z0-9_.]{1,63}$' then
      v_target_key := 'web.link';
    end if;
  else
    if v_target_key !~ '^[a-z][a-z0-9_.]{1,63}$' then
      raise exception 'invalid_banner_target';
    end if;
    if v_target_route is null or v_target_route !~ '^/[A-Za-z0-9_/?=&.#-]{1,199}$' then
      raise exception 'invalid_banner_target';
    end if;
    if position('[' in v_target_route) > 0 then
      raise exception 'invalid_banner_target';
    end if;
    v_web := null;
  end if;

  -- Izgaraya sabitlenen banner yeriyle gelir; başlık panosunda slot anlamsızdır.
  if v_placement = 'discover_grid' then
    v_slot := least(60, greatest(0, coalesce(v_slot, 0)));
  else
    v_slot := null;
  end if;

  if v_priority < 1 or v_priority > 1000 then
    raise exception 'invalid_banner_priority';
  end if;
  if v_ends is not null and v_ends <= v_starts then
    raise exception 'invalid_banner_window';
  end if;
  if v_status = 'live' and v_ends is not null and v_ends <= now() then
    raise exception 'invalid_banner_window';
  end if;

  if p_id is null then
    if exists (select 1 from public.campaign_banners where code = v_code) then
      raise exception 'banner_code_exists';
    end if;
    insert into public.campaign_banners (
      code, placement, layout, slot, template,
      title, subtitle, cta_label, badge, note, note_en,
      media_kind, image_url, video_url,
      title_en, subtitle_en, cta_label_en, badge_en,
      target_kind, target_key, target_route, web_url,
      status, priority, starts_at, ends_at,
      created_by, updated_by, updated_at
    ) values (
      v_code, v_placement, v_layout, v_slot, v_template,
      v_title, v_subtitle, v_cta, v_badge, v_note, v_note_en,
      v_media, v_image, v_video,
      v_title_en, v_subtitle_en, v_cta_en, v_badge_en,
      v_kind, v_target_key, v_target_route, v_web,
      v_status, v_priority, v_starts, v_ends,
      v_uid, v_uid, now()
    )
    returning * into v_row;

    perform public.admin_log(
      'campaign_banner_created', 'campaign_banners', v_row.id::text,
      null,
      jsonb_build_object(
        'code', v_row.code, 'placement', v_row.placement, 'layout', v_row.layout,
        'slot', v_row.slot, 'template', v_row.template, 'status', v_row.status,
        'title', v_row.title, 'target_route', v_row.target_route,
        'target_kind', v_row.target_kind, 'web_url', v_row.web_url,
        'media_kind', v_row.media_kind, 'image_url', v_row.image_url,
        'video_url', v_row.video_url,
        'starts_at', v_row.starts_at, 'ends_at', v_row.ends_at
      ),
      v_reason
    );
  else
    select to_jsonb(b) into v_before from public.campaign_banners b where b.id = p_id;
    if v_before is null then
      raise exception 'banner_not_found';
    end if;
    if exists (
      select 1 from public.campaign_banners b
      where b.code = v_code and b.id <> p_id
    ) then
      raise exception 'banner_code_exists';
    end if;

    update public.campaign_banners set
      code = v_code,
      placement = v_placement,
      layout = v_layout,
      slot = v_slot,
      template = v_template,
      title = v_title,
      subtitle = v_subtitle,
      cta_label = v_cta,
      badge = v_badge,
      note = v_note,
      note_en = v_note_en,
      media_kind = v_media,
      image_url = v_image,
      video_url = v_video,
      title_en = v_title_en,
      subtitle_en = v_subtitle_en,
      cta_label_en = v_cta_en,
      badge_en = v_badge_en,
      target_kind = v_kind,
      target_key = v_target_key,
      target_route = v_target_route,
      web_url = v_web,
      status = v_status,
      priority = v_priority,
      starts_at = v_starts,
      ends_at = v_ends,
      updated_by = v_uid,
      updated_at = now()
    where id = p_id
    returning * into v_row;

    perform public.admin_log(
      'campaign_banner_updated', 'campaign_banners', v_row.id::text,
      v_before - 'updated_at',
      jsonb_build_object(
        'code', v_row.code, 'placement', v_row.placement, 'layout', v_row.layout,
        'slot', v_row.slot, 'template', v_row.template, 'status', v_row.status,
        'title', v_row.title, 'target_route', v_row.target_route,
        'target_kind', v_row.target_kind, 'web_url', v_row.web_url,
        'media_kind', v_row.media_kind, 'image_url', v_row.image_url,
        'video_url', v_row.video_url,
        'starts_at', v_row.starts_at, 'ends_at', v_row.ends_at
      ),
      v_reason
    );
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_save_campaign_banner(
  uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, smallint,
  timestamptz, timestamptz, text, text, text, smallint, text, text, text, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.admin_save_campaign_banner(
  uuid, text, text, text, text, text, text, text, text, text, text, text, text, text, smallint,
  timestamptz, timestamptz, text, text, text, smallint, text, text, text, text, text, text, text
) to authenticated, service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270530000000', 'campaign_banner_media')
on conflict (version) do nothing;
