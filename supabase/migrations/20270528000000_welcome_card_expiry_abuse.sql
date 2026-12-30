-- Hoş geldin kartı: süre sınırı, süresi dolunca geri alma + bilgilendirme ve
-- adminde kartı kullanan hesapların kötüye kullanım incelemesi.
--
-- 1) Kart, kayıttan itibaren welcome_call_settings.card_valid_hours (varsayılan
--    2 saat; yönetimden 1-72 arası değiştirilebilir) boyunca geçerlidir.
--    Süre içinde harcanmayan (kullanılmayan) kart geri alınır: varsa hak satırı
--    'expired' olur, yeniden açılmaz. Kartı olan yeni hesaba bir kez in-app +
--    push bildirimi gider ("hoş geldin kartın geri alındı").
--    - welcome_call_state_at(p_user, p_callee, p_at): uygunluğu verilen ana
--      göre değerlendiren iç fonksiyon; welcome_call_state bunu now() ile
--      çağıran ince sarmalayıcıdır (dış imza değişmedi).
--    - welcome_call_expire_cards(): 5 dakikada bir pg_cron ile çalışır.
--      Özellik bayrağı (calls.welcome_minutes) veya ayar kapalıyken hiçbir şey
--      yapmaz: "istediğimiz zaman kapatırız" anahtarı korunur.
--    - Süresi dolan ve yanıtlanmamış rezervasyonlar da 'expired' olur; canlı
--      (çalan/konuşulan) aramaya dokunulmaz.
-- 2) Admin:
--    - admin_list_welcome_card_users: kartı kullanan (consumed) hesaplar ve
--      kötüye kullanım işaretleri (aynı cihaz paylaşımı, aynı cevaplayan,
--      arayan = cevaplayan cihazı, risk tavanı aşımı, cihaz kümesi).
--    - admin_welcome_call_summary: süresi dolan / işaretli hesap sayıları.
--    - admin_update_welcome_call_settings: p_card_valid_hours parametresi.
-- 3) welcome_call_card_holders ön elemesi kart geçerlilik penceresini kullanır.
--
-- Geri alma (uygulanmışsa):
--   - cron: select cron.unschedule('welcome_call_expire_cards');
--   - admin_update_welcome_call_settings eski imzaya döner.
-- Veri kaybı olmadan geri alınabilmesi için yeni kolonlar sadece eklenir.
begin;

-- ---------------------------------------------------------------------------
-- 1) Ayar ve durum şeması
-- ---------------------------------------------------------------------------
alter table public.welcome_call_settings
  add column if not exists card_valid_hours smallint not null default 2;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'welcome_call_settings_card_valid_hours_check'
  ) then
    alter table public.welcome_call_settings
      add constraint welcome_call_settings_card_valid_hours_check
      check (card_valid_hours between 1 and 72);
  end if;
end $$;

comment on column public.welcome_call_settings.card_valid_hours is
  'Hoş geldin kartının kayıttan itibaren geçerlilik süresi (saat). Süre içinde kullanılmayan kart geri alınır ve kişiye bilgi verilir.';

alter table public.welcome_call_grants
  drop constraint if exists welcome_call_grants_status_check;
alter table public.welcome_call_grants
  add constraint welcome_call_grants_status_check
  check (status in ('available', 'reserved', 'consumed', 'expired'));

comment on table public.welcome_call_grants is
  'Hoş geldin araması hakkı: durum (available/reserved/consumed/expired), hakkın bağlandığı arama, cihaz anahtarları ve aranan kişiye yazılan hediye kaydı.';

