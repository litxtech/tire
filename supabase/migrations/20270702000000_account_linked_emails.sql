-- ============================================================================
-- 20270702000000_account_linked_emails.sql
--
-- Kullanıcının kendi hesabına birden fazla e-posta adresi bağlaması,
-- 6 haneli kodla doğrulaması, bağlı e-posta/sosyal giriş yöntemlerini
-- listeleyip silebilmesi ve son giriş yönteminin silinmesinin engellenmesi.
--
-- Supabase Auth tek bir e-posta kimliği tutabildiği için (özellikle Apple/
-- Google ile açılmış hesaplarda) ek e-postalar burada `account_emails`
-- tablosunda tutulur. auth.users e-postası ile senkronizasyon trigger'ı,
-- mevcut hesapların birincil e-postasını geriye dönük doldurur.
-- Doğrulama kodları hash'lenerek `account_email_codes` tablosunda saklanır;
-- tablolara istemci erişimi yoktur, yalnızca service_role kullanır.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Bağlı e-posta adresleri
-- ---------------------------------------------------------------------------
create table if not exists public.account_emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint account_emails_email_normalized check (
    email = lower(btrim(email)) and char_length(email) between 3 and 254
  ),
  constraint account_emails_email_unique unique (email)
);

create index if not exists account_emails_user_id_idx
  on public.account_emails (user_id);

alter table public.account_emails enable row level security;

revoke all on table public.account_emails from public;
revoke all on table public.account_emails from anon, authenticated;
grant all on table public.account_emails to service_role;

-- ---------------------------------------------------------------------------
-- 2) E-posta bağlama / şifre sıfırlama kodları (yalnızca hash saklanır)
-- ---------------------------------------------------------------------------
create table if not exists public.account_email_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  purpose text not null check (purpose in ('link', 'reset')),
  code_hash text not null,
  expires_at timestamptz not null,
  attempts smallint not null default 0,
  created_at timestamptz not null default now(),
  constraint account_email_codes_email_normalized check (
    email = lower(btrim(email)) and char_length(email) between 3 and 254
  )
);

create index if not exists account_email_codes_lookup_idx
  on public.account_email_codes (user_id, email, purpose, created_at desc);
create index if not exists account_email_codes_created_idx
  on public.account_email_codes (user_id, purpose, created_at desc);

alter table public.account_email_codes enable row level security;

revoke all on table public.account_email_codes from public;
revoke all on table public.account_email_codes from anon, authenticated;
grant all on table public.account_email_codes to service_role;

-- ---------------------------------------------------------------------------
-- 3) auth.users -> account_emails senkronizasyonu
--    - Yeni hesap e-postası ve auth e-postası değişikliği bağlı e-posta
--      listesine eklenir; eski bağlı e-postalar kullanıcı silene kadar kalır.
--    - Ajans bireysel hesap sentetik adresleri (personal+...@agency.sigochat.com)
--      kullanıcıya gösterilmez ve bağlı e-posta sayılmaz.
-- ---------------------------------------------------------------------------
create or replace function public.sync_auth_user_account_email()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email text;
  v_verified timestamptz;
begin
  v_email := lower(btrim(coalesce(new.email, '')));
  if v_email = '' or v_email ~ '^personal\+[a-z0-9]{16,32}@agency\.sigochat\.com$' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_verified := case
      when new.email_confirmed_at is not null then new.email_confirmed_at
      when coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'email'
        then coalesce(new.created_at, now())
      else null
    end;
    insert into public.account_emails (user_id, email, verified_at, created_at)
    values (new.id, v_email, v_verified, coalesce(new.created_at, now()))
    on conflict (email) do update
      set verified_at = coalesce(public.account_emails.verified_at, excluded.verified_at)
      where public.account_emails.user_id = excluded.user_id;
  elsif new.email is distinct from old.email then
    v_verified := case
      when new.email_confirmed_at is not null then new.email_confirmed_at
      when coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'email'
        then coalesce(new.created_at, now())
      else null
    end;
    insert into public.account_emails (user_id, email, verified_at, created_at)
    values (new.id, v_email, v_verified, coalesce(new.created_at, now()))
    on conflict (email) do update
      set verified_at = coalesce(public.account_emails.verified_at, excluded.verified_at)
      where public.account_emails.user_id = excluded.user_id;
  elsif new.email_confirmed_at is not null
    and new.email_confirmed_at is distinct from old.email_confirmed_at then
    update public.account_emails
       set verified_at = coalesce(verified_at, new.email_confirmed_at)
     where user_id = new.id
       and email = v_email;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_auth_user_account_email() from public;

