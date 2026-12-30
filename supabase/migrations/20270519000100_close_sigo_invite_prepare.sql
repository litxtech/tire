-- 20270519000100_close_sigo_invite_prepare.sql
-- SIGO INVITE yeni uygulama sürümüyle açılacak: sistem hazır tutulur, arayüz
-- bayrakları kapatılır. Kampanya 'active' ve USD ödüller (0.05 + 0.10 + 0.30
-- + 0.10 = 0.50 USD) olarak yerinde kalır; yeni sürüm çıkınca bayraklar
-- admin panelinden tekrar açılır.
--   invite.screen  -> false (davet ekranı / davet linki karşılama)
--   profile.invite -> false (profil kartındaki davet butonu)
-- Davetli taraftaki paylaşım linki karşılama sayfası (sigochat.com/sigo/invite)
-- bayraklara bağlı değildir; şartları ve yönlendirmeyi göstermeye devam eder.

begin;

do $$
declare
  v_admin constant uuid := '75e65104-52d6-45b5-800e-fbf30162a190';
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text,
    true
  );

  perform public.admin_set_feature_control('invite.screen', false);
  perform public.admin_set_feature_control('profile.invite', false);
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270519000100', 'close_sigo_invite_prepare')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
