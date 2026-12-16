-- Yaratıcı kazanç eşiği bildirimi ve canlı kazanç takibi.
--
-- 1) Çekilebilir bakiye $50 eşiğine ulaşan her kullanıcı için ilgili izne
--    sahip yöneticilere bir kez bildirim + push gider. Eşik geçişi yalnızca
--    available_minor 5000'in altından 5000 ve üstüne çıktığında tetiklenir;
--    bakiye zaten eşiğin üstündeyken yapılan güncellemeler tekrar bildirmez.
--    notify_admins_queue_event dedupe anahtarı (event:user_id) sayesinde
--    kullanıcı başına yalnızca bir kez yazılır.
--
-- 2) earnings_wallets tablosu Supabase Realtime yayınına eklenir; yönetici
--    oturumları is_admin() RLS politikası sayesinde tüm cüzdan değişimlerini
--    alır. Realtime çalışmazsa istemci 30 sn'de bir yeniler.
--
-- 3) admin_list_creator_earnings: yönetici panelindeki canlı kazanç monitörü
--    için özet + filtrelenebilir kullanıcı listesi döner.

begin;

-- ---------------------------------------------------------------------------
-- Yönetici bildirimi: çekilebilir kazanç $50 eşiğine ulaştı
-- ---------------------------------------------------------------------------

create or replace function public.notify_admins_creator_earnings_ready()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_threshold constant bigint := 5000;
  v_username text;
  v_amount text;
  v_min integer;
begin
  if new.available_minor is null or new.available_minor < v_threshold then
    return new;
  end if;
  -- Eşik geçişi yalnızca bir kez: önce eşiğin altındaysa ya da yeni satırsa.
  if tg_op = 'UPDATE' and old.available_minor >= v_threshold then
    return new;
  end if;

  select pr.username into v_username
  from public.profiles pr
  where pr.id = new.user_id;

  select fs.min_withdrawal_minor into v_min
  from public.finance_settings fs
  where fs.id = 1;

  v_amount := to_char(new.available_minor / 100.0, 'FM9999999990.00');

  perform public.notify_admins_queue_event(
    'earnings_ready_50',
    'withdrawals.view',
    'Yaratıcı kazancı $50 eşiğinde',
    'Creator earnings reached $50',
    '@' || coalesce(v_username, 'Bir kullanıcı')
      || ' için çekilebilir kazanç $50 eşiğine ulaştı: $' || v_amount
      || '. Ödeme hazırlığı için kazancı inceleyin.',
    '@' || coalesce(v_username, 'A user')
      || ' now has $' || v_amount
      || ' withdrawable earnings and crossed the $50 mark. Review the account for payout readiness.',
    '/admin/earnings?user_id=' || new.user_id::text,
    'earnings_wallet',
    new.user_id,
    new.user_id,
    jsonb_build_object(
      'available_minor', new.available_minor,
      'threshold_minor', v_threshold,
      'min_withdrawal_minor', v_min
    )
  );

  return new;
exception when others then
  -- Bildirim hatası kazanç hareketini asla geri almaz.
  return new;
end;
$$;

revoke all on function public.notify_admins_creator_earnings_ready() from public;

drop trigger if exists earnings_wallets_admin_ready_alert on public.earnings_wallets;
create trigger earnings_wallets_admin_ready_alert
after insert or update of available_minor on public.earnings_wallets
for each row execute function public.notify_admins_creator_earnings_ready();

-- ---------------------------------------------------------------------------
-- Realtime yayını: cüzdan değişimleri yönetici oturumlarına anlık akar
-- ---------------------------------------------------------------------------

