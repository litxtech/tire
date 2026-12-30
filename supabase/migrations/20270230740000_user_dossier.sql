-- ---------------------------------------------------------------------------
-- Destek sohbeti "Kullanıcı dosyası": mesaj atan kullanıcının tüm bilgilerini
-- tek RPC ile yönetim paneline döndürür.
--
-- * Temel künye, cüzdan, VIP, seviye ve sayaçlar mevcut admin_support_peer
--   fonksiyonundan aynen alınır (yetki kontrolü dahil).
-- * Cihaz/platform: user_client_info.
-- * Aktivite (activity.view): son oturumlar, son tıklanan sekmeler/sayfalar,
--   son aksiyonlar, son oturumun olay akışı ve tahmini çökme belirtisi
--   (kapanış kaydı olmadan kesilen oturumlar + başarısız işlem aksiyonları).
-- * Şikayetler (reports.view): kullanıcının ettiği ve hakkında yapılan
--   şikayetler, şikayet edilen içerik türü ve özeti.
-- * Ekran görüntüsü denemeleri (activity.view).
-- ---------------------------------------------------------------------------

begin;

create or replace function public.admin_user_dossier(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_peer jsonb;
  v_can_activity boolean := public.admin_has_permission('activity.view');
  v_can_reports boolean := public.admin_has_permission('reports.view');
  v_client jsonb;
  v_sessions jsonb;
  v_pages jsonb;
  v_actions jsonb;
  v_failures jsonb;
  v_events jsonb;
  v_crash jsonb;
  v_reported jsonb;
  v_filed jsonb;
  v_against jsonb;
  v_screenshots jsonb;
  v_latest_session uuid;
  v_failure_pattern text := '(fail|error|unavailable|missing|denied|stalled|timeout)';
begin
  if p_user_id is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  -- Temel künye + yetki kontrolü (support.view veya official_messages.view).
  v_peer := public.admin_support_peer(p_user_id);
  if v_peer is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'platform', c.platform,
    'os_name', c.os_name,
    'os_version', c.os_version,
    'device_model', c.device_model,
    'app_version', c.app_version,
    'browser', c.browser,
    'first_seen_at', c.first_seen_at,
    'last_seen_at', c.last_seen_at
  )
  into v_client
  from public.user_client_info c
  where c.user_id = p_user_id;

  if v_can_activity then
    select s.id into v_latest_session
    from public.visitor_sessions s
    where s.user_id = p_user_id
    order by s.started_at desc
    limit 1;

    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id,
      'source', t.source,
      'platform', t.platform,
      'os_name', t.os_name,
      'os_version', t.os_version,
      'device_model', t.device_model,
      'app_version', t.app_version,
      'browser', t.browser,
      'entry_page', t.entry_page,
      'current_page', t.current_page,
      'country', t.country,
      'city', t.city,
      'started_at', t.started_at,
      'last_seen_at', t.last_seen_at,
      'ended_at', t.ended_at,
      'is_active', (t.ended_at is null and t.last_seen_at >= now() - interval '2 minutes'),
      'abrupt', (t.ended_at is null and t.last_seen_at < now() - interval '3 minutes')
    ) order by t.started_at desc), '[]'::jsonb)
    into v_sessions
    from (
      select * from public.visitor_sessions
      where user_id = p_user_id
      order by started_at desc
      limit 10
    ) t;

    select coalesce(jsonb_agg(jsonb_build_object(
      'name', v.name,
      'page', v.page,
      'source', v.source,
      'created_at', v.created_at,
      'duration_ms', v.duration_ms
    ) order by v.created_at desc), '[]'::jsonb)
    into v_pages
    from (
      select
        e.name, e.page, e.source, e.created_at,
        (
          select e2.duration_ms
          from public.visitor_events e2
          where e2.session_id = e.session_id
            and e2.type = 'page_leave'
            and e2.page = e.page
            and e2.created_at >= e.created_at
          order by e2.created_at asc
          limit 1
        ) as duration_ms
      from public.visitor_events e
      where e.user_id = p_user_id and e.type = 'page_view'
      order by e.created_at desc
      limit 20
    ) v;

    select coalesce(jsonb_agg(jsonb_build_object(
      'name', a.name,
      'page', a.page,
      'source', a.source,
      'metadata', a.metadata,
      'created_at', a.created_at
    ) order by a.created_at desc), '[]'::jsonb)
    into v_actions
    from (
      select e.name, e.page, e.source, e.metadata, e.created_at
      from public.visitor_events e
      where e.user_id = p_user_id and e.type = 'action'
      order by e.created_at desc
      limit 30
    ) a;

    select coalesce(jsonb_agg(jsonb_build_object(
      'name', f.name,
      'page', f.page,
      'metadata', f.metadata,
      'created_at', f.created_at
    ) order by f.created_at desc), '[]'::jsonb)
    into v_failures
    from (
      select e.name, e.page, e.metadata, e.created_at
      from public.visitor_events e
      where e.user_id = p_user_id
        and e.type = 'action'
        and e.created_at >= now() - interval '30 days'
        and e.name ~* v_failure_pattern
      order by e.created_at desc
      limit 15
    ) f;

    select coalesce(jsonb_agg(jsonb_build_object(
      'id', ev.id,
      'type', ev.type,
      'name', ev.name,
      'page', ev.page,
      'duration_ms', ev.duration_ms,
      'metadata', ev.metadata,
      'created_at', ev.created_at
    ) order by ev.created_at asc, ev.id asc), '[]'::jsonb)
    into v_events
    from (
      select e.id, e.type, e.name, e.page, e.duration_ms, e.metadata, e.created_at
      from public.visitor_events e
      where e.session_id = v_latest_session
      order by e.created_at desc, e.id desc
      limit 80
    ) ev;

    v_crash := jsonb_build_object(
      -- Çökme/kesinti kaydı uygulamada tutulmadığı için şüphe yalnızca
      -- son 24 saatteki başarısız/hata işlemlerine dayanır; kesilen oturum
      -- sayısı bağlam olarak ayrıca döner.
      'suspected', exists (
        select 1 from public.visitor_events e
        where e.user_id = p_user_id
          and e.type = 'action'
          and e.created_at >= now() - interval '24 hours'
          and e.name ~* v_failure_pattern
      ),
      'abrupt_sessions_24h', (
        select count(*) from public.visitor_sessions s
        where s.user_id = p_user_id
          and s.ended_at is null
          and s.last_seen_at < now() - interval '3 minutes'
          and s.last_seen_at >= now() - interval '24 hours'
      ),
      'abrupt_sessions_total', (
        select count(*) from public.visitor_sessions s
        where s.user_id = p_user_id
          and s.ended_at is null
          and s.last_seen_at < now() - interval '3 minutes'
      ),
      'failure_actions_24h', (
        select count(*) from public.visitor_events e
        where e.user_id = p_user_id
          and e.type = 'action'
          and e.created_at >= now() - interval '24 hours'
          and e.name ~* v_failure_pattern
      ),
      'open_sessions', (
        select count(*) from public.visitor_sessions s
        where s.user_id = p_user_id and s.ended_at is null
      ),
      'last_abrupt_at', (
        select max(s.last_seen_at) from public.visitor_sessions s
        where s.user_id = p_user_id
          and s.ended_at is null
          and s.last_seen_at < now() - interval '3 minutes'
      ),
      'last_failure_action', (
        select jsonb_build_object(
          'name', e.name,
          'page', e.page,
          'metadata', e.metadata,
          'created_at', e.created_at
        )
        from public.visitor_events e
        where e.user_id = p_user_id
          and e.type = 'action'
          and e.name ~* v_failure_pattern
        order by e.created_at desc
        limit 1
      )
    );

    select coalesce(jsonb_agg(jsonb_build_object(
      'surface', sa.surface,
      'platform', sa.platform,
      'protection_state', sa.protection_state,
      'live_call', sa.live_call,
      'target_username', sa.target_username,
      'app_version', sa.app_version,
      'created_at', sa.created_at
    ) order by sa.created_at desc), '[]'::jsonb)
    into v_screenshots
    from (
      select * from public.screenshot_attempts
      where user_id = p_user_id
      order by created_at desc
      limit 10
    ) sa;
  end if;

  if v_can_reports then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'reason', r.reason::text,
      'details', r.details,
      'status', r.status::text,
      'priority', r.priority,
      'created_at', r.created_at,
      'counterpart_user_id', rp.id,
      'counterpart_username', rp.username,
      'content_type', r.content_type,
      'content_id', r.content_id,
      'content_preview', case
        when r.content_type = 'feed_post' then coalesce((
          select left(coalesce(fp.caption, ''), 200)
          from public.feed_posts fp where fp.id = r.content_id
        ), 'Gönderi bulunamadı')
        when r.content_type = 'feed_comment' then coalesce((
          select left(coalesce(fc.body, ''), 200)
          from public.feed_comments fc where fc.id = r.content_id
        ), 'Yorum bulunamadı')
        when r.content_type = 'private_photo' then coalesce((
          select coalesce(nullif(left(coalesce(ph.caption, ''), 200), ''), 'Özel fotoğraf')
          from public.private_photos ph where ph.id = r.content_id
        ), 'Özel fotoğraf')
        when r.content_type = 'story' then coalesce((
          select coalesce(nullif(left(coalesce(st.caption, ''), 200), ''), 'Story')
          from public.stories st where st.id = r.content_id
        ), 'Story')
        when r.content_type = 'room_message' then coalesce((
          select left(coalesce(m.body, ''), 200)
          from public.messages m where m.id = r.content_id
        ), 'Oda mesajı')
        else null
      end,
      'resolution', r.resolution,
      'resolved_at', r.resolved_at
    ) order by r.created_at desc), '[]'::jsonb)
    into v_filed
    from (
      select * from public.reports
      where reporter_id = p_user_id
      order by created_at desc
      limit 20
    ) r
    join public.profiles rp on rp.id = r.reported_user_id;

    select coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id,
      'reason', r.reason::text,
      'details', r.details,
      'status', r.status::text,
      'priority', r.priority,
      'created_at', r.created_at,
      'counterpart_user_id', rp.id,
      'counterpart_username', rp.username,
      'content_type', r.content_type,
      'content_id', r.content_id,
      'content_preview', case
        when r.content_type = 'feed_post' then coalesce((
          select left(coalesce(fp.caption, ''), 200)
          from public.feed_posts fp where fp.id = r.content_id
        ), 'Gönderi bulunamadı')
        when r.content_type = 'feed_comment' then coalesce((
          select left(coalesce(fc.body, ''), 200)
          from public.feed_comments fc where fc.id = r.content_id
        ), 'Yorum bulunamadı')
        when r.content_type = 'private_photo' then coalesce((
          select coalesce(nullif(left(coalesce(ph.caption, ''), 200), ''), 'Özel fotoğraf')
          from public.private_photos ph where ph.id = r.content_id
        ), 'Özel fotoğraf')
        when r.content_type = 'story' then coalesce((
          select coalesce(nullif(left(coalesce(st.caption, ''), 200), ''), 'Story')
          from public.stories st where st.id = r.content_id
        ), 'Story')
        when r.content_type = 'room_message' then coalesce((
          select left(coalesce(m.body, ''), 200)
          from public.messages m where m.id = r.content_id
        ), 'Oda mesajı')
        else null
      end,
      'resolution', r.resolution,
      'resolved_at', r.resolved_at
    ) order by r.created_at desc), '[]'::jsonb)
    into v_against
    from (
      select * from public.reports
      where reported_user_id = p_user_id
      order by created_at desc
      limit 20
    ) r
    join public.profiles rp on rp.id = r.reporter_id;

    v_reported := jsonb_build_object('filed', v_filed, 'against', v_against);
  end if;

  return v_peer || jsonb_build_object(
    'permissions', jsonb_build_object(
      'activity', v_can_activity,
      'reports', v_can_reports,
      'email', public.admin_has_permission('users.email.view')
    ),
    'client', v_client,
    'activity', case when v_can_activity then jsonb_build_object(
      'sessions', v_sessions,
      'pages', v_pages,
      'actions', v_actions,
      'failures', v_failures,
      'latest_session_id', v_latest_session,
      'latest_events', v_events,
      'crash', v_crash
    ) else null end,
    'reports', v_reported,
    'screenshots', case when v_can_activity then v_screenshots else null end
  );
end;
$$;

comment on function public.admin_user_dossier(uuid) is
  'Destek sohbetindeki kullanıcı dosyası: künye, cihaz, aktivite, çökme belirtisi, şikayetler';

revoke all on function public.admin_user_dossier(uuid) from public, anon;
grant execute on function public.admin_user_dossier(uuid) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230740000', 'user_dossier')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
