-- 20270228910000_agency_leaderboard.sql
-- Ajanslar sıralaması (ürün sahibi kararı 2026-12-26).
--
-- Kapsam: Keşfet ekranındaki "Ajanslar" sekmesi, tüm zamanlara ve yalnızca ağ
-- büyüklüğüne göre sıralanır. Para, ciro, komisyon veya cüzdan rakamları bu
-- yüzeyde hiç okunmaz; agency_commission_ledger ve finans tablolarına
-- dokunulmaz. Sıralama sunucuda yapılır, istemci yalnızca yayımlanan listeyi
-- görür. Beraberlik kuralı kesindir: aktif yaratıcı, son 30 günde aktif
-- yaratıcı, aktif ekip üyesi, küçük harf ajans adı, ajans id.
--
-- Filtreler (ürün sahibi kararı 2026-12-26): ülke listesi, asgari aktif yaratıcı,
-- asgari ekip büyüklüğü ve "son 30 günde aktif" anahtarı. Filtreler sıralamayı
-- değiştirmez, yalnızca kümeyi daraltır. Ülke parametresi discover_users_page ile
-- aynı biçimde dizi alır; boş dizi filtre yok sayılır.
--
-- Kimlik kapıları (agency_directory ile aynı dil):
--   agencies.status = 'active', verification_status = 'verified',
--   agency_user_id dolu, ajans profili discoverable, profiles_private
--   durumu 'active'. Ajans kendi görünürlüğünü kapatınca listeden çıkar.
--   Karşılıklı engelleme listede de geçerlidir.
--
-- Bu göç yalnızca yeni bir okuma fonksiyonu ekler; mevcut hiçbir fonksiyon,
-- tablo veya politika değişmez.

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
       and a.verification_status = 'verified'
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

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228910000', 'agency_leaderboard')
on conflict (version) do update set name = excluded.name;
