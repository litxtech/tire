-- =============================================================================
-- Bilgi talepleri v2 — bölüm 3: YÖNETİCİ GÖRÜNÜMÜ + EKSİK BİLGİDE YENİDEN AÇMA
-- =============================================================================
--
-- admin_list_info_requests ve admin_get_info_request revizyonlu deftere uyarlanır
-- (artık talep başına birden çok beyan satırı var; eskileri "more than one row
-- returned by a subquery" ile patlardı). Yönetici tekil görünümde tüm revizyonları
-- ve yüklenen görselleri görür.
--
-- admin_reopen_info_request: "eksik bilgi" akışının kalbi. Talebi reddetmeden
-- pending'e çevirir, yeni alan ekleyebilir/çıkarabilir, gerekçeyi kullanıcıya
-- bildirir. Kullanıcı formu eski değerleriyle açılır; yalnız eksikleri yazar.

begin;

-- ---------------------------------------------------------------------------
-- 0) Bildirim: revizyon numaralı dedupe + form içi belge yönlendirmesi
-- ---------------------------------------------------------------------------
--
-- Aynı talep birden kez yeniden açılabiliyor; dedupe anahtarı revizyonsuz olduğu
-- için ikinci "eksik bilgi" bildirimi push_queue'da sessizce düşerdi. Ayrıca form
-- artık kendi görsel alanlarını (field_type='image') kabul ettiği için, belge
-- isteyen talebi KYC ekranına değil bilgi formuna yönlendirmek daha doğru.

create or replace function public.info_request_notify_user(
  p_request public.admin_info_requests,
  p_event text,
  p_title_tr text,
  p_title_en text,
  p_body_tr text,
  p_body_en text,
  p_extra jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text;
  v_title text;
  v_body text;
  v_link text;
  v_dedupe text;
begin
  select pp.language into v_lang from public.profiles_private pp where pp.user_id = p_request.user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if v_lang = 'tr' then
    v_title := p_title_tr;
    v_body := p_body_tr;
  else
    v_title := p_title_en;
    v_body := p_body_en;
  end if;

  v_link := case
    when p_request.kind = 'identity' and p_request.require_documents and not exists (
      select 1 from jsonb_array_elements(coalesce(p_request.field_catalog, '[]'::jsonb)) f
      where coalesce(nullif(f.value ->> 'field_type', ''), 'text') = 'image'
    ) then '/earnings/kyc'
    else '/info-requests'
  end;
  v_dedupe := 'info_request:' || p_event || ':' || p_request.id::text
    || ':' || coalesce(p_request.revision, 1)::text;

  insert into public.notifications (user_id, kind, entity_type, entity_id, data)
  values (
    p_request.user_id,
    'system',
    'info_request',
    p_request.id,
    jsonb_build_object(
      'source', 'info_request',
      'event', p_event,
      'kind', p_request.kind::text,
      'request_id', p_request.id::text,
      'revision', coalesce(p_request.revision, 1),
      'title', v_title,
      'body', v_body,
      'deep_link', v_link,
      'dedupe_key', v_dedupe
    ) || coalesce(p_extra, '{}'::jsonb)
  );

  if exists (
    select 1 from public.push_devices d
     where d.user_id = p_request.user_id and not d.disabled
  ) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_request.user_id,
      'system',
      v_dedupe,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', v_link,
          'type', 'info_request',
          'event', p_event,
          'request_id', p_request.id::text,
          'revision', coalesce(p_request.revision, 1)
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$$;

revoke all on function public.info_request_notify_user(
  public.admin_info_requests, text, text, text, text, text, jsonb
) from public, anon;
grant execute on function public.info_request_notify_user(
  public.admin_info_requests, text, text, text, text, text, jsonb
) to authenticated;

-- ---------------------------------------------------------------------------
-- 1) Liste: en güncel revizyon, maskeli değerler, görsel sayıları
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_info_requests(
  p_user_id uuid default null,
  p_kind text default null,
  p_status text default null,
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_kind text := nullif(lower(btrim(coalesce(p_kind, ''))), '');
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_rows jsonb;
  v_total bigint;
begin
  perform public.admin_require('users.info_requests.view');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'username', x.username,
        'display_name', x.display_name,
        'avatar_url', x.avatar_url,
        'country_code', x.country_code,
        'requested_by_username', x.requested_by_username,
        'submission', x.submission,
        'document_count', x.document_count,
        'revision_count', x.revision_count
      ) || x.request_row
      order by x.created_at desc, x.id
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select
      r.id,
      r.created_at,
      public.admin_info_request_public_row(r) as request_row,
      pr.username,
      coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.username) as display_name,
      pr.avatar_url,
      pr.country_code,
      ab.username as requested_by_username,
      (
        select jsonb_build_object(
          'id', s.id,
          'revision', s.revision,
          'submitted_at', s.submitted_at,
          'values', public.admin_mask_info_payload(r.requested_fields, s.payload)
        )
        from public.user_info_submissions s
        where s.request_id = r.id
        order by s.revision desc
        limit 1
      ) as submission,
      (
        select count(*)::int from public.info_request_documents d where d.request_id = r.id
      ) as document_count,
      (
        select count(*)::int from public.user_info_submissions s where s.request_id = r.id
      ) as revision_count
    from public.admin_info_requests r
    join public.profiles pr on pr.id = r.user_id
    left join public.profiles ab on ab.id = r.requested_by
    where (p_user_id is null or r.user_id = p_user_id)
      and (v_kind is null or r.kind::text = v_kind)
      and (v_status is null or r.status::text = v_status)
      and (v_search is null or pr.username ilike '%' || v_search || '%')
    order by r.created_at desc, r.id
    limit v_limit
    offset v_offset
  ) x;

  select count(*) into v_total
  from public.admin_info_requests r
  join public.profiles pr on pr.id = r.user_id
  where (p_user_id is null or r.user_id = p_user_id)
    and (v_kind is null or r.kind::text = v_kind)
    and (v_status is null or r.status::text = v_status)
    and (v_search is null or pr.username ilike '%' || v_search || '%');

  return jsonb_build_object(
    'rows', coalesce(v_rows, '[]'::jsonb),
    'total_count', coalesce(v_total, 0),
    'limit', v_limit,
    'offset', v_offset,
    'pending_count', (
      select count(*) from public.admin_info_requests r2 where r2.status = 'pending'
    )
  );
