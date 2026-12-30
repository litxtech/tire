-- =============================================================================
-- 20270230300000_deleted_user_identity_lookup.sql
--
-- TALEP: "Hesabını silen kullanıcıya tıkladığımda kimdi, e-posta bilgileri ve
-- tüm bilgilerini göreyim; katıldığı tarih, resmi vs."
--
-- BUGÜNKÜ DURUM (canlıda doğrulandı 2026-12-26)
--   * self_deleted_users 2026-12-21'den beri silme anı kimliğini, kaydı,
--     cihazları ve etkinliği saklıyor; admin panelinde kendi sayfası var.
--   * AMA kullanıcı sayfası (admin_get_user / admin_user_report) o arşive
--     hiç bakmıyor: profil satırı tombstone olduğu için e-posta
--     `deleted+<uid>@deleted.invalid`, ad `deleted_a1b2c3`, doğum tarihi ve
--     dil alanları boş dönüyor; yönetici silinen hesaba tıkladığında
--     içi boş bir kabuk görüyor. Yöneticinin SERT silmesinde profil satırı
--     tamamen gittiği için sayfa `user_not_found` ile patlıyor.
--   * Resim ise hiç güvenilmez: arşivlenen avatar_url canlı R2 adresidir ve
--     media_purge_queue o nesneleri siler (ölçek: 27 kayıttan 6'sında avatar
--     var, test edilen üçünden ikisi artık 404). Panelde resmi gösteren bir
--     alan da yok.
--
-- BU GÖÇ NE YAPIYOR
--   1) deleted_user_media: silinen hesabın profil fotoğrafını BLOB olarak
--      tutan, yalnızca service_role'ün yazdığı, RLS'li arşiv tablosu.
--      Satır, iki arşiv tablosuna eklenen AFTER INSERT tetikleyicileriyle
--      silme anında kendiliğinden kuyruğa girer; mevcut kayıtlar için
--      geriye dönük doldurma yapılır (nesnesi çoktan silinmiş olanlar
--      'missing' olarak işaretlenir — dürüst boş durum, uydurma değil).
--   2) claim/report ikilisi: Worker cron'u R2'den (yoksa arşiv kovasından,
--      o da yoksa dış URL'den) baytı getirir, 1 MB tavanıyla yazar.
--   3) deleted_user_identity(p_uid): iki arşivden TEK normalize kimlik
--      bloğu üretir {identity, deletion}. admin_get_user ve
--      admin_user_report bu bloğu birleştirir; profil satırı hiç olmayan
--      yönetici silmelerinde artık user_not_found yerine arşiv kimliği
--      döner. Böylece panelin her yerinden (mailler, defter, sohbet,
--      şikâyet kuyrukları) tıklanan silinen kullanıcı "kimdi"yi gösterir.
--   4) admin_get_self_deleted_user artık p_user_id de kabul eder; panel
--      kullanıcı sayfasından tam silme kaydına doğrudan bağlanabilir.
--   5) admin_get_deleted_user_avatar: arşivlenmiş fotoğrafı base64 data
--      URL olarak verir (panel <img src> ile gösterir; imzalı bağlantı,
--      yeni kova veya yeni Worker rota gerektirmez).
--
-- GİZLİLİK NOTU: silinen kullanıcının kimliği ve fotoğrafı arşivde
-- yaşamaya devam eder. Bu zaten 2026-12-21'de kabul edilmiş bir tasarımdı;
-- bu göç yalnızca fotoğrafı nesne silinmeden önce kurtarır ve okuma yolunu
-- izin kapılarına bağlar (avatar için users.view / self_deleted.view).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Silinen hesabın profil fotoğrafı (bayt olarak) ---------------------------
-- -----------------------------------------------------------------------------

create table if not exists public.deleted_user_media (
  user_id uuid primary key,
  origin text not null check (origin in ('self', 'admin')),
  source_url text,
  source_key text,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'done', 'failed', 'missing', 'skipped')),
  attempts smallint not null default 0 check (attempts between 0 and 20),
  next_attempt_at timestamptz not null default now(),
  content_type text check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  image bytea,
  bytes_len integer check (bytes_len is null or bytes_len between 1 and 1048576),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists deleted_user_media_due_idx
  on public.deleted_user_media (next_attempt_at)
  where status in ('pending', 'failed', 'processing');

comment on table public.deleted_user_media is
  'Silinen kullanıcıların profil fotoğrafı baytları; yalnızca service_role yazar, yönetici RPC ile okur.';

-- Tablo doğrudan hiçbir istemci rolüne kapalıdır (hesap silme takvimiyle aynı
-- kalıp): RLS açık, politika yok, yetki yalnızca RPC üzerinden.
alter table public.deleted_user_media enable row level security;
revoke all on public.deleted_user_media from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2) Kuyruğa alma -------------------------------------------------------------
-- -----------------------------------------------------------------------------

