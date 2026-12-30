-- =============================================================================
-- 20270230950000_old_client_route_and_kind_compat.sql
--
-- İlk iOS yapısı (Sigo/2, build 2) ve diğer eski yapılar için ikinci
-- uyumluluk katmanı. 20270230940000 bildirim ikonu çökmesini yeni türleri
-- `system`e indirerek düzeltmişti; ancak iki açık kaldı:
--
-- 1) İlk yapının BADGES tablosunda `private_photo_sale` yok. O tür hâlâ
--    `kind` alanında geçtiği için ilk yapıda `BADGES[kind].icon` undefined
--    olup bildirimler ekranı çökebiliyordu. Güvenli eski tür kümesi tam
--    olarak ilk yapının BADGES anahtarlarıdır; `private_photo_sale` de dâhil
--    olmak üzere geri kalan her tür `kind_v2`de korunup `kind`de `system`e
--    indirgenir.
--
-- 2) Eski yapılar bildirime dokununca `data.deep_link`i doğrudan
--    `router.push` ile açıyor. Sunucudaki birçok üretici hâlâ eski yapıda
--    olmayan rotalar yazıyor: /private-photos/sales, /support/<id>,
--    /announcements/<id>, /info-requests, /publisher, /publisher/payouts,
--    /agency/join-requests, /admin/official, /admin/finance-center,
--    /admin/publishers, /story/<id>, /live/<id>, /rooms/<id>, /sessions...
--    Uygulama içi bildirim listesinde eski iOS istemcisi (user-agent
--    Sigo/<build>, build < 15) için desteklenmeyen hedefler güvenli
--    `/notifications`a indirilir; `/support/<id>` her iki yapıda da var olan
--    `/help/<id>`ye çevrilir. Desteklenen eski rotalar (chat, call, task,
--    wallet, earnings, admin/users vb.) aynen korunur.
--
-- 3) Push kuyruğuna giren tüm payload'lar için BEFORE INSERT tetikleyicisi
--    aynı güvenliği uygular: eski yapının bilmediği bir deep_link varsa
--    orijinal hedef `deep_link_v2`ye taşınır, `deep_link` `/notifications`
--    olur, `min_version` 1.2.2 verilir. Böylece ileride eklenecek yeni
--    rotalar da eski yapıları kırmaz; yeni yapı (bu düzeltmeyi içeren build)
--    deep_link_v2yi okuyarak gerçek hedefi açar. Zaten deep_link_v2 taşıyan
--    üretici çıktıları (story/live) ve güvenli rotalar değişmez. /support
--    push'ları deep_link olarak doğrudan /help/<id>ye çevrilir; hem eski hem
--    yeni istemcide çalışır.
--
-- Böylece eski iOS ilk sürümü bildirim açma, push açma ve destek
-- bildirimlerinde bilinmeyen rotaya/undefined ikona düşmez.
-- =============================================================================

begin;

-- Eski (ilk yapı) istemcisinin gerçekten açabildiği rota kümesi.
-- Sorgu parametreleri ve hash yok sayılır; kök yol '/' da desteklidir.
create or replace function public.legacy_client_route_supported(p_link text)
returns boolean
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  with p as (
    select case
      when p_link is null or left(p_link, 1) <> '/' then null
      else rtrim(split_part(split_part(p_link, '?', 1), '#', 1), '/')
    end as path
  )
  select coalesce((
    select case
      when path is null then false
      when path = '' then true
      when path ~ '^/(login|register|forgot-password|reset-password|verify-email|complete-profile|auth/callback|calls|messages|notifications|profile|tasks|wallet|friends|invite|help|help/new|help/[0-9a-fA-F-]+|star|vip|vip/manage|vip/theme|wealth|frames|notification-settings|messages/compose|profile/edit|profile/verification|safety/blocked|safety/reports|post/[^/]+|u/[^/]+|task/[^/]+|invite/[^/]+|report/[^/]+|chat/[^/]+|call/[^/]+|feed/new|feed/upload|legal/(child-safety|privacy|terms)|settings|settings/(appearance|auto-message|delete-account|language|localization|sessions)|earnings/(earning/[0-9a-fA-F-]+|history|kyc|methods|withdraw|withdrawals|withdrawal/[0-9a-fA-F-]+)|sigo/.*)$' then true
      when path ~ '^/admin($|/(agencies|audit|calls|coins|dashboard|feed|finance|friends|invite|kyc|leaderboard|levels|moderation|notifications|permissions|reports|settings|star|tasks|vip|users|users/[^/]+))$' then true
      when path ~ '^/agency($|/(agreements|apply|campaigns|codes|creator|creators|dashboard|earnings|ledger|notifications|payouts|performance|settings|status|team|wallet))$' then true
      else false
    end
    from p
  ), false);
