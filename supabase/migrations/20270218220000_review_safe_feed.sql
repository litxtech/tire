-- Review/safe hesap koruması.
-- * x@litxtech.com gibi işaretli hesaplara yalnızca yöneticinin
--   "inceleme güvenli" olarak onayladığı akış pencereleri gösterilir.
-- * Yeni paylaşılan pencereler varsayılan olarak güvenli sayılmaz; yönetici
--   içeriği inceledikten sonra güvenli işaretleyebilir.
-- * Özel fotoğraf koleksiyonu güvenli hesaplara tamamen kapalıdır.

begin;

create table if not exists public.feed_safe_viewers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.feed_safe_viewers is
  'Akışı yalnızca inceleme güvenli (review_safe) gönderilerle sınırlanan hesaplar.';

alter table public.feed_safe_viewers enable row level security;
revoke all on table public.feed_safe_viewers from public, anon, authenticated;

alter table public.feed_posts
  add column if not exists review_safe boolean not null default false;

comment on column public.feed_posts.review_safe is
  'Yönetici bu gönderiyi güvenli hesaplarda gösterilebilir olarak onayladıysa true.';

create index if not exists feed_posts_review_safe_idx
  on public.feed_posts (created_at desc, id desc)
  where status = 'visible' and archived_at is null and review_safe;

create or replace function public.feed_is_restricted(p_user_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.feed_safe_viewers v
    where v.user_id = coalesce(p_user_id, (select auth.uid()))
      and v.active
  );
$$;

revoke all on function public.feed_is_restricted(uuid) from public, anon;
grant execute on function public.feed_is_restricted(uuid) to authenticated, service_role;

insert into public.feed_safe_viewers (user_id, active, note)
select u.id, true, 'App review hesabı: yalnızca inceleme güvenli pencereler gösterilir'
from auth.users u
where lower(u.email) = 'x@litxtech.com'
on conflict (user_id) do update
  set active = true,
      note = excluded.note,
      updated_at = now();


CREATE OR REPLACE FUNCTION public.get_feed_settings()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'enabled', enabled,
    'max_photos', max_photos,
    'max_image_bytes', max_image_bytes,
    'max_video_bytes', max_video_bytes,
    'max_video_seconds', max_video_seconds,
    'max_caption_length', max_caption_length,
    'max_comment_length', max_comment_length,
    'preview_seconds', preview_seconds,
    'restricted_content', public.feed_is_restricted((select auth.uid()))
  )
  from public.feed_settings
  where id = 1;
$function$;

CREATE OR REPLACE FUNCTION public.feed_post_json(p_post_id uuid, p_viewer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', p.caption,
    'status', p.status,
    'report_count', p.report_count,
    'country_code', p.country_code,
    'created_at', p.created_at,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'view_count', (select count(*) from public.feed_post_views v where v.post_id = p.id),
    'liked_by_me', coalesce((
      select exists (
        select 1 from public.feed_likes l
        where l.post_id = p.id and l.user_id = p_viewer
      )
    ), false),
    'is_owner', p.user_id = p_viewer,
    'removal_reason', p.removal_reason,
    'my_report', (
      select jsonb_build_object(
        'status', r.status,
        'reason', r.reason,
        'created_at', r.created_at,
        'resolution', r.resolution,
        'resolved_at', r.resolved_at
      )
      from public.reports r
      where r.reporter_id = p_viewer
        and r.content_type = 'feed_post'
        and r.content_id = p.id
      order by r.created_at desc
      limit 1
    ),
    'star_rating_count', coalesce(s.rating_count, 0),
    'star_average', s.average_rating,
    'star_weighted', s.weighted_score,
    'star_my_rating', (
      select r.rating
      from public.star_ratings r
      where r.post_id = p.id
        and r.user_id = p_viewer
        and r.status = 'valid'
      limit 1
    ),
    'media', case
      when p.user_id <> p_viewer
        and (p.status = 'removed' or p.archived_at is not null) then '[]'::jsonb
      else coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', m.id,
            'kind', m.kind,
            'url', m.url,
            'thumb_url', m.thumb_url,
            'width', m.width,
            'height', m.height,
            'duration_ms', m.duration_ms,
            'position', m.position
          )
          order by m.position
        )
        from public.feed_media m
        where m.post_id = p.id
      ), '[]'::jsonb)
    end
  )
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.star_rating_stats s on s.post_id = p.id
  where p.id = p_post_id
    and not public.feed_blocked(p.user_id, p_viewer)
    and (
      p.user_id = p_viewer
      or p.review_safe
      or not public.feed_is_restricted(p_viewer)
    );
