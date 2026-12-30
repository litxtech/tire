begin;

-- ===========================================================================
-- Ban Merkezi (20270608000000)
--
-- Otomatik banların tek ekranda, hesap odaklı incelenmesi için sunucu katmanı:
--
--   1) admin_list_call_pattern_auto_bans (yeniden tanım)
--      * Sıralama artık "banlı yayıncı" vakalarını en üste alır:
--        (status='active') desc, callee_banned desc, created_at desc, id
--      * Her satıra 'callee_banned' bayrağı eklenir.
--      * Yanıta callee_banned_accounts ve callee_banned_cases sayaçları eklenir.
--      * İmza, yetki ve dönen diğer alanlar değişmez.
--
--   2) admin_account_ban_dossier (iç kullanım, istemciye kapalı)
--      Tek kullanıcı için "dosya": profil, durum, cüzdan, kazanç, son coin/
--      kazanç hareketleri, arama istatistikleri + son aramalar, cihazlar,
--      kayıt riski kayıtları ve gönderilmiş hesap bildirimleri. İzin bazlı
--      alanlar (e-posta, aramalar, finans, kazanç) yetkiye göre null döner.
--
--   3) admin_call_pattern_auto_ban_detail (users.view)
--      Tek arama kalıbı vakası: vaka + aynı yayıncıya 48 saat içinde gelen
--      "zincir" (her yeni arayan + aramaları) + çiftin arama zaman çizelgesi
--      + arayan ve aranan (yayıncı) dosyaları.
--
--   4) admin_device_auto_ban_detail (users.view)
--      Tek cihaz banı hesabı: vaka + hesap + kullanıcı dosyası.
--
--   5) admin_send_auto_ban_reason (users.manage)
--      Banlı hesaba gerekçeyi kullanıcıya iletir: account_notify('banned')
--      ile aynı kanaldan (ban bildirimiyle aynı push başlığı + gerekçe)
--      gönderir ve denetim kaydına 'auto_ban_reason_sent' yazar.
--      Yalnızca hâlâ askıda ve bu ban kaydı açık olan hesaplara gönderilir.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1) Arama kalıbı ban listesi: banlı yayıncılar en üstte + sayaçlar
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_call_pattern_auto_bans(
  p_status text default null,
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_active_cases bigint;
  v_active_accounts bigint;
  v_released_accounts bigint;
  v_callee_banned_accounts bigint;
  v_callee_banned_cases bigint;
  v_rows jsonb;
begin
  perform public.admin_require('users.view');

  if v_status is not null and v_status not in ('active', 'released') then
    v_status := null;
  end if;

  if v_search is not null then
    if char_length(v_search) > 120 then
      v_search := left(v_search, 120);
    end if;
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  select
    count(distinct c.id) filter (where c.status = 'active')::bigint,
    count(*) filter (where a.released_at is null and c.status = 'active')::bigint,
    count(*) filter (where a.released_at is not null)::bigint,
    count(*) filter (where a.role = 'callee' and a.released_at is null and c.status = 'active')::bigint,
    count(distinct c.id) filter (where a.role = 'callee' and a.released_at is null and c.status = 'active')::bigint
  into v_active_cases, v_active_accounts, v_released_accounts,
       v_callee_banned_accounts, v_callee_banned_cases
  from public.call_pattern_auto_ban_cases c
  left join public.call_pattern_auto_ban_accounts a on a.case_id = c.id;

  with filtered_cases as (
    select c.*
    from public.call_pattern_auto_ban_cases c
    where (v_status is null or c.status = v_status)
      and (
        v_search is null
        or c.id::text ilike v_like
        or c.caller_id::text ilike v_like
        or c.callee_id::text ilike v_like
        or exists (
          select 1
          from public.call_pattern_auto_ban_accounts a
          left join public.profiles p on p.id = a.user_id
          left join auth.users u on u.id = a.user_id
          where a.case_id = c.id
            and (
              a.username ilike v_like
              or p.username ilike v_like
              or p.first_name ilike v_like
              or p.last_name ilike v_like
              or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike v_like
              or a.user_id::text ilike v_like
              or (v_email_ok and u.email ilike v_like)
            )
        )
        or exists (
          select 1
          from public.profiles px
          where px.id in (c.caller_id, c.callee_id)
            and px.username ilike v_like
        )
      )
  )
  select count(*) into v_total from filtered_cases;

  with filtered_cases as (
    select c.*
    from public.call_pattern_auto_ban_cases c
    where (v_status is null or c.status = v_status)
      and (
        v_search is null
        or c.id::text ilike v_like
        or c.caller_id::text ilike v_like
        or c.callee_id::text ilike v_like
        or exists (
          select 1
          from public.call_pattern_auto_ban_accounts a
          left join public.profiles p on p.id = a.user_id
          left join auth.users u on u.id = a.user_id
          where a.case_id = c.id
            and (
              a.username ilike v_like
              or p.username ilike v_like
              or p.first_name ilike v_like
              or p.last_name ilike v_like
              or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike v_like
              or a.user_id::text ilike v_like
              or (v_email_ok and u.email ilike v_like)
            )
        )
        or exists (
          select 1
          from public.profiles px
          where px.id in (c.caller_id, c.callee_id)
            and px.username ilike v_like
        )
      )
  ),
  page as (
    select fc.*,
      exists (
        select 1
        from public.call_pattern_auto_ban_accounts ca
        where ca.case_id = fc.id
          and ca.role = 'callee'
          and ca.released_at is null
      ) as callee_banned
    from filtered_cases fc
    order by (fc.status = 'active') desc, callee_banned desc, fc.created_at desc, fc.id
    limit v_limit offset v_offset
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', pg.id,
        'caller_id', pg.caller_id,
        'callee_id', pg.callee_id,
        'call_count', pg.call_count,
        'caller_age_minutes', pg.caller_age_minutes,
        'first_call_at', pg.first_call_at,
        'last_call_at', pg.last_call_at,
        'reason', pg.reason,
        'status', pg.status,
        'created_at', pg.created_at,
        'updated_at', pg.updated_at,
        'released_at', pg.released_at,
        'release_reason', pg.release_reason,
        'released_by_username', rbp.username,
        'callee_banned', pg.callee_banned,
        'caller', (
          select jsonb_build_object(
            'user_id', p.id,
            'username', p.username,
            'first_name', p.first_name,
            'last_name', p.last_name,
            'email', case when v_email_ok then u.email else null end,
            'country_code', p.country_code,
            'avatar_url', p.avatar_url,
            'gender', p.gender,
            'created_at', u.created_at,
            'status', pp.status,
            'admin_role', am.role,
            'kyc_status', kv.status,
            'age_status', av.status
          )
          from public.profiles p
          left join auth.users u on u.id = p.id
          left join public.profiles_private pp on pp.user_id = p.id
          left join public.admin_members am on am.user_id = p.id
          left join public.age_verifications av on av.user_id = p.id
          left join public.kyc_verifications kv on kv.user_id = p.id
          where p.id = pg.caller_id
        ),
        'callee', (
          select jsonb_build_object(
            'user_id', p.id,
            'username', p.username,
            'first_name', p.first_name,
            'last_name', p.last_name,
            'email', case when v_email_ok then u.email else null end,
            'country_code', p.country_code,
            'avatar_url', p.avatar_url,
            'gender', p.gender,
            'created_at', u.created_at,
            'status', pp.status,
            'admin_role', am.role,
            'kyc_status', kv.status,
            'age_status', av.status
          )
          from public.profiles p
          left join auth.users u on u.id = p.id
          left join public.profiles_private pp on pp.user_id = p.id
          left join public.admin_members am on am.user_id = p.id
          left join public.age_verifications av on av.user_id = p.id
          left join public.kyc_verifications kv on kv.user_id = p.id
          where p.id = pg.callee_id
        ),
        'accounts', (
          select coalesce(jsonb_agg(account_json order by banned_at asc, username), '[]'::jsonb)
          from (
            select
              jsonb_build_object(
                'id', a.id,
                'user_id', a.user_id,
                'username', coalesce(a.username, p.username),
                'role', a.role,
                'first_name', p.first_name,
                'last_name', p.last_name,
                'email', case when v_email_ok then u.email else null end,
                'country_code', p.country_code,
                'avatar_url', p.avatar_url,
                'created_at', p.created_at,
                'status', pp.status,
                'status_before', a.status_before,
                'profile_role', pp.role,
                'admin_role', am.role,
                'email_confirmed_at', u.email_confirmed_at,
                'kyc_status', kv.status,
                'age_status', av.status,
                'last_seen_at', pr.last_seen_at,
                'online', coalesce(pr.last_seen_at >= now() - interval '5 minutes', false),
                'banned_at', a.banned_at,
                'released_at', a.released_at,
                'released_by', a.released_by,
                'released_by_username', rbp2.username,
                'release_reason', a.release_reason
              ) as account_json,
              a.banned_at,
              coalesce(a.username, p.username) as username
            from public.call_pattern_auto_ban_accounts a
            left join public.profiles p on p.id = a.user_id
            left join public.profiles_private pp on pp.user_id = a.user_id
            left join auth.users u on u.id = a.user_id
            left join public.age_verifications av on av.user_id = a.user_id
            left join public.kyc_verifications kv on kv.user_id = a.user_id
            left join public.user_presence pr on pr.user_id = a.user_id
            left join public.admin_members am on am.user_id = a.user_id
            left join public.profiles rbp2 on rbp2.id = a.released_by
            where a.case_id = pg.id
          ) acc
        )
      )
      order by (pg.status = 'active') desc, pg.callee_banned desc, pg.created_at desc, pg.id
    ),
    '[]'::jsonb
  )
  into v_rows
  from page pg
  left join public.profiles rbp on rbp.id = pg.released_by;

  return jsonb_build_object(
    'total', v_total,
    'active_cases', v_active_cases,
    'active_accounts', v_active_accounts,
    'released_accounts', v_released_accounts,
    'callee_banned_accounts', v_callee_banned_accounts,
    'callee_banned_cases', v_callee_banned_cases,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_call_pattern_auto_bans(text, text, integer, integer) from public;
grant execute on function public.admin_list_call_pattern_auto_bans(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Kullanıcı ban dosyası (iç kullanım): tek kullanıcının tüm inceleme verisi
-- ---------------------------------------------------------------------------
create or replace function public.admin_account_ban_dossier(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_calls_ok boolean := public.admin_has_permission('calls.view');
  v_finance_ok boolean := public.admin_has_permission('finance.view');
  v_earnings_ok boolean := public.admin_has_permission('earnings.view');
  v_profile public.profiles%rowtype;
  v_priv record;
  v_users record;
  v_result jsonb;
begin
  perform public.admin_require('users.view');

  if p_user_id is null then
    return null;
  end if;

  select * into v_profile from public.profiles p where p.id = p_user_id;
  select pp.language, pp.birth_date, pp.status, pp.suspension_reason, pp.suspended_until
    into v_priv
    from public.profiles_private pp
   where pp.user_id = p_user_id;
  select u.created_at, u.email, u.email_confirmed_at, u.last_sign_in_at, u.banned_until
    into v_users
    from auth.users u
   where u.id = p_user_id;

  if v_profile.id is null and v_users.created_at is null then
    return null;
  end if;

  v_result := jsonb_build_object(
    'user_id', p_user_id,
    'username', v_profile.username,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'bio', v_profile.bio,
    'avatar_url', v_profile.avatar_url,
    'country_code', v_profile.country_code,
    'gender', v_profile.gender,
    'language', v_priv.language,
    'birth_date', v_priv.birth_date,
    'price_per_minute', v_profile.price_per_minute,
    'is_publisher', coalesce(v_profile.is_publisher, false),
    'public_id', v_profile.public_id,
    'profile_created_at', v_profile.created_at,
    'created_at', v_users.created_at,
    'last_sign_in_at', v_users.last_sign_in_at,
    'email', case when v_email_ok then v_users.email else null end,
    'email_confirmed_at', case when v_email_ok then v_users.email_confirmed_at else null end,
    'status', v_priv.status,
    'suspension_reason', v_priv.suspension_reason,
    'suspended_until', v_priv.suspended_until,
    'auth_banned_until', v_users.banned_until,
    'admin_role', (select am.role from public.admin_members am where am.user_id = p_user_id),
    'kyc_status', (select kv.status from public.kyc_verifications kv where kv.user_id = p_user_id),
    'age_status', (select av.status from public.age_verifications av where av.user_id = p_user_id),
    'last_seen_at', (select pr.last_seen_at from public.user_presence pr where pr.user_id = p_user_id),
    'online', coalesce(
      (select pr.last_seen_at >= now() - interval '5 minutes' from public.user_presence pr where pr.user_id = p_user_id),
      false
    ),
    'push_device_count', (
      select count(*)::int from public.push_devices d
       where d.user_id = p_user_id and not d.disabled
    ),
    'visibility', jsonb_build_object(
      'email', v_email_ok,
      'calls', v_calls_ok,
      'finance', v_finance_ok,
      'earnings', v_earnings_ok
    ),
    'counts', jsonb_build_object(
      'calls_total', (
        select count(*)::int from public.calls c
         where c.caller_id = p_user_id or c.callee_id = p_user_id
      ),
      'reports_against', (
        select count(*)::int from public.reports r
         where r.reported_user_id = p_user_id
      ),
      'open_reports_against', (
        select count(*)::int from public.reports r
         where r.reported_user_id = p_user_id
           and r.status in ('open', 'reviewing')
      )
    )
  );

  if v_finance_ok then
    v_result := v_result || jsonb_build_object(
      'wallet', (
        select jsonb_build_object(
          'purchased_coins', w.purchased_coins,
          'bonus_coins', w.bonus_coins,
          'spent_coins', w.spent_coins,
          'total_coins', w.total_coins,
          'updated_at', w.updated_at
        )
        from public.coin_wallets w
        where w.user_id = p_user_id
      ),
      'recent_coin_ledger', (
        select coalesce(jsonb_agg(x.j order by x.created_at desc, x.id), '[]'::jsonb)
        from (
          select l.created_at, l.id,
            jsonb_build_object(
              'id', l.id,
              'created_at', l.created_at,
              'entry_type', l.entry_type::text,
              'coin_kind', l.coin_kind::text,
              'delta', l.delta,
              'balance_after', l.balance_after,
              'status', l.status::text
            ) as j
          from public.coin_ledger l
          where l.user_id = p_user_id
          order by l.created_at desc
          limit 10
        ) x
      )
    );
  end if;

  if v_earnings_ok then
    v_result := v_result || jsonb_build_object(
      'earnings_wallet', (
        select jsonb_build_object(
          'currency', btrim(w.currency::text),
          'pending_minor', w.pending_minor,
          'available_minor', w.available_minor,
          'withdrawn_minor', w.withdrawn_minor,
          'in_transaction_minor', w.in_transaction_minor,
          'receivable_minor', w.receivable_minor,
          'updated_at', w.updated_at
        )
        from public.earnings_wallets w
        where w.user_id = p_user_id
      ),
      'recent_earnings', (
        select coalesce(jsonb_agg(x.j order by x.created_at desc, x.id), '[]'::jsonb)
        from (
          select l.created_at, l.id,
            jsonb_build_object(
              'id', l.id,
              'created_at', l.created_at,
              'entry_type', l.entry_type::text,
              'status', l.status::text,
              'gross_coins', l.gross_coins,
              'net_coins', l.net_coins,
              'net_minor', l.net_minor,
              'currency', btrim(l.currency::text)
            ) as j
          from public.earnings_ledger l
          where l.user_id = p_user_id
          order by l.created_at desc
          limit 8
        ) x
      )
    );
  end if;

  if v_calls_ok then
    v_result := v_result || jsonb_build_object(
      'call_stats', (
        select jsonb_build_object(
          'total', count(*)::int,
          'outgoing', count(*) filter (where c.caller_id = p_user_id)::int,
          'incoming', count(*) filter (where c.callee_id = p_user_id)::int,
          'completed', count(*) filter (where c.status = 'ended')::int,
          'seconds', coalesce(sum(c.duration_seconds) filter (where c.status = 'ended'), 0)::int,
          'coins_spent', coalesce(sum(c.charged_coins) filter (where c.caller_id = p_user_id), 0)::int
        )
        from public.calls c
        where c.caller_id = p_user_id or c.callee_id = p_user_id
      ),
      'recent_calls', (
        select coalesce(jsonb_agg(x.j order by x.created_at desc, x.id), '[]'::jsonb)
        from (
          select c.created_at, c.id,
            jsonb_build_object(
              'id', c.id,
              'created_at', c.created_at,
              'direction', case when c.caller_id = p_user_id then 'outgoing' else 'incoming' end,
              'status', c.status::text,
              'end_reason', c.end_reason::text,
              'duration_seconds', c.duration_seconds,
              'price_per_minute', c.price_per_minute,
              'charged_coins', c.charged_coins,
              'peer_user_id', case when c.caller_id = p_user_id then c.callee_id else c.caller_id end,
              'peer_username', pp.username,
              'peer_name', nullif(btrim(coalesce(pp.first_name, '') || ' ' || coalesce(pp.last_name, '')), '')
            ) as j
          from public.calls c
          left join public.profiles pp
            on pp.id = case when c.caller_id = p_user_id then c.callee_id else c.caller_id end
          where c.caller_id = p_user_id or c.callee_id = p_user_id
          order by c.created_at desc
          limit 10
        ) x
      )
    );
  end if;

  v_result := v_result || jsonb_build_object(
    'device_total', (
      select count(*)::int from public.user_device_stable d where d.user_id = p_user_id
    ),
    'devices', (
      select coalesce(jsonb_agg(x.j order by x.last_seen_at desc nulls last), '[]'::jsonb)
      from (
        select d.last_seen_at,
          jsonb_build_object(
            'stable_hash', d.stable_hash,
            'platform', d.platform,
            'os_name', d.os_name,
            'os_version', d.os_version,
            'device_model', d.device_model,
            'device_brand', d.device_brand,
            'app_version', d.app_version,
            'is_emulator', coalesce(d.is_emulator, false),
            'signup_ip', d.signup_ip::text,
            'signup_city', d.signup_city,
            'signup_country', d.signup_country,
            'first_seen_at', d.first_seen_at,
            'last_seen_at', d.last_seen_at,
            'linked_accounts', (
              select count(distinct d2.user_id)::int
              from public.user_device_stable d2
              where d2.stable_hash = d.stable_hash
            )
          ) as j
        from public.user_device_stable d
        where d.user_id = p_user_id
        order by d.last_seen_at desc nulls last
        limit 4
      ) x
    ),
    'risk_total', (
      select count(*)::int from public.signup_risk_accounts ra where ra.user_id = p_user_id
    ),
    'risk_accounts', (
      select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb)
      from (
        select ra.created_at,
          jsonb_build_object(
            'id', ra.id,
            'created_at', ra.created_at,
            'score', ra.score,
            'status', ra.status,
            'reasons_tr', coalesce(
              (select jsonb_agg(coalesce(public.admin_risk_reason_label(r), r))
                 from unnest(ra.reasons) r),
              '[]'::jsonb
            ),
            'device_model', ra.device_model,
            'country', ra.country,
            'city', ra.city,
            'note', ra.note,
            'acted_at', ra.acted_at,
            'case_kind', rc.kind,
            'case_status', rc.status,
            'case_title', public.admin_risk_case_title(rc)
          ) as j
        from public.signup_risk_accounts ra
        join public.signup_risk_cases rc on rc.id = ra.case_id
        where ra.user_id = p_user_id
        order by ra.created_at desc
        limit 4
      ) x
    ),
    'notices', (
      select coalesce(jsonb_agg(x.j order by x.created_at desc, x.id), '[]'::jsonb)
      from (
        select q.created_at, q.id,
          jsonb_build_object(
            'id', q.id,
            'kind', q.kind,
            'created_at', q.created_at,
            'sent_at', q.sent_at,
            'status', q.status,
            'title', q.payload ->> 'title',
            'body', q.payload ->> 'body',
            'device_count', case
              when jsonb_typeof(q.direct_devices) = 'array' then jsonb_array_length(q.direct_devices)
              else 0
            end
          ) as j
        from public.push_queue q
        where q.user_id = p_user_id
          and q.kind in ('account_notice', 'admin_warning')
        order by q.created_at desc
        limit 6
      ) x
    )
  );

  return v_result;
end;
$$;

revoke all on function public.admin_account_ban_dossier(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Arama kalıbı vakası detayı: vaka + 48 saatlik zincir + zaman çizelgesi
--    + arayan/aranan dosyaları
-- ---------------------------------------------------------------------------
create or replace function public.admin_call_pattern_auto_ban_detail(p_case_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_calls_ok boolean := public.admin_has_permission('calls.view');
  v_list jsonb;
  v_case jsonb;
  v_caller_id uuid;
  v_callee_id uuid;
  v_created timestamptz;
  v_chain jsonb;
  v_timeline jsonb;
begin
  perform public.admin_require('users.view');

  if p_case_id is null then
    raise exception 'auto_ban_case_not_found';
  end if;

  v_list := public.admin_list_call_pattern_auto_bans(null, p_case_id::text, 1, 0);
  v_case := v_list -> 'rows' -> 0;
  if v_case is null or (v_case ->> 'id') is distinct from p_case_id::text then
    raise exception 'auto_ban_case_not_found';
  end if;

  v_caller_id := (v_case ->> 'caller_id')::uuid;
  v_callee_id := (v_case ->> 'callee_id')::uuid;
  v_created := (v_case ->> 'created_at')::timestamptz;

  -- Aynı yayıncıyı bu vakadan önceki 48 saat içinde arayan diğer yeni hesaplar
  -- (vakanın kendisi dahil; her giriş bir arayan hesabı ve aramalarını taşır).
  select coalesce(jsonb_agg(x.j order by x.created_at asc, x.id), '[]'::jsonb)
    into v_chain
  from (
    select c.created_at, c.id,
      jsonb_build_object(
        'case_id', c.id,
        'is_this_case', c.id = p_case_id,
        'caller_id', c.caller_id,
        'caller_username', pcr.username,
        'caller_first_name', pcr.first_name,
        'caller_last_name', pcr.last_name,
        'caller_avatar_url', pcr.avatar_url,
        'caller_email', case when v_email_ok then ucr.email else null end,
        'caller_country_code', pcr.country_code,
        'caller_created_at', ucr.created_at,
        'caller_status', ppcr.status,
        'caller_age_minutes', c.caller_age_minutes,
        'call_count', c.call_count,
        'first_call_at', c.first_call_at,
        'last_call_at', c.last_call_at,
        'status', c.status,
        'created_at', c.created_at,
        'caller_banned', exists (
          select 1 from public.call_pattern_auto_ban_accounts a
           where a.case_id = c.id and a.role = 'caller' and a.released_at is null
        ),
        'caller_released_at', (
          select a.released_at from public.call_pattern_auto_ban_accounts a
           where a.case_id = c.id and a.role = 'caller'
           limit 1
        ),
        'callee_banned', exists (
          select 1 from public.call_pattern_auto_ban_accounts a
           where a.case_id = c.id and a.role = 'callee' and a.released_at is null
        ),
        'calls', case when v_calls_ok then (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', cc.id,
            'created_at', cc.created_at,
            'status', cc.status::text,
            'end_reason', cc.end_reason::text,
            'duration_seconds', cc.duration_seconds,
            'price_per_minute', cc.price_per_minute,
            'charged_coins', cc.charged_coins
          ) order by cc.created_at asc), '[]'::jsonb)
          from public.calls cc
          where cc.caller_id = c.caller_id
            and cc.callee_id = c.callee_id
            and cc.created_at >= coalesce(c.first_call_at, c.created_at) - interval '1 minute'
            and cc.created_at <= coalesce(c.last_call_at, c.created_at) + interval '1 second'
        ) else null end
      ) as j
    from public.call_pattern_auto_ban_cases c
    left join public.profiles pcr on pcr.id = c.caller_id
    left join auth.users ucr on ucr.id = c.caller_id
    left join public.profiles_private ppcr on ppcr.user_id = c.caller_id
    where c.callee_id = v_callee_id
      and c.created_at > v_created - interval '48 hours'
      and c.created_at <= v_created
  ) x;

  -- Vakadaki çiftin tüm arama geçmişi (en fazla son 30 arama, eskiden yeniye).
  if v_calls_ok then
    select coalesce(jsonb_agg(x.j order by x.created_at asc), '[]'::jsonb)
      into v_timeline
    from (
      select c.created_at,
        jsonb_build_object(
          'id', c.id,
          'created_at', c.created_at,
          'status', c.status::text,
          'end_reason', c.end_reason::text,
          'duration_seconds', c.duration_seconds,
          'price_per_minute', c.price_per_minute,
          'charged_coins', c.charged_coins
        ) as j
      from public.calls c
      where c.caller_id = v_caller_id
        and c.callee_id = v_callee_id
      order by c.created_at desc
      limit 30
    ) x;
  else
    v_timeline := null;
  end if;

  return jsonb_build_object(
    'case', v_case,
    'chain', v_chain,
    'timeline', v_timeline,
    'caller', public.admin_account_ban_dossier(v_caller_id),
    'callee', public.admin_account_ban_dossier(v_callee_id)
  );
end;
$$;

revoke all on function public.admin_call_pattern_auto_ban_detail(uuid) from public;
grant execute on function public.admin_call_pattern_auto_ban_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Cihaz banı hesap detayı: vaka + hesap + kullanıcı dosyası
-- ---------------------------------------------------------------------------
create or replace function public.admin_device_auto_ban_detail(
  p_case_id uuid,
  p_account_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_list jsonb;
  v_case jsonb;
  v_account jsonb;
  v_user_id uuid;
begin
  perform public.admin_require('users.view');

  if p_case_id is null or p_account_id is null then
    raise exception 'auto_ban_not_found';
  end if;

  v_list := public.admin_list_device_auto_bans(null, p_case_id::text, 1, 0);
  v_case := v_list -> 'rows' -> 0;
  if v_case is null or (v_case ->> 'id') is distinct from p_case_id::text then
    raise exception 'auto_ban_not_found';
  end if;

  select elem.value
    into v_account
    from jsonb_array_elements(coalesce(v_case -> 'accounts', '[]'::jsonb)) as elem(value)
   where elem.value ->> 'id' = p_account_id::text
   limit 1;

  if v_account is null or (v_account ->> 'user_id') is null then
    raise exception 'auto_ban_not_found';
  end if;

  v_user_id := (v_account ->> 'user_id')::uuid;

  return jsonb_build_object(
    'case', v_case - 'accounts',
    'account', v_account,
    'dossier', public.admin_account_ban_dossier(v_user_id)
  );
end;
$$;

revoke all on function public.admin_device_auto_ban_detail(uuid, uuid) from public;
grant execute on function public.admin_device_auto_ban_detail(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Ban gerekçesini kullanıcıya gönder (ban bildirimiyle aynı kanal)
-- ---------------------------------------------------------------------------
create or replace function public.admin_send_auto_ban_reason(
  p_source text,
  p_account_id uuid,
  p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_source text := lower(btrim(coalesce(p_source, '')));
  v_entity text;
  v_user_id uuid;
  v_released_at timestamptz;
  v_ban_reason text;
  v_message text := btrim(coalesce(p_message, ''));
  v_status public.account_status;
  v_notice jsonb;
  v_pushed boolean := false;
  v_push_devices integer := 0;
begin
  perform public.admin_require('users.manage');

  if p_account_id is null then
    raise exception 'auto_ban_not_found';
  end if;

  if v_source = 'call_pattern' then
    v_entity := 'call_pattern_auto_ban_accounts';
    select a.user_id, a.released_at, c.reason
      into v_user_id, v_released_at, v_ban_reason
      from public.call_pattern_auto_ban_accounts a
      join public.call_pattern_auto_ban_cases c on c.id = a.case_id
     where a.id = p_account_id;
  elsif v_source = 'device' then
    v_entity := 'device_auto_ban_accounts';
    select a.user_id, a.released_at, c.reason
      into v_user_id, v_released_at, v_ban_reason
      from public.device_auto_ban_accounts a
      join public.device_auto_ban_cases c on c.id = a.case_id
     where a.id = p_account_id;
  else
    raise exception 'invalid_auto_ban_source';
  end if;

  if v_user_id is null then
    raise exception 'auto_ban_not_found';
  end if;

  if char_length(v_message) < 3 then
    raise exception 'reason_required';
  end if;
  if char_length(v_message) > 500 then
    v_message := left(v_message, 500);
  end if;

  select pp.status into v_status
    from public.profiles_private pp
   where pp.user_id = v_user_id;

  -- Yalnızca hâlâ askıda olan ve bu ban kaydı açık olan hesaba gönderilir.
  if v_released_at is not null or v_status is distinct from 'suspended' then
    raise exception 'ban_reason_not_suspended';
  end if;

  v_notice := public.account_notify(v_user_id, 'banned', null::timestamptz, v_message);
  v_pushed := coalesce((v_notice ->> 'pushed')::boolean, false);

  select count(*)::int into v_push_devices
    from public.push_devices d
   where d.user_id = v_user_id and not d.disabled;

  perform public.admin_log(
    'auto_ban_reason_sent',
    v_entity,
    p_account_id::text,
    null,
    jsonb_build_object(
      'user_id', v_user_id,
      'source', v_source,
      'message', v_message,
      'pushed', v_pushed,
      'push_devices', v_push_devices,
      'ban_reason', v_ban_reason
    ),
    v_message
  );

  return jsonb_build_object(
    'ok', true,
    'user_id', v_user_id,
    'pushed', v_pushed,
    'push_devices', v_push_devices,
    'title', v_notice ->> 'title',
    'body', v_notice ->> 'body'
  );
end;
$$;

revoke all on function public.admin_send_auto_ban_reason(text, uuid, text) from public;
grant execute on function public.admin_send_auto_ban_reason(text, uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270608000000', 'ban_center')
on conflict (version) do nothing;

commit;
