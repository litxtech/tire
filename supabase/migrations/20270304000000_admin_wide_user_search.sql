-- Admin'de geniş çaplı kişi araması: hesap numarası (public_id) ve @kullanıcı adı.
--
-- Yönetici uygulamasında görünen 10 haneli hesap numarasını biliyor ama arama
-- kutusu onu tanımıyor; sadece UUID, kullanıcı adı, isim ve e-posta çalışıyordu.
-- Bu göç iki fonksiyonu genişletir:
--
--   1. admin_user_suggest  -> public_id eşleşmesi (+3 skor kuralı), sonuçlarda
--                             public_id alanı, başında "@" olan sorgularda yalnız
--                             kullanıcı adı araması.
--   2. admin_list_users    -> kullanıcı dosyası adları (first/last name) ve
--                             public_id ile filtreleme, satırlarda public_id.
--
-- Her iki gövde de canlı şemadan (pg_get_functiondef) alınmıştır; hosted ile
-- repo arasında bu fonksiyonlarda sürüklenme yoktu. Arşiv tablolarında
-- (self_deleted_users / admin_deleted_users) public_id sütunu yoktur, o yüzden
-- silinmiş kayıtlar için alan null döner.

create or replace function public.admin_user_suggest(p_query text, p_limit integer default 12)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'auth', 'pg_temp'
as $function$
declare
  v_raw text := lower(btrim(coalesce(p_query, '')));
  -- Başındaki "@" bir kullanıcı adı işaretidir; her halükarda terimden düşürülür.
  v_q text := nullif(btrim(case when left(v_raw, 1) = '@' then right(v_raw, -1) else v_raw end), '');
  -- "@" sonrası tek başına bir kullanıcı adıysa (içinde tekrar "@" yoksa) yalnız
  -- kullanıcı adı aranır. Kalanı e-posta biçimliyse daraltma yapılmaz, yapıştırılan
  -- adres yine e-posta olarak bulunabilir.
  v_at boolean := left(v_raw, 1) = '@' and position('@' in coalesce(v_q, '')) = 0;
  v_limit integer := greatest(1, least(coalesce(p_limit, 12), 40));
  v_can_mail boolean := public.admin_has_permission('users.email.view');
  -- Sorgu tamamen hex/tire ve >= 4 karakter mi? (uuid veya uuid parçası)
  v_idq text := case when v_q ~ '^[0-9a-f][0-9a-f-]{3,35}$' then v_q else null end;
  -- Sorgu rakam yığınıysa hesap numarası (public_id) olarak da denenir.
  v_numq text := case when v_q ~ '^[0-9]{4,12}$' then v_q else null end;
  v_total integer := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('users.view');

  if v_q is null or v_q = '' then
    return jsonb_build_object('total', 0, 'rows', '[]'::jsonb, 'query', v_raw);
  end if;

  with live as (
    select p.id user_id,
           coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
           p.username,
           nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
           upper(left(nullif(p.country_code, ''), 2)) country_code,
           nullif(btrim(coalesce(p.public_id, '')), '') public_id,
           (case when v_idq is not null and p.id::text = v_idq then 110
                 when v_numq is not null and p.public_id = v_numq then 108
                 when v_q ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+$' and lower(coalesce(u.email, '')) = v_q then 100
                 when lower(coalesce(p.username, '')) = v_q then 95
                 when v_numq is not null and p.public_id like v_numq || '%' then 93
                 when v_idq is not null and p.id::text like v_idq || '%' then 92
                 when lower(coalesce(p.username, '')) like v_q || '%' then 85
                 when lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) like v_q || '%' then 75
                 when v_idq is not null and position(v_idq in p.id::text) > 0 then 70
                 when v_numq is not null and position(v_numq in coalesce(p.public_id, '')) > 0 then 69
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
     where (not v_at or lower(coalesce(p.username, '')) like '%' || v_q || '%')
       and (
             lower(coalesce(p.username, '')) like '%' || v_q || '%'
          or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) like '%' || v_q || '%'
          or (v_can_mail and position(v_q in lower(coalesce(u.email, ''))) > 0)
          or (v_idq is not null and position(v_idq in p.id::text) > 0)
          or (v_numq is not null and position(v_numq in coalesce(p.public_id, '')) > 0)
       )
  ),
  gone as (
    select s.user_id,
           coalesce(nullif(btrim(s.display_name), ''),
                    nullif(btrim(concat_ws(' ', s.first_name, s.last_name)), ''),
                    s.username) name,
           s.username,
           nullif(btrim(coalesce(s.avatar_url, '')), '') avatar_url,
           upper(left(nullif(s.country_code, ''), 2)) country_code,
           null::text public_id,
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
     where (not v_at or lower(coalesce(s.username, '')) like '%' || v_q || '%')
       and (
             lower(coalesce(s.username, '')) like '%' || v_q || '%'
          or lower(coalesce(concat_ws(' ', s.first_name, s.last_name, s.display_name), '')) like '%' || v_q || '%'
          or position(v_q in lower(coalesce(s.email, ''))) > 0
          or (v_idq is not null and position(v_idq in s.user_id::text) > 0)
       )
    union all
    select a.user_id,
           coalesce(nullif(btrim(a.display_name), ''), a.username) name,
           a.username,
           nullif(btrim(coalesce(a.avatar_url, '')), '') avatar_url,
           null::text country_code,
           null::text public_id,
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
     where (not v_at or lower(coalesce(a.username, '')) like '%' || v_q || '%')
       and (
             lower(coalesce(a.username, '')) like '%' || v_q || '%'
          or lower(coalesce(a.display_name, '')) like '%' || v_q || '%'
          or position(v_q in lower(coalesce(a.email, ''))) > 0
          or (v_idq is not null and position(v_idq in a.user_id::text) > 0)
       )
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
           'public_id', e.public_id,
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
$function$;

-- Kullanıcı listesi de aynı genişlikte arasın: gerçek ad soyad ve hesap numarası.
create or replace function public.admin_list_users(
  p_search text default null,
  p_country text default null,
  p_status text default null,
  p_age_status text default null,
  p_email_verified boolean default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_raw text := nullif(btrim(coalesce(p_search, '')), '');
  -- Listede "@" yalnızca bir süs olarak ele alınır; daraltma yapmayız ki
  -- durum/ülke filtreleriyle birleştirince beklenmedik boş sayfa çıkmasın.
  v_search text := nullif(btrim(case when left(coalesce(v_raw, ''), 1) = '@' then right(v_raw, -1) else v_raw end), '');
  v_country text := nullif(upper(btrim(coalesce(p_country, ''))), '');
  v_numq text := case when v_search ~ '^[0-9]{4,12}$' then v_search else null end;
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_total bigint;
  v_rows jsonb;
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  perform public.admin_require('users.view');

  select count(*)
  into v_total
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  join auth.users u on u.id = p.id
  left join public.age_verifications av on av.user_id = p.id
  left join public.agency_personal_accounts apa on apa.personal_user_id = p.id
  left join public.agencies apa_ag on apa_ag.id = apa.agency_id
  left join lateral (
    select a.id, a.name
    from public.agencies a
    where a.agency_user_id = p.id
    order by (a.status = 'active') desc, a.created_at
    limit 1
  ) ag_own on true
  left join lateral (
    select a.id, a.name
    from public.agency_members am
    join public.agencies a on a.id = am.agency_id
    where am.user_id = p.id
      and am.status = 'active'
    order by (am.agency_role in ('owner', 'admin')) desc, am.joined_at nulls last, a.created_at
    limit 1
  ) ag_mem on true
  where (v_search is null
         or p.username ilike '%' || v_search || '%'
         or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) ilike '%' || lower(v_search) || '%'
         or (v_numq is not null and p.public_id like '%' || v_numq || '%')
         or p.id::text ilike '%' || v_search || '%'
         or (v_email_ok and (u.email ilike '%' || v_search || '%'
              or apa.login_email ilike '%' || v_search || '%'))
         or coalesce(apa_ag.name, ag_own.name, ag_mem.name) ilike '%' || v_search || '%')
    and (v_country is null or p.country_code = v_country)
    and (nullif(p_status, '') is null or pp.status = p_status::public.account_status)
    and (nullif(p_age_status, '') is null or av.status = p_age_status::public.age_verification_status)
    and (p_email_verified is null
         or (p_email_verified and u.email_confirmed_at is not null)
         or (not p_email_verified and u.email_confirmed_at is null))
    and (p_from is null or p.created_at >= p_from)
    and (p_to is null or p.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      p.id,
      p.username,
      nullif(btrim(coalesce(p.public_id, '')), '') as public_id,
      nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as full_name,
      case when v_email_ok then coalesce(apa.login_email, u.email) else null end as email,
      p.country_code,
      p.avatar_url,
      p.created_at,
      pp.status,
      pp.language,
      u.email_confirmed_at,
      av.status as age_status,
      kv.status as kyc_status,
      coalesce(up.last_seen_at >= now() - interval '5 minutes', false) as online,
      up.last_seen_at,
      am.role as admin_role,
      case
        when apa.id is not null then 'agency_personal'
        when ag_own.id is not null or ag_mem.id is not null then 'agency'
        else null
      end as account_affiliation,
      coalesce(apa.agency_id, ag_own.id, ag_mem.id) as agency_id,
      coalesce(apa_ag.name, ag_own.name, ag_mem.name) as agency_name,
      case when v_email_ok then apa.login_email else null end as agency_login_email
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join auth.users u on u.id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.kyc_verifications kv on kv.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.admin_members am on am.user_id = p.id
    left join public.agency_personal_accounts apa on apa.personal_user_id = p.id
    left join public.agencies apa_ag on apa_ag.id = apa.agency_id
    left join lateral (
      select a.id, a.name
      from public.agencies a
      where a.agency_user_id = p.id
      order by (a.status = 'active') desc, a.created_at
      limit 1
    ) ag_own on true
    left join lateral (
      select a.id, a.name
      from public.agency_members am
      join public.agencies a on a.id = am.agency_id
      where am.user_id = p.id
        and am.status = 'active'
      order by (am.agency_role in ('owner', 'admin')) desc, am.joined_at nulls last, a.created_at
      limit 1
    ) ag_mem on true
    where (v_search is null
           or p.username ilike '%' || v_search || '%'
           or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) ilike '%' || lower(v_search) || '%'
           or (v_numq is not null and p.public_id like '%' || v_numq || '%')
           or p.id::text ilike '%' || v_search || '%'
           or (v_email_ok and (u.email ilike '%' || v_search || '%'
                or apa.login_email ilike '%' || v_search || '%'))
           or coalesce(apa_ag.name, ag_own.name, ag_mem.name) ilike '%' || v_search || '%')
      and (v_country is null or p.country_code = v_country)
      and (nullif(p_status, '') is null or pp.status = p_status::public.account_status)
      and (nullif(p_age_status, '') is null or av.status = p_age_status::public.age_verification_status)
      and (p_email_verified is null
           or (p_email_verified and u.email_confirmed_at is not null)
           or (not p_email_verified and u.email_confirmed_at is null))
      and (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at <= p_to)
    order by p.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$function$;

revoke all on function public.admin_user_suggest(text, integer) from public, anon;
revoke all on function public.admin_list_users(text, text, text, text, boolean, timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.admin_user_suggest(text, integer) to authenticated;
grant execute on function public.admin_list_users(text, text, text, text, boolean, timestamptz, timestamptz, integer, integer) to authenticated;

notify pgrst, 'reload schema';
