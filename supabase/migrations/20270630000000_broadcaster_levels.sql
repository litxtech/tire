begin;

-- ---------------------------------------------------------------------------
-- Kadın yayıncılar için arama tabanlı seviye sistemi.
--
-- Eski seviye (avatar_levels) coin satın alımına dayanıyordu; kadın
-- yayıncılarda bu seviye artık gösterilmez. Yeni seviye yalnızca yayıncının
-- yanıtladığı geçerli görüşmelerin toplam dakikası ve aktif olduğu gün
-- sayısından hesaplanır. Eşikler iki koşulun birlikte sağlanmasıyla açılır.
-- ---------------------------------------------------------------------------

create table public.broadcaster_levels (
  code text primary key check (code ~ '^[a-z0-9_]{3,32}$'),
  name jsonb not null check (jsonb_typeof(name) = 'object'),
  min_call_minutes integer not null check (min_call_minutes >= 0),
  min_active_days integer not null check (min_active_days >= 0),
  sort_order smallint not null default 100 check (sort_order between 1 and 1000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint broadcaster_levels_threshold_uidx unique (min_call_minutes, min_active_days),
  constraint broadcaster_levels_nonzero check (min_call_minutes > 0 or min_active_days > 0)
);

create trigger broadcaster_levels_set_updated_at
before update on public.broadcaster_levels
for each row execute function public.set_updated_at();

insert into public.broadcaster_levels
  (code, name, min_call_minutes, min_active_days, sort_order)
values
  ('first_light', '{"tr":"İlk Işık","en":"First Light"}',       30,     1,   10),
  ('rising',      '{"tr":"Parlayan","en":"Rising"}',            180,    5,   20),
  ('starlight',   '{"tr":"Yıldız Işığı","en":"Starlight"}',     600,    12,  30),
  ('radiant',     '{"tr":"Işıltı","en":"Radiant"}',             1800,   25,  40),
  ('elite',       '{"tr":"Zirve","en":"Elite"}',                4500,   45,  50),
  ('legend',      '{"tr":"Efsane","en":"Legend"}',              12000,  80,  60),
  ('icon',        '{"tr":"Sigo İkonu","en":"Sigo Icon"}',       30000,  140, 70)
on conflict do nothing;

alter table public.broadcaster_levels enable row level security;
revoke all on public.broadcaster_levels from public, anon, authenticated;
grant select on public.broadcaster_levels to authenticated;

create policy broadcaster_levels_select_authenticated
  on public.broadcaster_levels for select to authenticated
  using (true);

-- Kadın yayıncı: keşfet cinsiyet sınıflandırması female (female/trans_woman).
-- Yayıncı istatistiği: callee olarak yanıtlanmış ve süresi > 0 olan görüşmeler.
-- Süre billed_seconds ile duration_seconds'ın büyüğüdür; aktif gün, İstanbul
-- saat dilimine göre geçerli görüşme yapılan farklı gün sayısıdır.
create or replace function public.get_broadcaster_level(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_broadcaster boolean := false;
  v_seconds bigint := 0;
  v_minutes bigint := 0;
  v_days integer := 0;
  v_level public.broadcaster_levels;
  v_next public.broadcaster_levels;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(public.discovery_gender(p.gender) = 'female', false)
    into v_is_broadcaster
  from public.profiles p
  where p.id = p_user_id;

  if not found then
    raise exception 'user_not_found';
  end if;

  select
    coalesce(sum(greatest(coalesce(c.duration_seconds, 0), coalesce(c.billed_seconds, 0))), 0),
    count(distinct (c.answered_at at time zone 'Europe/Istanbul')::date)
  into v_seconds, v_days
  from public.calls c
  where c.callee_id = p_user_id
    and c.answered_at is not null
    and greatest(coalesce(c.duration_seconds, 0), coalesce(c.billed_seconds, 0)) > 0;

  v_minutes := floor(coalesce(v_seconds, 0)::numeric / 60)::bigint;
  v_days := coalesce(v_days, 0);

  select lv.* into v_level
  from public.broadcaster_levels lv
  where lv.is_active
    and v_minutes >= lv.min_call_minutes
    and v_days >= lv.min_active_days
  order by lv.sort_order desc, lv.min_call_minutes desc
  limit 1;

  select lv.* into v_next
  from public.broadcaster_levels lv
  where lv.is_active
    and (v_level.code is null or lv.sort_order > v_level.sort_order)
  order by lv.sort_order asc
  limit 1;

  return jsonb_build_object(
    'is_broadcaster', v_is_broadcaster,
    'total_minutes', v_minutes,
    'active_days', v_days,
    'level', case when v_level.code is null then null else jsonb_build_object(
      'code', v_level.code,
      'name', v_level.name,
      'min_call_minutes', v_level.min_call_minutes,
      'min_active_days', v_level.min_active_days,
      'sort_order', v_level.sort_order
    ) end,
    'next_level', case when v_next.code is null then null else jsonb_build_object(
      'code', v_next.code,
      'name', v_next.name,
      'min_call_minutes', v_next.min_call_minutes,
      'min_active_days', v_next.min_active_days,
      'sort_order', v_next.sort_order
    ) end,
    'is_max_level', v_level.code is not null and v_next.code is null
  );
end;
$$;

revoke all on function public.get_broadcaster_level(uuid) from public;
grant execute on function public.get_broadcaster_level(uuid) to authenticated;

-- Kart listeleri için toplu çözüm: aynı karede istenen kimlikler tek RPC'de
-- döner. Dönen değer her kullanıcı için get_broadcaster_level çıktısı +
-- user_id alanı içeren bir JSON dizisidir.
create or replace function public.get_broadcaster_levels(p_user_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_result jsonb := '[]'::jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if coalesce(array_length(p_user_ids, 1), 0) > 200 then
    raise exception 'too_many_ids';
  end if;

  for v_id in
    select distinct t.id
    from unnest(coalesce(p_user_ids, '{}'::uuid[])) as t(id)
    where t.id is not null
  loop
    if exists (select 1 from public.profiles p where p.id = v_id) then
      v_result := v_result || jsonb_build_array(
        public.get_broadcaster_level(v_id) || jsonb_build_object('user_id', v_id)
      );
    end if;
  end loop;

  return v_result;
end;
$$;

revoke all on function public.get_broadcaster_levels(uuid[]) from public;
grant execute on function public.get_broadcaster_levels(uuid[]) to authenticated;

-- Yönetim: eşik dağılımı ve yayıncı sayıları.
create or replace function public.admin_broadcaster_level_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.admin_require('frames.view');

  with broadcaster_stats as (
    select
      p.id as user_id,
      floor(
        coalesce(
          sum(greatest(coalesce(c.duration_seconds, 0), coalesce(c.billed_seconds, 0))),
          0
        )::numeric / 60
      )::bigint as total_minutes,
      count(distinct (c.answered_at at time zone 'Europe/Istanbul')::date)::integer as active_days
    from public.profiles p
    left join public.calls c
      on c.callee_id = p.id
      and c.answered_at is not null
      and greatest(coalesce(c.duration_seconds, 0), coalesce(c.billed_seconds, 0)) > 0
    where public.discovery_gender(p.gender) = 'female'
    group by p.id
  ),
  ranked as (
    select
      bs.user_id,
      bs.total_minutes,
      bs.active_days,
      (
        select lv.code
        from public.broadcaster_levels lv
        where lv.is_active
          and bs.total_minutes >= lv.min_call_minutes
          and bs.active_days >= lv.min_active_days
        order by lv.sort_order desc, lv.min_call_minutes desc
        limit 1
      ) as level_code
    from broadcaster_stats bs
  )
  select jsonb_build_object(
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', lv.code,
        'name', lv.name,
        'min_call_minutes', lv.min_call_minutes,
        'min_active_days', lv.min_active_days,
        'sort_order', lv.sort_order,
        'is_active', lv.is_active,
        'reached_count', (
          select count(*) from ranked r
          where r.total_minutes >= lv.min_call_minutes
            and r.active_days >= lv.min_active_days
        ),
        'current_count', (
          select count(*) from ranked r where r.level_code = lv.code
        )
      ) order by lv.sort_order)
      from public.broadcaster_levels lv
    ), '[]'::jsonb),
    'broadcaster_count', (select count(*) from broadcaster_stats),
    'leveled_count', (select count(*) from ranked where level_code is not null),
    'total_minutes', coalesce((select sum(total_minutes) from broadcaster_stats), 0),
    'total_active_days', coalesce((select sum(active_days) from broadcaster_stats), 0)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_broadcaster_level_overview() from public;
