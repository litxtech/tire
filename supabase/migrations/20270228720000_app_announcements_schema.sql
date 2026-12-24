-- 2026-12-24 — Global Announcement Center (uygulama içi duyuru merkezi), FAZ 1: şema.
--
-- Keşfet başlığının üstünde ince, canlı parıltılı bir duyuru banner'ı; banner'dan
-- açılan Duyuru Merkezi; duyuru metninin İÇİNE istenen konuma konan ve dokununca
-- ilgili uygulama ekranını açan butonlar (inline action chip).
--
-- Neden site_announcements ile aynı tablo DEĞİL:
--   * site_announcements SEO worker'ı besleyen, slug/hreflang tabanlı web makalesidir;
--     buradaki satır hedef kitleli, zaman pencereli, banner/push/okunma ölçümlü bir
--     uygulama içi yayındır. Ortak yanları yalnızca blok modeli ve çip sözdizimidir;
--     o sözleşme burada aynen yeniden kullanılır ki çeviri araçları tek deseni bilsin.
--
-- Dil sözleşmesi (istemci çözer, sunucu savunur):
--   * source_locale kaynak metni taşır; app_announcement_translations dil başına satır
--     tutar. Eşleşme: istenen dil -> (yoksa) İngilizce -> (yoksa) yayınlanmaz.
--   * Metin içi buton KONUMU dil başınadır: çip hedefi `app_announcement_links`
--     satırında, konumu ise o dilin blok metnindeki ⟦a1⟧ token'ındadır. Çünkü "şimdi
--     yükle" cümlesi Türkçe, İngilizce ve Arapça'da aynı karakterde durmaz.
--
-- Güvenlik: tüm tablolarda RLS açık, istemci rollerine tablo erişimi yok. İstemci
-- yalnızca FAZ 2'deki security-definer okuma RPC'lerini çağırır; her yazma admin_require
-- + admin_audit_log üzerinden geçer.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Duyurular
-- ---------------------------------------------------------------------------

create table if not exists public.app_announcements (
  id uuid primary key default gen_random_uuid(),

  -- Yöneticinin gördüğü kısa kimlik (denetim kaydı ve destek konuşmalarında kullanılır).
  code text not null unique check (code ~ '^ann-[a-z0-9][a-z0-9_-]{1,40}$'),

  category text not null default 'general'
    check (category in ('general', 'feature', 'campaign', 'important',
                        'security', 'maintenance', 'event', 'coin_vip')),
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'live', 'paused', 'expired', 'archived')),
  -- 'important' kart rozetidir ve listeyi öne alır; 'urgent' yönetici onaylı push demektir.
  urgency text not null default 'normal'
    check (urgency in ('normal', 'important', 'urgent')),
  weight smallint not null default 100 check (weight between 1 and 1000),

  source_locale text not null default 'tr'
    references public.supported_languages (code),

  -- Kaynak dil içeriği. Bloklar bölüm 4A'nın token sözdizimini taşır.
  title text not null check (char_length(btrim(title)) between 2 and 90),
  excerpt text check (excerpt is null or char_length(btrim(excerpt)) between 2 and 180),
  blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array'),

  -- RE_DUP_MAX: tekrar sayacı 255'i aşan regex DERLENMEZ (kampanya banner'ında yaşandı,
  -- 20270228615000). Uzunluk ve boşluk yasağı bu yüzden char_length + !~ ile verilir.
  cover_url text check (cover_url is null or (cover_url ~ '^https://'
    and cover_url !~ '[[:space:]]' and char_length(cover_url) between 12 and 500)),
  cover_kind text check (cover_kind is null or cover_kind in ('image', 'video')),
  video_url text check (video_url is null or (video_url ~ '^https://'
    and video_url !~ '[[:space:]]' and char_length(video_url) between 12 and 500)),

  show_in_banner boolean not null default true,
  show_in_center boolean not null default true,
  push_enabled boolean not null default false,

  -- Hedef kitle: { "countries": ["tr","de"], "locales": ["tr"], "segments": ["new_7d"],
  --                "user_ids": [] } — boş/eksik anahtar = sınırsız.
  audience jsonb not null default '{}'::jsonb
    check (jsonb_typeof(audience) = 'object'),

  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  published_at timestamptz,
  archived_at timestamptz,

  -- Sayaçlar FAZ 2'deki olay yazımında YALNIZCA yeni tekil gün kaydı açıldığında artar;
  -- bu yüzden "gün bazında tekilleştirilmiş toplam" okunur, tekrar tekrar açmayla şişmez.
  banner_shows integer not null default 0 check (banner_shows between 0 and 100000000),
  detail_views integer not null default 0 check (detail_views between 0 and 100000000),
  link_taps integer not null default 0 check (link_taps between 0 and 100000000),
  inline_taps integer not null default 0 check (inline_taps between 0 and 100000000),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,

  constraint app_announcements_window_check check (ends_at is null or ends_at > starts_at)
);

