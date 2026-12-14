begin;

-- ---------------------------------------------------------------------------
-- Profil seviye rozeti + yönetici seviye raporları.
-- Tüm hesaplar mevcut avatar_levels + coin_ledger tablolarından türetilir.
-- ---------------------------------------------------------------------------

-- Diğer kullanıcıların profillerinde gösterilecek seviye rozeti.
-- Coin toplamları istemciye sızdırılmaz; yalnızca seviye adı/eşiği döner.
create or replace function public.get_profile_level(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_total bigint;
  v_level public.avatar_levels;
  v_next public.avatar_levels;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  v_total := public.user_total_purchased_coins(p_user_id);

  select * into v_level
  from public.avatar_levels
  where is_active and min_total_coins <= v_total
  order by min_total_coins desc
  limit 1;

  select * into v_next
  from public.avatar_levels
  where is_active and min_total_coins > v_total
  order by min_total_coins asc
  limit 1;

  return jsonb_build_object(
    'level', case when v_level.code is null then null else jsonb_build_object(
      'code', v_level.code,
      'name', v_level.name,
      'min_total_coins', v_level.min_total_coins,
      'sort_order', v_level.sort_order
    ) end,
    'next_level', case when v_next.code is null then null else jsonb_build_object(
      'code', v_next.code,
      'name', v_next.name,
      'min_total_coins', v_next.min_total_coins,
      'sort_order', v_next.sort_order
    ) end,
    'is_max_level', v_level.code is not null and v_next.code is null
  );
end;
$$;

revoke all on function public.get_profile_level(uuid) from public;
grant execute on function public.get_profile_level(uuid) to authenticated;

-- Seviye dağılımı: her seviyeye ulaşan (reached) ve o seviyede duran (current) kullanıcı sayısı.
create or replace function public.admin_level_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('users.view');

  return (
    with totals as (
      select l.user_id, sum(l.delta) as total
      from public.coin_ledger l
      where l.coin_kind = 'purchased'
        and l.status = 'completed'
        and l.entry_type in ('purchase', 'refund')
      group by l.user_id
    ),
    levels as (
      select
        lv.code,
        lv.name,
        lv.min_total_coins,
        lv.sort_order,
        lead(lv.min_total_coins) over (order by lv.min_total_coins) as next_min
      from public.avatar_levels lv
      where lv.is_active
    )
    select jsonb_build_object(
      'levels', coalesce((
        select jsonb_agg(jsonb_build_object(
          'code', lv.code,
          'name', lv.name,
          'min_total_coins', lv.min_total_coins,
          'sort_order', lv.sort_order,
          'reached_count', (
            select count(*) from totals t where t.total >= lv.min_total_coins
          ),
          'current_count', (
            select count(*) from totals t
            where t.total >= lv.min_total_coins
              and (lv.next_min is null or t.total < lv.next_min)
          )
        ) order by lv.min_total_coins)
        from levels lv
      ), '[]'::jsonb),
      'unranked_count', (
        select count(*) from totals t
        where t.total < (select min(min_total_coins) from public.avatar_levels where is_active)
      ),
      'purchaser_count', (select count(*) from totals),
      'total_users', (select count(*) from public.profiles),
      'total_purchased_coins', (select coalesce(sum(t.total), 0) from totals t)
    )
  );
end;
$$;

revoke all on function public.admin_level_stats() from public;
grant execute on function public.admin_level_stats() to authenticated;

-- Tek kullanıcı seviye özeti (yönetici kullanıcı detay ekranı).
create or replace function public.admin_user_level(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_total bigint;
  v_level public.avatar_levels;
  v_next public.avatar_levels;
begin
  perform public.admin_require('users.view');

  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  v_total := public.user_total_purchased_coins(p_user_id);

  select * into v_level
  from public.avatar_levels
  where is_active and min_total_coins <= v_total
  order by min_total_coins desc
  limit 1;

  select * into v_next
  from public.avatar_levels
  where is_active and min_total_coins > v_total
  order by min_total_coins asc
  limit 1;

  return jsonb_build_object(
    'user_id', p_user_id,
    'total_purchased_coins', v_total,
    'level', case when v_level.code is null then null else jsonb_build_object(
      'code', v_level.code,
      'name', v_level.name,
      'min_total_coins', v_level.min_total_coins,
      'sort_order', v_level.sort_order
    ) end,
    'next_level', case when v_next.code is null then null else jsonb_build_object(
      'code', v_next.code,
      'name', v_next.name,
      'min_total_coins', v_next.min_total_coins,
      'sort_order', v_next.sort_order
    ) end,
    'coins_to_next', case when v_next.code is null then null else v_next.min_total_coins - v_total end,
    'frames', (
      select jsonb_build_object(
        'earned_count', count(*),
        'level_count', count(*) filter (where uf.source = 'level'),
        'purchase_count', count(*) filter (where uf.source = 'purchase'),
        'grant_count', count(*) filter (where uf.source = 'grant')
      )
      from public.user_avatar_frames uf
      where uf.user_id = p_user_id
    )
  );
end;
$$;

revoke all on function public.admin_user_level(uuid) from public;
grant execute on function public.admin_user_level(uuid) to authenticated;

commit;
