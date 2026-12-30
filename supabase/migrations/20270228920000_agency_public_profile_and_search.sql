-- 20270228920000_agency_public_profile_and_search.sql
-- Ajans profil paritesi + birleşik arama önerisi (ürün sahibi kararı 2026-12-26).
--
-- Talep: "ajans profilleri dışarıdan tıpkı kullanıcı profilleri gibi ziyaret
-- edilsin, ajanslara tıpkı normal kullanıcılara yapıldığı gibi işlem yapılabilsin,
-- arama geniş filtreli + tahmin/öneri olsun, ajanslar aranıp bulunsun, ajansın
-- avatarı ve ismi ajans profilinde görünsün."
--
-- Mevcut durum (20270228870001 + 20270228900000 kararları):
--   * Ajans kimliği normal bir profiles satırıdır; profiles_select_authenticated
--     politikasında rol filtresi yoktur, yani profil zaten kullanıcı adı ile
--     ziyaret edilebilir ve sohbet/arama/arkadaş/hediye/bildir-engelle aksiyonları
--     kişi hesaplarıyla aynı RPC'lerden geçer. Bu göç o aksiyon yüzeyine DOKUNMAZ.
--   * Kazanç tarafı değişmez: ajans kimliğiyle yapılan çağrının kazancı mevcut
--     mantıkla aranan hesabın earnings_ledger'ına yazılır; agency_commission_ledger,
--     cüzdan ve oran mantığına hiç girilmez.
--
-- Bu göçün ekledikleri (yalnızca yeni yüzeyler, mevcut fonksiyon/politika değişmez):
--   1) account_kind(p_ids uuid[])       — kartlarda "Ajans" rozeti için tek sorguluk toplu yüklem.
--   2) agency_identity_sync()           — agencies yayınlanan alanları değiştiğinde kimlik
--      profilini (avatar/isim/bio/ülke) güncel tutan AFTER UPDATE tetikleyicisi.
--   3) agency_public_profile(uuid)      — profil sayfasındaki ajans paneli: kimlik + metrikler.
--   4) search_suggestions(...)          — Keşfet arama kutusundaki birleşik Kişiler/Ajanslar önerisi.
--
-- Görünürlük dili agency_leaderboard (20270228910000) ile birebir aynıdır:
--   agencies.status='active', verification_status='verified', agency_user_id dolu,
--   ajans profili discoverable, profiles_private durumu 'active', karşılıklı engel yok.
-- Yayımlanmamış/doğrulanmamış ajansın paneli dönmez; profil sayfası kişisel profil
-- olarak kalmaya devam eder.
--
-- Gizlilik: yaratıcı listesi (roster) kamuya açık değildir. Yalnızca ajansın aktif
-- üyesi olan izleyiciye, görünürlük kapularından geçmiş en fazla 8 yaratıcı
-- önizlemesi döner. Diğer izleyiciler yalnızca toplam sayıları görür; böylece
-- "bu kullanıcı bu ajansa bağlı" bilgisi yaratıcının kabulü dışında yayılmaz.
-- Roster, izleyicinin engellediği yaratıcıyı gizler; ajans kimliğinin kendi
-- engeli üyenin iç listesini gizlemez (ajansın kendi yaratıcı envanteri).
--
-- Para: üç yeni okuma yüzeyinin de payload'ında coin/ciro/komisyon/bakiye/ücret
-- alanı yoktur.

-- ---------------------------------------------------------------------------
-- 1) Hesap türü (toplu)
-- ---------------------------------------------------------------------------
create or replace function public.account_kind(p_ids uuid[])
returns table(user_id uuid, kind text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select x.id::uuid as user_id,
         case
           when a.id is not null then 'agency'
           when pp.role::text = 'agency' then 'agency'
           else 'person'
         end as kind
    from unnest(coalesce(p_ids, '{}'::uuid[])) as x(id)
    left join public.agencies a on a.agency_user_id = x.id
    left join public.profiles_private pp on pp.user_id = x.id;
$$;

revoke all on function public.account_kind(uuid[]) from public, anon;
grant execute on function public.account_kind(uuid[]) to authenticated, service_role;

comment on function public.account_kind(uuid[]) is
  'Verilen hesapların ajans kimliği olup olmadığını tek sorguda döner (agency|person).';

-- ---------------------------------------------------------------------------
-- 2) Ajans → kimlik profili eşzamanlaması
-- ---------------------------------------------------------------------------
-- Yalnızca değeri GERÇEKTEN değişen alan yazılır. Böylece ajans sahibinin kendi
-- profil düzenlemesi (kendi avatarı, kendi bio'su) sıradan bir ajans güncellemesiyle
-- ezilmez; ajans markası değiştiğinde ise marka kaynak olmaya devam eder.
create or replace function public.agency_identity_sync()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_target uuid := coalesce(new.agency_user_id, old.agency_user_id);
  v_touch_name boolean := new.name is distinct from old.name;
  v_touch_bio boolean := new.public_bio is distinct from old.public_bio
                      or new.description is distinct from old.description;
  v_touch_logo boolean := new.logo_url is distinct from old.logo_url;
  v_touch_country boolean := new.country_code is distinct from old.country_code;
  v_name text;
  v_bio text;
  v_logo text;
  v_country text;
begin
  if v_target is null then
    return new;
  end if;
  if not (v_touch_name or v_touch_bio or v_touch_logo or v_touch_country) then
    return new;
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_target) then
    return new;
  end if;

  if v_touch_name then
    v_name := left(nullif(btrim(new.name), ''), 60);
  end if;
  if v_touch_bio then
    v_bio := left(nullif(btrim(coalesce(nullif(btrim(coalesce(new.public_bio, '')), ''),
                                        coalesce(new.description, ''), '')), ''), 300);
  end if;
  if v_touch_logo then
    v_logo := new.logo_url;
  end if;
  if v_touch_country then
    v_country := new.country_code;
  end if;

  -- Gereksiz yazım/churn yok: hedef değer zaten profilde duruyorsa satıra dokunulmaz.
  update public.profiles p
     set first_name = case when v_touch_name then v_name else p.first_name end,
         bio = case when v_touch_bio then v_bio else p.bio end,
         avatar_url = case when v_touch_logo then v_logo else p.avatar_url end,
         country_code = case when v_touch_country then v_country else p.country_code end,
         updated_at = now()
   where p.id = v_target
     and (
       (v_touch_name and p.first_name is distinct from v_name)
       or (v_touch_bio and p.bio is distinct from v_bio)
       or (v_touch_logo and p.avatar_url is distinct from v_logo)
       or (v_touch_country and p.country_code is distinct from v_country)
     );

  return new;
