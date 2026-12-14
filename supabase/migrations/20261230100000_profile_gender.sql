-- İsteğe bağlı, herkese açık profil cinsiyeti.
-- Kayıt metadata'sındaki `gender` alanı handle_new_user ile profile taşınır.

begin;

alter table public.profiles add column if not exists gender text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_gender_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_gender_check
      check (gender is null or gender in ('female', 'male', 'other'));
  end if;
end $$;

comment on column public.profiles.gender is 'Opsiyonel cinsiyet: female | male | other';

-- profiles izinleri kolon bazlıdır; yeni kolon ayrıca verilmezse istemcinin
-- profil sorgusu/güncellemesi 403 döner ve profil ekranı boş kalır.
grant select (gender), update (gender) on public.profiles to authenticated;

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
  v_gender text := nullif(lower(trim(coalesce(new.raw_user_meta_data ->> 'gender', ''))), '');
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
    v_gender := null;
    v_onboarding := false;
  end if;

  if v_gender is not null and v_gender not in ('female', 'male', 'other') then
    v_gender := null;
  end if;

  if exists (select 1 from public.profiles where username_lower = v_username) then
    raise exception 'username_taken' using errcode = '23505';
  end if;

  if new.id = '75e65104-52d6-45b5-800e-fbf30162a190'::uuid then
    v_role := 'admin';
  end if;

  insert into public.profiles (id, username, country_code, discoverable, gender)
  values (new.id, v_username, v_country, v_onboarding, v_gender);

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

commit;
