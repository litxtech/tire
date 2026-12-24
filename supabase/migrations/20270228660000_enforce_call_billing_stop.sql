-- ---------------------------------------------------------------------------
-- Bakiye bitince görüşmeyi SUNUCU durdurur
-- ---------------------------------------------------------------------------
-- Peşin dakika modeli 20270228620000 ile geldi: dakika başında tahsilat,
-- sıradaki dakika ödenemiyorsa çağrı o sınırda durmalı. Şu an durdurma kararı
-- tamamen istemcide (10 sn'de bir okunan get_call_billing + 8 sn'lik uyarı
-- süresi). Bu, iki nedenle yeterli değil:
--
--   1) 2026-12-24 canlı test (melihs, 200 coin, dakika 70 coin): 2. dakika
--      13:00:57'de tahsil edildi, bakiye 60 → sıradaki dakika ödenemez, ama
--      görüşme 13:03:00'e kadar sürdü. Kullanıcı kendi eliyle bitirdiği için
--      end_reason 'completed' yazıldı; 67 saniyelik süre karşılıksız kullanıldı.
--   2) İki taraf da uygulamayı arka plana alırsa kalp atışı kesilir; çağrı
--      close_stale_calls'ın 10 dakikalık bayatlık eşiğine takılana kadar açık
--      kalır. Ücretlendirme son doğrulanan an + 30 sn ile sınırlı olduğundan
--      bu süre kullanıcıya bedava kalır.
--
-- Bu migration kararı sunucuya taşır:
--   A) record_call_billing_heartbeat: ödenen süre bitti ve sıradaki dakika
--      karşılanamıyor ise çağrıyı 'insufficient_balance' ile kendisi kapatır
--      (istemci sürümünden bağımsız).
--   B) close_unpaid_active_calls + pg_cron: hiç kalp atışı gelmese bile 2
--      dakikada bir tarama yapıp aynı şartı sağlayan çağrıları kapatır.
--
-- İstemci 4-15 sn önce davranırsa kapanış yine 'insufficient_balance' olur ve
-- sunucu yalnızca yedek olarak devreye girer.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- A) Heartbeat: sınır geçildi ve ödeme yapılamıyor → sunucu kapatır
-- ---------------------------------------------------------------------------
create or replace function public.record_call_billing_heartbeat(p_call_id uuid)
 returns table(
   call_id uuid,
   started_at timestamp with time zone,
   last_verified_at timestamp with time zone,
   elapsed_seconds integer,
   billed_minutes integer,
   charged_coins bigint,
   price_per_minute smallint,
   balance_total bigint,
   paid_until_seconds integer,
   next_minute_payable boolean
 )
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_call public.calls;
  v_charge public.call_charges;
  v_wallet public.coin_wallets;
  v_balance bigint;
  v_stop_deadline integer;
begin
  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;
  if v_call.status <> 'accepted' or v_call.answered_at is null then
    raise exception 'invalid_call_state';
  end if;

  update public.calls c
  set
    billing_started_at = coalesce(c.billing_started_at, now()),
    billing_last_verified_at = now(),
    billing_status = 'active'
  where c.id = p_call_id
  returning * into v_call;

  elapsed_seconds := greatest(
    0,
    floor(extract(epoch from (now() - v_call.billing_started_at)))::integer
  );

  -- İçinde bulunulan dakikanın bedeli peşindir: 0–59 sn → 1, 60–119 sn → 2.
  billed_minutes := public.bill_call_minutes(
    p_call_id,
    floor(elapsed_seconds / 60)::integer + 1
  );

  select * into v_charge
  from public.call_charges cc
  where cc.call_id = p_call_id;
  perform public.ensure_finance_accounts(v_call.caller_id);
  select * into v_wallet from public.coin_wallets where user_id = v_call.caller_id;
  v_balance := coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0);

  call_id := v_call.id;
  started_at := v_call.billing_started_at;
  last_verified_at := v_call.billing_last_verified_at;
  price_per_minute := v_call.price_per_minute;
  charged_coins := coalesce(v_charge.charged_coins, 0)::bigint;
  balance_total := v_balance;
  paid_until_seconds := greatest(0, billed_minutes * 60 - elapsed_seconds);
  next_minute_payable := v_balance >= v_call.price_per_minute::bigint;

  -- Sunucu garantisi: ödemesi yapılmış süre doldu ve sıradaki dakika
  -- karşılanamıyor. 15 saniyelik pay, istemcideki geri sayımın (kalan süre +
  -- 4 sn) her zaman önce davranması içindir; kullanıcı coin yüklediyse bu
  -- satıra gelinmez, çünkü next_minute_payable yeniden true olur.
  if not next_minute_payable then
    v_stop_deadline := billed_minutes * 60 + 15;
    if elapsed_seconds > v_stop_deadline then
      paid_until_seconds := 0;
      perform public.finalize_accepted_call(p_call_id, 'insufficient_balance');
    end if;
  end if;

  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- B) Kalp atışı kesilirse: pg_cron taraması
-- ---------------------------------------------------------------------------
-- Aynı şart, daha geniş pay (45 sn): tarama 2 dakikada bir koştuğu için
-- istemciye ve heartbeat'e hiç dokunmayan çağrıları da yakalar. Bakiye bu
-- anda sıradaki dakikaya yetiyorsa çağrıya dokunulmaz.
create or replace function public.close_unpaid_active_calls()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $$
declare
  v_id uuid;
  v_closed integer := 0;
begin
  for v_id in
    select c.id
    from public.calls c
    left join public.call_charges cc on cc.call_id = c.id
    join public.coin_wallets w on w.user_id = c.caller_id
    where c.status = 'accepted'
      and c.billing_started_at is not null
      and c.price_per_minute::bigint > 0
      and (coalesce(w.purchased_coins, 0) + coalesce(w.bonus_coins, 0))
          < c.price_per_minute::bigint
      and floor(extract(epoch from (now() - c.billing_started_at)))::integer
          > (coalesce(floor(cc.billed_seconds / 60), 0)::integer * 60) + 45
    for update of c
  loop
    perform public.finalize_accepted_call(v_id, 'insufficient_balance');
    v_closed := v_closed + 1;
  end loop;

  return v_closed;
end;
$$;

comment on function public.close_unpaid_active_calls() is
  'Ödemesi bitmiş ve bakiyesi sıradaki dakikaya yetmeyen kabul edilmiş çağrıları '
  'insufficient_balance ile kapatır. Yalnızca pg_cron / service_role koşar.';

revoke all on function public.close_unpaid_active_calls() from public, anon, authenticated;
grant execute on function public.close_unpaid_active_calls() to service_role;

select cron.schedule('call_billing_stop', '*/2 * * * *',
  'select public.close_unpaid_active_calls()');

insert into supabase_migrations.schema_migrations (version, name)
values ('20270228660000', 'enforce_call_billing_stop')
on conflict (version) do nothing;