$function$;

-- Bildirim verisindeki deep_link'i eski istemci için güvenli hedefe indirger.
-- Desteklenen rota ve destek bileti dönüşümü (/support/<id> -> /help/<id>)
-- dışındaki her şey /notifications olur; diğer veri alanları korunur.
create or replace function public.legacy_notification_data(p_data jsonb)
returns jsonb
language plpgsql
immutable
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_link text;
  v_safe text;
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    return p_data;
  end if;
  if jsonb_typeof(p_data -> 'deep_link') <> 'string' then
    return p_data;
  end if;
  v_link := p_data ->> 'deep_link';
  if v_link is null or left(v_link, 1) <> '/' then
    return p_data;
  end if;

  if v_link = '/support' then
    v_safe := '/help';
  elsif v_link like '/support/%' then
    v_safe := '/help/' || substring(v_link from '^/support/(.*)$');
  else
    v_safe := null;
  end if;

  if v_safe is not null then
    return p_data || jsonb_build_object('deep_link', v_safe);
  end if;
  if public.legacy_client_route_supported(v_link) then
    return p_data;
  end if;
  return p_data || jsonb_build_object('deep_link', '/notifications');
end;
$function$;

-- Push kuyruğuna yazılacak her payload için eski istemci güvenliği.
-- · /support(/id) -> /help(/id) (hem eski hem yeni yapıda geçerli)
-- · eski yapının bilmediği rota -> deep_link=/notifications,
--   orijinal hedef deep_link_v2, min_version=1.2.2
-- · güvenli rota ve mevcut deep_link_v2 üreticileri korunur
create or replace function public.push_queue_legacy_route_guard()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_data jsonb;
  v_link text;
  v_safe text;
  v_v2 text;
begin
  if new.payload is null or jsonb_typeof(new.payload) <> 'object' then
    return new;
  end if;
  v_data := new.payload -> 'data';
  if v_data is null or jsonb_typeof(v_data) <> 'object' then
    return new;
  end if;
  if jsonb_typeof(v_data -> 'deep_link') <> 'string' then
    return new;
  end if;
  v_link := v_data ->> 'deep_link';
  if v_link is null or left(v_link, 1) <> '/' then
    return new;
  end if;

  -- Destek bağlantısı her iki istemcide var olan /help rotasına taşınır.
  if v_link = '/support' then
    v_safe := '/help';
  elsif v_link like '/support/%' then
    v_safe := '/help/' || substring(v_link from '^/support/(.*)$');
  else
    v_safe := null;
  end if;
  if v_safe is not null then
    new.payload := jsonb_set(new.payload, '{data}', v_data || jsonb_build_object('deep_link', v_safe));
    v_v2 := v_data ->> 'deep_link_v2';
    if v_v2 is not null and (v_v2 = '/support' or v_v2 like '/support/%') then
      new.payload := jsonb_set(new.payload, '{data,deep_link_v2}', to_jsonb(v_safe), true);
    end if;
    return new;
  end if;

  if public.legacy_client_route_supported(v_link) then
    return new;
  end if;

  v_v2 := nullif(v_data ->> 'deep_link_v2', '');
  if v_v2 is not null then
    new.payload := jsonb_set(
      new.payload,
      '{data}',
      v_data || jsonb_build_object(
        'deep_link', '/notifications',
        'min_version', coalesce(nullif(v_data ->> 'min_version', ''), '1.2.2')
      )
    );
    return new;
  end if;

  new.payload := jsonb_set(
    new.payload,
    '{data}',
    v_data || jsonb_build_object(
      'deep_link', '/notifications',
      'deep_link_v2', v_link,
      'min_version', coalesce(nullif(v_data ->> 'min_version', ''), '1.2.2')
    )
  );
  return new;
