-- 20270516000000_agency_admin_members_avatars.sql
-- Admin > Ajanslar ekranı: ajans avatarı (logo), ekip üyesi avatarları ve
-- yöneticinin üyeyi ajandan çıkarması.
-- 1) admin_agencies: her satıra 'logo_url' eklenir (liste kartındaki ajans
--    avatarı için).
-- 2) admin_agency_detail: ekip üyelerine 'avatar_url' eklenir
--    (profiles.avatar_url); ajans nesnesindeki logo_url zaten vardı.
-- 3) admin_agency_remove_member(p_agency_id, p_user_id, p_reason): yalnızca
--    agencies.manage yetkisiyle çalışır. Üyeyi ajanstan çıkarır: ajans
--    sahibi çıkarılamaz (cannot_remove_owner). agency_members ve
--    agency_representatives satırları 'removed' olur, üyeye ajans bildirimi
--    gider, ajans denetim kaydına ve admin denetim kaydına yazılır. Ajans
--    grubu odası mevcut agency_room_after_member_change tetikleyicisiyle
--    otomatik eşitlenir.

-- ---------------------------------------------------------------------------
-- 1) admin_agencies: satırlara logo_url eklenir
-- ---------------------------------------------------------------------------
create or replace function public.admin_agencies(
  p_status text default 'all',
  p_search text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_filter text := lower(coalesce(p_status, 'all'));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('agencies.view');

  select count(*) into v_total
  from public.agencies a
  where (v_filter = 'all' or a.status::text = v_filter)
    and (v_search is null or a.name ilike '%' || v_search || '%'
      or a.slug ilike '%' || v_search || '%' or a.legal_name ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id, 'name', x.name, 'slug', x.slug, 'country_code', x.country_code,
    'logo_url', x.logo_url,
    'status', x.status, 'verification_status', x.verification_status,
    'agency_level', x.agency_level, 'owner_username', x.owner_username,
    'created_at', x.created_at, 'approved_at', x.approved_at,
    'members', x.members, 'creators', x.creators, 'referrals', x.referrals,
    'commission_minor', x.commission_minor, 'currency_code', x.currency_code
  ) order by x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select a.*, p.username as owner_username,
      (select count(*) from public.agency_members m where m.agency_id = a.id and m.status = 'active') as members,
      (select count(*) from public.agency_creator_memberships c where c.agency_id = a.id and c.creator_status = 'active') as creators,
      (select count(*) from public.agency_referral_attributions r where r.agency_id = a.id) as referrals,
      (select sum(l.commission_amount_minor) from public.agency_commission_ledger l
        where l.agency_id = a.id and l.ledger_status <> 'rejected') as commission_minor,
      (select l.currency_code from public.agency_commission_ledger l
        where l.agency_id = a.id order by l.created_at desc limit 1) as currency_code
    from public.agencies a
    join public.profiles p on p.id = a.owner_user_id
    where (v_filter = 'all' or a.status::text = v_filter)
      and (v_search is null or a.name ilike '%' || v_search || '%'
        or a.slug ilike '%' || v_search || '%' or a.legal_name ilike '%' || v_search || '%')
    order by a.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$function$;

revoke all on function public.admin_agencies(text, text, integer, integer) from public, anon;
grant execute on function public.admin_agencies(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) admin_agency_detail: ekip üyelerine avatar_url eklenir
-- ---------------------------------------------------------------------------
create or replace function public.admin_agency_detail(p_agency_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_agency public.agencies;
  v_plan public.commission_plans;
  v_app public.agency_applications;
  v_members jsonb;
  v_wallets jsonb;
  v_ledger jsonb;
  v_payouts jsonb;
begin
  perform public.admin_require('agencies.view');
  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  select * into v_plan from public.commission_plans where id = v_agency.commission_plan_id;
  select * into v_app from public.agency_applications where agency_id = v_agency.id
  order by created_at desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'member_id', m.id, 'user_id', m.user_id, 'username', p.username,
    'avatar_url', p.avatar_url,
    'role', m.agency_role, 'status', m.status, 'joined_at', m.joined_at
  ) order by m.created_at), '[]'::jsonb)
  into v_members
  from public.agency_members m
  join public.profiles p on p.id = m.user_id
  where m.agency_id = p_agency_id and m.status <> 'removed';

  v_wallets := public.agency_wallet_refresh_all(p_agency_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'commission_type', l.commission_type, 'ledger_status', l.ledger_status,
    'commission_amount_minor', l.commission_amount_minor, 'currency_code', l.currency_code,
    'source_type', l.source_type, 'created_at', l.created_at
  ) order by l.created_at desc), '[]'::jsonb)
  into v_ledger
  from (
    select * from public.agency_commission_ledger where agency_id = p_agency_id
    order by created_at desc limit 20
  ) l;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'amount_minor', p.amount_minor, 'currency_code', p.currency_code,
    'payout_status', p.payout_status, 'requested_at', p.requested_at
  ) order by p.requested_at desc), '[]'::jsonb)
  into v_payouts
  from (
    select * from public.agency_payouts where agency_id = p_agency_id
    order by requested_at desc limit 10
  ) p;

  return jsonb_build_object(
    'agency', jsonb_build_object(
      'id', v_agency.id, 'name', v_agency.name, 'slug', v_agency.slug,
      'legal_name', v_agency.legal_name, 'owner_user_id', v_agency.owner_user_id,
      'country_code', v_agency.country_code,
      'operating_countries', to_jsonb(v_agency.operating_countries),
      'status', v_agency.status, 'verification_status', v_agency.verification_status,
      'agency_level', v_agency.agency_level, 'description', v_agency.description,
      'website_url', v_agency.website_url, 'contact_email', v_agency.contact_email,
      'contact_phone', v_agency.contact_phone, 'logo_url', v_agency.logo_url,
      'created_at', v_agency.created_at, 'approved_at', v_agency.approved_at,
      'commission_plan_id', v_agency.commission_plan_id,
      'commission_plan', public.agency_public_plan(v_plan)
    ),
    'application', case when v_app.id is null then null else public.agency_application_json(v_app) end,
    'members', v_members,
    'wallets', v_wallets,
    'recent_ledger', v_ledger,
    'recent_payouts', v_payouts
  );