end;
$$;

revoke all on function public.admin_list_info_requests(uuid, text, text, text, integer, integer)
  from public, anon;
grant execute on function public.admin_list_info_requests(uuid, text, text, text, integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Tekil kayıt: ham değerler + tüm revizyonlar + görseller
-- ---------------------------------------------------------------------------

create or replace function public.admin_get_info_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.admin_info_requests;
  v_out jsonb;
begin
  perform public.admin_require('users.info_requests.manage');

  select * into v_request from public.admin_info_requests where id = p_request_id;
  if not found then
    raise exception 'request_not_found';
  end if;

  perform public.admin_log(
    'info_request_viewed', 'admin_info_requests', v_request.id::text, null,
    jsonb_build_object('target_user_id', v_request.user_id, 'kind', v_request.kind::text),
    null
  );

  select jsonb_build_object(
    'request', public.admin_info_request_public_row(v_request),
    'user', (
      select jsonb_build_object(
        'user_id', pr.id,
        'username', pr.username,
        'display_name', coalesce(
          nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.username
        ),
        'avatar_url', pr.avatar_url,
        'country_code', pr.country_code
      )
      from public.profiles pr
      where pr.id = v_request.user_id
    ),
    'kyc', coalesce((
      select jsonb_build_object(
        'status', kv.status::text,
        'submitted_at', kv.submitted_at,
        'reviewed_at', kv.reviewed_at,
        'documents', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'kind', kd.kind::text, 'mime_type', kd.mime_type,
            'storage_path', kd.storage_path, 'uploaded_at', kd.uploaded_at
          ) order by kd.uploaded_at), '[]'::jsonb)
          from public.kyc_documents kd where kd.user_id = v_request.user_id
        )
      )
      from public.kyc_verifications kv
      where kv.user_id = v_request.user_id
    ), jsonb_build_object(
      'status', null, 'submitted_at', null, 'reviewed_at', null, 'documents', '[]'::jsonb
    )),
    'submission', (
      select jsonb_build_object(
        'id', s.id,
        'revision', s.revision,
        'submitted_at', s.submitted_at,
        'values', s.payload,
        'catalog', s.field_catalog,
        'document_kinds', s.document_kinds
      )
      from public.user_info_submissions s
      where s.request_id = v_request.id
      order by s.revision desc
      limit 1
    ),
    -- Kullanıcının her gönderimi: "ne değişti" sorusunun cevabı.
    'revisions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'revision', s.revision,
        'submitted_at', s.submitted_at,
        'field_count', (select count(*) from jsonb_object_keys(s.payload)),
        'values', s.payload
      ) order by s.revision)
      from public.user_info_submissions s
      where s.request_id = v_request.id
    ), '[]'::jsonb),
    'documents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'field_key', d.field_key,
        'storage_path', d.storage_path,
        'mime_type', d.mime_type,
        'size_bytes', d.size_bytes,
        'revision', d.revision,
        'registered_at', d.registered_at
      ) order by d.registered_at)
      from public.info_request_documents d
      where d.request_id = v_request.id
    ), '[]'::jsonb),
    'group_labels', public.info_request_group_labels(),
    'admin_note_history', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'created_at', f.created_at,
        'actor_username', ab.username,
        'action', f.action,
        'note', f.reason
      ) order by f.created_at), '[]'::jsonb)
      from public.admin_audit_log f
      left join public.profiles ab on ab.id = f.actor_id
      where f.entity = 'admin_info_requests' and f.entity_id = v_request.id::text
    )
  )
  into v_out;

  return v_out;
