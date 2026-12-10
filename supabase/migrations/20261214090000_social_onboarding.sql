-- FAZ 11: Apple/Google/X/Twitch OAuth hesapları için zorunlu 18+ profil tamamlama.
--
-- OAuth sağlayıcıları kullanıcı adı ve doğum tarihi sağlamaz. Bu hesaplar
-- yer tutucu kullanıcı adı ve 9999-12-31 doğum tarihiyle oluşturulur; böylece
-- mevcut 18+ kontrolleri (keşif, çağrı başlatma, çağrı kabulü) otomatik olarak
-- başarısız olur. `complete_onboarding` çağrılmadan hesap kullanılamaz.

begin;

alter table public.profiles_private
  add column if not exists onboarding_completed boolean not null default true;

grant select (onboarding_completed) on public.profiles_private to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_provider text := lower(coalesce(new.raw_app_meta_data ->> 'provider', 'email'));
  v_username text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_birth_raw text := nullif(trim(new.raw_user_meta_data ->> 'birth_date'), '');
  v_birth date;
  v_country text := upper(trim(coalesce(new.raw_user_meta_data ->> 'country_code', '')));
  v_language text := lower(trim(coalesce(new.raw_user_meta_data ->> 'language', 'en')));
  v_onboarding boolean := true;
  v_role public.account_role := 'user';
begin
  if v_provider = 'email' then
    if v_username !~ '^[a-z0-9_]{3,20}$' then
      raise exception 'invalid_username' using errcode = '22023';
    end if;

    if v_birth_raw is null then
      raise exception 'birth_date_required' using errcode = '22023';
    end if;

    begin
      v_birth := v_birth_raw::date;
    exception when others then
      raise exception 'invalid_birth_date' using errcode = '22023';
    end;

    if v_birth > current_date or v_birth < (current_date - interval '120 years')::date then
      raise exception 'invalid_birth_date' using errcode = '22023';
    end if;

    if v_birth > (current_date - interval '18 years')::date then
      raise exception 'underage' using errcode = '22023';
    end if;

    if v_country !~ '^[A-Z]{2}$' then
      raise exception 'invalid_country' using errcode = '22023';
    end if;
  else
    -- Sağlayıcı verisine güvenilmez: hesap her durumda kilitli açılır ve
    -- kullanıcı adı/doğum tarihi/ülke complete_onboarding ile toplanır.
    v_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
    v_birth := '9999-12-31';
    v_country := null;
    v_onboarding := false;
  end if;

  if exists (select 1 from public.profiles where username_lower = v_username) then
    raise exception 'username_taken' using errcode = '23505';
  end if;

  if new.id = '75e65104-52d6-45b5-800e-fbf30162a190'::uuid then
    v_role := 'admin';
  end if;

  insert into public.profiles (id, username, country_code, discoverable)
  values (new.id, v_username, v_country, v_onboarding);

  insert into public.profiles_private (
    user_id, birth_date, language, role, onboarding_completed
  )
  values (
    new.id,
    v_birth,
    case
      when v_language in (
        'en', 'tr', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
        'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa'
      ) then v_language
      else 'en'
    end,
    v_role,
    v_onboarding
  );

  insert into public.age_verifications (user_id)
  values (new.id);

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

create or replace function public.complete_onboarding(
  p_username text,
  p_birth_date date,
  p_country_code text,
  p_language text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_username text := lower(trim(coalesce(p_username, '')));
  v_country text := upper(trim(coalesce(p_country_code, '')));
  v_language text := lower(trim(coalesce(p_language, 'en')));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.profiles_private
    where user_id = v_uid
      and not onboarding_completed
  ) then
    raise exception 'onboarding_not_required' using errcode = '22023';
  end if;

  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'invalid_username' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.profiles
    where username_lower = v_username
      and id <> v_uid
  ) then
    raise exception 'username_taken' using errcode = '23505';
  end if;

  if p_birth_date is null then
    raise exception 'birth_date_required' using errcode = '22023';
  end if;

  if p_birth_date > (current_date - interval '18 years')::date then
    raise exception 'underage' using errcode = '22023';
  end if;

  if p_birth_date < (current_date - interval '120 years')::date then
    raise exception 'invalid_birth_date' using errcode = '22023';
  end if;

  if v_country !~ '^[A-Z]{2}$'
     or not exists (
       select 1 from public.countries c
       where c.code = v_country and c.active
     ) then
    raise exception 'invalid_country' using errcode = '22023';
  end if;

  update public.profiles
  set username = v_username,
      country_code = v_country,
      discoverable = true
  where id = v_uid;

  update public.profiles_private
  set birth_date = p_birth_date,
      language = case
        when v_language in (
          'en', 'tr', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
          'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa'
        ) then v_language
        else 'en'
      end,
      onboarding_completed = true
  where user_id = v_uid;
end;
$$;

revoke all on function public.complete_onboarding(text, date, text, text) from public;
grant execute on function public.complete_onboarding(text, date, text, text) to authenticated;

commit;