create or replace function public.enqueue_deleted_user_media(
  p_uid uuid,
  p_origin text,
  p_url text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_key text;
begin
  if p_uid is null or p_url is null or btrim(p_url) = '' then
    return;
  end if;

  -- https://tire.litxtech.com/media/avatars/<uid>/<dosya> -> avatars/<uid>/<dosya>
  -- Eşleşmezse (ör. doğrudan Google/Apple CDN adresi) source_key boş kalır ve
  -- Worker adresi HTTP ile çekmeyi dener.
  v_key := (regexp_match(p_url, '^https?://[^/]+/media/(.+)$'))[1];

  insert into public.deleted_user_media (user_id, origin, source_url, source_key)
  values (
    p_uid,
    case when p_origin in ('self', 'admin') then p_origin else 'self' end,
    left(btrim(p_url), 600),
    nullif(v_key, '')
  )
  -- Aynı adres için ilk kayıt esastır: tekrarlanan silme/geri yükleme turu
  -- zaten alınmış arşivi bozmaz. Adres DEĞİŞTİYSE (hesap geri yüklenip yeni
  -- fotoğrafla tekrar silinmiş) satır tazelenir ve yedek baştan alınır.
  on conflict (user_id) do update
    set origin = excluded.origin,
        source_url = excluded.source_url,
        source_key = excluded.source_key,
        status = 'pending',
        attempts = 0,
        next_attempt_at = now(),
        image = null,
        bytes_len = null,
        content_type = null,
        archived_at = null,
        error = null,
        updated_at = now()
   where deleted_user_media.source_url is distinct from excluded.source_url;
end;
$$;

revoke all on function public.enqueue_deleted_user_media(uuid, text, text) from public, anon, authenticated;
grant execute on function public.enqueue_deleted_user_media(uuid, text, text) to service_role;

-- Tetikleyiciler: kimlik anlık görüntüsü yazıldığı AYI anda fotoğraf kuyruğa
-- girer. Silme fonksiyonlarını yeniden yazmaya gerek kalmaz; yeni bir arşiv
-- alanı eklense bile buradan otomatik geçer.
create or replace function public.enqueue_self_deleted_media()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.enqueue_deleted_user_media(new.user_id, 'self', new.avatar_url);
  return new;
end;
$$;

revoke all on function public.enqueue_self_deleted_media() from public, anon, authenticated;
grant execute on function public.enqueue_self_deleted_media() to service_role;

drop trigger if exists self_deleted_users_media_enqueue on public.self_deleted_users;
create trigger self_deleted_users_media_enqueue
  after insert on public.self_deleted_users
  for each row execute function public.enqueue_self_deleted_media();

create or replace function public.enqueue_admin_deleted_media()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.enqueue_deleted_user_media(new.user_id, 'admin', new.avatar_url);
  return new;
end;
$$;

revoke all on function public.enqueue_admin_deleted_media() from public, anon, authenticated;
grant execute on function public.enqueue_admin_deleted_media() to service_role;

drop trigger if exists admin_deleted_users_media_enqueue on public.admin_deleted_users;
create trigger admin_deleted_users_media_enqueue
  after insert on public.admin_deleted_users
  for each row execute function public.enqueue_admin_deleted_media();

-- Geriye dönük doldurma: bu göçten önce silinmiş hesaplarda nesne hâlâ R2'de
-- duruyorsa (silme ile kuyruk tüketimi arasındaki kısa pencere, ya da hiç
-- kuyruğa girmemiş kayıtlar) kurtarılır; yoksa Worker 'missing' der.
insert into public.deleted_user_media (user_id, origin, source_url, source_key)
select s.user_id, 'self', s.avatar_url,
       (regexp_match(s.avatar_url, '^https?://[^/]+/media/(.+)$'))[1]
  from public.self_deleted_users s
 where s.avatar_url is not null and btrim(s.avatar_url) <> ''
on conflict (user_id) do nothing;

insert into public.deleted_user_media (user_id, origin, source_url, source_key)
select a.user_id, 'admin', a.avatar_url,
       (regexp_match(a.avatar_url, '^https?://[^/]+/media/(.+)$'))[1]
  from public.admin_deleted_users a
 where a.avatar_url is not null and btrim(a.avatar_url) <> ''
on conflict (user_id) do nothing;

update public.deleted_user_media
   set source_key = null
 where source_key = '';

-- -----------------------------------------------------------------------------
-- 3) Worker kuyruk uçları -----------------------------------------------------
-- -----------------------------------------------------------------------------

create or replace function public.claim_deleted_avatar_jobs(p_limit integer default 5)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_ids uuid[];
  v_out jsonb;
begin
  -- Çökmüş Worker turu satırları 'processing'de bırakır; 10 dakikadan sonra
  -- yeniden dene.
  update public.deleted_user_media
     set status = 'pending', updated_at = now()
   where status = 'processing'
     and updated_at < now() - interval '10 minutes';

  select array_agg(x.user_id)
    into v_ids
    from (
      select user_id
        from public.deleted_user_media
       where status in ('pending', 'failed')
         and attempts < 6
         and next_attempt_at <= now()
         and coalesce(bytes_len, 0) = 0
       order by next_attempt_at
       limit greatest(1, least(coalesce(p_limit, 5), 20))
       for update skip locked
    ) x;

  if v_ids is null or array_length(v_ids, 1) is null then
    return '[]'::jsonb;
  end if;

  with done as (
    update public.deleted_user_media
       set status = 'processing',
           attempts = attempts + 1,
           updated_at = now()
     where user_id = any (v_ids)
     returning user_id, origin, source_url, source_key
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', d.user_id,
           'origin', d.origin,
           'url', d.source_url,
           'key', d.source_key,
           'archive_id', (
             select a.id from public.admin_deleted_users a
              where a.user_id = d.user_id
           )
         )), '[]'::jsonb)
    into v_out
    from done d;

  return coalesce(v_out, '[]'::jsonb);
end;
$$;

revoke all on function public.claim_deleted_avatar_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_deleted_avatar_jobs(integer) to service_role;

