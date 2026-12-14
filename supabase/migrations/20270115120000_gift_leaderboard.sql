begin;

-- ---------------------------------------------------------------------------
-- Haftalık "En Çok Hediye Gönderenler" sıralaması
--
-- Kaynak: gift_transactions (status = sent). Hafta sınırı Europe/Istanbul,
-- Pazartesi 00:00. Liste her hafta kendiliğinden yenilenir; ayrı arşiv
-- tablosuna gerek yoktur çünkü geçmiş haftalar aynı tablodan hesaplanır.
-- ---------------------------------------------------------------------------

create index if not exists gift_transactions_sent_created_idx
  on public.gift_transactions (created_at desc)
  where status = 'sent';

-- ---------------------------------------------------------------------------
-- Tek haftanın sıralaması (+ kendi sıram)
-- ---------------------------------------------------------------------------

create or replace function public.get_gift_leaderboard(p_week date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_current date := public.wealth_week_start(now());
  v_week date;
  v_enabled boolean;
  v_entries jsonb := '[]'::jsonb;
  v_me jsonb;
  v_participants integer := 0;
  v_total bigint := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_week is null then
    v_week := v_current;
  else
    v_week := date_trunc('week', p_week)::date;
    if v_week > v_current then
      raise exception 'invalid_week';
    end if;
  end if;

  select leaderboard_enabled into v_enabled
  from public.gift_broadcast_settings
  where id = 1;

  with totals as (
    select
      g.sender_id as user_id,
      sum(g.total_coins)::bigint as coins,
      count(*)::int as gift_count,
      min(g.created_at) as first_sent
    from public.gift_transactions g
    where g.status = 'sent'
      and public.wealth_week_start(g.created_at) = v_week
    group by g.sender_id
    having sum(g.total_coins) > 0
  ),
  eligible as (
    select t.user_id, t.coins, t.gift_count, t.first_sent
    from totals t
    join public.profiles pr on pr.id = t.user_id
    join public.profiles_private pp
      on pp.user_id = t.user_id and pp.status = 'active'
  ),
  ranked as (
    select
      e.user_id,
      e.coins,
      e.gift_count,
      e.first_sent,
      row_number() over (
        order by e.coins desc, e.first_sent asc, e.user_id::text asc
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
      r.gift_count,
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
  )
  select
    coalesce(
      jsonb_agg(x.item order by x.rank) filter (where x.rank <= 100),
      '[]'::jsonb
    ),
    (jsonb_agg(x.item order by x.rank) filter (where x.user_id = v_uid)) -> 0
  into v_entries, v_me
  from (
    select
      e.rank,
      e.user_id,
      jsonb_build_object(
        'rank', e.rank,
        'user_id', e.user_id,
        'username', e.username,
        'avatar_url', e.avatar_url,
        'coins', e.coins,
        'gift_count', e.gift_count,
        'level_code', e.level_code,
        'level_name', e.level_name
      ) as item
    from enriched e
    where not public.feed_blocked(v_uid, e.user_id)
  ) x;

  select
    count(*)::int,
    coalesce(sum(t.coins), 0)::bigint
  into v_participants, v_total
  from (
    select g.sender_id, sum(g.total_coins)::bigint as coins
    from public.gift_transactions g
    where g.status = 'sent'
      and public.wealth_week_start(g.created_at) = v_week
    group by g.sender_id
    having sum(g.total_coins) > 0
  ) t;

  return jsonb_build_object(
    'week_start', v_week,
    'week_end', v_week + 6,
    'is_current', v_week = v_current,
    'is_finalized', v_week < v_current,
    'participant_count', v_participants,
    'total_coins', v_total,
    'entries', v_entries,
    'me', v_me,
    'settings_enabled', coalesce(v_enabled, true)
  );
end;
$$;

revoke all on function public.get_gift_leaderboard(date) from public, anon;
grant execute on function public.get_gift_leaderboard(date)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Arşiv haftaları (son 9 hafta + bu hafta)
-- ---------------------------------------------------------------------------

create or replace function public.get_gift_weeks()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_current date := public.wealth_week_start(now());
  v_weeks jsonb;
begin
  with stats as (
    select
      public.wealth_week_start(g.created_at) as week_start,
      count(distinct g.sender_id)::int as participant_count,
      sum(g.total_coins)::bigint as total_coins
    from public.gift_transactions g
    where g.status = 'sent'
      and g.created_at > now() - interval '70 days'
    group by 1
  ),
  merged as (
    select s.week_start, s.participant_count, s.total_coins
    from stats s
    union all
    select v_current, 0, 0
    where not exists (select 1 from stats s where s.week_start = v_current)
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'week_start', m.week_start,
        'participant_count', m.participant_count,
        'total_coins', m.total_coins,
        'finalized', m.week_start < v_current,
        'is_current', m.week_start = v_current
      )
      order by m.week_start desc
    ),
    '[]'::jsonb
  )
  into v_weeks
  from merged m;

  return jsonb_build_object(
    'current_week', v_current,
    'weeks', v_weeks
  );
end;
$$;

revoke all on function public.get_gift_weeks() from public, anon;
grant execute on function public.get_gift_weeks()
  to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
