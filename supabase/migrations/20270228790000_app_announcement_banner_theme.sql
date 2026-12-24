-- 2026-12-24 — Global Announcement Center, FAZ 6: şerit teması (palet + vurgu rengi + simge).
--
-- FAZ 0–5'te şeridin rengi koda gömülüydü (animations.ts: PINK/PURPLE/TURQUOISE) ve
-- yönetici yalnızca animasyon HIZINI/şiddetini ayarlayabiliyordu. Bu faz, "banner
-- tasarlanabilsin" isteğinin sunucu ayağı: üç alan, iki düzeyde.
--
--   * app_announcement_settings  -> küresel varsayılan (tum duyurular)
--   * app_announcements          -> duyuru basina override (bos = devral)
--
-- Palet KİMLİĞİ burada, paletin RENKLERİ istemcide durur (animations.ts PALETTES).
-- Neden renk değil de kimlik: 17 dilde satır içi çeviri, görsel kimlik tutarlılığı ve
-- tema modu (açık/koyu) istemcide çözülür; veritabanı yalnızca "hangi palet" sorusunu
-- taşır. Tanımsız kimlik istemcide 'brand'e düşer — ama RPC listeyi yine de doğrular,
-- çünkü sessiz düşüş yazım hatasını gizler (mevcut invalid_animation_style sözü).
--
-- banner_accent: paletin başlangıç rengini değiştiren tek HEX. Gradyanın kendisi
-- değil, tek renk — iki renkli gradyanı serbest bırakmak kontrast hatasını yöneticiye
-- yığardı. contrastColor() istemcide metin rengini buna göre seçer.
--
-- banner_icon: şeridin başındaki yuvarlak rozetin Ionicons adı. Mevcut çip
-- sözdiziminin aynısı (app_announcement_links.icon), böylece panelde tek doğrulama
-- kuralı iki yerde kullanılır.

-- ---------------------------------------------------------------------------
-- 1) Sütunlar
-- ---------------------------------------------------------------------------

alter table public.app_announcements
  add column if not exists banner_theme text
    check (banner_theme is null or banner_theme in
      ('brand', 'sunset', 'midnight', 'mint', 'gold', 'rose', 'violet', 'ruby')),
  add column if not exists banner_accent text
    check (banner_accent is null or banner_accent ~ '^#[0-9a-f]{6}$'),
  add column if not exists banner_icon text
    check (banner_icon is null or banner_icon ~ '^[a-z0-9_-]{1,40}$');

alter table public.app_announcement_settings
  add column if not exists banner_theme text not null default 'brand'
    check (banner_theme in
      ('brand', 'sunset', 'midnight', 'mint', 'gold', 'rose', 'violet', 'ruby')),
  add column if not exists banner_accent text
    check (banner_accent is null or banner_accent ~ '^#[0-9a-f]{6}$'),
  add column if not exists banner_icon text
    check (banner_icon is null or banner_icon ~ '^[a-z0-9_-]{1,40}$');

comment on column public.app_announcements.banner_theme is
  'Şerit paleti kimliği; NULL ise app_announcement_settings.banner_theme devralınır.';
comment on column public.app_announcements.banner_accent is
  'Paletin başlangıç rengini ezen #rrggbb değer; NULL ise devralınır.';
comment on column public.app_announcements.banner_icon is
  'Şerit başındaki rozetin Ionicons adı; NULL ise simge çizilmez.';
comment on column public.app_announcement_settings.banner_theme is
  'Yeni duyuruların şerit paleti varsayılanı; duyuru alanı boşsa bu kullanılır.';
comment on column public.app_announcement_settings.banner_accent is
  'Küresel #rrggbb vurgu rengi; NULL ise her palet kendi başlangıç rengini kullanır.';
comment on column public.app_announcement_settings.banner_icon is
  'Küresel şerit rozeti (Ionicons adı); NULL ise simge çizilmez.';

