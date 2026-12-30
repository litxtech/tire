-- Ajans komuta merkezi (2027-04-02)
-- 1) Canlı üye/ekip istatistikleri: `agency_person_stats`, `agency_person_metrics`,
--    `agency_members_live`, `agency_member_live_detail`
-- 2) Başvuru zenginleştirme: `agency_join_requests_v2` (kıdem, ödül, harcanan coin,
--    katkı tahmini, iyi/normal/kötü göstergesi)
-- 3) Lider devralma: ajans sahibi hesabını silince üyelere teklif gider; kabul
--    edenler aday olur; admin panelinden yeni lider seçilir
--    (`agency_succession_cases`, `agency_succession_offers`, tetikleyici + RPC'ler)
-- 4) Görev sistemi: `agency_tasks`, `agency_task_warnings`, `agency_task_create`,
--    `agency_task_update`, `agency_task_warn`, `agency_task_board`, `agency_my_tasks`
-- Oranlar, komisyon defteri ve cüzdan mantığına dokunulmaz; tüm yeni nesneler ek.

-- ------------------------------------------------------------------ --
-- 0) Şema eklemeleri
-- ------------------------------------------------------------------ --
alter table public.agencies add column if not exists leader_vacant_at timestamptz;

-- ------------------------------------------------------------------ --
-- 1) Kişi istatistikleri
-- ------------------------------------------------------------------ --
create or replace function public.agency_person_stats(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_calls jsonb;
  v_earn jsonb;
  v_msg bigint := 0;
  v_live jsonb;
  v_days jsonb;
  v_presence timestamptz;
  v_tenure integer := 0;
  v_minutes numeric := 0;
  v_coins numeric := 0;
  v_active_days numeric := 0;
  v_score integer := 0;
  v_grade text := 'bad';
begin
  if p_user_id is null then
    return '{}'::jsonb;
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    return '{}'::jsonb;
  end if;

  select jsonb_build_object(
    'calls_30d', count(*) filter (where c.created_at >= now() - interval '30 days'),
    'calls_all', count(*),
    'minutes_30d', coalesce((sum(c.duration_seconds) filter (where c.created_at >= now() - interval '30 days')) / 60, 0),
    'minutes_all', coalesce(sum(c.duration_seconds) / 60, 0),
    'coins_spent_30d', coalesce(sum(c.charged_coins) filter (where c.created_at >= now() - interval '30 days'), 0),
    'coins_spent_all', coalesce(sum(c.charged_coins), 0)
  )
  into v_calls
  from public.calls c
  where c.callee_id = p_user_id
    and c.status = 'ended';

  select jsonb_build_object(
    'earnings_coins_30d', coalesce(sum(e.net_coins) filter (where e.created_at >= now() - interval '30 days'), 0),
    'earnings_coins_all', coalesce(sum(e.net_coins), 0)
  )
  into v_earn
  from public.earnings_ledger e
  where e.user_id = p_user_id
    and e.status not in ('reversed', 'not_applicable');

  select count(*) into v_msg
  from public.messages m
  where m.sender_id = p_user_id
    and m.created_at >= now() - interval '30 days'
    and m.deleted_at is null;

  select jsonb_build_object(
    'lives_30d', count(*) filter (where lr.started_at >= now() - interval '30 days'),
    'live_minutes_30d', coalesce(
      (sum(extract(epoch from (coalesce(lr.ended_at, now()) - lr.started_at)))
        filter (where lr.started_at >= now() - interval '30 days')) / 60, 0
    )::bigint,
    'live_minutes_all', coalesce(
      sum(extract(epoch from (coalesce(lr.ended_at, now()) - lr.started_at))) / 60, 0
    )::bigint
  )
  into v_live
  from public.live_rooms lr
  where lr.host_id = p_user_id;

  select jsonb_build_object(
    'active_days_30d', count(*) filter (where d.day >= (now() - interval '30 days')::date),
    'active_days_all', count(*)
  )
  into v_days
  from public.user_activity_days d
  where d.user_id = p_user_id;

  select up.last_seen_at into v_presence
  from public.user_presence up
  where up.user_id = p_user_id;

  v_tenure := greatest(0, floor(extract(epoch from (now() - v_profile.created_at)) / 86400))::int;
  v_minutes := coalesce((v_calls ->> 'minutes_30d')::numeric, 0);
  v_coins := coalesce((v_calls ->> 'coins_spent_30d')::numeric, 0);
  v_active_days := coalesce((v_days ->> 'active_days_30d')::numeric, 0);

  -- Potansiyel puanı (0-100): son 30 günün üretimi + kıdem.
  -- Dakika 40, harcanan coin 30, aktif gün 20, kıdem 10 ağırlıklıdır.
  v_score := least(40, round(v_minutes / 300.0 * 40))::int
           + least(30, round(v_coins / 2500.0 * 30))::int
           + least(20, round(v_active_days / 20.0 * 20))::int
           + least(10, round(v_tenure / 60.0 * 10))::int;
  v_grade := case when v_score >= 60 then 'good' when v_score >= 25 then 'normal' else 'bad' end;

  return v_calls || v_earn || v_live || v_days || jsonb_build_object(
    'messages_30d', v_msg,
    'is_online', coalesce(v_presence > now() - interval '2 minutes', false),
    'last_seen_at', case when v_presence is null then null
      else to_char(v_presence at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'profile_created_at', to_char(v_profile.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'tenure_days', v_tenure,
    'potential_score', v_score,
    'potential_grade', v_grade,
    'contribution_coins_30d', round(v_coins * 0.20)::bigint
  );
end;
$$;

create or replace function public.agency_person_metrics(
  p_user_id uuid,
  p_metric text,
  p_from timestamptz,
  p_to timestamptz
)
returns bigint
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_value bigint := 0;
begin
  if p_user_id is null or p_metric is null or p_from is null or p_to is null then
    return 0;
  end if;

  if p_metric = 'minutes' then
    select coalesce(sum(c.duration_seconds) / 60, 0)::bigint into v_value
      from public.calls c
     where c.callee_id = p_user_id and c.status = 'ended'
       and c.created_at >= p_from and c.created_at < p_to;
  elsif p_metric = 'coins_spent' then
    select coalesce(sum(c.charged_coins), 0)::bigint into v_value
      from public.calls c
     where c.callee_id = p_user_id and c.status = 'ended'
       and c.created_at >= p_from and c.created_at < p_to;
  elsif p_metric = 'earnings' then
    select coalesce(sum(e.net_coins), 0)::bigint into v_value
      from public.earnings_ledger e
     where e.user_id = p_user_id and e.status not in ('reversed', 'not_applicable')
       and e.created_at >= p_from and e.created_at < p_to;
  elsif p_metric = 'messages' then
    select count(*)::bigint into v_value
      from public.messages m
     where m.sender_id = p_user_id and m.deleted_at is null
       and m.created_at >= p_from and m.created_at < p_to;
  elsif p_metric = 'active_days' then
    select count(distinct d.day)::bigint into v_value
      from public.user_activity_days d
     where d.user_id = p_user_id
       and d.day >= (p_from at time zone 'UTC')::date
       and d.day <= (p_to at time zone 'UTC')::date;
  elsif p_metric = 'live_minutes' then
    select coalesce(
      sum(extract(epoch from (coalesce(lr.ended_at, now()) - lr.started_at))) / 60, 0
    )::bigint into v_value
      from public.live_rooms lr
     where lr.host_id = p_user_id
       and lr.started_at >= p_from and lr.started_at < p_to;
  end if;

  return coalesce(v_value, 0);
end;
$$;

-- ------------------------------------------------------------------ --
-- 1b) Ajans üyeleri canlı listesi (ekip bandı + üyeler ekranı)
-- ------------------------------------------------------------------ --
create or replace function public.agency_members_live(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  perform public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer', 'representative']
  );

  with targets as (
    select am.user_id, 'staff'::text as kind, am.agency_role::text as role, am.status::text as status,
           coalesce(am.joined_at, am.created_at) as joined_at, 0 as prio
      from public.agency_members am
     where am.agency_id = p_agency_id and am.status in ('active', 'suspended')
    union all
    select cm.creator_user_id, 'creator', 'creator', cm.creator_status::text,
           coalesce(cm.accepted_at, cm.created_at), 1
      from public.agency_creator_memberships cm
     where cm.agency_id = p_agency_id and cm.creator_status in ('active', 'pending_acceptance', 'invited')
  ),
  picked as (
    select distinct on (t.user_id) t.user_id, t.kind, t.role, t.status, t.joined_at
      from targets t
     order by t.user_id, t.prio
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', p.id,
    'kind', k.kind,
    'role', k.role,
    'status', k.status,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'price_per_minute', p.price_per_minute,
    'joined_at', to_char(k.joined_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'is_online', coalesce((x.s ->> 'is_online')::boolean, false),
    'last_seen_at', x.s ->> 'last_seen_at',
    'minutes_30d', coalesce((x.s ->> 'minutes_30d')::bigint, 0),
    'minutes_all', coalesce((x.s ->> 'minutes_all')::bigint, 0),
    'calls_30d', coalesce((x.s ->> 'calls_30d')::bigint, 0),
    'coins_spent_30d', coalesce((x.s ->> 'coins_spent_30d')::bigint, 0),
    'earnings_coins_30d', coalesce((x.s ->> 'earnings_coins_30d')::bigint, 0),
    'messages_30d', coalesce((x.s ->> 'messages_30d')::bigint, 0),
    'active_days_30d', coalesce((x.s ->> 'active_days_30d')::bigint, 0),
    'live_minutes_30d', coalesce((x.s ->> 'live_minutes_30d')::bigint, 0),
    'tenure_days', coalesce((x.s ->> 'tenure_days')::int, 0)
  ) order by
    coalesce((x.s ->> 'is_online')::boolean, false) desc,
    coalesce((x.s ->> 'minutes_30d')::bigint, 0) desc,
    p.username), '[]'::jsonb)
  into v_rows
  from picked k
  join public.profiles p on p.id = k.user_id
  cross join lateral (select public.agency_person_stats(k.user_id) as s) x;

  return jsonb_build_object('agency_id', p_agency_id, 'rows', v_rows);
end;
$$;

create or replace function public.agency_member_live_detail(p_agency_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_kind text;
  v_role text;
  v_status text;
  v_joined timestamptz;
  v_profile jsonb;
  v_stats jsonb;
begin
  perform public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer', 'representative']
  );
  if p_user_id is null then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;

  select am.agency_role::text, am.status::text, coalesce(am.joined_at, am.created_at)
    into v_role, v_status, v_joined
    from public.agency_members am
   where am.agency_id = p_agency_id and am.user_id = p_user_id and am.status in ('active', 'suspended');
  if found then
    v_kind := 'staff';
  else
    select cm.creator_status::text, coalesce(cm.accepted_at, cm.created_at)
      into v_status, v_joined
      from public.agency_creator_memberships cm
     where cm.agency_id = p_agency_id and cm.creator_user_id = p_user_id
       and cm.creator_status in ('active', 'pending_acceptance', 'invited')
     limit 1;
    if not found then
      raise exception 'member_not_found' using errcode = 'P0002';
    end if;
    v_kind := 'creator';
    v_role := 'creator';
  end if;

  select jsonb_build_object(
    'user_id', p.id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'bio', p.bio,
    'created_at', to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'price_per_minute', p.price_per_minute,
    'identity_verified', p.identity_verified,
    'profile_theme', p.profile_theme
  )
  into v_profile
  from public.profiles p
  where p.id = p_user_id;

  v_stats := public.agency_person_stats(p_user_id);

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'profile', coalesce(v_profile, '{}'::jsonb),
    'membership', jsonb_build_object(
      'kind', v_kind,
      'role', v_role,
      'status', v_status,
      'joined_at', case when v_joined is null then null
        else to_char(v_joined at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end
    ),
    'stats', coalesce(v_stats, '{}'::jsonb)
  );
end;
$$;

-- ------------------------------------------------------------------ --
-- 2) Başvuru listesi v2: eski RPC'nin satırları + kişi istatistikleri
-- ------------------------------------------------------------------ --
create or replace function public.agency_join_requests_v2(
  p_agency_id uuid,
  p_status text default 'pending',
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_base jsonb;
  v_rows jsonb;
begin
  v_base := public.agency_join_requests(p_agency_id, p_status, p_limit, p_offset);

  select coalesce(jsonb_agg(r || x.s), '[]'::jsonb)
    into v_rows
    from jsonb_array_elements(coalesce(v_base -> 'rows', '[]'::jsonb)) as r
    cross join lateral (
      select public.agency_person_stats((r ->> 'user_id')::uuid) as s
    ) x;

  return v_base || jsonb_build_object('rows', v_rows);
end;
$$;

-- ------------------------------------------------------------------ --
-- 3) Lider devralma
-- ------------------------------------------------------------------ --
create table if not exists public.agency_succession_cases (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  former_owner_id uuid not null,
  status text not null default 'open' check (status in ('open', 'resolved', 'cancelled')),
  selected_user_id uuid,
  resolved_by uuid,
  resolved_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);

