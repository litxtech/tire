-- Hoş geldin cevap hediyesi (50 cent) kapatıldığında metinlerin sıfır
-- göstermemesi: welcome_call_bonus_text() hediye 0 iken NULL döner; arama
-- push'undaki "hediye" cümlesi yalnızca hediye > 0 iken eklenir; ödeme
-- anındaki (charge_call_minute) bildirim metni hakkın kendi anlık görüntüsüne
-- düşer. Hediye yeniden açılınca davranış eski haline döner.
begin;

create or replace function public.welcome_call_bonus_text()
 returns text
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
  select case
    when public.welcome_call_bonus_usd() > 0
      then to_char(public.welcome_call_bonus_usd(), 'FM999999990.00')
    else null
  end
$function$;

CREATE OR REPLACE FUNCTION public.calls_enqueue_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_language text;
  v_username text;
  v_avatar text;
  v_welcome boolean := coalesce(new.welcome_minutes, 0) > 0;
  v_minutes integer := greatest(coalesce(new.welcome_minutes, 0), 0);
  v_bonus text := public.welcome_call_bonus_text();
begin
  if new.status <> 'ringing' then
    return new;
  end if;

  if public.feed_blocked(new.callee_id, new.caller_id) then
    return new;
  end if;

  -- Aranan, arama bildirimlerini kapatmış ya da kayıtlı cihazı yoksa kuyruğa girmez.
  if not coalesce((select calls from public.push_preferences where user_id = new.callee_id), true) then
    return new;
  end if;
  if not exists (
    select 1 from public.push_devices
    where user_id = new.callee_id and not disabled
  ) then
    return new;
  end if;

  select ppl.language
  into v_language
  from public.profiles_private ppl
  where ppl.user_id = new.callee_id;

  select pr.username, pr.avatar_url
  into v_username, v_avatar
  from public.profiles pr
  where pr.id = new.caller_id;

  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  values (
    new.callee_id,
    'incoming_call',
    'call:' || new.id::text,
    jsonb_build_object(
      'title',
        case
          when not v_welcome then
            case when v_language = 'tr' then 'Gelen görüntülü arama' else 'Incoming video call' end
          when v_language = 'tr' then 'Yeni üye hoş geldin araması'
          else 'New member welcome call'
        end,
      'body',
        case
          when not v_welcome then
            case
              when v_language = 'tr' then '@' || coalesce(v_username, 'Sigo') || ' seni arıyor — görüşmek için dokun'
              else '@' || coalesce(v_username, 'Sigo') || ' is calling you — tap to connect'
            end
          when v_language = 'tr'
            then '@' || coalesce(v_username, 'Sigo') || ' yeni üye: ilk ' || v_minutes::text
                 || ' dakika bizden.'
                 || case when v_bonus is not null
                         then ' Cevaplarsan +' || v_bonus || ' $ hediye.'
                         else '' end
          else '@' || coalesce(v_username, 'Sigo') || ' is a new member — the first ' || v_minutes::text
               || ' minutes are on us.'
               || case when v_bonus is not null
                       then ' Answer for a $' || v_bonus || ' gift.'
                       else '' end
        end,
      'data', jsonb_build_object(
        'deep_link', '/call/' || new.id::text,
        'type', 'incoming_call',
        'collapse_key', 'call:' || new.id::text,
        'call_id', new.id::text,
        'caller_id', new.caller_id::text,
        'caller_name', coalesce(v_username, ''),
        'caller_avatar', coalesce(v_avatar, ''),
        'welcome_call', v_welcome,
        'welcome_minutes', v_minutes
      )
    )
  )
  on conflict (dedupe_key) do nothing;

  return new;
end
$function$;

