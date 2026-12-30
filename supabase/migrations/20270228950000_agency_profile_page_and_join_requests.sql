-- 20270228950000_agency_profile_page_and_join_requests.sql
-- Ajans profil sayfası + ajansa katılma başvurusu (ürün sahibi kararları 2026-12-26).
--
-- Talep: "ajansın da profil ve kapak resmi olsun, tıpkı kullanıcı profili gibi
-- ziyaret edilsin, ekip üyeleri görünsün, dakikaları görülsün, hacmi görünsün,
-- ajans istediği bilgiyi gizleyebilsin, kullanıcı ajansa başvuru yapabilsin ve
-- başvuru ajansa bildirim olarak düşsün. Ayrıca ajanslar Ajanslar bölümünde
-- listelenmiyor, Keşfet aramasında çıkmıyor."
--
-- Teşhis (canlı jcgrzizdcnelaitenczl, 2026-12-26): beş ajans var, hepsi
-- verification_status='pending' ve agency_user_id NULL. Ajanslar/arama/panel
-- kapıları "active + verified + kimlik üretilmiş + keşfedilebilir" istediği için
-- küme boş; uygulama tarafı doğru, liste kapısı boş döndürüyor.
--
-- Ürün sahibi kararları (2026-12-26):
--   1) Listeleme/arama kapısından DOĞRULAMA şartı kalkar. Aktif ajans, kendi
--      "listede görün" anahtarıyla (listing_enabled) listelenir; doğrulama
--      durumu bir rozet olarak dolaşmaya devam eder.
--   2) Ajans profilinde hacim olarak dakika + çağrı sayısı + coin cirosu
--      gösterilir (USD kazanç rakamı kamuya açılmaz; app'in para birimi coin).
--   3) Ekip listesi, dakika fiyatları ve hacim varsayılan AÇIK; ajans her birini
--      ayrı ayrı kapatabilir (show_team / show_rates / show_volume).
--   4) Mevcut ajanslara kimlik hesabı üretilir (ayrı operasyon adımı).
--
-- Bu göçün dokundukları:
--   A) agencies: listing_enabled, applications_open, show_team, show_rates,
--      show_volume, highlights kolonları.
--   B) agency_join_requests tablosu + RLS + istek/onay/red/iptal RPC'leri.
--   C) agency_leaderboard ve search_suggestions kapısı (verified → listing_enabled).
--   D) agency_public_profile: kimlik kapısı gevşetildi, ekip listesi kamuya açıldı,
--      hacim + fiyat + vurgular + başvuru durumu eklendi.
--   E) agency_update_settings: kapak/bio/vurgu/görünürlük anahtarları yazılabilir.
--
-- Dokunmadıkları: komisyon planları, agency_commission_ledger, cüzdan, ödeme,
-- earnings_ledger yazma yolları, kişi profilleri, Keşfet kişi akışı. Yeni okuma
-- yüzeyleri yalnızca AGGREGATE coin cirosu ve dakika üretir; hiçbir yerde net
-- kazanç, komisyon kesintisi, bakiye veya ödeme bilgisi dönmez.

-- ---------------------------------------------------------------------------
-- A) agencies: görünürlük ve içerik kolonları
-- ---------------------------------------------------------------------------

alter table public.agencies add column if not exists listing_enabled boolean not null default true;
alter table public.agencies add column if not exists applications_open boolean not null default true;
alter table public.agencies add column if not exists show_team boolean not null default true;
alter table public.agencies add column if not exists show_rates boolean not null default true;
alter table public.agencies add column if not exists show_volume boolean not null default true;
alter table public.agencies add column if not exists highlights jsonb not null default '[]'::jsonb;

-- R2 nesne anahtarları adreslerden ayrı saklanır (profiles.avatar_key kalıbı):
-- görsel değişirken eski nesnenin silinebilmesi için adres çözümlemesi gerekmez.
alter table public.agencies add column if not exists logo_key text;
alter table public.agencies add column if not exists cover_key text;

do $$ begin
  alter table public.agencies drop constraint if exists agencies_highlights_shape;
  alter table public.agencies add constraint agencies_highlights_shape check (
    jsonb_typeof(highlights) = 'array' and jsonb_array_length(highlights) <= 8
  );
exception when duplicate_object then null; end $$;

comment on column public.agencies.listing_enabled is
  'Ajans Ajanslar listesinde ve aramada görünsün mü; doğrulama durumundan bağımsız.';
comment on column public.agencies.applications_open is
  'Kullanıcıların bu ajansa katılma başvurusu gönderebilmesine izin verir.';
comment on column public.agencies.show_team is
  'Ekip/üretici listesi ajans profilinde kamuya açık mı.';
comment on column public.agencies.show_rates is
  'Ekip üyelerinin dakika fiyatı ajans profilinde kamuya açık mı.';
comment on column public.agencies.show_volume is
  'Son 30 günün dakika/çağrı/coin hacmi ajans profilinde kamuya açık mı.';
comment on column public.agencies.highlights is
  'Ajansın profilinde gösterdiği en fazla 8 {label,value} vurgusu.';
comment on column public.agencies.logo_key is
  'logo_url adresinin R2 nesne anahtarı; görsel değişince eski nesne bundan silinir.';
comment on column public.agencies.cover_key is
  'cover_url adresinin R2 nesne anahtarı; görsel değişince eski nesne bundan silinir.';

-- ---------------------------------------------------------------------------
-- B) Ajansa katılma başvuruları
-- ---------------------------------------------------------------------------

