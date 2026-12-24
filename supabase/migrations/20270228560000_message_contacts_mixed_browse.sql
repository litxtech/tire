-- "Yeni mesaj yaz" liste arama: aynı cinsiyet görünmüyordu.
--
-- CANLI doğrulama (2026-12-24, geri alınan transaction'larda):
--   • Açık ARAMA zaten karışıktı: erkek hesap 'twenty' (erkek) buldu, kadın
--     hesap 'at' yazınca 'atina' (kadın) geldi. Yani cinsiyet aramayı kesmiyordu.
--   • Asıl sorun GEZİNME listesinde: kadın hesapta "Herkesi göster" 20/20 erkek
--     döndürdü. Sıralama karşı cinsi 0, cinsiyetsizi 1, aynı cinsiyeti 2 numara
--     ile en sona atıyor; istemci de hep limit 20 / offset 0 gönderdiği için
--     aynı cinsiyet ilk sayfaya hiç sığmıyor. Karşı cins havuzu geniş olduğunda
--     (362 erkek / 76 kadın) kadın kullanıcı kendi cinsiyetini hiç göremiyor.
--
-- Düzeltme: sıralama ağırlıklı tur (round-robin) olur — her turda önce karşı
-- cins, sonra belirtilmemiş, sonra aynı cinsiyet gelir; böylece karşı cins
-- önceliği korunur ama aynı cinsiyet ilk sayfada da görünür. Açık aramanın
-- sıralaması (birebir eşleşme → önek → ad öneki) değişmez.
--
-- Davranış kaybı olmaması için yeni bir parametre eklendi: p_mixed.
-- Varsayılan false = bugünkü kesin öncelik sıralaması. Onboarding "sohbet
-- başlat" bandı message_contacts'ı 5 konumlandırılmış argümanla çağırdığı için
-- eskisi gibi yalnızca karşı cins ağırlıklı kalır; yalnızca "Yeni mesaj" ekranı
-- p_mixed=true ister.
--
-- İmza değiştiği için eski 5 argümanlı sürüm düşürülür (PostgREST iki aşırı
-- yüklemeyi "could not determine function" ile reddeder). Yetki satırları
-- 20270218170000 ile aynı tutulur.

drop function if exists public.message_contacts(text, boolean, boolean, integer, integer);

create or replace function public.message_contacts(
  p_search text default null,
  p_female_only boolean default false,
  p_exclude_existing boolean default false,
  p_limit integer default 20,
  p_offset integer default 0,
  p_mixed boolean default false
)
returns table(
  id uuid, username text, first_name text, last_name text, avatar_url text,
  country_code text, gender text, identity_verified boolean, is_online boolean,
  last_seen_at timestamptz, has_conversation boolean
)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  with me as (
    select
      (select auth.uid()) as uid,
      public.discovery_gender(vp.gender) as viewer_gender
    from (select 1) anchor
    left join public.profiles vp on vp.id = (select auth.uid())
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code::text as country_code,
      p.gender,
      p.identity_verified,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.discovery_gender(p.gender) as candidate_gender,
      exists (
        select 1
        from public.conversations c
        where c.pair_key =
          least(me.uid::text, p.id::text) || ':' || greatest(me.uid::text, p.id::text)
      ) as has_conversation
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join me
    cross join term t
    where me.uid is not null
      and p.id <> me.uid
      and pp.role::text not in ('admin', 'superadmin')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = me.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = me.uid)
      )
      and (
        p.discoverable
        or exists (
          select 1
          from public.conversations c2
          where c2.pair_key =
            least(me.uid::text, p.id::text) || ':' || greatest(me.uid::text, p.id::text)
        )
      )
      -- "Aktif kadınlar" filtresi: kadın + trans kadın.
      and (not coalesce(p_female_only, false) or public.discovery_gender(p.gender) = 'female')
      -- Kişi önerileri: hiç girmemiş veya 14 gündür görülmeyen hesaplar önerilmez.
      -- Açık arama (t.q dolu) bu kısıtlamadan muaftır.
      and (
        t.q is not null
        or (
          up.last_seen_at is not null
          and up.last_seen_at > now() - interval '14 days'
        )
      )
      and (
        t.q is null
        or p.username_lower like '%' || t.q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || t.q || '%'
      )
  ),
  bucketed as (
    -- 0 = karşı cins, 1 = cinsiyeti belirtilmemiş, 2 = aynı cinsiyet.
    -- İzleyici cinsiyeti yoksa (veya ikili değilse) herkes 0 numara: filtre yok.
    select
      c.*,
      case
        when me.viewer_gender is null then 0
        when c.candidate_gender is null then 1
        when c.candidate_gender <> me.viewer_gender then 0
        else 2
      end as gender_bucket
    from candidates c
    cross join me
  ),
  ranked as (
    select
      b.*,
      row_number() over (
        partition by b.gender_bucket
        order by b.is_online desc, b.raw_last_seen desc nulls last, b.username
      ) as bucket_row
    from bucketed b
  )
  select
    r.id,
    r.username,
    r.first_name,
    r.last_name,
    r.avatar_url,
    r.country_code,
    r.gender,
    r.identity_verified,
    r.is_online,
    r.last_seen_at,
    r.has_conversation
  from ranked r
  cross join me
  cross join term t
  where not (coalesce(p_exclude_existing, false) and r.has_conversation)
  order by
    case
      when t.q is not null then
        case
          when r.username = t.q then 0
          when r.username like t.q || '%' then 1
          when lower(coalesce(r.first_name, '')) like t.q || '%' then 2
          else 3
        end
      -- Karışık gezinme: tur anahtarı. 0 numara her turda bir, diğerleri iki
      -- numarada bir yer alır; karşı cins öne çıkar ama aynı cinsiyet ilk
      -- sayfada da görünür.
      when coalesce(p_mixed, false) then
        case r.gender_bucket
          when 0 then (r.bucket_row - 1)::numeric
          else (r.bucket_row - 1)::numeric * 2 + r.gender_bucket / 4.0
        end
      else r.gender_bucket
    end,
    r.is_online desc,
    r.raw_last_seen desc nulls last,
    r.username
  limit least(greatest(coalesce(p_limit, 20), 1), 30)
  offset greatest(coalesce(p_offset, 0), 0);
$function$;

revoke all on function public.message_contacts(text, boolean, boolean, integer, integer, boolean)
  from public, anon;
grant execute on function public.message_contacts(text, boolean, boolean, integer, integer, boolean)
  to authenticated, service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228560000', 'message_contacts_mixed_browse')
on conflict (version) do nothing;
