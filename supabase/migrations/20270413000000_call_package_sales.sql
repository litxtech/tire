-- 20270413000000_call_package_sales.sql
-- Görüşme sırası coin paketi satışları (in-call coin package sales).
--
-- Amaç: 1:1 görüntülü görüşme sürerken satın alınan coin paketinin, o
-- görüşmedeki karşı tarafa (satışı yaptıran ev sahibine) atfedilmesi.
--
-- Akış:
--   1) Ödeme kaydı oluşturulduktan hemen sonra Worker, aktif görüşmenin
--      kimliğini `payments_attach_call` ile (yalnızca service_role) ödemeye
--      bağlar. Ödeme sahibi görüşmenin taraflarından biri olmalı, görüşme
--      cevaplanmış ve sonlanmışsa en fazla 30 dakika geçmiş olmalıdır.
--   2) `payments` üzerindeki AFTER trigger, `call_id` dolu olan her coin
--      paketi ödemesi için `call_package_sales` satırını oluşturur ve ödeme
--      durumu (pending -> paid vb.) ile birlikte günceller. Alıcı = ödeme
--      yapan kullanıcı, ev sahibi = görüşmenin diğer tarafıdır. Trigger
--      hata fırlatmaz; ödeme akışını asla bozmaz.
--   3) Admin panel yeni listesi: `admin_call_package_sales_list`
--      (`call_sales.view` izni). Alıcı, satışı yaptıran ev sahibi, paket,
--      coin, tutar, durum, ortam (live/test), sağlayıcı, ajans adı ve
--      görüşme bilgileri döner.
--   4) Ajans paneli: `agency_in_call_sales` ajansın aktif/duraklatılmış
--      üreticilerinin görüşme içi paket satışlarını (yalnızca paid + live)
--      özet ve sayfalı liste olarak verir.
--   5) Ajans paneli önerileri: `agency_creator_suggestions` ajansı olmayan,
--      aktif, yetişkin, keşfe açık, etkin cinsiyeti kadın olan kullanıcıları
--      görüşme dakikası, canlı yayın ve hikâye istatistikleriyle listeler.
--
-- Silme/erasure uyumu: call_package_sales satırları payments/calls/auth.users
-- silindiğinde CASCADE ile temizlenir; hiçbir silme engellenmez.

begin;

-- -----------------------------------------------------------------------------
-- 1) payments.call_id : ödemenin bağlandığı görüşme
-- -----------------------------------------------------------------------------
alter table public.payments
  add column if not exists call_id uuid references public.calls (id) on delete set null;

create index if not exists payments_call_idx
  on public.payments (call_id, created_at desc)
  where call_id is not null;

comment on column public.payments.call_id is
  'Görüşme sırası paket satışı: ödemenin bağlandığı 1:1 görüşme (Worker attach RPC ile yazar).';

