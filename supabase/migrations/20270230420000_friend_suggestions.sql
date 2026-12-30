-- =============================================================================
-- 20270230420000_friend_suggestions.sql
--
-- "Sigo önerileri" — Mesajlar sekmesinin başındaki kişi önerisi şeridi.
--
-- Amaç
--   Karşı cinsten, son 14 gün içinde uygulamaya girmiş, henüz sohbeti olmayan
--   kişileri günlük dönen bir sırayla önermek; kullanıcı tek dokunuşla sohbet
--   açsın ("Mesaj gönder") ya da "Geç" ile o kişiyi 30 gün boyunca görmesin.
--   Eşleşme kuralı keşfet/kişi listesiyle aynıdır (`discovery_gender`):
--   cinsiyeti belirtilmiş izleyici YALNIZ karşı ikili cinsiyeti görür;
--   cinsiyeti belirtilmemiş izleyici herkesi görür. Ajans, yönetici ve resmî
--   hesaplar önerilmez; engel, mevcut sohbet, pasif/18 altı/doğrulaması
--   başarısız hesaplar ve 14 gündür görülmeyenler dışarıdadır.
--
-- Durum tablosu
--   `friend_suggestion_state`: kullanıcı → hedef için sunulma, geçilme ve
--   tıklanma zamanı. İstemciye hiç açık değildir (RLS + revoke); tüm okuma ve
--   yazma SECURITY DEFINER RPC'lerden geçer. Satır silinmez; `served_at`
--   güncellenir, böylece "bu kişi bana en son ne zaman gösterildi" bilgisi
--   sıralamada kullanılır (hiç gösterilmeyenler önce, sonra en eski gösterilen).
--
-- RPC'ler
--   get_friend_suggestions(p_limit)      : dönen adaylar + sunuldu damgası +
--                                          `mutual` (karşı taraf da son 14 günde
--                                          bu kullanıcıyı görüp geçmedi mi?)
--   dismiss_friend_suggestion(p_target)  : "Geç" — 30 gün gizler
--   mark_friend_suggestion_clicked(p_target) : kart açıldı (analitik)
--
-- Sıralama (kişi seçimi, güzellik puanı yok):
--   1) daha önce hiç gösterilmemiş / en eski gösterilen
--   2) şu an çevrimiçi
--   3) avatarlı, sonra biyografili
--   4) son 24 saat / 7 gün / 14 gün etkinlik kovası
--   5) günlük tuzlu md5 sırası (aynı kova içinde gün gün değişir)
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Durum tablosu
-- -----------------------------------------------------------------------------
create table if not exists public.friend_suggestion_state (
  user_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  served_at timestamptz not null default now(),
  dismissed_at timestamptz,
  clicked_at timestamptz,
  primary key (user_id, target_id),
  constraint friend_suggestion_state_distinct check (user_id <> target_id)
);

-- Karşılıklılık sorgusu: "hedef beni gösterdi mi?" (target_id üzerinden).
create index if not exists friend_suggestion_state_target_idx
  on public.friend_suggestion_state (target_id, served_at desc);

alter table public.friend_suggestion_state enable row level security;

revoke all on table public.friend_suggestion_state from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2) Öneri listesi
-- -----------------------------------------------------------------------------
create or replace function public.get_friend_suggestions(p_limit integer default 5)
returns table(
  id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  gender text,
  identity_verified boolean,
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
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      (nullif(btrim(coalesce(p.bio, '')), '') is not null) as has_bio,
      case
        when up.last_seen_at > now() - interval '1 day' then 0
        when up.last_seen_at > now() - interval '7 days' then 1
        else 2
      end as activity_bucket,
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
      -- Son 14 günde görülmüş hesaplar (kişi listesiyle aynı etkinlik penceresi).
      and up.last_seen_at is not null
      and up.last_seen_at > now() - interval '14 days'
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
          c.last_served_at asc,
          c.is_online desc,
          c.has_avatar desc,
          c.has_bio desc,
          c.activity_bucket asc,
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
-- 3) "Geç" — 30 gün gizle
-- -----------------------------------------------------------------------------
create or replace function public.dismiss_friend_suggestion(p_target uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := public.feed_active_user();
begin
  if p_target is null or p_target = v_uid then
    raise exception 'invalid_target' using errcode = '22023';
  end if;

  insert into public.friend_suggestion_state (user_id, target_id, served_at, dismissed_at)
  values (v_uid, p_target, now(), now())
  on conflict (user_id, target_id) do update
    set dismissed_at = now();

  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4) Kart tıklaması (profil/sonuç analitiği) — yalnız sunulmuş satırı işaretler
-- -----------------------------------------------------------------------------
create or replace function public.mark_friend_suggestion_clicked(p_target uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := public.feed_active_user();
begin
  if p_target is null or p_target = v_uid then
    raise exception 'invalid_target' using errcode = '22023';
  end if;

  update public.friend_suggestion_state
  set clicked_at = now()
  where user_id = v_uid and target_id = p_target;

  return found;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5) Yetkiler
-- -----------------------------------------------------------------------------
revoke all on function public.get_friend_suggestions(integer) from public, anon;
grant execute on function public.get_friend_suggestions(integer) to authenticated, service_role;

revoke all on function public.dismiss_friend_suggestion(uuid) from public, anon;
grant execute on function public.dismiss_friend_suggestion(uuid) to authenticated, service_role;

revoke all on function public.mark_friend_suggestion_clicked(uuid) from public, anon;
grant execute on function public.mark_friend_suggestion_clicked(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230420000', 'friend_suggestions')
on conflict (version) do update set name = excluded.name;

commit;
