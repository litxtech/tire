begin;

-- =============================================================================
-- 20270230920000_report_content_snapshots.sql
--
-- Şikayet edilen içeriğin anlık görüntüsü (2026-12-27)
--
-- Sorun: yönetici şikayet kaydını açtığında yalnızca "şikayet edildi" satırını
-- görüyordu. İçerik (gönderi, yorum, özel fotoğraf, hikâye, oda/DM mesajı,
-- canlı yayın penceresi) sonradan silinip değiştirilebildiği ya da canlı
-- yayın gibi hiç kalıcı olmadığı için yönetici neyin şikayet edildiğini
-- göremiyor, karar veremiyordu.
--
-- Çözüm:
--   1) `reports.content_snapshot jsonb`: şikayetin açıldığı ANDA sunucuda
--      üretilen değişmez kopya. İçerik sonradan silinse/değişse bile kayıt
--      aynen kalır (before update tetikleyicisi sonradan üzerine yazmayı
--      engeller).
--   2) Anlık görüntü biçimi (version 1):
--      {version, type, captured_at, preview, text, status, created_at, media,
--       context, subject, evidence}
--      - subject: şikayet edilen hesabın o andaki profil kartı
--      - media: fotoğraf/video bağlantıları (özel fotoğrafta yalnızca önizleme)
--      - evidence: istemcinin gönderdiği ek deliller (canlı yayın ekran
--        görüntüsü, yayın sohbeti dökümü). `report_evidence_sanitize` ile
--        beyaz listeye alınır, hatalı parça şikayeti düşürmez.
--   3) Yeni türler: `message` (DM mesajı) ve `live_stream` (canlı yayın).
--      Kullanıcı profili şikayetleri `content_type = null` kalır; anlık
--      görüntüsünde type='user' bulunur.
--   4) Mevcut raporlayıcı RPC'ler (report_feed_content, private_photo_report,
--      story_report, group_report_message) imzalarına isteğe bağlı
--      `p_context jsonb` eklenip anlık görüntü yazacak şekilde yenilenir.
--      Yeni RPC'ler: report_message, report_live_stream, report_user.
--   5) `story_queue_purge`: hakkında şikayet bulunan hikâyelerin R2 nesneleri
--      silinmez; şikayet kaydındaki medya bağlantıları çalışmaya devam eder.
--   6) `admin_list_reports`: anlık görüntü özeti (preview/status/tür) ve
--      yerinde durum çözümlemesi yeni türler için de döner.
--      `admin_get_report` `r.*` seçtiği için content_snapshot'ı zaten taşır.
--   7) `admin_decide_feed_report`: desteklenmeyen içerik türlerinde yanlışlıkla
--      feed_comments silmeyi denemek yerine `unsupported_content_type` der.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Kolon, kısıtlar, değişmezlik
-- ---------------------------------------------------------------------------
alter table public.reports
  add column if not exists content_snapshot jsonb;

comment on column public.reports.content_snapshot is
  'Şikayet açıldığı anda bildirilen içeriğin ve delillerin değişmez JSON kopyası.';

alter table public.reports
  drop constraint if exists reports_content_snapshot_check;

alter table public.reports
  add constraint reports_content_snapshot_check
  check (
    content_snapshot is null
    or (
      jsonb_typeof(content_snapshot) = 'object'
      and octet_length(content_snapshot::text) <= 262144
    )
  );

alter table public.reports
  drop constraint if exists reports_content_type_check;

alter table public.reports
  add constraint reports_content_type_check
  check (
    content_type is null
    or content_type in (
      'feed_post', 'feed_comment', 'private_photo', 'room_message',
      'room_member', 'story', 'message', 'live_stream'
    )
  );

create or replace function public.reports_snapshot_immutable()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.content_snapshot is not null
     and new.content_snapshot is distinct from old.content_snapshot then
    raise exception 'report_snapshot_immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.reports_snapshot_immutable() from public, anon, authenticated;

drop trigger if exists reports_snapshot_immutable on public.reports;
create trigger reports_snapshot_immutable
before update of content_snapshot on public.reports
for each row execute function public.reports_snapshot_immutable();

