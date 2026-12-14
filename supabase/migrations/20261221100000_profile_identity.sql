begin;

-- Herkese açık, benzersiz ve kalıcı kullanıcı kimliği (TikTok tarzı ID).
create or replace function public.generate_public_id()
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_candidate text;
  v_attempt integer := 0;
begin
  loop
    v_attempt := v_attempt + 1;
    v_candidate := (1000000000 + floor(random() * 9000000000)::bigint)::text;
    exit when not exists (select 1 from public.profiles where public_id = v_candidate);
    if v_attempt >= 25 then
      v_candidate := ((extract(epoch from clock_timestamp()) * 1000)::bigint % 9000000000 + 1000000000)::text;
      exit;
    end if;
  end loop;
  return v_candidate;
end;
$$;

revoke all on function public.generate_public_id() from public;
grant execute on function public.generate_public_id() to authenticated;

alter table public.profiles add column if not exists public_id text;

update public.profiles set public_id = public.generate_public_id() where public_id is null;

alter table public.profiles alter column public_id set not null;
alter table public.profiles alter column public_id set default public.generate_public_id();

create unique index if not exists profiles_public_id_key on public.profiles (public_id);

grant select (public_id) on public.profiles to authenticated;

-- Profil istatistikleri (profil görüntülenme ve tamamlanan görüşme sayısı).
create or replace function public.get_profile_stats(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'views', (select count(*) from public.profile_views where viewed_id = p_user_id),
    'calls', (select count(*) from public.calls
      where (caller_id = p_user_id or callee_id = p_user_id) and status = 'ended')
  );
$$;

revoke all on function public.get_profile_stats(uuid) from public;
grant execute on function public.get_profile_stats(uuid) to authenticated;

commit;
