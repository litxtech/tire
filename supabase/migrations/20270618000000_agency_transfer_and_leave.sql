-- Ajans değiştirme (transfer) ve ayrılma akışı.
--
-- Hedeflenen davranış: Bir üretici başka bir ajansa başvurduğunda, karşı ajans
-- başvuruyu onaylayıp üretici de daveti kabul ettiğinde eski ajans ortaklığı
-- otomatik sonlandırılır ve üretici yeni ajansa geçer. Üretici ayrıca kendi
-- panelinden "Ortaklıktan ayrıl" ile ajansından çıkabilir
-- (agency_creator_leave — değişmedi).
--
-- Önceki durum: agency_join_apply / agency_creator_invite / ve
-- agency_creator_respond üreticinin başka ajansa bağlı olmasını
-- (user_in_agency_cannot_apply, creator_has_exclusive_agency) sert biçimde
-- engelliyordu; başvuru onaylansa bile eski üyelik kapatılmadığından kişi iki
-- ajansa birden bağlı kalıyor ya da münhasırlık kısıtına takılıyordu.
--
-- Canlı tanımlar Management API'den pg_get_functiondef ile alınıp yalnızca
-- ilgili bloklar değiştirildi. Değişen fonksiyonlar:
--   * agency_join_apply        : üretici üyeliği artık başvuruyu engellemez
--                                (personel ve temsilci kilidi durur); münhasırlık
--                                ön denetimi kaldırıldı.
--   * agency_creator_invite    : münhasır üreticiyi davet etme ön denetimi
--                                kaldırıldı (davet mevcut sözleşmeyi bozmaz).
--   * agency_creator_respond   : kabulde eski aktif/duraklatılmış üyelikler
--                                sonlandırılır, eski ajansa creator_left_agency
--                                bildirimi gider, denetim kaydına
--                                creator_transferred yazılır; dönüşe
--                                transferred_count eklenir.
--   * agency_public_profile    : in_agency sadece personel/temsilci kilidini
--                                temsil eder; viewer.will_transfer eklendi.

begin;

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
  -- Başka bir ajansın ekibinde (personel) ya da aktif temsilcisi olan kişi
  -- yeni bir ajansa katılım isteği gönderemez; önce o ajansla ilişiğini
  -- sonlandırması gerekir. Üretici üyeliği (active/paused) artık başvuruyu
  -- engellemez: başvuru onaylanıp üretici kabul edince eski ajans üyeliği
  -- agency_creator_respond içinde otomatik sonlandırılır (ajans değiştirme).
  -- Aynı ajansın üyelikleri yukarıdaki daha özel hatalarla döner.
  if exists (
    select 1 from public.agency_members m
     where m.user_id = v_uid
       and m.status = 'active'
  ) or exists (
    select 1 from public.agency_representatives r
     where r.user_id = v_uid
       and r.status = 'active'
  ) then
    raise exception 'user_in_agency_cannot_apply' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.agency_join_requests jr
     where jr.agency_id = p_agency_id and jr.user_id = v_uid and jr.status = 'pending'
  ) then
    raise exception 'join_request_pending' using errcode = '23505';
  end if;
  -- Münhasırlık ön denetimi kaldırıldı: kabul anında eski ajans üyeliği
  -- (münhasır olsa bile) sonlandırılıp yeni üyelik etkinleştirilir; böylece
  -- münhasır üretici de ajans değiştirebilir. Kısmi tekil indeks yalnızca tek
  -- bir aktif münhasır üyeliğe izin verir ve eski kayıt önce kapatılır.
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
$function$;

revoke all on function public.agency_join_apply(uuid, text) from public, anon;
grant execute on function public.agency_join_apply(uuid, text) to authenticated;
comment on function public.agency_join_apply(uuid, text) is
  'Ajansa katılım başvurusu; üretici üyeliği başvuruyu engellemez, kabulde eski ajans otomatik sonlandırılır.';

