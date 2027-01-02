-- =============================================================================
-- 20270630000000_coin_purchase_alert_version_ordinal.sql
--
-- Yönetici coin satın alma bildirimine iki bilgi eklenir:
--   1) Satın alımın yapıldığı uygulama sürümü ve platformu.
--   2) Kullanıcının bu satın alımı kaçıncı gerçek satın alımı olduğu
--      (ör. "3. satın alım" / "3rd purchase").
--
-- Sürüm öncelik sırası:
--   - Ödeme kaydında istemcinin doğrulama isteğiyle bildirdiği kesin sürüm
--     (`payments.app_version`; Apple/Play doğrulama ve /payments/charge akışı
--     yeni `payments_set_app_version` RPC'siyle yazar).
--   - Eski istemciler sürüm göndermiyorsa satın alma anında açık uygulama
--     oturumundaki `visitor_sessions.app_version`.
--   - Son bilinen `user_client_info.app_version`.
--   - Cihaz kaydındaki `user_device_stable.app_version`.
--   - Hiçbiri yoksa "bilinmiyor" / "unknown" yazılır; uydurma sürüm gösterilmez.
--
-- Sıra numarası yalnızca gerçek/canlı ödemeleri sayar (test, simülasyon ve
-- qa_test kayıtları hariç). Mevcut coin_purchase_paid yönetici bildirimleri
-- de aynı yardımcılarla geriye dönük zenginleştirilir.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Ödeme kaydında istemcinin bildirdiği uygulama sürümü.
-- ---------------------------------------------------------------------------
alter table public.payments
  add column if not exists app_version text;

comment on column public.payments.app_version is
  'İstemcinin ödeme doğrulama/başlatma isteğinde bildirdiği uygulama sürümü (örn. 1.3.4).';

-- ---------------------------------------------------------------------------
-- 2) Sürüm ve sıra hesaplama yardımcıları.
-- ---------------------------------------------------------------------------
create or replace function public.admin_coin_platform_label(p_platform text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case lower(btrim(coalesce(p_platform, '')))
    when '' then null
    when 'ios' then 'iOS'
    when 'iphone' then 'iOS'
    when 'android' then 'Android'
    when 'web' then 'Web'
    else btrim(p_platform)
  end;
$$;

create or replace function public.admin_coin_ordinal_en(p_number integer)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select greatest(coalesce(p_number, 1), 1)::text ||
    case
      when greatest(coalesce(p_number, 1), 1) % 100 between 11 and 13 then 'th'
      when greatest(coalesce(p_number, 1), 1) % 10 = 1 then 'st'
      when greatest(coalesce(p_number, 1), 1) % 10 = 2 then 'nd'
      when greatest(coalesce(p_number, 1), 1) % 10 = 3 then 'rd'
      else 'th'
    end;
$$;

create or replace function public.admin_coin_purchase_meta_line(
  p_language text,
  p_app_version text,
  p_platform text,
  p_purchase_number integer
)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case when lower(coalesce(nullif(btrim(p_language), ''), 'tr')) = 'tr' then
    'Sürüm: ' || coalesce(nullif(btrim(coalesce(p_app_version, '')), ''), 'bilinmiyor') ||
    ' · ' || coalesce(public.admin_coin_platform_label(p_platform), 'bilinmeyen platform') ||
    ' · ' || greatest(coalesce(p_purchase_number, 1), 1)::text || '. satın alım'
  else
    'Version: ' || coalesce(nullif(btrim(coalesce(p_app_version, '')), ''), 'unknown') ||
    ' · ' || coalesce(public.admin_coin_platform_label(p_platform), 'unknown platform') ||
    ' · ' || public.admin_coin_ordinal_en(greatest(coalesce(p_purchase_number, 1), 1)) || ' purchase'
  end;
$$;

create or replace function public.admin_purchase_app_version(
  p_user_id uuid,
  p_paid_at timestamptz,
  p_direct_version text default null
)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ref timestamptz := coalesce(p_paid_at, now());
  v_version text;
begin
  v_version := nullif(btrim(coalesce(p_direct_version, '')), '');
  if v_version is not null then
    return left(v_version, 40);
  end if;

  if p_user_id is null then
    return null;
  end if;

  -- Satın alma anında açık uygulama oturumu varsa sürümü doğrudan oradandır.
  select nullif(btrim(vs.app_version), '')
    into v_version
    from public.visitor_sessions vs
   where vs.user_id = p_user_id
     and vs.source = 'app'
     and nullif(btrim(coalesce(vs.app_version, '')), '') is not null
     and vs.started_at <= v_ref
     and vs.last_seen_at >= v_ref - interval '30 minutes'
   order by vs.last_seen_at desc
   limit 1;
  if v_version is not null then
    return left(v_version, 40);
  end if;

  -- Yeni istemcilerin girişte güncellediği son istemci bilgisi.
  select nullif(btrim(uc.app_version), '')
    into v_version
    from public.user_client_info uc
   where uc.user_id = p_user_id
   limit 1;
  if v_version is not null then
    return left(v_version, 40);
  end if;

  -- Kayıt/cihaz kaydındaki son bilinen uygulama sürümü.
  select nullif(btrim(ds.app_version), '')
    into v_version
    from public.user_device_stable ds
   where ds.user_id = p_user_id
     and nullif(btrim(coalesce(ds.app_version, '')), '') is not null
   order by ds.last_seen_at desc nulls last, ds.created_at desc nulls last
   limit 1;
  return left(v_version, 40);
end;
$$;

create or replace function public.admin_coin_purchase_number(
  p_user_id uuid,
  p_payment_id uuid,
  p_paid_at timestamptz,
  p_created_at timestamptz
)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select greatest(1, count(*)::int)
    from public.payments p
   where p.user_id = p_user_id
     and p.status = 'paid'
     and coalesce(p.environment, 'live') = 'live'
     and coalesce(p.credit_mode, 'real') <> 'test_simulated'
     and p.provider::text <> 'qa_test'
     and (
       coalesce(p.paid_at, p.created_at) < coalesce(p_paid_at, p_created_at, now())
       or (
         coalesce(p.paid_at, p.created_at) = coalesce(p_paid_at, p_created_at, now())
         and p.id <= p_payment_id
       )
     );
$$;

-- ---------------------------------------------------------------------------
-- 3) Worker'ın ödeme kaydına kesin istemci sürümünü yazması için RPC.
--    Yalnızca service_role çağırabilir; payment_id + user_id eşleşmesi zorunlu.
-- ---------------------------------------------------------------------------
create or replace function public.payments_set_app_version(
  p_payment_id uuid,
  p_user_id uuid,
  p_app_version text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_version text;
begin
  if p_payment_id is null or p_user_id is null then
    raise exception 'invalid_payment';
  end if;

  v_version := nullif(btrim(coalesce(p_app_version, '')), '');
  if v_version is not null then
    v_version := left(regexp_replace(v_version, '^[vV]', ''), 40);
    if v_version !~ '^[0-9]{1,3}(\.[0-9]{1,4}){0,2}$' then
      v_version := null;
    end if;
  end if;

  update public.payments
     set app_version = coalesce(v_version, app_version)
   where id = p_payment_id
     and user_id = p_user_id
  returning * into v_payment;

  if not found then
    raise exception 'invalid_payment';
  end if;

  return v_payment;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) Yönetici coin satın alma bildirimi: sürüm/platform ve sıra satırı.