CREATE OR REPLACE FUNCTION public.charge_call_minute(p_call_id uuid, p_minute_no integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_call public.calls;
  v_charge public.call_charges;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_grant public.welcome_call_grants;
  v_price bigint;
  v_rate smallint;
  v_fx bigint;
  v_billed_minutes integer;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_commission_coins bigint;
  v_net_coins bigint;
  v_gross_minor bigint;
  v_commission_minor bigint;
  v_net_minor bigint;
  v_bonus_coins bigint := 0;
  v_bonus_text text;
  v_bonus_id uuid;
  v_welcome boolean := false;
  v_earnings_status public.earnings_status := 'not_applicable';
  v_commission_status public.commission_status := 'pending_configuration';
begin
  if p_minute_no is null or p_minute_no < 1 then
    raise exception 'invalid_minute_number' using errcode = '22023';
  end if;

  -- Görüşme satırı kilitlenir: arayan (10 sn) ve aranan (30 sn) heartbeat'leri
  -- aynı dakikaya aynı anda dokunamaz.
  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;

  -- Ücretlendirmesi hiç başlamamış (yanıtlanmamış) görüşme için coin düşmez.
  if v_call.billing_started_at is null then
    return false;
  end if;

  v_price := v_call.price_per_minute::bigint;

  -- Hoş geldin dakikası: bedeli platform karşılar, arayan ödemez.
  v_welcome := coalesce(v_call.welcome_minutes, 0) > 0
               and p_minute_no <= v_call.welcome_minutes;

  select * into v_charge
  from public.call_charges
  where call_id = p_call_id;

  v_billed_minutes := coalesce(floor(v_charge.billed_seconds / 60)::integer, 0);

  if v_billed_minutes >= p_minute_no then
    return true;                        -- bu dakika zaten ödenmiş
  end if;

  if p_minute_no > v_billed_minutes + 1 then
    return false;                       -- sıralı ilerlenir, dakika atlanmaz
  end if;

  perform public.ensure_finance_accounts(v_call.caller_id);

  select * into v_wallet
  from public.coin_wallets
  where user_id = v_call.caller_id
  for update;

  -- Peşin model: dakika ödenemiyorsa görüşme sınırda durur, borç yazılmaz.
  -- Platformun kapattigi dakika bu kapidan muaftir.
  if not v_welcome
     and coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0) < v_price then
    return false;
  end if;

  select * into v_settings
  from public.finance_settings
  where id = 1;

  if v_welcome then
    v_bonus_used := 0;
    v_purchased_used := 0;
  elsif coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(coalesce(v_wallet.bonus_coins, 0), 0), v_price), 0);
    v_purchased_used := v_price - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(coalesce(v_wallet.purchased_coins, 0), 0), v_price), 0);
    v_bonus_used := v_price - v_purchased_used;
  end if;

  -- Komisyon oranı ve coin/USD kuru İlk dakikada belirlenip call_charges
  -- satırına dondurulur; sonraki dakikalar aynı değerlerle büyür. Böylece
  -- ayarlar görüşme ortasında değişse bile kazanç satırı tutarlı kalır ve
  -- net + komisyon = gross kontrolü bozulmaz.
  if v_charge.id is null then
    v_rate := public.commission_rate_at(coalesce(v_call.answered_at, v_call.created_at));
    v_fx := v_settings.usd_per_coin_micros;
  else
    v_rate := v_charge.commission_rate_bps;
    v_fx := v_charge.usd_per_coin_micros;
  end if;

  if v_rate is null or v_fx is null then
    v_earnings_status := 'pending_configuration';
    v_commission_status := 'pending_configuration';
  else
    v_commission_coins := ((v_price * v_rate) + 5000) / 10000;
    v_net_coins := v_price - v_commission_coins;
    v_gross_minor := ((v_price * v_fx) + 5000) / 10000;
    v_commission_minor := ((v_gross_minor * v_rate) + 5000) / 10000;
    v_net_minor := v_gross_minor - v_commission_minor;
    v_earnings_status := 'pending';
    v_commission_status := 'accrued';
  end if;

  -- Aşağıdaki üç özet satır güncellemesi için sadece-artan izin yakılır.
  perform set_config('app.call_billing_tick', 'on', true);

  if v_charge.id is null then
    insert into public.call_charges (
      call_id, caller_id, callee_id, price_per_minute, billed_seconds,
      computed_coins, charged_coins, shortfall_coins,
      bonus_coins_spent, purchased_coins_spent, welcome_coins,
      commission_rate_bps, usd_per_coin_micros, earnings_status
    )
    values (
      v_call.id, v_call.caller_id, v_call.callee_id, v_call.price_per_minute,
      p_minute_no * 60,
      case when v_welcome then 0 else v_price::integer end,
      case when v_welcome then 0 else v_price::integer end,
      0,
      v_bonus_used::integer, v_purchased_used::integer,
      case when v_welcome then v_price::integer else 0 end,
      v_rate, v_fx, v_earnings_status
    )
    on conflict (call_id) do nothing
    returning * into v_charge;

    if v_charge.id is null then
      select * into v_charge from public.call_charges where call_id = p_call_id;
    end if;
  else
    update public.call_charges
    set
      billed_seconds = p_minute_no * 60,
      computed_coins = computed_coins + (case when v_welcome then 0 else v_price::integer end),
      charged_coins = charged_coins + (case when v_welcome then 0 else v_price::integer end),
      bonus_coins_spent = bonus_coins_spent + v_bonus_used::integer,
      purchased_coins_spent = purchased_coins_spent + v_purchased_used::integer,
      welcome_coins = welcome_coins + (case when v_welcome then v_price::integer else 0 end),
      earnings_status = case
        when earnings_status = 'not_applicable' then v_earnings_status
        else earnings_status
      end
    where id = v_charge.id
    returning * into v_charge;
  end if;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_charge.id,
      'call:' || v_charge.id::text || ':min:' || p_minute_no::text || ':bonus'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_charge.id,
      'call:' || v_charge.id::text || ':min:' || p_minute_no::text || ':purchased'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  -- Platformun kapattigi dakikada arayanin cuzdani hareket gormez.
  if not v_welcome then
    update public.coin_wallets
    set
      purchased_coins = purchased_coins - v_purchased_used,
      bonus_coins = bonus_coins - v_bonus_used,
      spent_coins = spent_coins + v_price,
      updated_at = now()
    where user_id = v_call.caller_id;
  end if;

  -- Kazanç: ilk dakika satırı INSERT (bildirimi tetikler), sonrakiler büyüme.
  insert into public.earnings_ledger (
    user_id, call_charge_id, entry_type, gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor, status
  )
  values (
    v_call.callee_id, v_charge.id, 'call_earning', v_price::integer,
    v_commission_coins::integer, v_net_coins::integer,
    v_rate, v_fx,
    v_gross_minor, v_commission_minor, v_net_minor, v_earnings_status
  )
  on conflict (call_charge_id) do nothing;

  if not found then
    -- Para hesabı yapılabilen görüşmelerde kazanç dakika dakika büyür; oran ya
    -- kur tanımsızsa yalnızca brüt coin büyür, para sütunları NULL kalır
    -- (net + komisyon = gross kontrolü bozulmaz).
    update public.earnings_ledger
    set
      gross_coins = gross_coins + v_price::integer,
      commission_coins = case
        when v_commission_coins is null then commission_coins
        else coalesce(commission_coins, 0) + v_commission_coins::integer
      end,
      net_coins = case
        when v_net_coins is null then net_coins
        else coalesce(net_coins, 0) + v_net_coins::integer
      end,
      gross_minor = case
        when v_gross_minor is null then gross_minor
        else coalesce(gross_minor, 0) + v_gross_minor
      end,
      commission_minor = case
        when v_commission_minor is null then commission_minor
        else coalesce(commission_minor, 0) + v_commission_minor
      end,
      net_minor = case
        when v_net_minor is null then net_minor
        else coalesce(net_minor, 0) + v_net_minor
      end
    where call_charge_id = v_charge.id;
  end if;

  insert into public.commission_ledger (
    call_charge_id, callee_id, gross_coins, commission_coins,
    commission_rate_bps, gross_minor, commission_minor, status
  )
  values (
    v_charge.id, v_call.callee_id, v_price::integer, v_commission_coins::integer,
    v_rate, v_gross_minor, v_commission_minor, v_commission_status
  )
  on conflict (call_charge_id) do nothing;

  if not found then
    update public.commission_ledger
    set
      gross_coins = gross_coins + v_price::integer,
      commission_coins = case
        when v_commission_coins is null then commission_coins
        else coalesce(commission_coins, 0) + v_commission_coins::integer
      end,
      gross_minor = case
        when v_gross_minor is null then gross_minor
        else coalesce(gross_minor, 0) + v_gross_minor
      end,
      commission_minor = case
        when v_commission_minor is null then commission_minor
        else coalesce(commission_minor, 0) + v_commission_minor
      end
    where call_charge_id = v_charge.id;
  end if;

  if v_earnings_status = 'pending' then
    perform public.ensure_finance_accounts(v_call.callee_id);

    update public.earnings_wallets
    set
      pending_minor = pending_minor + coalesce(v_net_minor, 0),
      updated_at = now()
    where user_id = v_call.callee_id;
  end if;

  -- Hos geldin dakikasi gercekten ucretlendirildi: hak tuketildi ve aranan
  -- kisiye cevaplama hediyesi tek seferlik ayarli satir olarak yazildi.
  -- Kalp atisi yalnizca Worker LiveKit odasindaki iki gercek katilimciyi
  -- dogruladiginda buraya ulasir; "ac-kapat" ile hediye toplanamaz.
  if v_welcome then
    select * into v_grant
      from public.welcome_call_grants
     where call_id = v_call.id
       and status = 'reserved'
     for update;

    if found then
      update public.welcome_call_grants
         set status = 'consumed',
             used_at = coalesce(used_at, now()),
             updated_at = now()
       where user_id = v_call.caller_id;

      if coalesce(v_grant.bonus_minor, 0) > 0
         and v_grant.bonus_ledger_id is null
         and v_fx is not null and v_fx > 0 then
        v_bonus_coins := ((v_grant.bonus_minor * 10000) + (v_fx / 2)) / v_fx;
        perform public.ensure_finance_accounts(v_call.callee_id);

        insert into public.earnings_ledger (
          user_id, entry_type, gross_coins, commission_coins, net_coins,
          commission_rate_bps, usd_per_coin_micros,
          gross_minor, commission_minor, net_minor, status
        )
        values (
          v_call.callee_id, 'welcome_bonus', v_bonus_coins::integer, 0, v_bonus_coins::integer,
          v_rate, v_fx,
          v_grant.bonus_minor, 0, v_grant.bonus_minor, 'pending'
        )
        returning id into v_bonus_id;

        update public.welcome_call_grants
           set bonus_ledger_id = v_bonus_id
         where user_id = v_call.caller_id;

        update public.earnings_wallets
        set
          pending_minor = pending_minor + v_grant.bonus_minor,
          updated_at = now()
        where user_id = v_call.callee_id;

        v_bonus_text := coalesce(
          public.welcome_call_bonus_text(),
          to_char(v_grant.bonus_minor / 100.0, 'FM999999990.00')
        );
        perform public.publisher_notify(
          v_call.callee_id,
          'welcome_call_bonus',
          'Yeni üyeyi yanıtladın: ' || replace(v_bonus_text, '.', ',') || ' $ hediye kazancında',
          'Hoş geldin aramasına cevap verdiğin için ' || replace(v_bonus_text, '.', ',')
            || ' $ hediye eklendi. Görüşme kazancınla birlikte ödeme döneminde hesabına geçer.',
          jsonb_build_object(
            'deep_link', '/wallet?tab=history',
            'call_id', v_call.id::text,
            'minor', v_grant.bonus_minor
          ),
          'welcome-call-bonus:' || v_call.id::text,
          'You answered a new member: $' || v_bonus_text || ' gift added',
          'You answered a welcome call, so a $' || v_bonus_text
            || ' gift was added to your earnings.'
        );
      end if;
    end if;
  end if;

  update public.calls
  set
    charged_coins = v_charge.charged_coins::integer,
    billed_seconds = greatest(billed_seconds, v_charge.billed_seconds),
    call_charge_id = v_charge.id
  where id = v_call.id;

  perform set_config('app.call_billing_tick', 'off', true);

  return true;
end
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270529000000', 'welcome_bonus_off_text')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