create table if not exists public.agency_join_requests (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  message text check (message is null or char_length(btrim(message)) <= 500),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 300),
  membership_id uuid references public.agency_creator_memberships (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agency_join_requests_agency_idx
  on public.agency_join_requests (agency_id, status, created_at desc);
create index if not exists agency_join_requests_user_idx
  on public.agency_join_requests (user_id, status, created_at desc);
create unique index if not exists agency_join_requests_one_pending_uidx
  on public.agency_join_requests (agency_id, user_id) where status = 'pending';

do $$ begin
  create trigger agency_join_requests_set_updated_at
  before update on public.agency_join_requests
  for each row execute function public.set_updated_at();
exception when duplicate_object then null; end $$;

alter table public.agency_join_requests enable row level security;

-- Ajans tablo sözleşmesi burada da geçerli (agency_members, agency_creator_memberships
-- gibi): istemci tabloya doğrudan erişmez, RLS politika içermez, tüm okuma ve yazma
-- security-definer RPC'lerinden geçer. Bu sayede başvuru sahibi de ajans tarafı da
-- yalnızca RPC'nin gösterdiği alanları görür.
revoke all on public.agency_join_requests from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- C) Listeleme kapısı: doğrulama şartı kalkıyor
-- ---------------------------------------------------------------------------

create or replace function public.agency_leaderboard(
  p_country_codes text[] default null,
  p_search text default null,
  p_limit integer default 30,
  p_offset integer default 0,
  p_min_creators integer default 0,
  p_min_team integer default 0,
  p_recent_only boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_countries text[] := (
    select nullif(array_agg(distinct upper(btrim(c))), '{}'::text[])
      from unnest(coalesce(p_country_codes, '{}'::text[])) as c
     where btrim(c) <> ''
  );
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_min_creators integer := greatest(coalesce(p_min_creators, 0), 0);
  v_min_team integer := greatest(coalesce(p_min_team, 0), 0);
  v_recent_only boolean := coalesce(p_recent_only, false);
  v_as_of timestamptz := now();
  v_rows jsonb;
  v_total integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  with ranked as (
    select a.id as agency_id,
           a.agency_user_id as user_id,
           a.name,
           a.slug,
           a.logo_url,
           a.cover_url,
           a.public_bio,
           a.country_code,
           a.verification_status,
           pr.username,
           (
             select count(*)::int
               from public.agency_creator_memberships cm
              where cm.agency_id = a.id
                and cm.creator_status = 'active'
           ) as active_creators,
           (
             select count(*)::int
               from public.agency_creator_memberships cm
               join public.user_presence up on up.user_id = cm.creator_user_id
              where cm.agency_id = a.id
                and cm.creator_status = 'active'
                and up.last_seen_at > v_as_of - interval '30 days'
           ) as recent_creators,
           (
             select count(*)::int
               from public.agency_members m
              where m.agency_id = a.id
                and m.status = 'active'
           ) as team_size
      from public.agencies a
      join public.profiles pr on pr.id = a.agency_user_id
     where a.status = 'active'
       -- 20270228950000: doğrulama şartı kalktı, ajansın kendi tercihi geçti.
       and coalesce(a.listing_enabled, true)
       and a.agency_user_id is not null
       and pr.discoverable
       and exists (
         select 1 from public.profiles_private pp
          where pp.user_id = a.agency_user_id
            and pp.status = 'active'
       )
       and (v_countries is null or a.country_code = any (v_countries))
       and (
         v_search is null
         or lower(a.name) like '%' || v_search || '%'
         or lower(a.slug) like '%' || v_search || '%'
         or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
       )
       and not exists (
         select 1 from public.blocks b
          where (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
             or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
       )
  ),
  filtered as (
    select r.*
      from ranked r
     where r.active_creators >= v_min_creators
       and r.team_size >= v_min_team
       and (not v_recent_only or r.recent_creators > 0)
  ),
  counted as (select count(*)::integer as total from filtered),
  ordered as (
    select r.*,
           row_number() over (
             order by r.active_creators desc,
                      r.recent_creators desc,
                      r.team_size desc,
                      lower(r.name) asc,
                      r.agency_id asc
           ) as rank
      from filtered r
  ),
  page as (
    select * from ordered
     where rank > v_offset
     order by rank
     limit v_limit
  )
  select (select total from counted),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'rank', pg.rank,
                    'agency_id', pg.agency_id,
                    'user_id', pg.user_id,
                    'name', pg.name,
                    'slug', pg.slug,
                    'username', pg.username,
                    'logo_url', pg.logo_url,
                    'cover_url', pg.cover_url,
                    'public_bio', pg.public_bio,
                    'country_code', pg.country_code,
                    'verification_status', pg.verification_status::text,
                    'active_creators', pg.active_creators,
                    'recent_creators', pg.recent_creators,
                    'team_size', pg.team_size
                  ) order by pg.rank)
             from page pg
         ), '[]'::jsonb)
    into v_total, v_rows;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'as_of', to_char(v_as_of at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );
end;
$$;

revoke all on function public.agency_leaderboard(
  text[], text, integer, integer, integer, integer, boolean
) from public, anon;
grant execute on function public.agency_leaderboard(
  text[], text, integer, integer, integer, integer, boolean
) to authenticated, service_role;

comment on function public.agency_leaderboard(
  text[], text, integer, integer, integer, integer, boolean
) is
  'Ajanslar sıralaması. Kapı: active + listing_enabled + kimlik + keşfedilebilir; doğrulama rozettir.';

