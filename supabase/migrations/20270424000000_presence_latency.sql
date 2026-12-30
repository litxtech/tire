begin;

-- 20270424000000_presence_latency.sql
-- Ürün sahibi isteği (2026-12-29): "kişiler pencerelerine kullanıcının o anki
-- ms'sini göstergesiyle beraber" — Kişiler (Keşfet) kartlarında kullanıcının
-- kendi ölçtüğü API gidiş-dönüş süresi (RTT) rozet olarak görünür.
--
-- Gerçekçilik ilkesi: hiçbir değer uydurulmaz. Yalnızca kullanıcının kendi
-- cihazından, zaten yaptığı presence kalp atışının süre ölçümünden gelen
-- örnekler saklanır (ek istek YOK). Çevrimiçi olmayan (son 2 dk) veya örneği
-- 3 dakikadan eski kullanıcı için kolon NULL döner; istemci rozet çizmez.
--
-- touch_presence(): imza değişiyor (p_latency_ms ekleniyor). PostgREST'in
-- iki overload'ı karıştırıp PGRST203 (ambiguous) vermemesi için eski
-- argsız sürüm ÖNCE düşürülür; argsız çağrılar default sayesinde çalışmaya
-- devam eder.
-- get_users_presence(): dönüş kolonu ekleniyor; PostgreSQL return type
-- değiştirmeye izin vermediği için drop + create.

-- 1) Ölçüm kolonları ---------------------------------------------------------
alter table public.user_presence
  add column if not exists latency_ms integer,
  add column if not exists latency_at timestamp with time zone;

comment on column public.user_presence.latency_ms is
  'Kullanıcının kendi cihazından ölçtüğü son smoothing edilmiş API RTT değeri (ms).';
comment on column public.user_presence.latency_at is
  'latency_ms örneğinin bildirildiği an; tazelik kapısı için kullanılır.';

-- 2) Kalp atışı: ölçümü birlikte taşı ---------------------------------------
drop function if exists public.touch_presence();

create or replace function public.touch_presence(p_latency_ms integer default null)
returns timestamp with time zone
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Aykırı/eksik ölçümler (timeout, saat kayması) reddedilir; eski değer kalır.
  if p_latency_ms is not null and (p_latency_ms < 1 or p_latency_ms > 20000) then
    p_latency_ms := null;
  end if;

  insert into public.user_presence (user_id, last_seen_at, latency_ms, latency_at)
  values (v_uid, now(), p_latency_ms, case when p_latency_ms is not null then now() end)
  on conflict (user_id) do update
    set last_seen_at = excluded.last_seen_at,
        latency_ms = coalesce(p_latency_ms, public.user_presence.latency_ms),
        latency_at = case
          when p_latency_ms is not null then now()
          else public.user_presence.latency_at
        end;

  return now();
end;
$$;

revoke all on function public.touch_presence(integer) from public;
grant execute on function public.touch_presence(integer) to anon, authenticated, service_role;

-- 3) Keşfet hidrasyonu: görüşme durumu + taze gecikme -----------------------
drop function if exists public.get_users_presence(uuid[]);

create or replace function public.get_users_presence(p_user_ids uuid[])
returns table (user_id uuid, in_call boolean, latency_ms integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  ids as (
    select distinct t.user_id
    from unnest((coalesce(p_user_ids, '{}'::uuid[]))[1:100]) as t(user_id)
  )
  select
    i.user_id,
    exists (
      select 1
      from public.calls c
      where c.status = 'accepted'
        and (c.caller_id = i.user_id or c.callee_id = i.user_id)
        and (case when c.caller_id = i.user_id then c.callee_id else c.caller_id end)
            <> (select uid from viewer)
    ) as in_call,
    -- Yalnızca çevrimiçi kullanıcının "o anki" ms'inden söz edilebilir;
    -- aksi halde NULL döner ve kartta rozet çizilmez.
    case
      when up.latency_ms is not null
       and up.last_seen_at > now() - interval '2 minutes'
       and up.latency_at > now() - interval '3 minutes'
      then up.latency_ms
    end as latency_ms
  from ids i
  left join public.user_presence up on up.user_id = i.user_id
  where (select uid from viewer) is not null
    and not public.account_is_hidden(i.user_id)
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select uid from viewer) and b.blocked_id = i.user_id)
         or (b.blocker_id = i.user_id and b.blocked_id = (select uid from viewer))
    );
$$;

revoke all on function public.get_users_presence(uuid[]) from public;
grant execute on function public.get_users_presence(uuid[]) to anon, authenticated, service_role;

commit;
