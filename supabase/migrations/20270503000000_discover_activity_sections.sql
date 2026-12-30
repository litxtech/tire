-- 20270503000000_discover_activity_sections.sql
--
-- Keşfet'te "Yalnızca çevrimiçi" filtresi varsayılan olduğu için liste 4-6
-- kartta bitiyor ve ekran boş kalıyordu. Bu göç, ana listenin altına gelecek
-- AKTİVİTE BÖLÜMLERİNİ tek istekte dönen yeni bir salt-okuma fonksiyonu ekler.
-- Mevcut `discover_users_page` / `discover_users` HİÇ değişmez; sıralaması,
-- imzası ve eski yapımlardaki davranışı aynı kalır.
--
-- Bölümler (activity_bucket):
--   1 = son 1 saat, 2 = son 3 saat, 3 = son 6 saat, 4 = son 24 saat, 5 = son 7 gün
--
-- Bilinçli ürün kararları:
--   * Şu anda çevrimiçi olanlar ana listede zaten duruyor; burada tekrar
--     edilmez (istemci ayrıca gördüğü kimlikleri p_exclude_ids ile geçirir).
--   * 7 günden eski hesaplar dışarıda bırakılır: cevapsız arama riskini
--     büyütmemek için "aktif olmayan" ile "ölü" ayrımı korunur.
--   * Son görülmesini gizleyen hesap (profiles_private.show_last_seen = false)
--     hiç listelenmez; bölüm başlığının kendisi bir aktivite iddiasıdır ve
--     kullanıcıya gösterilmeyen bilgiyi dolaylı olarak açıklamaz.
--   * Cinsiyet görünürlüğü, 18+, ajans muafiyeti, bloklama, doğrulama, fiyat
--     aralığı ve VIP filtre kapıları `discover_users_page` ile birebir aynıdır.

begin;

create or replace function public.discover_activity_sections(
  p_country_codes text[] default null,
  p_min_price integer default 20,
  p_max_price integer default 70,
  p_search text default null,
  p_language_codes text[] default null,
  p_min_age integer default null,
  p_max_age integer default null,
  p_exclude_ids uuid[] default null,
  p_limit_per_bucket integer default 8
) returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  cover_url text,
  country_code text,
  price_per_minute smallint,
  created_at timestamptz,
  is_online boolean,
  last_seen_at timestamptz,
  is_vip boolean,
  is_rich boolean,
  activity_bucket smallint
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_flags as (
    select
      v.uid,
      public.vip_entitled(v.uid, 'vip_filters') as can_filter,
      public.discovery_gender(vp.gender) as viewer_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  snapshot as (
    select now() as ref_time
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      case when cover_post.id is not null then cover_media.url end as cover_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      false as is_online,
      up.last_seen_at,
      public.vip_active_for(p.id) as is_vip,
      (
        p.rich_badge_expires_at is not null
        and p.rich_badge_expires_at > sn.ref_time
        and not p.rich_badge_hidden
      ) as is_rich,
      public.discovery_gender(p.gender) as candidate_gender,
      pp.role::text as candidate_role,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      extract(epoch from (sn.ref_time - up.last_seen_at)) as seen_age_seconds,
      case
        when up.last_seen_at > sn.ref_time - interval '1 hour' then 1
        when up.last_seen_at > sn.ref_time - interval '3 hours' then 2
        when up.last_seen_at > sn.ref_time - interval '6 hours' then 3
        when up.last_seen_at > sn.ref_time - interval '24 hours' then 4
        else 5
      end::smallint as activity_bucket
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join public.user_presence up on up.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.feed_media cover_media on cover_media.id = pp.discover_media_id
    left join public.feed_posts cover_post
      on cover_post.id = cover_media.post_id
     and cover_post.user_id = p.id
     and cover_post.status = 'visible'
     and not cover_post.feed_hidden
     and cover_media.kind = 'photo'
    cross join viewer_flags vf
    cross join term t
    cross join snapshot sn
    where vf.uid is not null
      and p.id <> vf.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = vf.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = vf.uid)
      )
      and pp.show_last_seen
      and up.last_seen_at <= sn.ref_time - interval '2 minutes'
      and up.last_seen_at > sn.ref_time - interval '7 days'
      and coalesce(not (p.id = any (p_exclude_ids)), true)
      and (
        p_country_codes is null
        or cardinality(p_country_codes) = 0
        or p.country_code::text = any (p_country_codes)
      )
      and p.price_per_minute >= least(greatest(coalesce(p_min_price, 20), 20), 70)
      and p.price_per_minute <= greatest(least(coalesce(p_max_price, 70), 70), 20)
      and (
        t.q is null
        or p.username_lower like '%' || t.q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.bio, '')) like '%' || t.q || '%'
      )
      -- VIP filtreleri yalnızca yetkili üyede uygulanır; diğerlerinde yok sayılır.
      and (
        not vf.can_filter
        or p_language_codes is null
        or cardinality(p_language_codes) = 0
        or pp.language = any (p_language_codes)
      )
      and (
        not vf.can_filter
        or p_min_age is null
        or pp.birth_date <= (current_date - make_interval(years => least(greatest(p_min_age, 18), 99)))::date
      )
      and (
        not vf.can_filter
        or p_max_age is null
        or pp.birth_date >= (current_date - make_interval(years => least(greatest(p_max_age, 18), 99) + 1))::date
      )
  ),
  visible as (
    select c.*
    from candidates c
    cross join viewer_flags vf
    where vf.viewer_gender is null
      -- Ajans kimliği bir kişi olmadığı için cinsiyet eşleşmesine tabi değil.
      or c.candidate_role = 'agency'
      or (
        c.candidate_gender is not null
        and c.candidate_gender <> vf.viewer_gender
      )
  ),
  ranked as (
    select
      v.*,
      row_number() over (
        partition by v.activity_bucket
        order by v.has_avatar desc, v.seen_age_seconds asc, v.created_at desc, v.id
      ) as bucket_rank
    from visible v
  )
  select
    r.id,
    r.username,
    r.first_name,
    r.last_name,
    r.bio,
    r.avatar_url,
    r.cover_url,
    r.country_code,
    r.price_per_minute,
    r.created_at,
    r.is_online,
    r.last_seen_at,
    r.is_vip,
    r.is_rich,
    r.activity_bucket
  from ranked r
  where r.bucket_rank <= least(greatest(coalesce(p_limit_per_bucket, 8), 1), 12)
  order by r.activity_bucket asc, r.bucket_rank asc;
$function$;

-- ---------------------------------------------------------------------------
-- Erişim: keşfet listeleriyle aynı çizgi (anon çalıştıramaz, giriş şart).
-- ---------------------------------------------------------------------------
revoke execute on function public.discover_activity_sections(
  text[], integer, integer, text, text[], integer, integer, uuid[], integer
) from public, anon, authenticated;

grant execute on function public.discover_activity_sections(
  text[], integer, integer, text, text[], integer, integer, uuid[], integer
) to authenticated, service_role;

-- Bölüm başlıklarını yöneticinin kapatabilmesi için bayrak kataloğuna satır.
insert into public.feature_controls (feature_key, enabled, updated_by)
values ('discover.activity_sections', true, '75e65104-52d6-45b5-800e-fbf30162a190'::uuid)
on conflict (feature_key) do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270503000000', 'discover_activity_sections')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';
commit;
