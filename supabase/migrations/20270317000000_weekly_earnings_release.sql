begin;

-- ---------------------------------------------------------------------------
-- Haftalık kazanç kapanışı (pazartesi kapanışı) + yeni hesap beklemesi.
--
-- Kural (haftalık düzende, payout_cadence = 'weekly'):
--   * Bekleyen kazançlar artık 72 saat sonra kendiliğinden çekilebilir olmaz;
--     yalnızca ödeme gününde (finance_settings.payout_weekday, varsayılan
--     pazartesi, Europe/Istanbul) kapanış çalışır.
--   * Kapanış anında kullanıcının toplamı (mevcut çekilebilir + bekleyen,
--     geri alınan paylar ve receivable mahsubu düşülmüş) minimum çekim
--     tutarını (min_withdrawal_minor = $20) karşılıyorsa bekleyen satırların
--     tamamı çekilebilir bakiyeye geçer. Karşılamıyorsa hiçbiri serbest
--     bırakılmaz; satırlar bekleyen olarak kalır ve bir sonraki pazartesi
--     yeniden değerlendirilir.
--   * Kapanıştan sonra oluşan kazançlar (örn. salı günü) bir sonraki
--     pazartesi kapanışını bekler.
--   * Yeni hesaplar: kayıt tarihinden (profiles.created_at) itibaren 7 gün
--     geçmeden kazançlar çekilebilir olmaz; 7 gün dolduktan sonraki ilk
--     kapanışta değerlendirilir.
--   * Aylık (eski) düzende davranış değişmez: earnings_hold_hours (72 saat)
--     bekleme kuralı aynen korunur.
--
-- Canlı tanımlar (pg_get_functiondef) birebir korunarak yalnızca kapanış
-- kuralı eklenmiştir; fonksiyon imzaları ve yetkileri değişmez.
-- ---------------------------------------------------------------------------

