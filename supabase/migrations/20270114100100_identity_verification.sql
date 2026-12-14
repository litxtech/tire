-- Kimlik doğrulama sistemi: zorunlu cinsiyet seçimi, doğrulanmış hesap tiki
-- (erkek: mavi / kadın: pembe) ve ilk doğrulamada 100 coin ödülü.
--
-- - Doğrulama gönderimi cinsiyet olmadan kabul edilmez.
-- - Tik ve renk yalnızca yönetici onayı sonrası profiles.identity_* alanlarına
--   yazılır; istemcinin bu alanları güncelleme yetkisi yoktur.
-- - 100 coin bonus bakiyeye eklenir (satın alınan coin sayılmaz, seviye
--   ilerlemesini etkilemez) ve defterde `identity_reward` türüyle idempotent
--   biçimde bir kez işlenir.

begin;

-- ---------------------------------------------------------------------------
-- Şema
-- ---------------------------------------------------------------------------

alter table public.kyc_verifications
  add column if not exists gender text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'kyc_verifications_gender_check'
      and conrelid = 'public.kyc_verifications'::regclass
  ) then
    alter table public.kyc_verifications
      add constraint kyc_verifications_gender_check
      check (gender is null or gender in ('female', 'male'));
  end if;
end $$;

comment on column public.kyc_verifications.gender is
  'Doğrulama sırasında seçilen cinsiyet: female | male';

alter table public.profiles
  add column if not exists identity_verified boolean not null default false,
  add column if not exists identity_gender text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_identity_gender_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_identity_gender_check
      check (identity_gender is null or identity_gender in ('female', 'male'));
  end if;
end $$;

comment on column public.profiles.identity_verified is
  'Kimlik doğrulaması yönetici tarafından onaylandı mı';
comment on column public.profiles.identity_gender is
  'Onaylanan kimlik doğrulamasındaki cinsiyet: female | male';

-- profiles izinleri kolon bazlıdır. Okuma verilir, güncelleme verilmez:
-- istemci kendini doğrulanmış işaretleyemez.
grant select (identity_verified) on public.profiles to authenticated;
grant select (identity_gender) on public.profiles to authenticated;

-- Kimlik ödülü defteri referanssızdır; ilişki kısıtına yeni türü ekle.
alter table public.coin_ledger drop constraint coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or frame_id is not null
  or gift_transaction_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
  or entry_type = 'star_reward'
  or entry_type = 'identity_reward'
);

-- ---------------------------------------------------------------------------
-- Doğrulama gönderimi: cinsiyet zorunlu
-- ---------------------------------------------------------------------------

drop function if exists public.submit_kyc_request();

create or replace function public.submit_kyc_request(p_gender text)
returns public.kyc_verifications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.kyc_verifications;
  v_gender text := nullif(lower(btrim(coalesce(p_gender, ''))), '');
  v_document_kinds integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if v_gender is null then
    raise exception 'gender_required';
  end if;
  if v_gender not in ('female', 'male') then
    raise exception 'invalid_gender';
  end if;

  select * into v_row from public.kyc_verifications where user_id = v_uid for update;
  if found then
    if v_row.status = 'verified' then
      raise exception 'kyc_already_verified';
    end if;
    if v_row.status = 'pending' then
      raise exception 'kyc_already_pending';
    end if;
  end if;

  select count(distinct d.kind)
    into v_document_kinds
  from public.kyc_documents d
  where d.user_id = v_uid
    and d.kind in ('id_front', 'id_back', 'selfie');

  if v_document_kinds < 3 then
    raise exception 'kyc_documents_required';
  end if;

  insert into public.kyc_verifications (
    user_id, status, gender, provider, provider_reference, decision_reason, submitted_at, reviewed_at
  )
  values (v_uid, 'pending', v_gender, null, null, null, now(), null)
  on conflict (user_id) do update
  set status = 'pending',
      gender = excluded.gender,
      submitted_at = now(),
      reviewed_at = null,
      provider = null,
      provider_reference = null,
      decision_reason = null
  returning * into v_row;

  -- Profilde cinsiyet henüz yoksa doğrulama seçimini yansıt.
  update public.profiles
  set gender = v_gender
  where id = v_uid
    and gender is null;

  perform public.notify_finance(v_uid, 'kyc_pending', '{}'::jsonb);
  return v_row;
end;
$$;