comment on table public.app_announcements is
  'Uygulama içi duyuru merkezi yayınları; mobil admin Duyuru Yönetimi bölümünden yönetilir.';
comment on column public.app_announcements.audience is
  'Hedef kitle filtresi (ülke, uygulama dili, segment, kullanıcı listesi). Boş = tüm kullanıcılar.';
comment on column public.app_announcements.banner_shows is
  'Ana ekran banner gösterimi; kullanıcı-gün başına tek sayılır.';
comment on column public.app_announcements.inline_taps is
  'Metin içi butona (inline chip) dokunma sayısı; kullanıcı-gün-buton başına tek sayılır.';

create index if not exists app_announcements_feed_idx
  on public.app_announcements (status, show_in_center, weight asc, starts_at desc);
create index if not exists app_announcements_banner_idx
  on public.app_announcements (status, show_in_banner, starts_at desc)
  where show_in_banner;
create index if not exists app_announcements_window_idx
  on public.app_announcements (ends_at) where status = 'live';

create trigger app_announcements_set_updated_at
before update on public.app_announcements
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Dil başına içerik
-- ---------------------------------------------------------------------------

create table if not exists public.app_announcement_translations (
  announcement_id uuid not null
    references public.app_announcements (id) on delete cascade,
  locale text not null references public.supported_languages (code),

  title text check (title is null or char_length(btrim(title)) between 2 and 90),
  excerpt text check (excerpt is null or char_length(btrim(excerpt)) between 2 and 180),
  blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array'),

  -- machine: çeviri motorundan geldi, yönetici onaylamadı. Yayında machine satır
  -- yalnızca yönetici "onayladım" derse kullanılır (bkz. app_announcement_locale_text).
  status text not null default 'draft'
    check (status in ('completed', 'draft', 'machine', 'missing')),
  machine boolean not null default false,

  translated_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,

  primary key (announcement_id, locale)
);

comment on column public.app_announcement_translations.blocks is
  'O dilin blok listesi; metin içi butonlar ⟦a1⟧ token olarak bu metnin içindedir, konum dilde ayrıdır.';
comment on column public.app_announcement_translations.machine is
  'true ise içerik makine çevirisidir ve yönetici onayı olmadan yayın ekranına çıkmaz.';

create index if not exists app_announcement_translations_status_idx
  on public.app_announcement_translations (locale, status);

create trigger app_announcement_translations_set_updated_at
before update on public.app_announcement_translations
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Medya (sıralı; birden çok fotoğraf + video destekli)
-- ---------------------------------------------------------------------------

