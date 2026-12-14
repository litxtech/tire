begin;

-- ---------------------------------------------------------------------------
-- SIGO STAR — kazanan coin ödüllerinin otomatik yüklenmesi
--
-- Haftalık yarışma sonuçlandığında star_finalize_contest coin ödüllerini
-- "pending" olarak yazar. Bu migration, ödül satırı oluştuğu anda cüzdanı
-- otomatik yükler; böylece admin panelinden elle dağıtım gerekmez.
--
-- Yükleme, mevcut admin dağıtımıyla aynı defter kurallarını kullanır:
--   coin_ledger (star_reward, bonus), coin_wallets.bonus_coins,
--   star_reward_transactions ve idempotency anahtarı star_reward:<reward_id>.
-- Aynı anda uygulama içi bildirim ve (tercih/cihaz varsa) push kuyruğu
-- kaydı üretilir.
-- ---------------------------------------------------------------------------

create or replace function public.star_credit_reward(p_reward_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reward public.star_rewards;
  v_contest public.star_weekly_contests;
  v_wallet public.coin_wallets;
  v_ledger_id uuid;
  v_notification_id uuid;
  v_idem text;
  v_lang text;
  v_title text;
  v_body text;
  v_rank_label text;
begin
  select * into v_reward
  from public.star_rewards
  where id = p_reward_id
  for update;

  if not found or v_reward.reward_type <> 'coins' then
    return null;
  end if;

  if v_reward.status = 'distributed' then
    select t.ledger_id into v_ledger_id
    from public.star_reward_transactions t
    where t.reward_id = v_reward.id;
    return v_ledger_id;
  end if;

  if v_reward.status <> 'pending' then
    return null;
  end if;

  if v_reward.coin_amount <= 0 then
    update public.star_rewards
       set status = 'cancelled',
           cancelled_at = now(),
           cancel_reason = 'invalid_amount'
     where id = v_reward.id;
    return null;
  end if;

  v_idem := 'star_reward:' || v_reward.id::text;

  select l.id into v_ledger_id
  from public.coin_ledger l
  where l.idempotency_key = v_idem;

  -- Defter kaydı varsa işlem yarıda kalmıştır: eksik parçalar tamamlanır,
  -- bakiye ikinci kez artırılmaz.
  if v_ledger_id is null then
    perform public.ensure_finance_accounts(v_reward.user_id);

    select * into v_wallet
    from public.coin_wallets
    where user_id = v_reward.user_id
    for update;

    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta,
      balance_before, balance_after, status, idempotency_key
    )
    values (
      v_reward.user_id, 'star_reward', 'bonus', v_reward.coin_amount,
      v_wallet.bonus_coins, v_wallet.bonus_coins + v_reward.coin_amount,
      'completed', v_idem
    )
    returning id into v_ledger_id;

    update public.coin_wallets
       set bonus_coins = bonus_coins + v_reward.coin_amount,
           updated_at = now()
     where user_id = v_reward.user_id;
  end if;

  insert into public.star_reward_transactions (
    user_id, reward_id, contest_id, reward_type, amount, coin_kind, ledger_id
  )
  values (
    v_reward.user_id, v_reward.id, v_reward.contest_id, 'coins',
    v_reward.coin_amount, 'bonus', v_ledger_id
  )
  on conflict (reward_id) do nothing;

  update public.star_rewards
     set status = 'distributed',
         distributed_at = coalesce(distributed_at, now())
   where id = v_reward.id;

  select * into v_contest
  from public.star_weekly_contests
  where id = v_reward.contest_id;

  -- Uygulama içi bildirim: bildirim merkezinde STAR ödülü olarak görünür
  -- ve dokununca /star ekranını açar.
  if public.notifications_enabled(v_reward.user_id, 'system') then
    insert into public.notifications (
      user_id, kind, entity_type, entity_id, group_key, data
    )
    values (
      v_reward.user_id,
      'system',
      'star_reward',
      v_reward.id,
      'star_contest:' || v_reward.contest_id::text,
      jsonb_build_object(
        'star', true,
        'auto', true,
        'reward_type', 'coins',
        'contest_id', v_reward.contest_id,
        'contest_title', coalesce(v_contest.title, 'SIGO STAR'),
        'post_id', v_reward.post_id,
        'rank', v_reward.reward_rank,
        'coins', v_reward.coin_amount,
        'ledger_id', v_ledger_id,
        'deep_link', '/star'
      )
    )
    returning id into v_notification_id;
  end if;

  -- Push yalnızca tercih açık ve kayıtlı cihaz varsa kuyruğa girer.
  -- Metin, kullanıcının profil dilinde hazırlanır.
  if public.notifications_enabled(v_reward.user_id, 'finance')
     and exists (
       select 1 from public.push_devices d
       where d.user_id = v_reward.user_id and not d.disabled
     ) then
    select nullif(pp.language, '') into v_lang
    from public.profiles_private pp
    where pp.user_id = v_reward.user_id;
    v_lang := coalesce(v_lang, 'en');

    if v_lang = 'tr' then
      v_rank_label := v_reward.reward_rank::text || '. sıra';
      v_title := case
        when v_reward.reward_rank = 1 then 'SIGO STAR birincisi oldun'
        else 'SIGO STAR ödülün yüklendi'
      end;
      v_body := coalesce(v_contest.title, 'SIGO STAR') || ' · ' || v_rank_label ||
        ' · ' || v_reward.coin_amount::text || ' coin cüzdanına yüklendi.';
    else
      v_rank_label := 'rank #' || v_reward.reward_rank::text;
      v_title := case
        when v_reward.reward_rank = 1 then 'You won SIGO STAR'
        else 'Your SIGO STAR reward is in'
      end;
      v_body := coalesce(v_contest.title, 'SIGO STAR') || ' · ' || v_rank_label ||
        ' · ' || v_reward.coin_amount::text || ' coins added to your wallet.';
    end if;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_reward.user_id,
      'system',
      'star_reward:' || v_reward.id::text,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/star',
          'type', 'star_reward',
          'notification_id', v_notification_id
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return v_ledger_id;
end;
$$;

