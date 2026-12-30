-- =============================================================================
-- 20270230510000_auto_match_rooms.sql
--
-- DeepSeek destekli otomatik sohbet odası eşleştirmesi.
--
-- Amaç
--   En aktif kadın ve erkek kullanıcılar arasından birbirine en uygun çifti
--   seçip ikisi için doğrudan (DM) bir sohbet odası açmak; odaya
--   "En uygun çiftsiniz, tanışın, birbirinizle görüşün" açılışını sistem
--   mesajı olarak bırakmak ve iki tarafa da bildirim + push göndermek.
--
-- Akış
--   1) Worker zamanlanmış görevi `auto_match_start_run` RPC'sini çağırır.
--      Fonksiyon ayarları kilitler, aralık/günlük limit kontrollerini yapar,
--      en aktif uygun aday havuzunu (erkek/kadın) aktivite puanıyla döndürür.
--   2) Worker adayları DeepSeek'e verir; model en uygun çiftleri, kısa
--      gerekçeyi ve iki dilli açılış metnini üretir. Model yoksa/başarısızsa
--      Worker yerel uyumluluk puanıyla yedek çiftleri seçer.
--   3) Her çift için `auto_match_commit_pair` çağrılır. Fonksiyon uygunluğu
--      yeniden doğrular, DM'yi açar, sistem mesajını yazar, iki tarafa
--      `auto_match` bildirimi ve push kuyruğu satırı ekler.
--
-- Uygunluk ("en aktif olanlar")
--   - Aktif hesap, keşfedilebilir, 18+, kimlik doğrulaması engellenmemiş
--   - Ajans / yönetici / resmî hesap değil
--   - İkili cinsiyet kuralı: biri erkek, biri kadın (discovery_gender)
--   - Son `active_window_hours` içinde görülmüş (varsayılan 72 saat)
--   - Son `user_cooldown_hours` içinde otomatik eşleşmeye girmemiş
--   - Aralarında engel veya mevcut sohbet yok
--
-- Ayarlar `auto_match_settings` tek satırındadır; `enabled = false` yapmak
-- özelliği anında durdurur. Tablolar yalnız service_role/definer erişimine
-- açıktır (RLS açık, istemci ilkesi yok, authenticated yetkisi yok).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1) Tablolar
-- -----------------------------------------------------------------------------
create table if not exists public.auto_match_settings (
  id boolean primary key default true,
  enabled boolean not null default true,
  interval_minutes integer not null default 120
    check (interval_minutes between 15 and 10080),
  pairs_per_run integer not null default 2
    check (pairs_per_run between 1 and 5),
  pool_size integer not null default 20
    check (pool_size between 2 and 60),
  active_window_hours integer not null default 72
    check (active_window_hours between 1 and 720),
  user_cooldown_hours integer not null default 48
    check (user_cooldown_hours between 1 and 720),
  pair_cooldown_days integer not null default 90
    check (pair_cooldown_days between 1 and 3650),
  max_rooms_per_day integer not null default 12
    check (max_rooms_per_day between 1 and 200),
  last_run_at timestamp with time zone,
  updated_at timestamp with time zone not null default now(),
  constraint auto_match_settings_singleton check (id)
);

insert into public.auto_match_settings (id)
values (true)
on conflict (id) do nothing;

create table if not exists public.auto_match_pairs (
  id uuid primary key default gen_random_uuid(),
  man_id uuid not null references auth.users(id) on delete cascade,
  woman_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  score numeric(6, 2),
  reason text,
  opening text,
  source text not null default 'ai' check (source in ('ai', 'fallback')),
  created_at timestamp with time zone not null default now(),
  constraint auto_match_pairs_distinct check (man_id <> woman_id)
);

create index if not exists auto_match_pairs_man_idx
  on public.auto_match_pairs (man_id, created_at desc);
create index if not exists auto_match_pairs_woman_idx
  on public.auto_match_pairs (woman_id, created_at desc);
create index if not exists auto_match_pairs_created_idx
  on public.auto_match_pairs (created_at desc);

alter table public.auto_match_settings enable row level security;
alter table public.auto_match_pairs enable row level security;

revoke all on table public.auto_match_settings from public, anon, authenticated;
revoke all on table public.auto_match_pairs from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2) Bildirim türü: auto_match
--    Canlı tanım (16 tür) korunarak yeni tür eklenir; push kuyruğu bu RPC
--    içinde ayrıca yazıldığı için notifications_enqueue_push değişmez.
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (
    kind = any (array[
      'like', 'comment', 'friend_request', 'friend_accept', 'message',
      'missed_call', 'task', 'finance', 'system', 'profile_view', 'gift',
      'private_photo_sale', 'story_like', 'story_reply', 'new_story',
      'reservation', 'auto_match'
    ]::text[])
  );

