begin;

-- ---------------------------------------------------------------------------
-- Haftalık Zenginler listesi (gerçek para ile satın alınan coinler),
-- haftalık arşiv, ilk 10 bildirimi ve push kuyruğu.
--
-- Kaynak of truth: payments + coin_ledger (purchased kind, purchase/refund).
-- Bonus, görev ödülü, promosyon ve harcamalar listeye dahil edilmez.
-- Hafta sınırı Europe/Istanbul, Pazartesi 00:00.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Ayarlar
-- ---------------------------------------------------------------------------

create table public.wealth_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default true,
  last_run_at timestamptz,
  last_sync_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into public.wealth_settings (id, enabled)
values (1, true)
on conflict (id) do nothing;

create trigger wealth_settings_set_updated_at
before update on public.wealth_settings
for each row execute function public.set_updated_at();

alter table public.wealth_settings enable row level security;
revoke all on table public.wealth_settings from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Push cihazları ve tercihleri
-- ---------------------------------------------------------------------------

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique check (char_length(token) between 10 and 4096),
  platform text not null check (platform in ('ios', 'android')),
  environment text not null default 'production' check (environment in ('production', 'sandbox')),
  disabled boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index push_devices_user_active_idx
  on public.push_devices (user_id)
  where not disabled;

alter table public.push_devices enable row level security;
revoke all on table public.push_devices from public, anon, authenticated;

create table public.push_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  weekly_wealth boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.push_preferences enable row level security;
revoke all on table public.push_preferences from public, anon, authenticated;

create table public.push_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (char_length(kind) between 2 and 40),
  dedupe_key text not null unique,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  attempts smallint not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index push_queue_due_idx
  on public.push_queue (next_attempt_at)
  where status = 'queued';

create index push_queue_user_idx on public.push_queue (user_id, created_at desc);

alter table public.push_queue enable row level security;
revoke all on table public.push_queue from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Haftalık üyelik (ilk 10'a giriş/çıkış) ve arşiv
-- ---------------------------------------------------------------------------

create table public.weekly_wealth_membership (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_no int not null check (entry_no > 0),
  first_rank smallint not null check (first_rank between 1 and 10),
  entered_at timestamptz not null default now(),
  left_at timestamptz,
  unique (week_start, user_id, entry_no)
);

create unique index weekly_wealth_membership_active_uidx
  on public.weekly_wealth_membership (week_start, user_id)
  where left_at is null;

create index weekly_wealth_membership_week_idx
  on public.weekly_wealth_membership (week_start)
  where left_at is null;

alter table public.weekly_wealth_membership enable row level security;
revoke all on table public.weekly_wealth_membership from public, anon, authenticated;

create table public.weekly_wealth_archives (
  week_start date primary key,
  entries jsonb not null check (jsonb_typeof(entries) = 'array'),
  participant_count int not null check (participant_count >= 0),
  total_coins bigint not null check (total_coins >= 0),
  finalized_at timestamptz not null default now()
);

alter table public.weekly_wealth_archives enable row level security;
revoke all on table public.weekly_wealth_archives from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Performans indeksleri
-- ---------------------------------------------------------------------------

create index if not exists payments_paid_at_idx
  on public.payments (paid_at)
  where paid_at is not null;

create index if not exists coin_ledger_payment_purchased_idx
  on public.coin_ledger (payment_id)
  where payment_id is not null and coin_kind = 'purchased';

-- ---------------------------------------------------------------------------
-- Hafta ve toplam hesapları
-- ---------------------------------------------------------------------------

-- Istanbul saatiyle Pazartesi 00:00'ın tarihi.
create or replace function public.wealth_week_start(p_ts timestamptz)
returns date
language sql
immutable
as $$
  select (date_trunc('week', timezone('Europe/Istanbul', p_ts)))::date;
$$;

revoke all on function public.wealth_week_start(timestamptz) from public, anon;
grant execute on function public.wealth_week_start(timestamptz) to authenticated, service_role;

-- Haftanın gerçek satın alma toplamı. Satın alma, ödemenin yapıldığı haftaya yazılır;
-- iade aynı haftadan düşülür. Sadece purchased coin_kind ve completed kayıtlar.
create or replace function public.wealth_week_totals(p_week date)
returns table (user_id uuid, coins bigint, first_paid_at timestamptz, purchase_count int)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
  having sum(l.delta) > 0;
$$;

revoke all on function public.wealth_week_totals(date) from public, anon, authenticated;
grant execute on function public.wealth_week_totals(date) to service_role;

-- ---------------------------------------------------------------------------
-- Sıralama anlık görüntüsü (arşiv ve liste için ortak)
-- ---------------------------------------------------------------------------

create or replace function public.wealth_snapshot(p_week date, p_limit int default 100)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with totals as (
    select * from public.wealth_week_totals(p_week)
  ),
  eligible as (
    select t.user_id, t.coins, t.first_paid_at
    from totals t
    join public.profiles pr on pr.id = t.user_id
    join public.profiles_private pp
      on pp.user_id = t.user_id and pp.status = 'active'
  ),
  ranked as (
    select
      e.user_id,
      e.coins,
      row_number() over (
        order by e.coins desc, e.first_paid_at asc, e.user_id::text asc
      ) as rn
    from eligible e
  ),
  lifetime as (
    select l.user_id, sum(l.delta)::bigint as total
    from public.coin_ledger l
    where l.coin_kind = 'purchased'
      and l.status = 'completed'
      and l.entry_type in ('purchase', 'refund')
      and l.user_id in (select user_id from ranked)
    group by l.user_id
  ),
  enriched as (
    select
      r.rn as rank,
      r.user_id,
      r.coins,
      pr.username,
      pr.avatar_url,
      lv.code as level_code,
      lv.name as level_name
    from ranked r
    join public.profiles pr on pr.id = r.user_id
    left join lifetime lt on lt.user_id = r.user_id
    left join lateral (
      select l.code, l.name
      from public.avatar_levels l
      where l.is_active and l.min_total_coins <= coalesce(lt.total, 0)
      order by l.min_total_coins desc
      limit 1
    ) lv on true
    where r.rn <= greatest(coalesce(p_limit, 100), 1)
  )
  select jsonb_build_object(
    'entries', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'rank', e.rank,
            'user_id', e.user_id,
            'username', e.username,
            'avatar_url', e.avatar_url,
            'coins', e.coins,
            'level_code', e.level_code,
            'level_name', e.level_name
          )
          order by e.rank
        )
        from enriched e
      ),
      '[]'::jsonb
    ),
    'participant_count', (select count(*) from ranked),
    'total_coins', (select coalesce(sum(coins), 0) from totals)
  );