-- -----------------------------------------------------------------------------
-- 2) payments_attach_call : ödemeyi aktif görüşmeye bağlar (service_role)
-- -----------------------------------------------------------------------------
create or replace function public.payments_attach_call(
  p_payment_id uuid,
  p_call_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_call public.calls;
begin
  if p_payment_id is null or p_call_id is null or p_user_id is null then
    raise exception 'invalid_payment_call' using errcode = '22023';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found or v_payment.user_id <> p_user_id then
    raise exception 'payment_not_found' using errcode = 'P0002';
  end if;

  -- Aynı görüşme tekrar bağlanmak istenirse idempotent döner.
  if v_payment.call_id is not null and v_payment.call_id = p_call_id then
    return jsonb_build_object(
      'payment_id', v_payment.id,
      'call_id', v_payment.call_id,
      'attached', true
    );
  end if;
  -- Ödeme başka bir görüşmeye bağlıysa yön değiştirilemez.
  if v_payment.call_id is not null then
    raise exception 'call_mismatch' using errcode = '22023';
  end if;
  -- Başarısız/iptal/iade edilmiş ödemeye satış atfı yapılmaz.
  if v_payment.status::text not in ('pending', 'requires_action', 'paid') then
    raise exception 'invalid_payment_state' using errcode = '22023';
  end if;

  select * into v_call from public.calls where id = p_call_id;
  if not found then
    raise exception 'call_not_found' using errcode = 'P0002';
  end if;
  -- Ödeme yapan kişi görüşmenin taraflarından biri olmalı.
  if v_call.caller_id <> p_user_id and v_call.callee_id <> p_user_id then
    raise exception 'call_not_found' using errcode = 'P0002';
  end if;
  if v_call.answered_at is null then
    raise exception 'call_not_answered' using errcode = '22023';
  end if;
  if v_call.status::text not in ('accepted', 'ended') then
    raise exception 'call_not_active' using errcode = '22023';
  end if;
  -- Görüşme bittiyse yalnızca kısa bir hoşgörü penceresi (30 dk) içinde
  -- mağaza doğrulaması tamamlanan satın almalar kabul edilir.
  if v_call.ended_at is not null and v_call.ended_at < now() - interval '30 minutes' then
    raise exception 'call_ended' using errcode = '22023';
  end if;

  update public.payments
  set call_id = p_call_id
  where id = v_payment.id
  returning * into v_payment;

  return jsonb_build_object(
    'payment_id', v_payment.id,
    'call_id', v_payment.call_id,
    'attached', true
  );
end;
$$;

revoke all on function public.payments_attach_call(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.payments_attach_call(uuid, uuid, uuid) to service_role;

comment on function public.payments_attach_call(uuid, uuid, uuid) is
  'Görüşme sırası paket satışı: ödemeyi aktif 1:1 görüşmeye bağlar (yalnızca service_role).';

-- -----------------------------------------------------------------------------
-- 3) call_package_sales : görüşme içi paket satış kayıtları
-- -----------------------------------------------------------------------------
create table if not exists public.call_package_sales (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments (id) on delete cascade,
  call_id uuid not null references public.calls (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete cascade,
  host_id uuid not null references auth.users (id) on delete cascade,
  package_id uuid references public.coin_packages (id) on delete set null,
  package_code text not null,
  package_name text not null,
  base_coins integer not null check (base_coins > 0),
  bonus_coins integer not null default 0 check (bonus_coins >= 0),
  total_coins integer generated always as (base_coins + bonus_coins) stored,
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  provider text not null check (char_length(provider) between 1 and 40),
  provider_payment_id text,
  payment_method text,
  environment text not null default 'live' check (environment in ('test', 'live')),
  status public.payment_status not null default 'pending',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint call_package_sales_distinct_parties check (buyer_id <> host_id)
);

create index if not exists call_package_sales_host_idx
  on public.call_package_sales (host_id, created_at desc);
create index if not exists call_package_sales_buyer_idx
  on public.call_package_sales (buyer_id, created_at desc);
create index if not exists call_package_sales_call_idx
  on public.call_package_sales (call_id);
create index if not exists call_package_sales_created_idx
  on public.call_package_sales (created_at desc);
create index if not exists call_package_sales_paid_live_idx
  on public.call_package_sales (paid_at desc)
  where status = 'paid' and environment = 'live';

alter table public.call_package_sales enable row level security;
revoke all on table public.call_package_sales from public, anon, authenticated;

comment on table public.call_package_sales is
  'Görüşme sırası coin paketi satışları: alıcı (ödeyen), ev sahibi (satışı yaptıran karşı taraf), paket ve ödeme anlık görüntüsü. İstemciye kapalıdır; yalnızca SECURITY DEFINER RPC ve trigger yazar/okur.';

-- -----------------------------------------------------------------------------
-- 4) payments -> call_package_sales senkron trigger'ı
-- -----------------------------------------------------------------------------
create or replace function public.payments_call_package_sales_sync()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_call public.calls;
  v_pkg public.coin_packages;
  v_host uuid;
begin
  if new.call_id is null or new.package_id is null then
    return new;
  end if;

  begin
    select * into v_call from public.calls where id = new.call_id;
    if not found or v_call.answered_at is null then
      return new;
    end if;
    if new.user_id <> v_call.caller_id and new.user_id <> v_call.callee_id then
      return new;
    end if;
    v_host := case
      when new.user_id = v_call.caller_id then v_call.callee_id
      else v_call.caller_id
    end;
    if v_host is null or v_host = new.user_id then
      return new;
    end if;

    select * into v_pkg from public.coin_packages where id = new.package_id;
    if not found then
      return new;
    end if;

    insert into public.call_package_sales (
      payment_id, call_id, buyer_id, host_id,
      package_id, package_code, package_name,
      base_coins, bonus_coins, amount_minor, currency,
      provider, provider_payment_id, payment_method, environment,
      status, paid_at, created_at, updated_at
    ) values (
      new.id, new.call_id, new.user_id, v_host,
      v_pkg.id, v_pkg.code, v_pkg.name,
      new.base_coins, new.bonus_coins, new.amount_minor, new.currency,
      new.provider, new.provider_payment_id, new.payment_method, new.environment,
      new.status, new.paid_at, new.created_at, now()
    )
    on conflict (payment_id) do update set
      status = excluded.status,
      paid_at = excluded.paid_at,
      provider = excluded.provider,
      provider_payment_id = excluded.provider_payment_id,
      payment_method = excluded.payment_method,
      environment = excluded.environment,
      updated_at = now();
  exception when others then
    -- Satış kaydı ödeme akışını asla bozmaz; sorun sessizce loglanır.
    raise warning 'payments_call_package_sales_sync: %', sqlerrm;
  end;

  return new;
end;
$$;

revoke all on function public.payments_call_package_sales_sync() from public, anon, authenticated;

drop trigger if exists payments_call_package_sale_sync on public.payments;
create trigger payments_call_package_sale_sync
after insert or update of call_id, status, paid_at, environment, provider, provider_payment_id, payment_method, package_id, base_coins, bonus_coins, amount_minor, currency
on public.payments
for each row
execute function public.payments_call_package_sales_sync();

-- -----------------------------------------------------------------------------
-- 5) Admin izni: call_sales.view
-- -----------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values ('call_sales.view', 'Görüşme içi coin paketi satışları görünümü')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
select r.role::public.admin_role, 'call_sales.view'
from (values ('super_admin'), ('admin'), ('finance'), ('support')) as r(role)
on conflict (role, permission) do nothing;