-- -----------------------------------------------------------------------------
-- 3) Yardımcı: tek kullanıcı otomatik eşleşmeye uygun mu?
-- -----------------------------------------------------------------------------
create or replace function public.auto_match_profile_ok(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_uid is not null and exists (
    select 1
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    where p.id = p_uid
      and pp.status = 'active'
      and p.discoverable
      and pp.role::text not in ('admin', 'superadmin', 'agency')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and not exists (
        select 1 from public.official_accounts oa where oa.user_id = p.id
      )
      and pp.birth_date is not null
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and public.discovery_gender(p.gender) in ('male', 'female')
  );
$$;

revoke all on function public.auto_match_profile_ok(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4) Çalıştırma başlatma: kilit + aralık/limit + aktif aday havuzu
-- -----------------------------------------------------------------------------
create or replace function public.auto_match_start_run(p_force boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.auto_match_settings%rowtype;
  v_settings_json jsonb;
  v_rooms_24h integer := 0;
  v_men jsonb := '[]'::jsonb;
  v_women jsonb := '[]'::jsonb;
begin
  select * into v_settings
  from public.auto_match_settings
  where id
  for update;

  if not found or not v_settings.enabled then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  if not coalesce(p_force, false)
     and v_settings.last_run_at is not null
     and v_settings.last_run_at > now() - make_interval(mins => v_settings.interval_minutes) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'cooldown',
      'next_at', v_settings.last_run_at + make_interval(mins => v_settings.interval_minutes)
    );
  end if;

  select count(*)::int into v_rooms_24h
  from public.auto_match_pairs
  where created_at > now() - interval '24 hours';

  if v_rooms_24h >= v_settings.max_rooms_per_day then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit', 'rooms_24h', v_rooms_24h);
  end if;

  update public.auto_match_settings
  set last_run_at = now(), updated_at = now()
  where id;

  v_settings_json := jsonb_build_object(
    'interval_minutes', v_settings.interval_minutes,
    'pairs_per_run', v_settings.pairs_per_run,
    'pool_size', v_settings.pool_size,
    'active_window_hours', v_settings.active_window_hours,
    'user_cooldown_hours', v_settings.user_cooldown_hours,
    'pair_cooldown_days', v_settings.pair_cooldown_days,
    'max_rooms_per_day', v_settings.max_rooms_per_day
  );

  -- En aktif uygun adaylar: aktivite puanı mesaj, arama, gönderi, hikâye,
  -- canlı yayın ve aktif gün sayısından; tazelik (çevrimiçi/son 1 saat/son 1
  -- gün) ve profil doluluğu ek puan verir. Havuz her iki cinsiyetten en iyi
  -- `pool_size` kişiyi içerir.
  with active_users as (
    select
      p.id,
      p.username,
      p.first_name,
      p.bio,
      p.country_code,
      p.identity_verified,
      public.discovery_gender(p.gender) as side,
      pp.language,
      extract(year from age(current_date, pp.birth_date))::int as age_years,
      up.last_seen_at,
      (up.last_seen_at > now() - interval '2 minutes') as is_online,
      case
        when up.last_seen_at > now() - interval '1 hour' then 'hour'
        when up.last_seen_at > now() - interval '1 day' then 'day'
        else 'week'
      end as last_seen_bucket
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join public.user_presence up on up.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    where pp.status = 'active'
      and p.discoverable
      and pp.role::text not in ('admin', 'superadmin', 'agency')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and not exists (
        select 1 from public.official_accounts oa where oa.user_id = p.id
      )
      and pp.birth_date is not null
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and public.discovery_gender(p.gender) in ('male', 'female')
      and up.last_seen_at > now() - make_interval(hours => v_settings.active_window_hours)
      and not exists (
        select 1
        from public.auto_match_pairs amp
        where (amp.man_id = p.id or amp.woman_id = p.id)
          and amp.created_at > now() - make_interval(hours => v_settings.user_cooldown_hours)
      )
  ),
  enriched as (
    select
      au.*,
      coalesce(msg.c, 0) as messages_30d,
      coalesce(cal.c, 0) as calls_30d,
      coalesce(pst.c, 0) as posts_30d,
      coalesce(sto.c, 0) as stories_30d,
      coalesce(liv.c, 0) as lives_30d,
      coalesce(act.c, 0) as active_days_14d
    from active_users au
    left join lateral (
      select count(*)::int as c
      from public.messages m
      where m.sender_id = au.id
        and m.kind <> 'system'
        and m.created_at > now() - interval '30 days'
    ) msg on true
    left join lateral (
      select count(*)::int as c
      from public.calls c
      where c.caller_id = au.id
        and c.created_at > now() - interval '30 days'
    ) cal on true
    left join lateral (
      select count(*)::int as c
      from public.feed_posts f
      where f.user_id = au.id
        and f.status = 'visible'
        and f.archived_at is null
        and f.created_at > now() - interval '30 days'
    ) pst on true
    left join lateral (
      select count(*)::int as c
      from public.stories s
      where s.user_id = au.id
        and s.status <> 'deleted'
        and s.created_at > now() - interval '30 days'
    ) sto on true
    left join lateral (
      select count(*)::int as c
      from public.live_rooms lr
      where lr.host_id = au.id
        and lr.started_at > now() - interval '30 days'
    ) liv on true
    left join lateral (
      select count(*)::int as c
      from public.user_activity_days uad
      where uad.user_id = au.id
        and uad.day > current_date - 14
        and uad.day <= current_date
    ) act on true
  ),
  scored as (
    select
      e.*,
      round((
        least(e.messages_30d, 300) * 1.0
        + least(e.calls_30d, 60) * 4.0
        + least(e.posts_30d, 30) * 3.0
        + least(e.stories_30d, 30) * 2.0
        + least(e.lives_30d, 10) * 5.0
        + least(e.active_days_14d, 14) * 6.0
        + case
            when e.is_online then 30
            when e.last_seen_bucket = 'hour' then 18
            when e.last_seen_bucket = 'day' then 8
            else 0
          end
        + case when e.identity_verified then 6 else 0 end
        + case
            when nullif(btrim(coalesce(e.bio, '')), '') is not null then 4
            else 0
          end
      )::numeric, 2) as activity_score
    from enriched e
  ),
  ranked as (
    select
      s.*,
      row_number() over (
        partition by s.side
        order by
          s.activity_score desc,
          s.last_seen_at desc,
          md5(s.id::text || current_date::text) asc
      ) as rn
    from scored s
  ),
  picked as (
    select * from ranked where rn <= v_settings.pool_size
  )
  select
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pk.id,
        'username', pk.username,
        'first_name', pk.first_name,
        'bio', left(btrim(coalesce(pk.bio, '')), 280),
        'country_code', pk.country_code::text,
        'language', pk.language,
        'age', pk.age_years,
        'identity_verified', pk.identity_verified,
        'activity_score', pk.activity_score,
        'is_online', pk.is_online,
        'last_seen_bucket', pk.last_seen_bucket,
        'stats', jsonb_build_object(
          'messages_30d', pk.messages_30d,
          'calls_30d', pk.calls_30d,
          'posts_30d', pk.posts_30d,
          'stories_30d', pk.stories_30d,
          'lives_30d', pk.lives_30d,
          'active_days_14d', pk.active_days_14d
        )
      ) order by pk.rn)
      from picked pk
      where pk.side = 'male'
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pk.id,
        'username', pk.username,
        'first_name', pk.first_name,
        'bio', left(btrim(coalesce(pk.bio, '')), 280),
        'country_code', pk.country_code::text,
        'language', pk.language,
        'age', pk.age_years,
        'identity_verified', pk.identity_verified,
        'activity_score', pk.activity_score,
        'is_online', pk.is_online,
        'last_seen_bucket', pk.last_seen_bucket,
        'stats', jsonb_build_object(
          'messages_30d', pk.messages_30d,
          'calls_30d', pk.calls_30d,
          'posts_30d', pk.posts_30d,
          'stories_30d', pk.stories_30d,
          'lives_30d', pk.lives_30d,
          'active_days_14d', pk.active_days_14d
        )
      ) order by pk.rn)
      from picked pk
      where pk.side = 'female'
    ), '[]'::jsonb)
  into v_men, v_women;

  if jsonb_array_length(v_men) = 0 or jsonb_array_length(v_women) = 0 then
    return jsonb_build_object(
      'ok', false,
      'reason', 'insufficient_pool',
      'settings', v_settings_json,
      'rooms_24h', v_rooms_24h
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'settings', v_settings_json,
    'rooms_24h', v_rooms_24h,
    'men', v_men,
    'women', v_women
  );
