-- 20270228870002_person_account_exclusions.sql
-- Ajans kimliği — yığın 3/3: "kişi olmayan" dışlamaları (kayıt yan etkileri).
--
-- Canlıda rewards.welcome_bonus 2026-12-23 18:41'de tekrar açıldı; bu, agency_identity_create
-- içindeki savunma kapısını (welcome_bonus_enabled_for_agency_identity) tetikledi ve provizyon
-- canlıda reddedildi. Kalıcı çözüm: hoş geldin bonusu, kişisel hoş geldin e-postası,
-- acquisition/attribution kaydı ve referral davet kodu üretimi yalnızca GERÇEK KİŞİ hesaplar için
-- çalışır. Bu dosya gövdeyi canlı pg_get_functiondef çıktısından aynen kopyalar ve yalnızca
-- account_is_agency_identity kapısını ekler; miktar, oran veya mevcut bakiye mantığı değişmez.
--
-- Neden account_is_person yetmez: auth.users INSERT anında agencies.agency_user_id hâlâ
-- bağlanmamıştır, bu yüzden kimlik bağlantısına bakan account_is_person "kişi" der. Kapı bu yüzden
-- kayıt anındaki raw_user_meta_data->>'account_kind' = 'agency' işaretini de okur.
--
-- Not: WHEN (tetikleyici koşulu) kullanılmadı çünkü tetikleyici koşulu çağıran rol
-- (supabase_auth_admin) hesabıyla değerlendirilir ve kapı fonksiyonları için EXECUTE yetkisi yoktur;
-- kapı SECURITY DEFINER gövdelerinin içinde, fonksiyon sahibi yetkisiyle çalışır.

