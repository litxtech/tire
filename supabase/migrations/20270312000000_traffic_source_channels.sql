-- Trafik kaynağı ölçümü — "bu ziyaretçi nereden geldi?" sorusunun cevabı oturumda tutulmuyordu.
-- referrer ve utm yalnızca visitor_events.metadata (jsonb) içinde yaşıyordu, bu yüzden
-- "ChatGPT'den kaç kişi geldi, Google'dan kaç kişi geldi" aggregate edilemiyordu.
-- Bu migration oturuma taşır ve tek doğruluk kaynağını SQL'e koyar:
--   1) public.query_param()             → sorgu dizesinden utm parametresi okur
--   2) public.acquisition_classify()    → CANLI tanıma eklenen dallar: yapay zekâ asistanı,
--                                         ücretli kampanya, e-posta, OAuth yönlendirmesi,
--                                         mağaza şemaları ve genişletilmiş arama/sosyal listesi
--   3) visitor_sessions kaynak kolonları + kanal türetme tetikleyicisi + bot işareti
--   4) public.backfill_visitor_sources()→ geçmiş oturumları metadata'dan geriye dönük sınıflandırır
--   5) public.admin_traffic_sources()   → panelin kanal kırılımı (ziyaret → mağaza tıklama → kayıt)
--   6) admin_activity_sessions / _overview / _timeline yeniden düzenlendi (kanal süzgesi ve alanları)
-- Mevcut hiçbir satır silinmez; tüm yeni kolonlar eklenti ve geriye dönük doldurulabilir.

begin;