end;
$function$;

revoke all on function public.admin_agency_detail(uuid) from public, anon;
grant execute on function public.admin_agency_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) admin_agency_remove_member: yönetici bir üyeyi ajandan çıkarır
-- ---------------------------------------------------------------------------
create or replace function public.admin_agency_remove_member(
  p_agency_id uuid,
  p_user_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_agency public.agencies;
  v_member public.agency_members;
  v_username text;
  v_before jsonb;
begin
  perform public.admin_require('agencies.manage');

  if v_reason is null or length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select * into v_member from public.agency_members
  where agency_id = p_agency_id and user_id = p_user_id
  for update;
  if not found or v_member.status = 'removed' then
    raise exception 'member_not_found' using errcode = 'P0002';
  end if;
  if v_member.agency_role = 'owner' or v_agency.owner_user_id = p_user_id then
    raise exception 'cannot_remove_owner' using errcode = '22023';
  end if;

  v_before := jsonb_build_object('role', v_member.agency_role, 'status', v_member.status);

  update public.agency_members
  set status = 'removed', updated_at = now()
  where id = v_member.id
  returning * into v_member;

  update public.agency_representatives
  set status = 'removed', updated_at = now()
  where agency_id = p_agency_id and user_id = p_user_id;

  select username into v_username from public.profiles where id = p_user_id;

  perform public.agency_notify(
    p_user_id, p_agency_id, 'team_membership_updated',
    'Agency membership updated',
    'You were removed from the agency team by platform administration.',
    jsonb_build_object('role', v_member.agency_role, 'status', v_member.status)
  );

  perform public.agency_audit(
    p_agency_id, 'member_removed', 'agency_members', v_member.id::text,
    v_before,
    jsonb_build_object('role', v_member.agency_role, 'status', v_member.status),
    v_reason, v_uid
  );

  perform public.admin_log(
    'agency_member_removed', 'agency_members', v_member.id::text,
    v_before,
    jsonb_build_object(
      'agency_id', p_agency_id, 'user_id', p_user_id, 'username', v_username,
      'role', v_member.agency_role, 'status', v_member.status
    ),
    v_reason
  );

  return jsonb_build_object(
    'agency_id', p_agency_id, 'member_id', v_member.id, 'user_id', p_user_id,
    'username', v_username, 'role', v_member.agency_role, 'status', v_member.status
  );
end;
$function$;

revoke all on function public.admin_agency_remove_member(uuid, uuid, text) from public, anon;
grant execute on function public.admin_agency_remove_member(uuid, uuid, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270516000000', 'agency_admin_members_avatars')
on conflict (version) do update set name = excluded.name;