revoke all on function public.star_credit_reward(uuid) from public, anon, authenticated;
grant execute on function public.star_credit_reward(uuid) to service_role;

-- Bekleyen tüm coin ödüllerini tüket (yarıda kalan işlemleri onarır).
create or replace function public.star_credit_pending_rewards(p_contest_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reward record;
  v_credited integer := 0;
  v_coins bigint := 0;
begin
  for v_reward in
    select id, coin_amount
    from public.star_rewards
    where reward_type = 'coins'
      and status = 'pending'
      and (p_contest_id is null or contest_id = p_contest_id)
    order by created_at
    for update skip locked
  loop
    if public.star_credit_reward(v_reward.id) is not null then
      v_credited := v_credited + 1;
      v_coins := v_coins + v_reward.coin_amount;
    end if;
  end loop;

  return jsonb_build_object('credited', v_credited, 'coins', v_coins);
end;
$$;

revoke all on function public.star_credit_pending_rewards(uuid) from public, anon, authenticated;
grant execute on function public.star_credit_pending_rewards(uuid) to service_role;

-- Finalizasyon coin ödülünü yazdığı anda cüzdan da yüklenir.
create or replace function public.star_rewards_auto_credit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Yükleme başarısız olursa finalizasyon geri alınmaz; ödül "pending"
  -- kalır ve admin panelinden ya da star_credit_pending_rewards ile
  -- yeniden denenebilir.
  begin
    perform public.star_credit_reward(new.id);
  exception when others then
    raise warning 'star_reward_credit_failed reward=% error=%', new.id, sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.star_rewards_auto_credit() from public, anon, authenticated;

drop trigger if exists star_rewards_auto_credit on public.star_rewards;
create trigger star_rewards_auto_credit
after insert on public.star_rewards
for each row
when (new.reward_type = 'coins' and new.status = 'pending')
execute function public.star_rewards_auto_credit();

-- Bu migration öncesinde sonuçlanmış yarışmalardan kalan bekleyen ödüller
-- varsa tek seferde yüklenir.
do $$
declare
  v_reward record;
begin
  for v_reward in
    select id from public.star_rewards
    where reward_type = 'coins' and status = 'pending'
    order by created_at
  loop
    begin
      perform public.star_credit_reward(v_reward.id);
    exception when others then
      raise warning 'star_reward_backfill_failed reward=% error=%', v_reward.id, sqlerrm;
    end;
  end loop;
end;
$$;

notify pgrst, 'reload schema';

commit;