-- ---------------------------------------------------------------------------
-- 2) Uygunluk durumu (zaman çapalı iç sürüm) + kart geçerlilik penceresi
-- ---------------------------------------------------------------------------
create or replace function public.welcome_call_state_at(
  p_user_id uuid,
  p_callee_id uuid default null,
  p_at timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
declare
  v_now timestamptz := coalesce(p_at, now());
  v_cfg public.welcome_call_settings;
  v_grant public.welcome_call_grants;
  v_created timestamptz;
  v_email text;
  v_keys text[];
  v_install_keys text[];
  v_cluster_keys text[];
  v_callee_keys text[];
  v_other_keys text[];
  v_risk jsonb;
  v_install_used integer := 0;
  v_cluster_today integer := 0;
  v_bonus_today bigint := 0;
  v_score integer := 0;
  v_reasons text[] := '{}';
begin
  select * into v_cfg from public.welcome_call_settings where id = true;
  if v_cfg is null then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0, 'bonus_minor', 0,
      'reasons', array['ayar-tanimli']::text[]
    );
  end if;

  if not v_cfg.enabled or v_cfg.free_minutes <= 0
     or not public.feature_enabled('calls.welcome_minutes') then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0, 'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['kapali']::text[]
    );
  end if;

  if p_user_id is null then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0, 'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['hesap-yok']::text[]
    );
  end if;

  select * into v_grant from public.welcome_call_grants where user_id = p_user_id;

  select u.created_at, u.email
    into v_created, v_email
    from auth.users u
   where u.id = p_user_id;

  if v_created is null then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0, 'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['hesap-yok']::text[]
    );
  end if;

  -- Hak tek seferliktir: kullanılan hesap için başka arama hakkı doğmaz.
  if v_grant.user_id is not null and v_grant.status = 'consumed' then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0,
      'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['hak-kullanildi']::text[],
      'grant_status', v_grant.status,
      'used_at', v_grant.used_at,
      'call_id', v_grant.call_id
    );
  end if;

  -- Süresi içinde kullanılmayıp geri alınan (expired) kart yeniden açılmaz.
  if v_grant.user_id is not null and v_grant.status = 'expired' then
    return jsonb_build_object(
      'eligible', false, 'minutes', 0,
      'bonus_minor', v_cfg.bonus_minor,
      'reasons', array['kart-suresi-doldu']::text[],
      'grant_status', v_grant.status,
      'used_at', v_grant.used_at,
      'call_id', v_grant.call_id
    );
  end if;

  v_keys := public.welcome_call_device_keys(p_user_id);
  v_install_keys := coalesce(array(
    select k from unnest(v_keys) k where left(k, 2) in ('i:', 's:')
  ), '{}'::text[]);
  v_cluster_keys := coalesce(array(
    select k from unnest(v_keys) k where left(k, 2) in ('h:', 'w:')
  ), '{}'::text[]);

  -- a) kart geçerlilik penceresi: kayıttan itibaren card_valid_hours (en fazla
  --    max_account_age_hours) boyunca geçerlidir; süre dolunca kart geri alınır.
  if v_created < v_now - make_interval(hours => v_cfg.card_valid_hours) then
    v_reasons := v_reasons || array['kart-suresi-doldu'];
  elsif v_created < v_now - make_interval(hours => v_cfg.max_account_age_hours) then
    v_reasons := v_reasons || array['yas-penceresi'];
  end if;

  -- b) ajans kimliği ve ajans alt hesapları hoş geldin hakkı kullanamaz
  if public.account_is_agency_identity(p_user_id) then
    v_reasons := v_reasons || array['ajans-hesabi'];
  end if;

  -- c) yasakli/gizli hesaplar
  if not exists (
    select 1 from public.profiles_private pp
     where pp.user_id = p_user_id and pp.status = 'active'
  ) then
    v_reasons := v_reasons || array['hesap-aktif-degil'];
  end if;

  -- d) aynı kurulumda başka hesap hak kullandı mi
  if cardinality(v_install_keys) > 0 then
    select count(distinct g.user_id)::int into v_install_used
      from public.welcome_call_grants g
     where g.user_id <> p_user_id
       and g.device_keys && v_install_keys
       and g.created_at <= v_now;
    if v_install_used >= v_cfg.max_install_grants then
      v_reasons := v_reasons || array['ayni-kurulum'];
    end if;
  end if;

  -- e) çakışabilen donanim izleri gunluk sinirilir
  if cardinality(v_cluster_keys) > 0 then
    select count(distinct g.user_id)::int into v_cluster_today
      from public.welcome_call_grants g
     where g.user_id <> p_user_id
       and g.device_keys && v_cluster_keys
       and g.created_at >= date_trunc('day', v_now)
       and g.created_at <= v_now;
    if v_cluster_today >= v_cfg.max_cluster_per_day then
      v_reasons := v_reasons || array['cihaz-kumesi'];
    end if;
  end if;

  -- f) emulatör
  if exists (
    select 1 from public.user_device_stable st
     where st.user_id = p_user_id and coalesce(st.is_emulator, false)
  ) then
    v_reasons := v_reasons || array['emulator'];
  end if;

  -- g) kayit risk skoru (tek kullanimlik posta, metadata, oturum yokluğu vb.)
  v_risk := public.signup_account_risk_score(p_user_id);
  v_score := coalesce(nullif(v_risk ->> 'score', '')::integer, 0);
  if v_score > v_cfg.max_risk_score then
    v_reasons := v_reasons || array['kayit-riski'];
  end if;

  -- h) kendi kendine kazanci engelle: ayni cihazdaki iki hesap arasinda
  --    hos geldin aramasi ve 50 cent hediyesi islemez.
  if p_callee_id is not null and p_callee_id <> p_user_id then
    v_callee_keys := public.welcome_call_device_keys(p_callee_id);
    v_other_keys := coalesce(array(
      select k from unnest(v_keys) k
       where k in (select unnest(coalesce(v_callee_keys, '{}'::text[])))
    ), '{}'::text[]);
    if cardinality(v_other_keys) > 0 then
      v_reasons := v_reasons || array['aranan-ayni-cihaz'];
    end if;
  end if;

  -- i) gunluk platform butcesi (0 = sinirsiz)
  if v_cfg.daily_budget_minor > 0 then
    select coalesce(sum(bonus_minor), 0) into v_bonus_today
      from public.welcome_call_grants
     where status = 'consumed'
       and used_at >= date_trunc('day', v_now)
       and used_at <= v_now;
    if v_bonus_today + v_cfg.bonus_minor > v_cfg.daily_budget_minor then
      v_reasons := v_reasons || array['gunluk-butce'];
    end if;
  end if;

  return jsonb_build_object(
    'eligible', cardinality(v_reasons) = 0,
    'minutes', case when cardinality(v_reasons) = 0 then v_cfg.free_minutes else 0 end,
    'bonus_minor', v_cfg.bonus_minor,
    'reasons', v_reasons,
    'grant_status', coalesce(v_grant.status, 'yok'),
    'risk_score', v_score,
    'risk_reasons', coalesce(v_risk -> 'reasons', '[]'::jsonb),
    'email_domain', public.email_domain_of(v_email),
    'device_keys', v_keys,
    'install_key', (select k from unnest(v_install_keys) k limit 1),
    'account_created_at', v_created,
    'account_age_hours', floor(extract(epoch from (v_now - v_created)) / 3600)::integer,
    'expires_at', v_created + make_interval(hours => least(v_cfg.max_account_age_hours, v_cfg.card_valid_hours)),
    'card_valid_hours', v_cfg.card_valid_hours,
    'install_used', v_install_used,
    'cluster_today', v_cluster_today,
    'bonus_today', v_bonus_today,
    'grant_call_id', v_grant.call_id
  );
