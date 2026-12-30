-- Hikâye rezervasyonu — zamanlama: yanıtlandığında peşin dakikaları tohumla,
-- dakikalık cron ile hatırlat / çaldır / sonuçlandır.
--
-- Zaman ekseninin tamamı sunucudadır. İstemcinin saat ayarı, dilimi veya
-- şebeke gecikmesi rezervasyonun geçerliliğini etkilemez; cron olmasa bile
-- aynı fonksiyonlar elle çağrılabilir.

begin;

-- ---------------------------------------------------------------------------
-- 1) Yazar aramayı yanıtladığında: durum + peşin dakikalar
-- ---------------------------------------------------------------------------

create or replace function public.story_reservation_on_answer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_res public.story_reservations;
  v_settings public.finance_settings;
  v_rate smallint;
  v_fx bigint;
begin
  if new.status <> 'accepted' then
    return new;
  end if;

  -- Yalnızca sistemin çaldırdığı seans araması ilgi alanındadır; normal
  -- görüşmelerde burada satır bulunmaz ve tetikleyici hiçbir şey yazmaz.
  select * into v_res
  from public.story_reservations
  where call_id = new.id
    and status in ('dialing', 'connected')
  for update;
  if not found then
    return new;
  end if;

  if v_res.status = 'dialing' then
    update public.story_reservations
    set status = 'connected',
        connected_at = coalesce(new.answered_at, now())
    where id = v_res.id
    returning * into v_res;
  end if;

  begin
    if v_res.prepaid_minutes > 0
       and not exists (select 1 from public.call_charges cc where cc.call_id = new.id) then
      -- Komisyon oranı ve kur, motorun ilk dakikada donduracağı değerlerle
      -- dondurulur; para sütunları sıfırdır çünkü kapora ayrı defter satırında.
      select * into v_settings from public.finance_settings where id = 1;
      v_rate := public.commission_rate_at(coalesce(new.answered_at, now()));
      v_fx := v_settings.usd_per_coin_micros;

      insert into public.call_charges (
        call_id, caller_id, callee_id, price_per_minute, billed_seconds,
        computed_coins, charged_coins, shortfall_coins,
        bonus_coins_spent, purchased_coins_spent,
        commission_rate_bps, usd_per_coin_micros, earnings_status
      )
      values (
        new.id, new.caller_id, new.callee_id, new.price_per_minute,
        v_res.prepaid_minutes * 60, 0, 0, 0, 0, 0,
        v_rate, v_fx, 'not_applicable'
      )
      on conflict (call_id) do nothing;
    end if;
  exception when others then
    -- Tohumlama tutmazsa seans yine çalışır; rezerve eden dakika başına öder.
    -- Sessizce yutulmasın diye rezervasyon satırına işaret bırakılır.
    update public.story_reservations
    set outcome = left('prepay_seed_failed:' || sqlstate, 60)
    where id = v_res.id;
  end;

  -- Rezerve edene "bağlan" bildirimi: arayan taraf uygulamayı açık tutmak
  -- zorunda değildir, push ile kapıya gelir.
  perform public.story_reservation_notify(
    v_res.reserver_id, v_res, v_res.author_id, 'started',
    jsonb_build_object('call_id', new.id, 'author_side', false),
    '/call/' || new.id::text,
    5
  );

  return new;
exception when others then
  -- Görüşme akışı hiçbir koşulda rezervasyon yüzünden bozulmaz.
  return new;
end;
$$;

revoke all on function public.story_reservation_on_answer() from public, anon, authenticated;

drop trigger if exists story_reservation_on_answer on public.calls;

create trigger story_reservation_on_answer
after update of status on public.calls
for each row execute function public.story_reservation_on_answer();

-- ---------------------------------------------------------------------------
-- 2) Dakikalık iş: hatırlat, çaldır, sonuçlandır, süresi geçenleri iade et
-- ---------------------------------------------------------------------------

create or replace function public.story_reservation_jobs(p_batch integer default 200)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.story_settings;
  v_remind integer;
  r public.story_reservations;
  c public.calls;
  v_now timestamptz;
  v_seconds integer;
  v_reason text;
  v_reminded integer := 0;
  v_dialed integer := 0;
  v_settled integer := 0;
  v_refunded integer := 0;
