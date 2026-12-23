-- Kaynak (attribution) ölçümü — "bu kullanıcı nereden geldi?" sorusunun cevabı bugün yok.
-- Son 14 günde 541 yeni kullanıcı var ama profillerde kayıt kaynağı tutan hiçbir kolon yok;
-- web oturumları (visitor_sessions, source='web') kullanıcıya hiç bağlanmıyor (2.039 oturum /
-- 0 bağlı kullanıcı), dolayısıyla Google'dan mı, Telegram'dan mı, ajans kodundan mı geldiği
-- veritabanında bilinmiyor. Bu migration ek bir kanal/ütün kaydını kurar:
--   1) public.user_acquisition          → kullanıcı başına ilk temas (landing/referrer/utm/kod)
--   2) public.acquisition_classify()    → referrer + utm → channel/sub_channel sınıflandırması
--   3) auth.users INSERT tetikleyicisi  → signUp options.data içinde gelen alanları otomatik yazar
--   4) public.record_user_acquisition() → oturum açmış istemcinin (web SPA / uygulama) çağrısı
--   5) public.admin_acquisition_overview() → panel/analiz için kanal kırılımı
--   6) public.backfill_user_acquisition()  → mevcut app oturum kanıtından geriye dönük doldurma
-- Mevcut tablolarada (profiles, visitor_sessions) hiçbir şey eklenmez; her şey ek-tablodur.

begin;

