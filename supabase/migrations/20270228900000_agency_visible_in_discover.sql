-- 20270228900000_agency_visible_in_discover.sql
-- Ajans kimliği — Keşfet görünürlüğü kararı (ürün sahibi onayı 2026-12-25).
--
-- Önceki karar: "ajans hesapları keşif/eşleşme/liderlik/aramada dışarıda kalsın".
-- Yeni karar: ajans hesapları Keşfet akışında ve kullanıcı adı aramasında normal
-- hesap gibi görünür ve aranabilir. Yakınımda, kişi önerileri, eşleşme ve
-- liderlik kişiye özel kalmaya devam eder. Yönetici hesapları da Keşfet'te
-- görünür olur (resmî hesap allowlist'i nearby/message_contacts'ta durur).
--
-- Gövdeler offline PGlite yığınından (bu dosyadan önceki tüm göçler) aynen
-- alındı; yalnızca aşağıdaki damlalar eklendi:
--   discover_users_page / discover_users
--     1) candidates: `pp.role::text as candidate_role`
--     2) yönetici/resmî hesap rol bloğu kaldırıldı
--     3) 30 günlük presence kapısı ajans rolünden muaf
--     4) ters cinsiyet kapısı ajans rolünden muaf (ajans bir kişi değil, gender null)
--   nearby_users / message_contacts: `pp.role::text <> 'agency'` (kişi yüzeyi)
--   agency_identity_create: profiles.discoverable = true (insert + upsert)
--   get_profile_age: ajans rolinde null (1900 doğum tarihi yaş olarak görünmesin)
-- Para, komisyon oranı, cüzdan ve defter mantığına dokunulmaz.

-- 1) Provizyon: ajans profili keşfedilebilir doğar.

