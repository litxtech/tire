begin;

-- Eski iOS yapıları (/story ve /live rotaları olmayan 1.2.0 ve öncesi)
-- bir hikâye veya canlı yayın push'una dokunduğunda bilinmeyen rotaya
-- gitmesin. Eski istemcilerin okuduğu deep_link güvenli /notifications
-- rotasına çevrilir; yeni istemciler hedefi deep_link_v2 alanından okur.
-- 1.2.2+ yapılar min_version sayesinde güncelleme ekranına yönlendirilir.
-- Yalnızca push_queue.payload.data değişir; notifications tablosundaki
-- uygulama içi bildirim verisi aynı kalır.

  CREATE OR REPLACE FUNCTION public.story_create(p_media jsonb, p_caption text DEFAULT NULL::text, p_country_code text DEFAULT NULL::text, p_location jsonb DEFAULT NULL::jsonb)
   RETURNS jsonb
   LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path TO 'public', 'pg_temp'
  AS $function$
  declare
    v_uid uuid := public.feed_active_user();
    v_settings public.story_settings;
    v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
    v_country text := upper(btrim(coalesce(p_country_code, '')));
    v_item jsonb;
    v_kind text;
    v_url text;
    v_thumb text;
    v_size bigint;
    v_duration integer;
    v_position integer := 0;
    v_videos integer := 0;
    v_status public.story_status := 'visible';
    v_story_id uuid;
    v_today integer;
    v_lat double precision;
    v_lng double precision;
    v_label text := nullif(btrim(coalesce(p_location ->> 'label', '')), '');
    v_audience uuid[];
    v_author_name text;
  begin
    select * into v_settings from public.story_settings where id = 1;
    if v_settings.id is null or not v_settings.enabled then
      raise exception 'story_disabled';
    end if;

    if v_country = '' then
      v_country := null;
    end if;
    if v_country is not null and v_country !~ '^[A-Z]{2}$' then
      raise exception 'invalid_country';
    end if;
    if p_media is null or jsonb_typeof(p_media) <> 'array' then
      raise exception 'invalid_media';
    end if;
    if jsonb_array_length(p_media) = 0 then
      raise exception 'media_required';
    end if;
    if jsonb_array_length(p_media) > v_settings.max_segments then
      raise exception 'too_many_media';
    end if;
    if v_caption is not null and char_length(v_caption) > 2200 then
      raise exception 'caption_too_long';
    end if;

    -- Hikâyeye özgü günlük kota (feed kotasından bağımsız).
    select count(*) into v_today
    from public.stories
    where user_id = v_uid
      and created_at > now() - interval '24 hours'
      and status <> 'deleted';
    if v_today >= v_settings.daily_limit then
      raise exception 'story_daily_limit_reached';
    end if;

    -- Konum: rozet olarak katmanlarda da taşınabilir; burada hikâyenin kendi
    -- meta alanına yazılır (izleyenler ekranında "Konum" satırı olarak gösterilir).
    if p_location is not null and jsonb_typeof(p_location) = 'object' then
      if not v_settings.location_allowed then
        raise exception 'location_disabled';
      end if;
      begin
        v_lat := nullif(p_location ->> 'lat', '')::double precision;
        v_lng := nullif(p_location ->> 'lng', '')::double precision;
      exception when others then
        raise exception 'invalid_location';
      end;
      if v_lat is not null and (v_lat < -90 or v_lat > 90) then
        raise exception 'invalid_location';
      end if;
      if v_lng is not null and (v_lng < -180 or v_lng > 180) then
        raise exception 'invalid_location';
      end if;
      v_label := left(coalesce(v_label, ''), 96);
    end if;

    for v_item in select * from jsonb_array_elements(p_media)
    loop
      begin
        v_kind := v_item ->> 'kind';
        v_url := v_item ->> 'url';
        v_thumb := nullif(v_item ->> 'thumb_url', '');
        v_size := nullif(v_item ->> 'size_bytes', '')::bigint;
        v_duration := nullif(v_item ->> 'duration_ms', '')::integer;
      exception when others then
        raise exception 'invalid_media';
      end;

      if v_kind is null or v_kind not in ('photo', 'video') then
        raise exception 'invalid_media';
      end if;
      if v_url is null or not public.story_media_owned(v_url, v_uid) then
        raise exception 'media_not_owned';
      end if;
      if v_thumb is not null and not public.story_media_owned(v_thumb, v_uid) then
        raise exception 'media_not_owned';
      end if;

      if v_kind = 'photo' then
        if v_size is not null and v_size > v_settings.max_image_bytes then
          raise exception 'image_too_large';
        end if;
      else
        v_videos := v_videos + 1;
        if v_size is not null and v_size > v_settings.max_video_bytes then
          raise exception 'video_too_large';
        end if;
        if v_duration is null then
          raise exception 'video_duration_required';
        end if;
        if v_duration > v_settings.max_video_seconds * 1000 then
          raise exception 'video_too_long';
        end if;
      end if;

      if jsonb_typeof(coalesce(v_item -> 'overlays', '[]'::jsonb)) <> 'array' then
        raise exception 'invalid_overlays';
      end if;
      if not v_settings.link_allowed
         and exists (
           select 1 from jsonb_array_elements(v_item -> 'overlays') as o
           where o.value ->> 't' = 'link'
         ) then
        raise exception 'link_disabled';
      end if;
      if not v_settings.location_allowed
         and exists (
           select 1 from jsonb_array_elements(v_item -> 'overlays') as o
           where o.value ->> 't' = 'location'
         ) then
        raise exception 'location_disabled';
      end if;

      v_position := v_position + 1;
    end loop;

    -- Metin ön filtresi: feed ile aynı sözlük, aynı davranış.
    if v_caption is not null and public.feed_text_flag(v_caption) then
      v_status := 'under_review';
    end if;

    insert into public.stories (
      user_id, caption, status, country_code,
      location_label, location_lat, location_lng,
      created_at, expires_at
    )
    values (
      v_uid, v_caption, v_status, v_country,
      nullif(v_label, ''), v_lat, v_lng,
      now(), now() + make_interval(hours => v_settings.ttl_hours)
    )
    returning id into v_story_id;

    v_position := 0;
    for v_item in select * from jsonb_array_elements(p_media)
    loop
      insert into public.story_media (
        story_id, position, kind, url, thumb_url,
        width, height, duration_ms, size_bytes, overlays
      )
      values (
        v_story_id,
        v_position,
        (v_item ->> 'kind')::public.story_media_kind,
        v_item ->> 'url',
        nullif(v_item ->> 'thumb_url', ''),
        nullif(v_item ->> 'width', '')::integer,
        nullif(v_item ->> 'height', '')::integer,
        nullif(v_item ->> 'duration_ms', '')::integer,
        nullif(v_item ->> 'size_bytes', '')::bigint,
        public.story_validate_overlays(v_item -> 'overlays')
      );
      v_position := v_position + 1;
    end loop;

    -- Yeni hikâye bildirimi: yalnızca arkadaşlara, yalnızca hikâyeyi
    -- görebileceklere ve yalnızca tercihi açık olanlara. 500 alıcıyla sınırlı
    -- tutulur; şerit halkası zaten canlı olduğundan bildirim bir kolaylıktır,
    -- tek gerçek değildir. Alıcı kümesi tek seferde çözülür ki merkez bildirimi
    -- ile push aynı kişilere gitsin.
    if v_status = 'visible' then
      select array_agg(f.user_id) into v_audience
      from (
        select case
          when fs.requester_id = v_uid then fs.addressee_id
          else fs.requester_id
        end as user_id
        from public.friendships fs
        where fs.status = 'accepted'
          and (fs.requester_id = v_uid or fs.addressee_id = v_uid)
        limit 500
      ) f
      where public.story_visible_to(v_uid, f.user_id)
        and public.notifications_enabled(f.user_id, 'new_story');

      if v_audience is not null then
        insert into public.notifications (
          user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
        )
        select
          a.user_id,
          'new_story',
          v_uid,
          'story',
          v_story_id,
          left('new_story:' || v_story_id::text, 120),
          coalesce(
            (select m.thumb_url from public.story_media m
              where m.story_id = v_story_id order by m.position limit 1),
            (select pr.avatar_url from public.profiles pr where pr.id = v_uid)
          ),
          jsonb_build_object('story_id', v_story_id, 'author_id', v_uid)
        from unnest(v_audience) as a(user_id)
        on conflict do nothing;

        -- Push: yalnızca etkin cihazı olan alıcılara, alıcının kendi dilinde.
        select prs.username into v_author_name from public.profiles prs where prs.id = v_uid;

        insert into public.push_queue (user_id, kind, dedupe_key, payload)
        select
          a.user_id,
          'new_story',
          'new_story:' || v_story_id::text || ':' || a.user_id::text,
          jsonb_build_object(
            'title', case when ppb.language = 'tr' then 'Yeni hikâye' else 'New story' end,
            'body', case
              when ppb.language = 'tr' then
                '@' || coalesce(v_author_name, 'Bir arkadaşın') || ' yeni bir hikâye paylaştı.'
              else
                '@' || coalesce(v_author_name, 'A friend') || ' shared a new story.'
            end,
            'data', jsonb_build_object(
              'deep_link', '/notifications',
              'deep_link_v2', '/story/' || v_story_id::text || '?author=' || v_uid::text,
              'min_version', '1.2.2',
              'type', 'new_story',
              'story_id', v_story_id::text
            )
          )
        from unnest(v_audience) as a(user_id)
        join public.profiles_private ppb on ppb.user_id = a.user_id
        where exists (
          select 1 from public.push_devices d
          where d.user_id = a.user_id and not d.disabled
        )
        on conflict (dedupe_key) do nothing;
      end if;
    end if;

    return jsonb_build_object(
      'id', v_story_id,
      'status', v_status,
      'expires_at', (select expires_at from public.stories where id = v_story_id)
    );
  end;
  $function$;

  CREATE OR REPLACE FUNCTION public.story_like(p_story_id uuid, p_like boolean DEFAULT true)
   RETURNS jsonb
   LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path TO 'public', 'pg_temp'
  AS $function$
  declare
    v_uid uuid := public.feed_active_user();
    v_story public.stories;
    v_count integer;
    v_actor_name text;
    v_lang text;
    v_title text;
    v_body text;
  begin
    select * into v_story from public.stories where id = p_story_id;
    if not found or v_story.status = 'deleted' or v_story.expires_at <= now() then
      raise exception 'story_not_found';
    end if;
    if v_story.user_id <> v_uid
       and (v_story.status <> 'visible' or not public.story_visible_to(v_story.user_id, v_uid)) then
      raise exception 'story_not_found';
    end if;

    if coalesce(p_like, true) then
      insert into public.story_likes (story_id, user_id)
      values (p_story_id, v_uid)
      on conflict (story_id, user_id) do nothing;

      -- Sahibine bildirim (kendi hikâyesini beğenirse yazılmaz). Aşağıdaki
      -- kısmi unique indeks tekrarını engeller.
      if v_story.user_id <> v_uid
         and public.notifications_enabled(v_story.user_id, 'story_like') then
        insert into public.notifications (
          user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
        )
        select
          v_story.user_id,
          'story_like',
          v_uid,
          'story',
          p_story_id,
          left('story_like:' || p_story_id::text || ':' || v_uid::text, 120),
          (
            select m.thumb_url
            from public.story_media m
            where m.story_id = p_story_id
            order by m.position
            limit 1
          ),
          jsonb_build_object('story_id', p_story_id, 'author_id', v_story.user_id)
        on conflict do nothing;

        -- Push: aynı kişiye, yalnızca etkin cihazı varsa. dedupe_key beğeni
        -- başına tek bildirim üretir; geri al-yeniden beğen spam'i de engellenir.
        if exists (
          select 1 from public.push_devices d
          where d.user_id = v_story.user_id and not d.disabled
        ) then
          select pr.username into v_actor_name from public.profiles pr where pr.id = v_uid;
          select pp.language into v_lang from public.profiles_private pp where pp.user_id = v_story.user_id;

          v_title := case when v_lang = 'tr' then 'Hikâyene beğeni' else 'Story like' end;
          v_body := case
            when v_lang = 'tr' then
              '@' || coalesce(v_actor_name, 'Bir kullanıcı') || ' hikâyeni beğendi.'
            else
              '@' || coalesce(v_actor_name, 'Someone') || ' liked your story.'
          end;

          insert into public.push_queue (user_id, kind, dedupe_key, payload)
          values (
            v_story.user_id,
            'story_like',
            'story_like:' || p_story_id::text || ':' || v_uid::text,
            jsonb_build_object(
              'title', v_title,
              'body', v_body,
              'data', jsonb_build_object(
                'deep_link', '/notifications',
                'deep_link_v2', '/story/' || p_story_id::text || '?author=' || v_story.user_id::text,
                'min_version', '1.2.2',
                'type', 'story_like',
                'story_id', p_story_id::text
              )
            )
          )
          on conflict (dedupe_key) do nothing;
        end if;
      end if;
    else
      delete from public.story_likes
      where story_id = p_story_id and user_id = v_uid;
      delete from public.notifications
      where user_id = v_story.user_id
        and kind = 'story_like'
        and entity_id = p_story_id
        and actor_id = v_uid;
    end if;

    select count(*) into v_count from public.story_likes where story_id = p_story_id;
    return jsonb_build_object('like_count', v_count, 'liked_by_me', coalesce(p_like, true));
  end;
  $function$;

  CREATE OR REPLACE FUNCTION public.story_reply(p_story_id uuid, p_body text)
   RETURNS jsonb
   LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path TO 'public', 'pg_temp'
  AS $function$
  declare
    v_uid uuid := public.feed_active_user();
    v_story public.stories;
    v_reply public.story_replies;
    v_body text := nullif(btrim(coalesce(p_body, '')), '');
    v_conversation uuid;
    v_lang text;
    v_actor_name text;
    v_push_title text;
    v_push_body text;
  begin
    if v_body is null then
      raise exception 'reply_empty';
    end if;
    if char_length(v_body) > 1000 then
      raise exception 'reply_too_long';
    end if;

    select * into v_story from public.stories where id = p_story_id;
    if not found or v_story.status = 'deleted' or v_story.expires_at <= now() then
      raise exception 'story_not_found';
    end if;
    if v_story.user_id = v_uid then
      raise exception 'cannot_reply_self';
    end if;
    if v_story.status <> 'visible' or not public.story_visible_to(v_story.user_id, v_uid) then
      raise exception 'story_not_found';
    end if;

    -- Sohbeti mevcut yardımcıyla çöz; engellilik gibi nedenlerle açılamazsa
    -- yanıt yine de kaydedilir, yalnızca sohbet köprüsü boş kalır.
    begin
      v_conversation := (public.start_direct_conversation(v_story.user_id) ->> 'conversation_id')::uuid;
    exception when others then
      v_conversation := null;
    end;

    insert into public.story_replies (story_id, user_id, conversation_id, body)
    values (p_story_id, v_uid, v_conversation, left(v_body, 1000))
    on conflict (story_id, user_id)
    do update set
      body = excluded.body,
      conversation_id = coalesce(excluded.conversation_id, public.story_replies.conversation_id)
    returning * into v_reply;

    if public.notifications_enabled(v_story.user_id, 'story_reply') then
      insert into public.notifications (
        user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
      )
      select
        v_story.user_id,
        'story_reply',
        v_uid,
        'story',
        p_story_id,
        left('story_reply:' || p_story_id::text || ':' || v_uid::text, 120),
        (
          select m.thumb_url
          from public.story_media m
          where m.story_id = p_story_id
          order by m.position
          limit 1
        ),
        jsonb_build_object(
          'story_id', p_story_id,
          'author_id', v_story.user_id,
          'conversation_id', v_conversation,
          'body', left(v_body, 160)
        )
      on conflict do nothing;
    end if;

    -- Yanıt DM'ye düştüyse mesaj hattının kendi push bildirimi vardır; ikinci
    -- push spam olmaması için yalnızca köprü kurulamadığında yazılır.
    if v_conversation is null
       and public.notifications_enabled(v_story.user_id, 'story_reply')
       and exists (
         select 1 from public.push_devices d
         where d.user_id = v_story.user_id and not d.disabled
       ) then
      select pr.username into v_actor_name from public.profiles pr where pr.id = v_uid;
      select pp.language into v_lang from public.profiles_private pp where pp.user_id = v_story.user_id;

      v_push_title := case when v_lang = 'tr' then 'Hikâyene yanıt' else 'Story reply' end;
      v_push_body := case
        when v_lang = 'tr' then
          '@' || coalesce(v_actor_name, 'Bir kullanıcı') || ' hikâyene yanıt verdi: ' || left(v_body, 90)
        else
          '@' || coalesce(v_actor_name, 'Someone') || ' replied to your story: ' || left(v_body, 90)
      end;

      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_story.user_id,
        'story_reply',
        'story_reply:' || v_reply.id::text,
        jsonb_build_object(
          'title', v_push_title,
          'body', v_push_body,
          'data', jsonb_build_object(
            'deep_link', '/notifications',
            'deep_link_v2', '/story/' || p_story_id::text || '?author=' || v_story.user_id::text,
            'min_version', '1.2.2',
            'type', 'story_reply',
            'story_id', p_story_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;

    return jsonb_build_object(
      'id', v_reply.id,
      'conversation_id', v_reply.conversation_id,
      'created_at', v_reply.created_at
    );
  end;
  $function$;

  CREATE OR REPLACE FUNCTION public.live_start_notify_friends(p_live_id uuid)
   RETURNS integer
   LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path TO 'public', 'pg_temp'
  AS $function$
  declare
    v_live public.live_rooms;
    v_host uuid;
    v_host_name text;
    v_audience uuid[];
  begin
    -- Fail-closed bayrak: satir yoksa veya enabled degilse gonderim yok.
    if not exists (
      select 1
      from public.feature_controls fc
      where fc.feature_key = 'live.start_notifications'
        and fc.enabled = true
    ) then
      return 0;
    end if;

    select * into v_live
    from public.live_rooms
    where id = p_live_id
      and status = 'live';
    if v_live.id is null then
      return 0;
    end if;

    v_host := v_live.host_id;
    if v_host is null or public.account_is_hidden(v_host) then
      return 0;
    end if;

    v_host_name := left(
      coalesce(
        nullif(btrim(coalesce(public.live_display_name(v_host), '')), ''),
        'SIGO'
      ),
      60
    );

    -- Arkadaslar: kabul edilmis arkadaslik bagi iki yonlu saklanir.
    select array_agg(a.user_id) into v_audience
    from (
      select x.user_id
      from (
        select case
          when fs.requester_id = v_host then fs.addressee_id
          else fs.requester_id
        end as user_id
        from public.friendships fs
        where fs.status = 'accepted'
          and (fs.requester_id = v_host or fs.addressee_id = v_host)
      ) x
      where x.user_id <> v_host
        and not public.account_is_hidden(x.user_id)
        and not exists (
          select 1
          from public.blocks b
          where (b.blocker_id = v_host and b.blocked_id = x.user_id)
             or (b.blocker_id = x.user_id and b.blocked_id = v_host)
        )
        and public.notifications_enabled(x.user_id, 'live_start')
      order by x.user_id
      limit 500
    ) a;

    if v_audience is null or cardinality(v_audience) = 0 then
      return 0;
    end if;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    select
      a.user_id,
      'live_start',
      v_host,
      'live',
      v_live.id,
      left('live_start:' || v_live.id::text, 120),
      null,
      jsonb_build_object(
        'live_id', v_live.id,
        'host_id', v_host,
        'live_title', v_live.title,
        'host_name', v_host_name,
        'deep_link', '/live/' || v_live.id::text
      )
    from unnest(v_audience) as a(user_id)
    on conflict do nothing;

    -- Push: yalnizca etkin cihazi olan alicilara, alicinin kendi dilinde.
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    select
      a.user_id,
      'live_start',
      'live_start:' || v_live.id::text || ':' || a.user_id::text,
      jsonb_build_object(
        'title', case coalesce(ppb.language, 'en')
          when 'tr' then 'Canlı yayın başladı'
          when 'ar' then 'بدأ البث المباشر'
          when 'de' then 'Live-Übertragung gestartet'
          when 'es' then 'Transmisión en vivo iniciada'
          when 'fa' then 'پخش زنده شروع شد'
          when 'fil' then 'Nagsimula ang live stream'
          when 'fr' then 'Diffusion en direct commencée'
          when 'hi' then 'लाइव प्रसारण शुरू हुआ'
          when 'id' then 'Siaran langsung dimulai'
          when 'ja' then 'ライブ配信が始まりました'
          when 'ko' then '라이브 방송이 시작되었습니다'
          when 'ms' then 'Siaran langsung bermula'
          when 'pt' then 'Transmissão ao vivo iniciada'
          when 'ru' then 'Прямой эфир начался'
          when 'th' then 'เริ่มไลฟ์สดแล้ว'
          when 'zh' then '直播开始了'
          else 'Live stream started'
        end,
        'body', case coalesce(ppb.language, 'en')
          when 'tr' then v_host_name || ' canlı yayın açtı. Hemen izle!'
          when 'ar' then v_host_name || ' يبث الآن. شاهد الآن!'
          when 'de' then v_host_name || ' ist jetzt live. Schau jetzt zu!'
          when 'es' then v_host_name || ' está en vivo ahora. ¡Mira ya!'
          when 'fa' then v_host_name || ' اکنون زنده است. همین حالا تماشا کن!'
          when 'fil' then 'Live na si ' || v_host_name || '. Manood na!'
          when 'fr' then v_host_name || ' est en direct. Regarde maintenant !'
          when 'hi' then v_host_name || ' अभी लाइव है। अभी देखें!'
          when 'id' then v_host_name || ' sedang live sekarang. Tonton sekarang!'
          when 'ja' then v_host_name || 'さんがライブ中です。今すぐ見る！'
          when 'ko' then v_host_name || '님이 지금 라이브 중입니다. 지금 시청하세요!'
          when 'ms' then v_host_name || ' sedang live sekarang. Tonton sekarang!'
          when 'pt' then v_host_name || ' está ao vivo agora. Assista agora!'
          when 'ru' then v_host_name || ' сейчас в эфире. Смотри сейчас!'
          when 'th' then v_host_name || ' กำลังไลฟ์สดอยู่ ดูเลย!'
          when 'zh' then v_host_name || ' 正在直播，立即观看！'
          else v_host_name || ' is live now. Watch now!'
        end,
        'data', jsonb_build_object(
          'deep_link', '/notifications',
          'deep_link_v2', '/live/' || v_live.id::text,
          'min_version', '1.2.2',
          'type', 'live_start',
          'live_id', v_live.id::text,
          'host_id', v_host::text
        )
      )
    from unnest(v_audience) as a(user_id)
    join public.profiles_private ppb on ppb.user_id = a.user_id
    where exists (
      select 1
      from public.push_devices d
      where d.user_id = a.user_id
        and not d.disabled
    )
    on conflict (dedupe_key) do nothing;

    return cardinality(v_audience);
  end;
  $function$;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230880000', 'old_ios_push_safe_deeplink')
on conflict (version) do nothing;

commit;
