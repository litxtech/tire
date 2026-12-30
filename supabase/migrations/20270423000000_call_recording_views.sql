begin;

-- ---------------------------------------------------------------------------
-- Görüşme kaydı takip görünümü: "Takipte olanlar" listesi ve yeni kayıt
-- uyarısı.
--
--   * call_recording_views: her yöneticinin hangi kullanıcının görüşmelerini
--     en son ne zaman açıp incelediğini tutar (yönetici + hedef kullanıcı).
--     Kullanıcının görüşme listesi ekranı açıldığında
--     admin_mark_call_recordings_seen ile güncellenir; bu andan sonra hazır
--     olan kayıtlar "yeni" sayılır ve uyarı olarak gösterilir.
--   * admin_list_call_recording_users satırlarına video_count (hazır kayıt
--     sayısı), new_video_count (görülmemiş hazır kayıt sayısı) ve
--     last_video_at (en son hazır kaydın zamanı) eklenir.
--   * admin_call_recording_tracking_summary: takipteki kullanıcı sayısı,
--     toplam video ve toplam yeni video sayısı (buton rozeti + uyarı).
-- ---------------------------------------------------------------------------

create table if not exists public.call_recording_views (
  admin_id uuid not null references auth.users (id) on delete cascade,
  target_user_id uuid not null references auth.users (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (admin_id, target_user_id)
);

comment on table public.call_recording_views is
  'Yoneticilerin hangi kullanicinin gorusme kayitlarini en son ne zaman inceledigi; yeni kayit uyarisini temizlemek icin kullanilir.';

alter table public.call_recording_views enable row level security;
revoke all on public.call_recording_views from public, anon, authenticated;
grant select, insert, update, delete on public.call_recording_views to service_role;

-- ---------------------------------------------------------------------------
-- 1) Admin RPC: kullanıcının görüşme kayıtlarını "görüldü" işaretle.
-- ---------------------------------------------------------------------------
create or replace function public.admin_mark_call_recordings_seen(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_actor uuid := auth.uid();
  v_seen_at timestamptz;
begin
  perform public.admin_require('calls.recordings.manage');

  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'user_not_found' using errcode = 'P0001';
  end if;

  insert into public.call_recording_views (admin_id, target_user_id, seen_at)
  values (v_actor, p_user_id, now())
  on conflict (admin_id, target_user_id) do update
    set seen_at = now()
  returning seen_at into v_seen_at;

  return jsonb_build_object('user_id', p_user_id, 'seen_at', v_seen_at);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 2) Admin RPC: takip özeti (takipteki kullanıcılar + yeni video sayısı).
--    Aynı görüşme iki takipteki kullanıcı arasındaysa her kullanıcı için
--    sayılır; listedeki kullanıcı satırı sayımlarıyla birebir aynıdır.
-- ---------------------------------------------------------------------------
create or replace function public.admin_call_recording_tracking_summary()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_actor uuid := auth.uid();
  v_tracked integer;
  v_videos integer;
  v_new integer;
begin
  perform public.admin_require('calls.recordings.manage');

  select count(*)::int
  into v_tracked
  from public.call_recording_targets t
  where t.enabled;

  select
    count(*)::int,
    (count(*) filter (
      where v.seen_at is null or coalesce(r.ready_at, r.created_at) > v.seen_at
    ))::int
  into v_videos, v_new
  from public.call_recording_targets t
  join public.calls c on c.caller_id = t.user_id or c.callee_id = t.user_id
  join public.call_recordings r on r.call_id = c.id and r.status = 'ready'
  left join public.call_recording_views v
    on v.target_user_id = t.user_id and v.admin_id = v_actor
  where t.enabled;

  return jsonb_build_object(
    'tracked_count', coalesce(v_tracked, 0),
    'video_count', coalesce(v_videos, 0),
    'new_video_count', coalesce(v_new, 0)
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3) Admin RPC: kullanıcı listesi + kayıt hedefi durumu + video sayıları.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_call_recording_users(
  p_search text default null,
  p_filter text default null,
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
  v_search text := nullif(btrim(case when left(coalesce(v_raw, ''), 1) = '@' then right(v_raw, -1) else v_raw end), '');
  v_numq text := case when v_search ~ '^[0-9]{4,12}$' then v_search else null end;
  v_filter text := nullif(lower(btrim(coalesce(p_filter, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('calls.recordings.manage');

  if v_filter is not null and v_filter not in ('all', 'enabled', 'disabled') then
    raise exception 'invalid_filter' using errcode = '22023';
  end if;

  select count(*)
  into v_total
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.call_recording_targets t on t.user_id = p.id
  where (v_search is null
         or p.username ilike '%' || v_search || '%'
         or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) ilike '%' || lower(v_search) || '%'
         or (v_numq is not null and p.public_id like '%' || v_numq || '%')
         or p.id::text ilike '%' || v_search || '%')
    and (v_filter is null or v_filter = 'all'
         or (v_filter = 'enabled' and coalesce(t.enabled, false))
         or (v_filter = 'disabled' and not coalesce(t.enabled, false)));

  select coalesce(
    jsonb_agg(
      to_jsonb(x)
      order by x.recording_enabled desc, x.recording_updated_at desc nulls last, x.created_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      p.id as user_id,
      p.username,
      nullif(btrim(coalesce(p.public_id, '')), '') as public_id,
      nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') as full_name,
      p.country_code,
      p.avatar_url,
      pp.status,
      p.created_at,
      coalesce(t.enabled, false) as recording_enabled,
      case when coalesce(t.enabled, false) then t.updated_at else null end as recording_updated_at,
      case when coalesce(t.enabled, false) then t.updated_by else null end as recording_updated_by,
      coalesce(rec.video_count, 0) as video_count,
      coalesce(rec.new_video_count, 0) as new_video_count,
      rec.last_video_at
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.call_recording_targets t on t.user_id = p.id
    left join public.call_recording_views v
      on v.target_user_id = p.id and v.admin_id = auth.uid()
    left join lateral (
      select
        count(*)::int as video_count,
        (count(*) filter (
          where v.seen_at is null or coalesce(r.ready_at, r.created_at) > v.seen_at
        ))::int as new_video_count,
        max(coalesce(r.ready_at, r.created_at)) as last_video_at
      from public.calls c
      join public.call_recordings r on r.call_id = c.id and r.status = 'ready'
      where c.caller_id = p.id or c.callee_id = p.id
    ) rec on true
    where (v_search is null
           or p.username ilike '%' || v_search || '%'
           or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) ilike '%' || lower(v_search) || '%'
           or (v_numq is not null and p.public_id like '%' || v_numq || '%')
           or p.id::text ilike '%' || v_search || '%')
      and (v_filter is null or v_filter = 'all'
           or (v_filter = 'enabled' and coalesce(t.enabled, false))
           or (v_filter = 'disabled' and not coalesce(t.enabled, false)))
    order by coalesce(t.enabled, false) desc, coalesce(t.updated_at, p.created_at) desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$function$;

revoke all on function public.admin_mark_call_recordings_seen(uuid) from public, anon;
revoke all on function public.admin_call_recording_tracking_summary() from public, anon;
revoke all on function public.admin_list_call_recording_users(text, text, integer, integer) from public, anon;

grant execute on function public.admin_mark_call_recordings_seen(uuid) to authenticated;
grant execute on function public.admin_call_recording_tracking_summary() to authenticated;
grant execute on function public.admin_list_call_recording_users(text, text, integer, integer) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270423000000', 'call_recording_views')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
