-- 2026-12-24 — Global Announcement Center, FAZ 2: kullanıcı tarafı okuma ve ölçüm RPC'leri.
--
-- İstemci tabloları DOĞRUDAN okuyamaz: FAZ 1'de RLS açıldı, istemci politikası yok → sorgu
-- boş değil, reddedilmiş sayılır. Her erişim security-definer fonksiyondan geçer. İki neden:
--   1) Hedef kitle, kullanıcının kendi ülke/dil/kayıt yaşının okunmasını gerektirir. Aynı
--      şeyi RLS politikasında yapmak profiles üzerinde iç içe RLS recursiyonu üretir.
--   2) Dil çözümleme ve metin içi buton (çip) etiket seçimi TEK yerde yaşamalı. 17 dil ×
--      fallback kuralı istemciye kopyalanırsa her sürümde şaşar.
--
-- Fallback zinciri (master plan 2. bölüm): istenen dil -> İngilizce -> (ayar açıksa) kaynak
-- dil -> hiçbiri yoksa duyuru HİÇBİR LİSTEDE GÖRÜNMEZ. Onaylanmamış makine çevirisi
-- (status <> 'completed') kullanıcıya asla verilmez.
--
-- Ölçüm (11. bölüm): banner gösterimi, merkez açılışı, detay görüntülenmesi ve tıklamalar
-- AYNI tabloda AYNI olay adlarıyla tutulur; tekilleştirme kullanıcı + gün + olay (+ buton)
-- bazındadır. Sayaçlar yalnızca yeni tekil satır açıldığında artar, tekrarlarında yalnızca
-- hits büyür. Böylece "tekil erişim" yapay olarak şişmez.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Çağıran bağlamı: dil, ülke, hesap yaşı, son görme
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_caller_context(p_locale text)
returns table (
  uid uuid,
  locale text,
  country text,
  registered_days integer,
  last_seen_days integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    me.uid,
    -- Öncelik: istemcide seçili dil → hesapta kayıtlı dil → İngilizce. Cihaz dili
    -- istemcide zaten p_locale olarak çözülüp gelir (i18n context).
    coalesce(nullif(l.code, ''), nullif(la.code, ''), 'en') as locale,
    lower(btrim(coalesce(p.country_code::text, ''))) as country,
    floor(extract(epoch from (now() - p.created_at)) / 86400)::integer as registered_days,
    case
      when up.last_seen_at is null then null
      else floor(extract(epoch from (now() - up.last_seen_at)) / 86400)::integer
    end as last_seen_days
  from (select auth.uid() as uid) me
  left join public.profiles p on p.id = me.uid
  left join public.profiles_private pp on pp.user_id = me.uid
  left join public.supported_languages l
    on l.code = lower(btrim(coalesce(p_locale, ''))) and l.active
  left join public.supported_languages la
    on la.code = lower(btrim(coalesce(pp.language, ''))) and la.active
  left join public.user_presence up on up.user_id = me.uid;
$$;

comment on function public.app_announcement_caller_context(text) is
  'Duyuru RPC''lerinin ortak bağlamı: dil, ülke, hesap yaşı, son görme. profiles okuması RLS''e değil bu fonksiyona gömülüdür.';

revoke all on function public.app_announcement_caller_context(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Dil çözümleyici: o dile çevrilmiş, YAYINA UYGUN metin (uygun değilse NULL)
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_locale_payload(
  p_announcement_id uuid,
  p_locale text
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with s as (
    select st.fallback_to_source from public.app_announcement_settings st where st.id = 1
  ),
  a as (
    select an.id, an.source_locale,
      an.title as s_title, an.excerpt as s_excerpt, an.blocks as s_blocks
    from public.app_announcements an
    where an.id = p_announcement_id
  ),
  t as (
    select tr.title as t_title, tr.excerpt as t_excerpt, tr.blocks as t_blocks, tr.status as t_status
    from public.app_announcement_translations tr
    where tr.announcement_id = p_announcement_id and tr.locale = p_locale
  ),
  e as (
    select tr.title as e_title, tr.excerpt as e_excerpt, tr.blocks as e_blocks, tr.status as e_status
    from public.app_announcement_translations tr
    where tr.announcement_id = p_announcement_id and tr.locale = 'en'
  ),
  picked as (
    select
      a.source_locale,
      a.s_title, a.s_excerpt, a.s_blocks,
      t.t_title, t.t_excerpt, t.t_blocks,
      e.e_title, e.e_excerpt, e.e_blocks,
      case
        when a.source_locale = p_locale then 'source'
        -- Yalnızca yönetici onaylı (completed) çeviriler yayınlanır.
        when t.t_status = 'completed' and coalesce(btrim(t.t_title), '') <> '' then 'locale'
        when a.source_locale = 'en' and coalesce(btrim(a.s_title), '') <> '' then 'source'
        when e.e_status = 'completed' and coalesce(btrim(e.e_title), '') <> '' then 'en'
        when s.fallback_to_source then 'source'
        else 'none'
      end as chosen
    from a
    cross join s
    left join t on a.source_locale <> p_locale
    left join e on a.source_locale <> 'en'
  )
  select case p.chosen
    when 'none' then null
    else jsonb_build_object(
      'locale_used', (case p.chosen
        when 'locale' then p_locale
        when 'en' then 'en'::text
        else p.source_locale end)::text,
      'fallback', (p.chosen <> 'locale')::boolean,
      'title', case p.chosen
        when 'locale' then p.t_title
        when 'en' then p.e_title
        else p.s_title
      end,
      'excerpt', coalesce(case p.chosen
        when 'locale' then nullif(btrim(coalesce(p.t_excerpt, '')), '')
        when 'en' then nullif(btrim(coalesce(p.e_excerpt, '')), '')
        else nullif(btrim(coalesce(p.s_excerpt, '')), '')
      end, ''),
      'blocks', case p.chosen
        when 'locale' then coalesce(nullif(p.t_blocks, '[]'::jsonb), p.s_blocks)
        when 'en' then coalesce(nullif(p.e_blocks, '[]'::jsonb), p.s_blocks)
        else p.s_blocks
      end
    )
  end
  from picked p;
$$;

comment on function public.app_announcement_locale_payload(uuid, text) is
  'Dil zinciri: kaynak dil -> istenen dil(completed) -> İngilizce(completed) -> fallback_to_source -> NULL. NULL = duyuru gösterilmez.';

revoke all on function public.app_announcement_locale_payload(uuid, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Medya ve metin içi buton (çip) listeleri
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_media_rows(p_announcement_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object(
      'id', m.id, 'kind', m.kind, 'url', m.url,
      'poster_url', m.poster_url, 'alt', m.alt, 'position', m.position
    ) order by m.position asc),
    '[]'::jsonb
  )
  from public.app_announcement_media m
  where m.announcement_id = p_announcement_id;
$$;

revoke all on function public.app_announcement_media_rows(uuid) from public, anon, authenticated;

-- Çip yükü: dil başına etiket çözümü ve hedefin canlılık işareti burada verilir.
-- Etiket NULL dönerse istemci çipi düz metne çevirir; kırık buton yerine anlamı
-- korunan cümle görünür (master plan 4A görsel kuralları).
create or replace function public.app_announcement_link_rows(p_announcement_id uuid, p_locale text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object(
      'id', l.id,
      'token', l.token,
      'kind', l.kind,
      'target_kind', l.target_kind,
      'target_key', l.target_key,
      'target_route', l.target_route,
      'url', l.url,
      'label', coalesce(nullif(btrim(l.labels ->> p_locale), ''),
                        nullif(btrim(l.labels ->> 'en'), '')),
      'label_locale', case
        when coalesce(nullif(btrim(l.labels ->> p_locale), ''), '') <> '' then p_locale::text
        when coalesce(nullif(btrim(l.labels ->> 'en'), ''), '') <> '' then 'en'::text
        else null
      end,
      'style', l.style,
      'icon', l.icon,
      'position', l.position,
      -- Yönetici çipi kapattı ya da feature_controls hedefi kapattıysa çip pasif çizilir.
      'clickable', (l.enabled and not exists (
        select 1 from public.feature_controls fc
        where fc.feature_key = l.target_key and not fc.enabled
      ))::boolean
    ) order by l.position asc, l.token asc),
    '[]'::jsonb
  )
  from public.app_announcement_links l
  where l.announcement_id = p_announcement_id;
$$;

revoke all on function public.app_announcement_link_rows(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Yayın penceresi + hedef kitle eşleşen duyuru kimlikleri (tek tanım).
-- Merkez veya banner kapalıysa o kapsamdaki liste BOŞ döner: yöneticinin 8. bölüm
-- ayarı istemcide değil burada uygulanır, yoksa ayar yalnızca görsel kalır.
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_live_ids(
  p_uid uuid,
  p_locale text,
  p_country text,
  p_registered_days integer,
  p_last_seen_days integer,
  p_scope text
)
returns table (announcement_id uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select a.id
  from public.app_announcements a
  left join public.app_announcement_settings st on st.id = 1
  where a.status = 'live'
    and a.starts_at <= now()
    and (a.ends_at is null or a.ends_at > now())
    and (
      coalesce(nullif(lower(btrim(coalesce(p_scope, ''))), ''), 'all') = 'all'
      or (p_scope = 'banner' and a.show_in_banner and coalesce(st.banner_enabled, true))
      or (p_scope = 'center' and a.show_in_center and coalesce(st.center_enabled, true))
    )
    and public.app_announcement_audience_match(
      a.audience, p_uid, p_locale, p_country, p_registered_days, p_last_seen_days
    );
$$;

revoke all on function public.app_announcement_live_ids(uuid, text, text, integer, integer, text)
  from public, anon, authenticated;

create or replace function public.app_announcement_is_visible(
  p_announcement_id uuid,
  p_uid uuid,
  p_locale text,
  p_country text,
  p_registered_days integer,
  p_last_seen_days integer
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.app_announcement_live_ids(
      p_uid, p_locale, p_country, p_registered_days, p_last_seen_days, 'all'
    ) v
    where v.announcement_id = p_announcement_id
      and public.app_announcement_locale_payload(p_announcement_id, p_locale) is not null
  );
$$;

revoke all on function public.app_announcement_is_visible(uuid, uuid, text, text, integer, integer)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Kart: içerik + medya + çipler + okundu durumu (çevirisi uygun değilse NULL)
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
-- Liste: banner şeridi ve Duyuru Merkezi aynı kaynaktan beslenir.
--   p_scope: all | banner | center
-- Sıralama: acil > önemli > ağırlık (küçük önce) > yenilik.
-- Payload, banner animasyon ayarlarını da taşır; 7. bölümün simülasyon panelinde
-- görünen değerler GERÇEK banner'a böylece sunucudan gelir.
-- ---------------------------------------------------------------------------

create or replace function public.get_app_announcements(
  p_locale text default null,
  p_scope text default 'all',
  p_limit integer default 40
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_locale text;
  v_country text;
  v_registered integer;
  v_last_seen integer;
  v_scope text;
  v_limit integer;
  v_items jsonb;
begin
  select c.locale, c.country, c.registered_days, c.last_seen_days
  into v_locale, v_country, v_registered, v_last_seen
  from public.app_announcement_caller_context(p_locale) c;

  v_locale := coalesce(nullif(v_locale, ''), 'en');
  v_country := nullif(v_country, '');
  v_scope := case lower(btrim(coalesce(p_scope, '')))
    when 'banner' then 'banner'
    when 'center' then 'center'
    else 'all'
  end;
  v_limit := greatest(1, least(coalesce(p_limit, 40), 60));

  -- Banner şeridi yönetici ayarıyla kırpılır; keşfet ekranı slot sayısını bilmez.
  if v_scope = 'banner' then
    select greatest(1, least(v_limit, coalesce(s.max_banner_items, v_limit)))::integer
    into v_limit
    from public.app_announcement_settings s
    where s.id = 1;
  end if;

  select coalesce(
    jsonb_agg(s.card order by s.prio desc, s.weight asc, s.starts_at desc),
    '[]'::jsonb
  )
  into v_items
  from (
    select a.weight, a.starts_at,
      case when a.urgency = 'urgent' then 2 when a.urgency = 'important' then 1 else 0 end as prio,
      public.app_announcement_card(a.id, v_uid, v_locale) as card
    from public.app_announcement_live_ids(
      v_uid, v_locale, v_country, v_registered, v_last_seen, v_scope
    ) v
    join public.app_announcements a on a.id = v.announcement_id
    order by prio desc, a.weight asc, a.starts_at desc
    limit v_limit
  ) s
  where s.card is not null;

  return jsonb_build_object(
    'locale', v_locale,
    'scope', v_scope,
    'items', coalesce(v_items, '[]'::jsonb),
    'presentation', public.get_app_announcement_settings()
  );
end;
$$;

revoke all on function public.get_app_announcements(text, text, integer) from public, anon;
grant execute on function public.get_app_announcements(text, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Detay (+ ilişkili son duyurular)
-- ---------------------------------------------------------------------------

create or replace function public.get_app_announcement_detail(
  p_id uuid,
  p_locale text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_locale text;
  v_country text;
  v_registered integer;
  v_last_seen integer;
  v_card jsonb;
  v_related jsonb;
begin
  select c.locale, c.country, c.registered_days, c.last_seen_days
  into v_locale, v_country, v_registered, v_last_seen
  from public.app_announcement_caller_context(p_locale) c;

  v_locale := coalesce(nullif(v_locale, ''), 'en');
  v_country := nullif(v_country, '');

  if not public.app_announcement_is_visible(
    p_id, v_uid, v_locale, v_country, v_registered, v_last_seen
  ) then
    return null;
  end if;

  v_card := public.app_announcement_card(p_id, v_uid, v_locale);
  if v_card is null then
    return null;
  end if;

  select coalesce(
    jsonb_agg(jsonb_build_object(
      'id', s.id,
      'title', s.card ->> 'title',
      'category', s.category,
      'cover_url', s.cover_url,
      'starts_at', s.starts_at
    ) order by s.starts_at desc),
    '[]'::jsonb
  )
  into v_related
  from (
    select a.id, a.category, a.cover_url, a.starts_at,
      public.app_announcement_card(a.id, v_uid, v_locale) as card
    from public.app_announcement_live_ids(
      v_uid, v_locale, v_country, v_registered, v_last_seen, 'center'
    ) v
    join public.app_announcements a on a.id = v.announcement_id
    where a.id <> p_id
    order by a.starts_at desc
    limit 4
  ) s
  where s.card is not null;

  return v_card || jsonb_build_object('related', coalesce(v_related, '[]'::jsonb));
end;
$$;

revoke all on function public.get_app_announcement_detail(uuid, text) from public, anon;
grant execute on function public.get_app_announcement_detail(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Okunmamış sayacı (tab rozeti ve sekme noktası)
-- ---------------------------------------------------------------------------

create or replace function public.get_app_announcement_unread(p_locale text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_locale text;
  v_country text;
  v_registered integer;
  v_last_seen integer;
  v_total integer := 0;
  v_unread integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('unread', 0, 'total', 0);
  end if;

  select c.locale, c.country, c.registered_days, c.last_seen_days
  into v_locale, v_country, v_registered, v_last_seen
  from public.app_announcement_caller_context(p_locale) c;
  v_locale := coalesce(nullif(v_locale, ''), 'en');
  v_country := nullif(v_country, '');

  select count(*)::integer,
         count(*) filter (where (s.card ->> 'is_read')::boolean = false)::integer
  into v_total, v_unread
  from (
    select public.app_announcement_card(v.announcement_id, v_uid, v_locale) as card
    from public.app_announcement_live_ids(
      v_uid, v_locale, v_country, v_registered, v_last_seen, 'center'
    ) v
  ) s
  where s.card is not null;

  return jsonb_build_object('unread', coalesce(v_unread, 0), 'total', coalesce(v_total, 0));
end;
$$;

revoke all on function public.get_app_announcement_unread(text) from public, anon;
grant execute on function public.get_app_announcement_unread(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Ölçüm olayı
-- ---------------------------------------------------------------------------

create or replace function public.mark_app_announcement_event(
  p_announcement_id uuid,
  p_event text,
  p_link_id uuid default null,
  p_target_key text default null,
  p_locale text default null,
  p_country text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_event text := lower(btrim(coalesce(p_event, '')));
  v_locale text := left(lower(btrim(coalesce(p_locale, ''))), 8);
  v_country text := left(lower(btrim(coalesce(p_country, ''))), 2);
  v_target_key text := left(lower(btrim(coalesce(p_target_key, ''))), 80);
  v_day date := (now() at time zone 'utc')::date;
  v_inserted boolean;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_event not in ('banner_shown', 'center_opened', 'detail_viewed',
                     'link_tapped', 'cta_tapped', 'inline_tapped', 'push_opened') then
    raise exception 'invalid_announcement_event' using errcode = '22023';
  end if;
  if v_event in ('link_tapped', 'cta_tapped', 'inline_tapped') and p_link_id is null then
    raise exception 'invalid_announcement_link' using errcode = '22023';
  end if;

  -- Ölçüm yalnızca kullanıcının GÖREBİLDİĞİ duyuruya yazılır; duraklatılmış veya hedef
  -- dışı satıra istemci üzerinden veri enjekte edilemez.
  if not public.app_announcement_is_visible(
    p_announcement_id, v_uid, v_locale, nullif(v_country, ''), null, null
  ) then
    return jsonb_build_object('recorded', false, 'reason', 'not_visible');
  end if;

  if v_event in ('link_tapped', 'cta_tapped', 'inline_tapped') then
    if not exists (
      select 1 from public.app_announcement_links l
      where l.id = p_link_id and l.announcement_id = p_announcement_id
    ) then
      raise exception 'invalid_announcement_link' using errcode = '22023';
    end if;

    insert into public.app_announcement_events (
      announcement_id, user_id, event, event_day, link_id, target_key, locale, country_code
    ) values (
      p_announcement_id, v_uid, v_event, v_day, p_link_id,
      nullif(v_target_key, ''), nullif(v_locale, ''), nullif(v_country, '')
    )
    on conflict (announcement_id, user_id, event, event_day, link_id)
      where event in ('link_tapped', 'inline_tapped', 'cta_tapped')
      do update set hits = app_announcement_events.hits + 1
    returning (xmax = 0) into v_inserted;
  else
    insert into public.app_announcement_events (
      announcement_id, user_id, event, event_day, link_id, target_key, locale, country_code
    ) values (
      p_announcement_id, v_uid, v_event, v_day, null, nullif(v_target_key, ''),
      nullif(v_locale, ''), nullif(v_country, '')
    )
    on conflict (announcement_id, user_id, event, event_day)
      where event in ('banner_shown', 'center_opened', 'detail_viewed', 'push_opened')
      do update set hits = app_announcement_events.hits + 1
    returning (xmax = 0) into v_inserted;
  end if;

  -- updated_at, set_updated_at tetikleyicisinin işidir; burada elle yazılmaz.
  if coalesce(v_inserted, false) then
    update public.app_announcements a
    set banner_shows = a.banner_shows + case when v_event = 'banner_shown' then 1 else 0 end,
        detail_views = a.detail_views + case when v_event in ('detail_viewed', 'center_opened') then 1 else 0 end,
        link_taps = a.link_taps + case when v_event in ('link_tapped', 'cta_tapped') then 1 else 0 end,
        inline_taps = a.inline_taps + case when v_event = 'inline_tapped' then 1 else 0 end
    where a.id = p_announcement_id;
  end if;

  return jsonb_build_object('recorded', true, 'unique', coalesce(v_inserted, false), 'event', v_event);
end;
$$;

comment on function public.mark_app_announcement_event(uuid, text, uuid, text, text, text) is
  'Günlük tekilleştirilmiş ölçüm. Yalnızca yeni tekil satırda sayaç artar; tekrarları hits içinde birikir.';

revoke all on function public.mark_app_announcement_event(uuid, text, uuid, text, text, text)
  from public, anon;
grant execute on function public.mark_app_announcement_event(uuid, text, uuid, text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Okundu işaretleme — geri alınamaz (master plan 3. bölüm: "okunan tekrar yeni olmaz")
-- ---------------------------------------------------------------------------

create or replace function public.mark_app_announcements_read(
  p_ids uuid[] default null,
  p_source text default 'detail',
  p_locale text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_locale text;
  v_country text;
  v_registered integer;
  v_last_seen integer;
  v_source text;
  v_ids uuid[];
  v_marked integer := 0;
  v_unread integer := 0;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_source := case lower(btrim(coalesce(p_source, '')))
    when 'banner' then 'banner'
    when 'center' then 'center'
    when 'push' then 'push'
    else 'detail'
  end;

  select c.locale, c.country, c.registered_days, c.last_seen_days
  into v_locale, v_country, v_registered, v_last_seen
  from public.app_announcement_caller_context(p_locale) c;
  v_locale := coalesce(nullif(v_locale, ''), 'en');
  v_country := nullif(v_country, '');

  -- İstenen kimlikler süzülür: görülmeyen veya bu dilde metni olmayan duyuru "okundu"
  -- sayılmaz; istemci id üreterek okunmamış sayacını sıfırlayamaz.
  select array_agg(s.announcement_id) into v_ids
  from (
    select v.announcement_id
    from public.app_announcement_live_ids(
      v_uid, v_locale, v_country, v_registered, v_last_seen, 'all'
    ) v
    where (p_ids is null or v.announcement_id = any (p_ids))
      and public.app_announcement_locale_payload(v.announcement_id, v_locale) is not null
  ) s;

  if v_ids is not null and cardinality(v_ids) > 0 then
    insert into public.app_announcement_reads (announcement_id, user_id, source)
    select x.id, v_uid, v_source from unnest(v_ids) as x(id)
    on conflict (announcement_id, user_id)
      do update set last_read_at = now();
    get diagnostics v_marked = row_count;
  end if;

  select count(*)::integer into v_unread
  from (
    select v.announcement_id
    from public.app_announcement_live_ids(
      v_uid, v_locale, v_country, v_registered, v_last_seen, 'center'
    ) v
    where public.app_announcement_locale_payload(v.announcement_id, v_locale) is not null
      and not exists (
        select 1 from public.app_announcement_reads r
        where r.announcement_id = v.announcement_id and r.user_id = v_uid
      )
  ) s;

  return jsonb_build_object('marked', coalesce(v_marked, 0), 'unread', coalesce(v_unread, 0));
end;
$$;

revoke all on function public.mark_app_announcements_read(uuid[], text, text) from public, anon;
grant execute on function public.mark_app_announcements_read(uuid[], text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Sunucu tarafı banner/merkez ayarları (animasyon önizlemesi ile aynı değerler)
-- ---------------------------------------------------------------------------

create or replace function public.get_app_announcement_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(to_jsonb(s) - 'updated_by', '{}'::jsonb)
  from public.app_announcement_settings s
  where s.id = 1;
$$;

revoke all on function public.get_app_announcement_settings() from public, anon;
grant execute on function public.get_app_announcement_settings() to authenticated;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228730000', 'app_announcements_read_rpc')
on conflict (version) do nothing;