-- ---------------------------------------------------------------------------
-- 1) Attribution tablosu
-- ---------------------------------------------------------------------------
create table if not exists public.user_acquisition (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  landing_path     text,
  referrer         text,
  referrer_host    text,
  utm_source       text,
  utm_medium       text,
  utm_campaign     text,
  utm_content      text,
  utm_term         text,
  agency_code      text,
  invite_code      text,
  install_referrer text,
  platform         text,
  signup_provider  text,
  channel          text not null default 'unknown',
  sub_channel      text,
  captured_via     text not null default 'auth_metadata',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table public.user_acquisition is
  'Kullanıcı başına kayıt kaynağı: ilk temas landing/referrer/utm, ajans-davet kodu ve Play install referrer.';
comment on column public.user_acquisition.channel is
  'acquisition_classify() ile türetilir: organic_search, telegram, whatsapp, instagram, agency, friend_invite, app_store, referral_site, direct, other, unknown.';
comment on column public.user_acquisition.install_referrer is
  'Android Play Install Referrer ham değeri (Play linklerinde ?referrer=… ile taşınır). iOS için karşılığı yoktur.';

create index if not exists user_acquisition_channel_created_idx
  on public.user_acquisition (channel, created_at desc);
create index if not exists user_acquisition_host_idx
  on public.user_acquisition (referrer_host) where referrer_host is not null;
create index if not exists user_acquisition_campaign_idx
  on public.user_acquisition (utm_campaign) where utm_campaign is not null;

alter table public.user_acquisition enable row level security;

-- Kullanıcı kendi kaydını okuyabilir; yazma yalnızca RPC/trigger/service_role üzerinden.
drop policy if exists user_acquisition_self_select on public.user_acquisition;
create policy user_acquisition_self_select on public.user_acquisition
  for select to authenticated
  using (auth.uid() = user_id);

revoke all on table public.user_acquisition from anon, authenticated;
grant select on table public.user_acquisition to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Sınıflandırma
-- ---------------------------------------------------------------------------
create or replace function public.acquisition_classify(
  p_referrer text,
  p_utm_source text,
  p_utm_medium text
)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_host text;
  v_src  text;
  v_key  text;
begin
  v_host := lower(coalesce(p_referrer, ''));
  v_host := replace(replace(replace(v_host, 'https://', ''), 'http://', ''), 'www.', '');
  v_host := split_part(v_host, '/', 1);
  v_src  := lower(btrim(coalesce(p_utm_source, '')));
  v_key  := case when v_src <> '' then v_src else v_host end;

  if v_key = '' then
    return jsonb_build_object('channel', 'direct', 'sub_channel', null, 'referrer_host', null);
  end if;

  -- Yapışkan (self-referral) olmaması için sitemiz kendi referrer'ı sayılmaz.
  if v_key in ('sigochat.com', 'litxtech.com', 'www.sigochat.com') then
    return jsonb_build_object('channel', 'direct', 'sub_channel', null, 'referrer_host', v_host);
  end if;

  -- Mağaza bağlantıları arama motorundan ÖNCE yakalanmalı: play.google.com
  -- deseni '%.google.%' ile organik aramaya da uyuyor.
  if v_key like 'play.google%' or v_key like '%apps.apple.com%' or v_key like '%appstore%'
     or v_key like '%aptoid%' or v_key like '%uptodown%' or v_key like '%apkpure%'
     or v_key like '%softonic%' or v_key in ('app_store', 'appstore', 'store') then
    return jsonb_build_object('channel', 'app_store', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key in ('google', 'bing', 'yandex', 'duckduckgo', 'brave', 'ecosia', 'seznam', 'mojeek',
               'startpage', 'search.brave.com', 'search.marcia')
     or v_key like 'google.%' or v_key like '%.google.%' or v_key like 'bing.%'
     or v_key like 'yandex.%' or v_key like 'duckduckgo.%' then
    return jsonb_build_object('channel', 'organic_search', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%telegram%' or v_key in ('t.me', 'teleg.me') then
    return jsonb_build_object('channel', 'telegram', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%whatsapp%' or v_key like 'wa.me%' or v_key like 'api.whatsapp%' then
    return jsonb_build_object('channel', 'whatsapp', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%instagram%' or v_key = 'ig.me' then
    return jsonb_build_object('channel', 'instagram', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%tiktok%' then
    return jsonb_build_object('channel', 'tiktok', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%youtube%' or v_key = 'youtu.be' then
    return jsonb_build_object('channel', 'youtube', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%facebook%' or v_key like 'fb.com%' or v_key like 'fb.me%' or v_key like 'messenger%' then
    return jsonb_build_object('channel', 'facebook', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key = 'x.com' or v_key like '%twitter%' or v_key like '%t.co%' then
    return jsonb_build_object('channel', 'twitter_x', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%reddit%' then
    return jsonb_build_object('channel', 'reddit', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%discord%' then
    return jsonb_build_object('channel', 'discord', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%snapchat%' then
    return jsonb_build_object('channel', 'snapchat', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key ~ '^[a-z0-9][a-z0-9_-]{0,39}$' and v_key not like '%.%' then
    -- Nokta içermeyen değer büyük olasılıkla bir utm_source / kampanya etiketidir.
    return jsonb_build_object('channel', 'campaign', 'sub_channel', v_key, 'referrer_host', null);
  end if;

  return jsonb_build_object('channel', 'referral_site', 'sub_channel', v_key, 'referrer_host', v_host);
end;
$$;

revoke all on function public.acquisition_classify(text, text, text) from public, anon, authenticated;
grant execute on function public.acquisition_classify(text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3) auth.users metadata → user_acquisition (kayıt anı, istemci çağrısı gerektirmez)
-- ---------------------------------------------------------------------------
create or replace function public.capture_acquisition_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_host text;
  v_cls  jsonb;
begin
  v_host := nullif(btrim(coalesce(v_meta->>'referrer', '')), '');
  v_cls  := public.acquisition_classify(
    v_host,
    nullif(btrim(coalesce(v_meta->>'utm_source', '')), ''),
    nullif(btrim(coalesce(v_meta->>'utm_medium', '')), '')
  );

  insert into public.user_acquisition as a (
    user_id, landing_path, referrer, referrer_host,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    agency_code, invite_code, install_referrer, platform, signup_provider,
    channel, sub_channel, captured_via, created_at, updated_at
  )
  values (
    new.id,
    left(nullif(btrim(coalesce(v_meta->>'landing_path', '')), ''), 200),
    left(v_host, 500),
    left(v_cls->>'referrer_host', 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_source', '')), ''), 60),
    left(nullif(btrim(coalesce(v_meta->>'utm_medium', '')), ''), 60),
    left(nullif(btrim(coalesce(v_meta->>'utm_campaign', '')), ''), 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_content', '')), ''), 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_term', '')), ''), 120),
    upper(left(nullif(btrim(coalesce(v_meta->>'agency_code', '')), ''), 24)),
    upper(left(nullif(btrim(coalesce(v_meta->>'invite_code', '')), ''), 24)),
    left(nullif(btrim(coalesce(v_meta->>'install_referrer', '')), ''), 1000),
    lower(left(nullif(btrim(coalesce(v_meta->>'platform', '')), ''), 20)),
    nullif(btrim(coalesce(new.raw_app_meta_data->>'provider', '')), ''),
    coalesce(v_cls->>'channel', 'unknown'),
    nullif(v_cls->>'sub_channel', ''),
    'auth_metadata',
    now(),
    now()
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.capture_acquisition_from_auth() from public, anon, authenticated;

drop trigger if exists on_insert_capture_acquisition on auth.users;
create trigger on_insert_capture_acquisition
  after insert on auth.users
  for each row execute function public.capture_acquisition_from_auth();

-- ---------------------------------------------------------------------------
-- 4) İstemci RPC'si — oturum açtıktan sonra (veya geç gelen store referrer'ı için)
-- ---------------------------------------------------------------------------
create or replace function public.record_user_acquisition(
  p_landing_path text default null,
  p_referrer text default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_utm_content text default null,
  p_utm_term text default null,
  p_agency_code text default null,
  p_invite_code text default null,
  p_install_referrer text default null,
  p_platform text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_host text := left(nullif(btrim(coalesce(p_referrer, '')), ''), 500);
  v_cls jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  v_cls := public.acquisition_classify(
    v_host,
    nullif(btrim(coalesce(p_utm_source, '')), ''),
    nullif(btrim(coalesce(p_utm_medium, '')), '')
  );

  insert into public.user_acquisition as a (
    user_id, landing_path, referrer, referrer_host,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    agency_code, invite_code, install_referrer, platform, channel, sub_channel,
    captured_via, created_at, updated_at
  )
  values (
    v_uid,
    left(nullif(btrim(coalesce(p_landing_path, '')), ''), 200),
    v_host,
    left(v_cls->>'referrer_host', 120),
    left(nullif(btrim(coalesce(p_utm_source, '')), ''), 60),
    left(nullif(btrim(coalesce(p_utm_medium, '')), ''), 60),
    left(nullif(btrim(coalesce(p_utm_campaign, '')), ''), 120),
    left(nullif(btrim(coalesce(p_utm_content, '')), ''), 120),
    left(nullif(btrim(coalesce(p_utm_term, '')), ''), 120),
    upper(left(nullif(btrim(coalesce(p_agency_code, '')), ''), 24)),
    upper(left(nullif(btrim(coalesce(p_invite_code, '')), ''), 24)),
    left(nullif(btrim(coalesce(p_install_referrer, '')), ''), 1000),
    lower(left(nullif(btrim(coalesce(p_platform, '')), ''), 20)),
    coalesce(v_cls->>'channel', 'unknown'),
    nullif(v_cls->>'sub_channel', ''),
    'client_rpc',
    now(),
    now()
  )
  on conflict (user_id) do update
    set landing_path     = coalesce(a.landing_path, excluded.landing_path),
        referrer         = coalesce(a.referrer, excluded.referrer),
        referrer_host    = coalesce(a.referrer_host, excluded.referrer_host),
        utm_source       = coalesce(a.utm_source, excluded.utm_source),
        utm_medium       = coalesce(a.utm_medium, excluded.utm_medium),
        utm_campaign     = coalesce(a.utm_campaign, excluded.utm_campaign),
        utm_content      = coalesce(a.utm_content, excluded.utm_content),
        utm_term         = coalesce(a.utm_term, excluded.utm_term),
        agency_code      = coalesce(a.agency_code, excluded.agency_code),
        invite_code      = coalesce(a.invite_code, excluded.invite_code),
        -- Install referrer çoğu zaman kayıt sonrası gelir; o yüzden burada güncellenmesine izin verilir.
        install_referrer = coalesce(excluded.install_referrer, a.install_referrer),
        platform         = coalesce(a.platform, excluded.platform),
        -- İlk temas korunur: yalnızca hâlâ 'unknown'/'direct' ise yeni sinyal kanalı yeniden yazar.
        channel          = case when a.channel in ('unknown', 'direct')
                                then excluded.channel else a.channel end,
        sub_channel      = case when a.channel in ('unknown', 'direct')
                                then excluded.sub_channel else a.sub_channel end,
        captured_via     = a.captured_via || '+' || excluded.captured_via,
        updated_at       = now();

  return jsonb_build_object(
    'user_id', v_uid,
    'channel', (select channel from public.user_acquisition where user_id = v_uid)
  );
end;
$$;

revoke all on function public.record_user_acquisition(
  text, text, text, text, text, text, text, text, text, text, text
) from public, anon;
grant execute on function public.record_user_acquisition(
  text, text, text, text, text, text, text, text, text, text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Yönetici özeti
-- ---------------------------------------------------------------------------
create or replace function public.admin_acquisition_overview(p_days integer default 30)
returns jsonb
language plpgsql
stable security definer
set search_path = public, pg_temp
as $$
declare
  v_window integer := greatest(1, least(coalesce(p_days, 30), 365));
begin
  perform public.admin_require('users.view');

  return jsonb_build_object(
    'days', v_window,
    'total', (
      select count(*) from public.user_acquisition a
      join auth.users u on u.id = a.user_id
      where u.created_at > now() - make_interval(days => v_window)
    ),
    'by_channel', (
      select coalesce(jsonb_agg(jsonb_build_object('channel', g.channel, 'users', g.c) order by g.c desc), '[]'::jsonb)
      from (
        select a.channel, count(*) as c
        from public.user_acquisition a join auth.users u on u.id = a.user_id
        where u.created_at > now() - make_interval(days => v_window)
        group by 1
      ) g
    ),
    'by_platform', (
      select coalesce(jsonb_agg(jsonb_build_object('platform', g.platform, 'users', g.c) order by g.c desc), '[]'::jsonb)
      from (
        select coalesce(a.platform, 'unknown') as platform, count(*) as c
        from public.user_acquisition a join auth.users u on u.id = a.user_id
        where u.created_at > now() - make_interval(days => v_window)
        group by 1
      ) g
    ),
    'by_provider', (
      select coalesce(jsonb_agg(jsonb_build_object('provider', g.provider, 'users', g.c) order by g.c desc), '[]'::jsonb)
      from (
        select coalesce(a.signup_provider, 'unknown') as provider, count(*) as c
        from public.user_acquisition a join auth.users u on u.id = a.user_id
        where u.created_at > now() - make_interval(days => v_window)
        group by 1
      ) g
    ),
    'top_campaigns', (
      select coalesce(jsonb_agg(jsonb_build_object('campaign', g.utm_campaign, 'users', g.c) order by g.c desc), '[]'::jsonb)
      from (
        select a.utm_campaign, count(*) as c
        from public.user_acquisition a join auth.users u on u.id = a.user_id
        where u.created_at > now() - make_interval(days => v_window)
          and a.utm_campaign is not null
        group by 1 order by 2 desc limit 15
      ) g
    ),
    'top_hosts', (
      select coalesce(jsonb_agg(jsonb_build_object('host', g.referrer_host, 'users', g.c) order by g.c desc), '[]'::jsonb)
      from (
        select a.referrer_host, count(*) as c
        from public.user_acquisition a join auth.users u on u.id = a.user_id
        where u.created_at > now() - make_interval(days => v_window)
          and a.referrer_host is not null
        group by 1 order by 2 desc limit 15
      ) g
    ),
    'agency_code_users', (
      select count(*) from public.user_acquisition a
      join auth.users u on u.id = a.user_id
      where u.created_at > now() - make_interval(days => v_window)
        and a.agency_code is not null
    )
  );
end;
$$;

revoke all on function public.admin_acquisition_overview(integer) from public, anon;
grant execute on function public.admin_acquisition_overview(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Geriye dönük doldurma — yalnızca app oturum kanıtı (web oturumları kullanıcıya bağlı değil)
-- ---------------------------------------------------------------------------
create or replace function public.backfill_user_acquisition(p_days integer default 120)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  with src as (
    select distinct on (v.user_id)
      v.user_id,
      v.entry_page,
      case when v.platform in ('ios', 'android') then v.platform else 'web' end as platform,
      lower(split_part(replace(replace(replace(
        coalesce((select e.metadata->>'referrer'
                    from public.visitor_events e
                   where e.session_id = v.id and e.type = 'page_view'
                     and e.metadata ? 'referrer'
                   order by e.created_at asc limit 1), ''),
        'https://', ''), 'http://', ''), 'www.', ''), '/', 1)) as ref_host
    from public.visitor_sessions v
    where v.source = 'app'
      and v.user_id is not null
      and v.started_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 120), 365)))
    order by v.user_id, v.started_at asc
  )
  insert into public.user_acquisition as a (
    user_id, landing_path, platform, signup_provider, referrer_host,
    channel, sub_channel, captured_via, created_at, updated_at
  )
  select s.user_id,
         left(nullif(btrim(coalesce(s.entry_page, '')), ''), 200),
         s.platform,
         (select nullif(btrim(coalesce(u.raw_app_meta_data->>'provider', '')), '')
            from auth.users u where u.id = s.user_id),
         nullif(s.ref_host, ''),
         case
           when s.ref_host = '' then 'unknown'
           else public.acquisition_classify(s.ref_host, null, null)->>'channel'
         end,
         nullif(public.acquisition_classify(s.ref_host, null, null)->>'sub_channel', ''),
         'backfill',
         (select u.created_at from auth.users u where u.id = s.user_id),
         now()
  from src s
  on conflict (user_id) do update
    set landing_path    = coalesce(a.landing_path, excluded.landing_path),
        platform        = coalesce(a.platform, excluded.platform),
        signup_provider = coalesce(a.signup_provider, excluded.signup_provider),
        referrer_host   = coalesce(a.referrer_host, excluded.referrer_host),
        channel         = case when a.channel in ('unknown', 'direct')
                               then excluded.channel else a.channel end,
        sub_channel     = coalesce(a.sub_channel, excluded.sub_channel),
        updated_at      = now();

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.backfill_user_acquisition(integer) from public, anon, authenticated;
grant execute on function public.backfill_user_acquisition(integer) to service_role;

commit;