-- ---------------------------------------------------------------------------
-- 2) Delil (p_context) temizleme
--    İstemciden gelen ekran görüntüsü / yayın sohbeti dökümü gibi delilleri
--    beyaz listeyle süzer. Geçersiz parça atılır, istisna fırlatılmaz: bir
--    ekran görüntüsü yüklenemedi diye şikayet kaydı düşmemelidir.
-- ---------------------------------------------------------------------------
create or replace function public.report_evidence_sanitize(p_context jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_list jsonb;
  v_item jsonb;
  v_text text;
  v_url text;
  v_body text;
  v_count integer;
begin
  if p_context is null or jsonb_typeof(p_context) <> 'object' then
    return v_out;
  end if;

  v_text := lower(btrim(coalesce(p_context ->> 'surface', '')));
  if v_text ~ '^[a-z0-9_.-]{1,40}$' then
    v_out := v_out || jsonb_build_object('surface', v_text);
  end if;

  v_text := lower(btrim(coalesce(p_context ->> 'platform', '')));
  if v_text in ('ios', 'android', 'web') then
    v_out := v_out || jsonb_build_object('platform', v_text);
  end if;

  v_text := btrim(coalesce(p_context ->> 'app_version', ''));
  if v_text ~ '^[0-9A-Za-z._+()-]{1,40}$' then
    v_out := v_out || jsonb_build_object('app_version', v_text);
  end if;

  v_text := nullif(btrim(left(coalesce(p_context ->> 'note', ''), 280)), '');
  if v_text is not null then
    v_out := v_out || jsonb_build_object('note', v_text);
  end if;

  -- Ekran görüntüleri: en fazla 4 adet, yalnızca https bağlantı.
  if jsonb_typeof(p_context -> 'screenshots') = 'array' then
    v_list := '[]'::jsonb;
    v_count := 0;
    for v_item in select value from jsonb_array_elements(p_context -> 'screenshots') loop
      exit when v_count >= 4;
      if jsonb_typeof(v_item) <> 'object' then
        continue;
      end if;
      v_url := btrim(coalesce(v_item ->> 'url', ''));
      if char_length(v_url) < 8 or char_length(v_url) > 600 or v_url !~* '^https://[^\s]+$' then
        continue;
      end if;
      v_list := v_list || jsonb_build_array(jsonb_build_object(
        'url', v_url,
        'width', case
          when coalesce(v_item ->> 'width', '') ~ '^[0-9]{1,5}$' then
            case
              when (v_item ->> 'width')::integer between 1 and 10000
              then (v_item ->> 'width')::integer
              else null
            end
          else null
        end,
        'height', case
          when coalesce(v_item ->> 'height', '') ~ '^[0-9]{1,5}$' then
            case
              when (v_item ->> 'height')::integer between 1 and 10000
              then (v_item ->> 'height')::integer
              else null
            end
          else null
        end,
        'label', nullif(btrim(left(coalesce(v_item ->> 'label', ''), 60)), '')
      ));
      v_count := v_count + 1;
    end loop;
    if jsonb_array_length(v_list) > 0 then
      v_out := v_out || jsonb_build_object('screenshots', v_list);
    end if;
  end if;

  -- Canlı yayın sohbeti gibi geçici yazışmaların dökümü: en fazla 120 satır.
  if jsonb_typeof(p_context -> 'chat') = 'array' then
    v_list := '[]'::jsonb;
    v_count := 0;
    for v_item in select value from jsonb_array_elements(p_context -> 'chat') loop
      exit when v_count >= 120;
      if jsonb_typeof(v_item) <> 'object' then
        continue;
      end if;
      v_body := btrim(left(coalesce(v_item ->> 'body', ''), 400));
      if v_body = '' then
        continue;
      end if;
      v_list := v_list || jsonb_build_array(jsonb_build_object(
        'sender_id', case
          when coalesce(v_item ->> 'sender_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then (v_item ->> 'sender_id')::uuid
          else null
        end,
        'sender_name', left(btrim(coalesce(v_item ->> 'sender_name', '')), 60),
        'body', v_body,
        'at', left(btrim(coalesce(v_item ->> 'at', '')), 40),
        'kind', case
          when v_item ->> 'kind' in ('gift', 'system') then v_item ->> 'kind'
          else 'text'
        end
      ));
      v_count := v_count + 1;
    end loop;
    if jsonb_array_length(v_list) > 0 then
      v_out := v_out || jsonb_build_object('chat', v_list);
    end if;
  end if;

  return v_out;
end;
$$;

revoke all on function public.report_evidence_sanitize(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Profil kartı + anlık görüntü kurucusu
-- ---------------------------------------------------------------------------
create or replace function public.report_profile_snapshot(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'user_id', p.id,
    'username', p.username,
    'display_name', nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'bio', left(coalesce(p.bio, ''), 500),
    'identity_verified', coalesce(p.identity_verified, false),
    'is_publisher', coalesce(p.is_publisher, false),
    'public_id', p.public_id,
    'created_at', p.created_at
  )
  from public.profiles p
  where p.id = p_user_id;
$$;

revoke all on function public.report_profile_snapshot(uuid) from public, anon, authenticated;

create or replace function public.report_snapshot_build(
  p_content_type text,
  p_content_id uuid,
  p_reported uuid,
  p_evidence jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_body jsonb;
  v_preview text;
  v_type text := case when p_content_type = 'user' then 'user' else p_content_type end;
begin
  if p_content_type = 'feed_post' then
    select jsonb_build_object(
      'text', fp.caption,
      'status', fp.status::text,
      'created_at', fp.created_at,
      'media', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'kind', m.kind::text,
            'url', m.url,
            'thumb_url', m.thumb_url,
            'width', m.width,
            'height', m.height,
            'duration_ms', m.duration_ms
          ) order by m.position
        )
        from public.feed_media m where m.post_id = fp.id
      ), '[]'::jsonb),
      'context', jsonb_build_object(
        'post_id', fp.id,
        'country_code', fp.country_code,
        'removed_at', fp.removed_at,
        'removal_reason', fp.removal_reason
      )
    )
    into v_body
    from public.feed_posts fp
    where fp.id = p_content_id;

  elsif p_content_type = 'feed_comment' then
    select jsonb_build_object(
      'text', fc.body,
      'status', 'visible',
      'created_at', fc.created_at,
      'media', '[]'::jsonb,
      'context', jsonb_build_object(
        'comment_id', fc.id,
        'post_id', fc.post_id,
        'parent_id', fc.parent_id,
        'post_preview', (
          select left(coalesce(p.caption, ''), 200) from public.feed_posts p where p.id = fc.post_id
        )
      )
    )
    into v_body
    from public.feed_comments fc
    where fc.id = p_content_id;

  elsif p_content_type = 'private_photo' then
    select jsonb_build_object(
      'text', ph.caption,
      'status', ph.status,
      'created_at', ph.created_at,
      'media', case
        when coalesce(ph.preview_url, '') = '' then '[]'::jsonb
        else jsonb_build_array(jsonb_build_object(
          'kind', 'photo', 'url', ph.preview_url, 'thumb_url', ph.preview_url
        ))
      end,
      'context', jsonb_build_object(
        'photo_id', ph.id,
        'price_coins', ph.price_coins,
        'sold_at', ph.sold_at,
        'removed_at', ph.removed_at
      )
    )
    into v_body
    from public.private_photos ph
    where ph.id = p_content_id;

  elsif p_content_type = 'story' then
    select jsonb_build_object(
      'text', s.caption,
      'status', s.status::text,
      'created_at', s.created_at,
      'media', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'kind', m.kind::text,
            'url', m.url,
            'thumb_url', m.thumb_url,
            'width', m.width,
            'height', m.height,
            'duration_ms', m.duration_ms,
            'overlays', coalesce(m.overlays, '[]'::jsonb)
          ) order by m.position
        )
        from public.story_media m where m.story_id = s.id
      ), '[]'::jsonb),
      'context', jsonb_build_object(
        'story_id', s.id,
        'expires_at', s.expires_at,
        'country_code', s.country_code,
        'location_label', s.location_label,
        'reservation_price_coins', s.reservation_price_coins
      )
    )
    into v_body
    from public.stories s
    where s.id = p_content_id;

  elsif p_content_type in ('room_message', 'message') then
    select jsonb_build_object(
      'text', m.body,
      'status', case
        when m.deleted_at is not null
          or coalesce(m.deleted_for_all, false)
          or coalesce(m.deleted_by_moderator, false)
        then 'deleted'
        else 'active'
      end,
      'created_at', m.created_at,
      'media', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'kind', a.kind,
            'url', a.url,
            'file_name', a.file_name,
            'content_type', a.content_type,
            'width', a.width,
            'height', a.height,
            'duration_ms', a.duration_ms
          ) order by a.position
        )
        from public.message_attachments a where a.message_id = m.id
      ), '[]'::jsonb),
      'context', jsonb_build_object(
        'message_id', m.id,
        'message_kind', m.kind,
        'edited_at', m.edited_at,
        'conversation_id', m.conversation_id,
        'conversation_kind', c.kind,
        'conversation_title', c.title,
        'gift', m.gift,
        'call', m.call
      )
    )
    into v_body
    from public.messages m
    left join public.conversations c on c.id = m.conversation_id
    where m.id = p_content_id;

  elsif p_content_type = 'live_stream' then
    select jsonb_build_object(
      'text', coalesce(nullif(lr.title, ''), lr.description),
      'status', lr.status,
      'created_at', lr.started_at,
      'media', '[]'::jsonb,
      'context', jsonb_build_object(
        'live_id', lr.id,
        'room_name', lr.room_name,
        'title', lr.title,
        'description', lr.description,
        'end_reason', lr.end_reason,
        'started_at', lr.started_at,
        'ended_at', lr.ended_at,
        'viewer_count', lr.viewer_count,
        'peak_viewers', lr.peak_viewers,
        'viewer_count_now', (
          select count(*)::integer from public.live_viewers v
          where v.live_room_id = lr.id and v.left_at is null
        ),
        'gift_coins', lr.gift_coins,
        'gift_count', lr.gift_count,
        'pk_battle_id', lr.pk_battle_id,
        'cobroadcast_id', lr.cobroadcast_id,
        'recent_gifts', coalesce((
          select jsonb_agg(g)
          from (
            select jsonb_build_object(
              'sender_id', e.sender_id,
              'gift_name', coalesce(e.payload ->> 'gift_name_tr', e.payload ->> 'gift_name_en', ''),
              'quantity', e.payload -> 'quantity',
              'total_coins', e.payload -> 'total_coins',
              'at', e.created_at
            ) as g
            from public.live_gift_events e
            where e.live_room_id = lr.id
            order by e.created_at desc
            limit 20
          ) recent
        ), '[]'::jsonb)
      )
    )
    into v_body
    from public.live_rooms lr
    where lr.id = p_content_id;

  elsif p_content_type = 'user' then
    select jsonb_build_object(
      'text', p.bio,
      'status', 'active',
      'created_at', p.created_at,
      'media', '[]'::jsonb,
      'context', jsonb_build_object(
        'profile', public.report_profile_snapshot(p.id),
        'gender', p.gender,
        'price_per_minute', p.price_per_minute,
        'discoverable', p.discoverable
      )
    )
    into v_body
    from public.profiles p
    where p.id = p_content_id;

  else
    return null;
  end if;

  if v_body is null then
    return null;
  end if;

  -- Liste/arama için kısa özet. İçerik türüne göre en anlamlı metin seçilir.
  if p_content_type = 'user' then
    v_preview := '@' || coalesce(v_body #>> '{context,profile,username}', '');
  elsif p_content_type = 'story' then
    v_preview := coalesce(
      nullif(btrim(left(coalesce(v_body ->> 'text', ''), 140)), ''),
      nullif(v_body #>> '{context,location_label}', ''),
      'Hikâye'
    );
  elsif p_content_type = 'private_photo' then
    v_preview := coalesce(nullif(btrim(left(coalesce(v_body ->> 'text', ''), 140)), ''), 'Özel fotoğraf');
  elsif p_content_type = 'live_stream' then
    v_preview := coalesce(
      nullif(btrim(left(coalesce(v_body #>> '{context,title}', ''), 140)), ''),
      nullif(btrim(left(coalesce(v_body #>> '{context,description}', ''), 140)), ''),
      'Canlı yayın'
    );
  elsif p_content_type in ('room_message', 'message') then
    v_preview := coalesce(
      nullif(btrim(left(coalesce(v_body ->> 'text', ''), 140)), ''),
      case when jsonb_array_length(coalesce(v_body -> 'media', '[]'::jsonb)) > 0 then '[Ekli mesaj]' end,
      '[Mesaj]'
    );
  else
    v_preview := nullif(btrim(left(coalesce(v_body ->> 'text', ''), 140)), '');
  end if;

  return jsonb_build_object(
    'version', 1,
    'type', v_type,
    'captured_at', now(),
    'preview', v_preview,
    'subject', coalesce(public.report_profile_snapshot(p_reported), '{}'::jsonb),
    'evidence', coalesce(p_evidence, '{}'::jsonb)
  ) || v_body;
end;
$$;

revoke all on function public.report_snapshot_build(text, uuid, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Şikayet RPC'leri — anlık görüntü + isteğe bağlı delil
-- ---------------------------------------------------------------------------

-- 4.1 Akış gönderisi / yorumu
drop function if exists public.report_feed_content(text, uuid, public.report_reason, text);

create or replace function public.report_feed_content(
  p_content_type text,
  p_content_id uuid,
  p_reason public.report_reason,
  p_details text default null,
  p_context jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_author uuid;
  v_post_id uuid;
  v_status public.feed_post_status;
  v_archived timestamptz;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_evidence jsonb := public.report_evidence_sanitize(p_context);
  v_report_id uuid;
begin
  if p_content_type not in ('feed_post', 'feed_comment') then
    raise exception 'invalid_content_type';
  end if;

  if p_content_type = 'feed_post' then
    select user_id, status, archived_at into v_author, v_status, v_archived
    from public.feed_posts where id = p_content_id;
    v_post_id := p_content_id;
  else
    select c.user_id, p.status, p.archived_at, c.post_id
      into v_author, v_status, v_archived, v_post_id
    from public.feed_comments c
    join public.feed_posts p on p.id = c.post_id
    where c.id = p_content_id;
  end if;

  if v_author is null then
    raise exception 'content_not_found';
  end if;
  if v_status <> 'visible' or v_archived is not null then
    raise exception 'content_not_available';
  end if;
  if v_author = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if public.feed_blocked(v_uid, v_author) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id, content_snapshot
  )
  values (
    v_uid, v_author, p_reason, v_details, p_content_type, p_content_id,
    public.report_snapshot_build(p_content_type, p_content_id, v_author, v_evidence)
  )
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  update public.feed_posts
     set report_count = report_count + 1
   where id = v_post_id;

  return jsonb_build_object('status', 'received', 'under_review', false);
end;
$$;

revoke all on function public.report_feed_content(text, uuid, public.report_reason, text, jsonb) from public, anon;
grant execute on function public.report_feed_content(text, uuid, public.report_reason, text, jsonb) to authenticated, service_role;

-- 4.2 Özel fotoğraf
drop function if exists public.private_photo_report(uuid, public.report_reason, text);

create or replace function public.private_photo_report(
  p_photo_id uuid,
  p_reason public.report_reason,
  p_details text default null,
  p_context jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_photo public.private_photos;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_evidence jsonb := public.report_evidence_sanitize(p_context);
  v_report_id uuid;
begin
  if p_photo_id is null then
    raise exception 'content_not_found';
  end if;
  select * into v_photo from public.private_photos where id = p_photo_id;
  if not found then
    raise exception 'content_not_found';
  end if;
  if v_photo.seller_id = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if v_photo.status not in ('active', 'sold') then
    raise exception 'content_not_available';
  end if;
  if v_photo.buyer_id is not null and v_photo.buyer_id = v_uid then
    -- Satın alan kullanıcı içeriği zaten görebilir; yine de telif/uygunsuzluk
    -- bildirimi yapabilir (satıcıyı şikâyet etme hakkı saklı).
    null;
  end if;
  if public.feed_blocked(v_uid, v_photo.seller_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id, content_snapshot
  )
  values (
    v_uid, v_photo.seller_id, p_reason, v_details, 'private_photo', p_photo_id,
    public.report_snapshot_build('private_photo', p_photo_id, v_photo.seller_id, v_evidence)
  )
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  update public.private_photos
     set report_count = report_count + 1
   where id = p_photo_id;

  return jsonb_build_object('status', 'received');
end;
$$;

revoke all on function public.private_photo_report(uuid, public.report_reason, text, jsonb) from public, anon;
grant execute on function public.private_photo_report(uuid, public.report_reason, text, jsonb) to authenticated, service_role;

-- 4.3 Hikâye
drop function if exists public.story_report(uuid, public.report_reason, text);

create or replace function public.story_report(
  p_story_id uuid,
  p_reason public.report_reason,
  p_details text default null,
  p_context jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_story public.stories;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_evidence jsonb := public.report_evidence_sanitize(p_context);
  v_report_id uuid;
  v_severe boolean := p_reason::text in (
    'child_safety', 'non_consensual', 'sexual_content', 'threats', 'minor_suspicion'
  );
begin
  select * into v_story from public.stories where id = p_story_id;
  if not found or v_story.status = 'deleted' then
    raise exception 'content_not_found';
  end if;
  if v_story.user_id = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if public.feed_blocked(v_uid, v_story.user_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id, content_snapshot
  )
  values (
    v_uid, v_story.user_id, p_reason, v_details, 'story', p_story_id,
    public.report_snapshot_build('story', p_story_id, v_story.user_id, v_evidence)
  )
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  update public.stories
     set report_count = report_count + 1,
         status = case
           when v_severe and status = 'visible' then 'under_review'::public.story_status
           else status
         end
   where id = p_story_id;

  return jsonb_build_object('status', 'open');
end;
$$;

revoke all on function public.story_report(uuid, public.report_reason, text, jsonb) from public, anon;
grant execute on function public.story_report(uuid, public.report_reason, text, jsonb) to authenticated, service_role;

-- 4.4 Oda (grup) mesajı — yetki ve denetim aynen korunur; anlık görüntü eklenir.
drop function if exists public.group_report_message(uuid, text, text);

create or replace function public.group_report_message(
  p_message_id uuid,
  p_reason text,
  p_details text default null,
  p_context jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_msg public.messages;
  v_report uuid;
  v_evidence jsonb := public.report_evidence_sanitize(p_context);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_msg from public.messages where id = p_message_id;
  if not found or v_msg.conversation_id is null then
    raise exception 'not_found' using errcode = '02000';
  end if;
  if v_msg.kind = 'system' or v_msg.sender_id is null then
    raise exception 'invalid_target' using errcode = '22023';
  end if;
  -- reports_not_self: kendi mesajını raporlamak mümkün değil.
  if v_msg.sender_id = v_uid then
    raise exception 'cannot_report_self' using errcode = '22023';
  end if;
  perform public.messaging_room_assert(v_msg.conversation_id, v_uid, 'member');
  if p_reason not in ('harassment', 'spam', 'fake_account', 'inappropriate_behavior',
                      'sexual_content', 'threats', 'fraud', 'other', 'child_safety',
                      'minor_suspicion', 'non_consensual') then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;

  insert into public.reports
    (reporter_id, reported_user_id, reason, details, content_type, content_id, priority, content_snapshot)
  values (
    v_uid, v_msg.sender_id, p_reason::public.report_reason,
    left(nullif(btrim(coalesce(p_details, '')), ''), 1000),
    'room_message', p_message_id,
    case when p_reason in ('child_safety', 'minor_suspicion', 'non_consensual',
                           'sexual_content', 'threats') then 'high' else 'normal' end,
    public.report_snapshot_build('room_message', p_message_id, v_msg.sender_id, v_evidence)
  )
  on conflict do nothing
  returning id into v_report;

  if v_report is null then
    return jsonb_build_object('ok', true, 'status', 'duplicate');
  end if;

  perform public.messaging_room_audit(v_msg.conversation_id, v_uid, 'report', v_msg.sender_id,
    p_message_id, p_reason, jsonb_build_object('report_id', v_report));

  return jsonb_build_object('ok', true, 'status', 'received', 'report_id', v_report);
end;
$$;

revoke all on function public.group_report_message(uuid, text, text, jsonb) from public, anon;
grant execute on function public.group_report_message(uuid, text, text, jsonb) to authenticated, service_role;

-- 4.5 DM mesajı (yeni)
create or replace function public.report_message(
  p_message_id uuid,
  p_reason public.report_reason,
  p_details text default null,
  p_context jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_msg public.messages;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_evidence jsonb := public.report_evidence_sanitize(p_context);
  v_report_id uuid;
begin
  if p_message_id is null then
    raise exception 'content_not_found';
  end if;
  select * into v_msg from public.messages where id = p_message_id;
  if not found or v_msg.conversation_id is null then
    raise exception 'content_not_found';
  end if;
  if v_msg.kind = 'system' or v_msg.sender_id is null then
    raise exception 'content_not_available';
  end if;
  if v_msg.sender_id = v_uid then
    raise exception 'cannot_report_self';
  end if;
  perform public.messaging_assert_participant(v_msg.conversation_id, v_uid);
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  -- Silinmiş mesaj da şikayet edilebilir: anlık görüntü o andaki (boş) hâli
  -- değil, daha önce açılmış bir şikayet varsa eski kaydı korur.
  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id, content_snapshot
  )
  values (
    v_uid, v_msg.sender_id, p_reason, v_details, 'message', p_message_id,
    public.report_snapshot_build('message', p_message_id, v_msg.sender_id, v_evidence)
  )
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  return jsonb_build_object('status', 'received');
end;
$$;

revoke all on function public.report_message(uuid, public.report_reason, text, jsonb) from public, anon;
grant execute on function public.report_message(uuid, public.report_reason, text, jsonb) to authenticated, service_role;

-- 4.6 Canlı yayın penceresi (yeni)
create or replace function public.report_live_stream(
  p_live_id uuid,
  p_reason public.report_reason,
  p_details text default null,
  p_context jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_live public.live_rooms;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_evidence jsonb := public.report_evidence_sanitize(p_context);
  v_report_id uuid;
begin
  if p_live_id is null then
    raise exception 'content_not_found';
  end if;
  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'content_not_found';
  end if;
  if v_live.host_id = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if public.feed_blocked(v_uid, v_live.host_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  -- Yayın kapanmış olsa da (bildirimden gelen kullanıcı geç kalmış olabilir)
  -- kayıt kabul edilir; anlık görüntü yayının son hâlini ve istemci delillerini
  -- (ekran görüntüsü + sohbet dökümü) taşır.
  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id, content_snapshot
  )
  values (
    v_uid, v_live.host_id, p_reason, v_details, 'live_stream', p_live_id,
    public.report_snapshot_build('live_stream', p_live_id, v_live.host_id, v_evidence)
  )
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  return jsonb_build_object('status', 'received', 'report_id', v_report_id);
end;
$$;

revoke all on function public.report_live_stream(uuid, public.report_reason, text, jsonb) from public, anon;
grant execute on function public.report_live_stream(uuid, public.report_reason, text, jsonb) to authenticated, service_role;

-- 4.7 Kullanıcı profili (yeni) — doğrudan insert'in yerine anlık görüntülü yol.
create or replace function public.report_user(
  p_user_id uuid,
  p_reason public.report_reason,
  p_details text default null,
  p_context jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_username text;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_evidence jsonb := public.report_evidence_sanitize(p_context);
  v_report_id uuid;
begin
  if p_user_id is null then
    raise exception 'user_not_found';
  end if;
  select username into v_username from public.profiles where id = p_user_id;
  if v_username is null then
    raise exception 'user_not_found';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id, content_snapshot
  )
  values (
    v_uid, p_user_id, p_reason, v_details, null, null,
    public.report_snapshot_build('user', p_user_id, p_user_id, v_evidence)
  )
  returning id into v_report_id;

  return jsonb_build_object('status', 'received', 'report_id', v_report_id);
end;
$$;

revoke all on function public.report_user(uuid, public.report_reason, text, jsonb) from public, anon;
grant execute on function public.report_user(uuid, public.report_reason, text, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Şikayet edilen hikâyenin medyası R2'den silinmez
--    (anlık görüntüdeki ve yönetici incelemesindeki bağlantılar yaşamaya devam
--    eder; arşiv süresi dolmuş olsa bile kayıt silinmedikçe dosya kalır.)
-- ---------------------------------------------------------------------------
create or replace function public.story_queue_purge(p_story_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  if p_story_ids is null or array_length(p_story_ids, 1) is null then
    return 0;
  end if;

  -- Bir dosya adı birden çok hikâyede kullanılamaz (buildKey rastgele taşır),
  -- yine de aynı önek için tek satır garanti altına alınır. Hakkında şikayet
  -- bulunan hikâyelerin nesneleri korunur.
  insert into public.media_purge_queue (user_id, scope, prefix, phase)
  select distinct on (substring(m.url from '/media/(.+)$'))
    s.user_id,
    'r2-stories',
    substring(m.url from '/media/(.+)$'),
    'personal'
  from public.story_media m
  join public.stories s on s.id = m.story_id
  where m.story_id = any (p_story_ids)
    and substring(m.url from '/media/(.+)$') like 'stories/%'
    and not exists (
      select 1 from public.reports r
      where r.content_type = 'story'
        and r.content_id = s.id
    )
  on conflict (prefix) do update
    set status = 'queued',
        phase = 'personal',
        next_attempt_at = least(public.media_purge_queue.next_attempt_at, now());

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.story_queue_purge(uuid[]) from public, anon;
grant execute on function public.story_queue_purge(uuid[]) to service_role;

-- ---------------------------------------------------------------------------
-- 6) admin_list_reports — anlık görüntü özeti ve yeni türlerin canlı durumu
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_reports(
  p_status text default null,
  p_reason text default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('reports.view');

  select count(*)
  into v_total
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id
  join public.profiles tp on tp.id = r.reported_user_id
  where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
    and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
    and (v_search is null
         or r.id::text ilike '%' || v_search || '%'
         or rp.username ilike '%' || v_search || '%'
         or tp.username ilike '%' || v_search || '%'
         or coalesce(r.content_snapshot ->> 'preview', '') ilike '%' || v_search || '%')
    and (p_from is null or r.created_at >= p_from)
    and (p_to is null or r.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      r.id, r.status, r.reason, r.details, r.created_at, r.updated_at,
      r.priority, r.due_at, r.first_response_at,
      r.reporter_id, rp.username as reporter_username,
      r.reported_user_id, tp.username as reported_username,
      r.admin_note, r.resolution, r.handled_by, r.resolved_at,
      r.content_type, r.content_id,
      r.content_snapshot is not null as has_snapshot,
      r.content_snapshot ->> 'type' as snapshot_type,
      r.content_snapshot ->> 'status' as snapshot_status,
      r.content_snapshot ->> 'preview' as snapshot_preview,
      case
        when r.content_type = 'feed_post' then (
          select fp.status::text from public.feed_posts fp where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          case
            when exists (select 1 from public.feed_comments fc where fc.id = r.content_id)
              then 'visible'
            else 'deleted'
          end
        )
        when r.content_type = 'private_photo' then (
          select ph.status from public.private_photos ph where ph.id = r.content_id
        )
        when r.content_type = 'story' then (
          coalesce((select s.status::text from public.stories s where s.id = r.content_id), 'deleted')
        )
        when r.content_type in ('room_message', 'message') then (
          coalesce((
            select case
              when m.deleted_at is not null
                or coalesce(m.deleted_for_all, false)
                or coalesce(m.deleted_by_moderator, false)
              then 'deleted'
              else 'active'
            end
            from public.messages m where m.id = r.content_id
          ), 'deleted')
        )
        when r.content_type = 'live_stream' then (
          coalesce((
            select case when lr.status = 'live' then 'live' else 'ended' end
            from public.live_rooms lr where lr.id = r.content_id
          ), 'ended')
        )
      end as live_content_status,
      case
        when r.content_type = 'feed_post' then (
          select left(coalesce(fp.caption, ''), 140) from public.feed_posts fp where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          select left(fc.body, 140) from public.feed_comments fc where fc.id = r.content_id
        )
        when r.content_type = 'private_photo' then (
          select coalesce(nullif(left(coalesce(ph.caption, ''), 140), ''), 'Özel Fotoğraf')
          from public.private_photos ph where ph.id = r.content_id
        )
        when r.content_type = 'story' then (
          select coalesce(nullif(left(coalesce(s.caption, ''), 140), ''), nullif(s.location_label, ''), 'Hikâye')
          from public.stories s where s.id = r.content_id
        )
        when r.content_type in ('room_message', 'message') then (
          select nullif(left(coalesce(m.body, ''), 140), '') from public.messages m where m.id = r.content_id
        )
        when r.content_type = 'live_stream' then (
          select coalesce(nullif(lr.title, ''), nullif(lr.description, ''), 'Canlı yayın')
          from public.live_rooms lr where lr.id = r.content_id
        )
      end as live_content_preview,
      (select p.username from public.profiles p where p.id = r.handled_by) as handled_by_username
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    join public.profiles tp on tp.id = r.reported_user_id
    where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
      and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
      and (v_search is null
           or r.id::text ilike '%' || v_search || '%'
           or rp.username ilike '%' || v_search || '%'
           or tp.username ilike '%' || v_search || '%'
           or coalesce(r.content_snapshot ->> 'preview', '') ilike '%' || v_search || '%')
      and (p_from is null or r.created_at >= p_from)
      and (p_to is null or r.created_at <= p_to)
    order by case r.priority when 'critical' then 0 when 'high' then 1 else 2 end, r.created_at desc
    limit v_limit offset v_offset
  ) t;

  -- Türetilmiş özet alanları dış katmanda birleştirilir: canlı veri yoksa
  -- (içerik silinmişse) anlık görüntüdeki değerler kullanılır.
  v_rows := (
    select coalesce(jsonb_agg(
      (row_data - 'live_content_status' - 'live_content_preview' - 'snapshot_status' - 'snapshot_preview')
      || jsonb_build_object(
        'content_status', coalesce(
          nullif(row_data ->> 'live_content_status', ''),
          row_data ->> 'snapshot_status'
        ),
        'content_preview', coalesce(
          nullif(row_data ->> 'live_content_preview', ''),
          nullif(left(coalesce(row_data ->> 'snapshot_preview', ''), 140), '')
        )
      )
    ), '[]'::jsonb)
    from jsonb_array_elements(v_rows) as row_data
  );

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7) admin_decide_feed_report — yalnızca desteklenen türlerde içerik kararı
-- ---------------------------------------------------------------------------
create or replace function public.admin_decide_feed_report(
  p_report_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_report public.reports;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_post public.feed_posts;
  v_photo public.private_photos;
  v_content_status text;
begin
  perform public.admin_require('reports.manage');

  if p_decision not in ('remove', 'dismiss') then
    raise exception 'invalid_decision';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select * into v_report from public.reports where id = p_report_id for update;
  if not found then
    raise exception 'report_not_found';
  end if;
  if v_report.content_type is null or v_report.content_id is null then
    raise exception 'not_content_report';
  end if;
  if v_report.status not in ('open', 'reviewing') then
    raise exception 'report_already_closed';
  end if;

  if p_decision = 'remove' then
    -- İçerik kaldırma yalnızca bu RPC'nin gerçekten kaldırabildiği türlerde
    -- yapılır. Dismiss (reddetme) her türde güvenlidir; eski istemcilerin
    -- hikâye/mesaj şikayetlerini reddederek kapatması engellenmez.
    if v_report.content_type not in ('feed_post', 'feed_comment', 'private_photo') then
      raise exception 'unsupported_content_type';
    end if;
    perform public.admin_require('feed.moderate');

    if v_report.content_type = 'feed_post' then
      select * into v_post
      from public.feed_posts where id = v_report.content_id for update;
      if not found then
        raise exception 'content_not_found';
      end if;
      if v_post.status = 'deleted' then
        raise exception 'post_deleted';
      end if;
      update public.feed_posts
         set status = 'removed',
             removed_at = now(),
             removed_by = (select auth.uid()),
             removal_reason = v_reason,
             updated_at = now()
       where id = v_post.id;
      v_content_status := 'removed';
    elsif v_report.content_type = 'private_photo' then
      select * into v_photo
      from public.private_photos where id = v_report.content_id for update;
      if not found then
        raise exception 'content_not_found';
      end if;
      -- Kaldırılan özel fotoğrafın orijinaline alıcı ve satıcı erişimi kapanır;
      -- koleksiyon kaydı 'içerik kaldırıldı' olarak görünür.
      update public.private_photos
         set status = 'removed',
             removed_at = coalesce(removed_at, now()),
             removal_reason = v_reason,
             updated_at = now()
       where id = v_photo.id;
      v_content_status := 'removed';
    else
      delete from public.feed_comments where id = v_report.content_id;
      v_content_status := 'removed';
    end if;

    update public.reports
       set status = 'resolved',
           resolution = coalesce(resolution, 'İçerik kaldırıldı: ' || v_reason),
           handled_by = (select auth.uid()),
           resolved_at = coalesce(resolved_at, now())
     where content_type = v_report.content_type
       and content_id = v_report.content_id
       and status in ('open', 'reviewing');
  else
    update public.reports
       set status = 'dismissed',
           resolution = v_reason,
           handled_by = (select auth.uid()),
           resolved_at = now()
     where id = p_report_id;

    v_content_status := case
      when v_report.content_type = 'feed_post' then (
        select fp.status::text from public.feed_posts fp where fp.id = v_report.content_id
      )
      when v_report.content_type = 'private_photo' then (
        select ph.status from public.private_photos ph where ph.id = v_report.content_id
      )
      when exists (select 1 from public.feed_comments fc where fc.id = v_report.content_id) then 'visible'
      else 'deleted'
    end;
  end if;

  perform public.admin_log(
    case p_decision when 'remove' then 'feed.report.remove' else 'feed.report.dismiss' end,
    'reports',
    p_report_id::text,
    to_jsonb(v_report),
    jsonb_build_object(
      'decision', p_decision,
      'content_type', v_report.content_type,
      'content_id', v_report.content_id,
      'content_status', v_content_status
    ),
    v_reason
  );

  return jsonb_build_object(
    'report_id', p_report_id,
    'decision', p_decision,
    'content_type', v_report.content_type,
    'content_id', v_report.content_id,
    'content_status', v_content_status
  );
end;
$$;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230920000', 'report_content_snapshots')
on conflict (version) do nothing;

commit;