-- ---------------------------------------------------------------------------
-- 1) Sorgu dizesinden parametre okuma
-- ---------------------------------------------------------------------------
create or replace function public.query_param(p_query text, p_key text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select nullif(btrim((regexp_match('&' || p_query || '&', '&' || p_key || '=([^&]{1,200})'))[1]), '');
$$;

comment on function public.query_param(p_query text, p_key text) is
  'utm/afet parametrelerini ham sorgu dizesinden çözer; bulunursa değeri, yoksa null döner.';

revoke all on function public.query_param(text, text) from public, anon, authenticated;
grant execute on function public.query_param(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 2) Sınıflandırma — canlı tanımın üzerine yeni dallar
-- ---------------------------------------------------------------------------
-- Sıra önemlidir:
--   * utm_medium ücretli ise her şeyden önce gelir (GA kuralı: kampanya medium'u kazanır).
--   * accounts.google.com / mail.google.com desenleri '%.google.%' ile organik aramaya
--     düştüğü için OAuth ve e-posta dalları arama motorundan ÖNCE gelmelidir.
--   * gemini.google.com da '%.google.%' ile aramaya düşer; yapay zekâ dalı arama öncesi olmalı.
--   * Mağaza dalları arama motorlarından önce kalır (play.google.com).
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
  v_med  text;
  v_key  text;
begin
  v_host := lower(coalesce(p_referrer, ''));
  v_host := replace(replace(replace(v_host, 'https://', ''), 'http://', ''), 'www.', '');
  v_host := split_part(v_host, '/', 1);
  v_src  := lower(btrim(coalesce(p_utm_source, '')));
  v_med  := lower(btrim(coalesce(p_utm_medium, '')));
  v_key  := case when v_src <> '' then v_src else v_host end;

  if v_key = '' then
    return jsonb_build_object('channel', 'direct', 'sub_channel', null, 'referrer_host', null);
  end if;

  -- Yapışkan (self-referral) olmaması için sitemiz kendi referrer'ı sayılmaz.
  if v_key in ('sigochat.com', 'litxtech.com', 'www.sigochat.com') then
    return jsonb_build_object('channel', 'direct', 'sub_channel', null, 'referrer_host', v_host);
  end if;

  -- Ücretli medya, kaynaktan bağımsız olarak kampanya sayılır.
  if v_med in ('cpc', 'ppc', 'paid', 'paid-ads', 'paid_social', 'paid-social', 'display',
               'banner', 'social_ads', 'tiktok_ads', 'meta_ads', 'sponsor') then
    return jsonb_build_object('channel', 'paid_ads', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  -- Kimlik doğrulama yönlendirmesi bir trafik kaynağı değildir; içeriği bozmasın.
  if v_key like 'accounts.google%' or v_key like '%microsoftonline%'
     or v_key like 'appleid.apple%' or v_key like '%/openid%' then
    return jsonb_build_object('channel', 'direct', 'sub_channel', 'oauth', 'referrer_host', v_host);
  end if;

  -- Yapay zekâ asistanları: ChatGPT, Gemini, Perplexity, Copilot, Claude, Grok, DeepSeek,
  -- Meta AI, Le Chat. Arama motorundan önce gelmeli (gemini.google.com).
  if v_key like '%chatgpt%' or v_key like '%openai%' or v_key like 'oaistatic%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'chatgpt', 'referrer_host', v_host);
  end if;
  if v_key like 'gemini.google%' or v_key like 'aistudio.google%' or v_key like '%bard.google%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'gemini', 'referrer_host', v_host);
  end if;
  if v_key like '%perplexity%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'perplexity', 'referrer_host', v_host);
  end if;
  if v_key like '%copilot%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'copilot', 'referrer_host', v_host);
  end if;
  if v_key like '%claude%' or v_key like '%anthropic%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'claude', 'referrer_host', v_host);
  end if;
  if v_key like 'grok%' or v_key like 'x.ai%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'grok', 'referrer_host', v_host);
  end if;
  if v_key like '%deepseek%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'deepseek', 'referrer_host', v_host);
  end if;
  if v_key like '%meta.ai%' or v_key like 'ai.meta%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'meta_ai', 'referrer_host', v_host);
  end if;
  if v_key like '%lechat%' or v_key like '%mistral%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'le_chat', 'referrer_host', v_host);
  end if;
  if v_key like 'cohere%' or v_key like 'you.com%' or v_key like '%anduin%' then
    return jsonb_build_object('channel', 'ai_assistant', 'sub_channel', 'other_ai', 'referrer_host', v_host);
  end if;

  -- Mağaza bağlantıları arama motorundan ÖNCE yakalanmalı: play.google.com
  -- deseni '%.google.%' ile organik aramaya da uyuyor.
  if v_key like 'play.google%' or v_key like '%apps.apple.com%' or v_key like '%appstore%'
     or v_key like '%aptoid%' or v_key like '%uptodown%' or v_key like '%apkpure%'
     or v_key like '%softonic%' or v_key in ('app_store', 'appstore', 'store') then
    return jsonb_build_object('channel', 'app_store', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  -- Android'de Play Store içinden açılan bağlantılar "android-app://" şemasını taşır.
  if p_referrer is not null and lower(p_referrer) like 'android-app://%' then
    return jsonb_build_object('channel', 'app_store', 'sub_channel', 'play_installer', 'referrer_host', v_host);
  end if;
  if p_referrer is not null and (lower(p_referrer) like 'market://%' or lower(p_referrer) like 'intent://%') then
    return jsonb_build_object('channel', 'app_store', 'sub_channel', 'play_intent', 'referrer_host', v_host);
  end if;

  -- E-posta istemcisinden gelen tıklamalar (mail.google.com arama dalına düşmesin).
  if v_key like 'mail.google%' or v_key like 'gmail%' or v_key like 'outlook.live%'
     or v_key like 'outlook.office%' or v_key like 'mail.yahoo%' or v_key like '%.mail.%'
     or v_key like 'mail.yandex%' or v_key like 'protonmail%' or v_key like 'mail.proton%' then
    return jsonb_build_object('channel', 'email', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key in ('google', 'bing', 'yandex', 'duckduckgo', 'brave', 'ecosia', 'seznam', 'mojeek',
               'startpage', 'search.brave.com', 'search.marcia', 'kagi', 'searx', 'sogou',
               'baidu', 'naver', 'daum', 'quark', 'yahoo')
     or v_key like 'google.%' or v_key like '%.google.%' or v_key like 'bing.%'
     or v_key like 'yandex.%' or v_key like 'duckduckgo.%' or v_key like '%baidu.%'
     or v_key like '%sogou%' or v_key like '%naver.%' or v_key like '%daum.%'
     or v_key like 'search.yahoo%' or v_key like '%.yahoo.%' or v_key like '%ecosia%'
     or v_key like '%startpage%' or v_key like '%mojeek%' or v_key like '%seznam%' then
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

  if v_key like '%threads.%' then
    return jsonb_build_object('channel', 'threads', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%linkedin%' then
    return jsonb_build_object('channel', 'linkedin', 'sub_channel', v_key, 'referrer_host', v_host);
  end if;

  if v_key like '%pinterest%' then
    return jsonb_build_object('channel', 'pinterest', 'sub_channel', v_key, 'referrer_host', v_host);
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

comment on function public.acquisition_classify(p_referrer text, p_utm_source text, p_utm_medium text) is
  'referrer + utm → kanal sınıflandırması. ai_assistant, paid_ads, email, app_store, organic_search, sosyal kanallar, campaign, referral_site, direct.';

revoke all on function public.acquisition_classify(text, text, text) from public, anon, authenticated;
grant execute on function public.acquisition_classify(text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Oturum üzerinde kaynak kolonları
-- ---------------------------------------------------------------------------
alter table public.visitor_sessions add column if not exists referrer text;
alter table public.visitor_sessions add column if not exists source_query text;
alter table public.visitor_sessions add column if not exists utm_source text;
alter table public.visitor_sessions add column if not exists utm_medium text;
alter table public.visitor_sessions add column if not exists utm_campaign text;
alter table public.visitor_sessions add column if not exists referrer_host text;
alter table public.visitor_sessions add column if not exists channel text;
alter table public.visitor_sessions add column if not exists sub_channel text;
alter table public.visitor_sessions add column if not exists is_bot boolean not null default false;

alter table public.visitor_sessions drop constraint if exists visitor_sessions_referrer_len;
alter table public.visitor_sessions add constraint visitor_sessions_referrer_len
  check (referrer is null or char_length(referrer) <= 500);
alter table public.visitor_sessions drop constraint if exists visitor_sessions_channel_len;
alter table public.visitor_sessions add constraint visitor_sessions_channel_len
  check (channel is null or char_length(channel) <= 40);

comment on column public.visitor_sessions.channel is
  'acquisition_classify() ile tetikleyiciden türetilir: ai_assistant, organic_search, app_store, direct, telegram, whatsapp, instagram, tiktok, youtube, facebook, twitter_x, threads, linkedin, pinterest, reddit, discord, snapchat, email, paid_ads, campaign, referral_site, app_open, unknown.';
comment on column public.visitor_sessions.is_bot is
  'Kullanıcı dizesi bilinen tarayıcı/istemci botu desenlerine uyuyorsa true. Raporlar varsayılan olarak bunları dışarıda bırakır.';

create or replace function public.classify_visitor_session()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cls jsonb;
  v_ua  text;
begin
  v_ua := lower(coalesce(new.user_agent, ''));
  new.is_bot := v_ua ~ '(bot|spider|crawl|headless|python|curl|wget|okhttp|go-http|node-fetch|java/|phantom|puppeteer|selenium|playwright|scrapy|httpclient|postman|lighthouse|feedFetcher|dataforseo|ahrefs|semrush|dotbot|petalbot|sogou)';

  new.referrer     := nullif(btrim(coalesce(new.referrer, '')), '');
  new.source_query := nullif(btrim(coalesce(new.source_query, '')), '');
  new.utm_source   := nullif(btrim(coalesce(new.utm_source, '')), '');
  new.utm_medium   := nullif(btrim(coalesce(new.utm_medium, '')), '');
  new.utm_campaign := nullif(btrim(coalesce(new.utm_campaign, '')), '');

  -- Uygulama oturumlarında referrer olmaz; "içeriden açılış" ayrı bir kanaldır ki
  -- site trafiğinin sayısı ile karışmasın.
  if new.source = 'app' and new.referrer is null and new.utm_source is null then
    new.channel := 'app_open';
    new.sub_channel := null;
    new.referrer_host := null;
    return new;
  end if;

  v_cls := public.acquisition_classify(new.referrer, new.utm_source, new.utm_medium);
  new.channel := left(coalesce(v_cls ->> 'channel', 'unknown'), 40);
  new.sub_channel := nullif(left(coalesce(v_cls ->> 'sub_channel', ''), 120), '');
  new.referrer_host := nullif(left(coalesce(v_cls ->> 'referrer_host', ''), 120), '');
  return new;
end;
$$;

revoke all on function public.classify_visitor_session() from public, anon, authenticated;
grant execute on function public.classify_visitor_session() to service_role;

drop trigger if exists on_row_classify_visitor_source on public.visitor_sessions;
create trigger on_row_classify_visitor_source
  before insert or update of referrer, source_query, utm_source, utm_medium, utm_campaign
  on public.visitor_sessions
  for each row execute function public.classify_visitor_session();

create index if not exists visitor_sessions_web_channel_idx
  on public.visitor_sessions (channel, started_at desc)
  where source = 'web';
create index if not exists visitor_sessions_host_idx
  on public.visitor_sessions (referrer_host, started_at desc)
  where referrer_host is not null;
create index if not exists visitor_sessions_campaign_idx
  on public.visitor_sessions (utm_campaign)
  where utm_campaign is not null;

-- ---------------------------------------------------------------------------
-- 4) Geriye dönük doldurma — visitor_events.metadata → oturum kolonları
-- ---------------------------------------------------------------------------
create or replace function public.backfill_visitor_sources(
  p_days integer default 365,
  p_limit integer default 6000
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_since timestamptz;
  v_batch integer;
  v_first jsonb;
  v_touched integer := 0;
  v_left integer := 0;
begin
  v_since := now() - make_interval(days => least(greatest(coalesce(p_days, 365), 1), 3650));
  v_batch := least(greatest(coalesce(p_limit, 6000), 200), 20000);

  -- Oturum başına ilk sayfa görüntülemesinin ham yükü (referrer + sorgu dizesi).
  with first_pv as (
    select distinct on (e.session_id) e.session_id, e.metadata as md
    from public.visitor_events e
    where e.type = 'page_view'
    order by e.session_id, e.created_at asc
  ),
  picked as (
    select s.id, f.md
    from public.visitor_sessions s
    left join first_pv f on f.session_id = s.id
    where s.channel is null and s.started_at >= v_since
    order by s.started_at desc
    limit v_batch
  )
  update public.visitor_sessions s
     set referrer     = nullif(btrim(coalesce(f.md ->> 'referrer', '')), ''),
         source_query = nullif(btrim(coalesce(f.md ->> 'query', '')), ''),
         utm_source   = public.query_param(f.md ->> 'query', 'utm_source'),
         utm_medium   = public.query_param(f.md ->> 'query', 'utm_medium'),
         utm_campaign = public.query_param(f.md ->> 'query', 'utm_campaign')
    from picked f
   where s.id = f.id;

  get diagnostics v_touched = row_count;

  select count(*) into v_left
  from public.visitor_sessions
  where channel is null and started_at >= v_since;

  v_first := (
    select coalesce(
      jsonb_agg(jsonb_build_object('channel', c.channel, 'sessions', c.n) order by c.n desc),
      '[]'::jsonb
    )
    from (
      select coalesce(channel, '(islenmedi)') channel, count(*) n
      from public.visitor_sessions
      where started_at >= v_since
      group by 1
    ) c
  );

  return jsonb_build_object(
    'updated', v_touched,
    'remaining_unclassified', v_left,
    'since', v_since,
    'distribution', v_first
  );
end;
$$;

comment on function public.backfill_visitor_sources(p_days integer, p_limit integer) is
  'Geçmiş ziyaretçi oturumlarını ilk page_view yükünden sınıflandırır; tetikleyici kanalı türetir. Idempotent, p_limit kadar işler.';

revoke all on function public.backfill_visitor_sources(integer, integer) from public, anon, authenticated;
grant execute on function public.backfill_visitor_sources(integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 5) Panel RPC'si — kanal kırılımlı trafik özeti
-- ---------------------------------------------------------------------------
create or replace function public.admin_traffic_sources(
  p_from date default null,
  p_to date default null,
  p_source text default 'web',
  p_include_bots boolean default false
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_to    date := coalesce(p_to, (now() at time zone 'Europe/Istanbul')::date);
  v_from  date := coalesce(p_from, coalesce(p_to, (now() at time zone 'Europe/Istanbul')::date) - 6);
  v_start timestamptz;
  v_end   timestamptz;
  v_src   text := nullif(trim(coalesce(p_source, '')), '');
begin
  perform public.admin_require('activity.view');

  if v_from > v_to then
    v_to := v_from;
  end if;

  v_start := v_from::timestamp at time zone 'Europe/Istanbul';
  v_end := (v_to + 1)::timestamp at time zone 'Europe/Istanbul';

  return jsonb_build_object(
    'generated_at', now(),
    'from', v_from,
    'to', v_to,
    'days', (v_to - v_from + 1),
    'source', coalesce(v_src, 'all'),
    'include_bots', coalesce(p_include_bots, false),

    'totals', (
      select jsonb_build_object(
        'sessions', coalesce(count(*), 0),
        'visitors', coalesce(count(distinct s.visitor_key), 0),
        'bots', (
          select count(*) from public.visitor_sessions b
          where b.started_at >= v_start and b.started_at < v_end
            and (v_src is null or b.source = v_src)
            and b.is_bot
        )
      )
      from public.visitor_sessions s
      where s.started_at >= v_start and s.started_at < v_end
        and (v_src is null or s.source = v_src)
        and (coalesce(p_include_bots, false) or not s.is_bot)
    ),

    'channels', (
      with s as (
        select s0.id, s0.channel, s0.visitor_key,
               extract(epoch from (least(s0.last_seen_at, s0.started_at + interval '2 hours') - s0.started_at)) as dur
        from public.visitor_sessions s0
        where s0.started_at >= v_start and s0.started_at < v_end
          and (v_src is null or s0.source = v_src)
          and (coalesce(p_include_bots, false) or not s0.is_bot)
      ),
      ev as (
        select e.session_id,
               count(*) filter (where e.type = 'page_view') as views,
               count(*) filter (where e.name = 'store_click') as clicks
        from public.visitor_events e
        where e.created_at >= v_start and e.created_at < v_end
          and e.session_id in (select id from s)
        group by 1
      )
      select coalesce(
        jsonb_agg(jsonb_build_object(
          'channel', c.channel,
          'visitors', c.visitors,
          'sessions', c.sessions,
          'views', c.views,
          'store_clicks', c.clicks,
          'one_page_sessions', c.bounce,
          'avg_seconds', c.avg_seconds,
          'share', c.share
        ) order by c.visitors desc),
        '[]'::jsonb
      )
      from (
        select coalesce(s.channel, 'unknown') channel,
               count(distinct s.visitor_key) visitors,
               count(*) sessions,
               coalesce(sum(ev.views), 0) views,
               coalesce(sum(ev.clicks), 0) clicks,
               count(*) filter (where coalesce(ev.views, 0) <= 1) bounce,
               round(avg(nullif(s.dur, 0))::numeric, 1) avg_seconds,
               round((100.0 * count(*) / nullif(sum(count(*)) over (), 0))::numeric, 1) share
        from s
        left join ev on ev.session_id = s.id
        group by 1
      ) c
    ),

    'ai', (
      with s as (
        select s0.id, s0.sub_channel, s0.visitor_key
        from public.visitor_sessions s0
        where s0.started_at >= v_start and s0.started_at < v_end
          and s0.channel = 'ai_assistant'
          and (v_src is null or s0.source = v_src)
          and (coalesce(p_include_bots, false) or not s0.is_bot)
      )
      select coalesce(
        jsonb_build_object(
          'visitors', (select count(distinct visitor_key) from s),
          'sessions', (select count(*) from s),
          'assistants', coalesce((
            select jsonb_agg(jsonb_build_object('assistant', a.sub_channel, 'visitors', a.visitors, 'sessions', a.sessions) order by a.visitors desc)
            from (
              select coalesce(sub_channel, 'other_ai') sub_channel,
                     count(distinct visitor_key) visitors,
                     count(*) sessions
              from s group by 1
            ) a
          ), '[]'::jsonb)
        ),
        'null'::jsonb
      )
    ),

    'hosts', (
      select coalesce(
        jsonb_agg(jsonb_build_object('host', h.host, 'visitors', h.visitors, 'sessions', h.sessions) order by h.visitors desc),
        '[]'::jsonb
      )
      from (
        select s.referrer_host host,
               count(distinct s.visitor_key) visitors,
               count(*) sessions
        from public.visitor_sessions s
        where s.started_at >= v_start and s.started_at < v_end
          and s.referrer_host is not null
          and (v_src is null or s.source = v_src)
          and (coalesce(p_include_bots, false) or not s.is_bot)
        group by 1
        order by 2 desc
        limit 15
      ) h
    ),

    'campaigns', (
      select coalesce(
        jsonb_agg(jsonb_build_object(
          'utm_source', u.utm_source,
          'utm_medium', u.utm_medium,
          'utm_campaign', u.utm_campaign,
          'channel', u.channel,
          'sessions', u.sessions
        ) order by u.sessions desc),
        '[]'::jsonb
      )
      from (
        select s.utm_source, s.utm_medium, s.utm_campaign,
               coalesce(s.channel, 'unknown') channel,
               count(*) sessions
        from public.visitor_sessions s
        where s.started_at >= v_start and s.started_at < v_end
          and s.utm_source is not null
          and (v_src is null or s.source = v_src)
          and (coalesce(p_include_bots, false) or not s.is_bot)
        group by 1, 2, 3, 4
        order by 5 desc
        limit 15
      ) u
    ),

    'trend', (
      select coalesce(
        jsonb_agg(jsonb_build_object('day', t.visit_day, 'channel', t.channel, 'visitors', t.visitors) order by t.visit_day asc),
        '[]'::jsonb
      )
      from (
        select (s.started_at at time zone 'Europe/Istanbul')::date visit_day,
               coalesce(s.channel, 'unknown') channel,
               count(distinct s.visitor_key) visitors
        from public.visitor_sessions s
        where s.started_at >= v_start and s.started_at < v_end
          and (v_src is null or s.source = v_src)
          and (coalesce(p_include_bots, false) or not s.is_bot)
        group by 1, 2
      ) t
    ),

    'pages', (
      select coalesce(
        jsonb_agg(jsonb_build_object('channel', p.channel, 'page', p.page, 'sessions', p.sessions) order by p.channel asc, p.sessions desc),
        '[]'::jsonb
      )
      from (
        select coalesce(s.channel, 'unknown') channel,
               coalesce(s.entry_page, '/') page,
               count(*) sessions,
               row_number() over (partition by coalesce(s.channel, 'unknown') order by count(*) desc) rn
        from public.visitor_sessions s
        where s.started_at >= v_start and s.started_at < v_end
          and (v_src is null or s.source = v_src)
          and (coalesce(p_include_bots, false) or not s.is_bot)
        group by 1, 2
      ) p
      where p.rn <= 5
    ),

    'store_clicks', (
      select coalesce(
        jsonb_agg(jsonb_build_object('store', k.store, 'clicks', k.clicks, 'sessions', k.sessions) order by k.clicks desc),
        '[]'::jsonb
      )
      from (
        select e.metadata ->> 'store' store,
               count(*) clicks,
               count(distinct e.session_id) sessions
        from public.visitor_events e
        where e.name = 'store_click' and e.created_at >= v_start and e.created_at < v_end
        group by 1
      ) k
    ),

    'signups', (
      select coalesce(
        jsonb_agg(jsonb_build_object('channel', g.channel, 'users', g.users) order by g.users desc),
        '[]'::jsonb
      )
      from (
        select coalesce(a.channel, 'unknown') channel, count(*) users
        from public.user_acquisition a
        where a.created_at >= v_start and a.created_at < v_end
        group by 1
      ) g
    ),

    'signup_total', (
      select count(*) from public.profiles
      where created_at >= v_start and created_at < v_end
    )
  );
end;
$$;

revoke all on function public.admin_traffic_sources(date, date, text, boolean) from public;
grant execute on function public.admin_traffic_sources(date, date, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Mevcut admin RPC'lerine kanal süzgesi ve alanları
-- ---------------------------------------------------------------------------
drop function if exists public.admin_activity_sessions(text, text, boolean, integer, integer);

create or replace function public.admin_activity_sessions(
  p_source text default null,
  p_search text default null,
  p_active boolean default null,
  p_channel text default null,
  p_include_bots boolean default false,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_source text := nullif(trim(coalesce(p_source, '')), '');
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_channel text := nullif(trim(coalesce(p_channel, '')), '');
  v_active_since timestamptz := now() - interval '2 minutes';
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('activity.view');

  select count(*) into v_total
  from public.visitor_sessions s
  left join public.profiles p on p.id = s.user_id
  where (v_source is null or s.source = v_source)
    and (v_channel is null or coalesce(s.channel, 'unknown') = v_channel)
    and (coalesce(p_include_bots, false) or not s.is_bot)
    and (
      v_search is null
      or s.visitor_key ilike '%' || v_search || '%'
      or coalesce(p.username, '') ilike '%' || v_search || '%'
      or coalesce(s.country, '') ilike '%' || v_search || '%'
      or coalesce(s.current_page, '') ilike '%' || v_search || '%'
      or coalesce(s.os_name, '') ilike '%' || v_search || '%'
      or coalesce(s.device_model, '') ilike '%' || v_search || '%'
      or coalesce(s.referrer, '') ilike '%' || v_search || '%'
      or coalesce(s.referrer_host, '') ilike '%' || v_search || '%'
      or coalesce(s.channel, '') ilike '%' || v_search || '%'
      or coalesce(s.sub_channel, '') ilike '%' || v_search || '%'
      or coalesce(s.utm_campaign, '') ilike '%' || v_search || '%'
    )
    and (
      p_active is null
      or (p_active and s.ended_at is null and s.last_seen_at >= v_active_since)
      or (not p_active and not (s.ended_at is null and s.last_seen_at >= v_active_since))
    );

  select coalesce(
    jsonb_agg(row_to_json(t)::jsonb order by t.started_at desc),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      s.id,
      s.source,
      s.user_id,
      p.username,
      p.first_name,
      p.last_name,
      s.visitor_key,
      s.country,
      s.city,
      s.platform,
      s.os_name,
      s.os_version,
      s.device_model,
      s.app_version,
      s.browser,
      s.entry_page,
      s.current_page,
      s.user_agent,
      s.started_at,
      s.last_seen_at,
      s.ended_at,
      s.referrer,
      s.referrer_host,
      s.source_query,
      s.utm_source,
      s.utm_medium,
      s.utm_campaign,
      s.channel,
      s.sub_channel,
      s.is_bot,
      (s.ended_at is null and s.last_seen_at >= v_active_since) as is_active,
      (
        select count(*) from public.visitor_sessions s2
        where s2.visitor_key = s.visitor_key and s2.source = s.source
      ) as visit_count
    from public.visitor_sessions s
    left join public.profiles p on p.id = s.user_id
    where (v_source is null or s.source = v_source)
      and (v_channel is null or coalesce(s.channel, 'unknown') = v_channel)
      and (coalesce(p_include_bots, false) or not s.is_bot)
      and (
        v_search is null
        or s.visitor_key ilike '%' || v_search || '%'
        or coalesce(p.username, '') ilike '%' || v_search || '%'
        or coalesce(s.country, '') ilike '%' || v_search || '%'
        or coalesce(s.current_page, '') ilike '%' || v_search || '%'
        or coalesce(s.os_name, '') ilike '%' || v_search || '%'
        or coalesce(s.device_model, '') ilike '%' || v_search || '%'
        or coalesce(s.referrer, '') ilike '%' || v_search || '%'
        or coalesce(s.referrer_host, '') ilike '%' || v_search || '%'
        or coalesce(s.channel, '') ilike '%' || v_search || '%'
        or coalesce(s.sub_channel, '') ilike '%' || v_search || '%'
        or coalesce(s.utm_campaign, '') ilike '%' || v_search || '%'
      )
      and (
        p_active is null
        or (p_active and s.ended_at is null and s.last_seen_at >= v_active_since)
        or (not p_active and not (s.ended_at is null and s.last_seen_at >= v_active_since))
      )
    order by s.started_at desc
    limit v_limit
    offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_activity_sessions(text, text, boolean, text, boolean, integer, integer) from public;
grant execute on function public.admin_activity_sessions(text, text, boolean, text, boolean, integer, integer) to authenticated;

-- Zaman çizelgesi: oturumun kaynak alanları + olay bazında mağaza tıklaması özeti.
create or replace function public.admin_activity_timeline(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_session jsonb;
  v_events jsonb;
  v_recent jsonb;
begin
  perform public.admin_require('activity.view');

  select jsonb_build_object(
    'id', s.id,
    'source', s.source,
    'user_id', s.user_id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'user_agent', s.user_agent,
    'visitor_key', s.visitor_key,
    'country', s.country,
    'city', s.city,
    'platform', s.platform,
    'os_name', s.os_name,
    'os_version', s.os_version,
    'device_model', s.device_model,
    'app_version', s.app_version,
    'browser', s.browser,
    'entry_page', s.entry_page,
    'current_page', s.current_page,
    'referrer', s.referrer,
    'referrer_host', s.referrer_host,
    'source_query', s.source_query,
    'utm_source', s.utm_source,
    'utm_medium', s.utm_medium,
    'utm_campaign', s.utm_campaign,
    'channel', s.channel,
    'sub_channel', s.sub_channel,
    'is_bot', s.is_bot,
    'started_at', s.started_at,
    'last_seen_at', s.last_seen_at,
    'ended_at', s.ended_at,
    'visit_count', (
      select count(*) from public.visitor_sessions s2
      where s2.visitor_key = s.visitor_key and s2.source = s.source
    ),
    'acquisition', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'channel', a.channel,
        'sub_channel', a.sub_channel,
        'utm_source', a.utm_source,
        'agency_code', a.agency_code,
        'created_at', a.created_at
      )), '[]'::jsonb)
      from public.user_acquisition a
      where a.user_id = s.user_id
    )
  )
  into v_session
  from public.visitor_sessions s
  left join public.profiles p on p.id = s.user_id
  where s.id = p_session_id;

  if v_session is null then
    raise exception 'session_not_found';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'type', e.type,
        'name', e.name,
        'page', e.page,
        'duration_ms', e.duration_ms,
        'metadata', e.metadata,
        'created_at', e.created_at
      )
      order by e.created_at asc, e.id asc
    ),
    '[]'::jsonb
  )
  into v_events
  from public.visitor_events e
  where e.session_id = p_session_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'started_at', r.started_at,
        'last_seen_at', r.last_seen_at,
        'ended_at', r.ended_at,
        'current_page', r.current_page,
        'country', r.country,
        'channel', r.channel
      )
      order by r.started_at desc
    ),
    '[]'::jsonb
  )
  into v_recent
  from (
    select s2.id, s2.started_at, s2.last_seen_at, s2.ended_at, s2.current_page, s2.country, s2.channel
    from public.visitor_sessions s2
    where s2.visitor_key = (v_session ->> 'visitor_key')
      and s2.source = (v_session ->> 'source')
    order by s2.started_at desc
    limit 10
  ) r;

  return jsonb_build_object(
    'session', v_session,
    'events', v_events,
    'recent_sessions', v_recent
  );
end;
$$;

revoke all on function public.admin_activity_timeline(uuid) from public;
grant execute on function public.admin_activity_timeline(uuid) to authenticated;

-- Genel özet: bugünün kanal kırılımı ve bugün kaç kişinin yapay zekâ asistanından geldiği.
create or replace function public.admin_activity_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
  v_active_since timestamptz := now() - interval '2 minutes';
begin
  perform public.admin_require('activity.view');

  return jsonb_build_object(
    'generated_at', now(),
    'active_now', (
      select count(*) from public.visitor_sessions
      where ended_at is null and last_seen_at >= v_active_since
    ),
    'active_app', (
      select count(*) from public.visitor_sessions
      where source = 'app' and ended_at is null and last_seen_at >= v_active_since
    ),
    'active_web', (
      select count(*) from public.visitor_sessions
      where source = 'web' and ended_at is null and last_seen_at >= v_active_since
    ),
    'today_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where started_at >= v_day_start
    ),
    'today_app_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'app' and started_at >= v_day_start
    ),
    'today_web_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'web' and started_at >= v_day_start
    ),
    'today_web_human', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'web' and not is_bot and started_at >= v_day_start
    ),
    'today_ai_visitors', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'web' and not is_bot and channel = 'ai_assistant' and started_at >= v_day_start
    ),
    'today_sessions', (
      select count(*) from public.visitor_sessions
      where started_at >= v_day_start
    ),
    'today_channels', (
      select coalesce(
        jsonb_agg(jsonb_build_object('channel', c.channel, 'visitors', c.visitors) order by c.visitors desc),
        '[]'::jsonb
      )
      from (
        select coalesce(channel, 'unknown') channel, count(distinct visitor_key) visitors
        from public.visitor_sessions
        where source = 'web' and not is_bot and started_at >= v_day_start
        group by 1
      ) c
    ),
    'total_app_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'app'
    ),
    'total_web_unique', (
      select count(distinct visitor_key) from public.visitor_sessions
      where source = 'web'
    ),
    'total_sessions', (
      select count(*) from public.visitor_sessions
    ),
    'unclassified_sessions', (
      select count(*) from public.visitor_sessions
      where channel is null
    ),
    'new_members_today', (
      select count(*) from public.profiles
      where created_at >= v_day_start
    )
  );
end;
$$;

revoke all on function public.admin_activity_overview() from public;
grant execute on function public.admin_activity_overview() to authenticated;

notify pgrst, 'reload schema';

commit;