-- ---------------------------------------------------------------------------
create or replace function public.notify_admin_coin_purchase()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text;
  v_package text;
  v_coins integer;
  v_amount text;
  v_who_tr text;
  v_who_en text;
  v_link text;
  v_app_version text;
  v_platform_label text;
  v_purchase_number integer;
  v_body_tr text;
  v_body_en text;
begin
  begin
    if new.provider::text = 'qa_test' then
      return new;
    end if;

    select pr.username::text into v_username from public.profiles pr where pr.id = new.user_id;
    select coalesce(cp.name, cp.code)::text into v_package from public.coin_packages cp where cp.id = new.package_id;
    v_package := coalesce(nullif(v_package, ''), 'Coin paketi');
    v_coins := coalesce(new.total_coins, coalesce(new.base_coins, 0) + coalesce(new.bonus_coins, 0), 0);
    v_amount := coalesce(new.currency::text, 'USD') || ' ' || to_char(coalesce(new.amount_minor, 0) / 100.0, 'FM999999990.00');
    v_who_tr := case when coalesce(v_username, '') <> '' then '@' || v_username else 'Bir kullanıcı' end;
    v_who_en := case when coalesce(v_username, '') <> '' then '@' || v_username else 'A user' end;
    v_link := '/admin/finance-center?section=purchases&payment_id=' || new.id::text;
    v_app_version := public.admin_purchase_app_version(
      new.user_id,
      coalesce(new.paid_at, new.created_at),
      new.app_version
    );
    v_platform_label := public.admin_coin_platform_label(new.platform);
    v_purchase_number := public.admin_coin_purchase_number(
      new.user_id,
      new.id,
      new.paid_at,
      new.created_at
    );
    v_body_tr := v_who_tr || ' · ' || v_package || ' · ' || v_amount || ' · ' || v_coins::text || ' coin'
      || chr(10) || public.admin_coin_purchase_meta_line('tr', v_app_version, new.platform, v_purchase_number);
    v_body_en := v_who_en || ' · ' || v_package || ' · ' || v_amount || ' · ' || v_coins::text || ' coins'
      || chr(10) || public.admin_coin_purchase_meta_line('en', v_app_version, new.platform, v_purchase_number);

    perform public.notify_admins_queue_event(
      'coin_purchase_paid',
      'finance.center.view',
      'Yeni satın alım',
      'New purchase',
      v_body_tr,
      v_body_en,
      v_link,
      'payment',
      new.id,
      new.user_id,
      jsonb_build_object(
        'payment_id', new.id::text,
        'package_name', v_package,
        'amount_minor', new.amount_minor,
        'currency', new.currency::text,
        'coins', v_coins,
        'provider', new.provider::text,
        'platform', new.platform::text,
        'platform_label', v_platform_label,
        'app_version', v_app_version,
        'purchase_number', v_purchase_number
      )
    );
  exception when others then
    raise warning 'notify_admin_coin_purchase failed: %', sqlerrm;
  end;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) Mevcut coin satın alma bildirimlerini yeni satırla zenginleştir.
