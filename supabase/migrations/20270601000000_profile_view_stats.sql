-- 20270601000000_profile_view_stats.sql
-- Profil önizleme kartındaki "kaç kişi görüntüledi" sayacı.
--
-- profile_views tablosundan (kişi başına gün başına tek satır) benzersiz
-- görüntüleyen sayısı okunur:
--   * get_profile_view_stats(p_user_id) : istemci (authenticated)
--     jsonb { "viewer_count": <benzersiz görüntüleyen sayısı> } döner.
--
-- Salt okur toplulaştırma: kimin baktığı değil yalnızca kaç kişi baktığı
-- döner, ham satırlar açılmaz. Kaldırmak için:
--   drop function public.get_profile_view_stats(uuid);
begin;

create or replace function public.get_profile_view_stats(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'viewer_count', coalesce((
      select count(distinct viewer_id)
      from public.profile_views
      where viewed_id = p_user_id
    ), 0)::integer
  );
$$;

revoke all on function public.get_profile_view_stats(uuid) from public, anon;
grant execute on function public.get_profile_view_stats(uuid) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270601000000', 'profile_view_stats')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;