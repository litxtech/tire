-- =============================================================================
-- 20270629000000_admin_live_activity_realtime.sql
--
-- Yönetim başlığındaki "aktif kullanıcılar" rozetini ve açılan listeyi anlık
-- hale getirir:
--   1) `admin_active_users_list` yanıtına son anlamlı kullanıcı aksiyonu
--      (`last_action`, `last_action_label`, `last_action_at`) eklenir. Böylece
--      panelde "kim, hangi sayfada, ne yapıyor" birlikte görünür.
--   2) `visitor_sessions` (sayfa/görülme/kapanış) ve `visitor_events` (önemli
--      aksiyonlar) değiştiğinde Supabase Realtime Broadcast kanalına
--      `admin-live-activity` / `activity_changed` sinyali yayınlanır. Yayın
--      yükü yalnızca olay türü ve zaman damgası içerir; kişisel veri taşımaz,
--      liste hâlâ `admin_require('users.view')` korumalı RPC'den gelir.
--   3) `realtime.send` yalnızca canlı Supabase'de bulunduğunda çağrılır; yerel
--      PGlite doğrulama ortamında sessizce atlanır. Trigger hataları Worker
--      yazmalarını asla bozmaz.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Aksiyon adı -> yönetici arayüzü için okunabilir etiket.
-- ---------------------------------------------------------------------------
create or replace function public.admin_action_label(p_action text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case lower(btrim(coalesce(p_action, '')))
    when '' then null
    when 'message_sent' then 'Mesaj gönderiyor'
    when 'call_started' then 'Görüşme başlatıyor'
    when 'gift_sent' then 'Hediye gönderiyor'
    when 'post_created' then 'Gönderi paylaşıyor'
    when 'live_started' then 'Canlı yayın başlatıyor'
    when 'live_connected' then 'Canlı yayında'
    when 'live_pk_invite' then 'Canlı yayın PK daveti gönderdi'
    when 'live_cobroadcast_invite' then 'Canlı yayın eş yayıncı daveti gönderdi'
    when 'live_cobroadcast_accept' then 'Canlı yayın eş yayıncı davetini kabul etti'
    when 'purchase_completed' then 'Satın almayı tamamladı'
    when 'purchase_tapped' then 'Satın alma ekranında'
    when 'checkout_started' then 'Ödeme sayfasında'
    when 'web_store_opened' then 'Web mağazasını açtı'
    when 'vip_purchase_tapped' then 'VIP satın alma ekranında'
    when 'vip_purchase_completed' then 'VIP satın aldı'
    else
      case
        when lower(p_action) like 'purchase_%' then 'Coin satın alma işleminde'
        when lower(p_action) like 'checkout_%' then 'Ödeme adımında'
        when lower(p_action) like 'vip_purchase_%' then 'VIP satın alma işleminde'
        when lower(p_action) like 'web_store_%' then 'Web mağazasında'
        else btrim(p_action)
      end
  end;
$$;

alter function public.admin_action_label(text) owner to postgres;
revoke all on function public.admin_action_label(text) from public, anon;

-- ---------------------------------------------------------------------------
-- 2) Aktif kullanıcı listesi: canlı tanım korunarak son aksiyon eklenir.
-- ---------------------------------------------------------------------------
create or replace function public.admin_active_users_list(
  p_active_seconds integer default 120,
  p_limit integer default 100
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  v_secs  integer := greatest(30, least(coalesce(p_active_seconds, 120), 600));
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 200));
  v_total integer := 0;
  v_rows  jsonb := '[]'::jsonb;
