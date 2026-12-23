begin;

-- ---------------------------------------------------------------------------
-- Haftalık Zenginler: yönetici coin düzenlemesi (manuel override).
--
-- Yönetici, bir kullanıcının belirli bir haftadaki görünen haftalık coin
-- değerini değiştirebilir veya sıfırlayabilir. Kayıt coin_ledger'a ve
-- ödeme tablolarına dokunmaz; yalnızca sıralama okumasında uygulanır:
--   * Bu hafta / arşivlenmemiş geçmiş: wealth_week_totals üzerinden
--     (snapshot, my_rank, sync, finalize dahil) otomatik yansır.
--   * Arşivlenmiş haftalar: dondurulmuş entries jsonb okunurken
--     wealth_apply_coin_overrides ile uygulanır.
-- Tüm değişiklikler admin_audit_log'a gerekçesiyle yazılır.
-- ---------------------------------------------------------------------------

create table public.weekly_wealth_coin_overrides (
  week_start date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  coins bigint not null check (coins >= 0),
  reason text not null check (char_length(btrim(reason)) >= 3),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (week_start, user_id)
);

create index weekly_wealth_coin_overrides_user_idx
  on public.weekly_wealth_coin_overrides (user_id);

alter table public.weekly_wealth_coin_overrides enable row level security;
revoke all on table public.weekly_wealth_coin_overrides from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Haftalık toplam: satın alma/iade toplamı + manuel override.
-- Override değeri 0 ise kullanıcı o hafta listeden çıkarılır.
-- ---------------------------------------------------------------------------
create or replace function public.wealth_week_totals(p_week date)
returns table (user_id uuid, coins bigint, first_paid_at timestamptz, purchase_count int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with base as (
    select
      l.user_id,
      sum(l.delta)::bigint as coins,
      min(p.paid_at) as first_paid_at,
      count(distinct l.payment_id)::int as purchase_count
    from public.coin_ledger l
    join public.payments p on p.id = l.payment_id
    where l.coin_kind = 'purchased'
      and l.entry_type in ('purchase', 'refund')
      and l.status = 'completed'
      and p.paid_at is not null
      and public.wealth_week_start(p.paid_at) = p_week
    group by l.user_id
  )
  select
    b.user_id,
    coalesce(o.coins, b.coins) as coins,
    b.first_paid_at,
    b.purchase_count
  from base b
  left join public.weekly_wealth_coin_overrides o
    on o.week_start = p_week
   and o.user_id = b.user_id
  where coalesce(o.coins, b.coins) > 0;
$$;

revoke all on function public.wealth_week_totals(date) from public, anon, authenticated;
grant execute on function public.wealth_week_totals(date) to service_role;

-- ---------------------------------------------------------------------------
-- Arşivlenmiş entries jsonb üzerine override uygulama.
-- Coin değerleri değiştirilir, 0 olanlar listeden çıkarılır ve sıralar
-- (coins azalan, eski sıra artan) yeniden numaralanır. total_coins farkı
-- döner. Anonimleştirilmiş (uuid olmayan) girdilere dokunmaz.
-- ---------------------------------------------------------------------------
create or replace function public.wealth_apply_coin_overrides(
  p_week date,
  p_entries jsonb,
  p_total_coins bigint
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with src as (
    select
      t.e as entry,
      t.e ->> 'user_id' as uid,
      case
        when t.e ->> 'user_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then (t.e ->> 'user_id')::uuid
      end as uid_uuid,
      coalesce((t.e ->> 'rank')::int, t.ord::int) as old_rank,
      coalesce((t.e ->> 'coins')::bigint, 0) as old_coins,
      t.ord::int as ord
    from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) with ordinality as t(e, ord)
  ),
  merged as (
    select
      s.uid,
      s.entry,
      s.old_rank,
      s.old_coins,
      s.ord,
      o.coins as override_coins,
      coalesce(o.coins, s.old_coins) as new_coins
    from src s
    left join public.weekly_wealth_coin_overrides o
      on o.week_start = p_week
     and o.user_id = s.uid_uuid
  ),
  rebuilt as (
    select
      jsonb_set(
        jsonb_set(m.entry, '{coins}', to_jsonb(m.new_coins), true),
        '{rank}',
        to_jsonb(row_number() over (
          order by m.new_coins desc, m.old_rank asc, m.uid asc nulls last, m.ord asc
        )),
        true
      ) as entry
    from merged m
    where m.new_coins > 0
  ),
  delta as (
    select coalesce(sum(m.override_coins - m.old_coins), 0)::bigint as value
    from merged m
    where m.override_coins is not null
  )
  select jsonb_build_object(
    'entries', coalesce(
      (select jsonb_agg(b.entry order by (b.entry ->> 'rank')::int) from rebuilt b),
      '[]'::jsonb
    ),
    'total_coins', greatest(coalesce(p_total_coins, 0) + (select value from delta), 0)
  );
$$;

revoke all on function public.wealth_apply_coin_overrides(date, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.wealth_apply_coin_overrides(date, jsonb, bigint) to service_role;

-- ---------------------------------------------------------------------------
-- Liderlik tablosu: arşiv dalında override uygulanır.
-- ---------------------------------------------------------------------------
create or replace function public.get_wealth_leaderboard(p_week date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_current date := public.wealth_week_start(now());
  v_week date;
  v_uid uuid := (select auth.uid());
  v_archive public.weekly_wealth_archives;
  v_patched jsonb;
  v_archive_entries jsonb;
  v_snapshot jsonb;
  v_me jsonb;
  v_enabled boolean;
  v_entries jsonb;
begin
  if p_week is null then
    v_week := v_current;
  else
    v_week := date_trunc('week', p_week)::date;
    if v_week > v_current then
      raise exception 'invalid_week';
    end if;
  end if;

  select enabled into v_enabled from public.wealth_settings where id = 1;

  if v_week = v_current then
    v_snapshot := public.wealth_snapshot(v_week, 100);
    if v_uid is not null then
      select e into v_me
      from jsonb_array_elements(coalesce(v_snapshot -> 'entries', '[]'::jsonb)) e
      where e ->> 'user_id' = v_uid::text;
      if v_me is null then
        v_me := public.wealth_my_rank(v_week, v_uid);
      end if;
    end if;

    v_entries := public.wealth_entries_visible(
      coalesce(v_snapshot -> 'entries', '[]'::jsonb), v_uid
    );

    return jsonb_build_object(
      'week_start', v_week,
      'week_end', v_week + 6,
      'is_current', true,
      'is_finalized', false,
      'participant_count', coalesce((v_snapshot ->> 'participant_count')::int, 0),
      'total_coins', coalesce((v_snapshot ->> 'total_coins')::bigint, 0),
      'entries', v_entries,
      'me', v_me,
      'settings_enabled', coalesce(v_enabled, true)
    );
  end if;

  select * into v_archive
  from public.weekly_wealth_archives a
  where a.week_start = v_week;

  if found then
    v_patched := public.wealth_apply_coin_overrides(
      v_week, v_archive.entries, v_archive.total_coins
    );
    v_archive_entries := coalesce(v_patched -> 'entries', '[]'::jsonb);

    if v_uid is not null then
      select e into v_me
      from jsonb_array_elements(v_archive_entries) e
      where e ->> 'user_id' = v_uid::text;
    end if;

    v_entries := public.wealth_entries_visible(v_archive_entries, v_uid);

    return jsonb_build_object(
      'week_start', v_archive.week_start,
      'week_end', v_archive.week_start + 6,
      'is_current', false,
      'is_finalized', true,
      'participant_count', v_archive.participant_count,
      'total_coins', coalesce((v_patched ->> 'total_coins')::bigint, v_archive.total_coins),
      'entries', v_entries,
      'me', v_me,
      'settings_enabled', coalesce(v_enabled, true)
    );
  end if;

  -- Arşivi henüz oluşmamış geçmiş hafta: canlı hesapla.
  v_snapshot := public.wealth_snapshot(v_week, 100);
  if v_uid is not null then
    select e into v_me
    from jsonb_array_elements(coalesce(v_snapshot -> 'entries', '[]'::jsonb)) e
    where e ->> 'user_id' = v_uid::text;
    if v_me is null then
      v_me := public.wealth_my_rank(v_week, v_uid);
    end if;
  end if;

  v_entries := public.wealth_entries_visible(
    coalesce(v_snapshot -> 'entries', '[]'::jsonb), v_uid
  );

  return jsonb_build_object(
    'week_start', v_week,
    'week_end', v_week + 6,
    'is_current', false,
    'is_finalized', false,
    'participant_count', coalesce((v_snapshot ->> 'participant_count')::int, 0),
    'total_coins', coalesce((v_snapshot ->> 'total_coins')::bigint, 0),
    'entries', v_entries,
    'me', v_me,
    'settings_enabled', coalesce(v_enabled, true)
  );
end;
$$;

revoke all on function public.get_wealth_leaderboard(date) from public, anon;
grant execute on function public.get_wealth_leaderboard(date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Hafta listesi: arşiv satırlarının toplamı override farkını yansıtır.
-- ---------------------------------------------------------------------------
create or replace function public.get_wealth_weeks()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_current date := public.wealth_week_start(now());
  v_stats record;
  v_weeks jsonb;
begin
  select count(*)::int as pc, coalesce(sum(coins), 0)::bigint as tc
  into v_stats
  from public.wealth_week_totals(v_current);

  select coalesce(jsonb_agg(w order by (w ->> 'week_start') desc), '[]'::jsonb)
  into v_weeks
  from (
    select jsonb_build_object(
      'week_start', a.week_start,
      'participant_count', a.participant_count,
      'total_coins', coalesce(
        (public.wealth_apply_coin_overrides(a.week_start, a.entries, a.total_coins) ->> 'total_coins')::bigint,
        a.total_coins
      ),
      'finalized', true,
      'is_current', false
    ) as w
    from public.weekly_wealth_archives a
    union all
    select jsonb_build_object(
      'week_start', v_current,
      'participant_count', v_stats.pc,
      'total_coins', v_stats.tc,
      'finalized', false,
      'is_current', true
    )
  ) s;

  return jsonb_build_object('current_week', v_current, 'weeks', v_weeks);
end;
$$;

revoke all on function public.get_wealth_weeks() from public, anon;
grant execute on function public.get_wealth_weeks() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Admin özet: mevcut manuel düzenlemeler listesi de döner.
-- ---------------------------------------------------------------------------
create or replace function public.admin_wealth_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.wealth_settings;
  v_queue jsonb;
  v_queue_oldest timestamptz;
  v_suspicious jsonb;
  v_overrides jsonb;
begin
  perform public.admin_require('wealth.view');

  select * into v_settings from public.wealth_settings where id = 1;

  select coalesce(jsonb_object_agg(status, cnt), '{}'::jsonb)
  into v_queue
  from (
    select status, count(*)::int as cnt
    from public.push_queue
    where created_at > now() - interval '14 days'
    group by status
  ) q;

  select min(next_attempt_at) into v_queue_oldest
  from public.push_queue
  where status = 'queued';

  select coalesce(jsonb_agg(row order by ts desc), '[]'::jsonb)
  into v_suspicious
  from (
    select
      jsonb_build_object(
        'id', p.id,
        'user_id', p.user_id,
        'username', pr.username,
        'provider', p.provider,
        'status', p.status,
        'amount_minor', p.amount_minor,
        'currency', p.currency,
        'total_coins', p.total_coins,
        'paid_at', p.paid_at,
        'refunded_at', p.refunded_at,
        'flag',
          case
            when p.refunded_at is not null or p.status = 'refunded' then 'refund'
            when p.status in ('failed', 'cancelled') then p.status::text
            when p.total_coins >= 100000 then 'large'
            else 'review'
          end
      ) as row,
      coalesce(p.refunded_at, p.updated_at, p.created_at) as ts
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    where (
      p.refunded_at is not null
      or p.status in ('refunded', 'failed', 'cancelled')
      or p.total_coins >= 100000
    )
      and coalesce(p.paid_at, p.created_at) > now() - interval '30 days'
    order by ts desc
    limit 50
  ) s;

  select coalesce(jsonb_agg(row order by week_start desc, updated_at desc), '[]'::jsonb)
  into v_overrides
  from (
    select
      jsonb_build_object(
        'week_start', ov.week_start,
        'user_id', ov.user_id,
        'username', pr.username,
        'coins', ov.coins,
        'reason', ov.reason,
        'updated_at', ov.updated_at
      ) as row,
      ov.week_start,
      ov.updated_at
    from public.weekly_wealth_coin_overrides ov
    left join public.profiles pr on pr.id = ov.user_id
    order by ov.week_start desc, ov.updated_at desc
    limit 200
  ) s;

  return jsonb_build_object(
    'settings', jsonb_build_object(
      'enabled', coalesce(v_settings.enabled, true),
      'last_run_at', v_settings.last_run_at,
      'last_sync_at', v_settings.last_sync_at,
      'updated_at', v_settings.updated_at
    ),
    'current', public.get_wealth_leaderboard(null),
    'weeks', public.get_wealth_weeks(),
    'queue', jsonb_build_object(
      'counts', v_queue,
      'oldest_due_at', v_queue_oldest
    ),
    'suspicious', v_suspicious,
    'overrides', v_overrides
  );
end;
$$;

revoke all on function public.admin_wealth_overview() from public, anon;
grant execute on function public.admin_wealth_overview() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Manuel coin değeri belirleme. Yalnızca o haftada sıralamada yer alan
-- (ledger'da pozitif satın alması olan veya arşiv girdisi olan ya da zaten
-- override'ı bulunan) kullanıcılar hedeflenebilir.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_wealth_entry_coins(
  p_week date,
  p_user_id uuid,
  p_coins bigint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := left(btrim(coalesce(p_reason, '')), 400);
  v_current date := public.wealth_week_start(now());
  v_week date;
  v_archive public.weekly_wealth_archives;
  v_base bigint;
  v_prev_override bigint;
  v_has_override boolean;
begin
  perform public.admin_require('wealth.manage');

  if char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if p_week is null then
    raise exception 'wealth_week_required';
  end if;

  if p_user_id is null then
    raise exception 'wealth_entry_not_found';
  end if;

  if p_coins is null or p_coins < 0 or p_coins > 1000000000000 then
    raise exception 'wealth_coins_invalid';
  end if;

  v_week := date_trunc('week', p_week)::date;
  if v_week > v_current then
    raise exception 'invalid_week';
  end if;

  select o.coins into v_prev_override
  from public.weekly_wealth_coin_overrides o
  where o.week_start = v_week and o.user_id = p_user_id;
  v_has_override := v_prev_override is not null;

  select * into v_archive
  from public.weekly_wealth_archives a
  where a.week_start = v_week;

  if found then
    select coalesce((e ->> 'coins')::bigint, 0)
    into v_base
    from jsonb_array_elements(v_archive.entries) e
    where e ->> 'user_id' = p_user_id::text
    limit 1;

    if v_base is null and not v_has_override then
      raise exception 'wealth_entry_not_found';
    end if;
  else
    select sum(l.delta)::bigint
    into v_base
    from public.coin_ledger l
    join public.payments p on p.id = l.payment_id
    where l.user_id = p_user_id
      and l.coin_kind = 'purchased'
      and l.entry_type in ('purchase', 'refund')
      and l.status = 'completed'
      and p.paid_at is not null
      and public.wealth_week_start(p.paid_at) = v_week;

    if coalesce(v_base, 0) <= 0 and not v_has_override then
      raise exception 'wealth_entry_not_found';
    end if;
  end if;

  insert into public.weekly_wealth_coin_overrides as o
    (week_start, user_id, coins, reason, updated_by, updated_at)
  values
    (v_week, p_user_id, p_coins, v_reason, (select auth.uid()), now())
  on conflict (week_start, user_id) do update
    set coins = excluded.coins,
        reason = excluded.reason,
        updated_by = excluded.updated_by,
        updated_at = now();

  perform public.admin_log(
    'wealth.entry_coins',
    'weekly_wealth_coin_overrides',
    v_week::text || ':' || p_user_id::text,
    jsonb_build_object(
      'coins', coalesce(v_prev_override, v_base),
      'base_coins', v_base,
      'overridden', v_has_override
    ),
    jsonb_build_object('coins', p_coins, 'base_coins', v_base, 'overridden', true),
    v_reason
  );

  return jsonb_build_object(
    'ok', true,
    'week_start', v_week,
    'user_id', p_user_id,
    'coins', p_coins,
    'base_coins', v_base
  );
end;
$$;

revoke all on function public.admin_set_wealth_entry_coins(date, uuid, bigint, text) from public, anon;
grant execute on function public.admin_set_wealth_entry_coins(date, uuid, bigint, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Manuel coin değerini sıfırlama: override silinir, gerçek değer geri döner.
-- ---------------------------------------------------------------------------
create or replace function public.admin_clear_wealth_entry_coins(
  p_week date,
  p_user_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := left(btrim(coalesce(p_reason, '')), 400);
  v_current date := public.wealth_week_start(now());
  v_week date;
  v_old bigint;
begin
  perform public.admin_require('wealth.manage');

  if char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if p_week is null then
    raise exception 'wealth_week_required';
  end if;

  if p_user_id is null then
    raise exception 'wealth_entry_not_found';
  end if;

  v_week := date_trunc('week', p_week)::date;
  if v_week > v_current then
    raise exception 'invalid_week';
  end if;

  delete from public.weekly_wealth_coin_overrides as o
  where o.week_start = v_week
    and o.user_id = p_user_id
  returning o.coins into v_old;

  if v_old is null then
    return jsonb_build_object(
      'ok', true,
      'removed', false,
      'week_start', v_week,
      'user_id', p_user_id
    );
  end if;

  perform public.admin_log(
    'wealth.entry_coins_clear',
    'weekly_wealth_coin_overrides',
    v_week::text || ':' || p_user_id::text,
    jsonb_build_object('coins', v_old, 'overridden', true),
    jsonb_build_object('overridden', false),
    v_reason
  );

  return jsonb_build_object(
    'ok', true,
    'removed', true,
    'week_start', v_week,
    'user_id', p_user_id
  );
end;
$$;

revoke all on function public.admin_clear_wealth_entry_coins(date, uuid, text) from public, anon;
grant execute on function public.admin_clear_wealth_entry_coins(date, uuid, text) to authenticated, service_role;

commit;
