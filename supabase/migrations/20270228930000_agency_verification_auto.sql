-- =============================================================================
-- 20270228930000_agency_verification_auto.sql
--
-- AJANS DOĞRULAMA SİSTEMİ KALDIRILIYOR
--
-- Eski akış: admin başvuruyu onaylar -> ajans 'pending' doğar -> ajans kurum
-- belgesi yükler (ticaret sicili / vergi / kimlik / adres) -> ödeme hesabı
-- admin tarafından doğrulanır -> ajans "incelemeye gönder" der -> admin belge
-- belge kabul/red verir -> 'verified'. Ödeme talebi hem ajansın hem ödeme
-- hesabının doğrulanmış olmasını zorunlu tutardı.
--
-- Yeni akış: yönetici başvuruyu onayladığı anda ajans 'verified' doğar ve rozet
-- hazırdır; ajans tarafında "doğrulama talebi gönder" düğmesi de yoktur. Belge
-- yükleme, kimlik doğrulama, kurum beyanı ve adminden bilgi isteme adımı yoktur.
-- (Eski/mağaza sürümlerindeki düğme çalışmaya devam etsin diye
--  agency_submit_verification RPC'si yaşar ve yine 'verified' üretir.)
-- Ödeme talebi artık doğrulama beklemez; etkin bir ödeme profili yeterlidir.
--
-- Korunanlar (bilerek silinmedi):
--   * public.agency_documents tablosu, 'agency-documents' kovası ve mevcut
--     satırlar -> KVKK/uyum geçmişi olarak durur, artık istemciye açık değildir.
--   * public.agencies.verification_status kolonu ve enum değeri -> admin
--     manuel işaretleme yapabilsin diye kaldı (bkz. admin_update_agency).
--   * agency_remove_payout_profile -> ajans yanlış IBAN'ını emekliye ayırabilir.
--   * admin_verify_payout_profile -> defter tutma amaçlı işaret, kapı değil.
--
-- Silinenler: belge yükleme/kaydetme/silme/kabul RPC'leri, zorunlu belge
-- sözlüğü, başvuru->ajans belge devir tetikleyicisi, kovaya ait depolama
-- politikaları ve admin_review_application'ın 'request_info' dalı.
--
-- verification_status'u okuyan diğer iki yer (bilinçli olarak dokunulmadı,
-- canlı ölçümü 2026-12-26):
--   * public.agency_directory -> yalnız 'verified' ajansları listeler. Yeni
--     akışta "yönetici başvuruyu onayladı" sinyali dizine girmek için yeterlidir.
--   * public.agency_release_matured_commissions -> komisyon satırlarını
--     olgunlaştırırken a.verification_status = 'verified' şartını arar. Bugün
--     hiçbir ajans 'verified' olmadığı için bu iş kolu fiilen çalışmıyordu;
--     doğrulama kalkınca ajans komisyonları komisyon_hold_days sonunda cüzdana
--     olgunlaşmaya başlar. Oran/matrah/eşik değişmez, yalnız kapı açılır.
--
-- Idempotent: tekrar çalıştırılabilir, mevcut satırları bozmaz.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Depolama politikaları önce sökülmeli: helper fonksiyonlarına bağımlılar
-- ---------------------------------------------------------------------------
drop policy if exists agency_documents_upload_own on storage.objects;
drop policy if exists agency_documents_read_own_or_admin on storage.objects;
drop policy if exists agency_documents_delete_own on storage.objects;

-- ---------------------------------------------------------------------------
-- 2) Başvuru belgelerinin onayda ajansa devri tetikleyicisi
-- ---------------------------------------------------------------------------
drop trigger if exists agency_documents_attach_on_approval on public.agency_applications;
drop function if exists public.agency_documents_attach_on_approval();

-- ---------------------------------------------------------------------------
-- 3) Belge toplama / inceleme RPC'leri
-- ---------------------------------------------------------------------------
drop function if exists public.admin_review_agency_document(uuid, text, text);
drop function if exists public.agency_delete_document(uuid);
drop function if exists public.agency_register_document(
  text, text, text, bigint, uuid, uuid, text
);
drop function if exists public.agency_required_doc_kinds(uuid);
drop function if exists public.agency_path_registered(text);
drop function if exists public.agency_document_is_reviewer();

comment on table public.agency_documents is
  'Tarihsel ajans doğrulama belge kayıtları. Doğrulama sistemi 2026-12-26''de kaldırıldı; tablo yalnızca uyum geçmişi olarak tutulur, istemci RPC''si yoktur.';

