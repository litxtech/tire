-- ===========================================================================
-- YÖNETİM: aynı cihaz imzasında açılan hesaplar + aktivite özeti
--
-- Bağlam: "Sorunlu hesaplar" listesinde her hesap yalnızca "Bu cihaz imzasında
-- 14 hesap açılmış" etiketiyle görünüyor; yönetici o hesapların kim olduğunu ve
-- ne yaptığını (arama, coin, mesaj, kazanç) göremeden karar vermek zorunda
-- kalıyordu.
--
-- Bu migration:
--   1. `admin_list_device_siblings(p_user_id)` — verilen hesabın kalıcı cihaz
--      imzası (user_device_stable.stable_hash) ve kurulum cihazı
--      (user_devices.device_hash) üzerinden aynı cihazı paylaşan TÜM hesapları,
--      her birinin aktivite özetiyle döndürür.
--   2. `admin_list_problem_accounts` yeniden yazılır:
--        - aynı hesabın birden çok vaka yüzünden 7-8 farklı "Bu cihaz
--          imzasında N hesap açılmış" etiketi taşıması düzeltilir; yalnızca en
--          yüksek N gösterilir.
--        - satıra stable_hash, gerçek cihaz hesabı sayısı (device_account_count)
--          ve resmi/yönetici işareti eklenir; kendi hesaplarımız listede
--          "Bizim hesap" olarak ayrışır.
--
-- Yetki: her iki fonksiyon da `admin_require('users.view')` ister, e-posta
-- adresi dönmez (yalnızca alan adı). anon EXECUTE reddedilir.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Aynı cihazdaki hesaplar + aktivite
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_device_siblings(
  p_user_id uuid,
  p_limit integer default 60
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_out jsonb;
begin
  perform public.admin_require('users.view');

  if p_user_id is null then
    return jsonb_build_object('groups', '[]'::jsonb,
                              'summary', jsonb_build_object('total_accounts', 0));
  end if;

  -- Verilen hesabın sahip olduğu cihaz imzaları (üst bilgi)
  with hashes as (
    select 'stable'::text kind, s.stable_hash hash,
           max(nullif(btrim(coalesce(s.device_model, '')), '')) device_model,
           max(nullif(btrim(coalesce(s.os_name, '')), '')) os_name,
           max(nullif(btrim(coalesce(s.os_version, '')), '')) os_version,
           max(nullif(btrim(coalesce(s.platform, '')), '')) platform,
           bool_or(coalesce(s.is_emulator, false)) is_emulator
      from public.user_device_stable s
     where s.user_id = p_user_id
       and coalesce(nullif(btrim(s.stable_hash), ''), '') <> ''
     group by 1, 2
    union all
    select 'install'::text kind, d.device_hash hash,
           null, null, null, null, false
      from public.user_devices d
     where d.user_id = p_user_id
       and coalesce(nullif(btrim(d.device_hash), ''), '') <> ''
     group by 1, 2
  ),
  -- O imzaları kullanan tüm hesaplar
  members as (
    select 'stable'::text kind, s.stable_hash hash, s.user_id,
           min(s.first_seen_at) first_seen_at,
           max(s.last_seen_at) last_seen_at,
           max(nullif(btrim(coalesce(s.signup_city, '')), '')) city,
           max(nullif(btrim(coalesce(s.signup_country, '')), '')) device_country,
           max(nullif(btrim(coalesce(s.email_domain, '')), '')) email_domain,
           max(nullif(btrim(coalesce(s.device_model, '')), '')) device_model,
           bool_or(coalesce(s.is_emulator, false)) is_emulator,
           max(nullif(btrim(coalesce(s.signup_ip::text, '')), '')) signup_ip
      from public.user_device_stable s
     where s.stable_hash in (select hash from hashes where kind = 'stable')
     group by 1, 2, 3
    union all
    select 'install'::text kind, d.device_hash hash, d.user_id,
           min(d.first_seen_at), max(d.last_seen_at),
           null, null, null, null, false, null
      from public.user_devices d
     where d.device_hash in (select hash from hashes where kind = 'install')
     group by 1, 2, 3
  ),
  picked as (
    select kind, hash, user_id, first_seen_at, last_seen_at,
           city, device_country, email_domain, device_model, is_emulator, signup_ip
      from (
        select m.*,
               row_number() over (partition by m.kind, m.hash
                                  order by m.last_seen_at desc nulls last) rn
          from members m
      ) x
     where rn <= greatest(1, least(coalesce(p_limit, 60), 200))
  ),
  shaped as (
    select pk.kind,
           pk.hash,
           pk.first_seen_at,
           pk.last_seen_at,
           pk.user_id,
           jsonb_build_object(
             'user_id', pk.user_id,
             'username', p.username,
             'display_name', coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
                                      p.username, left(pk.user_id::text, 8)),
             'avatar_url', nullif(btrim(coalesce(p.avatar_url, '')), ''),
             'email_domain', pk.email_domain,
             'device_country', pk.device_country,
             'country_name', (select c.name_tr from public.countries c
                               where c.code = upper(left(pk.device_country, 2))),
             'profile_country', upper(left(nullif(p.country_code, ''), 2)),
             'city', pk.city,
             'device_model', pk.device_model,
             'is_emulator', pk.is_emulator,
             'signup_ip', pk.signup_ip,
             'registered_at', u.created_at,
             'device_first_seen_at', pk.first_seen_at,
             'device_last_seen_at', pk.last_seen_at,
             'account_status', pp.status::text,
             'account_status_label', public.admin_account_status_label(pp.status::text),
             'banned_until', u.banned_until,
             'suspended_until', pp.suspended_until,
             'is_self', pk.user_id = p_user_id,
             'is_official', exists (select 1 from public.official_accounts oa
                                     where oa.user_id = pk.user_id),
             'official_kind', (select oa.kind from public.official_accounts oa
                                where oa.user_id = pk.user_id limit 1),
             'is_admin', exists (select 1 from public.admin_members am
                                  where am.user_id = pk.user_id),
             'admin_active', exists (select 1 from public.admin_members am
                                      where am.user_id = pk.user_id and am.active),
             'out_calls', (select count(*)::int from public.calls c
                            where c.caller_id = pk.user_id),
             'out_seconds', (select coalesce(sum(c.billed_seconds), 0)::int from public.calls c
                              where c.caller_id = pk.user_id),
             'out_coins', (select coalesce(sum(c.charged_coins), 0)::int from public.calls c
                            where c.caller_id = pk.user_id),
             'in_calls', (select count(*)::int from public.calls c
                            where c.callee_id = pk.user_id),
             'in_seconds', (select coalesce(sum(c.billed_seconds), 0)::int from public.calls c
                             where c.callee_id = pk.user_id),
             'in_coins', (select coalesce(sum(cc.computed_coins), 0)::int
                            from public.call_charges cc
                            join public.calls c on c.id = cc.call_id
                           where c.callee_id = pk.user_id),
             'messages', (select count(*)::int from public.messages m
                            where m.sender_id = pk.user_id and m.deleted_at is null),
             'coins_balance', (select coalesce(cw.total_coins, 0)::int from public.coin_wallets cw
                                where cw.user_id = pk.user_id),
             'coins_purchased', (select coalesce(sum(cl.delta), 0)::int from public.coin_ledger cl
                                  where cl.user_id = pk.user_id and cl.status::text = 'completed'
                                    and cl.entry_type::text in ('purchase', 'refund', 'reservation_refund')),
             'coins_spent', (select coalesce(-sum(cl.delta), 0)::int from public.coin_ledger cl
                              where cl.user_id = pk.user_id and cl.status::text = 'completed'
                                and cl.delta < 0),
             'task_coins', (select coalesce(sum(cl.delta), 0)::int from public.coin_ledger cl
                             where cl.user_id = pk.user_id and cl.status::text = 'completed'
                               and cl.entry_type::text in ('task_reward', 'star_reward', 'referral_reward', 'identity_reward')),
             'earnings_usd_minor', (select coalesce(sum(ew.available_minor + ew.pending_minor), 0)
                                      from public.earnings_wallets ew
                                     where ew.user_id = pk.user_id),
             'screenshots', (select count(*)::int from public.screenshot_attempts sa
                              where sa.user_id = pk.user_id),
             'posts', (select count(*)::int from public.feed_posts fp
                        where fp.user_id = pk.user_id and fp.status::text = 'published'),
             'risk_score', (select max(a.score)::int from public.signup_risk_accounts a
                             where a.user_id = pk.user_id),
             'risk_status', (select a.status::text from public.signup_risk_accounts a
                              where a.user_id = pk.user_id order by a.score desc nulls last limit 1)
           ) account
      from picked pk
      left join public.profiles p on p.id = pk.user_id
      left join public.profiles_private pp on pp.user_id = pk.user_id
      left join auth.users u on u.id = pk.user_id
  )
  select jsonb_build_object(
    'user_id', p_user_id,
    'account', jsonb_build_object(
      'username', (select p0.username from public.profiles p0 where p0.id = p_user_id),
      'display_name', (select coalesce(nullif(btrim(concat_ws(' ', p0.first_name, p0.last_name)), ''), p0.username)
                         from public.profiles p0 where p0.id = p_user_id)
    ),
    'groups', coalesce((
      select jsonb_agg(g.grp order by case when g.kind = 'stable' then 0 else 1 end,
                                    g.account_count desc, g.last_seen desc nulls last)
        from (
          select sh.kind,
                 sh.hash,
                 max(sh.last_seen_at) last_seen,
                 count(*)::int account_count,
                 jsonb_build_object(
                   'kind', sh.kind,
                   'kind_label', case when sh.kind = 'stable'
                                      then 'Kalıcı cihaz imzası'
                                      else 'Kurulum cihazı' end,
                   'hash', sh.hash,
                   'hash_short', left(sh.hash, 12),
                   'device_model', max(h.device_model),
                   'os_name', max(h.os_name),
                   'os_version', max(h.os_version),
                   'platform', max(h.platform),
                   'is_emulator', coalesce(bool_or(h.is_emulator), false),
                   'first_seen_at', min(sh.first_seen_at),
                   'last_seen_at', max(sh.last_seen_at),
                   'account_count', count(*)::int,
                   'distinct_countries', count(distinct coalesce(sh.account ->> 'device_country',
                                                                sh.account ->> 'profile_country'))::int,
                   'accounts', jsonb_agg(sh.account order by sh.last_seen_at desc nulls last)
                 ) grp
            from shaped sh
            join hashes h on h.kind = sh.kind and h.hash = sh.hash
           group by sh.kind, sh.hash
        ) g
    ), '[]'::jsonb),
    'summary', jsonb_build_object(
      'stable_groups', (select count(distinct sh.hash) from shaped sh where sh.kind = 'stable'),
      'install_groups', (select count(distinct sh.hash) from shaped sh where sh.kind = 'install'),
      'total_accounts', (select count(distinct sh.user_id) from shaped sh)
    )
  ) into v_out;

  return v_out;
