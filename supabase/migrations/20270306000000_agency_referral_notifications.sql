-- ============================================================================
-- 20270306000000_agency_referral_notifications.sql
--
-- Sorun: Bir kullanıcı bir ajans kodunu girdiğinde atıf kaydı yazılıyor,
-- ancak ajans tarafına (temsilci ve yöneticiler dahil) hiçbir bildirim
-- gitmiyordu; tek bildirim agency_record_referral_event içinde, sadece ajans
-- sahibine ve sabit İngilizce metinle ("A new user registered through your
-- agency link") gidiyordu. Kodu kullanan kişi kim, hangi kodu kullandı ->
-- ajans bunu hiçbir yerde görmüyordu.
--
-- Bu göç:
--   1) public.agency_locale(uuid)                -> alıcının dilini çözer (tr/en)
--   2) public.agency_referral_notify(uuid)       -> atıf başına fan-out:
--        - ajans sahibi + aktif owner/admin/manager üyeleri + bağlı temsilci,
--          her biri kendi dilinde, "kullanıcı adı + @nickname + kod" ile
--        - kodu kullanan kullanıcıya da hangi ajansa bağlandığı bildirilir
--   3) agency_apply_code artık başarıda agency_referral_notify çağırır
--      (bildirim hatası atıf kaydını asla geri aldırmaz)
--   4) agency_record_referral_event içindeki eski, sahibe giden İngilizce
--      'referral_joined' bildirimi kaldırıldı -> çift bildirim olmaz
--   5) public.agency_referral_notify_backfill() -> geçmiş atıflar için
--      idempotent geriye dönük bildirim üretir; göç içinde bir kez çalıştırılır
--
-- Yetkiler: yeni fonksiyonlar internal. anon/authenticated'a verilmez;
-- agency_apply_code (SECURITY DEFINER) ve service_role çağırabilir.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Alıcının dili
-- ---------------------------------------------------------------------------
create or replace function public.agency_locale(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select case
    when left(lower(coalesce(
      nullif(btrim((select pp.language from public.profiles_private pp where pp.user_id = p_user_id)), ''),
      nullif(btrim((select au.raw_user_meta_data ->> 'language' from auth.users au where au.id = p_user_id)), ''),
      'en'
    )), 2) = 'tr' then 'tr' else 'en' end;
$$;

revoke all on function public.agency_locale(uuid) from public, anon, authenticated;
grant execute on function public.agency_locale(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 2) Atıf başına bildirim fan-out
-- ---------------------------------------------------------------------------
create or replace function public.agency_referral_notify(p_attribution_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_attr public.agency_referral_attributions;
  v_agency public.agencies;
  v_code text;
  v_username text;
  v_fullname text;
  v_tr boolean;
  v_title text;
  v_body text;
  v_data jsonb;
  v_rec record;
  v_sent integer := 0;
  v_roles text[] := '{}';
  v_user_sent integer := 0;
begin
  if p_attribution_id is null then
    return jsonb_build_object('sent', 0, 'reason', 'no_attribution');
  end if;

  select * into v_attr
  from public.agency_referral_attributions
  where id = p_attribution_id;
  if not found then
    return jsonb_build_object('sent', 0, 'reason', 'attribution_not_found');
  end if;
  if v_attr.agency_id is null or v_attr.referred_user_id is null then
    return jsonb_build_object('sent', 0, 'reason', 'incomplete_attribution');
  end if;

  select * into v_agency from public.agencies where id = v_attr.agency_id;
  if not found then
    return jsonb_build_object('sent', 0, 'reason', 'agency_not_found');
  end if;

  select code into v_code from public.agency_referral_codes where id = v_attr.referral_code_id;
  v_code := coalesce(nullif(btrim(v_code), ''), '-');

  select
    coalesce(nullif(btrim(pr.username), ''), '-'),
    coalesce(nullif(btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, '')), ''),
             nullif(btrim(pr.username), ''), '-')
  into v_username, v_fullname
  from public.profiles pr
  where pr.id = v_attr.referred_user_id;

  v_username := coalesce(v_username, '-');
  v_fullname := coalesce(v_fullname, v_username);

  -- Ajans tarafı: sahip + aktif yöneticiler + bu atfa bağlı temsilci.
  for v_rec in
    select uid
    from (
      select v_agency.owner_user_id as uid
      union
      select am.user_id
      from public.agency_members am
      where am.agency_id = v_agency.id
        and am.status = 'active'
        and am.agency_role in ('owner', 'admin', 'manager')
      union
      select rp.user_id
      from public.agency_representatives rp
      where rp.id = v_attr.representative_id
        and rp.status = 'active'
    ) targets
    where uid is not null and uid <> v_attr.referred_user_id
  loop
    v_tr := public.agency_locale(v_rec.uid) = 'tr';

    if v_tr then
      v_title := 'Ajans kodun kullanıldı';
      v_body := v_fullname || ' (@' || v_username || ') ' || v_code
        || ' ajans kodunu kullandı ve ajansına bağlandı. Ajans > Performans'
        || ' ekranından listesini görebilirsin.';
    else
      v_title := 'Your agency code was used';
      v_body := v_fullname || ' (@' || v_username || ') used your agency code '
        || v_code || ' and joined your agency. Open Agency > Performance to see the list.';
    end if;

    v_data := jsonb_build_object(
      'referred_user_id', v_attr.referred_user_id,
      'referred_username', v_username,
      'referred_name', v_fullname,
      'code', v_code,
      'source', v_attr.acquisition_source,
      'attribution_id', v_attr.id,
      'attributed_at', coalesce(v_attr.attributed_at, v_attr.created_at),
      'agency_name', v_agency.name,
      'deep_link', '/agency/performance'
    );

    perform public.agency_notify(
      v_rec.uid, v_agency.id, 'referral_joined',
      left(v_title, 160), left(v_body, 600), v_data,
      'agency:referral_joined:' || v_attr.id::text || ':' || v_rec.uid::text
    );

    v_sent := v_sent + 1;
    v_roles := array_append(
      v_roles,
      case
        when v_rec.uid = v_agency.owner_user_id then 'owner'
        when exists (select 1 from public.agency_representatives rp
                     where rp.id = v_attr.representative_id and rp.user_id = v_rec.uid) then 'representative'
        else coalesce((select am.agency_role::text from public.agency_members am
                       where am.agency_id = v_agency.id and am.user_id = v_rec.uid
                         and am.status = 'active' limit 1), 'member')
      end::text
    );
  end loop;

  -- Kodu kullanan kullanıcı: hangi ajansa bağlandı.
  if public.notifications_enabled(v_attr.referred_user_id, 'system') then
    v_tr := public.agency_locale(v_attr.referred_user_id) = 'tr';

    if v_tr then
      v_title := 'Ajansın: ' || v_agency.name;
      v_body := v_code || ' kodu ile ' || v_agency.name
        || ' ajansına bağlandın. Ajans sayfasından durumunu görebilirsin.';
    else
      v_title := 'Your agency: ' || v_agency.name;
      v_body := 'You joined ' || v_agency.name || ' agency with the code ' || v_code
        || '. Open the agency page to see your status.';
    end if;

    insert into public.notifications (user_id, kind, data)
    values (
      v_attr.referred_user_id,
      'system',
      jsonb_build_object(
        'title', left(v_title, 160),
        'body', left(v_body, 600),
        'agency_id', v_agency.id,
        'agency_name', v_agency.name,
        'attribution_id', v_attr.id,
        'code', v_code,
        'bound_agency', true,
        'deep_link', '/agency'
      )
    );
    v_user_sent := 1;

    begin
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_attr.referred_user_id,
        'system',
        'agency:bound-user:' || v_attr.id::text,
        jsonb_build_object(
          'title', left(v_title, 160),
          'body', left(v_body, 600),
          'data', jsonb_build_object(
            'kind', 'system',
            'agency_id', v_agency.id,
            'url', 'sigo://agency',
            'deep_link', '/agency'
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    exception when unique_violation then
      null;
    end;
  end if;

  return jsonb_build_object(
    'sent', v_sent,
    'roles', v_roles,
    'user_notified', v_user_sent,
    'agency_id', v_agency.id,
    'agency_name', v_agency.name,
    'code', v_code,
    'username', v_username,
    'attribution_id', v_attr.id
  );
end;
$$;

revoke all on function public.agency_referral_notify(uuid) from public, anon, authenticated;
grant execute on function public.agency_referral_notify(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3) agency_apply_code -> başarıda bildirim (canlı tanım olduğu gibi korundu)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_apply_code(p_code text, p_source text DEFAULT 'code'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_source text := lower(btrim(coalesce(p_source, 'code')));
  v_ref public.agency_referral_codes;
  v_agency public.agencies;
  v_existing public.agency_referral_attributions;
  v_settings public.agency_settings;
  v_country char(2);
  v_attr public.agency_referral_attributions;
  v_is_last_touch boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_code !~ '^[A-Z0-9]{6,16}$' then
    raise exception 'invalid_referral_code' using errcode = '22023';
  end if;
  if v_source not in ('link', 'deeplink', 'code', 'manual', 'store', 'campaign') then
    v_source := 'code';
  end if;

  select * into v_ref
  from public.agency_referral_codes rc
  where rc.code = v_code and rc.status = 'active'
    and rc.valid_from <= now()
    and (rc.valid_until is null or rc.valid_until > now());
  if not found then
    raise exception 'invalid_referral_code' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = v_ref.agency_id;
  if v_agency.status <> 'active' then
    raise exception 'agency_not_active' using errcode = '22023';
  end if;

  -- Ajans sahibi, temsilciler, uretici uyeleri ve tum ekip uyeleri
  -- (owner/admin/manager/finance/viewer/representative) kendi ajansinin
  -- koduyla atif yapamaz. Cikarilmis ekip uyeleri engellenmez.
  if v_agency.owner_user_id = v_uid
     or exists (select 1 from public.agency_representatives r
                where r.agency_id = v_agency.id and r.user_id = v_uid)
     or exists (select 1 from public.agency_creator_memberships cm
                where cm.agency_id = v_agency.id and cm.creator_user_id = v_uid)
     or exists (select 1 from public.agency_members am
                where am.agency_id = v_agency.id and am.user_id = v_uid
                  and am.status <> 'removed') then
    raise exception 'self_referral_not_allowed' using errcode = '22023';
  end if;

  select country_code into v_country from public.profiles where id = v_uid;

  if v_ref.country_code is not null and v_country is not null
     and v_ref.country_code <> v_country then
    raise exception 'referral_country_mismatch' using errcode = '22023';
  end if;

  select * into v_settings from public.agency_settings where id = 1;

  select * into v_existing
  from public.agency_referral_attributions
  where referred_user_id = v_uid and attribution_status = 'active';

  if found then
    if v_settings.attribution_model <> 'last_touch'
       or v_existing.agency_id = v_ref.agency_id then
      return jsonb_build_object(
        'already_attributed', true,
        'agency_id', v_existing.agency_id,
        'agency_name', (select name from public.agencies where id = v_existing.agency_id),
        'attribution_id', v_existing.id
      );
    end if;
  end if;

  v_is_last_touch := found and v_settings.attribution_model = 'last_touch';

  if v_is_last_touch then
    update public.agency_referral_attributions
    set attribution_status = 'replaced'
    where id = v_existing.id;
  end if;

  insert into public.agency_referral_attributions (
    referred_user_id, agency_id, representative_id, referral_code_id,
    acquisition_source, attribution_method, attribution_status,
    attribution_expires_at, risk_score
  )
  values (
    v_uid, v_ref.agency_id, v_ref.representative_id, v_ref.id,
    v_source,
    case when v_is_last_touch then 'last_touch' else 'first_touch' end,
    'active', now() + make_interval(days => coalesce(v_settings.attribution_window_days, 30)),
    0
  )
  returning * into v_attr;

  if v_is_last_touch then
    update public.agency_referral_attributions
    set replaced_by_id = v_attr.id,
        correction_reason = 'last_touch_attribution'
    where id = v_existing.id;
  end if;

  perform public.agency_audit(
    v_ref.agency_id, 'referral_attributed', 'agency_referral_attributions', v_attr.id::text,
    case when v_is_last_touch then jsonb_build_object('replaced_id', v_existing.id) else null end,
    jsonb_build_object('code', v_code, 'source', v_source), null, v_uid
  );

  -- Ajans tarafina + kodu kullanana bildirim. Bildirim hatasi atifi asla
  -- geri almamali, bu yuzden kendi exception blogu icinde cagriliyor.
  begin
    perform public.agency_referral_notify(v_attr.id);
  exception when others then
    perform public.agency_audit(
      v_ref.agency_id, 'referral_notify_error', 'agency_referral_attributions', v_attr.id::text,
      null, jsonb_build_object('error', sqlerrm), null, v_uid
    );
  end;

  perform public.agency_record_referral_event(v_uid, 'registered', v_attr.id::text, 0, 'USD');

  return jsonb_build_object(
    'already_attributed', false,
    'agency_id', v_ref.agency_id,
    'agency_name', v_agency.name,
    'attribution_id', v_attr.id
  );
exception
  when unique_violation then
    return jsonb_build_object('already_attributed', true);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) agency_record_referral_event -> eski Ingilizce/sahibe-only bildirimi kaldir
--    (canli tanim korundu; sadece 'registered' dalindaki agency_notify cikarildi)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_record_referral_event(p_user_id uuid, p_event agency_referral_event_type, p_source_id text DEFAULT NULL::text, p_base_minor bigint DEFAULT 0, p_source_currency text DEFAULT 'USD'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_attr public.agency_referral_attributions;
  v_event_id uuid;
  v_plan public.commission_plans;
  v_fx jsonb;
  v_base bigint;
  v_gross bigint;
  v_net bigint;
  v_amount bigint;
  v_country text;
  v_note text;
  v_key text := 'agency-event:' || p_user_id::text || ':' || p_event::text;
  v_currency char(3) := upper(coalesce(nullif(btrim(p_source_currency), ''), 'USD'));
begin
  if p_user_id is null then
    return null;
  end if;

  select * into v_attr
  from public.agency_referral_attributions
  where referred_user_id = p_user_id and attribution_status = 'active';
  if not found then
    return null;
  end if;

  if v_attr.attribution_expires_at is not null
     and v_attr.attribution_expires_at < now() then
    return null;
  end if;

  insert into public.agency_referral_events (
    attribution_id, referred_user_id, agency_id, representative_id,
    event_type, source_transaction_id, source_currency, eligible_base_minor,
    status, idempotency_key, qualified_at
  )
  values (
    v_attr.id, p_user_id, v_attr.agency_id, v_attr.representative_id,
    p_event, p_source_id, v_currency, greatest(0, coalesce(p_base_minor, 0)),
    case when p_event = 'registered' then 'recorded' else 'qualified' end,
    v_key,
    case when p_event = 'registered' then null else now() end
  )
  on conflict (idempotency_key) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    select id into v_event_id
    from public.agency_referral_events
    where idempotency_key = v_key;
    return v_event_id;
  end if;

  -- 'registered' artik bildirimi agency_referral_notify (agency_apply_code)
  -- tarafindan uRetiliyor: kullanici adi + kod + dilleri ile ve sadece sahibe
  -- degil yonetici/temsilciye de gidiyor.
  if p_event = 'registered' then
    return v_event_id;
  end if;

  select country_code into v_country from public.profiles where id = p_user_id;

  v_plan := public.agency_resolve_plan(
    v_attr.agency_id, v_attr.representative_id, null,
    'acquisition', v_country
  );

  if v_plan.id is null
     or not (p_event::text = any (v_plan.qualification_events))
     or coalesce(p_base_minor, 0) <= 0 then
    return v_event_id;
  end if;

  v_fx := public.agency_fx_lookup(v_currency::text, v_plan.currency_code::text);
  if v_fx is null then
    return v_event_id;
  end if;

  -- Matrah: planın revenue_basis'i. 'gross' brütü, diğerleri sağlayıcı netini
  -- kullanır. gross_amount_minor her zaman brütü, eligible_base_minor gerçek
  -- tabanı taşır; böylece muhasebe brüt/net farkını defterden okuyabilir.
  v_gross := greatest(0, coalesce(p_base_minor, 0));
  v_net := public.agency_event_net(p_event::text, p_source_id, v_gross);
  v_base := public.agency_convert_minor(
    public.agency_revenue_base(v_plan.revenue_basis, v_gross, v_net),
    (v_fx ->> 'rate_micros')::bigint
  );
  v_note := 'basis=' || v_plan.revenue_basis::text
    || '; gross=' || v_gross::text
    || '; net=' || v_net::text;
  v_amount := public.agency_plan_compute(v_plan, v_base);

  if v_amount <= 0 then
    return v_event_id;
  end if;

  begin
    insert into public.agency_commission_ledger (
      agency_id, representative_id, commission_plan_id, commission_type,
      source_type, source_transaction_id, source_currency,
      gross_amount_minor, eligible_base_minor, commission_rate_bps,
      commission_amount_minor, currency_code, exchange_rate_id,
      ledger_status, reference_period, idempotency_key, note
    )
    values (
      v_attr.agency_id, v_attr.representative_id, v_plan.id, 'acquisition',
      'referral_event', v_event_id::text, v_currency,
      v_gross, v_base, v_plan.commission_rate_bps,
      v_amount, v_plan.currency_code, (v_fx ->> 'exchange_rate_id')::uuid,
      'pending', to_char(now(), 'YYYY-MM'),
      'agency-acq:' || v_event_id::text, v_note
    )
    on conflict (idempotency_key) do nothing;

    perform public.agency_wallet_tx(
      v_attr.agency_id, 'commission_pending', v_amount, v_plan.currency_code,
      'agency_commission_ledger', null,
      'wallet-pending:' || v_event_id::text, 'Referral acquisition commission'
    );

    perform public.agency_notify(
      (select owner_user_id from public.agencies where id = v_attr.agency_id),
      v_attr.agency_id, 'commission_pending',
      'New commission pending',
      'A referral generated a new acquisition commission awaiting finance approval.',
      jsonb_build_object(
        'amount_minor', v_amount,
        'currency', v_plan.currency_code,
        'event_id', v_event_id
      )
    );
  exception when others then
    perform public.agency_audit(
      v_attr.agency_id, 'commission_accrual_error', 'agency_referral_events', v_event_id::text,
      null, jsonb_build_object('error', sqlerrm), null, null
    );
  end;

  return v_event_id;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) Geriye donuk bildirim (idempotent)
--    Henuz 'referral_joined' bildirimi uretmemis aktif atiflar icin fan-out.
--    Eski Ingilizce/sahibe-only bildirimlerde attribution_id yoktu; bu yuzden
--    ajans sahibi ad/kod iceren yeni bildirimi alir (istenen davranis).
-- ---------------------------------------------------------------------------
create or replace function public.agency_referral_notify_backfill(p_limit integer default 500)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_rec record;
  v_res jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_sent integer := 0;
  v_failed integer := 0;
  v_limit integer := greatest(1, least(coalesce(p_limit, 500), 5000));
begin
  for v_rec in
    select a.id, a.referred_user_id, a.agency_id, a.created_at
    from public.agency_referral_attributions a
    where a.attribution_status = 'active'
      and not exists (
        select 1 from public.notifications n
        where n.data ->> 'attribution_id' = a.id::text
          and n.data ->> 'agency_kind' = 'referral_joined'
      )
    order by a.created_at
    limit v_limit
  loop
    v_total := v_total + 1;
    begin
      v_res := public.agency_referral_notify(v_rec.id);
      v_sent := v_sent + coalesce((v_res ->> 'sent')::integer, 0);
      v_rows := v_rows || jsonb_build_array(v_res);
    exception when others then
      v_failed := v_failed + 1;
      v_rows := v_rows || jsonb_build_object(
        'attribution_id', v_rec.id, 'error', sqlerrm
      );
    end;
  end loop;

  return jsonb_build_object(
    'attributions', v_total,
    'agency_notifications', v_sent,
    'failed', v_failed,
    'details', v_rows
  );
end;
$$;

revoke all on function public.agency_referral_notify_backfill(integer) from public, anon, authenticated;
grant execute on function public.agency_referral_notify_backfill(integer) to service_role;

-- ---------------------------------------------------------------------------
-- 6) Urun: gecmis atiflari bildir
-- ---------------------------------------------------------------------------
do $$
declare
  v_res jsonb;
begin
  v_res := public.agency_referral_notify_backfill(500);
  raise notice 'agency_referral_notify_backfill: %', v_res;
end;
$$;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270306000000', 'agency_referral_notifications')
on conflict (version) do update set name = excluded.name;
