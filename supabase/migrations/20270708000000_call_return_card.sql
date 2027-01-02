-- Kadın yayıncıların uygulamaya döndüğünde gördüğü "Seni arayanlar" kartı.
--
-- Yalnızca son 7 gün içinde kendisini arayıp ulaşamayan (cevapsız kalan)
-- kullanıcıları; kaç kez ve en son ne zaman aradıklarıyla listeler. Yayıncı
-- seçtiği kişilere "Beni aradın, yeni geldim, istersen ara" bildirimi gönderir;
-- bildirimde doğrudan arama başlatan "Ara" eylemi bulunur.
--
-- Kart kullanıcıyı bunaltmaz:
--   - her dönüşte bir kez gösterilir (last_shown_at ile işaretlenir),
--   - Ayarlar'dan kalıcı olarak gizlenebilir (call_return_card_state.hidden),
--   - yönetici `calls.return_card` özellik anahtarıyla tamamen kapatabilir,
--   - zaten aranmış (başarılı çağrı) veya bildirim gönderilmiş kişiler listelenmez.
--
-- Not: `notifications_enqueue_push` tetikleyicisi yalnızca belirli türler için
-- push kuyruğa alır; `call_return` push'u bu RPC içinde açıkça yazılır.
begin;

create table if not exists public.call_return_card_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  hidden boolean not null default false,
  last_shown_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.call_return_card_state enable row level security;
revoke all on table public.call_return_card_state from public, anon, authenticated;
grant all on table public.call_return_card_state to service_role;

-- Yalnızca aktif ve kadın (kadın / trans kadın) yayıncı hesapları kartı görür.
create or replace function public.call_return_card_eligible(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_user_id is not null and exists (
    select 1
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where p.id = p_user_id
      and pp.status = 'active'
      and public.discovery_gender(p.gender) = 'female'
  );
$$;

alter function public.call_return_card_eligible(uuid) owner to postgres;
revoke all on function public.call_return_card_eligible(uuid) from public, anon, authenticated;

-- Ayarlar ekranındaki anahtar ve kartın gösterilip gösterilmeyeceği.
create or replace function public.get_call_return_card_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_enabled boolean;
  v_eligible boolean;
  v_hidden boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_enabled := public.feature_enabled('calls.return_card');
  v_eligible := public.call_return_card_eligible(v_uid);

  if v_enabled and v_eligible then
    select s.hidden into v_hidden
    from public.call_return_card_state s
    where s.user_id = v_uid;
    v_hidden := coalesce(v_hidden, false);
  end if;

  return jsonb_build_object(
    'feature_enabled', v_enabled,
    'eligible', v_eligible,
    'available', v_enabled and v_eligible,
    'hidden', coalesce(v_hidden, false)
  );
end;
$$;

alter function public.get_call_return_card_settings() owner to postgres;
revoke all on function public.get_call_return_card_settings() from public, anon;
grant execute on function public.get_call_return_card_settings() to authenticated;

-- Uygulamaya dönüşte gösterilecek kart verisi. Son gösterimden (veya son 7
-- günden) bu yana gelen cevapsız aramaları arayan kişi başına toplar.
create or replace function public.get_call_return_card()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_enabled boolean;
  v_eligible boolean;
  v_hidden boolean := false;
  v_last_shown_at timestamptz;
  v_since timestamptz;
  v_as_of timestamptz := now();
  v_callers jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.assert_account_active(v_uid);

  v_enabled := public.feature_enabled('calls.return_card');
  v_eligible := public.call_return_card_eligible(v_uid);

  if not v_enabled or not v_eligible then
    return jsonb_build_object(
      'feature_enabled', v_enabled,
      'eligible', v_eligible,
      'hidden', false,
      'as_of', v_as_of,
      'callers', '[]'::jsonb
    );
  end if;

  select s.hidden, s.last_shown_at
  into v_hidden, v_last_shown_at
  from public.call_return_card_state s
  where s.user_id = v_uid;
  v_hidden := coalesce(v_hidden, false);

  if v_hidden then
    return jsonb_build_object(
      'feature_enabled', true,
      'eligible', true,
      'hidden', true,
      'as_of', v_as_of,
      'callers', '[]'::jsonb
    );
  end if;

  v_since := greatest(
    coalesce(v_last_shown_at, '-infinity'::timestamptz),
    v_as_of - interval '7 days'
  );

  with missed as (
    select c.id, c.caller_id, c.created_at
    from public.calls c
    join public.profiles p on p.id = c.caller_id
    join public.profiles_private pp on pp.user_id = p.id
    where c.callee_id = v_uid
      and c.caller_id <> v_uid
      and (
        c.status in ('timeout', 'cancelled')
        or (c.status = 'rejected' and c.end_reason = 'unavailable')
      )
      and c.created_at > v_since
      and c.created_at <= v_as_of
      and pp.status = 'active'
      and not public.account_is_hidden(c.caller_id)
      and not public.feed_blocked(v_uid, c.caller_id)
      and not exists (
        select 1
        from public.user_contact_restrictions r
        where (r.restricter_id = v_uid and r.restricted_id = c.caller_id)
           or (r.restricter_id = c.caller_id and r.restricted_id = v_uid)
      )
      and not exists (
        select 1
        from public.call_history_hidden h
        where h.user_id = v_uid and h.call_id = c.id
      )
  ),
  latest as (
    select m.caller_id, max(m.created_at) as last_missed_at
    from missed m
    group by m.caller_id
  ),
  eligible_callers as (
    select l.caller_id, l.last_missed_at
    from latest l
    -- Son cevapsız aramadan sonra başarılı (yanıtlanmış) bir görüşme olduysa
    -- kullanıcı zaten ona dönmüş demektir; kart/ bildirim tekrar gösterilmez.
    where not exists (
      select 1
      from public.calls connected
      where connected.caller_id = l.caller_id
        and connected.callee_id = v_uid
        and connected.answered_at is not null
        and connected.created_at > l.last_missed_at
    )
    and not exists (
      select 1
      from public.notifications n
      where n.user_id = l.caller_id
        and n.actor_id = v_uid
        and n.kind = 'call_return'
        and n.created_at > l.last_missed_at
    )
  ),
  grouped as (
    select
      p.id as user_id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      count(m.id)::int as call_count,
      min(m.created_at) as first_call_at,
      max(m.created_at) as last_call_at
    from missed m
    join eligible_callers e on e.caller_id = m.caller_id
    join public.profiles p on p.id = m.caller_id
    group by p.id, p.username, p.first_name, p.last_name, p.avatar_url
    order by max(m.created_at) desc
    limit 20
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', g.user_id,
    'username', g.username,
    'first_name', g.first_name,
    'last_name', g.last_name,
    'avatar_url', g.avatar_url,
    'call_count', g.call_count,
    'first_call_at', g.first_call_at,
    'last_call_at', g.last_call_at
  ) order by g.last_call_at desc), '[]'::jsonb)
  into v_callers
  from grouped g;

  return jsonb_build_object(
    'feature_enabled', true,
    'eligible', true,
    'hidden', false,
    'as_of', v_as_of,
    'callers', v_callers
  );
