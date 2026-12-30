-- Ajans bildirim bağlantıları ve yönetici uyarıları (canlı DB ile eşitlendi).
-- 1) Ajans başvuru bildirimi yeni /agency/applications ekranına gider (eski join-requests kaldırıldı).
-- 2) Devralma (succession) ve görev uyarısı bildirimleri uygulama içi /agency/... rotalarını kullanır;
--    eski sigo://agency/... şeması yerine doğrudan rota verilir.
-- 3) Ajans liderliği boşta kalınca ve yeni talip olduğunda platform yöneticilerine admin_alert gider
--    (admin panelinde Devralma sekmesine bağlanır).

update public.notifications
   set data = jsonb_set(data, '{deep_link}',
         to_jsonb(replace(data ->> 'deep_link', '/agency/join-requests', '/agency/applications')))
 where kind = 'system'
   and data ->> 'deep_link' like '/agency/join-requests%';


CREATE OR REPLACE FUNCTION public.agency_join_apply(p_agency_id uuid, p_message text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_agency public.agencies;
  v_note text := nullif(btrim(coalesce(p_message, '')), '');
  v_request public.agency_join_requests;
  v_row record;
  v_applicant text := (
    select coalesce(nullif(btrim(p.first_name), ''), nullif(btrim(p.username), ''), 'A user')
      from public.profiles p where p.id = (select auth.uid())
  );
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_agency_id is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'join_request_message_too_long' using errcode = '22003';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found or v_agency.status <> 'active' then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if not coalesce(v_agency.applications_open, true) then
    raise exception 'agency_applications_closed' using errcode = '22023';
  end if;
  if v_agency.agency_user_id = v_uid then
    raise exception 'cannot_apply_to_own_agency' using errcode = '22023';
  end if;
  -- Ekip üyesi zaten ajansın personeli; üretici başvurusu yapması anlamsız.
  if exists (
    select 1 from public.agency_members m
     where m.agency_id = p_agency_id
       and m.user_id = v_uid
       and m.status = 'active'
  ) then
    raise exception 'agency_member_cannot_apply' using errcode = '22023';
  end if;
  if not public.account_is_person(v_uid) then
    raise exception 'agency_identity_cannot_apply' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.blocks b
     where (b.blocker_id = v_uid and b.blocked_id = v_agency.agency_user_id)
        or (b.blocker_id = v_agency.agency_user_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  -- Zaten bağlıysa başvuru gereksiz.
  if exists (
    select 1 from public.agency_creator_memberships cm
     where cm.agency_id = p_agency_id
       and cm.creator_user_id = v_uid
       and cm.creator_status in ('invited', 'pending_acceptance', 'active')
  ) then
    raise exception 'creator_membership_exists' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.agency_join_requests jr
     where jr.agency_id = p_agency_id and jr.user_id = v_uid and jr.status = 'pending'
  ) then
    raise exception 'join_request_pending' using errcode = '23505';
  end if;
  -- Başka bir ajana münhasıran bağlıysa yeni ajansla sözleşme yapılamaz.
  if coalesce((select exclusivity_default from public.agency_settings where id = 1), true)
     and exists (
    select 1 from public.agency_creator_memberships cm
     where cm.creator_user_id = v_uid
       and cm.creator_status = 'active'
       and cm.exclusive
  ) then
    raise exception 'creator_has_exclusive_agency' using errcode = '22023';
  end if;
  -- Spam koruması: saatte en fazla 5 başvuru.
  if (
    select count(*) from public.agency_join_requests jr
     where jr.user_id = v_uid and jr.created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'join_request_rate_limited' using errcode = '22023';
  end if;

  insert into public.agency_join_requests (agency_id, user_id, message)
  values (p_agency_id, v_uid, v_note)
  returning * into v_request;

  -- Bildirim hedefleri: sahip, yöneticiler ve müdürler; başvuru sahibi kendini
  -- engellediyse o kişiye düşmez. plpgsql PERFORM deyimi FROM kabul etmediği için
  -- hedefler kayıt döngüsüyle gezilir.
  for v_row in
    select m.user_id as target_uid
      from public.agency_members m
     where m.agency_id = p_agency_id
       and m.status = 'active'
       and m.agency_role::text in ('owner', 'admin', 'manager')
       and m.user_id <> v_uid
       and not exists (
         select 1 from public.blocks b
          where b.blocker_id = v_uid and b.blocked_id = m.user_id
       )
  loop
    perform public.agency_notify(
      v_row.target_uid, p_agency_id, 'join_request',
      'New agency application',
      v_applicant || ' applied to join ' || v_agency.name || ' on Sigo.',
      jsonb_build_object(
        'request_id', v_request.id,
        'applicant_user_id', v_uid,
        'agency_name', v_agency.name,
        'message', v_note,
        -- Sistem bildirimi ana akışta data.deep_link ile yönlendirilir: yönetici
        -- bildirimden doğrudan kendi inceleme kuyruğuna düşer.
        'deep_link', '/agency/applications?agencyId=' || p_agency_id::text
      ),
      'agency-join-request:' || v_request.id::text || ':' || v_row.target_uid::text
    );
  end loop;

  perform public.agency_audit(
    p_agency_id, 'join_requested', 'agency_join_requests', v_request.id::text,
    null, jsonb_build_object('user_id', v_uid, 'has_message', v_note is not null), null, v_uid
  );

  return jsonb_build_object(
    'request_id', v_request.id,
    'agency_id', p_agency_id,
    'status', v_request.status,
    'created_at', v_request.created_at
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.agency_notify_admins(p_agency_id uuid, p_kind text, p_title text, p_body text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_admin uuid;
  v_data jsonb := coalesce(p_data, '{}'::jsonb);
  v_link text;
  v_agency_id text;
begin
  v_agency_id := nullif(coalesce(v_data ->> 'agency_id', p_agency_id::text), '');

  v_link := case p_kind
    when 'application_submitted' then
      '/admin/agencies?tab=applications'
        || case when nullif(v_data ->> 'application_id', '') is not null
             then '&applicationId=' || (v_data ->> 'application_id') else '' end
    when 'payout_requested' then
      '/admin/agencies?tab=payouts'
        || case when nullif(v_data ->> 'payout_id', '') is not null
             then '&payoutId=' || (v_data ->> 'payout_id') else '' end
    when 'payout_profile_review' then
      '/admin/agencies?tab=profiles'
        || case when nullif(v_data ->> 'payout_profile_id', '') is not null
             then '&profileId=' || (v_data ->> 'payout_profile_id') else '' end
    when 'agency_document_uploaded' then '/admin/agencies?tab=agencies'
    when 'agency_verification_review' then '/admin/agencies?tab=agencies'
    when 'agency_verification_completed' then '/admin/agencies?tab=agencies'
    when 'agency_contact_request' then '/admin/agencies?tab=overview'
    when 'succession_opened' then
      '/admin/agencies?tab=succession'
        || case when nullif(v_data ->> 'case_id', '') is not null
             then '&caseId=' || (v_data ->> 'case_id') else '' end
    when 'leader_candidate' then
      '/admin/agencies?tab=succession'
        || case when nullif(v_data ->> 'case_id', '') is not null
             then '&caseId=' || (v_data ->> 'case_id') else '' end
    else null
  end;

  if v_link is not null
     and p_kind in (
       'agency_document_uploaded',
       'agency_verification_review',
       'agency_verification_completed'
     )
     and v_agency_id is not null then
    v_link := v_link || '&agencyId=' || v_agency_id;
  end if;

  if v_link is not null then
    v_data := v_data || jsonb_build_object(
      'source', 'admin_alert',
      'event', p_kind,
      'deep_link', v_link
    );
  end if;

  for v_admin in
    select am.user_id
    from public.admin_members am
    where am.active
      and (
        am.role = 'super_admin'
        or exists (
          select 1 from public.admin_role_permissions rp
          where rp.role = am.role and rp.permission = 'agencies.view'
        )
        or exists (
          select 1 from public.admin_member_permissions mp
          where mp.user_id = am.user_id and mp.permission = 'agencies.view'
        )
      )
  loop
    perform public.agency_notify(
      v_admin, p_agency_id, p_kind, p_title, p_body, v_data,
      'agency-admin:' || p_kind || ':' || gen_random_uuid()::text
    );
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.agency_succession_on_deletion()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_agency public.agencies;
  v_case_id uuid;
  v_target record;
begin
  if new.user_id is null then
    return new;
  end if;

  for v_agency in
    select * from public.agencies
     where owner_user_id = new.user_id and status = 'active'
  loop
    if exists (
      select 1 from public.agency_succession_cases c
       where c.agency_id = v_agency.id and c.status = 'open'
    ) then
      continue;
    end if;

    update public.agencies set leader_vacant_at = now(), updated_at = now() where id = v_agency.id;

    insert into public.agency_succession_cases (agency_id, former_owner_id)
    values (v_agency.id, new.user_id)
    returning id into v_case_id;

    for v_target in
      select t.user_id, t.role
        from (
          select am.user_id, am.agency_role::text as role
            from public.agency_members am
           where am.agency_id = v_agency.id and am.status = 'active' and am.user_id <> new.user_id
          union all
          select cm.creator_user_id, 'creator'
            from public.agency_creator_memberships cm
           where cm.agency_id = v_agency.id and cm.creator_status = 'active'
             and cm.creator_user_id <> new.user_id
        ) t
    loop
      insert into public.agency_succession_offers (case_id, agency_id, user_id, role)
      values (v_case_id, v_agency.id, v_target.user_id, v_target.role)
      on conflict (case_id, user_id) do nothing;

      perform public.agency_notify(
        v_target.user_id,
        v_agency.id,
        'leader_takeover',
        'Ajans sahibi çekildi',
        v_agency.name || ' ajansının sahibi uygulamadan çekildi. Ajansı sen almak ister misin?',
        jsonb_build_object('case_id', v_case_id, 'deep_link', '/agency/succession'),
        'succession:' || v_case_id::text || ':' || v_target.user_id::text
      );
    end loop;

    perform public.agency_notify_admins(
      v_agency.id,
      'succession_opened',
      'Ajans liderliği boşta',
      v_agency.name || ' ajansının sahibi hesabını sildi. Ekip üyelerine devralma teklifi gönderildi; yeni lideri siz seçeceksiniz.',
      jsonb_build_object('case_id', v_case_id, 'agency_id', v_agency.id)
    );

    perform public.agency_audit(
      v_agency.id, 'leader_vacant', 'agency_succession_case', v_case_id::text,
      null, jsonb_build_object('former_owner_id', new.user_id), 'owner account deleted', new.user_id
    );
  end loop;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.agency_succession_respond(p_case_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_case public.agency_succession_cases;
  v_offer public.agency_succession_offers;
  v_name text;
  v_target record;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_case from public.agency_succession_cases where id = p_case_id for update;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if v_case.status <> 'open' then
    raise exception 'case_closed' using errcode = '22023';
  end if;

  select * into v_offer
    from public.agency_succession_offers
   where case_id = p_case_id and user_id = v_uid
   for update;
  if not found then
    raise exception 'offer_not_found' using errcode = 'P0002';
  end if;
  if v_offer.status not in ('offered', 'candidate') then
    raise exception 'offer_closed' using errcode = '22023';
  end if;

  select coalesce(
    nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
    '@' || coalesce(p.username, 'user')
  )
  into v_name
  from public.profiles p where p.id = v_uid;

  if coalesce(p_accept, false) then
    update public.agency_succession_offers
       set status = 'candidate', responded_at = now(), stats = public.agency_person_stats(v_uid)
     where id = v_offer.id;

    for v_target in
      select am.user_id
        from public.agency_members am
       where am.agency_id = v_case.agency_id and am.status = 'active'
         and am.agency_role in ('owner', 'admin', 'manager') and am.user_id <> v_uid
    loop
      perform public.agency_notify(
        v_target.user_id,
        v_case.agency_id,
        'leader_candidate',
        'Yeni lider adayı',
        coalesce(v_name, 'Bir üye') || ' ajans liderliği için talip oldu.',
        jsonb_build_object('case_id', p_case_id, 'deep_link', '/agency/succession'),
        null
      );
    end loop;

    perform public.agency_notify_admins(
      v_case.agency_id,
      'leader_candidate',
      'Ajans liderliğine yeni talip',
      coalesce(v_name, 'Bir üye') || ' (' || coalesce((select a.name from public.agencies a where a.id = v_case.agency_id), 'Ajans') || ') ajans liderliği için talip oldu. İstatistiklerini inceleyip lideri seçebilirsiniz.',
      jsonb_build_object('case_id', p_case_id, 'agency_id', v_case.agency_id)
    );

    return jsonb_build_object('case_id', p_case_id, 'status', 'candidate');
  end if;

  update public.agency_succession_offers
     set status = 'declined', responded_at = now()
   where id = v_offer.id;
  return jsonb_build_object('case_id', p_case_id, 'status', 'declined');
end;
$function$;

CREATE OR REPLACE FUNCTION public.agency_task_warn(p_task_id uuid, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_task public.agency_tasks;
  v_progress jsonb;
  v_row jsonb;
  v_sent integer := 0;
  v_skipped integer := 0;
  v_bucket bigint;
begin
  select * into v_task from public.agency_tasks where id = p_task_id;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  perform public.agency_require_member(v_task.agency_id, array['owner', 'admin', 'manager']);
  if v_task.status <> 'active' then
    raise exception 'task_not_active' using errcode = '22023';
  end if;

  v_progress := public.agency_task_progress(p_task_id);
  v_bucket := floor(extract(epoch from now()) / 21600)::bigint;

  for v_row in
    select value from jsonb_array_elements(coalesce(v_progress -> 'rows', '[]'::jsonb))
  loop
    if v_row ->> 'state' = 'done' then
      continue;
    end if;
    if p_user_id is not null and (v_row ->> 'user_id')::uuid <> p_user_id then
      continue;
    end if;
    if exists (
      select 1 from public.agency_task_warnings w
       where w.task_id = p_task_id and w.user_id = (v_row ->> 'user_id')::uuid
         and w.created_at > now() - interval '6 hours'
    ) then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    insert into public.agency_task_warnings (task_id, agency_id, user_id, value, target_value, sent_by)
    values (
      p_task_id, v_task.agency_id, (v_row ->> 'user_id')::uuid,
      coalesce((v_row ->> 'value')::bigint, 0), v_task.target_value, v_uid
    );

    perform public.agency_notify(
      (v_row ->> 'user_id')::uuid,
      v_task.agency_id,
      'task_warning',
      'Görev uyarısı',
      '"' || v_task.title || '" görevini yerine getirmen gerekiyor. Hedef: ' || v_task.target_value
        || ', mevcut: ' || coalesce(v_row ->> 'value', '0') || '.',
      jsonb_build_object('task_id', p_task_id, 'deep_link', '/agency/tasks'),
      'task_warn:' || p_task_id::text || ':' || (v_row ->> 'user_id') || ':' || v_bucket::text
    );
    v_sent := v_sent + 1;
  end loop;

  perform public.agency_audit(
    v_task.agency_id, 'task_warn', 'agency_task', p_task_id::text,
    null, jsonb_build_object('sent', v_sent, 'skipped', v_skipped), null, v_uid
  );

  return jsonb_build_object(
    'sent', v_sent,
    'skipped', v_skipped,
    'total', jsonb_array_length(coalesce(v_progress -> 'rows', '[]'::jsonb))
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_agency_succession_pick(p_case_id uuid, p_user_id uuid, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_case public.agency_succession_cases;
  v_agency public.agencies;
  v_offer public.agency_succession_offers;
  v_username text;
  v_name text;
  v_target record;
begin
  perform public.admin_require('agencies.manage');
  if p_user_id is null then
    raise exception 'user_required' using errcode = '22023';
  end if;

  select * into v_case from public.agency_succession_cases where id = p_case_id for update;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if v_case.status <> 'open' then
    raise exception 'case_closed' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_case.agency_id for update;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select * into v_offer
    from public.agency_succession_offers
   where case_id = p_case_id and user_id = p_user_id
   for update;
  if not found then
    raise exception 'offer_not_found' using errcode = 'P0002';
  end if;
  if v_offer.status not in ('candidate', 'offered') then
    raise exception 'offer_closed' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  update public.agencies
     set owner_user_id = p_user_id, leader_vacant_at = null, updated_at = now()
   where id = v_agency.id;

  update public.agency_members
     set status = 'removed', updated_at = now()
   where agency_id = v_agency.id and user_id = v_case.former_owner_id and status <> 'removed';

  update public.agency_members
     set agency_role = 'admin', updated_at = now()
   where agency_id = v_agency.id and user_id <> p_user_id
     and agency_role = 'owner' and status = 'active';

  if exists (select 1 from public.agency_members where agency_id = v_agency.id and user_id = p_user_id) then
    update public.agency_members
       set agency_role = 'owner', status = 'active',
           joined_at = coalesce(joined_at, now()), updated_at = now()
     where agency_id = v_agency.id and user_id = p_user_id;
  else
    insert into public.agency_members (agency_id, user_id, agency_role, status, joined_at)
    values (v_agency.id, p_user_id, 'owner', 'active', now());
  end if;

  update public.agency_succession_cases
     set status = 'resolved',
         selected_user_id = p_user_id,
         resolved_by = v_uid,
         resolved_at = now(),
         note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_case_id;

  update public.agency_succession_offers
     set status = 'not_selected',
         responded_at = coalesce(responded_at, now())
   where case_id = p_case_id and user_id <> p_user_id and status in ('offered', 'candidate');

  update public.agency_succession_offers
     set status = 'selected', responded_at = coalesce(responded_at, now())
   where case_id = p_case_id and user_id = p_user_id;

  select p.username,
         coalesce(nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''), '@' || coalesce(p.username, 'user'))
    into v_username, v_name
    from public.profiles p where p.id = p_user_id;

  perform public.agency_notify(
    p_user_id, v_agency.id, 'leader_selected', 'Ajans lideri oldun',
    v_agency.name || ' ajansının yeni lideri olarak seçildin. Ajans panelinden ekibini ve görevleri yönetebilirsin.',
    jsonb_build_object('case_id', p_case_id, 'deep_link', '/agency/dashboard'),
    'succession_selected:' || p_case_id::text
  );

  for v_target in
    select o.user_id from public.agency_succession_offers o
     where o.case_id = p_case_id and o.user_id <> p_user_id and o.status = 'not_selected'
  loop
    perform public.agency_notify(
      v_target.user_id, v_agency.id, 'leader_resolved', 'Ajans liderliği belirlendi',
      v_agency.name || ' ajansının yeni lideri ' || v_name || ' (@' || coalesce(v_username, '') || ') olarak seçildi.',
      jsonb_build_object('case_id', p_case_id, 'deep_link', '/agency/dashboard'),
      'succession_resolved:' || p_case_id::text || ':' || v_target.user_id::text
    );
  end loop;

  perform public.agency_audit(
    v_agency.id, 'leader_selected', 'agency', v_agency.id::text,
    jsonb_build_object('owner_user_id', v_case.former_owner_id),
    jsonb_build_object('owner_user_id', p_user_id, 'case_id', p_case_id),
    nullif(btrim(coalesce(p_note, '')), ''), v_uid
  );

  return jsonb_build_object(
    'case_id', p_case_id,
    'agency_id', v_agency.id,
    'owner_user_id', p_user_id,
    'username', v_username
  );
end;
$function$;