create or replace function public.report_deleted_avatar_result(
  p_user_id uuid,
  p_ok boolean,
  p_content_type text,
  p_data_base64 text,
  p_resolved_key text,
  p_error text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_bytes bytea;
  v_type text := lower(btrim(coalesce(p_content_type, '')));
  v_error text := left(nullif(btrim(coalesce(p_error, '')), ''), 200);
begin
  if p_user_id is null then
    return;
  end if;

  if p_ok then
    v_bytes := decode(coalesce(p_data_base64, ''), 'base64');

    if v_bytes is null or octet_length(v_bytes) = 0 then
      update public.deleted_user_media
         set status = 'skipped', error = 'empty_payload', updated_at = now()
       where user_id = p_user_id;
      return;
    end if;

    -- Tavan 1 MB: panel bunu her açışta base64 olarak indirecek; tablo
    -- şişmesin diye fotoğrafı küçültülmüş haliyle saklıyoruz.
    if octet_length(v_bytes) > 1048576 then
      update public.deleted_user_media
         set status = 'skipped',
             error = 'too_large',
             bytes_len = octet_length(v_bytes),
             updated_at = now()
       where user_id = p_user_id;
      return;
    end if;

    if v_type not in ('image/jpeg', 'image/png', 'image/webp') then
      update public.deleted_user_media
         set status = 'skipped', error = 'not_an_image', updated_at = now()
       where user_id = p_user_id;
      return;
    end if;

    update public.deleted_user_media
       set status = 'done',
           content_type = v_type,
           image = v_bytes,
           bytes_len = octet_length(v_bytes),
           source_key = coalesce(nullif(btrim(coalesce(p_resolved_key, '')), ''), source_key),
           error = null,
           archived_at = now(),
           updated_at = now()
     where user_id = p_user_id;
    return;
  end if;

  -- Kalıcı nedenler yeniden denenmez; ağ/servis hataları 1 saat sonra tekrar.
  if v_error in ('object_missing', 'not_an_image', 'too_large', 'no_source',
                 'fetch_limit', 'invalid_key', 'archive_bucket_missing') then
    update public.deleted_user_media
       set status = case
                      when v_error = 'object_missing' then 'missing'
                      else 'skipped'
                    end,
           error = v_error,
           updated_at = now()
     where user_id = p_user_id;
    return;
  end if;

  update public.deleted_user_media
     set status = 'failed',
         error = v_error,
         next_attempt_at = now() + interval '1 hour',
         updated_at = now()
   where user_id = p_user_id;
end;
$$;

revoke all on function public.report_deleted_avatar_result(uuid, boolean, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.report_deleted_avatar_result(uuid, boolean, text, text, text, text)
  to service_role;

-- -----------------------------------------------------------------------------
-- 4) Normalize arşiv kimliği --------------------------------------------------
-- -----------------------------------------------------------------------------
-- İki arşiv tablosunu (kendi silme + yönetici silme) tek şekle indirger:
--   { "identity": {...}, "deletion": {...} }
-- identity içinde YALNIZCA dolu alanlar bulunur (jsonb_strip_nulls), böylece
-- çağır taraf mevcut canlı değerlerin üstüne yalnızca kurtarılanları yazar.

create or replace function public.deleted_user_identity(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  with s as (
    select * from public.self_deleted_users where user_id = p_uid
  ),
  a as (
    select * from public.admin_deleted_users where user_id = p_uid
  ),
  chosen as (
    select
      case
        when s.user_id is not null
             and (a.user_id is null or s.deleted_at >= a.created_at)
          then 'self'::text
        when a.user_id is not null then 'admin'::text
        else null
      end as origin,
      s.id as self_id, s.user_id as self_uid, s.email as self_email,
      s.username as self_username, s.first_name as self_first, s.last_name as self_last,
      s.display_name as self_display, s.avatar_url as self_avatar,
      s.country_code as self_country, s.language as self_language, s.provider as self_provider,
      s.registered_at as self_registered, s.last_sign_in_at as self_signin,
      s.last_active_at as self_lastactive, s.deleted_at as self_deleted,
      s.snapshot as self_snap,
      a.id as adm_id, a.user_id as adm_uid, a.email as adm_email,
      a.username as adm_username, a.display_name as adm_display,
      a.avatar_url as adm_avatar, a.created_at as adm_deleted,
      a.deleted_by as adm_by, a.deleted_by_username as adm_by_name, a.reason as adm_reason,
      a.restore_status as adm_restore, a.media_status as adm_media,
      a.snapshot as adm_snap
    from s
    full join a on a.user_id = s.user_id
  ),
  ad as (
    select user_id, actor, phase, requested_at, personal_erased_at, purge_at,
           financial_erased_at, reason
      from public.account_deletions
     where user_id = p_uid
  ),
  m as (
    select user_id, status as avatar_status, bytes_len, archived_at, content_type
      from public.deleted_user_media
     where user_id = p_uid
  )
  select jsonb_build_object(
    'identity', jsonb_strip_nulls(jsonb_build_object(
      'user_id', p_uid,
      'username', coalesce(c.self_username, c.adm_username),
      'first_name', coalesce(
        c.self_first,
        c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'first_name'
      ),
      'last_name', coalesce(
        c.self_last,
        c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'last_name'
      ),
      'display_name', coalesce(
        nullif(btrim(c.self_display), ''),
        c.adm_display,
        nullif(btrim(concat_ws(' ',
          c.self_first, c.self_last)), ''),
        nullif(btrim(concat_ws(' ',
          c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'first_name',
          c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'last_name')), '')
      ),
      -- E-posta YALNIZCA users.email.view yetkisiyle taşınır. Bu kapı burada
      -- olmazsa arşiv birleştirmesi, çağır tarafın (admin_get_user /
      -- admin_user_report) kendi yetki kontrolünü atlamış olurdu.
      'email', case
        when public.admin_has_permission('users.email.view')
          then coalesce(c.self_email, c.adm_email)
      end,
      'avatar_url', coalesce(c.self_avatar, c.adm_avatar),
      'avatar_archive_status', m.avatar_status,
      'avatar_bytes_len', m.bytes_len,
      'avatar_archived_at', m.archived_at,
      'country_code', coalesce(
        c.self_country,
        nullif(c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'country_code', '')
      ),
      'language', coalesce(
        c.self_language,
        nullif(c.adm_snap -> 'tables' -> 'profiles_private' -> 0 ->> 'language', '')
      ),
      'birth_date', coalesce(
        nullif(c.self_snap -> 'account' ->> 'birth_date', ''),
        nullif(c.adm_snap -> 'tables' -> 'profiles_private' -> 0 ->> 'birth_date', '')
      ),
      'bio', coalesce(
        nullif(c.self_snap -> 'account' ->> 'bio', ''),
        nullif(c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'bio', '')
      ),
      'gender', coalesce(
        nullif(c.self_snap -> 'account' ->> 'gender', ''),
        nullif(c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'gender', '')
      ),
      -- 'phone' BİLİNÇLİ olarak taşınmıyor: hiçbir yönetici okuma fonksiyonu
      -- canlı hesapta telefon göstermiyor; arşivden sızdırmak yeni bir yüz
      -- açardı. Telefon gerekiyorsa tam silme kaydında (self_deleted_users)
      -- zaten görünüyor.
      'status', coalesce(
        nullif(c.self_snap -> 'account' ->> 'status', ''),
        nullif(c.adm_snap -> 'tables' -> 'profiles_private' -> 0 ->> 'status', '')
      ),
      'role', coalesce(
        nullif(c.self_snap -> 'account' -> 'role' #>> '{}', ''),
        nullif(c.adm_snap -> 'tables' -> 'profiles_private' -> 0 -> 'role' #>> '{}', '')
      ),
      'public_id', coalesce(
        nullif(c.self_snap -> 'account' ->> 'public_id', ''),
        nullif(c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'public_id', '')
      ),
      'price_per_minute', coalesce(
        (c.self_snap -> 'account' ->> 'price_per_minute')::int,
        (c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'price_per_minute')::int
      ),
      'email_confirmed_at', case
        when public.admin_has_permission('users.email.view') then coalesce(
          nullif(c.self_snap -> 'account' ->> 'email_confirmed_at', '')::timestamptz,
          nullif(c.adm_snap -> 'auth_user' ->> 'email_confirmed_at', '')::timestamptz
        )
      end,
      'created_at', coalesce(
        c.self_registered,
        nullif(c.adm_snap -> 'auth_user' ->> 'created_at', '')::timestamptz,
        (c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'created_at')::timestamptz
      ),
      'registered_at', coalesce(
        c.self_registered,
        nullif(c.adm_snap -> 'auth_user' ->> 'created_at', '')::timestamptz
      ),
      'last_sign_in_at', c.self_signin,
      'last_active_at', c.self_lastactive,
      'updated_at', coalesce(
        (c.adm_snap -> 'tables' -> 'profiles' -> 0 ->> 'updated_at')::timestamptz,
        c.self_deleted
      ),
      'identity_erased', (c.self_snap ->> 'identity_erased') = 'true'
    )),
    'deletion', jsonb_strip_nulls(jsonb_build_object(
      'deleted', true,
      'origin', c.origin,
      'archive_id', coalesce(c.self_id, c.adm_id),
      'snapshot_id', c.self_id,
      'deleted_at', coalesce(c.self_deleted, c.adm_deleted),
      'deleted_by', coalesce(c.adm_by_name, c.adm_by::text),
      'reason', coalesce(ad.reason, c.adm_reason),
      'actor', coalesce(ad.actor, case when c.adm_id is not null then 'admin' else 'self' end),
      'phase', coalesce(ad.phase, 'personal_erased'),
      'requested_at', coalesce(ad.requested_at, c.self_deleted, c.adm_deleted),
      'personal_erased_at', coalesce(ad.personal_erased_at, c.self_deleted),
      'purge_at', ad.purge_at,
      'financial_erased_at', ad.financial_erased_at,
      'provider', nullif(btrim(coalesce(c.self_provider, '')), ''),
      'identity_erased', (c.self_snap ->> 'identity_erased') = 'true',
      'restore_status', nullif(c.adm_restore, ''),
      'media_status', nullif(c.adm_media, ''),
      'avatar_archive_status', m.avatar_status,
      'has_archived_avatar', coalesce(m.avatar_status = 'done', false)
    ))
  )
  from chosen c
  left join ad on ad.user_id = p_uid
  left join m on m.user_id = p_uid
  where c.origin is not null;
$$;

revoke all on function public.deleted_user_identity(uuid) from public, anon, authenticated;
grant execute on function public.deleted_user_identity(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 5) Arşivlenmiş fotoğrafı okuma (panel) --------------------------------------
-- -----------------------------------------------------------------------------

create or replace function public.admin_get_deleted_user_avatar(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.deleted_user_media;
begin
  if p_user_id is null then
    return null;
  end if;

  if not (public.admin_has_permission('users.view')
          or public.admin_has_permission('self_deleted.view')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_row from public.deleted_user_media where user_id = p_user_id;

  if v_row.user_id is null then
    return jsonb_build_object('status', 'none');
  end if;

  if v_row.status <> 'done' or v_row.image is null then
    return jsonb_build_object(
      'status', v_row.status,
      'error', v_row.error,
      'archived_at', null
    );
  end if;

  return jsonb_build_object(
    'status', 'done',
    'content_type', v_row.content_type,
    'bytes_len', v_row.bytes_len,
    'archived_at', v_row.archived_at,
    'data_url', 'data:' || v_row.content_type || ';base64,' || encode(v_row.image, 'base64')
  );
end;
$$;

revoke all on function public.admin_get_deleted_user_avatar(uuid) from public;
grant execute on function public.admin_get_deleted_user_avatar(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6) Yönetici okuma fonksiyonları: silinen hesabın kimliği -------------------
-- -----------------------------------------------------------------------------
-- Aşağıdaki iki fonksiyon CANLI tanımın birebir kopyasıdır (2026-12-26
-- pg_get_functiondef ile alındı); tek değişiklik `deleted_user_identity`
-- birleştirmesidir. Yeni bir alan eklerken kopyalama geleneği budur.

create or replace function public.admin_get_user(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_finance_ok boolean := public.admin_has_permission('finance.view');
  v_profile public.profiles;
  v_private public.profiles_private;
  v_email text;
  v_confirmed timestamptz;
  v_presence timestamptz;
  v_wallet jsonb;
  v_earnings jsonb;
  v_methods jsonb := '[]'::jsonb;
  v_counts jsonb;
  v_del jsonb;
  v_out jsonb;
begin
  perform public.admin_require('users.view');

  select * into v_profile from public.profiles where id = p_user_id;

  -- Silinmiş hesap ayırt edici: profil satırı tombstone (kendi silme) veya
  -- hiç yok (yönetici sert silmesi / geri yükleme bekleyen). Her iki durumda
  -- de arşiv kaydı varsa sayfa boş kabuk yerine KİMLİĞİ gösterir.
  v_del := public.deleted_user_identity(p_user_id);

  if not found and v_del is null then
    raise exception 'user_not_found';
  end if;

  select * into v_private from public.profiles_private where user_id = p_user_id;

  begin
    select email, email_confirmed_at into v_email, v_confirmed
    from auth.users where id = p_user_id;
  exception when others then
    v_email := null;
    v_confirmed := null;
  end;

  -- Anonimleştirilmiş kablo adresi (`deleted+…@deleted.invalid`) kimlik
  -- sayılmaz; arşivde gerçek adres varsa o kullanılır.
  if v_email like 'deleted+%@deleted.invalid' then
    v_email := null;
    v_confirmed := null;
  end if;

  select last_seen_at into v_presence from public.user_presence where user_id = p_user_id;

  select jsonb_build_object(
    'purchased_coins', cw.purchased_coins,
    'bonus_coins', cw.bonus_coins,
    'spent_coins', cw.spent_coins,
    'total_coins', cw.purchased_coins + cw.bonus_coins
  )
  into v_wallet
  from public.coin_wallets cw where cw.user_id = p_user_id;

  select jsonb_build_object(
    'pending_minor', ew.pending_minor,
    'available_minor', ew.available_minor,
    'in_transaction_minor', ew.in_transaction_minor,
    'withdrawn_minor', ew.withdrawn_minor
  )
  into v_earnings
  from public.earnings_wallets ew where ew.user_id = p_user_id;

  if v_finance_ok then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', pm.id,
      'method', pm.method,
      'account_holder', pm.account_holder,
      'bank_name', pm.bank_name,
      'bank_country', pm.bank_country,
      'iban', pm.iban,
      'account_number', pm.account_number,
      'bank_address', pm.bank_address,
      'iban_last4', case when pm.iban is not null then right(pm.iban, 4) else null end,
      'account_last4', case when pm.account_number is not null then right(pm.account_number, 4) else null end,
      'asset', pm.asset,
      'network', pm.network,
      'address', pm.address,
      'crypto_last4', pm.address_last4,
      'crypto_confirmed_at', pm.confirmed_at,
      'is_default', pm.is_default,
      'active', pm.active,
      'created_at', pm.created_at
    ) order by pm.created_at desc), '[]'::jsonb)
    into v_methods
    from public.payout_methods pm
    where pm.user_id = p_user_id;
  end if;

  select jsonb_build_object(
    'calls_total', (select count(*) from public.calls c where c.caller_id = p_user_id or c.callee_id = p_user_id),
    'reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id),
    'open_reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id and r.status in ('open', 'reviewing')),
    'blocks_made', (select count(*) from public.blocks b where b.blocker_id = p_user_id),
    'withdrawals_total', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id),
    'pending_withdrawals', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id and w.status in ('pending', 'under_review', 'approved', 'processing')),
    'support_tickets_open', (select count(*) from public.support_tickets s where s.user_id = p_user_id and s.status in ('open', 'in_progress', 'waiting_user'))
  )
  into v_counts;

  v_out := jsonb_build_object(
    'user_id', coalesce(v_profile.id, p_user_id),
    'username', v_profile.username,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'bio', v_profile.bio,
    'avatar_url', v_profile.avatar_url,
    'country_code', v_profile.country_code,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at,
    'price_per_minute', v_profile.price_per_minute,
    'discoverable', v_profile.discoverable,
    'email', case when v_email_ok then v_email else null end,
    'email_confirmed_at', case when v_email_ok then v_confirmed else null end,
    'birth_date', v_private.birth_date,
    'language', v_private.language,
    'status', v_private.status,
    'legacy_role', v_private.role,
    'show_last_seen', v_private.show_last_seen,
    'age_verification', (
      select jsonb_build_object('status', av.status, 'provider', av.provider, 'reviewed_at', av.reviewed_at)
      from public.age_verifications av where av.user_id = p_user_id
    ),
    'kyc', (
      select jsonb_build_object(
        'status', kv.status,
        'provider', kv.provider,
        'provider_reference', kv.provider_reference,
        'decision_reason', kv.decision_reason,
        'submitted_at', kv.submitted_at,
        'reviewed_at', kv.reviewed_at
      )
      from public.kyc_verifications kv where kv.user_id = p_user_id
    ),
    'admin_member', (
      select jsonb_build_object(
        'role', am.role, 'active', am.active, 'mfa_required', am.mfa_required,
        'display_name', am.display_name, 'created_at', am.created_at
      )
      from public.admin_members am where am.user_id = p_user_id
    ),
    'last_seen_at', v_presence,
    'online', coalesce(v_presence >= now() - interval '5 minutes', false),
    'coin_wallet', coalesce(v_wallet, jsonb_build_object(
      'purchased_coins', 0, 'bonus_coins', 0, 'spent_coins', 0, 'total_coins', 0
    )),
    'earnings_wallet', coalesce(v_earnings, jsonb_build_object(
      'pending_minor', 0, 'available_minor', 0, 'in_transaction_minor', 0, 'withdrawn_minor', 0
    )),
    'payout_methods', v_methods,
    'counts', v_counts
  );

  -- Arşiv kimliği YALNIZCA dolu alanları taşır (jsonb_strip_nulls), bu yüzden
  -- canlı bir değeri asla silemez; silinmiş hesapta ise tombstone artığının
  -- tamamı gerçek bilgiyle örtülür.
  if v_del is not null then
    v_out := v_out || (v_del -> 'identity')
             || jsonb_build_object('deletion', v_del -> 'deletion');
  end if;

  return v_out;
end;
$function$;

revoke all on function public.admin_get_user(uuid) from public;
grant execute on function public.admin_get_user(uuid) to authenticated;

-- admin_get_self_deleted_user: kayıt ID'sinin yanında kullanıcı ID'siyle de
-- açılabilir olur (kullanıcı sayfasındaki "tam silme kaydı" bağlantısı bunu
-- kullanır). Eski imza düşürülür aksi halde iki varsayılanlı overload
-- PostgREST tarafında belirsiz kalır.
drop function if exists public.admin_get_self_deleted_user(uuid);

create or replace function public.admin_get_self_deleted_user(
  p_id uuid default null,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path TO 'public', 'auth', 'pg_temp'
as $function$
declare
  v_row public.self_deleted_users;
  v_ad public.account_deletions;
  v_del jsonb;
begin
  perform public.admin_require('self_deleted.view');

  if p_id is null and p_user_id is null then
    raise exception 'self_deleted_user_not_found' using errcode = 'P0002';
  end if;

  select * into v_row
    from public.self_deleted_users s
   where (p_id is not null and s.id = p_id)
      or (p_id is null and s.user_id = p_user_id);

  if v_row.id is null then
    raise exception 'self_deleted_user_not_found' using errcode = 'P0002';
  end if;

  select * into v_ad
    from public.account_deletions ad
   where ad.user_id = v_row.user_id;

  v_del := public.deleted_user_identity(v_row.user_id);

  return jsonb_build_object(
    'id', v_row.id,
    'user_id', v_row.user_id,
    'email', v_row.email,
    'username', v_row.username,
    'first_name', v_row.first_name,
    'last_name', v_row.last_name,
    'display_name', v_row.display_name,
    'avatar_url', v_row.avatar_url,
    'country_code', v_row.country_code,
    'language', v_row.language,
    'provider', v_row.provider,
    'registered_at', v_row.registered_at,
    'last_sign_in_at', v_row.last_sign_in_at,
    'last_active_at', v_row.last_active_at,
    'deleted_at', v_row.deleted_at,
    'snapshot', v_row.snapshot,
    'avatar_archive_status', coalesce(v_del -> 'deletion' ->> 'avatar_archive_status', 'none'),
    'has_archived_avatar', coalesce((v_del -> 'deletion' ->> 'has_archived_avatar')::boolean, false),
    'deletion', jsonb_build_object(
      'actor', coalesce(v_ad.actor, 'self'),
      'phase', coalesce(v_ad.phase, 'personal_erased'),
      'reason', coalesce(v_ad.reason, v_del -> 'deletion' ->> 'reason'),
      'requested_at', coalesce(v_ad.requested_at, v_row.deleted_at),
      'personal_erased_at', coalesce(v_ad.personal_erased_at, v_row.deleted_at),
      'purge_at', v_ad.purge_at,
      'financial_erased_at', v_ad.financial_erased_at,
      'personal_summary', coalesce(v_ad.personal_summary, '{}'::jsonb),
      'financial_summary', coalesce(v_ad.financial_summary, '{}'::jsonb)
    )
  );
end;
$function$;

revoke all on function public.admin_get_self_deleted_user(uuid, uuid) from public;
grant execute on function public.admin_get_self_deleted_user(uuid, uuid) to authenticated;


-- admin_user_report: CANLI tanımın kopyası; yalnızca kimlik birleştirmesi
-- (yukarıdaki 6. bölümle aynı ILIKE muafiyeti) eklendi.
create or replace function public.admin_user_report(p_user_id uuid, p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 300)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := p_user_id;
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_calls_ok boolean := public.admin_has_permission('calls.view');
  v_earnings_ok boolean := public.admin_has_permission('earnings.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 300), 500));
  v_profile public.profiles;
  v_private public.profiles_private;
  v_email text;
  v_email_confirmed timestamptz;
  v_presence timestamptz;
  v_identity jsonb;
  v_wallet jsonb;
  v_earnings_wallet jsonb;
  v_ledger_summary jsonb;
  v_calls_summary jsonb;
  v_gifts_summary jsonb;
  v_earnings_summary jsonb;
  v_ledger jsonb;
  v_calls jsonb;
  v_gifts jsonb;
  v_earnings jsonb;
  v_del jsonb;
begin
  perform public.admin_require('users.view');
  perform public.admin_require('finance.view');

  if v_uid is null then
    raise exception 'user_not_found';
  end if;

  select * into v_profile from public.profiles where id = v_uid;

  -- Silinmiş hesap: tombstone/artık satır yerine arşiv kimliği gösterilir.
  v_del := public.deleted_user_identity(v_uid);

  if not found and v_del is null then
    raise exception 'user_not_found';
  end if;

  select * into v_private
  from public.profiles_private
  where user_id = v_uid;

  begin
    select u.email, u.email_confirmed_at
      into v_email, v_email_confirmed
    from auth.users u
    where u.id = v_uid;
  exception when others then
    v_email := null;
    v_email_confirmed := null;
  end;

  if v_email like 'deleted+%@deleted.invalid' then
    v_email := null;
    v_email_confirmed := null;
  end if;

  select last_seen_at into v_presence
  from public.user_presence
  where user_id = v_uid;

  v_identity := jsonb_build_object(
    'user_id', coalesce(v_profile.id, v_uid),
    'username', v_profile.username,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'display_name', coalesce(
      nullif(btrim(concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
      v_profile.username
    ),
    'avatar_url', v_profile.avatar_url,
    'email', case when v_email_ok then v_email else null end,
    'email_confirmed_at', case when v_email_ok then v_email_confirmed else null end,
    'country_code', v_profile.country_code,
    'language', v_private.language,
    'birth_date', v_private.birth_date,
    'status', v_private.status,
    'role', v_private.role,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at,
    'last_seen_at', v_presence,
    'online', coalesce(v_presence >= now() - interval '5 minutes', false)
  );

  -- v_del -> identity YALNIZCA dolu alanları taşır; canlı bir değeri silemez,
  -- silinmiş hesapta ise boş/tombstone alanların tamamını gerçek bilgiyle
  -- örtür ve alt panele 'deletion' bloğuyla silme bilgisini ekler.
  if v_del is not null then
    v_identity := v_identity || (v_del -> 'identity')
                  || jsonb_build_object('deletion', v_del -> 'deletion');
  end if;

  select jsonb_build_object(
    'purchased_coins', cw.purchased_coins,
    'bonus_coins', cw.bonus_coins,
    'spent_coins', cw.spent_coins,
    'total_coins', cw.purchased_coins + cw.bonus_coins,
    'updated_at', cw.updated_at
  )
  into v_wallet
  from public.coin_wallets cw
  where cw.user_id = v_uid;

  v_wallet := coalesce(
    v_wallet,
    jsonb_build_object(
      'purchased_coins', 0,
      'bonus_coins', 0,
      'spent_coins', 0,
      'total_coins', 0,
      'updated_at', null
    )
  );

  select jsonb_build_object(
    'currency', coalesce(ew.currency, 'USD'),
    'pending_minor', coalesce(ew.pending_minor, 0),
    'available_minor', coalesce(ew.available_minor, 0),
    'in_transaction_minor', coalesce(ew.in_transaction_minor, 0),
    'withdrawn_minor', coalesce(ew.withdrawn_minor, 0),
    'updated_at', ew.updated_at
  )
  into v_earnings_wallet
  from public.earnings_wallets ew
  where ew.user_id = v_uid;

  v_earnings_wallet := coalesce(
    v_earnings_wallet,
    jsonb_build_object(
      'currency', 'USD',
      'pending_minor', 0,
      'available_minor', 0,
      'in_transaction_minor', 0,
      'withdrawn_minor', 0,
      'updated_at', null
    )
  );

  -- Coin defteri özeti -----------------------------------------------------
  with filtered as (
    select cl.*
    from public.coin_ledger cl
    where cl.user_id = v_uid
      and (p_from is null or cl.created_at >= p_from)
      and (p_to is null or cl.created_at <= p_to)
  ),
  totals as (
    select
      count(*) as ledger_count,
      coalesce(sum(delta) filter (where delta > 0), 0) as total_in,
      coalesce(-sum(delta) filter (where delta < 0), 0) as total_out
    from filtered
  ),
  by_type as (
    select
      entry_type::text as entry_type,
      count(*) as cnt,
      coalesce(sum(delta) filter (where delta > 0), 0) as inflow,
      coalesce(-sum(delta) filter (where delta < 0), 0) as outflow
    from filtered
    group by entry_type
  )
  select jsonb_build_object(
    'ledger_count', t.ledger_count,
    'total_in', t.total_in,
    'total_out', t.total_out,
    'net', t.total_in - t.total_out,
    'by_type', coalesce(
      (
        select jsonb_object_agg(
          b.entry_type,
          jsonb_build_object('count', b.cnt, 'in', b.inflow, 'out', b.outflow)
        )
        from by_type b
      ),
      '{}'::jsonb
    )
  )
  into v_ledger_summary
  from totals t;

  -- Görüşme özeti ----------------------------------------------------------
  select jsonb_build_object(
    'total', count(*),
    'outgoing', count(*) filter (where c.caller_id = v_uid),
    'incoming', count(*) filter (where c.callee_id = v_uid),
    'completed', count(*) filter (where c.status = 'ended'),
    'seconds', coalesce(sum(c.duration_seconds), 0),
    'coins_spent', coalesce(
      sum(cc.charged_coins) filter (where c.caller_id = v_uid),
      0
    ),
    'coins_shortfall', coalesce(
      sum(cc.shortfall_coins) filter (where c.caller_id = v_uid),
      0
    )
  )
  into v_calls_summary
  from public.calls c
  left join public.call_charges cc on cc.call_id = c.id
  where (c.caller_id = v_uid or c.callee_id = v_uid)
    and (p_from is null or c.created_at >= p_from)
    and (p_to is null or c.created_at <= p_to);

  -- Hediye özeti ------------------------------------------------------------
  select jsonb_build_object(
    'sent_count', count(*) filter (where gt.sender_id = v_uid),
    'sent_coins', coalesce(sum(gt.total_coins) filter (where gt.sender_id = v_uid), 0),
    'received_count', count(*) filter (where gt.recipient_id = v_uid),
    'received_coins', coalesce(sum(gt.total_coins) filter (where gt.recipient_id = v_uid), 0)
  )
  into v_gifts_summary
  from public.gift_transactions gt
  where (gt.sender_id = v_uid or gt.recipient_id = v_uid)
    and (p_from is null or gt.created_at >= p_from)
    and (p_to is null or gt.created_at <= p_to);

  -- Kazanç özeti ------------------------------------------------------------
  select jsonb_build_object(
    'count', count(*),
    'gross_coins', coalesce(sum(el.gross_coins), 0),
    'net_coins', coalesce(sum(el.net_coins), 0),
    'gross_minor', coalesce(sum(el.gross_minor), 0),
    'commission_minor', coalesce(sum(el.commission_minor), 0),
    'net_minor', coalesce(sum(el.net_minor), 0)
  )
  into v_earnings_summary
  from public.earnings_ledger el
  where el.user_id = v_uid
    and (p_from is null or el.created_at >= p_from)
    and (p_to is null or el.created_at <= p_to);

  -- Coin defteri satırları (PDF ve ekran aynı satırları kullanır) -----------
  with filtered as (
    select cl.*
    from public.coin_ledger cl
    where cl.user_id = v_uid
      and (p_from is null or cl.created_at >= p_from)
      and (p_to is null or cl.created_at <= p_to)
    order by cl.created_at desc, cl.id
    limit v_limit
  ),
  base as (
    select
      cl.*,
      cp.code as package_code,
      cp.name as package_name,
      p.amount_minor as payment_amount_minor,
      p.currency as payment_currency,
      p.provider as payment_provider,
      p.status as payment_status,
      p.paid_at as payment_paid_at,
      p.refunded_at as payment_refunded_at,
      (
        select coalesce(sum(pr.amount_minor), 0)
        from public.payment_refunds pr
        where pr.payment_id = p.id
      ) as payment_refunded_minor,
      c.id as call_id,
      c.status as call_status,
      c.duration_seconds as call_duration_seconds,
      cc.billed_seconds as call_billed_seconds,
      cc.charged_coins as call_charged_coins,
      tk.code as task_code,
      coalesce(
        nullif(btrim(tk.title ->> 'tr'), ''),
        nullif(btrim(tk.title ->> 'en'), ''),
        'Görev'
      ) as task_title,
      tr.coins as task_coins,
      tr.period_start as task_period_start,
      tr.period_end as task_period_end,
      tr.flagged as task_flagged,
      af.code as frame_code,
      af.rarity as frame_rarity,
      af.name ->> 'tr' as frame_name_tr,
      af.name ->> 'en' as frame_name_en,
      gt.gift_id,
      gc.name_tr as gift_name_tr,
      gc.name_en as gift_name_en,
      gc.rarity as gift_rarity,
      gt.quantity as gift_quantity,
      gt.post_id as gift_post_id,
      gt.call_id as gift_call_id,
      srt.reward_type as star_reward_type,
      sr.reward_rank as star_reward_rank,
      sc.title as star_contest_title,
      sc.starts_at as star_contest_starts_at,
      sc.ends_at as star_contest_ends_at,
      fa.details ->> 'reason' as adjustment_reason,
      fa.actor_id as adjustment_actor_id,
      aa.username as adjustment_actor_username,
      case
        when cc.id is not null then
          case when cc.caller_id = cl.user_id then cc.callee_id else cc.caller_id end
        when gt.id is not null then gt.recipient_id
        else null
      end as counterparty_id
    from filtered cl
    left join public.payments p on p.id = cl.payment_id
    left join public.coin_packages cp on cp.id = p.package_id
    left join public.call_charges cc on cc.id = cl.call_charge_id
    left join public.calls c on c.id = cc.call_id
    left join public.task_rewards tr on tr.id = cl.task_reward_id
    left join public.tasks tk on tk.id = tr.task_id
    left join public.avatar_frames af on af.id = cl.frame_id
    left join public.gift_transactions gt on gt.id = cl.gift_transaction_id
    left join public.gift_catalog gc on gc.id = gt.gift_id
    left join public.star_reward_transactions srt on srt.ledger_id = cl.id
    left join public.star_rewards sr on sr.id = srt.reward_id
    left join public.star_weekly_contests sc on sc.id = srt.contest_id
    left join lateral (
      select f.actor_id, f.details
      from public.finance_audit_log f
      where cl.entry_type = 'admin_adjustment'
        and f.target_user_id = cl.user_id
        and f.action = 'coin_wallet_adjusted'
        and f.created_at = cl.created_at
      order by f.id
      limit 1
    ) fa on true
    left join public.profiles aa on aa.id = fa.actor_id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'entry_type', b.entry_type,
        'coin_kind', b.coin_kind,
        'delta', b.delta,
        'balance_before', b.balance_before,
        'balance_after', b.balance_after,
        'status', b.status,
        'created_at', b.created_at,
        'payment_id', b.payment_id,
        'call_charge_id', b.call_charge_id,
        'task_reward_id', b.task_reward_id,
        'frame_id', b.frame_id,
        'gift_transaction_id', b.gift_transaction_id,
        'package_code', b.package_code,
        'package_name', b.package_name,
        'payment_amount_minor', b.payment_amount_minor,
        'payment_currency', b.payment_currency,
        'payment_provider', b.payment_provider,
        'payment_status', b.payment_status,
        'payment_paid_at', b.payment_paid_at,
        'payment_refunded_at', b.payment_refunded_at,
        'payment_refunded_minor', b.payment_refunded_minor
      ) || jsonb_build_object(
        'call_id', b.call_id,
        'call_status', b.call_status,
        'call_duration_seconds', b.call_duration_seconds,
        'call_billed_seconds', b.call_billed_seconds,
        'call_charged_coins', b.call_charged_coins,
        'task_code', b.task_code,
        'task_title', b.task_title,
        'task_coins', b.task_coins,
        'task_period_start', b.task_period_start,
        'task_period_end', b.task_period_end,
        'task_flagged', b.task_flagged,
        'frame_code', b.frame_code,
        'frame_rarity', b.frame_rarity,
        'frame_name_tr', b.frame_name_tr,
        'frame_name_en', b.frame_name_en,
        'gift_id', b.gift_id,
        'gift_name_tr', b.gift_name_tr,
        'gift_name_en', b.gift_name_en,
        'gift_rarity', b.gift_rarity,
        'gift_quantity', b.gift_quantity,
        'gift_post_id', b.gift_post_id,
        'gift_call_id', b.gift_call_id,
        'star_reward_type', b.star_reward_type,
        'star_reward_rank', b.star_reward_rank,
        'star_contest_title', b.star_contest_title,
        'star_contest_starts_at', b.star_contest_starts_at,
        'star_contest_ends_at', b.star_contest_ends_at,
        'adjustment_reason', b.adjustment_reason,
        'adjustment_actor_id', b.adjustment_actor_id,
        'adjustment_actor_username', b.adjustment_actor_username,
        'counterparty_id', b.counterparty_id,
        'counterparty_username', cp.username,
        'counterparty_name', coalesce(
          nullif(btrim(concat_ws(' ', cp.first_name, cp.last_name)), ''),
          cp.username
        )
      )
      order by b.created_at desc, b.id
    ),
    '[]'::jsonb
  )
  into v_ledger
  from base b
  left join public.profiles cp on cp.id = b.counterparty_id;

  -- Görüşme satırları -------------------------------------------------------
  if v_calls_ok then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'created_at', x.created_at,
          'status', x.status,
          'direction', x.direction,
          'duration_seconds', x.duration_seconds,
          'price_per_minute', x.price_per_minute,
          'billed_seconds', x.billed_seconds,
          'charged_coins', x.charged_coins,
          'shortfall_coins', x.shortfall_coins,
          'earnings_status', x.earnings_status,
          'peer_username', x.peer_username,
          'peer_name', x.peer_name,
          'peer_avatar_url', x.peer_avatar_url
        )
        order by x.created_at desc, x.id
      ),
      '[]'::jsonb
    )
    into v_calls
    from (
      select
        c.id,
        c.created_at,
        c.status::text as status,
        case when c.caller_id = v_uid then 'outgoing' else 'incoming' end as direction,
        c.duration_seconds,
        c.price_per_minute,
        cc.billed_seconds,
        cc.charged_coins,
        cc.shortfall_coins,
        cc.earnings_status::text as earnings_status,
        peer.username as peer_username,
        coalesce(
          nullif(btrim(concat_ws(' ', peer.first_name, peer.last_name)), ''),
          peer.username
        ) as peer_name,
        peer.avatar_url as peer_avatar_url
      from public.calls c
      left join public.call_charges cc on cc.call_id = c.id
      left join public.profiles peer
        on peer.id = case when c.caller_id = v_uid then c.callee_id else c.caller_id end
      where (c.caller_id = v_uid or c.callee_id = v_uid)
        and (p_from is null or c.created_at >= p_from)
        and (p_to is null or c.created_at <= p_to)
      order by c.created_at desc, c.id
      limit v_limit
    ) x;
  else
    v_calls := '[]'::jsonb;
    v_calls_summary := null;
  end if;

  -- Hediye satırları --------------------------------------------------------
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.id,
        'created_at', x.created_at,
        'direction', x.direction,
        'gift_id', x.gift_id,
        'gift_name_tr', x.gift_name_tr,
        'gift_name_en', x.gift_name_en,
        'rarity', x.rarity,
        'quantity', x.quantity,
        'unit_price', x.unit_price,
        'total_coins', x.total_coins,
        'status', x.status,
        'call_id', x.call_id,
        'post_id', x.post_id,
        'peer_username', x.peer_username,
        'peer_name', x.peer_name
      )
      order by x.created_at desc, x.id
    ),
    '[]'::jsonb
  )
  into v_gifts
  from (
    select
      gt.id,
      gt.created_at,
      case when gt.sender_id = v_uid then 'sent' else 'received' end as direction,
      gt.gift_id,
      gc.name_tr as gift_name_tr,
      gc.name_en as gift_name_en,
      gt.rarity,
      gt.quantity,
      gt.unit_price,
      gt.total_coins,
      gt.status,
      gt.call_id,
      gt.post_id,
      peer.username as peer_username,
      coalesce(
        nullif(btrim(concat_ws(' ', peer.first_name, peer.last_name)), ''),
        peer.username
      ) as peer_name
    from public.gift_transactions gt
    left join public.gift_catalog gc on gc.id = gt.gift_id
    left join public.profiles peer
      on peer.id = case when gt.sender_id = v_uid then gt.recipient_id else gt.sender_id end
    where (gt.sender_id = v_uid or gt.recipient_id = v_uid)
      and (p_from is null or gt.created_at >= p_from)
      and (p_to is null or gt.created_at <= p_to)
    order by gt.created_at desc, gt.id
    limit v_limit
  ) x;

  -- Kazanç satırları --------------------------------------------------------
  if v_earnings_ok then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'created_at', x.created_at,
          'entry_type', x.entry_type,
          'status', x.status,
          'gross_coins', x.gross_coins,
          'commission_coins', x.commission_coins,
          'net_coins', x.net_coins,
          'gross_minor', x.gross_minor,
          'commission_minor', x.commission_minor,
          'net_minor', x.net_minor,
          'commission_rate_bps', x.commission_rate_bps,
          'call_id', x.call_id
        )
        order by x.created_at desc, x.id
      ),
      '[]'::jsonb
    )
    into v_earnings
    from (
      select
        el.id,
        el.created_at,
        el.entry_type::text as entry_type,
        el.status::text as status,
        el.gross_coins,
        el.commission_coins,
        el.net_coins,
        el.gross_minor,
        el.commission_minor,
        el.net_minor,
        el.commission_rate_bps,
        cc.call_id
      from public.earnings_ledger el
      left join public.call_charges cc on cc.id = el.call_charge_id
      where el.user_id = v_uid
        and (p_from is null or el.created_at >= p_from)
        and (p_to is null or el.created_at <= p_to)
      order by el.created_at desc, el.id
      limit v_limit
    ) x;
  else
    v_earnings := '[]'::jsonb;
    v_earnings_summary := null;
  end if;

  return jsonb_build_object(
    'identity', v_identity,
    'wallet', v_wallet,
    'earnings_wallet', v_earnings_wallet,
    'permissions', jsonb_build_object(
      'calls', v_calls_ok,
      'earnings', v_earnings_ok
    ),
    'summary', jsonb_build_object(
      'ledger', v_ledger_summary,
      'calls', v_calls_summary,
      'gifts', v_gifts_summary,
      'earnings', v_earnings_summary
    ),
    'calls', v_calls,
    'gifts', v_gifts,
    'earnings', v_earnings,
    'ledger', v_ledger,
    'filters', jsonb_build_object('from', p_from, 'to', p_to),
    'limit', v_limit,
    'generated_at', now()
  );
