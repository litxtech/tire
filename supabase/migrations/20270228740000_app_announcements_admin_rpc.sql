-- 2026-12-24 — Global Announcement Center, FAZ 3: mobil admin yazma ve istatistik RPC'leri.
--
-- Panel (5-6-7. bölümler) tabloları DOĞRUDAN yönetmez; her yazma üç kapıdan geçer:
--   1) admin_require('app_announcements.view'|'app_announcements.manage')  → 42501 forbidden
--   2) Şema doğrulamaları: FAZ 1 check'leri + app_announcement_blocks_valid (yapı)
--   3) admin_log → admin_audit_log (değiştirilemez kayıt: önce/sonra + gerekçe)
--
-- Metin içi buton (4A) bütünlüğü burada korunur: çipin KİMLİĞİ app_announcement_links
-- satırıdır, KONUMU ise o dilin metnindeki ⟦token⟧. Yönetici çipi siler veya hedefini
-- değiştirirse 17 dil metnine dokunulmaz. Taslak aşamasında yönlerden biri eksik olabilir
-- (önce metni yazıp sonra buton da oluşturabilir); bu yüzden kayıtta yalnızca UYARI döner,
-- yayınlanma kapısı (app_announcement_publish_checks) onaylı dillerde hedefsiz token
-- bırakmaz. İstemci sahipsiz token'ı düz metne düşürür, kullanıcı "⟦a1⟧" görmez.
--
-- Yayınlama kapısı: İngilizce çeviri onaylanmadan yayına alınamaz (2. bölüm). Zamanı
-- gelmemiş yayın "scheduled" kalır; cron başlama anında AYNI kapıdan geçerek live'a alır.
-- Bu dosya yalnızca yeni nesneleri ekler; mevcut site (web) duyuru RPC'lerine dokunmaz.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Yayın kanca noktası — FAZ 4 gerçek push yazarını bu imza ile ezer
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_notify_publish(p_announcement_id uuid, p_status text)
returns jsonb
language sql
volatile
security definer
set search_path = public, pg_temp
as $$
  -- FAZ 3'te bilinçli no-op: durum geçiren RPC push'a bağımlı olmasın ve çağrı yeri tek
  -- kalsın. FAZ 4 aynı imzada notifications + push_queue yazar.
  select jsonb_build_object('queued', false, 'reason', 'no_push_hook');
$$;