--    Eski bildirimlerin dilini gövdedeki " coins" ekinden anlarız.
-- ---------------------------------------------------------------------------
with targets as (
  select
    n.id as notification_id,
    n.data as old_data,
    pay.platform as platform,
    coalesce(
      nullif(btrim(pay.app_version), ''),
      public.admin_purchase_app_version(pay.user_id, coalesce(pay.paid_at, pay.created_at), null)
    ) as app_version,
    public.admin_coin_purchase_number(pay.user_id, pay.id, pay.paid_at, pay.created_at) as purchase_number,
    case when coalesce(n.data ->> 'body', '') ilike '% coins' then 'en' else 'tr' end as body_lang
  from public.notifications n
  join public.payments pay on pay.id::text = n.data ->> 'payment_id'
  where n.kind = 'system'
    and n.data ->> 'source' = 'admin_alert'
    and n.data ->> 'event' = 'coin_purchase_paid'
    and (n.data -> 'purchase_number') is null
)
update public.notifications n
set data = n.data || jsonb_build_object(
  'body',
  concat_ws(
    chr(10),
    nullif(t.old_data ->> 'body', ''),
    public.admin_coin_purchase_meta_line(t.body_lang, t.app_version, t.platform, t.purchase_number)
  ),
  'app_version', t.app_version,
  'platform_label', public.admin_coin_platform_label(t.platform),
  'purchase_number', t.purchase_number
)
from targets t
where n.id = t.notification_id;

-- ---------------------------------------------------------------------------
-- 6) Sahiplik ve yetkiler.
-- ---------------------------------------------------------------------------
alter function public.admin_coin_platform_label(text) owner to postgres;
alter function public.admin_coin_ordinal_en(integer) owner to postgres;
alter function public.admin_coin_purchase_meta_line(text, text, text, integer) owner to postgres;
alter function public.admin_purchase_app_version(uuid, timestamptz, text) owner to postgres;
alter function public.admin_coin_purchase_number(uuid, uuid, timestamptz, timestamptz) owner to postgres;
alter function public.payments_set_app_version(uuid, uuid, text) owner to postgres;
alter function public.notify_admin_coin_purchase() owner to postgres;

revoke all on function public.admin_coin_platform_label(text) from public, anon, authenticated;
revoke all on function public.admin_coin_ordinal_en(integer) from public, anon, authenticated;
revoke all on function public.admin_coin_purchase_meta_line(text, text, text, integer) from public, anon, authenticated;
revoke all on function public.admin_purchase_app_version(uuid, timestamptz, text) from public, anon, authenticated;
revoke all on function public.admin_coin_purchase_number(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.payments_set_app_version(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.notify_admin_coin_purchase() from public, anon, authenticated;

grant execute on function public.admin_coin_platform_label(text) to service_role;
grant execute on function public.admin_coin_ordinal_en(integer) to service_role;
grant execute on function public.admin_coin_purchase_meta_line(text, text, text, integer) to service_role;
grant execute on function public.admin_purchase_app_version(uuid, timestamptz, text) to service_role;
grant execute on function public.admin_coin_purchase_number(uuid, uuid, timestamptz, timestamptz) to service_role;
grant execute on function public.payments_set_app_version(uuid, uuid, text) to service_role;
grant execute on function public.notify_admin_coin_purchase() to service_role;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270630000000', 'coin_purchase_alert_version_ordinal')
on conflict (version) do nothing;

commit;