end;
$function$;

drop trigger if exists push_queue_legacy_route_guard on public.push_queue;
create trigger push_queue_legacy_route_guard
before insert on public.push_queue
for each row
execute function public.push_queue_legacy_route_guard();

create or replace function public.notifications_list(p_limit integer default 40, p_before timestamp with time zone default null::timestamp with time zone)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_profile_views_enabled boolean;
  v_tasks_enabled boolean;
  v_headers jsonb := '{}'::jsonb;
  v_ua text := '';
  v_ios_build integer;
  v_legacy_client boolean := false;
  v_items jsonb;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_ua := coalesce(v_headers ->> 'user-agent', '');
  v_ios_build := nullif(substring(v_ua from 'Sigo/([0-9]+)'), '')::integer;
  -- Sigo/15 ve sonrası yeni türleri/rotaları anlar; ilk sürümden 14'e kadar
  -- eski istemci kabul edilir.
  v_legacy_client := coalesce(v_ios_build, 999) < 15;

  select coalesce(fc.enabled, true)
  into v_profile_views_enabled
  from (select 1) one
  left join public.feature_controls fc
    on fc.feature_key = 'notifications.profile_views';

  v_tasks_enabled := public.feature_enabled('tasks.screen');

  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb)
  into v_items
  from (
    select n.created_at, jsonb_build_object(
      'id', n.id,
      -- İlk yapının BADGES tablosundaki güvenli tür kümesi; private_photo_sale
      -- dâhil geri kalan her tür eski istemcide 'system' olarak görünür.
      'kind', case
        when n.kind in (
          'like', 'comment', 'friend_request', 'friend_accept', 'profile_view',
          'message', 'missed_call', 'task', 'gift', 'finance', 'system'
        ) then n.kind
        else 'system'
      end,
      'kind_v2', n.kind,
      'created_at', n.created_at,
      'read_at', n.read_at,
      'group_key', n.group_key,
      'preview_url', n.preview_url,
      'actor_id', n.actor_id,
      'actor_username', pr.username,
      'actor_first_name', pr.first_name,
      'actor_last_name', pr.last_name,
      'actor_avatar_url', pr.avatar_url,
      'data', case
        when v_legacy_client then public.legacy_notification_data(n.data)
        -- Yeni istemcilerin alanlardan hedef türettiği türlerde eski rota
        -- taşıyan deep_link de güvenli tutulur (ör. private_photo_sale,
        -- live_start); yeni tür eklendiğinde bu liste büyütülür.
        when n.kind in ('private_photo_sale', 'live_start') then
          public.legacy_notification_data(n.data)
        else n.data
      end
    ) as item
    from public.notifications n
    left join public.profiles pr on pr.id = n.actor_id
    where n.user_id = v_uid
      and (p_before is null or n.created_at < p_before)
      and (v_profile_views_enabled or n.kind <> 'profile_view')
      and (v_tasks_enabled or not (n.kind = 'task' and n.entity_type = 'task'))
    order by n.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100))
  ) s;

  select count(*)::int into v_unread
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and (v_profile_views_enabled or n.kind <> 'profile_view')
    and (v_tasks_enabled or not (n.kind = 'task' and n.entity_type = 'task'));

  return jsonb_build_object('items', v_items, 'unread', v_unread);
end;
$function$;

-- Canlıdaki ACL izi korunur (postgres/authenticated/service_role; anon yok).
revoke all on function public.notifications_list(integer, timestamp with time zone) from public, anon;
grant execute on function public.notifications_list(integer, timestamp with time zone) to authenticated, service_role;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230950000', 'old_client_route_and_kind_compat')
on conflict (version) do nothing;

commit;
