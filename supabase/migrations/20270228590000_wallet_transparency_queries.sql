-- =============================================================================
-- Güncel Cüzdan Coin — anlık bakiye sıralaması + tek kullanıcı coin kaynağı
-- =============================================================================
--
-- Yöneticinin iki ihtiyacı tek yerde karşılanır:
--
--   1) admin_wallet_balances: tüm kullanıcıların ANLIK coin bakiyeleri, en
--      yüksekten en düşüğe sıralı, sayfalı ve aramalı. Mevcut finance_users
--      fonksiyonu bir zaman aralığının hareketlerini sıralar; burada cüzdandaki
--      güncel bakiye sıralanır. Bu yüzden ayrı bir okuma fonksiyonudur.
--
--   2) admin_wallet_provenance: "bu kullanıcıda şu an 30 coin var, bu 30 coin
--      nasıl oluştu?" sorusunun tek yanıtı. Defterin tamamı, her satırın
--      kaynağı (yükleme paketi, görev, görev kazancı, davet, kimlik, karşılama,
--      avatar bonusu, yıldız, çerçeve, hediye, özel fotoğraf, sesli görüntülü
--      açma, arama, yönetici düzeltmesi), karşısındaki kullanıcı, tarih, saat,
--      bakiye öncesi/sonrası ve kazanç/görüşme/hediye/çekim listeleri döner.
--      Toplam giriş − toplam çıkış, cüzdandaki bakiye ile karşılaştırılır;
--      tutmuyorsa drift alanı görünür.
--
-- Salt okunurdur: hiçbir satır güncellenmez, hiçbir yetki/izin değişmez.
-- Yetkiler mevcut raporla aynıdır (users.view + finance.view), böylece eski
-- rapor ekranına erişimi olan her yönetici bu ekranı da açabilir.

begin;

-- ---------------------------------------------------------------------------
-- 1) Sıralama indeksi
-- ---------------------------------------------------------------------------
-- Bakiye azalan sıralama + sayfalama için. coin_wallets küçük bir tablo olsa da
-- tabloyu yeniden sıralamak yerine indeksten okutmak istiyoruz.
create index if not exists coin_wallets_total_coins_idx
  on public.coin_wallets (total_coins desc, user_id);

-- ---------------------------------------------------------------------------
-- 2) Anlık bakiye sıralaması
-- ---------------------------------------------------------------------------

