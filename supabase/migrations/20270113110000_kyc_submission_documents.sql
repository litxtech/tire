-- Kimlik doğrulama talebi, gerekli belgeler yüklenmeden incelemeye gönderilemez.
-- Kimlik ön yüzü, arka yüzü ve selfie (en az birer adet) zorunludur.
-- Belgeler private `kyc-documents` kovasındadır ve `kyc_documents` tablosuna
-- `register_kyc_document` ile kaydedilir.

create or replace function public.submit_kyc_request()
returns public.kyc_verifications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.kyc_verifications;
  v_document_kinds integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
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
    user_id, status, provider, provider_reference, decision_reason, submitted_at, reviewed_at
  )
  values (v_uid, 'pending', null, null, null, now(), null)
  on conflict (user_id) do update
  set status = 'pending',
      submitted_at = now(),
      reviewed_at = null,
      provider = null,
      provider_reference = null,
      decision_reason = null
  returning * into v_row;

  perform public.notify_finance(v_uid, 'kyc_pending', '{}'::jsonb);
  return v_row;
end;
$$;

revoke all on function public.submit_kyc_request() from public;
revoke all on function public.submit_kyc_request() from anon;
grant execute on function public.submit_kyc_request() to authenticated;