$function$;

CREATE OR REPLACE FUNCTION public.feed_list(p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where (
        p.status = 'visible'
        or (
          p.status = 'under_review'
          and (
            (p_user_id = v_uid and p.user_id = v_uid)
            or exists (
              select 1 from public.reports r
              where r.reporter_id = v_uid
                and r.content_type = 'feed_post'
                and r.content_id = p.id
            )
          )
        )
      )
      and p.archived_at is null
      and (p_user_id is null or p.profile_hidden_at is null)
      and (p_user_id is not null or p.country_code is null)
      and (p_user_id is null or p.user_id = p_user_id)
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, p.user_id)
      and (p.user_id = v_uid or p.review_safe or not public.feed_is_restricted(v_uid))
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.feed_post_json(page.id, v_uid)
        order by page.created_at desc, page.id desc
      )
      from page
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;

CREATE OR REPLACE FUNCTION public.feed_country_list(p_country_code text, p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_country text := upper(btrim(coalesce(p_country_code, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where (
        p.status = 'visible'
        or (
          p.status = 'under_review'
          and (
            p.user_id = v_uid
            or exists (
              select 1 from public.reports r
              where r.reporter_id = v_uid
                and r.content_type = 'feed_post'
                and r.content_id = p.id
            )
          )
        )
      )
      and p.archived_at is null
      and p.country_code = v_country
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, p.user_id)
      and (p.user_id = v_uid or p.review_safe or not public.feed_is_restricted(v_uid))
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.feed_post_json(page.id, v_uid)
        order by page.created_at desc, page.id desc
      )
      from page
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;

CREATE OR REPLACE FUNCTION public.feed_country_new_count(p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_since is null then
    return 0;
  end if;

  select count(*)::integer
    into v_count
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  join public.profiles_private pp
    on pp.user_id = p.user_id and pp.status = 'active'
  where p.status = 'visible'
    and p.archived_at is null
    and p.country_code is not null
    and p.user_id <> v_uid
    and p.created_at > p_since
    and p.created_at <= now()
    and not public.feed_blocked(v_uid, p.user_id)
    and (p.user_id = v_uid or p.review_safe or not public.feed_is_restricted(v_uid));

  return coalesce(v_count, 0);
end;
$function$;

CREATE OR REPLACE FUNCTION public.feed_post_get(p_post_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_post public.feed_posts;
  v_json jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_post from public.feed_posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_post.status = 'deleted' then
    raise exception 'post_not_found';
  end if;
  if v_post.archived_at is not null and v_post.user_id <> v_uid then
    raise exception 'post_not_found';
  end if;
  if public.feed_is_restricted(v_uid)
     and not v_post.review_safe
     and v_post.user_id <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_post.status in ('removed', 'under_review')
     and v_post.user_id <> v_uid
     and not exists (
       select 1 from public.reports r
       where r.reporter_id = v_uid
         and r.content_type = 'feed_post'
         and r.content_id = p_post_id
     ) then
    raise exception 'post_not_found';
  end if;
  if v_post.user_id <> v_uid and public.feed_blocked(v_uid, v_post.user_id) then
    raise exception 'post_not_found';
  end if;
  v_json := public.feed_post_json(p_post_id, v_uid);
  if v_json is null then
    raise exception 'post_not_found';
  end if;
  return v_json;
end;
$function$;

CREATE OR REPLACE FUNCTION public.feed_user_summary(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_count integer := 0;
  v_hidden integer := 0;
  v_archived integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;
  if not public.feed_blocked(v_uid, p_user_id) then
    select
      count(*) filter (
        where p.archived_at is null
          and p.profile_hidden_at is null
          and (
            p.user_id = v_uid
            or p.review_safe
            or not public.feed_is_restricted(v_uid)
          )
          and (
            p.status = 'visible'
            or (p.status = 'under_review' and p.user_id = v_uid)
          )
      )::int,
      count(*) filter (
        where p.user_id = v_uid
          and p.archived_at is null
          and p.profile_hidden_at is not null
          and p.status in ('visible', 'under_review')
      )::int,
      count(*) filter (
        where p.user_id = v_uid
          and p.archived_at is not null
          and p.status in ('visible', 'under_review')
      )::int
    into v_count, v_hidden, v_archived
    from public.feed_posts p
    where p.user_id = p_user_id;
  end if;
  return jsonb_build_object(
    'post_count', v_count,
    'hidden_count', v_hidden,
    'archived_count', v_archived
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.private_photo_list_active(p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if public.feed_is_restricted(v_uid) then
    return jsonb_build_object('items', '[]'::jsonb, 'next_cursor', null);
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select ph.id, ph.created_at
    from public.private_photos ph
    join public.profiles pr on pr.id = ph.seller_id
    join public.profiles_private pp
      on pp.user_id = ph.seller_id and pp.status = 'active'
    where ph.status = 'active'
      and (p_cursor is null or (ph.created_at, ph.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, ph.seller_id)
    order by ph.created_at desc, ph.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.private_photo_item_json(page.id, v_uid)
        order by page.created_at desc, page.id desc
      )
      from page
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;

CREATE OR REPLACE FUNCTION public.private_photo_get(p_photo_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_photo public.private_photos;
  v_seller_active boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if public.feed_is_restricted(v_uid) then
    raise exception 'photo_not_found';
  end if;
  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;
  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found then
    raise exception 'photo_not_found';
  end if;
  if v_photo.seller_id <> v_uid and v_photo.buyer_id is distinct from v_uid then
    if v_photo.status <> 'active' then
      raise exception 'photo_not_found';
    end if;
    select exists (
      select 1 from public.profiles_private pp
      where pp.user_id = v_photo.seller_id and pp.status = 'active'
    ) into v_seller_active;
    if not coalesce(v_seller_active, false) then
      raise exception 'photo_not_found';
    end if;
    if public.feed_blocked(v_uid, v_photo.seller_id) then
      raise exception 'photo_not_found';
    end if;
  end if;
  return public.private_photo_item_json(p_photo_id, v_uid);
end;
$function$;

CREATE OR REPLACE FUNCTION public.private_photo_access(p_photo_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_photo public.private_photos;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'error', 'not_authenticated');
  end if;
  if public.feed_is_restricted(v_uid) then
    return jsonb_build_object('allowed', false, 'error', 'forbidden');
  end if;
  if p_photo_id is null then
    return jsonb_build_object('allowed', false, 'error', 'not_found');
  end if;
  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found or v_photo.original_key = '' then
    return jsonb_build_object('allowed', false, 'error', 'not_found');
  end if;

  if v_photo.seller_id = v_uid and v_photo.status in ('active', 'sold', 'withdrawn') then
    return jsonb_build_object(
      'allowed', true,
      'original_key', v_photo.original_key,
      'content_type', v_photo.original_content_type
    );
  end if;

  if v_photo.buyer_id = v_uid and v_photo.status = 'sold' then
    return jsonb_build_object(
      'allowed', true,
      'original_key', v_photo.original_key,
      'content_type', v_photo.original_content_type
    );
  end if;

  return jsonb_build_object('allowed', false, 'error', 'forbidden');
end;
$function$;

CREATE OR REPLACE FUNCTION public.private_photo_create(p_caption text, p_price_coins integer, p_preview_url text, p_original_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := public.feed_active_user();
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_preview text := btrim(coalesce(p_preview_url, ''));
  v_key text := btrim(coalesce(p_original_key, ''));
  v_active integer;
  v_id uuid;
  v_content_type text;
begin
  if public.feed_is_restricted(v_uid) then
    raise exception 'forbidden';
  end if;
  if p_price_coins is null or p_price_coins < 10 or p_price_coins > 1000000 then
    raise exception 'invalid_price';
  end if;
  if v_caption is not null and char_length(v_caption) > 500 then
    raise exception 'caption_too_long';
  end if;
  -- Önizleme yalnızca satıcının kendi herkese açık klasörüne yüklenmiş olabilir.
  if not public.feed_media_owned(v_preview, v_uid) then
    raise exception 'invalid_preview';
  end if;
  -- Orijinal yalnızca kendi özel klasörüne yüklenmiş olabilir.
  if v_key = ''
     or v_key like '%..%'
     or v_key !~ ('^private/' || v_uid::text || '/[A-Za-z0-9._%\-]+$') then
    raise exception 'invalid_media';
  end if;

  select count(*) into v_active
  from public.private_photos
  where seller_id = v_uid and status = 'active';
  if v_active >= 100 then
    raise exception 'too_many_listings';
  end if;

  v_content_type := case
    when v_key ~* '\.png$' then 'image/png'
    when v_key ~* '\.webp$' then 'image/webp'
    else 'image/jpeg'
  end;

  insert into public.private_photos (
    seller_id, caption, price_coins, preview_url, original_key, original_content_type
  )
  values (v_uid, v_caption, p_price_coins, v_preview, v_key, v_content_type)
  returning id into v_id;

  return public.private_photo_item_json(v_id, v_uid);
end;
$function$;

CREATE OR REPLACE FUNCTION public.private_photo_purchase(p_photo_id uuid, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := public.feed_active_user();
  v_photo public.private_photos;
  v_existing public.private_photo_purchases;
  v_key text := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );
  v_wallet public.coin_wallets;
  v_seller_wallet public.coin_wallets;
  v_settings public.finance_settings;
  v_price bigint;
  v_seller_coins bigint;
  v_commission_coins bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_available bigint;
  v_purchase public.private_photo_purchases;
  v_buyer_username text;
  v_seller_lang text;
  v_title text;
  v_body text;
begin
  if public.feed_is_restricted(v_uid) then
    raise exception 'forbidden';
  end if;
  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;

  -- Aynı istemci anahtarıyla yeniden deneme: yeni bir mali hareket olmaz.
  select * into v_existing
  from public.private_photo_purchases
  where idempotency_key = v_key;
  if found then
    if v_existing.buyer_id = v_uid and v_existing.photo_id = p_photo_id then
      return public.private_photo_receipt_json(v_existing.id, v_uid);
    end if;
    raise exception 'idempotency_conflict';
  end if;

  -- İlan satırı kilidi: eşzamanlı iki alıcıdan yalnızca ilki ilerler.
  select * into v_photo from public.private_photos where id = p_photo_id for update;
  if not found then
    raise exception 'photo_not_found';
  end if;
  if v_photo.seller_id = v_uid then
    raise exception 'cannot_buy_own';
  end if;
  if v_photo.status = 'sold' then
    if v_photo.buyer_id = v_uid then
      select * into v_purchase
      from public.private_photo_purchases
      where photo_id = p_photo_id;
      if found and v_purchase.buyer_id = v_uid then
        return public.private_photo_receipt_json(v_purchase.id, v_uid);
      end if;
    end if;
    raise exception 'already_sold';
  end if;
  if v_photo.status <> 'active' then
    raise exception 'not_available';
  end if;

  if not exists (
    select 1 from public.profiles_private pp
    where pp.user_id = v_photo.seller_id and pp.status = 'active'
  ) then
    raise exception 'not_available';
  end if;
  if public.feed_blocked(v_uid, v_photo.seller_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_price := v_photo.price_coins::bigint;
  -- Komisyon yalnızca burada hesaplanır: satıcı %60, Sigo %40 (kuruş yok).
  v_seller_coins := (v_price * 60) / 100;
  v_commission_coins := v_price - v_seller_coins;

  perform public.ensure_finance_accounts(v_uid);
  perform public.ensure_finance_accounts(v_photo.seller_id);

  -- Deterministik kilit sırası (deadlock önleme): iki cüzdan da kilitlenir.
  perform 1
  from public.coin_wallets
  where user_id in (v_uid, v_photo.seller_id)
  order by user_id
  for update;

  select * into v_wallet from public.coin_wallets where user_id = v_uid;
  select * into v_seller_wallet from public.coin_wallets where user_id = v_photo.seller_id;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < v_price then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := least(v_wallet.bonus_coins, v_price);
    v_purchased_used := v_price - v_bonus_used;
  else
    v_purchased_used := least(v_wallet.purchased_coins, v_price);
    v_bonus_used := v_price - v_purchased_used;
  end if;

  begin
    insert into public.private_photo_purchases (
      photo_id, buyer_id, seller_id, price_coins, seller_coins, commission_coins,
      seller_share_bps, bonus_coins_spent, purchased_coins_spent, idempotency_key
    )
    values (
      p_photo_id, v_uid, v_photo.seller_id, v_price::integer,
      v_seller_coins::integer, v_commission_coins::integer,
      6000, v_bonus_used::integer, v_purchased_used::integer, v_key
    )
    returning * into v_purchase;
  exception when unique_violation then
    select * into v_existing
    from public.private_photo_purchases
    where idempotency_key = v_key;
    if found and v_existing.buyer_id = v_uid and v_existing.photo_id = p_photo_id then
      return public.private_photo_receipt_json(v_existing.id, v_uid);
    end if;
    raise;
  end;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, private_photo_id, idempotency_key
    )
    values (
      v_uid, 'private_photo_purchase', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', p_photo_id,
      'private_photo:' || p_photo_id::text || ':buyer:bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, private_photo_id, idempotency_key
    )
    values (
      v_uid, 'private_photo_purchase', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', p_photo_id,
      'private_photo:' || p_photo_id::text || ':buyer:purchased'
    );
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, private_photo_id, idempotency_key
  )
  values (
    v_photo.seller_id, 'private_photo_sale', 'bonus', v_seller_coins,
    v_seller_wallet.bonus_coins, v_seller_wallet.bonus_coins + v_seller_coins,
    'completed', p_photo_id,
    'private_photo:' || p_photo_id::text || ':seller'
  );

  update public.coin_wallets
     set purchased_coins = purchased_coins - v_purchased_used,
         bonus_coins = bonus_coins - v_bonus_used,
         spent_coins = spent_coins + v_price,
         updated_at = now()
   where user_id = v_uid;

  update public.coin_wallets
     set bonus_coins = bonus_coins + v_seller_coins,
         updated_at = now()
   where user_id = v_photo.seller_id;

  update public.private_photos
     set status = 'sold',
         buyer_id = v_uid,
         sold_at = now(),
         updated_at = now()
   where id = p_photo_id;

  -- Satıcıya uygulama içi bildirim + (cihazı varsa) push kuyruğu.
  -- Buraya yalnızca yeni satışta gelinir; yukarıdaki erken dönüşler
  -- idempotent tekrarlarda bildirim üretmez.
  if public.notifications_enabled(v_photo.seller_id, 'private_photo_sale') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    values (
      v_photo.seller_id,
      'private_photo_sale',
      v_uid,
      'private_photo',
      p_photo_id,
      'private_photo_sale:' || v_purchase.id::text,
      nullif(v_photo.preview_url, ''),
      jsonb_build_object(
        'photo_id', p_photo_id,
        'purchase_id', v_purchase.id,
        'buyer_id', v_uid,
        'price_coins', v_price::integer,
        'seller_coins', v_seller_coins::integer
      )
    );

    if exists (
      select 1 from public.push_devices d
      where d.user_id = v_photo.seller_id and not d.disabled
    ) then
      select pr.username into v_buyer_username
      from public.profiles pr
      where pr.id = v_uid;

      select pp.language into v_seller_lang
      from public.profiles_private pp
      where pp.user_id = v_photo.seller_id;
      v_seller_lang := coalesce(nullif(v_seller_lang, ''), 'en');

      v_title := case
        when v_seller_lang = 'tr' then 'Özel fotoğrafın satıldı'
        else 'Your private photo was purchased'
      end;
      v_body := case
        when v_seller_lang = 'tr' then
          '@' || coalesce(nullif(v_buyer_username, ''), 'Bir kullanıcı')
          || ' özel resmini satın aldı.'
        else
          '@' || coalesce(nullif(v_buyer_username, ''), 'A user')
          || ' purchased your private photo.'
      end;

      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_photo.seller_id,
        'private_photo_sale',
        'private_photo_sale:' || v_purchase.id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', '/private-photos/sales',
            'type', 'private_photo_sale',
            'photo_id', p_photo_id::text,
            'purchase_id', v_purchase.id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  return public.private_photo_receipt_json(v_purchase.id, v_uid);
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_feed_posts(p_status text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
  v_items jsonb;
  v_next jsonb;
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  perform public.admin_require('feed.view');
  if p_status is not null and p_status not in ('visible', 'under_review', 'removed', 'deleted') then
    raise exception 'invalid_status';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    where (p_status is null or p.status::text = p_status)
      and (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or coalesce(p.caption, '') ilike '%' || v_search || '%')
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'user_id', p.user_id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'caption', p.caption,
          'status', p.status,
          'review_safe', p.review_safe,
          'report_count', p.report_count,
          'created_at', p.created_at,
          'removed_at', p.removed_at,
          'removal_reason', p.removal_reason,
          'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
          'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
          'media_count', (select count(*) from public.feed_media m where m.post_id = p.id),
          'media', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'kind', m.kind,
                'url', m.url,
                'thumb_url', m.thumb_url,
                'duration_ms', m.duration_ms
              )
              order by m.position
            )
            from public.feed_media m where m.post_id = p.id
          ), '[]'::jsonb)
        )
        order by p.created_at desc, p.id desc
      )
      from page
      join public.feed_posts p on p.id = page.id
      join public.profiles pr on pr.id = p.user_id
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_feed_post_detail(p_post_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_post jsonb;
  v_reports jsonb;
begin
  perform public.admin_require('feed.view');

  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', p.caption,
    'status', p.status,
    'review_safe', p.review_safe,
    'report_count', p.report_count,
    'created_at', p.created_at,
    'removed_at', p.removed_at,
    'removal_reason', p.removal_reason,
    'account_status', pp.status,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'media', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'kind', m.kind,
          'url', m.url,
          'thumb_url', m.thumb_url,
          'width', m.width,
          'height', m.height,
          'duration_ms', m.duration_ms
        )
        order by m.position
      )
      from public.feed_media m where m.post_id = p.id
    ), '[]'::jsonb)
  ) into v_post
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.profiles_private pp on pp.user_id = p.user_id
  where p.id = p_post_id;

  if v_post is null then
    raise exception 'post_not_found';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'reporter_id', r.reporter_id,
      'reporter_username', rp.username,
      'reason', r.reason,
      'details', r.details,
      'status', r.status,
      'content_type', r.content_type,
      'created_at', r.created_at
    )
    order by r.created_at desc
  ), '[]'::jsonb) into v_reports
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  where r.content_id = p_post_id;

  return v_post || jsonb_build_object('reports', v_reports);