CREATE OR REPLACE FUNCTION public.agency_identity_create(p_agency_id uuid, p_email text DEFAULT NULL::text, p_username text DEFAULT NULL::text, p_display_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_agency public.agencies;
  v_email text;
  v_username text;
  v_display text;
  v_new_id uuid := gen_random_uuid();
  v_created boolean := false;
  v_bonus bigint;
begin
  if p_agency_id is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  -- İdempotent: bağ kurulmuşsa mevcut kimliği döndür, ikinci hesap açma.
  if v_agency.agency_user_id is not null then
    return jsonb_build_object(
      'agency_id', v_agency.id,
      'agency_user_id', v_agency.agency_user_id,
      'username', (select pr.username from public.profiles pr where pr.id = v_agency.agency_user_id),
      'email', (select u.email from auth.users u where u.id = v_agency.agency_user_id),
      'identity_status', v_agency.identity_status,
      'created', false
    );
  end if;

  -- Kimlik e-postasi secimi: acik p_email > ajans contact_email > kimlik alani.
  -- contact_email hali hazirda bir KISI hesabina aitse (canlida gorulen 'honey' vakasi:
  -- ajans contact_email'i sahibin kendi giris e-postasi) kimlik e-postasi olarak KULLANILMAZ;
  -- akis @accounts.sigochat.com kimlik alanina duser. Aksi halde identity_email_taken ile
  -- provizyon reddediliyor ve backfill'de her kisi-e-postali ajans tikanir.
  -- Acik gelen p_email icin sozlesme degismedi: cakisrsa yine identity_email_taken.
  v_email := lower(btrim(coalesce(nullif(btrim(coalesce(p_email, '')), ''), '')));
  if v_email = '' then
    v_email := lower(btrim(coalesce(v_agency.contact_email, '')));
    if v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      v_email := '';
    elsif exists (select 1 from auth.users u where lower(u.email) = v_email) then
      v_email := '';
    end if;
  end if;
  if v_email = '' then
    v_email := 'agency-' || substr(replace(v_agency.slug, '-', '_'), 1, 40) || '@accounts.sigochat.com';
  end if;
  if char_length(v_email) > 320 then
    raise exception 'identity_email_too_long' using errcode = '22007';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'identity_email_taken' using errcode = '23505';
  end if;

  v_username := lower(btrim(coalesce(nullif(btrim(coalesce(p_username, '')), ''), '')));
  if v_username = '' then
    v_username := public.agency_username_from_slug(v_agency.slug, v_agency.id);
  end if;
  v_username := lower(v_username);
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'invalid_username' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles pr where pr.username_lower = v_username) then
    raise exception 'username_taken' using errcode = '23505';
  end if;

  v_display := left(nullif(btrim(coalesce(nullif(btrim(coalesce(p_display_name, '')), ''), v_agency.name)), ''), 60);

  -- handle_new_user sağlayıcı 'e-posta' olmayan satırda kilitli profil açar
  -- (user_xxx, onboarding kapalı); aşağıdaki upsert'ler bunu ajans profiline çevirir.
  insert into auth.users (
    id, email, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at
  )
  values (
    v_new_id,
    v_email,
    null,
    jsonb_build_object('provider', 'agency', 'providers', jsonb_build_array('agency')),
    jsonb_build_object('username', v_username, 'account_kind', 'agency', 'agency_id', v_agency.id::text),
    now(),
    now()
  );
  v_created := true;

  -- Paranın dokunulmazlığı: hoş geldin bonusu açıksa ajans kimliği coin almamalıdır.
  -- Ledger satırı silinmez (append-only); işlem baştan geri alınır.
  select count(*)::bigint into v_bonus
  from public.coin_ledger l
  where l.user_id = v_new_id;
  if coalesce(v_bonus, 0) > 0 then
    raise exception 'welcome_bonus_enabled_for_agency_identity' using errcode = '42501';
  end if;

  -- handle_new_user kilitli profil açtıysa güncelle, açmadıysa oluştur.
  -- 20270228900000: ajans kimliği herkese açık bir iş profilidir; Keşfet akışında
  -- ve kullanıcı adı aramasında normal hesap gibi görünür (aramaya da açık).
  insert into public.profiles (
    id, username, first_name, last_name, bio, avatar_url, country_code, discoverable
  )
  values (
    v_new_id, v_username, v_display, null,
    coalesce(v_agency.public_bio, left(coalesce(v_agency.description, ''), 300)),
    v_agency.logo_url, v_agency.country_code, true
  )
  on conflict (id) do update
    set username = excluded.username,
        first_name = excluded.first_name,
        bio = excluded.bio,
        avatar_url = coalesce(profiles.avatar_url, excluded.avatar_url),
        country_code = excluded.country_code,
        discoverable = true,
        updated_at = now();

  insert into public.profiles_private (
    user_id, birth_date, language, role, status, onboarding_completed
  )
  values (
    v_new_id,
    '1900-01-01'::date,
    case when v_agency.primary_language in ('tr', 'en') then v_agency.primary_language else 'en' end,
    'agency',
    'active',
    true
  )
  on conflict (user_id) do update
    set birth_date = excluded.birth_date,
        language = excluded.language,
        role = 'agency',
        status = 'active',
        onboarding_completed = true,
        updated_at = now();

  -- Resmî hesap kalıbı: auth.users insert'i yöneticilere "yeni kayıt" uyarısı
  -- düşürür; ajans provizyonu kullanıcı kaydı değildir, yan etki temizlenir.
  delete from public.notifications n
   where n.kind = 'system'
     and n.data ->> 'source' = 'admin_alert'
     and n.data ->> 'event' = 'registered'
     and n.data ->> 'user_id' = v_new_id::text;

  delete from public.push_queue q
   where q.dedupe_key like 'admin_alert:registered:' || v_new_id::text || ':%';

  -- agencies UPDATE'i agencies_guard → agency_assert_writable'dan geçer; provizyon
  -- askıdaki ajansları da kapsamalı olduğundan koruyucu bu bağlama adımında kapatılır
  -- (20270218160000_agency_integrity_fixes.sql kalıbı).
  alter table public.agencies disable trigger agencies_guard;
  update public.agencies
     set agency_user_id = v_new_id,
         identity_status = 'provisioned',
         identity_created_at = now(),
         updated_at = now()
   where id = v_agency.id;
  alter table public.agencies enable trigger agencies_guard;

  insert into public.agency_identity_events (agency_id, agency_user_id, event, detail)
  values (v_agency.id, v_new_id, 'provisioned', v_email);

  perform public.agency_audit(
    v_agency.id, 'agency_identity_created', 'agencies', v_agency.id::text,
    jsonb_build_object('agency_user_id', null),
    jsonb_build_object('agency_user_id', v_new_id, 'username', v_username),
    null, null
  );

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_user_id', v_new_id,
    'username', v_username,
    'email', v_email,
    'identity_status', 'provisioned',
    'created', v_created
  );
