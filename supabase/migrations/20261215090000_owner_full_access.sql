-- Sahip hesabı: her durumda Super Admin (tüm izinler).
-- Hesap henüz kayıtlı değilse atlanır; ilk kayıtta accounts trigger'ı
-- profiles_private.role = 'admin' atar ve admin_members kaydı Super Admin olur.
do $$
declare
  v_owner uuid := '75e65104-52d6-45b5-800e-fbf30162a190';
begin
  if not exists (select 1 from public.profiles_private where user_id = v_owner) then
    return;
  end if;

  update public.profiles_private
     set role = 'superadmin'
   where user_id = v_owner
     and role <> 'superadmin';

  insert into public.admin_members (user_id, role, active, mfa_required)
  values (v_owner, 'super_admin', true, true)
  on conflict (user_id) do update
    set role = 'super_admin',
        active = true,
        updated_at = now();
end $$;