create or replace function public.release_matured_earnings_internal(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_settings public.finance_settings;
  v_hold integer;
  v_tz text;
  v_today date;
  v_weekly boolean;
  v_signup date;
  v_total bigint := 0;
  v_offset bigint := 0;
  v_amount bigint;
  v_receivable bigint := 0;
  v_available bigint := 0;
  v_row record;
begin
  select * into v_settings from public.finance_settings where id = 1;
  v_hold := v_settings.earnings_hold_hours;
  v_weekly := v_settings.payout_cadence = 'weekly';

  if not v_weekly and v_hold is null then
    return 0;
  end if;

  v_tz := public.finance_valid_tz(
    coalesce(nullif(trim(v_settings.reporting_timezone), ''), 'Europe/Istanbul'));
  v_today := (now() at time zone v_tz)::date;

  if v_weekly then
    -- Haftalık kapanış yalnızca ödeme gününde çalışır.
    if v_settings.payout_weekday is null
       or extract(isodow from v_today)::integer <> v_settings.payout_weekday then
      return 0;
    end if;
    -- Yeni hesap beklemesi: kayıt tarihinden en az 7 gün geçmeli.
    select (p.created_at at time zone v_tz)::date into v_signup
      from public.profiles p
     where p.id = p_user_id;
    if v_signup is null or v_today - v_signup < 7 then
      return 0;
    end if;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  perform 1 from public.earnings_wallets where user_id = p_user_id for update;

  -- Serbest bırakılacak toplam: bu satır için geri alınmış pay düşülür.
  select coalesce(sum(greatest(
           el.net_minor - coalesce((
             select sum(ec.minor_clawed)
             from public.earnings_clawbacks ec
             where ec.earnings_ledger_id = el.id
           ), 0), 0)), 0)
    into v_total
    from public.earnings_ledger el
   where el.user_id = p_user_id
     and el.status = 'pending'
     and el.net_minor is not null
     and el.net_minor > 0
     and (v_weekly or el.created_at <= now() - make_interval(hours => v_hold))
     and not exists (
       select 1 from public.earnings_releases er
       where er.earnings_ledger_id = el.id
     );

  if v_total <= 0 then
    return 0;
  end if;

  select coalesce(available_minor, 0), coalesce(receivable_minor, 0)
    into v_available, v_receivable
    from public.earnings_wallets
   where user_id = p_user_id;

  v_offset := least(v_total, v_receivable);

  -- Haftalık kapanış eşiği: toplam minimum çekim tutarının altındaysa bu
  -- kapanışta hiçbir satır serbest bırakılmaz; bir sonraki pazartesiye kalır.
  if v_weekly
     and v_available + (v_total - v_offset) < coalesce(v_settings.min_withdrawal_minor, 0) then
    return 0;
  end if;

  v_total := 0;

  for v_row in
    select el.id, el.net_minor
    from public.earnings_ledger el
    where el.user_id = p_user_id
      and el.status = 'pending'
      and el.net_minor is not null
      and el.net_minor > 0
      and (v_weekly or el.created_at <= now() - make_interval(hours => v_hold))
      and not exists (
        select 1 from public.earnings_releases er
        where er.earnings_ledger_id = el.id
      )
    order by el.created_at
  loop
    -- Bu kazanç satırının geri alınmış payı zaten bekleyen bakiyeden düşüldü;
    -- yalnızca kalan kısım serbest bırakılır.
    select v_row.net_minor - coalesce((
      select sum(ec.minor_clawed)
      from public.earnings_clawbacks ec
      where ec.earnings_ledger_id = v_row.id
    ), 0) into v_amount;

    if v_amount <= 0 then
      continue;
    end if;

    insert into public.earnings_releases (earnings_ledger_id, user_id, amount_minor)
    values (v_row.id, p_user_id, v_amount);
    v_total := v_total + v_amount;
  end loop;

  if v_total = 0 then
    return 0;
  end if;

  v_offset := least(v_total, v_receivable);

  update public.earnings_wallets
  set pending_minor = greatest(pending_minor - v_total, 0),
      available_minor = available_minor + (v_total - v_offset),
      receivable_minor = receivable_minor - v_offset,
      updated_at = now()
  where user_id = p_user_id;

  perform public.notify_finance(
    p_user_id, 'earnings_available',
    jsonb_build_object(
      'amount_minor', v_total - v_offset,
      'released_minor', v_total,
      'offset_minor', v_offset
    )
  );

  return v_total;
end;
$function$;

create or replace function public.release_all_matured_earnings()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_settings public.finance_settings;
  v_tz text;
  v_today date;
  v_weekly boolean;
  v_user uuid;
  v_count integer := 0;
begin
  select * into v_settings from public.finance_settings where id = 1;
  v_weekly := v_settings.payout_cadence = 'weekly';

  v_tz := public.finance_valid_tz(
    coalesce(nullif(trim(v_settings.reporting_timezone), ''), 'Europe/Istanbul'));
  v_today := (now() at time zone v_tz)::date;

  if v_weekly then
    -- Haftalık kapanış yalnızca ödeme gününde çalışır.
    if v_settings.payout_weekday is null
       or extract(isodow from v_today)::integer <> v_settings.payout_weekday then
      return 0;
    end if;
  elsif v_settings.earnings_hold_hours is null then
    return 0;
  end if;

  for v_user in
    select distinct el.user_id
    from public.earnings_ledger el
    where el.status = 'pending'
      and el.net_minor is not null
      and el.net_minor > 0
      and not exists (
        select 1 from public.earnings_releases er
        where er.earnings_ledger_id = el.id
      )
      and (
        (
          not v_weekly
          and el.created_at <= now() - make_interval(hours => v_settings.earnings_hold_hours)
        )
        or (
          v_weekly
          and exists (
            select 1 from public.profiles p
            where p.id = el.user_id
              and v_today - (p.created_at at time zone v_tz)::date >= 7
          )
        )
      )
  loop
    perform public.release_matured_earnings_internal(v_user);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

revoke all on function public.release_matured_earnings_internal(uuid) from public, anon, authenticated;
grant execute on function public.release_matured_earnings_internal(uuid) to service_role;

revoke all on function public.release_all_matured_earnings() from public, anon, authenticated;
grant execute on function public.release_all_matured_earnings() to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270317000000', 'weekly_earnings_release')
on conflict (version) do nothing;

commit;