-- ---------------------------------------------------------------------------
-- D) Ajans profil sayfası
-- ---------------------------------------------------------------------------
-- Ziyaret kapısı listeleme kapısından gevşektir: listing_enabled yalnızca
-- Ajanslar/arama sonuçlarını etkiler, kullanıcı adıyla gelen ziyaretçi ajansı
-- görür. Görünürlük anahtarları (show_*) neyi göreceğini belirler.

create or replace function public.agency_public_profile(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_as_of timestamptz := now();
  v_agency public.agencies;
  v_is_member boolean := false;
  v_pending boolean := false;
  v_pending_id uuid;
  v_self boolean := false;
  v_show_team boolean;
  v_show_rates boolean;
  v_show_volume boolean;
  v_roster jsonb;
  v_volume jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    return null;
  end if;

  select a.* into v_agency
    from public.agencies a
    join public.profiles pr on pr.id = a.agency_user_id
    join public.profiles_private pp on pp.user_id = a.agency_user_id
   where a.agency_user_id = p_user_id
     and a.status = 'active'
     and pr.discoverable
     and pp.status = 'active'
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
           or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
     );

  if v_agency.id is null then
    return null;
  end if;

  v_show_team := coalesce(v_agency.show_team, true);
  v_show_rates := coalesce(v_agency.show_rates, true);
  v_show_volume := coalesce(v_agency.show_volume, true);
  v_self := v_agency.agency_user_id = v_uid;

  select count(*) > 0 into v_is_member
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active';

  -- Bekleyen başvurunun kimliği de taşınır: profil panelindeki "Başvuruyu geri
  -- çek" düğmesi iptal RPC'sine bu id'yi verir. İkinci bir istek açtırmamak
  -- için burada birlikte okunur.
  select jr.id into v_pending_id
    from public.agency_join_requests jr
   where jr.agency_id = v_agency.id
     and jr.user_id = v_uid
     and jr.status = 'pending'
   order by jr.created_at desc
   limit 1;
  v_pending := v_pending_id is not null;

  -- Hacim: ajansın aktif üreticilerinin son 30 günü. Yalnızca dakika, çağrı
  -- sayısı ve coin cirosu; net kazanç/komisyon/bakiye hiç okunmaz.
  if v_show_volume then
    select jsonb_build_object(
      'minutes_30d', coalesce((
        select (sum(c.billed_seconds) / 60)::bigint
          from public.calls c
         where c.callee_id in (
                 select cm.creator_user_id from public.agency_creator_memberships cm
                  where cm.agency_id = v_agency.id and cm.creator_status = 'active'
               )
           and c.ended_at >= v_as_of - interval '30 days'
           and coalesce(c.billed_seconds, 0) > 0
      ), 0),
      'calls_30d', coalesce((
        select count(*)::int
          from public.calls c
         where c.callee_id in (
                 select cm.creator_user_id from public.agency_creator_memberships cm
                  where cm.agency_id = v_agency.id and cm.creator_status = 'active'
               )
           and c.ended_at >= v_as_of - interval '30 days'
      ), 0),
      'coins_30d', coalesce((
        select sum(el.gross_coins)::bigint
          from public.earnings_ledger el
         where el.user_id in (
                 select cm.creator_user_id from public.agency_creator_memberships cm
                  where cm.agency_id = v_agency.id and cm.creator_status = 'active'
               )
           and el.created_at >= v_as_of - interval '30 days'
           and el.status in ('pending', 'available', 'paid')
      ), 0)
    ) into v_volume;
  else
    v_volume := null;
  end if;

  if v_show_team then
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', c.id,
             'username', c.username,
             'display_name', c.first_name,
             'avatar_url', c.avatar_url,
             'is_online', c.is_online,
             'price_per_minute', c.price_per_minute,
             'minutes_30d', c.minutes_30d,
             'calls_30d', c.calls_30d,
             'coins_30d', c.coins_30d
           ) order by c.is_online desc, c.seen_at desc nulls last), '[]'::jsonb)
      into v_roster
      from (
        select p.id, p.username, p.first_name, p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d
          from public.agency_creator_memberships cm
          join public.profiles p on p.id = cm.creator_user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by up.last_seen_at desc nulls last
         limit 24
      ) c;
  else
    v_roster := null;
  end if;

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_user_id', v_agency.agency_user_id,
    'name', v_agency.name,
    'slug', v_agency.slug,
    'username', (select pr.username from public.profiles pr where pr.id = v_agency.agency_user_id),
    'logo_url', v_agency.logo_url,
    'cover_url', v_agency.cover_url,
    'public_bio', nullif(btrim(coalesce(nullif(btrim(coalesce(v_agency.public_bio, '')), ''),
                                        coalesce(v_agency.description, ''), '')), ''),
    'website_url', v_agency.website_url,
    'country_code', v_agency.country_code,
    'agency_level', v_agency.agency_level,
    'verification_status', v_agency.verification_status::text,
    'listing_enabled', coalesce(v_agency.listing_enabled, true),
    'applications_open', coalesce(v_agency.applications_open, true),
    'visibility', jsonb_build_object(
      'show_team', v_show_team,
      'show_rates', v_show_rates,
      'show_volume', v_show_volume
    ),
    'highlights', coalesce(v_agency.highlights, '[]'::jsonb),
    'metrics', jsonb_build_object(
      'active_creators', (
        select count(*)::int from public.agency_creator_memberships cm
         where cm.agency_id = v_agency.id and cm.creator_status = 'active'
      ),
      'recent_creators', (
        select count(*)::int from public.agency_creator_memberships cm
          join public.user_presence up on up.user_id = cm.creator_user_id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and up.last_seen_at > v_as_of - interval '30 days'
      ),
      'online_creators', (
        select count(*)::int from public.agency_creator_memberships cm
          join public.user_presence up on up.user_id = cm.creator_user_id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and up.last_seen_at > v_as_of - interval '2 minutes'
      ),
      'team_size', (
        select count(*)::int from public.agency_members m
         where m.agency_id = v_agency.id and m.status = 'active'
      )
    ),
    'volume', v_volume,
    'viewer', jsonb_build_object(
      'is_member', v_is_member,
      'is_self', v_self,
      'has_pending_request', v_pending,
      'pending_request_id', v_pending_id,
      'can_apply', (
        not v_self
        and not v_is_member
        -- Bekleyen başvurusu olan yeniden başvurmaz: agency_join_apply onu
        -- join_request_pending ile reddediyor, payload da aynı şeyi söylemeli.
        and not v_pending
        and coalesce(v_agency.applications_open, true)
        and public.account_is_person(v_uid)
      )
    ),
    'creators', v_roster
  );
