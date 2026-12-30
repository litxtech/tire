-- =============================================================================
-- 20270230450000_friend_suggestions_active_call.sql
--
-- "Sigo önerileri" v2 — son aktifler önce + dakika ücretli arama düğmesi.
--
-- Değişiklikler
--   1) Aday havuzu son 7 gün içinde görülmüş hesaplardır ("son aktifler").
--      Sıralama artık tazelik önce gelir:
--        çevrimdışı 7 günlük bir aday, yeni girmiş bir adayın önüne geçmez.
--      Tazelik kovaları: 0 = şu an çevrimiçi (2 dk), 1 = son 1 saat,
--      2 = son 1 gün, 3 = son 7 gün. Aynı kovada rotasyon korunur:
--      hiç gösterilmemiş / en eski gösterilen önce gelir.
--   2) Son 24 saatte zaten gösterilmiş aday, tazelik kovasına +3 tekrar
--      cezası alır: taze tükenmedikçe aynı kişi üst üste önerilmez; havuz
--      küçükse (ör. az sayıda çevrimiçi aday) 24 saat dolmadan yeniden
--      önerilebilir, böylece şerit boş kalmaz. 24 saat sonra ceza kalkar.
--   3) `price_per_minute` döndürülür: öneri kartındaki arama düğmesi
--      "20/dk" gibi dakika ücretini gösterir; arama `startCall` ile başlatılır.
--
-- get_friend_suggestions dönüş sütunları değiştiği için fonksiyon düşürülüp
-- yeniden oluşturulur; yetkiler (public/anon kapalı, authenticated/service_role
-- açık) tekrar verilir. dismiss_friend_suggestion ve
-- mark_friend_suggestion_clicked değişmeden kalır.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Öneri listesi (v2)
-- -----------------------------------------------------------------------------
drop function if exists public.get_friend_suggestions(integer);

create function public.get_friend_suggestions(p_limit integer default 5)
returns table(
  id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  gender text,
  identity_verified boolean,
  price_per_minute integer,
  is_online boolean,
  last_seen_at timestamptz,
  mutual boolean
)
language plpgsql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_viewer_gender text;
  v_limit integer := least(greatest(coalesce(p_limit, 5), 1), 10);
begin
  select public.discovery_gender(vp.gender)
    into v_viewer_gender
  from public.profiles vp
  where vp.id = v_uid;

  return query
  with candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code::text as country_code,
      p.gender,
      p.identity_verified,
      coalesce(p.price_per_minute, 20)::integer as price_per_minute,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      (nullif(btrim(coalesce(p.bio, '')), '') is not null) as has_bio,
      case
        when up.last_seen_at > now() - interval '2 minutes' then 0
        when up.last_seen_at > now() - interval '1 hour' then 1
        when up.last_seen_at > now() - interval '1 day' then 2
        else 3
      end as activity_bucket,
      case
        when st.served_at > now() - interval '24 hours' then 3
        else 0
      end as repeat_penalty,
      coalesce(st.served_at, 'epoch'::timestamptz) as last_served_at,
      -- Karşılıklılık: hedef beni son 14 günde gördü ve son gösteriminden SONRA
      -- geçmedi. (Geçme eylemi gösterimden önceyse, yeniden sunulunca "geçmedi"
      -- sayılır: dismiss eski, served_at yeni olur.)
      exists (
        select 1
        from public.friend_suggestion_state o
        where o.user_id = p.id
          and o.target_id = v_uid
          and o.served_at > now() - interval '14 days'
          and (o.dismissed_at is null or o.dismissed_at < o.served_at)
      ) as mutual
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join public.user_presence up on up.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.friend_suggestion_state st
      on st.user_id = v_uid and st.target_id = p.id
    where p.id <> v_uid
      and pp.status = 'active'
      and p.discoverable
      -- Ajans, yönetici ve resmî hesaplar kişi önerisi olarak sunulmaz.
      and pp.role::text not in ('admin', 'superadmin', 'agency')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and not exists (
        select 1 from public.official_accounts oa where oa.user_id = p.id
      )
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v_uid)
      )
      -- "Son aktifler": yalnız son 7 günde görülmüş hesaplar aday olur.
      and up.last_seen_at is not null
      and up.last_seen_at > now() - interval '7 days'
      -- Mevcut sohbeti olanlar önerilmez (pair_key iki tarafın küçük/büyük sırası).
      and not exists (
        select 1
        from public.conversations c
        where c.pair_key =
          least(v_uid::text, p.id::text) || ':' || greatest(v_uid::text, p.id::text)
      )
      -- "Geç" denilen kişi 30 gün boyunca tekrar gösterilmez.
      and (
        st.dismissed_at is null
        or st.dismissed_at <= now() - interval '30 days'
      )
      -- Cinsiyet kuralı: belirtilmiş izleyici yalnız karşı ikili cinsiyeti görür;
      -- belirtilmemiş izleyici herkesi görür.
      and (
        v_viewer_gender is null
        or (
          public.discovery_gender(p.gender) is not null
          and public.discovery_gender(p.gender) <> v_viewer_gender
        )
      )
  ),
  picked as (
    select
      c.*,
      row_number() over (
        order by
          (c.activity_bucket + c.repeat_penalty) asc,
          c.last_served_at asc,
          c.is_online desc,
          c.has_avatar desc,
          c.has_bio desc,
          md5(v_uid::text || ':' || c.id::text || ':' || current_date::text) asc,
          c.id asc
      ) as rk
    from candidates c
  ),
  served as (
    insert into public.friend_suggestion_state (user_id, target_id, served_at)
    select v_uid, pk.id, now()
    from picked pk
    where pk.rk <= v_limit
    on conflict (user_id, target_id) do update
      set served_at = now()
    returning target_id
  )
  select
    pk.id,
    pk.username,
    pk.first_name,
    pk.last_name,
    pk.avatar_url,
    pk.country_code,
    pk.gender,
    pk.identity_verified,
    pk.price_per_minute,
    pk.is_online,
    pk.last_seen_at,
    pk.mutual
  from picked pk
  join served sv on sv.target_id = pk.id
  where pk.rk <= v_limit
  order by pk.rk;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2) Yetkiler (düşürme varsayılan PUBLIC hakkını sıfırlar, yeniden kapatılır)
-- -----------------------------------------------------------------------------
revoke all on function public.get_friend_suggestions(integer) from public, anon;
grant execute on function public.get_friend_suggestions(integer) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230450000', 'friend_suggestions_recency_call')
on conflict (version) do update set name = excluded.name;

commit;
