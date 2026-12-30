-- 20270228870003_agency_identity_email_fallback.sql
-- Ajans kimliği — yığın 3 ek: kimlik e-postası seçimi, kişi e-postasını yutmasın.
--
-- Canlı kanıt (2026-12-25, rollback ile yapılan provizyon turunda): 4 ajansın 3'ü
-- (toprak, comfort-zone, toprak-e06f) sorunsuz provizyon alırken 'honey'
-- "23505 identity_email_taken" ile reddedildi; contact_email'i (nicabasilan2@gmail.com)
-- zaten gerçek bir auth.users hesabına ait. Migration 2, contact_email'i kimlik girişi olarak
-- kullanıyor → kişisel girdiyle ajans girişi kurulmuş olur ve §7 backfill'i her
-- kişi-e-postalı ajansta tıkanır. Bu dosya yalnızca e-posta SEÇİMİNİ değiştirir:
-- açık p_email > (boşta olan) contact_email > agency-<slug>@accounts.sigochat.com.
--
-- Gövde canlı pg_get_functiondef çıktısından aynen kopyalanmıştır; para, kullanıcı adı
-- türetme, kimlik durumu, tetikleyici kapağı (agencies_guard) ve dönüş sözleşmesi değişmez.

CREATE OR REPLACE FUNCTION public.agency_identity_create(p_agency_id uuid, p_email text DEFAULT NULL::text, p_username text DEFAULT NULL::text, p_display_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

  -- Kimlik e-postasi secimi: acik p_email > ajans contact_email > kimlik alani.
  -- contact_email hali hazirda bir KISI hesabina aitse (canlida gorulen 'honey' vakasi:
  -- ajans contact_email'i sahibin kendi giris e-postasi) kimlik e-postasi olarak KULLANILMAZ;
  -- akis @accounts.sigochat.com kimlik alanina duser. Aksi halde identity_email_taken ile
  -- provizyon reddediliyor ve backfill'de her kisi-e-postali ajans tikanir.
  -- Acik gelen p_email icin sozlesme degismedi: cakisrsa yine identity_email_taken.
  v_email := lower(btrim(coalesce(nullif(btrim(coalesce(p_email, '')), ''), '')));
  if v_email = '' then
    v_email := lower(btrim(coalesce(v_agency.contact_email, '')));
    if v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      v_email := '';
    elsif exists (select 1 from auth.users u where lower(u.email) = v_email) then
      v_email := '';
    end if;
  end if;
  if v_email = '' then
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
$function$;

revoke all on function public.agency_identity_create(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.agency_identity_create(uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228870003', 'agency_identity_email_fallback')
on conflict (version) do update set name = excluded.name;