-- -----------------------------------------------------------------------------
-- 6) Admin listesi: admin_call_package_sales_list
-- -----------------------------------------------------------------------------
create or replace function public.admin_call_package_sales_list(
  p_search text default null,
  p_status text default null,
  p_environment text default null,
  p_user_id uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_environment text := nullif(btrim(coalesce(p_environment, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
  v_paid_count bigint;
  v_paid_amount bigint;
  v_paid_coins bigint;
begin
  perform public.admin_require('call_sales.view');

  if v_status is not null
     and v_status not in ('pending', 'requires_action', 'paid', 'failed', 'cancelled', 'refunded') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_environment is not null and v_environment not in ('live', 'test') then
    raise exception 'invalid_environment' using errcode = '22023';
  end if;

  -- Özet: arama/zaman/ortam/kullanıcı filtresine uyan, durum filtresinden
  -- bağımsız gerçek (live + paid) satış toplamı.
  select
    count(*) filter (where s.status = 'paid' and s.environment = 'live'),
    coalesce(sum(s.amount_minor) filter (where s.status = 'paid' and s.environment = 'live'), 0),
    coalesce(sum(s.total_coins) filter (where s.status = 'paid' and s.environment = 'live'), 0)
  into v_paid_count, v_paid_amount, v_paid_coins
  from public.call_package_sales s
  left join public.profiles bp on bp.id = s.buyer_id
  left join public.profiles hp on hp.id = s.host_id
  where (v_search is null
         or bp.username ilike '%' || v_search || '%'
         or hp.username ilike '%' || v_search || '%'
         or s.package_code ilike '%' || v_search || '%'
         or s.package_name ilike '%' || v_search || '%'
         or s.payment_id::text like '%' || v_search || '%'
         or s.call_id::text like '%' || v_search || '%'
         or coalesce(s.provider_payment_id, '') ilike '%' || v_search || '%'
         or s.provider ilike '%' || v_search || '%')
    and (p_user_id is null or s.buyer_id = p_user_id or s.host_id = p_user_id)
    and (v_environment is null or s.environment = v_environment)
    and (p_from is null or s.created_at >= p_from)
    and (p_to is null or s.created_at <= p_to);

  select count(*)
  into v_total
  from public.call_package_sales s
  left join public.profiles bp on bp.id = s.buyer_id
  left join public.profiles hp on hp.id = s.host_id
  where (v_search is null
         or bp.username ilike '%' || v_search || '%'
         or hp.username ilike '%' || v_search || '%'
         or s.package_code ilike '%' || v_search || '%'
         or s.package_name ilike '%' || v_search || '%'
         or s.payment_id::text like '%' || v_search || '%'
         or s.call_id::text like '%' || v_search || '%'
         or coalesce(s.provider_payment_id, '') ilike '%' || v_search || '%'
         or s.provider ilike '%' || v_search || '%')
    and (v_status is null or s.status::text = v_status)
    and (p_user_id is null or s.buyer_id = p_user_id or s.host_id = p_user_id)
    and (v_environment is null or s.environment = v_environment)
    and (p_from is null or s.created_at >= p_from)
    and (p_to is null or s.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id,
      s.payment_id,
      s.call_id,
      s.status,
      s.environment,
      s.provider,
      s.provider_payment_id,
      s.payment_method,
      s.package_id,
      s.package_code,
      s.package_name,
      s.base_coins,
      s.bonus_coins,
      s.total_coins,
      s.amount_minor,
      s.currency,
      s.buyer_id,
      bp.username as buyer_username,
      bp.country_code as buyer_country,
      bp.avatar_url as buyer_avatar_url,
      s.host_id,
      hp.username as host_username,
      hp.country_code as host_country,
      hp.avatar_url as host_avatar_url,
      (
        select a.name
        from public.agency_creator_memberships acm
        join public.agencies a on a.id = acm.agency_id
        where acm.creator_user_id = s.host_id
          and acm.creator_status = 'active'
        order by acm.created_at desc
        limit 1
      ) as host_agency_name,
      cl.price_per_minute as call_price_per_minute,
      cl.status::text as call_status,
      cl.answered_at as call_answered_at,
      cl.ended_at as call_ended_at,
      cl.duration_seconds as call_duration_seconds,
      s.created_at,
      s.paid_at
    from public.call_package_sales s
    left join public.profiles bp on bp.id = s.buyer_id
    left join public.profiles hp on hp.id = s.host_id
    left join public.calls cl on cl.id = s.call_id
    where (v_search is null
           or bp.username ilike '%' || v_search || '%'
           or hp.username ilike '%' || v_search || '%'
           or s.package_code ilike '%' || v_search || '%'
           or s.package_name ilike '%' || v_search || '%'
           or s.payment_id::text like '%' || v_search || '%'
           or s.call_id::text like '%' || v_search || '%'
           or coalesce(s.provider_payment_id, '') ilike '%' || v_search || '%'
           or s.provider ilike '%' || v_search || '%')
      and (v_status is null or s.status::text = v_status)
      and (p_user_id is null or s.buyer_id = p_user_id or s.host_id = p_user_id)
      and (v_environment is null or s.environment = v_environment)
      and (p_from is null or s.created_at >= p_from)
      and (p_to is null or s.created_at <= p_to)
    order by s.created_at desc
    limit v_limit
    offset v_offset
  ) t;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows,
    'summary', jsonb_build_object(
      'paid_count', v_paid_count,
      'paid_amount_minor', v_paid_amount,
      'paid_coins', v_paid_coins,
      'currency', 'USD'
    )
  );
end;
$$;

revoke all on function public.admin_call_package_sales_list(text, text, text, uuid, timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.admin_call_package_sales_list(text, text, text, uuid, timestamptz, timestamptz, integer, integer) to authenticated;

comment on function public.admin_call_package_sales_list(text, text, text, uuid, timestamptz, timestamptz, integer, integer) is
  'Admin: görüşme sırası coin paketi satışları listesi (alıcı, satışı yaptıran ev sahibi, paket, tutar, durum).';

-- -----------------------------------------------------------------------------
-- 7) Ajans paneli: ajansın üyelerinin görüşme içi paket satışları
-- -----------------------------------------------------------------------------
create or replace function public.agency_in_call_sales(
  p_agency_id uuid,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_member public.agency_members;
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
  v_summary jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer']
  );

  -- Ajansın halen bağlı üreticileri (aktif veya geçici olarak duraklatılmış).
  -- Yalnızca gerçek (live) ve ödenmiş satışlar sayılır; test satın almaları
  -- ve başarısız denemeler ajans istatistiğine girmez.
  select jsonb_build_object(
    'paid_count', count(*),
    'paid_amount_minor', coalesce(sum(s.amount_minor), 0),
    'paid_coins', coalesce(sum(s.total_coins), 0),
    'paid_count_30d', count(*) filter (where s.paid_at >= now() - interval '30 days'),
    'paid_amount_minor_30d', coalesce(
      sum(s.amount_minor) filter (where s.paid_at >= now() - interval '30 days'), 0
    ),
    'paid_coins_30d', coalesce(
      sum(s.total_coins) filter (where s.paid_at >= now() - interval '30 days'), 0
    ),
    'creator_count', count(distinct s.host_id),
    'currency', 'USD'
  )
  into v_summary
  from public.call_package_sales s
  where s.status = 'paid'
    and s.environment = 'live'
    and exists (
      select 1
      from public.agency_creator_memberships cm
      where cm.agency_id = p_agency_id
        and cm.creator_user_id = s.host_id
        and cm.creator_status in ('active', 'paused')
    );

  select count(*)
  into v_total
  from public.call_package_sales s
  left join public.profiles hp on hp.id = s.host_id
  left join public.profiles bp on bp.id = s.buyer_id
  where s.status = 'paid'
    and s.environment = 'live'
    and exists (
      select 1
      from public.agency_creator_memberships cm
      where cm.agency_id = p_agency_id
        and cm.creator_user_id = s.host_id
        and cm.creator_status in ('active', 'paused')
    )
    and (p_from is null or s.paid_at >= p_from)
    and (p_to is null or s.paid_at <= p_to)
    and (v_search is null
         or hp.username ilike '%' || v_search || '%'
         or bp.username ilike '%' || v_search || '%'
         or s.package_code ilike '%' || v_search || '%'
         or s.package_name ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.paid_at desc nulls last, t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id,
      s.call_id,
      s.host_id,
      hp.username as host_username,
      hp.avatar_url as host_avatar_url,
      hp.country_code as host_country,
      s.buyer_id,
      bp.username as buyer_username,
      bp.avatar_url as buyer_avatar_url,
      bp.country_code as buyer_country,
      s.package_code,
      s.package_name,
      s.base_coins,
      s.bonus_coins,
      s.total_coins,
      s.amount_minor,
      s.currency,
      s.provider,
      s.payment_method,
      cl.price_per_minute as call_price_per_minute,
      cl.duration_seconds as call_duration_seconds,
      cl.answered_at as call_answered_at,
      cl.ended_at as call_ended_at,
      s.paid_at,
      s.created_at
    from public.call_package_sales s
    left join public.profiles hp on hp.id = s.host_id
    left join public.profiles bp on bp.id = s.buyer_id
    left join public.calls cl on cl.id = s.call_id
    where s.status = 'paid'
      and s.environment = 'live'
      and exists (
        select 1
        from public.agency_creator_memberships cm
        where cm.agency_id = p_agency_id
          and cm.creator_user_id = s.host_id
          and cm.creator_status in ('active', 'paused')
      )
      and (p_from is null or s.paid_at >= p_from)
      and (p_to is null or s.paid_at <= p_to)
      and (v_search is null
           or hp.username ilike '%' || v_search || '%'
           or bp.username ilike '%' || v_search || '%'
           or s.package_code ilike '%' || v_search || '%'
           or s.package_name ilike '%' || v_search || '%')
    order by s.paid_at desc nulls last, s.created_at desc
    limit v_limit
    offset v_offset
  ) t;

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'currency', 'USD',
    'summary', v_summary,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.agency_in_call_sales(uuid, timestamptz, timestamptz, text, integer, integer) from public, anon;
grant execute on function public.agency_in_call_sales(uuid, timestamptz, timestamptz, text, integer, integer) to authenticated;

comment on function public.agency_in_call_sales(uuid, timestamptz, timestamptz, text, integer, integer) is
  'Ajans paneli: üyelerin görüntülü görüşmesi sırasında satılan coin paketleri (paid + live).';

-- -----------------------------------------------------------------------------
-- 8) Ajans paneli önerileri: ajansı olmayan aktif kadın kullanıcılar
-- -----------------------------------------------------------------------------
create or replace function public.agency_creator_suggestions(
  p_agency_id uuid,
  p_search text default null,
  p_online_only boolean default false,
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
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_q text := nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager']
  );

  with base as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.bio,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      count(*) over () as total_count
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    where p.id <> v_uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      -- Etkin cinsiyet: doğrulanmış kimlik > profil seçimi (keşifle aynı kural).
      and (case
             when p.identity_gender in ('female', 'male') then p.identity_gender
             when p.gender in ('female', 'male') then p.gender
           end) = 'female'
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and pp.role::text not in ('admin', 'superadmin')
      and public.account_is_person(p.id)
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v_uid)
      )
      -- Ajansı olmayan: aktif ekip üyeliği, temsilcilik, davet/bekleyen/aktif/
      -- duraklatılmış üretici kaydı ve ajans sahipliği bulunmamalı.
      and not exists (
        select 1 from public.agency_members m
        where m.user_id = p.id and m.status = 'active'
      )
      and not exists (
        select 1 from public.agency_creator_memberships cm
        where cm.creator_user_id = p.id
          and cm.creator_status in ('invited', 'pending_acceptance', 'active', 'paused')
      )
      and not exists (
        select 1 from public.agency_representatives r
        where r.user_id = p.id and r.status = 'active'
      )
      and not exists (
        select 1 from public.agencies a
        where a.owner_user_id = p.id and a.status <> 'terminated'
      )
      and (v_q is null
           or p.username_lower like '%' || v_q || '%'
           or lower(coalesce(p.first_name, '')) like '%' || v_q || '%'
           or lower(coalesce(p.last_name, '')) like '%' || v_q || '%')
      and (not coalesce(p_online_only, false)
           or coalesce(up.last_seen_at > now() - interval '2 minutes', false))
  ),
  page as (
    select b.*
    from base b
    order by
      case when b.is_online then 0 else 1 end,
      b.raw_last_seen desc nulls last,
      b.price_per_minute desc nulls last,
      b.created_at desc,
      b.id
    limit v_limit
    offset v_offset
  )
  select
    coalesce((select max(b.total_count) from base b), 0),
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'user_id', pg.id,
          'username', pg.username,
          'first_name', pg.first_name,
          'last_name', pg.last_name,
          'avatar_url', pg.avatar_url,
          'bio', pg.bio,
          'country_code', pg.country_code,
          'price_per_minute', pg.price_per_minute,
          'is_online', pg.is_online,
          'last_seen_at', pg.last_seen_at,
          'calls_30d', coalesce((act.sn ->> 'calls_30d')::int, 0),
          'minutes_30d', coalesce((act.sn ->> 'minutes_30d')::bigint, 0),
          'calls_all', coalesce((act.sn ->> 'calls_all')::int, 0),
          'minutes_all', coalesce((act.sn ->> 'minutes_all')::bigint, 0),
          'stories_30d', coalesce((act.sn ->> 'stories_30d')::int, 0),
          'stories_all', coalesce((act.sn ->> 'stories_all')::int, 0),
          'lives_30d', coalesce((act.sn ->> 'lives_30d')::int, 0),
          'live_minutes_30d', coalesce((act.sn ->> 'live_minutes_30d')::bigint, 0),
          'live_minutes_all', coalesce((act.sn ->> 'live_minutes_all')::bigint, 0),
          'live_peak_viewers', coalesce((act.sn ->> 'live_peak_viewers')::int, 0),
          'created_at', pg.created_at
        )
        order by
          case when pg.is_online then 0 else 1 end,
          pg.raw_last_seen desc nulls last,
          pg.price_per_minute desc nulls last,
          pg.created_at desc,
          pg.id
      )
      from page pg
      cross join lateral (
        select public.user_activity_snapshot(pg.id) as sn
      ) act
    ), '[]'::jsonb)
  into v_total, v_rows;

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'total', coalesce(v_total, 0),
    'limit', v_limit,
    'offset', v_offset,
    'rows', coalesce(v_rows, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.agency_creator_suggestions(uuid, text, boolean, integer, integer) from public, anon;
grant execute on function public.agency_creator_suggestions(uuid, text, boolean, integer, integer) to authenticated;

comment on function public.agency_creator_suggestions(uuid, text, boolean, integer, integer) is
  'Ajans paneli: ajansı olmayan, aktif, yetişkin, keşfe açık, etkin cinsiyeti kadın kullanıcı önerileri (dakika/canlı/hikâye istatistikleriyle).';

-- -----------------------------------------------------------------------------
-- 9) Migration kaydı ve şema tazeleme
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270413000000', 'call_package_sales')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
