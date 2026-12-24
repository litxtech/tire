-- 2026-12-24 — Global Announcement Center, FAZ 5: Duyuru Merkezi'nin "Arşiv" sekmesi.
--
-- Master plan 3. bölüm merkezde dört görünüm ister: Yeni / Önemli / Tümü / Arşiv.
-- FAZ 2'nin get_app_announcements'ı YALNIZCA status='live' satırlarını döndürür
-- (app_announcement_live_ids), çünkü yayın penceresi dışındaki bir duyuru kullanıcıya
-- "canlı" olarak gösterilemez. Arşiv bundan farklı bir şeydir: kullanıcının DAHA ÖNCE
-- GÖRDÜĞÜ, artık yayında olmayan duyuruların geçmişi.
--
-- Bu yüzden ayrı iki fonksiyon eklenir; mevcut sözleşmeler EZİLMEZ:
--   * app_announcement_is_visible'a dokunulmaz. Detay RPC'si (get_app_announcement_detail)
--     yayından çıkmış satırda NULL döndürmeye devam eder; bu, FAZ 4'ün silme akışının
--     dayandığı davranıştır (kullanıcı "duyuru kaldırıldı" ekranını görür).
--   * Arşiv satırı kendi RPC'sinden açılır: kullanıcı o metni zaten gördüğünü kanıtlamış
--     olduğundan (read veya zil kaydı) içeriği tekrar okuyabilir.
--
-- Yeni tablo, kolon, RLS politikası yok; reads ve notifications mevcut kanıtlardır.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Arşiv eşiği: kullanıcının bu duyuruyu gerçekten gördüğünün iki kanıtı.
-- ---------------------------------------------------------------------------

create or replace function public.app_announcement_archived_ids(
  p_uid uuid,
  p_locale text,
  p_country text,
  p_registered_days integer,
  p_last_seen_days integer
)
returns table (announcement_id uuid, ended_at timestamptz, reason text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    a.id,
    coalesce(a.ends_at, a.published_at, a.updated_at) as ended_at,
    a.status as reason
  from public.app_announcements a
  left join public.app_announcement_settings st on st.id = 1
  where a.show_in_center
    and coalesce(st.center_enabled, true)
    -- Yayın penceresi kapanmış satırlar: duraklatma BİLİNÇLİ geri çekmedir, arşive girmez.
    and a.status in ('archived', 'expired')
    and public.app_announcement_audience_match(
      a.audience, p_uid, p_locale, p_country, p_registered_days, p_last_seen_days
    )
    and public.app_announcement_locale_payload(a.id, p_locale) is not null
    and (
      exists (
        select 1 from public.app_announcement_reads r
        where r.announcement_id = a.id and r.user_id = p_uid
      )
      or exists (
        select 1 from public.notifications n
        where n.user_id = p_uid
          and n.kind = 'system'
          and n.entity_type = 'announcement'
          and n.entity_id = a.id
      )
    );
$$;

comment on function public.app_announcement_archived_ids(uuid, text, text, integer, integer) is
  'Arşiv adayları: kullanıcının okuduğu veya zil kutusuna düşen, yayını bitmiş duyurular.';

revoke all on function public.app_announcement_archived_ids(uuid, text, text, integer, integer)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Arşiv listesi
-- ---------------------------------------------------------------------------

create or replace function public.get_app_announcement_archive(
  p_locale text default null,
  p_limit integer default 30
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
  v_limit integer;
  v_items jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('locale', 'en', 'items', '[]'::jsonb);
  end if;

  select c.locale, c.country, c.registered_days, c.last_seen_days
  into v_locale, v_country, v_registered, v_last_seen
  from public.app_announcement_caller_context(p_locale) c;
  v_locale := coalesce(nullif(v_locale, ''), 'en');
  v_country := nullif(v_country, '');
  v_limit := greatest(1, least(coalesce(p_limit, 30), 60));

  select coalesce(
    jsonb_agg(s.card order by s.ended_at desc),
    '[]'::jsonb
  )
  into v_items
  from (
    select s0.ended_at, public.app_announcement_card(s0.announcement_id, v_uid, v_locale) as card
    from public.app_announcement_archived_ids(
      v_uid, v_locale, v_country, v_registered, v_last_seen
    ) s0
    order by s0.ended_at desc
    limit v_limit
  ) s
  where s.card is not null;

  return jsonb_build_object('locale', v_locale, 'items', coalesce(v_items, '[]'::jsonb));
end;
$$;

comment on function public.get_app_announcement_archive(text, integer) is
  'Duyuru Merkezi Arşiv sekmesi: yayını bitmiş, kullanıcının gördüğü duyurular.';

revoke all on function public.get_app_announcement_archive(text, integer) from public, anon;
grant execute on function public.get_app_announcement_archive(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Arşiv detayı: get_app_announcement_detail yayında olmayan satırda NULL döndürdüğü
-- için aynı kanıt eşiğiyle ayrı okunur. İlişkili liste YOKTUR: arşiv sonu olan bir
-- içeriktir, kullanıcıyı yeniden canlı akışa taşımak istemeyiz.
-- ---------------------------------------------------------------------------

create or replace function public.get_app_announcement_archive_detail(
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
  v_ended_at timestamptz;
  v_reason text;
  v_card jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  select c.locale, c.country, c.registered_days, c.last_seen_days
  into v_locale, v_country, v_registered, v_last_seen
  from public.app_announcement_caller_context(p_locale) c;
  v_locale := coalesce(nullif(v_locale, ''), 'en');
  v_country := nullif(v_country, '');

  select s.ended_at, s.reason
  into v_ended_at, v_reason
  from public.app_announcement_archived_ids(
    v_uid, v_locale, v_country, v_registered, v_last_seen
  ) s
  where s.announcement_id = p_id
  limit 1;

  if not found then
    return null;
  end if;

  v_card := public.app_announcement_card(p_id, v_uid, v_locale);
  if v_card is null then
    return null;
  end if;

  return v_card || jsonb_build_object(
    'archived', true,
    'archived_reason', v_reason,
    'ended_at', v_ended_at
  );
end;
$$;

comment on function public.get_app_announcement_archive_detail(uuid, text) is
  'Yayını bitmiş duyurunun arşivden okunması; kanıt eşiği liste ile aynı.';

revoke all on function public.get_app_announcement_archive_detail(uuid, text) from public, anon;
grant execute on function public.get_app_announcement_archive_detail(uuid, text) to authenticated;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228760000', 'app_announcements_archive')
on conflict (version) do nothing;
