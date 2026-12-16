-- Sigo guvenlik sertlestirme (denetim K2 / K3 / O7 / O8 / O9).
-- 1) Ic RPC'lerin anon/authenticated varsayilan EXECUTE izinlerini kaldirir.
-- 2) messaging_message_json icine katilimci kontrolu ekler.
-- 3) create_withdrawal_request acik talep yarisini advisory lock ile kapatir.
-- 4) record_referral_click IP turetmesini istek basliklarindan yapar.
-- 5) Finans kontrol tablolarinda RLS acar, varsayilan fonksiyon izinlerini kisitlar.

begin;

-- ---------------------------------------------------------------------------
-- 1) Mesaj JSON'u: yalnizca konusma katilimcilari veya servis cagrisi okuyabilir
-- ---------------------------------------------------------------------------
create or replace function public.messaging_message_json(p_message_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'id', m.id,
    'conversation_id', m.conversation_id,
    'sender_id', m.sender_id,
    'client_id', m.client_id,
    'body', case when m.deleted_for_all then null else m.body end,
    'kind', m.kind,
    'reply_to_id', m.reply_to_id,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', m.deleted_for_all,
    'created_at', m.created_at,
    'sender', jsonb_build_object(
      'id', m.sender_id,
      'username', coalesce(p.username, 'deleted-user'),
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'position', a.position,
        'metadata', a.metadata
      ) order by a.position, a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb) end,
    'reactions', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb) end,
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rc.user_id,
        'delivered_at', rc.delivered_at,
        'read_at', rc.read_at
      ))
      from public.message_receipts rc
      where rc.message_id = m.id
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_object_agg(t.language, t.body)
      from public.message_translations t
      where t.message_id = m.id
        and t.user_id = (select auth.uid())
    ), '{}'::jsonb)
  )
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  where m.id = p_message_id
    and (
      (select auth.uid()) is null
      or exists (
        select 1
        from public.conversation_participants cp
        where cp.conversation_id = m.conversation_id
          and cp.user_id = (select auth.uid())
      )
    );
$function$;

-- ---------------------------------------------------------------------------
-- 2) Ic RPC ACL sertlestirmesi
-- Not: Supabase fonksiyonlari olusturan role (postgres) PUBLIC'e ek olarak
-- anon/authenticated rollerine dogrudan EXECUTE verir; bu yuzden her iki rol
-- acikca revoke edilir ve yalnizca service_role'a grant edilir. Ic cagrilar
-- SECURITY DEFINER sahipligi (postgres) altinda calismaya devam eder.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  internal_names text[] := array[
    -- Finans / cagri faturalama / odeme
    'create_payment_record',
    'apply_payment_capture',
    'apply_payment_failure',
    'cancel_payment',
    'record_payment_event',
    'settle_call_charges',
    'finalize_accepted_call',
    'record_call_billing_heartbeat',
    'upsert_exchange_rate',
    'release_matured_earnings_internal',
    'ensure_finance_accounts',
    'handle_new_finance_accounts',
    'wallet_available_coins',
    'notify_finance',
    -- Finans kontrol oracle'lari
    'finance_profile_match',
    'finance_fee_lookup',
    -- Mesaj / medya
    'messaging_message_json',
    'queue_media_purge',
    -- Admin audit / avatar
    'admin_log',
    'sync_avatar_level_rewards',
    -- Ajans ic yardimcilari
    'agency_wallet_tx',
    'agency_record_referral_event',
    'agency_create_creator_commission',
    'agency_wallet_refresh',
    'agency_wallet_refresh_all',
    'agency_release_matured_commissions',
    'agency_resolve_plan',
    'agency_audit',
    'agency_notify',
    'agency_notify_admins',
    'agency_user_id_by_username',
    'agency_find_member',
    'agency_is_platform_admin',
    'agency_require_member',
    'agency_current_country',
    'agency_slugify',
    'agency_revenue_base',
    'agency_assert_writable',
    'agency_guard_agency_id',
    'agency_guard_agency_row',
    'agency_guard_creator_membership',
    'agency_guard_commission_insert'
  ];
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any(internal_names)
  loop
    execute format(
      'revoke all on function %s from public, anon, authenticated',
      r.sig
    );
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end;
$$;

