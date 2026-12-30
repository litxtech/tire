-- Hoş geldin kartı süre dolumu bildirimi düzeltmesi.
--
-- Sorun: 20270528000000'deki welcome_call_expire_cards 2. döngüsü, hiç arama
-- denememiş hesaplara "kartın geri alındı" bildirimini, kartın o anda açık
-- olup olmadığına bakmadan yazıyordu. Bayrak kapalıyken kayıt olup penceresini
-- o dönemde dolduran hesaplar, bayrak açıldığı ilk çalışmada hiç
-- görmedikleri kart için bildirim aldı.
--
-- Düzeltme:
-- 1) welcome_call_settings.enabled_since: ayarın en son false->true olduğu an
--    (kapalıyken NULL). admin_update_welcome_call_settings bu alanı kendisi
--    günceller.
-- 2) welcome_call_expire_cards, 2. döngüde yalnızca TÜM geçerlilik penceresi
--    kart açıkken geçmiş hesapları (created_at >= enabled_since) ve özellik
--    bayrağının son açılışından sonra kayıt olanları bildirir. Pencere
--    ortasında açılan bayrak nedeniyle eksik görenlere yanlış bildirim gitmez.
-- 3) 1. döngü (gerçekten hak satırı oluşmuş, yani arama denemiş hesaplar)
--    aynı kalır; onlar kartı görmüştür.
--
-- Not: Bayrağın açılma anı feature_controls.updated_at'ten okunur; bu yüzden
-- admin_set_feature_control değişmez. Kartın fiilen dağıtıldığı an = ayarın ve
-- bayrağın en son açıldığı zamanın büyüğüdür.
begin;

alter table public.welcome_call_settings
  add column if not exists enabled_since timestamptz;

comment on column public.welcome_call_settings.enabled_since is
  'Kartın en son açıldığı an (enabled false iken NULL). Süre dolumu bildirimi bu andan önce kayıt olmuş hesaplara yazılmaz.';

update public.welcome_call_settings
   set enabled_since = updated_at
 where id = true
   and enabled
   and enabled_since is null;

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
  v_on_since timestamptz;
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

  -- Kartın fiilen dağıtılmaya başladığı an: ayarın ve özellik bayrağının en
  -- son açıldığı zamanın büyüğü. Bu andan önce kayıt olmuş (kartı hiç
  -- görmemiş olabilecek) hesaplara süre dolumu bildirimi yazılmaz.
  v_on_since := coalesce(greatest(
    v_cfg.enabled_since,
    (select fc.updated_at from public.feature_controls fc where fc.feature_key = 'calls.welcome_minutes')
  ), v_now);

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
  --    Yalnızca TÜM penceresi kart açıkken geçmiş hesaplar bildirilir:
  --    created_at >= v_on_since.
  for v_u in
    select u.id, u.created_at
      from auth.users u
     where u.created_at + v_window < v_now
       and u.created_at + v_window >= v_now - interval '45 minutes'
       and u.created_at >= v_on_since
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
    'notified', v_notified,
    'on_since', v_on_since
  );
end $$;

comment on function public.welcome_call_expire_cards(integer) is
  'Süresi dolan hoş geldin kartlarını geri alır (status=expired) ve yalnızca kartı fiilen görmüş/denemiş sahibine bir kez bildirim yazar; bayrak kapalıyken çalışmaz.';

-- Ayar güncelleme: enabled_since yalnızca false->true geçişinde tazelenir.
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
         enabled_since = case
           when coalesce(p_enabled, s.enabled) = false then null
           when not s.enabled or s.enabled_since is null then now()
           else s.enabled_since
         end,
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

revoke execute on function public.admin_update_welcome_call_settings(
  boolean, integer, bigint, integer, integer, integer, integer, bigint, text, integer
) from public, anon, authenticated;
grant execute on function public.admin_update_welcome_call_settings(
  boolean, integer, bigint, integer, integer, integer, integer, bigint, text, integer
) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270530000000', 'welcome_expiry_notify_guard')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