end;
$$;

revoke all on function public.agency_identity_sync() from public, anon, authenticated;

drop trigger if exists agency_identity_sync on public.agencies;
create trigger agency_identity_sync
after update of name, public_bio, description, country_code, logo_url, agency_user_id
on public.agencies
for each row execute function public.agency_identity_sync();

-- ---------------------------------------------------------------------------
-- 3) Profil sayfasındaki ajans paneli
-- ---------------------------------------------------------------------------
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
  v_agency_id uuid;
  v_is_member boolean := false;
  v_row jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    return null;
  end if;

  -- Kapılar agency_leaderboard ile aynı; bulunamazsa null (panel çizilmez).
  select a.id
    into v_agency_id
    from public.agencies a
    join public.profiles pr on pr.id = a.agency_user_id
   where a.agency_user_id = p_user_id
     and a.status = 'active'
     and a.verification_status = 'verified'
     and pr.discoverable
     and exists (
       select 1 from public.profiles_private pp
        where pp.user_id = a.agency_user_id
          and pp.status = 'active'
     )
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
           or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
     );

  if v_agency_id is null then
    return null;
  end if;

  v_is_member := exists (
    select 1 from public.agency_members m
     where m.agency_id = v_agency_id
       and m.user_id = v_uid
       and m.status = 'active'
  );

  select jsonb_build_object(
    'agency_id', a.id,
    'agency_user_id', a.agency_user_id,
    'name', a.name,
    'slug', a.slug,
    'username', pr.username,
    'logo_url', a.logo_url,
    'cover_url', a.cover_url,
    'public_bio', nullif(btrim(coalesce(nullif(btrim(coalesce(a.public_bio, '')), ''),
                                        coalesce(a.description, ''), '')), ''),
    'country_code', a.country_code,
    'verification_status', a.verification_status::text,
    'metrics', jsonb_build_object(
      'active_creators', (
        select count(*)::int
          from public.agency_creator_memberships cm
         where cm.agency_id = a.id
           and cm.creator_status = 'active'
      ),
      'recent_creators', (
        select count(*)::int
          from public.agency_creator_memberships cm
          join public.user_presence up on up.user_id = cm.creator_user_id
         where cm.agency_id = a.id
           and cm.creator_status = 'active'
           and up.last_seen_at > v_as_of - interval '30 days'
      ),
      'team_size', (
        select count(*)::int
          from public.agency_members m
         where m.agency_id = a.id
           and m.status = 'active'
      )
    ),
    'viewer', jsonb_build_object(
      'is_member', v_is_member,
      'is_self', a.agency_user_id = v_uid
    ),
    'creators', case
      when v_is_member then (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'user_id', c.id,
                 'username', c.username,
                 'display_name', c.first_name,
                 'avatar_url', c.avatar_url,
                 'is_online', c.is_online
               ) order by c.seen_at desc nulls last), '[]'::jsonb)
          from (
            select p.id, p.username, p.first_name, p.avatar_url,
                   coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
                   up.last_seen_at as seen_at
              from public.agency_creator_memberships cm
              join public.profiles p on p.id = cm.creator_user_id
              join public.profiles_private pp on pp.user_id = p.id
              left join public.user_presence up on up.user_id = p.id
             where cm.agency_id = a.id
               and cm.creator_status = 'active'
               and p.discoverable
               and pp.status = 'active'
               and not exists (
                 select 1 from public.blocks b
                  where (b.blocker_id = v_uid and b.blocked_id = p.id)
                     or (b.blocker_id = p.id and b.blocked_id = v_uid)
               )
             order by up.last_seen_at desc nulls last
             limit 8
          ) c
      )
      else null
    end
  )
  into v_row
  from public.agencies a
  join public.profiles pr on pr.id = a.agency_user_id
  where a.id = v_agency_id;

  return v_row;
end;
$$;

revoke all on function public.agency_public_profile(uuid) from public, anon;
grant execute on function public.agency_public_profile(uuid) to authenticated, service_role;

comment on function public.agency_public_profile(uuid) is
  'Profil sayfasındaki herkese açık ajans paneli; kapılardan geçmezse null döner. Para alanı taşımaz.';

-- ---------------------------------------------------------------------------
-- 4) Birleşik arama önerisi (Kişiler + Ajanslar)
-- ---------------------------------------------------------------------------
-- Kümeler tek kaynaktan gelir: kişiler discover_users_page (ajans kimlikleri
-- account_is_person ile çıkarılır, onlar kendi grubunda görünür), ajanslar
-- agency_leaderboard. Görünürlük kapuları böylece tek yerde kalır.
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
             'country_code', r.value ->> 'country_code',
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
  'Keşfet arama kutusundaki birleşik öneri: {people, agencies}; para alanı taşımaz.';

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228920000', 'agency_public_profile_and_search')
on conflict (version) do update set name = excluded.name;
