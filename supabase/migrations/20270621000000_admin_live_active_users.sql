-- =============================================================================
-- 20270621000000_admin_live_active_users.sql
--
-- Yönetim paneli üst çubuğu için canlı aktif kullanıcı sayacı ve isteğe bağlı
-- detay listesi.
--
-- Yük mantığı:
--   * `admin_active_user_count()` yalnızca `visitor_sessions` üzerindeki son
--     `last_seen_at` indeksini tarar, kullanıcı başına tekilleştirip sayar.
--     İstemci bu hafif RPC'yi yalnızca yönetim alanı ön planda ve MFA doğrulaması
--     tamamlanmışken ~30 saniyede bir çağırır.
--   * `admin_active_users_list()` yalnızca kullanıcı başlığa dokunduğunda
--     çağrılır; tek RPC içinde aktif oturumların son sayfasını, kayıt zamanını,
--     ödenen paket özetini ve son 3 gerçek satın almayı döndürür. Kullanıcı
--     başına ayrı istemci isteği atılmaz; liste 100 satırla sınırlıdır.
--   * Canlı ödeme toplamına sentetik `qa_test` ve `test_simulated` satırları
--     dahil edilmez.
--   * `admin_page_label` canlı tanımı korunarak eksik uygulama bölümleriyle
--     (odalar, coin satın alma, özel fotoğraflar vb.) genişletilir.
--
-- Yetki: her iki yeni RPC de `admin_require('users.view')` ister. anon EXECUTE
-- reddedilir; authenticated + service_role verilir.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Sayfa etiketi: canlı tanıma eksik rotalar eklenir (yalnızca etiket).
-- ---------------------------------------------------------------------------
create or replace function public.admin_page_label(p_path text)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_path text := nullif(btrim(coalesce(p_path, '')), '');
  v_seg  text;
begin
  if v_path is null or v_path = '/' then
    return 'Ana sayfa';
  end if;
  v_seg := lower(split_part(ltrim(v_path, '/'), '/', 1));
  return case v_seg
    when 'messages'         then 'Mesajlar'
    when 'chat'             then 'Sohbet'
    when 'discover'         then 'Keşfet'
    when 'profile'          then 'Profili'
    when 'u'                then 'Başka profil'
    when 'wallet'           then 'Cüzdan'
    when 'coins'            then 'Coin satın al'
    when 'rooms'            then 'Odalar'
    when 'private-photos'   then 'Özel fotoğraflar'
    when 'earnings'         then 'Kazançlar'
    when 'withdrawals'      then 'Çekim talepleri'
    when 'payouts'          then 'Ödeme yöntemleri'
    when 'notifications'    then 'Bildirimler'
    when 'settings'         then 'Ayarlar'
    when 'feed'             then 'Akış'
    when 'post'             then 'Gönderi'
    when 'story'            then 'Hikâye'
    when 'stories'          then 'Hikâyeler'
    when 'live'             then 'Canlı yayın'
    when 'call'             then 'Görüşme'
    when 'calls'            then 'Arama geçmişi'
    when 'agency'           then 'Ajans paneli'
    when 'agencies'         then 'Ajans profili'
    when 'publisher'        then 'Yayıncı paneli'
    when 'auth'             then 'Giriş ekranı'
    when 'login'            then 'Giriş ekranı'
    when 'signup'           then 'Kayıt ekranı'
    when 'complete-profile' then 'Kayıt adımı'
    when 'onboarding'       then 'Kayıt adımı'
    when 'support'          then 'Destek'
    when 'search'           then 'Arama'
    when 'shop'             then 'Mağaza'
    when 'tasks'            then 'Görevler'
    when 'friends'          then 'Arkadaşlar'
    when 'verify'           then 'Doğrulama'
    when 'kyc'              then 'Kimlik doğrulama'
    when 'frames'           then 'Avatar çerçeveleri'
    when 'gifts'            then 'Hediye'
    when 'referral'         then 'Davet programı'
    when 'invite'           then 'Davet'
    when 'vip'              then 'VIP'
    when 'wealth'           then 'Zenginlik sıralaması'
    when 'star'             then 'SIGO STAR'
    when 'world-clock'      then 'Dünya saati'
    when 'safety'           then 'Güvenlik'
    else initcap(replace(v_seg, '-', ' '))
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2) Hafif canlı sayaç: son N saniyede görülen tekil oturum açmış hesaplar.
-- ---------------------------------------------------------------------------
create or replace function public.admin_active_user_count(p_active_seconds integer default 120)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_secs integer := greatest(30, least(coalesce(p_active_seconds, 120), 600));
  v_count integer;
begin
  perform public.admin_require('users.view');

  select count(distinct vs.user_id)::int
    into v_count
    from public.visitor_sessions vs
   where vs.user_id is not null
     and vs.ended_at is null
     and vs.last_seen_at >= now() - make_interval(secs => v_secs);

  return jsonb_build_object(
    'count', coalesce(v_count, 0),
    'active_seconds', v_secs,
    'generated_at', now()
  );
end;
$$;

comment on function public.admin_active_user_count(integer) is
  'Son N saniyede görülen tekil oturum açmış kullanıcı sayısı (users.view).';

-- ---------------------------------------------------------------------------
-- 3) Aktif kullanıcı detay listesi: sayfa + kayıt + ödeme + son alımlar.
-- ---------------------------------------------------------------------------
create or replace function public.admin_active_users_list(
  p_active_seconds integer default 120,
  p_limit integer default 100
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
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
$$;

comment on function public.admin_active_users_list(integer, integer) is
  'Aktif kullanıcıların son sayfası, kayıt zamanı, ödeme özeti ve son alımları (users.view).';

alter function public.admin_active_user_count(integer) owner to postgres;
alter function public.admin_active_users_list(integer, integer) owner to postgres;

revoke all on function public.admin_active_user_count(integer) from public, anon;
revoke all on function public.admin_active_users_list(integer, integer) from public, anon;
grant execute on function public.admin_active_user_count(integer) to authenticated, service_role;
grant execute on function public.admin_active_users_list(integer, integer) to authenticated, service_role;

select pg_notify('pgrst', 'reload schema');

insert into supabase_migrations.schema_migrations (version, name)
values ('20270621000000', 'admin_live_active_users')
on conflict (version) do update set name = excluded.name;

commit;