-- ---------------------------------------------------------------------------
-- 4) Doğrulama özeti: belge/bilgi kapıları olmadan, tek kaynak
-- ---------------------------------------------------------------------------
create or replace function public.agency_verification_overview(p_agency_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_agency public.agencies;
  v_documents jsonb;
  v_profiles jsonb;
  v_active_profiles integer;
  v_agreement_ok boolean;
  v_contact_ok boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  v_admin := public.agency_is_platform_admin(v_uid);
  if not v_admin then
    begin
      perform public.agency_require_member(
        p_agency_id, array['owner', 'admin', 'finance', 'manager', 'viewer']
      );
    exception when others then
      raise exception 'forbidden' using errcode = '42501';
    end;
  end if;

  -- Yalnızca tarihsel kayıt: yüklenemez, silinemez, incelenemez.
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id, 'kind', d.kind, 'storage_path', d.storage_path,
    'original_name', d.original_name, 'mime_type', d.mime_type,
    'size_bytes', d.size_bytes, 'document_status', d.document_status,
    'review_note', d.review_note, 'created_at', d.created_at
  ) order by d.created_at desc), '[]'::jsonb)
  into v_documents
  from public.agency_documents d
  where d.agency_id = p_agency_id and d.document_status <> 'removed';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pp.id, 'payout_method', pp.payout_method, 'currency_code', pp.currency_code,
    'country_code', pp.country_code, 'account_holder_name', pp.account_holder_name,
    'provider_reference_masked', case when pp.provider_reference is null then null
      else left(pp.provider_reference, 4) || '••••' || right(pp.provider_reference, 2) end,
    'verification_status', pp.verification_status, 'active', pp.active,
    'is_default', pp.id = v_agency.payout_profile_id,
    'review_note', (
      select al.reason from public.agency_audit_log al
      where al.entity = 'agency_payout_profiles' and al.entity_id = pp.id::text
        and al.action like 'payout_profile_%'
      order by al.created_at desc limit 1
    ),
    'created_at', pp.created_at
  ) order by pp.created_at desc), '[]'::jsonb)
  into v_profiles
  from public.agency_payout_profiles pp
  where pp.agency_id = p_agency_id;

  select count(*) into v_active_profiles
  from public.agency_payout_profiles pp
  where pp.agency_id = p_agency_id and pp.active;

  select exists (
    select 1 from public.agreement_acceptances aa
    where aa.agency_id = p_agency_id and aa.agreement_kind = 'agency'
      and aa.user_id = v_agency.owner_user_id
  ) into v_agreement_ok;

  v_contact_ok := coalesce(char_length(btrim(v_agency.legal_name)), 0) >= 2
    and char_length(btrim(coalesce(v_agency.contact_email, ''))) > 3;

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_status', v_agency.status,
    'verification_status', v_agency.verification_status,
    -- Zorunluluk kavramı kaldırıldı: boş diziler, eski istemciler için korunur.
    'required_kinds', '[]'::jsonb,
    'present_kinds', '[]'::jsonb,
    'missing_kinds', '[]'::jsonb,
    'documents', v_documents,
    'document_count', jsonb_array_length(v_documents),
    'payout_profiles', v_profiles,
    'payout_ready', v_active_profiles > 0,
    'agreement_accepted', v_agreement_ok,
    'contact_ready', v_contact_ok,
    -- Tek koşul: sahip olmak ve henüz doğrulanmamış olmak.
    'can_submit', v_agency.owner_user_id = v_uid
      and v_agency.verification_status <> 'verified',
    'checklist', '[]'::jsonb,
    'auto_verified', true
  );
end;
$$;

