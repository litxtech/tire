begin;

-- ---------------------------------------------------------------------------
-- VIP özel kapak fotoğrafı + 2 günlük yenileme bekleme süresi
--
-- 1) VIP üyeler kendi kapak fotoğraflarını yükleyebilir. Kapak nesnesi R2'de
--    kullanıcının kendi avatars/<uid>/ klasöründe tutulur; adres/anahtar
--    çifti yalnızca RPC ile yazılan vip_profile_covers tablosunda saklanır.
--    Herkese açık profilde kapak yalnızca aktif VIP + vip_themes yetkisi
--    varken (get_vip_flags / get_my_vip_status) döner; VIP bitince kapak,
--    tema ve VIP çerçevesi otomatik olarak geri alınır.
--
-- 2) VIP süresi dolduktan sonra 2 günlük yenileme bekleme süresi uygulanır.
--    vip_active_for bu 2 günü kapsar; mağaza "expired" bildirimi geldiğinde
--    abonelik hemen kapatılmaz, grace_period olarak işaretlenir. Süre
--    yenilenirse ayrıcalıklar kesintisiz devam eder; 2 gün sonunda hâlâ
--    yenilenmemişse cron aboneliği expired yapar ve tüm VIP görünür
--    ayrıcalıklarını (kapak, tema, VIP çerçevesi) temizler.
-- ---------------------------------------------------------------------------

create table if not exists public.vip_profile_covers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  cover_url text not null check (char_length(cover_url) between 8 and 1000),
  cover_key text not null check (char_length(cover_key) between 3 and 500),
  updated_at timestamptz not null default now()
);

alter table public.vip_profile_covers enable row level security;
revoke all on public.vip_profile_covers from public, anon, authenticated;

drop trigger if exists vip_profile_covers_set_updated_at on public.vip_profile_covers;
create trigger vip_profile_covers_set_updated_at
before update on public.vip_profile_covers
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Yardımcılar
-- ---------------------------------------------------------------------------

create or replace function public.vip_grace_until(p_expires_at timestamptz)
returns timestamptz
language sql
immutable
as $$
  select case
    when p_expires_at is null then null
    else p_expires_at + interval '2 days'
  end;
$$;