end;
$$;

revoke all on function public.agency_public_profile(uuid) from public, anon;
grant execute on function public.agency_public_profile(uuid) to authenticated, service_role;

comment on function public.agency_public_profile(uuid) is
  'Kamuya açık ajans profil sayfası: kimlik, vurgular, görünürlük anahtarlarıyla ekip listesi ve 30 günlük hacim.';

-- Arama önerisi ajans kümesini agency_leaderboard'dan alır; yeni rozet/kapak
-- alanlarını olduğu gibi yukarı taşır.
create or replace function public.search_suggestions(
  p_query text,
  p_people_limit integer default 6,
  p_agency_limit integer default 5,
  p_country_codes text[] default null,
  p_min_creators integer default 0,
  p_min_team integer default 0,
  p_recent_only boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_q text := nullif(lower(trim(both '@' from btrim(coalesce(p_query, '')))), '');
  v_countries text[] := (
    select nullif(array_agg(distinct upper(btrim(c))), '{}'::text[])
      from unnest(coalesce(p_country_codes, '{}'::text[])) as c
     where btrim(c) <> ''
  );
  v_people_limit integer := greatest(1, least(coalesce(p_people_limit, 6), 10));
  v_agency_limit integer := greatest(0, least(coalesce(p_agency_limit, 5), 10));
  v_people jsonb := '[]'::jsonb;
  v_agencies jsonb := '[]'::jsonb;
  v_agency_total integer := 0;
  v_board jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if v_q is null then
    return jsonb_build_object(
      'query', null, 'people', v_people, 'agencies', v_agencies, 'agency_total', 0);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', d.id,
           'username', d.username,
           'display_name', d.first_name,
           'avatar_url', d.avatar_url,
           'country_code', d.country_code,
           'is_online', d.is_online
         ) order by d.ord), '[]'::jsonb)
    into v_people
    from (
      select u.ord, u.id, u.username, u.first_name, u.avatar_url, u.country_code, u.is_online
        from public.discover_users_page(
               p_country_codes => v_countries,
               p_search => v_q,
               p_limit => least(v_people_limit + 4, 50)
             ) with ordinality as u(
               id, username, first_name, last_name, bio, avatar_url, cover_url, country_code,
               price_per_minute, created_at, is_online, last_seen_at, is_vip, sort_score,
               snapshot_at, has_avatar, is_rich, ord)
       where public.account_is_person(u.id)
       order by u.ord
       limit v_people_limit
    ) d;

  if v_agency_limit > 0 then
    v_board := public.agency_leaderboard(
      p_country_codes => v_countries,
      p_search => v_q,
      p_limit => v_agency_limit,
      p_offset => 0,
      p_min_creators => p_min_creators,
      p_min_team => p_min_team,
      p_recent_only => p_recent_only
    );

    select coalesce(jsonb_agg(jsonb_build_object(
             'rank', (r.value ->> 'rank')::int,
             'agency_id', r.value ->> 'agency_id',
             'user_id', r.value ->> 'user_id',
             'name', r.value ->> 'name',
             'username', r.value ->> 'username',
             'logo_url', r.value ->> 'logo_url',
             'cover_url', r.value ->> 'cover_url',
             'country_code', r.value ->> 'country_code',
             'verification_status', r.value ->> 'verification_status',
             'active_creators', coalesce((r.value ->> 'active_creators')::int, 0),
             'recent_creators', coalesce((r.value ->> 'recent_creators')::int, 0),
             'team_size', coalesce((r.value ->> 'team_size')::int, 0)
           ) order by (r.value ->> 'rank')::int), '[]'::jsonb)
      into v_agencies
      from jsonb_array_elements(coalesce(v_board -> 'rows', '[]'::jsonb)) as r;

    v_agency_total := coalesce((v_board ->> 'total')::int, 0);
  end if;

  return jsonb_build_object(
    'query', v_q,
    'people', v_people,
    'agencies', v_agencies,
    'agency_total', v_agency_total
  );
end;
$$;

revoke all on function public.search_suggestions(
  text, integer, integer, text[], integer, integer, boolean
) from public, anon;
grant execute on function public.search_suggestions(
  text, integer, integer, text[], integer, integer, boolean
) to authenticated, service_role;