end $$;

-- Dış sarmalayıcı: mevcut imza ve yetkiler korunur, zaman çapası now()'dur.
create or replace function public.welcome_call_state(p_user_id uuid, p_callee_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
  select public.welcome_call_state_at(p_user_id, p_callee_id, now());
$$;

-- ---------------------------------------------------------------------------
-- 3) Kart rozeti (welcome_call_card_holders) ön elemesi yeni pencereyi kullanır
-- ---------------------------------------------------------------------------
create or replace function public.welcome_call_card_holders(p_user_ids uuid[])
returns uuid[]
language plpgsql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cfg public.welcome_call_settings;
  v_candidates uuid[];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_ids is null or cardinality(p_user_ids) = 0 then
    return '{}'::uuid[];
  end if;

  select * into v_cfg from public.welcome_call_settings where id = true;
  if v_cfg is null
     or not v_cfg.enabled
     or v_cfg.free_minutes <= 0
     or not public.feature_enabled('calls.welcome_minutes') then
    return '{}'::uuid[];
  end if;

  -- Ucuz ön eleme: yalnızca kart geçerlilik penceresi içindeki, hakkı
  -- tüketilmemiş/geri alınmamış, aktif hesaplar pahalı denetime girer.
  select coalesce(array_agg(c.id), '{}'::uuid[])
    into v_candidates
    from (
      select distinct gi.id
        from unnest(p_user_ids[1:100]) as gi(id)
        join auth.users u on u.id = gi.id
        join public.profiles_private pp on pp.user_id = gi.id and pp.status = 'active'
        left join public.welcome_call_grants wg on wg.user_id = gi.id
       where gi.id is not null
         and u.created_at >= now() - make_interval(hours => least(v_cfg.max_account_age_hours, v_cfg.card_valid_hours))
         and coalesce(wg.status, '') not in ('consumed', 'expired')
    ) c;

  if cardinality(v_candidates) = 0 then
    return '{}'::uuid[];
  end if;

  return coalesce((
    select array_agg(x.id)
      from unnest(v_candidates) as x(id)
     where coalesce((public.welcome_call_state(x.id, null) ->> 'eligible')::boolean, false)
  ), '{}'::uuid[]);
