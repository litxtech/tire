-- ---------------------------------------------------------------------------
-- Özel fotoğraf satışından satıcıya yazılan bonus coinleri geri alıp
-- USD kazanç cüzdanına (bekleyen bakiyeye) dönüştürme.
--
-- Kurallar:
--   * Yalnızca `private_photo_sale` ledger kayıtlarından gelen ve satıcının
--     coin cüzdanında hâlâ duran bonus coinler dönüştürülür.
--   * Satış sırasında %60/%40 paylaşımı zaten uygulanmıştır; dönüşümde ek
--     komisyon kesilmez (commission_* = 0).
--   * USD tutarı finance_settings.usd_per_coin_micros üzerinden hesaplanır
--     (canlıda 8000 -> 1 coin = 0,008 $).
--   * Kazanç, mevcut haftalık kapanış / minimum çekim kurallarına tabi olarak
--     `earnings_wallets.pending_minor` ve `earnings_ledger` (status=pending)
--     içine yazılır.
--   * Idempotency ve para izi `private_photo_earnings_conversions` tablosunda
--     tutulur; ikinci çağrı aynı satırı döndürür, bakiye oynamaz.
--   * Coin düşüşü mevcut `admin_adjustment` coin ledger türüyle yazılır;
--     kazanç satırı mevcut `adjustment` earnings türüyle yazılır (yeni enum
--     değeri eklenmediği için eski istemciler etiketi sorunsuz gösterir).
-- ---------------------------------------------------------------------------

create table if not exists public.private_photo_earnings_conversions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  idempotency_key text not null unique,
  coins bigint not null check (coins > 0),
  minor bigint not null check (minor > 0),
  usd_per_coin_micros bigint not null check (usd_per_coin_micros > 0),
  earnings_ledger_id uuid not null references public.earnings_ledger(id) on delete restrict,
  coin_ledger_id uuid not null references public.coin_ledger(id) on delete restrict,
  actor_id uuid,
  created_at timestamp with time zone not null default now()
);

create index if not exists private_photo_earnings_conversions_user_idx
  on public.private_photo_earnings_conversions (user_id, created_at desc);

alter table public.private_photo_earnings_conversions enable row level security;
revoke all on public.private_photo_earnings_conversions from public, anon, authenticated;

drop trigger if exists private_photo_earnings_conversions_immutable
  on public.private_photo_earnings_conversions;
create trigger private_photo_earnings_conversions_immutable
before update or delete on public.private_photo_earnings_conversions
for each row execute function public.prevent_financial_mutation();