CREATE OR REPLACE FUNCTION public.agency_creator_invite(p_agency_id uuid, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_target uuid;
  v_agency public.agencies;
  v_membership public.agency_creator_memberships;
  v_plan public.commission_plans;
  v_plan_id uuid := nullif(p_data ->> 'commission_plan_id', '')::uuid;
  v_exclusive boolean := coalesce((p_data ->> 'exclusive')::boolean,
    (select exclusivity_default from public.agency_settings where id = 1));
  v_existing public.agency_creator_memberships;
begin
  v_member := public.agency_require_member(p_agency_id, array['owner', 'admin', 'manager']);
  select * into v_agency from public.agencies where id = p_agency_id;

  v_target := public.agency_user_id_by_username(p_data ->> 'username');
  if v_target is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if v_target = v_uid then
    raise exception 'cannot_invite_self' using errcode = '22023';
  end if;

  if v_plan_id is not null then
    select * into v_plan from public.commission_plans
    where id = v_plan_id
      and plan_type = 'creator_revenue'
      and status in ('approved', 'active');
    if not found then
      raise exception 'invalid_commission_plan' using errcode = '22023';
    end if;
  end if;

  -- Münhasır üretici başka ajandan davet edilebilir: davet kabul edilince
  -- eski ajans üyeliği otomatik sonlandırılır (agency_creator_respond).
  -- Davet göndermek tek başına mevcut sözleşmeyi etkilemez.

  select * into v_existing from public.agency_creator_memberships
  where agency_id = p_agency_id and creator_user_id = v_target;

  if found and v_existing.creator_status in ('invited', 'pending_acceptance', 'active') then
    raise exception 'creator_membership_exists' using errcode = '23505';
  end if;

  if found then
    update public.agency_creator_memberships
    set creator_status = 'invited', contract_status = 'pending',
        commission_plan_id = v_plan_id, exclusive = v_exclusive,
        start_date = current_date, end_date = null, accepted_at = null,
        terminated_at = null, assigned_by = v_uid, updated_at = now()
    where id = v_existing.id
    returning * into v_membership;
  else
    insert into public.agency_creator_memberships (
      agency_id, creator_user_id, creator_status, contract_status,
      commission_plan_id, exclusive, start_date, assigned_by
    )
    values (
      p_agency_id, v_target, 'invited', 'pending', v_plan_id, v_exclusive,
      current_date, v_uid
    )
    returning * into v_membership;
  end if;

  perform public.agency_notify(
    v_target, p_agency_id, 'creator_invitation',
    'Creator agency invitation',
    v_agency.name || ' invited you to join their creator network on Sigo.',
    jsonb_build_object(
      'membership_id', v_membership.id,
      'agency_name', v_agency.name,
      'exclusive', v_exclusive
    ),
    'agency-creator-invite:' || v_membership.id::text
  );

  perform public.agency_audit(
    p_agency_id, 'creator_invited', 'agency_creator_memberships', v_membership.id::text,
    null, jsonb_build_object('creator_user_id', v_target, 'exclusive', v_exclusive), null, v_uid
  );

  return jsonb_build_object(
    'membership_id', v_membership.id,
    'creator_status', v_membership.creator_status,
    'contract_status', v_membership.contract_status
  );
end;
$function$;

revoke all on function public.agency_creator_invite(uuid, jsonb) from public, anon;
grant execute on function public.agency_creator_invite(uuid, jsonb) to authenticated;
comment on function public.agency_creator_invite(uuid, jsonb) is
  'Üretici daveti; başka ajandaki üretici de davet edilebilir (kabulde aktarım yapılır).';

CREATE OR REPLACE FUNCTION public.agency_creator_respond(p_membership_id uuid, p_accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_membership public.agency_creator_memberships;
  v_agency public.agencies;
  v_version_id uuid;
  v_old public.agency_creator_memberships;
  v_prev public.agency_creator_memberships;
  v_old_agency public.agencies;
  v_transferred integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_membership
  from public.agency_creator_memberships
  where id = p_membership_id and creator_user_id = v_uid;
  if not found then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;
  if v_membership.creator_status not in ('invited', 'pending_acceptance') then
    raise exception 'invalid_state_transition' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_membership.agency_id;

  if coalesce(p_accept, false) then
    -- Ajans değiştirme: yeni ajans üyeliği etkinleştirilmeden önce kişinin
    -- başka ajanslardaki aktif/duraklatılmış üretici kayıtları sonlandırılır.
    -- Eski kayıt önce kapatılır; böylece tek aktif münhasır üyelik kısıtı da
    -- (agency_creator_one_active_exclusive_uidx) ihlal edilmez. Komisyon
    -- kayıtları korunur, yalnızca ortaklık kapanır. Guard tetikleyicisi
    -- üreticinin kendi aktif/duraklatılmış kaydını kapatmasına izin verir.
    for v_old in
      select * from public.agency_creator_memberships cm
      where cm.creator_user_id = v_uid
        and cm.id <> v_membership.id
        and cm.creator_status in ('active', 'paused')
      order by cm.created_at
    loop
      v_prev := v_old;

      update public.agency_creator_memberships
      set creator_status = 'terminated', contract_status = 'ended',
          end_date = current_date, terminated_at = now(), updated_at = now()
      where id = v_old.id
      returning * into v_old;

      v_transferred := v_transferred + 1;

      select * into v_old_agency from public.agencies where id = v_old.agency_id;
      if found and v_old_agency.owner_user_id is not null then
        perform public.agency_notify(
          v_old_agency.owner_user_id, v_old.agency_id, 'creator_left_agency',
          'Creator left the agency',
          'A creator moved to another agency. Existing commissions are preserved.',
          jsonb_build_object(
            'membership_id', v_old.id,
            'creator_user_id', v_uid,
            'reason', 'transferred',
            'new_agency_id', v_membership.agency_id,
            'new_agency_name', v_agency.name
          ),
          'agency-creator-left:' || v_old.id::text
        );
      end if;

      perform public.agency_audit(
        v_old.agency_id, 'creator_transferred', 'agency_creator_memberships', v_old.id::text,
        jsonb_build_object(
          'creator_status', v_prev.creator_status,
          'contract_status', v_prev.contract_status,
          'exclusive', v_prev.exclusive
        ),
        jsonb_build_object(
          'creator_status', v_old.creator_status,
          'contract_status', v_old.contract_status,
          'new_agency_id', v_membership.agency_id
        ),
        'transferred_to_another_agency', v_uid
      );
    end loop;

    update public.agency_creator_memberships
    set creator_status = 'active', contract_status = 'active',
        accepted_at = now(), start_date = current_date, end_date = null,
        updated_at = now()
    where id = v_membership.id
    returning * into v_membership;

    select v.id into v_version_id
    from public.creator_agreements a
    join public.creator_agreement_versions v on v.id = a.current_version_id
    where a.agency_id = v_membership.agency_id or a.agency_id is null
    order by (a.agency_id is not null) desc
    limit 1;

    if v_version_id is not null then
      insert into public.agreement_acceptances (
        agreement_kind, agency_id, creator_version_id, user_id, terms_hash
      )
      select 'creator', v_membership.agency_id, v_version_id, v_uid, v.terms_hash
      from public.creator_agreement_versions v
      where v.id = v_version_id
      on conflict do nothing;
    end if;

    perform public.agency_notify(
      v_agency.owner_user_id, v_membership.agency_id, 'creator_invitation_accepted',
      'Creator invitation accepted',
      'A creator accepted your invitation to join ' || v_agency.name || '.',
      jsonb_build_object('membership_id', v_membership.id, 'creator_user_id', v_uid)
    );
  else
    update public.agency_creator_memberships
    set creator_status = 'rejected', contract_status = 'ended',
        terminated_at = now(), updated_at = now()
    where id = v_membership.id
    returning * into v_membership;

    perform public.agency_notify(
      v_agency.owner_user_id, v_membership.agency_id, 'creator_invitation_rejected',
      'Creator invitation declined',
      'A creator declined your agency invitation.',
      jsonb_build_object('membership_id', v_membership.id)
    );
  end if;

  perform public.agency_audit(
    v_membership.agency_id,
    case when p_accept then 'creator_invitation_accepted' else 'creator_invitation_rejected' end,
    'agency_creator_memberships', v_membership.id::text, null, null, null, v_uid
  );

  return jsonb_build_object(
    'membership_id', v_membership.id,
    'creator_status', v_membership.creator_status,
    'transferred_count', v_transferred
  );
end;
$function$;

revoke all on function public.agency_creator_respond(uuid, boolean) from public, anon;
grant execute on function public.agency_creator_respond(uuid, boolean) to authenticated;
comment on function public.agency_creator_respond(uuid, boolean) is
  'Üretici davet yanıtı; kabulde diğer ajanslardaki aktif/duraklatılmış üyelikler sonlandırılıp yeni ajansa geçirilir.';

CREATE OR REPLACE FUNCTION public.agency_public_profile(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_as_of timestamptz := now();
  v_agency public.agencies;
  v_owner_id uuid;
  v_owner_effective uuid;
  v_member_role text;
  v_is_owner_profile boolean := false;
  v_is_member_profile boolean := false;
  v_is_member boolean := false;
  v_can_manage boolean := false;
  v_pending boolean := false;
  v_pending_id uuid;
  v_self boolean := false;
  v_in_agency boolean := false;
  v_creator_elsewhere boolean := false;
  v_show_team boolean;
  v_show_rates boolean;
  v_show_volume boolean;
  v_roster jsonb;
  v_staff jsonb;
  v_owner jsonb;
  v_volume jsonb;
  v_lifetime jsonb;
  v_conditions text[];
  v_conditions_met integer := 0;
  v_power jsonb;
  v_power_score integer := 0;
  v_rank integer;
  v_rank_total integer;
  v_minutes_all bigint := 0;
  v_calls_all integer := 0;
  v_minutes_30d bigint := 0;
  v_calls_30d integer := 0;
  v_coins_all bigint := 0;
  v_coins_30d bigint := 0;
  v_active_creators integer := 0;
  v_recent_creators integer := 0;
  v_online_creators integer := 0;
  v_team_size integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    return null;
  end if;

  -- Ajansı kimlik hesabından, aktif üyelikten veya aktif temsilcilikten çöz.
  -- Kimlik eşleşmesi önceliklidir; ardından rol yetkisi ve ajans kimliği gelir.
  select a.* into v_agency
    from public.agencies a
   where a.status = 'active'
     and (
       a.agency_user_id = p_user_id
       or exists (
         select 1
           from public.agency_members m
          where m.agency_id = a.id
            and m.user_id = p_user_id
            and m.status = 'active'
       )
       or exists (
         select 1
           from public.agency_representatives r
          where r.agency_id = a.id
            and r.user_id = p_user_id
            and r.status = 'active'
       )
     )
     and (
       a.agency_user_id is null
       or exists (
         select 1
           from public.profiles pr
           join public.profiles_private pp on pp.user_id = pr.id
          where pr.id = a.agency_user_id
            and pr.discoverable
            and pp.status = 'active'
       )
     )
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p_user_id)
           or (b.blocker_id = p_user_id and b.blocked_id = v_uid)
           or (
             a.agency_user_id is not null
             and (
               (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
               or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
             )
           )
     )
   order by
     (a.agency_user_id = p_user_id) desc nulls last,
     coalesce((
       select min(case m.agency_role::text
                    when 'owner' then 1
                    when 'admin' then 2
                    when 'manager' then 3
                    when 'representative' then 4
                    when 'finance' then 5
                    when 'viewer' then 6
                    else 9
                  end)
         from public.agency_members m
        where m.agency_id = a.id
          and m.user_id = p_user_id
          and m.status = 'active'
     ), 7) asc,
     a.id
   limit 1;

  if v_agency.id is null then
    return null;
  end if;

  v_show_team := coalesce(v_agency.show_team, true);
  v_show_rates := coalesce(v_agency.show_rates, true);
  v_show_volume := coalesce(v_agency.show_volume, true);
  v_self := coalesce(v_agency.agency_user_id = v_uid, false);

  -- Profilin bu ajansla ilişkisi: aktif ekip üyeliği (her rol) ya da aktif
  -- temsilcilik. Kimlik hesabı ayrı yoldan çözülür; üyeliği yoksa rolü null.
  select m.agency_role::text into v_member_role
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = p_user_id
     and m.status = 'active'
   limit 1;

  if v_member_role is null then
    select 'representative' into v_member_role
      from public.agency_representatives r
     where r.agency_id = v_agency.id
       and r.user_id = p_user_id
       and r.status = 'active'
     limit 1;
  end if;

  v_is_member_profile := v_member_role is not null;
  v_is_owner_profile := coalesce(v_member_role = 'owner', false);

  select m.user_id into v_owner_id
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active'
     and m.agency_role::text = 'owner'
   order by m.joined_at nulls last, m.created_at nulls last, m.id
   limit 1;

  v_owner_effective := coalesce(v_owner_id, v_agency.owner_user_id, v_agency.agency_user_id);

  select count(*) > 0 into v_is_member
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active';

  -- Vitrindeki "ismi düzenle" girişi yalnızca ajans sahibi/yöneticisi için çizilir.
  select count(*) > 0 into v_can_manage
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active'
     and m.agency_role::text in ('owner', 'admin');

  select jr.id into v_pending_id
    from public.agency_join_requests jr
   where jr.agency_id = v_agency.id
     and jr.user_id = v_uid
     and jr.status = 'pending'
   order by jr.created_at desc
   limit 1;
  v_pending := v_pending_id is not null;

  -- İzleyici başka bir ajansta personel (ekip üyesi) ya da aktif temsilci
  -- olarak bağlı mı? Bu ilişki başvuruyu kilitler; önce sonlandırması gerekir.
  -- Üretici üyeliği artık kilit değildir: kabul edilince eski ajans üyeliği
  -- otomatik sonlandırılır ve kişi yeni ajansa geçer.
  v_in_agency :=
    exists (
      select 1 from public.agency_members m
       where m.user_id = v_uid
         and m.status = 'active'
    )
    or exists (
      select 1 from public.agency_representatives r
       where r.user_id = v_uid
         and r.status = 'active'
    );

  -- Üretici olarak başka bir ajansa bağlı mı (active/paused)? Başvuru ve kabul
  -- sırasında eski ajans ortaklığı kapanacağı için arayüzde aktarım bilgisi
  -- göstermek üzere işaretlenir.
  v_creator_elsewhere := exists (
    select 1 from public.agency_creator_memberships cm
     where cm.creator_user_id = v_uid
       and cm.creator_status in ('active', 'paused')
       and cm.agency_id <> v_agency.id
  );

  -- Kişiler kümesi: aktif ekip ∪ aktif yaratıcı kayıtları (tekil).
  -- Tüm zamanlar sıfırlanmaz; ajansın başlangıcından bu yana birikir.
  -- Yalnızca dakika / görüşme / brüt coin cirosu okunur; net kazanç,
  -- komisyon, bakiye ve ödeme bilgisi hiç okunmaz.
  with people as (
    select m.user_id
      from public.agency_members m
     where m.agency_id = v_agency.id
       and m.status = 'active'
    union
    select cm.creator_user_id
      from public.agency_creator_memberships cm
     where cm.agency_id = v_agency.id
       and cm.creator_status = 'active'
  ),
  ca as (
    select (coalesce(sum(c.billed_seconds) filter (where coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_all,
           count(*) filter (where c.status = 'ended')::int as calls_all,
           (coalesce(sum(c.billed_seconds) filter (where c.ended_at >= v_as_of - interval '30 days' and coalesce(c.billed_seconds, 0) > 0), 0) / 60)::bigint as minutes_30d,
           count(*) filter (where c.status = 'ended' and c.ended_at >= v_as_of - interval '30 days')::int as calls_30d
      from public.calls c
     where c.callee_id in (select user_id from people)
  ),
  ea as (
    select coalesce(sum(el.gross_coins), 0)::bigint as coins_all,
           coalesce(sum(el.gross_coins) filter (where el.created_at >= v_as_of - interval '30 days'), 0)::bigint as coins_30d
      from public.earnings_ledger el
     where el.user_id in (select user_id from people)
       and el.status in ('pending', 'available', 'paid')
  )
  select ca.minutes_all, ca.calls_all, ca.minutes_30d, ca.calls_30d, ea.coins_all, ea.coins_30d
    into v_minutes_all, v_calls_all, v_minutes_30d, v_calls_30d, v_coins_all, v_coins_30d
    from ca cross join ea;

  select count(*)::int into v_active_creators
    from public.agency_creator_memberships cm
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active';

  select count(*)::int into v_recent_creators
    from public.agency_creator_memberships cm
    join public.user_presence up on up.user_id = cm.creator_user_id
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active'
     and up.last_seen_at > v_as_of - interval '30 days';

  select count(*)::int into v_online_creators
    from public.agency_creator_memberships cm
    join public.user_presence up on up.user_id = cm.creator_user_id
   where cm.agency_id = v_agency.id
     and cm.creator_status = 'active'
     and up.last_seen_at > v_as_of - interval '2 minutes';

  select count(*)::int into v_team_size
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active';

  v_conditions := public.agency_conditions(
    v_agency.verification_status::text = 'verified',
    coalesce(v_agency.applications_open, true),
    v_team_size,
    v_active_creators,
    v_minutes_all,
    v_coins_all,
    (v_minutes_30d > 0 or v_coins_30d > 0)
  );
  v_conditions_met := coalesce(cardinality(v_conditions), 0);

  v_power := public.agency_power_breakdown(v_agency.id);
  v_power_score := coalesce((v_power ->> 'score')::int, 0);

  if v_show_volume then
    v_volume := jsonb_build_object(
      'minutes_30d', v_minutes_30d,
      'calls_30d', v_calls_30d,
      'coins_30d', v_coins_30d
    );
    v_lifetime := jsonb_build_object(
      'minutes_all', v_minutes_all,
      'calls_all', v_calls_all,
      'coins_all', v_coins_all
    );
  else
    v_volume := null;
    v_lifetime := null;
  end if;

  -- Varsayılan (score) sıralamadaki yer; listelenmeyen ajanslarda null.
  select r.rk, r.rt
    into v_rank, v_rank_total
    from (
      select s.agency_id,
             row_number() over (
               order by s.power_score desc,
                        s.conditions_met desc,
                        s.minutes_all desc,
                        s.coins_all desc,
                        s.active_creators desc,
                        s.team_size desc,
                        lower(s.name) asc,
                        s.agency_id asc
             ) as rk,
             count(*) over () as rt
        from public.agency_rank_source(v_uid) s
    ) r
   where r.agency_id = v_agency.id;

  -- Sahip kartı (ekip listesi kapalı olsa da ajansın sahibi görünür).
  select jsonb_build_object(
           'user_id', p.id,
           'username', p.username,
           'display_name', nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
           'avatar_url', p.avatar_url,
           'is_online', coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false),
           'price_per_minute', case when v_show_rates then p.price_per_minute else null::smallint end,
           'minutes_all', case when v_show_volume then coalesce((
                  select (sum(cc.billed_seconds) / 60)::bigint
                    from public.calls cc
                   where cc.callee_id = p.id
                     and coalesce(cc.billed_seconds, 0) > 0
                ), 0) else null end,
           'coins_all', case when v_show_volume then coalesce((
                  select sum(el.gross_coins)::bigint
                    from public.earnings_ledger el
                   where el.user_id = p.id
                     and el.status in ('pending', 'available', 'paid')
                ), 0) else null end
         )
    into v_owner
    from public.profiles p
    left join public.user_presence up on up.user_id = p.id
   where p.id = v_owner_effective;

  if v_show_team then
    -- Ekip (staff): agency_members aktif üyeleri; sahip en başta.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', s.id,
             'role', s.role,
             'username', s.username,
             'display_name', s.display_name,
             'avatar_url', s.avatar_url,
             'is_online', s.is_online,
             'price_per_minute', s.price_per_minute,
             'minutes_30d', s.minutes_30d,
             'calls_30d', s.calls_30d,
             'coins_30d', s.coins_30d,
             'minutes_all', s.minutes_all,
             'calls_all', s.calls_all,
             'coins_all', s.coins_all,
             'joined_at', s.joined_at
           ) order by s.role_prio, s.is_online desc, s.seen_at desc nulls last, s.username), '[]'::jsonb)
      into v_staff
      from (
        select m.user_id,
               m.agency_role::text as role,
               case m.agency_role::text
                 when 'owner' then 0
                 when 'admin' then 1
                 else 2
               end as role_prio,
               p.id,
               p.username,
               nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), '') as display_name,
               p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_all,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                    ), 0) else null end as calls_all,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_all,
               to_char(coalesce(m.joined_at, m.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as joined_at
          from public.agency_members m
          join public.profiles p on p.id = m.user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where m.agency_id = v_agency.id
           and m.status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by role_prio, is_online desc, seen_at desc nulls last, p.username
         limit 24
      ) s;

    -- Yaratıcılar: aktif yaratıcı kayıtları; tüm zamanlar alanları eklendi.
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', c.id,
             'username', c.username,
             'display_name', c.first_name,
             'avatar_url', c.avatar_url,
             'is_online', c.is_online,
             'price_per_minute', c.price_per_minute,
             'minutes_30d', c.minutes_30d,
             'calls_30d', c.calls_30d,
             'coins_30d', c.coins_30d,
             'minutes_all', c.minutes_all,
             'calls_all', c.calls_all,
             'coins_all', c.coins_all
           ) order by c.is_online desc, c.seen_at desc nulls last), '[]'::jsonb)
      into v_roster
      from (
        select p.id, p.username, p.first_name, p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_all,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.status = 'ended'
                    ), 0) else null end as calls_all,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_all
          from public.agency_creator_memberships cm
          join public.profiles p on p.id = cm.creator_user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by up.last_seen_at desc nulls last
         limit 24
      ) c;
  else
    v_staff := null;
    v_roster := null;
  end if;

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_user_id', v_agency.agency_user_id,
    'owner_user_id', v_owner_effective,
    'is_owner_profile', v_is_owner_profile,
    'is_member_profile', v_is_member_profile,
    'member_role', v_member_role,
    'name', v_agency.name,
    'slug', v_agency.slug,
    'username', (select pr.username from public.profiles pr where pr.id = v_agency.agency_user_id),
    'logo_url', v_agency.logo_url,
    'cover_url', v_agency.cover_url,
    'public_bio', nullif(btrim(coalesce(nullif(btrim(coalesce(v_agency.public_bio, '')), ''),
                                        coalesce(v_agency.description, ''), '')), ''),
    'website_url', v_agency.website_url,
    'country_code', v_agency.country_code,
    'agency_level', v_agency.agency_level,
    'verification_status', v_agency.verification_status::text,
    'listing_enabled', coalesce(v_agency.listing_enabled, true),
    'applications_open', coalesce(v_agency.applications_open, true),
    'rank', v_rank,
    'rank_total', v_rank_total,
    'power_score', v_power_score,
    'conditions', to_jsonb(v_conditions),
    'conditions_met', v_conditions_met,
    'conditions_total', 6,
    'visibility', jsonb_build_object(
      'show_team', v_show_team,
      'show_rates', v_show_rates,
      'show_volume', v_show_volume
    ),
    'highlights', coalesce(v_agency.highlights, '[]'::jsonb),
    'owner', v_owner,
    'metrics', jsonb_build_object(
      'active_creators', v_active_creators,
      'recent_creators', v_recent_creators,
      'online_creators', v_online_creators,
      'team_size', v_team_size
    ),
    'volume', v_volume,
    'lifetime', v_lifetime,
    'power', case when v_show_volume then v_power else null end,
    'viewer', jsonb_build_object(
      'is_member', v_is_member,
      'is_self', v_self,
      'can_manage', v_can_manage,
      'has_pending_request', v_pending,
      'pending_request_id', v_pending_id,
      'in_agency', v_in_agency,
      'will_transfer', (v_creator_elsewhere and not v_in_agency and not v_is_member and not v_self),
      'can_apply', (
        not v_self
        and not v_is_member
        and not v_in_agency
        -- Bekleyen başvurusu olan yeniden başvurmaz: agency_join_apply onu
        -- join_request_pending ile reddediyor, payload da aynı şeyi söylemeli.
        and not v_pending
        and coalesce(v_agency.applications_open, true)
        and public.account_is_person(v_uid)
      )
    ),
    'staff', v_staff,
    'creators', v_roster
  );
end;
$function$;

revoke all on function public.agency_public_profile(uuid) from public, anon;
grant execute on function public.agency_public_profile(uuid) to authenticated;
comment on function public.agency_public_profile(uuid) is
  'Ajans vitrin profili; can_apply üretici üyeliğinden bağımsızdır, will_transfer aktarım olacağını bildirir.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270618000000', 'agency_transfer_and_leave')
on conflict (version) do update set name = excluded.name;

commit;