end;
$function$;


-- 2) Mevcut ajans kimlikleri: daha önce discoverable = false ile üretilmişlerse açılır.
--    Yalnızca ajans rolü/agency_user_id ile işaretli hesaplar etkilenir; kişisel
--    hesapların kendi görünürlük tercihi hiç değişmez.
update public.profiles p
   set discoverable = true,
       updated_at = now()
 where p.discoverable is not true
   and (
     exists (select 1 from public.agencies a where a.agency_user_id = p.id)
     or exists (
       select 1 from public.profiles_private pp
        where pp.user_id = p.id and pp.role::text = 'agency'
     )
   );

-- 3) Okuma yüzeyleri.

CREATE OR REPLACE FUNCTION public.discover_users_page(p_country_codes text[] DEFAULT NULL::text[], p_online_only boolean DEFAULT false, p_min_price integer DEFAULT 20, p_max_price integer DEFAULT 70, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_language_codes text[] DEFAULT NULL::text[], p_min_age integer DEFAULT NULL::integer, p_max_age integer DEFAULT NULL::integer, p_video_ready boolean DEFAULT false, p_cursor_online boolean DEFAULT NULL::boolean, p_cursor_score double precision DEFAULT NULL::double precision, p_cursor_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_snapshot_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_has_avatar boolean DEFAULT NULL::boolean, p_sort_version integer DEFAULT 1)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, bio text, avatar_url text, cover_url text, country_code text, price_per_minute smallint, created_at timestamp with time zone, is_online boolean, last_seen_at timestamp with time zone, is_vip boolean, sort_score double precision, snapshot_at timestamp with time zone, has_avatar boolean, is_rich boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_profile as (
    select
      v.uid,
      public.discovery_gender(vp.gender) as effective_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  viewer_flags as (
    select
      vp.uid,
      public.vip_entitled(vp.uid, 'vip_filters') as can_filter,
      vp.effective_gender as viewer_gender
    from viewer_profile vp
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  settings as (
    select
      coalesce((select visibility_enabled from public.vip_settings where id = 1), true) as vis_enabled,
      coalesce((select visibility_boost_percent from public.vip_settings where id = 1), 30) as boost_percent
  ),
  snapshot as (
    select coalesce(p_snapshot_at, now()) as ref_time
  ),
  page_cursor as (
    select
      p_cursor_online as online,
      p_cursor_score as score,
      p_cursor_created_at as created_at,
      p_cursor_id as id,
      p_cursor_has_avatar as has_avatar
    where p_cursor_online is not null
      and p_cursor_score is not null
      and p_cursor_created_at is not null
      and p_cursor_id is not null
      -- Yeni sıralamada cursor fotoğraf grubunu da taşımak zorunda.
      and (p_sort_version < 2 or p_cursor_has_avatar is not null)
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
      coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip,
      (p.rich_badge_expires_at is not null and p.rich_badge_expires_at > sn.ref_time and not p.rich_badge_hidden) as is_rich,
      public.discovery_gender(p.gender) as candidate_gender,
      pp.role::text as candidate_role,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      (
        extract(epoch from (sn.ref_time - coalesce(up.last_seen_at, sn.ref_time - interval '30 days')))
        * case
            when public.vip_active_for(p.id)
              and st.vis_enabled
              and public.vip_entitled(p.id, 'vip_visibility')
              then 1 - (st.boost_percent / 100.0)
            else 1
          end
      )::double precision as sort_score,
      sn.ref_time as snapshot_at
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.feed_media cover_media on cover_media.id = pp.discover_media_id
    left join public.feed_posts cover_post
      on cover_post.id = cover_media.post_id
     and cover_post.user_id = p.id
     and cover_post.status = 'visible'
     and not cover_post.feed_hidden
     and cover_media.kind = 'photo'
    cross join viewer_flags vf
    cross join term t
    cross join settings st
    cross join snapshot sn
    where vf.uid is not null
      and p.id <> vf.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      -- 20270228900000: Keşfet'te rol filtresi kaldırıldı. Ajans kimlikleri ve
      -- yönetici hesapları akışta ve aramada normal hesaplar gibi görünür.
      -- `official_accounts` allowlist'i artık yalnızca nearby_users/message_contacts
      -- yüzeylerinde anlam taşıyor.
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = vf.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = vf.uid)
      )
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
      -- Liste görünümünde presence kaydı olmayan (hiç girmemiş) veya 30 gündür
      -- görülmeyen hesaplar önerilmez; açık arama ile bulunabilir. Ajans kimliği
      -- kendi hesabına hiç giriş yapmamış olsa bile akışta durur.
      and (
        t.q is not null
        or pp.role::text = 'agency'
        or (
          up.last_seen_at is not null
          and up.last_seen_at > sn.ref_time - interval '30 days'
        )
      )
      and (
        not p_online_only
        or coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false)
      )
      -- VIP filtreleri yalnızca yetkili üyeler için uygulanır; diğerleri yok sayılır.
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
      and (
        not p_video_ready
        or not vf.can_filter
        or (
          coalesce(up.last_seen_at > sn.ref_time - interval '2 minutes', false)
          and not exists (
            select 1 from public.calls c
            where c.status = 'accepted'
              and (c.caller_id = p.id or c.callee_id = p.id)
          )
        )
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.cover_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip,
    c.sort_score,
    c.snapshot_at,
    c.has_avatar,
    c.is_rich
  from candidates c
  cross join viewer_flags vf
  left join page_cursor cur on true
  where (
      vf.viewer_gender is null
      -- Ajans kimliği bir kişi olmadığı için cinsiyet eşleşmesine tabi değil.
      or c.candidate_role = 'agency'
      or (
        c.candidate_gender is not null
        and c.candidate_gender <> vf.viewer_gender
      )
    )
    and (
      cur.id is null
      -- Fotoğraflı gruptan fotoğrafsız gruba geçiş: cursor noktasından sonra.
      or (
        p_sort_version >= 2
        and cur.has_avatar
        and not c.has_avatar
      )
      or (
        (p_sort_version < 2 or c.has_avatar = cur.has_avatar)
        and (
          case when c.is_online then 0 else 1 end
            > case when cur.online then 0 else 1 end
          or (
            case when c.is_online then 0 else 1 end
              = case when cur.online then 0 else 1 end
            and (
              c.sort_score > cur.score
              or (
                c.sort_score = cur.score
                and (
                  c.created_at < cur.created_at
                  or (c.created_at = cur.created_at and c.id > cur.id)
                )
              )
            )
          )
        )
      )
    )
  order by
    case when p_sort_version >= 2 then c.has_avatar end desc nulls last,
    c.is_online desc,
    c.sort_score asc,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$function$;



CREATE OR REPLACE FUNCTION public.discover_users(p_country_codes text[] DEFAULT NULL::text[], p_online_only boolean DEFAULT false, p_min_price integer DEFAULT 20, p_max_price integer DEFAULT 70, p_search text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0, p_language_codes text[] DEFAULT NULL::text[], p_min_age integer DEFAULT NULL::integer, p_max_age integer DEFAULT NULL::integer, p_video_ready boolean DEFAULT false)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, bio text, avatar_url text, cover_url text, country_code text, price_per_minute smallint, created_at timestamp with time zone, is_online boolean, last_seen_at timestamp with time zone, is_vip boolean, is_rich boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  viewer_profile as (
    select
      v.uid,
      public.discovery_gender(vp.gender) as effective_gender
    from viewer v
    left join public.profiles vp on vp.id = v.uid
  ),
  viewer_flags as (
    select
      vp.uid,
      public.vip_entitled(vp.uid, 'vip_filters') as can_filter,
      public.vip_active_for(vp.uid) as viewer_is_vip,
      vp.effective_gender as viewer_gender
    from viewer_profile vp
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  settings as (
    select
      coalesce((select visibility_enabled from public.vip_settings where id = 1), true) as vis_enabled,
      coalesce((select visibility_boost_percent from public.vip_settings where id = 1), 30) as boost_percent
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
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip,
      (p.rich_badge_expires_at is not null and p.rich_badge_expires_at > now() and not p.rich_badge_hidden) as is_rich,
      public.discovery_gender(p.gender) as candidate_gender,
      pp.role::text as candidate_role
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.feed_media cover_media on cover_media.id = pp.discover_media_id
    left join public.feed_posts cover_post
      on cover_post.id = cover_media.post_id
     and cover_post.user_id = p.id
     and cover_post.status = 'visible'
     and not cover_post.feed_hidden
     and cover_media.kind = 'photo'
    cross join viewer_flags vf
    cross join term t
    where vf.uid is not null
      and p.id <> vf.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      -- 20270228900000: Keşfet'te rol filtresi kaldırıldı. Ajans kimlikleri ve
      -- yönetici hesapları akışta ve aramada normal hesaplar gibi görünür.
      -- `official_accounts` allowlist'i artık yalnızca nearby_users/message_contacts
      -- yüzeylerinde anlam taşıyor.
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = vf.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = vf.uid)
      )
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
      -- Liste görünümünde presence kaydı olmayan (hiç girmemiş) veya 30 gündür
      -- görülmeyen hesaplar önerilmez; açık arama ile bulunabilir. Ajans kimliği
      -- kendi hesabına hiç giriş yapmamış olsa bile akışta durur.
      and (
        t.q is not null
        or pp.role::text = 'agency'
        or (
          up.last_seen_at is not null
          and up.last_seen_at > now() - interval '30 days'
        )
      )
      and (
        not p_online_only
        or coalesce(up.last_seen_at > now() - interval '2 minutes', false)
      )
      -- VIP filtreleri yalnızca yetkili üyeler için uygulanır; diğerleri yok sayılır.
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
      and (
        not p_video_ready
        or not vf.can_filter
        or (
          coalesce(up.last_seen_at > now() - interval '2 minutes', false)
          and not exists (
            select 1 from public.calls c
            where c.status = 'accepted'
              and (c.caller_id = p.id or c.callee_id = p.id)
          )
        )
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.cover_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip,
    c.is_rich
  from candidates c
  cross join settings st
  cross join viewer_flags vf
  where (
      vf.viewer_gender is null
      -- Ajans kimliği bir kişi olmadığı için cinsiyet eşleşmesine tabi değil.
      or c.candidate_role = 'agency'
      or (
        c.candidate_gender is not null
        and c.candidate_gender <> vf.viewer_gender
      )
    )
  order by
    (nullif(btrim(coalesce(c.avatar_url, '')), '') is not null) desc,
    c.is_online desc,
    (
      extract(epoch from (now() - coalesce(c.raw_last_seen, now() - interval '30 days')))
      * case
          when c.is_vip and st.vis_enabled and public.vip_entitled(c.id, 'vip_visibility')
            then 1 - (st.boost_percent / 100.0)
          else 1
        end
    ) asc,
    c.created_at desc,
    c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$function$;



CREATE OR REPLACE FUNCTION public.nearby_users(p_radius_km integer DEFAULT 50, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, bio text, avatar_url text, country_code text, price_per_minute smallint, created_at timestamp with time zone, is_online boolean, last_seen_at timestamp with time zone, is_vip boolean, distance_km integer, approximate_latitude double precision, approximate_longitude double precision)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with viewer_base as (
    select
      v.uid,
      public.discovery_gender(p.gender) as gender
    from (select (select auth.uid()) as uid) v
    left join public.profiles p on p.id = v.uid
  ),
  viewer as (
    select vb.uid, vb.gender
    from viewer_base vb
  ),
  me as (
    select pp.latitude, pp.longitude
    from public.profiles_private pp
    cross join viewer v
    where pp.user_id = v.uid
      and pp.latitude is not null
      and pp.longitude is not null
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      pp.latitude as raw_latitude,
      pp.longitude as raw_longitude,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      public.vip_active_for(p.id) as is_vip,
      public.discovery_gender(p.gender) as candidate_gender,
      (
        2 * 6371 * asin(
          sqrt(
            power(sin(radians(pp.latitude - me.latitude) / 2), 2)
            + cos(radians(me.latitude))
              * cos(radians(pp.latitude))
              * power(sin(radians(pp.longitude - me.longitude) / 2), 2)
          )
        )
      ) as distance
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join viewer v
    cross join me
    where v.uid is not null
      and p.id <> v.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      -- 20270228900000: Yakınımda kişi yüzeyi olarak kalır; ajans kimlikleri dışarıda.
      and pp.role::text <> 'agency'
      -- Yönetici hesapları gizli kalır; resmî hesaplar (destek hattı) bu
      -- yüzeyde de görünür — kullanıcı onların profilinden sohbet açabilmeli.
      and (
        exists (
          select 1 from public.official_accounts oa where oa.user_id = p.id
        )
        or (
          pp.role::text not in ('admin', 'superadmin')
          and not exists (
            select 1 from public.admin_members am where am.user_id = p.id
          )
        )
      )
      and pp.share_location
      and pp.latitude is not null
      and pp.longitude is not null
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v.uid)
      )
      and up.last_seen_at is not null
      and up.last_seen_at > now() - interval '30 days'
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    c.is_vip,
    greatest(1, ceil(c.distance)::integer) as distance_km,
    round(c.raw_latitude::numeric, 2)::double precision as approximate_latitude,
    round(c.raw_longitude::numeric, 2)::double precision as approximate_longitude
  from candidates c
  cross join viewer v
  where (
      v.gender is null
      or (
        c.candidate_gender is not null
        and c.candidate_gender <> v.gender
      )
    )
    and c.distance <= least(greatest(coalesce(p_radius_km, 50), 1), 500)
  order by c.distance asc, c.is_online desc, c.raw_last_seen desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$function$;



CREATE OR REPLACE FUNCTION public.get_profile_age(p_user_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- 20270228900000: ajans kimliği bir kişi değildir; provizyon doğum tarihini
  -- 1900-01-01 yazar. Kart yaş yerine yalnızca adı göstersin diye null döner.
  select case
           when pp.role::text = 'agency' then null::int
           else date_part('year', age(current_date, pp.birth_date))::int
         end
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id = p_user_id
    and (select auth.uid()) is not null
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = (select auth.uid()))
    );
$function$;



CREATE OR REPLACE FUNCTION public.message_contacts(p_search text DEFAULT NULL::text, p_female_only boolean DEFAULT false, p_exclude_existing boolean DEFAULT false, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0, p_mixed boolean DEFAULT false)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, avatar_url text, country_code text, gender text, identity_verified boolean, is_online boolean, last_seen_at timestamp with time zone, has_conversation boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      -- Yönetici hesapları gizli kalır; resmî hesaplar (destek hattı) bu
      -- yüzeyde de görünür — kullanıcı onların profilinden sohbet açabilmeli.
      and (
        exists (
          select 1 from public.official_accounts oa where oa.user_id = p.id
        )
        or (
          pp.role::text not in ('admin', 'superadmin')
          and not exists (
            select 1 from public.admin_members am where am.user_id = p.id
          )
        )
      )
      and pp.status = 'active'
      -- 20270228900000: Kişi önerileri kişiye özel kalır; ajans kimlikleri dışarıda.
      and pp.role::text <> 'agency'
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


-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228900000', 'agency_visible_in_discover')
on conflict (version) do update set name = excluded.name;