drop trigger if exists on_auth_user_account_email_sync on auth.users;
create trigger on_auth_user_account_email_sync
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.sync_auth_user_account_email();

-- Mevcut hesapların birincil e-postalarını bağlı e-posta listesine taşı.
insert into public.account_emails (user_id, email, verified_at, created_at)
select
  u.id,
  lower(btrim(u.email)),
  case
    when u.email_confirmed_at is not null then u.email_confirmed_at
    when coalesce(u.raw_app_meta_data->>'provider', 'email') <> 'email'
      then coalesce(u.created_at, now())
    else null
  end,
  coalesce(u.created_at, now())
from auth.users u
where u.email is not null
  and btrim(u.email) <> ''
  and lower(btrim(u.email)) !~ '^personal\+[a-z0-9]{16,32}@agency\.sigochat\.com$'
on conflict (email) do nothing;

-- ---------------------------------------------------------------------------
-- 4) E-posta başka hesapta/bağlı listede kullanılıyor mu?
-- ---------------------------------------------------------------------------
create or replace function public.account_email_in_use(p_email text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select
    exists (
      select 1
      from public.account_emails e
      where e.email = lower(btrim(p_email))
        and e.user_id <> p_user_id
    )
    or exists (
      select 1
      from auth.users u
      where lower(u.email) = lower(btrim(p_email))
        and u.id <> p_user_id
    );
$$;

revoke all on function public.account_email_in_use(text, uuid) from public;
revoke all on function public.account_email_in_use(text, uuid) from anon, authenticated;
grant execute on function public.account_email_in_use(text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5) Sosyal kimlik kaldırma (yalnızca service_role; Edge Function çağırır)
--    auth.identities satırını siler, app_metadata.providers listesini kalan
--    kimliklere göre günceller. E-posta kimliği burada silinmez; e-posta
--    yöntemleri account_emails üzerinden yönetilir.
-- ---------------------------------------------------------------------------
create or replace function public.account_unlink_identity(p_user_id uuid, p_identity_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_provider text;
  v_providers jsonb;
  v_first text;
begin
  select i.provider
    into v_provider
    from auth.identities i
   where i.id = p_identity_id
     and i.user_id = p_user_id
   for update;

  if not found then
    raise exception 'identity_not_found';
  end if;

  if v_provider = 'email' then
    raise exception 'email_identity_not_removable';
  end if;

  delete from auth.identities
   where id = p_identity_id
     and user_id = p_user_id;

  select coalesce(jsonb_agg(distinct i.provider order by i.provider), '[]'::jsonb)
    into v_providers
    from auth.identities i
   where i.user_id = p_user_id;

  if jsonb_array_length(v_providers) > 0 then
    select v_providers->>0 into v_first;
    update auth.users
       set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
         || jsonb_build_object(
              'providers', v_providers,
              'provider', v_first
            )
     where id = p_user_id;
  else
    -- Kimlik kalmadıysa mevcut provider alanını koru: uygulama şifre
    -- belirleme akışı sosyal oturum gibi davranmaya devam eder.
    update auth.users
       set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
         || jsonb_build_object('providers', '[]'::jsonb)
     where id = p_user_id;
  end if;

  return jsonb_build_object('ok', true, 'providers', v_providers);
end;
$$;

revoke all on function public.account_unlink_identity(uuid, uuid) from public;
revoke all on function public.account_unlink_identity(uuid, uuid) from anon, authenticated;
grant execute on function public.account_unlink_identity(uuid, uuid) to service_role;

notify pgrst, 'reload schema';

commit;
