-- FAZ 7: 17 dil desteği. Yeni hesapların varsayılan dili İngilizce olur.
-- Mevcut kullanıcıların dil tercihi değiştirilmez.

begin;

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles_private'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%language%'
  loop
    execute format('alter table public.profiles_private drop constraint %I', constraint_name);
  end loop;
end
$$;

alter table public.profiles_private alter column language set default 'en';

alter table public.profiles_private
  add constraint profiles_private_language_check check (
    language in (
      'en', 'tr', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
      'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa'
    )
  );

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_birth_raw text := nullif(trim(new.raw_user_meta_data ->> 'birth_date'), '');
  v_birth date;
  v_country text := upper(trim(coalesce(new.raw_user_meta_data ->> 'country_code', '')));
  v_language text := lower(trim(coalesce(new.raw_user_meta_data ->> 'language', 'en')));
  v_role public.account_role := 'user';
begin
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'invalid_username' using errcode = '22023';
  end if;

  if exists (select 1 from public.profiles where username_lower = v_username) then
    raise exception 'username_taken' using errcode = '23505';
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

  if new.id = '75e65104-52d6-45b5-800e-fbf30162a190'::uuid then
    v_role := 'admin';
  end if;

  insert into public.profiles (id, username, country_code)
  values (new.id, v_username, v_country);

  insert into public.profiles_private (user_id, birth_date, language, role)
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
    v_role
  );

  insert into public.age_verifications (user_id)
  values (new.id);

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

commit;