create or replace function public.admin_wallet_balances(
  p_search text default null,
  p_country text default null,
  p_status text default null,
  p_only_positive boolean default true,
  p_sort text default 'coins_desc',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_sort text := case coalesce(nullif(btrim(p_sort), ''), 'coins_desc')
    when 'coins_desc' then 'coins_desc'
    when 'coins_asc' then 'coins_asc'
    when 'purchased_desc' then 'purchased_desc'
    when 'bonus_desc' then 'bonus_desc'
    when 'spent_desc' then 'spent_desc'
    when 'earnings_desc' then 'earnings_desc'
    when 'recent_desc' then 'recent_desc'
    else 'coins_desc'
  end;
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_country text := upper(nullif(btrim(coalesce(p_country, '')), ''));
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_rows jsonb;
  v_stats jsonb;
begin
  perform public.admin_require('users.view');
  perform public.admin_require('finance.view');

  -- Özet: süzülen kümenin tamamı üzerinden (sayfa değil, tüm liste).
  select jsonb_build_object(
    'total_count', count(*),
    'positive_count', count(*) filter (where cw.total_coins > 0),
    'coins_in_circulation', coalesce(sum(cw.total_coins), 0),
    'purchased_total', coalesce(sum(cw.purchased_coins), 0),
    'bonus_total', coalesce(sum(cw.bonus_coins), 0),
    'lifetime_spent_total', coalesce(sum(cw.spent_coins), 0),
    'top_balance', coalesce(max(cw.total_coins), 0)
  )
  into v_stats
  from public.coin_wallets cw
  join public.profiles pr on pr.id = cw.user_id
  left join public.profiles_private pp on pp.user_id = cw.user_id
  where (p_only_positive is not true or cw.total_coins > 0)
    and (v_country is null or pr.country_code = v_country)
    and (v_status is null or pp.status::text = v_status)
    and (
      v_search is null
      or pr.username ilike '%' || v_search || '%'
      or concat_ws(' ', pr.first_name, pr.last_name) ilike '%' || v_search || '%'
    );

  -- Liste satırları.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', x.user_id,
        'username', x.username,
        'display_name', x.display_name,
        'avatar_url', x.avatar_url,
        'country_code', x.country_code,
        'account_status', x.account_status,
        'created_at', x.created_at,
        'last_seen_at', x.last_seen_at,
        'online', x.online
      ) || jsonb_build_object(
        'total_coins', x.total_coins,
        'purchased_coins', x.purchased_coins,
        'bonus_coins', x.bonus_coins,
        'lifetime_spent_coins', x.lifetime_spent_coins,
        'wallet_updated_at', x.wallet_updated_at,
        'earnings_available_minor', x.earnings_available_minor,
        'earnings_pending_minor', x.earnings_pending_minor,
        'earnings_withdrawn_minor', x.earnings_withdrawn_minor,
        'earnings_currency', x.earnings_currency,
        'rank', x.rank_no
      )
      order by x.rank_no
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      cw.user_id,
      pr.username,
      coalesce(
        nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
        pr.username
      ) as display_name,
      pr.avatar_url,
      pr.country_code,
      pp.status::text as account_status,
      pr.created_at,
      up.last_seen_at,
      coalesce(up.last_seen_at >= now() - interval '5 minutes', false) as online,
      cw.total_coins,
      cw.purchased_coins,
      cw.bonus_coins,
      cw.spent_coins as lifetime_spent_coins,
      cw.updated_at as wallet_updated_at,
      coalesce(ew.available_minor, 0) as earnings_available_minor,
      coalesce(ew.pending_minor, 0) as earnings_pending_minor,
      coalesce(ew.withdrawn_minor, 0) as earnings_withdrawn_minor,
      coalesce(ew.currency, 'USD') as earnings_currency,
      -- Sıralama anahtarı her modda "küçük önce" olacak şekilde normalize
      -- edilir; böylece tek bir asc sıralama tüm modları doğru dizer ve
      -- rank, limit/offset öncesi tüm küme üzerinden hesaplanır.
      row_number() over (
        order by
          case v_sort
            when 'coins_asc' then cw.total_coins
            when 'purchased_desc' then -cw.purchased_coins
            when 'bonus_desc' then -cw.bonus_coins
            when 'spent_desc' then -cw.spent_coins
            when 'earnings_desc' then -coalesce(ew.available_minor, 0)::bigint
            when 'recent_desc' then -floor(extract(epoch from cw.updated_at))::bigint
            else -cw.total_coins
          end asc,
          cw.user_id asc
      ) as rank_no
    from public.coin_wallets cw
    join public.profiles pr on pr.id = cw.user_id
    left join public.profiles_private pp on pp.user_id = cw.user_id
    left join public.user_presence up on up.user_id = cw.user_id
    left join public.earnings_wallets ew on ew.user_id = cw.user_id
    where (p_only_positive is not true or cw.total_coins > 0)
      and (v_country is null or pr.country_code = v_country)
      and (v_status is null or pp.status::text = v_status)
      and (
        v_search is null
        or pr.username ilike '%' || v_search || '%'
        or concat_ws(' ', pr.first_name, pr.last_name) ilike '%' || v_search || '%'
      )
    order by
      case v_sort
        when 'coins_asc' then cw.total_coins
        when 'purchased_desc' then -cw.purchased_coins
        when 'bonus_desc' then -cw.bonus_coins
        when 'spent_desc' then -cw.spent_coins
        when 'earnings_desc' then -coalesce(ew.available_minor, 0)::bigint
        when 'recent_desc' then -floor(extract(epoch from cw.updated_at))::bigint
        else -cw.total_coins
      end asc,
      cw.user_id asc
    limit v_limit
    offset v_offset
  ) x;

  return jsonb_build_object(
    'rows', v_rows,
    'stats', coalesce(v_stats, '{}'::jsonb),
    'sort', v_sort,
    'limit', v_limit,
    'offset', v_offset,
    'generated_at', now()
  );