$$;

revoke all on function public.wealth_snapshot(date, int) from public, anon, authenticated;
grant execute on function public.wealth_snapshot(date, int) to service_role;

-- Kullanıcının kendi sırası (ilk 100 dışında olabileceği için ayrı hesap).
create or replace function public.wealth_my_rank(p_week date, p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with totals as (
    select * from public.wealth_week_totals(p_week)
  ),
  eligible as (
    select t.user_id, t.coins, t.first_paid_at
    from totals t
    join public.profiles pr on pr.id = t.user_id
    join public.profiles_private pp
      on pp.user_id = t.user_id and pp.status = 'active'
  ),
  ranked as (
    select
      e.user_id,
      e.coins,
      row_number() over (
        order by e.coins desc, e.first_paid_at asc, e.user_id::text asc
      ) as rn
    from eligible e
  ),
  lifetime as (
    select sum(l.delta)::bigint as total
    from public.coin_ledger l
    where l.user_id = p_user_id
      and l.coin_kind = 'purchased'
      and l.status = 'completed'
      and l.entry_type in ('purchase', 'refund')
  )
  select jsonb_build_object(
    'rank', r.rn,
    'user_id', r.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'coins', r.coins,
    'level_code', lv.code,
    'level_name', lv.name
  )
  from ranked r
  join public.profiles pr on pr.id = r.user_id
  left join lateral (
    select l.code, l.name
    from public.avatar_levels l
    where l.is_active
      and l.min_total_coins <= coalesce((select total from lifetime), 0)
    order by l.min_total_coins desc
    limit 1
  ) lv on true
  where r.user_id = p_user_id;
$$;

revoke all on function public.wealth_my_rank(date, uuid) from public, anon, authenticated;
grant execute on function public.wealth_my_rank(date, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Haftalık liste / arşiv okuma RPC'leri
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
  v_snapshot jsonb;
  v_me jsonb;
  v_enabled boolean;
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

    return jsonb_build_object(
      'week_start', v_week,
      'week_end', v_week + 6,
      'is_current', true,
      'is_finalized', false,
      'participant_count', coalesce((v_snapshot ->> 'participant_count')::int, 0),
      'total_coins', coalesce((v_snapshot ->> 'total_coins')::bigint, 0),
      'entries', coalesce(v_snapshot -> 'entries', '[]'::jsonb),
      'me', v_me,
      'settings_enabled', coalesce(v_enabled, true)
    );
  end if;

  select * into v_archive
  from public.weekly_wealth_archives a
  where a.week_start = v_week;

  if found then
    if v_uid is not null then
      select e into v_me
      from jsonb_array_elements(v_archive.entries) e
      where e ->> 'user_id' = v_uid::text;
    end if;

    return jsonb_build_object(
      'week_start', v_archive.week_start,
      'week_end', v_archive.week_start + 6,
      'is_current', false,
      'is_finalized', true,
      'participant_count', v_archive.participant_count,
      'total_coins', v_archive.total_coins,
      'entries', v_archive.entries,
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

  return jsonb_build_object(
    'week_start', v_week,
    'week_end', v_week + 6,
    'is_current', false,
    'is_finalized', false,
    'participant_count', coalesce((v_snapshot ->> 'participant_count')::int, 0),
    'total_coins', coalesce((v_snapshot ->> 'total_coins')::bigint, 0),
    'entries', coalesce(v_snapshot -> 'entries', '[]'::jsonb),
    'me', v_me,
    'settings_enabled', coalesce(v_enabled, true)
  );
end;
$$;

revoke all on function public.get_wealth_leaderboard(date) from public, anon;
grant execute on function public.get_wealth_leaderboard(date) to authenticated, service_role;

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
      'total_coins', a.total_coins,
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
-- Arşivleme
-- ---------------------------------------------------------------------------

create or replace function public.finalize_wealth_week(p_week date)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current date := public.wealth_week_start(now());
  v_week date := date_trunc('week', p_week)::date;
  v_snapshot jsonb;
  v_inserted boolean := false;
begin
  if v_week >= v_current then
    raise exception 'week_not_finished';
  end if;

  if exists (select 1 from public.weekly_wealth_archives where week_start = v_week) then
    return false;
  end if;

  v_snapshot := public.wealth_snapshot(v_week, 100);

  if coalesce((v_snapshot ->> 'participant_count')::int, 0) = 0 then
    return false;
  end if;

  insert into public.weekly_wealth_archives (week_start, entries, participant_count, total_coins)
  values (
    v_week,
    coalesce(v_snapshot -> 'entries', '[]'::jsonb),
    (v_snapshot ->> 'participant_count')::int,
    (v_snapshot ->> 'total_coins')::bigint
  )
  on conflict (week_start) do nothing;

  v_inserted := found;
  return v_inserted;
end;
$$;

revoke all on function public.finalize_wealth_week(date) from public, anon, authenticated;
grant execute on function public.finalize_wealth_week(date) to service_role;

-- ---------------------------------------------------------------------------
-- İlk 10 bildirimi (kuyruğa ekleme)
-- ---------------------------------------------------------------------------

create or replace function public.sync_weekly_wealth()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_week date := public.wealth_week_start(now());
  v_enabled boolean;
  v_top record;
  v_top_ids uuid[] := '{}';
  v_active boolean;
  v_entry_no int;
  v_queued int := 0;
  v_entered int := 0;
  v_left int := 0;
  v_rows int;
begin
  perform pg_advisory_xact_lock(hashtext('wealth_sync:' || v_week::text)::bigint);

  select enabled into v_enabled from public.wealth_settings where id = 1;
  update public.wealth_settings set last_sync_at = now() where id = 1;

  if not coalesce(v_enabled, true) then
    return jsonb_build_object('enabled', false, 'entered', 0, 'left', 0, 'queued', 0);
  end if;

  for v_top in
    select q.rank, q.user_id
    from (
      select
        t.user_id,
        row_number() over (
          order by t.coins desc, t.first_paid_at asc, t.user_id::text asc
        ) as rank
      from public.wealth_week_totals(v_week) t
      join public.profiles pr on pr.id = t.user_id
      join public.profiles_private pp
        on pp.user_id = t.user_id and pp.status = 'active'
    ) q
    where q.rank <= 10
  loop
    v_top_ids := array_append(v_top_ids, v_top.user_id);

    select exists (
      select 1
      from public.weekly_wealth_membership m
      where m.week_start = v_week
        and m.user_id = v_top.user_id
        and m.left_at is null
    ) into v_active;

    if not v_active then
      select coalesce(max(m.entry_no), 0) + 1
      into v_entry_no
      from public.weekly_wealth_membership m
      where m.week_start = v_week
        and m.user_id = v_top.user_id;

      insert into public.weekly_wealth_membership
        (week_start, user_id, entry_no, first_rank)
      values
        (v_week, v_top.user_id, v_entry_no, v_top.rank);

      v_entered := v_entered + 1;

      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      select
        v_top.user_id,
        'weekly_wealth',
        'wealth_top10:' || v_week::text || ':' || v_top.user_id::text || ':' || v_entry_no,
        jsonb_build_object(
          'title',
            case when pp.language = 'tr' then '🎉 Tebrikler!' else '🎉 Congratulations!' end,
          'body',
            case
              when pp.language = 'tr' then
                '🎉 Tebrikler @' || pr.username || '! Haftanın Zenginleri listesinde ilk 10''a girdin. Şu anda ' || v_top.rank || '. sıradasın!'
              else
                '🎉 Congratulations @' || pr.username || '! You made the Weekly Wealth top 10. You are currently ranked #' || v_top.rank || '!'
            end,
          'data', jsonb_build_object(
            'deep_link', '/wealth',
            'week_start', v_week::text,
            'rank', v_top.rank,
            'username', pr.username
          ),
          'kind', 'weekly_wealth'
        )
      from public.profiles_private pp
      join public.profiles pr on pr.id = pp.user_id
      where pp.user_id = v_top.user_id
        and pp.status = 'active'
        and coalesce(
          (select p.weekly_wealth from public.push_preferences p where p.user_id = v_top.user_id),
          true
        )
        and exists (
          select 1 from public.push_devices d
          where d.user_id = v_top.user_id and not d.disabled
        )
      on conflict (dedupe_key) do nothing;

      get diagnostics v_rows = row_count;
      v_queued := v_queued + v_rows;
    end if;
  end loop;

  update public.weekly_wealth_membership m
  set left_at = now()
  where m.week_start = v_week
    and m.left_at is null
    and not (m.user_id = any (v_top_ids));

  get diagnostics v_left = row_count;

  return jsonb_build_object(
    'enabled', true,
    'week_start', v_week,
    'entered', v_entered,
    'left', v_left,
    'queued', v_queued
  );
end;
$$;

revoke all on function public.sync_weekly_wealth() from public, anon, authenticated;
grant execute on function public.sync_weekly_wealth() to service_role;

-- Satın alma/iade yazıldığı anda sıralamayı tazele. Hata satın almayı bozmaz.
create or replace function public.handle_coin_ledger_wealth_sync()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.coin_kind = 'purchased'
     and new.status = 'completed'
     and new.entry_type in ('purchase', 'refund') then
    begin
      perform public.sync_weekly_wealth();
    exception when others then
      raise warning 'wealth sync failed: %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;

revoke all on function public.handle_coin_ledger_wealth_sync() from public, anon, authenticated;

drop trigger if exists coin_ledger_wealth_sync on public.coin_ledger;
create trigger coin_ledger_wealth_sync
after insert on public.coin_ledger
for each row execute function public.handle_coin_ledger_wealth_sync();

-- ---------------------------------------------------------------------------
-- Hafta sonu işleri (cron / manuel)
-- ---------------------------------------------------------------------------

create or replace function public.run_weekly_wealth_jobs()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current date := public.wealth_week_start(now());
  v_archived int := 0;
  v_sync jsonb;
  i int;
begin
  for i in 1..8 loop
    if public.finalize_wealth_week(v_current - (i * 7)) then
      v_archived := v_archived + 1;
    end if;
  end loop;

  v_sync := public.sync_weekly_wealth();

  update public.wealth_settings set last_run_at = now() where id = 1;

  return jsonb_build_object(
    'ok', true,
    'current_week', v_current,
    'archived', v_archived,
    'sync', v_sync
  );
end;
$$;

revoke all on function public.run_weekly_wealth_jobs() from public, anon, authenticated;
grant execute on function public.run_weekly_wealth_jobs() to service_role;

-- ---------------------------------------------------------------------------
-- Push kayıt / tercih RPC'leri
-- ---------------------------------------------------------------------------

create or replace function public.register_push_device(
  p_token text,
  p_platform text,
  p_environment text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_token text := btrim(coalesce(p_token, ''));
  v_platform text := lower(btrim(coalesce(p_platform, '')));
  v_environment text;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if char_length(v_token) < 10 or char_length(v_token) > 4096 then
    raise exception 'invalid_push_token';
  end if;
  if v_platform not in ('ios', 'android') then
    raise exception 'invalid_push_platform';
  end if;

  v_environment := case
    when v_platform = 'android' then 'production'
    when p_environment in ('production', 'sandbox') then p_environment
    else 'production'
  end;

  insert into public.push_devices (user_id, token, platform, environment, disabled, last_seen_at)
  values (v_uid, v_token, v_platform, v_environment, false, now())
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        environment = excluded.environment,
        disabled = false,
        last_seen_at = now();

  return jsonb_build_object('ok', true, 'platform', v_platform, 'environment', v_environment);
end;
$$;

revoke all on function public.register_push_device(text, text, text) from public, anon;
grant execute on function public.register_push_device(text, text, text) to authenticated, service_role;

create or replace function public.unregister_push_device(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows int;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  delete from public.push_devices
  where user_id = v_uid and token = btrim(coalesce(p_token, ''));

  get diagnostics v_rows = row_count;
  return jsonb_build_object('ok', true, 'removed', v_rows);
end;
$$;

revoke all on function public.unregister_push_device(text) from public, anon;
grant execute on function public.unregister_push_device(text) to authenticated, service_role;

create or replace function public.get_push_preferences()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_weekly boolean;
  v_devices int;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select weekly_wealth into v_weekly
  from public.push_preferences
  where user_id = v_uid;

  select count(*)::int into v_devices
  from public.push_devices
  where user_id = v_uid and not disabled;

  return jsonb_build_object(
    'weekly_wealth', coalesce(v_weekly, true),
    'active_devices', v_devices
  );
end;
$$;

revoke all on function public.get_push_preferences() from public, anon;
grant execute on function public.get_push_preferences() to authenticated, service_role;

create or replace function public.set_push_preferences(p_weekly_wealth boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  insert into public.push_preferences (user_id, weekly_wealth, updated_at)
  values (v_uid, coalesce(p_weekly_wealth, true), now())
  on conflict (user_id) do update
    set weekly_wealth = coalesce(excluded.weekly_wealth, true),
        updated_at = now();

  return jsonb_build_object('ok', true, 'weekly_wealth', coalesce(p_weekly_wealth, true));
end;
$$;

revoke all on function public.set_push_preferences(boolean) from public, anon;
grant execute on function public.set_push_preferences(boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Admin RPC'leri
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
    'suspicious', v_suspicious
  );
end;
$$;

revoke all on function public.admin_wealth_overview() from public, anon;
grant execute on function public.admin_wealth_overview() to authenticated, service_role;

create or replace function public.admin_set_wealth_enabled(p_enabled boolean, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_before boolean;
begin
  perform public.admin_require('wealth.manage');

  if char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select enabled into v_before from public.wealth_settings where id = 1;

  update public.wealth_settings
  set enabled = coalesce(p_enabled, true),
      updated_by = (select auth.uid())
  where id = 1;

  perform public.admin_log(
    'wealth.settings',
    'wealth_settings',
    '1',
    jsonb_build_object('enabled', v_before),
    jsonb_build_object('enabled', coalesce(p_enabled, true)),
    v_reason
  );

  return jsonb_build_object('ok', true, 'enabled', coalesce(p_enabled, true));
end;
$$;

revoke all on function public.admin_set_wealth_enabled(boolean, text) from public, anon;
grant execute on function public.admin_set_wealth_enabled(boolean, text) to authenticated, service_role;

create or replace function public.admin_run_wealth_jobs(p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_result jsonb;
begin
  perform public.admin_require('wealth.manage');

  if char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  v_result := public.run_weekly_wealth_jobs();

  perform public.admin_log(
    'wealth.run_jobs',
    'wealth_settings',
    '1',
    null,
    v_result,
    v_reason
  );

  return v_result;
end;
$$;

revoke all on function public.admin_run_wealth_jobs(text) from public, anon;
grant execute on function public.admin_run_wealth_jobs(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values
  ('wealth.view', 'Haftalık Zenginler listesini görüntüleme'),
  ('wealth.manage', 'Haftalık Zenginler ayarlarını yönetme')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'wealth.view'),
  ('super_admin', 'wealth.manage'),
  ('admin', 'wealth.view'),
  ('admin', 'wealth.manage'),
  ('finance', 'wealth.view'),
  ('moderator', 'wealth.view')
on conflict do nothing;

commit;
