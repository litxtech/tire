-- Admin hızlı kullanıcı araması (Komuta Merkezi / Yönetim Merkezi) artık
-- kullanıcı ID'siyle de arar. Yönetici bir kullanıcının kimliğini (tam UUID ya
-- da ilk 4+ karakterlik parçasını) yazınca canlı hesaplarda ve silinmiş hesap
-- arşivlerinde (self_deleted_users, admin_deleted_users) ID üzerinden eşleşme
-- döner. Önceki sürüm yalnızca kullanıcı adı, ad-soyad ve e-postaya bakıyordu
-- (20270230980000_admin_command_center.sql).
--
-- İmza, dönüş şekli ve yetki kontrolleri (admin_require('users.view'),
-- users.email.view) değişmedi. ID eşleşmeleri yalnızca sorgunun tamamı hex ve
-- tire karakterlerinden oluşup en az 4 karakter olduğunda denenir; böylece
-- kısa isim/e-posta yazarken yanlışlıkla rastgele ID parçası eşleşmez.

create or replace function public.admin_user_suggest(p_query text, p_limit integer default 12)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_q text := lower(btrim(coalesce(p_query, '')));
  v_limit integer := greatest(1, least(coalesce(p_limit, 12), 40));
  v_can_mail boolean := public.admin_has_permission('users.email.view');
  -- Sorgu tamamen hex/tire ve >= 4 karakter mi? (uuid veya uuid parçası)
  v_idq text := case when v_q ~ '^[0-9a-f][0-9a-f-]{3,35}$' then v_q else null end;
  v_total integer := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('users.view');

  if v_q = '' then
    return jsonb_build_object('total', 0, 'rows', '[]'::jsonb, 'query', v_q);
  end if;

  with live as (
    select p.id user_id,
           coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
           p.username,
           nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
           upper(left(nullif(p.country_code, ''), 2)) country_code,
           (case when v_idq is not null and p.id::text = v_idq then 110
                 when v_q ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+$' and lower(coalesce(u.email, '')) = v_q then 100
                 when lower(coalesce(p.username, '')) = v_q then 95
                 when v_idq is not null and p.id::text like v_idq || '%' then 92
                 when lower(coalesce(p.username, '')) like v_q || '%' then 85
                 when lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) like v_q || '%' then 75
                 when v_idq is not null and position(v_idq in p.id::text) > 0 then 70
                 when lower(coalesce(p.username, '')) like '%' || v_q || '%' then 65
                 when lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) like '%' || v_q || '%' then 55
                 when v_can_mail and position(v_q in lower(coalesce(u.email, ''))) > 0 then 45
                 else 0 end) score,
           'live' origin,
           u.email,
           pp.status account_status,
           u.created_at registered_at,
           coalesce(cw.total_coins, 0) coins
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.profiles_private pp on pp.user_id = p.id
      left join public.coin_wallets cw on cw.user_id = p.id
     where lower(coalesce(p.username, '')) like '%' || v_q || '%'
        or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) like '%' || v_q || '%'
        or (v_can_mail and position(v_q in lower(coalesce(u.email, ''))) > 0)
        or (v_idq is not null and position(v_idq in p.id::text) > 0)
  ),
  gone as (
    select s.user_id,
           coalesce(nullif(btrim(s.display_name), ''),
                    nullif(btrim(concat_ws(' ', s.first_name, s.last_name)), ''),
                    s.username) name,
           s.username,
           nullif(btrim(coalesce(s.avatar_url, '')), '') avatar_url,
           upper(left(nullif(s.country_code, ''), 2)) country_code,
           (case when v_idq is not null and s.user_id::text = v_idq then 110
                 when v_q ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+$' and lower(coalesce(s.email, '')) = v_q then 100
                 when lower(coalesce(s.username, '')) = v_q then 95
                 when v_idq is not null and s.user_id::text like v_idq || '%' then 92
                 when lower(coalesce(s.username, '')) like v_q || '%' then 85
                 when lower(coalesce(concat_ws(' ', s.first_name, s.last_name, s.display_name), '')) like v_q || '%' then 75
                 when v_idq is not null and position(v_idq in s.user_id::text) > 0 then 70
                 when lower(coalesce(s.username, '')) like '%' || v_q || '%' then 60
                 when position(v_q in lower(coalesce(s.email, ''))) > 0 then 50
                 else 0 end) score,
           'user_deleted' origin,
           s.email,
           'closed'::public.account_status account_status,
           s.deleted_at registered_at,
           0::bigint coins
      from public.self_deleted_users s
     where lower(coalesce(s.username, '')) like '%' || v_q || '%'
        or lower(coalesce(concat_ws(' ', s.first_name, s.last_name, s.display_name), '')) like '%' || v_q || '%'
        or position(v_q in lower(coalesce(s.email, ''))) > 0
        or (v_idq is not null and position(v_idq in s.user_id::text) > 0)
    union all
    select a.user_id,
           coalesce(nullif(btrim(a.display_name), ''), a.username) name,
           a.username,
           nullif(btrim(coalesce(a.avatar_url, '')), '') avatar_url,
           null::text country_code,
           (case when v_idq is not null and a.user_id::text = v_idq then 110
                 when v_q ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+$' and lower(coalesce(a.email, '')) = v_q then 100
                 when lower(coalesce(a.username, '')) = v_q then 95
                 when v_idq is not null and a.user_id::text like v_idq || '%' then 92
                 when lower(coalesce(a.username, '')) like v_q || '%' then 85
                 when lower(coalesce(a.display_name, '')) like v_q || '%' then 75
                 when v_idq is not null and position(v_idq in a.user_id::text) > 0 then 70
                 when position(v_q in lower(coalesce(a.email, ''))) > 0 then 50
                 else 0 end) score,
           'admin_deleted' origin,
           a.email,
           'closed'::public.account_status,
           a.created_at,
           0::bigint
      from public.admin_deleted_users a
     where lower(coalesce(a.username, '')) like '%' || v_q || '%'
        or lower(coalesce(a.display_name, '')) like '%' || v_q || '%'
        or position(v_q in lower(coalesce(a.email, ''))) > 0
        or (v_idq is not null and position(v_idq in a.user_id::text) > 0)
  ),
  merged as (
    select * from live where score > 0
    union all
    select * from gone where score > 0
  ),
  dedup as (
    select distinct on (user_id) *
      from merged
     order by user_id, score desc
  ),
  enriched as (
    select d.*,
           cn.name_tr country_name,
           coalesce(rs.score, 0) risk,
           count(*) over () total,
           row_number() over (order by d.score desc, d.registered_at desc nulls last) rn
      from dedup d
      left join public.countries cn on cn.code = d.country_code
      left join lateral (
        select s.score
          from public.signup_risk_accounts s
         where s.user_id = d.user_id and s.status <> 'cleared'
         order by s.score desc
         limit 1
      ) rs on true
  )
  select max(e.total)::int,
         coalesce(jsonb_agg(jsonb_build_object(
           'user_id', e.user_id,
           'name', coalesce(nullif(btrim(e.name), ''), left(e.user_id::text, 8)),
           'username', e.username,
           'avatar', e.avatar_url,
           'country_code', e.country_code,
           'country', e.country_name,
           'email', case when v_can_mail then e.email else null end,
           'account_status', e.account_status,
           'status_label', public.admin_account_status_label(e.account_status::text),
           'origin', e.origin,
           'deleted', e.origin <> 'live',
           'registered_at', e.registered_at,
           'coins', e.coins,
           'risk', e.risk
         ) order by e.rn), '[]'::jsonb)
    into v_total, v_rows
    from enriched e
   where e.rn <= v_limit;

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'rows', coalesce(v_rows, '[]'::jsonb),
    'query', v_q
  );
end;
$$;

comment on function public.admin_user_suggest(text, integer) is
  'Yazılan her karakter için anlık kullanıcı önerisi; kullanıcı ID''siyle de arar ve silinmiş hesap arşivlerini tarar.';

alter function public.admin_user_suggest(text, integer) owner to postgres;
revoke all on function public.admin_user_suggest(text, integer) from public, anon;
grant execute on function public.admin_user_suggest(text, integer) to authenticated, service_role;

notify pgrst, 'reload schema';
