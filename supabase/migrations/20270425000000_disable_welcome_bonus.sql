-- Hoş geldin bonusu (yeni kayıtlara 60 bonus coin) şimdilik kapatılıyor.
-- Yönetim panelindeki Özellik Kontrolü ekranından (rewards.welcome_bonus)
-- tekrar açılabilir. Mevcut bakiyeler ve geçmiş bonus kayıtları korunur;
-- bayrak kapalıyken yeni kayıtlara coin verilmez.
begin;

do $$
declare
  v_admin constant uuid := '75e65104-52d6-45b5-800e-fbf30162a190';
begin
  -- Bayrağı yönetim panelindekiyle aynı yoldan kapat (denetim kaydı düşer).
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text,
    true
  );
  perform public.admin_set_feature_control('rewards.welcome_bonus', false);
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270425000000', 'disable_welcome_bonus')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';
commit;