end;
$$;

alter function public.get_call_return_card() owner to postgres;
revoke all on function public.get_call_return_card() from public, anon;
grant execute on function public.get_call_return_card() to authenticated;

-- Kart gösterildi olarak işaretlenir. İstemci kartı çizdiği andaki `as_of`
-- değerini gönderir; böylece istek gecikse bile sonradan gelen cevapsız arama
-- kaybolmaz. Aynı anda daha eski bir işaretleme daha yenisini geri almaz.
create or replace function public.ack_call_return_card(p_as_of timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_at timestamptz := least(coalesce(p_as_of, now()), now());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.assert_account_active(v_uid);

  insert into public.call_return_card_state (user_id, last_shown_at, updated_at)
  values (v_uid, v_at, now())
  on conflict (user_id) do update
    set last_shown_at = greatest(
          coalesce(public.call_return_card_state.last_shown_at, '-infinity'::timestamptz),
          excluded.last_shown_at
        ),
        updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

alter function public.ack_call_return_card(timestamptz) owner to postgres;
revoke all on function public.ack_call_return_card(timestamptz) from public, anon;
grant execute on function public.ack_call_return_card(timestamptz) to authenticated;

-- Kullanıcının Ayarlar'daki "Seni arayanlar kartı" tercihi. Gizleme veya
-- yeniden açma anında son gösterim zamanı ilerletilir ki eski aramalar birikip
-- kart yeniden açıldığında yığılmasın.
create or replace function public.set_call_return_card_hidden(p_hidden boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.assert_account_active(v_uid);

  if p_hidden is null then
    raise exception 'invalid_hidden' using errcode = '22023';
  end if;
  if not public.feature_enabled('calls.return_card')
     or not public.call_return_card_eligible(v_uid) then
    raise exception 'not_eligible' using errcode = '42501';
  end if;

  insert into public.call_return_card_state (user_id, hidden, last_shown_at, updated_at)
  values (v_uid, p_hidden, now(), now())
  on conflict (user_id) do update
    set hidden = excluded.hidden,
        last_shown_at = now(),
        updated_at = now();

  return public.get_call_return_card_settings();
end;
$$;

alter function public.set_call_return_card_hidden(boolean) owner to postgres;
revoke all on function public.set_call_return_card_hidden(boolean) from public, anon;
grant execute on function public.set_call_return_card_hidden(boolean) to authenticated;

-- Bildirim türüne `call_return` eklenir. Mevcut tür listesi korunur.
alter table public.notifications
  drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (
    kind in (
      'like', 'comment', 'friend_request', 'friend_accept', 'message',
      'missed_call', 'task', 'finance', 'system', 'profile_view', 'gift',
      'private_photo_sale', 'story_like', 'story_reply', 'new_story',
      'reservation', 'auto_match', 'live_start', 'call_return'
    )
  );

-- `call_return` bildirimi arama tercihine (`calls`) bağlanır; canlı tanımın
-- diğer tüm eşlemeleri birebir korunur.
create or replace function public.notifications_enabled(p_uid uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select case p_kind
      when 'like' then likes
      when 'comment' then comments
      when 'friend_request' then friend_requests
      when 'friend_accept' then friend_requests
      when 'message' then messages
      when 'missed_call' then calls
      when 'incoming_call' then calls
      when 'call_return' then calls
      when 'reservation' then reservations
      when 'profile_view' then profile_views
      when 'task' then tasks
      when 'finance' then finance
      when 'private_photo_sale' then private_photo_sales
      when 'gift' then gifts
      when 'weekly_wealth' then weekly_wealth
      when 'story_like' then stories
      when 'story_reply' then stories
      when 'new_story' then stories
      when 'live_start' then live_starts
      when 'auto_match' then auto_match
      when 'referral' then referral
      when 'publisher' then publisher
      when 'agency' then agency
      when 'reengagement' then reengagement
      when 'account_notice' then account_notices
      when 'admin_warning' then admin_warnings
      when 'admin_alert' then admin_alerts
      when 'official_message' then admin_alerts
      when 'announcement' then announcements
      when 'broadcast' then announcements
      when 'system' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$$;

alter function public.notifications_enabled(uuid, text) owner to postgres;
revoke all on function public.notifications_enabled(uuid, text) from public, anon;

-- Seçilen arayanlara geri dönüş bildirimi gönderir. Her arayan için:
--   - son 7 gün içinde cevapsız araması olmalı, sonrasında başarılı görüşme
--     veya daha önce gönderilmiş call_return bildirimi bulunmamalı,
--   - engel / kısıtlama / gizli hesap kontrolleri geçilmeli,
--   - bildirim tercihi kapalıysa bildirim yazılmaz (atlanır).
-- Bildirim kaydı her zaman yazılır; cihaz varsa push kuyruğuna da eklenir.
create or replace function public.send_call_return_notifications(p_caller_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ids uuid[];
  v_target uuid;
  v_lang text;
  v_actor_username text;
  v_actor_avatar text;
  v_notification_id uuid;
  v_latest_call_id uuid;
  v_latest_missed_at timestamptz;
  v_call_count integer;
  v_is_tr boolean;
  v_sent integer := 0;
  v_skipped integer := 0;
  v_title text;
  v_body text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.assert_account_active(v_uid);

  if not public.feature_enabled('calls.return_card')
     or not public.call_return_card_eligible(v_uid) then
    raise exception 'not_eligible' using errcode = '42501';
  end if;

  if p_caller_ids is null or cardinality(p_caller_ids) = 0 then
    raise exception 'invalid_recipients' using errcode = '22023';
  end if;

  -- Aynı yayıncı için eşzamanlı iki gönderim mükerrer bildirim üretmesin.
  perform pg_advisory_xact_lock(
    hashtextextended('sigo:call_return:' || v_uid::text, 29)
  );

  select array_agg(x.caller_id)
  into v_ids
  from (
    select distinct u.caller_id
    from unnest(p_caller_ids) as u(caller_id)
    where u.caller_id is not null
    limit 50
  ) x;

  if coalesce(cardinality(v_ids), 0) = 0 then
    return jsonb_build_object('sent', 0, 'skipped', 0);
  end if;

  select p.username, p.avatar_url
  into v_actor_username, v_actor_avatar
  from public.profiles p
  where p.id = v_uid;

  foreach v_target in array v_ids loop
    if v_target = v_uid then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    -- Alıcı hâlâ aktif, görünür ve iki yönlü engel/kısıtlama yok mu?
    select lower(coalesce(pp.language, 'en'))
    into v_lang
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where p.id = v_target
      and pp.status = 'active'
      and not public.account_is_hidden(v_target)
      and not public.feed_blocked(v_uid, v_target)
      and not exists (
        select 1
        from public.user_contact_restrictions r
        where (r.restricter_id = v_uid and r.restricted_id = v_target)
           or (r.restricter_id = v_target and r.restricted_id = v_uid)
      );

    if not found then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    -- Son 7 günün cevapsız aramaları (en yenisi ve sayısı).
    select
      (array_agg(c.id order by c.created_at desc))[1],
      max(c.created_at),
      count(*)::int
    into v_latest_call_id, v_latest_missed_at, v_call_count
    from public.calls c
    where c.callee_id = v_uid
      and c.caller_id = v_target
      and (
        c.status in ('timeout', 'cancelled')
        or (c.status = 'rejected' and c.end_reason = 'unavailable')
      )
      and c.created_at > now() - interval '7 days'
      and c.created_at <= now()
      and not exists (
        select 1
        from public.call_history_hidden h
        where h.user_id = v_uid and h.call_id = c.id
      );

    if v_latest_call_id is null then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    -- Son cevapsız aramadan sonra başarılı görüşme yapıldıysa tekrar bildirim
    -- gönderilmez (kullanıcı zaten arayan kişiyle görüşmüş).
    if exists (
      select 1
      from public.calls connected
      where connected.caller_id = v_target
        and connected.callee_id = v_uid
        and connected.answered_at is not null
        and connected.created_at > v_latest_missed_at
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    -- Aynı cevapsız arama için daha önce geri dönüş bildirimi gönderildi mi?
    if exists (
      select 1
      from public.notifications n
      where n.user_id = v_target
        and n.actor_id = v_uid
        and n.kind = 'call_return'
        and n.created_at > v_latest_missed_at
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    -- Kullanıcı arama bildirimlerini kapatmışsa sessizce atla.
    if not public.notifications_enabled(v_target, 'call_return') then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    v_is_tr := v_lang like 'tr%';
    v_title := case when v_is_tr then 'Geri döndü' else 'Back online' end;
    v_body := case
      when v_is_tr then 'Beni aradın, yeni geldim. İstersen ara.'
      else 'You called me — I just got back. Call me if you want.'
    end;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      v_target,
      'call_return',
      v_uid,
      'call',
      v_latest_call_id,
      jsonb_build_object(
        'call_id', v_latest_call_id,
        'missed_call_id', v_latest_call_id,
        'callee_id', v_uid,
        'target_user_id', v_uid,
        'source', 'return_card',
        'deep_link', '/calls',
        'type', 'call_return',
        'missed_call_count', v_call_count,
        'title', v_title,
        'body', v_body
      )
    )
    returning id into v_notification_id;

    -- Push: tetikleyici bu türü kuyruğa almadığı için açıkça eklenir.
    if exists (
      select 1
      from public.push_devices d
      where d.user_id = v_target and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_target,
        'call_return',
        'call_return:' || v_uid::text || ':' || v_target::text || ':' || v_latest_call_id::text,
        jsonb_build_object(
          'title', '@' || coalesce(nullif(v_actor_username, ''), 'Sigo'),
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', '/notification/' || v_notification_id::text,
            'type', 'call_return',
            'collapse_key', 'call_return:' || v_uid::text,
            'callee_id', v_uid::text,
            'target_user_id', v_uid::text,
            'actor_id', v_uid::text,
            'actor_name', coalesce(v_actor_username, ''),
            'actor_avatar', coalesce(v_actor_avatar, ''),
            'missed_call_id', v_latest_call_id::text,
            'missed_call_count', v_call_count::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;

    v_sent := v_sent + 1;
  end loop;

  -- Gönderim yapıldıysa kart bir sonraki dönüşte aynı kişileri tekrar göstermez.
  if v_sent > 0 then
    insert into public.call_return_card_state (user_id, last_shown_at, updated_at)
    values (v_uid, now(), now())
    on conflict (user_id) do update
      set last_shown_at = greatest(
            coalesce(public.call_return_card_state.last_shown_at, '-infinity'::timestamptz),
            now()
          ),
          updated_at = now();
  end if;

  return jsonb_build_object('sent', v_sent, 'skipped', v_skipped);
end;
$$;

alter function public.send_call_return_notifications(uuid[]) owner to postgres;
revoke all on function public.send_call_return_notifications(uuid[]) from public, anon;
grant execute on function public.send_call_return_notifications(uuid[]) to authenticated;

create index if not exists calls_callee_return_card_idx
  on public.calls (callee_id, created_at desc)
  where status in ('timeout', 'cancelled', 'rejected');

create index if not exists notifications_call_return_actor_idx
  on public.notifications (actor_id, user_id, created_at desc)
  where kind = 'call_return';

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270708000000', 'call_return_card')
on conflict (version) do nothing;

commit;