do $$ begin
  alter publication supabase_realtime add table public.earnings_wallets;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Yönetici canlı kazanç monitörü
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_creator_earnings(
  p_search text default null,
  p_filter text default 'all',
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_filter text := lower(coalesce(nullif(btrim(p_filter), ''), 'all'));
  v_min integer;
  v_threshold constant bigint := 5000;
  v_summary jsonb;
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('withdrawals.view');

  select fs.min_withdrawal_minor into v_min
  from public.finance_settings fs
  where fs.id = 1;

  -- Özet: tüm yaratıcıların bakiyeleri ve eşik sayaçları.
  select jsonb_build_object(
    'threshold_minor', v_threshold,
    'min_withdrawal_minor', v_min,
    'payout_batch_day', fs.payout_batch_day,
    'next_payout_date', to_char(public.next_payout_date(fs.payout_batch_day), 'YYYY-MM-DD'),
    'creators', (
      select count(*) from public.earnings_wallets w
      where w.pending_minor + w.available_minor + w.in_transaction_minor + w.withdrawn_minor > 0
    ),
    'available_minor', (
      select coalesce(sum(w.available_minor), 0) from public.earnings_wallets w
    ),
    'pending_minor', (
      select coalesce(sum(w.pending_minor), 0) from public.earnings_wallets w
    ),
    'in_transaction_minor', (
      select coalesce(sum(w.in_transaction_minor), 0) from public.earnings_wallets w
    ),
    'withdrawn_minor', (
      select coalesce(sum(w.withdrawn_minor), 0) from public.earnings_wallets w
    ),
    'ready_count', (
      select count(*) from public.earnings_wallets w
      where w.available_minor >= v_min
    ),
    'near_count', (
      select count(*) from public.earnings_wallets w
      where w.available_minor >= v_threshold and w.available_minor < v_min
    ),
    'pending_count', (
      select count(*) from public.earnings_wallets w
      where w.pending_minor > 0
    ),
    'open_requests', (
      select count(*) from public.withdrawal_requests wr
      where wr.status in ('pending', 'under_review', 'approved', 'processing')
    ),
    'open_request_minor', (
      select coalesce(sum(wr.amount_minor), 0) from public.withdrawal_requests wr
      where wr.status in ('pending', 'under_review', 'approved', 'processing')
    )
  )
  into v_summary
  from public.finance_settings fs
  where fs.id = 1;

  -- Filtreli toplam.
  select count(*)
  into v_total
  from public.earnings_wallets w
  left join public.profiles pr on pr.id = w.user_id
  where (v_search is null or pr.username ilike '%' || v_search || '%')
    and (
      v_search is not null
      or w.pending_minor + w.available_minor + w.in_transaction_minor + w.withdrawn_minor > 0
    )
    and (
      v_filter = 'all'
      or (v_filter = 'ready' and w.available_minor >= v_min)
      or (v_filter = 'near' and w.available_minor >= v_threshold and w.available_minor < v_min)
      or (v_filter = 'pending' and w.pending_minor > 0)
      or (v_filter = 'request' and exists (
        select 1 from public.withdrawal_requests wr
        where wr.user_id = w.user_id
          and wr.status in ('pending', 'under_review', 'approved', 'processing')
      ))
    );

  select coalesce(jsonb_agg(t.row order by t.ready desc, t.updated_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      w.updated_at,
      (w.available_minor >= v_min) as ready,
      jsonb_build_object(
        'user_id', w.user_id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'country_code', pr.country_code,
        'account_status', pp.status,
        'pending_minor', w.pending_minor,
        'available_minor', w.available_minor,
        'in_transaction_minor', w.in_transaction_minor,
        'withdrawn_minor', w.withdrawn_minor,
        'updated_at', w.updated_at,
        'kyc_status', coalesce(kv.status::text, 'required'),
        'lifetime_net_minor', coalesce(led.net_minor, 0),
        'lifetime_entries', coalesce(led.entries, 0),
        'last_earning_at', led.last_earning_at,
        'open_withdrawal', case when req.id is null then null else jsonb_build_object(
          'id', req.id,
          'amount_minor', req.amount_minor,
          'status', req.status::text,
          'requested_at', req.requested_at
        ) end
      ) as row
    from public.earnings_wallets w
    left join public.profiles pr on pr.id = w.user_id
    left join public.profiles_private pp on pp.user_id = w.user_id
    left join public.kyc_verifications kv on kv.user_id = w.user_id
    left join lateral (
      select
        coalesce(sum(el.net_minor), 0) as net_minor,
        count(*) as entries,
        max(el.created_at) as last_earning_at
      from public.earnings_ledger el
      where el.user_id = w.user_id
        and el.status in ('pending', 'available', 'paid')
    ) led on true
    left join lateral (
      select wr.id, wr.amount_minor, wr.status, wr.requested_at
      from public.withdrawal_requests wr
      where wr.user_id = w.user_id
        and wr.status in ('pending', 'under_review', 'approved', 'processing')
      order by wr.requested_at desc
      limit 1
    ) req on true
    where (v_search is null or pr.username ilike '%' || v_search || '%')
      and (
        v_search is not null
        or w.pending_minor + w.available_minor + w.in_transaction_minor + w.withdrawn_minor > 0
      )
      and (
        v_filter = 'all'
        or (v_filter = 'ready' and w.available_minor >= v_min)
        or (v_filter = 'near' and w.available_minor >= v_threshold and w.available_minor < v_min)
        or (v_filter = 'pending' and w.pending_minor > 0)
        or (v_filter = 'request' and req.id is not null)
      )
    order by (w.available_minor >= v_min) desc, w.updated_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object(
    'summary', v_summary,
    'filter', v_filter,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_creator_earnings(text, text, integer, integer) from public;
grant execute on function public.admin_list_creator_earnings(text, text, integer, integer) to authenticated;

commit;
