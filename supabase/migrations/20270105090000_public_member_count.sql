-- Giriş ekranındaki üye sayacı için salt-okunur, anonim erişilebilir toplam.
-- Yalnızca kayıtlı profil sayısını döndürür; kullanıcı verisi sızdırmaz.
create or replace function public.get_public_member_count()
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::bigint from public.profiles;
$$;

revoke all on function public.get_public_member_count() from public;
grant execute on function public.get_public_member_count() to anon, authenticated;
