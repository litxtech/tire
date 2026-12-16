begin;

-- ---------------------------------------------------------------------------
-- Hediye duyuruları yönetimi (admin)
--
-- gift_broadcast_settings tablosu doğrudan istemciye kapalıdır (RLS + revoke).
-- Bu iki RPC, mobil yönetim panelindeki "Hediye Duyuruları" kartını besler:
--   * admin_gift_broadcast_settings  -> ayarlar + son duyurular + sayımlar
--   * admin_update_gift_broadcast_settings -> eşik / aç-kapat / sıralama anahtarı
-- ---------------------------------------------------------------------------

create or replace function public.admin_gift_broadcast_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.gift_broadcast_settings;
  v_recent jsonb;
  v_stats jsonb;
begin
  perform public.admin_require('notifications.view');

  select * into v_settings
  from public.gift_broadcast_settings
  where id = 1;

  if not found then
    raise exception 'settings_not_found' using errcode = 'P0002';
  end if;

  select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
    into v_recent
  from (
    select
      b.created_at,
      jsonb_build_object(
        'id', b.id,
        'sender_username', b.sender_username,
        'sender_display_name', b.sender_display_name,
        'recipient_username', b.recipient_username,
        'recipient_display_name', b.recipient_display_name,
        'gift_id', b.gift_id,
        'gift_name_tr', b.gift_name_tr,
        'gift_name_en', b.gift_name_en,
        'quantity', b.quantity,
        'total_coins', b.total_coins,
        'created_at', b.created_at
      ) as item
    from public.gift_broadcasts b
    order by b.created_at desc
    limit 10
  ) x;

  select jsonb_build_object(
    'last_24h', count(*) filter (where b.created_at > now() - interval '24 hours'),
    'last_7d', count(*)
  )
    into v_stats
  from public.gift_broadcasts b
  where b.created_at > now() - interval '7 days';

  return jsonb_build_object(
    'settings', to_jsonb(v_settings),
    'recent', v_recent,
    'stats', v_stats
  );
end;
$$;

revoke all on function public.admin_gift_broadcast_settings() from public, anon;
grant execute on function public.admin_gift_broadcast_settings() to authenticated, service_role;

create or replace function public.admin_update_gift_broadcast_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_settings public.gift_broadcast_settings;
  v_min numeric;
begin
  perform public.admin_require('notifications.manage');

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch';
  end if;

  if exists (
    select 1
    from jsonb_object_keys(p_patch) as k(key)
    where k.key not in ('enabled', 'leaderboard_enabled', 'min_coins')
  ) then
    raise exception 'invalid_patch';
  end if;

  if exists (
    select 1 from jsonb_each(p_patch) as e(key, value)
    where e.value = 'null'::jsonb
  ) then
    raise exception 'invalid_patch';
  end if;

  if p_patch ? 'enabled' and jsonb_typeof(p_patch -> 'enabled') <> 'boolean' then
    raise exception 'invalid_patch';
  end if;

  if p_patch ? 'leaderboard_enabled'
     and jsonb_typeof(p_patch -> 'leaderboard_enabled') <> 'boolean' then
    raise exception 'invalid_patch';
  end if;

  if p_patch ? 'min_coins' then
    if jsonb_typeof(p_patch -> 'min_coins') <> 'number' then
      raise exception 'invalid_min_coins';
    end if;
    v_min := (p_patch ->> 'min_coins')::numeric;
    if v_min <> trunc(v_min) or v_min < 1 or v_min > 1000000 then
      raise exception 'invalid_min_coins';
    end if;
  end if;

  select * into v_settings
  from public.gift_broadcast_settings
  where id = 1
  for update;

  if not found then
    raise exception 'settings_not_found' using errcode = 'P0002';
  end if;

  v_before := to_jsonb(v_settings);

  update public.gift_broadcast_settings
     set enabled = coalesce((p_patch ->> 'enabled')::boolean, enabled),
         leaderboard_enabled = coalesce((p_patch ->> 'leaderboard_enabled')::boolean, leaderboard_enabled),
         min_coins = coalesce((p_patch ->> 'min_coins')::integer, min_coins),
         updated_at = now()
   where id = 1
  returning * into v_settings;

  perform public.admin_log(
    'gift_broadcast.settings.update',
    'gift_broadcast_settings',
    '1',
    v_before,
    to_jsonb(v_settings),
    null
  );

  return to_jsonb(v_settings);
end;
$$;

revoke all on function public.admin_update_gift_broadcast_settings(jsonb) from public, anon;
grant execute on function public.admin_update_gift_broadcast_settings(jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
