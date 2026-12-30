begin;

-- ---------------------------------------------------------------------------
-- Aynı cihazda birden fazla hesap (admin)
--
-- Uygulama her oturumda register_device(hash) çağırır ve public.user_devices
-- tablosunda (user_id, device_hash) eşleşmesi tutulur. Aynı device_hash'e
-- sahip 2+ hesap, aynı cihazda birden fazla hesap açıldığını gösterir.
--
-- admin_list_device_accounts:
--   * device_hash gruplarını hesap sayısına göre azalan sırada listeler,
--     her grupta hesapların kimlik/profil/cihaz bilgilerini döner.
--   * Arama; kullanıcı adı, ad/soyad, kullanıcı kimliği, device_hash ve
--     (users.email.view yetkisi varsa) e-posta üzerinden çalışır.
--   * E-posta yalnızca users.email.view izni olan yöneticiye döner
--     (admin_list_users ile aynı kural).
--   * Salt okunurdur; hiçbir kaydı değiştirmez.
-- ---------------------------------------------------------------------------

drop function if exists public.admin_list_device_accounts(text, integer, integer, integer);

create or replace function public.admin_list_device_accounts(
  p_search text default null,
  p_min_accounts integer default 2,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_min integer := greatest(2, least(coalesce(p_min_accounts, 2), 50));
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_total_accounts bigint;
  v_rows jsonb;
begin
  perform public.admin_require('users.view');

  if v_search is not null then
    if char_length(v_search) > 120 then
      v_search := left(v_search, 120);
    end if;
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  with device_groups as (
    select
      d.device_hash,
      count(distinct d.user_id)::int as account_count,
      min(d.first_seen_at) as first_seen_at,
      max(d.last_seen_at) as last_seen_at
    from public.user_devices d
    group by d.device_hash
    having count(distinct d.user_id) >= v_min
  ),
  matched as (
    select g.device_hash, g.account_count, g.first_seen_at, g.last_seen_at
    from device_groups g
    where v_search is null
      or g.device_hash ilike v_like
      or exists (
        select 1
        from public.user_devices d
        left join public.profiles p on p.id = d.user_id
        left join auth.users u on u.id = d.user_id
        where d.device_hash = g.device_hash
          and (
            p.username ilike v_like
            or p.first_name ilike v_like
            or p.last_name ilike v_like
            or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike v_like
            or p.id::text ilike v_like
            or (v_email_ok and u.email ilike v_like)
          )
      )
  )
  select count(*), coalesce(sum(account_count), 0)::bigint
  into v_total, v_total_accounts
  from matched;

  with device_groups as (
    select
      d.device_hash,
      count(distinct d.user_id)::int as account_count,
      min(d.first_seen_at) as first_seen_at,
      max(d.last_seen_at) as last_seen_at
    from public.user_devices d
    group by d.device_hash
    having count(distinct d.user_id) >= v_min
  ),
  matched as (
    select g.device_hash, g.account_count, g.first_seen_at, g.last_seen_at
    from device_groups g
    where v_search is null
      or g.device_hash ilike v_like
      or exists (
        select 1
        from public.user_devices d
        left join public.profiles p on p.id = d.user_id
        left join auth.users u on u.id = d.user_id
        where d.device_hash = g.device_hash
          and (
            p.username ilike v_like
            or p.first_name ilike v_like
            or p.last_name ilike v_like
            or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike v_like
            or p.id::text ilike v_like
            or (v_email_ok and u.email ilike v_like)
          )
      )
  ),
  page as (
    select g.device_hash, g.account_count, g.first_seen_at, g.last_seen_at
    from matched g
    order by g.account_count desc, g.last_seen_at desc nulls last, g.device_hash
    limit v_limit offset v_offset
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'device_hash', pg.device_hash,
        'account_count', pg.account_count,
        'first_seen_at', pg.first_seen_at,
        'last_seen_at', pg.last_seen_at,
        'accounts', (
          select coalesce(jsonb_agg(account_json order by last_device_seen desc nulls last, username), '[]'::jsonb)
          from (
            select
              jsonb_build_object(
                'id', d.user_id,
                'username', p.username,
                'first_name', p.first_name,
                'last_name', p.last_name,
                'email', case when v_email_ok then u.email else null end,
                'country_code', p.country_code,
                'avatar_url', p.avatar_url,
                'created_at', p.created_at,
                'status', pp.status,
                'role', pp.role,
                'admin_role', am.role,
                'email_confirmed_at', u.email_confirmed_at,
                'kyc_status', kv.status,
                'age_status', av.status,
                'last_seen_at', pr.last_seen_at,
                'online', coalesce(pr.last_seen_at >= now() - interval '5 minutes', false),
                'device_first_seen_at', d.first_seen_at,
                'device_last_seen_at', d.last_seen_at,
                'platform', coalesce(ci.platform, pd.platform),
                'os_name', ci.os_name,
                'os_version', ci.os_version,
                'device_model', ci.device_model,
                'app_version', ci.app_version,
                'client_last_seen_at', coalesce(ci.last_seen_at, pd.last_seen_at)
              ) as account_json,
              d.last_seen_at as last_device_seen,
              p.username
            from public.user_devices d
            left join public.profiles p on p.id = d.user_id
            left join public.profiles_private pp on pp.user_id = d.user_id
            left join auth.users u on u.id = d.user_id
            left join public.age_verifications av on av.user_id = d.user_id
            left join public.kyc_verifications kv on kv.user_id = d.user_id
            left join public.user_presence pr on pr.user_id = d.user_id
            left join public.admin_members am on am.user_id = d.user_id
            left join public.user_client_info ci on ci.user_id = d.user_id
            left join lateral (
              select pdev.platform, pdev.last_seen_at
              from public.push_devices pdev
              where pdev.user_id = d.user_id
              order by pdev.last_seen_at desc nulls last
              limit 1
            ) pd on true
            where d.device_hash = pg.device_hash
          ) acc
        )
      )
      order by pg.account_count desc, pg.last_seen_at desc nulls last, pg.device_hash
    ),
    '[]'::jsonb
  )
  into v_rows
  from page pg;

  return jsonb_build_object(
    'total', v_total,
    'total_accounts', v_total_accounts,
    'limit', v_limit,
    'offset', v_offset,
    'min_accounts', v_min,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_device_accounts(text, integer, integer, integer) from public;
grant execute on function public.admin_list_device_accounts(text, integer, integer, integer) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230890000', 'admin_device_accounts')
on conflict (version) do nothing;

commit;