end;
$function$;

grant execute on function public.admin_user_report(uuid, timestamptz, timestamptz, integer) to authenticated;

-- -----------------------------------------------------------------------------
-- 8) Fotoğraf yedeği alınmadan avatarı silme ----------------------------------
-- -----------------------------------------------------------------------------
-- Hesap silinince `queue_media_purge` avatar önekini anında süpürme kuyruğuna
-- atar; Worker o kuyruğu 20 dakikada bir, fotoğraf yedeğini ise 30 dakikada bir
-- koşar. Sıra yarışına karşı `avatars/` satırı, yedek işi sonuçlanana kadar
-- (done/skipped/missing ya da deneme hakkı bitene) kuyrukta bekletilir.
-- Aşağıdaki tanım CANLI kopyadır; tek ek `and not (...)` bloğudur.

create or replace function public.claim_media_purge_batch(p_limit integer default 20)
 returns jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_rows jsonb;
begin
  with picked as (
    update public.media_purge_queue mq
       set status = 'running',
           attempts = mq.attempts + 1,
           next_attempt_at = now() + interval '10 minutes'
     where mq.id in (
       select candidate.id
         from public.media_purge_queue candidate
        where candidate.status in ('queued', 'failed', 'running')
          and candidate.next_attempt_at <= now()
          and candidate.attempts < 8
          -- Silinmiş hesabın avatarı: DB yedeği alınmadan R2'den silinmez.
          -- 6 saatlik tavan, takılan bir kuyruk satırının sonsuza dek
          -- beklememesi içindir (attempts < 8 zaten bir üst sınırdır).
          and not (
            candidate.scope = 'r2-avatars'
            and candidate.created_at > now() - interval '6 hours'
            and exists (
              select 1
                from public.deleted_user_media d
               where d.user_id = candidate.user_id
                 and d.status in ('pending', 'processing', 'failed')
                 and d.attempts < 6
            )
          )
        order by candidate.next_attempt_at
        limit greatest(1, least(coalesce(p_limit, 20), 50))
       for update skip locked
     )
     returning mq.id, mq.scope, mq.prefix
  )
  select coalesce(
           jsonb_agg(jsonb_build_object('id', id, 'scope', scope, 'prefix', prefix) order by id),
           '[]'::jsonb
         )
    into v_rows
    from picked;

  return v_rows;
end;
$function$;

revoke all on function public.claim_media_purge_batch(integer) from public;
grant execute on function public.claim_media_purge_batch(integer) to service_role;

commit;

-- =============================================================================
-- Migration version row
-- =============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230300000', 'deleted_user_identity_lookup')
on conflict (version) do update set name = excluded.name;