-- Yardimci: "bu hesap bir ajans kimligi mi?" — hem kimlik baglantidan hem de
-- kayit anindaki auth.meta isaretinden anlasilir. auth.users INSERT sirasinda
-- agencies.agency_user_id henuz baglanmadigi icin tek basina account_is_person yetmez;
-- canlida gorulen welcome_bonus_enabled_for_agency_identity hatasinin kok nedeni budur.
create or replace function public.account_is_agency_identity(
  p_user_id uuid,
  p_meta jsonb default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_user_id is not null and (
    coalesce(p_meta->>'account_kind', '') = 'agency'
    or exists (select 1 from public.agencies a where a.agency_user_id = p_user_id)
    or coalesce((select pp.role from public.profiles_private pp where pp.user_id = p_user_id),
                'user'::public.account_role) = 'agency'::public.account_role
  );
$$;

revoke all on function public.account_is_agency_identity(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.account_is_agency_identity(uuid, jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.credit_welcome_bonus(p_user_id uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_amount constant bigint := 60;
  v_wallet public.coin_wallets;
  v_key text := 'welcome_bonus:' || p_user_id::text;
begin
  if p_user_id is null then
    return 0;
  end if;

  -- Kişi olmayan hesap (ajans kimliği) hoş geldin bonusu almaz. Kalıcı kapı: doğrudan
  -- çağrılarda (admin RPC dahil) de geçerli. Miktar/defter mantığına dokunulmaz.
  if public.account_is_agency_identity(p_user_id,
       (select u.raw_user_meta_data from auth.users u where u.id = p_user_id)) then
    return 0;
  end if;

  if not exists (
    select 1
    from public.feature_controls
    where feature_key = 'rewards.welcome_bonus'
      and enabled = true
  ) then
    return 0;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  select * into v_wallet
  from public.coin_wallets
  where user_id = p_user_id
  for update;

  if not found then
    return 0;
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, idempotency_key
  )
  values (
    p_user_id, 'welcome_bonus', 'bonus', v_amount,
    v_wallet.bonus_coins, v_wallet.bonus_coins + v_amount,
    'completed', v_key
  )
  on conflict (idempotency_key) do nothing;

  if found then
    update public.coin_wallets
    set bonus_coins = bonus_coins + v_amount,
        updated_at = now()
    where user_id = p_user_id;
    return v_amount;
  end if;

  return 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user_welcome_bonus()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  -- Ajans kimliği kayıt akışı kişisel bonus/e-posta üretmez.
  if public.account_is_agency_identity(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  perform public.credit_welcome_bonus(new.id);
  return new;
exception when others then
  -- Hediye kaydı kayıt akışını engellemez.
  raise warning 'welcome bonus failed for %: %', new.id, sqlerrm;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.tg_auth_user_welcome_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_name text;
  v_subject text := 'Welcome to Sigo — we''re so happy to have you!';
  v_body text := $body$Welcome to Sigo — we're so happy to have you with us!

Sigo is where real conversations, new connections and fun moments come together. We're glad you joined our community.

Here are a few things you can do right away:
- Discover people: meet new people from around the world and find conversations that match your vibe.
- Private messages with translation: keep the conversation going, even across languages.
- Video and voice calls: turn a good chat into a face-to-face moment with consent-first video and voice calls.
- Share moments: post photos and updates so people can get to know the real you.

Make your profile stand out:
- Add a clear profile photo. Profiles with a photo appear higher in Discover, so a clear first photo makes it easier for people to say hello.
- Complete identity verification. Verified profiles show a verification badge, and verification helps keep Sigo safe for everyone.
- Be respectful and use the report and block tools if anything feels off.

Explore Sigo: https://sigochat.com

Welcome to the Sigo family,
Sigo Management

Sigo is for adults 18+.$body$;
begin
  -- Ajans kimliğine kişisel "hoş geldin" e-postası gönderilmez.
  if public.account_is_agency_identity(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  if new.deleted_at is not null then
    return new;
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return new;
  end if;
  if exists (
    select 1 from public.email_unsubscribes s where s.email = v_email
  ) then
    return new;
  end if;

  v_name := nullif(btrim(concat_ws(' ',
    coalesce(new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'given_name'),
    new.raw_user_meta_data ->> 'last_name'
  )), '');
  if v_name is null then
    v_name := nullif(btrim(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    )), '');
  end if;

  begin
    insert into public.user_email_outbox (
      user_id, recipient_email, recipient_name,
      subject, body_text, body_html, kind
    )
    values (
      new.id, v_email, v_name,
      v_subject, v_body, null, 'welcome'
    )
    on conflict do nothing;
  exception
    when others then
      raise warning 'welcome email queue failed for %: %', new.id, sqlerrm;
  end;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.capture_acquisition_from_auth()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_host text;
  v_cls  jsonb;
begin
  -- Ajans kimliği kayıt/attribution hunisine kişi olarak girmez.
  if public.account_is_agency_identity(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  v_host := nullif(btrim(coalesce(v_meta->>'referrer', '')), '');
  v_cls  := public.acquisition_classify(
    v_host,
    nullif(btrim(coalesce(v_meta->>'utm_source', '')), ''),
    nullif(btrim(coalesce(v_meta->>'utm_medium', '')), '')
  );

  insert into public.user_acquisition as a (
    user_id, landing_path, referrer, referrer_host,
    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
    agency_code, invite_code, install_referrer, platform, signup_provider,
    channel, sub_channel, captured_via, created_at, updated_at
  )
  values (
    new.id,
    left(nullif(btrim(coalesce(v_meta->>'landing_path', '')), ''), 200),
    left(v_host, 500),
    left(v_cls->>'referrer_host', 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_source', '')), ''), 60),
    left(nullif(btrim(coalesce(v_meta->>'utm_medium', '')), ''), 60),
    left(nullif(btrim(coalesce(v_meta->>'utm_campaign', '')), ''), 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_content', '')), ''), 120),
    left(nullif(btrim(coalesce(v_meta->>'utm_term', '')), ''), 120),
    upper(left(nullif(btrim(coalesce(v_meta->>'agency_code', '')), ''), 24)),
    upper(left(nullif(btrim(coalesce(v_meta->>'invite_code', '')), ''), 24)),
    left(nullif(btrim(coalesce(v_meta->>'install_referrer', '')), ''), 1000),
    lower(left(nullif(btrim(coalesce(v_meta->>'platform', '')), ''), 20)),
    nullif(btrim(coalesce(new.raw_app_meta_data->>'provider', '')), ''),
    coalesce(v_cls->>'channel', 'unknown'),
    nullif(v_cls->>'sub_channel', ''),
    'auth_metadata',
    now(),
    now()
  )
  on conflict (user_id) do nothing;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.referral_on_auth_user_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  -- Ajans kimliğine davet kodu / referral kaydı üretilmez.
  if public.account_is_agency_identity(new.id, new.raw_user_meta_data) then
    return new;
  end if;
  perform public.referral_refresh_invite(new.id, false);
  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228870002', 'person_account_exclusions')
on conflict (version) do update set name = excluded.name;
