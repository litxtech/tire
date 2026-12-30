begin;

-- 20270519000000_user_network_speed.sql
-- Ürün sahibi isteği (2026-12-29): "bu internet göstergesi kullanıcıların
-- pencerelerinde olacak yani biri birini aramadan internetini görebilecek
-- interneti iyi mi kötü mü diye" — Kullanıcı penceresinde (tanıtım kartı ve
-- herkese açık profil) karşı tarafın ölçülen internet hızı gösterilir.
--
-- Gerçekçilik ilkesi: değer uydurulmaz. Hız, kullanıcının kendi cihazındaki
-- hız göstergesinin ölçtüğü indirme hızıdır (speed.ts) ve zaten 60 saniyede
-- bir yapılan presence kalp atışına eklenir (ek istek YOK). Çevrimiçi olmayan
-- (son 2 dk) veya hız örneği 3 dakikadan eski kullanıcı için kolon NULL
-- döner; istemci rozet çizmez.
--
-- touch_presence(): imza değişiyor (p_speed_mbps ekleniyor). PostgREST'in iki
-- overload'ı karıştırıp PGRST203 (ambiguous) vermemesi için eski sürüm ÖNCE
-- düşürülür; tek parametreli ve argsız çağrılar default sayesinde çalışmaya
-- devam eder. Eski istemciler hız göndermezse mevcut değer korunur.
-- get_profile_presence(): dönüş kolonu ekleniyor; PostgreSQL return type
-- değiştirmeye izin vermediği için drop + create.

-- 1) Hız kolonları -----------------------------------------------------------
alter table public.user_presence
  add column if not exists speed_mbps numeric(6,1),
  add column if not exists speed_at timestamp with time zone;

comment on column public.user_presence.speed_mbps is
  'Kullanıcının kendi cihazından ölçtüğü indirme hızı (Mbps, 0.1-200).';
comment on column public.user_presence.speed_at is
  'speed_mbps örneğinin bildirildiği an; tazelik kapısı için kullanılır.';

-- Aralık dışı değerler (NaN dahil) fonksiyonda NULL'a çevrilir; bu kısıt
-- ikinci bir güvenlik ağıdır. Eski bir kısıt kalırsa yeniden tanımlanır.
alter table public.user_presence
  drop constraint if exists user_presence_speed_mbps_range;
alter table public.user_presence
  add constraint user_presence_speed_mbps_range
  check (speed_mbps is null or (speed_mbps >= 0.1 and speed_mbps <= 200));

-- 2) Kalp atışı: hızı da taşı ------------------------------------------------
drop function if exists public.touch_presence(integer);

create or replace function public.touch_presence(
  p_latency_ms integer default null,
  p_speed_mbps numeric default null
)
returns timestamp with time zone
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_speed numeric;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Aykırı/eksik ölçümler (timeout, saat kayması) reddedilir; eski değer kalır.
  if p_latency_ms is not null and (p_latency_ms < 1 or p_latency_ms > 20000) then
    p_latency_ms := null;
  end if;

  -- Geçerli hız 0.1-200 Mbps aralığına yuvarlanır; dışındaki değerler
  -- (NaN, negatif, aşırı yüksek) yok sayılır ve eski değer korunur.
  if p_speed_mbps is not null
     and p_speed_mbps >= 0.05
     and p_speed_mbps <= 200 then
    v_speed := greatest(0.1, round(p_speed_mbps, 1));
  end if;

  insert into public.user_presence
    (user_id, last_seen_at, latency_ms, latency_at, speed_mbps, speed_at)
  values
    (v_uid, now(), p_latency_ms, case when p_latency_ms is not null then now() end,
     v_speed, case when v_speed is not null then now() end)
  on conflict (user_id) do update
    set last_seen_at = excluded.last_seen_at,
        latency_ms = coalesce(p_latency_ms, public.user_presence.latency_ms),
        latency_at = case
          when p_latency_ms is not null then now()
          else public.user_presence.latency_at
        end,
        speed_mbps = coalesce(v_speed, public.user_presence.speed_mbps),
        speed_at = case
          when v_speed is not null then now()
          else public.user_presence.speed_at
        end;

  return now();
end;
$$;

revoke all on function public.touch_presence(integer, numeric) from public;
grant execute on function public.touch_presence(integer, numeric)
  to anon, authenticated, service_role;

-- 3) Profil presence: taze hızı ekle -----------------------------------------
drop function if exists public.get_profile_presence(uuid);

create or replace function public.get_profile_presence(p_user_id uuid)
returns table (is_online boolean, last_seen_at timestamptz, speed_mbps numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
    case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
    -- Yalnızca çevrimiçi kullanıcının "o anki" hızından söz edilebilir;
    -- aksi halde NULL döner ve kartta internet rozeti çizilmez.
    case
      when up.speed_mbps is not null
       and up.last_seen_at > now() - interval '2 minutes'
       and up.speed_at > now() - interval '3 minutes'
      then up.speed_mbps
    end as speed_mbps
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.user_presence up on up.user_id = p.id
  where p.id = p_user_id
    and (select auth.uid()) is not null
    and not public.account_is_hidden(p.id)
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = (select auth.uid()))
    );
$$;

revoke all on function public.get_profile_presence(uuid) from public;
grant execute on function public.get_profile_presence(uuid)
  to anon, authenticated, service_role;

notify pgrst, 'reload schema';

commit;