end;
$function$;

revoke all on function public.admin_wallet_balances(text, text, text, boolean, text, integer, integer)
  from public, anon;
grant execute on function public.admin_wallet_balances(text, text, text, boolean, text, integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Tek kullanıcının coin kaynağı (tam atıflı defter)
-- ---------------------------------------------------------------------------

create or replace function public.admin_wallet_provenance(
  p_user_id uuid,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 300
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := p_user_id;
  v_limit integer := greatest(1, least(coalesce(p_limit, 300), 500));
  v_calls_ok boolean := public.admin_has_permission('calls.view');
  v_earnings_ok boolean := public.admin_has_permission('earnings.view');
  v_profile public.profiles;
  v_private public.profiles_private;
  v_identity jsonb;
  v_wallet jsonb;
  v_earnings_wallet jsonb;
  v_reconciliation jsonb;
  v_breakdown jsonb;
  v_movements jsonb;
  v_earnings jsonb;
  v_calls jsonb;
  v_gifts jsonb;
  v_withdrawals jsonb;
begin
  perform public.admin_require('users.view');
  perform public.admin_require('finance.view');

  if v_uid is null then
    raise exception 'user_not_found';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'user_not_found';
  end if;

  select * into v_private from public.profiles_private where user_id = v_uid;

  v_identity := jsonb_build_object(
    'user_id', v_profile.id,
    'username', v_profile.username,
    'display_name', coalesce(
      nullif(btrim(concat_ws(' ', v_profile.first_name, v_profile.last_name)), ''),
      v_profile.username
    ),
    'avatar_url', v_profile.avatar_url,
    'country_code', v_profile.country_code,
    'language', v_private.language,
    'account_status', v_private.status::text,
    'created_at', v_profile.created_at
  );

  select jsonb_build_object(
    'purchased_coins', cw.purchased_coins,
    'bonus_coins', cw.bonus_coins,
    'total_coins', cw.total_coins,
    'lifetime_spent_coins', cw.spent_coins,
    'updated_at', cw.updated_at
  )
  into v_wallet
  from public.coin_wallets cw
  where cw.user_id = v_uid;

  v_wallet := coalesce(
    v_wallet,
    jsonb_build_object(
      'purchased_coins', 0,
      'bonus_coins', 0,
      'total_coins', 0,
      'lifetime_spent_coins', 0,
      'updated_at', null
    )
  );

  select jsonb_build_object(
    'currency', coalesce(ew.currency, 'USD'),
    'pending_minor', coalesce(ew.pending_minor, 0),
    'available_minor', coalesce(ew.available_minor, 0),
    'in_transaction_minor', coalesce(ew.in_transaction_minor, 0),
    'withdrawn_minor', coalesce(ew.withdrawn_minor, 0),
    'updated_at', ew.updated_at
  )
  into v_earnings_wallet
  from public.earnings_wallets ew
  where ew.user_id = v_uid;

  v_earnings_wallet := coalesce(
    v_earnings_wallet,
    jsonb_build_object(
      'currency', 'USD',
      'pending_minor', 0,
      'available_minor', 0,
      'in_transaction_minor', 0,
      'withdrawn_minor', 0,
      'updated_at', null
    )
  );

  -- Uzlaşma: cüzdandaki bakiye ile defterin neti kıyaslanır.
  select jsonb_build_object(
    'ledger_count', count(*),
    'total_in', coalesce(sum(cl.delta) filter (where cl.delta > 0), 0),
    'total_out', coalesce(-sum(cl.delta) filter (where cl.delta < 0), 0),
    'net', coalesce(sum(cl.delta), 0),
    'first_entry_at', min(cl.created_at),
    'last_entry_at', max(cl.created_at)
  ) || jsonb_build_object(
    'wallet_total', coalesce(max(cw.total_coins)::bigint, 0),
    'drift', coalesce(max(cw.total_coins)::bigint, 0) - coalesce(sum(cl.delta), 0)
  )
  into v_reconciliation
  from public.coin_ledger cl
  left join public.coin_wallets cw on cw.user_id = cl.user_id
  where cl.user_id = v_uid;

  -- Tür kırılımı: "bu coinler nerden geldi" sorusunun kısa tablosu.
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'entry_type', b.entry_type,
        'count', b.cnt,
        'in_coins', b.inflow,
        'out_coins', b.outflow,
        'net_coins', b.inflow - b.outflow,
        'first_at', b.first_at,
        'last_at', b.last_at
      )
      order by (b.inflow + b.outflow) desc, b.entry_type
    ),
    '[]'::jsonb
  )
  into v_breakdown
  from (
    select
      cl.entry_type::text as entry_type,
      count(*) as cnt,
      coalesce(sum(cl.delta) filter (where cl.delta > 0), 0) as inflow,
      coalesce(-sum(cl.delta) filter (where cl.delta < 0), 0) as outflow,
      min(cl.created_at) as first_at,
      max(cl.created_at) as last_at
    from public.coin_ledger cl
    where cl.user_id = v_uid
      and (p_from is null or cl.created_at >= p_from)
      and (p_to is null or cl.created_at <= p_to)
    group by cl.entry_type
  ) b;

  -- Defter satırları, her satırın tam atfıyla.
  with filtered as (
    select cl.*
    from public.coin_ledger cl
    where cl.user_id = v_uid
      and (p_from is null or cl.created_at >= p_from)
      and (p_to is null or cl.created_at <= p_to)
    order by cl.created_at desc, cl.id
    limit v_limit
  ),
  base as (
    select
      cl.id,
      cl.entry_type::text as entry_type,
      cl.coin_kind::text as coin_kind,
      cl.delta,
      cl.balance_before,
      cl.balance_after,
      cl.status::text as status,
      cl.created_at,
      cl.idempotency_key,
      cl.payment_id,
      cl.call_charge_id,
      cl.task_reward_id,
      cl.task_earn_reward_id,
      cl.frame_id,
      cl.gift_transaction_id,
      cl.referral_reward_id,
      cl.private_photo_id,
      cl.call_voice_unlock_id,
      cp.code as package_code,
      cp.name as package_name,
      cp.base_coins as package_base_coins,
      cp.bonus_coins as package_bonus_coins,
      p.amount_minor as payment_amount_minor,
      p.currency as payment_currency,
      p.provider as payment_provider,
      p.status::text as payment_status,
      p.paid_at as payment_paid_at,
      (
        select coalesce(sum(pr.amount_minor), 0)
        from public.payment_refunds pr
        where pr.payment_id = p.id
      ) as payment_refunded_minor,
      cc.call_id,
      cc.billed_seconds,
      cc.charged_coins,
      cc.shortfall_coins,
      cc.price_per_minute,
      c.status::text as call_status,
      c.duration_seconds as call_duration_seconds,
      case when cc.caller_id = cl.user_id then cc.callee_id else cc.caller_id end as call_peer_id,
      tk.code as task_code,
      coalesce(nullif(btrim(tk.title ->> 'en'), ''), nullif(btrim(tk.title ->> 'tr'), '')) as task_title,
      tel.role as task_earn_role,
      tel.coins as task_earn_coins,
      tel.counterpart_user_id as task_earn_counterpart_id,
      coalesce(nullif(btrim(tet.title ->> 'en'), ''), nullif(btrim(tet.title ->> 'tr'), '')) as task_earn_title,
      af.code as frame_code,
      af.rarity::text as frame_rarity,
      coalesce(nullif(btrim(af.name ->> 'en'), ''), nullif(btrim(af.name ->> 'tr'), '')) as frame_name,
      gt.gift_id,
      coalesce(gc.name_en, gc.name_tr) as gift_name,
      gt.rarity::text as gift_rarity,
      gt.quantity as gift_quantity,
      gt.unit_price as gift_unit_price,
      gt.total_coins as gift_total_coins,
      gt.call_id as gift_call_id,
      gt.post_id as gift_post_id,
      gt.conversation_id as gift_conversation_id,
      case when gt.sender_id = cl.user_id then gt.recipient_id else gt.sender_id end as gift_peer_id,
      rr.kind as referral_kind,
      rr.coins as referral_coins,
      rr.invite_id as referral_invitee_id,
      pp2.seller_id as photo_seller_id,
      pp2.buyer_id as photo_buyer_id,
      pp2.price_coins as photo_price_coins,
      vu.coins as voice_unlock_coins,
      vu.call_id as voice_unlock_call_id,
      srt.reward_type::text as star_reward_type,
      sr.reward_rank as star_reward_rank,
      sc.title as star_contest_title,
      fa.details ->> 'reason' as adjustment_reason,
      fa.actor_id as adjustment_actor_id,
      aa.username as adjustment_actor_username,
      case
        when cc.id is not null then
          case when cc.caller_id = cl.user_id then cc.callee_id else cc.caller_id end
        when gt.id is not null then
          case when gt.sender_id = cl.user_id then gt.recipient_id else gt.sender_id end
        when pp2.id is not null then
          case when pp2.seller_id = cl.user_id then pp2.buyer_id else pp2.seller_id end
        when vu.id is not null then
          case when c2.caller_id = cl.user_id then c2.callee_id else c2.caller_id end
        when tel.id is not null then tel.counterpart_user_id
        when rr.id is not null then rr.invite_id
        else null
      end as counterparty_id
    from filtered cl
    left join public.payments p on p.id = cl.payment_id
    left join public.coin_packages cp on cp.id = p.package_id
    left join public.call_charges cc on cc.id = cl.call_charge_id
    left join public.calls c on c.id = cc.call_id
    left join public.task_rewards tr on tr.id = cl.task_reward_id
    left join public.tasks tk on tk.id = tr.task_id
    left join public.task_reward_ledger tel on tel.id = cl.task_earn_reward_id
    left join public.tasks tet on tet.id = tel.task_id
    left join public.avatar_frames af on af.id = cl.frame_id
    left join public.gift_transactions gt on gt.id = cl.gift_transaction_id
    left join public.gift_catalog gc on gc.id = gt.gift_id
    left join public.referral_rewards rr on rr.id = cl.referral_reward_id
    left join public.private_photos pp2 on pp2.id = cl.private_photo_id
    left join public.call_voice_unlocks vu on vu.id = cl.call_voice_unlock_id
    left join public.calls c2 on c2.id = vu.call_id
    left join public.star_reward_transactions srt on srt.ledger_id = cl.id
    left join public.star_rewards sr on sr.id = srt.reward_id
    left join public.star_weekly_contests sc on sc.id = srt.contest_id
    left join lateral (
      select f.actor_id, f.details
      from public.finance_audit_log f
      where cl.entry_type = 'admin_adjustment'
        and f.target_user_id = cl.user_id
        and f.action = 'coin_wallet_adjusted'
        and f.created_at = cl.created_at
      order by f.id
      limit 1
    ) fa on true
    left join public.profiles aa on aa.id = fa.actor_id
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'entry_type', b.entry_type,
        'coin_kind', b.coin_kind,
        'is_income', b.delta > 0,
        'delta', b.delta,
        'balance_before', b.balance_before,
        'balance_after', b.balance_after,
        'status', b.status,
        'created_at', b.created_at,
        'idempotency_key', b.idempotency_key
      ) || jsonb_build_object(
        'source', case
          when b.entry_type = 'purchase' then 'coin_purchase'
          when b.entry_type = 'refund' then 'refund'
          when b.entry_type = 'bonus' then 'bonus'
          when b.entry_type = 'welcome_bonus' then 'welcome_bonus'
          when b.entry_type = 'identity_reward' then 'identity_reward'
          when b.entry_type = 'avatar_bonus' then 'avatar_bonus'
          when b.entry_type = 'referral_reward' then 'referral'
          when b.entry_type = 'task_reward' and b.task_earn_reward_id is not null then 'task_earn'
          when b.entry_type = 'task_reward' then 'task'
          when b.entry_type = 'star_reward' then 'star'
          when b.entry_type = 'call_spend' then 'call'
          when b.entry_type = 'call_voice_spend' then 'voice_unlock'
          when b.entry_type = 'gift_spend' then 'gift'
          when b.entry_type = 'frame_purchase' then 'frame'
          when b.entry_type = 'private_photo_purchase' then 'private_photo'
          when b.entry_type = 'private_photo_sale' then 'private_photo'
          when b.entry_type = 'admin_adjustment' then 'admin_adjustment'
          else b.entry_type
        end,
        'package_code', b.package_code,
        'package_name', b.package_name,
        'package_base_coins', b.package_base_coins,
        'package_bonus_coins', b.package_bonus_coins,
        'payment_amount_minor', b.payment_amount_minor,
        'payment_currency', b.payment_currency,
        'payment_provider', b.payment_provider,
        'payment_status', b.payment_status,
        'payment_paid_at', b.payment_paid_at,
        'payment_refunded_minor', b.payment_refunded_minor,
        'call_id', b.call_id,
        'call_status', b.call_status,
        'call_duration_seconds', b.call_duration_seconds,
        'call_billed_seconds', b.billed_seconds,
        'call_charged_coins', b.charged_coins,
        'call_shortfall_coins', b.shortfall_coins,
        'call_price_per_minute', b.price_per_minute,
        'task_code', b.task_code,
        'task_title', b.task_title,
        'task_earn_role', b.task_earn_role,
        'task_earn_title', b.task_earn_title,
        'frame_code', b.frame_code,
        'frame_name', b.frame_name,
        'frame_rarity', b.frame_rarity,
        'gift_name', b.gift_name,
        'gift_rarity', b.gift_rarity,
        'gift_quantity', b.gift_quantity,
        'gift_unit_price', b.gift_unit_price,
        'gift_total_coins', b.gift_total_coins,
        'gift_post_id', b.gift_post_id,
        'gift_call_id', b.gift_call_id,
        'gift_conversation_id', b.gift_conversation_id,
        'referral_kind', b.referral_kind,
        'referral_coins', b.referral_coins,
        'photo_price_coins', b.photo_price_coins,
        'voice_unlock_coins', b.voice_unlock_coins,
        'star_reward_type', b.star_reward_type,
        'star_reward_rank', b.star_reward_rank,
        'star_contest_title', b.star_contest_title,
        'adjustment_reason', b.adjustment_reason,
        'adjustment_actor_username', b.adjustment_actor_username
      ) || jsonb_build_object(
        'payment_id', b.payment_id,
        'call_charge_id', b.call_charge_id,
        'task_reward_id', b.task_reward_id,
        'task_earn_reward_id', b.task_earn_reward_id,
        'frame_id', b.frame_id,
        'gift_transaction_id', b.gift_transaction_id,
        'referral_reward_id', b.referral_reward_id,
        'private_photo_id', b.private_photo_id,
        'call_voice_unlock_id', b.call_voice_unlock_id,
        'voice_unlock_call_id', b.voice_unlock_call_id
      ) || jsonb_build_object(
        'counterparty_id', b.counterparty_id,
        'counterparty_username', cp2.username,
        'counterparty_name', coalesce(
          nullif(btrim(concat_ws(' ', cp2.first_name, cp2.last_name)), ''),
          cp2.username
        ),
        'counterparty_avatar_url', cp2.avatar_url
      )
      order by b.created_at desc, b.id
    ),
    '[]'::jsonb
  )
  into v_movements
  from base b
  left join public.profiles cp2 on cp2.id = b.counterparty_id;

  -- Kazanç satırları (karşı kullanıcıyla birlikte).
  if v_earnings_ok then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'created_at', x.created_at,
          'entry_type', x.entry_type,
          'status', x.status,
          'gross_coins', x.gross_coins,
          'commission_coins', x.commission_coins,
          'net_coins', x.net_coins,
          'gross_minor', x.gross_minor,
          'commission_minor', x.commission_minor,
          'net_minor', x.net_minor,
          'currency', x.currency,
          'commission_rate_bps', x.commission_rate_bps,
          'call_id', x.call_id,
          'billed_seconds', x.billed_seconds,
          'peer_username', x.peer_username,
          'peer_name', x.peer_name,
          'peer_avatar_url', x.peer_avatar_url
        )
        order by x.created_at desc, x.id
      ),
      '[]'::jsonb
    )
    into v_earnings
    from (
      select
        el.id,
        el.created_at,
        el.entry_type::text as entry_type,
        el.status::text as status,
        el.gross_coins,
        el.commission_coins,
        el.net_coins,
        el.gross_minor,
        el.commission_minor,
        el.net_minor,
        el.currency,
        el.commission_rate_bps,
        cc.call_id,
        cc.billed_seconds,
        peer.username as peer_username,
        coalesce(
          nullif(btrim(concat_ws(' ', peer.first_name, peer.last_name)), ''),
          peer.username
        ) as peer_name,
        peer.avatar_url as peer_avatar_url
      from public.earnings_ledger el
      join public.call_charges cc on cc.id = el.call_charge_id
      left join public.calls c on c.id = cc.call_id
      left join public.profiles peer
        on peer.id = case when cc.caller_id = v_uid then cc.callee_id else cc.caller_id end
      where el.user_id = v_uid
        and (p_from is null or el.created_at >= p_from)
        and (p_to is null or el.created_at <= p_to)
      order by el.created_at desc, el.id
      limit v_limit
    ) x;
  else
    v_earnings := '[]'::jsonb;
  end if;

  -- Görüşme satırları.
  if v_calls_ok then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'created_at', x.created_at,
          'status', x.status,
          'direction', x.direction,
          'duration_seconds', x.duration_seconds,
          'price_per_minute', x.price_per_minute,
          'billed_seconds', x.billed_seconds,
          'charged_coins', x.charged_coins,
          'shortfall_coins', x.shortfall_coins,
          'earnings_status', x.earnings_status,
          'peer_username', x.peer_username,
          'peer_name', x.peer_name,
          'peer_avatar_url', x.peer_avatar_url
        )
        order by x.created_at desc, x.id
      ),
      '[]'::jsonb
    )
    into v_calls
    from (
      select
        c.id,
        c.created_at,
        c.status::text as status,
        case when c.caller_id = v_uid then 'outgoing' else 'incoming' end as direction,
        c.duration_seconds,
        c.price_per_minute,
        cc.billed_seconds,
        cc.charged_coins,
        cc.shortfall_coins,
        cc.earnings_status::text as earnings_status,
        peer.username as peer_username,
        coalesce(
          nullif(btrim(concat_ws(' ', peer.first_name, peer.last_name)), ''),
          peer.username
        ) as peer_name,
        peer.avatar_url as peer_avatar_url
      from public.calls c
      left join public.call_charges cc on cc.call_id = c.id
      left join public.profiles peer
        on peer.id = case when c.caller_id = v_uid then c.callee_id else c.caller_id end
      where (c.caller_id = v_uid or c.callee_id = v_uid)
        and (p_from is null or c.created_at >= p_from)
        and (p_to is null or c.created_at <= p_to)
      order by c.created_at desc, c.id
      limit v_limit
    ) x;
  else
    v_calls := '[]'::jsonb;
  end if;

  -- Hediye satırları (gönderilen + alınan).
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.id,
        'created_at', x.created_at,
        'direction', x.direction,
        'gift_name', x.gift_name,
        'rarity', x.rarity,
        'quantity', x.quantity,
        'unit_price', x.unit_price,
        'total_coins', x.total_coins,
        'status', x.status,
        'target', x.target,
        'peer_username', x.peer_username,
        'peer_name', x.peer_name
      )
      order by x.created_at desc, x.id
    ),
    '[]'::jsonb
  )
  into v_gifts
  from (
    select
      gt.id,
      gt.created_at,
      case when gt.sender_id = v_uid then 'sent' else 'received' end as direction,
      coalesce(gc.name_en, gc.name_tr) as gift_name,
      gt.rarity::text as rarity,
      gt.quantity,
      gt.unit_price,
      gt.total_coins,
      gt.status::text as status,
      case
        when gt.call_id is not null then 'call'
        when gt.post_id is not null then 'post'
        when gt.conversation_id is not null then 'chat'
        else 'profile'
      end as target,
      peer.username as peer_username,
      coalesce(
        nullif(btrim(concat_ws(' ', peer.first_name, peer.last_name)), ''),
        peer.username
      ) as peer_name
    from public.gift_transactions gt
    left join public.gift_catalog gc on gc.id = gt.gift_id
    left join public.profiles peer
      on peer.id = case when gt.sender_id = v_uid then gt.recipient_id else gt.sender_id end
    where (gt.sender_id = v_uid or gt.recipient_id = v_uid)
      and (p_from is null or gt.created_at >= p_from)
      and (p_to is null or gt.created_at <= p_to)
    order by gt.created_at desc, gt.id
    limit v_limit
  ) x;

  -- Çekim talepleri (kazancın akıbeti).
  if v_earnings_ok then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'requested_at', x.requested_at,
          'resolved_at', x.resolved_at,
          'status', x.status,
          'amount_minor', x.amount_minor,
          'currency', x.currency,
          'provider', x.provider,
          'failure_reason', x.failure_reason
        )
        order by x.requested_at desc, x.id
      ),
      '[]'::jsonb
    )
    into v_withdrawals
    from (
      select
        wr.id,
        wr.requested_at,
        wr.resolved_at,
        wr.status::text as status,
        wr.amount_minor,
        wr.currency,
        wr.provider,
        wr.failure_reason
      from public.withdrawal_requests wr
      where wr.user_id = v_uid
        and (p_from is null or wr.requested_at >= p_from)
        and (p_to is null or wr.requested_at <= p_to)
      order by wr.requested_at desc, wr.id
      limit 50
    ) x;
  else
    v_withdrawals := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'identity', v_identity,
    'wallet', v_wallet,
    'earnings_wallet', v_earnings_wallet,
    'reconciliation', coalesce(v_reconciliation, '{}'::jsonb),
    'breakdown', coalesce(v_breakdown, '[]'::jsonb),
    'movements', coalesce(v_movements, '[]'::jsonb),
    'earnings', coalesce(v_earnings, '[]'::jsonb),
    'calls', coalesce(v_calls, '[]'::jsonb),
    'gifts', coalesce(v_gifts, '[]'::jsonb),
    'withdrawals', coalesce(v_withdrawals, '[]'::jsonb),
    'permissions', jsonb_build_object(
      'calls', v_calls_ok,
      'earnings', v_earnings_ok
    ),
    'filters', jsonb_build_object('from', p_from, 'to', p_to),
    'limit', v_limit,
    'generated_at', now()
  );
end;
$function$;

revoke all on function public.admin_wallet_provenance(uuid, timestamptz, timestamptz, integer)
  from public, anon;
grant execute on function public.admin_wallet_provenance(uuid, timestamptz, timestamptz, integer)
  to authenticated;

commit;
