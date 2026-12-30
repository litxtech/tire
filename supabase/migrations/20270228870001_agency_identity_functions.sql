-- 20270228870001_agency_identity_functions.sql
-- Ajans kimliği — yığın 2/2: fonksiyonlar.
--
-- Ek-yönlü. `account_role='agency'` değeri İLK KEZ burada kullanılır (enum genişletmesi
-- bir önceki dosyada, ayrı transaction'da yapıldı — Postgres aynı transaction'da yeni enum
-- değerinin kullanılmasına izin vermez).
--
-- Erişim modeli: tablo istemciye kapalı; her şey SECURITY DEFINER RPC. Ajans kimliğinin
-- oluşturulması ve geçiş kodunun üretilmesi/tüketilmesi YALNIZCA service_role'dedir
-- (Worker, kişisel oturumu doğruladıktan sonra kendi kimliğini açıkça geçirir).
-- İstemciye açık olanlar yalnızca okuma: agency_switch_targets, agency_directory, agency_profile.

-- ---------------------------------------------------------------------------
-- 1) Kişi-akışları için merkezi yüklem (§5'in temeli)
-- ---------------------------------------------------------------------------
create or replace function public.account_is_person(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_user_id is not null
    and not exists (
      select 1 from public.agencies a
      where a.agency_user_id = p_user_id
    )
    and coalesce(
      (select pp.role from public.profiles_private pp where pp.user_id = p_user_id),
      'user'::public.account_role
    ) <> 'agency'::public.account_role;
$$;

revoke all on function public.account_is_person(uuid) from public, anon;
grant execute on function public.account_is_person(uuid) to authenticated, service_role;

comment on function public.account_is_person(uuid) is
  'Keşif/eşleşme/liderlik/arama gibi kişi-akışlarında ajans kimliklerini dışlayan tek yüklem.';

-- ---------------------------------------------------------------------------
-- 2) Slug → geçerli profil kullanıcı adı
-- ---------------------------------------------------------------------------
create or replace function public.agency_username_from_slug(p_slug text, p_agency_id uuid)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when candidate ~ '^[a-zA-Z0-9_]{3,20}$' then candidate
    when shorter ~ '^[a-zA-Z0-9_]{3,20}$' then shorter
    else 'ag_' || substr(replace(p_agency_id::text, '-', ''), 1, 16)
  end
  from (
    select replace(lower(coalesce(p_slug, '')), '-', '_') as candidate,
           substr(replace(lower(coalesce(p_slug, '')), '-', '_'), 1, 20) as shorter
  ) x;
$$;

revoke all on function public.agency_username_from_slug(text, uuid) from public, anon;
grant execute on function public.agency_username_from_slug(text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Ajans kimliği provizyonu (idempotent)
-- ---------------------------------------------------------------------------
create or replace function public.agency_identity_create(
  p_agency_id uuid,
  p_email text default null,
  p_username text default null,
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_agency public.agencies;
  v_email text;
  v_username text;
  v_display text;
  v_new_id uuid := gen_random_uuid();
  v_created boolean := false;
  v_bonus bigint;
begin
  if p_agency_id is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  -- İdempotent: bağ kurulmuşsa mevcut kimliği döndür, ikinci hesap açma.
  if v_agency.agency_user_id is not null then
    return jsonb_build_object(
      'agency_id', v_agency.id,
      'agency_user_id', v_agency.agency_user_id,
      'username', (select pr.username from public.profiles pr where pr.id = v_agency.agency_user_id),
      'email', (select u.email from auth.users u where u.id = v_agency.agency_user_id),
      'identity_status', v_agency.identity_status,
      'created', false
    );
  end if;

  v_email := lower(btrim(coalesce(nullif(btrim(coalesce(p_email, '')), ''), v_agency.contact_email, '')));
  if v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    v_email := 'agency-' || substr(replace(v_agency.slug, '-', '_'), 1, 40) || '@accounts.sigochat.com';
  end if;
  if char_length(v_email) > 320 then
    raise exception 'identity_email_too_long' using errcode = '22007';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'identity_email_taken' using errcode = '23505';
  end if;

  v_username := lower(btrim(coalesce(nullif(btrim(coalesce(p_username, '')), ''), '')));
  if v_username = '' then
    v_username := public.agency_username_from_slug(v_agency.slug, v_agency.id);
  end if;
  v_username := lower(v_username);
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'invalid_username' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles pr where pr.username_lower = v_username) then
    raise exception 'username_taken' using errcode = '23505';
  end if;

  v_display := left(nullif(btrim(coalesce(nullif(btrim(coalesce(p_display_name, '')), ''), v_agency.name)), ''), 60);

  -- handle_new_user sağlayıcı 'e-posta' olmayan satırda kilitli profil açar
  -- (user_xxx, onboarding kapalı); aşağıdaki upsert'ler bunu ajans profiline çevirir.
  insert into auth.users (
    id, email, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at
  )
  values (
    v_new_id,
    v_email,
    null,
    jsonb_build_object('provider', 'agency', 'providers', jsonb_build_array('agency')),
    jsonb_build_object('username', v_username, 'account_kind', 'agency', 'agency_id', v_agency.id::text),
    now(),
    now()
  );
  v_created := true;

  -- Paranın dokunulmazlığı: hoş geldin bonusu açıksa ajans kimliği coin almamalıdır.
  -- Ledger satırı silinmez (append-only); işlem baştan geri alınır.
  select count(*)::bigint into v_bonus
  from public.coin_ledger l
  where l.user_id = v_new_id;
  if coalesce(v_bonus, 0) > 0 then
    raise exception 'welcome_bonus_enabled_for_agency_identity' using errcode = '42501';
  end if;

  -- handle_new_user kilitli profil açtıysa güncelle, açmadıysa oluştur.
  insert into public.profiles (
    id, username, first_name, last_name, bio, avatar_url, country_code, discoverable
  )
  values (
    v_new_id, v_username, v_display, null,
    coalesce(v_agency.public_bio, left(coalesce(v_agency.description, ''), 300)),
    v_agency.logo_url, v_agency.country_code, false
  )
  on conflict (id) do update
    set username = excluded.username,
        first_name = excluded.first_name,
        bio = excluded.bio,
        avatar_url = coalesce(profiles.avatar_url, excluded.avatar_url),
        country_code = excluded.country_code,
        discoverable = false,
        updated_at = now();

  insert into public.profiles_private (
    user_id, birth_date, language, role, status, onboarding_completed
  )
  values (
    v_new_id,
    '1900-01-01'::date,
    case when v_agency.primary_language in ('tr', 'en') then v_agency.primary_language else 'en' end,
    'agency',
    'active',
    true
  )
  on conflict (user_id) do update
    set birth_date = excluded.birth_date,
        language = excluded.language,
        role = 'agency',
        status = 'active',
        onboarding_completed = true,
        updated_at = now();

  -- Resmî hesap kalıbı: auth.users insert'i yöneticilere "yeni kayıt" uyarısı
  -- düşürür; ajans provizyonu kullanıcı kaydı değildir, yan etki temizlenir.
  delete from public.notifications n
   where n.kind = 'system'
     and n.data ->> 'source' = 'admin_alert'
     and n.data ->> 'event' = 'registered'
     and n.data ->> 'user_id' = v_new_id::text;

  delete from public.push_queue q
   where q.dedupe_key like 'admin_alert:registered:' || v_new_id::text || ':%';

  -- agencies UPDATE'i agencies_guard → agency_assert_writable'dan geçer; provizyon
  -- askıdaki ajansları da kapsamalı olduğundan koruyucu bu bağlama adımında kapatılır
  -- (20270218160000_agency_integrity_fixes.sql kalıbı).
  alter table public.agencies disable trigger agencies_guard;
  update public.agencies
     set agency_user_id = v_new_id,
         identity_status = 'provisioned',
         identity_created_at = now(),
         updated_at = now()
   where id = v_agency.id;
  alter table public.agencies enable trigger agencies_guard;

  insert into public.agency_identity_events (agency_id, agency_user_id, event, detail)
  values (v_agency.id, v_new_id, 'provisioned', v_email);

  perform public.agency_audit(
    v_agency.id, 'agency_identity_created', 'agencies', v_agency.id::text,
    jsonb_build_object('agency_user_id', null),
    jsonb_build_object('agency_user_id', v_new_id, 'username', v_username),
    null, null
  );

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_user_id', v_new_id,
    'username', v_username,
    'email', v_email,
    'identity_status', 'provisioned',
    'created', v_created
  );
end;
$$;

revoke all on function public.agency_identity_create(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.agency_identity_create(uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Aktivasyon / bağ çözme
-- ---------------------------------------------------------------------------
create or replace function public.agency_identity_set_status(
  p_agency_id uuid,
  p_identity_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_agency public.agencies;
  v_next text := lower(btrim(coalesce(p_identity_status, '')));
begin
  if v_next not in ('provisioned', 'pending_activation', 'active', 'failed') then
    raise exception 'invalid_identity_status' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if v_agency.agency_user_id is null then
    raise exception 'identity_not_provisioned' using errcode = 'P0002';
  end if;

  alter table public.agencies disable trigger agencies_guard;
  update public.agencies
     set identity_status = v_next,
         identity_activated_at = case when v_next = 'active' then coalesce(identity_activated_at, now()) else identity_activated_at end,
         updated_at = now()
   where id = p_agency_id;
  alter table public.agencies enable trigger agencies_guard;

  insert into public.agency_identity_events (agency_id, agency_user_id, event, detail)
  values (p_agency_id, v_agency.agency_user_id,
          case when v_next = 'active' then 'activated' else 'provisioned' end, v_next);

  perform public.agency_audit(
    p_agency_id, 'agency_identity_status_' || v_next, 'agencies', p_agency_id::text,
    jsonb_build_object('identity_status', v_agency.identity_status),
    jsonb_build_object('identity_status', v_next), null, null
  );

  return jsonb_build_object('agency_id', p_agency_id, 'identity_status', v_next,
    'agency_user_id', v_agency.agency_user_id, 'activated_at', (select identity_activated_at from public.agencies where id = p_agency_id));
end;
$$;

revoke all on function public.agency_identity_set_status(uuid, text) from public, anon, authenticated;
grant execute on function public.agency_identity_set_status(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 5) Geçiş kodu: üret (6 haneli, hedef adres sunucuda seçilir)
-- ---------------------------------------------------------------------------
create or replace function public.agency_identity_issue_switch(
  p_agency_id uuid,
  p_from_user_id uuid,
  p_ip text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
    now() + interval '90 seconds',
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
$$;

revoke all on function public.agency_identity_issue_switch(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.agency_identity_issue_switch(uuid, uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 6) Geçiş kodu: doğrula / geri al
-- ---------------------------------------------------------------------------
create or replace function public.agency_identity_consume_switch(
  p_switch_id uuid,
  p_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.agency_context_switches;
  v_hash text;
  v_code text;
begin
  select * into v_row from public.agency_context_switches where id = p_switch_id for update;
  if not found then
    raise exception 'switch_not_found' using errcode = 'P0002';
  end if;

  -- Deneme sayaci / sonuc durumu YAZILIP hata "error" alanindan dondurulur, RAISE ile degil.
  -- RAISE ayni transaction'i geri aldigi icin yazilan deneme sayaci kaybolurdu; boylece
  -- kirilma denemeleri hicbir zaman sayilmaz ve 90 saniyelik kod sinirsiz denemeye acik kalirdi.
  -- (Harness D12/D16/D18 tam olarak bu hatayla bulundu.) Yetki hatalari ise raise edilir.
  if v_row.status = 'consumed' then
    return jsonb_build_object('error', 'switch_already_used', 'switch_id', v_row.id);
  end if;
  if v_row.status = 'expired' then
    return jsonb_build_object('error', 'switch_expired', 'switch_id', v_row.id);
  end if;
  if v_row.status = 'failed' then
    return jsonb_build_object('error', 'switch_attempts_exceeded', 'switch_id', v_row.id);
  end if;
  if v_row.status <> 'pending' then
    return jsonb_build_object('error', 'switch_not_pending', 'switch_id', v_row.id);
  end if;
  if v_row.expires_at <= now() then
    update public.agency_context_switches
       set status = 'expired', reason = 'profile_switch:expired_on_use'
     where id = p_switch_id;
    return jsonb_build_object('error', 'switch_expired', 'switch_id', v_row.id);
  end if;
  if v_row.attempts >= 5 then
    update public.agency_context_switches
       set status = 'failed', reason = 'profile_switch:attempts_exceeded'
     where id = p_switch_id;
    return jsonb_build_object('error', 'switch_attempts_exceeded', 'switch_id', v_row.id);
  end if;

  v_code := btrim(coalesce(p_code, ''));
  v_hash := md5(v_row.agency_id::text || v_row.from_user_id::text || lpad(v_code, 6, '0'));
  if v_hash <> v_row.code_hash or v_code !~ '^[0-9]{6}$' then
    update public.agency_context_switches
       set attempts = v_row.attempts + 1,
           status = case when v_row.attempts + 1 >= 5 then 'failed' else 'pending' end,
           reason = case when v_row.attempts + 1 >= 5
                         then 'profile_switch:attempts_exceeded' else reason end
     where id = p_switch_id;
    return jsonb_build_object(
      'error', case when v_row.attempts + 1 >= 5 then 'switch_attempts_exceeded'
                    else 'switch_code_invalid' end,
      'switch_id', v_row.id,
      'attempts', v_row.attempts + 1
    );
  end if;

  update public.agency_context_switches
     set status = 'consumed', used_at = now(), attempts = attempts + 1
   where id = p_switch_id;

  return jsonb_build_object(
    'switch_id', v_row.id,
    'agency_id', v_row.agency_id,
    'agency_user_id', v_row.to_user_id,
    'agency_email', (select u.email from auth.users u where u.id = v_row.to_user_id),
    'from_user_id', v_row.from_user_id
  );
end;
$$;

revoke all on function public.agency_identity_consume_switch(uuid, text) from public, anon, authenticated;
grant execute on function public.agency_identity_consume_switch(uuid, text) to service_role;

create or replace function public.agency_identity_revoke_switch(
  p_switch_id uuid,
  p_from_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_updated integer;
begin
  update public.agency_context_switches
     set status = 'revoked'
   where id = p_switch_id
     and status = 'pending'
     and (p_from_user_id is null or from_user_id = p_from_user_id);
  get diagnostics v_updated = row_count;
  return jsonb_build_object('switch_id', p_switch_id, 'revoked', v_updated > 0);
end;
$$;

revoke all on function public.agency_identity_revoke_switch(uuid, uuid) from public, anon, authenticated;
grant execute on function public.agency_identity_revoke_switch(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 7) İstemci: "bu hesap hangi ajanslara geçebilir"
-- ---------------------------------------------------------------------------
create or replace function public.agency_switch_targets()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'agency_id', a.id,
    'agency_name', a.name,
    'slug', a.slug,
    'logo_url', a.logo_url,
    'identity_status', a.identity_status,
    'agency_user_id', a.agency_user_id,
    'username', pr.username,
    'member_role', m.agency_role::text,
    'can_switch', (a.agency_user_id is not null and a.identity_status in ('provisioned', 'pending_activation', 'active')),
    'activated_at', a.identity_activated_at
  ) order by (a.identity_activated_at is null), a.name), '[]'::jsonb)
  into v_rows
  from public.agency_members m
  join public.agencies a on a.id = m.agency_id
  left join public.profiles pr on pr.id = a.agency_user_id
  where m.user_id = v_uid
    and m.status = 'active'
    and m.agency_role in ('owner', 'admin');

  return jsonb_build_object('rows', v_rows, 'total', jsonb_array_length(v_rows));
end;
$$;

revoke all on function public.agency_switch_targets() from public, anon;
grant execute on function public.agency_switch_targets() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8) Ajans dizini ve ajans profili (salt-okunur, kamusal alanlar)
-- ---------------------------------------------------------------------------
create or replace function public.agency_directory(
  p_search text default null,
  p_country text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_country text := nullif(upper(btrim(coalesce(p_country, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows jsonb;
  v_total integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  with filtered as (
    select a.id, a.name, a.slug, a.logo_url, a.cover_url, a.country_code,
           a.public_bio, a.identity_status, a.verification_status, pr.username,
           (select count(*)::int from public.agency_creator_memberships cm
             where cm.agency_id = a.id and cm.creator_status = 'active') as active_creators
    from public.agencies a
    left join public.profiles pr on pr.id = a.agency_user_id
    where a.status = 'active'
      and a.verification_status = 'verified'
      and a.agency_user_id is not null
      and (v_country is null or a.country_code = v_country)
      and (
        v_search is null
        or lower(a.name) like '%' || v_search || '%'
        or lower(a.slug) like '%' || v_search || '%'
        or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
      )
  ),
  counted as (select count(*)::integer as total from filtered),
  page as (select * from filtered order by active_creators desc, name limit v_limit offset v_offset)
  select (select total from counted),
         coalesce((select jsonb_agg(jsonb_build_object(
             'agency_id', pg.id, 'name', pg.name, 'slug', pg.slug, 'logo_url', pg.logo_url,
             'cover_url', pg.cover_url, 'country_code', pg.country_code, 'public_bio', pg.public_bio,
             'username', pg.username, 'active_creators', pg.active_creators
           ) order by pg.active_creators desc, pg.name) from page pg), '[]'::jsonb)
  into v_total, v_rows;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.agency_directory(text, text, integer, integer) from public, anon;
grant execute on function public.agency_directory(text, text, integer, integer) to authenticated, service_role;

create or replace function public.agency_profile(p_identifier text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_key text := lower(btrim(coalesce(p_identifier, '')));
  v_row jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_key = '' then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'agency_id', a.id,
    'name', a.name,
    'slug', a.slug,
    'logo_url', a.logo_url,
    'cover_url', a.cover_url,
    'public_bio', coalesce(a.public_bio, left(coalesce(a.description, ''), 300)),
    'description', a.description,
    'website_url', a.website_url,
    'country_code', a.country_code,
    'operating_countries', a.operating_countries,
    'verification_status', a.verification_status::text,
    'agency_status', a.status::text,
    'posting_enabled', a.posting_enabled,
    'identity_status', a.identity_status,
    'profile', jsonb_build_object(
      'user_id', a.agency_user_id,
      'username', pr.username,
      'display_name', pr.first_name,
      'avatar_url', pr.avatar_url,
      'country_code', pr.country_code
    ),
    'stats', jsonb_build_object(
      'active_creators', (select count(*)::int from public.agency_creator_memberships cm
                           where cm.agency_id = a.id and cm.creator_status = 'active'),
      'members', (select count(*)::int from public.agency_members m
                   where m.agency_id = a.id and m.status = 'active')
    ),
    'viewer', jsonb_build_object(
      'is_member', exists (select 1 from public.agency_members m
                            where m.agency_id = a.id and m.user_id = v_uid and m.status = 'active'),
      'is_owner_or_admin', exists (select 1 from public.agency_members m
                            where m.agency_id = a.id and m.user_id = v_uid and m.status = 'active'
                              and m.agency_role in ('owner', 'admin'))
    )
  )
  into v_row
  from public.agencies a
  left join public.profiles pr on pr.id = a.agency_user_id
  where a.slug = v_key
     or lower(coalesce(pr.username, '')) = v_key
     or a.id::text = v_key
  order by (a.slug = v_key) desc
  limit 1;

  if v_row is null then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

revoke all on function public.agency_profile(text) from public, anon;
grant execute on function public.agency_profile(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 9) Şifre sıfırlama / aktivasyon daveti hedefi (bağlantıyı Worker üretir)
-- ---------------------------------------------------------------------------
create or replace function public.agency_identity_recovery_target(
  p_agency_id uuid,
  p_requested_by uuid,
  p_event text default 'password_reset_sent'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_agency public.agencies;
  v_email text;
  v_next text := lower(btrim(coalesce(p_event, 'password_reset_sent')));
begin
  if v_next not in ('activation_sent', 'password_reset_sent') then
    raise exception 'invalid_event' using errcode = '22023';
  end if;

  select * into v_agency from public.agencies where id = p_agency_id;
  if not found then
    raise exception 'agency_not_found' using errcode = 'P0002';
  end if;
  if v_agency.agency_user_id is null then
    raise exception 'identity_not_provisioned' using errcode = 'P0002';
  end if;

  if p_requested_by is not null then
    if not exists (
      select 1 from public.agency_members m
      where m.agency_id = p_agency_id and m.user_id = p_requested_by
        and m.status = 'active' and m.agency_role in ('owner', 'admin')
    ) and not public.agency_is_platform_admin(p_requested_by) then
      raise exception 'recovery_denied' using errcode = '42501';
    end if;
  end if;

  select u.email into v_email from auth.users u where u.id = v_agency.agency_user_id;
  if v_email is null then
    raise exception 'identity_email_missing' using errcode = 'P0002';
  end if;

  insert into public.agency_identity_events (agency_id, agency_user_id, event, detail)
  values (p_agency_id, v_agency.agency_user_id, v_next, v_email);

  perform public.agency_audit(
    p_agency_id, 'agency_identity_' || v_next, 'agencies', p_agency_id::text,
    null, jsonb_build_object('agency_user_id', v_agency.agency_user_id), null, p_requested_by
  );

  return jsonb_build_object('agency_id', p_agency_id, 'agency_user_id', v_agency.agency_user_id,
    'agency_email', v_email, 'event', v_next);
end;
$$;

revoke all on function public.agency_identity_recovery_target(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.agency_identity_recovery_target(uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 10) Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228870001', 'agency_identity_functions')
on conflict (version) do update set name = excluded.name;