end;
$function$;

create or replace function public.admin_set_feed_post_review_safe(
  p_post_id uuid,
  p_review_safe boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('feed.moderate');
  if p_review_safe is null then
    raise exception 'invalid_review_safe';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(p) into v_before from public.feed_posts p where p.id = p_post_id;
  if v_before is null then
    raise exception 'post_not_found';
  end if;
  if (v_before ->> 'status') = 'deleted' then
    raise exception 'post_deleted';
  end if;

  update public.feed_posts
     set review_safe = p_review_safe,
         updated_at = now()
   where id = p_post_id;

  select to_jsonb(p) into v_after from public.feed_posts p where p.id = p_post_id;

  perform public.admin_log(
    case when p_review_safe then 'feed.post.safe' else 'feed.post.unsafe' end,
    'feed_posts',
    p_post_id::text,
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_feed_post_review_safe(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_feed_post_review_safe(uuid, boolean, text) to authenticated;

create or replace function public.admin_set_feed_safe_viewer(
  p_user_id uuid,
  p_active boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('feed.moderate');
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;
  if p_active is null then
    raise exception 'invalid_review_safe';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  select to_jsonb(v) into v_before
  from public.feed_safe_viewers v
  where v.user_id = p_user_id;

  insert into public.feed_safe_viewers (user_id, active, note, updated_at)
  values (p_user_id, p_active, v_reason, now())
  on conflict (user_id) do update
    set active = excluded.active,
        note = excluded.note,
        updated_at = now();

  select to_jsonb(v) into v_after
  from public.feed_safe_viewers v
  where v.user_id = p_user_id;

  perform public.admin_log(
    case when p_active then 'feed.safe_viewer.enable' else 'feed.safe_viewer.disable' end,
    'feed_safe_viewers',
    p_user_id::text,
    v_before,
    v_after,
    v_reason
  );

  return jsonb_build_object('user_id', p_user_id, 'active', p_active);
end;
$$;

revoke all on function public.admin_set_feed_safe_viewer(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_feed_safe_viewer(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';

commit;