-- Profil goruntuleme yalnizca oturumlu kullanicilar icin.
revoke all on function public.record_profile_view(uuid) from public, anon;
grant execute on function public.record_profile_view(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Cekim talebi: ayni kullanici icin es zamanli iki talep yarisini kapat
-- ---------------------------------------------------------------------------
create or replace function public.create_withdrawal_request(
  p_amount_minor integer,
  p_payout_method_id uuid,
  p_client_reference text
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_ref text := btrim(coalesce(p_client_reference, ''));
  v_settings public.finance_settings;
  v_wallet public.earnings_wallets;
  v_method public.payout_methods;
  v_req public.withdrawal_requests;
  v_payload jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  -- Ayni kullanicinin es zamanli cekim taleplerini siraya sokar; acik talep
  -- kontrolu ile cuzdan guncellemesi tek kritik bolgede kalir.
  perform pg_advisory_xact_lock(hashtextextended('withdrawal:' || v_uid::text, 0));

  if char_length(v_ref) not between 8 and 120 then
    raise exception 'invalid_client_reference';
  end if;

  -- Ayni istemci referansi ikinci kez para bloke etmez.
  select * into v_req
  from public.withdrawal_requests
  where user_id = v_uid and client_reference = v_ref;
  if found then
    return v_req;
  end if;

  if exists (
    select 1 from public.withdrawal_requests
    where user_id = v_uid
      and status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'withdrawal_already_open';
  end if;

  perform public.ensure_finance_accounts(v_uid);

  select * into v_settings from public.finance_settings where id = 1;

  if not exists (
    select 1 from public.kyc_verifications
    where user_id = v_uid and status = 'verified'
  ) then
    raise exception 'kyc_required';
  end if;
  if v_settings.payout_provider is null then
    raise exception 'payout_provider_not_configured';
  end if;
  if p_amount_minor is null or p_amount_minor < v_settings.min_withdrawal_minor then
    raise exception 'below_minimum_withdrawal';
  end if;
  if v_settings.max_withdrawal_minor is not null
     and p_amount_minor > v_settings.max_withdrawal_minor then
    raise exception 'above_maximum_withdrawal';
  end if;

  select * into v_wallet
  from public.earnings_wallets
  where user_id = v_uid
  for update;

  if not found or v_wallet.available_minor < p_amount_minor then
    raise exception 'insufficient_earnings';
  end if;

  select * into v_method
  from public.payout_methods
  where id = p_payout_method_id and user_id = v_uid and active
  for update;

  if not found then
    raise exception 'payout_method_not_found';
  end if;

  v_payload := jsonb_build_object(
    'method', v_method.method,
    'account_holder', v_method.account_holder,
    'bank_name', v_method.bank_name,
    'bank_country', v_method.bank_country,
    'currency', v_method.currency,
    'iban_masked', case when v_method.iban is not null
      then repeat('*', greatest(char_length(v_method.iban) - 4, 0)) || right(v_method.iban, 4)
      else null end,
    'account_last4', case when v_method.account_number is not null
      then right(v_method.account_number, 4) else null end
  );

  update public.earnings_wallets
  set available_minor = available_minor - p_amount_minor,
      in_transaction_minor = in_transaction_minor + p_amount_minor
  where user_id = v_uid;

  insert into public.withdrawal_requests (
    user_id, amount_minor, status, payout_method_id, payout_snapshot,
    client_reference, provider, provider_reference, failure_reason, requested_at
  )
  values (
    v_uid, p_amount_minor, 'pending', v_method.id, v_payload,
    v_ref, v_settings.payout_provider, null, null, now()
  )
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id
  )
  values (v_req.id, v_uid, 'requested', 'pending', v_uid);

  perform public.notify_finance(
    v_uid, 'withdrawal_requested',
    jsonb_build_object('withdrawal_id', v_req.id, 'amount_minor', v_req.amount_minor)
  );

  return v_req;
end;
$$;

revoke all on function public.create_withdrawal_request(integer, uuid, text) from public, anon;
grant execute on function public.create_withdrawal_request(integer, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Davet tiklama: IP'yi istek basliklarindan sunucu tarafinda turet
-- ---------------------------------------------------------------------------
create or replace function public.record_referral_click(
  p_code text,
  p_visitor_id text default null,
  p_platform text default null,
  p_user_agent text default null,
  p_ip_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_camp public.referral_campaigns;
  v_inviter uuid;
  v_inviter_status text;
  v_click public.referral_clicks;
  v_username text;
  v_avatar text;
  v_visitor text := nullif(left(btrim(coalesce(p_visitor_id, '')), 128), '');
  v_ip text := nullif(left(btrim(coalesce(p_ip_hash, '')), 128), '');
  v_headers jsonb;
  v_header_ip text;
begin
  if v_code !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  -- PostgREST istek basliklari: istemcinin gonderdigi p_ip_hash yerine
  -- altyapi tarafindan eklenen istemci IP'si kullanilir.
  begin
    v_headers := coalesce(
      nullif(current_setting('request.headers', true), '')::jsonb,
      '{}'::jsonb
    );
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_header_ip := nullif(btrim(split_part(
    coalesce(
      nullif(btrim(coalesce(v_headers ->> 'cf-connecting-ip', '')), ''),
      v_headers ->> 'x-forwarded-for',
      ''
    ),
    ',', 1
  )), '');
  if v_header_ip is not null then
    v_ip := encode(extensions.digest('referral:' || v_header_ip, 'sha256'), 'hex');
  end if;

  select * into v_camp from public.referral_active_campaign();
  if not found then
    raise exception 'referral_campaign_inactive' using errcode = '22023';
  end if;

  select ic.user_id into v_inviter
  from public.invite_codes ic
  where ic.code = v_code and ic.active;

  if v_inviter is null then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  select pp.status::text into v_inviter_status
  from public.profiles_private pp
  where pp.user_id = v_inviter;

  if v_inviter_status is distinct from 'active' then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  if v_visitor is not null and (
    select count(*) from public.referral_clicks
    where visitor_id = v_visitor
      and created_at >= now() - interval '1 minute'
  ) >= 20 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

  if v_ip is not null and (
    select count(*) from public.referral_clicks
    where ip_hash = v_ip
      and created_at >= now() - interval '1 minute'
  ) >= 30 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;

  insert into public.referral_clicks (
    code, inviter_user_id, campaign_id, visitor_id, platform,
    user_agent, ip_hash, status, expires_at
  )
  values (
    v_code, v_inviter, v_camp.id,
    v_visitor,
    nullif(left(btrim(coalesce(p_platform, '')), 20), ''),
    nullif(left(btrim(coalesce(p_user_agent, '')), 400), ''),
    v_ip,
    'open',
    now() + make_interval(days => v_camp.expiration_days)
  )
  returning * into v_click;

  select username, avatar_url into v_username, v_avatar
  from public.profiles where id = v_inviter;

  perform public.referral_notify(
    v_inviter, null, v_click.id, v_username,
    'link_opened', 0,
    'referral_link_opened:' || v_inviter::text || ':' ||
      to_char(now() at time zone 'UTC', 'YYYYMMDD')
  );

  return jsonb_build_object(
    'token', v_click.id,
    'code', v_code,
    'expires_at', v_click.expires_at,
    'inviter_username', v_username,
    'inviter_avatar_url', v_avatar,
    'campaign', public.referral_public_campaign(v_camp)
  );
end;
$$;

revoke all on function public.record_referral_click(text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_referral_click(text, text, text, text, text)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Finans kontrol tablolarinda RLS (API rolleri zaten yetkisiz; derinlik icin)
-- ---------------------------------------------------------------------------
alter table public.payment_fee_schedules enable row level security;
alter table public.payment_fee_entries enable row level security;
alter table public.finance_alert_settings enable row level security;

-- ---------------------------------------------------------------------------
-- 6) Bundan sonra olusturulacak public fonksiyonlar icin guvenli varsayilanlar
-- ---------------------------------------------------------------------------
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

commit;