revoke all on function public.submit_kyc_request(text) from public;
revoke all on function public.submit_kyc_request(text) from anon;
grant execute on function public.submit_kyc_request(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Yönetici kararı: tik + cinsiyet + 100 coin ödülü
-- ---------------------------------------------------------------------------

create or replace function public.admin_review_kyc_verification(
  p_user_id uuid,
  p_status public.kyc_status,
  p_reason text default null,
  p_provider_reference text default null
)
returns public.kyc_verifications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.kyc_verifications;
  v_before jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_kind text;
  v_profile_gender text;
  v_gender text;
  v_wallet public.coin_wallets;
  v_reward bigint := 0;
  v_key text;
begin
  perform public.admin_require('kyc.review');
  if p_status not in ('verified', 'rejected', 'resubmission_required') then
    raise exception 'invalid_kyc_status';
  end if;
  if p_status <> 'verified' and v_reason is null then
    raise exception 'kyc_reason_required';
  end if;

  select to_jsonb(kv) into v_before from public.kyc_verifications kv where kv.user_id = p_user_id;

  insert into public.kyc_verifications (
    user_id, status, provider_reference, decision_reason, submitted_at, reviewed_at
  )
  values (p_user_id, p_status, v_ref, v_reason, now(), now())
  on conflict (user_id) do update
  set status = excluded.status,
      provider_reference = excluded.provider_reference,
      decision_reason = excluded.decision_reason,
      submitted_at = coalesce(public.kyc_verifications.submitted_at, now()),
      reviewed_at = now()
  returning * into v_row;

  select p.gender into v_profile_gender from public.profiles p where p.id = p_user_id;

  if p_status = 'verified' then
    -- Onaylanan cinsiyet: gönderimdeki seçim, yoksa profildeki ikili değer.
    v_gender := coalesce(
      v_row.gender,
      case when v_profile_gender in ('female', 'male') then v_profile_gender end
    );

    update public.profiles
    set identity_verified = true,
        identity_gender = v_gender,
        gender = coalesce(v_gender, gender)
    where id = p_user_id;

    -- 100 coin ödülü: ilk doğrulamada bir kez verilir (idempotent).
    perform public.ensure_finance_accounts(p_user_id);
    select * into v_wallet
    from public.coin_wallets
    where user_id = p_user_id
    for update;

    v_key := 'identity-verify-reward:' || p_user_id::text;
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, idempotency_key
    )
    values (
      p_user_id, 'identity_reward', 'bonus', 100,
      v_wallet.bonus_coins, v_wallet.bonus_coins + 100,
      'completed', v_key
    )
    on conflict (idempotency_key) do nothing;

    if found then
      update public.coin_wallets
      set bonus_coins = bonus_coins + 100,
          updated_at = now()
      where user_id = p_user_id;
      v_reward := 100;
    end if;
  else
    update public.profiles
    set identity_verified = false
    where id = p_user_id;
  end if;

  v_kind := case p_status
    when 'verified' then 'kyc_verified'
    when 'rejected' then 'kyc_rejected'
    else 'kyc_resubmission'
  end;
  perform public.notify_finance(
    p_user_id, v_kind,
    jsonb_build_object('reason', v_reason, 'reward_coins', v_reward)
  );

  perform public.admin_log(
    'kyc_reviewed', 'kyc_verifications', p_user_id::text,
    v_before, to_jsonb(v_row), v_reason
  );

  return v_row;
end;
$$;

revoke all on function public.admin_review_kyc_verification(uuid, public.kyc_status, text, text) from public;
grant execute on function public.admin_review_kyc_verification(uuid, public.kyc_status, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Yönetici KYC listesi: doğrulama ve profil cinsiyeti
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_kyc(
  p_status text default null,
  p_search text default null,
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
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('kyc.view');

  select count(*)
  into v_total
  from public.kyc_verifications kv
  join public.profiles pr on pr.id = kv.user_id
  where (nullif(p_status, '') is null or kv.status = p_status::public.kyc_status)
    and (v_search is null
         or pr.username ilike '%' || v_search || '%'
         or kv.user_id::text ilike '%' || v_search || '%')
    and (p_from is null or kv.submitted_at >= p_from)
    and (p_to is null or kv.submitted_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.submitted_at desc nulls last), '[]'::jsonb)
  into v_rows
  from (
    select
      kv.user_id, pr.username, pr.country_code,
      kv.status, kv.gender, kv.provider, kv.provider_reference, kv.decision_reason,
      kv.submitted_at, kv.reviewed_at, kv.created_at,
      pr.gender as profile_gender,
      pr.identity_verified,
      (select count(*) from public.kyc_documents d where d.user_id = kv.user_id) as document_count
    from public.kyc_verifications kv
    join public.profiles pr on pr.id = kv.user_id
    where (nullif(p_status, '') is null or kv.status = p_status::public.kyc_status)
      and (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or kv.user_id::text ilike '%' || v_search || '%')
      and (p_from is null or kv.submitted_at >= p_from)
      and (p_to is null or kv.submitted_at <= p_to)
    order by kv.submitted_at desc nulls last
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_kyc(text, text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_kyc(text, text, timestamptz, timestamptz, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Yönetici KYC detayı: doğrulama ve profil cinsiyeti
-- ---------------------------------------------------------------------------

create or replace function public.admin_get_kyc(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
  v_docs jsonb;
begin
  perform public.admin_require('kyc.view');

  select jsonb_build_object(
    'user_id', p.id,
    'username', p.username,
    'country_code', p.country_code,
    'created_at', p.created_at,
    'status', kv.status,
    'gender', kv.gender,
    'profile_gender', p.gender,
    'identity_verified', p.identity_verified,
    'provider', kv.provider,
    'provider_reference', kv.provider_reference,
    'decision_reason', kv.decision_reason,
    'submitted_at', kv.submitted_at,
    'reviewed_at', kv.reviewed_at,
    'age_status', (select av.status from public.age_verifications av where av.user_id = p.id),
    'email', case when public.admin_has_permission('users.email.view')
      then (select u.email from auth.users u where u.id = p.id) else null end
  )
  into v_row
  from public.profiles p
  left join public.kyc_verifications kv on kv.user_id = p.id
  where p.id = p_user_id;

  if v_row is null then
    raise exception 'user_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'kind', d.kind,
    'storage_path', d.storage_path,
    'mime_type', d.mime_type,
    'size_bytes', d.size_bytes,
    'uploaded_at', d.uploaded_at
  ) order by d.uploaded_at), '[]'::jsonb)
  into v_docs
  from public.kyc_documents d
  where d.user_id = p_user_id;

  return jsonb_build_object(
    'review', v_row,
    'documents', v_docs
  );
end;
$$;

revoke all on function public.admin_get_kyc(uuid) from public;
grant execute on function public.admin_get_kyc(uuid) to authenticated;

commit;