create unique index if not exists agency_succession_cases_one_open
  on public.agency_succession_cases (agency_id) where status = 'open';
create index if not exists agency_succession_cases_agency_idx
  on public.agency_succession_cases (agency_id, created_at desc);

create table if not exists public.agency_succession_offers (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.agency_succession_cases(id) on delete cascade,
  agency_id uuid not null,
  user_id uuid not null,
  role text not null default 'member',
  status text not null default 'offered'
    check (status in ('offered', 'candidate', 'declined', 'selected', 'not_selected')),
  responded_at timestamptz,
  stats jsonb,
  created_at timestamptz not null default now(),
  unique (case_id, user_id)
);

create index if not exists agency_succession_offers_user_idx
  on public.agency_succession_offers (user_id, status);

alter table public.agency_succession_cases enable row level security;
alter table public.agency_succession_offers enable row level security;
revoke all on table public.agency_succession_cases from public, anon, authenticated;
revoke all on table public.agency_succession_offers from public, anon, authenticated;
grant all on table public.agency_succession_cases to service_role;
grant all on table public.agency_succession_offers to service_role;

-- Sahip hesabını silince (kendisi ya da platform admin'i): devralma vakası aç,
-- tüm aktif ajans üyelerine ve aktif üreticilerine teklif bildirimi gönder.
create or replace function public.agency_succession_on_deletion()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_agency public.agencies;
  v_case_id uuid;
  v_target record;
begin
  if new.user_id is null then
    return new;
  end if;

  for v_agency in
    select * from public.agencies
     where owner_user_id = new.user_id and status = 'active'
  loop
    if exists (
      select 1 from public.agency_succession_cases c
       where c.agency_id = v_agency.id and c.status = 'open'
    ) then
      continue;
    end if;

    update public.agencies set leader_vacant_at = now(), updated_at = now() where id = v_agency.id;

    insert into public.agency_succession_cases (agency_id, former_owner_id)
    values (v_agency.id, new.user_id)
    returning id into v_case_id;

    for v_target in
      select t.user_id, t.role
        from (
          select am.user_id, am.agency_role::text as role
            from public.agency_members am
           where am.agency_id = v_agency.id and am.status = 'active' and am.user_id <> new.user_id
          union all
          select cm.creator_user_id, 'creator'
            from public.agency_creator_memberships cm
           where cm.agency_id = v_agency.id and cm.creator_status = 'active'
             and cm.creator_user_id <> new.user_id
        ) t
    loop
      insert into public.agency_succession_offers (case_id, agency_id, user_id, role)
      values (v_case_id, v_agency.id, v_target.user_id, v_target.role)
      on conflict (case_id, user_id) do nothing;

      perform public.agency_notify(
        v_target.user_id,
        v_agency.id,
        'leader_takeover',
        'Ajans sahibi çekildi',
        v_agency.name || ' ajansının sahibi uygulamadan çekildi. Ajansı sen almak ister misin?',
        jsonb_build_object('case_id', v_case_id, 'deep_link', 'sigo://agency/succession'),
        'succession:' || v_case_id::text || ':' || v_target.user_id::text
      );
    end loop;

    perform public.agency_audit(
      v_agency.id, 'leader_vacant', 'agency_succession_case', v_case_id::text,
      null, jsonb_build_object('former_owner_id', new.user_id), 'owner account deleted', new.user_id
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists agency_succession_after_account_deletion on public.account_deletions;
create trigger agency_succession_after_account_deletion
  after insert on public.account_deletions
  for each row execute function public.agency_succession_on_deletion();

-- Üyenin kendi devralma teklifleri/adaylıkları (portal bandı)
create or replace function public.agency_succession_me()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'case_id', c.id,
    'agency_id', c.agency_id,
    'agency_name', a.name,
    'agency_logo_url', a.logo_url,
    'agency_username', (select p.username from public.profiles p where p.id = a.agency_user_id),
    'opened_at', to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'status', c.status,
    'selected_user_id', c.selected_user_id,
    'my_offer_id', o.id,
    'my_status', o.status,
    'my_original_role', o.role,
    'can_view_candidates', exists (
      select 1 from public.agency_members am
       where am.agency_id = c.agency_id and am.user_id = v_uid and am.status = 'active'
         and am.agency_role in ('owner', 'admin', 'manager')
    ),
    'candidate_count', (
      select count(*)::int from public.agency_succession_offers x
       where x.case_id = c.id and x.status = 'candidate'
    ),
    'my_stats', case when o.id is null then null else public.agency_person_stats(v_uid) end
  ) order by c.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_succession_cases c
  join public.agencies a on a.id = c.agency_id
  left join public.agency_succession_offers o on o.case_id = c.id and o.user_id = v_uid
  where (
    c.status = 'open' and (
      o.id is not null
      or exists (
        select 1 from public.agency_members am
         where am.agency_id = c.agency_id and am.user_id = v_uid and am.status = 'active'
           and am.agency_role in ('owner', 'admin', 'manager')
      )
    )
  ) or (
    c.status = 'resolved' and c.resolved_at > now() - interval '30 days'
    and (c.selected_user_id = v_uid or o.id is not null)
  );

  return jsonb_build_object('cases', v_rows);
end;
$$;

create or replace function public.agency_succession_respond(p_case_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_case public.agency_succession_cases;
  v_offer public.agency_succession_offers;
  v_name text;
  v_target record;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_case from public.agency_succession_cases where id = p_case_id for update;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if v_case.status <> 'open' then
    raise exception 'case_closed' using errcode = '22023';
  end if;

  select * into v_offer
    from public.agency_succession_offers
   where case_id = p_case_id and user_id = v_uid
   for update;
  if not found then
    raise exception 'offer_not_found' using errcode = 'P0002';
  end if;
  if v_offer.status not in ('offered', 'candidate') then
    raise exception 'offer_closed' using errcode = '22023';
  end if;

  select coalesce(
    nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
    '@' || coalesce(p.username, 'user')
  )
  into v_name
  from public.profiles p where p.id = v_uid;

  if coalesce(p_accept, false) then
    update public.agency_succession_offers
       set status = 'candidate', responded_at = now(), stats = public.agency_person_stats(v_uid)
     where id = v_offer.id;

    for v_target in
      select am.user_id
        from public.agency_members am
       where am.agency_id = v_case.agency_id and am.status = 'active'
         and am.agency_role in ('owner', 'admin', 'manager') and am.user_id <> v_uid
    loop
      perform public.agency_notify(
        v_target.user_id,
        v_case.agency_id,
        'leader_candidate',
        'Yeni lider adayı',
        coalesce(v_name, 'Bir üye') || ' ajans liderliği için talip oldu.',
        jsonb_build_object('case_id', p_case_id, 'deep_link', 'sigo://agency/succession'),
        null
      );
    end loop;

    return jsonb_build_object('case_id', p_case_id, 'status', 'candidate');
  end if;

  update public.agency_succession_offers
     set status = 'declined', responded_at = now()
   where id = v_offer.id;
  return jsonb_build_object('case_id', p_case_id, 'status', 'declined');
end;
$$;

-- Ajans yöneticilerinin görebildiği aday listesi
create or replace function public.agency_succession_candidates(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_case public.agency_succession_cases;
  v_offers jsonb;
begin
  perform public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);

  select * into v_case
    from public.agency_succession_cases
   where agency_id = p_agency_id and status = 'open'
   limit 1;
  if not found then
    return jsonb_build_object('agency_id', p_agency_id, 'case_id', null, 'offers', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'offer_id', o.id,
    'user_id', o.user_id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'original_role', o.role,
    'status', o.status,
    'responded_at', case when o.responded_at is null then null
      else to_char(o.responded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'is_online', coalesce((x.s ->> 'is_online')::boolean, false),
    'last_seen_at', x.s ->> 'last_seen_at',
    'tenure_days', coalesce((x.s ->> 'tenure_days')::int, 0),
    'minutes_30d', coalesce((x.s ->> 'minutes_30d')::bigint, 0),
    'minutes_all', coalesce((x.s ->> 'minutes_all')::bigint, 0),
    'calls_30d', coalesce((x.s ->> 'calls_30d')::bigint, 0),
    'coins_spent_30d', coalesce((x.s ->> 'coins_spent_30d')::bigint, 0),
    'coins_spent_all', coalesce((x.s ->> 'coins_spent_all')::bigint, 0),
    'earnings_coins_30d', coalesce((x.s ->> 'earnings_coins_30d')::bigint, 0),
    'earnings_coins_all', coalesce((x.s ->> 'earnings_coins_all')::bigint, 0),
    'messages_30d', coalesce((x.s ->> 'messages_30d')::bigint, 0),
    'active_days_30d', coalesce((x.s ->> 'active_days_30d')::bigint, 0),
    'live_minutes_30d', coalesce((x.s ->> 'live_minutes_30d')::bigint, 0),
    'potential_score', coalesce((x.s ->> 'potential_score')::int, 0),
    'potential_grade', x.s ->> 'potential_grade',
    'contribution_coins_30d', coalesce((x.s ->> 'contribution_coins_30d')::bigint, 0)
  ) order by
    case o.status when 'candidate' then 0 when 'offered' then 1 else 2 end,
    coalesce((x.s ->> 'potential_score')::int, 0) desc,
    p.username), '[]'::jsonb)
  into v_offers
  from public.agency_succession_offers o
  join public.profiles p on p.id = o.user_id
  cross join lateral (select public.agency_person_stats(o.user_id) as s) x
  where o.case_id = v_case.id;

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'case_id', v_case.id,
    'opened_at', to_char(v_case.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'offers', v_offers
  );
end;
$$;

-- ---- Platform admin RPC'leri ----
create or replace function public.admin_agency_succession_cases(p_status text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_rows jsonb;
begin
  perform public.admin_require('agencies.view');

  select coalesce(jsonb_agg(jsonb_build_object(
    'case_id', c.id,
    'agency_id', c.agency_id,
    'agency_name', a.name,
    'agency_slug', a.slug,
    'agency_logo_url', a.logo_url,
    'agency_country_code', a.country_code,
    'agency_user_id', a.agency_user_id,
    'agency_status', a.status::text,
    'former_owner_id', c.former_owner_id,
    'former_owner_username', fp.username,
    'former_owner_name', nullif(btrim(coalesce(fp.first_name, '') || ' ' || coalesce(fp.last_name, '')), ''),
    'opened_at', to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'status', c.status,
    'candidate_count', (select count(*)::int from public.agency_succession_offers x where x.case_id = c.id and x.status = 'candidate'),
    'offered_count', (select count(*)::int from public.agency_succession_offers x where x.case_id = c.id and x.status = 'offered'),
    'declined_count', (select count(*)::int from public.agency_succession_offers x where x.case_id = c.id and x.status = 'declined'),
    'offer_count', (select count(*)::int from public.agency_succession_offers x where x.case_id = c.id),
    'members_count', (select count(*)::int from public.agency_members am where am.agency_id = c.agency_id and am.status = 'active'),
    'creators_count', (select count(*)::int from public.agency_creator_memberships cm where cm.agency_id = c.agency_id and cm.creator_status = 'active'),
    'selected_user_id', c.selected_user_id,
    'selected_username', sp.username,
    'selected_name', nullif(btrim(coalesce(sp.first_name, '') || ' ' || coalesce(sp.last_name, '')), ''),
    'resolved_at', case when c.resolved_at is null then null
      else to_char(c.resolved_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'resolved_by', c.resolved_by,
    'note', c.note
  ) order by case c.status when 'open' then 0 else 1 end, c.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_succession_cases c
  join public.agencies a on a.id = c.agency_id
  left join public.profiles fp on fp.id = c.former_owner_id
  left join public.profiles sp on sp.id = c.selected_user_id
  where v_status is null or c.status = v_status
  limit 100;

  return jsonb_build_object('rows', v_rows);
end;
$$;

create or replace function public.admin_agency_succession_detail(p_case_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_case jsonb;
  v_offers jsonb;
  v_members jsonb;
begin
  perform public.admin_require('agencies.view');

  select jsonb_build_object(
    'case_id', c.id,
    'agency_id', c.agency_id,
    'agency_name', a.name,
    'agency_slug', a.slug,
    'agency_logo_url', a.logo_url,
    'agency_country_code', a.country_code,
    'agency_status', a.status::text,
    'agency_created_at', to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'former_owner_id', c.former_owner_id,
    'former_owner_username', fp.username,
    'opened_at', to_char(c.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'status', c.status,
    'selected_user_id', c.selected_user_id,
    'selected_username', sp.username,
    'resolved_at', case when c.resolved_at is null then null
      else to_char(c.resolved_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'note', c.note,
    'members_count', (select count(*)::int from public.agency_members am where am.agency_id = c.agency_id and am.status = 'active'),
    'creators_count', (select count(*)::int from public.agency_creator_memberships cm where cm.agency_id = c.agency_id and cm.creator_status = 'active')
  )
  into v_case
  from public.agency_succession_cases c
  join public.agencies a on a.id = c.agency_id
  left join public.profiles fp on fp.id = c.former_owner_id
  left join public.profiles sp on sp.id = c.selected_user_id
  where c.id = p_case_id;
  if v_case is null then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'offer_id', o.id,
    'user_id', o.user_id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'original_role', o.role,
    'status', o.status,
    'responded_at', case when o.responded_at is null then null
      else to_char(o.responded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'is_online', coalesce((x.s ->> 'is_online')::boolean, false),
    'last_seen_at', x.s ->> 'last_seen_at',
    'tenure_days', coalesce((x.s ->> 'tenure_days')::int, 0),
    'minutes_30d', coalesce((x.s ->> 'minutes_30d')::bigint, 0),
    'minutes_all', coalesce((x.s ->> 'minutes_all')::bigint, 0),
    'calls_30d', coalesce((x.s ->> 'calls_30d')::bigint, 0),
    'coins_spent_30d', coalesce((x.s ->> 'coins_spent_30d')::bigint, 0),
    'coins_spent_all', coalesce((x.s ->> 'coins_spent_all')::bigint, 0),
    'earnings_coins_30d', coalesce((x.s ->> 'earnings_coins_30d')::bigint, 0),
    'earnings_coins_all', coalesce((x.s ->> 'earnings_coins_all')::bigint, 0),
    'messages_30d', coalesce((x.s ->> 'messages_30d')::bigint, 0),
    'active_days_30d', coalesce((x.s ->> 'active_days_30d')::bigint, 0),
    'live_minutes_30d', coalesce((x.s ->> 'live_minutes_30d')::bigint, 0),
    'potential_score', coalesce((x.s ->> 'potential_score')::int, 0),
    'potential_grade', x.s ->> 'potential_grade',
    'contribution_coins_30d', coalesce((x.s ->> 'contribution_coins_30d')::bigint, 0)
  ) order by
    case o.status when 'candidate' then 0 when 'offered' then 1 when 'selected' then 2 else 3 end,
    coalesce((x.s ->> 'potential_score')::int, 0) desc,
    p.username), '[]'::jsonb)
  into v_offers
  from public.agency_succession_offers o
  join public.profiles p on p.id = o.user_id
  cross join lateral (select public.agency_person_stats(o.user_id) as s) x
  where o.case_id = p_case_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', am.user_id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', p.avatar_url,
    'role', am.agency_role::text,
    'status', am.status::text,
    'is_online', coalesce(up.last_seen_at > now() - interval '2 minutes', false)
  ) order by p.username), '[]'::jsonb)
  into v_members
  from public.agency_members am
  join public.profiles p on p.id = am.user_id
  left join public.user_presence up on up.user_id = am.user_id
  where am.agency_id = (v_case ->> 'agency_id')::uuid and am.status <> 'removed';

  return jsonb_build_object('case', v_case, 'offers', v_offers, 'members', v_members);
end;
$$;

create or replace function public.admin_agency_succession_pick(
  p_case_id uuid,
  p_user_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_case public.agency_succession_cases;
  v_agency public.agencies;
  v_offer public.agency_succession_offers;
  v_username text;
  v_name text;
  v_target record;
begin
  perform public.admin_require('agencies.manage');
  if p_user_id is null then
    raise exception 'user_required' using errcode = '22023';
  end if;

  select * into v_case from public.agency_succession_cases where id = p_case_id for update;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if v_case.status <> 'open' then
    raise exception 'case_closed' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_case.agency_id for update;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select * into v_offer
    from public.agency_succession_offers
   where case_id = p_case_id and user_id = p_user_id
   for update;
  if not found then
    raise exception 'offer_not_found' using errcode = 'P0002';
  end if;
  if v_offer.status not in ('candidate', 'offered') then
    raise exception 'offer_closed' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  update public.agencies
     set owner_user_id = p_user_id, leader_vacant_at = null, updated_at = now()
   where id = v_agency.id;

  update public.agency_members
     set status = 'removed', updated_at = now()
   where agency_id = v_agency.id and user_id = v_case.former_owner_id and status <> 'removed';

  update public.agency_members
     set agency_role = 'admin', updated_at = now()
   where agency_id = v_agency.id and user_id <> p_user_id
     and agency_role = 'owner' and status = 'active';

  if exists (select 1 from public.agency_members where agency_id = v_agency.id and user_id = p_user_id) then
    update public.agency_members
       set agency_role = 'owner', status = 'active',
           joined_at = coalesce(joined_at, now()), updated_at = now()
     where agency_id = v_agency.id and user_id = p_user_id;
  else
    insert into public.agency_members (agency_id, user_id, agency_role, status, joined_at)
    values (v_agency.id, p_user_id, 'owner', 'active', now());
  end if;

  update public.agency_succession_cases
     set status = 'resolved',
         selected_user_id = p_user_id,
         resolved_by = v_uid,
         resolved_at = now(),
         note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_case_id;

  update public.agency_succession_offers
     set status = 'not_selected',
         responded_at = coalesce(responded_at, now())
   where case_id = p_case_id and user_id <> p_user_id and status in ('offered', 'candidate');

  update public.agency_succession_offers
     set status = 'selected', responded_at = coalesce(responded_at, now())
   where case_id = p_case_id and user_id = p_user_id;

  select p.username,
         coalesce(nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''), '@' || coalesce(p.username, 'user'))
    into v_username, v_name
    from public.profiles p where p.id = p_user_id;

  perform public.agency_notify(
    p_user_id, v_agency.id, 'leader_selected', 'Ajans lideri oldun',
    v_agency.name || ' ajansının yeni lideri olarak seçildin. Ajans panelinden ekibini ve görevleri yönetebilirsin.',
    jsonb_build_object('case_id', p_case_id, 'deep_link', 'sigo://agency/dashboard'),
    'succession_selected:' || p_case_id::text
  );

  for v_target in
    select o.user_id from public.agency_succession_offers o
     where o.case_id = p_case_id and o.user_id <> p_user_id and o.status = 'not_selected'
  loop
    perform public.agency_notify(
      v_target.user_id, v_agency.id, 'leader_resolved', 'Ajans liderliği belirlendi',
      v_agency.name || ' ajansının yeni lideri ' || v_name || ' (@' || coalesce(v_username, '') || ') olarak seçildi.',
      jsonb_build_object('case_id', p_case_id, 'deep_link', 'sigo://agency/dashboard'),
      'succession_resolved:' || p_case_id::text || ':' || v_target.user_id::text
    );
  end loop;

  perform public.agency_audit(
    v_agency.id, 'leader_selected', 'agency', v_agency.id::text,
    jsonb_build_object('owner_user_id', v_case.former_owner_id),
    jsonb_build_object('owner_user_id', p_user_id, 'case_id', p_case_id),
    nullif(btrim(coalesce(p_note, '')), ''), v_uid
  );

  return jsonb_build_object(
    'case_id', p_case_id,
    'agency_id', v_agency.id,
    'owner_user_id', p_user_id,
    'username', v_username
  );
end;
$$;

-- ------------------------------------------------------------------ --
-- 4) Görev sistemi
-- ------------------------------------------------------------------ --
create table if not exists public.agency_tasks (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  title text not null,
  description text,
  metric text not null check (metric in ('minutes', 'messages', 'coins_spent', 'earnings', 'active_days', 'live_minutes')),
  target_value bigint not null check (target_value > 0),
  period text not null default 'weekly' check (period in ('daily', 'weekly', 'monthly', 'custom')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  assignee_user_id uuid,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agency_tasks_agency_idx on public.agency_tasks (agency_id, status, created_at desc);

create table if not exists public.agency_task_warnings (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.agency_tasks(id) on delete cascade,
  agency_id uuid not null,
  user_id uuid not null,
  value bigint,
  target_value bigint,
  sent_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists agency_task_warnings_task_user_idx
  on public.agency_task_warnings (task_id, user_id, created_at desc);

alter table public.agency_tasks enable row level security;
alter table public.agency_task_warnings enable row level security;
revoke all on table public.agency_tasks from public, anon, authenticated;
revoke all on table public.agency_task_warnings from public, anon, authenticated;
grant all on table public.agency_tasks to service_role;
grant all on table public.agency_task_warnings to service_role;

create or replace function public.agency_task_progress(p_task_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_task public.agency_tasks;
  v_from timestamptz;
  v_end timestamptz;
  v_to timestamptz;
  v_rows jsonb;
  v_ended boolean;
begin
  select * into v_task from public.agency_tasks where id = p_task_id;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;

  if v_task.period = 'daily' then
    v_from := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
    v_end := v_from + interval '1 day';
  elsif v_task.period = 'weekly' then
    v_from := date_trunc('week', now() at time zone 'UTC') at time zone 'UTC';
    v_end := v_from + interval '7 days';
  elsif v_task.period = 'monthly' then
    v_from := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
    v_end := v_from + interval '1 month';
  else
    v_from := least(v_task.starts_at, now());
    v_end := coalesce(v_task.ends_at, v_task.starts_at + interval '30 days');
  end if;

  v_to := least(now(), v_end);
  if v_to < v_from then
    v_to := v_from;
  end if;
  v_ended := now() >= v_end;

  with targets as (
    select k.user_id, k.kind, k.role
      from (
        select distinct on (t.user_id) t.user_id, t.kind, t.role, t.prio
          from (
            select am.user_id, 'staff'::text as kind, am.agency_role::text as role, 0 as prio
              from public.agency_members am
             where am.agency_id = v_task.agency_id and am.status = 'active'
            union all
            select cm.creator_user_id, 'creator', 'creator', 1
              from public.agency_creator_memberships cm
             where cm.agency_id = v_task.agency_id and cm.creator_status = 'active'
          ) t
         order by t.user_id, t.prio
      ) k
     where v_task.assignee_user_id is null or k.user_id = v_task.assignee_user_id
  ),
  scored as (
    select tg.user_id, tg.kind, tg.role,
           public.agency_person_metrics(tg.user_id, v_task.metric, v_from, v_to) as value
      from targets tg
  ),
  evaluated as (
    select s.*,
           case
             when s.value >= v_task.target_value then 'done'
             when v_ended then 'failed'
             when s.value >= (v_task.target_value
                  * (extract(epoch from (v_to - v_from)) / greatest(1, extract(epoch from (v_end - v_from))))) * 0.8
               then 'on_track'
             else 'at_risk'
           end as state
      from scored s
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', e.user_id,
    'kind', e.kind,
    'role', e.role,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'value', e.value,
    'target_value', v_task.target_value,
    'percent', least(100, round(e.value::numeric / v_task.target_value * 100))::int,
    'state', e.state,
    'last_warned_at', (
      select to_char(max(w.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        from public.agency_task_warnings w
       where w.task_id = v_task.id and w.user_id = e.user_id
    )
  ) order by
    case e.state when 'at_risk' then 0 when 'failed' then 1 when 'on_track' then 2 else 3 end,
    p.username), '[]'::jsonb)
  into v_rows
  from evaluated e
  join public.profiles p on p.id = e.user_id;

  return jsonb_build_object(
    'window_from', to_char(v_from at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'window_to', to_char(v_to at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'window_end', to_char(v_end at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'window_ended', v_ended,
    'rows', v_rows
  );
end;
$$;

create or replace function public.agency_task_board(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_tasks jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer', 'representative']
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id,
    'title', t.title,
    'description', t.description,
    'metric', t.metric,
    'target_value', t.target_value,
    'period', t.period,
    'starts_at', to_char(t.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'ends_at', case when t.ends_at is null then null
      else to_char(t.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'assignee_user_id', t.assignee_user_id,
    'status', t.status,
    'created_at', to_char(t.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'window_from', x.pr ->> 'window_from',
    'window_to', x.pr ->> 'window_to',
    'window_end', x.pr ->> 'window_end',
    'window_ended', coalesce((x.pr ->> 'window_ended')::boolean, false),
    'assigned', c.assigned,
    'done_count', c.done_count,
    'on_track_count', c.on_track_count,
    'at_risk_count', c.at_risk_count,
    'failed_count', c.failed_count,
    'compliance_percent', case when c.assigned = 0 then 0
      else round(c.done_count::numeric / c.assigned * 100)::int end,
    'rows', coalesce(x.pr -> 'rows', '[]'::jsonb)
  ) order by t.created_at desc), '[]'::jsonb)
  into v_tasks
  from public.agency_tasks t
  cross join lateral (select public.agency_task_progress(t.id) as pr) x
  cross join lateral (
    select
      jsonb_array_length(coalesce(x.pr -> 'rows', '[]'::jsonb))::int as assigned,
      (select count(*)::int from jsonb_array_elements(coalesce(x.pr -> 'rows', '[]'::jsonb)) e where e ->> 'state' = 'done') as done_count,
      (select count(*)::int from jsonb_array_elements(coalesce(x.pr -> 'rows', '[]'::jsonb)) e where e ->> 'state' = 'on_track') as on_track_count,
      (select count(*)::int from jsonb_array_elements(coalesce(x.pr -> 'rows', '[]'::jsonb)) e where e ->> 'state' = 'at_risk') as at_risk_count,
      (select count(*)::int from jsonb_array_elements(coalesce(x.pr -> 'rows', '[]'::jsonb)) e where e ->> 'state' = 'failed') as failed_count
  ) c
  where t.agency_id = p_agency_id and t.status = 'active';

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'can_manage', v_member.agency_role::text in ('owner', 'admin', 'manager'),
    'tasks', v_tasks
  );
end;
$$;

create or replace function public.agency_task_create(p_agency_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text;
  v_description text;
  v_metric text;
  v_period text;
  v_target bigint;
  v_assignee uuid;
  v_starts timestamptz;
  v_ends timestamptz;
  v_task public.agency_tasks;
  v_target_row record;
begin
  perform public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);

  v_title := btrim(coalesce(p_data ->> 'title', ''));
  v_description := nullif(btrim(coalesce(p_data ->> 'description', '')), '');
  v_metric := coalesce(p_data ->> 'metric', '');
  v_period := coalesce(p_data ->> 'period', 'weekly');

  if char_length(v_title) < 2 or char_length(v_title) > 120 then
    raise exception 'task_title_invalid' using errcode = '22023';
  end if;
  if char_length(coalesce(v_description, '')) > 500 then
    raise exception 'task_description_invalid' using errcode = '22023';
  end if;
  if v_metric not in ('minutes', 'messages', 'coins_spent', 'earnings', 'active_days', 'live_minutes') then
    raise exception 'task_metric_invalid' using errcode = '22023';
  end if;
  if v_period not in ('daily', 'weekly', 'monthly', 'custom') then
    raise exception 'task_period_invalid' using errcode = '22023';
  end if;
  begin
    v_target := (p_data ->> 'target_value')::bigint;
  exception when others then
    raise exception 'task_target_invalid' using errcode = '22023';
  end;
  if v_target is null or v_target < 1 or v_target > 100000000 then
    raise exception 'task_target_invalid' using errcode = '22023';
  end if;

  v_assignee := nullif(btrim(coalesce(p_data ->> 'assignee_user_id', '')), '')::uuid;
  if v_assignee is not null and not (
    exists (select 1 from public.agency_members am where am.agency_id = p_agency_id and am.user_id = v_assignee and am.status = 'active')
    or exists (select 1 from public.agency_creator_memberships cm where cm.agency_id = p_agency_id and cm.creator_user_id = v_assignee and cm.creator_status = 'active')
  ) then
    raise exception 'task_assignee_invalid' using errcode = '22023';
  end if;

  begin
    v_starts := coalesce(nullif(btrim(coalesce(p_data ->> 'starts_at', '')), '')::timestamptz, now());
  exception when others then
    raise exception 'task_window_invalid' using errcode = '22023';
  end;

  if v_period = 'custom' then
    begin
      v_ends := nullif(btrim(coalesce(p_data ->> 'ends_at', '')), '')::timestamptz;
    exception when others then
      raise exception 'task_window_invalid' using errcode = '22023';
    end;
    if v_ends is null or v_ends <= greatest(now(), v_starts) then
      raise exception 'task_window_invalid' using errcode = '22023';
    end if;
  end if;

  if (
    select count(*) from public.agency_tasks where agency_id = p_agency_id and status = 'active'
  ) >= 50 then
    raise exception 'task_limit_reached' using errcode = '22023';
  end if;

  insert into public.agency_tasks (
    agency_id, title, description, metric, target_value, period, starts_at, ends_at, assignee_user_id, created_by
  )
  values (
    p_agency_id, v_title, v_description, v_metric, v_target, v_period, v_starts, v_ends, v_assignee, v_uid
  )
  returning * into v_task;

  for v_target_row in
    select t.user_id
      from (
        select am.user_id
          from public.agency_members am
         where am.agency_id = p_agency_id and am.status = 'active'
        union
        select cm.creator_user_id
          from public.agency_creator_memberships cm
         where cm.agency_id = p_agency_id and cm.creator_status = 'active'
      ) t
     where v_assignee is null or t.user_id = v_assignee
  loop
    perform public.agency_notify(
      v_target_row.user_id, p_agency_id, 'task_new', 'Yeni görev',
      'Yeni ajans görevi: ' || v_task.title || ' — hedef ' || v_task.target_value || '.',
      jsonb_build_object('task_id', v_task.id, 'deep_link', 'sigo://agency/tasks'),
      'task_new:' || v_task.id::text || ':' || v_target_row.user_id::text
    );
  end loop;

  perform public.agency_audit(p_agency_id, 'task_create', 'agency_task', v_task.id::text, null, to_jsonb(v_task), null, v_uid);

  return jsonb_build_object(
    'id', v_task.id,
    'title', v_task.title,
    'metric', v_task.metric,
    'target_value', v_task.target_value,
    'period', v_task.period
  );
end;
$$;

create or replace function public.agency_task_update(p_task_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_task public.agency_tasks;
begin
  select * into v_task from public.agency_tasks where id = p_task_id for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  perform public.agency_require_member(v_task.agency_id, array['owner', 'admin', 'manager']);

  if p_action = 'archive' then
    update public.agency_tasks set status = 'archived', updated_at = now() where id = p_task_id;
  elsif p_action = 'reopen' then
    update public.agency_tasks set status = 'active', updated_at = now() where id = p_task_id;
  elsif p_action = 'delete' then
    delete from public.agency_tasks where id = p_task_id;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  perform public.agency_audit(
    v_task.agency_id, 'task_' || p_action, 'agency_task', p_task_id::text,
    null, null, null, (select auth.uid())
  );
  return jsonb_build_object('id', p_task_id, 'action', p_action);
end;
$$;

create or replace function public.agency_task_warn(p_task_id uuid, p_user_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_task public.agency_tasks;
  v_progress jsonb;
  v_row jsonb;
  v_sent integer := 0;
  v_skipped integer := 0;
  v_bucket bigint;
begin
  select * into v_task from public.agency_tasks where id = p_task_id;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  perform public.agency_require_member(v_task.agency_id, array['owner', 'admin', 'manager']);
  if v_task.status <> 'active' then
    raise exception 'task_not_active' using errcode = '22023';
  end if;

  v_progress := public.agency_task_progress(p_task_id);
  v_bucket := floor(extract(epoch from now()) / 21600)::bigint;

  for v_row in
    select value from jsonb_array_elements(coalesce(v_progress -> 'rows', '[]'::jsonb))
  loop
    if v_row ->> 'state' = 'done' then
      continue;
    end if;
    if p_user_id is not null and (v_row ->> 'user_id')::uuid <> p_user_id then
      continue;
    end if;
    if exists (
      select 1 from public.agency_task_warnings w
       where w.task_id = p_task_id and w.user_id = (v_row ->> 'user_id')::uuid
         and w.created_at > now() - interval '6 hours'
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    insert into public.agency_task_warnings (task_id, agency_id, user_id, value, target_value, sent_by)
    values (
      p_task_id, v_task.agency_id, (v_row ->> 'user_id')::uuid,
      coalesce((v_row ->> 'value')::bigint, 0), v_task.target_value, v_uid
    );

    perform public.agency_notify(
      (v_row ->> 'user_id')::uuid,
      v_task.agency_id,
      'task_warning',
      'Görev uyarısı',
      '"' || v_task.title || '" görevini yerine getirmen gerekiyor. Hedef: ' || v_task.target_value
        || ', mevcut: ' || coalesce(v_row ->> 'value', '0') || '.',
      jsonb_build_object('task_id', p_task_id, 'deep_link', 'sigo://agency/tasks'),
      'task_warn:' || p_task_id::text || ':' || (v_row ->> 'user_id') || ':' || v_bucket::text
    );
    v_sent := v_sent + 1;
  end loop;

  perform public.agency_audit(
    v_task.agency_id, 'task_warn', 'agency_task', p_task_id::text,
    null, jsonb_build_object('sent', v_sent, 'skipped', v_skipped), null, v_uid
  );

  return jsonb_build_object(
    'sent', v_sent,
    'skipped', v_skipped,
    'total', jsonb_array_length(coalesce(v_progress -> 'rows', '[]'::jsonb))
  );
end;
$$;

create or replace function public.agency_my_tasks()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'task_id', t.id,
    'agency_id', t.agency_id,
    'agency_name', a.name,
    'title', t.title,
    'description', t.description,
    'metric', t.metric,
    'target_value', t.target_value,
    'period', t.period,
    'ends_at', case when t.ends_at is null then null
      else to_char(t.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end,
    'window_end', x.pr ->> 'window_end',
    'window_ended', coalesce((x.pr ->> 'window_ended')::boolean, false),
    'my_value', coalesce((m.mine ->> 'value')::bigint, 0),
    'percent', coalesce((m.mine ->> 'percent')::int, 0),
    'state', coalesce(m.mine ->> 'state', 'at_risk'),
    'last_warned_at', m.mine ->> 'last_warned_at',
    'can_manage', exists (
      select 1 from public.agency_members am
       where am.agency_id = t.agency_id and am.user_id = v_uid and am.status = 'active'
         and am.agency_role in ('owner', 'admin', 'manager')
    )
  ) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from public.agency_tasks t
  join public.agencies a on a.id = t.agency_id
  cross join lateral (select public.agency_task_progress(t.id) as pr) x
  cross join lateral (
    select e as mine
      from jsonb_array_elements(coalesce(x.pr -> 'rows', '[]'::jsonb)) e
     where (e ->> 'user_id')::uuid = v_uid
     limit 1
  ) m
  where t.status = 'active'
    and (
      exists (
        select 1 from public.agency_members am
         where am.agency_id = t.agency_id and am.user_id = v_uid and am.status = 'active'
      )
      or exists (
        select 1 from public.agency_creator_memberships cm
         where cm.agency_id = t.agency_id and cm.creator_user_id = v_uid and cm.creator_status = 'active'
      )
    );

  return jsonb_build_object('rows', v_rows);
end;
$$;

-- ------------------------------------------------------------------ --
-- 5) Yetkiler
-- ------------------------------------------------------------------ --
revoke all on function public.agency_person_stats(uuid) from public, anon, authenticated;
revoke all on function public.agency_person_metrics(uuid, text, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.agency_task_progress(uuid) from public, anon, authenticated;
revoke all on function public.agency_succession_on_deletion() from public, anon, authenticated;

grant execute on function public.agency_person_stats(uuid) to service_role;
grant execute on function public.agency_person_metrics(uuid, text, timestamptz, timestamptz) to service_role;
grant execute on function public.agency_task_progress(uuid) to service_role;

revoke all on function public.agency_members_live(uuid) from public, anon;
grant execute on function public.agency_members_live(uuid) to authenticated;

revoke all on function public.agency_member_live_detail(uuid, uuid) from public, anon;
grant execute on function public.agency_member_live_detail(uuid, uuid) to authenticated;

revoke all on function public.agency_join_requests_v2(uuid, text, integer, integer) from public, anon;
grant execute on function public.agency_join_requests_v2(uuid, text, integer, integer) to authenticated;

revoke all on function public.agency_succession_me() from public, anon;
grant execute on function public.agency_succession_me() to authenticated;

revoke all on function public.agency_succession_respond(uuid, boolean) from public, anon;
grant execute on function public.agency_succession_respond(uuid, boolean) to authenticated;

revoke all on function public.agency_succession_candidates(uuid) from public, anon;
grant execute on function public.agency_succession_candidates(uuid) to authenticated;

revoke all on function public.admin_agency_succession_cases(text) from public, anon;
grant execute on function public.admin_agency_succession_cases(text) to authenticated;

revoke all on function public.admin_agency_succession_detail(uuid) from public, anon;
grant execute on function public.admin_agency_succession_detail(uuid) to authenticated;

revoke all on function public.admin_agency_succession_pick(uuid, uuid, text) from public, anon;
grant execute on function public.admin_agency_succession_pick(uuid, uuid, text) to authenticated;

revoke all on function public.agency_task_board(uuid) from public, anon;
grant execute on function public.agency_task_board(uuid) to authenticated;

revoke all on function public.agency_task_create(uuid, jsonb) from public, anon;
grant execute on function public.agency_task_create(uuid, jsonb) to authenticated;

revoke all on function public.agency_task_update(uuid, text) from public, anon;
grant execute on function public.agency_task_update(uuid, text) to authenticated;

revoke all on function public.agency_task_warn(uuid, uuid) from public, anon;
grant execute on function public.agency_task_warn(uuid, uuid) to authenticated;

revoke all on function public.agency_my_tasks() from public, anon;
grant execute on function public.agency_my_tasks() to authenticated;