grant execute on function public.admin_broadcaster_level_overview() to authenticated;

create or replace function public.admin_upsert_broadcaster_level(
  p_code text,
  p_name jsonb,
  p_min_call_minutes integer,
  p_min_active_days integer,
  p_sort_order smallint default null,
  p_is_active boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_row public.broadcaster_levels;
  v_before jsonb;
  v_sort smallint;
begin
  perform public.admin_require('frames.manage');

  if v_code !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'invalid_level_code';
  end if;
  if p_name is null or jsonb_typeof(p_name) <> 'object'
     or char_length(coalesce(p_name ->> 'en', '')) < 1 then
    raise exception 'invalid_level_name';
  end if;
  if p_min_call_minutes is null or p_min_call_minutes < 0
     or p_min_active_days is null or p_min_active_days < 0
     or (p_min_call_minutes = 0 and p_min_active_days = 0) then
    raise exception 'invalid_level_threshold';
  end if;
  if exists (
    select 1 from public.broadcaster_levels
    where min_call_minutes = p_min_call_minutes
      and min_active_days = p_min_active_days
      and code <> v_code
  ) then
    raise exception 'level_threshold_exists';
  end if;

  select to_jsonb(l) into v_before from public.broadcaster_levels l where l.code = v_code;

  if v_before is null then
    v_sort := coalesce(
      p_sort_order,
      (select least(1000, coalesce(max(sort_order), 0) + 10)::smallint from public.broadcaster_levels)
    );
    insert into public.broadcaster_levels
      (code, name, min_call_minutes, min_active_days, sort_order, is_active)
    values
      (v_code, p_name, p_min_call_minutes, p_min_active_days, v_sort, coalesce(p_is_active, true))
    returning * into v_row;
  else
    update public.broadcaster_levels
    set
      name = p_name,
      min_call_minutes = p_min_call_minutes,
      min_active_days = p_min_active_days,
      sort_order = coalesce(
        p_sort_order,
        (select sort_order from public.broadcaster_levels where code = v_code)
      ),
      is_active = coalesce(p_is_active, true)
    where code = v_code
    returning * into v_row;
  end if;

  perform public.admin_log(
    'broadcaster_level_upserted', 'broadcaster_levels', v_code,
    v_before, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
  );

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_upsert_broadcaster_level(text, jsonb, integer, integer, smallint, boolean, text) from public;
grant execute on function public.admin_upsert_broadcaster_level(text, jsonb, integer, integer, smallint, boolean, text) to authenticated;

commit;