end;
$$;

revoke all on function public.admin_get_info_request(uuid) from public, anon;
grant execute on function public.admin_get_info_request(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Eksik bilgi: aynı talebi yeniden aç
-- ---------------------------------------------------------------------------

create or replace function public.admin_reopen_info_request(
  p_request_id uuid,
  p_note text default null,
  p_add_fields jsonb default '[]'::jsonb,
  p_remove_fields jsonb default '[]'::jsonb,
  p_due_days integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_request public.admin_info_requests;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_keys jsonb;
  v_check jsonb;
  v_fields jsonb;
  v_catalog jsonb;
  v_drop jsonb;
begin
  perform public.admin_require('users.info_requests.manage');

  select * into v_request from public.admin_info_requests where id = p_request_id;
  if not found then
    raise exception 'request_not_found';
  end if;
  -- İptal edilmiş talep hariç her hâl yeniden açılabilir. 'pending' de kabul edilir:
  -- yönetici bekleyen bir talebe sonradan eklenen alan tiplerini (ülke/banka/görsel)
  -- böylece işleyebilir; pending talepte henüz beyan olmadığı için veri riski yoktur.
  if v_request.status = 'cancelled' then
    raise exception 'invalid_request_status';
  end if;
  if v_note is not null and char_length(v_note) < 3 then
    raise exception 'reason_required';
  end if;

  v_drop := coalesce((
    select jsonb_agg(lower(btrim(x.value)))
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_remove_fields) = 'array' then p_remove_fields else '[]'::jsonb end
    ) x(value)
  ), '[]'::jsonb);

  -- 1) Korunan alanlar önce canlı katalogdan çözülür: böylece eski bir talep
  --    yeniden açıldığında ülke/banka/görsel gibi yeni alan tipleri forma gelir.
  --    Katalogdan düşen anahtarlar talebin kendi kopyasıyla okunabilir kalır.
  select coalesce(jsonb_agg(coalesce(l.field, f.value) order by f.ord), '[]'::jsonb)
    into v_catalog
  from jsonb_array_elements(v_request.field_catalog) with ordinality as f(value, ord)
  left join lateral (
    select c.value as field
    from jsonb_array_elements(public.info_request_field_catalog() -> v_request.kind::text) c(value)
    where lower(c.value ->> 'key') = lower(f.value ->> 'key')
    limit 1
  ) l on true
  where not (v_drop ? lower(f.value ->> 'key'));

  -- 2) Yeni istenen alanlar canlı katalogdan çözülür, zaten olanlar atlanır.
  v_keys := coalesce((
    select jsonb_agg(lower(btrim(x.value)))
    from jsonb_array_elements_text(
      case when jsonb_typeof(p_add_fields) = 'array' then p_add_fields else '[]'::jsonb end
    ) x(value)
    where not (
      coalesce(v_catalog, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('key', lower(btrim(x.value))))
    )
  ), '[]'::jsonb);

  if jsonb_array_length(v_keys) > 0 then
    v_check := public.info_request_validate_fields(v_request.kind::text, v_keys);
    if not (v_check ->> 'valid')::boolean then
      raise exception 'invalid_request_fields' using detail = (v_check -> 'unknown')::text;
    end if;
    v_catalog := coalesce(v_catalog, '[]'::jsonb) || coalesce(
      (select jsonb_agg(f.value order by f.ord)
       from jsonb_array_elements(v_check -> 'resolved') with ordinality as f(value, ord)),
      '[]'::jsonb
    );
  end if;

  select coalesce(jsonb_agg(f.value ->> 'key' order by f.ord), '[]'::jsonb)
    into v_fields
  from jsonb_array_elements(v_catalog) with ordinality as f(value, ord);

  if jsonb_array_length(v_fields) = 0 then
    raise exception 'no_fields_selected';
  end if;
  if jsonb_array_length(v_fields) > 24 then
    raise exception 'too_many_fields';
  end if;

  update public.admin_info_requests
     set status = 'pending',
         requested_fields = v_fields,
         field_catalog = v_catalog,
         review_note = coalesce(v_note, review_note),
         last_reopened_at = now(),
         reopened_by = v_uid,
         cancelled_at = null,
         cancel_reason = null,
         due_at = case
           when p_due_days is not null and p_due_days between 1 and 365
             then now() + make_interval(days => p_due_days)
           else due_at end
   where id = p_request_id
   returning * into v_request;

  perform public.info_request_notify_user(
    v_request, 'reopened',
    'Bilgilerin eksik — tekrar doldur',
    'Your information is incomplete — please resend',
    'Gönderdiğin bilgiler kaydedildi, düzenleyebilirsin.'
      || coalesce(' Eksik: ' || v_note, ''),
    'What you sent is saved and editable.' || coalesce(' Missing: ' || v_note, ''),
    jsonb_build_object('note', v_note, 'revision', v_request.revision)
  );

  perform public.notify_admins_queue_event(
    'info_request_reopened',
    'users.info_requests.view',
    'Bilgi talebi yeniden açıldı',
    'Information request reopened',
    '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_request.user_id), 'Kullanıcı')
      || ' · eksik bilgi için kullanıcıya tekrar soruldu.',
    '@' || coalesce((select pr.username from public.profiles pr where pr.id = v_request.user_id), 'user')
      || ' · asked to complete the missing fields.',
    '/admin/users/' || v_request.user_id::text,
    'info_request',
    v_request.id,
    v_request.user_id,
    jsonb_build_object('kind', v_request.kind::text, 'note', v_note)
  );

  perform public.admin_log(
    'info_request_reopened', 'admin_info_requests', v_request.id::text, null,
    jsonb_build_object(
      'target_user_id', v_request.user_id,
      'kind', v_request.kind::text,
      'fields', v_fields,
      'removed', v_drop,
      'note', v_note
    ),
    v_note
  );

  return public.admin_info_request_public_row(v_request);