revoke all on function public.app_announcement_notify_publish(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- İç yardımcılar (istemciye kapalı)
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_locale_codes()
returns table (code text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select l.code
  from public.supported_languages l
  where l.active
  order by l.sort_order;
$$;

revoke all on function public.app_announcement_locale_codes() from public, anon, authenticated;

-- Token'ların kullanım haritası: kaynakta mı geçiyor, hangi ÇEVİRİLERDE geçiyor.
create or replace function public.app_announcement_used_tokens(p_announcement_id uuid)
returns table (token text, in_source boolean, locales text[])
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with allb as (
    select a.blocks as b, true as in_source, a.source_locale as loc
    from public.app_announcements a
    where a.id = p_announcement_id
    union all
    select t.blocks, false, t.locale
    from public.app_announcement_translations t
    where t.announcement_id = p_announcement_id
  ),
  hits as (
    select m[1] as tok, ab.in_source, ab.loc
    from allb ab
    cross join lateral regexp_matches(coalesce(ab.b::text, ''), '⟦(a[1-9][0-9]{0,2})⟧', 'g') m
  )
  -- locales Yalnızca çevirileri listeler; kaynak dil in_source ile zaten işaretli.
  select h.tok, bool_or(h.in_source),
         coalesce(array_agg(h.loc order by h.loc) filter (where not h.in_source), '{}'::text[])
  from hits h
  group by h.tok;
$$;

revoke all on function public.app_announcement_used_tokens(uuid) from public, anon, authenticated;

-- Çip/token boşlukları iki yönde:
--   missing  : metinde ⟦token⟧ var, çip satırı yok  → buton düz metne döner
--   orphaned : çip tanımlı, hiçbir dilin metninde yok → buton hiç görünmez
-- approved = dil onaylı (kaynak veya status='completed') mı; kapı yalnızca onu bloklar.
create or replace function public.app_announcement_token_gaps(p_announcement_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
with c as (
  select a.source_locale as locale, true as approved,
         public.app_announcement_inline_tokens(a.blocks)
         || public.app_announcement_cta_tokens(a.blocks) as toks
  from public.app_announcements a
  where a.id = p_announcement_id
  union all
  select t.locale, t.status = 'completed',
         public.app_announcement_inline_tokens(t.blocks)
         || public.app_announcement_cta_tokens(t.blocks)
  from public.app_announcement_translations t
  where t.announcement_id = p_announcement_id
),
u as (
  select c.locale, c.approved, x.tok
  from c
  cross join lateral unnest(c.toks) as x(tok)
  where x.tok is not null
),
have as (
  select array(select l.token from public.app_announcement_links l
               where l.announcement_id = p_announcement_id order by l.token) as toks
)
select jsonb_build_object(
  'missing', coalesce((
    select jsonb_agg(jsonb_build_object('locale', m.locale, 'token', m.tok, 'approved', m.approved)
                     order by m.locale, m.tok)
    from u m, have
    where not (m.tok = any (have.toks))
  ), '[]'::jsonb),
  'orphaned', coalesce((
    select jsonb_agg(jsonb_build_object('token', o.tok) order by o.tok)
    from unnest((select toks from have)) as o(tok)
    where not exists (select 1 from u where u.tok = o.tok)
  ), '[]'::jsonb)
);
$$;

revoke all on function public.app_announcement_token_gaps(uuid) from public, anon, authenticated;

-- Dil kapsama haritası: panelin 2. adımındaki 17 satırlık tablonun verisi.
create or replace function public.app_announcement_coverage(p_announcement_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_object_agg(l.code, jsonb_build_object(
      'status', coalesce(t.status, 'missing'),
      'machine', coalesce(t.machine, false),
      'title', coalesce(t.title, ''),
      'excerpt', coalesce(t.excerpt, ''),
      'blocks', coalesce(t.blocks, '[]'::jsonb),
      'translated_at', t.translated_at,
      'tokens', public.app_announcement_inline_tokens(coalesce(t.blocks, '[]'::jsonb))
    )),
    '{}'::jsonb
  )
  from public.app_announcement_locale_codes() l
  left join public.app_announcement_translations t
    on t.announcement_id = p_announcement_id and t.locale = l.code;
$$;

revoke all on function public.app_announcement_coverage(uuid) from public, anon, authenticated;

-- Yayınlama kapısının ÖZÜ — yetki kontrolü YOKTUR. admin_validate_* ve cron bunu paylaşır;
-- cron'un admin_require'a takılmaması için ayrım zorunludur. Satır yoksa '[]' döner
-- (çağıran taraf "bulunamadı" olarak yorumlar).
create or replace function public.app_announcement_publish_checks(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.app_announcements%rowtype;
  v_gaps jsonb;
  v_bad_hard integer := 0;
  v_bad_soft integer := 0;
  v_orphan integer := 0;
  v_bad_structure integer := 0;
  v_pending integer := 0;
begin
  select * into v_a from public.app_announcements a where a.id = p_id;
  if not found then
    return '[]'::jsonb;
  end if;

  v_gaps := public.app_announcement_token_gaps(p_id);
  select count(*)::integer, count(*) filter (where not (g -> 'approved')::boolean)::integer
  into v_bad_hard, v_bad_soft
  from jsonb_array_elements(v_gaps -> 'missing') g;
  v_orphan := jsonb_array_length(v_gaps -> 'orphaned');

  select count(*)::integer into v_bad_structure
  from public.app_announcement_translations t
  where t.announcement_id = p_id
    and t.status = 'completed'
    and not public.app_announcement_blocks_valid(t.blocks, null);

  select count(*)::integer into v_pending
  from public.app_announcement_translations t
  where t.announcement_id = p_id and t.status = 'machine';

  return jsonb_build_array(
    jsonb_build_object(
      'key', 'source_content', 'level', 'block',
      'ok', jsonb_array_length(v_a.blocks) > 0
            and public.app_announcement_blocks_valid(v_a.blocks, null),
      'detail', 'Kaynak gövde dolu ve blok yapısı geçerli olmalı.'),
    jsonb_build_object(
      'key', 'chips_ready', 'level', 'block', 'ok', v_bad_hard = 0,
      'detail', 'Onaylı dillerin metninde butonu olmayan çip kalırsa o buton çalışmaz.',
      'items', v_gaps -> 'missing'),
    jsonb_build_object(
      'key', 'translations_valid', 'level', 'block', 'ok', v_bad_structure = 0,
      'detail', 'Onaylı çevirilerden birinin blok yapısı bozuk.'),
    jsonb_build_object(
      'key', 'english_ready', 'level', 'block',
      'ok', v_a.source_locale = 'en' or exists (
        select 1 from public.app_announcement_translations t
        where t.announcement_id = p_id and t.locale = 'en' and t.status = 'completed'),
      'detail', 'İngilizce çeviri onaylanmadan yayına alınamaz; eksik dil İngilizceye düşer.'),
    jsonb_build_object(
      'key', 'surface', 'level', 'block', 'ok', v_a.show_in_banner or v_a.show_in_center,
      'detail', 'En az bir görünüme (banner veya merkez) açık olmalı.'),
    jsonb_build_object(
      'key', 'window', 'level', 'block', 'ok', v_a.ends_at is null or v_a.ends_at > now(),
      'detail', 'Bitiş zamanı geçmiş duyuru yayına alınamaz.'),
    jsonb_build_object(
      'key', 'chip_unused', 'level', 'warn', 'ok', v_orphan = 0,
      'detail', 'Tanımlı ama hiçbir metinde kullanılmayan çip var; o buton görünmez.',
      'items', v_gaps -> 'orphaned'),
    jsonb_build_object(
      'key', 'chip_draft_locale', 'level', 'warn', 'ok', v_bad_soft = 0,
      'detail', 'Onay bekleyen çeviride hedefsiz çip var; o dil İngilizce görür.'),
    jsonb_build_object(
      'key', 'machine_pending', 'level', 'warn', 'ok', v_pending = 0,
      'detail', 'Onay bekleyen makine çevirisi var; yayınlanırsa o dil İngilizceye düşer.'),
    jsonb_build_object(
      'key', 'cover', 'level', 'warn', 'ok', v_a.cover_url is not null or v_a.category = 'general',
      'detail', 'Kapak görseli kampanya/etkinlik banner''ında yüksekliği korur.'),
    jsonb_build_object(
      'key', 'push', 'level', 'warn', 'ok', not v_a.push_enabled or v_a.urgency <> 'normal',
      'detail', 'Push normal öncelikli duyuruda önerilmez.')
  );
end;
$$;

revoke all on function public.app_announcement_publish_checks(uuid) from public, anon, authenticated;

-- Yardımcı: engel sayısı (aynı mantığın tek kaynağı; durum RPC'si ve cron buradan okur).
create or replace function public.app_announcement_blocking_count(p_id uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::integer
  from jsonb_array_elements(public.app_announcement_publish_checks(p_id)) c
  where c ->> 'level' = 'block' and not (c ->> 'ok')::boolean;
$$;

revoke all on function public.app_announcement_blocking_count(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Liste + panel toplamları (5. bölüm "Duyuru Yönetimi" başlıkları)
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_app_announcements(
  p_status text default null,
  p_category text default null,
  p_q text default null,
  p_limit integer default 40,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_category text := lower(btrim(coalesce(p_category, '')));
  v_q text := lower(btrim(coalesce(p_q, '')));
  v_limit integer := greatest(1, least(coalesce(p_limit, 40), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  perform public.admin_require('app_announcements.view');

  return (
    with filtered as (
      select a.id, a.status
      from public.app_announcements a
      where (v_status = '' or a.status = v_status)
        and (v_category = '' or a.category = v_category)
        and (v_q = '' or lower(a.code) like '%' || v_q || '%' or lower(a.title) like '%' || v_q || '%')
    ),
    ranked as (
      select f.id,
             row_number() over (
               order by
                 case when f.status = 'live' then 0 when f.status = 'scheduled' then 1
                      when f.status = 'draft' then 2 when f.status = 'paused' then 3 else 4 end,
                 (f.status = 'live') desc,
                 a0.urgency = 'urgent' desc,
                 a0.weight asc,
                 a0.starts_at desc
             ) as ord
      from filtered f
      join public.app_announcements a0 on a0.id = f.id
    ),
    cards as (
      select r.ord,
        jsonb_build_object(
          'id', a.id,
          'code', a.code,
          'category', a.category,
          'status', a.status,
          'urgency', a.urgency,
          'weight', a.weight,
          'source_locale', a.source_locale,
          'title', a.title,
          'excerpt', a.excerpt,
          'cover_url', a.cover_url,
          'show_in_banner', a.show_in_banner,
          'show_in_center', a.show_in_center,
          'push_enabled', a.push_enabled,
          'starts_at', a.starts_at,
          'ends_at', a.ends_at,
          'published_at', a.published_at,
          'created_at', a.created_at,
          'updated_at', a.updated_at,
          'banner_shows', a.banner_shows,
          'detail_views', a.detail_views,
          'link_taps', a.link_taps,
          'inline_taps', a.inline_taps,
          'readers', (select count(*)::integer from public.app_announcement_reads x where x.announcement_id = a.id),
          'chips', (select count(*)::integer from public.app_announcement_links x where x.announcement_id = a.id and x.enabled),
          -- Yayında olan satır kapıyı zaten geçmiştir; engel sayımı yalnızca bekleyen
          -- durumlarda hesaplanır (her satır 11 kontrol eder, liste 40 satıra kadar çıkabilir).
          'blocking', case when a.status in ('draft', 'scheduled', 'paused')
                           then public.app_announcement_blocking_count(a.id) end,
          'translations', (
            select jsonb_build_object(
              'completed', count(*) filter (where t.status = 'completed')::integer,
              'machine', count(*) filter (where t.status = 'machine')::integer,
              'draft', count(*) filter (where t.status = 'draft')::integer,
              'total', (select count(*)::integer from public.app_announcement_locale_codes())
            )
            from public.app_announcement_translations t
            where t.announcement_id = a.id
          )
        ) as card
      from ranked r
      join public.app_announcements a on a.id = r.id
      where r.ord between v_offset + 1 and v_offset + v_limit
    )
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(c.card order by c.ord) from cards c), '[]'::jsonb),
      'limit', v_limit,
      'offset', v_offset,
      'total', (select count(*)::integer from ranked),
      'summary', (
        select jsonb_build_object(
          'total', count(*)::integer,
          'live', count(*) filter (where a.status = 'live')::integer,
          'scheduled', count(*) filter (where a.status = 'scheduled')::integer,
          'draft', count(*) filter (where a.status = 'draft')::integer,
          'paused', count(*) filter (where a.status = 'paused')::integer,
          'expired', count(*) filter (where a.status = 'expired')::integer,
          'archived', count(*) filter (where a.status = 'archived')::integer,
          'push_on', count(*) filter (where a.push_enabled and a.status = 'live')::integer,
          'pending_machine', (select count(*)::integer from public.app_announcement_translations t where t.status = 'machine'),
          'banner_shows', coalesce(sum(a.banner_shows), 0),
          'detail_views', coalesce(sum(a.detail_views), 0),
          'link_taps', coalesce(sum(a.link_taps), 0),
          'inline_taps', coalesce(sum(a.inline_taps), 0),
          'readers', (select count(distinct r.user_id)::integer from public.app_announcement_reads r),
          'locales', (select count(*)::integer from public.app_announcement_locale_codes())
        )
        from public.app_announcements a
        where a.status <> 'archived'
      )
    )
  );
end;
$$;

revoke all on function public.admin_list_app_announcements(text, text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_app_announcements(text, text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Tek duyurunun tam kaydı — sihirbazın tüm adımları bu yükü okur
-- ---------------------------------------------------------------------------

create or replace function public.admin_get_app_announcement(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
begin
  perform public.admin_require('app_announcements.view');

  select to_jsonb(a) || jsonb_build_object(
    'links', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'token', l.token, 'kind', l.kind, 'target_kind', l.target_kind,
        'target_key', l.target_key, 'target_route', l.target_route, 'url', l.url,
        'labels', l.labels, 'style', l.style, 'icon', l.icon, 'position', l.position,
        'enabled', l.enabled
      ) order by l.kind = 'inline' desc, l.position asc, l.token asc), '[]'::jsonb)
      from public.app_announcement_links l
      where l.announcement_id = a.id
    ),
    'media', public.app_announcement_media_rows(a.id),
    -- Kaynak dil, panelin 17 satırlık tablosunda "source" olarak yer alır. || sağdaki
    -- tarafı kazanır: bu yüzden coverage ÖNCE gelir, kaynak satırı onun üstüne yazılır.
    'coverage', public.app_announcement_coverage(a.id) || jsonb_build_object(
      a.source_locale, jsonb_build_object(
        'status', 'source', 'machine', false,
        'title', a.title, 'excerpt', coalesce(a.excerpt, ''), 'blocks', a.blocks,
        'tokens', public.app_announcement_inline_tokens(a.blocks), 'translated_at', null
      )
    ),
    'used_tokens', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'token', u.token, 'in_source', u.in_source, 'locales', u.locales
      ) order by u.token), '[]'::jsonb)
      from public.app_announcement_used_tokens(a.id) u
    ),
    'gaps', public.app_announcement_token_gaps(a.id),
    'checks', public.app_announcement_publish_checks(a.id),
    'blocking', public.app_announcement_blocking_count(a.id),
    'metrics', jsonb_build_object(
      'banner_shows', a.banner_shows,
      'detail_views', a.detail_views,
      'link_taps', a.link_taps,
      'inline_taps', a.inline_taps,
      'readers', (select count(*)::integer from public.app_announcement_reads r where r.announcement_id = a.id)
    ),
    'audit', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'action', x.action, 'actor', x.actor_id, 'created_at', x.created_at, 'reason', x.reason
      ) order by x.created_at desc), '[]'::jsonb)
      from (
        select g.action, g.actor_id, g.created_at, g.reason
        from public.admin_audit_log g
        where g.entity = 'app_announcements' and g.entity_id = a.id::text
        order by g.created_at desc
        limit 12
      ) x
    )
  )
  into v_row
  from public.app_announcements a
  where a.id = p_id;

  if v_row is null then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