begin
  perform public.admin_require('users.view');

  with active as (
    select distinct on (vs.user_id)
           vs.user_id,
           vs.current_page,
           vs.platform,
           vs.city,
           vs.country,
           vs.started_at,
           vs.last_seen_at
      from public.visitor_sessions vs
     where vs.user_id is not null
       and vs.ended_at is null
       and vs.last_seen_at >= now() - make_interval(secs => v_secs)
     order by vs.user_id, vs.last_seen_at desc
  ),
  paged as (
    select *
      from active
     order by last_seen_at desc
     limit v_limit
  ),
  enriched as (
    select
      a.user_id,
      coalesce(
        nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
        p.username,
        left(a.user_id::text, 8)
      ) as name,
      p.username,
      nullif(btrim(coalesce(p.avatar_url, '')), '') as avatar_url,
      coalesce(a.country, p.country_code) as country_code,
      c.name_tr as country_name,
      nullif(btrim(coalesce(a.city, '')), '') as city,
      a.platform,
      a.current_page,
      a.started_at as session_started_at,
      coalesce(au.created_at, p.created_at) as registered_at,
      a.last_seen_at,
      act.last_action,
      act.last_action_at,
      coalesce(pay.paid_count, 0) as paid_count,
      coalesce(pay.total_paid_minor, 0) as total_paid_minor,
      coalesce(pay.total_paid_coins, 0) as total_paid_coins,
      coalesce(pay.currency, 'USD') as currency,
      pay.last_paid_at,
      coalesce(recent.purchases, '[]'::jsonb) as purchases
    from paged a
    left join public.profiles p on p.id = a.user_id
    left join public.countries c on c.code = coalesce(a.country, p.country_code)
    left join auth.users au on au.id = a.user_id
    left join lateral (
      select ve.name as last_action,
             ve.created_at as last_action_at
        from public.visitor_events ve
       where ve.user_id = a.user_id
         and ve.type = 'action'
         and ve.created_at >= now() - interval '10 minutes'
         and (
           ve.name in ('message_sent', 'call_started', 'gift_sent', 'post_created', 'live_started', 'live_connected')
           or ve.name like 'purchase_%'
           or ve.name like 'checkout_%'
           or ve.name like 'vip_purchase_%'
           or ve.name like 'web_store_%'
           or ve.name like 'live_pk_%'
           or ve.name like 'live_cobroadcast_%'
         )
       order by ve.created_at desc
       limit 1
    ) act on true
    left join lateral (
      select count(*)::int as paid_count,
             coalesce(sum(pay.amount_minor), 0)::bigint as total_paid_minor,
             coalesce(sum(pay.total_coins), 0)::bigint as total_paid_coins,
             max(pay.currency)::text as currency,
             max(coalesce(pay.paid_at, pay.created_at)) as last_paid_at
        from public.payments pay
       where pay.user_id = a.user_id
         and pay.status = 'paid'
         and coalesce(pay.environment, 'live') = 'live'
         and coalesce(pay.credit_mode, 'real') <> 'test_simulated'
         and pay.provider::text <> 'qa_test'
    ) pay on true
    left join lateral (
      select jsonb_agg(
               jsonb_build_object(
                 'id', q.id,
                 'package_name', coalesce(q.package_name, 'Coin paketi'),
                 'package_code', q.package_code,
                 'provider', q.provider,
                 'platform', q.platform,
                 'amount_minor', q.amount_minor,
                 'currency', q.currency,
                 'total_coins', q.total_coins,
                 'paid_at', coalesce(q.paid_at, q.created_at)
               )
               order by coalesce(q.paid_at, q.created_at) desc
             ) as purchases
        from (
          select pay.id,
                 cp.name as package_name,
                 cp.code as package_code,
                 pay.provider,
                 pay.platform,
                 pay.amount_minor,
                 pay.currency,
                 pay.total_coins,
                 pay.paid_at,
                 pay.created_at
            from public.payments pay
            left join public.coin_packages cp on cp.id = pay.package_id
           where pay.user_id = a.user_id
             and pay.status = 'paid'
             and coalesce(pay.environment, 'live') = 'live'
             and coalesce(pay.credit_mode, 'real') <> 'test_simulated'
             and pay.provider::text <> 'qa_test'
           order by coalesce(pay.paid_at, pay.created_at) desc
           limit 3
        ) q
    ) recent on true
  )
  select
    (select count(*)::int from active),
    coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'user_id', e.user_id,
                 'name', e.name,
                 'username', e.username,
                 'avatar_url', e.avatar_url,
                 'country_code', e.country_code,
                 'country_name', e.country_name,
                 'city', e.city,
                 'platform', e.platform,
                 'platform_label', public.admin_platform_label(e.platform),
                 'current_page', e.current_page,
                 'page_label', public.admin_page_label(e.current_page),
                 'session_started_at', e.session_started_at,
                 'registered_at', e.registered_at,
                 'last_seen_at', e.last_seen_at,
                 'last_action', e.last_action,
                 'last_action_label', public.admin_action_label(e.last_action),
                 'last_action_at', e.last_action_at,
                 'ago_minutes', greatest(0, floor(extract(epoch from (now() - e.last_seen_at)) / 60))::int,
                 'has_paid', e.paid_count > 0,
                 'paid_count', e.paid_count,
                 'total_paid_minor', e.total_paid_minor,
                 'total_paid_coins', e.total_paid_coins,
                 'currency', e.currency,
                 'last_paid_at', e.last_paid_at,
                 'purchases', e.purchases
               )
               order by e.last_seen_at desc
             )
        from enriched e
    ), '[]'::jsonb)
    into v_total, v_rows;

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'rows', coalesce(v_rows, '[]'::jsonb),
    'active_seconds', v_secs,
    'generated_at', now()
  );
end;
$function$;

alter function public.admin_active_users_list(integer, integer) owner to postgres;

-- ---------------------------------------------------------------------------
-- 3) Realtime Broadcast sinyali: aktif kullanıcı oturumu/aksiyonu değişince
--    yönetim istemcileri listeyi/sayacı beklemeden tazeler.
-- ---------------------------------------------------------------------------
create or replace function public.tg_notify_admin_live_activity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid;
  v_kind    text;
begin
  if tg_table_name = 'visitor_events' then
    if tg_op <> 'INSERT' then
      return new;
    end if;
    if new.type <> 'action' or new.user_id is null then
      return new;
    end if;
    v_user_id := new.user_id;
    v_kind := 'action';
  else
    if tg_op = 'DELETE' then
      v_user_id := old.user_id;
      v_kind := 'session_end';
    else
      v_user_id := new.user_id;
      v_kind := case when new.ended_at is not null then 'session_end' else 'session' end;
    end if;
    if v_user_id is null then
      if tg_op = 'DELETE' then
        return old;
      end if;
      return new;
    end if;
  end if;

  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    begin
      execute 'select realtime.send($1, $2, $3, $4)'
        using jsonb_build_object('kind', v_kind, 'at', now()),
              'activity_changed',
              'admin-live-activity',
              false;
    exception when others then
      null;
    end;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

alter function public.tg_notify_admin_live_activity() owner to postgres;
revoke all on function public.tg_notify_admin_live_activity() from public, anon, authenticated;

drop trigger if exists notify_admin_live_activity_sessions on public.visitor_sessions;
create trigger notify_admin_live_activity_sessions
after insert or update of current_page, last_seen_at, ended_at, user_id or delete
on public.visitor_sessions
for each row execute function public.tg_notify_admin_live_activity();

drop trigger if exists notify_admin_live_activity_events on public.visitor_events;
create trigger notify_admin_live_activity_events
after insert on public.visitor_events
for each row execute function public.tg_notify_admin_live_activity();

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270629000000', 'admin_live_activity_realtime')
on conflict (version) do nothing;

commit;
