-- 2026-12-24 — Global Announcement Center, FAZ 4: yayınlandığında push + zil kaydı.
--
-- 8. bölümün iki koşulu birlikte çalışır:
--   a) Yönetici o duyuru için push İSTEMELİ (app_announcements.push_enabled),
--   b) Kullanıcı duyuru bildirimlerini KAPATMAMIŞ OLMALI (push_preferences.announcements)
--      ve cihazı etkin olmalı (push_devices.disabled = false).
--
-- Mevcut altyapı AYNEN kullanılır: notifications (kind='system', data.deep_link) ve
-- push_queue (dedupe_key unique, Cloudflare işçisi next_attempt_at <= now() ile çeker).
-- Yeni tablo yok, mevcut sistemlerde kolon/sözleşme değişikliği yok; FAZ 3'ün kanca
-- imzası aynı kalır, çağıran taraf
-- (admin_set_app_announcement_status / expire_app_announcements) değişmez.
--
-- Zil kaydı ile push AYNI hedef kümesine yazılır. Ayrı iki sorgu olsaydı cihazı olmayan
-- kullanıcı yalnızca zil kutusunda, zili kapalı kullanıcı yalnızca push'ta görür ve
-- "kullanıcı istemediği bildirimi alır" şikâyeti doğardı.
--
-- FAZ 3'teki no-op kanca noktası burada aynı imzayla ezilir; çağıran taraf
-- (admin_set_app_announcement_status / expire_app_announcements) değişmez.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Hedef kümesi: hesap durumu + tercih + cihaz + hedef kitle filtresi
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_push_recipients(p_id uuid)
returns table (user_id uuid, locale text, country text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with cand as (
    select
      pp.user_id,
      -- Cihaz dili sunucuda bilinmez: hesapta kayıtlı dil, o da desteklenmiyorsa İngilizce.
      coalesce(nullif(la.code, ''), 'en') as locale,
      lower(btrim(coalesce(p.country_code::text, ''))) as country,
      floor(extract(epoch from (now() - p.created_at)) / 86400)::integer as registered_days,
      case when up.last_seen_at is null then null
           else floor(extract(epoch from (now() - up.last_seen_at)) / 86400)::integer end as last_seen_days
    from public.profiles_private pp
    join public.profiles p on p.id = pp.user_id
    left join public.supported_languages la
      on la.code = lower(btrim(coalesce(pp.language, ''))) and la.active
    left join public.user_presence up on up.user_id = pp.user_id
    where pp.status = 'active'
      -- Tercih satırı hiç olmayan kullanıcı varsayılan olarak açıktır (notifications göçü).
      and coalesce((select x.announcements from public.push_preferences x where x.user_id = pp.user_id), true)
      and exists (select 1 from public.push_devices d where d.user_id = pp.user_id and not d.disabled)
  )
  select c.user_id, c.locale, c.country
  from cand c, public.app_announcements a
  where a.id = p_id
    and a.push_enabled
    and public.app_announcement_audience_match(
      a.audience, c.user_id, c.locale, c.country, c.registered_days, c.last_seen_days);
$$;

revoke all on function public.app_announcement_push_recipients(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Metinden çip token'larını temizle: özet de token taşıyabilir, kullanıcıya
-- "⟦a1⟧" göstermek yerine butonun okunduğu yeri boşluğa çeviririz.
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_strip_tokens(p_text text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select nullif(btrim(regexp_replace(
    regexp_replace(coalesce(p_text, ''), '⟦a[1-9][0-9]{0,2}⟧', ' ', 'g'),
    ' {2,}', ' ', 'g'
  )), '');
$$;

revoke all on function public.app_announcement_strip_tokens(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Blok metnini bildirim/push kopyasına çevir: token'lar temizlenir, tek satıra iner
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_plain_text(p_blocks jsonb, p_limit integer default 200)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select left(
    coalesce(string_agg(public.app_announcement_strip_tokens(b->>'text'), ' ' order by ord), ''),
    greatest(20, coalesce(p_limit, 200))
  )
  from jsonb_array_elements(
    case when jsonb_typeof(p_blocks) = 'array' then p_blocks else '[]'::jsonb end
  ) with ordinality as e(b, ord)
  where jsonb_typeof(b) = 'object' and b->>'type' in ('paragraph', 'heading', 'quote');
$$;

revoke all on function public.app_announcement_plain_text(jsonb, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Yayın kanca noktası (FAZ 3'ün no-op'unu ezer)
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_notify_publish(p_announcement_id uuid, p_status text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.app_announcements%rowtype;
  v_notified integer := 0;
  v_queued integer := 0;
  v_targets integer := 0;
  v_link text;
  v_push_link text;
begin
  if coalesce(p_status, '') <> 'live' then
    return jsonb_build_object('queued', 0, 'notified', 0, 'reason', 'not_live');
  end if;

  select * into v_a from public.app_announcements a where a.id = p_announcement_id;
  if not found then
    return jsonb_build_object('queued', 0, 'notified', 0, 'reason', 'announcement_missing');
  end if;
  -- 8. bölüm: yönetici istemedikçe hiç kimseye push gitmez.
  if not v_a.push_enabled then
    return jsonb_build_object('queued', 0, 'notified', 0, 'reason', 'push_disabled');
  end if;

  v_link := '/announcements/' || p_announcement_id::text;
  -- Push TIKLAMA kaynağı yalnızca bildirim çubuğundan gelir; zil kutusundan açılan
  -- aynı duyuru 'detail' sayılır. Bu yüzden kuyruk payload'ına from=push yazılır,
  -- zil satırındaki temiz bağlantı korunur (11. bölüm: push-opened okuma ayrımı).
  v_push_link := v_link || '?from=push';

  -- Tek deyim: hedefler çözülür, zil satırları açılır, yalnızca zil satırı açılan
  -- kullanıcılar kuyruğa girer. Yeniden yayın (duraklat -> canlı) ikinci bir bildirim
  -- veya push üretmez: hem not exists hem dedupe_key bunun güvencesidir.
  with targets as (
    select
      r.user_id,
      r.locale,
      r.country,
      -- İstemci yön/yazı tipini gerçekten gösterilen dilden seçer: istenen dil ile
      -- çözülen dil farklı olabilir (Türkçe kaynak, Arapça hesap → İngilizçe metin).
      coalesce(x.pl ->> 'locale_used', r.locale) as locale_used,
      coalesce(x.pl ->> 'title', v_a.title) as title,
      left(coalesce(
        public.app_announcement_strip_tokens(x.pl ->> 'excerpt'),
        public.app_announcement_plain_text(x.pl -> 'blocks', 160)
      ), 160) as body
    from public.app_announcement_push_recipients(p_announcement_id) r
    cross join lateral (
      select public.app_announcement_locale_payload(p_announcement_id, r.locale) as pl
    ) x
    -- Dil zinciri çözümlenemiyorsa (çeviri yok, İngilizce yok) kullanıcıya hiçbir şey
    -- gitmez: boş ya da yanlış dilli bildirim göndermek, göstermemekten kötüdür.
    where x.pl is not null
  ),
  notif as (
    insert into public.notifications (user_id, kind, entity_type, entity_id, data)
    select
      t.user_id,
      'system',
      'announcement',
      p_announcement_id,
      jsonb_build_object(
        'source', 'announcement',
        'event', 'announcement_published',
        'announcement_id', p_announcement_id::text,
        'category', v_a.category,
        'urgency', v_a.urgency,
        'locale', t.locale,
        'locale_used', t.locale_used,
        'title', t.title,
        'body', t.body,
        'deep_link', v_link,
        'dedupe_key', 'announcement:' || p_announcement_id::text || ':' || t.user_id::text
      )
    from targets t
    where not exists (
      select 1 from public.notifications n
      where n.user_id = t.user_id
        and n.kind = 'system'
        and n.entity_type = 'announcement'
        and n.entity_id = p_announcement_id
    )
    returning user_id
  ),
  queued as (
    insert into public.push_queue (user_id, kind, dedupe_key, payload, next_attempt_at)
    select
      n.user_id,
      'announcement',
      'announcement:' || p_announcement_id::text || ':' || n.user_id::text,
      jsonb_build_object(
        'title', t.title,
        'body', t.body,
        'announcement_id', p_announcement_id::text,
        'data', jsonb_build_object(
          'type', 'announcement',
          'source', 'announcement',
          'event', 'announcement_published',
          'announcement_id', p_announcement_id::text,
          'deep_link', v_push_link
        )
      ),
      -- Yayınlama anında tüm cihazlara aynı anda yüklenmek yerine kuyruk 20 saniyelik
      -- dilimlere bölünür: işçi her turda limiti kadar çeker; tek ani yük hem SMTP hem
      -- Expo tarafını zorluyor.
      now() + make_interval(secs => ((row_number() over (order by n.user_id)::integer / 250) * 20)::double precision)
    from notif n
    join targets t on t.user_id = n.user_id
    on conflict (dedupe_key) do nothing
    returning 1
  ),
  counted as (
    select count(*)::integer as n from targets
  )
  select (select n from counted),
         (select count(*)::integer from notif),
         (select count(*)::integer from queued)
  into v_targets, v_notified, v_queued;

  return jsonb_build_object(
    'queued', v_queued,
    'notified', v_notified,
    'targets', v_targets,
    'reason', case when v_targets = 0 then 'no_eligible_recipients' end
  );
end;
$$;

revoke all on function public.app_announcement_notify_publish(uuid, text) from public, anon, authenticated;

comment on function public.app_announcement_notify_publish(uuid, text) is
  'Yayın anında zil + push hedeflerini yazar; push_enabled ve kullanıcı tercihi birlikte aranır.';

-- ---------------------------------------------------------------------------
-- Yayından geri alma: gönderilmemiş push'lar atılır (zil kaydı kalıcıdır)
-- ---------------------------------------------------------------------------

create index if not exists push_queue_announcement_idx
  on public.push_queue ((payload ->> 'announcement_id'))
  where kind = 'announcement' and status = 'queued';

create or replace function public.app_announcement_push_withdraw()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status
     and old.status = 'live'
     and new.status in ('paused', 'archived', 'expired') then
    update public.push_queue q
    set status = 'skipped',
        last_error = 'announcement_withdrawn'
    where q.kind = 'announcement'
      and q.status = 'queued'
      and q.payload ->> 'announcement_id' = new.id::text;
  end if;
  return new;
end;
$$;

revoke all on function public.app_announcement_push_withdraw() from public, anon, authenticated;

drop trigger if exists app_announcements_push_withdraw on public.app_announcements;
create trigger app_announcements_push_withdraw
after update of status on public.app_announcements
for each row execute function public.app_announcement_push_withdraw();

-- ---------------------------------------------------------------------------
-- Silme: gönderilmemiş push'lar düşürülür. Zil satılları BİLİNÇLİ bırakılır:
-- bildirim merkezi kullanıcının geçmişi ve okunmamış sayacıdır; get_app_announcement_detail
-- kaldırılmış duyuruda NULL döndürdüğü için istemci "bu duyuru artık yayında değil" ekranını
-- gösterir. Kuyruk satırlarının FK'si yok (announcement_id payload içinde), o yüzden burası
-- tek temizleme noktasıdır.
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_push_purge()
returns trigger
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
begin
  update public.push_queue q
  set status = 'skipped',
      last_error = 'announcement_deleted'
  where q.kind = 'announcement'
    and q.status in ('queued', 'sending')
    and q.payload ->> 'announcement_id' = old.id::text;
  return old;
end;
$$;

revoke all on function public.app_announcement_push_purge() from public, anon, authenticated;

drop trigger if exists app_announcements_push_purge on public.app_announcements;
create trigger app_announcements_push_purge
after delete on public.app_announcements
for each row execute function public.app_announcement_push_purge();

-- ---------------------------------------------------------------------------
-- Panel: bu duyurunun push'u ne durumda (11. bölüm istatistik ekranına ek)
-- ---------------------------------------------------------------------------

create or replace function public.admin_app_announcement_push_status(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.app_announcements%rowtype;
  v_queue jsonb;
  v_pending integer;
begin
  perform public.admin_require('app_announcements.view');

  select * into v_a from public.app_announcements a where a.id = p_id;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;

  select coalesce(jsonb_object_agg(k.status, k.n), '{}'::jsonb),
         coalesce(sum(k.n) filter (where k.status in ('queued', 'sending')), 0)::integer
  into v_queue, v_pending
  from (
    select q.status, count(*)::bigint as n
    from public.push_queue q
    where q.kind = 'announcement' and q.payload ->> 'announcement_id' = p_id::text
    group by q.status
  ) k;

  return jsonb_build_object(
    'id', p_id,
    'announcement_status', v_a.status,
    'push_enabled', v_a.push_enabled,
    'status', coalesce(v_queue, '{}'::jsonb),
    'pending', coalesce(v_pending, 0),
    -- recipients = "etkin cihaz + açık tercih + hedef kitle" kesişiminin ÖNİZLEMESİDİR;
    -- durumdan bağımsızdır, çünkü 5. adımda taslak halindeyken kitle büyüklüğü görülür.
    -- Gerçekte kaç kişiye dokunulduğu 'status' histogramından okunur.
    'recipients', (select count(*)::integer from public.app_announcement_push_recipients(p_id)),
    'bells', (select count(*)::integer from public.notifications n
              where n.kind = 'system' and n.entity_type = 'announcement' and n.entity_id = p_id),
    'bell_reads', (select count(*)::integer from public.app_announcement_reads r
                   where r.announcement_id = p_id and r.source = 'push')
  );
end;
$$;

revoke all on function public.admin_app_announcement_push_status(uuid) from public, anon;
grant execute on function public.admin_app_announcement_push_status(uuid) to authenticated;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228750000', 'app_announcements_push')
on conflict (version) do nothing;