revoke all on function public.admin_get_app_announcement(uuid) from public, anon;
grant execute on function public.admin_get_app_announcement(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 1. adım: temel bilgi + kaynak dil metni + hedef kitle + yayın ayarları
-- ---------------------------------------------------------------------------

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
  p_ends_at timestamptz default null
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
      audience, starts_at, ends_at, created_by, updated_by
    ) values (
      gen_random_uuid(), v_code, v_category, v_urgency, v_weight::smallint, v_locale, v_title, v_excerpt, v_blocks,
      v_cover, nullif(v_kind, ''), v_video, p_show_in_banner, p_show_in_center, p_push_enabled,
      v_audience, p_starts_at, p_ends_at, auth.uid(), auth.uid()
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
  boolean, boolean, boolean, jsonb, timestamptz, timestamptz
) from public, anon;
grant execute on function public.admin_save_app_announcement(
  uuid, text, text, text, smallint, text, text, text, jsonb, text, text, text,
  boolean, boolean, boolean, jsonb, timestamptz, timestamptz
) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. adım: dil ve çeviri. Makine çevirisi onaylanmadan "completed" olamaz.
-- ---------------------------------------------------------------------------

create or replace function public.admin_upsert_app_announcement_translation(
  p_id uuid,
  p_locale text,
  p_title text default null,
  p_excerpt text default null,
  p_blocks jsonb default '[]'::jsonb,
  p_status text default 'draft',
  p_machine boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_locale text := lower(btrim(coalesce(p_locale, '')));
  v_status text := lower(btrim(coalesce(p_status, 'draft')));
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_excerpt text := nullif(btrim(coalesce(p_excerpt, '')), '');
  v_blocks jsonb := coalesce(p_blocks, '[]'::jsonb);
  v_machine boolean := coalesce(p_machine, false);
  v_a public.app_announcements%rowtype;
  v_before jsonb;
  v_unknown jsonb;
begin
  perform public.admin_require('app_announcements.manage');

  select * into v_a from public.app_announcements a where a.id = p_id for update;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if v_a.status = 'archived' then
    raise exception 'announcement_archived' using errcode = '22023';
  end if;
  -- Kaynak dil tek yerden yönetilir; iki kopya sürüm doğmasın.
  if v_locale = v_a.source_locale then
    raise exception 'edit_source_locale_in_content' using errcode = '22023';
  end if;
  if not exists (select 1 from public.supported_languages l where l.code = v_locale and l.active) then
    raise exception 'invalid_target_locale' using errcode = '22023';
  end if;
  if v_status not in ('completed', 'draft', 'machine', 'missing') then
    raise exception 'invalid_translation_status' using errcode = '22023';
  end if;
  if char_length(coalesce(v_excerpt, '')) = 1 then
    v_excerpt := null;
  end if;
  if v_excerpt is not null and char_length(v_excerpt) > 180 then
    raise exception 'invalid_translation_excerpt' using errcode = '22023';
  end if;
  if not public.app_announcement_blocks_valid(v_blocks, null) then
    raise exception 'invalid_translation_blocks' using errcode = '22023';
  end if;

  if v_status = 'completed' then
    if v_title is null or char_length(v_title) < 2 or char_length(v_title) > 90 then
      raise exception 'translation_title_required' using errcode = '22023';
    end if;
    if jsonb_array_length(v_blocks) = 0 then
      raise exception 'translation_blocks_required' using errcode = '22023';
    end if;
    if v_machine then
      raise exception 'machine_needs_review' using errcode = '22023';
    end if;
  end if;
  if v_status = 'missing' then
    v_title := null;
    v_excerpt := null;
    v_blocks := '[]'::jsonb;
    v_machine := false;
  end if;

  select to_jsonb(t) into v_before
  from public.app_announcement_translations t
  where t.announcement_id = p_id and t.locale = v_locale;

  -- Onaylanan dilde hedefsiz çip kalmışsa engel burada değil kapıda; panel token'ları
  -- döndürür ve 4. adıma "bu butonu oluştur" der.
  select coalesce(jsonb_agg(jsonb_build_object('token', t.tok) order by t.tok), '[]'::jsonb)
  into v_unknown
  from unnest(public.app_announcement_inline_tokens(v_blocks)
             || public.app_announcement_cta_tokens(v_blocks)) t(tok)
  where t.tok is not null
    and not exists (
      select 1 from public.app_announcement_links l
      where l.announcement_id = p_id and l.token = t.tok
    );

  insert into public.app_announcement_translations (
    announcement_id, locale, title, excerpt, blocks, status, machine,
    translated_at, reviewed_by, updated_at, updated_by
  ) values (
    p_id, v_locale, v_title, v_excerpt, v_blocks, v_status, v_machine,
    now(),
    case when v_status = 'completed' then auth.uid() else null end,
    now(), auth.uid()
  )
  on conflict (announcement_id, locale) do update
  set title = excluded.title,
      excerpt = excluded.excerpt,
      blocks = excluded.blocks,
      status = excluded.status,
      machine = excluded.machine,
      translated_at = now(),
      reviewed_by = case when excluded.status = 'completed' then auth.uid()
                         else public.app_announcement_translations.reviewed_by end,
      updated_at = now(),
      updated_by = auth.uid();

  perform public.admin_log('app_announcement.translation.save', 'app_announcements', p_id::text,
    case when v_before is null then null
         else v_before - 'updated_at' - 'updated_by' - 'translated_at' end,
    jsonb_build_object('locale', v_locale, 'status', v_status, 'machine', v_machine,
                       'title', v_title, 'blocks', jsonb_array_length(v_blocks)),
    null);

  return jsonb_build_object(
    'id', p_id,
    'locale', v_locale,
    'status', v_status,
    'tokens', public.app_announcement_inline_tokens(v_blocks),
    'unknown_tokens', v_unknown,
    'gaps', public.app_announcement_token_gaps(p_id),
    'coverage', public.app_announcement_coverage(p_id),
    'blocking', public.app_announcement_blocking_count(p_id)
  );
end;
$$;

revoke all on function public.admin_upsert_app_announcement_translation(uuid, text, text, text, jsonb, text, boolean) from public, anon;
grant execute on function public.admin_upsert_app_announcement_translation(uuid, text, text, text, jsonb, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. adım: çipler ve bağlantılar — toplu değişim (sil + sırayla yaz)
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_app_announcement_links(p_id uuid, p_links jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.app_announcements%rowtype;
  v_item jsonb;
  v_token text;
  v_kind text;
  v_target_kind text;
  v_route text;
  v_url text;
  v_target_key text;
  v_icon text;
  v_style text;
  v_pos integer;
  v_seen text[] := '{}'::text[];
  v_before jsonb;
  v_gaps jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_index smallint := 0;
begin
  perform public.admin_require('app_announcements.manage');

  select * into v_a from public.app_announcements a where a.id = p_id for update;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if v_a.status = 'archived' then
    raise exception 'announcement_archived' using errcode = '22023';
  end if;
  if jsonb_typeof(p_links) <> 'array' or jsonb_array_length(p_links) > 12 then
    raise exception 'invalid_link_payload' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(to_jsonb(l) - 'id' - 'announcement_id' - 'created_at' - 'updated_at'), '[]'::jsonb)
  into v_before
  from public.app_announcement_links l
  where l.announcement_id = p_id;

  delete from public.app_announcement_links l where l.announcement_id = p_id;

  v_index := 0;
  for v_item in select * from jsonb_array_elements(p_links) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_link_payload' using errcode = '22023';
    end if;

    v_token := lower(btrim(coalesce(v_item ->> 'token', '')));
    v_kind := lower(btrim(coalesce(v_item ->> 'kind', 'link')));
    v_target_kind := lower(btrim(coalesce(v_item ->> 'target_kind', 'route')));
    v_route := nullif(btrim(coalesce(v_item ->> 'target_route', '')), '');
    v_url := nullif(btrim(coalesce(v_item ->> 'url', '')), '');
    v_target_key := nullif(lower(btrim(coalesce(v_item ->> 'target_key', ''))), '');
    v_icon := nullif(btrim(coalesce(v_item ->> 'icon', '')), '');
    v_style := coalesce(nullif(lower(btrim(coalesce(v_item ->> 'style', ''))), ''), 'pill');
    v_index := v_index + 1;
    -- Sıra dizi pozisyonundan gelir: panel sürükleyip bırakınca dizi zaten yeniden yazılır,
    -- payload'daki pozisyon iki çipte aynı gelirse (announcement_id, position) çarpışır.
    v_pos := v_index::integer;

    if v_token !~ '^a[1-9][0-9]{0,2}$' then
      raise exception 'invalid_chip_token' using errcode = '22023';
    end if;
    if v_token = any (v_seen) then
      raise exception 'duplicate_chip_token' using errcode = '22023';
    end if;
    v_seen := array_append(v_seen, v_token);

    if v_kind not in ('inline', 'cta', 'link') then
      raise exception 'invalid_link_kind' using errcode = '22023';
    end if;
    if v_target_kind not in ('route', 'in_app_web', 'external') then
      raise exception 'invalid_link_target_kind' using errcode = '22023';
    end if;
    if jsonb_typeof(coalesce(v_item -> 'labels', '{}'::jsonb)) <> 'object' then
      raise exception 'invalid_link_labels' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_each_text(coalesce(v_item -> 'labels', '{}'::jsonb)) e
      where char_length(btrim(e.value)) > 40
    ) then
      raise exception 'link_label_too_long' using errcode = '22023';
    end if;
    if v_style not in ('pill', 'underline', 'soft') then
      raise exception 'invalid_link_style' using errcode = '22023';
    end if;
    if v_icon is not null and v_icon !~ '^[a-z0-9_-]{1,40}$' then
      raise exception 'invalid_link_icon' using errcode = '22023';
    end if;
    if (v_item ? 'enabled') and jsonb_typeof(v_item -> 'enabled') <> 'boolean' then
      raise exception 'invalid_link_payload' using errcode = '22023';
    end if;

    if v_target_kind = 'route' and (v_route is null or v_target_key is null or v_url is not null) then
      raise exception 'route_target_required' using errcode = '22023';
    end if;
    if v_target_kind in ('in_app_web', 'external') and (v_url is null or v_route is not null) then
      raise exception 'web_target_required' using errcode = '22023';
    end if;
    if v_route is not null and not (
      v_route ~ '^/[A-Za-z0-9_/?=&.#-]{1,199}$' and v_route not like '%[%'
    ) then
      raise exception 'invalid_target_route' using errcode = '22023';
    end if;
    if v_url is not null and not (
      v_url ~ '^https://' and v_url !~ '[[:space:]]' and char_length(v_url) between 12 and 500
    ) then
      raise exception 'invalid_media_url' using errcode = '22023';
    end if;
    if v_target_key is not null and v_target_key !~ '^[a-z][a-z0-9_.]{1,63}$' then
      raise exception 'invalid_target_key' using errcode = '22023';
    end if;

    insert into public.app_announcement_links (
      announcement_id, token, kind, target_kind, target_key, target_route, url,
      labels, style, icon, position, enabled
    ) values (
      p_id, v_token, v_kind, v_target_kind, v_target_key, v_route, v_url,
      coalesce(v_item -> 'labels', '{}'::jsonb), v_style, v_icon, v_pos::smallint,
      coalesce((v_item ->> 'enabled')::boolean, true)
    );
  end loop;

  v_gaps := public.app_announcement_token_gaps(p_id);
  if jsonb_array_length(v_gaps -> 'missing') > 0 then
    v_warnings := v_warnings || jsonb_build_object(
      'key', 'chip_target_missing', 'items', v_gaps -> 'missing');
  end if;
  if jsonb_array_length(v_gaps -> 'orphaned') > 0 then
    v_warnings := v_warnings || jsonb_build_object(
      'key', 'chip_text_orphaned', 'items', v_gaps -> 'orphaned');
  end if;

  perform public.admin_log('app_announcement.links', 'app_announcements', p_id::text,
    jsonb_build_object('links', v_before),
    jsonb_build_object('count', cardinality(v_seen), 'tokens', v_seen, 'gaps', v_gaps),
    null);

  return jsonb_build_object(
    'id', p_id,
    'links', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'token', l.token, 'kind', l.kind, 'target_kind', l.target_kind,
        'target_key', l.target_key, 'target_route', l.target_route, 'url', l.url,
        'labels', l.labels, 'style', l.style, 'icon', l.icon, 'position', l.position,
        'enabled', l.enabled
      ) order by l.position asc, l.token asc), '[]'::jsonb)
      from public.app_announcement_links l
      where l.announcement_id = p_id
    ),
    'warnings', v_warnings,
    'gaps', v_gaps,
    'checks', public.app_announcement_publish_checks(p_id)
  );