create or replace function public.private_photo_earnings_convert(
  p_user_id uuid,
  p_coins bigint,
  p_idempotency_key text default null,
  p_actor_id uuid default null
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_key text;
  v_existing public.private_photo_earnings_conversions;
  v_micros bigint;
  v_minor bigint;
  v_bonus_before bigint;
  v_coin_ledger_id uuid;
  v_earnings_ledger_id uuid;
  v_conversion_id uuid;
  v_lang text;
  v_title text;
  v_body text;
  v_usd text;
  v_dedupe text;
  v_notification_id uuid;
begin
  if p_user_id is null or p_coins is null or p_coins <= 0 then
    raise exception 'invalid_conversion';
  end if;

  v_key := nullif(btrim(coalesce(p_idempotency_key, '')), '');
  if v_key is null then
    v_key := 'private_photo_sale_convert:' || p_user_id::text;
  end if;

  select * into v_existing
  from public.private_photo_earnings_conversions
  where idempotency_key = v_key;
  if found then
    return v_existing.minor;
  end if;

  select fs.usd_per_coin_micros into v_micros
  from public.finance_settings fs
  where fs.id = 1;
  if v_micros is null or v_micros <= 0 then
    raise exception 'usd_per_coin_micros_missing';
  end if;

  -- 1 coin = usd_per_coin_micros / 1.000.000 USD; minor (sent) karşılığı:
  v_minor := (p_coins * v_micros + 5000) / 10000;
  if v_minor <= 0 then
    raise exception 'invalid_conversion';
  end if;

  -- Coin cüzdanını kilitle; yalnızca gerçekten duran bonus coin düşülür.
  perform 1 from public.coin_wallets
   where user_id = p_user_id
   for update;
  select bonus_coins into v_bonus_before
  from public.coin_wallets
  where user_id = p_user_id;
  if v_bonus_before is null or v_bonus_before < p_coins then
    raise exception 'insufficient_coin_balance';
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, idempotency_key
  )
  values (
    p_user_id, 'admin_adjustment', 'bonus', -p_coins,
    v_bonus_before, v_bonus_before - p_coins,
    'completed', v_key || ':coin'
  )
  returning id into v_coin_ledger_id;

  update public.coin_wallets
  set bonus_coins = bonus_coins - p_coins,
      updated_at = now()
  where user_id = p_user_id;

  perform public.ensure_finance_accounts(p_user_id);
  perform 1 from public.earnings_wallets
   where user_id = p_user_id
   for update;

  insert into public.earnings_ledger (
    user_id, entry_type, gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor, currency, status
  )
  values (
    p_user_id, 'adjustment', p_coins, 0, p_coins,
    0, v_micros,
    v_minor, 0, v_minor, 'USD', 'pending'
  )
  returning id into v_earnings_ledger_id;

  update public.earnings_wallets
  set pending_minor = pending_minor + v_minor,
      updated_at = now()
  where user_id = p_user_id;

  insert into public.private_photo_earnings_conversions (
    user_id, idempotency_key, coins, minor, usd_per_coin_micros,
    earnings_ledger_id, coin_ledger_id, actor_id
  )
  values (
    p_user_id, v_key, p_coins, v_minor, v_micros,
    v_earnings_ledger_id, v_coin_ledger_id, p_actor_id
  )
  returning id into v_conversion_id;

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    p_actor_id, 'private_photo_earnings_converted', p_user_id,
    'earnings_ledger', v_earnings_ledger_id,
    jsonb_build_object(
      'conversion_id', v_conversion_id::text,
      'idempotency_key', v_key,
      'coins', p_coins,
      'minor', v_minor,
      'usd_per_coin_micros', v_micros,
      'coin_ledger_id', v_coin_ledger_id::text,
      'earnings_ledger_id', v_earnings_ledger_id::text
    )
  );

  -- Kullanıcıya kendi dilinde uygulama içi bildirim + push kuydu.
  select pp.language into v_lang
  from public.profiles_private pp
  where pp.user_id = p_user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');
  v_usd := to_char(v_minor / 100.0, 'FM999999990.00');

  if v_lang = 'tr' then
    v_title := 'Özel fotoğraf gelirin kazanca dönüştü';
    v_body := 'Özel fotoğraf satışlarından gelen ' || p_coins::text || ' coin, $'
      || v_usd || ' olarak kazanç cüzdanına aktarıldı. Haftalık kapanışta değerlendirilir; '
      || '20 $ çekim eşiği dolduğunda çekilebilir.';
  else
    v_title := 'Your private photo earnings were converted';
    v_body := p_coins::text || ' coins from your private photo sales were converted to $'
      || v_usd || ' in your earnings wallet. They are reviewed at the weekly payout close '
      || 'and become withdrawable once the $20 minimum is met.';
  end if;

  v_dedupe := 'private_photo_earnings_conversion:' || v_conversion_id::text;

  insert into public.notifications (user_id, kind, entity_type, entity_id, data)
  values (
    p_user_id,
    'system',
    'earnings_conversion',
    v_conversion_id,
    jsonb_build_object(
      'source', 'private_photo_earnings_conversion',
      'event', 'converted',
      'conversion_id', v_conversion_id::text,
      'title', v_title,
      'body', v_body,
      'deep_link', '/earnings/history',
      'currency', 'USD',
      'coins', p_coins,
      'minor', v_minor,
      'usd_per_coin_micros', v_micros,
      'dedupe_key', v_dedupe
    )
  )
  returning id into v_notification_id;

  if exists (
    select 1 from public.push_devices d
    where d.user_id = p_user_id and not d.disabled
  ) and public.notifications_enabled(p_user_id, 'finance') then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'system',
      v_dedupe,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/earnings/history',
          'type', 'private_photo_earnings_conversion',
          'conversion_id', v_conversion_id::text,
          'notification_id', v_notification_id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return v_minor;
end;
$function$;

revoke all on function public.private_photo_earnings_convert(uuid, bigint, text, uuid)
  from public, anon, authenticated;
grant execute on function public.private_photo_earnings_convert(uuid, bigint, text, uuid)
  to service_role;

-- Canlıda hâlâ coin cüzdanında duran foto satış gelirlerini dönüştür.
-- Bakiyesi yetmeyen kullanıcılar (harcamış olanlar) atlanır ve bildirim gitmez.
do $$
declare
  r record;
  v_minor bigint;
begin
  for r in
    select cl.user_id, sum(cl.delta)::bigint as coins
    from public.coin_ledger cl
    where cl.entry_type = 'private_photo_sale'
      and cl.status = 'completed'
      and cl.delta > 0
    group by cl.user_id
    order by cl.user_id
  loop
    if exists (
      select 1 from public.coin_wallets cw
      where cw.user_id = r.user_id
        and cw.bonus_coins >= r.coins
    ) then
      v_minor := public.private_photo_earnings_convert(
        r.user_id,
        r.coins,
        'private_photo_sale_convert:' || r.user_id::text,
        null
      );
      raise notice 'converted user=% coins=% minor=%', r.user_id, r.coins, v_minor;
    else
      raise notice 'skipped user=% coins=% insufficient bonus balance', r.user_id, r.coins;
    end if;
  end loop;
end $$;