create or replace function public.vip_clear_profile_benefits(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_uid is null then
    return;
  end if;
  -- Kullanıcının başka bir aktif (veya bekleme süresindeki) aboneliği varsa
  -- dokunma; erişim tamamen kesildiğinde görünür VIP ayrıcalıklarını temizle.
  if public.vip_active_for(p_uid) then
    return;
  end if;

  delete from public.vip_profile_covers where user_id = p_uid;

  update public.profiles
  set profile_theme = null
  where id = p_uid
    and profile_theme is not null;

  update public.profiles p
  set equipped_frame_id = null
  where p.id = p_uid
    and exists (
      select 1
      from public.avatar_frames f
      where f.id = p.equipped_frame_id
        and f.vip_only
    );
end;
$$;

revoke all on function public.vip_clear_profile_benefits(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Aktiflik: bitiş tarihinden sonraki 2 gün de ayrıcalıklı sayılır.
-- ---------------------------------------------------------------------------

create or replace function public.vip_active_for(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_uid is not null and exists (
    select 1
    from public.vip_subscriptions s
    where s.user_id = p_uid
      and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
      and public.vip_grace_until(s.expires_at) > now()
  );
$$;

revoke all on function public.vip_active_for(uuid) from public;
grant execute on function public.vip_active_for(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Toplu rozet / tema / kapak çözümü. Dönüş tipi değiştiği için yeniden kurulur.
-- ---------------------------------------------------------------------------

drop function if exists public.get_vip_flags(uuid[]);

create function public.get_vip_flags(p_user_ids uuid[])
returns table (
  user_id uuid,
  is_vip boolean,
  show_badge boolean,
  profile_theme text,
  cover_url text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with ids as (
    select distinct t.user_id
    from unnest((coalesce(p_user_ids, '{}'::uuid[]))[1:100]) as t(user_id)
  ),
  flags as (
    select
      i.user_id,
      public.vip_active_for(i.user_id) as is_vip,
      public.vip_entitled(i.user_id, 'vip_badge') as show_badge,
      public.vip_entitled(i.user_id, 'vip_themes') as show_theme
    from ids i
  )
  select
    f.user_id,
    f.is_vip,
    f.show_badge,
    case when f.show_theme then p.profile_theme else null end,
    case when f.show_theme then c.cover_url else null end
  from flags f
  join public.profiles p on p.id = f.user_id
  left join public.vip_profile_covers c on c.user_id = f.user_id;
$$;

revoke all on function public.get_vip_flags(uuid[]) from public;
grant execute on function public.get_vip_flags(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Kapak fotoğrafı yazma / kaldırma (yalnızca kullanıcının kendi hesabı)
-- ---------------------------------------------------------------------------

create or replace function public.set_my_vip_cover(p_url text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_url text := btrim(coalesce(p_url, ''));
  v_key text := btrim(coalesce(p_key, ''));
  v_previous_key text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.vip_entitled(v_uid, 'vip_themes') then
    raise exception 'vip_required' using errcode = '42501';
  end if;
  if v_url !~ '^https://' or char_length(v_url) > 1000 then
    raise exception 'invalid_cover' using errcode = '22023';
  end if;
  if v_key not like 'avatars/' || v_uid::text || '/%'
     or char_length(v_key) > 500
     or position('..' in v_key) > 0 then
    raise exception 'invalid_cover_key' using errcode = '22023';
  end if;

  select c.cover_key into v_previous_key
  from public.vip_profile_covers c
  where c.user_id = v_uid;

  insert into public.vip_profile_covers (user_id, cover_url, cover_key, updated_at)
  values (v_uid, v_url, v_key, now())
  on conflict (user_id) do update set
    cover_url = excluded.cover_url,
    cover_key = excluded.cover_key,
    updated_at = now();

  return jsonb_build_object(
    'cover_url', v_url,
    'cover_key', v_key,
    'previous_cover_key', v_previous_key
  );
end;
$$;

revoke all on function public.set_my_vip_cover(text, text) from public;
grant execute on function public.set_my_vip_cover(text, text) to authenticated;

create or replace function public.clear_my_vip_cover()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_key text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  delete from public.vip_profile_covers
  where user_id = v_uid
  returning cover_key into v_key;

  return jsonb_build_object('cover_key', v_key);
end;
$$;

revoke all on function public.clear_my_vip_cover() from public;
grant execute on function public.clear_my_vip_cover() to authenticated;

-- ---------------------------------------------------------------------------
-- Mağaza doğrulama sonrası abonelik yazımı (service_role)
-- ---------------------------------------------------------------------------

create or replace function public.vip_apply_store_subscription(
  p_user_id uuid,
  p_platform text,
  p_product_code text,
  p_store_transaction_id text,
  p_original_transaction_id text default null,
  p_status text default 'active',
  p_expires_at timestamptz default null,
  p_started_at timestamptz default now(),
  p_auto_renew boolean default true,
  p_environment text default 'production',
  p_country_code text default null,
  p_currency text default null,
  p_price_minor integer default null,
  p_raw jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_claims_role text := coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  );
  v_product public.vip_products;
  v_existing public.vip_subscriptions;
  v_sub public.vip_subscriptions;
  v_status text := lower(coalesce(p_status, 'active'));
  v_auto_renew boolean := p_auto_renew;
  v_grace_transition boolean := false;
  v_expires timestamptz;
  v_event text;
  v_dedupe text;
  v_price integer;
  v_currency text;
  v_country text;
  v_is_vip boolean;
  v_replaced integer := 0;
begin
  if v_claims_role not in ('', 'service_role') then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;
  if p_platform not in ('apple', 'google', 'web') then
    raise exception 'invalid_platform' using errcode = '22023';
  end if;
  if v_status not in (
    'trialing', 'active', 'grace_period', 'billing_retry',
    'cancelled', 'expired', 'refunded', 'revoked'
  ) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if p_store_transaction_id is null or char_length(p_store_transaction_id) < 3 then
    raise exception 'invalid_transaction' using errcode = '22023';
  end if;

  select * into v_product
  from public.vip_products
  where code = p_product_code and is_active
  limit 1;
  if not found then
    raise exception 'unknown_product' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtext('vip:' || p_platform || ':' || p_store_transaction_id));

  select * into v_existing
  from public.vip_subscriptions
  where platform = p_platform and store_transaction_id = p_store_transaction_id;

  if found and v_existing.user_id <> p_user_id then
    raise exception 'subscription_owned_by_other' using errcode = '42501';
  end if;

  v_expires := coalesce(p_expires_at, now());
  if v_status in ('refunded', 'revoked') then
    v_expires := least(v_expires, now());
  elsif v_existing.id is not null
        and v_status in ('active', 'trialing', 'grace_period', 'cancelled', 'expired')
        and v_existing.expires_at > v_expires then
    -- Eski bir mağaza olayı yenilemeyi geriye saramaz.
    v_expires := v_existing.expires_at;
  end if;

  -- Mağaza "expired" bildirimi ayrıcalıkları hemen kapatmaz: bitiş
  -- tarihinden sonraki 2 günlük yenileme bekleme süresi boyunca devam eder.
  -- İade/iptal ise anında kesilir; sırası bozulmuş eski expired olayı
  -- mevcut yenilenmiş/kapalı durumu ezmez.
  if v_status = 'expired' then
    if v_existing.id is not null
       and v_existing.status in ('trialing', 'active', 'grace_period', 'cancelled')
       and v_existing.expires_at > now() then
      v_status := v_existing.status;
      v_auto_renew := v_existing.auto_renew;
    elsif v_existing.id is not null
          and v_existing.status in ('refunded', 'revoked') then
      v_status := v_existing.status;
      v_auto_renew := v_existing.auto_renew;
    elsif public.vip_grace_until(v_expires) > now() then
      v_status := 'grace_period';
      v_auto_renew := false;
      v_grace_transition := true;
    end if;
  end if;

  if v_status = 'active' and not coalesce(v_auto_renew, true) and v_expires > now() then
    v_status := 'cancelled';
  end if;

  v_country := nullif(upper(btrim(coalesce(p_country_code, ''))), '');
  v_currency := nullif(upper(btrim(coalesce(p_currency, ''))), '');
  v_price := p_price_minor;

  if v_price is null or v_currency is null then
    select pri.price_minor, pri.currency
    into v_price, v_currency
    from public.vip_prices pri
    where pri.product_id = v_product.id
      and pri.is_active
      and pri.country_code = coalesce(v_country, '*')
    limit 1;

    if v_price is null then
      select pri.price_minor, pri.currency
      into v_price, v_currency
      from public.vip_prices pri
      where pri.product_id = v_product.id and pri.is_active and pri.country_code = '*'
      limit 1;
    end if;
  end if;

  if v_country is null then
    select p.country_code::text into v_country
    from public.profiles p where p.id = p_user_id;
  end if;

  -- Aynı kullanıcı için başka bir aktif/yenileme bekleyen abonelik varsa yeni
  -- kayıttan ÖNCE kapatılır; tek aktif abonelik kısıtı korunur.
  if v_status in ('trialing', 'active', 'grace_period') and v_expires > now() then
    update public.vip_subscriptions s
    set status = 'expired',
        expires_at = now(),
        auto_renew = false,
        cancelled_at = coalesce(s.cancelled_at, now()),
        last_verified_at = now()
    where s.user_id = p_user_id
      and s.id <> coalesce(v_existing.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and s.status in ('trialing', 'active', 'grace_period')
      and public.vip_grace_until(s.expires_at) > now();

    get diagnostics v_replaced = row_count;
  end if;

  if v_existing.id is null then
    v_event := case when v_grace_transition then null else 'started' end;

    insert into public.vip_subscriptions
      (user_id, product_id, platform, store_transaction_id, original_transaction_id,
       status, environment, country_code, currency, price_minor,
       started_at, expires_at, auto_renew, cancelled_at, last_verified_at)
    values
      (p_user_id, v_product.id, p_platform, p_store_transaction_id,
       coalesce(p_original_transaction_id, p_store_transaction_id),
       v_status, case when p_environment = 'sandbox' then 'sandbox' else 'production' end,
       v_country, v_currency, v_price,
       coalesce(p_started_at, now()), v_expires, coalesce(v_auto_renew, true),
       case when v_status = 'cancelled' then now() else null end, now())
    returning * into v_sub;

    v_dedupe := 'started:' || v_sub.id::text;
  else
    v_sub := v_existing;

    if v_status in ('refunded', 'revoked') and v_existing.status <> v_status then
      v_event := v_status;
    elsif v_status = 'billing_retry' and v_existing.status <> 'billing_retry' then
      v_event := 'payment_failed';
    elsif v_status in ('active', 'trialing', 'grace_period')
          and not v_grace_transition
          and v_existing.status in ('expired', 'billing_retry', 'revoked', 'refunded', 'cancelled') then
      v_event := 'reactivated';
    elsif v_status in ('active', 'trialing', 'grace_period')
          and not v_grace_transition
          and v_existing.status in ('active', 'trialing', 'grace_period')
          and v_expires > v_existing.expires_at + interval '1 minute' then
      v_event := 'renewed';
    elsif v_status = 'cancelled' and v_existing.status <> 'cancelled' then
      v_event := 'cancelled';
    elsif v_status = 'expired' and v_existing.status <> 'expired' then
      v_event := 'expired';
    end if;

    update public.vip_subscriptions set
      product_id = v_product.id,
      original_transaction_id = coalesce(v_existing.original_transaction_id, p_original_transaction_id, p_store_transaction_id),
      status = v_status,
      environment = case when p_environment = 'sandbox' then 'sandbox' else 'production' end,
      country_code = coalesce(v_country, v_existing.country_code),
      currency = coalesce(v_currency, v_existing.currency),
      price_minor = coalesce(v_price, v_existing.price_minor),
      started_at = least(v_existing.started_at, coalesce(p_started_at, v_existing.started_at)),
      expires_at = v_expires,
      auto_renew = coalesce(v_auto_renew, v_existing.auto_renew),
      cancelled_at = case
        when v_status = 'cancelled' then coalesce(v_existing.cancelled_at, now())
        when v_status in ('active', 'trialing', 'grace_period') then null
        else v_existing.cancelled_at
      end,
      last_verified_at = now()
    where id = v_existing.id
    returning * into v_sub;

    v_dedupe := case
      when v_event = 'renewed' then 'renewed:' || v_sub.id::text || ':' || extract(epoch from v_expires)::bigint::text
      when v_event = 'reactivated' then 'reactivated:' || v_sub.id::text || ':' || extract(epoch from v_expires)::bigint::text
      when v_event = 'cancelled' then 'cancelled:' || v_sub.id::text || ':' || extract(epoch from v_expires)::bigint::text
      when v_event = 'payment_failed' then 'failed:' || v_sub.id::text || ':' || to_char(now(), 'YYYYMMDD')
      when v_event in ('refunded', 'revoked', 'expired') then v_event || ':' || v_sub.id::text
      else 'event:' || v_sub.id::text || ':' || extract(epoch from now())::bigint::text
    end;
  end if;

  -- Eski plan kapatıldıysa iç olay kaydı düşülür (kullanıcıya bildirim gitmez).
  if v_replaced > 0 then
    perform public.vip_emit_event(
      p_user_id, v_sub.id, 'replaced',
      'replaced:' || v_sub.id::text,
      jsonb_build_object('raw', coalesce(p_raw, '{}'::jsonb))
    );
  end if;

  if v_event is not null
     and v_event in ('started', 'renewed', 'payment_failed', 'cancelled', 'reactivated', 'refunded', 'revoked', 'expired') then
    perform public.vip_emit_event(
      p_user_id, v_sub.id, v_event, v_dedupe,
      jsonb_build_object(
        'platform', p_platform,
        'environment', p_environment,
        'raw', coalesce(p_raw, '{}'::jsonb)
      )
    );
  end if;

  -- İade/iptal veya bekleme süresi dolmuş terminal durumda görünür VIP
  -- ayrıcalıkları (kapak, tema, VIP çerçevesi) temizlenir.
  if v_status in ('refunded', 'revoked', 'expired') then
    perform public.vip_clear_profile_benefits(p_user_id);
  end if;

  v_is_vip := public.vip_active_for(p_user_id);

  return jsonb_build_object(
    'ok', true,
    'is_vip', v_is_vip,
    'event', v_event,
    'subscription', jsonb_build_object(
      'id', v_sub.id,
      'status', v_sub.status,
      'expires_at', v_sub.expires_at,
      'grace_until', public.vip_grace_until(v_sub.expires_at),
      'auto_renew', v_sub.auto_renew,
      'product_code', v_product.code
    )
  );
end;
$$;

revoke all on function public.vip_apply_store_subscription(
  uuid, text, text, text, text, text, timestamptz, timestamptz,
  boolean, text, text, text, integer, jsonb
) from public, anon, authenticated;
grant execute on function public.vip_apply_store_subscription(
  uuid, text, text, text, text, text, timestamptz, timestamptz,
  boolean, text, text, text, integer, jsonb
) to service_role;

-- ---------------------------------------------------------------------------
-- Cron: bekleme süresi biten abonelikleri kapatır; bitmek üzere olanlara
-- hatırlatma gönderir.
-- ---------------------------------------------------------------------------

create or replace function public.vip_process_expirations()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_claims_role text := coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  );
  v_sub public.vip_subscriptions;
  v_expired integer := 0;
  v_reminded integer := 0;
  v_reminder_days integer;
begin
  if v_claims_role not in ('', 'service_role') then
    raise exception 'service_role_required' using errcode = '42501';
  end if;

  select coalesce(expiry_reminder_days, 3) into v_reminder_days
  from public.vip_settings where id = 1;
  v_reminder_days := coalesce(v_reminder_days, 3);

  for v_sub in
    select * from public.vip_subscriptions
    where (
        status in ('trialing', 'active', 'grace_period', 'cancelled')
        and public.vip_grace_until(expires_at) <= now()
      )
      or (status = 'billing_retry' and expires_at <= now())
  loop
    update public.vip_subscriptions
    set status = 'expired', auto_renew = false, last_verified_at = now()
    where id = v_sub.id;

    if public.vip_emit_event(
      v_sub.user_id, v_sub.id, 'expired', 'expired:' || v_sub.id::text, '{}'::jsonb
    ) then
      v_expired := v_expired + 1;
    end if;

    perform public.vip_clear_profile_benefits(v_sub.user_id);
  end loop;

  for v_sub in
    select * from public.vip_subscriptions
    where status in ('trialing', 'active', 'grace_period', 'cancelled')
      and expires_at > now()
      and public.vip_grace_until(expires_at) > now()
      and expires_at <= now() + make_interval(days => v_reminder_days)
  loop
    if public.vip_emit_event(
      v_sub.user_id, v_sub.id, 'expiring',
      'expiring:' || v_sub.id::text || ':' || extract(epoch from v_sub.expires_at)::bigint::text,
      jsonb_build_object('expires_at', v_sub.expires_at, 'auto_renew', v_sub.auto_renew)
    ) then
      v_reminded := v_reminded + 1;
    end if;
  end loop;

  return jsonb_build_object('expired', v_expired, 'reminded', v_reminded);
end;
$$;

revoke all on function public.vip_process_expirations() from public, anon, authenticated;
grant execute on function public.vip_process_expirations() to service_role;

-- ---------------------------------------------------------------------------
-- Kendi üyelik durumu
-- ---------------------------------------------------------------------------

create or replace function public.get_my_vip_status()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.vip_subscriptions;
  v_effective text := 'none';
  v_is_vip boolean := false;
  v_grace_until timestamptz;
  v_cover_url text;
  v_products jsonb;
  v_entitlements jsonb;
  v_history jsonb;
  v_theme text;
  v_flipped integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.vip_subscriptions
  set status = 'expired', auto_renew = false
  where user_id = v_uid
    and (
      (status in ('trialing', 'active', 'grace_period', 'cancelled')
        and public.vip_grace_until(expires_at) <= now())
      or (status = 'billing_retry' and expires_at <= now())
    );
  get diagnostics v_flipped = row_count;
  if v_flipped > 0 then
    perform public.vip_clear_profile_benefits(v_uid);
  end if;

  select * into v_sub
  from public.vip_subscriptions s
  where s.user_id = v_uid
  order by
    (
      (s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        and public.vip_grace_until(s.expires_at) > now())
      or (s.status = 'billing_retry' and s.expires_at > now())
    ) desc,
    s.expires_at desc
  limit 1;

  if v_sub.id is not null then
    v_effective := v_sub.status;
    v_is_vip := v_sub.status in ('trialing', 'active', 'grace_period', 'cancelled')
      and public.vip_grace_until(v_sub.expires_at) > now();
    if v_is_vip then
      v_grace_until := public.vip_grace_until(v_sub.expires_at);
      if v_sub.expires_at <= now() then
        v_effective := 'grace_period';
      end if;
    end if;
  end if;

  select p.profile_theme into v_theme from public.profiles p where p.id = v_uid;

  if v_is_vip and public.vip_entitled(v_uid, 'vip_themes') then
    select c.cover_url into v_cover_url
    from public.vip_profile_covers c
    where c.user_id = v_uid;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', pr.code,
    'display_name', pr.display_name,
    'billing_period', pr.billing_period,
    'apple_product_id', pr.apple_product_id,
    'google_product_id', pr.google_product_id,
    'web_product_id', pr.web_product_id,
    'sort_order', pr.sort_order,
    'prices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country_code', pri.country_code,
        'currency', pri.currency,
        'price_minor', pri.price_minor
      ) order by (pri.country_code = '*'), pri.country_code)
      from public.vip_prices pri
      where pri.product_id = pr.id and pri.is_active
    ), '[]'::jsonb)
  ) order by pr.sort_order), '[]'::jsonb)
  into v_products
  from public.vip_products pr
  where pr.is_active;

  select coalesce(jsonb_agg(e.code order by e.code), '[]'::jsonb)
  into v_entitlements
  from public.vip_entitlements e
  where e.is_enabled and v_is_vip;

  select coalesce(jsonb_agg(jsonb_build_object(
    'event_type', h.event_type,
    'created_at', h.created_at,
    'product_code', h.product_code,
    'platform', h.platform
  ) order by h.created_at desc), '[]'::jsonb)
  into v_history
  from (
    select * from public.vip_events
    where user_id = v_uid
    order by created_at desc
    limit 20
  ) h;

  return jsonb_build_object(
    'is_vip', v_is_vip,
    'status', v_effective,
    'server_now', now(),
    'profile_theme', v_theme,
    'cover_url', v_cover_url,
    'grace_until', v_grace_until,
    'subscription', case when v_sub.id is null then null else jsonb_build_object(
      'id', v_sub.id,
      'product_code', (select pr.code from public.vip_products pr where pr.id = v_sub.product_id),
      'product_name', (select pr.display_name from public.vip_products pr where pr.id = v_sub.product_id),
      'billing_period', (select pr.billing_period from public.vip_products pr where pr.id = v_sub.product_id),
      'platform', v_sub.platform,
      'status', v_effective,
      'started_at', v_sub.started_at,
      'expires_at', v_sub.expires_at,
      'grace_until', case
        when v_sub.status in ('trialing', 'active', 'grace_period', 'cancelled')
          then public.vip_grace_until(v_sub.expires_at)
        else null
      end,
      'auto_renew', v_sub.auto_renew,
      'cancelled_at', v_sub.cancelled_at,
      'price_minor', v_sub.price_minor,
      'currency', v_sub.currency,
      'country_code', v_sub.country_code
    ) end,
    'entitlements', v_entitlements,
    'products', v_products,
    'history', v_history
  );