end;
$$;

revoke all on function public.admin_set_app_announcement_links(uuid, jsonb) from public, anon;
grant execute on function public.admin_set_app_announcement_links(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. adım: medya — yüklemeler mevcut R2/Cloudflare uyarısında yapılır, adres saklanır
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_app_announcement_media(p_id uuid, p_media jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_url text;
  v_poster text;
  v_kind text;
  v_count integer := 0;
  v_before jsonb;
begin
  perform public.admin_require('app_announcements.manage');

  if not exists (select 1 from public.app_announcements a where a.id = p_id) then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_media) <> 'array' or jsonb_array_length(p_media) > 10 then
    raise exception 'invalid_media_payload' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(to_jsonb(m) - 'id' - 'announcement_id' - 'created_at'), '[]'::jsonb)
  into v_before
  from public.app_announcement_media m
  where m.announcement_id = p_id;

  delete from public.app_announcement_media m where m.announcement_id = p_id;

  for v_item in select * from jsonb_array_elements(p_media) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_media_payload' using errcode = '22023';
    end if;
    v_url := nullif(btrim(coalesce(v_item ->> 'url', '')), '');
    v_poster := nullif(btrim(coalesce(v_item ->> 'poster_url', '')), '');
    v_kind := lower(btrim(coalesce(v_item ->> 'kind', 'image')));

    if v_url is null or not (v_url ~ '^https://' and v_url !~ '[[:space:]]' and char_length(v_url) between 12 and 500) then
      raise exception 'invalid_media_url' using errcode = '22023';
    end if;
    if v_poster is not null and not (v_poster ~ '^https://' and v_poster !~ '[[:space:]]' and char_length(v_poster) between 12 and 500) then
      raise exception 'invalid_media_url' using errcode = '22023';
    end if;
    if v_kind not in ('image', 'video') then
      raise exception 'invalid_media_kind' using errcode = '22023';
    end if;

    -- Sıra dizinin kendisinden gelir; payload pozisyonları çarpışıp (announcement_id,
    -- position) unique ihlali üretmesin.
    v_count := v_count + 1;

    insert into public.app_announcement_media (
      announcement_id, kind, url, poster_url, alt, mime, bytes, width, height, position
    ) values (
      p_id, v_kind, v_url, v_poster,
      nullif(left(btrim(coalesce(v_item ->> 'alt', '')), 160), ''),
      nullif(left(btrim(coalesce(v_item ->> 'mime', '')), 100), ''),
      nullif(coalesce(v_item ->> 'bytes', '0')::integer, 0),
      nullif(coalesce(v_item ->> 'width', '0')::integer, 0)::smallint,
      nullif(coalesce(v_item ->> 'height', '0')::integer, 0)::smallint,
      v_count::smallint
    );
  end loop;

  perform public.admin_log('app_announcement.media', 'app_announcements', p_id::text,
    jsonb_build_object('media', v_before), jsonb_build_object('count', v_count), null);

  return jsonb_build_object('id', p_id, 'media', public.app_announcement_media_rows(p_id));
