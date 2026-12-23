-- Ziyaret edilen profillerde seviye barı, seviyesi henüz olmayan kullanıcılar için de
-- gösterilebilsin diye toplam yüklenen coin miktarı da döndürülür.
CREATE OR REPLACE FUNCTION public.get_profile_level(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    'is_max_level', v_level.code is not null and v_next.code is null
  );
end;
$function$;

REVOKE ALL ON FUNCTION public.get_profile_level(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_profile_level(uuid) TO authenticated, service_role;
