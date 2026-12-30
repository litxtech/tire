-- 20270228870004_agency_switch_email_channel.sql
-- Ajans kimliği — yığın 4: profil tek dokunuş geçişinin e-posta kanalı ve kod ömrü.
--
-- Faz 2'nin Worker ucu (§4), geçiş kodunu MEVCUT kullanıcı e-posta kuyruğu üzerinden gönderir
-- (user_email_outbox -> send-user-email -> Hostinger SMTP). Kuyrukta kind Beyaz listesi CHECK
-- ile kilitli (20270228200000 / 20270228210000 / 20270228230000 / 20270228240000), bu yüzden
-- 'agency_switch_code' türü eklenmeden hiçbir kod kuyruğa alınamaz.
--
-- İkinci değişiklik yalnızca zaman: agency_identity_issue_switch kodu 90 saniyede
-- sona eriyordu. SMTP teslimi + mobilde 6 hane yazma payı sonrası kullanıcılar kodu
-- yazamadan süresi dolacaktı; 180 saniyeye çıkarılıyor. Deneme sayısı (5), hız limiti
-- (15 dakikada 5), hash saklama ve hedef adres kuralı (§4 a/b/c) DEĞİŞMEZ.
--
-- Gövde canlı pg_get_functiondef çıktısından kopyalandı; tek diff interval değeridir.

-- ---------------------------------------------------------------------------
-- 1) E-posta kuyruğu türü
--    (Offline harness'ta user_email_outbox zinciri atlanir; tablo yoksa blok
--     sessizce gecer, canlida uygulanir. Canli dogrulama: yeni tur bir satirin
--     rollback ile INSERT edilmesi.)
-- ---------------------------------------------------------------------------
do $$
declare
  v_oid oid;
begin
  select c.oid into v_oid
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'user_email_outbox';
  if v_oid is null then
    return;
  end if;
  execute 'alter table public.user_email_outbox drop constraint if exists user_email_outbox_kind_check';
  execute 'alter table public.user_email_outbox add constraint user_email_outbox_kind_check
           check (kind in (''admin'', ''welcome'', ''account_deleted'', ''missed_call'', ''agency_switch_code''))';
end;
$$;

-- ---------------------------------------------------------------------------
-- 2) Gecis kodu omru: 90 -> 180 sn
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_identity_issue_switch(p_agency_id uuid, p_from_user_id uuid, p_ip text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_agency public.agencies;
  v_member public.agency_members;
  v_from_email text;
  v_from_confirmed boolean;
  v_target text;
  v_code text;
  v_row public.agency_context_switches;
  v_pending integer;
begin
  if p_from_user_id is null or p_agency_id is null then
    raise exception 'switch_requires_identity' using errcode = '28000';
  end if;

  if not public.account_is_person(p_from_user_id) then
    raise exception 'switch_from_person_only' using errcode = '42501';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if v_agency.agency_user_id is null then
    raise exception 'identity_not_provisioned' using errcode = 'P0002';
  end if;
  if v_agency.agency_user_id = p_from_user_id then
    raise exception 'switch_already_agency' using errcode = '42501';
  end if;

  select * into v_member
  from public.agency_members
  where agency_id = p_agency_id and user_id = p_from_user_id and status = 'active';
  if not found then
    raise exception 'not_agency_member' using errcode = '42501';
  end if;
  if v_member.agency_role not in ('owner', 'admin') then
    raise exception 'switch_role_denied' using errcode = '42501';
  end if;

  -- Hız sınırı: 15 dakikada en fazla 5 bekleyen/geçilmiş kod.
  select count(*)::integer into v_pending
  from public.agency_context_switches s
  where s.agency_id = p_agency_id
    and s.from_user_id = p_from_user_id
    and s.issued_at > now() - interval '15 minutes';
  if v_pending >= 5 then
    raise exception 'switch_rate_limited' using errcode = '54000';
  end if;

  -- §4 a/b/c hedef kuralı.
  select u.email, (u.email_confirmed_at is not null)
    into v_from_email, v_from_confirmed
  from auth.users u where u.id = p_from_user_id;

  if v_agency.contact_email is not null
     and v_agency.contact_email !~* '@accounts\.sigochat\.com$' then
    v_target := lower(v_agency.contact_email);
  elsif v_from_email is not null and v_from_confirmed then
    v_target := lower(v_from_email);
  else
    raise exception 'switch_target_unavailable' using errcode = 'P0002';
  end if;

  v_code := lpad(floor(random() * 1000000)::bigint::text, 6, '0');

  insert into public.agency_context_switches (
    agency_id, from_user_id, to_user_id, code_hash, target_email,
    expires_at, ip, user_agent, reason
  )
  values (
    p_agency_id, p_from_user_id, v_agency.agency_user_id,
    md5(p_agency_id::text || p_from_user_id::text || v_code),
    left(v_target, 320),
    now() + interval '180 seconds',
    left(nullif(btrim(coalesce(p_ip, '')), ''), 64),
    left(nullif(btrim(coalesce(p_user_agent, '')), ''), 300),
    'profile_switch'
  )
  returning * into v_row;

  perform public.agency_audit(
    p_agency_id, 'agency_switch_issued', 'agency_context_switches', v_row.id::text,
    null, jsonb_build_object('from_user_id', p_from_user_id), null, p_from_user_id
  );

  return jsonb_build_object(
    'switch_id', v_row.id,
    'agency_id', v_row.agency_id,
    'agency_user_id', v_row.to_user_id,
    'agency_email', (select u.email from auth.users u where u.id = v_row.to_user_id),
    'target_email_masked',
      split_part(v_row.target_email, '@', 1) || '@' || split_part(v_row.target_email, '@', 2),
    'expires_at', v_row.expires_at,
    'code', v_code
  );
end;
$function$;

revoke all on function public.agency_identity_issue_switch(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.agency_identity_issue_switch(uuid, uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228870004', 'agency_switch_email_channel')
on conflict (version) do update set name = excluded.name;