-- ---------------------------------------------------------------------------
-- 2) Kart üreticisi: üç alan, ayar satırından devralmalı
--    Liste, detay ve arşivin üçü de bu fonksiyondan beslenir; tek yer yeter.
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_card(
  p_announcement_id uuid,
  p_uid uuid,
  p_locale text
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', a.id,
    'code', a.code,
    'category', a.category,
    'urgency', a.urgency,
    'weight', a.weight,
    'locale_used', x.pl ->> 'locale_used',
    'fallback', (x.pl ->> 'fallback')::boolean,
    'title', x.pl ->> 'title',
    'excerpt', x.pl ->> 'excerpt',
    'blocks', x.pl -> 'blocks',
    'show_in_banner', a.show_in_banner,
    'show_in_center', a.show_in_center,
    'cover_url', a.cover_url,
    'cover_kind', a.cover_kind,
    'video_url', a.video_url,
    'banner_theme', coalesce(nullif(a.banner_theme, ''), s.banner_theme, 'brand'),
    'banner_accent', coalesce(nullif(a.banner_accent, ''), nullif(s.banner_accent, '')),
    'banner_icon', coalesce(nullif(a.banner_icon, ''), nullif(s.banner_icon, '')),
    'starts_at', a.starts_at,
    'ends_at', a.ends_at,
    'published_at', a.published_at,
    'media', public.app_announcement_media_rows(a.id),
    'links', public.app_announcement_link_rows(a.id, x.pl ->> 'locale_used'),
    'is_read', coalesce(rd.is_read, false),
    'read_at', rd.first_read_at
  )
  from public.app_announcements a
  cross join lateral (select public.app_announcement_locale_payload(a.id, p_locale) as pl) x
  left join public.app_announcement_settings s on s.id = 1
  left join lateral (
    select true as is_read, r.first_read_at
    from public.app_announcement_reads r
    where r.announcement_id = a.id and r.user_id = p_uid
  ) rd on true
  where a.id = p_announcement_id
    and x.pl is not null;
$$;

revoke all on function public.app_announcement_card(uuid, uuid, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) 1. adım kaydı: üç alan eklendi.
--    İmza genişlediği için eski 18 parametreli sürüm BIRAKILIR; aksi halde
--    PostgREST iki aşırı yükleme arasında hangisini seçeceğini bilemez.
-- ---------------------------------------------------------------------------

drop function if exists public.admin_save_app_announcement(
  uuid, text, text, text, smallint, text, text, text, jsonb, text, text, text,
  boolean, boolean, boolean, jsonb, timestamptz, timestamptz
);