revoke all on function public.agency_verification_overview(uuid) from public;
revoke all on function public.agency_verification_overview(uuid) from anon;
grant execute on function public.agency_verification_overview(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Doğrulama talebi: gönderdiği anda doğrulanmış olur
-- ---------------------------------------------------------------------------
create or replace function public.agency_submit_verification(
  p_agency_id uuid,
  p_declaration jsonb default '{}'::jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_agency public.agencies;
  v_before text;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 600), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id for update;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if v_agency.owner_user_id <> v_uid then
    raise exception 'owner_only' using errcode = '42501';
  end if;

  v_before := v_agency.verification_status::text;

  -- Zaten doğrulanmışsa sessizce mevcut durumu döndür: buton çift tıklamaya
  -- ve yeniden kurulum sonrası tekrar göndermeye karşı güvenli olmalı.
  if v_before = 'verified' then
    return jsonb_build_object(
      'agency_id', p_agency_id,
      'verification_status', v_before,
      'already_verified', true,
      'documents', 0
    );
  end if;

  update public.agencies
  set verification_status = 'verified', updated_at = now()
  where id = p_agency_id
  returning * into v_agency;

  perform public.agency_audit(
    p_agency_id, 'verification_submitted', 'agencies', p_agency_id::text,
    jsonb_build_object('verification_status', v_before),
    jsonb_build_object('verification_status', 'verified', 'documents', 0,
      'declaration', coalesce(p_declaration, '{}'::jsonb)),
    v_note, v_uid
  );

  perform public.agency_notify(
    v_uid, p_agency_id, 'verification_approved',
    'Agency verified',
    'Your agency is verified. The badge is now visible and payouts are available.',
    jsonb_build_object('agency_id', p_agency_id, 'verification_status', 'verified')
  );

  -- Yönetici kararı gerekmez; talep dosyada görünsün diye yalnızca bilgilendirme.
  perform public.agency_notify_admins(
    p_agency_id, 'agency_verification_completed',
    'Agency verification completed',
    'An agency submitted its verification request and was marked verified automatically.',
    jsonb_build_object('agency_id', p_agency_id, 'note', v_note)
  );

  return jsonb_build_object(
    'agency_id', p_agency_id,
    'verification_status', v_agency.verification_status,
    'already_verified', false,
    'documents', 0
  );
end;
$$;

revoke all on function public.agency_submit_verification(uuid, jsonb, text) from public;
revoke all on function public.agency_submit_verification(uuid, jsonb, text) from anon;
grant execute on function public.agency_submit_verification(uuid, jsonb, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6) Ödeme talebi: ajans doğrulaması ve ödeme hesabı doğrulaması kapıları yok
--    (20270218160000_agency_integrity_fixes.sql gövdesinin kopyası, yalnızca
--    iki gate bloğu çıkarıldı; para akışı kuralları aynen korunur)
-- ---------------------------------------------------------------------------
create or replace function public.agency_request_payout(
  p_agency_id uuid,
  p_profile_id uuid,
  p_amount_minor bigint,
  p_client_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_agency public.agencies;
  v_profile public.agency_payout_profiles;
  v_settings public.agency_settings;
  v_wallet public.agency_wallets;
  v_payout public.agency_payouts;
  v_existing_payout_id uuid;
  v_existing_payout_status public.agency_payout_status;
  v_min_usd bigint;
  v_amount_usd bigint;
  v_fx jsonb;
  v_ref text := btrim(coalesce(p_client_reference, ''));
  v_default_currency text;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'finance']);

  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if char_length(v_ref) < 8 or char_length(v_ref) > 120 then
    raise exception 'invalid_client_reference' using errcode = '22023';
  end if;

  select id, payout_status into v_existing_payout_id, v_existing_payout_status
  from public.agency_payouts
  where agency_id = p_agency_id and client_reference = v_ref;
  if found then
    return jsonb_build_object(
      'duplicate', true, 'id', v_existing_payout_id, 'payout_status', v_existing_payout_status
    );
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if v_agency.status <> 'active' then
    raise exception 'agency_not_active' using errcode = '22023';
  end if;
  -- verification_status kapısı kaldırıldı: ajans doğrulaması talep anında
  -- kendiliğinden tamamlandığı için ödeme ön koşulu değildir.

  select * into v_profile from public.agency_payout_profiles
  where id = p_profile_id and agency_id = p_agency_id and active;
  if not found then
    raise exception 'payout_profile_not_found' using errcode = 'P0002';
  end if;
  -- payout_profile_not_verified kapısı kaldırıldı; profil yalnızca etkin olmalı.

  if not public.agency_payout_currency_supported(p_agency_id, v_profile.currency_code::text) then
    raise exception 'payout_currency_mismatch' using errcode = '22023';
  end if;

  select * into v_settings from public.agency_settings where id = 1;
  v_default_currency := upper(coalesce(v_settings.default_currency::text, 'USD'));

  if upper(v_profile.currency_code::text) = v_default_currency then
    v_amount_usd := p_amount_minor;
  else
    v_fx := public.agency_fx_lookup(v_profile.currency_code::text, v_default_currency);
    if v_fx is null then
      raise exception 'exchange_rate_required' using errcode = '22023';
    end if;
    v_amount_usd := public.agency_convert_minor(
      p_amount_minor, (v_fx ->> 'rate_micros')::bigint
    );
  end if;
  v_min_usd := coalesce(v_settings.min_payout_minor, 0);
  if coalesce(v_amount_usd, 0) < v_min_usd then
    raise exception 'below_minimum_payout' using errcode = '22023';
  end if;

  perform public.agency_wallet_refresh(p_agency_id, v_profile.currency_code::text);
  select * into v_wallet from public.agency_wallets
  where agency_id = p_agency_id and currency_code = v_profile.currency_code
  for update;

  if v_wallet.id is null or v_wallet.available_balance_minor < p_amount_minor then
    raise exception 'insufficient_available_balance' using errcode = '22023';
  end if;

  begin
    insert into public.agency_payouts (
      agency_id, amount_minor, currency_code, payout_method, payout_provider,
      destination_profile_id, payout_status, requested_by, client_reference,
      idempotency_key
    )
    values (
      p_agency_id, p_amount_minor, v_profile.currency_code, v_profile.payout_method,
      v_settings.payout_provider, v_profile.id, 'requested', v_uid, v_ref,
      'agency-payout:' || p_agency_id::text || ':' || v_ref
    )
    returning * into v_payout;
  exception when unique_violation then
    return jsonb_build_object('duplicate', true);
  end;

  insert into public.agency_payout_events (payout_id, agency_id, status, actor_id)
  values (v_payout.id, p_agency_id, 'requested', v_uid);

  perform public.agency_wallet_tx(
    p_agency_id, 'payout_reserved', -p_amount_minor, v_profile.currency_code,
    'agency_payouts', v_payout.id,
    'wallet-payout-reserve:' || v_payout.id::text, 'Payout requested'
  );

  perform public.agency_wallet_refresh(p_agency_id, v_profile.currency_code::text);

  perform public.agency_notify(
    v_agency.owner_user_id, p_agency_id, 'payout_requested',
    'Payout requested',
    'A payout request was submitted and is awaiting finance review.',
    jsonb_build_object(
      'payout_id', v_payout.id,
      'amount_minor', p_amount_minor,
      'currency', v_profile.currency_code
    ),
    'agency-payout-notify:' || v_payout.id::text
  );

  perform public.agency_notify_admins(
    p_agency_id, 'payout_requested',
    'Agency payout request',
    'An agency requested a payout. Finance approval is required.',
    jsonb_build_object('payout_id', v_payout.id, 'amount_minor', p_amount_minor,
      'currency', v_profile.currency_code)
  );

  perform public.agency_audit(
    p_agency_id, 'payout_requested', 'agency_payouts', v_payout.id::text,
    null, jsonb_build_object('amount_minor', p_amount_minor, 'currency', v_profile.currency_code),
    null, v_uid
  );

  return jsonb_build_object(
    'id', v_payout.id,
    'payout_status', v_payout.payout_status,
    'amount_minor', v_payout.amount_minor,
    'currency_code', v_payout.currency_code,
    'requested_at', v_payout.requested_at
  );