end;
$$;

revoke all on function public.get_my_vip_status() from public;
grant execute on function public.get_my_vip_status() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin uçları: aktif sayımları ve efektif durum bekleme süresini kapsar.
-- ---------------------------------------------------------------------------

create or replace function public.admin_vip_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.admin_require('vip.view');

  select jsonb_build_object(
    'total', (select count(*) from public.vip_subscriptions),
    'active', (
      select count(*) from public.vip_subscriptions s
      where s.status in ('trialing', 'active', 'grace_period')
        and public.vip_grace_until(s.expires_at) > now()
    ),
    'trialing', (
      select count(*) from public.vip_subscriptions s
      where s.status = 'trialing' and public.vip_grace_until(s.expires_at) > now()
    ),
    'grace', (
      select count(*) from public.vip_subscriptions s
      where s.status = 'grace_period' and public.vip_grace_until(s.expires_at) > now()
    ),
    'billing_retry', (
      select count(*) from public.vip_subscriptions s
      where s.status = 'billing_retry' and s.expires_at > now()
    ),
    'cancelled', (
      select count(*) from public.vip_subscriptions s
      where s.status = 'cancelled' and public.vip_grace_until(s.expires_at) > now()
    ),
    'expired', (select count(*) from public.vip_subscriptions where status = 'expired'),
    'refunded_revoked', (
      select count(*) from public.vip_subscriptions where status in ('refunded', 'revoked')
    ),
    'monthly_active', (
      select count(*) from public.vip_subscriptions s
      join public.vip_products pr on pr.id = s.product_id
      where pr.billing_period = 'month'
        and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        and public.vip_grace_until(s.expires_at) > now()
    ),
    'yearly_active', (
      select count(*) from public.vip_subscriptions s
      join public.vip_products pr on pr.id = s.product_id
      where pr.billing_period = 'year'
        and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        and public.vip_grace_until(s.expires_at) > now()
    ),
    'new_7d', (select count(*) from public.vip_events where event_type = 'started' and created_at > now() - interval '7 days'),
    'new_30d', (select count(*) from public.vip_events where event_type = 'started' and created_at > now() - interval '30 days'),
    'churn_30d', (
      select count(*) from public.vip_events
      where event_type in ('expired', 'refunded', 'revoked') and created_at > now() - interval '30 days'
    ),
    'by_platform', coalesce((
      select jsonb_agg(jsonb_build_object(
        'platform', t.platform,
        'count', t.cnt
      ) order by t.cnt desc)
      from (
        select platform, count(*) as cnt
        from public.vip_subscriptions
        where public.vip_grace_until(expires_at) > now()
          and status in ('trialing', 'active', 'grace_period', 'cancelled')
        group by platform
      ) t
    ), '[]'::jsonb),
    'by_country', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country_code', t.country_code,
        'count', t.cnt
      ) order by t.cnt desc)
      from (
        select coalesce(country_code, '??') as country_code, count(*) as cnt
        from public.vip_subscriptions
        where public.vip_grace_until(expires_at) > now()
          and status in ('trialing', 'active', 'grace_period', 'cancelled')
        group by coalesce(country_code, '??')
        order by count(*) desc
        limit 12
      ) t
    ), '[]'::jsonb),
    'revenue_by_currency', coalesce((
      select jsonb_agg(jsonb_build_object(
        'currency', t.currency,
        'active_count', t.active_count,
        'mrr_minor', t.mrr_minor
      ) order by t.mrr_minor desc)
      from (
        select
          coalesce(s.currency, 'USD') as currency,
          count(*) as active_count,
          sum(
            case when pr.billing_period = 'year'
              then coalesce(s.price_minor, 0) / 12.0
              else coalesce(s.price_minor, 0)
            end
          )::bigint as mrr_minor
        from public.vip_subscriptions s
        join public.vip_products pr on pr.id = s.product_id
        where public.vip_grace_until(s.expires_at) > now()
          and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        group by coalesce(s.currency, 'USD')
      ) t
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_vip_overview() from public;
grant execute on function public.admin_vip_overview() to authenticated;

create or replace function public.admin_list_vip_subscriptions(
  p_search text default null,
  p_status text default null,
  p_platform text default null,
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
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('vip.view');

  select count(*)
  into v_total
  from public.vip_subscriptions s
  join public.profiles pr on pr.id = s.user_id
  where (v_search is null
         or pr.username ilike '%' || v_search || '%'
         or pr.public_id ilike '%' || v_search || '%'
         or s.store_transaction_id ilike '%' || v_search || '%')
    and (nullif(p_status, '') is null
         or s.status = p_status
         or (p_status = 'active_effective'
             and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
             and public.vip_grace_until(s.expires_at) > now()));

  select coalesce(jsonb_agg(to_jsonb(t) order by t.expires_at desc, t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id, s.user_id, pr.username, pr.public_id, pr.avatar_url,
      pr.country_code as profile_country, s.status as stored_status,
      case
        when s.status in ('trialing', 'active', 'grace_period', 'cancelled')
             and public.vip_grace_until(s.expires_at) <= now() then 'expired'
        when s.status in ('trialing', 'active', 'cancelled') and s.expires_at <= now() then 'grace_period'
        else s.status
      end as status,
      s.platform, s.environment,
      p.code as product_code, p.display_name as product_name, p.billing_period,
      s.started_at, s.expires_at, s.auto_renew, s.cancelled_at,
      public.vip_grace_until(s.expires_at) as grace_until,
      s.price_minor, s.currency, s.country_code,
      s.last_verified_at, s.created_at,
      s.store_transaction_id, s.original_transaction_id
    from public.vip_subscriptions s
    join public.profiles pr on pr.id = s.user_id
    join public.vip_products p on p.id = s.product_id
    where (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or pr.public_id ilike '%' || v_search || '%'
           or s.store_transaction_id ilike '%' || v_search || '%')
      and (nullif(p_platform, '') is null or s.platform = p_platform)
      and (nullif(p_status, '') is null
           or s.status = p_status
           or (p_status = 'active_effective'
               and s.status in ('trialing', 'active', 'grace_period', 'cancelled')
               and public.vip_grace_until(s.expires_at) > now()))
    order by s.expires_at desc, s.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_vip_subscriptions(text, text, text, integer, integer) from public;
grant execute on function public.admin_list_vip_subscriptions(text, text, text, integer, integer) to authenticated;

notify pgrst, 'reload schema';

commit;