create or replace function public.admin_save_app_announcement(
  p_id uuid default null,
  p_code text default null,
  p_category text default 'general',
  p_urgency text default 'normal',
  p_weight smallint default 100,
  p_source_locale text default 'tr',
  p_title text default null,
  p_excerpt text default null,
  p_blocks jsonb default '[]'::jsonb,
  p_cover_url text default null,
  p_cover_kind text default null,
  p_video_url text default null,
  p_show_in_banner boolean default true,
  p_show_in_center boolean default true,
  p_push_enabled boolean default false,
  p_audience jsonb default '{}'::jsonb,
  p_starts_at timestamptz default now(),
  p_ends_at timestamptz default null,
  p_banner_theme text default null,
  p_banner_accent text default null,
  p_banner_icon text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid := p_id;
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_category text := lower(btrim(coalesce(p_category, 'general')));
  v_urgency text := lower(btrim(coalesce(p_urgency, 'normal')));
  v_locale text := lower(btrim(coalesce(p_source_locale, 'tr')));
  v_title text := btrim(coalesce(p_title, ''));
  v_excerpt text := nullif(btrim(coalesce(p_excerpt, '')), '');
  v_blocks jsonb := coalesce(p_blocks, '[]'::jsonb);
  v_cover text := nullif(btrim(coalesce(p_cover_url, '')), '');
  v_video text := nullif(btrim(coalesce(p_video_url, '')), '');
  v_kind text := lower(btrim(coalesce(p_cover_kind, '')));
  v_audience jsonb := case when jsonb_typeof(p_audience) = 'object' then p_audience else '{}'::jsonb end;
  v_weight integer := coalesce(p_weight::integer, 100);
  v_theme text := lower(btrim(coalesce(p_banner_theme, '')));
  v_accent text := lower(btrim(coalesce(p_banner_accent, '')));
  v_icon text := lower(btrim(coalesce(p_banner_icon, '')));
  v_warnings jsonb := '[]'::jsonb;
  v_gaps jsonb;
  v_before jsonb;
  v_status text;
  v_url text;
begin
  perform public.admin_require('app_announcements.manage');

  if v_code !~ '^ann-[a-z0-9][a-z0-9_-]{1,40}$' then
    raise exception 'invalid_announcement_code' using errcode = '22023';
  end if;
  if v_category not in ('general', 'feature', 'campaign', 'important', 'security', 'maintenance', 'event', 'coin_vip') then
    raise exception 'invalid_announcement_category' using errcode = '22023';
  end if;
  if v_urgency not in ('normal', 'important', 'urgent') then
    raise exception 'invalid_announcement_urgency' using errcode = '22023';
  end if;
  if not exists (select 1 from public.supported_languages l where l.code = v_locale and l.active) then
    raise exception 'invalid_source_locale' using errcode = '22023';
  end if;
  if char_length(v_title) < 2 or char_length(v_title) > 90 then
    raise exception 'invalid_announcement_title' using errcode = '22023';
  end if;
  -- Özet ya hiç yok (taslak) ya 2–180: tek kelimelik özet tablo check'ine çarpmasın.
  if char_length(coalesce(v_excerpt, '')) = 1 then
    v_excerpt := null;
  end if;
  if v_excerpt is not null and char_length(v_excerpt) > 180 then
    raise exception 'invalid_announcement_excerpt' using errcode = '22023';
  end if;
  if v_weight < 1 or v_weight > 1000 then
    raise exception 'invalid_announcement_weight' using errcode = '22023';
  end if;
  if p_starts_at is null then
    raise exception 'invalid_window' using errcode = '22023';
  end if;
  if p_ends_at is not null and p_ends_at <= p_starts_at then
    raise exception 'invalid_window' using errcode = '22023';
  end if;
  if v_kind not in ('', 'image', 'video') then
    raise exception 'invalid_cover_kind' using errcode = '22023';
  end if;

  -- Şerit teması: boş = küresel varsayılanı devral (NULL saklanır).
  if v_theme <> '' and v_theme not in
     ('brand', 'sunset', 'midnight', 'mint', 'gold', 'rose', 'violet', 'ruby') then
    raise exception 'invalid_banner_theme' using errcode = '22023', detail = v_theme;
  end if;
  if v_accent <> '' and v_accent !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_banner_accent' using errcode = '22023', detail = v_accent;
  end if;
  if v_icon <> '' and v_icon !~ '^[a-z0-9_-]{1,40}$' then
    raise exception 'invalid_banner_icon' using errcode = '22023', detail = v_icon;
  end if;

  foreach v_url in array array[v_cover, v_video] loop
    if v_url is not null and not (
      v_url ~ '^https://' and v_url !~ '[[:space:]]' and char_length(v_url) between 12 and 500
    ) then
      raise exception 'invalid_media_url' using errcode = '22023';
    end if;
  end loop;

  -- Yapı denetimi çip kümesinden BAĞIMSIZ: token'lar henüz oluşmamış olabilir (4. adım
  -- sonra çalışır). Hedef eksikliği aşağıda uyarıya, yayında ise engele dönüşür.
  if not public.app_announcement_blocks_valid(v_blocks, null) then
    raise exception 'invalid_announcement_blocks' using errcode = '22023';
  end if;

  if v_id is null then
    if exists (select 1 from public.app_announcements a where a.code = v_code) then
      raise exception 'announcement_code_taken' using errcode = '23505';
    end if;

    insert into public.app_announcements (
      id, code, category, urgency, weight, source_locale, title, excerpt, blocks,
      cover_url, cover_kind, video_url, show_in_banner, show_in_center, push_enabled,
      audience, starts_at, ends_at, banner_theme, banner_accent, banner_icon,
      created_by, updated_by
    ) values (
      gen_random_uuid(), v_code, v_category, v_urgency, v_weight::smallint, v_locale, v_title, v_excerpt, v_blocks,
      v_cover, nullif(v_kind, ''), v_video, p_show_in_banner, p_show_in_center, p_push_enabled,
      v_audience, p_starts_at, p_ends_at, nullif(v_theme, ''), nullif(v_accent, ''), nullif(v_icon, ''),
      auth.uid(), auth.uid()
    )
    returning id, status into v_id, v_status;
  else
    select to_jsonb(a) into v_before
    from public.app_announcements a
    where a.id = v_id
    for update;

    if v_before is null then
      raise exception 'announcement_not_found' using errcode = 'P0002';
    end if;
    if v_before ->> 'status' = 'archived' then
      raise exception 'announcement_archived' using errcode = '22023';
    end if;
    if v_before ->> 'code' <> v_code
       and exists (select 1 from public.app_announcements a where a.code = v_code and a.id <> v_id) then
      raise exception 'announcement_code_taken' using errcode = '23505';
    end if;

    update public.app_announcements a
    set code = v_code,
        category = v_category,
        urgency = v_urgency,
        weight = v_weight::smallint,
        source_locale = v_locale,
        title = v_title,
        excerpt = v_excerpt,
        blocks = v_blocks,
        cover_url = v_cover,
        cover_kind = nullif(v_kind, ''),
        video_url = v_video,
        show_in_banner = p_show_in_banner,
        show_in_center = p_show_in_center,
        push_enabled = p_push_enabled,
        audience = v_audience,
        starts_at = p_starts_at,
        ends_at = p_ends_at,
        banner_theme = nullif(v_theme, ''),
        banner_accent = nullif(v_accent, ''),
        banner_icon = nullif(v_icon, ''),
        updated_by = auth.uid()
    where a.id = v_id
    returning a.status into v_status;
  end if;

  v_gaps := public.app_announcement_token_gaps(v_id);
  if jsonb_array_length(v_gaps -> 'missing') > 0 then
    v_warnings := v_warnings || jsonb_build_object(
      'key', 'chip_target_missing', 'items', v_gaps -> 'missing');
  end if;
  if jsonb_array_length(v_gaps -> 'orphaned') > 0 then
    v_warnings := v_warnings || jsonb_build_object(
      'key', 'chip_text_orphaned', 'items', v_gaps -> 'orphaned');
  end if;
  if not p_show_in_banner and not p_show_in_center then
    v_warnings := v_warnings || jsonb_build_object('key', 'no_surface');
  end if;
  if p_push_enabled and v_urgency = 'normal' then
    v_warnings := v_warnings || jsonb_build_object('key', 'push_without_urgency');
  end if;

  perform public.admin_log(
    case when v_before is null then 'app_announcement.create' else 'app_announcement.update' end,
    'app_announcements', v_id::text,
    case when v_before is null then null else v_before - 'updated_at' - 'updated_by' end,
    jsonb_build_object('code', v_code, 'title', v_title, 'locale', v_locale,
                       'urgency', v_urgency, 'weight', v_weight,
                       'push_enabled', p_push_enabled, 'audience', v_audience,
                       'banner_theme', nullif(v_theme, ''), 'banner_accent', nullif(v_accent, ''),
                       'banner_icon', nullif(v_icon, ''),
                       'warnings', v_warnings),
    null);

  return jsonb_build_object(
    'id', v_id,
    'code', v_code,
    'status', v_status,
    'warnings', v_warnings,
    'gaps', v_gaps,
    'checks', public.app_announcement_publish_checks(v_id)
  );
