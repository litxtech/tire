begin;

-- Keşfet önizleme kartı için yalnızca yaş (yıl) döner; doğum tarihi istemciye
-- hiçbir zaman açılmaz. Erişim oturum açmış kullanıcıyla sınırlıdır ve
-- engel ilişkisi olan taraflar için null döner (get_profile_presence ile aynı kural).
create or replace function public.get_profile_age(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select date_part('year', age(current_date, pp.birth_date))::int
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id = p_user_id
    and (select auth.uid()) is not null
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = (select auth.uid()))
    );
$$;

revoke all on function public.get_profile_age(uuid) from public, anon;
grant execute on function public.get_profile_age(uuid) to authenticated, service_role;

commit;