end;
$$;

revoke all on function public.auto_match_start_run(boolean) from public, anon, authenticated;
grant execute on function public.auto_match_start_run(boolean) to service_role;

-- -----------------------------------------------------------------------------
-- 5) Çifti odaya dönüştür: DM + sistem açılış mesajı + iki tarafa bildirim/push
-- -----------------------------------------------------------------------------
create or replace function public.auto_match_commit_pair(
  p_man uuid,
  p_woman uuid,
  p_score numeric default null,
  p_reason text default null,
  p_opening_tr text default null,
  p_opening_en text default null,
  p_source text default 'ai'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.auto_match_settings%rowtype;
  v_man record;
  v_woman record;
  v_key text;
  v_conv uuid;
  v_msg uuid;
  v_pair uuid;
  v_sender uuid;
  v_official uuid;
  v_tr text;
  v_en text;
  v_opening text;
  v_man_tr boolean;
  v_woman_tr boolean;
  v_rec record;
  v_actor_name text;
  v_lang text;
  v_is_tr boolean;
  v_title text;
  v_body text;
  v_notif uuid;
  v_source text := case when p_source in ('ai', 'fallback') then p_source else 'fallback' end;
  v_default_tr text := 'En uygun çiftsiniz! Tanışın, birbirinizle görüşün.';
  v_default_en text := 'You two are a perfect match! Meet and get to know each other.';
begin
  if p_man is null or p_woman is null or p_man = p_woman then
    return jsonb_build_object('ok', false, 'reason', 'invalid_pair');
  end if;

  select * into v_settings
  from public.auto_match_settings
  where id
  for update;

  if not found or not v_settings.enabled then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  if (
    select count(*)::int
    from public.auto_match_pairs
    where created_at > now() - interval '24 hours'
  ) >= v_settings.max_rooms_per_day then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit');
  end if;

  select
    p.id, p.username, p.first_name, p.avatar_url, p.bio,
    pp.language,
    public.discovery_gender(p.gender) as side
  into v_man
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id = p_man;

  select
    p.id, p.username, p.first_name, p.avatar_url, p.bio,
    pp.language,
    public.discovery_gender(p.gender) as side
  into v_woman
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id = p_woman;

  if v_man.id is null or v_woman.id is null then
    return jsonb_build_object('ok', false, 'reason', 'user_not_found');
  end if;

  if v_man.side is distinct from 'male' or v_woman.side is distinct from 'female' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_gender');
  end if;

  if not public.auto_match_profile_ok(p_man) or not public.auto_match_profile_ok(p_woman) then
    return jsonb_build_object('ok', false, 'reason', 'not_eligible');
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = p_man and b.blocked_id = p_woman)
       or (b.blocker_id = p_woman and b.blocked_id = p_man)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'blocked');
  end if;

  if exists (
    select 1
    from public.auto_match_pairs amp
    where (amp.man_id in (p_man, p_woman) or amp.woman_id in (p_man, p_woman))
      and amp.created_at > now() - make_interval(hours => v_settings.user_cooldown_hours)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'user_cooldown');
  end if;

  if exists (
    select 1
    from public.auto_match_pairs amp
    where least(amp.man_id, amp.woman_id) = least(p_man, p_woman)
      and greatest(amp.man_id, amp.woman_id) = greatest(p_man, p_woman)
      and amp.created_at > now() - make_interval(days => v_settings.pair_cooldown_days)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'pair_cooldown');
  end if;

  v_key := least(p_man::text, p_woman::text) || ':' || greatest(p_man::text, p_woman::text);

  if exists (select 1 from public.conversations c where c.pair_key = v_key) then
    return jsonb_build_object('ok', false, 'reason', 'existing_conversation');
  end if;

  -- Açılış metni: modelin iki dilli metni doğrulanır, yoksa varsayılan kullanılır.
  v_tr := btrim(regexp_replace(coalesce(p_opening_tr, ''), '\s+', ' ', 'g'));
  v_en := btrim(regexp_replace(coalesce(p_opening_en, ''), '\s+', ' ', 'g'));
  if char_length(v_tr) < 12 or char_length(v_tr) > 320 then
    v_tr := v_default_tr;
  end if;
  if char_length(v_en) < 12 or char_length(v_en) > 320 then
    v_en := v_default_en;
  end if;

  v_man_tr := lower(coalesce(v_man.language, 'en')) like 'tr%';
  v_woman_tr := lower(coalesce(v_woman.language, 'en')) like 'tr%';
  if v_man_tr and v_woman_tr then
    v_opening := v_tr;
  elsif not v_man_tr and not v_woman_tr then
    v_opening := v_en;
  else
    v_opening := v_tr || E'\n' || v_en;
  end if;

  -- DM odası (pair_key tekildir; yarışta ikinci kez açılmaz).
  insert into public.conversations (pair_key, created_by)
  values (v_key, p_man)
  returning id into v_conv;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv, p_man), (v_conv, p_woman)
  on conflict do nothing;

  -- Açılış sistem mesajı: gönderen resmî Sigo hesabıdır (iki tarafın da
  -- okunmamış sayacına düşer); hesap yoksa yedek olarak erkek taraf kullanılır.
  v_official := public.official_account_user('sigo');
  v_sender := coalesce(v_official, p_man);

  insert into public.messages (conversation_id, sender_id, client_id, body, kind, created_at)
  values (v_conv, v_sender, gen_random_uuid(), v_opening, 'system', now())
  returning id into v_msg;

  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  values
    (v_msg, p_man, null, null),
    (v_msg, p_woman, null, null),
    (v_msg, v_sender, now(), now())
  on conflict do nothing;

  update public.conversations
  set last_message_at = now(),
      last_message_preview = left(v_opening, 140),
      last_message_kind = 'system'
  where id = v_conv;

  insert into public.auto_match_pairs (
    man_id, woman_id, conversation_id, message_id, score, reason, opening, source
  )
  values (
    p_man,
    p_woman,
    v_conv,
    v_msg,
    greatest(0, least(100, coalesce(p_score, 0)))::numeric(6, 2),
    left(nullif(btrim(coalesce(p_reason, '')), ''), 240),
    v_opening,
    v_source
  )
  returning id into v_pair;

  -- İki tarafa da uygulama içi bildirim + cihaz bildirimi.
  for v_rec in
    select t.recipient, t.actor
    from (
      values (p_man::uuid, p_woman::uuid), (p_woman::uuid, p_man::uuid)
    ) as t(recipient, actor)
  loop
    select coalesce(nullif(btrim(p.first_name), ''), '@' || p.username)
    into v_actor_name
    from public.profiles p
    where p.id = v_rec.actor;

    select lower(coalesce(pp.language, 'en'))
    into v_lang
    from public.profiles_private pp
    where pp.user_id = v_rec.recipient;

    v_is_tr := v_lang like 'tr%';
    v_title := case
      when v_is_tr then 'En uygun çift sizsiniz'
      else 'You two are a perfect match'
    end;
    v_body := case
      when v_is_tr then
        coalesce(v_actor_name, 'Karşı taraf')
        || ' ile en uygun çiftsiniz. Tanışın, birbirinizle görüşün.'
      else
        'You and ' || coalesce(v_actor_name, 'your match')
        || ' are a great match. Meet and get to know each other.'
    end;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, data
    )
    values (
      v_rec.recipient,
      'auto_match',
      v_rec.actor,
      'conversation',
      v_conv,
      'auto_match:' || v_pair::text,
      jsonb_build_object(
        'conversation_id', v_conv::text,
        'match_id', v_pair::text,
        'deep_link', '/chat/' || v_conv::text,
        'source', 'auto_match'
      )
    )
    returning id into v_notif;

    if exists (
      select 1
      from public.push_devices d
      where d.user_id = v_rec.recipient and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_rec.recipient,
        'auto_match',
        'auto_match:' || v_pair::text || ':' || v_rec.recipient::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', '/chat/' || v_conv::text,
            'type', 'auto_match',
            'conversation_id', v_conv::text,
            'match_id', v_pair::text,
            'notification_id', v_notif::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'pair_id', v_pair,
    'conversation_id', v_conv,
    'message_id', v_msg,
    'opening', v_opening,
    'source', v_source
  );
exception
  when unique_violation then
    -- pair_key yarışı: aynı çift için ikinci oda açılmaz.
    return jsonb_build_object('ok', false, 'reason', 'existing_conversation');
end;
$$;

revoke all on function public.auto_match_commit_pair(uuid, uuid, numeric, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.auto_match_commit_pair(uuid, uuid, numeric, text, text, text, text)
  to service_role;

-- -----------------------------------------------------------------------------
-- 6) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230510000', 'auto_match_rooms')
on conflict (version) do update set name = excluded.name;

select pg_notify('pgrst', 'reload schema');

commit;
