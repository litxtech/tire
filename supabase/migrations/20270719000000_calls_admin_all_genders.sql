-- ---------------------------------------------------------------------------
-- Admin hesapları her cinsiyeti arayabilir.
--
-- Aktif admin_members kaydı olan (profili aktif) arayanlar için
-- calls.women_only_callees ve aynı cinsiyet yasağı atlanır; diğer tüm
-- çağrı kuralları (yaş, bakiye, engel, kısıt, canlı yayın, hız sınırı)
-- aynen geçerlidir. Canlıdaki create_call tanımı (pg_get_functiondef)
-- korunarak yalnızca admin muafiyeti eklenmiştir.
-- ---------------------------------------------------------------------------

begin;

CREATE OR REPLACE FUNCTION public.create_call(p_callee_id uuid)
 RETURNS calls
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_price smallint;
  v_call public.calls;
  v_state jsonb;
  v_welcome smallint := 0;
  v_caller_gender text;
  v_is_admin boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_callee_id is null then
    raise exception 'invalid_call';
  end if;
  if p_callee_id = v_uid then
    raise exception 'self_call';
  end if;

  -- Admin hesapları her cinsiyeti arayabilir (aktif admin_members kaydı).
  v_is_admin := public.is_admin_account(v_uid);

  if v_uid::text < p_callee_id::text then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
  else
    perform pg_advisory_xact_lock(hashtextextended(p_callee_id::text, 7));
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 7));
  end if;

  update public.calls
  set status = 'timeout', ended_at = now(), end_reason = 'timeout'
  where status = 'ringing'
    and created_at < now() - interval '45 seconds'
    and (
      caller_id in (v_uid, p_callee_id)
      or callee_id in (v_uid, p_callee_id)
    );

  if not exists (
    select 1
    from public.profiles_private pp
    left join public.age_verifications av on av.user_id = pp.user_id
    where pp.user_id = v_uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  ) then
    raise exception 'caller_unavailable';
  end if;

  -- Arayan kendi yayınındayken görüşme başlatamaz (kamera/ses çakışması).
  if public.user_is_live_host(v_uid) then
    raise exception 'caller_on_live';
  end if;

  -- Arayanın ikili cinsiyeti (keşifle aynı eşleme); bilinmiyorsa null kalır.
  select public.discovery_gender(cp.gender)
  into v_caller_gender
  from public.profiles cp
  where cp.id = v_uid;

  select p.price_per_minute
  into v_price
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.age_verifications av on av.user_id = p.id
  where p.id = p_callee_id
    and pp.status = 'active'
    and pp.birth_date <= (current_date - interval '18 years')::date
    and p.discoverable
    and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
    -- Yalnızca kadın, trans ve gay profiller aranabilir (female, trans_woman,
    -- trans_man, gay). Erkekler, lezbiyen/biseksüel, non-binary, diğer,
    -- belirtmek istemeyen ve cinsiyeti boş hesaplar aranamaz.
    -- Kapanış anahtarı: feature_controls 'calls.women_only_callees' (satır yoksa açık).
    -- Admin hesapları her cinsiyeti arayabilir.
    and (
      v_is_admin
      or not public.feature_enabled('calls.women_only_callees')
      or lower(coalesce(p.gender, '')) in ('female', 'trans_woman', 'trans_man', 'gay')
    )
    -- Aynı cinsiyet yasağı: kadın kadını, erkek erkeği arayamaz.
    and (
      v_is_admin
      or v_caller_gender is null
      or public.discovery_gender(p.gender) is distinct from v_caller_gender
    );

  if v_price is null then
    raise exception 'callee_unavailable';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_callee_id)
       or (b.blocker_id = p_callee_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  -- Sessiz kısıt: aranan kişi arayanı kısıtladıysa çağrı çalmaz, bildirim gitmez.
  if exists (
    select 1
    from public.user_contact_restrictions r
    where r.restricter_id = p_callee_id
      and r.restricted_id = v_uid
  ) then
    raise exception 'restricted';
  end if;

  -- Aranan kişi canlı yayındaysa çağrı çalmaz; yayını bölünmez ve
  -- kendisine yanlış "cevapsız arama" bildirimi gitmez.
  if public.user_is_live_host(p_callee_id) then
    raise exception 'callee_on_live';
  end if;

  -- Arayanın önceki cevapsız giden araması hâlâ çalıyorsa kapatılır; böylece
  -- cevapsız aramadan hemen sonra tekrar aramak caller_busy'ye takılmaz.
  update public.calls
  set status = 'cancelled', ended_at = now(), end_reason = 'caller_cancelled'
  where caller_id = v_uid
    and status = 'ringing';

  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = v_uid or callee_id = v_uid)
  ) then
    raise exception 'caller_busy';
  end if;

  -- Hoş geldin araması: yeni hesap ilk görüşmesinde dakikanın bedelini
  -- odemezse de arayabilir; buradaki kontrol yalnizca okuma yapar, hak
  -- arama satiri kurulurken ayrilir.
  v_state := public.welcome_call_state(v_uid, p_callee_id);
  if coalesce((v_state ->> 'eligible')::boolean, false) then
    v_welcome := coalesce((v_state ->> 'minutes')::smallint, 0);
  end if;

  if v_welcome = 0 and public.wallet_available_coins(v_uid) < v_price then
    raise exception 'insufficient_balance';
  end if;

  -- Hız sınırı: aynı kişi 5 dakikada en fazla 6 kez aranabilir; toplamda
  -- 10 dakikada en fazla 20 arama denemesi yapılabilir.
  if (
    select count(*)
    from public.calls
    where caller_id = v_uid
      and callee_id = p_callee_id
      and created_at > now() - interval '5 minutes'
  ) >= 6 then
    raise exception 'rate_limited';
  end if;

  if (
    select count(*)
    from public.calls
    where caller_id = v_uid
      and created_at > now() - interval '10 minutes'
  ) >= 20 then
    raise exception 'rate_limited';
  end if;

  -- Aranan başka bir görüşmedeyse çağrı kurulmaz; arayan "meşgul" görür,
  -- aranan ise "X seni aradı" bildirimi alır. Satır rejected olarak açılır ki
  -- bildirim ve çağrı geçmişi tek işlemde tutarlı olsun.
  if exists (
    select 1 from public.calls
    where status in ('ringing', 'accepted')
      and (caller_id = p_callee_id or callee_id = p_callee_id)
  ) then
    insert into public.calls (
      room_name, caller_id, callee_id, price_per_minute,
      status, ended_at, end_reason
    )
    values (
      'six7_' || replace(gen_random_uuid()::text, '-', ''),
      v_uid,
      p_callee_id,
      v_price,
      'rejected',
      now(),
      'unavailable'
    )
    returning * into v_call;

    return v_call;
  end if;

  -- Hak ancak arama gercekten kuruluyken ayrilir; boylece megul/red
  -- denenmeleri hos geldin dakikalarini tuketmez.
  if v_welcome > 0 then
    v_welcome := public.welcome_call_reserve(v_uid, p_callee_id, v_price);
    -- Rezervasyon bu anda reddedilirse (yaris durumunda baska arama hakki
    -- tuketmis olabilir) bakiye kapiyasi yeniden uygulanir.
    if v_welcome = 0 and public.wallet_available_coins(v_uid) < v_price then
      raise exception 'insufficient_balance';
    end if;
  end if;

  insert into public.calls (
    room_name, caller_id, callee_id, price_per_minute, welcome_minutes
  )
  values (
    'six7_' || replace(gen_random_uuid()::text, '-', ''),
    v_uid,
    p_callee_id,
    v_price,
    v_welcome
  )
  returning * into v_call;

  if v_welcome > 0 then
    perform public.welcome_call_attach(v_call.id, v_uid);
  end if;

  return v_call;
end
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270719000000', 'calls_admin_all_genders')
on conflict (version) do update set name = excluded.name;

commit;