comment on function public.search_suggestions(text, integer, integer, text[], integer, integer, boolean) is
  'Keşfet arama kutusundaki birleşik öneri: {people, agencies}; ajans kümesi listing_enabled kapısından gelir.';

-- ---------------------------------------------------------------------------
-- E) Başvuru akışı
-- ---------------------------------------------------------------------------

create or replace function public.agency_join_apply(
  p_agency_id uuid,
  p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_agency public.agencies;
  v_note text := nullif(btrim(coalesce(p_message, '')), '');
  v_request public.agency_join_requests;
  v_row record;
  v_applicant text := (
    select coalesce(nullif(btrim(p.first_name), ''), nullif(btrim(p.username), ''), 'A user')
      from public.profiles p where p.id = (select auth.uid())
  );
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_agency_id is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'join_request_message_too_long' using errcode = '22003';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found or v_agency.status <> 'active' then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if not coalesce(v_agency.applications_open, true) then
    raise exception 'agency_applications_closed' using errcode = '22023';
  end if;
  if v_agency.agency_user_id = v_uid then
    raise exception 'cannot_apply_to_own_agency' using errcode = '22023';
  end if;
  -- Ekip üyesi zaten ajansın personeli; üretici başvurusu yapması anlamsız.
  if exists (
    select 1 from public.agency_members m
     where m.agency_id = p_agency_id
       and m.user_id = v_uid
       and m.status = 'active'
  ) then
    raise exception 'agency_member_cannot_apply' using errcode = '22023';
  end if;
  if not public.account_is_person(v_uid) then
    raise exception 'agency_identity_cannot_apply' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.blocks b
     where (b.blocker_id = v_uid and b.blocked_id = v_agency.agency_user_id)
        or (b.blocker_id = v_agency.agency_user_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  -- Zaten bağlıysa başvuru gereksiz.
  if exists (
    select 1 from public.agency_creator_memberships cm
     where cm.agency_id = p_agency_id
       and cm.creator_user_id = v_uid
       and cm.creator_status in ('invited', 'pending_acceptance', 'active')
  ) then
    raise exception 'creator_membership_exists' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.agency_join_requests jr
     where jr.agency_id = p_agency_id and jr.user_id = v_uid and jr.status = 'pending'
  ) then
    raise exception 'join_request_pending' using errcode = '23505';
  end if;
  -- Başka bir ajana münhasıran bağlıysa yeni ajansla sözleşme yapılamaz.
  if coalesce((select exclusivity_default from public.agency_settings where id = 1), true)
     and exists (
    select 1 from public.agency_creator_memberships cm
     where cm.creator_user_id = v_uid
       and cm.creator_status = 'active'
       and cm.exclusive
  ) then
    raise exception 'creator_has_exclusive_agency' using errcode = '22023';
  end if;
  -- Spam koruması: saatte en fazla 5 başvuru.
  if (
    select count(*) from public.agency_join_requests jr
     where jr.user_id = v_uid and jr.created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'join_request_rate_limited' using errcode = '22023';
  end if;

  insert into public.agency_join_requests (agency_id, user_id, message)
  values (p_agency_id, v_uid, v_note)
  returning * into v_request;

  -- Bildirim hedefleri: sahip, yöneticiler ve müdürler; başvuru sahibi kendini
  -- engellediyse o kişiye düşmez. plpgsql PERFORM deyimi FROM kabul etmediği için
  -- hedefler kayıt döngüsüyle gezilir.
  for v_row in
    select m.user_id as target_uid
      from public.agency_members m
     where m.agency_id = p_agency_id
       and m.status = 'active'
       and m.agency_role::text in ('owner', 'admin', 'manager')
       and m.user_id <> v_uid
       and not exists (
         select 1 from public.blocks b
          where b.blocker_id = v_uid and b.blocked_id = m.user_id
       )
  loop
    perform public.agency_notify(
      v_row.target_uid, p_agency_id, 'join_request',
      'New agency application',
      v_applicant || ' applied to join ' || v_agency.name || ' on Sigo.',
      jsonb_build_object(
        'request_id', v_request.id,
        'applicant_user_id', v_uid,
        'agency_name', v_agency.name,
        'message', v_note,
        -- Sistem bildirimi ana akışta data.deep_link ile yönlendirilir: yönetici
        -- bildirimden doğrudan kendi inceleme kuyruğuna düşer.
        'deep_link', '/agency/join-requests?agencyId=' || p_agency_id::text
      ),
      'agency-join-request:' || v_request.id::text || ':' || v_row.target_uid::text
    );
  end loop;

  perform public.agency_audit(
    p_agency_id, 'join_requested', 'agency_join_requests', v_request.id::text,
    null, jsonb_build_object('user_id', v_uid, 'has_message', v_note is not null), null, v_uid
  );

  return jsonb_build_object(
    'request_id', v_request.id,
    'agency_id', p_agency_id,
    'status', v_request.status,
    'created_at', v_request.created_at
  );
end;
$$;

revoke all on function public.agency_join_apply(uuid, text) from public, anon;
grant execute on function public.agency_join_apply(uuid, text) to authenticated;

comment on function public.agency_join_apply(uuid, text) is
  'Kullanıcının ajansa katılma başvurusu; ajansın sahip/yönetici üyelerine bildirim ve push düşer.';

create or replace function public.agency_join_requests(
  p_agency_id uuid,
  p_status text default 'pending',
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_status text := case
    when coalesce(p_status, 'pending') in ('pending', 'approved', 'rejected', 'cancelled')
    then coalesce(p_status, 'pending') else 'pending' end;
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows jsonb;
  v_total integer;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);

  select count(*)::int into v_total
    from public.agency_join_requests jr
   where jr.agency_id = p_agency_id and jr.status = v_status;

  select coalesce(jsonb_agg(jsonb_build_object(
           'request_id', s.id,
           'user_id', s.user_id,
           'username', s.username,
           'display_name', s.first_name,
           'avatar_url', s.avatar_url,
           'country_code', s.country_code,
           'price_per_minute', s.price_per_minute,
           'is_online', s.is_online,
           'minutes_30d', s.minutes_30d,
           'status', s.status,
           'message', s.message,
           'created_at', to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           'decided_at', to_char(s.decided_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           'membership_id', s.membership_id
         ) order by s.created_at desc), '[]'::jsonb)
    into v_rows
    from (
      select jr.id, jr.user_id, jr.status, jr.message, jr.created_at, jr.decided_at,
             jr.membership_id, p.username, p.first_name, p.avatar_url, p.country_code,
             p.price_per_minute,
             coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
             coalesce((
               select (sum(c.billed_seconds) / 60)::bigint from public.calls c
                where c.callee_id = p.id
                  and c.ended_at >= now() - interval '30 days'
                  and coalesce(c.billed_seconds, 0) > 0
             ), 0) as minutes_30d
        from public.agency_join_requests jr
        join public.profiles p on p.id = jr.user_id
        left join public.user_presence up on up.user_id = p.id
       where jr.agency_id = p_agency_id
         and jr.status = v_status
       order by jr.created_at desc
       limit v_limit offset v_offset
    ) s;

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'status', v_status,
    'rows', v_rows,
    'total', coalesce(v_total, 0),
    'pending_count', (
      select count(*)::int from public.agency_join_requests jr
       where jr.agency_id = p_agency_id and jr.status = 'pending'
    ),
    'can_review', v_member.agency_role::text in ('owner', 'admin', 'manager')
  );
end;
$$;

revoke all on function public.agency_join_requests(uuid, text, integer, integer) from public, anon;
grant execute on function public.agency_join_requests(uuid, text, integer, integer) to authenticated;

comment on function public.agency_join_requests(uuid, text, integer, integer) is
  'Ajans tarafının başvuru listesi; yalnızca sahip/yönetici/müdür üyeler erişebilir.';

create or replace function public.agency_join_decide(
  p_request_id uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_request public.agency_join_requests;
  v_agency public.agencies;
  v_member public.agency_members;
  v_membership public.agency_creator_memberships;
  v_exclusive boolean;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_request from public.agency_join_requests where id = p_request_id;
  if not found then
    raise exception 'join_request_not_found' using errcode = 'P0002';
  end if;

  -- Yetki kapısı durum kontrolünden ÖNCE gelir: yoksa ajans dışı biri başvuruyu
  -- inceleyip "zaten kararlaştırılmış" mesajıyla satırın durumunu öğrenmiş olur.
  v_member := public.agency_require_member(v_request.agency_id, array['owner', 'admin', 'manager']);
  perform public.agency_assert_writable(v_request.agency_id);
  select * into v_agency from public.agencies where id = v_request.agency_id;

  if v_request.status <> 'pending' then
    raise exception 'join_request_decided' using errcode = '22023';
  end if;

  if char_length(v_note) > 300 then
    raise exception 'join_request_note_too_long' using errcode = '22003';
  end if;

  if p_approve then
    v_exclusive := coalesce((select exclusivity_default from public.agency_settings where id = 1), true);

    select * into v_membership from public.agency_creator_memberships
     where agency_id = v_request.agency_id and creator_user_id = v_request.user_id;

    if found then
      update public.agency_creator_memberships
         set creator_status = 'pending_acceptance', contract_status = 'pending',
             exclusive = v_exclusive, start_date = current_date, end_date = null,
             accepted_at = null, terminated_at = null, assigned_by = v_uid, updated_at = now()
       where id = v_membership.id
       returning * into v_membership;
    else
      insert into public.agency_creator_memberships (
        agency_id, creator_user_id, creator_status, contract_status,
        exclusive, start_date, assigned_by
      )
      values (
        v_request.agency_id, v_request.user_id, 'pending_acceptance', 'pending',
        v_exclusive, current_date, v_uid
      )
      returning * into v_membership;
    end if;

    update public.agency_join_requests
       set status = 'approved', decided_by = v_uid, decided_at = now(),
           decision_note = v_note, membership_id = v_membership.id, updated_at = now()
     where id = v_request.id;

    perform public.agency_notify(
      v_request.user_id, v_request.agency_id, 'join_request_approved',
      'Agency application approved',
      v_agency.name || ' accepted your application. Open Sigo to confirm the partnership.',
      jsonb_build_object(
        'request_id', v_request.id,
        'membership_id', v_membership.id,
        'agency_name', v_agency.name,
        -- Ortaklığı onaylaması gereken kişi doğrudan yaratıcı paneline gider.
        'deep_link', '/agency/creator'
      ),
      'agency-join-approve:' || v_request.id::text
    );
  else
    update public.agency_join_requests
       set status = 'rejected', decided_by = v_uid, decided_at = now(),
           decision_note = v_note, updated_at = now()
     where id = v_request.id;

    perform public.agency_notify(
      v_request.user_id, v_request.agency_id, 'join_request_rejected',
      'Agency application declined',
      v_agency.name || ' declined your application.',
      jsonb_build_object('request_id', v_request.id, 'agency_name', v_agency.name),
      'agency-join-reject:' || v_request.id::text
    );
  end if;

  perform public.agency_audit(
    v_request.agency_id,
    case when p_approve then 'join_request_approved' else 'join_request_rejected' end,
    'agency_join_requests', v_request.id::text,
    jsonb_build_object('status', v_request.status),
    jsonb_build_object('status', case when p_approve then 'approved' else 'rejected' end,
                       'user_id', v_request.user_id),
    v_note, v_uid
  );

  return jsonb_build_object(
    'request_id', v_request.id,
    'status', case when p_approve then 'approved' else 'rejected' end,
    'membership_id', case when p_approve then v_membership.id else null end
  );
end;
$$;

revoke all on function public.agency_join_decide(uuid, boolean, text) from public, anon;
grant execute on function public.agency_join_decide(uuid, boolean, text) to authenticated;

comment on function public.agency_join_decide(uuid, boolean, text) is
  'Başvuruyu onaylarken üreticiyi kabul bekleyen ortaklığa çevirir, reddederken başvuru sahibine bildirir.';

create or replace function public.agency_join_cancel(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_request public.agency_join_requests;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_request from public.agency_join_requests where id = p_request_id;
  if not found or v_request.user_id <> v_uid then
    raise exception 'join_request_not_found' using errcode = 'P0002';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'join_request_decided' using errcode = '22023';
  end if;

  update public.agency_join_requests
     set status = 'cancelled', updated_at = now()
   where id = v_request.id;

  return jsonb_build_object('request_id', v_request.id, 'status', 'cancelled');
end;
$$;

revoke all on function public.agency_join_cancel(uuid) from public, anon;
grant execute on function public.agency_join_cancel(uuid) to authenticated;

comment on function public.agency_join_cancel(uuid) is
  'Başvuru sahibinin beklemedeki isteğini geri çekmesi.';

-- Ajans profilinde "başvurularım" satırı ve ajans panelindeki rozet için.
create or replace function public.agency_join_status(p_agency_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return jsonb_build_object(
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object(
               'request_id', jr.id,
               'agency_id', jr.agency_id,
               'agency_name', a.name,
               'agency_user_id', a.agency_user_id,
               'status', jr.status,
               'created_at', to_char(jr.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
             ) order by jr.created_at desc)
        from public.agency_join_requests jr
        join public.agencies a on a.id = jr.agency_id
       where jr.user_id = v_uid
         and jr.status = 'pending'
         and (p_agency_id is null or jr.agency_id = p_agency_id)
    ), '[]'::jsonb),
    'pending_count', coalesce((
      select count(*)::int from public.agency_join_requests jr
       where jr.user_id = v_uid and jr.status = 'pending'
         and (p_agency_id is null or jr.agency_id = p_agency_id)
    ), 0),
    'review_pending_count', coalesce((
      select count(*)::int from public.agency_join_requests jr
        join public.agency_members m on m.agency_id = jr.agency_id
       where jr.status = 'pending'
         and m.user_id = v_uid
         and m.status = 'active'
         and m.agency_role::text in ('owner', 'admin', 'manager')
    ), 0)
  );
end;
$$;

revoke all on function public.agency_join_status(uuid) from public, anon;
grant execute on function public.agency_join_status(uuid) to authenticated;

comment on function public.agency_join_status(uuid) is
  'Başvuru sahibinin bekleyen başvuruları ve ajans tarafının inceleme bekleyen başvuru sayısı.';

-- ---------------------------------------------------------------------------
-- F) Ajans ayarları: kapak, bio, vurgular ve görünürlük anahtarları
-- ---------------------------------------------------------------------------

create or replace function public.agency_update_settings(p_agency_id uuid, p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_agency public.agencies;
  v_countries text[];
  v_highlights jsonb;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin']);
  select * into v_agency from public.agencies where id = p_agency_id;

  if p_patch ? 'operating_countries' then
    select coalesce(array_agg(upper(value)), '{}'::text[])
    into v_countries
    from jsonb_array_elements_text(coalesce(p_patch -> 'operating_countries', '[]'::jsonb)) value
    where upper(value) ~ '^[A-Z]{2}$';
    if cardinality(v_countries) = 0 then
      raise exception 'invalid_operating_countries' using errcode = '22023';
    end if;
  end if;

  -- Vurgular: en fazla 8 {label,value} çifti; ikisi de boşsa satır atılır.
  if p_patch ? 'highlights' then
    if jsonb_typeof(p_patch -> 'highlights') <> 'array' then
      raise exception 'invalid_highlights' using errcode = '22023';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
             'label', left(btrim(item ->> 'label'), 40),
             'value', left(btrim(item ->> 'value'), 120)
           ) order by ord), '[]'::jsonb)
      into v_highlights
      from jsonb_array_elements(p_patch -> 'highlights') with ordinality as x(item, ord)
      where jsonb_typeof(item) = 'object'
        and nullif(btrim(coalesce(item ->> 'label', '')), '') is not null
        and nullif(btrim(coalesce(item ->> 'value', '')), '') is not null
        and ord <= 8;
  end if;

  update public.agencies
  set name = coalesce(nullif(btrim(p_patch ->> 'name'), ''), name),
      legal_name = case when p_patch ? 'legal_name'
        then nullif(btrim(p_patch ->> 'legal_name'), '') else legal_name end,
      description = case when p_patch ? 'description'
        then nullif(btrim(p_patch ->> 'description'), '') else description end,
      public_bio = case when p_patch ? 'public_bio'
        then left(nullif(btrim(p_patch ->> 'public_bio'), ''), 300) else public_bio end,
      website_url = case when p_patch ? 'website_url'
        then nullif(btrim(p_patch ->> 'website_url'), '') else website_url end,
      contact_email = coalesce(nullif(btrim(p_patch ->> 'contact_email'), ''), contact_email),
      contact_phone = case when p_patch ? 'contact_phone'
        then nullif(btrim(p_patch ->> 'contact_phone'), '') else contact_phone end,
      logo_url = case when p_patch ? 'logo_url'
        then nullif(btrim(p_patch ->> 'logo_url'), '') else logo_url end,
      cover_url = case when p_patch ? 'cover_url'
        then nullif(btrim(p_patch ->> 'cover_url'), '') else cover_url end,
      logo_key = case when p_patch ? 'logo_key'
        then nullif(btrim(left(p_patch ->> 'logo_key', 512)), '') else logo_key end,
      cover_key = case when p_patch ? 'cover_key'
        then nullif(btrim(left(p_patch ->> 'cover_key', 512)), '') else cover_key end,
      operating_countries = coalesce(v_countries, operating_countries),
      primary_language = coalesce(nullif(btrim(p_patch ->> 'primary_language'), ''), primary_language),
      listing_enabled = case when p_patch ? 'listing_enabled'
        then coalesce((p_patch ->> 'listing_enabled')::boolean, listing_enabled) else listing_enabled end,
      applications_open = case when p_patch ? 'applications_open'
        then coalesce((p_patch ->> 'applications_open')::boolean, applications_open) else applications_open end,
      show_team = case when p_patch ? 'show_team'
        then coalesce((p_patch ->> 'show_team')::boolean, show_team) else show_team end,
      show_rates = case when p_patch ? 'show_rates'
        then coalesce((p_patch ->> 'show_rates')::boolean, show_rates) else show_rates end,
      show_volume = case when p_patch ? 'show_volume'
        then coalesce((p_patch ->> 'show_volume')::boolean, show_volume) else show_volume end,
      highlights = coalesce(v_highlights, highlights),
      updated_at = now()
  where id = p_agency_id
  returning * into v_agency;

  perform public.agency_audit(
    p_agency_id, 'agency_settings_updated', 'agencies', p_agency_id::text,
    null, jsonb_build_object('name', v_agency.name,
                             'listing_enabled', v_agency.listing_enabled,
                             'has_cover', v_agency.cover_url is not null),
    null, v_uid
  );

  return public.agency_settings_for(p_agency_id);