begin
  select * into v_settings from public.story_settings where id = 1;
  v_remind := coalesce(v_settings.reservation_reminder_minutes, 5)::integer;
  v_now := now();

  -- (a) Hatırlatma: "rezerve yaklaştı, hazırlan".
  for r in (
    select * from public.story_reservations
    where status = 'scheduled'
      and reminded_at is null
      and starts_at > v_now
      and starts_at <= v_now + make_interval(mins => v_remind)
    order by starts_at
    limit p_batch
    for update skip locked
  ) loop
    update public.story_reservations set reminded_at = v_now where id = r.id;
    perform public.story_reservation_notify(
      r.author_id, r, r.reserver_id, 'reminder_author',
      jsonb_build_object('author_side', true), '/sessions?tab=incoming', v_remind
    );
    perform public.story_reservation_notify(
      r.reserver_id, r, r.author_id, 'reminder_reserver',
      jsonb_build_object('author_side', false), '/sessions?tab=mine', v_remind
    );
    v_reminded := v_reminded + 1;
  end loop;

  -- (b) Çaldırma: sistem yazarı arar, rezerve eden bekler.
  for r in (
    select * from public.story_reservations
    where status = 'scheduled'
      and starts_at <= v_now
      and starts_at > v_now - interval '20 minutes'
    order by starts_at
    limit p_batch
    for update skip locked
  ) loop
    -- Bayat pencere: artık aranmaz, para geri gider.
    if v_now > r.starts_at + interval '10 minutes' or r.dial_attempts >= 8 then
      perform public.story_reservation_payout(
        r.id, 'refund', 'missed_window', 'refunded', null
      );
      v_refunded := v_refunded + 1;
      continue;
    end if;

    v_reason := null;

    -- Rezerve eden tarafın uygunluğu: engellenmiş, pasif ya da tek dakikayı
    -- ödeyemiyorsa seans kurulamaz ve kapora iade edilir.
    if not exists (
      select 1
      from public.profiles pp
      join public.profiles_private pv on pv.user_id = pp.id
      left join public.age_verifications av on av.user_id = pp.id
      where pp.id = r.reserver_id
        and pv.status = 'active'
        and pv.birth_date <= (current_date - interval '18 years')::date
        and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
    ) then
      v_reason := 'reserver_unavailable';
    elsif exists (
      select 1 from public.blocks b
      where (b.blocker_id = r.reserver_id and b.blocked_id = r.author_id)
         or (b.blocker_id = r.author_id and b.blocked_id = r.reserver_id)
    ) then
      v_reason := 'blocked';
    elsif public.wallet_available_coins(r.reserver_id) < r.call_price_per_minute then
      v_reason := 'insufficient_balance';
    end if;

    if v_reason is not null then
      perform public.story_reservation_payout(r.id, 'refund', v_reason, 'refunded', null);
      v_refunded := v_refunded + 1;
      continue;
    end if;

    -- Baygın çalan aramalar kapatılır (create_call'daki aynı davranış).
    update public.calls
    set status = 'timeout', ended_at = now(), end_reason = 'timeout'
    where status = 'ringing'
      and created_at < now() - interval '45 seconds'
      and (caller_id in (r.reserver_id, r.author_id) or callee_id in (r.reserver_id, r.author_id));

    -- Meşguliyet: iki taraftan biri görüşmedeyse bir sonraki tikte yeniden
    -- denenir; pencere kapanırsa (a) dalga iade eder.
    if exists (
      select 1 from public.calls
      where status in ('ringing', 'accepted')
        and (caller_id in (r.reserver_id, r.author_id) or callee_id in (r.reserver_id, r.author_id))
    ) then
      update public.story_reservations
      set dial_attempts = dial_attempts + 1
      where id = r.id;
      continue;
    end if;

    if not exists (
      select 1
      from public.profiles pp
      join public.profiles_private pv on pv.user_id = pp.id
      left join public.age_verifications av on av.user_id = pp.id
      where pp.id = r.author_id
        and pv.status = 'active'
        and pp.discoverable
        and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
    ) then
      perform public.story_reservation_payout(r.id, 'refund', 'author_unavailable', 'refunded', null);
      v_refunded := v_refunded + 1;
      continue;
    end if;

    insert into public.calls (room_name, caller_id, callee_id, price_per_minute)
    values (
      'six7_' || replace(gen_random_uuid()::text, '-', ''),
      r.reserver_id,
      r.author_id,
      r.call_price_per_minute
    )
    returning * into c;

    update public.story_reservations
    set status = 'dialing',
        call_id = c.id,
        dialed_at = now(),
        dial_attempts = dial_attempts + 1
    where id = r.id;

    -- calls INSERT tetikleyicileri yazarı çaldırır; rezerve edene kendi
    -- bildirimimiz gider (o taraf aramayı kendisi açmayacak).
    perform public.story_reservation_notify(
      r.reserver_id, r, r.author_id, 'dialing',
      jsonb_build_object('call_id', c.id, 'author_side', false),
      '/call/' || c.id::text,
      v_remind
    );
    v_dialed := v_dialed + 1;
  end loop;

  -- (c) Sonuçlandırma: 30 saniye koşulu görüşmenin kendisinden okunur.
  for r in (
    select res.* from public.story_reservations res
    join public.calls ca on ca.id = res.call_id
    where res.status in ('dialing', 'connected')
      and (
        res.status = 'connected'
        or ca.status in ('timeout', 'rejected', 'cancelled', 'failed', 'ended')
      )
      and (
        coalesce(ca.answered_at, res.dialed_at) < v_now - interval '25 seconds'
        or ca.status in ('timeout', 'rejected', 'cancelled', 'failed')
      )
    order by res.starts_at
    limit p_batch
    for update of res skip locked
  ) loop
    select * into c from public.calls where id = r.call_id;

    if c.id is null then
      perform public.story_reservation_payout(r.id, 'refund', 'call_missing', 'refunded', null);
      v_refunded := v_refunded + 1;
      continue;
    end if;

    if c.status = 'accepted' then
      v_seconds := floor(extract(epoch from (v_now - coalesce(c.answered_at, r.connected_at, v_now))))::integer;
    else
      v_seconds := coalesce(
        c.duration_seconds,
        floor(extract(epoch from (coalesce(c.ended_at, v_now) - c.answered_at)))::integer
      );
    end if;

    if coalesce(v_seconds, -1) >= 30 then
      -- Görüşme kuruldu: kapora yazara geçer, peşin dakikalar çoktan tohumlandı.
      perform public.story_reservation_payout(r.id, 'earn', 'completed', null, 'earned');
      v_settled := v_settled + 1;
    elsif c.status = 'ringing' or c.answered_at is null then
      -- Yazar yanıtlamadı.
      perform public.story_reservation_payout(r.id, 'refund', 'author_no_show', 'refunded', null);
      v_refunded := v_refunded + 1;
    else
      -- İki taraf da açtı ama 30 saniyeden kısa sürdü: iade.
      perform public.story_reservation_payout(r.id, 'refund', 'too_short', 'refunded', null);
      v_refunded := v_refunded + 1;
    end if;
  end loop;

  -- (d) Hiç çalınmamış / arama satırı kaybolmuş eskiler.
  for r in (
    select * from public.story_reservations
    where status in ('scheduled', 'dialing')
      and starts_at <= v_now - interval '20 minutes'
    order by starts_at
    limit p_batch
    for update skip locked
  ) loop
    perform public.story_reservation_payout(r.id, 'refund', 'expired', 'refunded', null);
    v_refunded := v_refunded + 1;
  end loop;

  return jsonb_build_object(
    'reminded', v_reminded,
    'dialed', v_dialed,
    'settled', v_settled,
    'refunded', v_refunded,
    'run_at', v_now
  );
end;
$$;

revoke all on function public.story_reservation_jobs(integer) from public, anon, authenticated;
grant execute on function public.story_reservation_jobs(integer) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Zamanlayıcı
-- ---------------------------------------------------------------------------
-- Dakika tiksi: hatırlatma 5 dk kala, çaldırma tam anda; 1 dakikalık sapma
-- iki taraf için de kabul edilebilir (istemci "bağlanıyor" durumunu kendi
-- kurar). Cron her çalışmada tüm kuyruğu tek transaction'da bitirir.
--
-- pg_cron projede zaten kurulu (`20270128110000_reengagement_cron`); ortamda
-- yoksa göç yine geçer, iş sonra Worker veya elle tetiklenir. Zaman ekseninin
-- tamamı sunucuda olduğu için `story_reservation_jobs()` her an çağrılabilir.
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron kurulu değil; story_reservation_jobs zamanlanmadı.';
    return;
  end if;
  begin
    perform cron.unschedule('story_reservation_jobs');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'story_reservation_jobs',
    '* * * * *',
    $job$select public.story_reservation_jobs();$job$
  );
exception when others then
  raise notice 'story_reservation_jobs zamanlanamadı: %', sqlerrm;
end $$;

commit;