end $$;

comment on function public.welcome_call_card_holders(uuid[]) is
  'Verilen kimliklerden şu an geçerli hoş geldin (2 dk) kartı olanların listesi; pencere rozeti için.';

revoke execute on function public.welcome_call_card_holders(uuid[]) from public, anon;
grant execute on function public.welcome_call_card_holders(uuid[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) Kartın süresi dolunca bilgilendirme + geri alma işi
-- ---------------------------------------------------------------------------
create or replace function public.welcome_call_notify_card_expired(
  p_user_id uuid,
  p_hours integer,
  p_minutes integer
)
returns void
language plpgsql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if p_user_id is null then
    return;
  end if;
  -- Aynı hesaba ikinci kez "kartın geri alındı" bildirimi yazılmaz.
  if exists (
    select 1 from public.notifications n
     where n.user_id = p_user_id
       and n.kind = 'system'
       and n.data ->> 'publisher_kind' = 'welcome_card_expired'
  ) then
    return;
  end if;

  perform public.publisher_notify(
    p_user_id,
    'welcome_card_expired',
    'Hoş geldin kartın geri alındı',
    p_minutes::text || ' dakika hoş geldin araması kartın ' || p_hours::text
      || ' saat içinde kullanılmadığı için geri alındı.',
    jsonb_build_object('free_minutes', p_minutes, 'card_valid_hours', p_hours),
    'welcome-card-expired:' || p_user_id::text,
    'Your welcome card was removed',
    'Your ' || p_minutes::text || '-minute welcome call card was removed because it was not used within '
      || p_hours::text || ' hours.'
  );
end $$;

create or replace function public.welcome_call_expire_cards(p_limit integer default 500)
returns jsonb
language plpgsql
volatile
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $$
declare
  v_cfg public.welcome_call_settings;
  v_now timestamptz := now();
  v_hours integer;
  v_window interval;
  v_expired_grants integer := 0;
  v_notified integer := 0;
  v_g record;
  v_u record;
  v_state jsonb;
  v_expired_at timestamptz;
begin
  -- Eşzamanlı iki çalışma aynı kişiye iki bildirim yazmasın.
  if not pg_try_advisory_xact_lock(hashtext('welcome_call_expire_cards')) then
    return jsonb_build_object('skipped', 'busy');
  end if;

  select * into v_cfg from public.welcome_call_settings where id = true;
  -- Özellik bayrağı veya ayar kapalıyken iş yapılmaz: yönetim kapatınca
  -- kartlar dağıtılmaz, süre işi de çalışmaz.
  if v_cfg is null
     or not v_cfg.enabled
     or v_cfg.free_minutes <= 0
     or not public.feature_enabled('calls.welcome_minutes')
     or coalesce(v_cfg.card_valid_hours, 0) <= 0 then
    return jsonb_build_object('skipped', 'off');
  end if;

  v_hours := v_cfg.card_valid_hours;
  v_window := make_interval(hours => v_hours);

  -- 1) Rezerve edilmiş/boşta bekleyen ve süresi dolmuş haklar geri alınır.
  --    Çalan ya da konuşulan (ringing/accepted) bir aramaya bağlı hak, arama
  --    bitince kendiliğinden çözülür (tüketilir ya da boşa döner).
  for v_g in
    select g.user_id, u.created_at as account_created
      from public.welcome_call_grants g
      join auth.users u on u.id = g.user_id
     where g.status in ('available', 'reserved')
       and u.created_at + v_window < v_now
       and (
         g.call_id is null
         or not exists (
           select 1 from public.calls c
            where c.id = g.call_id and c.status in ('ringing', 'accepted')
         )
       )
     order by u.created_at
     limit greatest(least(coalesce(p_limit, 500), 2000), 1)
  loop
    update public.welcome_call_grants
       set status = 'expired', updated_at = v_now
     where user_id = v_g.user_id
       and status in ('available', 'reserved');
    if found then
      v_expired_grants := v_expired_grants + 1;
      v_expired_at := v_g.account_created + v_window;
      -- Altı saatten uzun süredir dolmuş eski kayıtlar sessizce kapatılır
      -- (ilk açılışta geçmiş hesaplara toplu bildirim gitmez).
      if v_now - v_expired_at <= interval '6 hours'
         and exists (
           select 1 from public.profiles_private pp
            where pp.user_id = v_g.user_id and pp.status = 'active'
         ) then
        perform public.welcome_call_notify_card_expired(v_g.user_id, v_hours, v_cfg.free_minutes);
        v_notified := v_notified + 1;
      end if;
    end if;
  end loop;

  -- 2) Hiç arama denememiş (hak satırı olmayan) yeni hesaplardan kart
  --    penceresi yeni kapananlar: süre bitiş anındaki uygunluğa göre kartı
  --    olanlara geri alındığı bildirilir. Son 45 dakikalık bitişler taranır
  --    (cron gecikirse kaçmaz), bildirim tekrarı kendiliğinden engellenir.
  for v_u in
    select u.id, u.created_at
      from auth.users u
     where u.created_at + v_window < v_now
       and u.created_at + v_window >= v_now - interval '45 minutes'
       and not exists (select 1 from public.welcome_call_grants g where g.user_id = u.id)
       and not exists (
         select 1 from public.notifications n
          where n.user_id = u.id
            and n.kind = 'system'
            and n.data ->> 'publisher_kind' = 'welcome_card_expired'
       )
     order by u.created_at
     limit greatest(least(coalesce(p_limit, 500), 2000), 1)
  loop
    v_expired_at := v_u.created_at + v_window;
    v_state := public.welcome_call_state_at(v_u.id, null, v_expired_at - interval '1 second');
    if coalesce((v_state ->> 'eligible')::boolean, false) then
      perform public.welcome_call_notify_card_expired(v_u.id, v_hours, v_cfg.free_minutes);
      v_notified := v_notified + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'skipped', false,
    'expired_grants', v_expired_grants,
    'notified', v_notified
  );