end;
$$;

revoke all on function public.agency_update_settings(uuid, jsonb) from public, anon;
grant execute on function public.agency_update_settings(uuid, jsonb) to authenticated;

comment on function public.agency_update_settings(uuid, jsonb) is
  'Ajans ayarları: kimlik bilgileri, kapak/logo, halka açık bio, vurgular ve görünürlük anahtarları.';

-- Ajans ayarları okuması: orijinal {agency, role} sözleşmesi korunur, yeni
-- kolonlar agency nesnesinin içine eklenir.
create or replace function public.agency_settings_for(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_agency public.agencies;
  v_identity_username text;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'viewer']);
  -- Ajans sahibi kendi halka açık sayfasına bakabilsin diye kimlik hesabının
  -- kullanıcı adı da taşınır (/u/<username> ancak bunu ister).
  select pr.username into v_identity_username
    from public.agencies a
    join public.profiles pr on pr.id = a.agency_user_id
   where a.id = p_agency_id;
  select * into v_agency from public.agencies where id = p_agency_id;

  return jsonb_build_object(
    'agency', jsonb_build_object(
      'id', v_agency.id,
      'name', v_agency.name,
      'slug', v_agency.slug,
      'legal_name', v_agency.legal_name,
      'country_code', v_agency.country_code,
      'operating_countries', to_jsonb(v_agency.operating_countries),
      'primary_language', v_agency.primary_language,
      'supported_languages', to_jsonb(v_agency.supported_languages),
      'logo_url', v_agency.logo_url,
      'logo_key', v_agency.logo_key,
      'cover_url', v_agency.cover_url,
      'cover_key', v_agency.cover_key,
      'public_bio', v_agency.public_bio,
      'description', v_agency.description,
      'website_url', v_agency.website_url,
      'contact_email', v_agency.contact_email,
      'contact_phone', v_agency.contact_phone,
      'status', v_agency.status,
      'verification_status', v_agency.verification_status,
      'agency_user_id', v_agency.agency_user_id,
      'identity_username', v_identity_username,
      'identity_status', v_agency.identity_status,
      'listing_enabled', coalesce(v_agency.listing_enabled, true),
      'applications_open', coalesce(v_agency.applications_open, true),
      'show_team', coalesce(v_agency.show_team, true),
      'show_rates', coalesce(v_agency.show_rates, true),
      'show_volume', coalesce(v_agency.show_volume, true),
      'highlights', coalesce(v_agency.highlights, '[]'::jsonb),
      'created_at', v_agency.created_at
    ),
    'role', v_member.agency_role
  );
end;
$$;

revoke all on function public.agency_settings_for(uuid) from public, anon;
grant execute on function public.agency_settings_for(uuid) to authenticated;

comment on function public.agency_settings_for(uuid) is
  'Ajans ayarları okuması; kapak, halka açık bio, vurgular ve görünürlük anahtarlarını da taşır.';

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228950000', 'agency_profile_page_and_join_requests')
on conflict (version) do update set name = excluded.name;