end;
$$;

revoke all on function public.admin_save_app_announcement(
  uuid, text, text, text, smallint, text, text, text, jsonb, text, text, text,
  boolean, boolean, boolean, jsonb, timestamptz, timestamptz, text, text, text
) from public, anon;
grant execute on function public.admin_save_app_announcement(
  uuid, text, text, text, smallint, text, text, text, jsonb, text, text, text,
  boolean, boolean, boolean, jsonb, timestamptz, timestamptz, text, text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Küresel varsayılan: ayar yaması üç anahtar daha kabul eder.
--    get_app_announcement_settings to_jsonb kullandığı için yeni sütunlar
--    okuma tarafında OTOMATİK görünür; burada yalnızca yazma kapısı genişler.
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_app_announcement_settings(p_patch jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_next jsonb;
  v_row jsonb;
  v_unknown text;
  v_key text;
begin
  perform public.admin_require('app_announcements.manage');

  -- PG17: jsonb_object_length kaldırıldı; boş nesne doğrudan karşılaştırılır.
  if jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then
    raise exception 'invalid_settings_payload' using errcode = '22023';
  end if;

  -- jsonb_object_keys tek bir text sütun döner: alan adı sütur takma adının kendisidir.
  select string_agg(k, ',' order by k) into v_unknown
  from jsonb_object_keys(p_patch) k
  where k not in ('center_enabled', 'banner_enabled', 'animation_style', 'glow_intensity',
                  'edge_glow', 'rotate_seconds', 'slide_ms', 'fade_ms', 'transition',
                  'unread_badge_enabled', 'max_banner_items', 'push_default_enabled',
                  'fallback_to_source', 'banner_theme', 'banner_accent', 'banner_icon');
  if v_unknown is not null then
    raise exception 'unknown_setting_key' using errcode = '22023', detail = v_unknown;
  end if;

  -- Tür denetimi: tablo check'ine bırakılırsa hata "invalid check constraint" gibi görünür
  -- ve yönetici hangi alanı yanlış doldurduğunu anlayamaz.
  if exists (
    select 1 from jsonb_each(p_patch) e
    where case
      when e.key in ('center_enabled', 'banner_enabled', 'unread_badge_enabled',
                     'push_default_enabled', 'fallback_to_source')
        then jsonb_typeof(e.value) <> 'boolean'
      when e.key in ('animation_style', 'transition', 'banner_theme', 'banner_accent', 'banner_icon')
        then jsonb_typeof(e.value) <> 'string'
      else jsonb_typeof(e.value) <> 'number'
           or (e.value #>> '{}')::numeric <> trunc((e.value #>> '{}')::numeric)
    end
  ) then
    raise exception 'invalid_settings_value' using errcode = '22023';
  end if;

  if (p_patch ? 'animation_style')
     and p_patch ->> 'animation_style' not in
         ('soft_glow', 'premium_shine', 'neon_flow', 'aurora', 'elegant_pulse') then
    raise exception 'invalid_animation_style' using errcode = '22023';
  end if;
  if (p_patch ? 'transition') and p_patch ->> 'transition' not in ('slide', 'fade') then
    raise exception 'invalid_transition' using errcode = '22023';
  end if;
  if (p_patch ? 'banner_theme')
     and lower(btrim(p_patch ->> 'banner_theme')) not in
         ('brand', 'sunset', 'midnight', 'mint', 'gold', 'rose', 'violet', 'ruby') then
    raise exception 'invalid_banner_theme' using errcode = '22023';
  end if;
  if (p_patch ? 'banner_accent')
     and lower(btrim(p_patch ->> 'banner_accent')) <> ''
     and lower(btrim(p_patch ->> 'banner_accent')) !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_banner_accent' using errcode = '22023';
  end if;
  if (p_patch ? 'banner_icon')
     and lower(btrim(p_patch ->> 'banner_icon')) <> ''
     and lower(btrim(p_patch ->> 'banner_icon')) !~ '^[a-z0-9_-]{1,40}$' then
    raise exception 'invalid_banner_icon' using errcode = '22023';
  end if;

  select e.key into v_key
  from jsonb_each(p_patch) e
  join (values
    ('glow_intensity', 0, 100), ('edge_glow', 0, 100),
    ('rotate_seconds', 4, 60), ('slide_ms', 120, 1200),
    ('fade_ms', 120, 1200), ('max_banner_items', 1, 8)
  ) r(k, lo, hi) on r.k = e.key
  where (e.value #>> '{}')::integer not between r.lo and r.hi
  limit 1;
  if v_key is not null then
    raise exception 'invalid_settings_range' using errcode = '22023', detail = v_key;
  end if;

  select to_jsonb(s) into v_before from public.app_announcement_settings s where s.id = 1 for update;
  v_next := v_before || p_patch;

  update public.app_announcement_settings s
  set center_enabled = (v_next ->> 'center_enabled')::boolean,
      banner_enabled = (v_next ->> 'banner_enabled')::boolean,
      animation_style = v_next ->> 'animation_style',
      glow_intensity = (v_next ->> 'glow_intensity')::smallint,
      edge_glow = (v_next ->> 'edge_glow')::smallint,
      rotate_seconds = (v_next ->> 'rotate_seconds')::smallint,
      slide_ms = (v_next ->> 'slide_ms')::smallint,
      fade_ms = (v_next ->> 'fade_ms')::smallint,
      transition = v_next ->> 'transition',
      unread_badge_enabled = (v_next ->> 'unread_badge_enabled')::boolean,
      max_banner_items = (v_next ->> 'max_banner_items')::smallint,
      push_default_enabled = (v_next ->> 'push_default_enabled')::boolean,
      fallback_to_source = (v_next ->> 'fallback_to_source')::boolean,
      banner_theme = lower(btrim(v_next ->> 'banner_theme')),
      -- Boş string "renk yok" demektir: sütunda NULL saklanır, palet kendi rengini korur.
      banner_accent = nullif(lower(btrim(coalesce(v_next ->> 'banner_accent', ''))), ''),
      banner_icon = nullif(lower(btrim(coalesce(v_next ->> 'banner_icon', ''))), ''),
      updated_by = auth.uid()
  where s.id = 1;

  perform public.admin_log('app_announcement.settings', 'app_announcements', 'settings',
    v_before - 'updated_at' - 'updated_by',
    (select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) from jsonb_each(p_patch) k),
    null);

  select to_jsonb(s) into v_row from public.app_announcement_settings s where s.id = 1;
  return v_row;
end;
$$;

revoke all on function public.admin_set_app_announcement_settings(jsonb) from public, anon;
grant execute on function public.admin_set_app_announcement_settings(jsonb) to authenticated;