end $$;

comment on function public.welcome_call_expire_cards(integer) is
  'Süresi dolan hoş geldin kartlarını geri alır (status=expired) ve sahibine bir kez bildirim yazar; bayrak kapalıyken çalışmaz.';

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron kurulu değil; welcome_call_expire_cards zamanlanmadı.';
    return;
  end if;
  begin
    perform cron.unschedule('welcome_call_expire_cards');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'welcome_call_expire_cards',
    '*/5 * * * *',
    $job$select public.welcome_call_expire_cards();$job$
  );
exception when others then
  raise notice 'welcome_call_expire_cards zamanlanamadı: %', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- 5) Yönetim: ayar güncelleme (yeni p_card_valid_hours parametresi)
-- ---------------------------------------------------------------------------
drop function if exists public.admin_update_welcome_call_settings(
  boolean, integer, bigint, integer, integer, integer, integer, bigint, text
);

create or replace function public.admin_update_welcome_call_settings(
  p_enabled boolean default null,
  p_free_minutes integer default null,
  p_bonus_minor bigint default null,
  p_max_account_age_hours integer default null,
  p_max_install_grants integer default null,
  p_max_cluster_per_day integer default null,
  p_max_risk_score integer default null,
  p_daily_budget_minor bigint default null,
  p_reason text default null,
  p_card_valid_hours integer default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_before jsonb;
  v_after jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select to_jsonb(s) - 'updated_by'
    into v_before
    from public.welcome_call_settings s
   where s.id = true;

  -- Para birimi karisikligini engelle: degerler ABD senti (50 = 0,50 $).
  if p_bonus_minor is not null and p_bonus_minor not between 0 and 100000 then
    raise exception 'bonus_minor_usd_cents_0_100000';
  end if;
  if p_daily_budget_minor is not null and p_daily_budget_minor not between 0 and 100000000 then
    raise exception 'daily_budget_minor_usd_cents_0_100000000';
  end if;
  if p_card_valid_hours is not null and p_card_valid_hours not between 1 and 72 then
    raise exception 'card_valid_hours_1_72';
  end if;

  update public.welcome_call_settings s
     set enabled = coalesce(p_enabled, s.enabled),
         free_minutes = coalesce(nullif(p_free_minutes, -1)::smallint, s.free_minutes),
         bonus_minor = coalesce(p_bonus_minor, s.bonus_minor),
         max_account_age_hours = coalesce(p_max_account_age_hours, s.max_account_age_hours),
         max_install_grants = coalesce(nullif(p_max_install_grants, -1)::smallint, s.max_install_grants),
         max_cluster_per_day = coalesce(nullif(p_max_cluster_per_day, -1)::smallint, s.max_cluster_per_day),
         max_risk_score = coalesce(nullif(p_max_risk_score, -1)::smallint, s.max_risk_score),
         daily_budget_minor = coalesce(p_daily_budget_minor, s.daily_budget_minor),
         card_valid_hours = coalesce(p_card_valid_hours::smallint, s.card_valid_hours),
         updated_at = now(),
         updated_by = v_uid
   where s.id = true
   returning to_jsonb(s) - 'updated_by' into v_after;

  -- Her ayar degisikligi denetim kaydina yazilir (onceki/sonraki degerler).
  perform public.finance_admin_audit(
    'welcome_call_settings_update',
    'welcome_call_settings',
    'true',
    v_before,
    v_after,
    nullif(btrim(coalesce(p_reason, '')), '')
  );

  return v_after;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 6) Yönetim: kartı kullanan hesaplar + kötüye kullanım işaretleri
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_welcome_card_users(
  p_limit integer default 100,
  p_only_flagged boolean default false
)
returns table(
  user_id uuid,
  username text,
  email text,
  account_status text,
  account_created_at timestamptz,
  used_at timestamptz,
  age_at_use_minutes integer,
  minutes smallint,
  bonus_minor bigint,
  bonus_paid boolean,
  welcome_coins integer,
  charged_coins integer,
  end_reason text,
  call_id uuid,
  callee_id uuid,
  callee_username text,
  callee_welcome_calls bigint,
  device_shared_accounts integer,
  cluster_shared_accounts integer,
  same_device_callee boolean,
  risk_score integer,
  flags text[]
)
language plpgsql
stable
security definer
set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  v_max_risk integer := coalesce((select s.max_risk_score from public.welcome_call_settings s where s.id = true), 0);
  v_max_cluster integer := coalesce((select s.max_cluster_per_day from public.welcome_call_settings s where s.id = true), 4);
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with base as (
    select g.user_id,
           g.used_at,
           g.minutes,
           g.bonus_minor,
           (g.bonus_ledger_id is not null) as bonus_paid,
           g.device_keys,
           coalesce(nullif(g.snapshot ->> 'risk_score', '')::integer, 0) as risk_score,
           g.call_id,
           u.created_at as account_created_at,
           c.callee_id,
           c.end_reason::text as end_reason,
           coalesce(cc.welcome_coins, 0) as welcome_coins,
           coalesce(cc.charged_coins, 0) as charged_coins
      from public.welcome_call_grants g
      join auth.users u on u.id = g.user_id
      left join public.calls c on c.id = g.call_id
      left join public.call_charges cc on cc.call_id = g.call_id
     where g.status = 'consumed'
  ),
  calc as (
    select b.*,
           array(select k from unnest(b.device_keys) k where left(k, 2) in ('i:', 's:')) as install_keys,
           array(select k from unnest(b.device_keys) k where left(k, 2) in ('h:', 'w:')) as cluster_keys
      from base b
  ),
  enriched as (
    select c.*,
           (select count(distinct o.user_id)::integer
              from public.welcome_call_grants o
             where o.user_id <> c.user_id
               and o.device_keys && c.install_keys) as device_shared_accounts,
           (select count(distinct o.user_id)::integer
              from public.welcome_call_grants o
             where o.user_id <> c.user_id
               and o.device_keys && c.cluster_keys
               and o.created_at between coalesce(c.used_at, c.account_created_at) - interval '1 day'
                                     and coalesce(c.used_at, c.account_created_at) + interval '1 day')
            as cluster_shared_accounts,
           (select count(distinct o.user_id)::bigint
              from public.welcome_call_grants o
              join public.calls oc on oc.id = o.call_id
             where o.status = 'consumed'
               and c.callee_id is not null
               and oc.callee_id = c.callee_id) as callee_welcome_calls,
           (c.callee_id is not null
            and c.callee_id <> c.user_id
            and public.welcome_call_device_keys(c.user_id) && public.welcome_call_device_keys(c.callee_id))
            as same_device_callee
      from calc c
  ),
  flagged as (
    select e.*,
           array_remove(array[
             case when e.device_shared_accounts > 0 then 'ayni-cihaz' end,
             case when e.same_device_callee then 'ayni-cihaz-cevapci' end,
             case when e.callee_welcome_calls >= 3 then 'ayni-cevapci' end,
             case when e.risk_score > v_max_risk then 'riskli' end,
             case when e.cluster_shared_accounts >= v_max_cluster then 'cihaz-kumesi' end
           ], null) as flags
      from enriched e
  )
  select f.user_id,
         pr.username,
         u.email::text,
         coalesce(pp.status::text, 'active'),
         f.account_created_at,
         f.used_at,
         floor(extract(epoch from (f.used_at - f.account_created_at)) / 60)::integer,
         f.minutes,
         f.bonus_minor,
         f.bonus_paid,
         f.welcome_coins,
         f.charged_coins,
         f.end_reason,
         f.call_id,
         f.callee_id,
         cp.username,
         f.callee_welcome_calls,
         f.device_shared_accounts,
         f.cluster_shared_accounts,
         f.same_device_callee,
         f.risk_score,
         f.flags
    from flagged f
    join auth.users u on u.id = f.user_id
    left join public.profiles pr on pr.id = f.user_id
    left join public.profiles_private pp on pp.user_id = f.user_id
    left join public.profiles cp on cp.id = f.callee_id
   where (not coalesce(p_only_flagged, false)) or cardinality(f.flags) > 0
   order by (cardinality(f.flags) > 0) desc, f.used_at desc nulls last
   limit greatest(least(coalesce(p_limit, 100), 2000), 1);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 7) Yönetim özeti: süresi dolan ve işaretli hesap sayıları eklenir