create table if not exists public.app_announcement_media (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null
    references public.app_announcements (id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  url text not null check (url ~ '^https://' and url !~ '[[:space:]]'
    and char_length(url) between 12 and 500),
  poster_url text check (poster_url is null or (poster_url ~ '^https://'
    and poster_url !~ '[[:space:]]' and char_length(poster_url) between 12 and 500)),
  alt text check (alt is null or char_length(btrim(alt)) <= 160),
  mime text check (mime is null or char_length(mime) <= 100),
  bytes integer check (bytes is null or bytes between 1 and 209715200),
  width smallint check (width is null or width between 1 and 8192),
  height smallint check (height is null or height between 1 and 8192),
  position smallint not null default 0 check (position between 0 and 40),
  created_at timestamptz not null default now(),

  constraint app_announcement_media_slot unique (announcement_id, position)
);

create index if not exists app_announcement_media_order_idx
  on public.app_announcement_media (announcement_id, position);

-- ---------------------------------------------------------------------------
-- Bağlantılar, blok-butonlar ve METİN İÇİ BUTONLAR (inline chip) — FAZ 1 çekirdeği
--
-- Tek kaynak: hem ADIM 4'ün bağlantı/buton listesi hem de metin içi çipler burada
-- durur. Metin yalnızca token görür; hedef, etiket ve stil bu satırda. Böylece
-- hedef değiştiğinde 17 dilin metnine dokunmak gerekmez ve tıklama ölçümü tek
-- kimlikle (link_id) toplanır.
-- ---------------------------------------------------------------------------

create table if not exists public.app_announcement_links (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null
    references public.app_announcements (id) on delete cascade,

  -- Metindeki ⟦<token>⟧ kimliği; duyuru içinde benzersiz ve istemcide sabit.
  token text not null check (token ~ '^a[1-9][0-9]{0,2}$'),

  -- inline  : paragraf metninin içinde akışa gömülü çip
  -- cta     : bloklardaki {type:'cta'} satırının tam genişlik butonu
  -- link    : duyuru detayının altındaki "ek bağlantılar" listesi
  kind text not null default 'link' check (kind in ('inline', 'cta', 'link')),

  -- route      : uygulama içi ekran (katalog: featureControls ALL_FEATURES)
  -- in_app_web : adres UYGULAMA İÇİNDE alttan açılan sayfada (kampanya deseni)
  -- external   : harici sosyal/web adresi
  target_kind text not null check (target_kind in ('route', 'in_app_web', 'external')),

  target_key text check (target_key is null or target_key ~ '^[a-z][a-z0-9_.]{1,63}$'),
  target_route text
    check (target_route is null
           or (target_route ~ '^/[A-Za-z0-9_/?=&.#-]{1,199}$' and target_route not like '%[%')),
  url text check (url is null or (url ~ '^https://' and url !~ '[[:space:]]'
    and char_length(url) between 12 and 500)),

  -- Dil başına buton/çip metni: { "en": "Top up", "tr": "Coin yükle", ... }
  labels jsonb not null default '{}'::jsonb check (jsonb_typeof(labels) = 'object'),
  style text not null default 'pill' check (style in ('pill', 'underline', 'soft')),
  icon text check (icon is null or icon ~ '^[a-z0-9_-]{1,40}$'),
  position smallint not null default 0 check (position between 0 and 40),
  enabled boolean not null default true,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Hedef bütünlüği: rota rotasız, web adresi adresli olmak zorunda.
  constraint app_announcement_links_target_check check (
    (target_kind = 'route' and target_route is not null and target_key is not null
     and url is null)
    or (target_kind in ('in_app_web', 'external') and url is not null and target_route is null)
  ),
  constraint app_announcement_links_token_slot unique (announcement_id, token)
);

comment on column public.app_announcement_links.labels is
  'Çip/buton metninin dil haritası; istenen dilde yoksa İngilizce, o da yoksa çip düz metne döner.';
comment on column public.app_announcement_links.target_key is
  'featureControls kataloğundaki anahtar; hem ölçüm kırılımı hem hedefin canlı olup olmadığı kontrolü için.';

create index if not exists app_announcement_links_list_idx
  on public.app_announcement_links (announcement_id, kind, position);

create trigger app_announcement_links_set_updated_at
before update on public.app_announcement_links
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Okundu kaydı (kalıcı: tekrar "yeni" olmaz)
-- ---------------------------------------------------------------------------

create table if not exists public.app_announcement_reads (
  announcement_id uuid not null
    references public.app_announcements (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null default 'detail'
    check (source in ('banner', 'center', 'detail', 'push')),
  first_read_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),

  primary key (announcement_id, user_id)
);

create index if not exists app_announcement_reads_user_idx
  on public.app_announcement_reads (user_id, first_read_at desc);

-- ---------------------------------------------------------------------------
-- Olay ölçümü (banner / merkez / detay / bağlantı / metin içi buton ayrımı)
-- ---------------------------------------------------------------------------

create table if not exists public.app_announcement_events (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null
    references public.app_announcements (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  event text not null check (event in (
    'banner_shown', 'center_opened', 'detail_viewed',
    'link_tapped', 'inline_tapped', 'cta_tapped', 'push_opened'
  )),
  event_day date not null default (now() at time zone 'utc')::date,
  link_id uuid references public.app_announcement_links (id) on delete set null,
  target_key text,
  locale text,
  country_code text,
  hits integer not null default 1 check (hits between 1 and 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists app_announcement_events_show_uidx
  on public.app_announcement_events (announcement_id, user_id, event, event_day)
  where event in ('banner_shown', 'center_opened', 'detail_viewed', 'push_opened');
create unique index if not exists app_announcement_events_tap_uidx
  on public.app_announcement_events (announcement_id, user_id, event, event_day, link_id)
  where event in ('link_tapped', 'inline_tapped', 'cta_tapped');
create index if not exists app_announcement_events_day_idx
  on public.app_announcement_events (announcement_id, event, event_day);
create index if not exists app_announcement_events_geo_idx
  on public.app_announcement_events (announcement_id, event, country_code);
create index if not exists app_announcement_events_locale_idx
  on public.app_announcement_events (announcement_id, event, locale);

create trigger app_announcement_events_set_updated_at
before update on public.app_announcement_events
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Ayarlar (tek satır): banner animasyon varsayılanları ve merkez davranışı
-- ---------------------------------------------------------------------------

create table if not exists public.app_announcement_settings (
  id smallint primary key default 1 check (id = 1),

  center_enabled boolean not null default true,
  banner_enabled boolean not null default true,

  -- 7. bölümün hazır stilleri; duyuru bazında ezilebilir.
  animation_style text not null default 'soft_glow'
    check (animation_style in ('soft_glow', 'premium_shine', 'neon_flow', 'aurora',
                              'elegant_pulse')),
  glow_intensity smallint not null default 60 check (glow_intensity between 0 and 100),
  edge_glow smallint not null default 40 check (edge_glow between 0 and 100),
  rotate_seconds smallint not null default 10 check (rotate_seconds between 4 and 60),
  slide_ms smallint not null default 420 check (slide_ms between 120 and 1200),
  fade_ms smallint not null default 320 check (fade_ms between 120 and 1200),
  transition text not null default 'slide' check (transition in ('slide', 'fade')),
  unread_badge_enabled boolean not null default true,
  max_banner_items smallint not null default 4 check (max_banner_items between 1 and 8),
  push_default_enabled boolean not null default false,
  -- İngilizce çeviri yokken kaynak dil metnine düşme; kapalıysa duyuru gösterilmez.
  fallback_to_source boolean not null default false,

  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into public.app_announcement_settings (id)
values (1)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Blok/token doğrulayıcılar (iç yardımcılar, istemciye açılmaz)
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_inline_tokens(p_blocks jsonb)
returns text[]
language sql
immutable
set search_path = public, pg_temp
as $$
  select coalesce(
    array_agg(distinct m[1] order by m[1]) filter (where m[1] is not null),
    '{}'::text[]
  )
  from regexp_matches(coalesce(p_blocks::text, ''), '⟦(a[1-9][0-9]{0,2})⟧', 'g') m;
$$;

revoke all on function public.app_announcement_inline_tokens(jsonb) from public, anon, authenticated;

create or replace function public.app_announcement_cta_tokens(p_blocks jsonb)
returns text[]
language sql
immutable
set search_path = public, pg_temp
as $$
  select coalesce(
    array_agg(distinct b->>'token' order by b->>'token')
      filter (where coalesce(b->>'token', '') <> ''),
    '{}'::text[]
  )
  from jsonb_array_elements(case when jsonb_typeof(p_blocks) = 'array' then p_blocks
                                 else '[]'::jsonb end) b
  where jsonb_typeof(b) = 'object' and b->>'type' = 'cta';
$$;

revoke all on function public.app_announcement_cta_tokens(jsonb) from public, anon, authenticated;

-- Blokların yapısal geçerliliği: tür listesi site_announcements ile aynı; üstüne
-- metin içi token bütünlüğü ve medya adres kuralları eklenir.
create or replace function public.app_announcement_blocks_valid(
  p_blocks jsonb,
  p_allowed_tokens text[] default null
)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_blocks is null or jsonb_typeof(p_blocks) <> 'array' then false
    when jsonb_array_length(p_blocks) > 60 then false
    when char_length(p_blocks::text) > 200000 then false
    -- bilinmeyen blok türü
    when exists (
      select 1 from jsonb_array_elements(p_blocks) b
      where jsonb_typeof(b) <> 'object'
         or coalesce(b->>'type', '') not in
            ('paragraph', 'heading', 'image', 'video', 'list', 'quote', 'cta', 'divider')
    ) then false
    -- metin blokları boş olamaz, aşırı uzayamaz
    when exists (
      select 1 from jsonb_array_elements(p_blocks) b
      where b->>'type' in ('paragraph', 'heading', 'quote')
        and char_length(coalesce(b->>'text', '')) > 2000
    ) then false
    -- görsel/video blokları https adres taşımali
    when exists (
      select 1 from jsonb_array_elements(p_blocks) b
      where b->>'type' in ('image', 'video')
        and coalesce(b->>'url', '') !~ '^https://'
    ) then false
    -- liste bloku 1-30 kalem
    when exists (
      select 1 from jsonb_array_elements(p_blocks) b
      where b->>'type' = 'list'
        and (jsonb_typeof(b->'items') <> 'array'
             or jsonb_array_length(b->'items') not between 1 and 30)
    ) then false
    -- cta bloku token taşımali
    when exists (
      select 1 from jsonb_array_elements(p_blocks) b
      where b->>'type' = 'cta' and coalesce(b->>'token', '') !~ '^a[1-9][0-9]{0,2}$'
    ) then false
    -- çip sayısı makul üst sınırda tutulur (metin içi + cta birlikte 12)
    when cardinality(public.app_announcement_inline_tokens(p_blocks))
       + cardinality(public.app_announcement_cta_tokens(p_blocks)) > 12 then false
    -- aynı çip bir dilin metninde tam bir kez kullanılır
    when exists (
      select 1 from regexp_matches(coalesce(p_blocks::text, ''), '⟦(a[1-9][0-9]{0,2})⟧', 'g') m
      group by m[1] having count(*) > 1
    ) then false
    -- metinde geçen her token izinli hedef kümesinde olmalı
    when p_allowed_tokens is not null and exists (
      select 1 from unnest(public.app_announcement_inline_tokens(p_blocks)) t
      where t <> all (p_allowed_tokens)
    ) then false
    when p_allowed_tokens is not null and exists (
      select 1 from unnest(public.app_announcement_cta_tokens(p_blocks)) t
      where t <> all (p_allowed_tokens)
    ) then false
    else true
  end;
$$;

revoke all on function public.app_announcement_blocks_valid(jsonb, text[])
  from public, anon, authenticated;

-- Hedef kitle eşleşmesi: istemci kendi dilini ve ülkesini taşır; sunucu hesabın
-- kayıtlı dili/ülkesiyle birleştirir. Boş/eksik/bozuk tip filtre = sınırsız.
create or replace function public.app_announcement_audience_match(
  p_audience jsonb,
  p_user_id uuid,
  p_locale text,
  p_country text,
  p_registered_days integer,
  p_last_seen_days integer
)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  with f as (
    select
      case when jsonb_typeof(p_audience -> 'countries') = 'array' then coalesce((
        select array_agg(lower(t)) from jsonb_array_elements_text(p_audience -> 'countries') t
      ), '{}'::text[]) else '{}'::text[] end as countries,
      case when jsonb_typeof(p_audience -> 'locales') = 'array' then coalesce((
        select array_agg(lower(t)) from jsonb_array_elements_text(p_audience -> 'locales') t
      ), '{}'::text[]) else '{}'::text[] end as locales,
      case when jsonb_typeof(p_audience -> 'segments') = 'array' then coalesce((
        select array_agg(lower(t)) from jsonb_array_elements_text(p_audience -> 'segments') t
      ), '{}'::text[]) else '{}'::text[] end as segments,
      case when jsonb_typeof(p_audience -> 'user_ids') = 'array' then coalesce((
        select array_agg(t::uuid) from jsonb_array_elements_text(p_audience -> 'user_ids') t
        where t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ), '{}'::uuid[]) else '{}'::uuid[] end as user_ids
  )
  select
    (cardinality(f.user_ids) = 0 or p_user_id = any (f.user_ids))
    and (cardinality(f.countries) = 0 or lower(coalesce(p_country, '')) = any (f.countries))
    and (cardinality(f.locales) = 0 or lower(coalesce(p_locale, '')) = any (f.locales))
    and (not ('new_7d' = any (f.segments)) or coalesce(p_registered_days, 9999) <= 7)
    and (not ('active_14d' = any (f.segments)) or coalesce(p_last_seen_days, 9999) <= 14)
    and (not ('dormant_30d' = any (f.segments)) or coalesce(p_last_seen_days, 9999) >= 30)
  from f;
$$;

revoke all on function public.app_announcement_audience_match(
  jsonb, uuid, text, text, integer, integer
) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Erişim: istemci tabloları DOĞRUDAN okuyamaz (RLS politika yok → reddedilir).
-- Okuma FAZ 2 RPC'lerinde, yazma FAZ 3 admin RPC'lerinde.
-- ---------------------------------------------------------------------------

alter table public.app_announcements enable row level security;
alter table public.app_announcement_translations enable row level security;
alter table public.app_announcement_media enable row level security;
alter table public.app_announcement_links enable row level security;
alter table public.app_announcement_reads enable row level security;
alter table public.app_announcement_events enable row level security;
alter table public.app_announcement_settings enable row level security;

revoke all on public.app_announcements from public, anon, authenticated;
revoke all on public.app_announcement_translations from public, anon, authenticated;
revoke all on public.app_announcement_media from public, anon, authenticated;
revoke all on public.app_announcement_links from public, anon, authenticated;
revoke all on public.app_announcement_reads from public, anon, authenticated;
revoke all on public.app_announcement_events from public, anon, authenticated;
revoke all on public.app_announcement_settings from public, anon, authenticated;

-- Okunan duyurular kullanıcıya aittir: kendi kaydını görür, satırı RPC yazar.
-- Grant yalnızca SELECT'tur; politika olmadan grant boşluk yaratmasın diye ikisi birlikte verilir.
drop policy if exists app_announcement_reads_self on public.app_announcement_reads;
create policy app_announcement_reads_self
  on public.app_announcement_reads for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.app_announcement_reads to authenticated;

-- ---------------------------------------------------------------------------
-- Yetkiler: site (web) duyurularından ayrı anahtarlar; karışmasın diye "app_" öneki.
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description) values
  ('app_announcements.view', 'Uygulama içi duyuruları listede ve istatistiklerde görüntüleme'),
  ('app_announcements.manage', 'Uygulama içi duyuru oluşturma, çeviri, medya ve yayınlama')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission) values
  ('super_admin', 'app_announcements.view'),
  ('super_admin', 'app_announcements.manage'),
  ('admin', 'app_announcements.view'),
  ('admin', 'app_announcements.manage')
on conflict do nothing;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228720000', 'app_announcements_schema')
on conflict (version) do nothing;