end;
$$;

revoke all on function public.agency_request_payout(uuid, uuid, bigint, text)
  from public, anon, authenticated;
grant execute on function public.agency_request_payout(uuid, uuid, bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Başvuru kararı: 'request_info' (adminden bilgi isteme) dalı kaldırıldı
--    Gövde 20270119100300_agency_admin_functions.sql ile birebir; tek fark
--    request_info şubesi ve ona giden yetki dalı yok -> invalid_action.
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_application(
  p_application_id uuid,
  p_action text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_app public.agency_applications;
  v_agency public.agencies;
  v_slug text;
  v_agreement public.agency_agreements;
  v_version_id uuid;
  v_body text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_app from public.agency_applications where id = p_application_id for update;
  if not found then
    raise exception 'application_not_found' using errcode = 'P0002';
  end if;

  if p_action not in ('approve', 'reject') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  perform public.admin_require('agencies.applications.review');

  if v_app.application_status not in ('submitted', 'under_review') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  if p_action = 'reject' then
    update public.agency_applications
    set application_status = 'rejected', review_note = v_note,
        reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
    where id = v_app.id
    returning * into v_app;

    perform public.agency_notify(
      v_app.applicant_user_id, null, 'application_rejected',
      'Agency application rejected',
      coalesce('Your agency application was not approved. ' || v_note, 'Your agency application was not approved.'),
      jsonb_build_object('application_id', v_app.id)
    );
    perform public.admin_log('agency_application_rejected', 'agency_applications', v_app.id::text,
      null, jsonb_build_object('status', v_app.application_status), v_note);
    return public.agency_application_json(v_app);
  end if;

  -- approve
  v_slug := public.agency_slugify(v_app.requested_agency_name);
  while exists (select 1 from public.agencies where slug = v_slug) loop
    v_slug := left(v_slug, 40) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  end loop;

  insert into public.agencies (
    name, slug, legal_name, owner_user_id, country_code, operating_countries,
    status, verification_status, description, website_url, contact_email,
    contact_phone, approved_at
  )
  values (
    v_app.requested_agency_name, v_slug, v_app.legal_name, v_app.applicant_user_id,
    v_app.country_code, v_app.operating_countries, 'active', 'verified',
    null, v_app.website_url,
    nullif(btrim(coalesce(v_app.contact_details ->> 'email', '')), ''),
    nullif(btrim(coalesce(v_app.contact_details ->> 'phone', '')), ''),
    now()
  )
  returning * into v_agency;

  insert into public.agency_members (agency_id, user_id, agency_role, status, joined_at)
  values (v_agency.id, v_app.applicant_user_id, 'owner', 'active', now())
  on conflict (agency_id, user_id) do update
  set agency_role = 'owner', status = 'active', joined_at = coalesce(agency_members.joined_at, now());

  insert into public.agency_agreements (agency_id, title)
  values (v_agency.id, 'Sigo Agency Partner Agreement')
  on conflict (agency_id) do nothing
  returning * into v_agreement;

  if v_agreement.id is null then
    select * into v_agreement from public.agency_agreements where agency_id = v_agency.id;
  end if;

  if v_agreement.current_version_id is null then
    v_body := public.agency_agreement_body();
    insert into public.agency_agreement_versions (
      agreement_id, version, body_md, terms_hash, created_by
    )
    values (
      v_agreement.id, 1, v_body, md5(v_body), v_uid
    )
    returning id into v_version_id;

    update public.agency_agreements
    set current_version_id = v_version_id
    where id = v_agreement.id;
  end if;

  update public.agency_applications
  set application_status = 'approved', agency_id = v_agency.id,
      review_note = v_note, reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
  where id = v_app.id
  returning * into v_app;

  perform public.agency_notify(
    v_app.applicant_user_id, v_agency.id, 'application_approved',
    'Agency application approved',
    'Your agency is approved and verified. The badge is already visible; add an active payout account to request withdrawals.',
    jsonb_build_object('application_id', v_app.id, 'agency_id', v_agency.id, 'slug', v_agency.slug),
    'agency-approved:' || v_agency.id::text
  );
  perform public.agency_audit(
    v_agency.id, 'agency_approved', 'agencies', v_agency.id::text, null,
    jsonb_build_object('application_id', v_app.id, 'name', v_agency.name), v_note, v_uid
  );
  perform public.admin_log('agency_approved', 'agencies', v_agency.id::text, null,
    jsonb_build_object('application_id', v_app.id, 'slug', v_agency.slug), v_note);

  return public.agency_application_json(v_app) || jsonb_build_object('agency_id', v_agency.id);
end;
$$;

revoke all on function public.admin_review_application(uuid, text, text) from public;
revoke all on function public.admin_review_application(uuid, text, text) from anon;
grant execute on function public.admin_review_application(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Askıda kalan 'pending' ajanslar doğrulanmış sayılır — ancak yalnızca
--    başvurusu ONAYLANMIŞ ajanslar. Başvurusu olmayan (elle açılmış test/Pazar
--    yeri kaydı) veya başvurusu onaylanmamış satırlar 'pending' kalır; yönetici
--    Ajanslar → Doğrulama alanından istediğini işaretleyebilir.
--    (Kullanıcı kararı, 2026-12-26: canlıda 5 pending ajansın 4'ü onaylı.)
-- ---------------------------------------------------------------------------
do $$
declare
  v_row record;
begin
  for v_row in
    select a.id, a.verification_status
    from public.agencies a
    where a.verification_status = 'pending'
      and exists (
        select 1 from public.agency_applications aa
        where aa.agency_id = a.id
          and aa.application_status = 'approved'
      )
    for update of a
  loop
    update public.agencies
      set verification_status = 'verified', updated_at = now()
      where id = v_row.id;

    perform public.agency_audit(
      v_row.id, 'verification_auto_approved', 'agencies', v_row.id::text,
      jsonb_build_object('verification_status', v_row.verification_status),
      jsonb_build_object('verification_status', 'verified'),
      'Agency verification system removed; approved applications auto-verified.', null
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 9) Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228930000', 'agency_verification_auto')
on conflict (version) do update set name = excluded.name;
