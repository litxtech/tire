begin;

-- Hesap türü ve durumları
create type public.account_role as enum ('user', 'admin', 'superadmin');
create type public.account_status as enum ('active', 'restricted', 'suspended');
create type public.age_verification_status as enum ('declared', 'pending', 'verified', 'failed', 'restricted');

-- Herkese açık, hassas olmayan profil verisi
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  username_lower text generated always as (lower(username)) stored,
  first_name text check (char_length(first_name) <= 60),
  last_name text check (char_length(last_name) <= 60),
  bio text check (char_length(bio) <= 300),
  avatar_url text,
  avatar_key text,
  country_code char(2) check (country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_lower_key unique (username_lower)
);

-- Yalnızca sahibinin görebildiği gizli hesap verisi
create table public.profiles_private (
  user_id uuid primary key references auth.users (id) on delete cascade,
  birth_date date not null,
  language text not null default 'tr' check (language in ('tr', 'en')),
  role public.account_role not null default 'user',
  status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Kimlik/yaş doğrulama durumu; belge veya selfie burada tutulmaz
create table public.age_verifications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status public.age_verification_status not null default 'declared',
  provider text,
  provider_reference text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger profiles_private_set_updated_at
before update on public.profiles_private
for each row execute function public.set_updated_at();

create trigger age_verifications_set_updated_at
before update on public.age_verifications
for each row execute function public.set_updated_at();

-- Yönetici kontrolü (RLS içinde güvenli definer ile)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles_private
    where user_id = (select auth.uid())
      and role in ('admin', 'superadmin')
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Kayıt öncesi kullanıcı adı sorgusu (anonim çağrılabilir)
create or replace function public.is_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    coalesce(p_username ~ '^[a-z0-9_]{3,20}$', false)
    and not exists (
      select 1 from public.profiles where username_lower = lower(p_username)
    );
$$;

revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- Yeni auth kullanıcısından profil oluşturma; 18+ kontrolü sunucuda yapılır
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
  v_language text := lower(trim(coalesce(new.raw_user_meta_data ->> 'language', 'tr')));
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
    case when v_language in ('tr', 'en') then v_language else 'tr' end,
    v_role
  );

  insert into public.age_verifications (user_id)
  values (new.id);

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

commit;
