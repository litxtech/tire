-- Yönetici kullanıcı kaydı yeni karakter avatarını da döndürür: panel profil
-- kartında daire portre avatar_url yerine karakter görselinden çizilebilir.
CREATE OR REPLACE FUNCTION public.admin_get_user(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_finance_ok boolean := public.admin_has_permission('finance.view');
  v_profile public.profiles;
  v_private public.profiles_private;
  v_email text;
  v_confirmed timestamptz;
  v_presence timestamptz;
  v_wallet jsonb;
  v_earnings jsonb;
  v_methods jsonb := '[]'::jsonb;
  v_counts jsonb;
  v_del jsonb;
  v_out jsonb;
begin
  perform public.admin_require('users.view');

  select * into v_profile from public.profiles where id = p_user_id;

  -- Silinmiş hesap ayırt edici: profil satırı tombstone (kendi silme) veya
  -- hiç yok (yönetici sert silmesi / geri yükleme bekleyen). Her iki durumda
  -- de arşiv kaydı varsa sayfa boş kabuk yerine KİMLİĞİ gösterir.
  v_del := public.deleted_user_identity(p_user_id);

  if not found and v_del is null then
    raise exception 'user_not_found';
  end if;

  select * into v_private from public.profiles_private where user_id = p_user_id;

  begin
    select email, email_confirmed_at into v_email, v_confirmed
    from auth.users where id = p_user_id;
  exception when others then
    v_email := null;
    v_confirmed := null;
  end;

  -- Anonimleştirilmiş kablo adresi (`deleted+…@deleted.invalid`) kimlik
  -- sayılmaz; arşivde gerçek adres varsa o kullanılır.
  if v_email like 'deleted+%@deleted.invalid' then
    v_email := null;
    v_confirmed := null;
  end if;

  select last_seen_at into v_presence from public.user_presence where user_id = p_user_id;

  select jsonb_build_object(
    'purchased_coins', cw.purchased_coins,
    'bonus_coins', cw.bonus_coins,
    'spent_coins', cw.spent_coins,
    'total_coins', cw.purchased_coins + cw.bonus_coins
  )
  into v_wallet
  from public.coin_wallets cw where cw.user_id = p_user_id;

  select jsonb_build_object(
    'pending_minor', ew.pending_minor,
    'available_minor', ew.available_minor,
    'in_transaction_minor', ew.in_transaction_minor,
    'withdrawn_minor', ew.withdrawn_minor
  )
  into v_earnings
  from public.earnings_wallets ew where ew.user_id = p_user_id;

  if v_finance_ok then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', pm.id,
      'method', pm.method,
      'account_holder', pm.account_holder,
      'bank_name', pm.bank_name,
      'bank_country', pm.bank_country,
      'iban', pm.iban,
      'account_number', pm.account_number,
      'bank_address', pm.bank_address,
      'iban_last4', case when pm.iban is not null then right(pm.iban, 4) else null end,
      'account_last4', case when pm.account_number is not null then right(pm.account_number, 4) else null end,
      'asset', pm.asset,
      'network', pm.network,
      'address', pm.address,
      'crypto_last4', pm.address_last4,
      'crypto_confirmed_at', pm.confirmed_at,
      'is_default', pm.is_default,
      'active', pm.active,
      'created_at', pm.created_at
    ) order by pm.created_at desc), '[]'::jsonb)
    into v_methods
    from public.payout_methods pm
    where pm.user_id = p_user_id;
  end if;

  select jsonb_build_object(
    'calls_total', (select count(*) from public.calls c where c.caller_id = p_user_id or c.callee_id = p_user_id),
    'reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id),
    'open_reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id and r.status in ('open', 'reviewing')),
    'blocks_made', (select count(*) from public.blocks b where b.blocker_id = p_user_id),
    'withdrawals_total', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id),
    'pending_withdrawals', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id and w.status in ('pending', 'under_review', 'approved', 'processing')),
    'support_tickets_open', (select count(*) from public.support_tickets s where s.user_id = p_user_id and s.status in ('open', 'in_progress', 'waiting_user'))
  )
  into v_counts;

  v_out := jsonb_build_object(
    'user_id', coalesce(v_profile.id, p_user_id),
    'username', v_profile.username,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'bio', v_profile.bio,
    'avatar_url', v_profile.avatar_url,
    'avatar_character', v_profile.avatar_character,
    'country_code', v_profile.country_code,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at,
    'price_per_minute', v_profile.price_per_minute,
    'discoverable', v_profile.discoverable,
    'email', case when v_email_ok then v_email else null end,
    'email_confirmed_at', case when v_email_ok then v_confirmed else null end,
    'birth_date', v_private.birth_date,
    'language', v_private.language,
    'status', v_private.status,
    'legacy_role', v_private.role,
    'show_last_seen', v_private.show_last_seen,
    'age_verification', (
      select jsonb_build_object('status', av.status, 'provider', av.provider, 'reviewed_at', av.reviewed_at)
      from public.age_verifications av where av.user_id = p_user_id
    ),
    'kyc', (
      select jsonb_build_object(
        'status', kv.status,
        'provider', kv.provider,
        'provider_reference', kv.provider_reference,
        'decision_reason', kv.decision_reason,
        'submitted_at', kv.submitted_at,
        'reviewed_at', kv.reviewed_at
      )
      from public.kyc_verifications kv where kv.user_id = p_user_id
    ),
    'admin_member', (
      select jsonb_build_object(
        'role', am.role, 'active', am.active, 'mfa_required', am.mfa_required,
        'display_name', am.display_name, 'created_at', am.created_at
      )
      from public.admin_members am where am.user_id = p_user_id
    ),
    'last_seen_at', v_presence,
    'online', coalesce(v_presence >= now() - interval '5 minutes', false),
    'coin_wallet', coalesce(v_wallet, jsonb_build_object(
      'purchased_coins', 0, 'bonus_coins', 0, 'spent_coins', 0, 'total_coins', 0
    )),
    'earnings_wallet', coalesce(v_earnings, jsonb_build_object(
      'pending_minor', 0, 'available_minor', 0, 'in_transaction_minor', 0, 'withdrawn_minor', 0
    )),
    'payout_methods', v_methods,
    'counts', v_counts
  );

  -- Arşiv kimliği YALNIZCA dolu alanları taşır (jsonb_strip_nulls), bu yüzden
  -- canlı bir değeri asla silemez; silinmiş hesapta ise tombstone artığının
  -- tamamı gerçek bilgiyle örtülür.
  if v_del is not null then
    v_out := v_out || (v_del -> 'identity')
             || jsonb_build_object('deletion', v_del -> 'deletion');
  end if;

  return v_out;
end;
$function$