end;
$$;

revoke all on function public.admin_set_app_announcement_media(uuid, jsonb) from public, anon;
grant execute on function public.admin_set_app_announcement_media(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Yayınlama kontrol listesi ve durum geçişi
-- ---------------------------------------------------------------------------

create or replace function public.admin_validate_app_announcement(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_checks jsonb;
begin
  perform public.admin_require('app_announcements.view');

  v_checks := public.app_announcement_publish_checks(p_id);
  if jsonb_typeof(v_checks) <> 'array' or jsonb_array_length(v_checks) = 0 then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'id', p_id,
    'checks', v_checks,
    'blocking', public.app_announcement_blocking_count(p_id),
    'publishable', public.app_announcement_blocking_count(p_id) = 0,
    'gaps', public.app_announcement_token_gaps(p_id),
    'coverage', public.app_announcement_coverage(p_id)
  );
end;
$$;

revoke all on function public.admin_validate_app_announcement(uuid) from public, anon;
grant execute on function public.admin_validate_app_announcement(uuid) to authenticated;

create or replace function public.admin_set_app_announcement_status(
  p_id uuid,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.app_announcements%rowtype;
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_blocking integer;
  v_hook jsonb;
begin
  perform public.admin_require('app_announcements.manage');

  select * into v_a from public.app_announcements a where a.id = p_id for update;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if v_status not in ('draft', 'scheduled', 'live', 'paused', 'archived') then
    raise exception 'invalid_announcement_status' using errcode = '22023';
  end if;
  -- 'expired' cron'un verdiği durumdur; panel geri almayı draft/scheduled ile yapar.
  if v_a.status = 'archived' and v_status <> 'draft' then
    raise exception 'announcement_archived' using errcode = '22023';
  end if;
  -- Yayından alma ve silme izi: gerekçe denetim kaydında okunabilir olmalı.
  if v_status in ('paused', 'archived') and char_length(coalesce(v_reason, '')) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  v_blocking := public.app_announcement_blocking_count(p_id);

  if v_status = 'live' then
    if v_blocking > 0 then
      raise exception 'announcement_not_publishable' using errcode = '22023';
    end if;
    -- Zamanı gelmemiş yayın yayına zorlanamaz: planlanan olarak kalır (7. bölüm).
    if v_a.starts_at > now() then
      v_status := 'scheduled';
    end if;
  elsif v_status = 'scheduled' and v_a.starts_at <= now() then
    raise exception 'start_time_passed' using errcode = '22023';
  end if;

  update public.app_announcements a
  set status = v_status,
      published_at = case when v_status = 'live' then coalesce(a.published_at, now()) else a.published_at end,
      archived_at = case when v_status = 'archived' then now() else a.archived_at end,
      updated_by = auth.uid()
  where a.id = p_id;

  if v_status = 'live' then
    v_hook := public.app_announcement_notify_publish(p_id, 'live');
  end if;

  perform public.admin_log('app_announcement.status', 'app_announcements', p_id::text,
    jsonb_build_object('status', v_a.status, 'published_at', v_a.published_at,
                       'push_enabled', v_a.push_enabled),
    jsonb_build_object('status', v_status, 'push', v_hook),
    left(coalesce(v_reason, ''), 500));

  return jsonb_build_object(
    'id', p_id,
    'status', v_status,
    'blocking', v_blocking,
    'push', v_hook,
    'validation', jsonb_build_object(
      'checks', public.app_announcement_publish_checks(p_id),
      'publishable', v_blocking = 0)
  );
end;
$$;

revoke all on function public.admin_set_app_announcement_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_app_announcement_status(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Silme: yalnızca yayında olmayan kayıt; gerekçe zorunlu; alt satırlar cascade
-- ---------------------------------------------------------------------------

create or replace function public.admin_delete_app_announcement(p_id uuid, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.app_announcements%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('app_announcements.manage');

  if char_length(coalesce(v_reason, '')) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_a from public.app_announcements a where a.id = p_id for update;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if v_a.status in ('live', 'scheduled') then
    raise exception 'announcement_still_published' using errcode = '55000';
  end if;

  delete from public.app_announcements a where a.id = p_id;

  perform public.admin_log('app_announcement.delete', 'app_announcements', p_id::text,
    jsonb_build_object('code', v_a.code, 'status', v_a.status, 'title', v_a.title,
                       'banner_shows', v_a.banner_shows, 'detail_views', v_a.detail_views),
    null, left(v_reason, 500));

  return jsonb_build_object('id', p_id, 'deleted', true);
end;
$$;

revoke all on function public.admin_delete_app_announcement(uuid, text) from public, anon;
grant execute on function public.admin_delete_app_announcement(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 11. bölüm istatistikleri — "tekil" ve "ham" ayrı raporlanır
-- ---------------------------------------------------------------------------

create or replace function public.admin_app_announcement_stats(p_id uuid, p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 30), 180));
  v_a public.app_announcements%rowtype;
begin
  perform public.admin_require('app_announcements.view');

  select * into v_a from public.app_announcements a where a.id = p_id;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'id', p_id,
    'days', v_days,
    'counters', jsonb_build_object(
      'banner_shows', v_a.banner_shows,
      'detail_views', v_a.detail_views,
      'link_taps', v_a.link_taps,
      'inline_taps', v_a.inline_taps,
      'readers', (select count(*)::integer from public.app_announcement_reads r where r.announcement_id = p_id)
    ),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'event', e.event, 'unique_user_days', e.uniq, 'raw_hits', e.raw_hits
      ) order by e.event)
      from (
        select ev.event, count(*)::integer as uniq, sum(ev.hits)::integer as raw_hits
        from public.app_announcement_events ev
        where ev.announcement_id = p_id and ev.event_day >= (current_date - v_days)
        group by ev.event
      ) e
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', d.event_day, 'event', d.event, 'unique_user_days', d.uniq, 'raw_hits', d.raw_hits
      ) order by d.event_day, d.event)
      from (
        select ev.event_day, ev.event, count(*)::integer as uniq, sum(ev.hits)::integer as raw_hits
        from public.app_announcement_events ev
        where ev.announcement_id = p_id and ev.event_day >= (current_date - v_days)
        group by ev.event_day, ev.event
      ) d
    ), '[]'::jsonb),
    -- Çip bazında kırılım: "metin içi butona gerçekten basılıyor mu" sorusunun cevabı.
    'chips', coalesce((
      select jsonb_agg(jsonb_build_object(
        'token', c.token, 'kind', c.kind, 'target_key', c.target_key, 'enabled', c.enabled,
        'unique_user_days', c.uniq, 'raw_hits', c.raw_hits
      ) order by c.raw_hits desc, c.token)
      from (
        select l.token, l.kind, l.enabled, max(l.target_key) as target_key,
               count(ev.id)::integer as uniq, coalesce(sum(ev.hits), 0)::integer as raw_hits
        from public.app_announcement_links l
        left join public.app_announcement_events ev
          on ev.link_id = l.id and ev.event_day >= (current_date - v_days)
        where l.announcement_id = p_id
        group by l.token, l.kind, l.enabled
      ) c
    ), '[]'::jsonb),
    'locales', coalesce((
      select jsonb_agg(jsonb_build_object('locale', k.locale, 'uniques', k.uniq) order by k.uniq desc)
      from (
        select coalesce(ev.locale, 'unknown') as locale, count(*)::integer as uniq
        from public.app_announcement_events ev
        where ev.announcement_id = p_id and ev.event_day >= (current_date - v_days)
        group by 1
      ) k
    ), '[]'::jsonb),
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object('country', k.country_code, 'uniques', k.uniq) order by k.uniq desc)
      from (
        select coalesce(ev.country_code, 'unknown') as country_code, count(*)::integer as uniq
        from public.app_announcement_events ev
        where ev.announcement_id = p_id and ev.event_day >= (current_date - v_days)
        group by 1
      ) k
    ), '[]'::jsonb),
    'readers_by_source', coalesce((
      select jsonb_agg(jsonb_build_object('source', r.source, 'readers', r.uniq) order by r.uniq desc)
      from (
        select coalesce(r.source, 'detail') as source, count(*)::integer as uniq
        from public.app_announcement_reads r
        where r.announcement_id = p_id
        group by 1
      ) r
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_app_announcement_stats(uuid, integer) from public, anon;
grant execute on function public.admin_app_announcement_stats(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. bölüm ayarları — animasyon simülasyon paneliyle AYNI değerler yazılır
-- ---------------------------------------------------------------------------

create or replace function public.admin_get_app_announcement_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
begin
  perform public.admin_require('app_announcements.view');

  select to_jsonb(s) into v_row from public.app_announcement_settings s where s.id = 1;
  if v_row is null then
    raise exception 'settings_missing' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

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
                  'fallback_to_source');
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
      when e.key in ('animation_style', 'transition')
        then jsonb_typeof(e.value) <> 'string' or btrim(e.value #>> '{}') = ''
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

revoke all on function public.admin_get_app_announcement_settings() from public, anon;
grant execute on function public.admin_get_app_announcement_settings() to authenticated;
revoke all on function public.admin_set_app_announcement_settings(jsonb) from public, anon;
grant execute on function public.admin_set_app_announcement_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Zaman penceresi işi: scheduled -> live, live -> expired.
-- Cron olmasa da kullanıcı doğru listeyi görür (FAZ 2 starts_at/ends_at süzer); iş
-- yalnızca panelin durum etiketini ve planlı yayının push'unu gerçek zamana bağlar.
-- ---------------------------------------------------------------------------

create or replace function public.expire_app_announcements()
returns integer
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_done integer := 0;
  v_rows integer := 0;
  v_row record;
begin
  update public.app_announcements a
  set status = 'expired'
  where a.status = 'live' and a.ends_at is not null and a.ends_at <= now();
  get diagnostics v_rows = row_count;
  v_done := v_done + v_rows;

  for v_row in
    select a.id
    from public.app_announcements a
    where a.status = 'scheduled' and a.starts_at <= now()
    order by a.starts_at
    limit 20
    for update skip locked
  loop
    -- Zamanı gelen yayın da yayınlama kapısından geçer; kapıyı atlatamaz. Engel varsa
    -- "scheduled" kalır ve panel blokları gösterir.
    if public.app_announcement_blocking_count(v_row.id) = 0 then
      update public.app_announcements a
      set status = 'live',
          published_at = coalesce(a.published_at, now())
      where a.id = v_row.id;
      get diagnostics v_rows = row_count;
      v_done := v_done + v_rows;

      if v_rows > 0 then
        perform public.app_announcement_notify_publish(v_row.id, 'live');
        perform public.admin_log('app_announcement.status', 'app_announcements', v_row.id::text,
          jsonb_build_object('status', 'scheduled'), jsonb_build_object('status', 'live'),
          'cron: yayın zamanı geldi');
      end if;
    end if;
  end loop;

  return v_done;
end;
$$;

revoke all on function public.expire_app_announcements() from public, anon, authenticated;
grant execute on function public.expire_app_announcements() to service_role;

comment on function public.expire_app_announcements() is
  'pg_cron dakikada bir çağırır; pg_cron yoksa göç yine başarılıdır ve okuma RPC''leri pencereyi zaten süzer.';

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron kurulu değil; expire_app_announcements zamanlanmadı.';
    return;
  end if;
  begin
    perform cron.unschedule('expire_app_announcements');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'expire_app_announcements',
    '* * * * *',
    $job$select public.expire_app_announcements();$job$
  );
exception when others then
  raise notice 'expire_app_announcements zamanlanamadı: %', sqlerrm;
end;
$$;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228740000', 'app_announcements_admin_rpc')
on conflict (version) do nothing;