end;
$$;

revoke all on function public.admin_reopen_info_request(uuid, text, jsonb, jsonb, integer)
  from public, anon;
grant execute on function public.admin_reopen_info_request(uuid, text, jsonb, jsonb, integer)
  to authenticated;

-- Reddedilen talepte de kullanıcı eski beyanını düzenleyebilsin: reddetme
-- artık talebi yeniden açma yolunu kapatmıyor (admin_reopen kabul eder).
create or replace function public.admin_review_info_request(
  p_request_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_request public.admin_info_requests;
  v_decision public.info_request_status;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform public.admin_require('users.info_requests.manage');

  select * into v_request from public.admin_info_requests where id = p_request_id;
  if not found then
    raise exception 'request_not_found';
  end if;
  if v_request.status <> 'submitted' then
    raise exception 'invalid_request_status';
  end if;
  if v_note is not null and char_length(v_note) < 3 then
    raise exception 'reason_required';
  end if;

  v_decision := case lower(btrim(coalesce(p_decision, '')))
    when 'accepted' then 'accepted'::public.info_request_status
    when 'rejected' then 'rejected'::public.info_request_status
    else null
  end;
  if v_decision is null then
    raise exception 'invalid_decision';
  end if;

  update public.admin_info_requests
     set status = v_decision,
         reviewed_at = now(),
         reviewed_by = v_uid,
         review_note = v_note
   where id = p_request_id
     and status = 'submitted'
   returning * into v_request;

  if v_request is null then
    raise exception 'invalid_request_status';
  end if;

  if v_request.status = 'accepted' then
    perform public.info_request_notify_user(
      v_request, 'accepted',
      'Gönderdiğin bilgiler onaylandı',
      'Your information was approved',
      'Yönetici paylaştığın bilgileri onayladı. Teşekkürler!',
      'The admin approved the information you submitted. Thank you!',
      jsonb_build_object('request_status', 'accepted')
    );
  else
    perform public.info_request_notify_user(
      v_request, 'rejected',
      'Bilgilerin kabul edilmedi',
      'Your information was not accepted',
      'Paylaştığın bilgiler kabul edilmedi'
        || coalesce(' · ' || v_note, '')
        || '. Eksik bilgileri tamamlaman için talebini yeniden açabiliriz.',
      'The information you sent was not accepted'
        || coalesce(': ' || v_note, '')
        || '. The admin can reopen the same request so you can complete it.',
      jsonb_build_object('note', v_note)
    );
  end if;

  perform public.admin_log(
    'info_request_reviewed', 'admin_info_requests', v_request.id::text, null,
    jsonb_build_object(
      'target_user_id', v_request.user_id,
      'status', v_request.status::text,
      'revision', v_request.revision,
      'note', v_note
    ),
    v_note
  );

  return public.admin_info_request_public_row(v_request);
end;
$$;

revoke all on function public.admin_review_info_request(uuid, text, text) from public, anon;
grant execute on function public.admin_review_info_request(uuid, text, text) to authenticated;

commit;