-- ---------------------------------------------------------------------------
create or replace function public.admin_welcome_call_summary()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  out jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'updated_by' from public.welcome_call_settings s where s.id = true),
    'feature_enabled', public.feature_enabled('calls.welcome_minutes'),
    'grants_total', (select count(*) from public.welcome_call_grants),
    'grants_reserved', (select count(*) from public.welcome_call_grants where status = 'reserved'),
    'grants_available', (select count(*) from public.welcome_call_grants where status = 'available'),
    'grants_consumed', (select count(*) from public.welcome_call_grants where status = 'consumed'),
    'grants_expired', (select count(*) from public.welcome_call_grants where status = 'expired'),
    'expired_24h', (select count(*) from public.welcome_call_grants
                     where status = 'expired' and updated_at >= now() - interval '24 hours'),
    'card_users_total', (select count(*) from public.welcome_call_grants where status = 'consumed'),
    'card_users_24h', (select count(*) from public.welcome_call_grants
                        where status = 'consumed' and used_at >= now() - interval '24 hours'),
    'flagged_users', (select count(*) from public.admin_list_welcome_card_users(2000, true)),
    'bonus_minor_total', (select coalesce(sum(bonus_minor), 0) from public.welcome_call_grants where status = 'consumed'),
    'bonus_minor_today', (select coalesce(sum(bonus_minor), 0) from public.welcome_call_grants
                           where status = 'consumed' and used_at >= date_trunc('day', now())),
    'platform_coins_total', (select coalesce(sum(welcome_coins), 0) from public.call_charges),
    'covered_calls_7d', (select count(*) from public.calls
                          where coalesce(welcome_minutes, 0) > 0
                            and created_at > now() - interval '7 days'),
    'answered_welcome_calls_7d', (select count(*) from public.calls
                                   where coalesce(welcome_minutes, 0) > 0
                                     and answered_at is not null
                                     and created_at > now() - interval '7 days')
  ) into out;

  return out;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 8) Yetkiler
-- ---------------------------------------------------------------------------
revoke execute on function public.welcome_call_state_at(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.welcome_call_state_at(uuid, uuid, timestamptz) to service_role;

revoke execute on function public.welcome_call_notify_card_expired(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.welcome_call_notify_card_expired(uuid, integer, integer) to service_role;

revoke execute on function public.welcome_call_expire_cards(integer) from public, anon, authenticated;
grant execute on function public.welcome_call_expire_cards(integer) to service_role;

revoke execute on function public.admin_update_welcome_call_settings(
  boolean, integer, bigint, integer, integer, integer, integer, bigint, text, integer
) from public, anon, authenticated;
grant execute on function public.admin_update_welcome_call_settings(
  boolean, integer, bigint, integer, integer, integer, integer, bigint, text, integer
) to authenticated, service_role;

revoke execute on function public.admin_list_welcome_card_users(integer, boolean) from public, anon;
grant execute on function public.admin_list_welcome_card_users(integer, boolean) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270528000000', 'welcome_card_expiry_abuse')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