end;
$$;

comment on function public.admin_list_device_siblings(uuid, integer) is
  'Aynı kalıcı/kurulum cihazını paylaşan hesapları aktivite özetiyle döndürür (users.view).';

revoke all on function public.admin_list_device_siblings(uuid, integer) from public, anon;
grant execute on function public.admin_list_device_siblings(uuid, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Sorunlu hesap listesi: tekrarlayan cihaz etiketleri tekilleştirilir,
--    cihaz imzası ve "bizim hesap" bilgisi satıra eklenir.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_problem_accounts(
  p_scope text default 'open',
  p_search text default null,
  p_min_score integer default 0,
  p_limit integer default 60,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_rows jsonb;
  v_total integer;
  v_q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.admin_require('users.view');

  with acc as (
    select a.user_id, a.score, a.reasons, a.case_id, a.updated_at, a.created_at,
           a.email, a.email_domain, a.device_model, a.stable_hash,
           a.signup_ip::text as signup_ip, a.country, a.city, a.status
      from public.signup_risk_accounts a
      join public.signup_risk_cases c on c.id = a.case_id
     where (
             p_scope is null
             or p_scope = 'all'
             or (p_scope = 'open' and c.status in ('open', 'reviewing'))
             or c.status = p_scope
           )
       and a.status <> 'cleared'
       and a.score >= coalesce(p_min_score, 0)
       and (
         v_q = ''
         or position(v_q in coalesce(a.username, '')) > 0
         or position(v_q in coalesce(a.email, '')) > 0
         or position(v_q in coalesce(a.city, '')) > 0
         or position(v_q in coalesce(a.device_model, '')) > 0
       )
  ),
  grp as (
    select user_id,
           max(score) as score,
           max(updated_at) as updated_at,
           min(created_at) as created_at,
           array_agg(distinct case_id) as case_ids,
           max(stable_hash) as stable_hash
      from acc
     group by user_id
  ),
  -- Sayı taşıyan "kalici-cihaz-hesap:N" sebebi tekilleştir: en yüksek N kalır.
  rsn as (
    select user_id, array_agg(r order by r) as reasons
      from (
        select a.user_id,
               'kalici-cihaz-hesap:' || max(split_part(x.r, ':', 2)::int)::text as r
          from acc a
          cross join lateral unnest(coalesce(a.reasons, '{}')) as x(r)
         where x.r ~ '^kalici-cihaz-hesap:[0-9]+$'
         group by a.user_id
        union
        select distinct a.user_id, x.r
          from acc a
          cross join lateral unnest(coalesce(a.reasons, '{}')) as x(r)
         where coalesce(x.r, '') <> ''
           and x.r !~ '^kalici-cihaz-hesap:[0-9]+$'
      ) y
     group by user_id
  )
  select count(*)::int, jsonb_agg(j order by score desc, updated_at desc)
    into v_total, v_rows
    from (
      select jsonb_build_object(
               'user_id', g.user_id,
               'username', p.username,
               'display_name', coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username, left(g.user_id::text, 8)),
               'avatar_url', nullif(btrim(coalesce(p.avatar_url, '')), ''),
               'email', a.email,
               'email_domain', a.email_domain,
               'country', coalesce(a.country, upper(left(nullif(p.country_code, ''), 2))),
               'country_name', (
                 select c.name_tr from public.countries c
                  where c.code = upper(left(coalesce(a.country, nullif(p.country_code, '')), 2))
               ),
               'city', a.city,
               'device_model', a.device_model,
               'stable_hash', g.stable_hash,
               'device_account_count', (
                 select count(distinct s.user_id)::int from public.user_device_stable s
                  where s.stable_hash = g.stable_hash
                    and coalesce(nullif(btrim(g.stable_hash), ''), '') <> ''
               ),
               'signup_ip', a.signup_ip,
               'score', g.score,
               'reasons', coalesce(r.reasons, '{}'),
               'reasons_tr', coalesce((
                 select jsonb_agg(public.admin_risk_reason_label(rr) order by rr)
                   from unnest(coalesce(r.reasons, '{}')) as rr
                  where coalesce(rr, '') <> ''
               ), '[]'::jsonb),
               'status', a.status,
               'account_status', pp.status,
               'account_status_label', public.admin_account_status_label(pp.status::text),
               'is_official', exists (select 1 from public.official_accounts oa
                                       where oa.user_id = g.user_id),
               'is_admin', exists (select 1 from public.admin_members am
                                    where am.user_id = g.user_id),
               'banned_until', u.banned_until,
               'registered_at', coalesce(u.created_at, g.created_at),
               'last_seen_at', g.updated_at,
               'coins', coalesce(cw.total_coins, 0),
               'cases', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'case_id', cc.id,
                          'kind', cc.kind,
                          'status', cc.status,
                          'score', cc.score,
                          'title', public.admin_risk_case_title(cc),
                          'advice', public.admin_risk_case_action_text(cc)
                        ) order by cc.created_at desc)
                   from public.signup_risk_cases cc
                  where cc.id = any (g.case_ids)
               ), '[]'::jsonb)
             ) as j,
             g.score,
             g.updated_at
        from grp g
        left join rsn r on r.user_id = g.user_id
        left join lateral (
          select a.email, a.email_domain, a.device_model, a.signup_ip, a.country, a.city, a.status
            from acc a
           where a.user_id = g.user_id
           order by a.score desc
           limit 1
        ) a on true
        left join public.profiles p on p.id = g.user_id
        left join public.profiles_private pp on pp.user_id = g.user_id
        left join auth.users u on u.id = g.user_id
        left join public.coin_wallets cw on cw.user_id = g.user_id
       order by g.score desc, g.updated_at desc
       limit greatest(1, least(coalesce(p_limit, 60), 200))
      offset greatest(0, coalesce(p_offset, 0))
    ) z;

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'rows', coalesce(v_rows, '[]'::jsonb),
    'summary', jsonb_build_object(
      'open_cases', (select count(*)::int from public.signup_risk_cases where status in ('open', 'reviewing')),
      'flagged_accounts', (select count(distinct a.user_id)::int
                             from public.signup_risk_accounts a
                             join public.signup_risk_cases c on c.id = a.case_id
                            where c.status in ('open', 'reviewing') and a.status <> 'cleared'),
      'high_risk', (select count(distinct a.user_id)::int
                      from public.signup_risk_accounts a
                      join public.signup_risk_cases c on c.id = a.case_id
                     where c.status in ('open', 'reviewing') and a.status <> 'cleared' and a.score >= 60)
    )
  );
end;
$$;

comment on function public.admin_list_problem_accounts(text, text, integer, integer, integer) is
  'Sorunlu hesap kuyruğu: nedenler Türkçe etiketlerle, tekilleştirilmiş cihaz sayısıyla ve cihaz imzasıyla döner.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270612000000', 'admin_device_siblings')
on conflict (version) do update set name = excluded.name;
